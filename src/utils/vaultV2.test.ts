import test from 'node:test';
import assert from 'node:assert/strict';
import type { VaultDocument } from '../types';
import {
  buildVaultCategoryChips,
  buildVaultExpiryAlerts,
  filterAndSortVaultDocs,
  getVaultCategoryLabel,
  maskSensitiveNumber,
  parseVaultDocMeta,
  serializeVaultNotesMeta,
  summarizeVaultCounts,
  VAULT_MAX_FILE_BYTES,
  validateVaultUploadFile,
} from './vaultV2';

const TODAY = '2026-12-21';

function makeDoc(overrides: Partial<VaultDocument> = {}): VaultDocument {
  return {
    id: 'doc_1',
    userId: 'u1',
    title: 'আমার এনআইডি',
    category: 'id_card',
    fileName: 'nid.jpg',
    fileType: 'image/jpeg',
    fileSize: 12000,
    fileData: 'data:image/jpeg;base64,abc',
    issueDate: '2026-12-21',
    notes: '',
    ...overrides,
  };
}

test('category labels render clean Bangla names and preserve legacy leave_approval dynamically', () => {
  assert.equal(getVaultCategoryLabel('id_card', 'bn'), 'জাতীয় পরিচয়পত্র');
  assert.equal(getVaultCategoryLabel('payslip', 'bn'), 'পে-স্লিপ');
  assert.equal(getVaultCategoryLabel('appointment_letter', 'bn'), 'নিয়োগপত্র');
  assert.equal(getVaultCategoryLabel('increment_letter', 'bn'), 'সার্টিফিকেট');
  assert.equal(getVaultCategoryLabel('other', 'bn'), 'অন্যান্য');

  assert.equal(buildVaultCategoryChips([makeDoc()]).includes('leave_approval'), false);
  assert.equal(
    buildVaultCategoryChips([makeDoc({ category: 'leave_approval' })]).includes('leave_approval'),
    true
  );
});

test('notes metadata round-trips expiry date and sensitive number cleanly inside 300-char Firestore limit', () => {
  const encoded = serializeVaultNotesMeta({
    cleanNotes: 'আসল কপি বাসায় আছে',
    expiryDate: '2027-01-10',
    docNumber: '1995123456789',
  });
  assert.ok(encoded.length <= 300);

  const parsed = parseVaultDocMeta({ notes: encoded }, TODAY);
  assert.equal(parsed.cleanNotes, 'আসল কপি বাসায় আছে');
  assert.equal(parsed.expiryDate, '2027-01-10');
  assert.equal(parsed.docNumber, '1995123456789');
  assert.equal(parsed.daysUntilExpiry, 20);
  assert.equal(parsed.expiryStatus, 'expiring_soon');

  // Legacy plain notes remain untouched
  const legacy = parseVaultDocMeta({ notes: 'পুরোনো সাধারণ নোট' }, TODAY);
  assert.equal(legacy.cleanNotes, 'পুরোনো সাধারণ নোট');
  assert.equal(legacy.expiryDate, '');
  assert.equal(legacy.docNumber, '');
  assert.equal(legacy.expiryStatus, 'none');
});

test('maskSensitiveNumber hides full NID/passport and reveals last 4 only', () => {
  assert.equal(maskSensitiveNumber('1995123456789'), '••••••••6789');
  assert.equal(maskSensitiveNumber('A123 4567'), '••••4567');
  assert.equal(maskSensitiveNumber(''), '');
});

test('expiry alerts and counts reflect ONLY real expiry dates within 30 days or past', () => {
  const docs: VaultDocument[] = [
    makeDoc({ id: 'no_exp', notes: 'no expiry' }),
    makeDoc({ id: 'far_exp', notes: serializeVaultNotesMeta({ expiryDate: '2027-06-01' }) }),
    makeDoc({ id: 'soon_exp', notes: serializeVaultNotesMeta({ expiryDate: '2027-01-05' }) }),
    makeDoc({ id: 'expired', notes: serializeVaultNotesMeta({ expiryDate: '2026-12-10' }) }),
    // Internal tracker doc must NEVER count as user document
    makeDoc({ id: 'internal', fileType: 'application/json', fileName: 'shromik_internal_advances_v2.json' }),
  ];

  const counts = summarizeVaultCounts(docs, TODAY);
  assert.equal(counts.totalDocs, 4);
  assert.equal(counts.expiringSoonOrExpiredCount, 2);

  const alerts = buildVaultExpiryAlerts(docs, TODAY);
  assert.deepEqual(alerts.map((a) => a.doc.id), ['expired', 'soon_exp']);
});

test('upload validation enforces allowed MIME types and 512 KB Firestore size cap honestly', () => {
  assert.equal(validateVaultUploadFile({ name: 'a.jpg', type: 'image/jpeg', size: 100000 }, 'bn').ok, true);
  assert.equal(validateVaultUploadFile({ name: 'a.pdf', type: 'application/pdf', size: VAULT_MAX_FILE_BYTES }, 'bn').ok, true);
  assert.equal(validateVaultUploadFile({ name: 'a.exe', type: 'application/octet-stream', size: 1000 }, 'bn').ok, false);
  const tooBig = validateVaultUploadFile({ name: 'big.jpg', type: 'image/jpeg', size: VAULT_MAX_FILE_BYTES + 1024 }, 'bn');
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.errorMsg || '', /৫১২ KB/);
});

test('filterAndSortVaultDocs excludes internal tracker docs, filters by chip & search, and floats expired first', () => {
  const docs: VaultDocument[] = [
    makeDoc({ id: 'd_ok', title: 'পে-স্লিপ নভেম্বর', category: 'payslip', issueDate: '2026-12-15' }),
    makeDoc({ id: 'd_exp', title: 'পাসপোর্ট', category: 'id_card', notes: serializeVaultNotesMeta({ expiryDate: '2026-12-01' }), issueDate: '2025-01-01' }),
    makeDoc({ id: 'd_internal', title: 'Advance Sync', fileType: 'application/json', fileName: 'shromik_internal_bazar_v2.json' }),
  ];

  const all = filterAndSortVaultDocs(docs, 'all', '', TODAY);
  assert.deepEqual(all.map((d) => d.id), ['d_exp', 'd_ok']);

  const searched = filterAndSortVaultDocs(docs, 'all', 'পাসপোর্ট', TODAY);
  assert.deepEqual(searched.map((d) => d.id), ['d_exp']);

  const payslips = filterAndSortVaultDocs(docs, 'payslip', '', TODAY);
  assert.deepEqual(payslips.map((d) => d.id), ['d_ok']);
});
