/**
 * Unified Client TTS Engine for জোনা (Xona).
 * Does NOT rely on device Bangla SpeechSynthesis voices when missing.
 *
 * Strict fallback order:
 * - Bangla ('bn'): Worker POST /xona/tts (or /api/xona/tts Gemini Flash TTS)
 *                  -> Device Bangla SpeechSynthesis voice (ONLY if installed)
 *                  -> Text-only with one-time honest diagnostic notice
 * - English ('en'): Device English female voice -> Worker/Server TTS -> Text-only
 *
 * Supports Worker v4 JSON `{ audio, mime }` (e.g. `audio/L16;codec=pcm;rate=24000`)
 * AND raw audio streams, automatically wrapping raw 16-bit LE PCM into a valid
 * 44-byte RIFF/WAV header for direct HTMLAudioElement (`<audio>`) blob URL playback.
 */
import { isSafeHttpsGatewayUrl } from './payverify.ts';
import {
  XONA_DEFAULT_WORKER_URL,
  XONA_VOICE_OPTIONS,
  clampXonaVoiceRate,
  formatXonaVoiceSpeechBn,
  isBanglaVoiceAvailable,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  type XonaVoiceProfileId,
} from './xonaGuide.ts';

/** Prepares pure spoken text: Bangla converts TrxID/English codes/symbols and spells amounts & dates in Bangla words. */
export function prepareSpokenTextForTts(text: string, lang: 'bn' | 'en'): string {
  const cleaned =
    lang === 'bn'
      ? formatXonaVoiceSpeechBn(text)
      : normalizeTextForXonaTts(text, 'en');
  return cleaned.slice(0, 4000);
}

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
  reason?: string;
  exactError?: string;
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
  nativeLocale?: string;
  signal?: AbortSignal;
  onStart?: () => void;
}

const MAX_MEMORY_CACHE_ITEMS = 64;
const MAX_CACHEABLE_PHRASE_LEN = 260;
const SESSION_CACHE_PREFIX = 'shromik_xona_tts_v2_';
const SESSION_CACHE_INDEX_KEY = 'shromik_xona_tts_v2_index';
const MAX_SESSION_CACHE_ITEMS = 12;
const MAX_SESSION_CACHE_BYTES = 64 * 1024;
const WORKER_TTS_TIMEOUT_MS = 8_000;
const WORKER_TTS_502_RETRY_DELAY_MS = 1_000;
const SERVER_TTS_TIMEOUT_MS = 3_000;
/** Allow verified remote soft female Bangla audio enough time to arrive (up to 8s); fallback immediately on error/block/timeout. */
const CALL_REMOTE_TTS_BUDGET_MS = 8_000;

/**
 * Normalizes any admin-supplied Cloudflare Worker base URL so POST target is ALWAYS
 * `${base}/xona/tts` with zero trailing slash duplication and zero accidental /api or /xona suffix.
 */
export function normalizeXonaWorkerBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || XONA_DEFAULT_WORKER_URL).trim();
  if (!trimmed || !isSafeHttpsGatewayUrl(trimmed)) return '';
  return trimmed
    .replace(/\/+$/, '')
    .replace(/\/xona\/tts$/i, '')
    .replace(/\/xona$/i, '')
    .replace(/\/api$/i, '')
    .replace(/\/+$/, '');
}
const XONA_TTS_ADMIN_LOGS_KEY = 'shromik_xona_tts_admin_logs_v1';
const MAX_ADMIN_TTS_LOGS = 15;
// Valid 44-byte silent 16-bit mono WAV used strictly to unlock HTMLAudioElement inside user gesture
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

const memoryTtsCache = new Map<string, { bytes: Uint8Array; mimeType: string }>();
const inFlightTtsRequests = new Map<
  string,
  Promise<
    | ({ ok: true } & XonaTtsAudioPayload)
    | {
        ok: false;
        aborted?: boolean;
        reason: 'empty' | 'aborted' | 'offline' | 'unavailable';
        detailReason?: string;
        spokenText: string;
      }
  >
>();
let directWorkerTtsCooldownUntil = 0;
let serverTtsCooldownUntil = 0;
let serverTtsSpaFallback = false;
let sharedGestureAudioEl: HTMLAudioElement | null = null;
let sharedAckAudioEl: HTMLAudioElement | null = null;
let ackToneObjectUrl = '';
let sharedPlaybackActive = false;
let gestureAudioElUnlocked = false;
let silentPrimeSeq = 0;

/** Returns the persistent gesture-unlocked audio element (if created in browser). */
export function getUnlockedXonaAudioElement(): HTMLAudioElement | null {
  return sharedGestureAudioEl;
}

/** Resets in-memory audio unlock & element references cleanly (used between unit tests). */
export function resetXonaAudioPlaybackForTest(): void {
  sharedGestureAudioEl = null;
  sharedAckAudioEl = null;
  if (ackToneObjectUrl && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(ackToneObjectUrl);
    } catch {
      // ignore
    }
  }
  ackToneObjectUrl = '';
  sharedPlaybackActive = false;
  gestureAudioElUnlocked = false;
  silentPrimeSeq = 0;
  serverTtsSpaFallback = false;
  serverTtsCooldownUntil = 0;
  directWorkerTtsCooldownUntil = 0;
}

/**
 * Unlocks the persistent HTMLAudioElement (muted=false, volume=1) inside a user tap/click gesture
 * and resumes speechSynthesis if paused so direct blob audio & voice replies play audibly on mobile.
 */
export function unlockXonaAudioForGesture(): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof Audio !== 'undefined') {
      if (sharedGestureAudioEl && !(sharedGestureAudioEl instanceof Audio)) {
        sharedGestureAudioEl = null;
        gestureAudioElUnlocked = false;
      }
      if (!sharedGestureAudioEl) {
        sharedGestureAudioEl = new Audio();
        gestureAudioElUnlocked = false;
      }
      sharedGestureAudioEl.muted = false;
      sharedGestureAudioEl.volume = 1;
      sharedGestureAudioEl.preload = 'auto';
      (sharedGestureAudioEl as unknown as { playsInline?: boolean }).playsInline = true;
      sharedGestureAudioEl.setAttribute?.('playsinline', 'true');
      if (!gestureAudioElUnlocked && !sharedPlaybackActive) {
        const primeToken = ++silentPrimeSeq;
        sharedGestureAudioEl.src = SILENT_WAV_DATA_URI;
        const p = sharedGestureAudioEl.play?.();
        if (p && typeof p.then === 'function') {
          void p
            .then(() => {
              gestureAudioElUnlocked = true;
              if (primeToken === silentPrimeSeq && !sharedPlaybackActive && sharedGestureAudioEl) {
                try {
                  sharedGestureAudioEl.pause?.();
                  if (Number.isFinite(sharedGestureAudioEl.currentTime)) {
                    sharedGestureAudioEl.currentTime = 0;
                  }
                } catch {
                  // ignore pause reset errors
                }
              }
            })
            .catch(() => {
              // ignore gesture prime failure when restricted; retry on next user tap
            });
        } else {
          gestureAudioElUnlocked = true;
        }
      }
    }
  } catch {
    // ignore HTMLAudioElement unlock failures
  }

  try {
    if ('speechSynthesis' in window && window.speechSynthesis?.paused) {
      window.speechSynthesis.resume?.();
    }
  } catch {
    // ignore speechSynthesis resume failures
  }
}

/** Builds a soft 95ms dual-tone PCM WAV chime (pure PCM/WAV blob) for instant Call Mode turn acknowledgement. */
export function buildXonaAckChimeWav(): Uint8Array {
  const sampleRate = 16_000;
  const durationSec = 0.095;
  const sampleCount = Math.floor(sampleRate * durationSec);
  const pcm = new Uint8Array(sampleCount * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / sampleRate;
    const freq = t < 0.045 ? 587.33 : 880;
    const env = Math.sin(Math.PI * (i / Math.max(1, sampleCount - 1)));
    const sample = Math.sin(2 * Math.PI * freq * t) * env * 0.24;
    view.setInt16(i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
  }
  return wrapPcm16ToWav(pcm, sampleRate, 1);
}

/**
 * Plays a crisp, non-blocking soft chime via direct `<audio>` blob URL so the user
 * gets instant audible feedback the moment Call Mode captures a long speech turn.
 */
export function playXonaCallAckTone(): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  try {
    if (sharedPlaybackActive) return;
    if (!ackToneObjectUrl) {
      const wavBytes = buildXonaAckChimeWav();
      const safeBytes = new Uint8Array(wavBytes.byteLength);
      safeBytes.set(wavBytes);
      ackToneObjectUrl = URL.createObjectURL(new Blob([safeBytes], { type: 'audio/wav' }));
    }
    if (!sharedAckAudioEl) {
      sharedAckAudioEl = new Audio();
      (sharedAckAudioEl as unknown as { playsInline?: boolean }).playsInline = true;
      sharedAckAudioEl.setAttribute?.('playsinline', 'true');
    }
    sharedAckAudioEl.muted = false;
    sharedAckAudioEl.volume = 0.4;
    sharedAckAudioEl.currentTime = 0;
    sharedAckAudioEl.src = ackToneObjectUrl;
    const p = sharedAckAudioEl.play?.();
    if (p && typeof p.catch === 'function') {
      void p.catch(() => {
        // Ignore restricted autoplay on non-gesture ack chime; real answer TTS still speaks
      });
    }
  } catch {
    // ignore ack chime setup errors
  }
}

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
  serverTtsCooldownUntil = 0;
  serverTtsSpaFallback = false;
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

/** Decodes standard or URL-safe base64 audio payloads (stripping optional data URI prefixes). */
export function base64ToBytes(b64: string): Uint8Array {
  let clean = String(b64 || '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  if (!clean) return new Uint8Array(0);
  const padMod = clean.length % 4;
  if (padMod === 2) clean += '==';
  else if (padMod === 3) clean += '=';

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

/** Extracts sample rate from mime parameters like `audio/L16;codec=pcm;rate=24000`. */
export function parseMimeSampleRate(mime?: string, fallbackRate = 24_000): number {
  const m = String(mime || '').match(/(?:sample_?rate|rate)\s*=\s*(\d{4,6})/i);
  if (m) {
    const parsed = Number(m[1]);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96_000) {
      return Math.round(parsed);
    }
  }
  return fallbackRate;
}

/** Extracts channel count from mime parameters (default mono = 1). */
export function parseMimeChannels(mime?: string, fallbackChannels = 1): number {
  const m = String(mime || '').match(/channels?\s*=\s*(\d+)/i);
  if (m) {
    const ch = Number(m[1]);
    if (ch === 1 || ch === 2) return ch;
  }
  return fallbackChannels;
}

export function hasRiffWavHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

function hasValidMp3FrameSync(bytes: Uint8Array, offset = 0): boolean {
  if (bytes.byteLength < offset + 4) return false;
  const b0 = bytes[offset];
  const b1 = bytes[offset + 1];
  const b2 = bytes[offset + 2];
  // 11-bit frame sync
  if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return false;
  // MPEG version bits (01 is reserved)
  const versionBits = (b1 >> 3) & 0x03;
  if (versionBits === 0x01) return false;
  // Layer bits (00 is reserved)
  const layerBits = (b1 >> 1) & 0x03;
  if (layerBits === 0x00) return false;
  // Bitrate index (0000 = free, 1111 = bad)
  const bitrateIdx = (b2 >> 4) & 0x0f;
  if (bitrateIdx === 0x00 || bitrateIdx === 0x0f) return false;
  // Sample rate index (11 is reserved)
  const sampleRateIdx = (b2 >> 2) & 0x03;
  if (sampleRateIdx === 0x03) return false;
  return true;
}

function hasCompressedAudioContainerHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  // ID3 tag (MP3)
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  // Strict MP3 MPEG frame header (prevents raw PCM starting with 0xFF 0xFF from masquerading as MP3!)
  if (hasValidMp3FrameSync(bytes, 0)) return true;
  // OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;
  // fLaC
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) return true;
  // MP4 / M4A ftyp box
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return true;
  // WebM / EBML
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return true;
  return false;
}

/** Wraps signed 16-bit little-endian PCM bytes in a standard 44-byte RIFF/WAVE header. */
export function wrapPcm16ToWav(
  pcmBytes: Uint8Array,
  sampleRate = 24_000,
  channels = 1
): Uint8Array {
  const safeRate =
    Number.isFinite(sampleRate) && sampleRate >= 8000 && sampleRate <= 96_000
      ? Math.round(sampleRate)
      : 24_000;
  const safeChannels = channels === 2 ? 2 : 1;
  const bitsPerSample = 16;
  const blockAlign = safeChannels * (bitsPerSample / 8);
  const byteRate = safeRate * blockAlign;
  // Ensure even byte length for 16-bit frames
  const alignedLen = pcmBytes.byteLength - (pcmBytes.byteLength % blockAlign);
  const dataLen = Math.max(0, alignedLen);
  const wav = new Uint8Array(44 + dataLen);
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

  // RIFF chunk descriptor
  wav[0] = 0x52; // R
  wav[1] = 0x49; // I
  wav[2] = 0x46; // F
  wav[3] = 0x46; // F
  view.setUint32(4, 36 + dataLen, true);
  wav[8] = 0x57; // W
  wav[9] = 0x41; // A
  wav[10] = 0x56; // V
  wav[11] = 0x45; // E

  // fmt sub-chunk
  wav[12] = 0x66; // f
  wav[13] = 0x6d; // m
  wav[14] = 0x74; // t
  wav[15] = 0x20; // ' '
  view.setUint32(16, 16, true); // PCM chunk size = 16
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, safeChannels, true);
  view.setUint32(24, safeRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  wav[36] = 0x64; // d
  wav[37] = 0x61; // a
  wav[38] = 0x74; // t
  wav[39] = 0x61; // a
  view.setUint32(40, dataLen, true);

  if (dataLen > 0) {
    wav.set(pcmBytes.subarray(0, dataLen), 44);
  }
  return wav;
}

/**
 * Ensures any returned TTS payload is browser-playable:
 * - Already valid WAV (`RIFF...WAVE`) -> cleans MIME to `audio/wav` (strips `;rate=...` params).
 * - MP3 / OGG / FLAC / M4A / WebM -> keeps compressed container bytes & clean MIME.
 * - Raw PCM (`audio/L16;codec=pcm;rate=24000`, `audio/pcm`, `audio/raw`, or unheadered bytes)
 *   -> wraps with a 44-byte RIFF/WAV header at the declared sample rate & returns `audio/wav`.
 */
export function normalizePlayableAudioPayload(
  bytes: Uint8Array,
  rawMimeType?: string,
  explicitSampleRate?: number
): { bytes: Uint8Array; mimeType: string } {
  const mime = String(rawMimeType || '').trim();
  const baseMime = mime.split(';')[0].trim().toLowerCase();
  const declaresRawPcm = /(pcm|l16|raw|linear16)/i.test(baseMime);

  // 1) Already valid WAV (`RIFF...WAVE`) — repair header sizes if mismatched
  if (hasRiffWavHeader(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const riffSize = view.getUint32(4, true);
    const dataChunkTag =
      bytes[36] === 0x64 &&
      bytes[37] === 0x61 &&
      bytes[38] === 0x74 &&
      bytes[39] === 0x61;
    const dataSize = dataChunkTag ? view.getUint32(40, true) : 0;
    const declaredRate = view.getUint32(24, true);
    const declaredChannels = view.getUint16(22, true);
    if (
      bytes.byteLength > 44 &&
      (riffSize !== bytes.byteLength - 8 || (dataChunkTag && dataSize !== bytes.byteLength - 44))
    ) {
      return {
        bytes: wrapPcm16ToWav(
          bytes.subarray(44),
          declaredRate >= 8000 && declaredRate <= 96_000 ? declaredRate : 24_000,
          declaredChannels === 2 ? 2 : 1
        ),
        mimeType: 'audio/wav',
      };
    }
    return { bytes, mimeType: 'audio/wav' };
  }

  // 2) Explicitly declared raw PCM (`audio/L16;codec=pcm;rate=24000`, `audio/pcm`, etc.)
  //    MUST wrap into RIFF/WAV BEFORE sniffing compressed frame headers (fixes 0xFF 0xFF -> fake MP3 bug!)
  if (declaresRawPcm) {
    const sampleRate =
      explicitSampleRate && explicitSampleRate >= 8000 && explicitSampleRate <= 96_000
        ? Math.round(explicitSampleRate)
        : parseMimeSampleRate(mime, 24_000);
    const channels = parseMimeChannels(mime, 1);
    return {
      bytes: wrapPcm16ToWav(bytes, sampleRate, channels),
      mimeType: 'audio/wav',
    };
  }

  // 3) Verified compressed container header (ID3, strict MPEG frame, OGG, FLAC, MP4/M4A, WebM)
  if (hasCompressedAudioContainerHeader(bytes)) {
    const cleanCompressed =
      baseMime && !/(pcm|l16|raw|linear16|octet-stream)/i.test(baseMime)
        ? baseMime
        : 'audio/mpeg';
    return { bytes, mimeType: cleanCompressed };
  }

  // 4) Headerless bytes (including mislabeled raw PCM served as audio/mpeg) -> wrap cleanly as WAV
  const sampleRate =
    explicitSampleRate && explicitSampleRate >= 8000 && explicitSampleRate <= 96_000
      ? Math.round(explicitSampleRate)
      : parseMimeSampleRate(mime, 24_000);
  const channels = parseMimeChannels(mime, 1);
  return {
    bytes: wrapPcm16ToWav(bytes, sampleRate, channels),
    mimeType: 'audio/wav',
  };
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
    const healed = normalizePlayableAudioPayload(mem.bytes, mem.mimeType);
    memoryTtsCache.delete(cacheKey);
    memoryTtsCache.set(cacheKey, healed);
    return healed;
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const storageKey = `${SESSION_CACHE_PREFIX}${hashKey(cacheKey)}`;
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { k?: string; m?: string; b?: string };
        if (parsed?.k === cacheKey && typeof parsed.b === 'string' && parsed.b.length > 64) {
          const rawBytes = base64ToBytes(parsed.b);
          const entry = normalizePlayableAudioPayload(rawBytes, parsed.m || 'audio/wav');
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

/** Removes a single phrase from memory + session caches (used on Retry). */
export function evictXonaTtsCacheEntry(text: string, lang: 'bn' | 'en'): void {
  const spokenText = prepareSpokenTextForTts(text, lang);
  if (!spokenText) return;
  const cacheKey = makeCacheKey(spokenText, lang);
  memoryTtsCache.delete(cacheKey);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${hashKey(cacheKey)}`);
    }
  } catch {
    // ignore storage errors
  }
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

export interface XonaTtsAdminStatusLog {
  stage: 'worker' | 'server' | 'playback';
  status: number | string;
  reason: string;
  at: number;
}

export type XonaTtsDebugSource = 'worker' | 'server' | 'device' | 'cache' | 'none';

export interface XonaTtsDebugSnapshot {
  source: XonaTtsDebugSource;
  httpStatus: number | string | null;
  audioBytes: number | null;
  playResult: string;
  lang: 'bn' | 'en';
  requestUrl: string | null;
  bodyKeys: string[];
  textLength: number | null;
  chunkIndex: number | null;
  chunkTotal: number | null;
  syncDeltaMs: number | null;
  at: number;
}

const createEmptyTtsDebugSnapshot = (): XonaTtsDebugSnapshot => ({
  source: 'none',
  httpStatus: null,
  audioBytes: null,
  playResult: 'idle',
  lang: 'bn',
  requestUrl: null,
  bodyKeys: [],
  textLength: null,
  chunkIndex: null,
  chunkTotal: null,
  syncDeltaMs: null,
  at: 0,
});

let lastXonaTtsAdminStatus: XonaTtsAdminStatusLog | null = null;
let lastXonaTtsDebugSnapshot: XonaTtsDebugSnapshot = createEmptyTtsDebugSnapshot();
let adminTtsLogBuffer: XonaTtsAdminStatusLog[] = [];

export function getLastXonaTtsAdminStatus(): XonaTtsAdminStatusLog | null {
  return lastXonaTtsAdminStatus;
}

export function getXonaTtsDebugSnapshot(): XonaTtsDebugSnapshot {
  return { ...lastXonaTtsDebugSnapshot };
}

function updateXonaTtsDebugSnapshot(patch: Partial<XonaTtsDebugSnapshot>): XonaTtsDebugSnapshot {
  lastXonaTtsDebugSnapshot = {
    ...lastXonaTtsDebugSnapshot,
    ...patch,
    at: Date.now(),
  };
  return { ...lastXonaTtsDebugSnapshot };
}

/** Reports active/completed TTS chunk progress (e.g. chunk 1/3) and optional text/audio sync delta. */
export function reportXonaTtsChunkProgress(
  chunkIndex: number | null,
  chunkTotal: number | null,
  syncDeltaMs?: number | null
): void {
  const snapshot = updateXonaTtsDebugSnapshot({
    chunkIndex,
    chunkTotal,
    ...(syncDeltaMs !== undefined ? { syncDeltaMs } : {}),
  });
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(XONA_TTS_DEBUG_EVENT, {
          detail: {
            ...(lastXonaTtsAdminStatus || {
              stage: 'playback' as const,
              status: 'chunk',
              reason: chunkIndex && chunkTotal ? `chunk ${chunkIndex}/${chunkTotal}` : 'idle',
              at: Date.now(),
            }),
            snapshot,
          },
        })
      );
    }
  } catch {
    // ignore event dispatch errors in non-DOM envs
  }
}

export function getXonaTtsAdminLogs(): XonaTtsAdminStatusLog[] {
  if (adminTtsLogBuffer.length > 0) return [...adminTtsLogBuffer];
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(XONA_TTS_ADMIN_LOGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          adminTtsLogBuffer = parsed
            .filter((x) => x && typeof x.reason === 'string' && typeof x.at === 'number')
            .slice(-MAX_ADMIN_TTS_LOGS);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...adminTtsLogBuffer];
}

export function clearXonaTtsAdminLogs(): void {
  lastXonaTtsAdminStatus = null;
  lastXonaTtsDebugSnapshot = createEmptyTtsDebugSnapshot();
  adminTtsLogBuffer = [];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(XONA_TTS_ADMIN_LOGS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export const XONA_TTS_DEBUG_EVENT = 'shromik-xona-tts-debug';

export function recordXonaTtsAdminStatus(
  stage: 'worker' | 'server' | 'playback',
  status: number | string,
  reason: string
): void {
  const entry: XonaTtsAdminStatusLog = { stage, status, reason, at: Date.now() };
  lastXonaTtsAdminStatus = entry;
  if (stage === 'worker') {
    if (status === 'req') {
      updateXonaTtsDebugSnapshot({
        source: 'worker',
      });
    } else {
      updateXonaTtsDebugSnapshot({
        source: 'worker',
        httpStatus: status,
        ...(typeof status === 'number' && status >= 400 ? { audioBytes: 0, playResult: reason } : {}),
      });
    }
  } else if (stage === 'server') {
    updateXonaTtsDebugSnapshot({
      source: 'server',
      httpStatus: status,
      ...(typeof status === 'number' && status >= 400 ? { audioBytes: 0, playResult: reason } : {}),
    });
  } else if (stage === 'playback') {
    const byteMatch = /\((\d+)B\)/.exec(reason);
    const parsedBytes = byteMatch ? Number(byteMatch[1]) : undefined;
    const derivedSource: XonaTtsDebugSource =
      status === 'worker_ok'
        ? 'worker'
        : status === 'server_ok'
        ? 'server'
        : status === 'cache_ok'
        ? 'cache'
        : status === 'device_fallback'
        ? 'device'
        : lastXonaTtsDebugSnapshot.source;
    updateXonaTtsDebugSnapshot({
      source: derivedSource,
      ...(parsedBytes !== undefined ? { audioBytes: parsedBytes } : {}),
      playResult: String(status === 'worker_ok' || status === 'server_ok' || status === 'cache_ok' ? 'ok' : `${status}: ${reason}`).slice(0, 96),
    });
  }
  adminTtsLogBuffer = [...getXonaTtsAdminLogs(), entry].slice(-MAX_ADMIN_TTS_LOGS);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(XONA_TTS_ADMIN_LOGS_KEY, JSON.stringify(adminTtsLogBuffer));
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(XONA_TTS_DEBUG_EVENT, {
          detail: { ...entry, snapshot: { ...lastXonaTtsDebugSnapshot } },
        })
      );
    }
  } catch {
    // ignore event dispatch errors in non-DOM envs
  }
  if (typeof console !== 'undefined') {
    console.warn(`[xona/tts] ${stage} status:`, status, reason);
  }
}

function formatSlugToMime(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const low = trimmed.toLowerCase();
  if (low.includes('/')) return trimmed;
  if (low === 'wav' || low === 'wave') return 'audio/wav';
  if (low === 'mp3' || low === 'mpeg') return 'audio/mpeg';
  if (low === 'pcm' || low === 'l16' || low === 'linear16' || low === 'raw') {
    return 'audio/L16;codec=pcm;rate=24000';
  }
  if (low === 'ogg' || low === 'opus') return 'audio/ogg';
  if (low === 'webm') return 'audio/webm';
  if (low === 'aac' || low === 'm4a' || low === 'mp4') return 'audio/mp4';
  return '';
}

function extractByteArrayBytes(val: unknown): Uint8Array | null {
  if (!val) return null;
  if (Array.isArray(val) && val.length > 64 && typeof val[0] === 'number') {
    return Uint8Array.from(val as number[]);
  }
  if (
    typeof val === 'object' &&
    (val as { type?: unknown }).type === 'Buffer' &&
    Array.isArray((val as { data?: unknown }).data)
  ) {
    const arr = (val as { data: number[] }).data;
    if (arr.length > 64) return Uint8Array.from(arr);
  }
  return null;
}

async function resolveAudioUrlCandidate(
  cleanUrl: string,
  fetchImpl?: typeof fetch
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (!cleanUrl) return null;
  if (/^data:audio\/[^;]+;base64,/i.test(cleanUrl)) {
    const mimePart = cleanUrl.slice(5).split(';')[0].trim() || 'audio/wav';
    const dataBytes = base64ToBytes(cleanUrl);
    if (dataBytes.byteLength > 64) {
      return normalizePlayableAudioPayload(dataBytes, mimePart);
    }
    return null;
  }
  if (isSafeHttpsGatewayUrl(cleanUrl)) {
    try {
      const doFetch = fetchImpl || fetch;
      const audioResp = await doFetch(cleanUrl, { method: 'GET' });
      if (audioResp.ok) {
        const blob = await audioResp.blob();
        if (blob && blob.size > 64) {
          const ab = await blob.arrayBuffer();
          return normalizePlayableAudioPayload(
            new Uint8Array(ab),
            blob.type || audioResp.headers.get('content-type') || 'audio/wav'
          );
        }
      }
    } catch {
      // fall through
    }
  }
  return null;
}

async function decodeTtsJsonContainer(
  json: Record<string, unknown>,
  fetchImpl?: typeof fetch
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const containers: Array<Record<string, unknown>> = [json];
  for (const nestedKey of ['result', 'data', 'payload', 'output', 'response', 'audio']) {
    const candidate = json[nestedKey];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const rec = candidate as Record<string, unknown>;
      if (rec.type !== 'Buffer') {
        containers.push(rec);
      }
    }
  }

  const candidateInline = (() => {
    const cands = Array.isArray(json.candidates) ? json.candidates : [];
    for (const c of cands) {
      const parts = (c as { content?: { parts?: Array<{ inlineData?: { data?: unknown; mimeType?: unknown }; inline_data?: { data?: unknown; mime_type?: unknown } }> } })?.content?.parts;
      if (!Array.isArray(parts)) continue;
      for (const p of parts) {
        if (typeof p?.inlineData?.data === 'string') {
          return { data: p.inlineData.data, mimeType: p.inlineData.mimeType };
        }
        if (typeof p?.inline_data?.data === 'string') {
          return { data: p.inline_data.data, mimeType: p.inline_data.mime_type };
        }
      }
    }
    return null;
  })();

  let explicitRate: number | undefined;
  let mimeRaw = '';
  for (const box of containers) {
    if (!mimeRaw) {
      mimeRaw =
        (typeof box.mime === 'string' && box.mime.trim()) ||
        (typeof box.mimeType === 'string' && box.mimeType.trim()) ||
        (typeof box.mime_type === 'string' && box.mime_type.trim()) ||
        (typeof box.contentType === 'string' && box.contentType.trim()) ||
        (typeof box.content_type === 'string' && box.content_type.trim()) ||
        formatSlugToMime(box.format) ||
        formatSlugToMime(box.codec) ||
        '';
    }
    if (!explicitRate) {
      const rateNum = Number(box.sampleRate ?? box.sample_rate ?? box.rate);
      if (Number.isFinite(rateNum) && rateNum >= 8000 && rateNum <= 96_000) {
        explicitRate = rateNum;
      }
    }
  }
  if (!mimeRaw && typeof candidateInline?.mimeType === 'string' && candidateInline.mimeType.trim()) {
    mimeRaw = candidateInline.mimeType.trim();
  }
  if (!mimeRaw) mimeRaw = 'audio/wav';

  // 1) URL fields (top-level or nested)
  for (const box of containers) {
    for (const urlKey of [
      'audioUrl',
      'audio_url',
      'url',
      'audioSrc',
      'audio_src',
      'src',
      'fileUrl',
      'file_url',
      'mp3Url',
      'wavUrl',
      'link',
      'href',
    ]) {
      const val = box[urlKey];
      if (typeof val === 'string' && val.trim()) {
        const resolved = await resolveAudioUrlCandidate(val.trim(), fetchImpl);
        if (resolved) return resolved;
      }
    }
  }

  // 2) Byte-array / serialized Buffer fields
  for (const box of containers) {
    for (const arrKey of ['audio', 'pcm', 'wav', 'bytes', 'data', 'audioBytes']) {
      const arrBytes = extractByteArrayBytes(box[arrKey]);
      if (arrBytes) {
        return normalizePlayableAudioPayload(arrBytes, mimeRaw, explicitRate);
      }
    }
  }

  // 3) Base64 audio fields (top-level, nested, or Gemini inlineData)
  let b64Raw = '';
  for (const box of containers) {
    for (const b64Key of [
      'audioBase64',
      'audio_base64',
      'audioContent',
      'audio_content',
      'audioData',
      'audio_data',
      'audio',
      'base64',
      'b64',
      'pcm',
      'wav',
      'mp3',
      'sound',
      'voice',
      'speech',
      'content',
      'bytes',
      'data',
    ]) {
      const val = box[b64Key];
      if (typeof val === 'string' && val.trim().length > 24) {
        b64Raw = val.trim();
        break;
      }
    }
    if (b64Raw) break;
  }
  if (!b64Raw && typeof candidateInline?.data === 'string' && candidateInline.data.trim()) {
    b64Raw = candidateInline.data.trim();
  }
  if (!b64Raw) return null;

  let rawBytes: Uint8Array;
  try {
    rawBytes = base64ToBytes(b64Raw);
  } catch {
    return null;
  }
  if (rawBytes.byteLength <= 64) return null;

  // If data URL prefix inside base64 carried its own MIME, prefer it when mimeRaw was default
  const dataPrefixMatch = /^data:(audio\/[^;]+);base64,/i.exec(b64Raw);
  const finalMime =
    dataPrefixMatch?.[1] && mimeRaw === 'audio/wav' ? dataPrefixMatch[1].trim() : mimeRaw;

  return normalizePlayableAudioPayload(rawBytes, finalMime, explicitRate);
}

export async function decodeTtsAudioResponse(
  resp: Response,
  fetchImpl?: typeof fetch
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  const headerMime = resp.headers.get('x-audio-mime') || ct;

  // 1) Binary / Blob audio stream
  if (ct.startsWith('audio/') || ct.startsWith('application/octet-stream')) {
    const ab = await resp.arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (bytes.byteLength > 64) {
      return normalizePlayableAudioPayload(bytes, headerMime || 'audio/wav');
    }
    return null;
  }

  // Never treat SPA HTML pages (e.g. Firebase rewrite to index.html) as audio
  if (ct.includes('text/html')) return null;

  // 2) JSON response (base64 OR safe audio URL OR nested Gemini/Worker shape OR data URL string)
  const rawText = await resp.text().catch(() => '');
  if (!rawText) return null;
  const trimmedRaw = rawText.trim();
  if (trimmedRaw.startsWith('<')) return null;

  if (/^data:audio\/[^;]+;base64,/i.test(trimmedRaw)) {
    return await resolveAudioUrlCandidate(trimmedRaw, fetchImpl);
  }

  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(trimmedRaw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!json || typeof json !== 'object') return null;

  return await decodeTtsJsonContainer(json, fetchImpl);
}

function linkTimeoutSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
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
    didTimeout: () => timedOut && !outerSignal?.aborted,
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
  retry502DelayMs?: number;
}): Promise<
  | ({ ok: true } & XonaTtsAudioPayload)
  | {
      ok: false;
      aborted?: boolean;
      reason: 'empty' | 'aborted' | 'offline' | 'unavailable';
      detailReason?: string;
      spokenText: string;
    }
> {
  const spokenText = prepareSpokenTextForTts(params.text, params.lang);
  if (!spokenText) {
    return { ok: false, reason: 'empty', detailReason: 'empty', spokenText: '' };
  }
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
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
    return { ok: false, reason: 'offline', detailReason: 'offline', spokenText };
  }

  const doFetch = params.fetchImpl || fetch;
  const cleanWorker = normalizeXonaWorkerBaseUrl(params.workerUrl);
  const retry502DelayMs =
    typeof params.retry502DelayMs === 'number' && params.retry502DelayMs >= 0
      ? params.retry502DelayMs
      : WORKER_TTS_502_RETRY_DELAY_MS;

  const runCoreFetch = async (
    effectiveSignal?: AbortSignal
  ): Promise<
    | ({ ok: true } & XonaTtsAudioPayload)
    | {
        ok: false;
        aborted?: boolean;
        reason: 'empty' | 'aborted' | 'offline' | 'unavailable';
        detailReason?: string;
        spokenText: string;
      }
  > => {
    let lastDetailReason = 'worker_unreachable';

    // Prompt 118: Call Cloudflare Worker FIRST with exact URL, header, and { text, lang } body:
    // POST {workerUrl}/xona/tts, Content-Type: application/json, body {"text": spokenText, "lang": "bn"|"en"}
    // No extra Accept header (matches Worker CORS allow-headers), no /api prefix, no trailing slash duplication.
    // Retry once on HTTP 502 after 1s before cooldown/fallback (Gemini TTS intermittent).
    if (
      cleanWorker &&
      (params.bypassWorkerCooldown || Date.now() > directWorkerTtsCooldownUntil)
    ) {
      const workerTtsUrl = `${cleanWorker}/xona/tts`;
      const workerPayload = { text: spokenText, lang: params.lang };
      const workerBodyKeys = Object.keys(workerPayload);
      const workerBodyJson = JSON.stringify(workerPayload);

      updateXonaTtsDebugSnapshot({
        source: 'worker',
        lang: params.lang,
        requestUrl: workerTtsUrl,
        bodyKeys: workerBodyKeys,
        textLength: spokenText.length,
      });
      recordXonaTtsAdminStatus(
        'worker',
        'req',
        `POST ${workerTtsUrl} keys=[${workerBodyKeys.join(',')}] len=${spokenText.length} lang=${params.lang}`
      );

      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (effectiveSignal?.aborted) {
          return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
        }
        const linked = linkTimeoutSignal(effectiveSignal, WORKER_TTS_TIMEOUT_MS);
        let shouldRetry502 = false;
        try {
          const resp = await doFetch(workerTtsUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: workerBodyJson,
            signal: linked.signal,
          });
          if (effectiveSignal?.aborted) {
            return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
          }
          if (resp.ok) {
            const decoded = await decodeTtsAudioResponse(resp.clone(), doFetch);
            if (decoded) {
              directWorkerTtsCooldownUntil = 0;
              saveCachedAudio(cacheKey, spokenText, decoded);
              updateXonaTtsDebugSnapshot({
                source: 'worker',
                httpStatus: resp.status,
                audioBytes: decoded.bytes.byteLength,
              });
              recordXonaTtsAdminStatus(
                'worker',
                resp.status,
                `worker_ok ${decoded.mimeType} (${decoded.bytes.byteLength}B) try=${attempt + 1}`
              );
              return {
                ok: true,
                bytes: decoded.bytes,
                mimeType: decoded.mimeType,
                source: 'worker',
                spokenText,
              };
            }
            // Inspect non-audio JSON keys/error gracefully without exposing raw text to user UI
            let reasonSlug = 'invalid_audio_payload';
            let diagDetail = '';
            try {
              const parsedErr = (await resp.json()) as Record<string, unknown>;
              if (parsedErr && typeof parsedErr === 'object') {
                const keys = Object.keys(parsedErr).slice(0, 5).join(',');
                if (typeof parsedErr.error === 'string' && parsedErr.error.trim()) {
                  reasonSlug = 'worker_error_json';
                  diagDetail = `keys:${keys} (${parsedErr.error.trim().slice(0, 48)})`;
                } else if (parsedErr.ok === false) {
                  reasonSlug = 'worker_error_json';
                  diagDetail = keys ? `keys:${keys}` : '';
                } else if (keys) {
                  diagDetail = `keys:${keys}`;
                }
              }
            } catch {
              // ignore non-JSON
            }
            recordXonaTtsAdminStatus(
              'worker',
              resp.status,
              diagDetail ? `${reasonSlug} [${diagDetail}]` : reasonSlug
            );
            lastDetailReason = reasonSlug;
            directWorkerTtsCooldownUntil = Date.now() + 60_000;
          } else {
            let errSnippet = '';
            try {
              const ctErr = (resp.headers.get('content-type') || '').toLowerCase();
              if (ctErr.includes('application/json')) {
                const parsedErr = (await resp.json()) as { error?: unknown; detail?: unknown };
                const rawMsg =
                  typeof parsedErr?.detail === 'string' && parsedErr.detail.trim()
                    ? parsedErr.detail.trim()
                    : typeof parsedErr?.error === 'string'
                    ? parsedErr.error.trim()
                    : '';
                if (rawMsg) errSnippet = `: ${rawMsg.slice(0, 64)}`;
              }
            } catch {
              // ignore error body read failure
            }
            const retrySuffix = attempt === 0 && resp.status === 502 ? ' (retry_1)' : ` (try=${attempt + 1})`;
            recordXonaTtsAdminStatus(
              'worker',
              resp.status,
              `worker_http_${resp.status}${errSnippet}${retrySuffix}`
            );
            lastDetailReason = `worker_http_${resp.status}`;
            if (resp.status === 502 && attempt === 0 && !effectiveSignal?.aborted) {
              shouldRetry502 = true;
            } else if (
              resp.status === 404 ||
              resp.status === 405 ||
              resp.status === 501 ||
              resp.status === 502 ||
              resp.status === 503 ||
              resp.status === 504
            ) {
              directWorkerTtsCooldownUntil = Date.now() + 60_000;
            }
          }
        } catch {
          if (effectiveSignal?.aborted) {
            return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
          }
          const didTimeOut = linked.didTimeout();
          lastDetailReason = didTimeOut ? 'worker_timeout' : 'network_or_cors';
          if (didTimeOut) {
            directWorkerTtsCooldownUntil = Date.now() + 30_000;
          }
          recordXonaTtsAdminStatus('worker', 'network', lastDetailReason);
        } finally {
          linked.cleanup();
        }
        if (shouldRetry502) {
          if (retry502DelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, retry502DelayMs));
          }
          continue;
        }
        break;
      }
    }

    // 2. Same-origin /api/xona/tts LAST ONLY (never before Worker, 3s max timeout).
    // Skip completely on Firebase Hosting (*.web.app / *.firebaseapp.com) where it 503/timeouts or rewrites to SPA HTML.
    const isFirebaseHostingHost =
      !params.fetchImpl &&
      typeof window !== 'undefined' &&
      Boolean(window.location?.hostname) &&
      (window.location.hostname.endsWith('.web.app') ||
        window.location.hostname.endsWith('.firebaseapp.com'));
    if (
      !isFirebaseHostingHost &&
      !effectiveSignal?.aborted &&
      (!serverTtsSpaFallback || Boolean(params.fetchImpl)) &&
      (params.bypassWorkerCooldown || Date.now() > serverTtsCooldownUntil)
    ) {
      const linked = linkTimeoutSignal(effectiveSignal, SERVER_TTS_TIMEOUT_MS);
      try {
        const resp = await doFetch('/api/xona/tts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, audio/wav, audio/mpeg',
          },
          body: JSON.stringify({
            text: spokenText,
            lang: params.lang,
            workerUrl: cleanWorker || undefined,
          }),
          signal: linked.signal,
        });
        if (effectiveSignal?.aborted) {
          return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
        }
        if (resp.ok) {
          const ctLower = (resp.headers.get('content-type') || '').toLowerCase();
          if (ctLower.includes('text/html')) {
            // Firebase Hosting SPA fallback rewrites /api/xona/tts -> index.html
            if (!params.fetchImpl) {
              serverTtsSpaFallback = true;
            }
            recordXonaTtsAdminStatus('server', resp.status, 'spa_html_fallback');
            if (lastDetailReason === 'worker_unreachable') {
              lastDetailReason = 'server_unavailable';
            }
          } else {
            const decoded = await decodeTtsAudioResponse(resp, doFetch);
            if (decoded) {
              serverTtsCooldownUntil = 0;
              saveCachedAudio(cacheKey, spokenText, decoded);
              recordXonaTtsAdminStatus(
                'server',
                resp.status,
                `ok lang=${params.lang} ${decoded.mimeType} (${decoded.bytes.byteLength}B)`
              );
              return {
                ok: true,
                bytes: decoded.bytes,
                mimeType: decoded.mimeType,
                source: 'server_gemini',
                spokenText,
              };
            }
            serverTtsCooldownUntil = Date.now() + 30_000;
            recordXonaTtsAdminStatus('server', resp.status, 'invalid_audio_payload');
            lastDetailReason = 'invalid_audio_payload';
          }
        } else if (resp.status !== 404 || lastDetailReason === 'worker_unreachable') {
          let serverReason = '';
          try {
            const errJson = (await resp.json()) as { reason?: unknown; error?: unknown };
            if (typeof errJson?.reason === 'string' && errJson.reason.trim()) {
              serverReason = errJson.reason.trim();
            }
          } catch {
            // ignore non-JSON error body
          }
          if (
            resp.status === 500 ||
            resp.status === 502 ||
            resp.status === 503 ||
            resp.status === 504
          ) {
            serverTtsCooldownUntil = Date.now() + 30_000;
          }
          recordXonaTtsAdminStatus('server', resp.status, serverReason || `http_${resp.status}`);
          lastDetailReason = serverReason || `http_${resp.status}`;
        }
      } catch {
        if (effectiveSignal?.aborted) {
          return { ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText };
        }
        if (linked.didTimeout()) {
          serverTtsCooldownUntil = Date.now() + 30_000;
          lastDetailReason = 'server_timeout_3s';
          recordXonaTtsAdminStatus('server', 'timeout', 'server_timeout_3s');
        } else if (lastDetailReason === 'worker_unreachable') {
          lastDetailReason = 'network_or_cors';
        }
      } finally {
        linked.cleanup();
      }
    }

    return {
      ok: false,
      reason: 'unavailable',
      detailReason: lastDetailReason,
      spokenText,
    };
  };

  // Deduplicate concurrent live prefetch + playback calls for the exact same sentence
  if (!params.fetchImpl) {
    let shared = inFlightTtsRequests.get(cacheKey);
    if (!shared) {
      shared = runCoreFetch(undefined).finally(() => {
        if (inFlightTtsRequests.get(cacheKey) === shared) {
          inFlightTtsRequests.delete(cacheKey);
        }
      });
      inFlightTtsRequests.set(cacheKey, shared);
    }
    if (!params.signal) return shared;
    return await new Promise((resolve) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, aborted: true, reason: 'aborted', detailReason: 'aborted', spokenText });
      };
      if (params.signal!.aborted) {
        onAbort();
        return;
      }
      params.signal!.addEventListener('abort', onAbort, { once: true });
      void shared!.then((res) => {
        params.signal?.removeEventListener('abort', onAbort);
        if (settled) return;
        settled = true;
        resolve(res);
      });
    });
  }

  return runCoreFetch(params.signal);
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

/**
 * Direct HTMLAudioElement blob URL player using the gesture-unlocked `<audio>` element.
 * Returns explicit blocked/error diagnostics so caller either switches immediately
 * to device Bangla speechSynthesis or surfaces the exact error in Admin.
 */
async function playAudioBytesDetailed(
  opts: PlayAudioBytesOptions
): Promise<{ ok: boolean; reason?: 'playback_blocked' | 'playback_error'; exactError?: string }> {
  if (
    typeof window === 'undefined' ||
    typeof Audio === 'undefined' ||
    typeof URL === 'undefined' ||
    opts.signal?.aborted
  ) {
    return { ok: false, reason: 'playback_error', exactError: 'audio_api_unavailable' };
  }

  const normalized = normalizePlayableAudioPayload(opts.bytes, opts.mimeType);

  const htmlResult = await new Promise<{
    ok: boolean;
    blocked?: boolean;
    formatFailed?: boolean;
    exactError?: string;
  }>((resolve) => {
    let objectUrl = '';
    let audio: HTMLAudioElement | null = null;
    let usingSharedEl = false;
    let settled = false;
    let watchdogTimer: number | null = null;
    let started = false;
    let startNotified = false;

    const notifyStarted = () => {
      started = true;
      if (!startNotified && !settled && !opts.signal?.aborted) {
        startNotified = true;
        opts.onStart?.();
      }
    };

    const cleanup = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort);
      }
      if (usingSharedEl) {
        sharedPlaybackActive = false;
      }
      if (audio) {
        try {
          audio.onended = null;
          audio.onerror = null;
          audio.onloadedmetadata = null;
          audio.ontimeupdate = null;
          audio.onplaying = null;
          audio.pause?.();
          if (usingSharedEl) {
            audio.src = SILENT_WAV_DATA_URI;
          } else {
            audio.removeAttribute?.('src');
          }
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

    const finish = (res: {
      ok: boolean;
      blocked?: boolean;
      formatFailed?: boolean;
      exactError?: string;
    }) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };

    const onAbort = () => finish({ ok: false });

    const scheduleWatchdog = (ms: number, resolveOkOnTimeout: boolean | (() => boolean)) => {
      if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);
      watchdogTimer = window.setTimeout(() => {
        const okVal =
          typeof resolveOkOnTimeout === 'function' ? resolveOkOnTimeout() : resolveOkOnTimeout;
        finish({
          ok: okVal,
          exactError: okVal ? undefined : 'audio_watchdog_timeout',
        });
      }, ms);
    };

    try {
      const safeRate = clampXonaVoiceRate(opts.rate);
      const safeBytes = new Uint8Array(normalized.bytes.byteLength);
      safeBytes.set(normalized.bytes);
      const blob = new Blob([safeBytes], { type: normalized.mimeType || 'audio/wav' });
      objectUrl = URL.createObjectURL(blob);

      if (sharedGestureAudioEl && !(sharedGestureAudioEl instanceof Audio)) {
        sharedGestureAudioEl = null;
        gestureAudioElUnlocked = false;
      }
      if (sharedGestureAudioEl) {
        audio = sharedGestureAudioEl;
        usingSharedEl = true;
        sharedPlaybackActive = true;
      } else {
        audio = new Audio();
        sharedGestureAudioEl = audio;
        usingSharedEl = true;
        sharedPlaybackActive = true;
      }

      silentPrimeSeq += 1;
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.ontimeupdate = null;
        audio.onplaying = null;
        audio.pause?.();
      } catch {
        // ignore pre-reset errors
      }

      audio.muted = false;
      audio.volume = 1;
      audio.playbackRate = safeRate;
      audio.preload = 'auto';
      (audio as unknown as { playsInline?: boolean }).playsInline = true;
      audio.setAttribute?.('playsinline', 'true');

      if (opts.signal) {
        if (opts.signal.aborted) {
          finish({ ok: false });
          return;
        }
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }

      let playInvokedAt = Date.now();
      audio.onended = () => {
        const elapsedMs = Date.now() - playInvokedAt;
        if (
          normalized.bytes.byteLength > 2000 &&
          elapsedMs < 35 &&
          Number(audio?.currentTime || 0) < 0.05
        ) {
          finish({ ok: false, formatFailed: true, exactError: 'audio_instant_empty_end' });
          return;
        }
        finish({ ok: true });
      };
      audio.onerror = () => {
        const mediaErr = (audio as { error?: { code?: number; message?: string } } | null)?.error;
        const codeStr = mediaErr?.code ? `MEDIA_ERR_${mediaErr.code}` : 'audio_element_error';
        finish({
          ok: false,
          formatFailed: !started,
          exactError: mediaErr?.message ? `${codeStr}: ${mediaErr.message}` : codeStr,
        });
      };
      audio.onplaying = () => {
        if (!settled) notifyStarted();
      };
      audio.onloadedmetadata = () => {
        if (!audio || settled) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          const tightMs = Math.min(
            90_000,
            Math.max(2000, Math.ceil((audio.duration / safeRate) * 1000) + 2500)
          );
          scheduleWatchdog(tightMs, () => started);
        }
      };
      audio.ontimeupdate = () => {
        if (!audio || settled) return;
        if (audio.currentTime > 0 && !started) {
          notifyStarted();
        }
        if (
          Number.isFinite(audio.duration) &&
          audio.duration > 0.25 &&
          audio.currentTime >= audio.duration - 0.04
        ) {
          finish({ ok: true });
        }
      };

      // Assign blob URL and reset position without calling load() so mobile gesture unlock stays intact
      audio.src = objectUrl;
      try {
        if (Number.isFinite(audio.currentTime)) audio.currentTime = 0;
      } catch {
        // ignore reset errors before metadata ready
      }

      const estMs = Math.min(
        90_000,
        Math.max(12_000, Math.ceil((normalized.bytes.byteLength / 16) / safeRate) + 4000)
      );
      scheduleWatchdog(estMs, false);

      let retriedPlayOnce = false;
      const attemptAudioPlay = () => {
        playInvokedAt = Date.now();
        const playPromise = audio!.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              gestureAudioElUnlocked = true;
              if (audio) {
                audio.muted = false;
                audio.volume = 1;
              }
              notifyStarted();
            })
            .catch((err: unknown) => {
              if (!retriedPlayOnce && !settled && !opts.signal?.aborted && audio) {
                retriedPlayOnce = true;
                try {
                  audio.muted = false;
                  audio.volume = 1;
                  if (Number.isFinite(audio.currentTime)) audio.currentTime = 0;
                } catch {
                  // ignore retry prep errors
                }
                setTimeout(() => {
                  if (!settled && !opts.signal?.aborted && audio) {
                    attemptAudioPlay();
                  }
                }, 40);
                return;
              }
              const name = (err as { name?: string })?.name || 'Error';
              const message = (err as { message?: string })?.message || '';
              const detail = message ? `${name}: ${message}` : name;
              if (name === 'NotAllowedError') {
                finish({ ok: false, blocked: true, exactError: detail });
              } else {
                finish({ ok: false, formatFailed: true, exactError: detail });
              }
            });
        } else {
          gestureAudioElUnlocked = true;
          notifyStarted();
        }
      };
      attemptAudioPlay();
    } catch (err: unknown) {
      const detail = err instanceof Error ? `${err.name}: ${err.message}` : 'audio_setup_error';
      finish({ ok: false, formatFailed: true, exactError: detail });
    }
  });

  if (htmlResult.ok) return { ok: true };
  if (opts.signal?.aborted) return { ok: false };

  const detail = htmlResult.exactError || (htmlResult.blocked ? 'NotAllowedError' : 'playback_error');
  if (htmlResult.blocked) {
    recordXonaTtsAdminStatus('playback', 'blocked', detail);
    return { ok: false, reason: 'playback_blocked', exactError: detail };
  }
  recordXonaTtsAdminStatus('playback', 'error', detail);
  return { ok: false, reason: 'playback_error', exactError: detail };
}

/** Plays audio bytes directly via HTMLAudioElement blob URL cleanly. */
export async function playAudioBytesInBrowser(opts: PlayAudioBytesOptions): Promise<boolean> {
  const res = await playAudioBytesDetailed(opts);
  return res.ok;
}

let activeDeviceUtterance: SpeechSynthesisUtterance | null = null;

async function speakViaDeviceSynthesisDetailed(
  opts: SpeakSynthesisOptions
): Promise<{ ok: boolean; errorCode?: string }> {
  return await new Promise((resolve) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined' ||
      (!opts.voice && !opts.nativeLocale && opts.lang !== 'bn' && opts.lang !== 'en') ||
      opts.signal?.aborted
    ) {
      resolve({ ok: false, errorCode: opts.signal?.aborted ? 'aborted' : 'speech_api_unavailable' });
      return;
    }

    let settled = false;
    let started = false;
    let watchdogTimer: number | null = null;
    let startGuardTimer: number | null = null;
    let cancelDelayTimer: number | null = null;
    let resumeKeepAliveTimer: number | null = null;
    let resumeUnstickTimer: number | null = null;

    const cleanup = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (startGuardTimer !== null) {
        window.clearTimeout(startGuardTimer);
        startGuardTimer = null;
      }
      if (cancelDelayTimer !== null) {
        window.clearTimeout(cancelDelayTimer);
        cancelDelayTimer = null;
      }
      if (resumeKeepAliveTimer !== null) {
        window.clearInterval(resumeKeepAliveTimer);
        resumeKeepAliveTimer = null;
      }
      if (resumeUnstickTimer !== null) {
        window.clearTimeout(resumeUnstickTimer);
        resumeUnstickTimer = null;
      }
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort);
      }
      activeDeviceUtterance = null;
    };

    const finish = (ok: boolean, errorCode?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ok, errorCode });
    };

    const onAbort = () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      finish(false, 'aborted');
    };

    try {
      const utter = new SpeechSynthesisUtterance(opts.text);
      if (opts.voice) {
        utter.voice = opts.voice;
        utter.lang = opts.voice.lang || opts.nativeLocale || (opts.lang === 'bn' ? 'bn-BD' : 'en-US');
      } else {
        utter.lang = opts.nativeLocale || (opts.lang === 'bn' ? 'bn-BD' : 'en-US');
      }
      utter.rate = clampXonaVoiceRate(opts.rate);
      utter.pitch = opts.pitch;
      utter.volume = 1;
      activeDeviceUtterance = utter;

      if (opts.signal) {
        if (opts.signal.aborted) {
          finish(false, 'aborted');
          return;
        }
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }

      let speakInvokedAt = 0;
      utter.onstart = () => {
        started = true;
        if (startGuardTimer !== null) {
          window.clearTimeout(startGuardTimer);
          startGuardTimer = null;
        }
        if (!settled && !opts.signal?.aborted) {
          opts.onStart?.();
        }
      };
      utter.onend = () => {
        const elapsed = speakInvokedAt ? Date.now() - speakInvokedAt : 0;
        if (!started && opts.text.length >= 8 && elapsed > 0 && elapsed < 40) {
          finish(false, 'instant_silent_end');
          return;
        }
        finish(true);
      };
      utter.onerror = (evt: unknown) => {
        const errCode = String((evt as { error?: unknown } | null)?.error || 'synthesis_error');
        finish(false, errCode);
      };

      const watchdogMs = Math.min(26_000, Math.max(4500, opts.text.length * 145));
      watchdogTimer = window.setTimeout(() => finish(false, 'synthesis_timeout'), watchdogMs);

      const beginSpeak = () => {
        if (settled || opts.signal?.aborted) return;
        const startGuardMs = 4500;
        startGuardTimer = window.setTimeout(() => {
          if (!started && !settled) {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            finish(false, 'start_timeout');
          }
        }, startGuardMs);

        resumeUnstickTimer = window.setTimeout(() => {
          try {
            if (!settled && window.speechSynthesis.paused) {
              window.speechSynthesis.resume();
            }
          } catch {
            // ignore
          }
        }, 140);

        if (!opts.voice?.localService) {
          resumeKeepAliveTimer = window.setInterval(() => {
            try {
              if (window.speechSynthesis.paused) {
                window.speechSynthesis.resume();
              }
            } catch {
              // ignore
            }
          }, 9_500);
        }

        speakInvokedAt = Date.now();
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(utter);
      };

      const needsCancel = Boolean(
        window.speechSynthesis.speaking || window.speechSynthesis.pending
      );
      if (needsCancel) {
        window.speechSynthesis.cancel();
        // Yield briefly after cancel() so Chromium does not cancel the newly queued utterance
        cancelDelayTimer = window.setTimeout(beginSpeak, 35);
      } else {
        beginSpeak();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'speak_throw';
      finish(false, msg || 'speak_throw');
    }
  });
}

/** Speaks via browser SpeechSynthesisVoice (or native bn-BD locale when Android WebView returns empty getVoices()). */
export async function speakViaDeviceSynthesis(opts: SpeakSynthesisOptions): Promise<boolean> {
  const res = await speakViaDeviceSynthesisDetailed(opts);
  return res.ok;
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
  onMissingBnVoiceTextOnly?: (reason?: string) => void;
  // Optional dependency overrides for unit tests
  fetchImpl?: typeof fetch;
  isOnline?: boolean;
  bypassWorkerCooldown?: boolean;
  preferFastDeviceFallback?: boolean;
  callRemoteBudgetMs?: number;
  allowNativeBnWithoutListedVoice?: boolean;
  playAudioBytesImpl?: (opts: PlayAudioBytesOptions) => Promise<boolean>;
  speakSynthesisImpl?: (opts: SpeakSynthesisOptions) => Promise<boolean>;
}): Promise<XonaTtsPlaybackResult> {
  // Prompt 113 HARD RULE: NEVER route Bengali text to English device voice or English accent!
  // Exclude currency symbol ৳ (U+09F3) so English phrases like "Your overtime pay is ৳128." stay English.
  const hasBengaliLettersOrDigits = (s: string) => /[\u0985-\u09B9\u09CE\u09DC-\u09DF\u09E6-\u09EF]/.test(s);
  const effectiveLang: 'bn' | 'en' = hasBengaliLettersOrDigits(params.text || '')
    ? 'bn'
    : params.lang;
  const spokenText = prepareSpokenTextForTts(params.text, effectiveLang);
  if (!spokenText) {
    return { ok: false, used: 'text_only', spokenText: '', reason: 'empty' };
  }
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, used: 'text_only', spokenText, reason: 'aborted' };
  }

  const profileId = effectiveLang === 'bn' && params.profileId === 'warm_female_en'
    ? 'soft_female_bn'
    : params.profileId || 'soft_female_bn';
  const profile =
    XONA_VOICE_OPTIONS.find((v) => v.id === profileId) || XONA_VOICE_OPTIONS[0];
  const rate = clampXonaVoiceRate(params.rate ?? profile.rate);
  let cachedVoices: SpeechSynthesisVoice[] | null = params.voices ? [...params.voices] : null;
  const ensureDeviceVoicesLoaded = async (): Promise<SpeechSynthesisVoice[]> => {
    if (params.voices && params.voices.length > 0) return params.voices;
    if (cachedVoices && cachedVoices.length > 0) return cachedVoices;
    let list =
      typeof window !== 'undefined' && 'speechSynthesis' in window
        ? window.speechSynthesis.getVoices() || []
        : [];
    if (
      (!params.voices || params.voices.length === 0) &&
      list.length === 0 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      !params.signal?.aborted
    ) {
      await new Promise<void>((resolve) => {
        let done = false;
        const finishWait = () => {
          if (done) return;
          done = true;
          window.speechSynthesis.removeEventListener?.('voiceschanged', finishWait);
          resolve();
        };
        const waitMs = params.preferFastDeviceFallback ? 120 : 250;
        window.speechSynthesis.addEventListener?.('voiceschanged', finishWait, { once: true });
        setTimeout(finishWait, waitMs);
      });
      list = window.speechSynthesis.getVoices() || [];
    }
    cachedVoices = list;
    return list;
  };

  const customPlayAudio = params.playAudioBytesImpl;
  const customSpeakSynth = params.speakSynthesisImpl;

  const trySpeakSynth = async (
    opts: SpeakSynthesisOptions
  ): Promise<{ ok: boolean; errorCode?: string }> => {
    if (customSpeakSynth) {
      const ok = await customSpeakSynth(opts);
      return { ok, errorCode: ok ? undefined : 'synthesis_error' };
    }
    return await speakViaDeviceSynthesisDetailed(opts);
  };

  const tryPlayFetchedAudio = async (
    bytes: Uint8Array,
    mimeType: string
  ): Promise<{ ok: boolean; reason?: 'playback_blocked' | 'playback_error'; exactError?: string }> => {
    if (customPlayAudio) {
      const ok = await customPlayAudio({
        bytes,
        mimeType,
        rate,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      return { ok, reason: ok ? undefined : 'playback_error' };
    }
    return await playAudioBytesDetailed({
      bytes,
      mimeType,
      rate,
      signal: params.signal,
      onStart: params.onAudioStart,
    });
  };

  // Track active language & reset per-attempt audioBytes cleanly in debug telemetry
  updateXonaTtsDebugSnapshot({
    lang: effectiveLang === 'en' && !hasBengaliLettersOrDigits(spokenText) ? 'en' : 'bn',
    audioBytes: null,
  });

  // English path: fast device English female voice first, then Worker/Server blob URL
  if (effectiveLang === 'en' && !hasBengaliLettersOrDigits(spokenText)) {
    const enVoices = await ensureDeviceVoicesLoaded();
    const enVoice = pickXonaFemaleVoice(
      enVoices,
      profileId,
      'en',
      params.preferredDeviceVoice
    );
    if (enVoice) {
      const spoke = await trySpeakSynth({
        text: spokenText,
        lang: 'en',
        voice: enVoice,
        rate,
        pitch: profile.pitch,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: 'device_en', spokenText, reason: 'aborted' };
      }
      if (spoke.ok) {
        recordXonaTtsAdminStatus('playback', 'device_fallback', `device_fallback (${enVoice.lang})`);
        return { ok: true, used: 'device_en', spokenText };
      }
      if (spoke.errorCode) {
        recordXonaTtsAdminStatus('playback', spoke.errorCode === 'not-allowed' ? 'blocked' : 'synth_err', `speechSynthesis: ${spoke.errorCode}`);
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
      return { ok: false, aborted: true, used: 'text_only', spokenText, reason: 'aborted' };
    }
    if (fetchedEn.ok) {
      updateXonaTtsDebugSnapshot({
        source:
          fetchedEn.source === 'worker'
            ? 'worker'
            : fetchedEn.source === 'server_gemini'
            ? 'server'
            : 'cache',
        audioBytes: fetchedEn.bytes.byteLength,
      });
      const played = await tryPlayFetchedAudio(fetchedEn.bytes, fetchedEn.mimeType);
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: fetchedEn.source, spokenText, reason: 'aborted' };
      }
      if (played.ok) {
        const okTag =
          fetchedEn.source === 'worker'
            ? 'worker_ok'
            : fetchedEn.source === 'server_gemini'
            ? 'server_ok'
            : 'cache_ok';
        recordXonaTtsAdminStatus('playback', okTag, `${okTag} en <audio> (${fetchedEn.bytes.byteLength}B)`);
        return { ok: true, used: fetchedEn.source, spokenText };
      }
      recordXonaTtsAdminStatus('playback', played.reason || 'error', played.exactError || 'en_audio_play_failed');
    }

    // Native English device fallback when Worker fails, <audio> is blocked/fails, or no listed en voice matched above
    if (
      !params.signal?.aborted &&
      (customSpeakSynth ||
        (typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          typeof SpeechSynthesisUtterance === 'function'))
    ) {
      const spokeNativeEn = await trySpeakSynth({
        text: spokenText,
        lang: 'en',
        voice: null,
        nativeLocale: 'en-US',
        rate,
        pitch: profile.pitch,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (spokeNativeEn.ok) {
        recordXonaTtsAdminStatus('playback', 'device_fallback', 'device_fallback (native en-US)');
        return { ok: true, used: 'device_en', spokenText };
      }
      if (spokeNativeEn.errorCode) {
        recordXonaTtsAdminStatus('playback', spokeNativeEn.errorCode === 'not-allowed' ? 'blocked' : 'synth_err', `en speechSynthesis: ${spokeNativeEn.errorCode}`);
      }
    }

    const enErr = fetchedEn.ok
      ? 'en_audio_play_failed'
      : fetchedEn.detailReason || fetchedEn.reason || 'en_tts_unavailable';
    recordXonaTtsAdminStatus('playback', 'text_only', enErr);
    return {
      ok: false,
      used: 'text_only',
      spokenText,
      reason: enErr,
    };
  }

  // Bangla path:
  let failureReason: string | undefined;
  let exactError: string | undefined;

  const trySpeakDeviceBangla = async (): Promise<XonaTtsPlaybackResult | null> => {
    const availableVoices = await ensureDeviceVoicesLoaded();
    let triedListedBnVoice = false;
    if (isBanglaVoiceAvailable(availableVoices)) {
      const bnVoice = pickXonaFemaleVoice(
        availableVoices,
        profileId,
        'bn',
        params.preferredDeviceVoice
      );
      if (bnVoice) {
        triedListedBnVoice = true;
        const spoke = await trySpeakSynth({
          text: spokenText,
          lang: 'bn',
          voice: bnVoice,
          rate,
          pitch: 1.05,
          signal: params.signal,
          onStart: params.onAudioStart,
        });
        if (params.signal?.aborted) {
          return { ok: false, aborted: true, used: 'device_bn', spokenText, reason: 'aborted' };
        }
        if (spoke.ok) {
          if (!customSpeakSynth) {
            recordXonaTtsAdminStatus('playback', 'device_fallback', `device_fallback (${bnVoice.lang})`);
          }
          return { ok: true, used: 'device_bn', spokenText };
        }
        if (spoke.errorCode === 'not-allowed') {
          failureReason = 'playback_blocked';
          exactError = `speechSynthesis: ${spoke.errorCode}`;
          recordXonaTtsAdminStatus('playback', 'blocked', exactError);
        } else if (spoke.errorCode) {
          exactError = exactError || `speechSynthesis: ${spoke.errorCode}`;
          recordXonaTtsAdminStatus('playback', 'synth_err', exactError);
        }
      }
    }
    if (
      !params.signal?.aborted &&
      failureReason !== 'playback_blocked' &&
      (availableVoices.length === 0 || params.allowNativeBnWithoutListedVoice || triedListedBnVoice) &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance === 'function'
    ) {
      const spokeNative = await trySpeakSynth({
        text: spokenText,
        lang: 'bn',
        voice: null,
        rate,
        pitch: 1.05,
        signal: params.signal,
        onStart: params.onAudioStart,
      });
      if (params.signal?.aborted) {
        return { ok: false, aborted: true, used: 'device_bn', spokenText, reason: 'aborted' };
      }
      if (spokeNative.ok) {
        if (!customSpeakSynth) {
          recordXonaTtsAdminStatus('playback', 'device_fallback', 'device_fallback (native bn-BD)');
        }
        return { ok: true, used: 'device_bn', spokenText };
      }
      if (spokeNative.errorCode === 'not-allowed') {
        failureReason = 'playback_blocked';
        exactError = `speechSynthesis: ${spokeNative.errorCode}`;
        recordXonaTtsAdminStatus('playback', 'blocked', exactError);
      } else if (!params.signal?.aborted) {
        // Retry native bn-IN for Android phones that bundle Bengali (India) instead of bn-BD
        const spokeBnIn = await trySpeakSynth({
          text: spokenText,
          lang: 'bn',
          voice: null,
          nativeLocale: 'bn-IN',
          rate,
          pitch: 1.05,
          signal: params.signal,
          onStart: params.onAudioStart,
        });
        if (params.signal?.aborted) {
          return { ok: false, aborted: true, used: 'device_bn', spokenText, reason: 'aborted' };
        }
        if (spokeBnIn.ok) {
          if (!customSpeakSynth) {
            recordXonaTtsAdminStatus('playback', 'device_fallback', 'device_fallback (native bn-IN)');
          }
          return { ok: true, used: 'device_bn', spokenText };
        }
        if (spokeBnIn.errorCode === 'not-allowed') {
          failureReason = 'playback_blocked';
          exactError = `speechSynthesis: ${spokeBnIn.errorCode}`;
          recordXonaTtsAdminStatus('playback', 'blocked', exactError);
        } else if (spokeNative.errorCode || spokeBnIn.errorCode) {
          exactError = exactError || `speechSynthesis: ${spokeBnIn.errorCode || spokeNative.errorCode}`;
          recordXonaTtsAdminStatus('playback', 'synth_err', exactError);
        }
      }
    }
    return null;
  };

  // Always try real soft female Bangla audio FIRST (cache -> /api/xona/tts or Worker /xona/tts)
  // so users hear a natural Bangladeshi female voice instead of harsh/missing/English-accented voices.
  // Any remote error, timeout, or <audio> block immediately falls back to device Bangla speechSynthesis!
  const deviceFirstForBn = false;

  // If Worker/Server TTS already failed/timed out recently in fast mode, jump straight to device Bangla TTS (<50ms)
  const skipSlowRemoteForCall =
    Boolean(params.preferFastDeviceFallback) &&
    !params.bypassWorkerCooldown &&
    Date.now() < directWorkerTtsCooldownUntil &&
    (serverTtsSpaFallback || Date.now() < serverTtsCooldownUntil);

  const runBoundedCallFetch = async (): Promise<
    | ({ ok: true } & XonaTtsAudioPayload)
    | {
        ok: false;
        aborted?: boolean;
        reason: 'empty' | 'aborted' | 'offline' | 'unavailable';
        detailReason?: string;
        spokenText: string;
      }
  > => {
    const budgetMs =
      typeof params.callRemoteBudgetMs === 'number' && params.callRemoteBudgetMs > 0
        ? params.callRemoteBudgetMs
        : CALL_REMOTE_TTS_BUDGET_MS;
    const shouldCapForCall =
      Boolean(params.preferFastDeviceFallback) &&
      !params.bypassWorkerCooldown &&
      (!params.fetchImpl || typeof params.callRemoteBudgetMs === 'number');

    if (!shouldCapForCall) {
      return await fetchXonaTtsAudio({
        text: spokenText,
        lang: 'bn',
        workerUrl: params.workerUrl,
        signal: params.signal,
        fetchImpl: params.fetchImpl,
        isOnline: params.isOnline,
        bypassWorkerCooldown: params.bypassWorkerCooldown,
      });
    }

    const budgetController = new AbortController();
    let budgetExpired = false;
    const onOuterAbort = () => budgetController.abort();
    if (params.signal) {
      if (params.signal.aborted) budgetController.abort();
      else params.signal.addEventListener('abort', onOuterAbort, { once: true });
    }
    let budgetTimer: ReturnType<typeof setTimeout> | null = null;
    const budgetPromise = new Promise<{
      ok: false;
      reason: 'unavailable';
      detailReason: string;
      spokenText: string;
    }>((resolve) => {
      budgetTimer = setTimeout(() => {
        budgetExpired = true;
        budgetController.abort();
        directWorkerTtsCooldownUntil = Date.now() + 60_000;
        serverTtsCooldownUntil = Date.now() + 60_000;
        recordXonaTtsAdminStatus('worker', 'budget', `call_fast_budget_${budgetMs}ms`);
        resolve({
          ok: false,
          reason: 'unavailable',
          detailReason: 'call_remote_budget_exceeded',
          spokenText,
        });
      }, budgetMs);
    });

    try {
      const fastPromise = fetchXonaTtsAudio({
        text: spokenText,
        lang: 'bn',
        workerUrl: params.workerUrl,
        signal: budgetController.signal,
        fetchImpl: params.fetchImpl,
        isOnline: params.isOnline,
        bypassWorkerCooldown: params.bypassWorkerCooldown,
      });
      const res = await Promise.race([fastPromise, budgetPromise]);
      if (budgetExpired && !params.signal?.aborted) {
        return {
          ok: false,
          reason: 'unavailable',
          detailReason: 'call_remote_budget_exceeded',
          spokenText,
        };
      }
      return res;
    } finally {
      if (budgetTimer !== null) clearTimeout(budgetTimer);
      if (params.signal) {
        params.signal.removeEventListener('abort', onOuterAbort);
      }
    }
  };

  let fetchedBn:
    | ({ ok: true } & XonaTtsAudioPayload)
    | {
        ok: false;
        aborted?: boolean;
        reason: 'empty' | 'aborted' | 'offline' | 'unavailable';
        detailReason?: string;
        spokenText: string;
      } = skipSlowRemoteForCall
    ? {
        ok: false,
        reason: 'unavailable',
        detailReason: 'remote_cooldown_fast_device_bn',
        spokenText,
      }
    : await runBoundedCallFetch();

  // Retry once on brief network glitch ONLY outside Call Mode (Call Mode must stay instant ~1s!)
  if (
    !params.preferFastDeviceFallback &&
    !fetchedBn.ok &&
    !fetchedBn.aborted &&
    fetchedBn.reason === 'unavailable' &&
    !serverTtsSpaFallback &&
    fetchedBn.detailReason === 'network_or_cors' &&
    !params.signal?.aborted
  ) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (!params.signal?.aborted) {
      fetchedBn = await fetchXonaTtsAudio({
        text: spokenText,
        lang: 'bn',
        workerUrl: params.workerUrl,
        signal: params.signal,
        fetchImpl: params.fetchImpl,
        isOnline: params.isOnline,
        bypassWorkerCooldown: params.bypassWorkerCooldown,
      });
    }
  }
  if (params.signal?.aborted || (!fetchedBn.ok && fetchedBn.aborted)) {
    return { ok: false, aborted: true, used: 'text_only', spokenText, reason: 'aborted' };
  }

  failureReason = fetchedBn.ok
    ? failureReason
    : fetchedBn.detailReason || fetchedBn.reason || failureReason;

  if (fetchedBn.ok) {
    updateXonaTtsDebugSnapshot({
      source:
        fetchedBn.source === 'worker'
          ? 'worker'
          : fetchedBn.source === 'server_gemini'
          ? 'server'
          : 'cache',
      audioBytes: fetchedBn.bytes.byteLength,
    });
    const played = await tryPlayFetchedAudio(fetchedBn.bytes, fetchedBn.mimeType);
    if (params.signal?.aborted) {
      return { ok: false, aborted: true, used: fetchedBn.source, spokenText, reason: 'aborted' };
    }
    if (played.ok) {
      const okTag =
        fetchedBn.source === 'worker'
          ? 'worker_ok'
          : fetchedBn.source === 'server_gemini'
          ? 'server_ok'
          : 'cache_ok';
      recordXonaTtsAdminStatus(
        'playback',
        okTag,
        `${okTag} <audio> (${fetchedBn.bytes.byteLength}B)`
      );
      return { ok: true, used: fetchedBn.source, spokenText };
    }
    failureReason = played.reason || 'playback_error';
    exactError = played.exactError;
  }

  // 2) If worker/server audio failed, timed out, or was blocked (and we didn't already try device first),
  //    speak immediately via device speechSynthesis Bangla
  if (!deviceFirstForBn) {
    const fallbackDeviceRes = await trySpeakDeviceBangla();
    if (fallbackDeviceRes) return fallbackDeviceRes;
  }

  // 3) Text-only with explicit diagnostic reason & exact browser error if blocked
  const finalDiag = exactError || failureReason || 'unknown_tts_failure';
  recordXonaTtsAdminStatus('playback', 'text_only', finalDiag);
  params.onMissingBnVoiceTextOnly?.(exactError || failureReason);
  return { ok: false, used: 'text_only', spokenText, reason: failureReason, exactError };
}
