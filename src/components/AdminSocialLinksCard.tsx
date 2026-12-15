import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import type { Language } from '../types';
import {
  EMPTY_SOCIAL_LINKS,
  SOCIAL_URL_MAX_LENGTH,
  loadSocialLinksForAdmin,
  saveSocialLinks,
  type SocialLinks,
  type SocialPlatformKey,
} from '../utils/socialLinks';

export interface AdminSocialLinksCardProps {
  lang: Language;
}

interface SocialFieldMeta {
  key: SocialPlatformKey;
  label: string;
  placeholder: string;
  icon: React.ReactNode;
}

const SOCIAL_FIELDS: readonly SocialFieldMeta[] = [
  {
    key: 'facebook',
    label: 'Facebook',
    placeholder: 'https://facebook.com/yourpage',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.5 21v-8.2h2.75l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.29-.04-1.3-.14-2.48-.14-2.45 0-4.13 1.5-4.13 4.24v2.36H7.4v3.2h2.78V21h3.32Z" />
      </svg>
    ),
  },
  {
    key: 'youtube',
    label: 'YouTube',
    placeholder: 'https://youtube.com/@yourchannel',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.58 7.19a2.51 2.51 0 0 0-1.76-1.77C18.26 5 12 5 12 5s-6.26 0-7.82.42A2.51 2.51 0 0 0 2.42 7.19C2 8.76 2 12 2 12s0 3.24.42 4.81a2.51 2.51 0 0 0 1.76 1.77C5.74 19 12 19 12 19s6.26 0 7.82-.42a2.51 2.51 0 0 0 1.76-1.77C22 15.24 22 12 22 12s0-3.24-.42-4.81ZM10 15.02V8.98L15.23 12 10 15.02Z" />
      </svg>
    ),
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    placeholder: 'https://tiktok.com/@yourhandle',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.59-2.59 2.59 2.59 0 0 1 2.59-2.59c.27 0 .53.04.77.12V9.68a5.72 5.72 0 0 0-.77-.05A5.68 5.68 0 0 0 4.18 15.3 5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.02a7.35 7.35 0 0 0 4.28 1.37V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
      </svg>
    ),
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    placeholder: 'https://wa.me/8801XXXXXXXXX',
    icon: (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.26-1.38a9.87 9.87 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm5.78 14.07c-.24.69-1.41 1.32-1.95 1.4-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.51.24.6.84 2.06.91 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.65-.07.17-.2.74-.87.94-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.07.12.07.72-.17 1.41Z" />
      </svg>
    ),
  },
];

export const AdminSocialLinksCard: React.FC<AdminSocialLinksCardProps> = ({ lang }) => {
  const isBn = lang === 'bn';
  const [draft, setDraft] = useState<SocialLinks>(EMPTY_SOCIAL_LINKS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    loadSocialLinksForAdmin()
      .then((links) => {
        if (!active) return;
        setDraft(links);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!savedNotice) return;
    const t = window.setTimeout(() => setSavedNotice(false), 3200);
    return () => window.clearTimeout(t);
  }, [savedNotice]);

  const handleFieldChange = (key: SocialPlatformKey, value: string) => {
    setSavedNotice(false);
    setErrorMsg('');
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedNotice(false);
    setIsSaving(true);
    try {
      const result = await saveSocialLinks(draft);
      if (!result.ok) {
        if (result.invalidPlatform) {
          const matched = SOCIAL_FIELDS.find((f) => f.key === result.invalidPlatform);
          const name = matched?.label || result.invalidPlatform;
          setErrorMsg(
            isBn
              ? `${name} লিংকটি সঠিক নয় (https:// দিয়ে শুরু করুন)।`
              : `Invalid ${name} URL (please use a valid https:// link).`
          );
        } else {
          setErrorMsg(
            isBn
              ? 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
              : 'Could not save links. Please try again.'
          );
        }
        return;
      }
      if (result.links) {
        setDraft(result.links);
      }
      setSavedNotice(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      data-testid="admin-social-links-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
        {isBn ? 'সোশ্যাল লিংক' : 'Social Links'}
      </h3>

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        {SOCIAL_FIELDS.map((field) => (
          <div key={field.key}>
            <label
              htmlFor={`admin-social-${field.key}`}
              className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              {field.label}
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 text-slate-400 dark:text-slate-500">
                {field.icon}
              </span>
              <input
                id={`admin-social-${field.key}`}
                data-testid={`admin-social-input-${field.key}`}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={SOCIAL_URL_MAX_LENGTH}
                disabled={isLoading || isSaving}
                value={draft[field.key]}
                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#047857]/30 focus:border-[#047857] dark:focus:border-emerald-400 transition-colors"
              />
            </div>
          </div>
        ))}

        {errorMsg && (
          <p
            role="alert"
            data-testid="admin-social-error"
            className="text-xs font-semibold text-rose-600 dark:text-rose-400"
          >
            {errorMsg}
          </p>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isLoading || isSaving}
            data-testid="admin-social-save-btn"
            className="flex-1 min-h-[40px] px-4 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>
              {isSaving
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBn
                ? 'সংরক্ষণ করুন'
                : 'Save'}
            </span>
          </button>

          {savedNotice && (
            <span
              role="status"
              data-testid="admin-social-saved-status"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#047857] dark:text-emerald-400 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'সংরক্ষিত' : 'Saved'}</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
};

export default AdminSocialLinksCard;
