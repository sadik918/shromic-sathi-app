export type SocialPlatformKey = 'facebook' | 'youtube' | 'tiktok' | 'whatsapp';

export interface SocialLinks {
  facebook: string;
  youtube: string;
  tiktok: string;
  whatsapp: string;
}

export interface SocialPlatformMeta {
  key: SocialPlatformKey;
  label: string;
  placeholder: string;
}

export const SOCIAL_LINKS_DOC_PATH = 'settings/socialLinks';
export const SOCIAL_URL_MAX_LENGTH = 500;

export const EMPTY_SOCIAL_LINKS: SocialLinks = {
  facebook: '',
  youtube: '',
  tiktok: '',
  whatsapp: '',
};

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
  {
    key: 'facebook',
    label: 'Facebook',
    placeholder: 'https://facebook.com/yourpage',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    placeholder: 'https://youtube.com/@yourchannel',
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    placeholder: 'https://tiktok.com/@yourhandle',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    placeholder: 'https://wa.me/8801XXXXXXXXX',
  },
] as const;

const UNSAFE_PROTOCOL_RE = /^(javascript|data|vbscript|file|blob):/i;
const HTTP_PROTOCOL_RE = /^https?:\/\//i;
const HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/**
 * Normalizes a single social URL input.
 * - Empty string or '#' becomes ''
 * - Rejects unsafe protocols (javascript:, data:, etc.)
 * - Auto-prefixes 'https://' when the admin pastes a bare domain like 'facebook.com/page'
 * - Validates via URL constructor and enforces SOCIAL_URL_MAX_LENGTH
 */
export function normalizeSocialUrl(raw: unknown): { value: string; valid: boolean } {
  if (typeof raw !== 'string') return { value: '', valid: true };
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '#') return { value: '', valid: true };
  if (UNSAFE_PROTOCOL_RE.test(trimmed)) return { value: '', valid: false };

  let candidate = trimmed;
  if (!HTTP_PROTOCOL_RE.test(candidate)) {
    if (HAS_SCHEME_RE.test(candidate)) {
      return { value: '', valid: false };
    }
    candidate = `https://${candidate}`;
  }

  if (candidate.length > SOCIAL_URL_MAX_LENGTH) {
    return { value: '', valid: false };
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { value: '', valid: false };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { value: '', valid: false };
    }
    return { value: candidate, valid: true };
  } catch {
    return { value: '', valid: false };
  }
}

/**
 * Sanitizes raw Firestore or storage data into a safe SocialLinks object.
 * Invalid or unsafe URLs silently resolve to '' so the footer never renders broken or unsafe links.
 */
export function sanitizeSocialLinks(raw: unknown): SocialLinks {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result: SocialLinks = { ...EMPTY_SOCIAL_LINKS };
  for (const { key } of SOCIAL_PLATFORMS) {
    const { value, valid } = normalizeSocialUrl(obj[key]);
    result[key] = valid ? value : '';
  }
  return result;
}

/**
 * Validates admin form input for all four social URLs.
 */
export function validateSocialLinksForm(draft: SocialLinks): {
  links: SocialLinks;
  invalidKeys: SocialPlatformKey[];
} {
  const links: SocialLinks = { ...EMPTY_SOCIAL_LINKS };
  const invalidKeys: SocialPlatformKey[] = [];

  for (const { key } of SOCIAL_PLATFORMS) {
    const { value, valid } = normalizeSocialUrl(draft[key]);
    if (!valid) {
      invalidKeys.push(key);
    } else {
      links[key] = value;
    }
  }

  return { links, invalidKeys };
}

/**
 * Returns only platforms that have a non-empty valid URL.
 */
export function getVisibleSocialPlatforms(
  links: SocialLinks
): Array<SocialPlatformMeta & { href: string }> {
  const safe = sanitizeSocialLinks(links);
  const visible: Array<SocialPlatformMeta & { href: string }> = [];
  for (const platform of SOCIAL_PLATFORMS) {
    const href = safe[platform.key];
    if (href) {
      visible.push({ ...platform, href });
    }
  }
  return visible;
}
