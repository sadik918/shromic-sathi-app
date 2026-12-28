import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorkerProfile } from '../types';
import {
  formatProposalConfirmQuestion,
  parseBazarItemList,
  parseExactMoneyOrNumber,
  parseXonaIntent,
  parseXonaProposalDateCorrection,
  recomputeXonaProposalForDate,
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

test('Prompt 62: Banglish and English intents match action/query/guide with mirrored card language', () => {
  const snap = makeEmptySnapshot();
  snap.profile.basicSalary = 15000;
  snap.profile.grossSalary = 20000;

  // Banglish guide -> 'none' (never entry, never navigate)
  const banglishGuide = parseXonaIntent('hajira tab kivabe kaj korbo?', snap);
  assert.equal(banglishGuide.type, 'none');

  // Banglish overtime -> action confirm card with verbatim transcript (mirrors to 'bn')
  const banglishOt = parseXonaIntent('ajke 2 ghonta overtime', snap);
  assert.equal(banglishOt.type, 'action');
  assert.equal(banglishOt.proposal.kind, 'overtime');
  assert.equal(banglishOt.proposal.hours, 2);
  assert.equal(banglishOt.proposal.rawTranscript, 'ajke 2 ghonta overtime');

  // Banglish expense -> food expense confirm card
  const banglishBazar = parseXonaIntent('bazar 500 taka', snap);
  assert.equal(banglishBazar.type, 'action');
  assert.equal(banglishBazar.proposal.kind, 'expense');
  assert.equal(banglishBazar.proposal.expenseCategory, 'food');
  assert.equal(banglishBazar.proposal.amount, 500);

  // Banglish salary query -> query with Bangla & English replies
  const banglishSal = parseXonaIntent('amar beton koto?', snap);
  assert.equal(banglishSal.type, 'query');
  assert.equal(banglishSal.hasData, true);

  // Banglish navigate -> opens Attendance
  const banglishNav = parseXonaIntent('hajira tab kholo', snap);
  assert.equal(banglishNav.type, 'navigate');
  assert.equal(banglishNav.target.tab, 'attendance');

  // English overtime -> action confirm card with verbatim English transcript (mirrors to 'en')
  const enOt = parseXonaIntent('Today 2 hours overtime', snap);
  assert.equal(enOt.type, 'action');
  assert.equal(enOt.proposal.kind, 'overtime');
  assert.equal(enOt.proposal.hours, 2);
  assert.equal(enOt.proposal.rawTranscript, 'Today 2 hours overtime');
});

test('Prompt 63: itemized bazar list parses rows and computes exact total while single bazar keeps clean card', () => {
  const snap = makeEmptySnapshot();

  const bnItems = parseBazarItemList('বাজার: চাল ৩০০, ডাল ১৫০, তেল ২০০');
  assert.equal(bnItems.length, 3);
  assert.deepEqual(bnItems, [
    { label: 'চাল', amount: 300 },
    { label: 'ডাল', amount: 150 },
    { label: 'তেল', amount: 200 },
  ]);

  const bazarProposal = parseXonaIntent('বাজার: চাল ৩০০, ডাল ১৫০, তেল ২০০', snap);
  assert.equal(bazarProposal.type, 'action');
  assert.equal(bazarProposal.proposal.kind, 'expense');
  assert.equal(bazarProposal.proposal.expenseCategory, 'food');
  assert.equal(bazarProposal.proposal.amount, 650);
  assert.equal(bazarProposal.proposal.items?.length, 3);

  // Spoken multi-item without commas
  const spokenItems = parseBazarItemList('চাল ৩০০ টাকা ডাল ১৫০.৫০ টাকা');
  assert.equal(spokenItems.length, 2);
  assert.equal(spokenItems[1].amount, 150.5);

  // Single bazar expense keeps clean single-amount card without items array
  const singleBazar = parseXonaIntent('বাজার ৫০০ টাকা', snap);
  assert.equal(singleBazar.type, 'action');
  assert.equal(singleBazar.proposal.amount, 500);
  assert.equal(singleBazar.proposal.items, undefined);
});

test('Prompt 66: Friday/date/weekday NEVER invent 12 taka or phantom expense cards; overtime/expense/date/bazar stay strictly distinct', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25'; // Friday

  // 1. Exact owner repro: weekdays containing "বার" NEVER parse as 12 taka!
  assert.equal(parseExactMoneyOrNumber('আজ ২৫ ডিসেম্বর শুক্রবার'), 25); // before date strip, 25 (NOT 12!)
  assert.equal(parseExactMoneyOrNumber('শুক্রবার'), null);
  assert.equal(parseExactMoneyOrNumber('আজ শুক্রবার'), null);
  assert.equal(parseExactMoneyOrNumber('বৃহস্পতিবার'), null);
  assert.equal(parseExactMoneyOrNumber('রবিবার'), null);
  assert.equal(parseExactMoneyOrNumber('একমাত্র আমার সাথে বিচার'), null); // strict Bangla word boundaries
  assert.equal(parseExactMoneyOrNumber('২ বার'), 2); // NOT 12

  // 2. Date-only expressions NEVER create an action card or money clarification
  for (const dateOnlyText of [
    '২৫',
    '২৫ তারিখ',
    '২৫ ডিসেম্বর',
    'ডিসেম্বর ২৫',
    'আজ ২৫ ডিসেম্বর শুক্রবার',
    'শুক্রবার',
    '25 dec',
  ]) {
    const res = parseXonaIntent(dateOnlyText, snap);
    assert.notEqual(res.type, 'action', `Date-only "${dateOnlyText}" must NEVER create an action card`);
    assert.notEqual(res.type, 'clarify', `Date-only "${dateOnlyText}" must NEVER ask money clarification`);
  }

  // 3. Stale bare-amount/expense clarification MUST NOT turn "আজ ২৫ ডিসেম্বর শুক্রবার" into 12 taka expense!
  const staleExpenseClarify = {
    questionBn: 'কত টাকা খরচ হয়েছে?',
    questionEn: 'How much did you spend?',
    pendingKind: 'expense' as const,
    pendingDate: '2026-12-25',
    pendingCategory: 'other' as const,
  };
  const afterStaleDate = parseXonaIntent('আজ ২৫ ডিসেম্বর শুক্রবার', snap, staleExpenseClarify);
  assert.notEqual(afterStaleDate.type, 'action');

  const afterStaleComplaint = parseXonaIntent('সার্ভার কাজ করছে না কেন?', snap, staleExpenseClarify);
  assert.equal(afterStaleComplaint.type, 'none');

  // 4. Bare amount clarification leaves pendingKind undefined (never assumes expense)
  const bare500 = parseXonaIntent('৫০০ টাকা', snap);
  assert.equal(bare500.type, 'clarify');
  assert.equal(bare500.clarification.pendingAmount, 500);
  assert.equal(bare500.clarification.pendingKind, undefined);

  // 5. Overtime hours vs Expense taka vs Date vs Bazar items stay distinct
  const ot = parseXonaIntent('২৫ ডিসেম্বর ৩ ঘণ্টা ওভারটাইম', snap);
  assert.equal(ot.type, 'action');
  assert.equal(ot.proposal.kind, 'overtime');
  assert.equal(ot.proposal.date, '2026-12-25');
  assert.equal(ot.proposal.hours, 3);

  const exp = parseXonaIntent('আজ ২৫ ডিসেম্বর শুক্রবার রিকশা ভাড়া ৬০ টাকা', snap);
  assert.equal(exp.type, 'action');
  assert.equal(exp.proposal.kind, 'expense');
  assert.equal(exp.proposal.date, '2026-12-25');
  assert.equal(exp.proposal.expenseCategory, 'transport');
  assert.equal(exp.proposal.amount, 60);

  const bazarWithDate = parseXonaIntent('আজ ২৫ ডিসেম্বর শুক্রবার বাজার: চাল ৩০০, ডাল ১৫০', snap);
  assert.equal(bazarWithDate.type, 'action');
  assert.equal(bazarWithDate.proposal.kind, 'expense');
  assert.equal(bazarWithDate.proposal.expenseCategory, 'food');
  assert.equal(bazarWithDate.proposal.items?.length, 2);
  assert.equal(bazarWithDate.proposal.amount, 450);

  // 6. Expense keyword with NO amount ("আজ শুক্রবার খরচ") asks instead of inventing 12 taka!
  const noAmtFriExp = parseXonaIntent('আজ শুক্রবার খরচ', snap);
  assert.equal(noAmtFriExp.type, 'clarify');
  assert.equal(noAmtFriExp.clarification.pendingKind, 'expense');
});

test('Prompt 68: date edits recompute weekday, Friday, existing entry & future restriction with zero stale warnings', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25'; // Friday
  snap.overtime = [
    {
      id: 'ot_fri',
      userId: 'u1',
      date: '2026-12-25',
      month: '2026-12',
      startTime: '17:00',
      endTime: '18:00',
      breakMinutes: 0,
      totalMinutes: 60,
      approvedHours: 1,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 64.42,
      notes: '১ ঘণ্টা',
    },
    {
      id: 'ot_22',
      userId: 'u1',
      date: '2026-12-22',
      month: '2026-12',
      startTime: '17:00',
      endTime: '20:00',
      breakMinutes: 0,
      totalMinutes: 180,
      approvedHours: 3,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 193.27,
      notes: '৩ ঘণ্টা',
    },
  ];
  snap.attendance = [
    {
      id: 'att_24',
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

  // Start with Friday overtime card that has BOTH fridayChoiceNeeded AND existing-entry warnings
  const start = parseXonaIntent('আজকে ২ ঘণ্টা ওভারটাইম', snap);
  assert.equal(start.type, 'action');
  assert.equal(start.proposal.fridayChoiceNeeded, true);
  assert.equal(start.proposal.operation, 'update');
  assert.ok(start.proposal.duplicateWarningBn?.includes('১ ঘণ্টা'));
  assert.ok(start.proposal.oldValueSummaryBn?.includes('১ ঘণ্টা'));

  // 1. Edit date to empty Thursday (2026-12-24): stale Friday & duplicate warnings MUST clear!
  const movedThu = recomputeXonaProposalForDate(start.proposal, '2026-12-24', snap);
  assert.equal(movedThu.date, '2026-12-24');
  assert.equal(movedThu.hours, 2);
  assert.equal(movedThu.fridayChoiceNeeded, false);
  assert.equal(movedThu.operation, 'create');
  assert.equal(movedThu.existingId, undefined);
  assert.equal(movedThu.previousRecord, undefined);
  assert.equal(movedThu.duplicateWarningBn, undefined);
  assert.equal(movedThu.oldValueSummaryBn, undefined);
  assert.equal(movedThu.isFutureRestricted, false);
  assert.ok(formatProposalConfirmQuestion(movedThu, snap.todayISO, 'bn').includes('বৃহস্পতিবার'));

  // 2. Edit date onto 2026-12-22 (has existing 3h OT): operation -> update, shows 3h old value
  const movedTue = recomputeXonaProposalForDate(movedThu, '2026-12-22', snap);
  assert.equal(movedTue.operation, 'update');
  assert.equal(movedTue.existingId, 'ot_22');
  assert.ok(movedTue.oldValueSummaryBn?.includes('৩ ঘণ্টা'));
  assert.ok(movedTue.duplicateWarningBn?.includes('৩ ঘণ্টা'));
  assert.equal(movedTue.fridayChoiceNeeded, false);

  // 3. Edit date to a FUTURE date (2026-12-26): sets future warning & clears stale existing warning
  const movedFuture = recomputeXonaProposalForDate(movedTue, '2026-12-26', snap);
  assert.equal(movedFuture.date, '2026-12-26');
  assert.equal(movedFuture.isFutureRestricted, true);
  assert.equal(movedFuture.plannedFutureConfirmed, false);
  assert.ok(movedFuture.futureWarningBn?.includes('ভবিষ্যতের তারিখে'));
  assert.equal(movedFuture.duplicateWarningBn, undefined);
  assert.equal(movedFuture.oldValueSummaryBn, undefined);
  assert.equal(movedFuture.fridayChoiceNeeded, false);

  // 4. Moving back from future to today (Friday) restores Friday choice & clears future warning
  const movedBack = recomputeXonaProposalForDate(movedFuture, '2026-12-25', snap);
  assert.equal(movedBack.isFutureRestricted, false);
  assert.equal(movedBack.futureWarningBn, undefined);
  assert.equal(movedBack.fridayChoiceNeeded, true);

  // 5. Attendance date edit to future restricts cleanly, and moving onto existing date detects update
  const attStart = parseXonaIntent('আজকে উপস্থিত', snap);
  assert.equal(attStart.type, 'action');
  const attThu = recomputeXonaProposalForDate(attStart.proposal, '2026-12-24', snap);
  assert.equal(attThu.operation, 'update');
  assert.equal(attThu.fridayChoiceNeeded, false);
  assert.ok(attThu.oldValueSummaryBn?.includes('উপস্থিত'));

  const attFuture = recomputeXonaProposalForDate(attThu, '2026-12-27', snap);
  assert.equal(attFuture.isFutureRestricted, true);
  assert.equal(attFuture.duplicateWarningBn, undefined);
  assert.ok(attFuture.futureWarningBn?.includes('ভবিষ্যতের তারিখে'));
});

test('Prompt 68: chat date correction updates SAME card keeping hours/amount without re-asking', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25'; // Friday

  const otStart = parseXonaIntent('আজকে ২ ঘণ্টা ওভারটাইম', snap);
  assert.equal(otStart.type, 'action');
  assert.equal(otStart.proposal.fridayChoiceNeeded, true);

  // Exact owner/Muse repro: "তারিখ ভুল, গতকাল ছিল"
  const fixYesterday = parseXonaProposalDateCorrection('তারিখ ভুল, গতকাল ছিল', otStart.proposal, snap);
  assert.ok(fixYesterday);
  assert.equal(fixYesterday.correctedProposal.id, otStart.proposal.id);
  assert.equal(fixYesterday.correctedProposal.date, '2026-12-24');
  assert.equal(fixYesterday.correctedProposal.hours, 2);
  assert.equal(fixYesterday.correctedProposal.fridayChoiceNeeded, false);
  assert.ok(fixYesterday.replyBn.includes('২ ঘণ্টা'));
  assert.ok(fixYesterday.replyBn.includes('গতকাল'));

  // Chat date correction to explicit day & month keeps amount on expense card
  const expStart = parseXonaIntent('বাজার ৩৫০ টাকা', snap);
  assert.equal(expStart.type, 'action');
  const fixDec23 = parseXonaProposalDateCorrection('না, ২৩ ডিসেম্বর ছিল', expStart.proposal, snap);
  assert.ok(fixDec23);
  assert.equal(fixDec23.correctedProposal.id, expStart.proposal.id);
  assert.equal(fixDec23.correctedProposal.date, '2026-12-23');
  assert.equal(fixDec23.correctedProposal.amount, 350);
  assert.equal(fixDec23.correctedProposal.expenseCategory, 'food');

  // Chat date correction to future sets future restriction while keeping 2 hours
  const fixFuture = parseXonaProposalDateCorrection('তারিখ ভুল, আগামীকাল ছিল', otStart.proposal, snap);
  assert.ok(fixFuture);
  assert.equal(fixFuture.correctedProposal.date, '2026-12-26');
  assert.equal(fixFuture.correctedProposal.hours, 2);
  assert.equal(fixFuture.correctedProposal.isFutureRestricted, true);
  assert.ok(fixFuture.correctedProposal.futureWarningBn);

  // Unrelated new entry should NOT be hijacked as a date correction
  const unrelatedNew = parseXonaProposalDateCorrection('গতকাল বাজার ৫০০ টাকা', otStart.proposal, snap);
  assert.equal(unrelatedNew, null);
});

test('Prompt 71: typo-tolerant understanding handles 12+ misspellings, broken Banglish, missing spaces, mixed text & voice STT errors cleanly', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-24'; // Thursday (non-Friday so regular present/OT stay clean)
  snap.profile.basicSalary = 12000;
  snap.profile.grossSalary = 16000;

  // 1. Misspelled Bangla overtime ("অভারটাইম ২ গন্টা")
  const otTypoBn = parseXonaIntent('অভারটাইম ২ গন্টা', snap);
  assert.equal(otTypoBn.type, 'action');
  assert.equal(otTypoBn.proposal.kind, 'overtime');
  assert.equal(otTypoBn.proposal.hours, 2);

  // 2. Missing spaces + mixed Bangla/English/digits ("আজ২ঘন্টাওটি")
  const otNoSpace = parseXonaIntent('আজ২ঘন্টাওটি', snap);
  assert.equal(otNoSpace.type, 'action');
  assert.equal(otNoSpace.proposal.kind, 'overtime');
  assert.equal(otNoSpace.proposal.hours, 2);

  // 3. Broken Banglish overtime ("ajk 3 gonta ovartim")
  const otBrokenBanglish = parseXonaIntent('ajk 3 gonta ovartim', snap);
  assert.equal(otBrokenBanglish.type, 'action');
  assert.equal(otBrokenBanglish.proposal.kind, 'overtime');
  assert.equal(otBrokenBanglish.proposal.hours, 3);

  // 4. Misspelled English overtime ("Today 2.5 hours overtim")
  const otEnTypo = parseXonaIntent('Today 2.5 hours overtim', snap);
  assert.equal(otEnTypo.type, 'action');
  assert.equal(otEnTypo.proposal.kind, 'overtime');
  assert.equal(otEnTypo.proposal.hours, 2.5);

  // 5. Attendance colloquial/STT "হাজির" ("আজকে হাজির") -> present confirm card
  const attHajir = parseXonaIntent('আজকে হাজির', snap);
  assert.equal(attHajir.type, 'action');
  assert.equal(attHajir.proposal.kind, 'attendance');
  assert.equal(attHajir.proposal.attendanceStatus, 'present');

  // 6. Misspelled attendance ("আজ অনুপস্তিত" & "ajke presnt")
  const attTypoBn = parseXonaIntent('আজ অনুপস্তিত', snap);
  assert.equal(attTypoBn.type, 'action');
  assert.equal(attTypoBn.proposal.kind, 'attendance');
  assert.equal(attTypoBn.proposal.attendanceStatus, 'absent');

  const attBanglish = parseXonaIntent('ajke presnt', snap);
  assert.equal(attBanglish.type, 'action');
  assert.equal(attBanglish.proposal.kind, 'attendance');
  assert.equal(attBanglish.proposal.attendanceStatus, 'present');

  // 7. Ambiguous attendance typo ("hazira" / "atendance") -> asks ONE short clarify question with chips (never "বুঝতে পারিনি")
  const attClarify = parseXonaIntent('atendance', snap);
  assert.equal(attClarify.type, 'clarify');
  assert.equal(attClarify.clarification.pendingKind, 'attendance');
  assert.ok((attClarify.clarification.quickRepliesBn?.length || 0) >= 2);

  // 8. Misspelled salary received ("বেতণ পাইছি ১৫০০০ তাকা" & missing-space "betn15000 pelam")
  const salTypoBn = parseXonaIntent('বেতণ পাইছি ১৫০০০ তাকা', snap);
  assert.equal(salTypoBn.type, 'action');
  assert.equal(salTypoBn.proposal.kind, 'income');
  assert.equal(salTypoBn.proposal.isOtherIncome, false);
  assert.equal(salTypoBn.proposal.amount, 15000);

  const salNoSpace = parseXonaIntent('betn15000 pelam', snap);
  assert.equal(salNoSpace.type, 'action');
  assert.equal(salNoSpace.proposal.kind, 'income');
  assert.equal(salNoSpace.proposal.amount, 15000);

  // 9. Broken Banglish salary query ("amr beton kto?")
  const salQuery = parseXonaIntent('amr beton kto?', snap);
  assert.equal(salQuery.type, 'query');
  assert.equal(salQuery.hasData, true);

  // 10. Misspelled expense & bazar with missing space ("খরজ ১২০ তাকা", "বজার: চাল৩০০, ডাল১৫০", "khoroc250")
  const expTypo = parseXonaIntent('খরজ ১২০ তাকা', snap);
  assert.equal(expTypo.type, 'action');
  assert.equal(expTypo.proposal.kind, 'expense');
  assert.equal(expTypo.proposal.amount, 120);

  const bazarNoSpace = parseXonaIntent('বজার: চাল৩০০, ডাল১৫০', snap);
  assert.equal(bazarNoSpace.type, 'action');
  assert.equal(bazarNoSpace.proposal.kind, 'expense');
  assert.equal(bazarNoSpace.proposal.expenseCategory, 'food');
  assert.equal(bazarNoSpace.proposal.items?.length, 2);
  assert.equal(bazarNoSpace.proposal.amount, 450);

  const khorocNoSpace = parseXonaIntent('khoroc250', snap);
  assert.equal(khorocNoSpace.type, 'action');
  assert.equal(khorocNoSpace.proposal.kind, 'expense');
  assert.equal(khorocNoSpace.proposal.amount, 250);

  // 11. Guide questions with misspelled Bangla/Banglish still route to 'none' (built-in guide), never fake entry
  const guideTypo1 = parseXonaIntent('কিবাবে বেতণ হিশাব করে?', snap);
  assert.equal(guideTypo1.type, 'none');
  const guideTypo2 = parseXonaIntent('atendance tab kivab kaj korbo?', snap);
  assert.equal(guideTypo2.type, 'none');

  // 12. Voice STT multi-word errors & number safety ("হাজার" NEVER conflates with "হাজির"!)
  const voiceStt = parseXonaIntent('দুই হাজার টাকা বাজার খরচ', snap);
  assert.equal(voiceStt.type, 'action');
  assert.equal(voiceStt.proposal.kind, 'expense');
  assert.equal(voiceStt.proposal.amount, 2000);

  // Bare ambiguous expense typo asks once with quick chips
  const bareExpTypo = parseXonaIntent('খরজ', snap);
  assert.equal(bareExpTypo.type, 'clarify');
  assert.equal(bareExpTypo.clarification.pendingKind, 'expense');
  assert.ok((bareExpTypo.clarification.quickRepliesBn?.length || 0) >= 3);
});

test('Prompt 76: monthly report query builds rich card + previous month comparison + chart + TTS-clean Bangla summary + open reports CTA', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25';
  snap.currentMonthISO = '2026-12';
  snap.selectedMonth = '2026-12';

  snap.attendance = [
    {
      id: 'att_20261224',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
    {
      id: 'att_20261124',
      userId: 'u1',
      date: '2026-11-24',
      month: '2026-11',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
  ];
  snap.overtime = [
    {
      id: 'ot_dec_1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      startTime: '17:00',
      endTime: '20:00',
      breakMinutes: 0,
      totalMinutes: 180,
      approvedHours: 3,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 64.42,
      estimatedEarnings: 193.27,
      notes: '',
    },
    {
      id: 'ot_nov_1',
      userId: 'u1',
      date: '2026-11-20',
      month: '2026-11',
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
      id: 'exp_dec_1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      category: 'food',
      amount: 2000,
      description: 'বাজার',
    },
    {
      id: 'exp_nov_1',
      userId: 'u1',
      date: '2026-11-18',
      month: '2026-11',
      category: 'food',
      amount: 1500,
      description: 'বাজার',
    },
  ];

  const report = parseXonaIntent('এই মাসের রিপোর্ট দেখাও', snap);
  assert.equal(report.type, 'query');
  assert.equal(report.hasData, true);
  assert.equal(report.navigate?.tab, 'more');
  assert.equal(report.navigate?.sub, 'reports');
  assert.equal(report.navigate?.labelBn, 'রিপোর্ট পেজ');
  assert.ok(!report.replyBn.includes('/'), 'TTS voice summary should not contain slash symbols');
  assert.ok(report.replyBn.includes('উপস্থিতি') && report.replyBn.includes('ওভারটাইম'));

  const blocks = report.richBlocks || [];
  assert.ok(blocks.some((b) => b.type === 'table'));
  assert.ok(blocks.some((b) => b.type === 'table' && b.title?.includes('আগের মাসের তুলনা')));
  assert.ok(blocks.some((b) => b.type === 'progress'));
  assert.ok(blocks.some((b) => b.type === 'mini_chart'));
});

test('Prompt 77: "আজ ২০০০ টাকা বাজার করছি" parses clean single-item food expense for today', () => {
  const snap = makeEmptySnapshot();
  snap.todayISO = '2026-12-25';
  snap.currentMonthISO = '2026-12';
  snap.selectedMonth = '2026-12';

  const res = parseXonaIntent('আজ ২০০০ টাকা বাজার করছি', snap);
  assert.equal(res.type, 'action');
  assert.equal(res.proposal.kind, 'expense');
  assert.equal(res.proposal.expenseCategory, 'food');
  assert.equal(res.proposal.amount, 2000);
  assert.equal(res.proposal.date, '2026-12-25');
  assert.equal(res.proposal.title, 'বাজার');
});

test('Prompt 78: report chat card ALWAYS builds real-data mini chart (bar + donut with expenses, bar chart even when expenses=0) + table + Report button', () => {
  // Case 1: Attendance + OT + Salary only (0 expenses) -> STILL includes bar mini_chart + table + report nav
  const snapNoExp = makeEmptySnapshot();
  snapNoExp.todayISO = '2026-12-25';
  snapNoExp.currentMonthISO = '2026-12';
  snapNoExp.selectedMonth = '2026-12';
  snapNoExp.attendance = [
    {
      id: 'att_1',
      userId: 'u1',
      date: '2026-12-24',
      month: '2026-12',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
    {
      id: 'att_2',
      userId: 'u1',
      date: '2026-12-25',
      month: '2026-12',
      status: 'present',
      leaveCategory: 'none',
      checkIn: '08:00',
      checkOut: '17:00',
      notes: '',
    },
  ];
  snapNoExp.overtime = [
    {
      id: 'ot_1',
      userId: 'u1',
      date: '2026-12-25',
      month: '2026-12',
      startTime: '17:00',
      endTime: '20:00',
      breakMinutes: 0,
      totalMinutes: 180,
      approvedHours: 3,
      basicSalarySnapshot: 6700,
      divisorSnapshot: 208,
      multiplierSnapshot: 2,
      hourlyRateSnapshot: 75,
      estimatedEarnings: 225,
      notes: '',
    },
  ];
  const repNoExp = parseXonaIntent('রিপোর্ট দেখাও', snapNoExp);
  assert.equal(repNoExp.type, 'query');
  assert.equal(repNoExp.hasData, true);
  assert.equal(repNoExp.navigate?.tab, 'more');
  assert.equal(repNoExp.navigate?.sub, 'reports');
  const blocksNoExp = repNoExp.richBlocks || [];
  assert.ok(blocksNoExp.some((b) => b.type === 'table'));
  assert.ok(
    blocksNoExp.some((b) => b.type === 'mini_chart' && b.variant === 'bar' && b.items.length >= 2),
    'Report with 0 expenses must still render a real-data mini bar chart'
  );

  // Case 2: With expenses + salary/OT -> renders BOTH bar chart and expense donut chart
  snapNoExp.expenses = [
    { id: 'e1', userId: 'u1', date: '2026-12-25', month: '2026-12', category: 'food', amount: 1800, description: 'বাজার' },
    { id: 'e2', userId: 'u1', date: '2026-12-20', month: '2026-12', category: 'transport', amount: 400, description: 'বাস' },
  ];
  const repWithExp = parseXonaIntent('রিপোর্টটা দেখাও', snapNoExp);
  assert.equal(repWithExp.type, 'query');
  const blocksWithExp = repWithExp.richBlocks || [];
  assert.ok(blocksWithExp.some((b) => b.type === 'mini_chart' && b.variant === 'bar'));
  const donut = blocksWithExp.find((b) => b.type === 'mini_chart' && b.variant === 'donut');
  assert.ok(donut && donut.type === 'mini_chart');
  assert.equal(donut.items.length, 2);
});

test('Live profile editing (emergency contact, phone, address, shift, factory) and Bangla voice reliability fixes', async () => {
  const fs = await import('node:fs');
  const snap = makeEmptySnapshot();

  // 1) Asking to add emergency contact without a number opens clarify for emergencyContact (never mis-parsed)
  const askEmg = parseXonaIntent('আমার জরুরি যোগাযোগ নাম্বারটা যোগ করো', snap);
  assert.equal(askEmg.type, 'clarify');
  assert.equal(askEmg.clarification.pendingKind, 'profile');
  assert.equal(askEmg.clarification.pendingProfileField, 'emergencyContact');

  // 2) Bare phone number follow-up resolves cleanly to profile emergencyContact (NEVER expense/loan!)
  const followEmg = parseXonaIntent('০১৭১২৩৪৫৬৭৮', snap, askEmg.clarification);
  assert.equal(followEmg.type, 'action');
  assert.equal(followEmg.proposal.kind, 'profile');
  assert.equal(followEmg.proposal.profileUpdates?.emergencyContact, '01712345678');

  // 3) Direct emergency contact with name + number
  const directEmg = parseXonaIntent('জরুরি যোগাযোগ মা 01811223344 যোগ করো', snap);
  assert.equal(directEmg.type, 'action');
  assert.equal(directEmg.proposal.kind, 'profile');
  assert.ok(String(directEmg.proposal.profileUpdates?.emergencyContact || '').includes('01811223344'));

  // 4) Mobile / phone number
  const phoneRes = parseXonaIntent('আমার মোবাইল নাম্বার 01911223344 সেট করো', snap);
  assert.equal(phoneRes.type, 'action');
  assert.equal(phoneRes.proposal.kind, 'profile');
  assert.equal(phoneRes.proposal.profileUpdates?.phone, '01911223344');

  // 5) Address
  const addrRes = parseXonaIntent('ঠিকানা গাজীপুর, টঙ্গী যোগ করো', snap);
  assert.equal(addrRes.type, 'action');
  assert.equal(addrRes.proposal.kind, 'profile');
  assert.ok(String(addrRes.proposal.profileUpdates?.address || '').includes('গাজীপুর'));

  // 6) Shift change (direct + clarify)
  const shiftRes = parseXonaIntent('শিফট চেঞ্জ করে নাইট শিফট করো', snap);
  assert.equal(shiftRes.type, 'action');
  assert.equal(shiftRes.proposal.kind, 'profile');
  assert.equal(shiftRes.proposal.profileUpdates?.shiftPattern, 'night');

  const askShift = parseXonaIntent('শিফট চেঞ্জ করো', snap);
  assert.equal(askShift.type, 'clarify');
  assert.equal(askShift.clarification.pendingProfileField, 'shiftPattern');
  assert.ok(askShift.clarification.quickRepliesBn?.includes('নাইট শিফট'));

  // 7) Factory name
  const facRes = parseXonaIntent('কারখানার নাম এপেক্স গার্মেন্টস সেট করো', snap);
  assert.equal(facRes.type, 'action');
  assert.equal(facRes.proposal.kind, 'profile');
  assert.ok(String(facRes.proposal.profileUpdates?.factoryName || '').includes('এপেক্স'));

  // 8) Core voice reliability fixes verified in source
  const ttsSrc = fs.readFileSync(new URL('./xonaTts.ts', import.meta.url), 'utf8');
  const serverSrc = fs.readFileSync(new URL('./xonaServer.ts', import.meta.url), 'utf8');
  const entryServerSrc = fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
  assert.ok(ttsSrc.includes('const startGuardMs = 4500;'), 'Bangla device TTS must get full 4500ms cold-start guard');
  assert.ok(ttsSrc.includes("nativeLocale: 'bn-IN'"), 'Native Android bn-IN retry fallback must be wired');
  assert.ok(ttsSrc.includes('const CALL_REMOTE_TTS_BUDGET_MS = 6_500;'));
  assert.ok(serverSrc.includes('setTimeout(startFallback, 350)'));
  assert.ok(entryServerSrc.includes('একটু অপেক্ষা করুন, দেখে নিচ্ছি।'));
});
