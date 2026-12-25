import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_NOTICE_TEMPLATES,
  buildAdminDashboardChartsData,
  computeAnnouncementCounts,
  computeSystemHealthSummary,
  filterAnnouncements,
  filterSystemErrors,
  translateSystemError,
} from './adminSystemHelpers';
import { buildDefaultAdminStore } from './adminLogic';

test('Admin Notices & System Monitoring Pure Helpers', async (t) => {
  const store = buildDefaultAdminStore('2026-11-15');

  await t.test('exposes clean Bengali notice templates and computes announcement counts', () => {
    assert.ok(ADMIN_NOTICE_TEMPLATES.length >= 4);
    for (const tpl of ADMIN_NOTICE_TEMPLATES) {
      assert.ok(tpl.titleBn.length > 5);
      assert.ok(tpl.messageBn.length > 10);
      assert.ok(!tpl.labelBn.includes('('), 'template labels should avoid parenthetical subtitles');
    }

    const counts = computeAnnouncementCounts(store.announcements);
    assert.equal(counts.total, 3);
    assert.equal(counts.published, 2);
    assert.equal(counts.draft, 1);
    assert.equal(counts.archived, 0);

    const drafts = filterAnnouncements(store.announcements, 'draft', '');
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].id, 'ann_03');

    const searchRes = filterAnnouncements(store.announcements, 'all', 'ওভারটাইম');
    assert.equal(searchRes.length, 1);
    assert.equal(searchRes[0].id, 'ann_02');
  });

  await t.test('translates technical error codes into understandable Bengali guidance', () => {
    const syncErr = store.errors[0];
    const translated = translateSystemError(syncErr);
    assert.ok(translated.titleBn.includes('ইন্টারনেট'));
    assert.ok(translated.moduleBn.includes('অফলাইন'));

    const filteredUnresolved = filterSystemErrors(store.errors, 'unresolved');
    assert.equal(filteredUnresolved.length, 1);
    assert.equal(filteredUnresolved[0].id, 'err_501');

    const filteredResolved = filterSystemErrors(store.errors, 'resolved');
    assert.equal(filteredResolved.length, 1);
    assert.equal(filteredResolved[0].id, 'err_502');
  });

  await t.test('computes overall health status and 5 diagnostic checks cleanly', () => {
    const healthy = computeSystemHealthSummary({
      isOnline: true,
      hasAuthSession: true,
      isDemoMode: false,
      pendingWritesCount: 0,
      unresolvedErrorsCount: 0,
      storageUsedKB: 140,
    });
    assert.equal(healthy.overallLevel, 'healthy');
    assert.equal(healthy.checks.length, 5);
    assert.ok(healthy.checks.every((c) => c.ok));

    const attention = computeSystemHealthSummary({
      isOnline: true,
      hasAuthSession: false,
      isDemoMode: true,
      pendingWritesCount: 2,
      unresolvedErrorsCount: 1,
      storageUsedKB: 256,
    });
    assert.equal(attention.overallLevel, 'attention');

    const offline = computeSystemHealthSummary({
      isOnline: false,
      hasAuthSession: true,
      isDemoMode: false,
      pendingWritesCount: 1,
      unresolvedErrorsCount: 0,
      storageUsedKB: 120,
    });
    assert.equal(offline.overallLevel, 'offline');
  });

  await t.test('builds comprehensive Pie, Bar, and Trend chart data for all 8 Admin sections', () => {
    const charts = buildAdminDashboardChartsData({
      store,
      roleFeatureCounts: {
        super_admin: 35,
        admin: 31,
        support_moderator: 22,
        user: 19,
      },
    });

    assert.ok(charts.overview.wageBreakdownPie.length >= 1);
    assert.ok(charts.overview.industrialZonePie.length >= 1);
    assert.ok(charts.overview.shiftDistributionPie.length >= 1);
    assert.ok(charts.overview.subscriptionTierPie.length >= 1);
    assert.equal(charts.overview.monthlyGrowthTrend.length, 6);
    assert.equal(charts.overview.cohortRegistrationBar.length, 3);

    assert.ok(charts.users.userAuthAndStatusPie.length >= 2);
    assert.ok(charts.users.userSyncStatePie.length >= 2);
    assert.ok(charts.users.userActivityBar.length >= 4);

    assert.equal(charts.roles.adminRolePie.length, 3);
    assert.equal(charts.roles.rolePermissionsBar.length, 4);

    assert.ok(charts.subscriptions.planSharePie.length >= 1);
    assert.equal(charts.subscriptions.planRevenueBar.length, 3);

    assert.ok(charts.support.ticketStatusPie.length >= 3);
    assert.ok(charts.support.ticketCategoryBar.length >= 3);

    assert.ok(charts.settings.noticeStatusPie.length >= 2);
    assert.equal(charts.settings.featureAndCategoryBar.length, 3);

    assert.equal(charts.monitoring.errorStatusPie.length, 2);
    assert.equal(charts.monitoring.moduleHealthBar.length, 4);

    assert.ok(charts.audit.auditActionPie.length >= 1);
    assert.equal(charts.audit.backupAndAuditBar.length, 3);

    // Prompt 22 strict math invariants
    const allPies = [
      ['overview.wageBreakdownPie', charts.overview.wageBreakdownPie],
      ['overview.industrialZonePie', charts.overview.industrialZonePie],
      ['overview.shiftDistributionPie', charts.overview.shiftDistributionPie],
      ['overview.subscriptionTierPie', charts.overview.subscriptionTierPie],
      ['users.userAuthAndStatusPie', charts.users.userAuthAndStatusPie],
      ['users.userSyncStatePie', charts.users.userSyncStatePie],
      ['roles.adminRolePie', charts.roles.adminRolePie],
      ['subscriptions.planSharePie', charts.subscriptions.planSharePie],
      ['support.ticketStatusPie', charts.support.ticketStatusPie],
      ['settings.noticeStatusPie', charts.settings.noticeStatusPie],
      ['monitoring.errorStatusPie', charts.monitoring.errorStatusPie],
      ['audit.auditActionPie', charts.audit.auditActionPie],
    ] as const;

    for (const [label, slices] of allPies) {
      if (slices.length > 0) {
        const pctSum = slices.reduce((sum, s) => sum + s.percent, 0);
        assert.equal(pctSum, 100, `${label} percentages must sum to 100 (got ${pctSum})`);
      }
    }

    const verificationSum = charts.overview.industrialZonePie.reduce((s, x) => s + x.value, 0);
    assert.equal(
      verificationSum,
      store.users.length,
      'verification pie must not double-count users'
    );

    const supportNoticeSum = charts.overview.shiftDistributionPie.reduce((s, x) => s + x.value, 0);
    assert.equal(
      supportNoticeSum,
      store.tickets.length + store.announcements.length,
      'support & notice pie must match total tickets + announcements'
    );

    const defaultCharts = buildAdminDashboardChartsData({ store });
    const superBar = defaultCharts.roles.rolePermissionsBar.find((b) => b.key === 'super_admin');
    assert.equal(superBar?.primaryValue, 37, 'super_admin fallback feature count must be 37');
  });
});
