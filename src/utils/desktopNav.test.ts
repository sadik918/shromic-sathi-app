import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_NAV_ITEMS,
  buildDesktopNavGroups,
  buildDesktopSearchDestinations,
  filterDesktopSearchDestinations,
  isDesktopNavItemActive,
  resolveDesktopHeaderMeta,
  shouldShowMonthSelector,
} from './desktopNav';

test('desktop sidebar groups have zero duplicate ids and no standalone overtime entry', () => {
  const groups = buildDesktopNavGroups(false);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].id, 'main');
  assert.equal(groups[1].id, 'more');

  const allItems = groups.flatMap((g) => g.items);
  const ids = allItems.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicate nav IDs');

  assert.equal(
    allItems.some((i) => i.tab === 'overtime'),
    false,
    'overtime must live inside attendance only'
  );
  assert.equal(
    allItems.filter((i) => i.subView === 'reports').length,
    1,
    'reports must appear exactly once'
  );
  assert.equal(
    allItems.some((i) => i.tab === 'admin'),
    false,
    'non-admin must not see admin nav item'
  );
});

test('worker app sidebar and search never expose admin console entry even when isAdminUser is true', () => {
  const groups = buildDesktopNavGroups(true);
  const allItems = groups.flatMap((g) => g.items);
  assert.equal(allItems.some((i) => i.tab === 'admin'), false);

  const searchDests = buildDesktopSearchDestinations(true);
  assert.equal(searchDests.some((d) => d.tab === 'admin'), false);
});

test('active item matching covers merged sub-views', () => {
  const contactsItem = DESKTOP_NAV_ITEMS.find((i) => i.id === 'contacts')!;
  const alarmItem = DESKTOP_NAV_ITEMS.find((i) => i.id === 'alarm')!;
  const supportItem = DESKTOP_NAV_ITEMS.find((i) => i.id === 'support')!;
  const attendanceItem = DESKTOP_NAV_ITEMS.find((i) => i.id === 'attendance')!;

  assert.equal(isDesktopNavItemActive(contactsItem, 'more', 'factory'), true);
  assert.equal(isDesktopNavItemActive(alarmItem, 'more', 'reminders'), true);
  assert.equal(isDesktopNavItemActive(supportItem, 'more', 'announcements'), true);
  assert.equal(isDesktopNavItemActive(attendanceItem, 'attendance', 'menu'), true);
});

test('header metadata resolves cleanly in BN and EN', () => {
  const bnHome = resolveDesktopHeaderMeta('dashboard', 'menu', 'attendance', 'expenses', 'bn');
  assert.equal(bnHome.title, 'ড্যাশবোর্ড');
  assert.ok(bnHome.subtitle.length > 0);

  const enReports = resolveDesktopHeaderMeta('more', 'reports', 'attendance', 'expenses', 'en');
  assert.equal(enReports.title, 'Reports & Analytics');
  assert.ok(enReports.subtitle.length > 0);
});

test('quick search finds Bengali and English deep destinations', () => {
  const dests = buildDesktopSearchDestinations(false);
  const otMatches = filterDesktopSearchDestinations('ওভারটাইম', dests);
  assert.ok(otMatches.some((m) => m.tab === 'overtime'));

  const repMatches = filterDesktopSearchDestinations('report', dests);
  assert.ok(repMatches.some((m) => m.subView === 'reports'));

  const adminMatches = filterDesktopSearchDestinations('admin', dests);
  assert.equal(adminMatches.length, 0, 'non-admin search excludes admin console');
});

test('month selector is shown only on month-scoped tabs', () => {
  assert.equal(shouldShowMonthSelector('dashboard', 'menu'), true);
  assert.equal(shouldShowMonthSelector('attendance', 'menu'), true);
  assert.equal(shouldShowMonthSelector('salary', 'menu'), true);
  assert.equal(shouldShowMonthSelector('expenses', 'menu'), true);
  assert.equal(shouldShowMonthSelector('more', 'reports'), true);

  assert.equal(shouldShowMonthSelector('more', 'documents'), false);
  assert.equal(shouldShowMonthSelector('more', 'alarm'), false);
  assert.equal(shouldShowMonthSelector('more', 'profile'), false);
  assert.equal(shouldShowMonthSelector('more', 'settings'), false);
  assert.equal(shouldShowMonthSelector('more', 'contacts'), false);
  assert.equal(shouldShowMonthSelector('more', 'calculator'), false);
  assert.equal(shouldShowMonthSelector('more', 'subscriptions'), false);
  assert.equal(shouldShowMonthSelector('more', 'support'), false);
  assert.equal(shouldShowMonthSelector('admin', 'menu'), false);
});
