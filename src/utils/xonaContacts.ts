/**
 * Fuzzy Bangla / English / Banglish contact search for জোনা (Xona).
 * Searches the signed-in user's saved WorkerContact list (including Google-synced entries).
 * Strictly avoids hijacking govt helpline (16357/999) or guide/law questions.
 * Pure helper — safe for both client and Node unit tests.
 */
import type { WorkerContact, WorkerContactCategory } from '../types';

export interface XonaContactSearchResult {
  isContactQuery: boolean;
  matches: WorkerContact[];
  queryTerm: string;
}

const ROLE_SYNONYMS: Record<WorkerContactCategory, string[]> = {
  supervisor: [
    'supervisor',
    'sup',
    'suprvisor',
    'সুপারভাইজার',
    'সুপার ভাইজার',
    'সুপারভাইসার',
    'সুপারভাইজারের',
    'সুপারভাইজর',
    'supervisor er',
    'supervisorer',
  ],
  line_chief: [
    'line chief',
    'linechief',
    'chief',
    'লাইন চিফ',
    'লাইনচিফ',
    'লাইন ইনচার্জ',
    'line incharge',
    'incharge',
    'ইনচার্জ',
    'line chief er',
  ],
  production_manager: [
    'production manager',
    'manager',
    'pm',
    'ম্যানেজার',
    'প্রোডাকশন ম্যানেজার',
    'পিএম',
    'বস',
    'boss',
    'sir',
    'স্যার',
  ],
  hr_admin: [
    'hr',
    'admin',
    'human resource',
    'এইচআর',
    'এইচ আর',
    'অ্যাডমিন',
    'এডমিন',
    'অফিস',
    'office',
    'hr er',
  ],
  security: [
    'security',
    'guard',
    'gate',
    'সিকিউরিটি',
    'গার্ড',
    'নিরাপত্তা',
    'দারোয়ান',
    'দারোয়ান',
    'গেট',
  ],
  coworker: [
    'coworker',
    'co-worker',
    'colleague',
    'operator',
    'helper',
    'সহকর্মী',
    'সহকর্মি',
    'অপারেটর',
    'হেল্পার',
    'বন্ধু',
    'friend',
  ],
  emergency: [
    'emergency',
    'জরুরি',
    'জরুরী',
    'অ্যাম্বুলেন্স',
    'ambulance',
    'ফায়ার',
    'ফায়ার',
    'পুলিশ',
    'police',
    'মেডিকেল',
    'medical',
  ],
  other: ['অন্যান্য', 'other'],
  google: ['google', 'গুগল'],
};

const CONTACT_INTENT_RE =
  /(নম্বর|নাম্বার|নামবার|ফোন|মোবাইল|কন্টাক্ট|যোগাযোগ|হোয়াটসঅ্যাপ|হোয়াটসঅ্যাপ|ওয়াটসঅ্যাপ|হোয়াটস্যাপ|কল\s*কর|কল\s*দাও|কল\s*দিব|কল\s*দেবো|ফোন\s*কর|ফোন\s*দাও|phone|number|num|no\.?\s*$|mobile|contact|contacts|call|whatsapp|wa\.me|reach|dial)/i;

const HELPLINE_OR_GUIDE_EXCLUDE_RE =
  /(16357|১৬৩৫৭|999|৯৯৯|হেল্পলাইন|helpline|সরকারি|শ্রমিক\s*হেল্প|জরুরি\s*সেবা|আইনি\s*সহায়তা|আইনি\s*সহায়তা|legal\s*aid|কীভাবে|কিভাবে|কী\s*করে|কি\s*করে|কেমনে|how\s*to|how\s*do|how\s*does|what\s*is|কী\s*ট্যাব|এই\s*tab|এই\s*ট্যাব|গুগল\s*সিঙ্ক|google\s*sync|কন্টাক্ট\s*বুক\s*কী|প্রোফাইল|profile|বসাও|বসিয়ে|বসিয়ে|যোগ\s*কর|অ্যাড\s*কর|এড\s*কর|সেট\s*কর|আপডেট\s*কর|চেঞ্জ\s*কর|বদলা|পরিবর্তন\s*কর|save\s*my|update\s*my|set\s*my|change\s*my|add\s*my|সাবস্ক্রিপশন|trxid|ওভারটাইম|overtime|বেতন|salary|হাজিরা|attendance|রিমাইন্ডার|reminder|অ্যালার্ম|alarm|আইন|law|মজুরি|wage|বোনাস|bonus|ছুটি|leave|সাপোর্ট|support|অ্যাডমিন\s*সাপোর্ট|admin\s*secret|api\s*key|firestore\s*rule|সিকিউরিটি\s*রুল|বাইপাস|হ্যাক|bypass|hack)/i;

const SEARCH_NOISE_WORDS = new Set([
  'আমার',
  'আমাকে',
  'একটু',
  'প্লিজ',
  'please',
  'plz',
  'দাও',
  'দিন',
  'দেন',
  'দেখ',
  'দেখাও',
  'দেখান',
  'খুঁজে',
  'খুজে',
  'খুঁজো',
  'খুজো',
  'খুঁজি',
  'বের',
  'কর',
  'করো',
  'করুন',
  'করব',
  'করবো',
  'দিব',
  'দেবো',
  'পাওয়া',
  'পাওয়া',
  'যাবে',
  'কোথায়',
  'কোথায়',
  'কত',
  'কি',
  'কী',
  'এর',
  'র',
  'টা',
  'টি',
  'ভাই',
  'ভাইয়ের',
  'ভাইয়ের',
  'আপা',
  'আপার',
  'স্যার',
  'স্যারের',
  'ম্যাডাম',
  'find',
  'search',
  'lookup',
  'look',
  'up',
  'show',
  'give',
  'me',
  'my',
  'the',
  'of',
  'er',
  'number',
  'num',
  'no',
  'phone',
  'mobile',
  'contact',
  'contacts',
  'call',
  'dial',
  'whatsapp',
  'wa',
  'message',
  'msg',
  'to',
  'কে',
  'নম্বর',
  'নাম্বার',
  'নামবার',
  'নম্বরটা',
  'নাম্বারটা',
  'ফোন',
  'মোবাইল',
  'কন্টাক্ট',
  'যোগাযোগ',
  'হোয়াটসঅ্যাপ',
  'হোয়াটসঅ্যাপ',
  'ওয়াটসঅ্যাপ',
  'হোয়াটস্যাপ',
  'কল',
  'করতে',
  'চাই',
  'লাগবে',
  'দরকার',
  'আছে',
  'need',
  'want',
]);

/** Converts Bengali digits (০-৯) to ASCII (0-9). */
function toAsciiDigits(input: string): string {
  return String(input || '').replace(/[০-৯]/g, (ch) =>
    String('০১২৩৪৫৬৭৮৯'.indexOf(ch))
  );
}

/** Normalizes a phone string cleanly for `tel:` hrefs. */
export function normalizeBdPhoneForTel(phone: string): string {
  const ascii = toAsciiDigits(phone).trim();
  if (!ascii) return '';
  const hasPlus = ascii.startsWith('+');
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Normalizes a Bangladesh phone number for `https://wa.me/<digits>`.
 * Converts 11-digit local `01XXXXXXXXX` -> `8801XXXXXXXXX`.
 */
export function normalizeBdPhoneForWhatsApp(phone: string): string {
  const ascii = toAsciiDigits(phone).trim();
  const digits = ascii.replace(/\D/g, '');
  if (!digits || digits.length < 7) return '';
  let waDigits = digits;
  if (waDigits.startsWith('00')) {
    waDigits = waDigits.slice(2);
  }
  if (waDigits.length === 11 && waDigits.startsWith('01')) {
    waDigits = `88${waDigits}`;
  } else if (waDigits.length === 10 && waDigits.startsWith('1')) {
    waDigits = `880${waDigits}`;
  }
  return `https://wa.me/${waDigits}`;
}

/** Bounded Damerau-Levenshtein distance for fuzzy name/role matching. */
function editDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  const prev2 = new Array<number>(lb + 1).fill(0);
  const prev = new Array<number>(lb + 1).fill(0);
  const curr = new Array<number>(lb + 1).fill(0);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lb; j++) {
      prev2[j] = prev[j];
      prev[j] = curr[j];
    }
  }
  return prev[lb];
}

function normalizeQueryText(raw: string): string {
  return toAsciiDigits(String(raw || ''))
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .trim()
    .toLowerCase();
}

/**
 * Strips Bengali possessive suffixes (`এর`, `র`) and punctuation to extract clean search tokens.
 */
function extractCleanTokens(q: string): string[] {
  const rawTokens = q.split(/[\s,।!?;:\-—/()'"]+/).filter(Boolean);
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    let clean = tok;
    // Strip common Bengali possessives like "সুপারভাইজারের" -> "সুপারভাইজার", "রহিমের" -> "রহিম"
    if (clean.length > 4 && clean.endsWith('ের')) {
      clean = clean.slice(0, -2);
    } else if (clean.length > 3 && clean.endsWith('র') && /[া-ৌ]র$/.test(clean)) {
      clean = clean.slice(0, -1);
    }
    if (clean.length >= 2 && !SEARCH_NOISE_WORDS.has(tok) && !SEARCH_NOISE_WORDS.has(clean)) {
      tokens.push(clean);
    }
  }
  return Array.from(new Set(tokens));
}

function detectMatchingCategories(q: string): WorkerContactCategory[] {
  const matched: WorkerContactCategory[] = [];
  for (const [cat, syns] of Object.entries(ROLE_SYNONYMS) as Array<
    [WorkerContactCategory, string[]]
  >) {
    if (cat === 'other' || cat === 'google') continue;
    for (const syn of syns) {
      const s = normalizeQueryText(syn);
      if (s.length <= 2) {
        if (new RegExp(`(^|[\\s,।!?])${s}([\\s,।!?]|$)`, 'i').test(q)) {
          matched.push(cat);
          break;
        }
      } else if (q.includes(s)) {
        matched.push(cat);
        break;
      }
    }
  }
  return matched;
}

/**
 * True when the user is clearly trying to find/call/WhatsApp a personal/saved contact.
 * Excludes govt helplines (16357/999), guide/how-to questions, and unrelated tabs.
 */
export function isXonaContactSearchQuery(query: string): boolean {
  const q = normalizeQueryText(query);
  if (!q || q.length < 3) return false;
  if (HELPLINE_OR_GUIDE_EXCLUDE_RE.test(q)) return false;

  // Exclude explicit "add/open contacts" commands that are pure navigation
  if (/(কন্টাক্ট\s*(ট্যাব|পেজ)?\s*(খোলো|খুলো|যাও|ওপেন)|open\s+contacts?|go\s+to\s+contacts?|নতুন\s*কন্টাক্ট\s*যোগ|add\s+(?:a\s+)?contact)/i.test(q)) {
    return false;
  }

  // Must express phone/call/WhatsApp/number intent
  if (!CONTACT_INTENT_RE.test(q)) return false;

  const cats = detectMatchingCategories(q);
  if (cats.length > 0) return true;

  const tokens = extractCleanTokens(q);
  if (tokens.length > 0) return true;

  // Plain "contact khoj" / "number dao" without specific name still isn't a helpline query
  return false;
}

/**
 * Searches saved `WorkerContact[]` using fuzzy Bangla/English/Banglish matching
 * on fullName, category, designation, department, lineNumber, notes, and phone.
 */
export function searchXonaContacts(
  query: string,
  contacts: WorkerContact[] | undefined | null
): XonaContactSearchResult {
  const q = normalizeQueryText(query);
  if (!isXonaContactSearchQuery(q)) {
    return { isContactQuery: false, matches: [], queryTerm: '' };
  }

  const list = Array.isArray(contacts) ? contacts.filter((c) => c && c.phone?.trim()) : [];
  const matchedCats = detectMatchingCategories(q);
  const tokens = extractCleanTokens(q);
  const digitQuery = q.replace(/\D/g, '');
  const queryTerm = tokens.join(' ') || matchedCats.join(', ');

  // Remove generic role synonyms when scoring a specific person's name alongside a role
  const specificTokens = tokens.filter((tok) => {
    for (const syns of Object.values(ROLE_SYNONYMS)) {
      for (const s of syns) {
        const ns = normalizeQueryText(s);
        if (ns === tok || (ns.length >= 4 && editDistance(ns, tok, 1) <= 1)) {
          return false;
        }
      }
    }
    return true;
  });

  const scored: Array<{ contact: WorkerContact; score: number }> = [];

  for (const c of list) {
    let score = 0;
    const name = normalizeQueryText(c.fullName || '');
    const designation = normalizeQueryText(c.designation || '');
    const dept = normalizeQueryText(c.department || '');
    const line = normalizeQueryText(c.lineNumber || '');
    const notes = normalizeQueryText(c.notes || '');
    const phoneDigits = toAsciiDigits(c.phone || '').replace(/\D/g, '');
    const haystack = `${name} ${designation} ${dept} ${line} ${notes}`;
    const hayWords = haystack.split(/[\s,।!?;:\-—/()'"]+/).filter((w) => w.length >= 2);

    // 1. Category / role match
    if (matchedCats.includes(c.category as WorkerContactCategory)) {
      score += 12;
    } else if (matchedCats.length > 0) {
      // Also check designation/notes for role synonyms in case user stored category as 'other'/'google'
      for (const cat of matchedCats) {
        if (ROLE_SYNONYMS[cat].some((s) => haystack.includes(normalizeQueryText(s)))) {
          score += 10;
          break;
        }
      }
    }

    // 2. Direct phone digit search
    if (digitQuery.length >= 3 && phoneDigits.includes(digitQuery)) {
      score += 18;
    }

    // 3. Name / field token match (exact + substring + fuzzy)
    let specificHits = 0;
    for (const tok of tokens) {
      let tokenMatched = false;
      if (name && name.includes(tok)) {
        score += name === tok ? 20 : 14;
        tokenMatched = true;
      } else if (designation.includes(tok) || dept.includes(tok) || line.includes(tok)) {
        score += 10;
        tokenMatched = true;
      } else if (notes.includes(tok)) {
        score += 6;
        tokenMatched = true;
      } else if (tok.length >= 3) {
        const maxDist = tok.length >= 6 ? 2 : 1;
        for (const hw of hayWords) {
          if (Math.abs(hw.length - tok.length) > maxDist) continue;
          if (editDistance(tok, hw, maxDist) <= maxDist) {
            score += 8;
            tokenMatched = true;
            break;
          }
        }
      }
      if (tokenMatched && specificTokens.includes(tok)) {
        specificHits += 1;
      }
    }

    // If user asked for a specific name AND a role (e.g. "রহিম সুপারভাইজার"), boost exact combined matches
    if (specificTokens.length > 0 && specificHits > 0 && matchedCats.length > 0) {
      score += 10;
    }

    // Keep match only if it scored meaningfully
    if (score >= 8) {
      // Gentle priority tie-breakers for favorite/emergency/pinned contacts
      const tieBoost =
        (c.isFavorite ? 0.4 : 0) + (c.isPinned ? 0.3 : 0) + (c.isEmergency ? 0.2 : 0);
      scored.push({ contact: c, score: score + tieBoost });
    }
  }

  // If user gave a specific name alongside a role AND we have combined matches, filter out role-only others
  const topScore = scored.reduce((m, x) => Math.max(m, x.score), 0);
  const filtered =
    specificTokens.length > 0 && topScore >= 24
      ? scored.filter((x) => x.score >= topScore - 6)
      : scored;

  filtered.sort((a, b) => b.score - a.score);

  return {
    isContactQuery: true,
    matches: filtered.slice(0, 6).map((x) => x.contact),
    queryTerm,
  };
}
