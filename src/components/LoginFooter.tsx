import React, { useEffect, useMemo, useState } from 'react';
import type { Language } from '../types';
import { toBengaliDigits } from '../utils/calculations';
import { buildShareChannelUrls, buildSharePayload } from '../utils/shareApp';
import {
  fetchSocialLinksCached,
  getVisibleSocialPlatforms,
  readCachedSocialLinksSync,
  type SocialLinks,
  type SocialPlatformKey,
} from '../utils/socialLinks';
import { DeveloperCredit } from './DeveloperCredit';

export interface LoginFooterProps {
  lang: Language;
  onOpenTerms?: () => void;
}

const PLATFORM_META: Record<
  SocialPlatformKey,
  { label: string; icon: React.ReactNode }
> = {
  facebook: {
    label: 'Facebook',
    icon: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.5 21v-8.2h2.75l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.29-.04-1.3-.14-2.48-.14-2.45 0-4.13 1.5-4.13 4.24v2.36H7.4v3.2h2.78V21h3.32Z" />
      </svg>
    ),
  },
  youtube: {
    label: 'YouTube',
    icon: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.58 7.19a2.51 2.51 0 0 0-1.76-1.77C18.26 5 12 5 12 5s-6.26 0-7.82.42A2.51 2.51 0 0 0 2.42 7.19C2 8.76 2 12 2 12s0 3.24.42 4.81a2.51 2.51 0 0 0 1.76 1.77C5.74 19 12 19 12 19s6.26 0 7.82-.42a2.51 2.51 0 0 0 1.76-1.77C22 15.24 22 12 22 12s0-3.24-.42-4.81ZM10 15.02V8.98L15.23 12 10 15.02Z" />
      </svg>
    ),
  },
  tiktok: {
    label: 'TikTok',
    icon: (
      <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.59-2.59 2.59 2.59 0 0 1 2.59-2.59c.27 0 .53.04.77.12V9.68a5.72 5.72 0 0 0-.77-.05A5.68 5.68 0 0 0 4.18 15.3 5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.02a7.35 7.35 0 0 0 4.28 1.37V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
      </svg>
    ),
  },
  whatsapp: {
    label: 'WhatsApp',
    icon: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.26-1.38a9.87 9.87 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm5.78 14.07c-.24.69-1.41 1.32-1.95 1.4-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.51.24.6.84 2.06.91 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.65-.07.17-.2.74-.87.94-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.07.12.07.72-.17 1.41Z" />
      </svg>
    ),
  },
};

export const LoginFooter: React.FC<LoginFooterProps> = ({ lang, onOpenTerms }) => {
  const isBn = lang === 'bn';
  const [socialLinks, setSocialLinks] = useState<SocialLinks>(() => readCachedSocialLinksSync());
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    let active = true;
    fetchSocialLinksCached().then((links) => {
      if (active) {
        setSocialLinks(links);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activePlatforms = useMemo(
    () => getVisibleSocialPlatforms(socialLinks),
    [socialLinks]
  );

  const shareUrls = useMemo(
    () => buildShareChannelUrls(buildSharePayload(lang)),
    [lang]
  );

  const handleScrollToFeatures = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById('login-features');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <footer
      data-testid="login-page-footer"
      className="w-full bg-[#064E3B] dark:bg-[#043F31] text-emerald-50 border-t border-white/10"
    >
      <div className="max-w-[1120px] mx-auto px-4 py-10 sm:py-12">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-7">
          {/* Clean Wordmark + Tagline (no repeated logo image) */}
          <div className="space-y-2 max-w-md">
            <span className="inline-block text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
              {isBn ? 'শ্রমিক সাথী' : 'Shromik Sathi'}
            </span>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              {isBn
                ? 'গার্মেন্টস শ্রমিকদের বেতন, ওভারটাইম, হাজিরা ও খরচের সহজ এবং নির্ভরযোগ্য সঙ্গী।'
                : 'The simple, reliable salary, overtime, attendance, and expense companion for garment workers.'}
            </p>
          </div>

          {/* Navigation + Social Links */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <nav
              aria-label={isBn ? 'ফুটার লিংক' : 'Footer links'}
              className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm font-semibold text-emerald-50"
            >
              <a
                href="#login-features"
                data-testid="footer-features-link"
                onClick={handleScrollToFeatures}
                className="min-h-[48px] inline-flex items-center hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap"
              >
                {isBn ? 'ফিচারসমূহ' : 'Features'}
              </a>
              {onOpenTerms && (
                <button
                  type="button"
                  data-testid="footer-terms-btn"
                  onClick={onOpenTerms}
                  className="min-h-[48px] inline-flex items-center hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isBn ? 'শর্তাবলী ও গোপনীয়তা নীতি' : 'Terms & Privacy Policy'}
                </button>
              )}
              <a
                href="mailto:support@shromiksathi.org"
                className="min-h-[48px] inline-flex items-center hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap"
              >
                {isBn ? 'সহায়তা ইমেইল' : 'support@shromiksathi.org'}
              </a>
            </nav>

            {/* Admin-configured Social Icon Links OR Fallback Direct Social Share Links */}
            {activePlatforms.length > 0 ? (
              <div
                data-testid="footer-social-links"
                className="flex items-center gap-2.5"
                aria-label={isBn ? 'সামাজিক যোগাযোগ' : 'Social links'}
              >
                {activePlatforms.map(({ key, href }) => {
                  const meta = PLATFORM_META[key];
                  return (
                    <a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`footer-social-${key}`}
                      aria-label={meta.label}
                      className="w-12 h-12 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-emerald-50 hover:text-white flex items-center justify-center active:scale-[0.98] transition-all duration-200 motion-reduce:transition-none"
                    >
                      {meta.icon}
                    </a>
                  );
                })}
              </div>
            ) : (
              <div
                data-testid="footer-social-links"
                className="flex items-center gap-2.5"
                aria-label={isBn ? 'সামাজিক শেয়ার ও যোগাযোগ' : 'Share on social'}
              >
                <a
                  href={shareUrls.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="footer-social-share-facebook"
                  aria-label={isBn ? 'ফেসবুকে শেয়ার করুন' : 'Share on Facebook'}
                  className="w-12 h-12 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-emerald-50 hover:text-white flex items-center justify-center active:scale-[0.98] transition-all duration-200 motion-reduce:transition-none"
                >
                  {PLATFORM_META.facebook.icon}
                </a>
                <a
                  href={shareUrls.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="footer-social-share-whatsapp"
                  aria-label={isBn ? 'হোয়াটসঅ্যাপে শেয়ার করুন' : 'Share on WhatsApp'}
                  className="w-12 h-12 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-emerald-50 hover:text-white flex items-center justify-center active:scale-[0.98] transition-all duration-200 motion-reduce:transition-none"
                >
                  {PLATFORM_META.whatsapp.icon}
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Copyright Line (strict BN/EN digits & text) */}
        <div className="mt-7 pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-emerald-100/85">
          <p data-testid="footer-copyright" className="tabular-nums">
            {isBn
              ? `© ${toBengaliDigits(currentYear)} শ্রমিক সাথী`
              : `© ${currentYear} Shromik Sathi`}
          </p>
          <p>{isBn ? 'সকল অধিকার সংরক্ষিত' : 'All rights reserved'}</p>
        </div>

        {/* Permanent Developer Wordmark Credit */}
        <DeveloperCredit tone="onDark" className="mt-4 pt-1" />
      </div>
    </footer>
  );
};

export default LoginFooter;
