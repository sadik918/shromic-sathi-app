import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getLoginDemoDateBundle } from './loginDemoDates';

describe('loginDemoDates dynamic current-month helpers', () => {
  it('formats December 2026 in Asia/Dhaka without hardcoded November/old dates', () => {
    const sampleDate = new Date('2026-12-16T09:00:00.000Z');
    const bundle = getLoginDemoDateBundle(sampleDate);

    assert.equal(bundle.monthYearBn, 'ডিসেম্বর ২০২৬');
    assert.equal(bundle.monthYearEn, 'Dec 2026');
    assert.equal(bundle.shortMonthBn, 'ডিসেম্বর');
    assert.equal(bundle.shortMonthEn, 'Dec');
    assert.deepEqual(bundle.trendMonthsBn, ['সেপ্টে', 'অক্টো', 'নভে', 'ডিসে']);
    assert.deepEqual(bundle.trendMonthsEn, ['Sep', 'Oct', 'Nov', 'Dec']);
    assert.ok(bundle.todayWithWeekdayBn.includes('১৬ ডিসেম্বর'));
    assert.ok(bundle.todayWithWeekdayBn.includes('বুধবার'));
    assert.ok(bundle.todayWithWeekdayEn.includes('16 Dec'));
    assert.ok(bundle.todayWithWeekdayEn.includes('Wed'));
    assert.ok(bundle.recentFridayWithWeekdayBn.includes('শুক্রবার'));
    assert.ok(bundle.recentFridayWithWeekdayEn.includes('Fri'));
    assert.ok(bundle.upcomingDueDateWithWeekdayBn.includes('বুধবার'));
    assert.equal(bundle.payslipFileBn, 'ডিসে_পে-স্লিপ.pdf');
    assert.equal(bundle.payslipFileEn, 'Dec_Payslip.pdf');

    // Every holiday (Friday) cell must land in Friday column (index % 7 === 6 in Sat-Fri grid)
    bundle.calendarDays.forEach((cell, idx) => {
      if (cell.type === 'holiday') {
        assert.equal(idx % 7, 6);
      }
    });
  });

  it('wraps 4-month trend labels across year boundaries cleanly (e.g. Feb)', () => {
    const febDate = new Date('2027-02-10T06:00:00.000Z');
    const bundle = getLoginDemoDateBundle(febDate);

    assert.equal(bundle.monthYearBn, 'ফেব্রুয়ারি ২০২৭');
    assert.equal(bundle.monthYearEn, 'Feb 2027');
    assert.deepEqual(bundle.trendMonthsBn, ['নভে', 'ডিসে', 'জানু', 'ফেব্রু']);
    assert.deepEqual(bundle.trendMonthsEn, ['Nov', 'Dec', 'Jan', 'Feb']);
    assert.ok(bundle.todayWithWeekdayBn.includes('বুধবার'));
  });
});
