import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Headphones,
  HelpCircle,
  Mail,
  Megaphone,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FeedbackCategory, Language, SupportFeedback } from '../types';
import { formatNumber } from '../utils/calculations';
import { formatDateWithWeekday } from '../utils/i18n';
import { toBengaliDigits } from '../utils/subscriptionLogic';
import {
  formatFeedbackDateISO,
  loadAdminStore,
  type PlatformAnnouncement,
} from '../utils/adminLogic';
import { filterVisibleUserAnnouncements } from '../utils/homeDashboardV2';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_FAQS,
  SUPPORT_QUICK_PROMPTS,
  getFeedbackCategoryLabel,
  getSupportStatusMeta,
} from '../utils/supportHelpers';
import {
  NOTICES_READ_EVENT,
  buildSubmissionKey,
  buildSupportConversationEntries,
  getReadNoticeIds,
  getUnreadPublishedNotices,
  isBrowserSpeechAvailable,
  isDuplicatePendingSubmission,
  markAllNoticesAsRead,
  markNoticeAsRead,
  resolveRealAdminSupportContacts,
} from '../utils/supportNoticeV2';

export type SupportNoticeSubTab = 'support' | 'notices';

interface SupportFeedbackViewProps {
  lang: Language;
  todayISO: string;
  userId?: string | null;
  initialSubTab?: SupportNoticeSubTab;
  onSubTabChange?: (tab: SupportNoticeSubTab) => void;
  feedbackList: SupportFeedback[];
  publishedAnnouncements?: PlatformAnnouncement[];
  isAdminUser: boolean;
  onSubmitFeedback: (category: FeedbackCategory, message: string) => Promise<void>;
  onReplyFeedback?: (id: string, message: string) => Promise<void>;
  onResolveFeedback: (id: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSuccessToast: (msg: string) => void;
}

export const SupportFeedbackView: React.FC<SupportFeedbackViewProps> = ({
  lang,
  todayISO,
  userId = null,
  initialSubTab = 'support',
  onSubTabChange,
  feedbackList,
  publishedAnnouncements = [],
  isAdminUser,
  onSubmitFeedback,
  onReplyFeedback,
  onResolveFeedback,
  onDeleteAccount,
  onSuccessToast,
}) => {
  const isBn = lang === 'bn';
  const fmtNum = (n: number | string) => (isBn ? toBengaliDigits(n) : String(n));

  const [subTab, setSubTab] = useState<SupportNoticeSubTab>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const switchSubTab = (tab: SupportNoticeSubTab) => {
    setSubTab(tab);
    onSubTabChange?.(tab);
  };

  // Notice read tracking synchronized with header bell badge
  const [readNoticeIds, setReadNoticeIds] = useState<string[]>(() => getReadNoticeIds(userId));
  useEffect(() => {
    setReadNoticeIds(getReadNoticeIds(userId));
  }, [userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setReadNoticeIds(getReadNoticeIds(userId));
    window.addEventListener(NOTICES_READ_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(NOTICES_READ_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId]);

  // Strict published/non-test filter for normal users (draft/test notices stay admin-only)
  const visibleNotices = useMemo(() => {
    const filtered = filterVisibleUserAnnouncements(publishedAnnouncements, isAdminUser);
    return [...filtered].sort((a, b) => {
      const bk = b.publishedAt || b.createdAt || '';
      const ak = a.publishedAt || a.createdAt || '';
      return bk.localeCompare(ak);
    });
  }, [publishedAnnouncements, isAdminUser]);

  const unreadNotices = useMemo(
    () => getUnreadPublishedNotices(publishedAnnouncements, readNoticeIds, isAdminUser),
    [publishedAnnouncements, readNoticeIds, isAdminUser]
  );

  const [selectedNotice, setSelectedNotice] = useState<PlatformAnnouncement | null>(null);

  const handleOpenNotice = (ann: PlatformAnnouncement) => {
    setSelectedNotice(ann);
    if (!readNoticeIds.includes(ann.id)) {
      setReadNoticeIds(markNoticeAsRead(userId, ann.id));
    }
  };

  const handleMarkAllRead = () => {
    if (unreadNotices.length === 0) return;
    setReadNoticeIds(
      markAllNoticesAsRead(
        userId,
        unreadNotices.map((n) => n.id)
      )
    );
  };

  // Admin store settings (real helpline/contact info only; placeholders hidden)
  const [adminStoreVersion, setAdminStoreVersion] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUpdated = () => setAdminStoreVersion((v) => v + 1);
    window.addEventListener('storage', onUpdated);
    window.addEventListener('shromik-sathi-admin-store-updated', onUpdated);
    return () => {
      window.removeEventListener('storage', onUpdated);
      window.removeEventListener('shromik-sathi-admin-store-updated', onUpdated);
    };
  }, []);

  const adminStore = useMemo(
    () => loadAdminStore(todayISO),
    [todayISO, adminStoreVersion]
  );

  const supportContacts = useMemo(
    () => resolveRealAdminSupportContacts(adminStore.config),
    [adminStore.config]
  );

  const adminTicketRepliesMap = useMemo(() => {
    const map = new Map<
      string,
      Array<{ id: string; authorName: string; authorRole?: string; message: string; createdAt: string }>
    >();
    for (const t of adminStore.tickets) {
      if (t.replies && t.replies.length > 0) {
        map.set(t.id, t.replies);
      }
    }
    return map;
  }, [adminStore.tickets]);

  // Collapsible FAQ + Real Web Speech Read-Aloud (hidden if unavailable)
  const [faqSectionOpen, setFaqSectionOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(SUPPORT_FAQS[0]?.id || null);
  const [speakingFaqId, setSpeakingFaqId] = useState<string | null>(null);
  const speechSupported = useMemo(() => isBrowserSpeechAvailable(), []);

  useEffect(() => {
    return () => {
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [speechSupported]);

  const handleToggleFaqSpeech = (faqId: string, text: string) => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
      if (speakingFaqId === faqId) {
        setSpeakingFaqId(null);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = isBn ? 'bn-BD' : 'en-US';
      utter.onend = () => setSpeakingFaqId(null);
      utter.onerror = () => setSpeakingFaqId(null);
      setSpeakingFaqId(faqId);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingFaqId(null);
    }
  };

  // Support Composer State (idempotent send + honest offline/failure state)
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('calculation_help');
  const [draftMessage, setDraftMessage] = useState('');
  const [newTopicMode, setNewTopicMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendOk, setSendOk] = useState<string | null>(null);
  const [showTopicPicker, setShowTopicPicker] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const inFlightRef = useRef(false);
  const lastSubmissionRef = useRef<{ key: string; atMs: number } | null>(null);
  const okTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (okTimerRef.current) window.clearTimeout(okTimerRef.current);
    };
  }, []);

  // Latest open ticket for seamless thread follow-up replies
  const latestOpenTicket = useMemo(() => {
    return (feedbackList || []).find((t) => {
      const meta = getSupportStatusMeta(t, (t.replies || []).length, lang);
      return !meta.isResolved;
    });
  }, [feedbackList, lang]);

  const conversationGroups = useMemo(
    () =>
      buildSupportConversationEntries(
        feedbackList,
        todayISO,
        lang,
        adminTicketRepliesMap
      ),
    [feedbackList, todayISO, lang, adminTicketRepliesMap]
  );

  const executeSend = async (rawText: string) => {
    const trimmed = rawText.trim().slice(0, 1000);
    if (!trimmed) return;

    // Double-tap / in-flight idempotency lock
    if (inFlightRef.current) return;
    if (
      isDuplicatePendingSubmission({
        lastSubmission: lastSubmissionRef.current,
        category: fbCategory,
        message: trimmed,
      })
    ) {
      return;
    }

    // Honest offline check (never fake "পাঠানো হয়েছে" while offline)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSendOk(null);
      setSendError(
        isBn
          ? 'ইন্টারনেট সংযোগ নেই — বার্তাটি পাঠানো যায়নি। সংযোগ এলে আবার চেষ্টা করুন।'
          : 'No internet connection — your message was not sent. Please retry when online.'
      );
      return;
    }

    inFlightRef.current = true;
    setSending(true);
    setSendError(null);
    setSendOk(null);

    const subKey = buildSubmissionKey(fbCategory, trimmed);

    try {
      if (!newTopicMode && latestOpenTicket && onReplyFeedback) {
        await onReplyFeedback(latestOpenTicket.id, trimmed);
      } else {
        await onSubmitFeedback(fbCategory, trimmed);
        setNewTopicMode(false);
      }

      lastSubmissionRef.current = { key: subKey, atMs: Date.now() };
      setDraftMessage('');
      const okMsg = isBn
        ? 'আপনার বার্তা পাঠানো হয়েছে।'
        : 'Your message has been sent.';
      setSendOk(okMsg);
      onSuccessToast(okMsg);
      if (okTimerRef.current) window.clearTimeout(okTimerRef.current);
      okTimerRef.current = window.setTimeout(() => setSendOk(null), 4000);
    } catch {
      // Never fake success; keep draft so user can retry cleanly
      setSendError(
        isBn
          ? 'বার্তা পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Could not send your message. Please try again.'
      );
    } finally {
      inFlightRef.current = false;
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSend(draftMessage);
  };

  const selectedCategoryMeta =
    SUPPORT_CATEGORIES.find((c) => c.id === fbCategory) || SUPPORT_CATEGORIES[0];

  const getNoticeDateISO = (ann: PlatformAnnouncement) => {
    const raw = ann.publishedAt || ann.createdAt || todayISO;
    const m = raw.match(/(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : todayISO;
  };

  return (
    <div
      data-testid="support-feedback-view"
      className="w-full space-y-[14px] pb-24 sm:pb-6 text-[#1F2937] dark:text-slate-100"
    >
      {/* 1. Sub-tabs: [সাপোর্ট] [নোটিশ ইনবক্স] with real unread badge */}
      <div
        role="tablist"
        aria-label={isBn ? 'সাপোর্ট ও নোটিশ' : 'Support and Notices'}
        className="grid grid-cols-2 gap-2 p-1.5 rounded-[22px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'support'}
          data-testid="support-subtab-support"
          onClick={() => switchSubTab('support')}
          className={`min-h-[48px] px-4 rounded-[16px] text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === 'support'
              ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
              : 'text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isBn ? 'সাপোর্ট' : 'Support'}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'notices'}
          data-testid="support-subtab-notices"
          onClick={() => switchSubTab('notices')}
          className={`min-h-[48px] px-4 rounded-[16px] text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === 'notices'
              ? 'bg-[#064E3B] text-white dark:bg-emerald-600'
              : 'text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800'
          }`}
        >
          <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isBn ? 'নোটিশ ইনবক্স' : 'Notices'}</span>
          {unreadNotices.length > 0 && (
            <span
              data-testid="notices-tab-unread-badge"
              className="min-w-[24px] h-6 px-1.5 rounded-full bg-[#F59E0B] text-slate-950 text-[13px] font-extrabold inline-flex items-center justify-center tabular-nums"
            >
              {fmtNum(unreadNotices.length)}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: SUPPORT */}
      {subTab === 'support' && (
        <div className="ss-split-main">
          <div className="space-y-[14px] min-w-0">
            {/* Collapsible FAQ above conversation thread */}
            <section
              data-testid="support-faq-card"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3"
            >
              <button
                type="button"
                aria-expanded={faqSectionOpen}
                onClick={() => setFaqSectionOpen((v) => !v)}
                className="w-full min-h-[48px] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="text-[16px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
                  <span>{isBn ? 'সাধারণ প্রশ্নোত্তর (FAQ)' : 'Frequently Asked Questions'}</span>
                </span>
                {faqSectionOpen ? (
                  <ChevronUp className="w-5 h-5 text-[#374151] dark:text-slate-300 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#374151] dark:text-slate-300 shrink-0" />
                )}
              </button>

              {faqSectionOpen && (
                <div className="divide-y divide-[#ECFDF5] dark:divide-slate-800 pt-1">
                  {SUPPORT_FAQS.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    const answerText = isBn ? faq.answerBn : faq.answerEn;
                    const isSpeaking = speakingFaqId === faq.id;
                    return (
                      <div key={faq.id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          className="w-full min-h-[44px] text-left flex items-center justify-between gap-2 text-[15px] font-semibold text-[#1F2937] dark:text-slate-100 cursor-pointer"
                        >
                          <span>{isBn ? faq.questionBn : faq.questionEn}</span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180 text-[#059669]' : 'text-[#6B7280]'
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="space-y-2 pl-0.5">
                            <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                              {answerText}
                            </p>
                            {/* Real Web Speech API read-aloud ONLY when browser supports it */}
                            {speechSupported && (
                              <button
                                type="button"
                                data-testid={`faq-speak-${faq.id}`}
                                onClick={() => handleToggleFaqSpeech(faq.id, answerText)}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {isSpeaking ? (
                                  <>
                                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                                    <span>{isBn ? 'থামান' : 'Stop'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                                    <span>{isBn ? 'পড়ে শোনান' : 'Read Aloud'}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Conversation Thread */}
            <section
              data-testid="support-thread-card"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
                <h2 className="text-[16px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                  <Headphones className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                  <span>{isBn ? 'সাপোর্ট কথোপকথন' : 'Support Conversation'}</span>
                </h2>
                {isAdminUser && latestOpenTicket && (
                  <button
                    type="button"
                    onClick={() => void onResolveFeedback(latestOpenTicket.id)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#064E3B] text-white text-[14px] font-semibold cursor-pointer"
                  >
                    {isBn ? 'সমাধান চিহ্নিত করুন' : 'Mark Resolved'}
                  </button>
                )}
              </div>

              {conversationGroups.length === 0 ? (
                <div
                  data-testid="support-thread-empty"
                  className="py-10 text-center space-y-2"
                >
                  <MessageSquare
                    className="w-10 h-10 mx-auto text-[#059669]/40"
                    aria-hidden="true"
                  />
                  <p className="text-[16px] font-bold text-[#1F2937] dark:text-white">
                    {isBn ? 'এখনো কোনো কথোপকথন নেই' : 'No conversations yet'}
                  </p>
                  <p className="text-[14px] text-[#374151] dark:text-slate-300">
                    {isBn
                      ? 'বেতন, ওভারটাইম বা অ্যাপ নিয়ে কোনো প্রশ্ন থাকলে নিচে লিখে পাঠান।'
                      : 'Write below if you have any question about salary, overtime, or the app.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {conversationGroups.map((group) => (
                    <div key={group.dateISO} className="space-y-3">
                      {/* Date + Weekday Separator */}
                      <div className="flex items-center gap-2">
                        <span className="h-px flex-1 bg-[#D1FAE5] dark:bg-slate-800" />
                        <span className="text-[13px] sm:text-[14px] font-semibold text-[#374151] dark:text-slate-300 px-3 py-1 rounded-full bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 whitespace-nowrap">
                          {formatDateWithWeekday(group.dateISO, lang)}
                        </span>
                        <span className="h-px flex-1 bg-[#D1FAE5] dark:bg-slate-800" />
                      </div>

                      <div className="space-y-2.5">
                        {group.items.map((msg) => {
                          const isUser = msg.sender === 'user';
                          return (
                            <div
                              key={`${msg.ticketId}-${msg.id}`}
                              data-testid={`support-msg-${msg.id}`}
                              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-[20px] px-4 py-3 space-y-1 shadow-2xs ${
                                  isUser
                                    ? 'bg-[#064E3B] text-white rounded-br-[6px]'
                                    : 'bg-[#FFFBF2] dark:bg-slate-800 text-[#1F2937] dark:text-slate-100 border border-[#D1FAE5] dark:border-slate-700 rounded-bl-[6px]'
                                }`}
                              >
                                <div
                                  className={`flex flex-wrap items-center gap-x-2 text-[13px] font-semibold ${
                                    isUser
                                      ? 'text-emerald-100'
                                      : 'text-[#059669] dark:text-emerald-400'
                                  }`}
                                >
                                  <span>{msg.senderName}</span>
                                  {msg.category && (
                                    <span className="opacity-90">
                                      · {getFeedbackCategoryLabel(msg.category, lang)}
                                    </span>
                                  )}
                                  {msg.timestampLabel && (
                                    <span className="tabular-nums opacity-85">
                                      {fmtNum(msg.timestampLabel)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                                  {msg.message}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Sticky Composer (above mobile bottom nav, no overlap) */}
            <form
              onSubmit={handleSubmit}
              data-testid="support-composer"
              className="sticky bottom-[76px] md:bottom-2 z-20 rounded-[24px] p-[14px] sm:p-[16px] bg-white dark:bg-slate-900 border border-[#A7F3D0] dark:border-emerald-800 shadow-lg space-y-2.5"
            >
              {/* Topic / New Conversation row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowTopicPicker((v) => !v)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[14px] font-semibold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>
                    {latestOpenTicket && !newTopicMode
                      ? isBn
                        ? 'চলমান বার্তায় উত্তর'
                        : 'Reply to thread'
                      : getFeedbackCategoryLabel(fbCategory, lang)}
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                <span className="text-[13px] text-[#374151] dark:text-slate-400 tabular-nums">
                  {formatNumber(draftMessage.length, lang)}/{formatNumber(1000, lang)}
                </span>
              </div>

              {showTopicPicker && (
                <div className="space-y-2 pt-1 pb-1">
                  {latestOpenTicket && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewTopicMode((m) => !m);
                        setShowTopicPicker(false);
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-[#059669] text-[#064E3B] dark:text-emerald-300 text-[14px] font-semibold cursor-pointer"
                    >
                      {newTopicMode
                        ? isBn
                          ? 'চলমান বার্তায় ফিরুন'
                          : 'Back to current thread'
                        : isBn
                          ? 'নতুন বিষয়ে লিখুন'
                          : 'Start new topic'}
                    </button>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {SUPPORT_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setFbCategory(cat.id);
                          setNewTopicMode(true);
                          setShowTopicPicker(false);
                        }}
                        className={`min-h-[40px] px-3 rounded-xl border text-[14px] font-semibold cursor-pointer ${
                          fbCategory === cat.id && (newTopicMode || !latestOpenTicket)
                            ? 'bg-[#064E3B] border-[#064E3B] text-white'
                            : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {isBn ? cat.labelBn : cat.labelEn}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUPPORT_QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp.id}
                        type="button"
                        onClick={() => {
                          setFbCategory(qp.category);
                          setDraftMessage(isBn ? qp.templateBn : qp.templateEn);
                          setNewTopicMode(true);
                          setShowTopicPicker(false);
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 text-[13px] font-medium cursor-pointer"
                      >
                        {isBn ? qp.chipBn : qp.chipEn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Honest Error / Retry Banner */}
              {sendError && (
                <div
                  role="alert"
                  data-testid="support-send-error"
                  className="rounded-[14px] px-3.5 py-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[14px] text-[#DC2626] dark:text-red-300 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{sendError}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="support-retry-btn"
                    onClick={() => void executeSend(draftMessage)}
                    disabled={sending || !draftMessage.trim()}
                    className="min-h-[36px] px-3 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBn ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                  </button>
                </div>
              )}

              {sendOk && (
                <div
                  role="status"
                  data-testid="support-send-ok"
                  className="rounded-[14px] px-3.5 py-2 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800 text-[14px] font-medium text-[#065F46] dark:text-emerald-200 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{sendOk}</span>
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  data-testid="support-message-input"
                  rows={2}
                  maxLength={1000}
                  value={draftMessage}
                  onChange={(e) => {
                    setDraftMessage(e.target.value);
                    if (sendError) setSendError(null);
                  }}
                  placeholder={
                    isBn
                      ? selectedCategoryMeta.placeholderBn
                      : selectedCategoryMeta.placeholderEn
                  }
                  className="flex-1 min-h-[48px] max-h-[120px] rounded-[16px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 py-2.5 text-[15px] text-[#1F2937] dark:text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
                <button
                  type="submit"
                  data-testid="support-submit-btn"
                  disabled={sending || !draftMessage.trim()}
                  aria-label={isBn ? 'বার্তা পাঠান' : 'Send message'}
                  className="min-w-[52px] min-h-[48px] px-4 rounded-[16px] bg-[#064E3B] hover:bg-[#047857] disabled:opacity-45 text-white font-bold text-[15px] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Send className="w-5 h-5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {sending ? (isBn ? 'পাঠাচ্ছি...' : 'Sending...') : isBn ? 'পাঠান' : 'Send'}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* RIGHT SIDEBAR: Admin-configured Helpline ONLY + Privacy & Account Control */}
          <div className="space-y-[14px] min-w-0">
            {/* Real Admin Support Contact / Helpline — hidden if unset or placeholder */}
            {supportContacts.hasAnyContact && (
              <section
                data-testid="support-helpline-card"
                className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3"
              >
                <h2 className="text-[16px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                  <PhoneCall className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                  <span>{isBn ? 'সাপোর্ট যোগাযোগ' : 'Support Contact'}</span>
                </h2>

                {supportContacts.phone && (
                  <a
                    href={`tel:${supportContacts.phone.replace(/[^\d+]/g, '')}`}
                    className="w-full min-h-[48px] px-4 rounded-[16px] bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 font-semibold text-[15px] inline-flex items-center gap-2"
                  >
                    <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="break-all">{supportContacts.phone}</span>
                  </a>
                )}

                {supportContacts.email && (
                  <a
                    href={`mailto:${supportContacts.email}`}
                    className="w-full min-h-[48px] px-4 rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#1F2937] dark:text-slate-100 font-medium text-[14px] inline-flex items-center gap-2"
                  >
                    <Mail className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                    <span className="break-all">{supportContacts.email}</span>
                  </a>
                )}

                {supportContacts.hoursBn && (
                  <p className="text-[14px] text-[#374151] dark:text-slate-300 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                    <span>{supportContacts.hoursBn}</span>
                  </p>
                )}
              </section>
            )}

            {/* Privacy & Account Control (preserved) */}
            <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3">
              <h2 className="text-[16px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                <span>{isBn ? 'তথ্য নিরাপত্তা' : 'Privacy & Control'}</span>
              </h2>
              <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                {isBn
                  ? 'আপনার বেতন, ওভারটাইম ও ব্যক্তিগত ডকুমেন্ট শুধু আপনার নিজের অ্যাকাউন্টেই সুরক্ষিত থাকে। আমরা কখনো পিন বা পাসওয়ার্ড চাই না।'
                  : 'Your salary, overtime, and documents stay isolated to your account. We never ask for PINs or passwords.'}
              </p>

              {!confirmDeleteOpen ? (
                <button
                  type="button"
                  data-testid="support-delete-account-trigger"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full min-h-[48px] px-4 rounded-[16px] border border-red-200 dark:border-red-900 text-[#DC2626] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isBn ? 'অ্যাকাউন্ট মুছে ফেলুন' : 'Delete Account & Data'}
                  </span>
                </button>
              ) : (
                <div className="p-3.5 rounded-[16px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-3">
                  <p className="text-[14px] font-semibold text-[#DC2626] dark:text-red-300">
                    {isBn
                      ? 'আপনার অ্যাকাউন্ট ও সব তথ্য স্থায়ীভাবে মুছে ফেলবেন?'
                      : 'Permanently delete your account and all saved data?'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[14px] font-semibold cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteAccount()}
                      className="min-h-[44px] rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-[14px] font-semibold cursor-pointer"
                    >
                      {isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: NOTICE INBOX */}
      {subTab === 'notices' && (
        <section
          data-testid="dedicated-announcements-view"
          className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
            <h2 className="text-[16px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              <span>{isBn ? 'নোটিশ ইনবক্স' : 'Notice Inbox'}</span>
            </h2>

            {unreadNotices.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'সব পড়া হয়েছে' : 'Mark all read'}</span>
              </button>
            )}
          </div>

          {visibleNotices.length === 0 ? (
            <div
              data-testid="notices-empty-state"
              className="py-12 text-center space-y-2"
            >
              <Megaphone
                className="w-10 h-10 mx-auto text-[#059669]/40"
                aria-hidden="true"
              />
              <p className="text-[16px] font-bold text-[#1F2937] dark:text-white">
                {isBn ? 'এখনো কোনো নোটিশ নেই' : 'No notices yet'}
              </p>
              <p className="text-[14px] text-[#374151] dark:text-slate-300">
                {isBn
                  ? 'নতুন কোনো জরুরি ঘোষণা প্রকাশিত হলে এখানে দেখা যাবে।'
                  : 'New published announcements will appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleNotices.map((ann) => {
                const isUnread = !readNoticeIds.includes(ann.id);
                const title = isBn
                  ? ann.titleBn || ann.titleEn
                  : ann.titleEn || ann.titleBn;
                const dateISO = getNoticeDateISO(ann);
                return (
                  <button
                    key={ann.id}
                    type="button"
                    data-testid={`notice-item-${ann.id}`}
                    onClick={() => handleOpenNotice(ann)}
                    className={`w-full min-h-[72px] text-left p-4 rounded-[20px] border transition-colors flex items-start gap-3 cursor-pointer ${
                      isUnread
                        ? 'bg-[#ECFDF5]/60 dark:bg-emerald-950/35 border-[#059669]/40 dark:border-emerald-700'
                        : 'bg-[#FFFBF2] dark:bg-slate-800/60 border-[#D1FAE5] dark:border-slate-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-2 w-2.5 h-2.5 rounded-full shrink-0 ${
                        isUnread ? 'bg-[#059669]' : 'bg-transparent'
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-[#1F2937] dark:text-white leading-snug">
                          {title}
                        </h3>
                        {isUnread && (
                          <span className="text-[13px] font-bold text-[#065F46] dark:text-emerald-300 shrink-0">
                            {isBn ? 'নতুন' : 'New'}
                          </span>
                        )}
                      </div>
                      <p className="text-[14px] text-[#374151] dark:text-slate-300">
                        {formatDateWithWeekday(dateISO, lang)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Notice Full Detail Modal */}
      {selectedNotice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedNotice(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isBn ? selectedNotice.titleBn : selectedNotice.titleEn || selectedNotice.titleBn}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[500px] rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 sm:p-6 space-y-3 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <h3 className="text-[18px] font-bold text-[#064E3B] dark:text-emerald-300 leading-snug">
                  {isBn
                    ? selectedNotice.titleBn || selectedNotice.titleEn
                    : selectedNotice.titleEn || selectedNotice.titleBn}
                </h3>
                <p className="text-[14px] text-[#374151] dark:text-slate-300">
                  {formatDateWithWeekday(getNoticeDateISO(selectedNotice), lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[15px] text-[#1F2937] dark:text-slate-100 whitespace-pre-line leading-relaxed">
              {isBn
                ? selectedNotice.messageBn || selectedNotice.messageEn
                : selectedNotice.messageEn || selectedNotice.messageBn}
            </p>
            <button
              type="button"
              onClick={() => setSelectedNotice(null)}
              className="w-full min-h-[48px] rounded-[16px] bg-[#064E3B] hover:bg-[#047857] text-white font-bold text-[15px] cursor-pointer"
            >
              {isBn ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
