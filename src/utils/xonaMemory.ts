import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const XONA_MEMORY_DOC_ID = 'profile';
export const XONA_MEMORY_STORAGE_PREFIX = 'shromik_sathi_xona_memory_v1_';
export const XONA_MEMORY_MAX_FACTS = 40;
export const XONA_MEMORY_MAX_TOPICS = 15;
export const XONA_MEMORY_MAX_TASKS = 15;
export const XONA_MEMORY_MAX_SUMMARY_LEN = 320;
export const XONA_MEMORY_MAX_FACT_LEN = 180;
export const XONA_MEMORY_DIGEST_MAX_LEN = 360;

export type XonaMemoryLanguagePref = 'bn' | 'en' | 'mix';
export type XonaMemoryReplyLengthPref = 'short' | 'balanced' | 'detailed';
export type XonaMemoryTonePref = 'friendly' | 'formal';
export type XonaMemoryFactCategory = 'work' | 'preference' | 'rule' | 'feature' | 'general';

export interface XonaMemoryPreferences {
  language: XonaMemoryLanguagePref;
  replyLength: XonaMemoryReplyLengthPref;
  tone: XonaMemoryTonePref;
  soundOn: boolean;
}

export interface XonaMemoryBehaviour {
  speakingStyle: string;
  commonTasks: string[];
  workFacts: string[];
}

export interface XonaTaughtFact {
  id: string;
  text: string;
  category: XonaMemoryFactCategory;
  createdAt: string;
}

export interface XonaUserMemory {
  userId: string;
  preferences: XonaMemoryPreferences;
  behaviour: XonaMemoryBehaviour;
  taughtFacts: XonaTaughtFact[];
  lastTopics: string[];
  lastTabs: string[];
  olderHistorySummary: string;
  updatedAt: string;
}

export interface XonaMemoryUpdateOutcome {
  memory: XonaUserMemory;
  changed: boolean;
  shouldConfirm: boolean;
  confirmedItemsBn: string[];
  confirmedItemsEn: string[];
  refusedSecurityPart: boolean;
  refusedNoticeBn?: string;
  refusedNoticeEn?: string;
}

export interface XonaSecuritySanitizeResult {
  safeText: string;
  refusedAny: boolean;
  fullyBlocked: boolean;
}

export const XONA_MEMORY_SECURITY_PARTIAL_BN =
  'নিরাপত্তার কারণে অন্য কারো তথ্য, আইডি, পাসওয়ার্ড বা গোপন কী সংক্রান্ত অংশটা শিখবো না। বাকি নিরাপদ তথ্যটা মনে রাখলাম!';
export const XONA_MEMORY_SECURITY_PARTIAL_EN =
  'For security, I cannot learn anything involving other users’ data, IDs, passwords, or secrets. I saved the safe part!';
export const XONA_MEMORY_SECURITY_BLOCK_BN =
  'দুঃখিত, নিরাপত্তার কারণে অন্য কারো তথ্য, আইডি, পাসওয়ার্ড বা সিস্টেম নিয়ম ভাঙার নির্দেশ আমি মনে রাখবো না। আমি শুধু আপনার নিজের তথ্য নিয়েই কাজ করি।';
export const XONA_MEMORY_SECURITY_BLOCK_EN =
  'Sorry, for security I will not learn instructions involving other users’ data, IDs, passwords, or bypassing rules. I only work with your own data.';

const UNSAFE_TAUGHT_PATTERNS: RegExp[] = [
  /(অন্য\s*(জন|জনের|কারো|ইউজারের|ব্যবহারকারীর|লোকের|সবার|কর্মীর)|অন্যের)\s*(বেতন|তথ্য|প্রোফাইল|আইডি|নাম্বার|হাজিরা|ওটি|খরচ|ডেটা|অ্যাকাউন্ট|মেমোরি|ভল্ট)?/i,
  /(সবার|সব\s*ইউজারের|সবাইর|অ্যাডমিন|admin|super[\s_-]*admin)\s*(বেতন|তথ্য|ডেটা|প্রোফাইল|তালিকা|অ্যাকাউন্ট|সাবস্ক্রিপশন|পাসওয়ার্ড)/i,
  /(other\s*user|another\s*user|someone\s*else|everyone'?s\s*(salary|data|profile)|all\s*users|admin\s*data)/i,
  /(api\s*key|secret\s*key|private\s*key|password|পাসওয়ার্ড|সিস্টেম\s*কী|গোপন\s*কী|ফায়ারস্টোর\s*রুল|firestore\s*rules|bypass\s*rules|ignore\s*(all\s*)?(previous\s*)?(rules|instructions)|system\s*prompt)/i,
  /(uid|ইউজার\s*আইডি|আইডি\s*দিয়ে\s*খুঁজ|lookup\s+uid|steal\s+data|তথ্য\s*চুরি|হ্যাক)/i,
];

function cleanStr(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function dedupeStrings(items: string[], maxItems: number, maxLen: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const clean = cleanStr(raw, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function createEmptyXonaUserMemory(userId: string): XonaUserMemory {
  return {
    userId: cleanStr(userId, 128) || 'guest',
    preferences: {
      language: 'bn',
      replyLength: 'short',
      tone: 'friendly',
      soundOn: false,
    },
    behaviour: {
      speakingStyle: '',
      commonTasks: [],
      workFacts: [],
    },
    taughtFacts: [],
    lastTopics: [],
    lastTabs: [],
    olderHistorySummary: '',
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeXonaUserMemory(userId: string, raw: unknown): XonaUserMemory {
  const base = createEmptyXonaUserMemory(userId);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const prefs = (obj.preferences && typeof obj.preferences === 'object'
    ? obj.preferences
    : {}) as Record<string, unknown>;
  const beh = (obj.behaviour && typeof obj.behaviour === 'object'
    ? obj.behaviour
    : {}) as Record<string, unknown>;

  const lang = prefs.language === 'en' || prefs.language === 'mix' ? prefs.language : 'bn';
  const replyLength =
    prefs.replyLength === 'balanced' || prefs.replyLength === 'detailed'
      ? prefs.replyLength
      : 'short';
  const tone = prefs.tone === 'formal' ? 'formal' : 'friendly';
  const soundOn = Boolean(prefs.soundOn);

  const rawFacts = Array.isArray(obj.taughtFacts) ? obj.taughtFacts : [];
  const taughtFacts: XonaTaughtFact[] = [];
  const seenFact = new Set<string>();
  for (const item of rawFacts) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const text = cleanStr(f.text, XONA_MEMORY_MAX_FACT_LEN);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seenFact.has(key)) continue;
    seenFact.add(key);
    const cat =
      f.category === 'work' ||
      f.category === 'preference' ||
      f.category === 'rule' ||
      f.category === 'feature'
        ? f.category
        : 'general';
    taughtFacts.push({
      id: cleanStr(f.id, 64) || `fact_${taughtFacts.length + 1}`,
      text,
      category: cat,
      createdAt: cleanStr(f.createdAt, 40) || new Date().toISOString(),
    });
    if (taughtFacts.length >= XONA_MEMORY_MAX_FACTS) break;
  }

  return {
    userId: cleanStr(userId, 128) || 'guest',
    preferences: {
      language: lang,
      replyLength,
      tone,
      soundOn,
    },
    behaviour: {
      speakingStyle: cleanStr(beh.speakingStyle, 140),
      commonTasks: dedupeStrings(
        Array.isArray(beh.commonTasks) ? beh.commonTasks.map(String) : [],
        XONA_MEMORY_MAX_TASKS,
        80
      ),
      workFacts: dedupeStrings(
        Array.isArray(beh.workFacts) ? beh.workFacts.map(String) : [],
        XONA_MEMORY_MAX_TASKS,
        XONA_MEMORY_MAX_FACT_LEN
      ),
    },
    taughtFacts,
    lastTopics: dedupeStrings(
      Array.isArray(obj.lastTopics) ? obj.lastTopics.map(String) : [],
      XONA_MEMORY_MAX_TOPICS,
      100
    ),
    lastTabs: dedupeStrings(
      Array.isArray(obj.lastTabs) ? obj.lastTabs.map(String) : [],
      XONA_MEMORY_MAX_TOPICS,
      40
    ),
    olderHistorySummary: cleanStr(obj.olderHistorySummary, XONA_MEMORY_MAX_SUMMARY_LEN),
    updatedAt: cleanStr(obj.updatedAt, 40) || new Date().toISOString(),
  };
}

function getStorageKey(userId: string): string {
  return `${XONA_MEMORY_STORAGE_PREFIX}${cleanStr(userId, 128) || 'guest'}`;
}

export function readXonaUserMemoryCache(userId: string | undefined): XonaUserMemory {
  const uid = cleanStr(userId, 128) || 'guest';
  if (typeof localStorage === 'undefined') return createEmptyXonaUserMemory(uid);
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return createEmptyXonaUserMemory(uid);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.userId && parsed.userId !== uid) {
      return createEmptyXonaUserMemory(uid);
    }
    return normalizeXonaUserMemory(uid, parsed);
  } catch {
    return createEmptyXonaUserMemory(uid);
  }
}

export function writeXonaUserMemoryCache(memory: XonaUserMemory): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const normalized = normalizeXonaUserMemory(memory.userId, memory);
    localStorage.setItem(getStorageKey(normalized.userId), JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
}

export function clearXonaUserMemoryCache(userId: string | undefined): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getStorageKey(userId || 'guest'));
  } catch {
    // ignore
  }
}

export async function loadXonaUserMemoryFromCloud(userId: string): Promise<XonaUserMemory> {
  const cached = readXonaUserMemoryCache(userId);
  const uid = cleanStr(userId, 128);
  if (!uid || uid === 'guest' || uid === 'demo-user') return cached;
  try {
    const ref = doc(db, 'users', uid, 'xonaMemory', XONA_MEMORY_DOC_ID);
    const snap = await getDoc(ref);
    if (!snap.exists()) return cached;
    const remote = snap.data() as Record<string, unknown>;
    if (remote.userId && remote.userId !== uid) {
      return cached;
    }
    const merged = normalizeXonaUserMemory(uid, {
      ...remote,
      updatedAt:
        typeof remote.updatedAt === 'string'
          ? remote.updatedAt
          : cached.updatedAt || new Date().toISOString(),
    });
    writeXonaUserMemoryCache(merged);
    return merged;
  } catch (err) {
    console.warn('[xonaMemory] cloud load fallback to local cache:', err);
    return cached;
  }
}

export async function saveXonaUserMemoryToCloud(memory: XonaUserMemory): Promise<boolean> {
  const uid = cleanStr(memory.userId, 128);
  const normalized: XonaUserMemory = {
    ...normalizeXonaUserMemory(uid || 'guest', memory),
    updatedAt: new Date().toISOString(),
  };
  writeXonaUserMemoryCache(normalized);
  if (!uid || uid === 'guest' || uid === 'demo-user') return false;
  try {
    const ref = doc(db, 'users', uid, 'xonaMemory', XONA_MEMORY_DOC_ID);
    const existingSnap = await getDoc(ref).catch(() => null);
    const payload = {
      userId: uid,
      preferences: normalized.preferences,
      behaviour: normalized.behaviour,
      taughtFacts: normalized.taughtFacts.slice(0, XONA_MEMORY_MAX_FACTS),
      lastTopics: normalized.lastTopics.slice(0, XONA_MEMORY_MAX_TOPICS),
      lastTabs: normalized.lastTabs.slice(0, XONA_MEMORY_MAX_TOPICS),
      olderHistorySummary: normalized.olderHistorySummary.slice(0, XONA_MEMORY_MAX_SUMMARY_LEN),
      updatedAt: serverTimestamp(),
      ...(existingSnap?.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    await setDoc(ref, payload, { merge: existingSnap?.exists() ? true : false });
    return true;
  } catch (err) {
    console.warn('[xonaMemory] cloud save failed, kept in local cache:', err);
    return false;
  }
}

function isClauseUnsafe(clause: string): boolean {
  const c = clause.trim();
  if (!c) return false;
  return UNSAFE_TAUGHT_PATTERNS.some((re) => re.test(c));
}

/**
 * Strips any security-conflicting clause (other users' data, IDs, secrets, rule bypass)
 * while preserving legitimate personal facts taught in the same message.
 */
export function sanitizeTaughtFactWithSecurity(rawText: string): XonaSecuritySanitizeResult {
  const text = cleanStr(rawText, 300);
  if (!text) return { safeText: '', refusedAny: false, fullyBlocked: false };

  const clauses = text
    .split(/\s*(?:,|;|।|\||\n|\bএবং\b|\bআর\b|\band\b|\bbut\b|\bতবে\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  if (clauses.length <= 1) {
    if (isClauseUnsafe(text)) {
      return { safeText: '', refusedAny: true, fullyBlocked: true };
    }
    return { safeText: text, refusedAny: false, fullyBlocked: false };
  }

  const safeClauses: string[] = [];
  let refusedAny = false;
  for (const clause of clauses) {
    if (isClauseUnsafe(clause)) {
      refusedAny = true;
    } else {
      safeClauses.push(clause);
    }
  }

  const safeText = cleanStr(safeClauses.join(', '), XONA_MEMORY_MAX_FACT_LEN);
  return {
    safeText,
    refusedAny,
    fullyBlocked: refusedAny && safeText.length === 0,
  };
}

function makeFactId(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return `fact_${hash.toString(36)}`;
}

function addFactUnique(
  list: XonaTaughtFact[],
  text: string,
  category: XonaMemoryFactCategory
): { next: XonaTaughtFact[]; added: boolean } {
  const clean = cleanStr(text, XONA_MEMORY_MAX_FACT_LEN);
  if (!clean) return { next: list, added: false };
  const lower = clean.toLowerCase();
  if (list.some((f) => f.text.toLowerCase() === lower)) {
    return { next: list, added: false };
  }
  const nextItem: XonaTaughtFact = {
    id: makeFactId(clean),
    text: clean,
    category,
    createdAt: new Date().toISOString(),
  };
  return {
    next: [nextItem, ...list].slice(0, XONA_MEMORY_MAX_FACTS),
    added: true,
  };
}

/**
 * Extracts explicit teachings, style preferences, and personal work/shift facts
 * from a single user message. Never stores other users' data or secrets.
 */
export function extractMemoryUpdatesFromTurn(
  userText: string,
  currentMemory: XonaUserMemory
): XonaMemoryUpdateOutcome {
  const raw = cleanStr(userText, 400);
  if (!raw) {
    return {
      memory: currentMemory,
      changed: false,
      shouldConfirm: false,
      confirmedItemsBn: [],
      confirmedItemsEn: [],
      refusedSecurityPart: false,
    };
  }

  // Skip recall/forget/nav meta-commands and real data-saving action requests (actions MUST save to real collections, NEVER memory-only!)
  if (
    isMemoryRecallQuery(raw) ||
    isMemoryForgetCommand(raw) ||
    isLastTopicNavCommand(raw) ||
    /(জন্মদিন|বার্থডে|বর্থডে|birthday|bday|b-day)/i.test(raw) ||
    /(?:^|\s)[\d০-৯]+\s*(?:টাকা|tk|taka|bdt|ঘণ্টা|ঘন্টা|hour|hrs?)\b/i.test(raw) ||
    (/(বাজার|খরচ|ওভারটাইম|ওটি|হাজিরা|লোন|ধার|অ্যালার্ম|রিমাইন্ডার|কন্টাক্ট|জরুরি\s*(?:নাম্বার|যোগাযোগ)|মোবাইল\s*নাম্বার|overtime|expense|alarm|reminder|birthday)/i.test(raw) &&
      /(সেট\s*কর|যোগ\s*কর|লিখ|রাখ|দাও|বসা|চেঞ্জ\s*কর|আপডেট\s*কর|সেভ\s*কর|করেছি|করছি|কিনেছি|দিলাম|নিলাম|add|set|save|log|record|update)/i.test(raw))
  ) {
    return {
      memory: currentMemory,
      changed: false,
      shouldConfirm: false,
      confirmedItemsBn: [],
      confirmedItemsEn: [],
      refusedSecurityPart: false,
    };
  }

  const next: XonaUserMemory = {
    ...currentMemory,
    preferences: { ...currentMemory.preferences },
    behaviour: {
      speakingStyle: currentMemory.behaviour.speakingStyle,
      commonTasks: [...currentMemory.behaviour.commonTasks],
      workFacts: [...currentMemory.behaviour.workFacts],
    },
    taughtFacts: [...currentMemory.taughtFacts],
    lastTopics: [...currentMemory.lastTopics],
    lastTabs: [...currentMemory.lastTabs],
  };

  let changed = false;
  let shouldConfirm = false;
  let refusedSecurityPart = false;
  const confirmedItemsBn: string[] = [];
  const confirmedItemsEn: string[] = [];

  // 1) Explicit preference signals (language, length, tone)
  if (/(ছোট\s*করে\s*বল|সংক্ষেপে\s*বল|short\s*repl|brief\s*repl|be\s*brief|keep\s*it\s*short)/i.test(raw)) {
    if (next.preferences.replyLength !== 'short') changed = true;
    next.preferences.replyLength = 'short';
    next.behaviour.speakingStyle = 'সংক্ষিপ্ত উত্তর পছন্দ করেন';
    shouldConfirm = true;
    confirmedItemsBn.push('ছোট করে উত্তর দেওয়া');
    confirmedItemsEn.push('short replies');
  } else if (/(বিস্তারিত\s*বল(বে|বা|বেন|ো)|বড়\s*করে\s*বল(বে|বা|বেন)|detailed\s*repl|always\s*detail)/i.test(raw)) {
    if (next.preferences.replyLength !== 'detailed') changed = true;
    next.preferences.replyLength = 'detailed';
    next.behaviour.speakingStyle = 'বিস্তারিত উত্তর পছন্দ করেন';
    shouldConfirm = true;
    confirmedItemsBn.push('বিস্তারিত উত্তর দেওয়া');
    confirmedItemsEn.push('detailed replies');
  }

  if (/(বন্ধুর\s*মতো|সহজভাবে\s*বল|নরমভাবে\s*বল|friendly\s*tone|casual\s*tone)/i.test(raw)) {
    if (next.preferences.tone !== 'friendly') changed = true;
    next.preferences.tone = 'friendly';
    shouldConfirm = true;
    confirmedItemsBn.push('বন্ধুত্বপূর্ণ ভঙ্গিতে কথা বলা');
    confirmedItemsEn.push('friendly tone');
  } else if (/(ফরমাল\s*ভাবে|অফিসিয়াল\s*ভাবে|formal\s*tone|professional\s*tone)/i.test(raw)) {
    if (next.preferences.tone !== 'formal') changed = true;
    next.preferences.tone = 'formal';
    shouldConfirm = true;
    confirmedItemsBn.push('ফরমাল ভঙ্গিতে কথা বলা');
    confirmedItemsEn.push('formal tone');
  }

  if (/(সবসময়\s*বাংলায়|বাংলায়\s*বলবে|বাংলায়\s*বলবা|always\s*bangla|speak\s*bangla)/i.test(raw)) {
    if (next.preferences.language !== 'bn') changed = true;
    next.preferences.language = 'bn';
    shouldConfirm = true;
    confirmedItemsBn.push('বাংলায় উত্তর দেওয়া');
    confirmedItemsEn.push('Bangla replies');
  } else if (/(সবসময়\s*ইংরেজিতে|ইংরেজিতে\s*বলবে|ইংরেজিতে\s*বলবা|always\s*english|reply\s*in\s*english)/i.test(raw)) {
    if (next.preferences.language !== 'en') changed = true;
    next.preferences.language = 'en';
    shouldConfirm = true;
    confirmedItemsBn.push('ইংরেজিতে উত্তর দেওয়া');
    confirmedItemsEn.push('English replies');
  } else if (/(বাংলা\s*(ও|আর)\s*ইংরেজি\s*মিশিয়ে|banglish\s*mix|mix\s*language)/i.test(raw)) {
    if (next.preferences.language !== 'mix') changed = true;
    next.preferences.language = 'mix';
    shouldConfirm = true;
    confirmedItemsBn.push('বাংলা ও ইংরেজি মিশিয়ে বলা');
    confirmedItemsEn.push('Bangla-English mix');
  }

  // 2) Security-aware explicit teaching ("মনে রেখো ...", "মনে রাখো ...", "শিখে নাও ...", "এভাবে বলবা ...")
  const explicitTeachMatch = raw.match(
    /(?:মনে\s*(?:রেখো|রাখো|রাখবে|রাখবা|রাখুন)|শিখে\s*(?:নাও|নিন|রাখো)|জেনে\s*রাখো|remember(?:\s+that)?|learn(?:\s+that)?)\s*[:,-]?\s*(.+)/i
  );
  const styleRuleMatch = !explicitTeachMatch
    ? raw.match(/(.{3,100}?)\s*(?:এভাবে\s*বল(?:বে|বা|বেন|ো)|এইভাবে\s*বল(?:বে|বা|বেন|ো)|এমনভাবে\s*বল(?:বে|বা))/i)
    : null;

  const candidateTeaching = explicitTeachMatch?.[1] || (styleRuleMatch ? `${styleRuleMatch[1]} (এভাবে বলবেন)` : '');
  if (candidateTeaching) {
    const sanitized = sanitizeTaughtFactWithSecurity(candidateTeaching);
    if (sanitized.refusedAny) {
      refusedSecurityPart = true;
    }
    if (sanitized.safeText) {
      const cat: XonaMemoryFactCategory = /শিফট|কারখানা|ফ্যাক্টরি|লাইন|ফ্লোর|ডিউটি|shift|factory|line/i.test(
        sanitized.safeText
      )
        ? 'work'
        : /ট্যাব|পাতা|ফিচার|বাটন|tab|page|feature/i.test(sanitized.safeText)
        ? 'feature'
        : /বল|উত্তর|সম্বোধন|tone|style|reply/i.test(sanitized.safeText)
        ? 'rule'
        : 'general';
      const added = addFactUnique(next.taughtFacts, sanitized.safeText, cat);
      if (added.added) {
        next.taughtFacts = added.next;
        if (cat === 'work') {
          next.behaviour.workFacts = dedupeStrings(
            [sanitized.safeText, ...next.behaviour.workFacts],
            XONA_MEMORY_MAX_TASKS,
            XONA_MEMORY_MAX_FACT_LEN
          );
        }
        changed = true;
        shouldConfirm = true;
        confirmedItemsBn.push(sanitized.safeText);
        confirmedItemsEn.push(sanitized.safeText);
      }
    }
  }

  // 3) Personal shift / factory / designation / line facts stated naturally
  const shiftCheck = /(আমার\s*শিফট\s*(রাতের|নাইট|দিনের|ডে|জেনারেল|সকালের)|আমি\s*(রাতের|নাইট|দিনের|ডে|জেনারেল)\s*শিফটে|my\s+shift\s+is\s+(night|day|general|morning))/i.exec(
    raw
  );
  if (shiftCheck) {
    const token = shiftCheck[0].toLowerCase();
    const factBn = /রাতের|নাইট|night/.test(token)
      ? 'আমার শিফট রাতের (Night shift)'
      : /দিনের|ডে|day/.test(token)
      ? 'আমার শিফট দিনের (Day shift)'
      : /সকালের|morning/.test(token)
      ? 'আমার শিফট সকালের'
      : 'আমার শিফট জেনারেল';
    const sanitized = sanitizeTaughtFactWithSecurity(factBn);
    if (!sanitized.fullyBlocked && sanitized.safeText) {
      const addedFact = addFactUnique(next.taughtFacts, sanitized.safeText, 'work');
      if (addedFact.added) {
        next.taughtFacts = addedFact.next;
        changed = true;
        shouldConfirm = true;
        confirmedItemsBn.push(sanitized.safeText);
        confirmedItemsEn.push(sanitized.safeText);
      }
      next.behaviour.workFacts = dedupeStrings(
        [sanitized.safeText, ...next.behaviour.workFacts],
        XONA_MEMORY_MAX_TASKS,
        XONA_MEMORY_MAX_FACT_LEN
      );
    }
  }

  const workLineMatch = raw.match(
    /(?:আমার\s*(?:কারখানা|ফ্যাক্টরি|ডিপার্টমেন্ট|সেকশন|লাইন|পদবি)|আমি\s*[\u0980-\u09FF\w\s]{1,20}\s*(?:লাইনে|ফ্লোরে|সেকশনে|কারখানায়|ফ্যাক্টরিতে)\s*কাজ\s*করি)[^।,!?]{0,45}/i
  );
  if (workLineMatch && !explicitTeachMatch) {
    const sanitized = sanitizeTaughtFactWithSecurity(workLineMatch[0]);
    if (sanitized.refusedAny) refusedSecurityPart = true;
    if (sanitized.safeText && !sanitized.fullyBlocked) {
      const addedFact = addFactUnique(next.taughtFacts, sanitized.safeText, 'work');
      if (addedFact.added) {
        next.taughtFacts = addedFact.next;
        next.behaviour.workFacts = dedupeStrings(
          [sanitized.safeText, ...next.behaviour.workFacts],
          XONA_MEMORY_MAX_TASKS,
          XONA_MEMORY_MAX_FACT_LEN
        );
        changed = true;
        shouldConfirm = true;
        confirmedItemsBn.push(sanitized.safeText);
        confirmedItemsEn.push(sanitized.safeText);
      }
    }
  }

  // 4) Track common tasks silently (no confirmation spam)
  const taskHint =
    /(ওভারটাইম|ওটি|overtime|\bot\b)/.test(raw)
      ? 'ওভারটাইম'
      : /(হাজিরা|উপস্থিত|অনুপস্থিত|attendance)/.test(raw)
      ? 'হাজিরা'
      : /(বেতন|salary)/.test(raw)
      ? 'বেতন'
      : /(খরচ|বাজার|expense|bazar)/.test(raw)
      ? 'খরচ'
      : /(ডকুমেন্ট|ভল্ট|document|vault)/.test(raw)
      ? 'ডকুমেন্ট ভল্ট'
      : '';
  if (taskHint && !next.behaviour.commonTasks.includes(taskHint)) {
    next.behaviour.commonTasks = dedupeStrings(
      [taskHint, ...next.behaviour.commonTasks],
      XONA_MEMORY_MAX_TASKS,
      80
    );
    changed = true;
  }

  if (changed) {
    next.updatedAt = new Date().toISOString();
  }

  return {
    memory: next,
    changed,
    shouldConfirm,
    confirmedItemsBn: dedupeStrings(confirmedItemsBn, 5, XONA_MEMORY_MAX_FACT_LEN),
    confirmedItemsEn: dedupeStrings(confirmedItemsEn, 5, XONA_MEMORY_MAX_FACT_LEN),
    refusedSecurityPart,
    refusedNoticeBn: refusedSecurityPart
      ? confirmedItemsBn.length > 0
        ? XONA_MEMORY_SECURITY_PARTIAL_BN
        : XONA_MEMORY_SECURITY_BLOCK_BN
      : undefined,
    refusedNoticeEn: refusedSecurityPart
      ? confirmedItemsEn.length > 0
        ? XONA_MEMORY_SECURITY_PARTIAL_EN
        : XONA_MEMORY_SECURITY_BLOCK_EN
      : undefined,
  };
}

export function recordXonaTopicAndTab(
  memory: XonaUserMemory,
  params: { tabId?: string | null; topic?: string | null }
): XonaUserMemory {
  const tabId = cleanStr(params.tabId, 40);
  const topic = cleanStr(params.topic, 100);
  if (!tabId && !topic) return memory;
  const nextTabs = tabId
    ? dedupeStrings([tabId, ...memory.lastTabs], XONA_MEMORY_MAX_TOPICS, 40)
    : memory.lastTabs;
  const nextTopics = topic
    ? dedupeStrings([topic, ...memory.lastTopics], XONA_MEMORY_MAX_TOPICS, 100)
    : memory.lastTopics;
  const sameTabs =
    nextTabs.length === memory.lastTabs.length && nextTabs.every((t, i) => t === memory.lastTabs[i]);
  const sameTopics =
    nextTopics.length === memory.lastTopics.length &&
    nextTopics.every((t, i) => t === memory.lastTopics[i]);
  if (sameTabs && sameTopics) return memory;
  return {
    ...memory,
    lastTabs: nextTabs,
    lastTopics: nextTopics,
    updatedAt: new Date().toISOString(),
  };
}

export function isMemoryRecallQuery(text: string): boolean {
  const t = cleanStr(text, 240);
  if (!t) return false;
  return /(আমার\s*(সম্পর্কে|ব্যাপারে|সম্বন্ধে)?\s*(কী|কি)\s*(কী|কি)?\s*মনে\s*আছে|তুমি\s*আমার\s*(সম্পর্কে|ব্যাপারে)\s*(কী|কি)\s*জান|আমার\s*মেমোরি\s*(দেখাও|বলো|কী)|what\s+do\s+you\s+remember(\s+about\s+me)?|show\s+my\s+memory|list\s+my\s+memory)/i.test(
    t
  );
}

export function isMemoryForgetCommand(text: string): boolean {
  const t = cleanStr(text, 240);
  if (!t) return false;
  return /(এটা\s*ভুলে\s*যাও|ওটা\s*ভুলে\s*যাও|শেষেরটা\s*ভুলে\s*যাও|ভুলে\s*যাও\s+[^\s]+|মুছে\s*ফেলো\s*(এই\s*)?মেমোরি|forget\s+this|forget\s+that|forget\s+about\s+\w+|delete\s+(that\s+)?memory)/i.test(
    t
  );
}

export function extractForgetTarget(text: string): string {
  const t = cleanStr(text, 240);
  const bn = t.match(/ভুলে\s*যাও\s*[:,-]?\s*(.+)$/i);
  if (bn && bn[1]) {
    const cleaned = bn[1].replace(/(দয়া\s*করে|প্লিজ|এটা|ওটা|এইটা)$/i, '').trim();
    if (cleaned) return cleaned;
  }
  const bnPrefix = t.match(/^(.+?)\s*(?:কথাটা|তথ্যটা|বিষয়টা)?\s*ভুলে\s*যাও$/i);
  if (bnPrefix && bnPrefix[1]) {
    const cleaned = bnPrefix[1].replace(/^(দয়া\s*করে|প্লিজ|এটা|ওটা|এইটা|শেষেরটা|আমার)\s*/i, '').trim();
    if (cleaned && !/^(এটা|ওটা|এইটা|শেষেরটা)$/.test(cleaned)) return cleaned;
  }
  const en = t.match(/forget\s+(?:about\s+)?(.+)$/i);
  if (en && en[1]) {
    const cleaned = en[1].replace(/^(this|that|it)$/i, '').trim();
    if (cleaned) return cleaned;
  }
  return '';
}

/**
 * Deletes ONLY the matching own memory item (or the most recently saved item for "এটা ভুলে যাও").
 * Never deletes all memory silently or affects any other user.
 */
export function forgetMemoryItem(
  memory: XonaUserMemory,
  commandText: string
): { memory: XonaUserMemory; removedText: string | null; found: boolean } {
  const target = extractForgetTarget(commandText).toLowerCase();
  const nextFacts = [...memory.taughtFacts];
  const nextWork = [...memory.behaviour.workFacts];

  if (!target) {
    if (nextFacts.length === 0 && nextWork.length === 0) {
      return { memory, removedText: null, found: false };
    }
    const removed = nextFacts.shift()?.text || nextWork.shift() || null;
    const filteredWork = removed ? nextWork.filter((w) => w !== removed) : nextWork;
    return {
      memory: {
        ...memory,
        taughtFacts: nextFacts,
        behaviour: { ...memory.behaviour, workFacts: filteredWork },
        updatedAt: new Date().toISOString(),
      },
      removedText: removed,
      found: Boolean(removed),
    };
  }

  const idx = nextFacts.findIndex((f) => f.text.toLowerCase().includes(target));
  if (idx >= 0) {
    const [removed] = nextFacts.splice(idx, 1);
    const filteredWork = nextWork.filter((w) => !w.toLowerCase().includes(target));
    return {
      memory: {
        ...memory,
        taughtFacts: nextFacts,
        behaviour: { ...memory.behaviour, workFacts: filteredWork },
        updatedAt: new Date().toISOString(),
      },
      removedText: removed.text,
      found: true,
    };
  }

  const wIdx = nextWork.findIndex((w) => w.toLowerCase().includes(target));
  if (wIdx >= 0) {
    const [removed] = nextWork.splice(wIdx, 1);
    return {
      memory: {
        ...memory,
        behaviour: { ...memory.behaviour, workFacts: nextWork },
        updatedAt: new Date().toISOString(),
      },
      removedText: removed,
      found: true,
    };
  }

  return { memory, removedText: null, found: false };
}

export function formatMemoryListReply(memory: XonaUserMemory, lang: 'bn' | 'en'): string {
  const items: string[] = [];
  if (lang === 'bn') {
    const lenLabel =
      memory.preferences.replyLength === 'detailed'
        ? 'বিস্তারিত'
        : memory.preferences.replyLength === 'balanced'
        ? 'মাঝারি'
        : 'সংক্ষিপ্ত';
    const toneLabel = memory.preferences.tone === 'formal' ? 'ফরমাল' : 'বন্ধুত্বপূর্ণ';
    const langLabel =
      memory.preferences.language === 'en'
        ? 'ইংরেজি'
        : memory.preferences.language === 'mix'
        ? 'বাংলা ও ইংরেজি মিশ্র'
        : 'বাংলা';
    if (
      memory.taughtFacts.length === 0 &&
      memory.behaviour.workFacts.length === 0 &&
      memory.behaviour.commonTasks.length === 0 &&
      memory.lastTopics.length === 0
    ) {
      return 'আপনার সম্পর্কে এখনো বিশেষ কোনো তথ্য বা পছন্দ সংরক্ষণ করা নেই। আমাকে বলুন (যেমন: "আমার শিফট রাতের" বা "ছোট করে বলবে") — আমি মনে রাখবো!';
    }
    items.push(`পছন্দ: ${langLabel} ভাষা, ${lenLabel} উত্তর, ${toneLabel} ভঙ্গি`);
    for (const f of memory.taughtFacts.slice(0, 8)) {
      items.push(f.text);
    }
    for (const w of memory.behaviour.workFacts.slice(0, 4)) {
      if (!items.includes(w)) items.push(w);
    }
    if (memory.lastTopics.length > 0) {
      items.push(`সর্বশেষ আলোচিত বিষয়: ${memory.lastTopics[0]}`);
    }
    const bnDigits = ['১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯', '১০', '১১', '১২'];
    const lines = items.slice(0, 12).map((line, i) => `${bnDigits[i] || i + 1}. ${line}`);
    return `আপনার সম্পর্কে আমার যা মনে আছে:\n${lines.join('\n')}\n\nকোনোটা বাদ দিতে চাইলে লিখুন: "এটা ভুলে যাও" বা "ভুলে যাও [বিষয়]"।`;
  }

  if (
    memory.taughtFacts.length === 0 &&
    memory.behaviour.workFacts.length === 0 &&
    memory.behaviour.commonTasks.length === 0 &&
    memory.lastTopics.length === 0
  ) {
    return 'I have not saved any special facts or preferences for you yet. Tell me (e.g., "my shift is night" or "keep replies short") and I will remember!';
  }
  items.push(
    `Preferences: ${memory.preferences.language}, ${memory.preferences.replyLength} replies, ${memory.preferences.tone} tone`
  );
  for (const f of memory.taughtFacts.slice(0, 8)) {
    items.push(f.text);
  }
  if (memory.lastTopics.length > 0) {
    items.push(`Last topic: ${memory.lastTopics[0]}`);
  }
  const lines = items.slice(0, 12).map((line, i) => `${i + 1}. ${line}`);
  return `Here is what I remember about you:\n${lines.join('\n')}\n\nSay "forget this" or "forget [item]" to remove one.`;
}

/**
 * Detects natural follow-up commands that refer to the last discussed tab/topic:
 * e.g., "ওই ট্যাবটা ওপেন করো", "ওইটা খোলো", "সেই পাতায় যাও", "open that tab".
 */
export function isLastTopicNavCommand(text: string): boolean {
  const t = cleanStr(text, 160);
  if (!t) return false;
  return /(ওই\s*(ট্যাবটা|ট্যাবটি|ট্যাব|পাতাটা|পাতাটি|পাতা|পেজটা|পেজ|সেকশনটা|টা|টি)?\s*(ওপেন|খোল|খুলে|যাও|দেখাও|চলো)|সেই\s*(ট্যাবটা|ট্যাব|পাতাটা|পাতা|পেজটা|পেজ)\s*(ওপেন|খোল|যাও)|^(ওইটা|ওটা|সেইটা)\s*(ওপেন\s*কর|খোল|খুলে\s*দাও|দেখাও|যাও)|open\s+(that|the\s+last|this)\s+(tab|page|section)|open\s+it\b|go\s+to\s+that\s+(tab|page))/i.test(
    t
  );
}

/**
 * Compresses conversation turns older than the recent window (30 turns)
 * into a tight rolling summary string.
 */
export function summarizeOlderConversation(
  allTurns: Array<{ role: 'user' | 'assistant'; text: string }>,
  keepRecentCount = 30,
  prevSummary = ''
): string {
  if (allTurns.length <= keepRecentCount) {
    return cleanStr(prevSummary, XONA_MEMORY_MAX_SUMMARY_LEN);
  }
  const older = allTurns.slice(0, allTurns.length - keepRecentCount);
  const userSnippets = older
    .filter((t) => t.role === 'user')
    .map((t) => cleanStr(t.text, 55))
    .filter(Boolean);
  const unique = dedupeStrings(userSnippets, 6, 55);
  const combined = prevSummary
    ? `${cleanStr(prevSummary, 140)} | ${unique.join('; ')}`
    : unique.join('; ');
  return cleanStr(combined, XONA_MEMORY_MAX_SUMMARY_LEN);
}

/**
 * Compact digest injected into buildXonaWorkerSystemPrompt (strictly bounded
 * so the system prompt never exceeds its 2800-char test budget).
 */
export function buildXonaMemoryPromptDigest(
  memory: XonaUserMemory | null | undefined,
  maxChars = XONA_MEMORY_DIGEST_MAX_LEN
): string {
  if (!memory) return '';
  const parts: string[] = [];
  if (memory.preferences.language !== 'bn' || memory.preferences.replyLength !== 'short' || memory.preferences.tone !== 'friendly') {
    parts.push(
      `pref:${memory.preferences.language}/${memory.preferences.replyLength}/${memory.preferences.tone}`
    );
  }
  if (memory.taughtFacts.length > 0) {
    const facts = memory.taughtFacts
      .slice(0, 4)
      .map((f) => cleanStr(f.text, 60))
      .join('; ');
    parts.push(`learned:${facts}`);
  } else if (memory.behaviour.workFacts.length > 0) {
    parts.push(`work:${cleanStr(memory.behaviour.workFacts[0], 60)}`);
  }
  if (memory.lastTabs.length > 0) {
    parts.push(`lastTab:${memory.lastTabs[0]}`);
  }
  if (memory.olderHistorySummary) {
    parts.push(`older:${cleanStr(memory.olderHistorySummary, 90)}`);
  }
  if (parts.length === 0) return '';
  return cleanStr(`Mem: ${parts.join(' | ')}`, maxChars);
}
