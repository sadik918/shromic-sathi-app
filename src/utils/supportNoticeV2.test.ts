import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformAnnouncement } from './adminLogic';
import type { SupportFeedback } from '../types';
import { filterVisibleUserAnnouncements, isTestAnnouncementArtifact } from './homeDashboardV2';
import {
  buildSubmissionKey,
  buildSupportConversationEntries,
  getNextPopupNotice,
  getUnreadPublishedNotices,
  isDuplicatePendingSubmission,
  resolveRealAdminSupportContacts,
} from './supportNoticeV2';

const makeNotice = (overrides: Partial<PlatformAnnouncement>): PlatformAnnouncement => ({
  id: 'n1',
  titleBn: 'গুরুত্বপূর্ণ ঘোষণা',
  titleEn: 'Important Notice',
  messageBn: 'আগামীকাল অ্যাপ রক্ষণাবেক্ষণ হবে।',
  messageEn: 'Scheduled maintenance tomorrow.',
  category: 'general',
  status: 'published',
  audience: 'all',
  startDate: '2026-12-20',
  endDate: '2026-12-31',
  publishedBy: 'admin@shromiksathi.org',
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  publishedAt: '2026-12-20T10:00:00.000Z',
  ...overrides,
});

test('test/draft/archived notices and Hkkkxbn artifact are hidden from normal users but kept for admin', () => {
  const notices = [
    makeNotice({ id: 'n_real', titleBn: 'বেতন স্লিপ আপডেট', messageBn: 'নতুন ফরম্যাট যুক্ত হয়েছে।' }),
    makeNotice({ id: 'n_hkk', titleBn: 'Test', titleEn: 'Test', messageBn: 'Hkkkxbn', messageEn: 'Hkkkxbn' }),
    makeNotice({ id: 'n_draft', titleBn: 'খসড়া নোটিশ', status: 'draft' }),
    makeNotice({ id: 'n_arch', titleBn: 'পুরানো নোটিশ', status: 'archived' }),
  ];

  assert.equal(isTestAnnouncementArtifact(notices[1]), true);
  assert.equal(isTestAnnouncementArtifact(notices[0]), false);

  const userVisible = filterVisibleUserAnnouncements(notices, false);
  assert.equal(userVisible.length, 1);
  assert.equal(userVisible[0].id, 'n_real');

  // Admin still sees all notices (data never deleted)
  const adminVisible = filterVisibleUserAnnouncements(notices, true);
  assert.equal(adminVisible.length, 4);
});

test('unread notice count and single-show popup follow read/dismissed lists strictly', () => {
  const notices = [
    makeNotice({ id: 'n1', publishedAt: '2026-12-19' }),
    makeNotice({ id: 'n2', publishedAt: '2026-12-21' }),
    makeNotice({ id: 'n_test', titleBn: 'Test', messageBn: 'Hkkkxbn' }),
  ];

  assert.equal(getUnreadPublishedNotices(notices, [], false).length, 2);
  assert.equal(getNextPopupNotice(notices, [], [], false)?.id, 'n2');

  // Dismiss n2 popup -> shows n1 next (n2 still unread in inbox badge!)
  assert.equal(getUnreadPublishedNotices(notices, [], false).length, 2);
  assert.equal(getNextPopupNotice(notices, [], ['n2'], false)?.id, 'n1');

  // Mark n2 read -> unread drops to 1
  assert.equal(getUnreadPublishedNotices(notices, ['n2'], false).length, 1);

  // Read/dismissed both -> no popup, 0 unread
  assert.equal(getUnreadPublishedNotices(notices, ['n1', 'n2'], false).length, 0);
  assert.equal(getNextPopupNotice(notices, ['n1', 'n2'], [], false), null);
});

test('resolveRealAdminSupportContacts hides placeholder/empty numbers and emails', () => {
  const placeholder = resolveRealAdminSupportContacts({
    supportPhone: '+880 1700-000000 (হেল্পলাইন: ১৬৩৫৭)',
    supportEmail: 'test@example.com',
    supportHoursBn: '৯টা - ৫টা',
  });
  assert.equal(placeholder.hasAnyContact, false);
  assert.equal(placeholder.phone, '');
  assert.equal(placeholder.email, '');

  const real = resolveRealAdminSupportContacts({
    supportPhone: '01812345678',
    supportEmail: 'help@shromiksathi.org',
    supportHoursBn: 'সকাল ৯টা – রাত ৮টা',
  });
  assert.equal(real.hasAnyContact, true);
  assert.equal(real.phone, '01812345678');
  assert.equal(real.email, 'help@shromiksathi.org');
});

test('isDuplicatePendingSubmission blocks rapid double-tap duplicates', () => {
  const last = { key: buildSubmissionKey('general', 'হ্যালো   সাপোর্ট'), atMs: 1000 };
  assert.equal(
    isDuplicatePendingSubmission({
      lastSubmission: last,
      category: 'general',
      message: 'হ্যালো সাপোর্ট',
      nowMs: 2500,
    }),
    true
  );
  // After window expires, intentional resend allowed
  assert.equal(
    isDuplicatePendingSubmission({
      lastSubmission: last,
      category: 'general',
      message: 'হ্যালো সাপোর্ট',
      nowMs: 10000,
    }),
    false
  );
});

test('buildSupportConversationEntries groups user & support messages chronologically with dates', () => {
  const tickets: SupportFeedback[] = [
    {
      id: 't1',
      userId: 'u1',
      workerName: 'রহিমা আক্তার',
      category: 'calculation_help',
      message: 'আমার ওটি হিসাব দেখুন',
      status: 'open',
      createdAt: '2026-12-20T09:15:00.000Z',
      replies: [
        {
          id: 'r1',
          authorName: 'সাপোর্ট টিম',
          authorRole: 'admin',
          message: 'আমরা যাচাই করছি।',
          createdAt: '2026-12-20 10:30',
        },
        {
          id: 'r2',
          authorName: 'আপনি',
          authorRole: 'user',
          message: 'ধন্যবাদ।',
          createdAt: '2026-12-21 08:00',
        },
      ],
    },
  ];
  const groups = buildSupportConversationEntries(tickets, '2026-12-21', 'bn');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].dateISO, '2026-12-20');
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[0].items[0].sender, 'user');
  assert.equal(groups[0].items[1].sender, 'support');
  assert.equal(groups[1].dateISO, '2026-12-21');
  assert.equal(groups[1].items[0].message, 'ধন্যবাদ।');
});
