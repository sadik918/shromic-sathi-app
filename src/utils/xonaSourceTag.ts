export const XONA_SOURCE_MARKER = '[জোনা]';
export const XONA_SOURCE_BADGE_BN = 'জোনা দিয়ে যোগ';
export const XONA_SOURCE_BADGE_EN = 'Added via Xona';

const SOURCE_MARKER_RE = /\s*\[(?:জোনা|xona)\]\s*/gi;

/**
 * Removes hidden Xona source markers (`[জোনা]` / `[Xona]`) before rendering
 * user descriptions or pre-filling edit forms.
 */
export function stripXonaSourceMarker(text: string | undefined | null): string {
  return String(text || '')
    .replace(SOURCE_MARKER_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Appends `[জোনা]` cleanly while guaranteeing total length never exceeds
 * Firestore string field limits (e.g., 250 / 300 chars).
 */
export function appendXonaSourceMarker(
  text: string | undefined | null,
  maxLength = 240
): string {
  const clean = stripXonaSourceMarker(text);
  const marker = XONA_SOURCE_MARKER;
  if (!clean) return marker;
  const maxBodyLen = Math.max(0, maxLength - marker.length - 1);
  const clipped = clean.slice(0, maxBodyLen).trim();
  return clipped ? `${clipped} ${marker}` : marker;
}

/**
 * Preserves `[জোনা]` silently when a user edits an entry inside a manual tab
 * modal (essential for records like attendance whose ID is deterministic by date).
 */
export function preserveXonaSourceMarkerOnEdit(
  nextText: string | undefined | null,
  wasAddedByXona: boolean,
  maxLength = 240
): string {
  return wasAddedByXona
    ? appendXonaSourceMarker(nextText, maxLength)
    : stripXonaSourceMarker(nextText).slice(0, maxLength);
}

/**
 * True when an app record was originally created/updated by Xona — either via
 * its `_xona_` stable ID or an embedded `[জোনা]` marker in notes/description.
 */
export function isRecordAddedByXona(
  id?: string | null,
  ...texts: Array<string | undefined | null>
): boolean {
  if (typeof id === 'string' && id.includes('_xona_')) {
    return true;
  }
  return texts.some(
    (t) => typeof t === 'string' && /\[(?:জোনা|xona)\]/i.test(t)
  );
}

export interface XonaHighlightTarget {
  id?: string;
  dateISO?: string;
  token: number;
}

