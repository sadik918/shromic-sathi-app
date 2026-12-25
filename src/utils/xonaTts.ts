/**
 * Unified Client TTS Engine for জোনা (Xona).
 * Does NOT rely on device Bangla SpeechSynthesis voices when missing.
 *
 * Strict fallback order:
 * - Bangla ('bn'): Worker POST /xona/tts (or /api/xona/tts Gemini Flash TTS)
 *                  -> Device Bangla SpeechSynthesis voice (ONLY if installed)
 *                  -> Text-only with one-time dismissible notice
 * - English ('en'): Device English female voice -> Worker/Server TTS -> Text-only
 *
 * Features in-memory LRU + bounded sessionStorage phrase caching, pre-fetching
 * for smooth sentence-by-sentence streaming, and instant AbortController barge-in.
 */
import { isSafeHttpsGatewayUrl } from './payverify';
import {
  XONA_DEFAULT_WORKER_URL,
  XONA_VOICE_OPTIONS,
  clampXonaVoiceRate,
  isBanglaVoiceAvailable,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  type XonaVoiceProfileId,
} from './xonaGuide';

export interface XonaTtsAudioPayload {
  bytes: Uint8Array;
  mimeType: string;
  source: 'worker' | 'server_gemini' | 'cache';
  spokenText: string;
}

export interface XonaTtsPlaybackResult {
  ok: boolean;
  aborted?: boolean;
  used: 'worker' | 'server_gemini' | 'cache' | 'device_bn' | 'device_en' | 'text_only';
  spokenText: string;
}

export interface PlayAudioBytesOptions {
  bytes: Uint8Array;
  mimeType: string;
  rate: number;
  signal?: AbortSignal;
  onStart?: () => void;
}

export interface SpeakSynthesisOptions {
  text: string;
  lang: 'bn' | 'en';
  voice: SpeechSynthesisVoice | null;
  rate: number;
  pitch: number;
  signal?: AbortSignal;
  onStart?: () => void;
}

const MAX_MEMORY_CACHE_ITEMS = 64;
const MAX_CACHEABLE_PHRASE_LEN = 260;
const SESSION_CACHE_PREFIX = 'shromik_xona_tts_v1_';
const SESSION_CACHE_INDEX_KEY = 'shromik_xona_tts_v1_index';
const MAX_SESSION_CACHE_ITEMS = 12;
const MAX_SESSION_CACHE_BYTES = 48 * 1024; // Keep sessionStorage tiny & safe

const memoryTtsCache = new Map<string, { bytes: Uint8Array; mimeType: string }>();
let directWorkerTtsCooldownUntil = 0;

/** Common short phrases prioritized for cross-turn reuse in sessionStorage cache. */
export const XONA_COMMON_PHRASE_HINTS = [
  'বলুন, শুনছি',
  'হয়ে গেছে',
  'ঠিক আছে',
  'আসসালামু আলাইকুম',
  'আর কিছু লাগবে',
  'বলুন কীভাবে সাহায্য করতে পারি',
  'একটু অপেক্ষা করুন',
];

export function clearXonaTtsCaches(): void {
  memoryTtsCache.clear();
  directWorkerTtsCooldownUntil = 0;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const idxRaw = sessionStorage.getItem(SESSION_CACHE_INDEX_KEY);
      if (idxRaw) {
        const keys = JSON.parse(idxRaw) as string[];
        for (const k of keys) {
          sessionStorage.removeItem(k);
        }
      }
      sessionStorage.removeItem(SESSION_CACHE_INDEX_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function makeCacheKey(spokenText: string, lang: 'bn' | 'en'): string {
  return `${lang}:${spokenText}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/i, '').trim();
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function hashKey(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getCachedAudio(cacheKey: string): { bytes: Uint8Array; mimeType: string } | null {
  const mem = memoryTtsCache.get(cacheKey);
  if (mem) {
    memoryTtsCache.delete(cacheKey);
    memoryTtsCache.set(cacheKey, mem);
    return mem;
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const storageKey = `${SESSION_CACHE_PREFIX}${hashKey(cacheKey)}`;
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { k?: string; m?: string; b?: string };
        if (parsed?.k === cacheKey && typeof parsed.b === 'string' && parsed.b.length > 64) {
          const bytes = base64ToBytes(parsed.b);
          const entry = { bytes, mimeType: parsed.m || 'audio/wav' };
          memoryTtsCache.set(cacheKey, entry);
          return entry;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveCachedAudio(
  cacheKey: string,
  spokenText: string,
  entry: { bytes: Uint8Array; mimeType: string }
): void {
  if (spokenText.length > MAX_CACHEABLE_PHRASE_LEN || entry.bytes.byteLength < 64) return;
  if (memoryTtsCache.size >= MAX_MEMORY_CACHE_ITEMS) {
    const oldest = memoryTtsCache.keys().next().value;
    if (oldest) memoryTtsCache.delete(oldest);
  }
  memoryTtsCache.set(cacheKey, entry);

  // Persist common or short phrases cleanly in sessionStorage (bounded)
  const isShortOrCommon =
    spokenText.length <= 75 || XONA_COMMON_PHRASE_HINTS.some((hint) => spokenText.includes(hint));
  if (!isShortOrCommon || entry.bytes.byteLength > MAX_SESSION_CACHE_BYTES) return;
  try {
    if (typeof sessionStorage === 'undefined') return;
    const storageKey = `${SESSION_CACHE_PREFIX}${hashKey(cacheKey)}`;
    const payload = JSON.stringify({
      k: cacheKey,
      m: entry.mimeType,
      b: bytesToBase64(entry.bytes),
    });
    const prevIdxRaw = sessionStorage.getItem(SESSION_CACHE_INDEX_KEY);
    const idx = prevIdxRaw ? (JSON.parse(prevIdxRaw) as string[]) : [];
    const filtered = idx.filter((k) => k !== storageKey);
    while (filtered.length >= MAX_SESSION_CACHE_ITEMS) {
      const dropKey = filtered.shift();
      if (dropKey) sessionStorage.removeItem(dropKey);
    }
    sessionStorage.setItem(storageKey, payload);
    filtered.push(storageKey);
    sessionStorage.setItem(SESSION_CACHE_INDEX_KEY, JSON.stringify(filtered));
  } catch {
    // ignore quota errors silently
  }
}

export async function decodeTtsAudioResponse(
  resp: Response
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  if (ct.startsWith('audio/')) {
    const ab = await resp.arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (bytes.byteLength > 64) {
      return { bytes, mimeType: ct.split(';')[0].trim() || 'audio/wav' };
    }
    return null;
  }
  if (ct.includes('application/json') || ct.includes('text/')) {
    const json = (await resp.json().catch(() => null)) as {
      audioBase64?: unknown;
      audio?: unknown;
      data?: unknown;
      mimeType?: unknown;
      mime_type?: unknown;
    } | null;
    const b64Raw =
      typeof json?.audioBase64 === 'string'
        ? json.audioBase64
        : typeof json?.audio === 'string'
        ? json.audio
        : typeof json?.data === 'string'
        ? json.data
        : '';
    if (!b64Raw) return null;
    const bytes = base64ToBytes(b64Raw);
    if (bytes.byteLength > 64) {
      const mimeType =
        typeof json?.mimeType === 'string'
          ? json.mimeType
          : typeof json?.mime_type === 'string'
          ? json.mime_type
          : 'audio/wav';
      return { bytes, mimeType };
    }
  }
  return null;
}

function linkTimeoutSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (outerSignal) {
        outerSignal.removeEventListener('abort', onOuterAbort);
      }
    },
  };
}

/**
 * Requests natural TTS audio from Worker POST /xona/tts { text, lang },
 * with automatic same-origin /api/xona/tts (Gemini Flash TTS) fallback and caching.
 */
export async function fetchXonaTtsAudio(params: {
  text: string;
  lang: 'bn' | 'en';
  workerUrl?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  isOnline?: boolean;
  bypassWorkerCooldown?: boolean;
}): Promise<
  | ({ ok: true } & XonaTtsAudioPayload)
  | { ok: false; aborted?: boolean; reason: 'empty' | 'aborted' | 'offline' | 'unavailable'; spokenText: string }
> {
  const spokenText = normalizeTextForXonaTts(params.text, params.lang).slice(0, 750);
  if (!spokenText) {
    return { ok: false, reason: 'empty', spokenText: '' };
  }
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, reason: 'aborted', spokenText };
  }

  const cacheKey = makeCacheKey(spokenText, params.lang);
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return {
      ok: true,
      bytes: cached.bytes,
      mimeType: cached.mimeType,
      source: 'cache',
      spokenText,
    };
  }

  const online =
    typeof params.isOnline === 'boolean'
      ? params.isOnline
      : typeof navigator !== 'undefined'
      ? navigator.onLine !== false
      : true;
  if (!online) {
    return { ok: false, reason: 'offline', spokenText };
  }

  const doFetch = params.fetchImpl || fetch;
  const rawWorker = (params.workerUrl || XONA_DEFAULT_WORKER_URL).trim();
  const cleanWorker =
    rawWorker && isSafeHttpsGatewayUrl(rawWorker) ? rawWorker.replace(/\/+$/, '') : '';

  // 1. Worker route POST /xona/tts { text, lang }
  if (
    cleanWorker &&
    (params.bypassWorkerCooldown || Date.now() > directWorkerTtsCooldownUntil)
  ) {
    const linked = linkTimeoutSignal(params.signal, 5500);
    try {
      const resp = await doFetch(`${cleanWorker}/xona/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'audio/wav, audio/mpeg, application/json',
        },
        body: JSON.stringify({ text: spokenText, lang: params.lang }),
        signal: linked.signal,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, reason: 'aborted', spokenText };
      }
      if (resp.ok) {
        const decoded = await decodeTtsAudioResponse(resp);
        if (decoded) {
          saveCachedAudio(cacheKey, spokenText, decoded);
          return {
            ok: true,
            bytes: decoded.bytes,
            mimeType: decoded.mimeType,
            source: 'worker',
            spokenText,
          };
        }
      } else if (resp.status === 404 || resp.status === 405 || resp.status === 501) {
        directWorkerTtsCooldownUntil = Date.now() + 60_000;
      }
    } catch {
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, reason: 'aborted', spokenText };
      }
    } finally {
      linked.cleanup();
    }
  }

  // 2. App server route /api/xona/tts (Gemini Flash TTS fallback when external Worker has no /xona/tts yet)
  if (!params.signal?.aborted) {
    const linked = linkTimeoutSignal(params.signal, 7500);
    try {
      const resp = await doFetch('/api/xona/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'audio/wav, audio/mpeg, application/json',
        },
        body: JSON.stringify({
          text: spokenText,
          lang: params.lang,
          workerUrl: cleanWorker || undefined,
        }),
        signal: linked.signal,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, reason: 'aborted', spokenText };
      }
      if (resp.ok) {
        const decoded = await decodeTtsAudioResponse(resp);
        if (decoded) {
          saveCachedAudio(cacheKey, spokenText, decoded);
          return {
            ok: true,
            bytes: decoded.bytes,
            mimeType: decoded.mimeType,
            source: 'server_gemini',
            spokenText,
          };
        }
      }
    } catch {
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, reason: 'aborted', spokenText };
      }
    } finally {
      linked.cleanup();
    }
  }

  return { ok: false, reason: 'unavailable', spokenText };
}

/** Pre-fetches the next queued sentence silently into cache while the previous one plays. */
export async function prefetchXonaTtsAudio(params: {
  text: string;
  lang: 'bn' | 'en';
  workerUrl?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  try {
    await fetchXonaTtsAudio(params);
  } catch {
    // Non-blocking prefetch — failures are handled cleanly on actual playback
  }
}

/** Plays audio bytes via HTMLAudioElement with rate control and clean AbortSignal stop. */
export function playAudioBytesInBrowser(opts: PlayAudioBytesOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (
      typeof window === 'undefined' ||
      typeof Audio === 'undefined' ||
      typeof URL === 'undefined' ||
      opts.signal?.aborted
    ) {
      resolve(false);
      return;
    }

    let objectUrl = '';
    let audio: HTMLAudioElement | null = null;
    let settled = false;
    let watchdogTimer: number | null = null;

    const cleanup = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort);
      }
      if (audio) {
        try {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.removeAttribute('src');
          audio.load?.();
        } catch {
          // ignore
        }
        audio = null;
      }
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
        objectUrl = '';
      }
    };

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ok);
    };

    const onAbort = () => finish(false);

    try {
      const safeBytes = new Uint8Array(opts.bytes.byteLength);
      safeBytes.set(opts.bytes);
      const blob = new Blob([safeBytes], { type: opts.mimeType || 'audio/wav' });
      objectUrl = URL.createObjectURL(blob);
      audio = new Audio(objectUrl);
      audio.playbackRate = clampXonaVoiceRate(opts.rate);

      if (opts.signal) {
        if (opts.signal.aborted) {
          finish(false);
          return;
        }
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }

      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      // Watchdog prevents silent hang if browser never emits ended
      watchdogTimer = window.setTimeout(() => finish(false), 35_000);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!settled && !opts.signal?.aborted) {
              opts.onStart?.();
            }
          })
          .catch(() => finish(false));
      } else {
        opts.onStart?.();
      }
    } catch {
      finish(false);
    }
  });
}

/** Speaks via browser SpeechSynthesisVoice when explicitly chosen and available. */
export function speakViaDeviceSynthesis(opts: SpeakSynthesisOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined' ||
      !opts.voice ||
      opts.signal?.aborted
    ) {
      resolve(false);
      return;
    }

    let settled = false;
    let watchdogTimer: number | null = null;

    const cleanup = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort);
      }
    };

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ok);
    };

    const onAbort = () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      finish(false);
    };

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(opts.text);
      utter.voice = opts.voice;
      utter.lang = opts.voice.lang || (opts.lang === 'bn' ? 'bn-BD' : 'en-US');
      utter.rate = clampXonaVoiceRate(opts.rate);
      utter.pitch = opts.pitch;

      if (opts.signal) {
        if (opts.signal.aborted) {
          finish(false);
          return;
        }
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }

      utter.onstart = () => {
        if (!settled && !opts.signal?.aborted) {
          opts.onStart?.();
        }
      };
      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);

      const watchdogMs = Math.min(26_000, Math.max(4500, opts.text.length * 145));
      watchdogTimer = window.setTimeout(() => finish(false), watchdogMs);

      window.speechSynthesis.resume?.();
      window.speechSynthesis.speak(utter);
    } catch {
      finish(false);
    }
  });
}

/**
 * Unified speech playback entry point used by Call Mode, Chat Listen buttons,
 * Admin voice preview, and live Demo Tour narration.
 */
export async function playXonaSpeechWithFallback(params: {
  text: string;
  lang: 'bn' | 'en';
  profileId?: XonaVoiceProfileId;
  rate?: number;
  preferredDeviceVoice?: string;
  workerUrl?: string;
  voices?: SpeechSynthesisVoice[];
  signal?: AbortSignal;
  onAudioStart?: () => void;
  onMissingBnVoiceTextOnly?: () => void;
  // Optional dependency overrides for unit tests
  fetchImpl?: typeof fetch;
  isOnline?: boolean;
  bypassWorkerCooldown?: boolean;
  playAudioBytesImpl?: (opts: PlayAudioBytesOptions) => Promise<boolean>;
  speakSynthesisImpl?: (opts: SpeakSynthesisOptions) => Promise<boolean>;
}): Promise<XonaTtsPlaybackResult> {
  const spokenText = normalizeTextForXonaTts(params.text, params.lang).slice(0, 750);
  if (!spokenText) {
    return { ok: false, used: 'text_only', spokenText: '' };
  }
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, used: 'text_only', spokenText };
  }

  const profileId = params.profileId || 'soft_female_bn';
  const profile =
    XONA_VOICE_OPTIONS.find((v) => v.id === profileId) || XONA_VOICE_OPTIONS[0];
  const rate = clampXonaVoiceRate(params.rate ?? profile.rate);
  const availableVoices =
    params.voices ??
    (typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis.getVoices() || []
      : []);
  const playAudio = params.playAudioBytesImpl || playAudioBytesInBrowser;
  const speakSynth = params.speakSynthesisImpl || speakViaDeviceSynthesis;

  // English path: keep fast device English female voice working offline & online,
  // and fall back cleanly to Worker/Gemini TTS if the device has no English voice.
  if (params.lang === 'en') {
    const enVoice = pickXonaFemaleVoice(
      availableVoices,
      profileId,
      'en',
      params.preferredDeviceVoice
    );
    if (enVoice) {
      const spoke = await speakSynth({
        text: spokenText,
        lang: 'en',
        voice: enVoice,
        rate,
        pitch: profile.pitch,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: 'device_en', spokenText };
      }
      if (spoke) {
        return { ok: true, used: 'device_en', spokenText };
      }
    }

    const fetchedEn = await fetchXonaTtsAudio({
      text: spokenText,
      lang: 'en',
      workerUrl: params.workerUrl,
      signal: params.signal,
      fetchImpl: params.fetchImpl,
      isOnline: params.isOnline,
      bypassWorkerCooldown: params.bypassWorkerCooldown,
    });
    if (params.signal?.aborted || (!fetchedEn.ok && fetchedEn.aborted)) {
      return { ok: false, aborted: true, used: 'text_only', spokenText };
    }
    if (fetchedEn.ok) {
      const played = await playAudio({
        bytes: fetchedEn.bytes,
        mimeType: fetchedEn.mimeType,
        rate,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: fetchedEn.source, spokenText };
      }
      if (played) {
        return { ok: true, used: fetchedEn.source, spokenText };
      }
    }
    return { ok: false, used: 'text_only', spokenText };
  }

  // Bangla path (Prompt 72 strict order):
  // 1) Worker POST /xona/tts (or /api/xona/tts Gemini Flash TTS)
  const fetchedBn = await fetchXonaTtsAudio({
    text: spokenText,
    lang: 'bn',
    workerUrl: params.workerUrl,
    signal: params.signal,
    fetchImpl: params.fetchImpl,
    isOnline: params.isOnline,
    bypassWorkerCooldown: params.bypassWorkerCooldown,
  });
  if (params.signal?.aborted || (!fetchedBn.ok && fetchedBn.aborted)) {
    return { ok: false, aborted: true, used: 'text_only', spokenText };
  }
  if (fetchedBn.ok) {
    const played = await playAudio({
      bytes: fetchedBn.bytes,
      mimeType: fetchedBn.mimeType,
      rate,
      signal: params.signal,
      onStart: params.onAudioStart,
    });
    if (params.signal?.aborted) {
      return { ok: false, aborted: true, used: fetchedBn.source, spokenText };
    }
    if (played) {
      return { ok: true, used: fetchedBn.source, spokenText };
    }
  }

  // 2) Device Bangla SpeechSynthesis voice ONLY if a real bn voice is installed (NEVER English!)
  if (isBanglaVoiceAvailable(availableVoices)) {
    const bnVoice = pickXonaFemaleVoice(
      availableVoices,
      profileId,
      'bn',
      params.preferredDeviceVoice
    );
    if (bnVoice) {
      const spoke = await speakSynth({
        text: spokenText,
        lang: 'bn',
        voice: bnVoice,
        rate,
        pitch: 1.05,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: 'device_bn', spokenText };
      }
      if (spoke) {
        return { ok: true, used: 'device_bn', spokenText };
      }
    }
  }

  // 3) Text-only with one small dismissible note (never silent hanging voice!)
  params.onMissingBnVoiceTextOnly?.();
  return { ok: false, used: 'text_only', spokenText };
}
