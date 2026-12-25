import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  HelpCircle,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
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
import { addHoursToTime, roundCurrency } from '../utils/calculations';
import { loadSavedAlarms, persistAlarms } from './AlarmView';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DAILY_LIMIT_REPLY_BN,
  XONA_DAILY_LIMIT_REPLY_EN,
  XONA_DAILY_WORKER_LIMIT,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_VOICE_OPTIONS,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_WORKER_DOWN_REPLY_EN,
  answerXonaFromInAppGuide,
  detectXonaReplyLanguage,
  formatXonaGuideReply,
  isXonaGuideQuestion,
  isXonaNavStubReply,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  resolveActiveXonaGuide,
  resolveGuideNavTarget,
  type XonaPublicConfig,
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
import { XonaActionCard, XonaUndoToast } from './XonaActionCard';
import { fetchXonaPublicClient } from '../utils/integrationsFirestoreClient';
import { classifyXonaActionCategory, getDhakaDateAndMonth } from '../utils/xonaAnalytics';
import { logXonaUsageEventClient } from '../utils/xonaAnalyticsClient';
import { auth } from '../firebase';

const XONA_GUIDE_CACHE_KEY = 'shromik_sathi_xona_guide_cache_v3';
const XONA_MAX_CACHE_ENTRIES = 60;

function normalizeCacheQuestion(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 180);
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
  const [isHidden, setIsHidden] = useState(false);
  const [messages, setMessages] = useState<XonaChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isExecutingAction, setIsExecutingAction] = useState(false);
  const [pendingProposal, setPendingProposal] = useState<XonaActionProposal | null>(null);
  const [pendingClarification, setPendingClarification] = useState<XonaClarificationPrompt | null>(
    null
  );
  const [pendingUndo, setPendingUndo] = useState<XonaPendingUndo | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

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
  const pendingProposalInputRef = useRef<'voice' | 'chat'>('chat');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const currentGuide = useMemo(
    () => resolveActiveXonaGuide(activeTab, moreSubView),
    [activeTab, moreSubView]
  );

  // Load public non-secret config from Firestore publicIntegrations/xona or Express (Admin OFF => button completely gone!)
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
    return () => window.removeEventListener('shromik-xona-config-updated', onConfigUpdated);
  }, [fetchPublicConfig]);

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
      setIsHidden(sessionStorage.getItem(hiddenStorageKey) === 'true');
    } catch {
      setIsHidden(false);
    }
    try {
      const rawPos = localStorage.getItem(posStorageKey);
      if (rawPos) {
        const parsed = JSON.parse(rawPos);
        if (typeof parsed?.right === 'number' && typeof parsed?.bottom === 'number') {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 375;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
          const minBottom = vw < 640 ? 136 : 20;
          const clampedRight = Math.max(12, Math.min(Math.max(12, vw - 140), parsed.right));
          const clampedBottom = Math.max(minBottom, Math.min(Math.max(minBottom, vh - 88), parsed.bottom));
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
  }, [historyStorageKey, hiddenStorageKey, posStorageKey]);

  // Continuously keep floating button inside safe bounds on viewport resize (2560px -> 320px)
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const minBottom = vw < 640 ? 136 : 20;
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

  // Persist per-user history cleanly
  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(messages.slice(-60)));
    } catch {
      // ignore quota error
    }
  }, [messages, historyStorageKey]);

  // Scroll to newest message or confirmation card
  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, pendingProposal, isOpen]);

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

  // Stop speech & mic cleanly on unmount or close
  useEffect(() => {
    if (!isOpen) {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      setSpeakingMsgId(null);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }
  }, [isOpen]);

  const stopSpeaking = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setSpeakingMsgId(null);
  }, []);

  const speakText = useCallback(
    (msgId: string, text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceError(
          isBn
            ? 'এই ব্রাউজারে ভয়েস পড়া সমর্থিত নয়, তবে লেখাটি নিচে দেখা যাচ্ছে।'
            : 'Voice playback is not supported in this browser; text is always shown.'
        );
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const profile =
          XONA_VOICE_OPTIONS.find((v) => v.id === publicConfig.voiceProfile) ||
          XONA_VOICE_OPTIONS[0];
        // Enforce pronunciation: জোনা (never সোনা)
        const spoken = normalizeTextForXonaTts(text);
        const utter = new SpeechSynthesisUtterance(spoken);
        const voice = pickXonaFemaleVoice(
          window.speechSynthesis.getVoices(),
          publicConfig.voiceProfile
        );
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || profile.langPref;
        utter.rate = profile.rate;
        utter.pitch = profile.pitch;
        utter.onstart = () => setSpeakingMsgId(msgId);
        utter.onend = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        utter.onerror = () => setSpeakingMsgId(null);
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingMsgId(null);
      }
    },
    [isBn, publicConfig.voiceProfile]
  );

  // When sheet opens, show a concise context-aware intro for the current tab if last message isn't from this tab
  const handleOpenSheet = () => {
    setVoiceError('');
    setConfirmClearOpen(false);
    setIsOpen(true);
    setMessages((prev) => {
      const alreadyGreetedHere =
        prev.length > 0 &&
        prev[prev.length - 1].role === 'assistant' &&
        prev[prev.length - 1].tabId === currentGuide.id;
      if (alreadyGreetedHere) return prev;
      const introText = isBn
        ? `আসসালামু আলাইকুম! আমি ${XONA_ASSISTANT_NAME_BN}। আপনি এখন "${currentGuide.labelBn}" ট্যাবে আছেন। নিচের বাটনে ট্যাপ করুন অথবা লিখে/বলে জিজ্ঞেস করুন।`
        : `Hello! I am ${XONA_ASSISTANT_NAME_BN}. You are currently on "${currentGuide.labelEn}". Tap a quick chip below or ask by typing or voice.`;
      return [
        ...prev,
        {
          id: `xona_intro_${Date.now()}`,
          role: 'assistant',
          text: introText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
        },
      ];
    });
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
                notes: proposal.notes || `${hrs}h overtime`,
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
              ? `[অন্যান্য আয়: ${proposal.incomeSource || 'অন্যান্য'}] ${proposal.notes || ''}`.trim()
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

        const savedSummary = formatSavedSummary(proposal, lang);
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
        setPendingClarification(null);

        const doneMsg: XonaChatMessage = {
          id: `xona_done_${Date.now()}`,
          role: 'assistant',
          text: isBn ? `সম্পন্ন: ${savedSummary}।` : `Done: ${savedSummary}.`,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
        };
        setMessages((prev) => [...prev, doneMsg]);
        if (autoSpeak) speakText(doneMsg.id, doneMsg.text);

        setPendingUndo({
          id: `undo_${Date.now()}`,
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
          text: isBn
            ? 'দুঃখিত, এই মুহূর্তে সেভ করা যায়নি। আবার চেষ্টা করুন।'
            : 'Sorry, could not save right now. Please try again.',
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsExecutingAction(false);
      }
    },
    [autoSpeak, currentGuide.id, data, isBn, isExecutingAction, lang, speakText]
  );

  const handleCancelProposal = useCallback(() => {
    setPendingProposal(null);
    const cancelMsg: XonaChatMessage = {
      id: `xona_cancel_${Date.now()}`,
      role: 'assistant',
      text: isBn
        ? 'ঠিক আছে, বাতিল করা হয়েছে — কিছুই সেভ হয়নি।'
        : 'Okay, cancelled — nothing was saved.',
      timestamp: new Date().toISOString(),
      tabId: currentGuide.id,
    };
    setMessages((prev) => [...prev, cancelMsg]);
  }, [currentGuide.id, isBn]);

  const handleRunUndo = useCallback(async () => {
    if (!pendingUndo) return;
    const undoObj = pendingUndo;
    setPendingUndo(null);
    try {
      await undoObj.runUndo();
      const undoMsg: XonaChatMessage = {
        id: `xona_undo_${Date.now()}`,
        role: 'assistant',
        text: isBn
          ? `আগের অবস্থায় ফেরানো হয়েছে (${undoObj.message})।`
          : `Undone (${undoObj.message}).`,
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
      };
      setMessages((prev) => [...prev, undoMsg]);
    } catch {
      setVoiceError(isBn ? 'Undo করা যায়নি।' : 'Could not undo.');
    }
  }, [currentGuide.id, isBn, pendingUndo]);

  const askXona = useCallback(
    async (rawQuestion: string, inputType: 'voice' | 'chat' = 'chat') => {
      const question = rawQuestion.trim();
      if (!question || isSending) return;
      setVoiceError('');
      setInputText('');

      const userMsg: XonaChatMessage = {
        id: `usr_${Date.now()}`,
        role: 'user',
        text: question,
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
      };
      setMessages((prev) => [...prev, userMsg]);

      // Match reply language to the user's question (Bangla question -> Bangla reply!)
      const replyLang = detectXonaReplyLanguage(question, lang);
      const isReplyBn = replyLang === 'bn';

      // RULE 1 (HIGHEST PRIORITY): GUIDE / HOW-TO questions ALWAYS return built-in guide answers (cached).
      // NEVER treat as entry, NEVER auto-navigate, and clear any stale pending confirm/clarify state.
      const isGuideIntent = isXonaGuideQuestion(question);
      if (isGuideIntent) {
        setPendingClarification(null);
        setPendingProposal(null);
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
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          const cachedMsg: XonaChatMessage = {
            id: `xona_cache_${Date.now()}`,
            role: 'assistant',
            text: cachedGuide,
            timestamp: new Date().toISOString(),
            tabId: currentGuide.id,
            replyLang,
            navTarget: guideNavTarget,
          };
          setMessages((prev) => [...prev, cachedMsg]);
          if (autoSpeak) speakText(cachedMsg.id, cachedMsg.text);
          return;
        }

        if (!guideAns.isUnknown) {
          writeXonaGuideCache(guideCacheKey, guideAns.reply);
          void logXonaUsageEventClient({
            inputType,
            actionCategory: 'guide',
            activeTab: currentGuide.id,
            result: 'success',
            isDemoMode: data.isDemoMode,
          });
          const guideMsg: XonaChatMessage = {
            id: `xona_guide_${Date.now()}`,
            role: 'assistant',
            text: guideAns.reply,
            timestamp: new Date().toISOString(),
            tabId: currentGuide.id,
            replyLang,
            navTarget: guideNavTarget,
          };
          setMessages((prev) => [...prev, guideMsg]);
          if (autoSpeak) speakText(guideMsg.id, guideMsg.text);
          return;
        }
        // If no built-in/cached guide matches, fall through to Worker below.
      }

      // 2. Run deterministic entry, explicit navigation, report/data query & safety parser
      const snapshot = buildDataSnapshot();
      const parsed = isGuideIntent
        ? ({ type: 'none' } as const)
        : parseXonaIntent(question, snapshot, pendingClarification);

      if (parsed.type === 'navigate') {
        setPendingClarification(null);
        setPendingProposal(null);
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'navigation',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const replyText = isReplyBn ? parsed.replyBn : parsed.replyEn;
        const navMsg: XonaChatMessage = {
          id: `xona_nav_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          navTarget: parsed.target,
        };
        setMessages((prev) => [...prev, navMsg]);
        if (autoSpeak) speakText(navMsg.id, navMsg.text);
        if (onNavigate) {
          onNavigate(
            parsed.target.tab,
            parsed.target.sub,
            parsed.target.dateISO,
            parsed.target.subTabHint
          );
        }
        return;
      }

      if (parsed.type === 'protected_guide') {
        setPendingClarification(null);
        setPendingProposal(null);
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'guide',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const replyText = isReplyBn ? parsed.replyBn : parsed.replyEn;
        const msg: XonaChatMessage = {
          id: `xona_prot_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          navTarget: parsed.navigate,
        };
        setMessages((prev) => [...prev, msg]);
        if (autoSpeak) speakText(msg.id, msg.text);
        return;
      }

      if (parsed.type === 'query') {
        setPendingClarification(null);
        setPendingProposal(null);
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
        const msg: XonaChatMessage = {
          id: `xona_qry_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          navTarget: parsed.navigate,
        };
        setMessages((prev) => [...prev, msg]);
        if (autoSpeak) speakText(msg.id, msg.text);
        return;
      }

      if (parsed.type === 'clarify') {
        setPendingClarification(parsed.clarification);
        setPendingProposal(null);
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
        const msg: XonaChatMessage = {
          id: `xona_clar_${Date.now()}`,
          role: 'assistant',
          text: qText,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          quickReplies: qReplies,
        };
        setMessages((prev) => [...prev, msg]);
        if (autoSpeak) speakText(msg.id, msg.text);
        return;
      }

      if (parsed.type === 'action') {
        setPendingClarification(null);
        pendingProposalInputRef.current = inputType;
        setPendingProposal(parsed.proposal);
        // Never save here — wait strictly for user confirm tap! (Action event logs upon confirm/fail)
        if (autoSpeak) {
          speakText(
            parsed.proposal.id,
            isReplyBn
              ? 'নিচে নিশ্চিত করার কার্ড দেখানো হলো। যাচাই করে হ্যাঁ বা না চাপুন।'
              : 'Please review the confirmation card below before saving.'
          );
        }
        return;
      }

      // 2. Prepare grounded in-app guide (used as optional nav target + reliable fallback if Worker is down)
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

      // 3. Check cached FULL guide answers (repeat questions never hit worker; nav stubs are ignored)
      const cacheKey = `${replyLang}::${currentGuide.id}::${normalizeCacheQuestion(question)}`;
      const cachedReply = readXonaGuideCache(cacheKey);
      if (cachedReply) {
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
        const cachedMsg: XonaChatMessage = {
          id: `xona_cache_${Date.now()}`,
          role: 'assistant',
          text: cachedReply,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          navTarget: optionalNavTarget,
        };
        setMessages((prev) => [...prev, cachedMsg]);
        if (autoSpeak) speakText(cachedMsg.id, cachedMsg.text);
        return;
      }

      // 3b. If built-in help content answers this tab/FAQ cleanly, serve & cache it immediately (Worker only when no built-in/cached guide exists)
      if (!localGuide.isUnknown) {
        writeXonaGuideCache(cacheKey, localGuide.reply);
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'guide',
          activeTab: currentGuide.id,
          result: 'success',
          isDemoMode: data.isDemoMode,
        });
        const guideMsg: XonaChatMessage = {
          id: `xona_guide_${Date.now()}`,
          role: 'assistant',
          text: localGuide.reply,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
          navTarget: optionalNavTarget,
        };
        setMessages((prev) => [...prev, guideMsg]);
        if (autoSpeak) speakText(guideMsg.id, guideMsg.text);
        return;
      }

      // 4. Enforce per-user daily Worker call limit (still answer known tab guides cleanly!)
      if (readDailyWorkerCount(userId) >= XONA_DAILY_WORKER_LIMIT) {
        if (!localGuide.isUnknown) {
          const guideMsg: XonaChatMessage = {
            id: `xona_guide_${Date.now()}`,
            role: 'assistant',
            text: localGuide.reply,
            timestamp: new Date().toISOString(),
            tabId: currentGuide.id,
            replyLang,
            navTarget: optionalNavTarget,
          };
          setMessages((prev) => [...prev, guideMsg]);
          if (autoSpeak) speakText(guideMsg.id, guideMsg.text);
          return;
        }
        void logXonaUsageEventClient({
          inputType,
          actionCategory: 'unknown',
          activeTab: currentGuide.id,
          result: 'failed',
          isDemoMode: data.isDemoMode,
        });
        const limitMsg: XonaChatMessage = {
          id: `xona_limit_${Date.now()}`,
          role: 'assistant',
          text: isReplyBn ? XONA_DAILY_LIMIT_REPLY_BN : XONA_DAILY_LIMIT_REPLY_EN,
          timestamp: new Date().toISOString(),
          tabId: currentGuide.id,
          replyLang,
        };
        setMessages((prev) => [...prev, limitMsg]);
        if (autoSpeak) speakText(limitMsg.id, limitMsg.text);
        return;
      }

      // 5. Ask Cloudflare Worker FIRST for full explanation (cache full reply; never auto-navigate or accept nav stubs).
      //    If Worker fails/502/times out, fall back to the rich grounded step-by-step in-app guide (or honest helpline if unknown).
      setIsSending(true);
      let replyText = '';
      let isUnknown = false;
      let outcome: 'success' | 'failed' | 'unknown' = 'failed';
      const eventId = `xev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const targetWorkerUrl =
        publicConfig.workerUrl && isSafeHttpsGatewayUrl(publicConfig.workerUrl)
          ? publicConfig.workerUrl.replace(/\/+$/, '')
          : XONA_DEFAULT_WORKER_URL;

      try {
        let workerAnswered = false;
        try {
          const token = await auth.currentUser?.getIdToken().catch(() => null);
          const headers: Record<string, string> = token
            ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
            : { 'Content-Type': 'application/json' };
          const resp = await fetch('/api/xona/chat', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              question,
              message: question,
              activeTab,
              moreSubView,
              lang: replyLang,
              inputType,
              eventId,
              skipLocalGuide: true,
            }),
          });
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/json')) {
            const resData = await resp.json().catch(() => ({}));
            const candidate =
              typeof resData.reply === 'string' ? resData.reply.trim() : '';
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
            }
          }
        } catch {
          // Proxy unreachable — fall through to direct Worker fetch
        }

        if (!workerAnswered) {
          try {
            const workerResp = await fetch(`${targetWorkerUrl}/xona/chat`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({ message: question.slice(0, 600) }),
            });
            if (workerResp.ok) {
              const wData = (await workerResp.json().catch(() => ({}))) as { reply?: string };
              const candidate = typeof wData.reply === 'string' ? wData.reply.trim() : '';
              if (candidate && !isXonaNavStubReply(candidate)) {
                workerAnswered = true;
                replyText = candidate;
                isUnknown = false;
                outcome = 'success';
                incrementDailyWorkerCount(userId);
                writeXonaGuideCache(cacheKey, replyText);
              }
            }
          } catch {
            // Worker unavailable — fall through to grounded guide or honest fallback below
          }
        }

        if (!workerAnswered) {
          if (!localGuide.isUnknown) {
            replyText = localGuide.reply;
            isUnknown = false;
            outcome = 'success';
            writeXonaGuideCache(cacheKey, replyText);
          } else {
            replyText = isReplyBn ? XONA_WORKER_DOWN_REPLY_BN : XONA_WORKER_DOWN_REPLY_EN;
            isUnknown = true;
            outcome = 'failed';
          }
        }
      } catch {
        if (!localGuide.isUnknown) {
          replyText = localGuide.reply;
          isUnknown = false;
          outcome = 'success';
        } else {
          replyText = isReplyBn ? XONA_WORKER_DOWN_REPLY_BN : XONA_WORKER_DOWN_REPLY_EN;
          isUnknown = true;
          outcome = 'failed';
        }
      } finally {
        setIsSending(false);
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

      const assistantMsg: XonaChatMessage = {
        id: `xona_${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: new Date().toISOString(),
        tabId: currentGuide.id,
        replyLang,
        isUnknown,
        navTarget: optionalNavTarget,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (autoSpeak) {
        speakText(assistantMsg.id, assistantMsg.text);
      }
    },
    [
      activeTab,
      autoSpeak,
      buildDataSnapshot,
      currentGuide.id,
      data.isDemoMode,
      isBn,
      isSending,
      lang,
      moreSubView,
      onNavigate,
      pendingClarification,
      publicConfig.workerUrl,
      speakText,
      userId,
    ]
  );

  const handleToggleVoiceInput = () => {
    setVoiceError('');
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setVoiceError(
        isBn
          ? 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। নিচে লিখে প্রশ্ন করুন।'
          : 'Voice input is not supported in this browser. Please type your question.'
      );
      return;
    }

    try {
      stopSpeaking();
      const rec = new SpeechRec();
      rec.lang = isBn ? 'bn-BD' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => setIsListening(true);
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        if (transcript.trim()) {
          askXona(transcript.trim(), 'voice');
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        void logXonaUsageEventClient({
          inputType: 'voice',
          actionCategory: 'unknown',
          activeTab: currentGuide.id,
          result: 'failed',
          isDemoMode: data.isDemoMode,
        });
        setVoiceError(
          isBn
            ? 'মাইক্রোফোন শুনতে পারেনি। অনুমতি চেক করুন অথবা লিখে জিজ্ঞেস করুন।'
            : 'Could not hear audio. Check mic permission or type your question.'
        );
      };
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceError(
        isBn ? 'ভয়েস চালু করা যায়নি।' : 'Could not start voice recognition.'
      );
    }
  };

  const handleClearHistory = () => {
    stopSpeaking();
    setMessages([]);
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
    try {
      sessionStorage.setItem(hiddenStorageKey, 'true');
    } catch {
      // ignore
    }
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
    const minBottom = vw < 640 ? 148 : 20; // keep strictly above mobile bottom nav + quick "+"
    const nextRight = Math.max(12, Math.min(Math.max(12, vw - 140), dragRef.current.startRight + dx));
    const nextBottom = Math.max(minBottom, Math.min(Math.max(minBottom, vh - 88), dragRef.current.startBottom + dy));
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
      handleOpenSheet();
    }
  };

  // OFF in admin OR suppressed on admin/payment screens => button completely gone!
  if (!configLoaded || !publicConfig.enabled || suppressed) {
    return null;
  }

  // If user chose to hide Xona for this session, render nothing (won't block content)
  if (isHidden && !isOpen) {
    return null;
  }

  const quickChips = isBn ? currentGuide.quickChipsBn : currentGuide.quickChipsEn;

  return (
    <>
      {/* Draggable Floating Xona Button (positioned clear of mobile bottom nav & quick-add) */}
      {!isOpen && (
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
            className="w-7 h-7 rounded-full bg-white/95 dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-300 flex items-center justify-center shadow-sm cursor-pointer shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="xona-floating-btn"
            aria-label={isBn ? `${XONA_ASSISTANT_NAME_BN} গাইড খুলুন` : `Open ${XONA_ASSISTANT_NAME_BN} guide`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="min-h-[44px] sm:min-h-[46px] pl-2.5 pr-3.5 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-[0_8px_22px_-6px_rgba(6,78,59,0.55)] ring-2 ring-white dark:ring-slate-900 flex items-center gap-2 cursor-grab active:cursor-grabbing active:scale-[0.97] transition-transform shrink-0"
          >
            <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-100" />
            </span>
            <span className="text-[13.5px] font-extrabold leading-none tracking-tight whitespace-nowrap">
              {XONA_ASSISTANT_NAME_BN}
            </span>
          </button>
        </div>
      )}

      {/* Mobile-first Bottom Sheet */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? `${XONA_ASSISTANT_NAME_BN} সহায়ক` : `${XONA_ASSISTANT_NAME_BN} Assistant`}
          data-testid="xona-bottom-sheet"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-xs no-print"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => setIsOpen(false)}
          />

          <div className="relative z-10 w-full max-w-lg max-h-[84dvh] rounded-t-[26px] bg-[#FFFBF2] dark:bg-slate-900 border-t border-x border-[#D1FAE5] dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            {/* Sheet Header */}
            <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-[#D1FAE5] dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[16px] font-extrabold text-[#064E3B] dark:text-emerald-300 leading-tight truncate">
                    {XONA_ASSISTANT_NAME_BN} · {isBn ? 'অ্যাপ গাইড' : 'App Guide'}
                  </h2>
                  <p className="text-[12px] text-[#374151] dark:text-slate-400 truncate">
                    {isBn ? 'বর্তমান ট্যাব: ' : 'Current tab: '}
                    <strong>{isBn ? currentGuide.labelBn : currentGuide.labelEn}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="xona-autospeak-toggle"
                  aria-label={isBn ? 'ভয়েস উত্তর চালু/বন্ধ' : 'Toggle voice reply'}
                  title={autoSpeak ? (isBn ? 'ভয়েস উত্তর চালু' : 'Voice reply ON') : isBn ? 'ভয়েস উত্তর বন্ধ' : 'Voice reply OFF'}
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                    autoSpeak
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#A7F3D0] dark:border-emerald-800 text-[#059669] dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  data-testid="xona-clear-history-btn"
                  aria-label={isBn ? 'ইতিহাস মুছুন' : 'Clear history'}
                  onClick={() => setConfirmClearOpen(true)}
                  className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid="xona-close-btn"
                  aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                  onClick={() => setIsOpen(false)}
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Inline Clear History Confirm */}
            {confirmClearOpen && (
              <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 flex items-center justify-between gap-2 text-[13px] shrink-0">
                <span className="font-semibold text-rose-800 dark:text-rose-200">
                  {isBn ? 'সব চ্যাট ইতিহাস মুছে ফেলবেন?' : 'Clear all chat history?'}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {isBn ? 'না' : 'No'}
                  </button>
                  <button
                    type="button"
                    data-testid="xona-confirm-clear-btn"
                    onClick={handleClearHistory}
                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {isBn ? 'হ্যাঁ, মুছুন' : 'Clear'}
                  </button>
                </div>
              </div>
            )}

            {/* Quick Chips for the Current Tab */}
            <div className="px-3.5 py-2.5 bg-white/80 dark:bg-slate-900/80 border-b border-[#D1FAE5]/80 dark:border-slate-800 overflow-x-auto flex items-center gap-2 shrink-0">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  data-testid="xona-quick-chip"
                  onClick={() => {
                    if (chip.includes('এই tab-এ') || chip.toLowerCase().includes('this tab')) {
                      const guideText = formatXonaGuideReply(currentGuide, lang);
                      const u: XonaChatMessage = {
                        id: `usr_${Date.now()}`,
                        role: 'user',
                        text: chip,
                        timestamp: new Date().toISOString(),
                        tabId: currentGuide.id,
                      };
                      const a: XonaChatMessage = {
                        id: `xona_${Date.now() + 1}`,
                        role: 'assistant',
                        text: guideText,
                        timestamp: new Date().toISOString(),
                        tabId: currentGuide.id,
                      };
                      setMessages((prev) => [...prev, u, a]);
                      void logXonaUsageEventClient({
                        inputType: 'chat',
                        actionCategory: 'guide',
                        activeTab: currentGuide.id,
                        result: 'success',
                        isDemoMode: data.isDemoMode,
                      });
                      if (autoSpeak) speakText(a.id, a.text);
                      return;
                    }
                    askXona(chip, 'chat');
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 text-[12.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Chat Messages (text ALWAYS visible!) */}
            <div
              data-testid="xona-messages-list"
              className="flex-1 min-h-[180px] overflow-y-auto px-3.5 py-3 space-y-3"
            >
              {messages.map((msg) => {
                const isAssistant = msg.role === 'assistant';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isAssistant ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-[18px] px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-line break-words ${
                        isAssistant
                          ? 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                          : 'bg-[#059669] text-white rounded-tr-sm font-medium'
                      }`}
                    >
                      <div>{msg.text}</div>

                      {isAssistant && (
                        <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              speakingMsgId === msg.id
                                ? stopSpeaking()
                                : speakText(msg.id, msg.text)
                            }
                            className="text-[12px] font-bold text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {speakingMsgId === msg.id ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>{isBn ? 'থামান' : 'Stop'}</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{isBn ? 'শুনুন' : 'Listen'}</span>
                              </>
                            )}
                          </button>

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
                              className="text-[12px] font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>
                                {(msg.replyLang || lang) === 'bn'
                                  ? `${msg.navTarget.labelBn} খুলুন`
                                  : `Open ${msg.navTarget.labelEn}`}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {msg.isUnknown && onNavigateSupport && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                onNavigateSupport();
                              }}
                              className="text-[12px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                              <span>{isBn ? 'সাপোর্ট খুলুন' : 'Open Support'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {isAssistant && msg.quickReplies && msg.quickReplies.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.quickReplies.map((qr) => (
                            <button
                              key={qr}
                              type="button"
                              onClick={() => askXona(qr)}
                              className="min-h-[34px] px-2.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 text-[12px] font-bold cursor-pointer"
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
                  lang={lang}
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

              {isSending && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2 rounded-[18px] bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[13px] text-slate-500">
                    {isBn ? `${XONA_ASSISTANT_NAME_BN} লিখছে...` : `${XONA_ASSISTANT_NAME_BN} is replying...`}
                  </div>
                </div>
              )}
              <div ref={listEndRef} />
            </div>

            {/* Voice Error Notice */}
            {voiceError && (
              <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[12px] font-medium shrink-0">
                {voiceError}
              </div>
            )}

            {/* Input Bar (Voice Mic + Text Input + Send) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askXona(inputText);
              }}
              className="px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white dark:bg-slate-900 border-t border-[#D1FAE5] dark:border-slate-800 flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                data-testid="xona-mic-btn"
                aria-label={isListening ? (isBn ? 'শোনা বন্ধ করুন' : 'Stop listening') : isBn ? 'কণ্ঠে বলুন' : 'Voice input'}
                onClick={handleToggleVoiceInput}
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-300'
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
                      ? 'শুনছি, বলুন...'
                      : 'Listening...'
                    : isBn
                    ? 'যেমন: আজকে ২ ঘণ্টা ওভারটাইম / বাজার ৫০০'
                    : 'e.g. 2h overtime today / food 500'
                }
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-full border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[14px] text-slate-900 dark:text-white"
              />

              <button
                type="submit"
                data-testid="xona-send-btn"
                disabled={!inputText.trim() || isSending}
                aria-label={isBn ? 'পাঠান' : 'Send'}
                className="w-11 h-11 rounded-full bg-[#059669] hover:bg-[#064E3B] disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Undo Toast after Confirmed Save / Edit / Delete */}
      {pendingUndo && (
        <XonaUndoToast
          message={pendingUndo.message}
          lang={lang}
          secondsLeft={pendingUndo.secondsLeft}
          isSheetOpen={isOpen}
          onUndo={handleRunUndo}
          onDismiss={() => setPendingUndo(null)}
        />
      )}
    </>
  );
};
