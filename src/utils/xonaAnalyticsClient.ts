/**
 * Client-side Xona (জোনা) Usage Analytics logger & Admin reader.
 *
 * Guarantees:
 * - Zero private salary/expense amounts or conversation transcripts ever leave the device or get saved.
 * - Authenticated non-demo users persist aggregate events to Firestore `/xonaUsageLogs/{logId}`
 *   AND best-effort notify `/api/xona/event` when Express is running.
 * - Admin reader strictly requires verified admin access (Firestore `isAdmin()` + Express 403 gate).
 * - Deduplicates by event ID when merging Firestore and Express records.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  computeXonaAnalyticsSummary,
  getDhakaDateAndMonth,
  maskUserIdentifier,
  normalizeXonaTabId,
  type XonaActionCategory,
  type XonaAnalyticsFilter,
  type XonaAnalyticsSummary,
  type XonaInputType,
  type XonaOutcome,
  type XonaUsageEventRecord,
} from './xonaAnalytics';

function makeEventId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `xev_${Date.now().toString(36)}_${rand}`;
}

export interface LogXonaUsageInput {
  inputType: XonaInputType;
  actionCategory: XonaActionCategory;
  activeTab: string;
  result: XonaOutcome;
  isDemoMode?: boolean;
  /** Optional pre-generated event ID so client & server stay deduplicated */
  eventId?: string;
}

/**
 * Fires a lightweight, privacy-safe usage log entry after every real Xona voice/chat interaction.
 * Never throws and never blocks the user UI.
 */
export async function logXonaUsageEventClient(input: LogXonaUsageInput): Promise<void> {
  if (input.isDemoMode) return;

  const eventId = input.eventId || makeEventId();
  const nowMs = Date.now();
  const { dateISO, monthISO } = getDhakaDateAndMonth(nowMs);
  const safeTab = normalizeXonaTabId(input.activeTab);
  const liveUser = auth.currentUser;
  const userMasked = maskUserIdentifier(liveUser?.email || liveUser?.uid || 'guest');

  // 1. Durable Firestore log (verified non-demo authenticated users only)
  if (liveUser && liveUser.uid) {
    try {
      await setDoc(doc(db, 'xonaUsageLogs', eventId), {
        userId: liveUser.uid,
        userMasked: userMasked.slice(0, 48),
        inputType: input.inputType,
        actionCategory: input.actionCategory,
        activeTab: safeTab,
        result: input.result,
        dateISO,
        monthISO,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal: never disrupt user's assistant interaction
    }
  }

  // 2. Best-effort Express server log (works on dev/full-stack server; no-op on static hosting)
  try {
    const token = await liveUser?.getIdToken().catch(() => null);
    const headers: Record<string, string> = token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      : { 'Content-Type': 'application/json' };
    await fetch('/api/xona/event', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: eventId,
        inputType: input.inputType,
        actionCategory: input.actionCategory,
        activeTab: safeTab,
        result: input.result,
      }),
      cache: 'no-store',
    }).catch(() => {});
  } catch {
    // Ignore network / static hosting rewrite
  }
}

export interface FetchXonaAnalyticsResult {
  summary: XonaAnalyticsSummary;
  source: 'firestore_and_server' | 'firestore' | 'server';
}

/**
 * Fetches aggregate & masked Xona usage analytics strictly for verified admins.
 * Rejects with a clean localized error if unauthorized.
 */
export async function fetchXonaAnalyticsAdminClient(params: {
  filter: XonaAnalyticsFilter;
  lang: 'bn' | 'en';
}): Promise<FetchXonaAnalyticsResult> {
  const isBn = params.lang === 'bn';
  const liveUser = auth.currentUser;

  if (!liveUser) {
    throw new Error(
      isBn
        ? 'অনুমতি নেই: জোনা ব্যবহারের তথ্য দেখতে অ্যাডমিন লগইন করুন।'
        : 'Permission denied: please sign in as admin to view Xona usage analytics.'
    );
  }

  const events: XonaUsageEventRecord[] = [];
  let loadedFirestore = false;
  let loadedServer = false;
  let permissionDenied = false;

  // 1. Read durable events from Firestore `/xonaUsageLogs` (admin-only list rule)
  try {
    const q = query(
      collection(db, 'xonaUsageLogs'),
      orderBy('createdAtMs', 'desc'),
      limit(400)
    );
    const snap = await getDocs(q);
    loadedFirestore = true;
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, any>;
      if (!d || typeof d.dateISO !== 'string') return;
      events.push({
        id: docSnap.id,
        userId: String(d.userId || 'guest'),
        userMasked: String(d.userMasked || maskUserIdentifier(d.userId)),
        inputType: d.inputType === 'voice' ? 'voice' : 'chat',
        actionCategory: d.actionCategory || 'guide',
        activeTab: normalizeXonaTabId(d.activeTab),
        result: d.result === 'failed' || d.result === 'unknown' ? d.result : 'success',
        dateISO: String(d.dateISO),
        monthISO: String(d.monthISO || String(d.dateISO).slice(0, 7)),
        createdAtMs: Number(d.createdAtMs) || 0,
      });
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (code.includes('permission-denied') || msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
      permissionDenied = true;
    }
  }

  // 2. Merge Express server-side logs (if running)
  try {
    const token = await liveUser.getIdToken().catch(() => null);
    if (token) {
      const resp = await fetch(`/api/admin/xona/analytics?filter=${encodeURIComponent(params.filter)}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (resp.status === 401 || resp.status === 403) {
        if (!loadedFirestore) permissionDenied = true;
      } else if (resp.ok) {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('application/json')) {
          const data = await resp.json().catch(() => null);
          if (data?.ok && Array.isArray(data.events)) {
            loadedServer = true;
            for (const ev of data.events as XonaUsageEventRecord[]) {
              if (!ev?.id || typeof ev.dateISO !== 'string') continue;
              events.push(ev);
            }
          }
        }
      }
    }
  } catch {
    // Static Firebase Hosting or offline — Firestore result stands
  }

  if (!loadedFirestore && !loadedServer) {
    if (permissionDenied) {
      throw new Error(
        isBn
          ? 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত অ্যাডমিন জোনা ব্যবহারের অ্যানালিটিক্স দেখতে পারবেন।'
          : 'Permission denied: only verified admins can view Xona usage analytics.'
      );
    }
    throw new Error(
      isBn
        ? 'জোনা ব্যবহারের তথ্য লোড করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
        : 'Could not load Xona usage analytics. Please retry.'
    );
  }

  const summary = computeXonaAnalyticsSummary(events, params.filter);
  const source: FetchXonaAnalyticsResult['source'] =
    loadedFirestore && loadedServer
      ? 'firestore_and_server'
      : loadedFirestore
      ? 'firestore'
      : 'server';

  return { summary, source };
}
