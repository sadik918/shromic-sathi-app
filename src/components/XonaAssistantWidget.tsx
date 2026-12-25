import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  HelpCircle,
  Layers,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Play,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AlarmItem,
  AttendanceRecord,
  ExpenseRecord,
  MoreSubView,
  NavTab,
  OvertimeRecord,
  PersonalLoan,
  ReminderItem,
  SalaryPayment,
} from '../types';
import { useData } from '../context/DataContext';
import { addHoursToTime, roundCurrency, toBengaliDigits } from '../utils/calculations';
import { loadSavedAlarms, persistAlarms } from './AlarmView';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DAILY_LIMIT_REPLY_BN,
  XONA_DAILY_LIMIT_REPLY_EN,
  XONA_DAILY_WORKER_LIMIT,
  XONA_DEFAULT_MAX_RETRIES,
  XONA_DEFAULT_RETRY_DELAYS_MS,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_FALLBACK_MODEL,
  XONA_NO_BN_VOICE_NOTE_BN,
  XONA_NO_BN_VOICE_NOTE_EN,
  XONA_OFFLINE_QUEUED_BN,
  XONA_OFFLINE_QUEUED_EN,
  XONA_QUEUE_EVENT,
  XONA_RETRYING_BN,
  XONA_RETRYING_EN,
  XONA_RETRY_BUTTON_BN,
  XONA_RETRY_BUTTON_EN,
  XONA_VISIBILITY_EVENT,
  XONA_VOICE_OPTIONS,
  XONA_VOICE_PREFS_EVENT,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_WORKER_DOWN_REPLY_EN,
  answerXonaFromInAppGuide,
  buildXonaCancelReply,
  buildXonaGreeting,
  buildXonaSavedReply,
  clampXonaVoiceRate,
  clearXonaQueue,
  detectXonaReplyLanguage,
  dismissXonaBnVoiceNote,
  enqueueXonaMessage,
  fetchWithXonaRetry,
  formatXonaGuideReply,
  getXonaVoicePrefsStorageKey,
  hasBengaliScript,
  isBanglaVoiceAvailable,
  isXonaBnVoiceNoteDismissed,
  isXonaGuideQuestion,
  isXonaNavStubReply,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  readXonaAdminDeviceVoice,
  readXonaHiddenPreference,
  readXonaQueue,
  readXonaVoicePrefs,
  removeXonaQueuedMessage,
  resolveActiveXonaGuide,
  resolveGuideNavTarget,
  sanitizeXonaErrorForUser,
  splitReadySentences,
  writeXonaHiddenPreference,
  writeXonaVoicePrefs,
  type XonaQueuedMessage,
  type XonaUserVoicePrefs,
  type XonaPublicConfig,
  type XonaRichBlock,
} from '../utils/xonaGuide';
import { isSafeHttpsGatewayUrl } from '../utils/payverify';
import {
  formatSavedSummary,
  parseXonaIntent,
  type XonaActionProposal,
  type XonaClarificationPrompt,
  type XonaDataSnapshot,
  type XonaNavHint,
  type XonaNavigateTarget,
} from '../utils/xonaActions';
import { XonaActionCard, XonaSavedCard, XonaUndoToast } from './XonaActionCard';
import { XonaRichMessage } from './XonaRichMessage';
import { XonaChatDemoCard } from './XonaChatDemoCard';
import { XonaDemoTourOverlay } from './XonaDemoTourOverlay';
import { resolveXonaDemoTour, type XonaTourDefinition } from '../utils/xonaDemoTour';
import { fetchXonaPublicClient } from '../utils/integrationsFirestoreClient';
import { classifyXonaActionCategory, getDhakaDateAndMonth } from '../utils/xonaAnalytics';
import { logXonaUsageEventClient } from '../utils/xonaAnalyticsClient';
import { auth } from '../firebase';

const XONA_GUIDE_CACHE_KEY = 'shromik_sathi_xona_guide_cache_v4';
const XONA_MAX_CACHE_ENTRIES = 60;

type XonaViewMode = 'chat' | 'call';
type XonaCallPhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'confirming' | 'error';

function normalizeCacheQuestion(q: string): string {
  return q
    .trim()
    .toLowerCase()
    .replace(/[?!।.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function readXonaGuideCache(cacheKey: string): string | null {
  try {
    const raw = localStorage.getItem(XONA_GUIDE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const hit = parsed?.[cacheKey];
    if (typeof hit !== 'string' || !hit.trim() || isXonaNavStubReply(hit)) {
      return null;
    }
    return hit;
  } catch {
    return null;
  }
}

function writeXonaGuideCache(cacheKey: string, reply: string): void {
  if (!reply || !reply.trim() || isXonaNavStubReply(reply)) return;
  try {
    const raw = localStorage.getItem(XONA_GUIDE_CACHE_KEY);
    const parsed = (raw ? JSON.parse(raw) : {}) as Record<string, string>;
    parsed[cacheKey] = reply;
    const keys = Object.keys(parsed);
    if (keys.length > XONA_MAX_CACHE_ENTRIES) {
      for (const oldKey of keys.slice(0, keys.length - XONA_MAX_CACHE_ENTRIES)) {
        delete parsed[oldKey];
      }
    }
    localStorage.setItem(XONA_GUIDE_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage quota errors
  }
}

function getDailyWorkerCountKey(uid: string): string {
  const { dateISO } = getDhakaDateAndMonth();
  return `shromik_sathi_xona_daily_${uid || 'guest'}_${dateISO}`;
}

function readDailyWorkerCount(uid: string): number {
  try {
    const raw = Number(localStorage.getItem(getDailyWorkerCountKey(uid)) || '0');
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

function incrementDailyWorkerCount(uid: string): void {
  try {
    const key = getDailyWorkerCountKey(uid);
    localStorage.setItem(key, String(readDailyWorkerCount(uid) + 1));
  } catch {
    // ignore storage quota errors
  }
}

function formatMessageTime(iso: string, isBn: boolean): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const periodBn = h >= 18 ? 'রাত' : h >= 15 ? 'বিকাল' : h >= 12 ? 'দুপুর' : 'সকাল';
    const periodEn = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return isBn ? `${periodBn} ${toBengaliDigits(`${h}:${m}`)}` : `${h}:${m} ${periodEn}`;
  } catch {
    return '';
  }
}

/** Crisp inline SVG avatar for জোনা (zero network latency, sharp on light/dark and offline). */
const XonaAvatar: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dims =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-20 h-20' : 'w-10 h-10';
  const svgDims =
    size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-14 h-14' : 'w-7 h-7';
  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full bg-gradient-to-br from-[#D1FAE5] via-[#ECFDF5] to-[#FFFFFF] dark:from-[#064E3B] dark:via-[#065F46] dark:to-[#047857] flex items-center justify-center shrink-0 ring-2 ring-white/80 dark:ring-emerald-300/30`}
    >
      <svg viewBox="0 0 64 64" className={svgDims} fill="none">
        {/* Soft hair / dupatta halo */}
        <path
          d="M14 42C14 23 21 12 32 12C43 12 50 23 50 42C50 49 46 54 46 54H18C18 54 14 49 14 42Z"
          fill="#064E3B"
        />
        {/* Shoulders / scarf */}
        <path
          d="M15 58C18 46 25 43 32 43C39 43 46 46 49 58H15Z"
          fill="#059669"
        />
        <path
          d="M24 44C26.5 49 37.5 49 40 44"
          stroke="#A7F3D0"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Face */}
        <ellipse cx="32" cy="31" rx="11.5" ry="13" fill="#FDE3CF" />
        {/* Hair frame */}
        <path
          d="M20.5 29C22 20 28 17.5 34.5 18C40 18.5 43.2 22 43.6 28.5C41.5 24 38 22 33 22.5C27.5 23 23.5 25 20.5 29Z"
          fill="#064E3B"
        />
        {/* Eyes */}
        <circle cx="27.5" cy="30.5" r="1.5" fill="#1E293B" />
        <circle cx="36.5" cy="30.5" r="1.5" fill="#1E293B" />
        {/* Gentle bindi */}
        <circle cx="32" cy="25.8" r="1.15" fill="#059669" />
        {/* Warm smile */}
        <path
          d="M28 36.2C29.5 38.2 34.5 38.2 36 36.2"
          stroke="#B45309"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
};

interface XonaChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  timestamp: string;
  tabId?: string;
  isUnknown?: boolean;
  replyLang?: 'bn' | 'en';
  navTarget?: XonaNavigateTarget;
  quickReplies?: string[];
  richBlocks?: XonaRichBlock[];
  isStreaming?: boolean;
  demoTourTabId?: string;
  showChatDemo?: boolean;
  savedCard?: {
    title: string;
    summary: string;
    undoId: string;
    isUndone?: boolean;
  };
  retryPromptText?: string;
  retryInputType?: 'voice' | 'chat';
  isQueued?: boolean;
  queuedId?: string;
}

interface XonaPendingUndo {
  id: string;
  message: string;
  secondsLeft: number;
  runUndo: () => Promise<void>;
}

interface XonaAssistantWidgetProps {
  userId: string;
  activeTab: NavTab;
  moreSubView: MoreSubView;
  lang: 'bn' | 'en';
  onNavigateSupport?: () => void;
  onNavigate?: (
    tab: NavTab,
    sub?: MoreSubView,
    targetDateISO?: string,
    subTabHint?: XonaNavHint
  ) => void;
  /** Hides widget on admin screens or full-screen payment pages. */
  suppressed?: boolean;
}

const getDefaultXonaPosition = () =>
  typeof window !== 'undefined' && window.innerWidth >= 640
    ? { right: 20, bottom: 20 }
    : { right: 16, bottom: 148 };

export const XonaAssistantWidget: React.FC<XonaAssistantWidgetProps> = ({
  userId,
  activeTab,
  moreSubView,
  lang,
  onNavigateSupport,
  onNavigate,
  suppressed = false,
}) => {
  const data = useData();
  const isBn = lang === 'bn';
  const historyStorageKey = `shromik_sathi_xona_history_${userId || 'guest'}`;
  const hiddenStorageKey = `shromik_sathi_xona_hidden_${userId || 'guest'}`;
  const posStorageKey = `shromik_sathi_xona_pos_${userId || 'guest'}`;

  const [publicConfig, setPublicConfig] = useState<XonaPublicConfig>({
    enabled: false,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: XONA_DEFAULT_VOICE,
    hasExternalAi: false,
    updatedAt: null,
  });
  const [configLoaded, setConfigLoaded] = useState(false);

  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<XonaViewMode>('chat');
  const [sessionReplyLang, setSessionReplyLang] = useState<'bn' | 'en'>('bn');
  const [callPhase, setCallPhase] = useState<XonaCallPhase>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastCallReply, setLastCallReply] = useState<{
    id: string;
    text: string;
    replyLang: 'bn' | 'en';
    navTarget?: XonaNavigateTarget;
    richBlocks?: XonaRichBlock[];
    isStreaming?: boolean;
  } | null>(null);
  const [isHidden, setIsHidden] = useState(false);
  const [messages, setMessages] = useState<XonaChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [retryStatus, setRetryStatus] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isExecutingAction, setIsExecutingAction] = useState(false);
  const [queuedMessages, setQueuedMessages] = useState<XonaQueuedMessage[]>(() =>
    readXonaQueue(userId)
  );
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [pendingProposal, setPendingProposal] = useState<XonaActionProposal | null>(null);
  const [pendingClarification, setPendingClarification] = useState<XonaClarificationPrompt | null>(
    null
  );
  const [pendingUndo, setPendingUndo] = useState<XonaPendingUndo | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => readXonaVoicePrefs(userId).enabled);
  const [userVoiceRate, setUserVoiceRate] = useState<number>(() => readXonaVoicePrefs(userId).rate);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [showBnVoiceNote, setShowBnVoiceNote] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [activeTour, setActiveTour] = useState<{
    tour: XonaTourDefinition;
    stepIndex: number;
    returnTab: NavTab;
    returnSub: MoreSubView;
  } | null>(null);

  const [pos, setPos] = useState<{ right: number; bottom: number }>(() =>
    getDefaultXonaPosition()
  );
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startRight: number;
    startBottom: number;
    moved: boolean;
  } | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceLangFallbackRef = useRef(false);
  const bnVoiceNoteShownRef = useRef(false);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const callModeRef = useRef(false);
  const autoSpeakRef = useRef(autoSpeak);
  const pendingProposalRef = useRef<XonaActionProposal | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const lastTopicTabRef = useRef<string | null>(null);
  const pendingProposalInputRef = useRef<'voice' | 'chat'>('chat');
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const streamMsgIdRef = useRef<string | null>(null);
  const streamStoppedRef = useRef(false);
  const ttsQueueRef = useRef<{
    msgId: string;
    lang: 'bn' | 'en';
    items: string[];
    speaking: boolean;
    streamDone: boolean;
    fromCall: boolean;
    cancelled: boolean;
  } | null>(null);

  useEffect(() => {
    callModeRef.current = isOpen && viewMode === 'call';
  }, [isOpen, viewMode]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    pendingProposalRef.current = pendingProposal;
  }, [pendingProposal]);

  const currentGuide = useMemo(
    () => resolveActiveXonaGuide(activeTab, moreSubView),
    [activeTab, moreSubView]
  );

  // Preload browser SpeechSynthesis voices (fixes missing Bangla voice on first speak!)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      try {
        voicesRef.current = window.speechSynthesis.getVoices() || [];
      } catch {
        // ignore
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  // Load public non-secret config from Firestore publicIntegrations/xona or Express
  const fetchPublicConfig = useCallback(async () => {
    try {
      const cfg = await fetchXonaPublicClient();
      if (cfg) {
        setPublicConfig(cfg);
      }
    } catch {
      // keep previous config quietly
    } finally {
      setConfigLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchPublicConfig();
    const onConfigUpdated = () => {
      fetchPublicConfig();
    };
    window.addEventListener('shromik-xona-config-updated', onConfigUpdated);
    const onVoicePrefsUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string; prefs?: XonaUserVoicePrefs }>).detail;
      if (!detail || detail.userId === (userId || 'guest')) {
        const next = detail?.prefs || readXonaVoicePrefs(userId);
        setAutoSpeak(next.enabled);
        setUserVoiceRate(next.rate);
      }
    };
    const onVoiceStorage = (evt: StorageEvent) => {
      if (evt.key === getXonaVoicePrefsStorageKey(userId)) {
        const next = readXonaVoicePrefs(userId);
        setAutoSpeak(next.enabled);
        setUserVoiceRate(next.rate);
      }
    };
    window.addEventListener(XONA_VOICE_PREFS_EVENT, onVoicePrefsUpdated);
    window.addEventListener('storage', onVoiceStorage);
    return () => {
      window.removeEventListener('shromik-xona-config-updated', onConfigUpdated);
      window.removeEventListener(XONA_VOICE_PREFS_EVENT, onVoicePrefsUpdated);
      window.removeEventListener('storage', onVoiceStorage);
    };
  }, [fetchPublicConfig, userId]);

  // Restore per-user history, hidden state & drag position
  useEffect(() => {
    try {
      const rawHist = localStorage.getItem(historyStorageKey);
      if (rawHist) {
        const parsed = JSON.parse(rawHist);
        if (Array.isArray(parsed)) setMessages(parsed);
      } else {
        setMessages([]);
      }
    } catch {
      setMessages([]);
    }
    try {
      setIsHidden(readXonaHiddenPreference(userId));
    } catch {
      setIsHidden(false);
    }
    try {
      const vp = readXonaVoicePrefs(userId);
      setAutoSpeak(vp.enabled);
      setUserVoiceRate(vp.rate);
    } catch {
      setAutoSpeak(true);
      setUserVoiceRate(0.95);
    }
    try {
      setQueuedMessages(readXonaQueue(userId));
    } catch {
      setQueuedMessages([]);
    }
    try {
      const rawPos = localStorage.getItem(posStorageKey);
      if (rawPos) {
        const parsed = JSON.parse(rawPos);
        if (typeof parsed?.right === 'number' && typeof parsed?.bottom === 'number') {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 375;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
          const minBottom = vw < 640 ? 148 : 20;
          const clampedRight = Math.max(12, Math.min(Math.max(12, vw - 140), parsed.right));
          const clampedBottom = Math.max(
            minBottom,
            Math.min(Math.max(minBottom, vh - 88), parsed.bottom)
          );
          setPos({ right: clampedRight, bottom: clampedBottom });
        } else {
          setPos(getDefaultXonaPosition());
        }
      } else {
        setPos(getDefaultXonaPosition());
      }
    } catch {
      setPos(getDefaultXonaPosition());
    }
  }, [historyStorageKey, posStorageKey, userId]);

  // Keep hidden/shown state synced immediately with Profile/Settings toggle or other tabs
  useEffect(() => {
    const onVisibilityEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string; hidden?: boolean }>).detail;
      if (!detail || detail.userId === (userId || 'guest')) {
        setIsHidden(
          typeof detail?.hidden === 'boolean' ? detail.hidden : readXonaHiddenPreference(userId)
        );
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === hiddenStorageKey) {
        setIsHidden(readXonaHiddenPreference(userId));
      }
    };
    window.addEventListener(XONA_VISIBILITY_EVENT, onVisibilityEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(XONA_VISIBILITY_EVENT, onVisibilityEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, [hiddenStorageKey, userId]);

  // Keep floating pill inside safe viewport bounds on resize (320px -> desktop)
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const minBottom = vw < 640 ? 148 : 20;
        const maxRight = Math.max(12, vw - 140);
        const maxBottom = Math.max(minBottom, vh - 88);
        const nextRight = Math.max(12, Math.min(maxRight, prev.right));
        const nextBottom = Math.max(minBottom, Math.min(maxBottom, prev.bottom));
        if (nextRight === prev.right && nextBottom === prev.bottom) return prev;
        return { right: nextRight, bottom: nextBottom };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Persist per-user history cleanly (strip transient streaming flags)
  useEffect(() => {
    try {
      const clean = messages.slice(-60).map((m) =>
        m.isStreaming ? { ...m, isStreaming: false } : m
      );
      localStorage.setItem(historyStorageKey, JSON.stringify(clean));
    } catch {
      // ignore quota error
    }
  }, [messages, historyStorageKey]);

  // Smooth auto-scroll to latest message, streaming text, or confirmation card
  useEffect(() => {
    if (isOpen && viewMode === 'chat') {
      listEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, pendingProposal, isOpen, viewMode, isStreaming, isSending]);

  // Countdown timer for Undo toast (8 seconds)
  useEffect(() => {
    if (!pendingUndo) return;
    if (pendingUndo.secondsLeft <= 0) {
      setPendingUndo(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPendingUndo((prev) =>
        prev && prev.id === pendingUndo.id
          ? prev.secondsLeft <= 1
            ? null
            : { ...prev, secondsLeft: prev.secondsLeft - 1 }
          : prev
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [pendingUndo]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    clearRestartTimer();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, [clearRestartTimer]);

  const clearStreamTimer = useCallback(() => {
    if (streamTimerRef.current !== null) {
      window.clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (ttsQueueRef.current) {
      ttsQueueRef.current.cancelled = true;
      ttsQueueRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setSpeakingMsgId(null);
  }, []);

  const stopStreaming = useCallback(() => {
    streamStoppedRef.current = true;
    if (streamAbortRef.current) {
      try {
        streamAbortRef.current.abort();
      } catch {
        // ignore
      }
      streamAbortRef.current = null;
    }
    clearStreamTimer();
    const activeId = streamMsgIdRef.current;
    if (activeId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === activeId ? { ...m, isStreaming: false } : m))
      );
      setLastCallReply((prev) =>
        prev && prev.id === activeId ? { ...prev, isStreaming: false } : prev
      );
      streamMsgIdRef.current = null;
    }
    stopSpeaking();
    setRetryStatus('');
    setIsSending(false);
    setIsStreaming(false);
    if (callModeRef.current && !pendingProposalRef.current) {
      setCallPhase('idle');
    }
  }, [clearStreamTimer, stopSpeaking]);

  // Clean up mic, streaming & speech when closed or unmounted
  useEffect(() => {
    if (!isOpen) {
      stopStreaming();
      stopListening();
      setCallPhase('idle');
      setLiveTranscript('');
      setViewMode('chat');
    }
  }, [isOpen, stopListening, stopStreaming]);

  useEffect(() => {
    return () => {
      clearRestartTimer();
      clearStreamTimer();
      try {
        streamAbortRef.current?.abort();
      } catch {
        // ignore
      }
      if (ttsQueueRef.current) {
        ttsQueueRef.current.cancelled = true;
        ttsQueueRef.current = null;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, [clearRestartTimer, clearStreamTimer]);

  const speakText = useCallback(
    (msgId: string, text: string, spokenLang?: 'bn' | 'en', onFinished?: () => void) => {
      const targetLang: 'bn' | 'en' =
        spokenLang || detectXonaReplyLanguage(text, sessionReplyLang);
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceError(
          targetLang === 'bn'
            ? 'এই ব্রাউজারে ভয়েস পড়া সমর্থিত নয়, তবে লেখাটি নিচে দেখা যাচ্ছে।'
            : 'Voice playback is not supported in this browser; text is always shown.'
        );
        onFinished?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const availableVoices =
          voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices() || [];
        const profile =
          XONA_VOICE_OPTIONS.find((v) => v.id === publicConfig.voiceProfile) ||
          XONA_VOICE_OPTIONS[0];
        const spoken = normalizeTextForXonaTts(text, targetLang);
        const utter = new SpeechSynthesisUtterance(spoken);
        const preferredName = readXonaAdminDeviceVoice() || undefined;
        const voice = pickXonaFemaleVoice(
          availableVoices,
          publicConfig.voiceProfile,
          targetLang,
          preferredName
        );
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        } else {
          utter.lang = targetLang === 'bn' ? 'bn-BD' : 'en-US';
          if (
            targetLang === 'bn' &&
            availableVoices.length > 0 &&
            !isBanglaVoiceAvailable(availableVoices) &&
            !bnVoiceNoteShownRef.current &&
            !isXonaBnVoiceNoteDismissed()
          ) {
            bnVoiceNoteShownRef.current = true;
            setShowBnVoiceNote(true);
          }
        }
        utter.rate = clampXonaVoiceRate(userVoiceRate || profile.rate);
        utter.pitch = targetLang === 'bn' ? 1.05 : profile.pitch;

        let settled = false;
        const finishOnce = () => {
          if (settled) return;
          settled = true;
          setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
          onFinished?.();
        };

        utter.onstart = () => setSpeakingMsgId(msgId);
        utter.onend = finishOnce;
        utter.onerror = finishOnce;
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingMsgId(null);
        onFinished?.();
      }
    },
    [publicConfig.voiceProfile, sessionReplyLang, userVoiceRate]
  );

  // Ref holder so speech recognition callback always calls the freshest askXona
  const askXonaRef = useRef<
    (
      rawQuestion: string,
      inputType?: 'voice' | 'chat',
      opts?: { fromCall?: boolean; skipUserEcho?: boolean; queuedId?: string }
    ) => Promise<void>
  >(async () => {});

  const startRecognition = useCallback(
    (forCall: boolean, forceEnFallback = false) => {
      setVoiceError('');
      const SpeechRec =
        typeof window !== 'undefined'
          ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
          : null;

      if (!SpeechRec) {
        const msg =
          sessionReplyLang === 'bn'
            ? 'এই ব্রাউজারে ভয়েস শোনা সমর্থিত নয়। চ্যাটে লিখে জোনাকে জিজ্ঞেস করুন।'
            : 'Voice recognition is not supported in this browser. Please switch to Chat.';
        setVoiceError(msg);
        setIsListening(false);
        if (forCall) setCallPhase('error');
        return;
      }

      try {
        stopSpeaking();
        clearRestartTimer();
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }

        const rec = new SpeechRec();
        // Auto bn-BD first regardless of app UI language; fall back to en-US only if unsupported
        voiceLangFallbackRef.current = forceEnFallback;
        rec.lang = forceEnFallback ? 'en-US' : 'bn-BD';
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        let finalTranscript = '';

        rec.onstart = () => {
          setIsListening(true);
          setLiveTranscript('');
          if (forCall && callModeRef.current) setCallPhase('listening');
        };

        rec.onspeechstart = () => {
          // Barge-in: immediately stop জোনা speaking the moment the user starts talking
          stopSpeaking();
        };

        rec.onresult = (event: any) => {
          stopSpeaking();
          let interim = '';
          for (let i = event.resultIndex || 0; i < (event.results?.length || 0); i++) {
            const res = event.results[i];
            const chunk = res?.[0]?.transcript || '';
            if (res.isFinal) {
              finalTranscript += ` ${chunk}`;
            } else {
              interim += chunk;
            }
          }
          const combined = `${finalTranscript} ${interim}`.trim();
          setLiveTranscript(combined);
          if (!forCall && combined) {
            setInputText(combined);
          }
        };

        rec.onerror = (evt: any) => {
          const errCode = String(evt?.error || '');
          setIsListening(false);
          recognitionRef.current = null;
          if (errCode === 'aborted') return;

          if (errCode === 'language-not-supported' && !voiceLangFallbackRef.current) {
            voiceLangFallbackRef.current = true;
            window.setTimeout(() => startRecognition(forCall, true), 120);
            return;
          }

          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            setVoiceError(
              sessionReplyLang === 'bn'
                ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে অনুমতি দিন অথবা চ্যাটে লিখে জিজ্ঞেস করুন।'
                : 'Microphone permission was denied. Allow mic access or switch to Chat.'
            );
            if (forCall) setCallPhase('error');
            return;
          }

          if (errCode === 'no-speech' && forCall && callModeRef.current && !pendingProposalRef.current) {
            // Natural quiet pause — listen again softly
            restartTimerRef.current = window.setTimeout(() => {
              if (callModeRef.current && !pendingProposalRef.current) {
                startRecognition(true, voiceLangFallbackRef.current);
              }
            }, 450);
            return;
          }

          void logXonaUsageEventClient({
            inputType: 'voice',
            actionCategory: 'unknown',
            activeTab: currentGuide.id,
            result: 'failed',
            isDemoMode: data.isDemoMode,
          });
          setVoiceError(
            sessionReplyLang === 'bn'
              ? 'কণ্ঠ স্পষ্ট শোনা যায়নি। আবার চেষ্টা করুন অথবা লিখে জিজ্ঞেস করুন।'
              : 'Could not hear clearly. Please try again or type your message.'
          );
          if (forCall) setCallPhase('idle');
        };

        rec.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
          const spoken = finalTranscript.trim();
          if (spoken) {
            setLiveTranscript(spoken);
            void askXonaRef.current(spoken, 'voice', { fromCall: forCall });
          } else if (forCall && callModeRef.current && !pendingProposalRef.current) {
            setCallPhase('idle');
          }
        };

        recognitionRef.current = rec;
        rec.start();
      } catch {
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceError(
          sessionReplyLang === 'bn'
            ? 'মাইক্রোফোন চালু করা যায়নি। চ্যাটে লিখে প্রশ্ন করতে পারবেন।'
            : 'Could not start microphone. Please use Chat instead.'
        );
        if (forCall) setCallPhase('error');
      }
    },
    [clearRestartTimer, currentGuide.id, data.isDemoMode, sessionReplyLang, stopSpeaking]
  );

  // Schedule auto-listen again cleanly after জোনা finishes speaking in Call Mode
  const maybeResumeCallListen = useCallback(() => {
    clearRestartTimer();
    if (!callModeRef.current || pendingProposalRef.current) {
      if (callModeRef.current && pendingProposalRef.current) {
        setCallPhase('confirming');
      }
      return;
    }
    setCallPhase('idle');
    restartTimerRef.current = window.setTimeout(() => {
      if (callModeRef.current && !pendingProposalRef.current) {
        startRecognition(true);
      }
    }, 400);
  }, [clearRestartTimer, startRecognition]);

  const speakAndMaybeResume = useCallback(
    (msgId: string, text: string, spokenLang: 'bn' | 'en', fromCall: boolean) => {
      const shouldSpeak = fromCall ? autoSpeakRef.current : autoSpeak;
      if (fromCall && callModeRef.current) {
        setLastCallReply({ id: msgId, text, replyLang: spokenLang, isStreaming: false });
      }
      if (!shouldSpeak) {
        if (fromCall) maybeResumeCallListen();
        return;
      }
      if (fromCall && callModeRef.current) setCallPhase('speaking');
      speakText(msgId, text, spokenLang, () => {
        if (fromCall) maybeResumeCallListen();
      });
    },
    [autoSpeak, maybeResumeCallListen, speakText]
  );

  // Pumps sentence-by-sentence TTS queue smoothly while text is still streaming
  const pumpTtsQueue = useCallback(() => {
    const q = ttsQueueRef.current;
    if (!q || q.cancelled || q.speaking) return;

    const nextSentence = q.items.shift();
    if (!nextSentence) {
      if (q.streamDone) {
        const finishedFromCall = q.fromCall;
        const finishedMsgId = q.msgId;
        ttsQueueRef.current = null;
        setSpeakingMsgId((prev) => (prev === finishedMsgId ? null : prev));
        if (finishedFromCall) maybeResumeCallListen();
      }
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      q.items = [];
      if (q.streamDone) {
        const finishedFromCall = q.fromCall;
        ttsQueueRef.current = null;
        if (finishedFromCall) maybeResumeCallListen();
      }
      return;
    }

    try {
      const availableVoices =
        voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices() || [];
      const profile =
        XONA_VOICE_OPTIONS.find((v) => v.id === publicConfig.voiceProfile) ||
        XONA_VOICE_OPTIONS[0];
      const utter = new SpeechSynthesisUtterance(nextSentence);
      const preferredName = readXonaAdminDeviceVoice() || undefined;
      const voice = pickXonaFemaleVoice(
        availableVoices,
        publicConfig.voiceProfile,
        q.lang,
        preferredName
      );
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = q.lang === 'bn' ? 'bn-BD' : 'en-US';
        if (
          q.lang === 'bn' &&
          availableVoices.length > 0 &&
          !isBanglaVoiceAvailable(availableVoices) &&
          !bnVoiceNoteShownRef.current &&
          !isXonaBnVoiceNoteDismissed()
        ) {
          bnVoiceNoteShownRef.current = true;
          setShowBnVoiceNote(true);
        }
      }
      utter.rate = clampXonaVoiceRate(userVoiceRate || profile.rate);
      utter.pitch = q.lang === 'bn' ? 1.05 : profile.pitch;

      q.speaking = true;
      setSpeakingMsgId(q.msgId);
      if (q.fromCall && callModeRef.current) setCallPhase('speaking');

      let settled = false;
      const onDone = () => {
        if (settled) return;
        settled = true;
        if (q.cancelled) return;
        q.speaking = false;
        pumpTtsQueue();
      };
      utter.onend = onDone;
      utter.onerror = onDone;
      window.speechSynthesis.speak(utter);
    } catch {
      q.speaking = false;
      pumpTtsQueue();
    }
  }, [maybeResumeCallListen, publicConfig.voiceProfile, userVoiceRate]);

  const initStreamingTts = useCallback((msgId: string, spokenLang: 'bn' | 'en', fromCall: boolean) => {
    stopSpeaking();
    if (!autoSpeakRef.current) return null;
    const queue = {
      msgId,
      lang: spokenLang,
      items: [] as string[],
      speaking: false,
      streamDone: false,
      fromCall,
      cancelled: false,
    };
    ttsQueueRef.current = queue;
    return queue;
  }, [stopSpeaking]);

  // Smooth word-by-word streamer with sentence-by-sentence TTS and clean Stop support
  const streamAssistantReply = useCallback(
    (params: {
      id: string;
      fullText: string;
      replyLang: 'bn' | 'en';
      navTarget?: XonaNavigateTarget;
      richBlocks?: XonaRichBlock[];
      isUnknown?: boolean;
      quickReplies?: string[];
      demoTourTabId?: string;
      fromCall: boolean;
      existingId?: boolean;
      retryPromptText?: string;
      retryInputType?: 'voice' | 'chat';
      isQueued?: boolean;
      queuedId?: string;
    }) => {
      const {
        id,
        fullText,
        replyLang,
        navTarget,
        richBlocks,
        isUnknown,
        quickReplies,
        demoTourTabId,
        fromCall,
        existingId = false,
        retryPromptText,
        retryInputType,
        isQueued,
        queuedId,
      } = params;

      clearStreamTimer();
      streamStoppedRef.current = false;
      streamMsgIdRef.current = id;
      setRetryStatus('');
      setIsSending(false);
      setIsStreaming(true);

      const safeText = String(fullText || '');
      // Preserve whitespace & line breaks cleanly while revealing word-by-word
      const tokens = safeText.match(/\S+\s*|\n+/g) || [safeText];
      const ttsQueue = autoSpeakRef.current ? initStreamingTts(id, replyLang, fromCall) : null;
      let consumedLen = 0;

      const initialMsg: XonaChatMessage = {
        id,
        role: 'assistant',
        text: '',
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
        replyLang,
        isUnknown,
        navTarget,
        quickReplies,
        richBlocks,
        demoTourTabId,
        isStreaming: true,
        retryPromptText,
        retryInputType,
        isQueued,
        queuedId,
      };
      if (!existingId) {
        setMessages((prev) => [...prev, initialMsg]);
      }
      if (fromCall && callModeRef.current) {
        setLastCallReply({
          id,
          text: '',
          replyLang,
          navTarget,
          richBlocks,
          isStreaming: true,
        });
      }

      let cursor = 0;
      const wordsPerTick = tokens.length > 90 ? 3 : 2;
      const tickMs = tokens.length > 90 ? 24 : 30;

      const tick = () => {
        if (streamStoppedRef.current || streamMsgIdRef.current !== id) return;
        cursor = Math.min(tokens.length, cursor + wordsPerTick);
        const partial = tokens.slice(0, cursor).join('');
        const isDone = cursor >= tokens.length;

        setMessages((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  text: isDone ? safeText : partial,
                  isStreaming: !isDone,
                  richBlocks: isDone ? richBlocks : undefined,
                }
              : m
          )
        );
        if (fromCall && callModeRef.current) {
          setLastCallReply({
            id,
            text: isDone ? safeText : partial,
            replyLang,
            navTarget,
            richBlocks: isDone ? richBlocks : undefined,
            isStreaming: !isDone,
          });
        }

        if (ttsQueue && !ttsQueue.cancelled) {
          const { ready, nextConsumed } = splitReadySentences(
            isDone ? safeText : partial,
            consumedLen,
            isDone,
            replyLang
          );
          consumedLen = nextConsumed;
          if (ready.length > 0) {
            ttsQueue.items.push(...ready);
            pumpTtsQueue();
          }
          if (isDone) {
            ttsQueue.streamDone = true;
            pumpTtsQueue();
          }
        } else if (isDone && fromCall) {
          maybeResumeCallListen();
        }

        if (isDone) {
          streamMsgIdRef.current = null;
          setIsStreaming(false);
          return;
        }
        streamTimerRef.current = window.setTimeout(tick, tickMs);
      };

      tick();
    },
    [clearStreamTimer, currentGuide.id, initStreamingTts, maybeResumeCallListen, pumpTtsQueue]
  );

  const handleOpenSheet = (initialMode: XonaViewMode = 'chat') => {
    setVoiceError('');
    setConfirmClearOpen(false);
    setViewMode(initialMode);
    setIsOpen(true);
    setMessages((prev) => {
      const alreadyGreetedHere =
        prev.length > 0 &&
        prev[prev.length - 1].role === 'assistant' &&
        prev[prev.length - 1].tabId === currentGuide.id;
      if (alreadyGreetedHere) return prev;
      const introText = buildXonaGreeting({
        guideLabelBn: currentGuide.labelBn,
        guideLabelEn: currentGuide.labelEn,
        lang: sessionReplyLang,
        userName: data.profile.fullName,
        seed: prev.length,
      });
      return [
        ...prev,
        {
          id: `xona_intro_${Date.now()}`,
          role: 'assistant',
          text: introText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: sessionReplyLang,
        },
      ];
    });
    if (initialMode === 'call') {
      callModeRef.current = true;
      window.setTimeout(() => startRecognition(true), 220);
    }
  };

  const handleEnterCallMode = () => {
    setVoiceError('');
    setConfirmClearOpen(false);
    setViewMode('call');
    callModeRef.current = true;
    if (pendingProposal) {
      setCallPhase('confirming');
      return;
    }
    startRecognition(true);
  };

  const handleExitCallMode = () => {
    callModeRef.current = false;
    stopListening();
    stopSpeaking();
    setLiveTranscript('');
    setCallPhase('idle');
    setViewMode('chat');
  };

  const buildDataSnapshot = useCallback((): XonaDataSnapshot => {
    const localAlarms =
      data.alarms && data.alarms.length > 0 ? data.alarms : loadSavedAlarms(data.user?.uid);
    return {
      todayISO: data.todayISO,
      currentMonthISO: data.currentMonthISO,
      selectedMonth: data.selectedMonth,
      profile: data.profile,
      overtime: data.overtime,
      salaryRecords: data.salaryRecords,
      payments: data.payments,
      attendance: data.attendance,
      expenses: data.expenses,
      loans: data.loans,
      reminders: data.reminders,
      alarms: localAlarms,
    };
  }, [data]);

  const executeProposal = useCallback(
    async (proposal: XonaActionProposal) => {
      if (isExecutingAction) return;
      if (data.isReadOnlyDemo) {
        data.triggerReadOnlyBlock();
        setPendingProposal(null);
        return;
      }

      const actionLang: 'bn' | 'en' = proposal.rawTranscript
        ? detectXonaReplyLanguage(proposal.rawTranscript, sessionReplyLang)
        : sessionReplyLang;
      const isActionBn = actionLang === 'bn';

      setIsExecutingAction(true);
      try {
        const isDelete = proposal.operation === 'delete';
        const isUpdate = proposal.operation === 'update';
        const prevRec = proposal.previousRecord as Record<string, any> | undefined;
        const stableId =
          proposal.existingId ||
          `${proposal.kind}_xona_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        let undoFn: () => Promise<void> = async () => {};

        if (proposal.kind === 'overtime') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as OvertimeRecord;
            await data.deleteOvertime(proposal.existingId);
            undoFn = async () => {
              await data.saveOvertime(
                {
                  date: old.date,
                  month: old.month,
                  startTime: old.startTime,
                  endTime: old.endTime,
                  breakMinutes: old.breakMinutes,
                  totalMinutes: old.totalMinutes,
                  approvedHours: old.approvedHours,
                  basicSalarySnapshot: old.basicSalarySnapshot,
                  divisorSnapshot: old.divisorSnapshot,
                  multiplierSnapshot: old.multiplierSnapshot,
                  hourlyRateSnapshot: old.hourlyRateSnapshot,
                  estimatedEarnings: old.estimatedEarnings,
                  notes: old.notes,
                },
                old.id
              );
            };
          } else {
            const hrs = roundCurrency(proposal.hours || 0);
            const rate = roundCurrency(proposal.hourlyRate || 0);
            const earn = roundCurrency(proposal.estimatedEarnings || rate * hrs);
            await data.saveOvertime(
              {
                date: proposal.date,
                month: proposal.date.slice(0, 7),
                startTime: '17:00',
                endTime: addHoursToTime('17:00', hrs),
                breakMinutes: 0,
                totalMinutes: Math.round(hrs * 60),
                approvedHours: hrs,
                basicSalarySnapshot: data.profile.basicSalary || 0,
                divisorSnapshot: data.profile.otDivisor || 208,
                multiplierSnapshot: data.profile.otMultiplier || 2,
                hourlyRateSnapshot: rate,
                estimatedEarnings: earn,
                notes: proposal.notes || `${toBengaliDigits(hrs)} ঘণ্টা ওভারটাইম`,
              },
              stableId
            );
            if (isUpdate && prevRec) {
              const old = prevRec as OvertimeRecord;
              undoFn = async () => {
                await data.saveOvertime(
                  {
                    date: old.date,
                    month: old.month,
                    startTime: old.startTime,
                    endTime: old.endTime,
                    breakMinutes: old.breakMinutes,
                    totalMinutes: old.totalMinutes,
                    approvedHours: old.approvedHours,
                    basicSalarySnapshot: old.basicSalarySnapshot,
                    divisorSnapshot: old.divisorSnapshot,
                    multiplierSnapshot: old.multiplierSnapshot,
                    hourlyRateSnapshot: old.hourlyRateSnapshot,
                    estimatedEarnings: old.estimatedEarnings,
                    notes: old.notes,
                  },
                  old.id
                );
              };
            } else {
              undoFn = async () => {
                await data.deleteOvertime(stableId);
              };
            }
          }
        } else if (proposal.kind === 'attendance') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as AttendanceRecord;
            await data.deleteAttendance(proposal.existingId);
            undoFn = async () => {
              await data.saveAttendance(
                {
                  date: old.date,
                  month: old.month,
                  status: old.status,
                  leaveCategory: old.leaveCategory,
                  checkIn: old.checkIn,
                  checkOut: old.checkOut,
                  notes: old.notes,
                  ...(typeof old.hasAttendanceBonus === 'boolean'
                    ? { hasAttendanceBonus: old.hasAttendanceBonus }
                    : {}),
                },
                old.id
              );
            };
          } else {
            const attId = proposal.existingId || `att_${proposal.date.replace(/[^0-9]/g, '')}`;
            const status = proposal.attendanceStatus || 'present';
            await data.saveAttendance(
              {
                date: proposal.date,
                month: proposal.date.slice(0, 7),
                status,
                leaveCategory: status === 'approved_leave' ? 'casual' : 'none',
                checkIn: status === 'present' || status === 'late' ? '08:00' : '',
                checkOut: status === 'present' || status === 'late' ? '17:00' : '',
                notes: proposal.notes || '',
              },
              attId
            );
            if (prevRec) {
              const old = prevRec as AttendanceRecord;
              undoFn = async () => {
                await data.saveAttendance(
                  {
                    date: old.date,
                    month: old.month,
                    status: old.status,
                    leaveCategory: old.leaveCategory,
                    checkIn: old.checkIn,
                    checkOut: old.checkOut,
                    notes: old.notes,
                  },
                  old.id
                );
              };
            } else {
              undoFn = async () => {
                await data.deleteAttendance(attId);
              };
            }
          }
        } else if (proposal.kind === 'expense') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as ExpenseRecord;
            await data.deleteExpense(proposal.existingId);
            undoFn = async () => {
              await data.saveExpense(
                {
                  date: old.date,
                  month: old.month,
                  category: old.category,
                  amount: old.amount,
                  description: old.description,
                },
                old.id
              );
            };
          } else {
            await data.saveExpense(
              {
                date: proposal.date,
                month: proposal.date.slice(0, 7),
                category: proposal.expenseCategory || 'other',
                amount: roundCurrency(proposal.amount || 0),
                description: proposal.title || proposal.notes || '',
              },
              stableId
            );
            undoFn = async () => {
              await data.deleteExpense(stableId);
            };
          }
        } else if (proposal.kind === 'income') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as SalaryPayment;
            await data.deletePayment(proposal.existingId);
            undoFn = async () => {
              await data.savePayment(
                {
                  month: old.month,
                  paymentDate: old.paymentDate,
                  amountReceived: old.amountReceived,
                  paymentMethod: old.paymentMethod,
                  isPartial: old.isPartial,
                  referenceNote: old.referenceNote,
                },
                old.id
              );
            };
          } else {
            const refNote = proposal.isOtherIncome
              ? `[অন্যান্য আয়: ${proposal.incomeSource || 'অন্যান্য'}] ${proposal.notes || ''}`.trim()
              : proposal.notes || 'বেতন পেয়েছি';
            await data.savePayment(
              {
                month: proposal.date.slice(0, 7),
                paymentDate: proposal.date,
                amountReceived: roundCurrency(proposal.amount || 0),
                paymentMethod: proposal.paymentMethod || 'cash',
                isPartial: false,
                referenceNote: refNote,
              },
              stableId
            );
            undoFn = async () => {
              await data.deletePayment(stableId);
            };
          }
        } else if (proposal.kind === 'loan') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as PersonalLoan;
            await data.deleteLoan(proposal.existingId);
            undoFn = async () => {
              await data.saveLoan(old, old.id);
            };
          } else {
            const amt = roundCurrency(proposal.amount || 0);
            const person = proposal.personName || 'অজানা ব্যক্তি';
            const dir = proposal.loanDirection || 'borrowed';
            await data.saveLoan(
              {
                personName: person,
                title: person,
                direction: dir,
                originalAmount: amt,
                totalLoanAmount: amt,
                paidAmount: 0,
                transactionDate: proposal.date,
                reason: proposal.notes || '',
                notes: proposal.notes || '',
                repaymentArrangement: 'lump_sum',
                status: 'pending',
                repayments: [],
                isArchived: false,
              },
              stableId
            );
            undoFn = async () => {
              await data.deleteLoan(stableId);
            };
          }
        } else if (proposal.kind === 'reminder' || proposal.kind === 'note') {
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as ReminderItem;
            await data.deleteReminder(proposal.existingId);
            undoFn = async () => {
              await data.saveReminder(
                {
                  title: old.title,
                  category: old.category,
                  dueDate: old.dueDate,
                  isCompleted: old.isCompleted,
                  notes: old.notes,
                },
                old.id
              );
            };
          } else {
            await data.saveReminder(
              {
                title: proposal.title || proposal.notes || 'রিমাইন্ডার',
                category: proposal.kind === 'note' ? 'other' : 'bill_payment',
                dueDate: proposal.date,
                isCompleted: false,
                notes: proposal.notes || proposal.title || '',
              },
              stableId
            );
            undoFn = async () => {
              await data.deleteReminder(stableId);
            };
          }
        } else if (proposal.kind === 'alarm') {
          const uid = data.user?.uid;
          if (isDelete && proposal.existingId && prevRec) {
            const old = prevRec as AlarmItem;
            if (uid && !data.isDemoMode) {
              await data.deleteAlarm(proposal.existingId);
            } else {
              const filtered = loadSavedAlarms(uid).filter((a) => a.id !== proposal.existingId);
              persistAlarms(filtered, uid);
            }
            undoFn = async () => {
              if (uid && !data.isDemoMode) {
                await data.saveAlarm(old, old.id);
              } else {
                const next = [...loadSavedAlarms(uid), old];
                persistAlarms(next, uid);
              }
            };
          } else {
            const newAlarm: AlarmItem = {
              id: stableId,
              userId: uid || 'local',
              time: proposal.alarmTime || '07:00',
              label: proposal.title || 'ডিউটি অ্যালার্ম',
              isEnabled: true,
              repeatDays: [6, 0, 1, 2, 3, 4],
              toneId: 'gentle_chime',
            };
            if (uid && !data.isDemoMode) {
              await data.saveAlarm(newAlarm, stableId);
            } else {
              const next = [...loadSavedAlarms(uid).filter((a) => a.id !== stableId), newAlarm];
              persistAlarms(next, uid);
            }
            undoFn = async () => {
              if (uid && !data.isDemoMode) {
                await data.deleteAlarm(stableId);
              } else {
                const next = loadSavedAlarms(uid).filter((a) => a.id !== stableId);
                persistAlarms(next, uid);
              }
            };
          }
        }

        const savedSummary = formatSavedSummary(proposal, actionLang);
        void logXonaUsageEventClient({
          inputType: pendingProposalInputRef.current,
          actionCategory: classifyXonaActionCategory({
            kind: proposal.kind,
            expenseCategory: proposal.expenseCategory,
            activeTab: currentGuide.id,
            hintText: `${proposal.title || ''} ${proposal.notes || ''}`,
          }),
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        setPendingProposal(null);
        pendingProposalRef.current = null;
        setPendingClarification(null);

        const undoId = `undo_${Date.now()}`;
        const kindLabel =
          proposal.kind === 'overtime'
            ? isActionBn
              ? 'ওভারটাইম'
              : 'Overtime'
            : proposal.kind === 'expense'
            ? proposal.items && proposal.items.length >= 2
              ? isActionBn
                ? 'বাজার'
                : 'Bazar'
              : isActionBn
              ? 'খরচ'
              : 'Expense'
            : proposal.kind === 'attendance'
            ? isActionBn
              ? 'হাজিরা'
              : 'Attendance'
            : isActionBn
            ? 'রেকর্ড'
            : 'Entry';
        const doneText = buildXonaSavedReply(savedSummary, actionLang, Date.now());
        const doneMsg: XonaChatMessage = {
          id: `xona_done_${Date.now()}`,
          role: 'assistant',
          text: doneText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: actionLang,
          savedCard: {
            title: kindLabel,
            summary: savedSummary,
            undoId,
            isUndone: false,
          },
        };
        setMessages((prev) => [...prev, doneMsg]);
        speakAndMaybeResume(doneMsg.id, doneMsg.text, actionLang, callModeRef.current);

        setPendingUndo({
          id: undoId,
          message: savedSummary,
          secondsLeft: 8,
          runUndo: undoFn,
        });
      } catch {
        void logXonaUsageEventClient({
          inputType: pendingProposalInputRef.current,
          actionCategory: classifyXonaActionCategory({
            kind: proposal.kind,
            expenseCategory: proposal.expenseCategory,
            activeTab: currentGuide.id,
          }),
          activeTab: currentGuide.id,
          result: 'failed',
          isDemoMode: data.isDemoMode,
        });
        const errMsg: XonaChatMessage = {
          id: `xona_err_${Date.now()}`,
          role: 'assistant',
          text: isActionBn
            ? 'দুঃখিত, এই মুহূর্তে সেভ করা যায়নি। একটু পর আবার চেষ্টা করুন।'
            : 'Sorry, could not save right now. Please try again shortly.',
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: actionLang,
        };
        setMessages((prev) => [...prev, errMsg]);
        speakAndMaybeResume(errMsg.id, errMsg.text, actionLang, callModeRef.current);
      } finally {
        setIsExecutingAction(false);
      }
    },
    [currentGuide.id, data, isExecutingAction, sessionReplyLang, speakAndMaybeResume]
  );

  const handleCancelProposal = useCallback(() => {
    const cancelLang: 'bn' | 'en' = pendingProposal?.rawTranscript
      ? detectXonaReplyLanguage(pendingProposal.rawTranscript, sessionReplyLang)
      : sessionReplyLang;
    setPendingProposal(null);
    pendingProposalRef.current = null;
    const cancelText = buildXonaCancelReply(cancelLang, Date.now());
    const cancelMsg: XonaChatMessage = {
      id: `xona_cancel_${Date.now()}`,
      role: 'assistant',
      text: cancelText,
      timestamp: new Date().toISOString(),
      tabId: currentGuide.id,
      replyLang: cancelLang,
    };
    setMessages((prev) => [...prev, cancelMsg]);
    speakAndMaybeResume(cancelMsg.id, cancelMsg.text, cancelLang, callModeRef.current);
  }, [currentGuide.id, pendingProposal, sessionReplyLang, speakAndMaybeResume]);

  const handleRunUndo = useCallback(async () => {
    if (!pendingUndo) return;
    const undoObj = pendingUndo;
    setPendingUndo(null);
    const undoLang: 'bn' | 'en' = hasBengaliScript(undoObj.message) ? 'bn' : sessionReplyLang;
    try {
      await undoObj.runUndo();
      const undoMsg: XonaChatMessage = {
        id: `xona_undo_${Date.now()}`,
        role: 'assistant',
        text:
          undoLang === 'bn'
            ? `আগের অবস্থায় ফিরিয়ে দিয়েছি (${undoObj.message})।`
            : `Undone (${undoObj.message}).`,
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
        replyLang: undoLang,
      };
      setMessages((prev) => [
        ...prev.map((m) =>
          m.savedCard?.undoId === undoObj.id
            ? { ...m, savedCard: { ...m.savedCard, isUndone: true } }
            : m
        ),
        undoMsg,
      ]);
    } catch {
      setVoiceError(
        undoLang === 'bn' ? 'দুঃখিত, এই মুহূর্তে ফেরানো যায়নি।' : 'Could not undo right now.'
      );
    }
  }, [currentGuide.id, pendingUndo, sessionReplyLang]);

  const askXona = useCallback(
    async (
      rawQuestion: string,
      inputType: 'voice' | 'chat' = 'chat',
      opts?: { fromCall?: boolean; skipUserEcho?: boolean; queuedId?: string }
    ) => {
      const fromCall = Boolean(opts?.fromCall || callModeRef.current);
      const question = rawQuestion.trim();
      if (!question || isSending || isStreaming) return;
      setVoiceError('');
      setInputText('');
      setRetryStatus('');

      if (!opts?.skipUserEcho) {
        const userMsg: XonaChatMessage = {
          id: `usr_${Date.now()}`,
          role: 'user',
          text: question,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
        };
        setMessages((prev) => [...prev, userMsg]);
      }

      // Mirror reply language strictly to the user's message (Bangla/Banglish -> 'bn', English -> 'en').
      // Never force reply language from app UI language.
      const replyLang = detectXonaReplyLanguage(question, 'bn');
      setSessionReplyLang(replyLang);
      const isReplyBn = replyLang === 'bn';

      // Lightweight session follow-up context ("আরও বলো", "উদাহরণ দাও", "তারপর?")
      const isFollowUp =
        /(আরও\s*বল|আরেকটু\s*বল|উদাহরণ\s*দাও|উদাহরণ|তারপর\??|tell\s*me\s*more|example\s*please)/i.test(
          question
        ) && lastTopicTabRef.current;
      if (isFollowUp && lastTopicTabRef.current) {
        const followGuide = resolveActiveXonaGuide(lastTopicTabRef.current);
        const followText = isReplyBn
          ? `অবশ্যই! **${followGuide.labelBn}** নিয়ে একটা সহজ উদাহরণ:\n\n> ${followGuide.exampleBn}\n\nআর কিছু জানতে চাইলে বলুন।`
          : `Sure! Here's an easy tip for **${followGuide.labelEn}**:\n\n> ${followGuide.exampleEn}`;
        streamAssistantReply({
          id: `xona_follow_${Date.now()}`,
          fullText: followText,
          replyLang,
          navTarget: resolveGuideNavTarget(followGuide.id),
          fromCall,
        });
        return;
      }

      // RULE 1 (HIGHEST PRIORITY): GUIDE / HOW-TO questions ALWAYS return built-in guide answers (cached + streamed).
      const isGuideIntent = isXonaGuideQuestion(question);
      if (isGuideIntent) {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        const guideAns = answerXonaFromInAppGuide({
          question,
          activeTab,
          moreSubView,
          lang: replyLang,
        });
        const guideNavTarget = !guideAns.isUnknown
          ? resolveGuideNavTarget(guideAns.matchedTabId)
          : undefined;
        const guideCacheKey = `${replyLang}::${currentGuide.id}::${normalizeCacheQuestion(question)}`;
        const cachedGuide = readXonaGuideCache(guideCacheKey);

        if (cachedGuide) {
          if (guideAns.matchedTabId) lastTopicTabRef.current = guideAns.matchedTabId;
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          streamAssistantReply({
            id: `xona_cache_${Date.now()}`,
            fullText: cachedGuide,
            replyLang,
            navTarget: guideNavTarget,
            demoTourTabId: guideAns.matchedTabId || currentGuide.id,
            fromCall,
          });
          return;
        }

        if (!guideAns.isUnknown) {
          if (guideAns.matchedTabId) lastTopicTabRef.current = guideAns.matchedTabId;
          writeXonaGuideCache(guideCacheKey, guideAns.reply);
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          streamAssistantReply({
            id: `xona_guide_${Date.now()}`,
            fullText: guideAns.reply,
            replyLang,
            navTarget: guideNavTarget,
            demoTourTabId: guideAns.matchedTabId || currentGuide.id,
            fromCall,
          });
          return;
        }
      }

      // 2. Deterministic entry, explicit navigation, report/data query & safety parser
      const snapshot = buildDataSnapshot();
      const parsed = isGuideIntent
        ? ({ type: 'none' } as const)
        : parseXonaIntent(question, snapshot, pendingClarification);

      if (parsed.type === 'navigate') {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        lastTopicTabRef.current = parsed.target.sub || parsed.target.tab;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'navigation',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const replyText = isReplyBn ? parsed.replyBn : parsed.replyEn;
        if (onNavigate) {
          onNavigate(
            parsed.target.tab,
            parsed.target.sub,
            parsed.target.dateISO,
            parsed.target.subTabHint
          );
        }
        streamAssistantReply({
          id: `xona_nav_${Date.now()}`,
          fullText: replyText,
          replyLang,
          navTarget: parsed.target,
          fromCall,
        });
        return;
      }

      if (parsed.type === 'protected_guide') {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'guide',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const replyText = isReplyBn ? parsed.replyBn : parsed.replyEn;
        streamAssistantReply({
          id: `xona_prot_${Date.now()}`,
          fullText: `> ⚠️ ${replyText}`,
          replyLang,
          navTarget: parsed.navigate,
          fromCall,
        });
        return;
      }

      if (parsed.type === 'query') {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        if (parsed.navigate) lastTopicTabRef.current = parsed.navigate.sub || parsed.navigate.tab;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: classifyXonaActionCategory({
            parsedType: 'query',
            activeTab: currentGuide.id,
            hintText: question,
          }),
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const replyText = isReplyBn ? parsed.replyBn : parsed.replyEn;
        streamAssistantReply({
          id: `xona_qry_${Date.now()}`,
          fullText: replyText,
          replyLang,
          navTarget: parsed.navigate,
          richBlocks: parsed.richBlocks,
          fromCall,
        });
        return;
      }

      if (parsed.type === 'clarify') {
        setPendingClarification(parsed.clarification);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: classifyXonaActionCategory({
            kind: parsed.clarification.pendingKind,
            expenseCategory: parsed.clarification.pendingCategory,
            activeTab: currentGuide.id,
            hintText: question,
            isUnknown: !parsed.clarification.pendingKind,
          }),
          activeTab: currentGuide.id,
          result: 'unknown',
          isDemoMode: data.isDemoMode,
        });
        const qText = isReplyBn ? parsed.clarification.questionBn : parsed.clarification.questionEn;
        const qReplies = isReplyBn
          ? parsed.clarification.quickRepliesBn
          : parsed.clarification.quickRepliesEn;
        streamAssistantReply({
          id: `xona_clar_${Date.now()}`,
          fullText: qText,
          replyLang,
          quickReplies: qReplies,
          fromCall,
        });
        return;
      }

      if (parsed.type === 'action') {
        setPendingClarification(null);
        pendingProposalInputRef.current = inputType;
        setPendingProposal(parsed.proposal);
        pendingProposalRef.current = parsed.proposal;
        // Pause auto-listen in Call Mode so user reviews and confirms card explicitly!
        if (fromCall) setCallPhase('confirming');
        const speakPrompt = isReplyBn
          ? 'নিচে নিশ্চিত করার কার্ড দেখিয়েছি। সব ঠিক থাকলে হ্যাঁ যোগ করুন চাপুন, না হলে বদলান বা না চাপুন।'
          : 'I prepared a confirmation card below. Please review and tap Yes, Edit, or No.';
        if (fromCall) setLastCallReply({ id: parsed.proposal.id, text: speakPrompt, replyLang });
        if (autoSpeak) {
          speakText(parsed.proposal.id, speakPrompt, replyLang);
        }
        return;
      }

      // 3. Built-in guide fallback before calling Worker
      setPendingClarification(null);
      const localGuide = answerXonaFromInAppGuide({
        question,
        activeTab,
        moreSubView,
        lang: replyLang,
      });
      const optionalNavTarget = !localGuide.isUnknown
        ? resolveGuideNavTarget(localGuide.matchedTabId)
        : undefined;

      const cacheKey = `${replyLang}::${currentGuide.id}::${normalizeCacheQuestion(question)}`;
      const cachedReply = readXonaGuideCache(cacheKey);
      if (cachedReply) {
        if (localGuide.matchedTabId) lastTopicTabRef.current = localGuide.matchedTabId;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: classifyXonaActionCategory({
            activeTab: currentGuide.id,
            isUnknown: false,
            hintText: question,
          }),
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: `xona_cache_${Date.now()}`,
          fullText: cachedReply,
          replyLang,
          navTarget: optionalNavTarget,
          demoTourTabId: localGuide.matchedTabId || currentGuide.id,
          fromCall,
        });
        return;
      }

      if (!localGuide.isUnknown) {
        if (localGuide.matchedTabId) lastTopicTabRef.current = localGuide.matchedTabId;
        writeXonaGuideCache(cacheKey, localGuide.reply);
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'guide',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: `xona_guide_${Date.now()}`,
          fullText: localGuide.reply,
          replyLang,
          navTarget: optionalNavTarget,
          demoTourTabId: localGuide.matchedTabId || currentGuide.id,
          fromCall,
        });
        return;
      }

      // 4. Enforce per-user daily Worker call limit
      if (readDailyWorkerCount(userId) >= XONA_DAILY_WORKER_LIMIT) {
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'unknown',
          activeTab: currentGuide.id,
          result: 'failed',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: `xona_limit_${Date.now()}`,
          fullText: isReplyBn ? XONA_DAILY_LIMIT_REPLY_BN : XONA_DAILY_LIMIT_REPLY_EN,
          replyLang,
          fromCall,
        });
        return;
      }

      // 5. No built-in/cached guide -> ask server/Worker ONLY for free conversation.
      //    ALWAYS clear any stale entry card or clarification so a server error NEVER mixes with a wrong card!
      setPendingClarification(null);
      setPendingProposal(null);
      pendingProposalRef.current = null;
      //    Auto-retries 2x with short delay + flash -> flash-lite fallback on 429/500/502/503/504/timeout.
      //    If offline or all retries fail, queues message safely so it is never lost.
      const assistantMsgId = `xona_${Date.now()}`;
      const clearMatchingQueued = () => {
        if (opts?.queuedId) {
          setQueuedMessages(removeXonaQueuedMessage(userId, opts.queuedId));
        } else {
          const hit = readXonaQueue(userId).find(
            (m) => m.text.trim().toLowerCase() === question.toLowerCase()
          );
          if (hit) setQueuedMessages(removeXonaQueuedMessage(userId, hit.id));
        }
      };

      const isDeviceOffline =
        typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isDeviceOffline) {
        const queuedItem = enqueueXonaMessage(userId, {
          text: question,
          inputType,
          replyLang,
          tabId: currentGuide.id,
        });
        setQueuedMessages(readXonaQueue(userId));
        void logXonaUsageEventClient({
          inputType,
          actionCategory: classifyXonaActionCategory({
            activeTab: currentGuide.id,
            isUnknown: true,
            hintText: question,
          }),
          activeTab: currentGuide.id,
          result: 'failed',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: assistantMsgId,
          fullText: isReplyBn ? XONA_OFFLINE_QUEUED_BN : XONA_OFFLINE_QUEUED_EN,
          replyLang,
          isUnknown: true,
          navTarget: optionalNavTarget,
          retryPromptText: question,
          retryInputType: inputType,
          isQueued: true,
          queuedId: queuedItem.id,
          fromCall,
        });
        return;
      }

      streamStoppedRef.current = false;
      const controller = new AbortController();
      streamAbortRef.current = controller;
      setIsSending(true);
      setRetryStatus('');
      if (fromCall) setCallPhase('thinking');
      let replyText = '';
      let isUnknown = false;
      let outcome: 'success' | 'failed' | 'unknown' = 'failed';
      let streamedLive = false;
      let proxyReturnedWorkerError = false;
      const eventId = `xev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const targetWorkerUrl =
        publicConfig.workerUrl && isSafeHttpsGatewayUrl(publicConfig.workerUrl)
          ? publicConfig.workerUrl.replace(/\/+$/, '')
          : XONA_DEFAULT_WORKER_URL;

      const onRetryNotice = () => {
        if (!streamStoppedRef.current) {
          setRetryStatus(isReplyBn ? XONA_RETRYING_BN : XONA_RETRYING_EN);
        }
      };

      const tryConsumeLiveStream = async (resp: Response): Promise<string | null> => {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (!resp.ok || !resp.body || (!ct.includes('text/event-stream') && !ct.includes('text/plain'))) {
          return null;
        }
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let consumedLen = 0;
        const ttsQueue = autoSpeakRef.current ? initStreamingTts(assistantMsgId, replyLang, fromCall) : null;
        let createdBubble = false;
        streamMsgIdRef.current = assistantMsgId;

        const pushPartial = (textNow: string, done: boolean) => {
          if (!createdBubble) {
            createdBubble = true;
            setRetryStatus('');
            setIsSending(false);
            setIsStreaming(true);
            setMessages((prev) => [
              ...prev,
              {
                id: assistantMsgId,
                role: 'assistant',
                text: textNow,
                timestamp: new Date().toISOString(),
                tabId: currentGuide.id,
                replyLang,
                navTarget: optionalNavTarget,
                isStreaming: !done,
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: textNow, isStreaming: !done } : m
              )
            );
          }
          if (fromCall && callModeRef.current) {
            setLastCallReply({
              id: assistantMsgId,
              text: textNow,
              replyLang,
              navTarget: optionalNavTarget,
              isStreaming: !done,
            });
          }
          if (ttsQueue && !ttsQueue.cancelled) {
            const { ready, nextConsumed } = splitReadySentences(textNow, consumedLen, done, replyLang);
            consumedLen = nextConsumed;
            if (ready.length > 0) {
              ttsQueue.items.push(...ready);
              pumpTtsQueue();
            }
            if (done) {
              ttsQueue.streamDone = true;
              pumpTtsQueue();
            }
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done || streamStoppedRef.current) break;
          buffer += decoder.decode(value, { stream: true });
          if (ct.includes('text/event-stream')) {
            const parts = buffer.split('\n\n');
            buffer = parts.pop() || '';
            for (const part of parts) {
              const dataLine = part
                .split('\n')
                .find((l) => l.startsWith('data:'));
              if (!dataLine) continue;
              const payload = dataLine.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const json = JSON.parse(payload);
                const chunk = json.delta || json.text || json.reply || '';
                if (typeof chunk === 'string' && chunk) accumulated += chunk;
              } catch {
                accumulated += payload;
              }
            }
          } else {
            accumulated += buffer;
            buffer = '';
          }
          if (accumulated.trim()) {
            pushPartial(accumulated, false);
          }
        }

        if (!accumulated.trim() || isXonaNavStubReply(accumulated)) {
          return null;
        }
        pushPartial(accumulated.trim(), true);
        streamedLive = true;
        streamMsgIdRef.current = null;
        setIsStreaming(false);
        return accumulated.trim();
      };

      try {
        let workerAnswered = false;
        try {
          const token = await auth.currentUser?.getIdToken().catch(() => null);
          const headers: Record<string, string> = token
            ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
            : { 'Content-Type': 'application/json' };
          const proxyResult = await fetchWithXonaRetry({
            url: '/api/xona/chat',
            init: { method: 'POST', headers },
            getBodyForAttempt: (_attempt, model) =>
              JSON.stringify({
                question,
                message: question,
                activeTab,
                moreSubView,
                lang: replyLang,
                inputType,
                eventId,
                skipLocalGuide: true,
                stream: true,
                model,
                fallbackModel: XONA_FALLBACK_MODEL,
              }),
            signal: controller.signal,
            maxRetries: XONA_DEFAULT_MAX_RETRIES,
            retryDelaysMs: XONA_DEFAULT_RETRY_DELAYS_MS,
            timeoutMs: 12000,
            onRetry: onRetryNotice,
          });
          const resp = proxyResult.response;
          if (resp) {
            const liveText = await tryConsumeLiveStream(resp);
            if (liveText) {
              workerAnswered = true;
              replyText = liveText;
              isUnknown = false;
              outcome = 'success';
              incrementDailyWorkerCount(userId);
              writeXonaGuideCache(cacheKey, replyText);
              clearMatchingQueued();
            } else if (!streamStoppedRef.current) {
              const ct = (resp.headers.get('content-type') || '').toLowerCase();
              if (ct.includes('application/json')) {
                const resData = await resp.json().catch(() => ({}));
                const candidate = typeof resData.reply === 'string' ? resData.reply.trim() : '';
                if (
                  resp.ok &&
                  resData.ok &&
                  resData.source === 'external_xona' &&
                  candidate &&
                  !isXonaNavStubReply(candidate)
                ) {
                  workerAnswered = true;
                  replyText = candidate;
                  isUnknown = false;
                  outcome = 'success';
                  incrementDailyWorkerCount(userId);
                  writeXonaGuideCache(cacheKey, replyText);
                  clearMatchingQueued();
                } else if (resData.source === 'worker_error') {
                  proxyReturnedWorkerError = true;
                }
              }
            }
          }
        } catch {
          // Proxy unreachable or aborted
        }

        // Only call direct Worker when Express proxy itself was unreachable (not after proxy already retried 2x)
        if (!workerAnswered && !proxyReturnedWorkerError && !streamStoppedRef.current) {
          try {
            const workerRes = await fetchWithXonaRetry({
              url: `${targetWorkerUrl}/xona/chat`,
              init: {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Accept: 'text/event-stream, application/json',
                },
              },
              getBodyForAttempt: (_attempt, model) =>
                JSON.stringify({
                  message: question.slice(0, 600),
                  lang: replyLang,
                  stream: true,
                  model,
                  fallbackModel: XONA_FALLBACK_MODEL,
                }),
              signal: controller.signal,
              maxRetries: XONA_DEFAULT_MAX_RETRIES,
              retryDelaysMs: XONA_DEFAULT_RETRY_DELAYS_MS,
              timeoutMs: 9000,
              onRetry: onRetryNotice,
            });
            const workerResp = workerRes.response;
            if (workerResp) {
              const liveWorkerText = await tryConsumeLiveStream(workerResp);
              if (liveWorkerText) {
                workerAnswered = true;
                replyText = liveWorkerText;
                isUnknown = false;
                outcome = 'success';
                incrementDailyWorkerCount(userId);
                writeXonaGuideCache(cacheKey, replyText);
                clearMatchingQueued();
              } else if (workerResp.ok && !streamStoppedRef.current) {
                const wData = (await workerResp.json().catch(() => ({}))) as { reply?: string };
                const candidate = typeof wData.reply === 'string' ? wData.reply.trim() : '';
                if (candidate && !isXonaNavStubReply(candidate)) {
                  const sanitized = sanitizeXonaErrorForUser(candidate, replyLang);
                  const expectedFallback = isReplyBn
                    ? XONA_WORKER_DOWN_REPLY_BN
                    : XONA_WORKER_DOWN_REPLY_EN;
                  if (sanitized !== expectedFallback || candidate === expectedFallback) {
                    workerAnswered = true;
                    replyText = candidate;
                    isUnknown = false;
                    outcome = 'success';
                    incrementDailyWorkerCount(userId);
                    writeXonaGuideCache(cacheKey, replyText);
                    clearMatchingQueued();
                  }
                }
              }
            }
          } catch {
            // Worker unavailable or aborted
          }
        }

        if (streamStoppedRef.current) {
          setRetryStatus('');
          setIsSending(false);
          setIsStreaming(false);
          return;
        }

        if (!workerAnswered) {
          replyText = sanitizeXonaErrorForUser('', replyLang);
          isUnknown = true;
          outcome = 'failed';
        }
      } catch {
        if (streamStoppedRef.current) return;
        replyText = sanitizeXonaErrorForUser('', replyLang);
        isUnknown = true;
        outcome = 'failed';
      } finally {
        streamAbortRef.current = null;
        setRetryStatus('');
        setIsSending(false);
      }

      let queuedItem: XonaQueuedMessage | null = null;
      if (outcome === 'failed') {
        queuedItem = enqueueXonaMessage(userId, {
          text: question,
          inputType,
          replyLang,
          tabId: currentGuide.id,
        });
        setQueuedMessages(readXonaQueue(userId));
      }

      void logXonaUsageEventClient({
        eventId,
        inputType,
        actionCategory: classifyXonaActionCategory({
          activeTab: currentGuide.id,
          isUnknown,
          hintText: question,
        }),
        activeTab: currentGuide.id,
        result: outcome,
        isDemoMode: data.isDemoMode,
      });

      if (!streamedLive && !streamStoppedRef.current) {
        streamAssistantReply({
          id: assistantMsgId,
          fullText: replyText,
          replyLang,
          isUnknown,
          navTarget: optionalNavTarget,
          retryPromptText: outcome === 'failed' ? question : undefined,
          retryInputType: outcome === 'failed' ? inputType : undefined,
          isQueued: Boolean(queuedItem),
          queuedId: queuedItem?.id,
          fromCall,
        });
      }
    },
    [
      activeTab,
      autoSpeak,
      buildDataSnapshot,
      currentGuide.id,
      data.isDemoMode,
      initStreamingTts,
      isSending,
      isStreaming,
      moreSubView,
      onNavigate,
      pendingClarification,
      publicConfig.workerUrl,
      pumpTtsQueue,
      speakText,
      streamAssistantReply,
      userId,
    ]
  );

  useEffect(() => {
    askXonaRef.current = askXona;
  }, [askXona]);

  // Listen to online/offline transitions and queue updates; auto-resend oldest queued item when back online.
  useEffect(() => {
    const onQueueUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string }>).detail;
      if (!detail || detail.userId === (userId || 'guest')) {
        setQueuedMessages(readXonaQueue(userId));
      }
    };
    const onOnline = () => {
      setIsOffline(false);
      const pending = readXonaQueue(userId);
      setQueuedMessages(pending);
      if (pending.length > 0 && !isSending && !isStreaming) {
        const first = pending[0];
        void askXonaRef.current?.(first.text, first.inputType, {
          fromCall: false,
          skipUserEcho: true,
          queuedId: first.id,
        });
      }
    };
    const onOffline = () => {
      setIsOffline(true);
    };
    window.addEventListener(XONA_QUEUE_EVENT, onQueueUpdated);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener(XONA_QUEUE_EVENT, onQueueUpdated);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [isSending, isStreaming, userId]);

  const handleToggleSingleMic = () => {
    if (isListening) {
      stopListening();
      return;
    }
    startRecognition(false);
  };

  const handleClearHistory = () => {
    stopSpeaking();
    setMessages([]);
    setLastCallReply(null);
    lastTopicTabRef.current = null;
    setConfirmClearOpen(false);
    try {
      localStorage.removeItem(historyStorageKey);
    } catch {
      // ignore
    }
  };

  const handleHideButton = () => {
    setIsOpen(false);
    setIsHidden(true);
    writeXonaHiddenPreference(userId, true);
  };

  const handleRestoreButton = () => {
    setIsHidden(false);
    writeXonaHiddenPreference(userId, false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight: pos.right,
      startBottom: pos.bottom,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dx = dragRef.current.startX - e.clientX;
    const dy = dragRef.current.startY - e.clientY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 375;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
    const minBottom = vw < 640 ? 148 : 20;
    const nextRight = Math.max(12, Math.min(Math.max(12, vw - 140), dragRef.current.startRight + dx));
    const nextBottom = Math.max(
      minBottom,
      Math.min(Math.max(minBottom, vh - 88), dragRef.current.startBottom + dy)
    );
    setPos({ right: nextRight, bottom: nextBottom });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const wasMoved = dragRef.current?.moved;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (wasMoved) {
      try {
        localStorage.setItem(posStorageKey, JSON.stringify(pos));
      } catch {
        // ignore
      }
    } else {
      handleOpenSheet('chat');
    }
  };

  const speakTourStep = useCallback(
    (tour: XonaTourDefinition, stepIndex: number) => {
      const s = tour.steps[stepIndex];
      if (!s) return;
      const tourLang: 'bn' | 'en' = sessionReplyLang;
      const voiceText = tourLang === 'bn' ? s.voiceBn : s.voiceEn;
      speakText(`tour_${tour.tabId}_${stepIndex}`, voiceText, tourLang);
    },
    [sessionReplyLang, speakText]
  );

  const startDemoTour = useCallback(
    (tabId?: string) => {
      const tour = resolveXonaDemoTour(tabId || currentGuide.id);
      const returnTab: NavTab = activeTab === 'overtime' ? 'attendance' : activeTab;
      const returnSub: MoreSubView = moreSubView;
      stopStreaming();
      stopListening();
      setActiveTour({
        tour,
        stepIndex: 0,
        returnTab,
        returnSub,
      });
      // Navigate to the real tab (NEVER saves/modifies any data)
      if (onNavigate) {
        if (tour.tab === 'overtime') {
          onNavigate('overtime');
        } else {
          onNavigate(tour.tab, tour.sub);
        }
      }
      if (autoSpeakRef.current) {
        window.setTimeout(() => speakTourStep(tour, 0), 260);
      }
    },
    [activeTab, currentGuide.id, moreSubView, onNavigate, speakTourStep, stopListening, stopStreaming]
  );

  const handleTourStepChange = useCallback(
    (nextIndex: number) => {
      setActiveTour((prev) => {
        if (!prev) return null;
        const clamped = Math.max(0, Math.min(prev.tour.steps.length - 1, nextIndex));
        if (autoSpeakRef.current) {
          speakTourStep(prev.tour, clamped);
        }
        return { ...prev, stepIndex: clamped };
      });
    },
    [speakTourStep]
  );

  const handleCloseTour = useCallback(
    (reopenChat = false) => {
      stopSpeaking();
      setActiveTour((prev) => {
        if (prev && onNavigate) {
          onNavigate(prev.returnTab, prev.returnSub);
        }
        return null;
      });
      if (reopenChat) {
        setViewMode('chat');
        setIsOpen(true);
      }
    },
    [onNavigate, stopSpeaking]
  );

  const toggleInChatDemo = useCallback((msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, showChatDemo: !m.showChatDemo } : m))
    );
  }, []);

  // OFF in admin OR suppressed on admin/payment screens => FULLY gone (no edge tab either!)
  if (!configLoaded || !publicConfig.enabled || suppressed) {
    return null;
  }

  // Hidden by user choice => show a compact, reversible edge tab ("জোনা") so one tap restores full button!
  if (isHidden && !isOpen && !activeTour) {
    return (
      <button
        type="button"
        data-testid="xona-edge-tab"
        aria-label={isBn ? 'জোনা ফিরিয়ে আনুন' : 'Show Xona'}
        title={isBn ? 'জোনা দেখান' : 'Show Xona'}
        onClick={handleRestoreButton}
        className="fixed right-0 z-30 min-h-[48px] pl-2.5 pr-2 py-1.5 rounded-l-2xl bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-[0_8px_22px_-6px_rgba(6,78,59,0.58)] border-y-2 border-l-2 border-white/90 dark:border-slate-800 flex items-center gap-1.5 cursor-pointer no-print select-none active:scale-[0.97] transition-transform bottom-[calc(152px+env(safe-area-inset-bottom,0px))] sm:bottom-6"
      >
        <XonaAvatar size="sm" />
        <span className="text-[13px] font-extrabold leading-none whitespace-nowrap">
          {XONA_ASSISTANT_NAME_BN}
        </span>
      </button>
    );
  }

  const isReplySessionBn = sessionReplyLang === 'bn';
  const quickChips = isReplySessionBn ? currentGuide.quickChipsBn : currentGuide.quickChipsEn;
  const effectiveCardLang: 'bn' | 'en' = pendingProposal?.rawTranscript
    ? detectXonaReplyLanguage(pendingProposal.rawTranscript, sessionReplyLang)
    : sessionReplyLang;

  const callPhaseLabel = (() => {
    switch (callPhase) {
      case 'listening':
        return isReplySessionBn ? 'শুনছি… বলুন' : 'Listening… speak now';
      case 'thinking':
        return retryStatus || (isReplySessionBn ? 'ভাবছি…' : 'Thinking…');
      case 'speaking':
        return isReplySessionBn ? 'বলছি…' : 'Speaking…';
      case 'confirming':
        return isReplySessionBn ? 'নিচে যাচাই করুন' : 'Please confirm below';
      case 'error':
        return isReplySessionBn ? 'মাইক্রোফোন চালু হয়নি' : 'Mic unavailable';
      default:
        return isReplySessionBn ? 'কথা বলতে মাইক চাপুন' : 'Tap mic to speak';
    }
  })();

  const isCallActiveWave = callPhase === 'listening' || callPhase === 'speaking';

  return (
    <>
      {/* Draggable Gradient Floating Pill Button (safe above mobile bottom nav) */}
      {!isOpen && !activeTour && (
        <div
          data-testid="xona-floating-wrapper"
          className="fixed z-30 flex items-center gap-1.5 no-print select-none max-w-[calc(100vw-24px)]"
          style={{
            right: `${pos.right}px`,
            bottom: `calc(${pos.bottom}px + env(safe-area-inset-bottom, 0px))`,
            touchAction: 'none',
          }}
        >
          <button
            type="button"
            data-testid="xona-hide-btn"
            aria-label={isBn ? 'জোনা লুকান' : 'Hide Xona'}
            title={isBn ? 'লুকিয়ে রাখুন' : 'Hide'}
            onClick={handleHideButton}
            className="w-8 h-8 rounded-full bg-white/95 dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-300 flex items-center justify-center shadow-sm cursor-pointer shrink-0 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="xona-floating-btn"
            aria-label={
              isBn ? `${XONA_ASSISTANT_NAME_BN} সহায়ক খুলুন` : `Open ${XONA_ASSISTANT_NAME_BN}`
            }
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="h-12 pl-2 pr-4 rounded-full bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-[0_10px_28px_-8px_rgba(6,78,59,0.62)] ring-2 ring-white dark:ring-slate-900 flex items-center gap-2.5 cursor-grab active:cursor-grabbing active:scale-[0.97] transition-transform shrink-0"
          >
            <XonaAvatar size="sm" />
            <span className="flex flex-col items-start leading-none">
              <span className="text-[15px] font-extrabold tracking-tight whitespace-nowrap">
                {XONA_ASSISTANT_NAME_BN}
              </span>
              <span className="text-[10.5px] font-medium text-emerald-100 whitespace-nowrap mt-0.5">
                {isBn ? 'কথা বলুন' : 'Assistant'}
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Sheet / Desktop Floating Side Panel */}
      {isOpen && !activeTour && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            isBn ? `${XONA_ASSISTANT_NAME_BN} সহায়ক` : `${XONA_ASSISTANT_NAME_BN} Assistant`
          }
          data-testid="xona-bottom-sheet"
          className="fixed inset-0 z-50 flex items-end justify-center md:items-end md:justify-end md:p-5 bg-slate-950/55 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none md:pointer-events-none no-print"
        >
          {/* Mobile backdrop tap to close */}
          <div
            className="fixed inset-0 md:hidden"
            aria-hidden="true"
            onClick={() => setIsOpen(false)}
          />

          <div className="relative z-10 w-full md:w-[416px] max-w-lg max-h-[88dvh] md:h-[min(680px,calc(100vh-40px))] rounded-t-[24px] md:rounded-[24px] bg-[#FFFBF2] dark:bg-slate-900 border-t border-x md:border border-[#D1FAE5] dark:border-slate-700/80 shadow-[0_24px_60px_-16px_rgba(6,78,59,0.38)] flex flex-col overflow-hidden md:pointer-events-auto">
            {/* Mobile grab handle */}
            <div className="pt-2.5 pb-1 flex justify-center md:hidden bg-white dark:bg-slate-900 shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Sheet Header: Avatar + জোনা + Online dot + Controls */}
            <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-[#D1FAE5]/90 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <XonaAvatar size="md" />
                  <span
                    aria-hidden="true"
                    className="w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900 absolute right-0 bottom-0"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[16px] font-extrabold text-[#064E3B] dark:text-emerald-300 leading-tight truncate">
                      {XONA_ASSISTANT_NAME_BN}
                    </h2>
                    <span className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      · {isBn ? 'অনলাইন' : 'Online'}
                    </span>
                  </div>
                  <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
                    {isBn ? currentGuide.labelBn : currentGuide.labelEn}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="xona-autospeak-toggle"
                  aria-label={isBn ? 'ভয়েস উত্তর চালু/বন্ধ' : 'Toggle voice reply'}
                  title={
                    autoSpeak
                      ? isBn
                        ? 'ভয়েস চালু'
                        : 'Voice ON'
                      : isBn
                      ? 'ভয়েস বন্ধ'
                      : 'Voice OFF'
                  }
                  onClick={() => {
                    const nextEnabled = !autoSpeak;
                    if (!nextEnabled) stopSpeaking();
                    setAutoSpeak(nextEnabled);
                    writeXonaVoicePrefs(userId, { enabled: nextEnabled, rate: userVoiceRate });
                  }}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    autoSpeak
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  data-testid="xona-clear-history-btn"
                  aria-label={isBn ? 'ইতিহাস মুছুন' : 'Clear history'}
                  onClick={() => setConfirmClearOpen(true)}
                  className="w-10 h-10 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid="xona-close-btn"
                  aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                  onClick={() => setIsOpen(false)}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Clean Chat | Call Mode Switcher */}
            <div className="px-4 py-2 bg-white/90 dark:bg-slate-900/95 border-b border-[#D1FAE5]/70 dark:border-slate-800 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#ECFDF5] dark:bg-slate-800">
                <button
                  type="button"
                  data-testid="xona-chat-mode-btn"
                  onClick={handleExitCallMode}
                  className={`min-h-[40px] px-3 rounded-xl text-[13.5px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'chat'
                      ? 'bg-white dark:bg-slate-900 text-[#064E3B] dark:text-emerald-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#064E3B]'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>{isBn ? 'চ্যাট' : 'Chat'}</span>
                </button>
                <button
                  type="button"
                  data-testid="xona-call-mode-btn"
                  onClick={handleEnterCallMode}
                  className={`min-h-[40px] px-3 rounded-xl text-[13.5px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'call'
                      ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
                      : 'text-[#064E3B] dark:text-emerald-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{isBn ? 'কল মোড (কথা)' : 'Voice Call'}</span>
                </button>
              </div>
            </div>

            {/* Inline Clear History Confirmation */}
            {confirmClearOpen && (
              <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/45 border-b border-rose-200 dark:border-rose-900 flex items-center justify-between gap-2 text-[13px] shrink-0">
                <span className="font-semibold text-rose-900 dark:text-rose-200">
                  {isBn ? 'সব চ্যাট ইতিহাস মুছে ফেলবেন?' : 'Clear all chat history?'}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-[12.5px] font-bold cursor-pointer"
                  >
                    {isBn ? 'না' : 'No'}
                  </button>
                  <button
                    type="button"
                    data-testid="xona-confirm-clear-btn"
                    onClick={handleClearHistory}
                    className="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-[12.5px] font-bold cursor-pointer"
                  >
                    {isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
                  </button>
                </div>
              </div>
            )}

            {/* =============== CALL-LIKE VOICE CONVERSATION MODE =============== */}
            {viewMode === 'call' ? (
              <div
                data-testid="xona-call-view"
                className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#ECFDF5]/80 via-[#FFFBF2] to-[#FFFBF2] dark:from-[#064E3B]/35 dark:via-slate-900 dark:to-slate-900 px-4 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
              >
                <div className="flex flex-col items-center text-center space-y-4">
                  {/* Pulsing Avatar */}
                  <div className="relative flex items-center justify-center w-36 h-36">
                    {isCallActiveWave && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute inset-2 rounded-full border-2 border-[#059669]/45 xona-pulse-ring"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full border-2 border-[#059669]/25 xona-pulse-ring-delay"
                        />
                      </>
                    )}
                    <div className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] p-1.5 shadow-[0_14px_34px_-10px_rgba(6,78,59,0.55)] flex items-center justify-center">
                      <XonaAvatar size="lg" />
                    </div>
                  </div>

                  {/* Honest State Label */}
                  <div className="space-y-1">
                    <p
                      data-testid="xona-call-state"
                      className="text-[18px] font-extrabold text-[#064E3B] dark:text-emerald-300"
                    >
                      {callPhaseLabel}
                    </p>
                    <p className="text-[13px] text-slate-600 dark:text-slate-400">
                      {isBn
                        ? 'যেমন: "আজকে ২ ঘণ্টা ওভারটাইম" বা "হাজিরা কীভাবে কাজ করবে?"'
                        : 'Try: "2 hours overtime today" or "How does attendance work?"'}
                    </p>
                  </div>

                  {/* Live Waveform Bars */}
                  <div className="flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
                    {[0.4, 0.75, 1, 0.65, 0.9, 0.5, 0.7].map((scale, i) => (
                      <span
                        key={i}
                        className={`w-1.5 rounded-full transition-opacity ${
                          isCallActiveWave
                            ? 'h-7 bg-[#059669] dark:bg-emerald-400 xona-wave-bar opacity-100'
                            : 'h-2 bg-slate-300 dark:bg-slate-600 opacity-60'
                        }`}
                        style={{
                          animationDelay: `${i * 95}ms`,
                          transform: isCallActiveWave ? undefined : `scaleY(${scale})`,
                        }}
                      />
                    ))}
                  </div>

                  {/* Live User Transcript (always visible!) */}
                  {liveTranscript && (
                    <div className="w-full rounded-2xl bg-[#059669] text-white px-4 py-2.5 text-[15px] font-medium leading-[1.6] text-left">
                      {liveTranscript}
                    </div>
                  )}

                  {/* Full Confirm Card right inside Call Mode when an entry is proposed */}
                  {pendingProposal && (
                    <div className="w-full text-left">
                      <XonaActionCard
                        key={pendingProposal.id}
                        proposal={pendingProposal}
                        todayISO={data.todayISO}
                        lang={effectiveCardLang}
                        profile={data.profile}
                        isBusy={isExecutingAction}
                        onConfirm={executeProposal}
                        onCancel={handleCancelProposal}
                        onFridayHolidayChoice={(p) =>
                          executeProposal({
                            ...p,
                            kind: 'attendance',
                            attendanceStatus: 'weekly_holiday',
                            fridayChoiceNeeded: false,
                            existingId: data.attendance.find((a) => a.date === p.date)?.id,
                            previousRecord: data.attendance.find((a) => a.date === p.date),
                          })
                        }
                      />
                    </div>
                  )}

                  {/* Latest জোনা Reply Text (rich formatted + streaming in call mode too!) */}
                  {lastCallReply && !pendingProposal && (
                    <div className="w-full rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 text-left overflow-hidden">
                      <XonaRichMessage
                        text={lastCallReply.text}
                        lang={lastCallReply.replyLang}
                        richBlocks={lastCallReply.richBlocks}
                        isStreaming={lastCallReply.isStreaming}
                      />
                    </div>
                  )}

                  {/* Mic Permission / Honest Error Notice */}
                  {voiceError && (
                    <div className="w-full rounded-2xl bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-[13.5px] text-amber-900 dark:text-amber-200 space-y-2">
                      <p>{voiceError}</p>
                      <button
                        type="button"
                        onClick={handleExitCallMode}
                        className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 text-[13.5px] font-bold cursor-pointer"
                      >
                        {isBn ? 'চ্যাটে লিখুন' : 'Switch to Chat'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Call Controls (48-56px ergonomic touch targets) */}
                <div className="pt-5 flex items-center justify-center gap-4 shrink-0">
                  <button
                    type="button"
                    aria-label={isBn ? 'শব্দ চালু/বন্ধ' : 'Toggle speaker'}
                    onClick={() => {
                      const nextEnabled = !autoSpeak;
                      if (!nextEnabled) stopSpeaking();
                      setAutoSpeak(nextEnabled);
                      writeXonaVoicePrefs(userId, { enabled: nextEnabled, rate: userVoiceRate });
                    }}
                    className={`w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                      autoSpeak
                        ? 'bg-white dark:bg-slate-800 border-[#A7F3D0] dark:border-emerald-700 text-[#064E3B] dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {autoSpeak ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                  </button>

                  <button
                    type="button"
                    data-testid="xona-call-end-btn"
                    aria-label={isBn ? 'কল শেষ করুন' : 'End call'}
                    onClick={handleExitCallMode}
                    className="h-14 px-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[15px] flex items-center gap-2 shadow-lg shadow-rose-600/30 cursor-pointer active:scale-[0.97] transition-transform whitespace-nowrap"
                  >
                    <PhoneOff className="w-5 h-5 shrink-0" />
                    <span>{isBn ? 'কল শেষ' : 'End Call'}</span>
                  </button>

                  {(isSending || isStreaming) ? (
                    <button
                      type="button"
                      data-testid="xona-call-stop-btn"
                      aria-label={isBn ? 'উত্তর থামান' : 'Stop reply'}
                      onClick={stopStreaming}
                      className="w-12 h-12 rounded-full bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={isListening ? (isBn ? 'বিরতি' : 'Pause') : isBn ? 'আবার শুনুন' : 'Listen'}
                      onClick={() => {
                        if (isListening) {
                          stopListening();
                          setCallPhase('idle');
                        } else if (callPhase === 'speaking' || speakingMsgId) {
                          // Barge-in: stop speaking immediately and listen to the user
                          stopSpeaking();
                          startRecognition(true);
                        } else if (pendingProposal) {
                          setCallPhase('confirming');
                        } else {
                          startRecognition(true);
                        }
                      }}
                      className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isListening
                          ? 'bg-amber-500 text-white'
                          : 'bg-[#059669] hover:bg-[#064E3B] text-white'
                      }`}
                    >
                      {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    </button>
                  )}
                </div>

                {/* Compact Live Chat Transcript stays visible BELOW Call Mode */}
                {messages.length > 0 && (
                  <div
                    data-testid="xona-call-chat-preview"
                    className="mt-4 pt-3 border-t border-[#D1FAE5]/80 dark:border-slate-700/80 space-y-2 max-h-[168px] overflow-y-auto shrink-0"
                  >
                    <p className="text-[11px] font-bold text-[#047857] dark:text-emerald-300">
                      {isBn ? 'সাম্প্রতিক চ্যাট' : 'Recent chat'}
                    </p>
                    {messages.slice(-4).map((m) => {
                      const isA = m.role === 'assistant';
                      const mLang = m.replyLang || detectXonaReplyLanguage(m.text, sessionReplyLang);
                      return (
                        <div
                          key={`call-preview-${m.id}`}
                          className={`flex ${isA ? 'justify-start' : 'justify-end'}`}
                        >
                          <div
                            className={`max-w-[90%] rounded-2xl px-3 py-1.5 text-[12.5px] leading-snug ${
                              isA
                                ? 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-800 dark:text-slate-100'
                                : 'bg-[#059669] text-white'
                            }`}
                          >
                            {isA ? (
                              <span className="line-clamp-3">
                                {m.text.replace(/[#*>`|]/g, '').trim()}
                              </span>
                            ) : (
                              m.text
                            )}
                            {isA && m.demoTourTabId && (
                              <button
                                type="button"
                                onClick={() => startDemoTour(m.demoTourTabId)}
                                className="mt-1 block text-[11.5px] font-extrabold text-[#047857] dark:text-emerald-300 underline cursor-pointer"
                              >
                                {mLang === 'bn' ? 'ডেমো দেখুন' : 'Watch Demo'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* =============== CHAT MODE =============== */
              <>
                {/* Quick Chips per current tab */}
                <div className="px-3.5 py-2 bg-[#FFFBF2] dark:bg-slate-900 border-b border-[#D1FAE5]/70 dark:border-slate-800 overflow-x-auto flex items-center gap-2 shrink-0">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      data-testid="xona-quick-chip"
                      onClick={() => {
                        if (chip.includes('এই tab-এ') || chip.toLowerCase().includes('this tab')) {
                          const guideLang = detectXonaReplyLanguage(chip, sessionReplyLang);
                          setSessionReplyLang(guideLang);
                          const guideText = formatXonaGuideReply(currentGuide, guideLang);
                          lastTopicTabRef.current = currentGuide.id;
                          const u: XonaChatMessage = {
                            id: `usr_${Date.now()}`,
                            role: 'user',
                            text: chip,
                            timestamp: new Date().toISOString(),
                            tabId: currentGuide.id,
                          };
                          setMessages((prev) => [...prev, u]);
                          void logXonaUsageEventClient({
                            inputType: 'chat',
                            actionCategory: 'guide',
                            activeTab: currentGuide.id,
                            result: 'success',
                            isDemoMode: data.isDemoMode,
                          });
                          streamAssistantReply({
                            id: `xona_${Date.now() + 1}`,
                            fullText: guideText,
                            replyLang: guideLang,
                            demoTourTabId: currentGuide.id,
                            fromCall: false,
                          });
                          return;
                        }
                        void askXona(chip, 'chat', { fromCall: false });
                      }}
                      className="min-h-[40px] px-3.5 rounded-full bg-white dark:bg-slate-800 border border-[#A7F3D0] dark:border-emerald-800/80 text-[#064E3B] dark:text-emerald-200 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/60 text-[13px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Chat Messages (15px Bangla readable, clean ivory/emerald separation) */}
                <div
                  data-testid="xona-messages-list"
                  className="flex-1 min-h-[180px] overflow-y-auto px-3.5 py-3.5 space-y-3"
                >
                  {messages.map((msg) => {
                    const isAssistant = msg.role === 'assistant';
                    const msgLang = msg.replyLang || detectXonaReplyLanguage(msg.text, sessionReplyLang);
                    const timeStr = formatMessageTime(msg.timestamp, msgLang === 'bn');
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${isAssistant ? 'justify-start' : 'justify-end'}`}
                      >
                        {isAssistant && (
                          <span className="mb-1 shrink-0 hidden sm:inline-flex">
                            <XonaAvatar size="sm" />
                          </span>
                        )}
                        <div
                          className={`min-w-0 max-w-[92%] sm:max-w-[85%] rounded-[20px] px-4 py-3 text-[15px] leading-[1.62] overflow-hidden break-words ${
                            isAssistant
                              ? 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-md shadow-[0_4px_14px_-8px_rgba(6,78,59,0.18)]'
                              : 'bg-gradient-to-br from-[#064E3B] to-[#059669] text-white rounded-br-md font-medium shadow-[0_6px_16px_-8px_rgba(6,78,59,0.45)] whitespace-pre-line'
                          }`}
                        >
                          {isAssistant ? (
                            msg.savedCard ? (
                              <div className="space-y-2.5">
                                <XonaSavedCard
                                  title={msg.savedCard.title}
                                  summary={msg.savedCard.summary}
                                  lang={msgLang}
                                  isUndone={Boolean(msg.savedCard.isUndone)}
                                  canUndo={pendingUndo?.id === msg.savedCard.undoId}
                                  secondsLeft={
                                    pendingUndo?.id === msg.savedCard.undoId
                                      ? pendingUndo.secondsLeft
                                      : undefined
                                  }
                                  onUndo={handleRunUndo}
                                />
                                <p className="text-[13.5px] leading-[1.55] text-slate-700 dark:text-slate-200 px-0.5">
                                  {msg.text}
                                </p>
                              </div>
                            ) : (
                              <XonaRichMessage
                                text={msg.text}
                                lang={msgLang}
                                richBlocks={msg.richBlocks}
                                isStreaming={msg.isStreaming}
                              />
                            )
                          ) : (
                            <div className="select-text">{msg.text}</div>
                          )}

                          {isAssistant && (
                            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakingMsgId === msg.id
                                      ? stopSpeaking()
                                      : speakText(msg.id, msg.text, msgLang)
                                  }
                                  className="min-h-[32px] text-[12.5px] font-bold text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  {speakingMsgId === msg.id ? (
                                    <>
                                      <VolumeX className="w-3.5 h-3.5" />
                                      <span>{msgLang === 'bn' ? 'থামান' : 'Stop'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>{msgLang === 'bn' ? 'শুনুন' : 'Listen'}</span>
                                    </>
                                  )}
                                </button>
                                {timeStr && (
                                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                    {timeStr}
                                  </span>
                                )}
                              </div>

                              {msg.navTarget && onNavigate && (
                                <button
                                  type="button"
                                  data-testid="xona-msg-nav-btn"
                                  onClick={() => {
                                    setIsOpen(false);
                                    onNavigate(
                                      msg.navTarget!.tab,
                                      msg.navTarget!.sub,
                                      msg.navTarget!.dateISO,
                                      msg.navTarget!.subTabHint
                                    );
                                  }}
                                  className="min-h-[32px] text-[12.5px] font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <span>
                                    {msgLang === 'bn'
                                      ? `${msg.navTarget.labelBn} খুলুন`
                                      : `Open ${msg.navTarget.labelEn}`}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {msg.retryPromptText && !msg.isStreaming && (
                                <button
                                  type="button"
                                  data-testid="xona-msg-retry-btn"
                                  onClick={() =>
                                    void askXona(msg.retryPromptText!, msg.retryInputType || 'chat', {
                                      fromCall: false,
                                      skipUserEcho: true,
                                      queuedId: msg.queuedId,
                                    })
                                  }
                                  className="min-h-[38px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-[#064E3B] dark:text-emerald-200 text-[12.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {msgLang === 'bn' ? XONA_RETRY_BUTTON_BN : XONA_RETRY_BUTTON_EN}
                                  </span>
                                </button>
                              )}

                              {msg.isUnknown && onNavigateSupport && !msg.retryPromptText && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false);
                                    onNavigateSupport();
                                  }}
                                  className="min-h-[32px] text-[12.5px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <HelpCircle className="w-3.5 h-3.5" />
                                  <span>{msgLang === 'bn' ? 'সাপোর্ট খুলুন' : 'Open Support'}</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Practical Demo Tour CTA Buttons on Guide Replies */}
                          {isAssistant && msg.demoTourTabId && !msg.isStreaming && (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                data-testid="xona-demo-tour-btn"
                                onClick={() => startDemoTour(msg.demoTourTabId)}
                                className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] hover:from-[#064E3B] hover:to-[#047857] text-white text-[13px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
                              >
                                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                                <span>{msgLang === 'bn' ? 'ডেমো দেখুন' : 'Start Demo'}</span>
                              </button>
                              <button
                                type="button"
                                data-testid="xona-chat-demo-toggle-btn"
                                onClick={() => toggleInChatDemo(msg.id)}
                                className="min-h-[42px] px-3 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-700 text-[#064E3B] dark:text-emerald-200 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Layers className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {msg.showChatDemo
                                    ? msgLang === 'bn'
                                      ? 'ডেমো লুকান'
                                      : 'Hide Mini Demo'
                                    : msgLang === 'bn'
                                    ? 'চ্যাটে দেখুন'
                                    : 'In-Chat Demo'}
                                </span>
                              </button>
                            </div>
                          )}

                          {isAssistant && msg.demoTourTabId && msg.showChatDemo && !msg.isStreaming && (
                            <XonaChatDemoCard
                              tabId={msg.demoTourTabId}
                              lang={msgLang}
                              onStartLiveTour={(tid) => startDemoTour(tid)}
                            />
                          )}

                          {!isAssistant && timeStr && (
                            <div className="mt-1 text-right text-[10.5px] text-emerald-100/90">
                              {timeStr}
                            </div>
                          )}

                          {isAssistant && msg.quickReplies && msg.quickReplies.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {msg.quickReplies.map((qr) => (
                                <button
                                  key={qr}
                                  type="button"
                                  onClick={() => void askXona(qr, 'chat', { fromCall: false })}
                                  className="min-h-[40px] px-3 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 text-[13px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  {qr}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {pendingProposal && (
                    <XonaActionCard
                      key={pendingProposal.id}
                      proposal={pendingProposal}
                      todayISO={data.todayISO}
                      lang={effectiveCardLang}
                      profile={data.profile}
                      isBusy={isExecutingAction}
                      onConfirm={executeProposal}
                      onCancel={handleCancelProposal}
                      onFridayHolidayChoice={(p) =>
                        executeProposal({
                          ...p,
                          kind: 'attendance',
                          attendanceStatus: 'weekly_holiday',
                          fridayChoiceNeeded: false,
                          existingId: data.attendance.find((a) => a.date === p.date)?.id,
                          previousRecord: data.attendance.find((a) => a.date === p.date),
                        })
                      }
                    />
                  )}

                  {/* Fixed-height skeleton loading bubble (no layout jump!) */}
                  {(isSending || isListening) && (
                    <div
                      data-testid="xona-loading-bubble"
                      className="flex items-end gap-2 justify-start"
                    >
                      <span className="mb-1 shrink-0 hidden sm:inline-flex">
                        <XonaAvatar size="sm" />
                      </span>
                      <div className="w-[235px] sm:w-[270px] min-h-[68px] px-4 py-3 rounded-[20px] rounded-bl-md bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex flex-col justify-center gap-2 shadow-[0_4px_14px_-8px_rgba(6,78,59,0.18)]">
                        <div className="flex items-center gap-2 text-[13px] font-bold text-[#064E3B] dark:text-emerald-300 leading-snug">
                          <span>
                            {isListening
                              ? isReplySessionBn
                                ? 'শুনছি'
                                : 'Listening'
                              : retryStatus || (isReplySessionBn ? 'ভাবছি' : 'Thinking')}
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-emerald-400 xona-dot" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-emerald-400 xona-dot xona-dot-2" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-emerald-400 xona-dot xona-dot-3" />
                          </span>
                        </div>
                        <div className="space-y-1.5" aria-hidden="true">
                          <div className="h-2.5 w-full rounded-full bg-emerald-100/80 dark:bg-slate-700 wow-shimmer" />
                          <div className="h-2.5 w-2/3 rounded-full bg-emerald-100/80 dark:bg-slate-700 wow-shimmer" />
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={listEndRef} />
                </div>

                {/* Offline / Queued Message Bar */}
                {(isOffline || queuedMessages.length > 0) && (
                  <div
                    data-testid="xona-queue-bar"
                    className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/50 border-t border-amber-200 dark:border-amber-900 flex items-center justify-between gap-2 text-[12px] text-amber-950 dark:text-amber-100 shrink-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <WifiOff className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      <span className="truncate font-semibold">
                        {queuedMessages.length > 0
                          ? isReplySessionBn
                            ? `${toBengaliDigits(String(queuedMessages.length))}টি মেসেজ অপেক্ষমাণ (হারায়নি)`
                            : `${queuedMessages.length} queued message(s) saved`
                          : isReplySessionBn
                          ? 'অফলাইন: গাইড ও হিসাব চালু আছে'
                          : 'Offline: guides & entries still work'}
                      </span>
                    </div>
                    {queuedMessages.length > 0 && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isSending || isStreaming}
                          onClick={() => {
                            const first = queuedMessages[0];
                            if (first) {
                              void askXona(first.text, first.inputType, {
                                fromCall: false,
                                skipUserEcho: true,
                                queuedId: first.id,
                              });
                            }
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#059669] text-white font-bold text-[11.5px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{isReplySessionBn ? 'পাঠান' : 'Send'}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={isReplySessionBn ? 'অপেক্ষমাণ মেসেজ মুছুন' : 'Clear queued'}
                          onClick={() => {
                            clearXonaQueue(userId);
                            setQueuedMessages([]);
                          }}
                          className="min-h-[32px] w-8 rounded-lg border border-amber-300 dark:border-amber-700 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* One-time dismissible notice when device lacks a Bangla voice */}
                {showBnVoiceNote && (
                  <div
                    data-testid="xona-bn-voice-note"
                    className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/90 border-t border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11.5px] flex items-center justify-between gap-2 shrink-0"
                  >
                    <span className="min-w-0 leading-snug">
                      {isReplySessionBn ? XONA_NO_BN_VOICE_NOTE_BN : XONA_NO_BN_VOICE_NOTE_EN}
                    </span>
                    <button
                      type="button"
                      data-testid="xona-bn-voice-note-dismiss"
                      aria-label={isReplySessionBn ? 'বার্তা বন্ধ করুন' : 'Dismiss voice notice'}
                      onClick={() => {
                        dismissXonaBnVoiceNote();
                        setShowBnVoiceNote(false);
                      }}
                      className="min-h-[28px] px-2 rounded-lg text-[11px] font-bold text-[#064E3B] dark:text-emerald-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isReplySessionBn ? 'বুঝেছি' : 'Got it'}
                    </button>
                  </div>
                )}

                {/* Voice Error Notice (dismissible) */}
                {voiceError && (
                  <div className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/45 border-t border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-[12.5px] font-medium flex items-center justify-between gap-2 shrink-0">
                    <span className="min-w-0">{voiceError}</span>
                    <button
                      type="button"
                      aria-label={isReplySessionBn ? 'বন্ধ করুন' : 'Dismiss'}
                      onClick={() => setVoiceError('')}
                      className="min-h-[28px] w-7 rounded-lg flex items-center justify-center shrink-0 hover:bg-amber-200/60 dark:hover:bg-amber-900/60 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Input Bar: 48px targets, spacious on 320px / 375px / 430px / desktop */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askXona(inputText, 'chat', { fromCall: false });
                  }}
                  className="px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white dark:bg-slate-900 border-t border-[#D1FAE5] dark:border-slate-800 flex items-center gap-2 shrink-0"
                >
                  <button
                    type="button"
                    data-testid="xona-mic-btn"
                    aria-label={
                      isListening
                        ? isBn
                          ? 'শোনা বন্ধ করুন'
                          : 'Stop listening'
                        : isBn
                        ? 'বাংলায় বলুন'
                        : 'Speak in Bangla'
                    }
                    onClick={handleToggleSingleMic}
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isListening
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-700 text-[#064E3B] dark:text-emerald-300 hover:bg-[#D1FAE5]'
                    }`}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>

                  <input
                    type="text"
                    data-testid="xona-text-input"
                    placeholder={
                      isListening
                        ? isBn
                          ? 'শুনছি… বলুন'
                          : 'Listening…'
                        : isBn
                        ? 'লিখুন বা মাইক চাপুন…'
                        : 'Type or tap mic…'
                    }
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    className="flex-1 min-w-0 h-12 px-4 rounded-full border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />

                  {isSending || isStreaming ? (
                    <button
                      type="button"
                      data-testid="xona-stop-btn"
                      onClick={stopStreaming}
                      aria-label={isBn ? 'থামান' : 'Stop'}
                      title={isBn ? 'উত্তর থামান' : 'Stop response'}
                      className="h-12 px-3.5 rounded-full bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[13px] font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{isBn ? 'থামান' : 'Stop'}</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      data-testid="xona-send-btn"
                      disabled={!inputText.trim()}
                      aria-label={isBn ? 'পাঠান' : 'Send'}
                      className="w-12 h-12 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] hover:from-[#064E3B] hover:to-[#047857] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-opacity"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Practical Live Spotlight Demo Tour Overlay (zero fake data, zero saves) */}
      {activeTour && (
        <XonaDemoTourOverlay
          tour={activeTour.tour}
          stepIndex={activeTour.stepIndex}
          lang={sessionReplyLang}
          isSpeaking={Boolean(speakingMsgId?.startsWith('tour_'))}
          onStepChange={handleTourStepChange}
          onSpeakStep={(voiceText) =>
            speakText(
              `tour_${activeTour.tour.tabId}_${activeTour.stepIndex}`,
              voiceText,
              sessionReplyLang
            )
          }
          onReturnToChat={() => handleCloseTour(true)}
          onClose={() => handleCloseTour(false)}
        />
      )}

      {/* Undo Toast after Confirmed Save / Edit / Delete */}
      {pendingUndo && (
        <XonaUndoToast
          message={pendingUndo.message}
          lang={hasBengaliScript(pendingUndo.message) ? 'bn' : sessionReplyLang}
          secondsLeft={pendingUndo.secondsLeft}
          isSheetOpen={isOpen}
          onUndo={handleRunUndo}
          onDismiss={() => setPendingUndo(null)}
        />
      )}
    </>
  );
};
