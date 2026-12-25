/**
 * Shared pure types, catalog metadata, and badge logic for the Admin Integrations Hub.
 * Browser-safe — contains ZERO secrets and ZERO server imports.
 */

export type RealIntegrationId = 'payverify' | 'xona' | 'xadik_ai' | 'sendx_bd';
export type ExtraIntegrationId = 'xadik_ai' | 'sendx_bd';
export type FutureIntegrationId = 'bkash_merchant' | 'whatsapp_business' | 'email_smtp';

export type IntegrationConnectionBadge = 'connected' | 'not_connected' | 'disabled';
export type IntegrationTestBadge = 'untested' | 'ok' | 'failed';

export interface IntegrationCatalogItem {
  id: RealIntegrationId;
  nameBn: string;
  nameEn: string;
  shortDescBn: string;
  shortDescEn: string;
  accentClass: string;
  iconBgClass: string;
  category: 'payment' | 'ai' | 'sms';
}

export interface FutureIntegrationSlot {
  id: FutureIntegrationId;
  nameBn: string;
  nameEn: string;
  shortDescBn: string;
  shortDescEn: string;
}

export interface IntegrationUsageStat {
  labelBn: string;
  labelEn: string;
  value: number;
}

export interface IntegrationAuditSummary {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  outcome: 'ok' | 'error';
  summaryBn: string;
  summaryEn: string;
}

export interface IntegrationHubCardSummary {
  id: RealIntegrationId;
  enabled: boolean;
  hasCredentials: boolean;
  badge: IntegrationConnectionBadge;
  lastTestStatus: IntegrationTestBadge;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  stats: IntegrationUsageStat[];
  recentAudit: IntegrationAuditSummary[];
}

export interface ExtraIntegrationAdminStatus {
  id: ExtraIntegrationId;
  enabled: boolean;
  apiBaseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  secondaryLabel: string; // modelName for XADIK AI, senderId for SendX BD
  secondaryValue: string;
  lastTestStatus: IntegrationTestBadge;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  sourceEnvPresent: boolean;
  stats: IntegrationUsageStat[];
  auditLogs: IntegrationAuditSummary[];
}

export interface IntegrationsHubOverviewResponse {
  ok: boolean;
  cards: IntegrationHubCardSummary[];
  counts: {
    total: number;
    connected: number;
    enabled: number;
    disabled: number;
  };
  fetchedAt: string;
}

export const REAL_INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    id: 'payverify',
    nameBn: 'PayVerify',
    nameEn: 'PayVerify',
    shortDescBn: 'সাবস্ক্রিপশন ও স্বয়ংক্রিয় পেমেন্ট যাচাই গেটওয়ে',
    shortDescEn: 'Subscription & automated payment verification gateway',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    iconBgClass: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
    category: 'payment',
  },
  {
    id: 'xona',
    nameBn: 'জোনা (Xona)',
    nameEn: 'Xona (জোনা)',
    shortDescBn: 'বাংলা ভয়েস গাইড ও নিশ্চিতকরণসহ অ্যাকশন অ্যাসিস্ট্যান্ট',
    shortDescEn: 'Bangla voice guide & confirmation-first action assistant',
    accentClass: 'text-teal-700 dark:text-teal-300',
    iconBgClass: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800',
    category: 'ai',
  },
  {
    id: 'xadik_ai',
    nameBn: 'XADIK AI',
    nameEn: 'XADIK AI',
    shortDescBn: 'ঐচ্ছিক স্মার্ট সাপোর্ট চ্যাট ও উত্তর সহায়ক',
    shortDescEn: 'Optional smart support chat & reply assistant',
    accentClass: 'text-sky-700 dark:text-sky-300',
    iconBgClass: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800',
    category: 'ai',
  },
  {
    id: 'sendx_bd',
    nameBn: 'SendX BD',
    nameEn: 'SendX BD',
    shortDescBn: 'বাংলাদেশি SMS ও OTP সতর্কবার্তা সার্ভিস',
    shortDescEn: 'Bangladesh SMS & OTP notification service',
    accentClass: 'text-amber-700 dark:text-amber-300',
    iconBgClass: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
    category: 'sms',
  },
];

export const FUTURE_INTEGRATION_SLOTS: FutureIntegrationSlot[] = [
  {
    id: 'bkash_merchant',
    nameBn: 'bKash Merchant API',
    nameEn: 'bKash Merchant API',
    shortDescBn: 'সরাসরি মার্চেন্ট পেমেন্ট ও অটো চেকআউট',
    shortDescEn: 'Direct merchant checkout & instant confirmation',
  },
  {
    id: 'whatsapp_business',
    nameBn: 'WhatsApp Business',
    nameEn: 'WhatsApp Business',
    shortDescBn: 'অফিশিয়াল নোটিফিকেশন ও সাপোর্ট বার্তা',
    shortDescEn: 'Official notifications & customer support messaging',
  },
  {
    id: 'email_smtp',
    nameBn: 'Email (SMTP / Resend)',
    nameEn: 'Email (SMTP / Resend)',
    shortDescBn: 'রসিদ, ইনভয়েস ও অ্যাকাউন্ট নিরাপত্তা ইমেইল',
    shortDescEn: 'Receipts, invoices & account security emails',
  },
];

export function resolveIntegrationBadge(params: {
  enabled: boolean;
  hasCredentials: boolean;
  lastTestStatus?: IntegrationTestBadge;
}): IntegrationConnectionBadge {
  if (!params.enabled) return 'disabled';
  if (!params.hasCredentials) return 'not_connected';
  if (params.lastTestStatus !== undefined && params.lastTestStatus !== 'ok') {
    return 'not_connected';
  }
  return 'connected';
}

export function getUnifiedIntegrationStatusMeta(params: {
  enabled: boolean;
  hasCredentials: boolean;
  lastTestStatus: IntegrationTestBadge;
  lang: 'bn' | 'en';
}): {
  key: 'connected' | 'untested' | 'test_failed' | 'not_connected' | 'disabled';
  label: string;
  className: string;
  canShowAsLive: boolean;
} {
  const isBn = params.lang === 'bn';
  if (!params.hasCredentials) {
    return {
      key: params.enabled ? 'not_connected' : 'disabled',
      label: params.enabled
        ? isBn
          ? 'কী সেট নেই'
          : 'No Key Set'
        : isBn
        ? 'বন্ধ (অপরীক্ষিত)'
        : 'OFF (Untested)',
      className: params.enabled
        ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      canShowAsLive: false,
    };
  }
  if (params.lastTestStatus === 'failed') {
    return {
      key: 'test_failed',
      label: isBn ? 'টেস্ট ব্যর্থ' : 'Test Failed',
      className:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
      canShowAsLive: false,
    };
  }
  if (params.lastTestStatus !== 'ok') {
    return {
      key: 'untested',
      label: isBn ? 'অপরীক্ষিত' : 'Untested',
      className:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
      canShowAsLive: false,
    };
  }
  if (!params.enabled) {
    return {
      key: 'disabled',
      label: isBn ? 'বন্ধ (সংযুক্ত)' : 'OFF (Ready)',
      className:
        'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
      canShowAsLive: false,
    };
  }
  return {
    key: 'connected',
    label: isBn ? 'চালু ও সংযুক্ত' : 'ON & Connected',
    className:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    canShowAsLive: true,
  };
}

export function getIntegrationBadgeMeta(
  badge: IntegrationConnectionBadge,
  lang: 'bn' | 'en'
): { label: string; className: string } {
  if (badge === 'connected') {
    return {
      label: lang === 'bn' ? 'সংযুক্ত' : 'Connected',
      className:
        'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    };
  }
  if (badge === 'not_connected') {
    return {
      label: lang === 'bn' ? 'সংযুক্ত নয়' : 'Not Connected',
      className:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
    };
  }
  return {
    label: lang === 'bn' ? 'বন্ধ' : 'OFF',
    className:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export function getTestBadgeMeta(
  status: IntegrationTestBadge,
  lang: 'bn' | 'en'
): { label: string; className: string } {
  if (status === 'ok') {
    return {
      label: lang === 'bn' ? 'টেস্ট সফল' : 'Test Passed',
      className:
        'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    };
  }
  if (status === 'failed') {
    return {
      label: lang === 'bn' ? 'টেস্ট ব্যর্থ' : 'Test Failed',
      className:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
    };
  }
  return {
    label: lang === 'bn' ? 'অপরীক্ষিত' : 'Untested',
    className:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export function isRealIntegrationId(value: string): value is RealIntegrationId {
  return value === 'payverify' || value === 'xona' || value === 'xadik_ai' || value === 'sendx_bd';
}

export function isExtraIntegrationId(value: string): value is ExtraIntegrationId {
  return value === 'xadik_ai' || value === 'sendx_bd';
}
