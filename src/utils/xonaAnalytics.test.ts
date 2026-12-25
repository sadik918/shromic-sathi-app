import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyXonaActionCategory,
  computeXonaAnalyticsSummary,
  getDhakaDateAndMonth,
  maskUserIdentifier,
  type XonaUsageEventRecord,
} from './xonaAnalytics.ts';
import {
  buildXonaAnalyticsResponse,
  createXonaRuntimeState,
  recordXonaUsageEvent,
} from './xonaServer.ts';

// Fixed anchor: 2026-12-25 12:00:00 UTC -> 2026-12-25 18:00:00 Asia/Dhaka (Friday)
const NOW_MS = Date.UTC(2026, 11, 25, 12, 0, 0);
const TODAY_ISO = '2026-12-25';
const MONTH_ISO = '2026-12';

test('Empty state reports honest zeros and empty arrays (never fake numbers)', () => {
  const summary = computeXonaAnalyticsSummary([], '30d', NOW_MS);
  assert.equal(summary.todayISO, TODAY_ISO);
  assert.equal(summary.monthISO, MONTH_ISO);
  assert.equal(summary.totalSessions, 0);
  assert.equal(summary.todaySessions, 0);
  assert.equal(summary.activeUsers7d, 0);
  assert.equal(summary.activeUsers30d, 0);
  assert.equal(summary.voiceCount, 0);
  assert.equal(summary.chatCount, 0);
  assert.equal(summary.voicePct, 0);
  assert.equal(summary.chatPct, 0);
  assert.equal(summary.successCount, 0);
  assert.equal(summary.failedCount, 0);
  assert.equal(summary.unknownCount, 0);
  assert.equal(summary.dailySeries.length, 30);
  assert.ok(summary.dailySeries.every((p) => p.total === 0 && p.voice === 0 && p.chat === 0));
  assert.deepEqual(summary.actionBreakdown, []);
  assert.deepEqual(summary.topTabQuestions, []);
  assert.deepEqual(summary.recentSessions, []);
});

test('1 voice + 1 chat action increment counts, percentages, breakdown, top tabs, and recent sessions accurately', () => {
  const state = createXonaRuntimeState();

  const voiceEv = recordXonaUsageEvent(state, {
    id: 'xev_voice_1',
    userId: 'uid_worker_alpha',
    userEmail: 'rahim.worker@gmail.com',
    inputType: 'voice',
    actionCategory: 'overtime',
    activeTab: 'attendance',
    result: 'success',
    createdAtMs: NOW_MS,
  });
  const chatEv = recordXonaUsageEvent(state, {
    id: 'xev_chat_1',
    userId: 'uid_worker_beta',
    userEmail: 'karim.worker@gmail.com',
    inputType: 'chat',
    actionCategory: 'bazar_list',
    activeTab: 'expenses',
    result: 'success',
    createdAtMs: NOW_MS - 60_000,
  });

  assert.ok(voiceEv);
  assert.ok(chatEv);
  // Ensure PII email is masked and never stored raw
  assert.ok(!voiceEv.userMasked.includes('rahim.worker@gmail.com'));
  assert.ok(!chatEv.userMasked.includes('karim.worker@gmail.com'));
  // Ensure no private amount / transcript properties exist
  assert.deepEqual(
    Object.keys(voiceEv).sort(),
    ['actionCategory', 'activeTab', 'createdAtMs', 'dateISO', 'id', 'inputType', 'monthISO', 'result', 'userId', 'userMasked']
  );

  const resp = buildXonaAnalyticsResponse(state, 'today', NOW_MS);
  const s = resp.summary;
  assert.equal(s.totalSessions, 2);
  assert.equal(s.todaySessions, 2);
  assert.equal(s.activeUsers7d, 2);
  assert.equal(s.activeUsers30d, 2);
  assert.equal(s.voiceCount, 1);
  assert.equal(s.chatCount, 1);
  assert.equal(s.voicePct, 50);
  assert.equal(s.chatPct, 50);
  assert.equal(s.successCount, 2);
  assert.equal(s.failedCount, 0);
  assert.equal(s.unknownCount, 0);

  const todayPoint = s.dailySeries[s.dailySeries.length - 1];
  assert.equal(todayPoint.dateISO, TODAY_ISO);
  assert.equal(todayPoint.voice, 1);
  assert.equal(todayPoint.chat, 1);
  assert.equal(todayPoint.total, 2);

  assert.equal(s.actionBreakdown.length, 2);
  assert.equal(s.topTabQuestions.length, 2);
  assert.equal(s.recentSessions.length, 2);
  assert.equal(s.recentSessions[0].id, 'xev_voice_1');
  assert.equal(s.recentSessions[0].weekdayBn, 'শুক্রবার');
  assert.equal(s.recentSessions[0].weekdayEn, 'Fri');
  assert.equal(s.recentSessions[0].timeEn, '18:00');
  assert.equal(s.recentSessions[0].timeBn, '১৮:০০');
});

test('Range filters (today / 7d / 30d / month) use Asia/Dhaka date boundaries accurately', () => {
  const mkEvent = (id: string, daysAgo: number, userId: string, result: 'success' | 'failed' | 'unknown' = 'success'): XonaUsageEventRecord => {
    const ms = NOW_MS - daysAgo * 24 * 60 * 60 * 1000;
    const { dateISO, monthISO } = getDhakaDateAndMonth(ms);
    return {
      id,
      userId,
      userMasked: maskUserIdentifier(userId),
      inputType: daysAgo % 2 === 0 ? 'voice' : 'chat',
      actionCategory: 'guide',
      activeTab: 'dashboard',
      result,
      dateISO,
      monthISO,
      createdAtMs: ms,
    };
  };

  const events: XonaUsageEventRecord[] = [
    mkEvent('e_today', 0, 'u1', 'success'),
    mkEvent('e_5d', 5, 'u2', 'failed'),
    mkEvent('e_20d', 20, 'u3', 'unknown'),
    mkEvent('e_40d', 40, 'u4', 'success'), // previous month (November 2026) & >30d ago
  ];

  const today = computeXonaAnalyticsSummary(events, 'today', NOW_MS);
  assert.equal(today.totalSessions, 1);
  assert.equal(today.todaySessions, 1);

  const d7 = computeXonaAnalyticsSummary(events, '7d', NOW_MS);
  assert.equal(d7.totalSessions, 2);
  assert.equal(d7.activeUsers7d, 2);
  assert.equal(d7.failedCount, 1);

  const d30 = computeXonaAnalyticsSummary(events, '30d', NOW_MS);
  assert.equal(d30.totalSessions, 3);
  assert.equal(d30.activeUsers30d, 3);
  assert.equal(d30.unknownCount, 1);

  const month = computeXonaAnalyticsSummary(events, 'month', NOW_MS);
  // 2026-12-25, 2026-12-20, 2026-12-05 are all December 2026; 40d ago is November 2026
  assert.equal(month.totalSessions, 3);
});

test('Duplicate event IDs are deduplicated and invalid enums rejected', () => {
  const state = createXonaRuntimeState();
  const first = recordXonaUsageEvent(state, {
    id: 'xev_dup_01',
    userId: 'u_dup',
    inputType: 'voice',
    actionCategory: 'expense',
    activeTab: 'expenses',
    result: 'success',
    createdAtMs: NOW_MS,
  });
  const second = recordXonaUsageEvent(state, {
    id: 'xev_dup_01',
    userId: 'u_dup',
    inputType: 'chat',
    actionCategory: 'report',
    activeTab: 'reports',
    result: 'failed',
    createdAtMs: NOW_MS + 1000,
  });
  assert.ok(first);
  assert.equal(second?.id, first.id);
  assert.equal(state.usageEvents.length, 1);

  const badInput = recordXonaUsageEvent(state, {
    inputType: 'invalid_type',
    actionCategory: 'expense',
    result: 'success',
  });
  const badCat = recordXonaUsageEvent(state, {
    inputType: 'chat',
    actionCategory: 'salary_secret_dump',
    result: 'success',
  });
  const badRes = recordXonaUsageEvent(state, {
    inputType: 'chat',
    actionCategory: 'guide',
    result: 'maybe',
  });
  assert.equal(badInput, null);
  assert.equal(badCat, null);
  assert.equal(badRes, null);
  assert.equal(state.usageEvents.length, 1);
});

test('classifyXonaActionCategory and maskUserIdentifier handle all expected cases safely', () => {
  assert.equal(classifyXonaActionCategory({ kind: 'overtime' }), 'overtime');
  assert.equal(classifyXonaActionCategory({ kind: 'attendance' }), 'attendance');
  assert.equal(classifyXonaActionCategory({ kind: 'expense', expenseCategory: 'food' }), 'bazar_list');
  assert.equal(classifyXonaActionCategory({ kind: 'expense', hintText: 'আলু চাল বাজার খরচ' }), 'bazar_list');
  assert.equal(classifyXonaActionCategory({ kind: 'expense', expenseCategory: 'rent' }), 'expense');
  assert.equal(classifyXonaActionCategory({ parsedType: 'query', hintText: 'মাসিক রিপোর্ট' }), 'report');
  assert.equal(classifyXonaActionCategory({ isUnknown: true }), 'unknown');
  assert.equal(classifyXonaActionCategory({ parsedType: 'navigate' }), 'navigation');

  assert.equal(maskUserIdentifier('guest'), 'guest');
  assert.equal(maskUserIdentifier(''), 'guest');
  assert.equal(maskUserIdentifier('sadikul@gmail.com'), 'sa•••@gm••');
  assert.equal(maskUserIdentifier('abcdefghij123456'), 'ab•••456');
});
