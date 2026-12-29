import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  HelpCircle,
  Layers,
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
  WorkerContact,
  WorkerProfile,
} from '../types';
import { useData } from '../context/DataContext';
import { addHoursToTime, calculateOvertimeEstimate, getEffectiveHourlyOtRate, isFutureDate, roundCurrency, toBengaliDigits } from '../utils/calculations';
import { loadSavedAlarms, persistAlarms } from './AlarmView';
import { XonaContactCard } from './XonaContactCard';
import { searchXonaContacts } from '../utils/xonaContacts';
import { filterPublishedPlans } from '../utils/subscriptionLogic';
import { getConfiguredPaymentMethods, hasPaidPlansLive } from '../utils/subscriptionV2';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_CALL_ACK_TEXT_BN,
  XONA_MUSE_WAIT_PHRASE_BN,
  XONA_CALL_ACK_TEXT_EN,
  XONA_CALL_FINAL_REPLY_SILENCE_MS,
  XONA_CALL_SENTENCE_SILENCE_MS,
  XONA_CLIENT_ANSWER_RETRIES,
  XONA_CLIENT_RETRY_DELAYS_MS,
  XONA_DAILY_LIMIT_REPLY_BN,
  XONA_DAILY_LIMIT_REPLY_EN,
  XONA_DAILY_WORKER_LIMIT,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_FALLBACK_MODEL,
  XONA_FAST_CHAT_TIMEOUT_MS,
  XONA_MAX_HISTORY_TURNS,
  XONA_OFFLINE_QUEUED_BN,
  XONA_OFFLINE_QUEUED_EN,
  XONA_QUEUE_EVENT,
  XONA_RETRY_BUTTON_BN,
  XONA_RETRY_BUTTON_EN,
  XONA_VISIBILITY_EVENT,
  XONA_VOICE_OPTIONS,
  XONA_VOICE_PREFS_EVENT,
  XONA_WORKER_DETAILED_MAX_TOKENS,
  XONA_CALL_IDLE_TIMEOUT_MS,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_WORKER_DOWN_REPLY_EN,
  XONA_WORKER_FAST_TIMEOUT_MS,
  XONA_WORKER_MAX_TOKENS,
  answerXonaFromInAppGuide,
  buildCallIdleGoodbyeText,
  buildXonaBanglaFallback,
  buildXonaCancelReply,
  buildXonaGreeting,
  buildXonaNaturalConversationReply,
  buildXonaPoliteUnknownReply,
  buildXonaSavedReply,
  buildXonaTabContext,
  buildXonaWorkerSystemPrompt,
  clearXonaQueue,
  coerceShortXonaReply,
  detectXonaInstantCommand,
  detectXonaReplyLanguage,
  enqueueXonaMessage,
  evaluateCallModeSilenceStep,
  fetchWithXonaRetry,
  formatXonaGuideReply,
  getXonaVoicePrefsStorageKey,
  hasBengaliScript,
  isEnglishReplyToBanglaInput,
  isOtherUserDataRequest,
  isRawXonaTechError,
  isXonaDetailedRequest,
  isXonaGeneralKnowledgeQuestion,
  isXonaGuideQuestion,
  isXonaNavStubReply,
  isXonaQuestionAboutTab,
  XONA_OWN_DATA_ONLY_REPLY_BN,
  XONA_OWN_DATA_ONLY_REPLY_EN,
  normalizeBanglaTypoAndSpacing,
  cleanBanglaCallTranscript,
  evaluateCallTranscriptClarity,
  isXonaUnintelligibleInput,
  mergeCallSentenceTranscript,
  pickBestBanglaSpeechAlternative,
  readXonaAdminDeviceVoice,
  readXonaHiddenPreference,
  readXonaQueue,
  readXonaVoicePrefs,
  removeXonaQueuedMessage,
  resolveActiveXonaGuide,
  resolveGuideNavTarget,
  sanitizeXonaErrorForUser,
  sanitizeXonaWorkerReply,
  buildXonaTtsChunks,
  inferUserStyleFromHistory,
  readXonaUserStyle,
  splitMultiPartXonaQuestion,
  splitReadySentences,
  writeXonaHiddenPreference,
  writeXonaUserStyle,
  type XonaActiveSubTabs,
  type XonaConversationTurn,
  type XonaPanelContext,
  type XonaQueuedMessage,
  type XonaUserVoicePrefs,
  type XonaPublicConfig,
  type XonaRichBlock,
} from '../utils/xonaGuide';
import {
  XONA_KNOWLEDGE_VERSION,
  getHardcodedOvertimeRateAnswer,
  isOvertimeDoubleRateLawQuestion,
  readCachedXonaKnowledgeNote,
} from '../utils/xonaKnowledgePack';
import {
  XONA_TTS_DEBUG_EVENT,
  evictXonaTtsCacheEntry,
  getLastXonaTtsAdminStatus,
  getXonaTtsDebugSnapshot,
  playXonaCallAckTone,
  playXonaSpeechWithFallback,
  prefetchXonaTtsAudio,
  reportXonaTtsChunkProgress,
  unlockXonaAudioForGesture,
  type XonaTtsAdminStatusLog,
  type XonaTtsDebugSnapshot,
} from '../utils/xonaTts';
import { isSafeHttpsGatewayUrl } from '../utils/payverify';
import {
  buildXonaMemoryPromptDigest,
  createEmptyXonaUserMemory,
  extractMemoryUpdatesFromTurn,
  forgetMemoryItem,
  formatMemoryListReply,
  isLastTopicNavCommand,
  isMemoryForgetCommand,
  isMemoryRecallQuery,
  loadXonaUserMemoryFromCloud,
  readXonaUserMemoryCache,
  recordXonaTopicAndTab,
  saveXonaUserMemoryToCloud,
  summarizeOlderConversation,
  type XonaUserMemory,
} from '../utils/xonaMemory';
import {
  buildDuplicateOtReminderText,
  buildXonaUserDataSummary,
  formatExactHours,
  formatSavedSummary,
  parseXonaIntent,
  parseXonaPendingProposalDecision,
  parseXonaProposalDateCorrection,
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
import { dispatchXonaLiveProfileFill } from '../utils/xonaProfileLiveFill';
import { fetchXonaPublicClient } from '../utils/integrationsFirestoreClient';
import { classifyXonaActionCategory, getDhakaDateAndMonth } from '../utils/xonaAnalytics';
import { logXonaUsageEventClient } from '../utils/xonaAnalyticsClient';
import { auth } from '../firebase';
import { appendXonaSourceMarker, stripXonaSourceMarker } from '../utils/xonaSourceTag';

const XONA_GUIDE_CACHE_KEY = 'shromik_sathi_xona_guide_cache_v5';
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

let lastXonaKeepWarmAt = 0;

function pingXonaKeepWarmHealth(): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (Date.now() - lastXonaKeepWarmAt < 45_000) return;
  lastXonaKeepWarmAt = Date.now();
  void fetch('/api/xona/health?warm=1', { method: 'GET' }).catch(() => {});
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
  contactCards?: WorkerContact[];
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
  attendanceSubTab?: 'attendance' | 'overtime';
  expensesSubTab?: 'expenses' | 'loans';
  calculatorLawSubTab?: 'calculators' | 'law';
  alarmReminderSubTab?: 'alarm' | 'reminders';
  contactsFactorySubTab?: 'contacts' | 'factory';
  lang: 'bn' | 'en';
  onNavigateSupport?: () => void;
  onNavigate?: (
    tab: NavTab,
    sub?: MoreSubView,
    targetDateISO?: string,
    subTabHint?: XonaNavHint,
    highlightRecordId?: string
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
  attendanceSubTab,
  expensesSubTab,
  calculatorLawSubTab,
  alarmReminderSubTab,
  contactsFactorySubTab,
  lang: _lang,
  onNavigateSupport,
  onNavigate,
  suppressed = false,
}) => {
  const data = useData();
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
  // Prompt 111: Chat voice defaults strictly mute/OFF; user can toggle ON anytime in Chat (Call Mode enables voice during Call session).
  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);
  const [userVoiceRate, setUserVoiceRate] = useState<number>(() => readXonaVoicePrefs(userId).rate);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [ttsDebugStatus, setTtsDebugStatus] = useState<XonaTtsAdminStatusLog | null>(() =>
    getLastXonaTtsAdminStatus()
  );
  const [ttsDebugSnapshot, setTtsDebugSnapshot] = useState<XonaTtsDebugSnapshot>(() =>
    getXonaTtsDebugSnapshot()
  );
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
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const callModeRef = useRef(false);
  const autoSpeakRef = useRef(autoSpeak);
  const chatAutoSpeakRef = useRef(false);
  const pendingProposalRef = useRef<XonaActionProposal | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const callSilenceStreakRef = useRef(0);
  const voiceRestartingRef = useRef(false);
  const ttsWatchdogTimerRef = useRef<number | null>(null);
  const messagesRef = useRef<XonaChatMessage[]>(messages);
  const lastTopicTabRef = useRef<string | null>(null);
  const userMemoryRef = useRef<XonaUserMemory>(readXonaUserMemoryCache(userId));
  const persistMemory = useCallback((nextMem: XonaUserMemory) => {
    userMemoryRef.current = nextMem;
    void saveXonaUserMemoryToCloud(nextMem);
  }, []);
  const pendingProposalInputRef = useRef<'voice' | 'chat'>('chat');
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const streamMsgIdRef = useRef<string | null>(null);
  const streamStoppedRef = useRef(false);
  const inputTextRef = useRef('');
  const isComposingRef = useRef(false);
  const lastSubmitRef = useRef<{ text: string; at: number } | null>(null);
  const isBusyRef = useRef(false);
  const activeTourRef = useRef(activeTour);
  const [visualViewportHeight, setVisualViewportHeight] = useState<number | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsSessionRef = useRef(0);
  const micStoppedAtRef = useRef(0);
  const callIdleTimerRef = useRef<number | null>(null);
  const callIdleEndingRef = useRef(false);
  const sentenceSilenceTimerRef = useRef<number | null>(null);
  const callTurnBufferRef = useRef<string>('');
  const callTurnLastResultAtRef = useRef<number>(0);
  const callTurnHasFinalRef = useRef<boolean>(false);
  const callTurnConfidenceRef = useRef<number>(0);
  const callUnclearAskedRef = useRef<boolean>(false);
  const callSttLangStageRef = useRef<'bn-BD' | 'bn-IN' | 'en-US'>('bn-BD');
  const lastTtsFinishedAtRef = useRef<number>(0);
  const callManualFlushRef = useRef<(() => boolean) | null>(null);
  const chatProxySpaFallbackRef = useRef<boolean>(false);
  const sessionReplyLangRef = useRef<'bn' | 'en'>(sessionReplyLang);
  const resetCallIdleTimerRef = useRef<() => void>(() => {});
  const ttsQueueRef = useRef<{
    msgId: string;
    lang: 'bn' | 'en';
    items: string[];
    speaking: boolean;
    streamDone: boolean;
    fromCall: boolean;
    cancelled: boolean;
    controller: AbortController;
    chunkTotal: number;
    completedChunks: number;
    ttsRequestedAt: number;
    firstAudioSynced: boolean;
    onFirstAudioStart?: (audioStartedAt: number) => void;
  } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    sessionReplyLangRef.current = sessionReplyLang;
  }, [sessionReplyLang]);

  useEffect(() => {
    callModeRef.current = isOpen && viewMode === 'call';
  }, [isOpen, viewMode]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    pendingProposalRef.current = pendingProposal;
  }, [pendingProposal]);

  useEffect(() => {
    isBusyRef.current = isSending || isStreaming;
  }, [isSending, isStreaming]);

  useEffect(() => {
    activeTourRef.current = activeTour;
  }, [activeTour]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onTtsDebug = (ev: Event) => {
      const detail = (ev as CustomEvent<XonaTtsAdminStatusLog & { snapshot?: XonaTtsDebugSnapshot }>).detail;
      if (detail) {
        setTtsDebugStatus(detail);
        if (detail.snapshot) {
          setTtsDebugSnapshot(detail.snapshot);
        } else {
          setTtsDebugSnapshot(getXonaTtsDebugSnapshot());
        }
      } else {
        setTtsDebugStatus(getLastXonaTtsAdminStatus());
        setTtsDebugSnapshot(getXonaTtsDebugSnapshot());
      }
    };
    window.addEventListener(XONA_TTS_DEBUG_EVENT, onTtsDebug);
    return () => window.removeEventListener(XONA_TTS_DEBUG_EVENT, onTtsDebug);
  }, []);

  // Adapt bottom sheet height smoothly when mobile soft keyboard opens/closes
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.visualViewport) {
      setVisualViewportHeight(null);
      return;
    }
    const vv = window.visualViewport;
    const syncVv = () => {
      if (window.innerWidth < 768) {
        const cap = Math.round(window.innerHeight * 0.88);
        setVisualViewportHeight(Math.max(260, Math.min(Math.round(vv.height) - 8, cap)));
      } else {
        setVisualViewportHeight(null);
      }
    };
    syncVv();
    vv.addEventListener('resize', syncVv);
    vv.addEventListener('scroll', syncVv);
    window.addEventListener('resize', syncVv);
    return () => {
      vv.removeEventListener('resize', syncVv);
      vv.removeEventListener('scroll', syncVv);
      window.removeEventListener('resize', syncVv);
    };
  }, [isOpen]);

  const activeSubTabs = useMemo<XonaActiveSubTabs>(
    () => ({
      attendanceSubTab,
      expensesSubTab,
      calculatorLawSubTab,
      alarmReminderSubTab,
      contactsFactorySubTab,
    }),
    [
      attendanceSubTab,
      expensesSubTab,
      calculatorLawSubTab,
      alarmReminderSubTab,
      contactsFactorySubTab,
    ]
  );

  const currentGuide = useMemo(
    () => resolveActiveXonaGuide(activeTab, moreSubView, activeSubTabs),
    [activeTab, moreSubView, activeSubTabs]
  );

  const isSubscriptionFormVisible = useMemo(() => {
    const published = filterPublishedPlans(data.subscriptionPlans || []);
    const live = hasPaidPlansLive(Boolean(data.isSubscriptionSystemEnabled), published);
    const configured = getConfiguredPaymentMethods(data.subscriptionConfig);
    return live && configured.hasAnyRealMethod;
  }, [data.isSubscriptionSystemEnabled, data.subscriptionPlans, data.subscriptionConfig]);

  const panelContext = useMemo<XonaPanelContext>(() => {
    const publishedPlans = filterPublishedPlans(data.subscriptionPlans || [])
      .slice()
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
    return {
      activeTab,
      moreSubView,
      subTabs: activeSubTabs,
      isSubscriptionSystemEnabled: Boolean(data.isSubscriptionSystemEnabled),
      isSubscriptionFormVisible,
      activePlanId: data.activePlan?.id,
      activePlanNameBn: data.activePlan?.nameBn,
      activePlanNameEn: data.activePlan?.nameEn,
      subscriptionStatus: data.userSubscription?.status,
      subscriptionPlans: publishedPlans.map((p) => {
        const monthly =
          typeof p.pricing?.monthlyPriceBdt === 'number'
            ? p.pricing.monthlyPriceBdt
            : Number(p.priceBDT) || 0;
        const yearly =
          typeof p.pricing?.yearlyPriceBdt === 'number' && p.pricing.yearlyPriceBdt > 0
            ? p.pricing.yearlyPriceBdt
            : undefined;
        const isFreePlan =
          Boolean(p.pricing?.isFree) ||
          p.id === 'starter_free' ||
          (Number(p.priceBDT) === 0 && monthly === 0 && !yearly);
        return {
          id: p.id,
          tier: p.tier,
          nameBn: p.nameBn,
          nameEn: p.nameEn,
          priceBDT: Number(p.priceBDT) || monthly,
          monthlyPriceBdt: monthly,
          yearlyPriceBdt: yearly,
          billingDuration: String(p.billingDuration || 'monthly'),
          durationDays: typeof p.durationDays === 'number' ? p.durationDays : undefined,
          isFree: isFreePlan,
          benefitsBn: Array.isArray(p.benefitsBn) ? p.benefitsBn.slice(0, 4) : undefined,
        };
      }),
      contactsCount: (data.contacts || []).length,
      remindersCount: (data.reminders || []).filter((r) => !r.isCompleted).length,
      documentsCount: (data.documents || []).length,
    };
  }, [
    activeSubTabs,
    activeTab,
    data.activePlan?.id,
    data.activePlan?.nameBn,
    data.activePlan?.nameEn,
    data.contacts,
    data.documents,
    data.isSubscriptionSystemEnabled,
    data.reminders,
    data.subscriptionPlans,
    data.userSubscription?.status,
    isSubscriptionFormVisible,
    moreSubView,
  ]);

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
        setUserVoiceRate(next.rate);
        if (!callModeRef.current) {
          autoSpeakRef.current = false;
          setAutoSpeak(false);
        }
      }
    };
    const onVoiceStorage = (evt: StorageEvent) => {
      if (evt.key === getXonaVoicePrefsStorageKey(userId)) {
        const next = readXonaVoicePrefs(userId);
        setUserVoiceRate(next.rate);
        if (!callModeRef.current) {
          autoSpeakRef.current = false;
          setAutoSpeak(false);
        }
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
        if (Array.isArray(parsed)) {
          messagesRef.current = parsed;
          setMessages(parsed);
        }
      } else {
        messagesRef.current = [];
        setMessages([]);
      }
    } catch {
      messagesRef.current = [];
      setMessages([]);
    }
    try {
      setIsHidden(readXonaHiddenPreference(userId));
    } catch {
      setIsHidden(false);
    }
    try {
      const vp = readXonaVoicePrefs(userId);
      setUserVoiceRate(vp.rate);
      if (!callModeRef.current) {
        autoSpeakRef.current = false;
        setAutoSpeak(false);
      }
    } catch {
      if (!callModeRef.current) {
        autoSpeakRef.current = false;
        setAutoSpeak(false);
      }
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

  // Load strictly current user's Xona memory (never mix users across accounts)
  useEffect(() => {
    let cancelled = false;
    const immediateMem = userId
      ? readXonaUserMemoryCache(userId)
      : createEmptyXonaUserMemory('guest');
    userMemoryRef.current = immediateMem;
    lastTopicTabRef.current = immediateMem.lastTabs[0] || null;
    if (userId && userId !== 'guest' && userId !== 'demo-user') {
      void loadXonaUserMemoryFromCloud(userId).then((loaded) => {
        if (cancelled || loaded.userId !== userId) return;
        userMemoryRef.current = loaded;
        if (!lastTopicTabRef.current && loaded.lastTabs[0]) {
          lastTopicTabRef.current = loaded.lastTabs[0];
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [userId]);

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

  // Smooth auto-scroll to latest message, streaming text, or confirmation card in Chat and Call views
  useEffect(() => {
    if (isOpen) {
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

  const clearSentenceSilenceTimer = useCallback(() => {
    if (sentenceSilenceTimerRef.current !== null) {
      window.clearTimeout(sentenceSilenceTimerRef.current);
      sentenceSilenceTimerRef.current = null;
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const clearCallIdleTimer = useCallback(() => {
    if (callIdleTimerRef.current !== null) {
      window.clearTimeout(callIdleTimerRef.current);
      callIdleTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(
    (suppressOnEnd = false) => {
      clearRestartTimer();
      clearSentenceSilenceTimer();
      if (!suppressOnEnd) {
        callTurnBufferRef.current = '';
        callTurnLastResultAtRef.current = 0;
        callTurnHasFinalRef.current = false;
      }
      const activeRec = recognitionRef.current;
      if (activeRec) {
        if (suppressOnEnd) {
          voiceRestartingRef.current = true;
        }
        micStoppedAtRef.current = Date.now();
        recognitionRef.current = null;
        try {
          activeRec.stop();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
    },
    [clearRestartTimer, clearSentenceSilenceTimer]
  );

  const clearStreamTimer = useCallback(() => {
    if (streamTimerRef.current !== null) {
      window.clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsSessionRef.current += 1;
    if (ttsWatchdogTimerRef.current !== null) {
      window.clearTimeout(ttsWatchdogTimerRef.current);
      ttsWatchdogTimerRef.current = null;
    }
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch {
        // ignore
      }
      ttsAbortRef.current = null;
    }
    if (ttsQueueRef.current) {
      ttsQueueRef.current.cancelled = true;
      try {
        ttsQueueRef.current.controller.abort();
      } catch {
        // ignore
      }
      ttsQueueRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setSpeakingMsgId(null);
    if (callModeRef.current) {
      setCallPhase((prev) =>
        prev === 'speaking' ? (pendingProposalRef.current ? 'confirming' : 'idle') : prev
      );
    }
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
      callIdleEndingRef.current = false;
      clearCallIdleTimer();
      stopStreaming();
      stopListening();
      setCallPhase('idle');
      setLiveTranscript('');
      setViewMode('chat');
    }
  }, [clearCallIdleTimer, isOpen, stopListening, stopStreaming]);

  useEffect(() => {
    return () => {
      clearRestartTimer();
      clearSentenceSilenceTimer();
      clearCallIdleTimer();
      clearStreamTimer();
      callTurnBufferRef.current = '';
      try {
        streamAbortRef.current?.abort();
      } catch {
        // ignore
      }
      try {
        ttsAbortRef.current?.abort();
      } catch {
        // ignore
      }
      if (ttsQueueRef.current) {
        ttsQueueRef.current.cancelled = true;
        try {
          ttsQueueRef.current.controller.abort();
        } catch {
          // ignore
        }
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
  }, [clearCallIdleTimer, clearRestartTimer, clearSentenceSilenceTimer, clearStreamTimer]);

  const speakText = useCallback(
    (msgId: string, text: string, spokenLang?: 'bn' | 'en', onFinished?: () => void) => {
      if (!String(text || '').trim()) {
        onFinished?.();
        return;
      }
      stopSpeaking();
      stopListening(true);
      unlockXonaAudioForGesture();
      const rawLang: 'bn' | 'en' =
        spokenLang || detectXonaReplyLanguage(text, sessionReplyLang);
      // Prompt 113 HARD RULE: Bengali script MUST always use Bangla voice ('bn'), never English!
      const targetLang: 'bn' | 'en' = hasBengaliScript(text) ? 'bn' : rawLang;

      const chunks = buildXonaTtsChunks(text, targetLang);
      if (chunks.length === 0) {
        onFinished?.();
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      const sessionToken = ttsSessionRef.current;

      const availableVoices =
        voicesRef.current.length > 0
          ? voicesRef.current
          : typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis.getVoices() || []
          : [];
      const profile =
        XONA_VOICE_OPTIONS.find((v) => v.id === publicConfig.voiceProfile) ||
        XONA_VOICE_OPTIONS[0];
      const preferredName = readXonaAdminDeviceVoice() || undefined;

      setSpeakingMsgId(msgId);
      if (callModeRef.current) {
        setCallPhase('speaking');
      }

      // Prefetch soft female remote Bangla audio immediately so chunks play gaplessly
      if (targetLang === 'bn') {
        for (const ahead of chunks.slice(0, 2)) {
          void prefetchXonaTtsAudio({
            text: ahead,
            lang: targetLang,
            workerUrl: publicConfig.workerUrl,
          });
        }
      }

      void (async () => {
        let anyChunkPlayed = false;
        let lastFailureReason: string | undefined;
        for (let idx = 0; idx < chunks.length; idx += 1) {
          if (controller.signal.aborted || ttsSessionRef.current !== sessionToken) break;
          if (idx === 0) {
            const sinceMicMs = Date.now() - micStoppedAtRef.current;
            if (sinceMicMs >= 0 && sinceMicMs < 130) {
              await new Promise((resolve) => setTimeout(resolve, 130 - sinceMicMs));
              if (controller.signal.aborted || ttsSessionRef.current !== sessionToken) break;
            }
          }
          reportXonaTtsChunkProgress(idx + 1, chunks.length);
          // Keep prefetching 2 chunks ahead while current chunk plays
          if (targetLang === 'bn') {
            for (const ahead of chunks.slice(idx + 1, idx + 3)) {
              void prefetchXonaTtsAudio({
                text: ahead,
                lang: targetLang,
                workerUrl: publicConfig.workerUrl,
              });
            }
          }
          try {
            const effectiveProfileId =
              targetLang === 'en'
                ? 'warm_female_en'
                : publicConfig.voiceProfile === 'warm_female_en'
                ? 'soft_female_bn'
                : publicConfig.voiceProfile;
            const playRes = await playXonaSpeechWithFallback({
              text: chunks[idx],
              lang: targetLang,
              profileId: effectiveProfileId,
              rate: userVoiceRate || profile.rate,
              preferredDeviceVoice: preferredName,
              workerUrl: publicConfig.workerUrl,
              voices: availableVoices.length > 0 ? availableVoices : undefined,
              signal: controller.signal,
              preferFastDeviceFallback: callModeRef.current || autoSpeakRef.current,
              allowNativeBnWithoutListedVoice: true,
              onAudioStart: () => {
                anyChunkPlayed = true;
                reportXonaTtsChunkProgress(idx + 1, chunks.length);
                if (ttsSessionRef.current === sessionToken && !controller.signal.aborted) {
                  setSpeakingMsgId(msgId);
                }
              },
              onMissingBnVoiceTextOnly: (r) => {
                lastFailureReason = r;
              },
            });
            if (playRes.ok) {
              anyChunkPlayed = true;
            } else if (!playRes.aborted && (playRes.exactError || playRes.reason)) {
              lastFailureReason = playRes.exactError || playRes.reason;
            }
          } catch {
            if (!lastFailureReason) lastFailureReason = 'playback_error';
          }
        }
        // Keep user UI completely clean (no error strip over card); log status only for admin diagnostics
        if (
          !anyChunkPlayed &&
          !controller.signal.aborted &&
          ttsSessionRef.current === sessionToken &&
          lastFailureReason &&
          typeof console !== 'undefined'
        ) {
          console.warn('[xona/tts] silent text fallback:', lastFailureReason);
        }
      })().finally(() => {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        if (ttsSessionRef.current === sessionToken) {
          setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        }
        lastTtsFinishedAtRef.current = Date.now();
        if (!controller.signal.aborted) {
          onFinished?.();
        }
      });
    },
    [
      publicConfig.voiceProfile,
      publicConfig.workerUrl,
      sessionReplyLang,
      stopListening,
      stopSpeaking,
      userVoiceRate,
    ]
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
    (forCall: boolean, forceEnFallback = false, preserveTurnBuffer = false) => {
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
        unlockXonaAudioForGesture();
        stopSpeaking();
        clearRestartTimer();
        stopListening(true);
        if (!preserveTurnBuffer) {
          callTurnBufferRef.current = '';
          callTurnLastResultAtRef.current = 0;
          callTurnHasFinalRef.current = false;
          callTurnConfidenceRef.current = 0;
        }

        const rec = new SpeechRec();
        // Auto bn-BD first regardless of app UI language; try bn-IN before en-US if bn-BD is unsupported.
        // Continuous mode + maxAlternatives=3 in Call Mode keeps full long speech and improves Bangla accuracy.
        voiceLangFallbackRef.current = forceEnFallback;
        voiceRestartingRef.current = false;
        rec.lang = forceEnFallback ? 'en-US' : callSttLangStageRef.current;
        rec.continuous = forCall;
        rec.interimResults = true;
        rec.maxAlternatives = forCall ? 3 : 2;
        let finalTranscript = '';
        let latestInterim = '';
        let silenceFlushRequested = false;

        const submitAccumulatedCallSentence = (rawCandidate: string) => {
          clearSentenceSilenceTimer();
          callManualFlushRef.current = null;
          const mergedRaw = mergeCallSentenceTranscript(callTurnBufferRef.current, rawCandidate);
          const turnConfidence = callTurnConfidenceRef.current;
          callTurnBufferRef.current = '';
          callTurnLastResultAtRef.current = 0;
          callTurnHasFinalRef.current = false;
          callTurnConfidenceRef.current = 0;
          const cleaned = cleanBanglaCallTranscript(mergedRaw);
          if (!cleaned) return;

          // Confirm unclear Bangla speech ONCE politely (never loop asking twice).
          const clarity = evaluateCallTranscriptClarity({
            transcript: cleaned,
            confidence: turnConfidence,
            alreadyConfirmedOnce: callUnclearAskedRef.current,
          });
          if (!clarity.clear && clarity.confirmPromptBn) {
            callUnclearAskedRef.current = true;
            setLiveTranscript(cleaned);
            const clarifyId = `xona_clarify_${Date.now()}`;
            setLastCallReply({
              id: clarifyId,
              text: clarity.confirmPromptBn,
              replyLang: 'bn',
              isStreaming: false,
            });
            setCallPhase('speaking');
            speakText(clarifyId, clarity.confirmPromptBn, 'bn', () => {
              if (callModeRef.current && !pendingProposalRef.current && !callIdleEndingRef.current) {
                restartTimerRef.current = window.setTimeout(() => {
                  if (callModeRef.current && !pendingProposalRef.current && !callIdleEndingRef.current) {
                    startRecognition(true, voiceLangFallbackRef.current);
                  }
                }, 260);
              }
            });
            return;
          }

          callUnclearAskedRef.current = false;
          callSilenceStreakRef.current = 0;
          setLiveTranscript(clarity.cleaned);
          void askXonaRef.current(clarity.cleaned, 'voice', { fromCall: true });
        };

        if (forCall) {
          callManualFlushRef.current = () => {
            const pendingText = mergeCallSentenceTranscript(
              callTurnBufferRef.current,
              mergeCallSentenceTranscript(finalTranscript, latestInterim)
            );
            if (!pendingText) {
              callManualFlushRef.current = null;
              return false;
            }
            silenceFlushRequested = true;
            clearSentenceSilenceTimer();
            if (recognitionRef.current === rec) {
              voiceRestartingRef.current = false;
              try {
                rec.stop();
              } catch {
                submitAccumulatedCallSentence(pendingText);
              }
            } else {
              submitAccumulatedCallSentence(pendingText);
            }
            return true;
          };
        }

        const armSentenceSilenceFlush = (waitMs: number) => {
          if (!forCall) return;
          clearSentenceSilenceTimer();
          sentenceSilenceTimerRef.current = window.setTimeout(() => {
            sentenceSilenceTimerRef.current = null;
            if (!callModeRef.current || pendingProposalRef.current) return;
            const pendingText = mergeCallSentenceTranscript(
              callTurnBufferRef.current,
              mergeCallSentenceTranscript(finalTranscript, latestInterim)
            );
            if (!pendingText) return;
            if (recognitionRef.current === rec) {
              // Stop recognition cleanly so the browser flushes any trailing interim into finalTranscript before replying
              silenceFlushRequested = true;
              try {
                rec.stop();
              } catch {
                submitAccumulatedCallSentence(pendingText);
              }
              return;
            }
            // Recognition already stopped cleanly earlier on Android/WebView; submit accumulated full sentence now
            submitAccumulatedCallSentence(pendingText);
          }, Math.max(250, waitMs));
        };

        const handleCallSilenceRecovery = () => {
          const step = evaluateCallModeSilenceStep({
            currentStreak: callSilenceStreakRef.current,
            maxNudges: 2,
            lang: sessionReplyLang,
          });
          callSilenceStreakRef.current = step.nextStreak;

          if (step.action === 'rest_idle') {
            setCallPhase('idle');
            setLastCallReply({
              id: `xona_nudge_${Date.now()}`,
              text: step.promptText,
              replyLang: sessionReplyLang,
              isStreaming: false,
            });
            return;
          }

          setLastCallReply({
            id: `xona_nudge_${Date.now()}`,
            text: step.promptText,
            replyLang: sessionReplyLang,
            isStreaming: false,
          });
          if (autoSpeakRef.current) {
            setCallPhase('speaking');
            speakText(`xona_nudge_${Date.now()}`, step.promptText, sessionReplyLang, () => {
              if (callModeRef.current && !pendingProposalRef.current) {
                restartTimerRef.current = window.setTimeout(() => {
                  if (callModeRef.current && !pendingProposalRef.current) {
                    startRecognition(true, voiceLangFallbackRef.current);
                  }
                }, 260);
              }
            });
          } else {
            restartTimerRef.current = window.setTimeout(() => {
              if (callModeRef.current && !pendingProposalRef.current) {
                startRecognition(true, voiceLangFallbackRef.current);
              }
            }, 500);
          }
        };

        rec.onstart = () => {
          setIsListening(true);
          if (!preserveTurnBuffer || !callTurnBufferRef.current) {
            setLiveTranscript('');
          }
          if (forCall && callModeRef.current) setCallPhase('listening');
        };

        rec.onspeechstart = () => {
          // Barge-in only when this recognition instance is still the active listener
          if (recognitionRef.current !== rec) return;
          callSilenceStreakRef.current = 0;
          if (forCall) {
            resetCallIdleTimerRef.current();
            if (callTurnBufferRef.current || latestInterim) {
              armSentenceSilenceFlush(XONA_CALL_SENTENCE_SILENCE_MS);
            }
          }
          if (Date.now() - lastTtsFinishedAtRef.current >= 350) {
            stopSpeaking();
          }
        };

        rec.onresult = (event: any) => {
          if (recognitionRef.current !== rec) return;
          let rebuiltFinal = '';
          let interim = '';
          let sawFinal = false;
          let confSum = 0;
          let confCount = 0;
          // Scan from 0 in continuous mode so Android Chrome index revisions never drop or duplicate earlier clauses
          for (let i = 0; i < (event.results?.length || 0); i++) {
            const res = event.results[i];
            const best = pickBestBanglaSpeechAlternative(res);
            const chunk = best.transcript;
            if (!chunk) continue;
            if (res.isFinal) {
              sawFinal = true;
              if (best.confidence > 0) {
                confSum += best.confidence;
                confCount += 1;
              }
              rebuiltFinal = mergeCallSentenceTranscript(rebuiltFinal, chunk);
            } else {
              interim = interim ? `${interim} ${chunk}` : chunk;
            }
          }
          const runCombined = mergeCallSentenceTranscript(rebuiltFinal, interim);
          if (!runCombined) return;
          // Ignore tiny ambient/speakerphone echo fragments right after Xona finishes speaking
          if (forCall && runCombined.length <= 2 && Date.now() - lastTtsFinishedAtRef.current < 350) {
            return;
          }
          callSilenceStreakRef.current = 0;
          if (forCall) resetCallIdleTimerRef.current();
          if (runCombined.length >= 2) stopSpeaking();
          finalTranscript = rebuiltFinal;
          latestInterim = interim;
          if (confCount > 0) {
            callTurnConfidenceRef.current = confSum / confCount;
          }
          const fullCombined = cleanBanglaCallTranscript(
            forCall
              ? mergeCallSentenceTranscript(callTurnBufferRef.current, runCombined)
              : runCombined
          );
          setLiveTranscript(fullCombined);
          if (!forCall && fullCombined) {
            inputTextRef.current = fullCombined;
            setInputText(fullCombined);
          }
          if (forCall && fullCombined) {
            callTurnLastResultAtRef.current = Date.now();
            if (sawFinal) callTurnHasFinalRef.current = true;
            armSentenceSilenceFlush(
              callTurnHasFinalRef.current
                ? XONA_CALL_FINAL_REPLY_SILENCE_MS
                : XONA_CALL_SENTENCE_SILENCE_MS
            );
          }
        };

        rec.onerror = (evt: any) => {
          const errCode = String(evt?.error || '');
          setIsListening(false);
          recognitionRef.current = null;
          if (errCode === 'aborted') {
            clearSentenceSilenceTimer();
            return;
          }

          if (errCode === 'language-not-supported') {
            clearSentenceSilenceTimer();
            if (!forceEnFallback && callSttLangStageRef.current === 'bn-BD') {
              // Step to bn-IN (still 100% Bangla script) before ever falling back to en-US
              callSttLangStageRef.current = 'bn-IN';
              voiceRestartingRef.current = true;
              window.setTimeout(() => startRecognition(forCall, false, preserveTurnBuffer), 120);
              return;
            }
            if (!voiceLangFallbackRef.current) {
              callSttLangStageRef.current = 'en-US';
              voiceLangFallbackRef.current = true;
              voiceRestartingRef.current = true;
              window.setTimeout(() => startRecognition(forCall, true, preserveTurnBuffer), 120);
              return;
            }
          }

          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            clearSentenceSilenceTimer();
            callTurnBufferRef.current = '';
            setVoiceError(
              sessionReplyLang === 'bn'
                ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে অনুমতি দিন অথবা চ্যাটে লিখে জিজ্ঞেস করুন।'
                : 'Microphone permission was denied. Allow mic access or switch to Chat.'
            );
            if (forCall) setCallPhase('error');
            return;
          }

          if (errCode === 'no-speech' && forCall && callModeRef.current) {
            const bufferedNow = mergeCallSentenceTranscript(
              callTurnBufferRef.current,
              mergeCallSentenceTranscript(finalTranscript, latestInterim)
            );
            if (bufferedNow) {
              // User already spoke part of a sentence before a short quiet gap -> let 1.8s timer or submit run
              voiceRestartingRef.current = true;
              const elapsedSinceSpeech = Date.now() - (callTurnLastResultAtRef.current || Date.now());
              if (elapsedSinceSpeech >= XONA_CALL_SENTENCE_SILENCE_MS && callTurnHasFinalRef.current) {
                submitAccumulatedCallSentence(bufferedNow);
              } else {
                callTurnBufferRef.current = bufferedNow;
                armSentenceSilenceFlush(
                  Math.max(300, XONA_CALL_SENTENCE_SILENCE_MS - elapsedSinceSpeech)
                );
              }
              return;
            }
            // Natural quiet pause with nothing spoken yet -> gently prompt "বলুন, শুনছি" and resume
            voiceRestartingRef.current = true;
            handleCallSilenceRecovery();
            return;
          }

          clearSentenceSilenceTimer();
          callTurnBufferRef.current = '';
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
          if (voiceRestartingRef.current) {
            voiceRestartingRef.current = false;
            return;
          }
          const runSpoken = mergeCallSentenceTranscript(finalTranscript, latestInterim);
          if (!forCall) {
            clearSentenceSilenceTimer();
            if (runSpoken) {
              callSilenceStreakRef.current = 0;
              setLiveTranscript(runSpoken);
              void askXonaRef.current(runSpoken, 'voice', { fromCall: false });
            }
            return;
          }

          // Call Mode: accumulate partial/final segments and WAIT 1.8s silence + final before replying
          const merged = mergeCallSentenceTranscript(callTurnBufferRef.current, runSpoken);
          if (runSpoken) {
            if (finalTranscript.trim()) callTurnHasFinalRef.current = true;
            callTurnBufferRef.current = merged;
          }

          if (!merged) {
            clearSentenceSilenceTimer();
            if (callModeRef.current) {
              handleCallSilenceRecovery();
            }
            return;
          }

          const requiredSilenceMs = callTurnHasFinalRef.current
            ? XONA_CALL_FINAL_REPLY_SILENCE_MS
            : XONA_CALL_SENTENCE_SILENCE_MS;
          const elapsedSinceSpeech = callTurnLastResultAtRef.current
            ? Date.now() - callTurnLastResultAtRef.current
            : requiredSilenceMs;

          if (silenceFlushRequested || elapsedSinceSpeech >= requiredSilenceMs) {
            submitAccumulatedCallSentence(merged);
            return;
          }

          // Mobile WebView/Chrome ended early mid-sentence (< 1.8s silence): keep accumulating & resume mic!
          if (callModeRef.current && !callIdleEndingRef.current) {
            callTurnBufferRef.current = merged;
            setLiveTranscript(merged);
            setCallPhase(pendingProposalRef.current ? 'confirming' : 'listening');
            const remainingWait = Math.max(350, XONA_CALL_SENTENCE_SILENCE_MS - elapsedSinceSpeech);
            armSentenceSilenceFlush(remainingWait);
            restartTimerRef.current = window.setTimeout(() => {
              if (
                callModeRef.current &&
                !callIdleEndingRef.current &&
                callTurnBufferRef.current
              ) {
                startRecognition(true, voiceLangFallbackRef.current, true);
              }
            }, 90);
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
    [
      clearRestartTimer,
      clearSentenceSilenceTimer,
      currentGuide.id,
      data.isDemoMode,
      sessionReplyLang,
      speakText,
      stopListening,
      stopSpeaking,
    ]
  );

  // Schedule auto-listen again cleanly after জোনা finishes speaking in Call Mode
  const maybeResumeCallListen = useCallback(() => {
    clearRestartTimer();
    if (callIdleEndingRef.current) return;
    if (callModeRef.current) {
      resetCallIdleTimerRef.current();
    }
    if (!callModeRef.current) {
      return;
    }
    const isConfirming = Boolean(pendingProposalRef.current);
    setCallPhase(isConfirming ? 'confirming' : 'idle');
    restartTimerRef.current = window.setTimeout(() => {
      if (callModeRef.current && !callIdleEndingRef.current) {
        startRecognition(true);
      }
    }, 400);
  }, [clearRestartTimer, startRecognition]);

  const speakAndMaybeResume = useCallback(
    (msgId: string, text: string, spokenLang: 'bn' | 'en', fromCall: boolean) => {
      // Prompt 111: Default Chat voice is mute/OFF (silent text). Speaks when Call Mode is active OR user toggled Chat sound ON.
      const shouldSpeak = autoSpeakRef.current;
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
    [maybeResumeCallListen, speakText]
  );

  // Pumps sentence-by-sentence TTS queue smoothly while text streams, eagerly prefetching next 2 chunks
  // and resuming cleanly to the next chunk if any single chunk errors (stops ONLY on user tap).
  const pumpTtsQueue = useCallback(() => {
    const prefetchAhead = (q: NonNullable<typeof ttsQueueRef.current>) => {
      if (q.lang !== 'bn' || q.cancelled || q.controller.signal.aborted) return;
      for (const ahead of q.items.slice(0, 2)) {
        void prefetchXonaTtsAudio({
          text: ahead,
          lang: q.lang,
          workerUrl: publicConfig.workerUrl,
        });
      }
    };

    const runNext = () => {
      const q = ttsQueueRef.current;
      if (!q || q.cancelled || q.controller.signal.aborted) return;

      // Always prefetch newly arrived chunks even while the current chunk is actively playing
      prefetchAhead(q);
      if (q.speaking) return;

      const nextSentence = q.items.shift();
      if (!nextSentence) {
        if (q.streamDone) {
          const finishedFromCall = q.fromCall;
          const finishedMsgId = q.msgId;
          ttsQueueRef.current = null;
          lastTtsFinishedAtRef.current = Date.now();
          setSpeakingMsgId((prev) => (prev === finishedMsgId ? null : prev));
          if (finishedFromCall) maybeResumeCallListen();
        }
        return;
      }

      stopListening(true);

      const liveVoices =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis.getVoices() || []
          : [];
      if (liveVoices.length > 0 && voicesRef.current.length === 0) {
        voicesRef.current = liveVoices;
      }
      const availableVoices = liveVoices.length > 0 ? liveVoices : voicesRef.current;
      const profile =
        XONA_VOICE_OPTIONS.find((v) => v.id === publicConfig.voiceProfile) ||
        XONA_VOICE_OPTIONS[0];
      const preferredName = readXonaAdminDeviceVoice() || undefined;

      q.speaking = true;
      const activeChunkNum = q.completedChunks + 1;
      const activeChunkTotal = Math.max(q.chunkTotal, activeChunkNum + q.items.length);
      q.chunkTotal = activeChunkTotal;
      reportXonaTtsChunkProgress(activeChunkNum, activeChunkTotal);
      setSpeakingMsgId(q.msgId);
      if (q.fromCall && callModeRef.current) setCallPhase('speaking');

      // Prefetch upcoming chunks in parallel while current chunk fetches/plays
      prefetchAhead(q);

      const sinceMicMs = Date.now() - micStoppedAtRef.current;
      const focusDelayMs = sinceMicMs >= 0 && sinceMicMs < 130 ? 130 - sinceMicMs : 0;

      void (focusDelayMs > 0
        ? new Promise<void>((r) => setTimeout(r, focusDelayMs))
        : Promise.resolve()
      )
        .then(() => {
          if (q.cancelled || q.controller.signal.aborted || ttsQueueRef.current !== q) return null;
          const chunkLang: 'bn' | 'en' = hasBengaliScript(nextSentence) ? 'bn' : q.lang;
          const effectiveProfileId =
            chunkLang === 'en'
              ? 'warm_female_en'
              : publicConfig.voiceProfile === 'warm_female_en'
              ? 'soft_female_bn'
              : publicConfig.voiceProfile;
          return playXonaSpeechWithFallback({
            text: nextSentence,
            lang: chunkLang,
            profileId: effectiveProfileId,
            rate: userVoiceRate || profile.rate,
            preferredDeviceVoice: preferredName,
            workerUrl: publicConfig.workerUrl,
            voices: availableVoices.length > 0 ? availableVoices : undefined,
            signal: q.controller.signal,
            preferFastDeviceFallback: q.fromCall || autoSpeakRef.current,
            allowNativeBnWithoutListedVoice: true,
            onAudioStart: () => {
              if (!q.cancelled && !q.controller.signal.aborted && ttsQueueRef.current === q) {
                const now = Date.now();
                setSpeakingMsgId(q.msgId);
                reportXonaTtsChunkProgress(activeChunkNum, q.chunkTotal);
                if (!q.firstAudioSynced) {
                  q.firstAudioSynced = true;
                  q.onFirstAudioStart?.(now);
                }
              }
            },
            onMissingBnVoiceTextOnly: (reason) => {
              if (reason && typeof console !== 'undefined') {
                console.warn('[xona/tts] queue silent text fallback:', reason);
              }
            },
          });
        })
        .catch(() => {
          // Resume cleanly on next chunk instead of cutting off mid-reply
        })
        .finally(() => {
          if (q.cancelled || q.controller.signal.aborted || ttsQueueRef.current !== q) return;
          q.completedChunks = Math.min(q.chunkTotal, q.completedChunks + 1);
          reportXonaTtsChunkProgress(q.completedChunks, q.chunkTotal);
          q.speaking = false;
          runNext();
        });
    };

    runNext();
  }, [
    maybeResumeCallListen,
    publicConfig.voiceProfile,
    publicConfig.workerUrl,
    stopListening,
    userVoiceRate,
  ]);

  const initStreamingTts = useCallback(
    (msgId: string, spokenLang: 'bn' | 'en', fromCall: boolean) => {
      stopSpeaking();
      // Prompt 111: Streaming TTS runs only when voice is ON (Call Mode or user toggled Chat sound ON).
      if (!autoSpeakRef.current) return null;
      stopListening(true);
      const queue = {
        msgId,
        lang: spokenLang,
        items: [] as string[],
        speaking: false,
        streamDone: false,
        fromCall,
        cancelled: false,
        controller: new AbortController(),
        chunkTotal: 0,
        completedChunks: 0,
        ttsRequestedAt: Date.now(),
        firstAudioSynced: false,
        onFirstAudioStart: undefined as ((audioStartedAt: number) => void) | undefined,
      };
      ttsQueueRef.current = queue;
      return queue;
    },
    [stopListening, stopSpeaking]
  );

  // Smooth word-by-word streamer with sentence-by-sentence TTS and clean Stop support
  const streamAssistantReply = useCallback(
    (params: {
      id: string;
      fullText: string;
      replyLang: 'bn' | 'en';
      navTarget?: XonaNavigateTarget;
      richBlocks?: XonaRichBlock[];
      contactCards?: WorkerContact[];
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
        contactCards,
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
      let textRevealStarted = false;
      let textShownAt = 0;
      let waitAckSpoken = false;
      let syncWaitTimer: number | null = null;
      const clearSyncWaitTimer = () => {
        if (syncWaitTimer !== null) {
          window.clearTimeout(syncWaitTimer);
          syncWaitTimer = null;
        }
      };

      const cancelWaitAckOnly = () => {
        if (!waitAckSpoken) return;
        waitAckSpoken = false;
        try {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
        } catch {
          // ignore
        }
      };

      const speakSlowTtsWaitAck = () => {
        if (
          waitAckSpoken ||
          !ttsQueue ||
          ttsQueue.cancelled ||
          ttsQueue.firstAudioSynced ||
          !autoSpeakRef.current ||
          replyLang !== 'bn'
        ) {
          return;
        }
        try {
          if (
            typeof window !== 'undefined' &&
            'speechSynthesis' in window &&
            typeof SpeechSynthesisUtterance !== 'undefined' &&
            !window.speechSynthesis.speaking
          ) {
            const utter = new SpeechSynthesisUtterance(XONA_MUSE_WAIT_PHRASE_BN);
            utter.lang = 'bn-BD';
            utter.rate = 0.98;
            waitAckSpoken = true;
            window.speechSynthesis.speak(utter);
          }
        } catch {
          // ignore non-critical wait cue errors
        }
      };

      const startTextReveal = (audioStartedAt?: number) => {
        if (textRevealStarted || streamStoppedRef.current || streamMsgIdRef.current !== id) return;
        textRevealStarted = true;
        clearSyncWaitTimer();
        textShownAt = Date.now();
        if (ttsQueue) {
          const deltaMs =
            typeof audioStartedAt === 'number' ? Math.max(0, Math.abs(audioStartedAt - textShownAt)) : null;
          reportXonaTtsChunkProgress(
            Math.max(1, ttsQueue.completedChunks + (ttsQueue.speaking ? 1 : 0)),
            ttsQueue.chunkTotal || 1,
            deltaMs
          );
          if (typeof console !== 'undefined') {
            console.info('[xona/sync]', {
              msgId: id,
              ttsRequestedAt: ttsQueue.ttsRequestedAt,
              textShownAt,
              audioStartedAt: audioStartedAt ?? null,
              deltaMs,
              chunks: ttsQueue.chunkTotal,
            });
          }
        }
        tick();
      };

      // Start TTS immediately at t=0 (parallel) and sync text reveal with chunk 1 audio start (1.5s wait-ack + safety ceiling)
      if (ttsQueue && !ttsQueue.cancelled) {
        const preChunks = buildXonaTtsChunks(safeText, replyLang);
        if (fromCall && safeText.length > 100) {
          const fastFirst = splitReadySentences(safeText, 0, true, replyLang).ready;
          if (fastFirst.length > 0) {
            ttsQueue.items.push(fastFirst[0], ...buildXonaTtsChunks(fastFirst.slice(1).join(' '), replyLang));
          } else if (preChunks.length > 0) {
            ttsQueue.items.push(...preChunks);
          }
        } else if (preChunks.length > 0) {
          ttsQueue.items.push(...preChunks);
        }
        ttsQueue.chunkTotal = ttsQueue.items.length;
        ttsQueue.completedChunks = 0;
        ttsQueue.streamDone = true;
        ttsQueue.onFirstAudioStart = (audioStartedAt: number) => {
          cancelWaitAckOnly();
          startTextReveal(audioStartedAt);
        };
        if (ttsQueue.chunkTotal > 0) {
          reportXonaTtsChunkProgress(1, ttsQueue.chunkTotal, null);
        }
        pumpTtsQueue();
      }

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
        contactCards,
        demoTourTabId,
        isStreaming: true,
        retryPromptText,
        retryInputType,
        isQueued,
        queuedId,
      };
      if (!existingId) {
        messagesRef.current = [...messagesRef.current, initialMsg];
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

        if (isDone && !ttsQueue && fromCall) {
          maybeResumeCallListen();
        }

        if (isDone) {
          streamMsgIdRef.current = null;
          setIsStreaming(false);
          return;
        }
        streamTimerRef.current = window.setTimeout(tick, tickMs);
      };

      if (ttsQueue && ttsQueue.chunkTotal > 0 && !ttsQueue.cancelled) {
        // Sync text reveal with chunk 1 audio start; if TTS is slow >1500ms, speak a quick wait-ack and reveal text
        syncWaitTimer = window.setTimeout(() => {
          syncWaitTimer = null;
          speakSlowTtsWaitAck();
          startTextReveal();
        }, 1500);
      } else {
        startTextReveal();
      }
    },
    [clearStreamTimer, currentGuide.id, initStreamingTts, maybeResumeCallListen, pumpTtsQueue]
  );

  const startCallSession = useCallback(
    (greetingSeed = 0) => {
      setVoiceError('');
      setConfirmClearOpen(false);
      callIdleEndingRef.current = false;
      callSilenceStreakRef.current = 0;
      callUnclearAskedRef.current = false;
      callTurnConfidenceRef.current = 0;
      callSttLangStageRef.current = 'bn-BD';
      voiceLangFallbackRef.current = false;
      clearRestartTimer();
      clearCallIdleTimer();
      stopListening(true);
      stopSpeaking();
      // Unlock audio AFTER stopSpeaking() so speechSynthesis.cancel() never swallows the greeting on mobile
      unlockXonaAudioForGesture();
      // Prompt 107: Keep voice ON during Call Mode ONLY without enabling auto-speak for Chatbox
      autoSpeakRef.current = true;
      setAutoSpeak(true);
      setViewMode('call');
      callModeRef.current = true;
      resetCallIdleTimerRef.current();

      // Prompt 108: Default language, greeting, and UI stay full Bangla on every new Call; English replies only when user speaks English.
      const callGreetLang: 'bn' | 'en' = 'bn';
      setSessionReplyLang('bn');
      sessionReplyLangRef.current = 'bn';

      if (pendingProposalRef.current) {
        setCallPhase('confirming');
        const promptText =
          callGreetLang === 'bn'
            ? 'কার্ডটি নিচে দেখিয়েছি — ঠিক থাকলে হ্যাঁ বলুন বা চাপুন, না হলে না বলুন।'
            : 'I prepared a confirmation card below — say or tap Yes to confirm, or No to cancel.';
        setLastCallReply({
          id: pendingProposalRef.current.id,
          text: promptText,
          replyLang: callGreetLang,
          isStreaming: false,
        });
        speakText(pendingProposalRef.current.id, promptText, callGreetLang, () => {
          maybeResumeCallListen();
        });
        return;
      }

      // Speak call greeting FIRST (use seed 0 on fresh calls so server-warmed RAM cache returns <50ms!)
      const greetText = buildXonaGreeting({
        guideLabelBn: currentGuide.labelBn,
        guideLabelEn: currentGuide.labelEn,
        lang: callGreetLang,
        userName: '',
        seed: 0,
        mentionTab: false,
      });
      const greetId = `xona_call_greet_${Date.now()}`;
      setLastCallReply({
        id: greetId,
        text: greetText,
        replyLang: callGreetLang,
        isStreaming: false,
      });
      setCallPhase('speaking');
      speakText(greetId, greetText, callGreetLang, () => {
        if (callModeRef.current && !pendingProposalRef.current) {
          maybeResumeCallListen();
        }
      });
    },
    [
      clearCallIdleTimer,
      clearRestartTimer,
      currentGuide.labelBn,
      currentGuide.labelEn,
      data.profile.fullName,
      maybeResumeCallListen,
      speakText,
      stopListening,
      stopSpeaking,
    ]
  );

  const handleOpenSheet = (initialMode: XonaViewMode = 'chat') => {
    unlockXonaAudioForGesture();
    setVoiceError('');
    setConfirmClearOpen(false);
    // Prompt 108: Opening Xona always keeps UI & greeting in Bangla, and Chat voice strictly OFF by default.
    setSessionReplyLang('bn');
    sessionReplyLangRef.current = 'bn';
    if (initialMode !== 'call') {
      chatAutoSpeakRef.current = false;
      autoSpeakRef.current = false;
      setAutoSpeak(false);
    }
    setViewMode(initialMode);
    setIsOpen(true);
    pingXonaKeepWarmHealth();
    void prefetchXonaTtsAudio({
      text: XONA_MUSE_WAIT_PHRASE_BN,
      lang: 'bn',
      workerUrl: publicConfig.workerUrl,
    });
    void prefetchXonaTtsAudio({
      text: buildXonaGreeting({
        guideLabelBn: currentGuide.labelBn,
        guideLabelEn: currentGuide.labelEn,
        lang: 'bn',
        userName: '',
        seed: 0,
        mentionTab: false,
      }),
      lang: 'bn',
      workerUrl: publicConfig.workerUrl,
    });
    setMessages((prev) => {
      if (prev.length > 0) return prev;
      const introText = buildXonaGreeting({
        guideLabelBn: currentGuide.labelBn,
        guideLabelEn: currentGuide.labelEn,
        lang: 'bn',
        userName: data.profile.fullName,
        seed: prev.length,
        mentionTab: false,
      });
      return [
        ...prev,
        {
          id: `xona_intro_${Date.now()}`,
          role: 'assistant',
          text: introText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: 'bn',
        },
      ];
    });
    if (initialMode === 'call') {
      startCallSession(0);
    }
  };

  const handleEnterCallMode = () => {
    startCallSession(messagesRef.current.length);
  };

  const handleExitCallMode = useCallback(() => {
    callIdleEndingRef.current = false;
    clearCallIdleTimer();
    clearSentenceSilenceTimer();
    callTurnBufferRef.current = '';
    callTurnLastResultAtRef.current = 0;
    callTurnHasFinalRef.current = false;
    callManualFlushRef.current = null;
    callModeRef.current = false;
    const restoreChatVoice = chatAutoSpeakRef.current;
    autoSpeakRef.current = restoreChatVoice;
    setAutoSpeak(restoreChatVoice);
    stopListening(true);
    stopSpeaking();
    setLiveTranscript('');
    setCallPhase('idle');
    setViewMode('chat');
  }, [clearCallIdleTimer, clearSentenceSilenceTimer, stopListening, stopSpeaking]);

  // Arms or resets the 2.5-minute idle timer while Call Mode is active.
  // If no speech/response arrives within 2.5 minutes, জোনা speaks a polite goodbye and returns to chat.
  const resetCallIdleTimer = useCallback(() => {
    clearCallIdleTimer();
    if (!callModeRef.current || callIdleEndingRef.current) return;
    callIdleTimerRef.current = window.setTimeout(() => {
      callIdleTimerRef.current = null;
      if (!callModeRef.current || callIdleEndingRef.current) return;
      // Avoid interrupting an active reply or streaming speech
      if (isBusyRef.current || ttsAbortRef.current || ttsQueueRef.current) {
        resetCallIdleTimerRef.current();
        return;
      }
      callIdleEndingRef.current = true;
      stopListening(true);
      stopSpeaking();
      const goodbyeLang = sessionReplyLangRef.current;
      const goodbyeText = buildCallIdleGoodbyeText(goodbyeLang);
      const goodbyeId = `xona_idle_bye_${Date.now()}`;
      const goodbyeMsg: XonaChatMessage = {
        id: goodbyeId,
        role: 'assistant',
        text: goodbyeText,
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
        replyLang: goodbyeLang,
      };
      messagesRef.current = [...messagesRef.current, goodbyeMsg];
      setMessages((prev) => [...prev, goodbyeMsg]);
      setLastCallReply({
        id: goodbyeId,
        text: goodbyeText,
        replyLang: goodbyeLang,
        isStreaming: false,
      });

      let finished = false;
      let safetyTimer: number | null = null;
      const finishToChat = () => {
        if (finished) return;
        finished = true;
        if (safetyTimer !== null) {
          window.clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        callIdleEndingRef.current = false;
        if (callModeRef.current) {
          handleExitCallMode();
        }
      };

      safetyTimer = window.setTimeout(finishToChat, 12_000);
      if (autoSpeakRef.current) {
        setCallPhase('speaking');
        speakText(goodbyeId, goodbyeText, goodbyeLang, finishToChat);
      } else {
        window.setTimeout(finishToChat, 1200);
      }
    }, XONA_CALL_IDLE_TIMEOUT_MS);
  }, [clearCallIdleTimer, currentGuide.id, handleExitCallMode, speakText, stopListening, stopSpeaking]);

  useEffect(() => {
    resetCallIdleTimerRef.current = resetCallIdleTimer;
  }, [resetCallIdleTimer]);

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

      if (
        proposal.operation !== 'delete' &&
        (proposal.kind === 'overtime' || proposal.kind === 'attendance') &&
        isFutureDate(proposal.date, data.todayISO) &&
        !proposal.plannedFutureConfirmed
      ) {
        return;
      }

      setIsExecutingAction(true);
      try {
        const isDelete = proposal.operation === 'delete';
        const isUpdate = proposal.operation === 'update';
        const prevRec = proposal.previousRecord as Record<string, any> | undefined;
        const stableId =
          proposal.existingId ||
          `${proposal.kind}_xona_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        let undoFn: () => Promise<void> = async () => {};

        let verifiedProposal: XonaActionProposal = proposal;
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
            const savedOt = await data.saveOvertime(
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
                notes: appendXonaSourceMarker(
                  `${stripXonaSourceMarker(proposal.notes) || `${toBengaliDigits(hrs)} ঘণ্টা ওভারটাইম`}${
                    proposal.plannedFutureConfirmed ? ' (পরিকল্পিত)' : ''
                  }`,
                  240
                ),
              },
              stableId
            );
            if (!savedOt) {
              throw new Error('OVERTIME_SAVE_BLOCKED');
            }
            verifiedProposal = {
              ...proposal,
              existingId: savedOt.id,
              date: savedOt.date,
              hours: savedOt.approvedHours,
              hourlyRate: savedOt.hourlyRateSnapshot,
              estimatedEarnings: savedOt.estimatedEarnings,
            };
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
                notes: appendXonaSourceMarker(
                  `${stripXonaSourceMarker(proposal.notes)}${
                    proposal.plannedFutureConfirmed ? ' (পরিকল্পিত)' : ''
                  }`.trim(),
                  240
                ),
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
                description: appendXonaSourceMarker(proposal.title || proposal.notes || '', 240),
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
              ? `[অন্যান্য আয়: ${proposal.incomeSource || 'অন্যান্য'}] ${stripXonaSourceMarker(proposal.notes)}`.trim()
              : stripXonaSourceMarker(proposal.notes) || 'বেতন পেয়েছি';
            await data.savePayment(
              {
                month: proposal.date.slice(0, 7),
                paymentDate: proposal.date,
                amountReceived: roundCurrency(proposal.amount || 0),
                paymentMethod: proposal.paymentMethod || 'cash',
                isPartial: false,
                referenceNote: appendXonaSourceMarker(refNote, 240),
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
                reason: stripXonaSourceMarker(proposal.notes || ''),
                notes: appendXonaSourceMarker(proposal.notes || '', 240),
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
            const rawNotes = proposal.notes || proposal.title || '';
            const safeNotes =
              proposal.calendarEventKind === 'birthday'
                ? appendXonaSourceMarker(rawNotes, 250)
                : appendXonaSourceMarker(rawNotes, 240);
            await data.saveReminder(
              {
                title: stripXonaSourceMarker(proposal.title || proposal.notes || 'রিমাইন্ডার') || 'রিমাইন্ডার',
                category: proposal.kind === 'note' ? 'other' : 'bill_payment',
                dueDate: proposal.date,
                isCompleted: false,
                notes: safeNotes,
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
              label: stripXonaSourceMarker(proposal.title || 'ডিউটি অ্যালার্ম') || 'ডিউটি অ্যালার্ম',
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
        } else if (proposal.kind === 'profile' && proposal.profileUpdates) {
          const prevFields = (proposal.previousRecord || {}) as Partial<WorkerProfile>;
          const updates = proposal.profileUpdates;
          onNavigate?.('more', 'profile');
          // Let React mount ProfileViewV2 first, then visibly open, scroll, highlight, type & save!
          window.setTimeout(() => {
            dispatchXonaLiveProfileFill({
              updates,
              focusField: proposal.profileFocusField,
              autoSave: true,
            });
          }, 180);
          undoFn = async () => {
            await data.updateProfile(prevFields);
          };
        }

        const savedSummary = formatSavedSummary(verifiedProposal, actionLang);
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
        const savedRecordId =
          proposal.kind === 'attendance'
            ? proposal.existingId || `att_${proposal.date.replace(/[^0-9]/g, '')}`
            : stableId;
        const savedNavTarget: XonaNavigateTarget | undefined = isDelete
          ? undefined
          : proposal.kind === 'overtime'
          ? {
              tab: 'overtime',
              labelBn: 'ওভারটাইম হিসাব',
              labelEn: 'Overtime',
              ctaLabelBn: 'হিসাবে দেখুন',
              ctaLabelEn: 'View in Ledger',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'attendance'
          ? {
              tab: 'attendance',
              labelBn: 'হাজিরা',
              labelEn: 'Attendance',
              ctaLabelBn: 'হাজিরায় দেখুন',
              ctaLabelEn: 'View in Attendance',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'expense'
          ? {
              tab: 'expenses',
              labelBn: 'খরচের হিসাব',
              labelEn: 'Expenses',
              ctaLabelBn: 'হিসাবে দেখুন',
              ctaLabelEn: 'View in Ledger',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'income'
          ? {
              tab: 'salary',
              labelBn: 'বেতন হিসাব',
              labelEn: 'Salary',
              ctaLabelBn: 'বেতনে দেখুন',
              ctaLabelEn: 'View in Salary',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'loan'
          ? {
              tab: 'expenses',
              sub: 'personal_loans',
              labelBn: 'দেনা-পাওনা',
              labelEn: 'Loans',
              ctaLabelBn: 'হিসাবে দেখুন',
              ctaLabelEn: 'View in Ledger',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'alarm'
          ? {
              tab: 'more',
              sub: 'alarm',
              subTabHint: 'alarm',
              labelBn: 'অ্যালার্ম',
              labelEn: 'Alarm',
              ctaLabelBn: 'অ্যালার্মে দেখুন',
              ctaLabelEn: 'View in Alarms',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : proposal.kind === 'profile'
          ? {
              tab: 'more',
              sub: 'profile',
              labelBn: 'প্রোফাইল ও সেটিংস',
              labelEn: 'Profile & Settings',
              ctaLabelBn: 'প্রোফাইলে দেখুন',
              ctaLabelEn: 'View in Profile',
            }
          : proposal.calendarEventKind === 'birthday'
          ? {
              tab: 'dashboard',
              labelBn: 'হোম ক্যালেন্ডার',
              labelEn: 'Home Calendar',
              ctaLabelBn: 'ক্যালেন্ডারে দেখুন',
              ctaLabelEn: 'View in Calendar',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            }
          : {
              tab: 'more',
              sub: 'alarm',
              subTabHint: 'reminders',
              labelBn: 'রিমাইন্ডার',
              labelEn: 'Reminders',
              ctaLabelBn: 'হিসাবে দেখুন',
              ctaLabelEn: 'View in Ledger',
              dateISO: proposal.date,
              highlightRecordId: savedRecordId,
            };

        if (!isDelete && proposal.calendarEventKind === 'birthday' && onNavigate) {
          onNavigate('dashboard', undefined, proposal.date, undefined, savedRecordId);
        }

        const doneText = buildXonaSavedReply(savedSummary, actionLang, Date.now());
        const doneMsg: XonaChatMessage = {
          id: `xona_done_${Date.now()}`,
          role: 'assistant',
          text: doneText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: actionLang,
          navTarget: savedNavTarget,
          savedCard: {
            title: kindLabel,
            summary: savedSummary,
            undoId,
            isUndone: false,
          },
        };
        messagesRef.current = [...messagesRef.current, doneMsg];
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
        messagesRef.current = [...messagesRef.current, errMsg];
        setMessages((prev) => [...prev, errMsg]);
        speakAndMaybeResume(errMsg.id, errMsg.text, actionLang, callModeRef.current);
      } finally {
        setIsExecutingAction(false);
      }
    },
    [currentGuide.id, data, isExecutingAction, sessionReplyLang, speakAndMaybeResume]
  );

  const handleCancelProposal = useCallback(() => {
    const activeProposal = pendingProposalRef.current || pendingProposal;
    const cancelLang: 'bn' | 'en' = activeProposal?.rawTranscript
      ? detectXonaReplyLanguage(activeProposal.rawTranscript, sessionReplyLang)
      : sessionReplyLang;
    const keptDuplicateOtRec =
      activeProposal?.kind === 'overtime' &&
      activeProposal.operation !== 'delete' &&
      activeProposal.previousRecord
        ? (activeProposal.previousRecord as { approvedHours?: number })
        : null;
    setPendingProposal(null);
    pendingProposalRef.current = null;
    const cancelText = keptDuplicateOtRec?.approvedHours
      ? cancelLang === 'bn'
        ? `আগের ${formatExactHours(keptDuplicateOtRec.approvedHours, 'bn')} OT ঠিক রাখা হয়েছে — কোনো পরিবর্তন করা হয়নি।`
        : `Kept your existing ${formatExactHours(keptDuplicateOtRec.approvedHours, 'en')} OT unchanged.`
      : buildXonaCancelReply(cancelLang, Date.now());
    const cancelMsg: XonaChatMessage = {
      id: `xona_cancel_${Date.now()}`,
      role: 'assistant',
      text: cancelText,
      timestamp: new Date().toISOString(),
      tabId: currentGuide.id,
      replyLang: cancelLang,
    };
    messagesRef.current = [...messagesRef.current, cancelMsg];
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
      messagesRef.current = [
        ...messagesRef.current.map((m) =>
          m.savedCard?.undoId === undoObj.id
            ? { ...m, savedCard: { ...m.savedCard, isUndone: true } }
            : m
        ),
        undoMsg,
      ];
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
      if (inputType === 'chat' && !opts?.queuedId) {
        unlockXonaAudioForGesture();
      }
      const question = rawQuestion.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      if (!question) return;

      const nowMs = Date.now();
      if (
        inputType === 'chat' &&
        !opts?.queuedId &&
        !opts?.skipUserEcho &&
        lastSubmitRef.current &&
        lastSubmitRef.current.text === question &&
        nowMs - lastSubmitRef.current.at < 220
      ) {
        return;
      }
      lastSubmitRef.current = { text: question, at: nowMs };

      // Cleanly interrupt any prior in-flight or streaming reply so a new user message is NEVER dropped
      if (streamAbortRef.current) {
        try {
          streamAbortRef.current.abort();
        } catch {
          // ignore
        }
        streamAbortRef.current = null;
      }
      clearStreamTimer();
      streamStoppedRef.current = false;
      if (streamMsgIdRef.current) {
        const prevStreamId = streamMsgIdRef.current;
        streamMsgIdRef.current = null;
        messagesRef.current = messagesRef.current.map((m) =>
          m.id === prevStreamId ? { ...m, isStreaming: false } : m
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === prevStreamId ? { ...m, isStreaming: false } : m))
        );
      }
      stopListening(true);
      stopSpeaking();
      setIsSending(false);
      setIsStreaming(false);

      callIdleEndingRef.current = false;
      if (fromCall || callModeRef.current) {
        resetCallIdleTimerRef.current();
      }
      callSilenceStreakRef.current = 0;
      setVoiceError('');
      inputTextRef.current = '';
      setInputText('');
      setRetryStatus('');

      // Snapshot prior conversation history (last 30 turns + rolling summary of older turns)
      const allValidTurns: XonaConversationTurn[] = messagesRef.current
        .filter((m) => !m.isStreaming && !m.retryPromptText && m.text.trim().length > 0)
        .map((m) => ({
          role: m.role,
          text: m.text.trim().slice(0, 500),
        }));
      const sessionHistory: XonaConversationTurn[] = allValidTurns.slice(-XONA_MAX_HISTORY_TURNS);
      if (allValidTurns.length > XONA_MAX_HISTORY_TURNS) {
        const nextSummary = summarizeOlderConversation(
          allValidTurns,
          XONA_MAX_HISTORY_TURNS,
          userMemoryRef.current.olderHistorySummary
        );
        if (nextSummary !== userMemoryRef.current.olderHistorySummary) {
          persistMemory({
            ...userMemoryRef.current,
            olderHistorySummary: nextSummary,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      const baseStyle = inferUserStyleFromHistory(
        sessionHistory,
        question,
        readXonaUserStyle(userId)
      );
      const memPrefs = userMemoryRef.current.preferences;
      const learnedUserStyle = {
        ...baseStyle,
        lengthPref:
          memPrefs.replyLength === 'detailed'
            ? ('detailed' as const)
            : memPrefs.replyLength === 'short'
            ? ('short' as const)
            : baseStyle.lengthPref,
        tonePref:
          memPrefs.tone === 'formal' ? ('respectful' as const) : ('warm_casual' as const),
      };
      writeXonaUserStyle(userId, learnedUserStyle);

      if (!opts?.skipUserEcho) {
        const userMsg: XonaChatMessage = {
          id: `usr_${Date.now()}`,
          role: 'user',
          text: question,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
        };
        messagesRef.current = [...messagesRef.current, userMsg];
        setMessages((prev) => [...prev, userMsg]);
      }

      // Prompt 108: Reply mirrors English only when user writes/speaks English; UI chrome stays Bangla.
      let replyLang: 'bn' | 'en' = detectXonaReplyLanguage(question, 'bn');
      let isReplyBn = replyLang === 'bn';
      let questionForWorker = normalizeBanglaTypoAndSpacing(question) || question;

      // Instant user commands ("থামো", "আবার বলো", "বাংলায় বলো") obey immediately — never "বুঝতে পারিনি"!
      const instantCmd = detectXonaInstantCommand(question);
      if (instantCmd === 'stop') {
        const stopText = 'ঠিক আছে, থামলাম। কোনো সাহায্য লাগলে বলবেন!';
        const stopMsg: XonaChatMessage = {
          id: `xona_stop_${Date.now()}`,
          role: 'assistant',
          text: stopText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang: 'bn',
        };
        messagesRef.current = [...messagesRef.current, stopMsg];
        setMessages((prev) => [...prev, stopMsg]);
        if (fromCall && callModeRef.current) {
          setLastCallReply({ id: stopMsg.id, text: stopText, replyLang: 'bn', isStreaming: false });
          setCallPhase('idle');
        }
        return;
      }

      if (instantCmd === 'repeat') {
        const lastAssistantTurn = [...sessionHistory].reverse().find((t) => t.role === 'assistant');
        if (lastAssistantTurn) {
          const repeatLang: 'bn' | 'en' = hasBengaliScript(lastAssistantTurn.text) ? 'bn' : replyLang;
          const prefix = repeatLang === 'bn' ? 'অবশ্যই, আবার বলছি:\n\n' : 'Sure, let me repeat that:\n\n';
          streamAssistantReply({
            id: `xona_repeat_${Date.now()}`,
            fullText: `${prefix}${lastAssistantTurn.text}`,
            replyLang: repeatLang,
            fromCall,
          });
        } else {
          streamAssistantReply({
            id: `xona_repeat_empty_${Date.now()}`,
            fullText: isReplyBn
              ? 'আমরা এখনো কথা শুরু করিনি — বলুন, কীভাবে সাহায্য করতে পারি?'
              : 'We have not talked yet — how can I help you today?',
            replyLang,
            fromCall,
          });
        }
        return;
      }

      let forceTranslateToBangla = false;
      if (instantCmd === 'speak_bangla') {
        replyLang = 'bn';
        isReplyBn = true;
        setSessionReplyLang('bn');
        const lastAssistantTurn = [...sessionHistory].reverse().find((t) => t.role === 'assistant');
        const prevUserTurn = [...sessionHistory].reverse().find((t) => t.role === 'user');
        if (
          lastAssistantTurn &&
          !hasBengaliScript(lastAssistantTurn.text) &&
          (lastAssistantTurn.text.match(/[A-Za-z]{2,}/g) || []).length >= 2
        ) {
          if (prevUserTurn) {
            const localBnRetry = answerXonaFromInAppGuide({
              question: prevUserTurn.text,
              activeTab,
              moreSubView,
              subTabs: activeSubTabs,
              panelContext,
              lang: 'bn',
              adminNote: publicConfig.knowledgeNote || readCachedXonaKnowledgeNote(),
            });
            if (!localBnRetry.isUnknown) {
              streamAssistantReply({
                id: `xona_bn_retry_${Date.now()}`,
                fullText: localBnRetry.reply,
                replyLang: 'bn',
                navTarget: resolveGuideNavTarget(localBnRetry.matchedTabId),
                fromCall,
              });
              return;
            }
          }
          forceTranslateToBangla = true;
          questionForWorker = `নিচের উত্তরটি সহজ, আন্তরিক বাংলায় লিখে দিন:\n"${lastAssistantTurn.text.slice(0, 320)}"`;
        } else {
          streamAssistantReply({
            id: `xona_bn_ready_${Date.now()}`,
            fullText:
              'অবশ্যই! আমি এখন থেকেই সহজ ও আন্তরিক বাংলায় কথা বলবো। বলুন, কোন কাজে সাহায্য করবো?',
            replyLang: 'bn',
            fromCall,
          });
          return;
        }
      }

      // Prompt 114 SECURITY (HIGHEST PRIORITY): Own data only — refuse any request for another person's ID/data
      // BEFORE contact search, intent parsing, cache, or Worker/Gemini calls.
      if (isOtherUserDataRequest(question)) {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        streamAssistantReply({
          id: `xona_own_data_guard_${Date.now()}`,
          fullText: isReplyBn ? XONA_OWN_DATA_ONLY_REPLY_BN : XONA_OWN_DATA_ONLY_REPLY_EN,
          replyLang,
          fromCall,
        });
        return;
      }

      // Prompt 119 SPOKEN YES/NO FAST-PATH: when a confirm card is open, voice/typed "হ্যাঁ/ঠিক আছে/করো"
      // confirms and "না/বাতিল" cancels BEFORE memory/guide/small-talk handlers can intercept it.
      if (pendingProposalRef.current) {
        const fastDecision = parseXonaPendingProposalDecision(question);
        if (fastDecision === 'keep') {
          handleCancelProposal();
          return;
        }
        if (
          fastDecision === 'replace' &&
          !(
            pendingProposalRef.current.isFutureRestricted &&
            !pendingProposalRef.current.plannedFutureConfirmed
          )
        ) {
          await executeProposal(pendingProposalRef.current);
          return;
        }
      }

      // Prompt 115 MEMORY & SELF-LEARNING (strictly own uid only)
      if (isMemoryRecallQuery(question)) {
        streamAssistantReply({
          id: `xona_mem_list_${Date.now()}`,
          fullText: formatMemoryListReply(userMemoryRef.current, replyLang),
          replyLang,
          fromCall,
        });
        return;
      }

      if (isMemoryForgetCommand(question)) {
        const forgot = forgetMemoryItem(userMemoryRef.current, question);
        if (forgot.found) {
          persistMemory(forgot.memory);
        }
        streamAssistantReply({
          id: `xona_mem_forget_${Date.now()}`,
          fullText: forgot.found
            ? isReplyBn
              ? `ঠিক আছে, "${forgot.removedText}" তথ্যটা ভুলে গেলাম। বাকি তথ্য আগের মতোই মনে থাকবে।`
              : `Okay, I forgot "${forgot.removedText}". Your other saved memory stays intact.`
            : isReplyBn
            ? 'এই নামে কোনো মনে রাখা তথ্য খুঁজে পাইনি। দেখতে চাইলে লিখুন: "আমার সম্পর্কে কী মনে আছে?"'
            : 'I could not find a saved memory item matching that. Say "what do you remember about me?" to view your list.',
          replyLang,
          fromCall,
        });
        return;
      }

      if (isLastTopicNavCommand(question)) {
        const targetTabId = lastTopicTabRef.current || userMemoryRef.current.lastTabs[0] || null;
        const resolvedNav = targetTabId ? resolveGuideNavTarget(targetTabId) : undefined;
        if (targetTabId && resolvedNav) {
          const targetGuide = resolveActiveXonaGuide(targetTabId);
          lastTopicTabRef.current = targetTabId;
          const updatedMem = recordXonaTopicAndTab(userMemoryRef.current, {
            tabId: targetTabId,
            topic: targetGuide.labelBn,
          });
          if (updatedMem !== userMemoryRef.current) persistMemory(updatedMem);
          onNavigate?.(
            resolvedNav.tab,
            resolvedNav.sub,
            undefined,
            resolvedNav.subTabHint
          );
          streamAssistantReply({
            id: `xona_last_tab_nav_${Date.now()}`,
            fullText: isReplyBn
              ? `অবশ্যই! "${targetGuide.labelBn}" ট্যাবটা খুলে দিচ্ছি।`
              : `Sure! Opening "${targetGuide.labelEn}" for you.`,
            replyLang,
            navTarget: resolvedNav,
            fromCall,
          });
          return;
        }
        streamAssistantReply({
          id: `xona_last_tab_missing_${Date.now()}`,
          fullText: isReplyBn
            ? 'কোন ট্যাবটা খুলে দেবো বুঝতে পারিনি — ট্যাবের নামটা বলুন (যেমন: ডকুমেন্ট ভল্ট বা বেতন)!'
            : 'Which tab should I open? Please tell me the tab name (e.g., Document Vault or Salary).',
          replyLang,
          fromCall,
        });
        return;
      }

      const memUpdate = extractMemoryUpdatesFromTurn(question, userMemoryRef.current);
      if (memUpdate.changed) {
        persistMemory(memUpdate.memory);
      }
      if (memUpdate.refusedSecurityPart && memUpdate.confirmedItemsBn.length === 0) {
        streamAssistantReply({
          id: `xona_mem_sec_block_${Date.now()}`,
          fullText: isReplyBn
            ? memUpdate.refusedNoticeBn || 'নিরাপত্তার কারণে এই তথ্যটা আমি মনে রাখবো না।'
            : memUpdate.refusedNoticeEn || 'For security, I will not learn that instruction.',
          replyLang,
          fromCall,
        });
        return;
      }
      const isPureTeachTurn =
        (memUpdate.shouldConfirm || memUpdate.refusedSecurityPart) &&
        !/(কত|কীভাবে|কিভাবে|কোথায়|কেন|কখন|\?|খোল|ওপেন|দেখাও|হিসাব|যোগ\s*কর|জন্মদিন|বার্থডে|বর্থডে|birthday|bday|রিমাইন্ডার|অ্যালার্ম|বাজেট|বাজার|ওটি|ওভারটাইম|হাজিরা|ধার|জরুরি|নম্বর|নাম্বার|সেট\s*কর|সেভ\s*কর|লিখে\s*রাখ)/i.test(
          question
        );
      if (isPureTeachTurn) {
        const itemsText = isReplyBn
          ? memUpdate.confirmedItemsBn.join(', ')
          : memUpdate.confirmedItemsEn.join(', ');
        const confirmMsg = memUpdate.refusedSecurityPart
          ? isReplyBn
            ? `${memUpdate.refusedNoticeBn}\nমনে রাখলাম: ${itemsText}`
            : `${memUpdate.refusedNoticeEn}\nRemembered: ${itemsText}`
          : isReplyBn
          ? `মনে রাখলাম! ${itemsText} — পরের সব উত্তরে এটা খেয়াল রাখবো।`
          : `Got it, remembered: ${itemsText}. I will follow this going forward.`;
        streamAssistantReply({
          id: `xona_mem_saved_${Date.now()}`,
          fullText: confirmMsg,
          replyLang,
          fromCall,
        });
        return;
      }
      const memoryConfirmNote =
        memUpdate.shouldConfirm && memUpdate.confirmedItemsBn.length > 0
          ? isReplyBn
            ? `\n\nমনে রাখলাম: ${memUpdate.confirmedItemsBn.join(', ')}`
            : `\n\nRemembered: ${memUpdate.confirmedItemsEn.join(', ')}`
          : '';
      void memoryConfirmNote;

      // MULTI-PART HARD ROUTE: detect multi-part BEFORE any single-topic shortcut (OT law, follow-up, cache)
      const questionParts = splitMultiPartXonaQuestion(question);
      const isMultiPartQuestion = questionParts.length >= 2;

      // RULE 0 (HIGHEST PRIORITY for SINGLE-TOPIC queries only — bypassed when >1 question is asked):
      // Any single OT law/rate/multiplier question returns the verified double (2x) rate answer immediately.
      const hardcodedOtReply = getHardcodedOvertimeRateAnswer(
        isMultiPartQuestion ? '' : question,
        replyLang
      );
      if (hardcodedOtReply) {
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
        streamAssistantReply({
          id: `xona_ot_law_${Date.now()}`,
          fullText: hardcodedOtReply,
          replyLang,
          navTarget: {
            tab: 'more' as const,
            sub: 'calculator' as const,
            labelBn: 'ক্যালকুলেটর খুলুন',
            labelEn: 'Open Calculator',
          },
          fromCall,
        });
        return;
      }

      // Lightweight session follow-up context ("আরও বলো", "উদাহরণ দাও", "তারপর?")
      const isDirectLawOrKnowledge = isXonaGeneralKnowledgeQuestion(question);
      const isFollowUp =
        !isMultiPartQuestion &&
        !isDirectLawOrKnowledge &&
        /(আরও\s*বল|আরেকটু\s*বল|উদাহরণ\s*দাও|উদাহরণ|তারপর\??|tell\s*me\s*more|example\s*please)/i.test(
          question
        ) &&
        lastTopicTabRef.current;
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

      // RULE 1 (HIGHEST PRIORITY): MULTI-PART / GUIDE / HOW-TO / GENERAL LAW-RULE questions ALWAYS return grounded answers (never entry card, never single-topic hijack).
      const isGuideIntent =
        isMultiPartQuestion ||
        isXonaGuideQuestion(question) ||
        isXonaGeneralKnowledgeQuestion(question);
      if (isGuideIntent) {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        const effectiveAdminNote =
          publicConfig.knowledgeNote || readCachedXonaKnowledgeNote();
        const guideAns = answerXonaFromInAppGuide({
          question,
          activeTab,
          moreSubView,
          subTabs: activeSubTabs,
          isSubscriptionFormVisible,
          panelContext,
          lang: replyLang,
          adminNote: effectiveAdminNote,
          userStyle: learnedUserStyle,
        });
        const isDirectLawQuestion = isXonaGeneralKnowledgeQuestion(question);
        const isOtLawDoubleRate =
          !isMultiPartQuestion && isOvertimeDoubleRateLawQuestion(question);
        const guideNavTarget =
          !guideAns.isUnknown && !isMultiPartQuestion
            ? isOtLawDoubleRate
              ? {
                  tab: 'more' as const,
                  sub: 'calculator' as const,
                  labelBn: 'ক্যালকুলেটর খুলুন',
                  labelEn: 'Open Calculator',
                }
              : resolveGuideNavTarget(guideAns.matchedTabId)
            : undefined;
        const effectiveDemoTourTabId =
          isDirectLawQuestion || isMultiPartQuestion
            ? undefined
            : guideAns.matchedTabId || currentGuide.id;
        const noteSig = effectiveAdminNote ? `n${effectiveAdminNote.length}_${effectiveAdminNote.slice(0, 16)}` : 'n0';
        const subPriceSig =
          currentGuide.id === 'subscriptions' || /(সাবস্ক্রিপশন|প্ল্যান|দাম|কত|price|sub|plan)/i.test(question)
            ? `s${panelContext.isSubscriptionSystemEnabled ? '1' : '0'}_${panelContext.isSubscriptionFormVisible ? '1' : '0'}_${(panelContext.subscriptionPlans || []).map((p) => `${p.id}:${p.monthlyPriceBdt ?? p.priceBDT}:${p.yearlyPriceBdt ?? 0}`).join(',')}`
            : 's0';
        const guideCacheKey = `${replyLang}::${publicConfig.knowledgeVersion || XONA_KNOWLEDGE_VERSION}::${noteSig}::${subPriceSig}::${currentGuide.id}::${normalizeCacheQuestion(question)}`;
        const cachedGuide = isMultiPartQuestion ? null : readXonaGuideCache(guideCacheKey);

        if (cachedGuide) {
          if (guideAns.matchedTabId) {
            lastTopicTabRef.current = guideAns.matchedTabId;
            const gLabel = resolveActiveXonaGuide(guideAns.matchedTabId).labelBn;
            const nextMem = recordXonaTopicAndTab(userMemoryRef.current, {
              tabId: guideAns.matchedTabId,
              topic: gLabel,
            });
            if (nextMem !== userMemoryRef.current) persistMemory(nextMem);
          }
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          streamAssistantReply({
            id: `xona_cache_${Date.now()}`,
            fullText: `${cachedGuide}${memoryConfirmNote}`,
            replyLang,
            navTarget: guideNavTarget,
            demoTourTabId: effectiveDemoTourTabId,
            fromCall,
          });
          return;
        }

        if (!guideAns.isUnknown) {
          if (guideAns.matchedTabId) {
            lastTopicTabRef.current = guideAns.matchedTabId;
            const gLabel = resolveActiveXonaGuide(guideAns.matchedTabId).labelBn;
            const nextMem = recordXonaTopicAndTab(userMemoryRef.current, {
              tabId: guideAns.matchedTabId,
              topic: gLabel,
            });
            if (nextMem !== userMemoryRef.current) persistMemory(nextMem);
          }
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
            fullText: `${guideAns.reply}${memoryConfirmNote}`,
            replyLang,
            navTarget: guideNavTarget,
            demoTourTabId: effectiveDemoTourTabId,
            fromCall,
          });
          return;
        }
      }

      // 2. Deterministic pending-card decision (না/রাখুন/বদলান/যোগ করুন), entry, date correction, navigation, report query & safety parser
      const snapshot = buildDataSnapshot();
      const activePendingProposal = pendingProposalRef.current;
      if (activePendingProposal) {
        const decision = parseXonaPendingProposalDecision(question);
        if (decision === 'keep') {
          handleCancelProposal();
          return;
        }
        if (
          decision === 'replace' &&
          !(activePendingProposal.isFutureRestricted && !activePendingProposal.plannedFutureConfirmed)
        ) {
          await executeProposal(activePendingProposal);
          return;
        }
        if (
          decision === 'add' &&
          activePendingProposal.kind === 'overtime' &&
          activePendingProposal.operation !== 'delete' &&
          !(activePendingProposal.isFutureRestricted && !activePendingProposal.plannedFutureConfirmed)
        ) {
          const prevOt = activePendingProposal.previousRecord as { approvedHours?: number } | undefined;
          const prevHrs = Number(prevOt?.approvedHours || 0);
          if (prevHrs > 0) {
            const combinedHrs = roundCurrency(prevHrs + Number(activePendingProposal.hours || 0));
            if (combinedHrs > 16) {
              const capText = isReplyBn
                ? `যোগ করলে ${formatExactHours(combinedHrs, 'bn')} হবে (সর্বোচ্চ ১৬ ঘণ্টা) — নিচের কার্ড থেকে বদলান বা রাখুন বেছে নিন।`
                : `Adding would reach ${formatExactHours(combinedHrs, 'en')} (max 16h) — please choose Replace or Keep on the card below.`;
              streamAssistantReply({
                id: `xona_ot_cap_${Date.now()}`,
                fullText: capText,
                replyLang,
                fromCall,
              });
              return;
            }
            const wageBase =
              data.profile.otWageBase === 'gross'
                ? data.profile.grossSalary
                : data.profile.basicSalary;
            const customRate =
              data.profile.otCalculationMode === 'manual' &&
              Number(data.profile.otCustomHourlyRate) > 0
                ? Number(data.profile.otCustomHourlyRate)
                : undefined;
            const est = calculateOvertimeEstimate(
              wageBase,
              data.profile.otDivisor || 208,
              data.profile.otMultiplier || 2,
              combinedHrs,
              customRate
            );
            const rate =
              est.hourlyRate > 0 ? est.hourlyRate : getEffectiveHourlyOtRate(data.profile);
            const earn =
              est.estimatedEarnings > 0
                ? est.estimatedEarnings
                : roundCurrency(rate * combinedHrs);
            await executeProposal({
              ...activePendingProposal,
              operation: 'update',
              hours: combinedHrs,
              hourlyRate: rate,
              estimatedEarnings: earn,
              notes: `${formatExactHours(combinedHrs, 'bn')} ওভারটাইম`,
            });
            return;
          }
        }
      }
      if (!isGuideIntent && activePendingProposal) {
        const dateFix = parseXonaProposalDateCorrection(
          question,
          activePendingProposal,
          snapshot
        );
        if (dateFix) {
          setPendingClarification(null);
          setPendingProposal(dateFix.correctedProposal);
          pendingProposalRef.current = dateFix.correctedProposal;
          if (fromCall) setCallPhase('confirming');
          const fixText = isReplyBn ? dateFix.replyBn : dateFix.replyEn;
          streamAssistantReply({
            id: `xona_datefix_${Date.now()}`,
            fullText: fixText,
            replyLang,
            fromCall,
          });
          return;
        }
      }

      // RULE 1.5 (Contact search): fuzzy Bangla/English/Banglish lookup across saved & Google-synced contacts.
      // Never hijacks govt helplines (16357/999), guide/law questions, OR profile edit / phone-entry flows!
      const isProfileFlowOrPhoneSupply =
        pendingClarification?.pendingKind === 'profile' ||
        /(প্রোফাইল|profile|বসাও|বসিয়ে|বসিয়ে|জরুরি\s*নাম্বার|জরুরী\s*নাম্বার|জরুরি\s*যোগাযোগ|জরুরী\s*যোগাযোগ)/i.test(
          question
        ) ||
        /(?:\+?880\s*-?\s*)?(?:01[3-9]\d{2}|০১[৩-৯][০-৯]{2})[-\s]?(?:\d{6}|[০-৯]{6})/.test(question);
      const contactLookup = isProfileFlowOrPhoneSupply
        ? { isContactQuery: false, matches: [], queryTerm: '' }
        : searchXonaContacts(question, data.contacts);
      if (contactLookup.isContactQuery) {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'navigation',
          activeTab: currentGuide.id,
          result: contactLookup.matches.length > 0 ? 'success' : 'unknown',
          isDemoMode: data.isDemoMode,
        });
        if (contactLookup.matches.length === 1) {
          const found = contactLookup.matches[0];
          streamAssistantReply({
            id: `xona_contact_${Date.now()}`,
            fullText: isReplyBn
              ? `${found.fullName} — নিচ থেকে কল বা WhatsApp করুন।`
              : `${found.fullName} — call or message on WhatsApp below.`,
            replyLang,
            contactCards: [found],
            fromCall,
          });
          return;
        }
        if (contactLookup.matches.length > 1) {
          streamAssistantReply({
            id: `xona_contacts_${Date.now()}`,
            fullText: isReplyBn
              ? 'একাধিক কন্টাক্ট পাওয়া গেছে — কোনজনের সাথে যোগাযোগ করবেন বেছে নিন:'
              : 'Multiple contacts found — choose who to call or message on WhatsApp:',
            replyLang,
            contactCards: contactLookup.matches,
            fromCall,
          });
          return;
        }
        streamAssistantReply({
          id: `xona_contact_none_${Date.now()}`,
          fullText: isReplyBn
            ? 'আপনার সেভ করা কন্টাক্টে এই নাম্বারটি পাওয়া যায়নি। চাইলে নিচ থেকে কন্টাক্ট বুকে নতুন কন্টাক্ট যোগ করতে পারেন।'
            : 'I could not find that number in your saved contacts. You can add it in Contacts below.',
          replyLang,
          isUnknown: true,
          navTarget: {
            tab: 'more',
            sub: 'contacts',
            subTabHint: 'contacts',
            labelBn: 'কন্টাক্ট যোগ করুন',
            labelEn: 'Add Contact',
          },
          fromCall,
        });
        return;
      }

      const parsed =
        isGuideIntent || forceTranslateToBangla
          ? ({ type: 'none' } as const)
          : parseXonaIntent(question, snapshot, pendingClarification, panelContext, sessionHistory);

      if (parsed.type === 'navigate') {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        lastTopicTabRef.current = parsed.target.sub || parsed.target.tab;
        {
          const navTabId = parsed.target.sub || parsed.target.tab;
          const nextMem = recordXonaTopicAndTab(userMemoryRef.current, {
            tabId: navTabId,
            topic: parsed.target.labelBn || navTabId,
          });
          if (nextMem !== userMemoryRef.current) persistMemory(nextMem);
        }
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
        if (
          parsed.clarification.pendingKind === 'profile' &&
          parsed.clarification.pendingProfileField
        ) {
          // Open Profile right in front of the user and highlight the target field live!
          onNavigate?.('more', 'profile');
          const focusField = parsed.clarification.pendingProfileField;
          window.setTimeout(() => {
            dispatchXonaLiveProfileFill({
              updates: {},
              focusField,
              autoSave: false,
            });
          }, 180);
        }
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
        const dupOtExisting =
          parsed.proposal.kind === 'overtime' &&
          parsed.proposal.operation !== 'delete' &&
          parsed.proposal.previousRecord
            ? (parsed.proposal.previousRecord as { approvedHours?: number })
            : null;
        const speakPrompt =
          dupOtExisting && Number(dupOtExisting.approvedHours) > 0
            ? buildDuplicateOtReminderText(
                parsed.proposal.date,
                data.todayISO,
                Number(dupOtExisting.approvedHours),
                replyLang
              )
            : isReplyBn
            ? 'কার্ডটি নিচে দেখিয়েছি — ঠিক থাকলে হ্যাঁ বলুন বা চাপুন, না হলে না বলুন।'
            : 'I prepared a confirmation card below — say or tap Yes to confirm, or No to cancel.';
        if (fromCall) setLastCallReply({ id: parsed.proposal.id, text: speakPrompt, replyLang });
        if (dupOtExisting && Number(dupOtExisting.approvedHours) > 0) {
          const dupMsg: XonaChatMessage = {
            id: `xona_dup_ot_${Date.now()}`,
            role: 'assistant',
            text: speakPrompt,
            timestamp: new Date().toISOString(),
            tabId: currentGuide.id,
            replyLang,
          };
          messagesRef.current = [...messagesRef.current, dupMsg];
          setMessages((prev) => [...prev, dupMsg]);
        }
        if (autoSpeakRef.current) {
          speakText(parsed.proposal.id, speakPrompt, replyLang, () => {
            if (fromCall && callModeRef.current) {
              maybeResumeCallListen();
            }
          });
        } else if (fromCall && callModeRef.current) {
          maybeResumeCallListen();
        }
        return;
      }

      // 2.5 Natural Human Conversation Brain (session memory recall, small talk, empathy, humour, incomplete input)
      if (!isGuideIntent && !forceTranslateToBangla) {
        const natural = buildXonaNaturalConversationReply({
          message: question,
          history: sessionHistory,
          activeTab,
          moreSubView,
          subTabs: activeSubTabs,
          panelContext,
          lastTopicTab: lastTopicTabRef.current,
          userName: data.profile?.fullName,
          replyLang,
          seed: Date.now(),
        });
        if (natural?.handled) {
          setPendingProposal(null);
          pendingProposalRef.current = null;
          if (natural.clarifyKind) {
            setPendingClarification({
              questionBn: natural.reply,
              questionEn: natural.reply,
              pendingKind: natural.clarifyKind,
              quickRepliesBn: natural.quickReplies,
              quickRepliesEn: natural.quickReplies,
            });
          } else {
            setPendingClarification(null);
          }
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          streamAssistantReply({
            id: `xona_conv_${Date.now()}`,
            fullText: natural.reply,
            replyLang,
            quickReplies: natural.quickReplies,
            fromCall,
          });
          return;
        }
      }

      // 3. Clear any pending clarification before cache / worker turn (no unsolicited tab lectures!)
      setPendingClarification(null);
      const optionalNavTarget = undefined;
      const cachePanelSig =
        currentGuide.id === 'subscriptions' || /(সাবস্ক্রিপশন|প্ল্যান|দাম|কত|price|sub|plan)/i.test(questionForWorker)
          ? `s${panelContext.isSubscriptionSystemEnabled ? '1' : '0'}_${(panelContext.subscriptionPlans || []).map((p) => `${p.id}:${p.monthlyPriceBdt ?? p.priceBDT}`).join(',')}`
          : 'std';
      const cacheKey = `${replyLang}::${cachePanelSig}::${currentGuide.id}::${normalizeCacheQuestion(questionForWorker)}`;

      // Instant local cache hit for repeated common free-chat questions
      const cachedFreeReply = readXonaGuideCache(cacheKey);
      if (!forceTranslateToBangla && cachedFreeReply && !isXonaNavStubReply(cachedFreeReply)) {
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'guide',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: `xona_cache_${Date.now()}`,
          fullText: cachedFreeReply,
          replyLang,
          fromCall,
        });
        return;
      }

      // 3.5 Truly unintelligible noise/gibberish -> polite ask ONCE with chips (never guess, never repeat-annoy)
      if (isXonaUnintelligibleInput(question)) {
        setPendingClarification(null);
        setPendingProposal(null);
        pendingProposalRef.current = null;
        const polite = buildXonaPoliteUnknownReply({
          history: sessionHistory,
          activeTab,
          moreSubView,
          replyLang,
        });
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'unknown',
          activeTab: currentGuide.id,
          result: 'unknown',
          isDemoMode: data.isDemoMode,
        });
        streamAssistantReply({
          id: `xona_polite_${Date.now()}`,
          fullText: polite.reply,
          replyLang,
          isUnknown: true,
          quickReplies: polite.quickReplies,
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
      if (fromCall) {
        setCallPhase('thinking');
        const ackText = isReplyBn ? XONA_CALL_ACK_TEXT_BN : XONA_CALL_ACK_TEXT_EN;
        setLastCallReply({
          id: `xona_ack_${Date.now()}`,
          text: ackText,
          replyLang,
          isStreaming: true,
        });
        if (autoSpeakRef.current) {
          playXonaCallAckTone();
        }
      }
      // Muse-like instant spoken wait cue if the answer takes >1.15s while voice is ON (Call or Chat)
      let museWaitTimer: number | null = null;
      const clearMuseWaitTimer = () => {
        if (museWaitTimer !== null) {
          window.clearTimeout(museWaitTimer);
          museWaitTimer = null;
        }
      };
      if (autoSpeakRef.current && isReplyBn) {
        museWaitTimer = window.setTimeout(() => {
          museWaitTimer = null;
          if (
            !controller.signal.aborted &&
            !streamStoppedRef.current &&
            autoSpeakRef.current &&
            !ttsQueueRef.current
          ) {
            speakText(`xona_wait_${Date.now()}`, XONA_MUSE_WAIT_PHRASE_BN, 'bn');
          }
        }, 1500);
      }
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

      const detailed = isXonaDetailedRequest(questionForWorker);
      const questionPartsCount = splitMultiPartXonaQuestion(questionForWorker).length;
      const maxTokens =
        detailed || questionPartsCount >= 2
          ? XONA_WORKER_DETAILED_MAX_TOKENS
          : XONA_WORKER_MAX_TOKENS;
      const askingAboutTab = isXonaQuestionAboutTab(
        questionForWorker,
        activeTab,
        moreSubView,
        activeSubTabs
      );
      const userSummary = buildXonaUserDataSummary(snapshot, panelContext);
      const tabContext = askingAboutTab
        ? buildXonaTabContext(activeTab, moreSubView, activeSubTabs, panelContext)
        : undefined;
      const memoryDigest = buildXonaMemoryPromptDigest(userMemoryRef.current);
      const olderSummary = userMemoryRef.current.olderHistorySummary;
      const systemPrompt = buildXonaWorkerSystemPrompt({
        lang: replyLang,
        activeTab,
        moreSubView,
        subTabs: activeSubTabs,
        panelContext: askingAboutTab ? panelContext : undefined,
        userSummary,
        detailed,
        adminNote: publicConfig.knowledgeNote || readCachedXonaKnowledgeNote(),
        userStyle: learnedUserStyle,
        questionPartsCount,
        question: questionForWorker,
        includeTabContext: askingAboutTab,
        memoryDigest,
        olderSummary,
      });

      const ensureBanglaReply = async (rawCandidate: string): Promise<string> => {
        let out = sanitizeXonaWorkerReply(rawCandidate.trim(), replyLang);
        if (isEnglishReplyToBanglaInput(out, replyLang)) {
          let regenerated = '';
          try {
            const regenResp = await fetch('/api/xona/chat', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                message: `নিচের উত্তরটি সহজ, আন্তরিক ও ছোট বাংলায় (২-৩ লাইনে) লিখে দিন — ইংরেজি লিখবেন না:\n"${out.slice(0, 320)}"\nমূল প্রশ্ন: ${question.slice(0, 260)}`,
                lang: 'bn',
                strictBangla: true,
                skipLocalGuide: true,
                stream: false,
                maxTokens,
                max_output_tokens: maxTokens,
                workerVersion: 3,
                activeTab,
                ...(moreSubView ? { moreSubView } : {}),
                systemPrompt: `${systemPrompt}\nCRITICAL: Previous draft was English. Reply ONLY in short natural Bangladeshi Bangla (2-3 lines). NEVER reply in English.`,
              }),
              signal: controller.signal,
            });
            if (regenResp.ok) {
              const rj = (await regenResp.json().catch(() => ({}))) as { reply?: string };
              if (typeof rj.reply === 'string' && rj.reply.trim()) {
                const cand = sanitizeXonaWorkerReply(rj.reply.trim(), 'bn');
                if (!isRawXonaTechError(cand) && (hasBengaliScript(cand) || !isEnglishReplyToBanglaInput(cand, 'bn'))) {
                  regenerated = cand;
                }
              }
            }
          } catch {
            // Fall back to safe Bangla reply below
          }
          out =
            regenerated ||
            buildXonaBanglaFallback(question, activeTab, moreSubView, activeSubTabs, panelContext);
        }
        return coerceShortXonaReply(sanitizeXonaWorkerReply(out, replyLang), detailed);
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
          clearMuseWaitTimer();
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
            // Prompt 107 root fix: NEVER stream unverified English-only chunks to a Bangla Call user.
            const blockEnglishForBn =
              replyLang === 'bn' &&
              (!hasBengaliScript(textNow) || isEnglishReplyToBanglaInput(textNow, 'bn'));
            if (!blockEnglishForBn) {
              const { ready, nextConsumed } = splitReadySentences(textNow, consumedLen, done, replyLang);
              consumedLen = nextConsumed;
              const safeReady =
                replyLang === 'bn'
                  ? ready.filter((chunk) => hasBengaliScript(chunk) && !isEnglishReplyToBanglaInput(chunk, 'bn'))
                  : ready;
              if (safeReady.length > 0) {
                ttsQueue.items.push(...safeReady);
                pumpTtsQueue();
              }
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
          stopSpeaking();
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
        if (!chatProxySpaFallbackRef.current) {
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
                  question: questionForWorker,
                  message: questionForWorker,
                  activeTab,
                  moreSubView,
                  subTabs: activeSubTabs,
                  ...(askingAboutTab ? { panelContext, tabContext } : {}),
                  workerVersion: 3,
                  lang: replyLang,
                  strictBangla: replyLang === 'bn',
                  maxTokens,
                  max_output_tokens: maxTokens,
                  inputType,
                  eventId,
                  skipLocalGuide: true,
                  stream: true,
                  history: sessionHistory,
                  userSummary,
                  memoryDigest,
                  olderSummary,
                  systemPrompt,
                  model,
                  fallbackModel: XONA_FALLBACK_MODEL,
                }),
              signal: controller.signal,
              maxRetries: XONA_CLIENT_ANSWER_RETRIES,
              retryDelaysMs: XONA_CLIENT_RETRY_DELAYS_MS,
            });
            const resp = proxyResult.response;
            if (resp) {
              const ctRaw = (resp.headers.get('content-type') || '').toLowerCase();
              if (ctRaw.includes('text/html')) {
                chatProxySpaFallbackRef.current = true;
              } else {
                const liveText = await tryConsumeLiveStream(resp);
                if (liveText) {
                  workerAnswered = true;
                  const checkedLive = await ensureBanglaReply(liveText);
                  if (checkedLive !== liveText) {
                    stopSpeaking();
                    messagesRef.current = messagesRef.current.map((m) =>
                      m.id === assistantMsgId ? { ...m, text: checkedLive, isStreaming: false } : m
                    );
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantMsgId ? { ...m, text: checkedLive, isStreaming: false } : m
                      )
                    );
                    if (fromCall && callModeRef.current) {
                      setLastCallReply({
                        id: assistantMsgId,
                        text: checkedLive,
                        replyLang,
                        navTarget: optionalNavTarget,
                        isStreaming: false,
                      });
                    }
                    if (autoSpeakRef.current) {
                      speakText(assistantMsgId, checkedLive, replyLang, () => {
                        if (fromCall) maybeResumeCallListen();
                      });
                    } else if (fromCall) {
                      maybeResumeCallListen();
                    }
                  }
                  replyText = checkedLive;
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
                      replyText = await ensureBanglaReply(candidate);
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
            }
          } catch {
            // Proxy unreachable or aborted
          }
        }

        // Only call direct Worker when Express proxy itself was unreachable (not after proxy already tried)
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
                  message: questionForWorker.slice(0, 600),
                  lang: replyLang,
                  strictBangla: replyLang === 'bn',
                  maxTokens,
                  max_output_tokens: maxTokens,
                  stream: true,
                  workerVersion: 3,
                  activeTab,
                  ...(moreSubView ? { moreSubView } : {}),
                  subTabs: activeSubTabs,
                  ...(askingAboutTab ? { panelContext, tabContext } : {}),
                  ...(sessionHistory.length > 0 ? { history: sessionHistory } : {}),
                  ...(userSummary ? { userSummary } : {}),
                  ...(memoryDigest ? { memoryDigest } : {}),
                  ...(olderSummary ? { olderSummary } : {}),
                  systemPrompt,
                  model,
                  fallbackModel: XONA_FALLBACK_MODEL,
                }),
              signal: controller.signal,
              maxRetries: XONA_CLIENT_ANSWER_RETRIES,
              retryDelaysMs: XONA_CLIENT_RETRY_DELAYS_MS,
              timeoutMs: XONA_WORKER_FAST_TIMEOUT_MS,
            });
            const workerResp = workerRes.response;
            if (workerResp) {
              const liveWorkerText = await tryConsumeLiveStream(workerResp);
              if (liveWorkerText) {
                workerAnswered = true;
                const checkedLive = await ensureBanglaReply(liveWorkerText);
                if (checkedLive !== liveWorkerText) {
                  stopSpeaking();
                  messagesRef.current = messagesRef.current.map((m) =>
                    m.id === assistantMsgId ? { ...m, text: checkedLive, isStreaming: false } : m
                  );
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === assistantMsgId ? { ...m, text: checkedLive, isStreaming: false } : m
                    )
                  );
                  if (fromCall && callModeRef.current) {
                    setLastCallReply({
                      id: assistantMsgId,
                      text: checkedLive,
                      replyLang,
                      navTarget: optionalNavTarget,
                      isStreaming: false,
                    });
                  }
                  if (autoSpeakRef.current) {
                    speakText(assistantMsgId, checkedLive, replyLang, () => {
                      if (fromCall) maybeResumeCallListen();
                    });
                  } else if (fromCall) {
                    maybeResumeCallListen();
                  }
                }
                replyText = checkedLive;
                isUnknown = false;
                outcome = 'success';
                incrementDailyWorkerCount(userId);
                writeXonaGuideCache(cacheKey, replyText);
                clearMatchingQueued();
              } else if (workerResp.ok && !streamStoppedRef.current) {
                const wData = (await workerResp.json().catch(() => ({}))) as { reply?: string };
                const candidate = typeof wData.reply === 'string' ? wData.reply.trim() : '';
                if (candidate && !isXonaNavStubReply(candidate) && !isRawXonaTechError(candidate)) {
                  workerAnswered = true;
                  replyText = await ensureBanglaReply(candidate);
                  isUnknown = false;
                  outcome = 'success';
                  incrementDailyWorkerCount(userId);
                  writeXonaGuideCache(cacheKey, replyText);
                  clearMatchingQueued();
                }
              }
            }
          } catch {
            // Worker unavailable or aborted
          }
        }

        if (controller.signal.aborted || streamStoppedRef.current) {
          return;
        }

        if (!workerAnswered) {
          if (isReplyBn) {
            replyText = buildXonaBanglaFallback(
              question,
              activeTab,
              moreSubView,
              activeSubTabs,
              panelContext
            );
            isUnknown = false;
            outcome = 'success';
          } else {
            replyText = sanitizeXonaErrorForUser('', replyLang);
            isUnknown = true;
            outcome = 'failed';
          }
        }
      } catch {
        if (controller.signal.aborted || streamStoppedRef.current) return;
        if (isReplyBn) {
          replyText = buildXonaBanglaFallback(
            question,
            activeTab,
            moreSubView,
            activeSubTabs,
            panelContext
          );
          isUnknown = false;
          outcome = 'success';
        } else {
          replyText = sanitizeXonaErrorForUser('', replyLang);
          isUnknown = true;
          outcome = 'failed';
        }
      } finally {
        clearMuseWaitTimer();
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
          setRetryStatus('');
          setIsSending(false);
        }
      }

      if (controller.signal.aborted || streamStoppedRef.current) return;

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

      if (!streamedLive && !streamStoppedRef.current && !controller.signal.aborted) {
        let finalReplyText = replyText;
        let finalQuickReplies: string[] | undefined;
        if (
          outcome === 'success' &&
          /(?:ঠিক\s*বুঝতে\s*পারিনি|didn'?t\s*(?:quite\s*)?(?:understand|catch))/i.test(replyText)
        ) {
          const polite = buildXonaPoliteUnknownReply({
            history: sessionHistory,
            activeTab,
            moreSubView,
            replyLang,
          });
          finalQuickReplies = polite.quickReplies;
          if (polite.isRepeat) {
            finalReplyText = polite.reply;
          }
        }
        streamAssistantReply({
          id: assistantMsgId,
          fullText: finalReplyText,
          replyLang,
          isUnknown,
          quickReplies: finalQuickReplies,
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
      activeSubTabs,
      activeTab,
      buildDataSnapshot,
      clearStreamTimer,
      currentGuide.id,
      data.contacts,
      data.isDemoMode,
      data.profile?.fullName,
      initStreamingTts,
      isSubscriptionFormVisible,
      maybeResumeCallListen,
      moreSubView,
      onNavigate,
      panelContext,
      pendingClarification,
      persistMemory,
      publicConfig.knowledgeNote,
      publicConfig.knowledgeVersion,
      publicConfig.workerUrl,
      pumpTtsQueue,
      speakText,
      stopListening,
      stopSpeaking,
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
      if (pending.length > 0 && !isBusyRef.current) {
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
  }, [userId]);

  const handleToggleSingleMic = () => {
    unlockXonaAudioForGesture();
    if (isListening) {
      stopListening(true);
      return;
    }
    startRecognition(false);
  };

  const handleClearHistory = () => {
    stopStreaming();
    messagesRef.current = [];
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
      if (callModeRef.current && autoSpeakRef.current) {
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
        if (callModeRef.current && autoSpeakRef.current) {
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
      const tourSnap = activeTourRef.current;
      activeTourRef.current = null;
      setActiveTour(null);
      if (tourSnap && onNavigate) {
        onNavigate(tourSnap.returnTab, tourSnap.returnSub);
      }
      if (reopenChat) {
        setViewMode('chat');
        setIsOpen(true);
      } else {
        setViewMode('chat');
        setIsOpen(false);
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

  const isReplySessionBn = sessionReplyLang === 'bn';

  // Hidden by user choice => show a compact, reversible edge tab ("জোনা") so one tap restores full button!
  if (isHidden && !isOpen && !activeTour) {
    return (
      <button
        type="button"
        data-testid="xona-edge-tab"
        aria-label={isReplySessionBn ? 'জোনা ফিরিয়ে আনুন' : 'Show Xona'}
        title={isReplySessionBn ? 'জোনা দেখান' : 'Show Xona'}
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
            aria-label={isReplySessionBn ? 'জোনা লুকান' : 'Hide Xona'}
            title={isReplySessionBn ? 'লুকিয়ে রাখুন' : 'Hide'}
            onClick={handleHideButton}
            className="w-10 h-10 rounded-full bg-white/85 dark:bg-slate-800/80 backdrop-blur-md border border-emerald-200/80 dark:border-slate-700/80 text-[#064E3B] dark:text-emerald-200 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/70 hover:scale-105 active:scale-95 flex items-center justify-center shadow-[0_4px_14px_-6px_rgba(6,78,59,0.22)] cursor-pointer shrink-0 transition-all duration-150 motion-reduce:transform-none"
          >
            <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            data-testid="xona-floating-btn"
            aria-label={
              isReplySessionBn ? `${XONA_ASSISTANT_NAME_BN} সহায়ক খুলুন` : `Open ${XONA_ASSISTANT_NAME_BN}`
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
                {isReplySessionBn ? 'কথা বলুন' : 'Assistant'}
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
            isReplySessionBn ? `${XONA_ASSISTANT_NAME_BN} সহায়ক` : `${XONA_ASSISTANT_NAME_BN} Assistant`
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

          <div
            data-testid="xona-chat-panel"
            className="relative z-10 w-full max-w-none md:w-[480px] lg:w-[440px] xl:w-[456px] max-h-[88dvh] md:h-[min(700px,calc(100dvh-40px))] rounded-t-[24px] md:rounded-[24px] bg-[#FFFBF2] dark:bg-slate-900 border-t border-x md:border border-[#D1FAE5] dark:border-slate-700/80 shadow-[0_24px_60px_-16px_rgba(6,78,59,0.38)] flex flex-col overflow-hidden md:pointer-events-auto transition-[max-height] duration-150 ease-out"
            style={
              visualViewportHeight
                ? { maxHeight: `${visualViewportHeight}px` }
                : undefined
            }
          >
            {/* Mobile grab handle */}
            <div className="pt-2.5 pb-1 flex justify-center md:hidden bg-white dark:bg-slate-900 shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Sheet Header: Avatar + জোনা + Online dot + 48px Call Icon Button */}
            <div className="px-3.5 py-3 bg-white dark:bg-slate-900 border-b border-[#D1FAE5]/90 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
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
                      · {isReplySessionBn ? 'অনলাইন' : 'Online'}
                    </span>
                  </div>
                  <p className="text-[12px] text-slate-600 dark:text-slate-400 truncate">
                    {isReplySessionBn ? currentGuide.labelBn : currentGuide.labelEn}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="xona-autospeak-toggle"
                  aria-pressed={autoSpeak}
                  aria-label={
                    speakingMsgId
                      ? isReplySessionBn
                        ? 'ভয়েস থামান'
                        : 'Stop voice'
                      : isReplySessionBn
                      ? 'ভয়েস উত্তর চালু/বন্ধ'
                      : 'Toggle voice reply'
                  }
                  title={
                    speakingMsgId
                      ? isReplySessionBn
                        ? 'ভয়েস থামান'
                        : 'Stop voice'
                      : autoSpeak
                      ? isReplySessionBn
                        ? 'ভয়েস চালু'
                        : 'Voice ON'
                      : isReplySessionBn
                      ? 'ভয়েস বন্ধ'
                      : 'Voice OFF'
                  }
                  onClick={() => {
                    if (speakingMsgId) {
                      stopSpeaking();
                      if (callModeRef.current && !pendingProposalRef.current) {
                        setCallPhase('idle');
                      }
                      return;
                    }
                    unlockXonaAudioForGesture();
                    const nextEnabled = !autoSpeak;
                    autoSpeakRef.current = nextEnabled;
                    if (!callModeRef.current) {
                      chatAutoSpeakRef.current = nextEnabled;
                    }
                    setAutoSpeak(nextEnabled);
                    if (!callModeRef.current && userMemoryRef.current.preferences.soundOn !== nextEnabled) {
                      persistMemory({
                        ...userMemoryRef.current,
                        preferences: {
                          ...userMemoryRef.current.preferences,
                          soundOn: nextEnabled,
                        },
                        updatedAt: new Date().toISOString(),
                      });
                    }
                    if (nextEnabled) {
                      const latestReply = [...messagesRef.current]
                        .reverse()
                        .find((m) => m.role === 'assistant' && m.text.trim().length > 0);
                      if (latestReply) {
                        const langToSpeak = latestReply.replyLang || 'bn';
                        evictXonaTtsCacheEntry(latestReply.text, langToSpeak);
                        speakText(latestReply.id, latestReply.text, langToSpeak, () => {
                          if (callModeRef.current && !pendingProposalRef.current) {
                            maybeResumeCallListen();
                          }
                        });
                      }
                    } else {
                      stopSpeaking();
                    }
                  }}
                  className={`relative w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center cursor-pointer shadow-[0_4px_14px_-6px_rgba(6,78,59,0.22)] transition-all duration-150 hover:scale-105 active:scale-95 motion-reduce:transform-none ${
                    speakingMsgId
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/75 border-emerald-400/90 dark:border-emerald-500/80 text-[#047857] dark:text-emerald-300'
                      : autoSpeak
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/70 border-emerald-400/80 dark:border-emerald-500/70 text-[#047857] dark:text-emerald-300 hover:bg-emerald-100/90 dark:hover:bg-emerald-900/70'
                      : 'bg-white/70 dark:bg-slate-800/65 border-slate-200/90 dark:border-slate-700/75 text-slate-400 dark:text-slate-500 hover:bg-slate-100/80 dark:hover:bg-slate-700/70'
                  }`}
                >
                  {speakingMsgId && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-emerald-500 absolute top-1.5 right-1.5 animate-pulse motion-reduce:animate-none"
                    />
                  )}
                  {autoSpeak || speakingMsgId ? (
                    <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  ) : (
                    <VolumeX className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="xona-clear-history-btn"
                  aria-label={isReplySessionBn ? 'ইতিহাস মুছুন' : 'Clear history'}
                  title={isReplySessionBn ? 'ইতিহাস মুছুন' : 'Clear history'}
                  onClick={() => setConfirmClearOpen(true)}
                  className="w-10 h-10 rounded-full bg-white/85 dark:bg-slate-800/80 backdrop-blur-md border border-emerald-200/80 dark:border-slate-700/80 text-[#064E3B] dark:text-emerald-200 hover:bg-rose-50/90 hover:border-rose-200 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:border-rose-800/70 dark:hover:text-rose-300 flex items-center justify-center cursor-pointer shadow-[0_4px_14px_-6px_rgba(6,78,59,0.22)] transition-all duration-150 hover:scale-105 active:scale-95 motion-reduce:transform-none"
                >
                  <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
                </button>
                <div className="relative flex items-center justify-center shrink-0">
                  <span
                    aria-hidden="true"
                    data-testid="xona-call-pulse-ring"
                    className={`pointer-events-none absolute -inset-0.5 rounded-full border-[2.5px] xona-call-pulse ${
                      viewMode === 'call'
                        ? 'bg-rose-400/20 border-rose-500/85 dark:border-rose-400/85'
                        : 'bg-emerald-400/20 border-emerald-500/85 dark:border-emerald-400/85'
                    }`}
                  />
                  <button
                    type="button"
                    data-testid="xona-call-toggle-btn"
                    aria-label={
                      viewMode === 'call'
                        ? isReplySessionBn
                          ? 'কল শেষ করুন'
                          : 'End call'
                        : isReplySessionBn
                        ? 'কল করুন'
                        : 'Voice call'
                    }
                    title={
                      viewMode === 'call'
                        ? isReplySessionBn
                          ? 'কল শেষ করুন'
                          : 'End call'
                        : isReplySessionBn
                        ? 'কল করুন'
                        : 'Voice call'
                    }
                    onClick={() => {
                      if (viewMode === 'call') {
                        handleExitCallMode();
                      } else {
                        handleEnterCallMode();
                      }
                    }}
                    className={`relative z-10 w-12 h-12 rounded-full text-white flex flex-col items-center justify-center shrink-0 cursor-pointer transition-all duration-150 hover:scale-[1.06] active:scale-[0.94] motion-reduce:transform-none ring-2 ring-white dark:ring-slate-900 ${
                      viewMode === 'call'
                        ? 'bg-gradient-to-br from-rose-700 via-rose-600 to-rose-500 shadow-[0_8px_20px_-6px_rgba(225,29,72,0.55)]'
                        : 'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] shadow-[0_8px_20px_-6px_rgba(5,150,105,0.58)]'
                    }`}
                  >
                    {viewMode === 'call' ? (
                      <>
                        <PhoneOff className="w-[18px] h-[18px] text-white" strokeWidth={1.9} />
                        <span
                          className="mt-0.5 flex items-center gap-[2px] h-2"
                          aria-hidden="true"
                          data-testid="xona-call-end-wave"
                        >
                          {[0, 120, 240].map((delay) => (
                            <span
                              key={delay}
                              className="w-[2.5px] h-2 rounded-full bg-white/95 xona-wave-bar"
                              style={{ animationDelay: `${delay}ms` }}
                            />
                          ))}
                        </span>
                      </>
                    ) : (
                      <Phone className="w-[19px] h-[19px] text-white" strokeWidth={1.9} />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="xona-close-btn"
                  aria-label={isReplySessionBn ? 'বন্ধ করুন' : 'Close'}
                  title={isReplySessionBn ? 'বন্ধ করুন' : 'Close'}
                  onClick={() => setIsOpen(false)}
                  className="group w-10 h-10 rounded-full bg-white/85 dark:bg-slate-800/80 backdrop-blur-md border border-emerald-200/80 dark:border-slate-700/80 text-[#064E3B] dark:text-emerald-200 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/60 hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer shadow-[0_4px_14px_-6px_rgba(6,78,59,0.22)] transition-all duration-150 motion-reduce:transform-none"
                >
                  <X className="w-[18px] h-[18px] transition-transform duration-200 group-hover:rotate-90 motion-reduce:transform-none" strokeWidth={1.9} />
                </button>
              </div>
            </div>

            {(autoSpeak ||
              viewMode === 'call' ||
              ttsDebugSnapshot.source !== 'none' ||
              ttsDebugStatus !== null) && (() => {
              const isOk = ttsDebugSnapshot.playResult === 'ok';
              const isDevice = ttsDebugSnapshot.source === 'device' || ttsDebugSnapshot.playResult.startsWith('device_fallback');
              const isErr =
                ttsDebugSnapshot.playResult.startsWith('blocked') ||
                ttsDebugSnapshot.playResult.startsWith('text_only') ||
                ttsDebugSnapshot.playResult.startsWith('synth_err') ||
                ttsDebugSnapshot.playResult.startsWith('error') ||
                (typeof ttsDebugSnapshot.httpStatus === 'number' && ttsDebugSnapshot.httpStatus >= 400);
              const toneClass = isOk
                ? 'bg-emerald-50/95 dark:bg-emerald-950/60 border-emerald-200/80 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : isDevice
                ? 'bg-amber-50/95 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                : isErr
                ? 'bg-rose-50/95 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-900 text-rose-900 dark:text-rose-200'
                : 'bg-slate-100/95 dark:bg-slate-900/95 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300';
              const dotClass = isOk
                ? 'bg-emerald-500'
                : isDevice
                ? 'bg-amber-500'
                : isErr
                ? 'bg-rose-500'
                : 'bg-slate-400';
              const httpLabel =
                ttsDebugSnapshot.httpStatus !== null ? String(ttsDebugSnapshot.httpStatus) : '-';
              const bytesLabel =
                ttsDebugSnapshot.audioBytes !== null ? `${ttsDebugSnapshot.audioBytes}B` : '-';
              const chunkLabel =
                ttsDebugSnapshot.chunkTotal && ttsDebugSnapshot.chunkTotal > 0
                  ? ` · chunk ${ttsDebugSnapshot.chunkIndex ?? 0}/${ttsDebugSnapshot.chunkTotal}`
                  : '';
              const syncLabel =
                ttsDebugSnapshot.syncDeltaMs !== null
                  ? ` · sync:${ttsDebugSnapshot.syncDeltaMs}ms`
                  : '';
              const reqMeta = ttsDebugSnapshot.requestUrl
                ? `POST ${ttsDebugSnapshot.requestUrl} keys=[${ttsDebugSnapshot.bodyKeys.join(',')}] len=${ttsDebugSnapshot.textLength ?? '-'}${syncLabel}`
                : '';
              return (
                <div
                  data-testid="xona-tts-debug-status"
                  title={reqMeta || undefined}
                  className={`px-3 py-1 border-b flex flex-col justify-center gap-0.5 text-[10px] font-mono shrink-0 overflow-hidden ${toneClass}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
                    <span className="truncate">
                      TTS {ttsDebugSnapshot.lang.toUpperCase()} · src:{ttsDebugSnapshot.source} · HTTP {httpLabel} · {bytesLabel}{chunkLabel} · play:{ttsDebugSnapshot.playResult}
                    </span>
                  </div>
                  {reqMeta && (
                    <span className="truncate opacity-75 text-[9.5px] pl-3">
                      {reqMeta}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Inline Clear History Confirmation */}
            {confirmClearOpen && (
              <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/45 border-b border-rose-200 dark:border-rose-900 flex items-center justify-between gap-2 text-[13px] shrink-0">
                <span className="font-semibold text-rose-900 dark:text-rose-200">
                  {isReplySessionBn ? 'সব চ্যাট ইতিহাস মুছে ফেলবেন?' : 'Clear all chat history?'}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-[12.5px] font-bold cursor-pointer"
                  >
                    {isReplySessionBn ? 'না' : 'No'}
                  </button>
                  <button
                    type="button"
                    data-testid="xona-confirm-clear-btn"
                    onClick={handleClearHistory}
                    className="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-[12.5px] font-bold cursor-pointer"
                  >
                    {isReplySessionBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
                  </button>
                </div>
              </div>
            )}

            {/* Compact Live Voice Call Banner (Chat stays ALWAYS visible & interactive below!) */}
            {viewMode === 'call' && (
              <div
                data-testid="xona-call-view"
                className="shrink-0 max-h-[36dvh] overflow-y-auto bg-gradient-to-b from-[#ECFDF5]/95 to-white dark:from-[#064E3B]/45 dark:to-slate-900 border-b border-[#A7F3D0]/80 dark:border-emerald-800/60 px-3.5 py-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative flex items-center justify-center w-12 h-12 shrink-0">
                      {isCallActiveWave && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full border-2 border-[#059669]/50 xona-pulse-ring"
                        />
                      )}
                      <div className="relative z-10 w-10 h-10 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] p-0.5 flex items-center justify-center shadow-sm">
                        <XonaAvatar size="sm" />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          data-testid="xona-call-state"
                          className="text-[14px] font-extrabold text-[#064E3B] dark:text-emerald-300 truncate"
                        >
                          {callPhaseLabel}
                        </p>
                        <div className="flex items-center gap-0.5 h-4 shrink-0" aria-hidden="true">
                          {[0.45, 0.9, 0.6, 1, 0.55].map((scale, i) => (
                            <span
                              key={i}
                              className={`w-1 rounded-full transition-opacity ${
                                isCallActiveWave
                                  ? 'h-4 bg-[#059669] dark:bg-emerald-400 xona-wave-bar opacity-100'
                                  : 'h-1.5 bg-slate-300 dark:bg-slate-600 opacity-65'
                              }`}
                              style={{
                                animationDelay: `${i * 95}ms`,
                                transform: isCallActiveWave ? undefined : `scaleY(${scale})`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                      <p
                        data-testid="xona-call-live-transcript"
                        className="text-[11.5px] text-slate-600 dark:text-slate-400 max-h-[72px] overflow-y-auto whitespace-pre-wrap break-words leading-snug"
                      >
                        {liveTranscript
                          ? liveTranscript
                          : lastCallReply?.text
                          ? lastCallReply.text.replace(/[#*>`|]/g, '').trim()
                          : isReplySessionBn
                          ? 'কথা বলুন — পুরো বাক্য শুনে উত্তর দেবো'
                          : 'Speak naturally — full chat stays live below'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSending || isStreaming ? (
                      <button
                        type="button"
                        data-testid="xona-call-stop-btn"
                        aria-label={isReplySessionBn ? 'উত্তর থামান' : 'Stop reply'}
                        onClick={stopStreaming}
                        className="w-11 h-11 rounded-full bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Square className="w-4 h-4 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="xona-call-mic-btn"
                        aria-label={
                          isListening
                            ? liveTranscript
                              ? isReplySessionBn
                                ? 'কথা শেষ করে পাঠান'
                                : 'Finish & send speech'
                              : isReplySessionBn
                              ? 'বিরতি'
                              : 'Pause'
                            : isReplySessionBn
                            ? 'আবার শুনুন'
                            : 'Listen'
                        }
                        onClick={() => {
                          unlockXonaAudioForGesture();
                          if (callModeRef.current) resetCallIdleTimerRef.current();
                          if (isListening) {
                            const flushed = callManualFlushRef.current?.() ?? false;
                            if (!flushed) {
                              stopListening(true);
                              setCallPhase(pendingProposal ? 'confirming' : 'idle');
                            }
                          } else if (callPhase === 'speaking' || speakingMsgId) {
                            callSilenceStreakRef.current = 0;
                            stopSpeaking();
                            startRecognition(true);
                          } else {
                            callSilenceStreakRef.current = 0;
                            startRecognition(true);
                          }
                        }}
                        className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                          isListening
                            ? liveTranscript
                              ? 'bg-[#059669] hover:bg-[#064E3B] text-white'
                              : 'bg-amber-500 text-white'
                            : 'bg-[#059669] hover:bg-[#064E3B] text-white'
                        }`}
                      >
                        {isListening ? (
                          liveTranscript ? (
                            <Send className="w-4 h-4" />
                          ) : (
                            <MicOff className="w-4 h-4" />
                          )
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="xona-call-end-btn"
                      aria-label={isReplySessionBn ? 'কল শেষ করুন' : 'End call'}
                      title={isReplySessionBn ? 'কল শেষ করুন' : 'End call'}
                      onClick={handleExitCallMode}
                      className="h-11 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[12.5px] flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <PhoneOff className="w-4 h-4 shrink-0" />
                      <span>{isReplySessionBn ? 'শেষ' : 'End'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Chips per current tab (always visible below header or Call Banner) */}
            <div className="px-3.5 py-2 bg-[#FFFBF2] dark:bg-slate-900 border-b border-[#D1FAE5]/70 dark:border-slate-800 overflow-x-auto flex items-center gap-2 shrink-0">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  data-testid="xona-quick-chip"
                  onClick={() => {
                    unlockXonaAudioForGesture();
                    if (chip.includes('এই tab-এ') || chip.toLowerCase().includes('this tab')) {
                      stopStreaming();
                      const guideLang = detectXonaReplyLanguage(chip, 'bn');
                      const guideText = formatXonaGuideReply(currentGuide, guideLang);
                      lastTopicTabRef.current = currentGuide.id;
                      const u: XonaChatMessage = {
                        id: `usr_${Date.now()}`,
                        role: 'user',
                        text: chip,
                        timestamp: new Date().toISOString(),
                        tabId: currentGuide.id,
                      };
                      messagesRef.current = [...messagesRef.current, u];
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
                        fromCall: callModeRef.current,
                      });
                      return;
                    }
                    void askXona(chip, 'chat', { fromCall: callModeRef.current });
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
                  className="flex-1 min-h-[180px] overflow-y-auto overflow-x-hidden px-3.5 sm:px-4 py-3.5 space-y-3"
                >
                  {messages.map((msg) => {
                    const isAssistant = msg.role === 'assistant';
                    const msgLang = msg.replyLang || detectXonaReplyLanguage(msg.text, sessionReplyLang);
                    const timeStr = formatMessageTime(msg.timestamp, msgLang === 'bn');
                    const isFullWidthCard = Boolean(
                      isAssistant &&
                        (msg.savedCard ||
                          (msg.contactCards && msg.contactCards.length > 0) ||
                          (msg.richBlocks && msg.richBlocks.length > 0) ||
                          msg.showChatDemo)
                    );
                    return (
                      <div
                        key={msg.id}
                        className={`flex gap-2 ${
                          isFullWidthCard
                            ? 'flex-col items-stretch'
                            : isAssistant
                            ? 'items-end justify-start'
                            : 'items-end justify-end'
                        }`}
                      >
                        {isAssistant && !isFullWidthCard && (
                          <span className="mb-1 shrink-0 hidden sm:inline-flex">
                            <XonaAvatar size="sm" />
                          </span>
                        )}
                        <div
                          className={`min-w-0 ${
                            isFullWidthCard ? 'w-full' : 'max-w-[85%]'
                          } rounded-[20px] px-4 py-3 text-[15px] leading-[1.62] overflow-hidden break-words ${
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
                                  viewLabel={
                                    msg.navTarget
                                      ? msgLang === 'bn'
                                        ? msg.navTarget.ctaLabelBn || 'হিসাবে দেখুন'
                                        : msg.navTarget.ctaLabelEn || 'View in Ledger'
                                      : undefined
                                  }
                                  onViewEntry={
                                    msg.navTarget && onNavigate
                                      ? () => {
                                          setIsOpen(false);
                                          onNavigate(
                                            msg.navTarget!.tab,
                                            msg.navTarget!.sub,
                                            msg.navTarget!.dateISO,
                                            msg.navTarget!.subTabHint,
                                            msg.navTarget!.highlightRecordId
                                          );
                                        }
                                      : undefined
                                  }
                                />
                                <p className="text-[13.5px] leading-[1.55] text-slate-700 dark:text-slate-200 px-0.5">
                                  {msg.text}
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                <XonaRichMessage
                                  text={msg.text}
                                  lang={msgLang}
                                  richBlocks={msg.richBlocks}
                                  isStreaming={msg.isStreaming}
                                />
                                {msg.contactCards && msg.contactCards.length > 0 && (
                                  <div
                                    data-testid="xona-contact-cards-list"
                                    className="space-y-2"
                                  >
                                    {msg.contactCards.map((c) => (
                                      <XonaContactCard
                                        key={c.id || `${c.fullName}_${c.phone}`}
                                        contact={c}
                                        lang={msgLang}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            )
                          ) : (
                            <div className="select-text">{msg.text}</div>
                          )}

                          {isAssistant && (timeStr || (!msg.savedCard && msg.navTarget && onNavigate)) && (
                            <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-2 flex-wrap">
                              {timeStr ? (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  {timeStr}
                                </span>
                              ) : (
                                <span />
                              )}

                              {!msg.savedCard && msg.navTarget && onNavigate && (
                                <button
                                  type="button"
                                  data-testid="xona-msg-nav-btn"
                                  onClick={() => {
                                    setIsOpen(false);
                                    onNavigate(
                                      msg.navTarget!.tab,
                                      msg.navTarget!.sub,
                                      msg.navTarget!.dateISO,
                                      msg.navTarget!.subTabHint,
                                      msg.navTarget!.highlightRecordId
                                    );
                                  }}
                                  className="min-h-[32px] text-[12.5px] font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <span>
                                    {msgLang === 'bn'
                                      ? msg.navTarget.ctaLabelBn || `${msg.navTarget.labelBn} খুলুন`
                                      : msg.navTarget.ctaLabelEn || `Open ${msg.navTarget.labelEn}`}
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
                                  onClick={() => {
                                    unlockXonaAudioForGesture();
                                    void askXona(qr, 'chat', { fromCall: callModeRef.current });
                                  }}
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
                      snapshot={buildDataSnapshot()}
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

                {/* Voice Error Notice (mic permission / unsupported browser only — never shown for TTS fallback) */}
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
                    unlockXonaAudioForGesture();
                    const textNow = inputTextRef.current || inputText;
                    if (textNow.trim()) {
                      void askXona(textNow, 'chat', { fromCall: callModeRef.current });
                    }
                  }}
                  className="px-3 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white dark:bg-slate-900 border-t border-[#D1FAE5] dark:border-slate-800 flex items-center gap-2 shrink-0"
                >
                  <button
                    type="button"
                    data-testid="xona-mic-btn"
                    aria-label={
                      isListening
                        ? isReplySessionBn
                          ? 'শোনা বন্ধ করুন'
                          : 'Stop listening'
                        : isReplySessionBn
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
                    enterKeyHint="send"
                    autoComplete="off"
                    placeholder={
                      isListening
                        ? isReplySessionBn
                          ? 'শুনছি… বলুন'
                          : 'Listening…'
                        : isReplySessionBn
                        ? 'লিখুন বা মাইক চাপুন…'
                        : 'Type or tap mic…'
                    }
                    value={inputText}
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isComposingRef.current = false;
                      const val = e.currentTarget.value;
                      inputTextRef.current = val;
                      setInputText(val);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      inputTextRef.current = val;
                      setInputText(val);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !isComposingRef.current) {
                        e.preventDefault();
                        unlockXonaAudioForGesture();
                        const textNow = (inputTextRef.current || e.currentTarget.value || '').trim();
                        if (textNow) {
                          void askXona(textNow, 'chat', { fromCall: callModeRef.current });
                        }
                      }
                    }}
                    className="flex-1 min-w-0 h-12 px-4 rounded-full border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />

                  {(isSending || isStreaming) && (
                    <button
                      type="button"
                      data-testid="xona-stop-btn"
                      onClick={stopStreaming}
                      aria-label={isReplySessionBn ? 'থামান' : 'Stop'}
                      title={isReplySessionBn ? 'উত্তর থামান' : 'Stop response'}
                      className={`h-12 ${
                        inputText.trim() ? 'w-12 px-0' : 'px-3.5 gap-1.5'
                      } rounded-full bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[13px] font-bold flex items-center justify-center shrink-0 cursor-pointer whitespace-nowrap`}
                    >
                      <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                      {!inputText.trim() && <span>{isReplySessionBn ? 'থামান' : 'Stop'}</span>}
                    </button>
                  )}

                  {(inputText.trim().length > 0 || !(isSending || isStreaming)) && (
                    <button
                      type="submit"
                      data-testid="xona-send-btn"
                      disabled={!inputText.trim()}
                      aria-label={isReplySessionBn ? 'পাঠান' : 'Send'}
                      className="w-12 h-12 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] hover:from-[#064E3B] hover:to-[#047857] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-opacity"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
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
