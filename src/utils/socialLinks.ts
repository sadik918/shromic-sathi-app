import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  EMPTY_SOCIAL_LINKS,
  SOCIAL_LINKS_DOC_PATH,
  SOCIAL_PLATFORMS,
  SOCIAL_URL_MAX_LENGTH,
  getVisibleSocialPlatforms,
  normalizeSocialUrl,
  sanitizeSocialLinks,
  validateSocialLinksForm,
  type SocialLinks,
  type SocialPlatformKey,
  type SocialPlatformMeta,
} from './socialLinksHelpers';

export {
  EMPTY_SOCIAL_LINKS,
  SOCIAL_LINKS_DOC_PATH,
  SOCIAL_PLATFORMS,
  SOCIAL_URL_MAX_LENGTH,
  getVisibleSocialPlatforms,
  normalizeSocialUrl,
  sanitizeSocialLinks,
  validateSocialLinksForm,
  type SocialLinks,
  type SocialPlatformKey,
  type SocialPlatformMeta,
};

const STORAGE_CACHE_KEY = 'shromik_sathi_social_links_v1';

// Lightweight module-level cache + in-flight deduplication for the login footer
let memoryCache: SocialLinks | null = null;
let hasFetchedFromServer = false;
let inFlightFetch: Promise<SocialLinks> | null = null;

export function readCachedSocialLinksSync(): SocialLinks {
  if (memoryCache) return memoryCache;
  if (typeof window === 'undefined' || !window.localStorage) {
    return EMPTY_SOCIAL_LINKS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return EMPTY_SOCIAL_LINKS;
    const parsed = sanitizeSocialLinks(JSON.parse(raw));
    memoryCache = parsed;
    return parsed;
  } catch {
    return EMPTY_SOCIAL_LINKS;
  }
}

export function writeCachedSocialLinks(links: SocialLinks): void {
  const clean = sanitizeSocialLinks(links);
  memoryCache = clean;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Lightweight one-time cached fetch of settings/socialLinks for the public login footer.
 * Always performs at most one fresh Firestore getDoc per page session (deduplicated),
 * and never throws or blocks page render when offline or when the document does not exist.
 */
export async function fetchSocialLinksCached(forceRefresh = false): Promise<SocialLinks> {
  if (!forceRefresh && hasFetchedFromServer && memoryCache && inFlightFetch === null) {
    return memoryCache;
  }
  if (!forceRefresh && inFlightFetch) {
    return inFlightFetch;
  }

  let run: Promise<SocialLinks> | null = null;
  run = (async (): Promise<SocialLinks> => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'socialLinks'));
      hasFetchedFromServer = true;
      if (!snap.exists()) {
        writeCachedSocialLinks(EMPTY_SOCIAL_LINKS);
        return EMPTY_SOCIAL_LINKS;
      }
      const clean = sanitizeSocialLinks(snap.data());
      writeCachedSocialLinks(clean);
      return clean;
    } catch {
      return readCachedSocialLinksSync();
    } finally {
      if (inFlightFetch === run) {
        inFlightFetch = null;
      }
    }
  })();

  inFlightFetch = run;
  return run;
}

/**
 * Loads settings/socialLinks for the admin editor and seeds it with empty values
 * if the document does not yet exist.
 */
export async function loadSocialLinksForAdmin(): Promise<SocialLinks> {
  const ref = doc(db, 'settings', 'socialLinks');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      try {
        await setDoc(ref, {
          ...EMPTY_SOCIAL_LINKS,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Allow editing empty fields even if seeding fails while offline
      }
      hasFetchedFromServer = true;
      writeCachedSocialLinks(EMPTY_SOCIAL_LINKS);
      return EMPTY_SOCIAL_LINKS;
    }
    const clean = sanitizeSocialLinks(snap.data());
    hasFetchedFromServer = true;
    writeCachedSocialLinks(clean);
    return clean;
  } catch {
    return readCachedSocialLinksSync();
  }
}

export interface SaveSocialLinksResult {
  ok: boolean;
  links?: SocialLinks;
  invalidPlatform?: SocialPlatformKey;
}

/**
 * Validates and persists edited social links to Firestore settings/socialLinks (admin-only per rules)
 * and updates the local cache so the login footer reflects changes immediately.
 */
export async function saveSocialLinks(draft: SocialLinks): Promise<SaveSocialLinksResult> {
  const { links, invalidKeys } = validateSocialLinksForm(draft);
  if (invalidKeys.length > 0) {
    return { ok: false, invalidPlatform: invalidKeys[0] };
  }

  const ref = doc(db, 'settings', 'socialLinks');
  try {
    await setDoc(ref, {
      facebook: links.facebook,
      youtube: links.youtube,
      tiktok: links.tiktok,
      whatsapp: links.whatsapp,
      updatedAt: serverTimestamp(),
    });
    hasFetchedFromServer = true;
    writeCachedSocialLinks(links);
    return { ok: true, links };
  } catch {
    return { ok: false };
  }
}
