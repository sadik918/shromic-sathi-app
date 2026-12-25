import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorkerProfile } from '../types';
import {
  formatProposalConfirmQuestion,
  parseExactMoneyOrNumber,
  parseXonaIntent,
  type XonaDataSnapshot,
} from './xonaActions';

const BASE_PROFILE: WorkerProfile = {
  userId: 'u1',
  fullName: 'রহিম মিয়া',
  photoUrl: '',
  phone: '01700000000',
  address: 'গাজীপুর',
  emergencyContact: '',
  factoryName: 'এবি গার্মেন্টস',
  factoryBranch: '',
  department: 'সুইং',
  designation: 'অপারেটর',
  employeeId: 'E-101',
  employmentType: 'permanent',
  joiningDate: '2025-01-01',
  salaryGrade: '4',
  basicSalary: 6700,
  houseRentAllowance: 3350,
  medicalAllowance: 750,
  transportAllowance: 450,
  foodAllowance: 1250,
  attendanceBonus: 0,
  grossSalary: 12500,
  otWageBase: 'basic',
  otDivisor: 208,
  otMultiplier: 2,
  effectiveFrom: '2025-01-01',
  language: 'bn',
  privacyConsent: true,
};

function makeEmptySnapshot(): XonaDataSnapshot {
  return {
    todayISO: '2026-12-24', // Thursday
    currentMonthISO: '2026-12',
    selectedMonth: '2026-12',
    profile: { ...BASE_PROFILE },
    overtime: [],
    salaryRecords: [],
    payments: [],
    attendance: [],
    expenses: [],
    loans: [],
    reminders: [],
    alarms: [],
  };
}

test('Overtime command builds exact confirmation question with weekday and exact paisa', () => {
  const res = parseXonaIntent('আজকে ২ ঘণ্টা ওভারটাইম', makeEmptySnapshot());
  assert.equal(res.type, 'action');
  assert.equal(res.proposal.kind, 'overtime');
  assert.equal(res.proposal.date, '2026-12-24');
  assert.equal(res.proposal.hours, 2);
  assert.equal(res.proposal.hourlyRate, 64.42);
  assert.equal(res.proposal.estimatedEarnings, 128.85);
  assert.equal(res.proposal.fridayChoiceNeeded, false);

  const q = formatProposalConfirmQuestion(res.proposal, '2026-12-24', 'bn');
  assert.equal(q, 'আজ ২৪ ডিসেম্বর, বৃহস্পতিবার — ওভারটাইম ২ ঘণ্টা যোগ করবো?');
});

test('Overtime duplicate warns with old value, and delete/edit show old value', () => {
  const snap = makeEmptySnapshot();
  snap.overtime = [
    {
      id: 'ot_1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      startTime: '17:00',
      endTime: '19:00',
      breakMinutes: 0,
      totalMinutes: 120,
      approvedHours: 2,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 128.85,
      notes: '২ ঘণ্টা',
    },
  ];

  const edit = parseXonaIntent('আজকের ওভারটাইম বদলে ৩ ঘণ্টা করো', snap);
  assert.equal(edit.type, 'action');
  assert.equal(edit.proposal.operation, 'update');
  assert.equal(edit.proposal.hours, 3);
  assert.ok(edit.proposal.oldValueSummaryBn?.includes('২ ঘণ্টা'));
  assert.ok(edit.proposal.previousRecord);

  const dup = parseXonaIntent('আজকে ২.৫ ঘণ্টা ওভারটাইম', snap);
  assert.equal(dup.type, 'action');
  assert.ok(dup.proposal.duplicateWarningBn?.includes('২ ঘণ্টা'));

  const del = parseXonaIntent('আজকের ওভারটাইম মুছে দাও', snap);
  assert.equal(del.type, 'action');
  assert.equal(del.proposal.operation, 'delete');
  assert.ok(del.proposal.oldValueSummaryBn?.includes('২ ঘণ্টা'));
});

test('Friday is NEVER blocked — prompts holiday vs present+OT choice', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25'; // Friday

  const otFri = parseXonaIntent('আজকে ২ ঘণ্টা ওভারটাইম', snap);
  assert.equal(otFri.type, 'action');
  assert.equal(otFri.proposal.fridayChoiceNeeded, true);

  const attFri = parseXonaIntent('আজকে উপস্থিত', snap);
  assert.equal(attFri.type, 'action');
  assert.equal(attFri.proposal.fridayChoiceNeeded, true);
});

test('Expense, income, loan, reminder, alarm, note parse accurately with exact paisa', () => {
  const snap = makeEmptySnapshot();

  assert.equal(parseExactMoneyOrNumber('১২০ টাকা ৫০ পয়সা'), 120.5);
  assert.equal(parseExactMoneyOrNumber('৬০.৫০'), 60.5);

  const exp = parseXonaIntent('বাজার ৫০০', snap);
  assert.equal(exp.type, 'action');
  assert.equal(exp.proposal.kind, 'expense');
  assert.equal(exp.proposal.expenseCategory, 'food');
  assert.equal(exp.proposal.amount, 500);

  const expPaisa = parseXonaIntent('ওষুধ ১২০ টাকা ৫০ পয়সা', snap);
  assert.equal(expPaisa.type, 'action');
  assert.equal(expPaisa.proposal.expenseCategory, 'medical');
  assert.equal(expPaisa.proposal.amount, 120.5);

  const inc = parseXonaIntent('বিকাশে বেতন পেলাম ১৩০০০.৭৫', snap);
  assert.equal(inc.type, 'action');
  assert.equal(inc.proposal.kind, 'income');
  assert.equal(inc.proposal.paymentMethod, 'bkash');
  assert.equal(inc.proposal.amount, 13000.75);
  assert.equal(inc.proposal.isOtherIncome, false);

  const loanBorrow = parseXonaIntent('রহিমের কাছ থেকে ৫০০০ ধার নিলাম', snap);
  assert.equal(loanBorrow.type, 'action');
  assert.equal(loanBorrow.proposal.kind, 'loan');
  assert.equal(loanBorrow.proposal.loanDirection, 'borrowed');
  assert.equal(loanBorrow.proposal.amount, 5000);

  const loanLent = parseXonaIntent('করিমকে ২০০০ টাকা ধার দিলাম', snap);
  assert.equal(loanLent.type, 'action');
  assert.equal(loanLent.proposal.kind, 'loan');
  assert.equal(loanLent.proposal.loanDirection, 'lent');
  assert.equal(loanLent.proposal.amount, 2000);

  const rem = parseXonaIntent('২৮ তারিখ বাসা ভাড়া রিমাইন্ডার', snap);
  assert.equal(rem.type, 'action');
  assert.equal(rem.proposal.kind, 'reminder');
  assert.equal(rem.proposal.date, '2026-12-28');

  const alarm = parseXonaIntent('সকাল ৭টায় অ্যালার্ম দাও', snap);
  assert.equal(alarm.type, 'action');
  assert.equal(alarm.proposal.kind, 'alarm');
  assert.equal(alarm.proposal.alarmTime, '07:00');

  const note = parseXonaIntent('নোট লেখো: কার্ড জমা দিতে হবে', snap);
  assert.equal(note.type, 'action');
  assert.equal(note.proposal.kind, 'note');
  assert.ok(note.proposal.notes?.includes('[নোট]'));
});

test('Real-data queries match tabs exactly and return তথ্য নেই when empty', () => {
  const emptySnap = makeEmptySnapshot();
  emptySnap.profile.basicSalary = 0;
  emptySnap.profile.grossSalary = 0;

  const noOt = parseXonaIntent('ওভারটাইম কত ঘণ্টা', emptySnap);
  assert.equal(noOt.type, 'query');
  assert.equal(noOt.hasData, false);
  assert.ok(noOt.replyBn.includes('তথ্য নেই'));

  const noSal = parseXonaIntent('এই মাসে বেতন কত', emptySnap);
  assert.equal(noSal.type, 'query');
  assert.equal(noSal.hasData, false);
  assert.ok(noSal.replyBn.includes('তথ্য নেই'));

  const noExp = parseXonaIntent('খরচ কত', emptySnap);
  assert.equal(noExp.type, 'query');
  assert.equal(noExp.hasData, false);
  assert.ok(noExp.replyBn.includes('তথ্য নেই'));

  const noAtt = parseXonaIntent('হাজিরা কয়দিন', emptySnap);
  assert.equal(noAtt.type, 'query');
  assert.equal(noAtt.hasData, false);
  assert.ok(noAtt.replyBn.includes('তথ্য নেই'));

  // Populate real data
  const filled = makeEmptySnapshot();
  filled.overtime = [
    {
      id: 'ot1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      startTime: '17:00',
      endTime: '19:00',
      breakMinutes: 0,
      totalMinutes: 120,
      approvedHours: 2,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 128.85,
      notes: '',
    },
  ];
  filled.attendance = [
    {
      id: 'a1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
  ];
  filled.expenses = [
    {
      id: 'e1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      category: 'food',
      amount: 500.5,
      description: 'বাজার',
    },
  ];

  const qOt = parseXonaIntent('ওভারটাইম কত ঘণ্টা', filled);
  assert.equal(qOt.type, 'query');
  assert.equal(qOt.hasData, true);
  assert.ok(qOt.replyBn.includes('২ ঘণ্টা'));

  const qAtt = parseXonaIntent('হাজিরা কয়দিন', filled);
  assert.equal(qAtt.type, 'query');
  assert.equal(qAtt.hasData, true);
  assert.ok(qAtt.replyBn.replace(/\*\*/g, '').includes('উপস্থিত ১ দিন'));

  const qExp = parseXonaIntent('খরচ কত', filled);
  assert.equal(qExp.type, 'query');
  assert.equal(qExp.hasData, true);
  assert.ok(qExp.replyBn.includes('৫০০.৫০'));

  const qSal = parseXonaIntent('এই মাসে বেতন কত', filled);
  assert.equal(qSal.type, 'query');
  assert.equal(qSal.hasData, true);
  assert.ok(qSal.replyBn.includes('আনুমানিক প্রাপ্য'));

  filled.loans = [
    {
      id: 'l1',
      userId: 'u1',
      personName: 'রহিম',
      direction: 'borrowed',
      originalAmount: 5000,
      totalLoanAmount: 5000,
      paidAmount: 1000,
      transactionDate: '2026-12-20',
      repayments: [],
      status: 'partially_repaid',
      isArchived: false,
    },
  ];
  const qLoan = parseXonaIntent('ধার কত', filled);
  assert.equal(qLoan.type, 'query');
  assert.equal(qLoan.hasData, true);
  assert.ok(qLoan.replyBn.includes('৪,০০০'));
});

test('Navigate opens exact tabs and protected settings return guide-only replies', () => {
  const snap = makeEmptySnapshot();

  const navSal = parseXonaIntent('বেতন tab খোলো', snap);
  assert.equal(navSal.type, 'navigate');
  assert.equal(navSal.target.tab, 'salary');

  const navLaw = parseXonaIntent('শ্রম আইন খোলো', snap);
  assert.equal(navLaw.type, 'navigate');
  assert.equal(navLaw.target.sub, 'calculator');
  assert.equal(navLaw.target.subTabHint, 'law');

  const protSal = parseXonaIntent('বেসিক বেতন বদলাও', snap);
  assert.equal(protSal.type, 'protected_guide');
  assert.equal(protSal.navigate.sub, 'profile');

  const protSub = parseXonaIntent('সাবস্ক্রিপশন কেনো', snap);
  assert.equal(protSub.type, 'protected_guide');
  assert.equal(protSub.navigate.sub, 'subscriptions');

  const protProf = parseXonaIntent('পাসওয়ার্ড বদলাও', snap);
  assert.equal(protProf.type, 'protected_guide');
  assert.equal(protProf.navigate.sub, 'profile');
});

test('Ambiguous commands ask one short question and NEVER guess amount or alarm period', () => {
  const snap = makeEmptySnapshot();

  const noAmtExp = parseXonaIntent('বাজার করলাম', snap);
  assert.equal(noAmtExp.type, 'clarify');
  assert.equal(noAmtExp.clarification.pendingKind, 'expense');

  // Follow-up reply resolves cleanly
  const followExp = parseXonaIntent('৫০০', snap, noAmtExp.clarification);
  assert.equal(followExp.type, 'action');
  assert.equal(followExp.proposal.kind, 'expense');
  assert.equal(followExp.proposal.amount, 500);

  const noHrsOt = parseXonaIntent('ওভারটাইম যোগ করো', snap);
  assert.equal(noHrsOt.type, 'clarify');
  assert.equal(noHrsOt.clarification.pendingKind, 'overtime');

  const bareAmt = parseXonaIntent('৫০০ টাকা', snap);
  assert.equal(bareAmt.type, 'clarify');
  assert.equal(bareAmt.clarification.pendingAmount, 500);

  const noAlarmTime = parseXonaIntent('অ্যালার্ম দাও', snap);
  assert.equal(noAlarmTime.type, 'clarify');
  assert.equal(noAlarmTime.clarification.pendingKind, 'alarm');

  const ambigAlarm = parseXonaIntent('৭টায় অ্যালার্ম দাও', snap);
  assert.equal(ambigAlarm.type, 'clarify');
  assert.equal(ambigAlarm.clarification.pendingAlarmHour, 7);

  const followAlarm = parseXonaIntent('সকাল ৭টা', snap, ambigAlarm.clarification);
  assert.equal(followAlarm.type, 'action');
  assert.equal(followAlarm.proposal.alarmTime, '07:00');
});

test('Prompt 56: how-to guide questions NEVER auto-navigate, explicit open/go verbs navigate, and overtime action keeps confirm card', () => {
  const snap = makeEmptySnapshot();

  const howToQueries = [
    'হাজিরা tab-এ কীভাবে কাজ করবো?',
    'বেতন tab-এ কীভাবে কাজ করবো?',
    'হিসাব tab-এ কীভাবে কাজ করবো?',
    'How do I use the attendance tab?',
    'ওভারটাইম কিভাবে ব্যবহার করবো',
  ];
  for (const q of howToQueries) {
    const parsed = parseXonaIntent(q, snap);
    assert.notEqual(
      parsed.type,
      'navigate',
      `Guide question must never auto-navigate: "${q}"`
    );
  }

  const navSalary = parseXonaIntent('বেতন tab খোলো', snap);
  assert.equal(navSalary.type, 'navigate');
  assert.equal(navSalary.target.tab, 'salary');

  const navAtt = parseXonaIntent('হাজিরা যাও', snap);
  assert.equal(navAtt.type, 'navigate');
  assert.equal(navAtt.target.tab, 'attendance');

  const navOpenEn = parseXonaIntent('open salary', snap);
  assert.equal(navOpenEn.type, 'navigate');
  assert.equal(navOpenEn.target.tab, 'salary');

  const otAction = parseXonaIntent('আজকে ২ ঘণ্টা ওভারটাইম', snap);
  assert.equal(otAction.type, 'action');
  assert.equal(otAction.proposal.kind, 'overtime');
  assert.equal(otAction.proposal.hours, 2);
});

test('Prompt 57: exact Friday guide example NEVER triggers attendance entry/clarify; entry facts, navigate, and report queries follow strict order', () => {
  const fridaySnap = makeEmptySnapshot();
  fridaySnap.todayISO = '2026-12-25'; // Friday!

  // 1. GUIDE first — NEVER entry, NEVER Friday clarify, NEVER navigate!
  const guideExamples = [
    'হাজিরা tab-এ কীভাবে কাজ করবো?',
    'বেতন tab-এ কীভাবে কাজ করবো?',
    'হিসাব tab-এ কীভাবে কাজ করবো?',
    'ওভারটাইম কী করে ব্যবহার করবো',
    'হাজিরা সম্পর্কে বুঝিয়ে বলো',
    'বেতন আমাকে শেখাও',
    'how to use attendance tab',
    'হাজিরা tab?',
  ];
  for (const q of guideExamples) {
    const res = parseXonaIntent(q, fridaySnap);
    assert.equal(
      res.type,
      'none',
      `Guide question must return none from action parser (routed to built-in guide): "${q}" got ${res.type}`
    );
  }

  // Even if a stale attendance clarification was pending, a new guide question wins!
  const staleClarify = {
    questionBn: 'উপস্থিত নাকি ছুটি?',
    questionEn: 'Present or leave?',
    pendingKind: 'attendance' as const,
    pendingDate: '2026-12-25',
  };
  assert.equal(parseXonaIntent('হাজিরা tab-এ কীভাবে কাজ করবো?', fridaySnap, staleClarify).type, 'none');

  // 2. ENTRY only on stated facts -> confirm card (proposal)
  const attEntry = parseXonaIntent('আজ উপস্থিত', fridaySnap);
  assert.equal(attEntry.type, 'action');
  assert.equal(attEntry.proposal.kind, 'attendance');
  assert.equal(attEntry.proposal.attendanceStatus, 'present');

  const otEntry = parseXonaIntent('ওভারটাইম ২ ঘণ্টা হইছে', fridaySnap);
  assert.equal(otEntry.type, 'action');
  assert.equal(otEntry.proposal.kind, 'overtime');
  assert.equal(otEntry.proposal.hours, 2);

  const expEntry = parseXonaIntent('বাজার খরচ ৫০০', fridaySnap);
  assert.equal(expEntry.type, 'action');
  assert.equal(expEntry.proposal.kind, 'expense');
  assert.equal(expEntry.proposal.amount, 500);

  // 3. NAVIGATE only explicit খোলো/যাও/open
  assert.equal(parseXonaIntent('বেতন tab খোলো', fridaySnap).type, 'navigate');
  assert.equal(parseXonaIntent('হাজিরা যাও', fridaySnap).type, 'navigate');
  assert.equal(parseXonaIntent('open expenses', fridaySnap).type, 'navigate');

  // 4. REPORT / data query (including trailing ?) returns real data or honest empty message
  const trulyEmptySnap: XonaDataSnapshot = {
    ...fridaySnap,
    profile: { ...fridaySnap.profile, basicSalary: 0, grossSalary: 0 },
  };
  const emptyReport = parseXonaIntent('আমার রিপোর্ট', trulyEmptySnap);
  assert.equal(emptyReport.type, 'query');
  assert.equal(emptyReport.hasData, false);
  assert.ok(emptyReport.replyBn.includes('তথ্য নেই'));

  const populatedReport = parseXonaIntent('আমার রিপোর্ট', fridaySnap);
  assert.equal(populatedReport.type, 'query');
  assert.equal(populatedReport.hasData, true);
  assert.ok(populatedReport.replyBn.includes('মাসের রিপোর্ট'));

  const qSalWithMark = parseXonaIntent('আমার বেতন কত?', fridaySnap);
  assert.equal(qSalWithMark.type, 'query');

  // Prompt 58: natural varied Bangla navigation reply (never robotic "Opened ..." stub!)
  const navSalReply = parseXonaIntent('বেতন tab খোলো', fridaySnap);
  assert.equal(navSalReply.type, 'navigate');
  if (navSalReply.type === 'navigate') {
    assert.ok(navSalReply.replyBn.includes('বেতন'));
    assert.ok(!/^opened\b/i.test(navSalReply.replyEn));
  }

  // Prompt 58: overtime confirm question in full Bangla with date, weekday, hours
  const otConfirm = formatProposalConfirmQuestion(otEntry.proposal, fridaySnap.todayISO, 'bn');
  assert.ok(otConfirm.includes('শুক্রবার'));
  assert.ok(otConfirm.includes('ওভারটাইম'));
  assert.ok(otConfirm.includes('২ ঘণ্টা'));
});

test('Prompt 60: real-data queries return structured table, progress bar, and mini chart richBlocks', () => {
  const snap = makeEmptySnapshot();
  snap.profile.monthlyBudgetTarget = 2000;
  snap.attendance = [
    {
      id: 'a1',
      userId: 'u1',
      date: '2026-12-23',
      month: '2026-12',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
  ];
  snap.overtime = [
    {
      id: 'o1',
      userId: 'u1',
      date: '2026-12-23',
      month: '2026-12',
      startTime: '17:00',
      endTime: '19:00',
      breakMinutes: 0,
      totalMinutes: 120,
      approvedHours: 2,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 128.85,
      notes: '',
    },
  ];
  snap.expenses = [
    {
      id: 'e1',
      userId: 'u1',
      date: '2026-12-23',
      month: '2026-12',
      category: 'food',
      amount: 1000,
      description: 'বাজার',
    },
    {
      id: 'e2',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      category: 'transport',
      amount: 500,
      description: 'বাস ভাড়া',
    },
  ];

  // Report query attaches table + mini_chart
  const rep = parseXonaIntent('আমার রিপোর্ট', snap);
  assert.equal(rep.type, 'query');
  assert.ok(rep.richBlocks?.some((b) => b.type === 'table'));
  assert.ok(rep.richBlocks?.some((b) => b.type === 'mini_chart'));
  assert.ok(rep.replyBn.includes('###'));

  // Salary query attaches table + progress bar
  const sal = parseXonaIntent('আমার বেতন কত?', snap);
  assert.equal(sal.type, 'query');
  assert.ok(sal.richBlocks?.some((b) => b.type === 'table'));
  assert.ok(sal.richBlocks?.some((b) => b.type === 'progress'));

  // Expense query attaches mini_chart + budget progress bar (75% of 2000)
  const exp = parseXonaIntent('খরচ কত', snap);
  assert.equal(exp.type, 'query');
  assert.ok(exp.richBlocks?.some((b) => b.type === 'mini_chart'));
  const budgetBar = exp.richBlocks?.find((b) => b.type === 'progress');
  assert.ok(budgetBar && budgetBar.type === 'progress');
  assert.equal(budgetBar.percent, 75);

  // Attendance query attaches table + attendance rate progress bar
  const att = parseXonaIntent('হাজিরা কয়দিন', snap);
  assert.equal(att.type, 'query');
  assert.ok(att.richBlocks?.some((b) => b.type === 'table'));
  assert.ok(att.richBlocks?.some((b) => b.type === 'progress'));
});
