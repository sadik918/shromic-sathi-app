import type {
  AttendanceRecord,
  ExpenseRecord,
  Language,
  OvertimeRecord,
  SalaryRecord,
  SavingsGoal,
  VaultDocument,
  WorkerProfile,
} from '../types';
import { toBengaliDigits } from './subscriptionLogic';

export interface ProfileAchievementBadge {
  id: string;
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  iconKey: 'calendar' | 'award' | 'layers' | 'banknote' | 'piggy' | 'shield';
}

export function getRealAccountEmail(email?: string | null): string {
  const clean = String(email || '').trim();
  if (!clean) return '';
  if (clean.toLowerCase().endsWith('@shromiksathi.app')) return '';
  return clean;
}

/** Masks email for safe display on the Worker ID card and exported image. */
export function maskProfileEmail(email?: string | null): string {
  const real = getRealAccountEmail(email);
  if (!real) return '';
  const atIdx = real.indexOf('@');
  if (atIdx <= 0) return '';
  const local = real.slice(0, atIdx);
  const domain = real.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  const start = local.slice(0, 2);
  const end = local.length > 4 ? local.slice(-1) : '';
  return `${start}***${end}@${domain}`;
}

/** Returns user's saved card ID or a deterministic short reference from real UID. */
export function getRealWorkerIdDisplay(params: {
  employeeId?: string | null;
  uid?: string | null;
}): { value: string; isFromAccountFallback: boolean } {
  const emp = String(params.employeeId || '').trim();
  if (emp) return { value: emp, isFromAccountFallback: false };
  const uid = String(params.uid || '').trim().replace(/[^a-zA-Z0-9]/g, '');
  if (uid.length >= 4) {
    return {
      value: `ID-${uid.slice(0, 6).toUpperCase()}`,
      isFromAccountFallback: true,
    };
  }
  return { value: '', isFromAccountFallback: false };
}

/** True when joining date looks like an untouched default rather than user's entered date. */
export function isDefaultProfileJoiningDate(
  profile: Partial<WorkerProfile>,
  todayISO: string
): boolean {
  const join = String(profile.joiningDate || '').trim().slice(0, 10);
  if (!join) return true;
  const cleanToday = String(todayISO || '').trim().slice(0, 10);
  const noFactoryInfo =
    !String(profile.factoryName || '').trim() &&
    !String(profile.designation || '').trim() &&
    !String(profile.employeeId || '').trim();
  return join === cleanToday && noFactoryInfo;
}

export function isSalaryStructureDefaultUnset(params: {
  basicSalary?: number;
  grossSalary?: number;
  attendanceBonus?: number;
}): boolean {
  return (
    Math.max(0, Number(params.basicSalary || 0)) === 0 &&
    Math.max(0, Number(params.grossSalary || 0)) === 0 &&
    Math.max(0, Number(params.attendanceBonus || 0)) === 0
  );
}

/**
 * Computes strictly real milestone badges from actual saved entries.
 * Zero fake badges or invented counts.
 */
export function computeRealAchievementBadges(params: {
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  salaryRecords: SalaryRecord[];
  savings: SavingsGoal[];
  documents: VaultDocument[];
  expenses: ExpenseRecord[];
}): ProfileAchievementBadge[] {
  const { attendance, overtime, salaryRecords, savings, documents } = params;
  const earned: ProfileAchievementBadge[] = [];

  const validAttendance = (attendance || []).filter((a) => a && a.date);
  if (validAttendance.length >= 1) {
    earned.push({
      id: 'first_attendance',
      titleBn: 'প্রথম হাজিরা',
      titleEn: 'First Attendance',
      detailBn: `${toBengaliDigits(validAttendance.length)} দিনের হাজিরা সংরক্ষিত`,
      detailEn: `${validAttendance.length} day(s) logged`,
      iconKey: 'calendar',
    });
  }

  // Group present attendance by month
  const presentByMonth = new Map<string, Set<string>>();
  for (const a of validAttendance) {
    if (a.status === 'present' || a.status === 'late') {
      const month = a.date.slice(0, 7);
      if (!presentByMonth.has(month)) presentByMonth.set(month, new Set());
      presentByMonth.get(month)!.add(a.date.slice(0, 10));
    }
  }
  const hasFullMonth = Array.from(presentByMonth.values()).some((days) => days.size >= 22);
  if (hasFullMonth) {
    earned.push({
      id: 'full_month_attendance',
      titleBn: 'পূর্ণ মাস হাজিরা',
      titleEn: 'Full Month Attendance',
      detailBn: 'এক মাসে ২২+ দিন উপস্থিতি সংরক্ষিত',
      detailEn: '22+ present days in one month',
      iconKey: 'award',
    });
  }

  // Count distinct YYYY-MM months with any real work/salary record
  const activeMonths = new Set<string>();
  for (const a of validAttendance) {
    if (/^\d{4}-\d{2}/.test(a.date)) activeMonths.add(a.date.slice(0, 7));
  }
  for (const o of overtime || []) {
    if (o?.date && /^\d{4}-\d{2}/.test(o.date)) activeMonths.add(o.date.slice(0, 7));
  }
  for (const s of salaryRecords || []) {
    if (s?.month && /^\d{4}-\d{2}/.test(s.month)) activeMonths.add(s.month.slice(0, 7));
  }
  if (activeMonths.size >= 3) {
    earned.push({
      id: 'three_months_data',
      titleBn: '৩ মাসের রেকর্ড',
      titleEn: '3 Months Logged',
      detailBn: `${toBengaliDigits(activeMonths.size)} মাসের তথ্য সংরক্ষিত`,
      detailEn: `${activeMonths.size} months of records saved`,
      iconKey: 'layers',
    });
  }

  if ((salaryRecords || []).length >= 1) {
    earned.push({
      id: 'first_salary_record',
      titleBn: 'বেতন হিসাব সংরক্ষিত',
      titleEn: 'Salary Saved',
      detailBn: `${toBengaliDigits(salaryRecords.length)}টি বেতন রেকর্ড`,
      detailEn: `${salaryRecords.length} salary record(s)`,
      iconKey: 'banknote',
    });
  }

  const realSavings = (savings || []).filter(
    (s) => s && (Number(s.targetAmount || 0) > 0 || Number(s.savedAmount || 0) > 0)
  );
  if (realSavings.length >= 1) {
    earned.push({
      id: 'savings_started',
      titleBn: 'সঞ্চয় শুরু',
      titleEn: 'Savings Started',
      detailBn: `${toBengaliDigits(realSavings.length)}টি সঞ্চয় লক্ষ্য`,
      detailEn: `${realSavings.length} savings goal(s)`,
      iconKey: 'piggy',
    });
  }

  const realVaultDocs = (documents || []).filter(
    (d) =>
      d &&
      d.category !== 'other' &&
      !String(d.title || '').startsWith('__')
  );
  if (realVaultDocs.length >= 1) {
    earned.push({
      id: 'vault_started',
      titleBn: 'ভল্ট সুরক্ষিত',
      titleEn: 'Vault Ready',
      detailBn: `${toBengaliDigits(realVaultDocs.length)}টি কাগজপত্র সংরক্ষিত`,
      detailEn: `${realVaultDocs.length} document(s) stored`,
      iconKey: 'shield',
    });
  }

  return earned;
}

/**
 * Draws a shareable PNG Worker ID card containing ONLY the displayed card fields.
 * Strictly excludes NID, phone, address, and hides full email when showFullEmail is false.
 */
export async function generateWorkerIdCardDataUrl(params: {
  name: string;
  emailText: string; // pass masked or full according to user toggle
  factoryName: string;
  designation: string;
  workerId: string;
  joiningDateText: string;
  shiftText: string;
  avatarSrc?: string;
  lang: Language;
}): Promise<string> {
  const width = 900;
  const height = 520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Emerald gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#064E3B');
  grad.addColorStop(1, '#059669');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 36);
  ctx.fill();

  // Subtle mint glow circle
  const glow = ctx.createRadialGradient(width - 140, 80, 20, width - 140, 80, 260);
  glow.addColorStop(0, 'rgba(209, 250, 229, 0.25)');
  glow.addColorStop(1, 'rgba(209, 250, 229, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#D1FAE5';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    params.lang === 'bn' ? 'শ্রমিক সাথী • ডিজিটাল পরিচয়পত্র' : 'Shromik Sathi • Worker ID Card',
    48,
    66
  );

  // Avatar circle
  const ax = 112;
  const ay = 192;
  const ar = 64;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  if (params.avatarSrc) {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('avatar load failed'));
        img.src = params.avatarSrc!;
      });
      ctx.clip();
      ctx.drawImage(img, ax - ar, ay - ar, ar * 2, ar * 2);
    } catch {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((params.name || 'W').trim().charAt(0).toUpperCase(), ax, ay);
    }
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((params.name || 'W').trim().charAt(0).toUpperCase(), ax, ay);
  }
  ctx.restore();

  // Name & Email
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText((params.name || '—').slice(0, 34), 206, 178);

  if (params.emailText) {
    ctx.fillStyle = '#D1FAE5';
    ctx.font = '24px sans-serif';
    ctx.fillText(params.emailText.slice(0, 44), 206, 218);
  }

  // Divider
  ctx.strokeStyle = 'rgba(209, 250, 229, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 286);
  ctx.lineTo(width - 48, 286);
  ctx.stroke();

  // Displayed fields ONLY (no NID, no phone, no address)
  const fields: Array<[string, string]> = [];
  if (params.workerId) {
    fields.push([params.lang === 'bn' ? 'আইডি নম্বর' : 'Worker ID', params.workerId]);
  }
  if (params.factoryName) {
    fields.push([params.lang === 'bn' ? 'কারখানা' : 'Factory', params.factoryName]);
  }
  if (params.designation) {
    fields.push([params.lang === 'bn' ? 'পদবী' : 'Designation', params.designation]);
  }
  if (params.joiningDateText) {
    fields.push([params.lang === 'bn' ? 'যোগদান' : 'Joined', params.joiningDateText]);
  }
  if (params.shiftText) {
    fields.push([params.lang === 'bn' ? 'শিফট' : 'Shift', params.shiftText]);
  }

  let col = 0;
  let row = 0;
  const startX = 48;
  const startY = 338;
  const colW = 408;
  const rowH = 82;

  for (const [label, value] of fields.slice(0, 4)) {
    const x = startX + col * colW;
    const y = startY + row * rowH;
    ctx.fillStyle = '#A7F3D0';
    ctx.font = '20px sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(value.slice(0, 26), x, y + 34);
    col++;
    if (col >= 2) {
      col = 0;
      row++;
    }
  }

  return canvas.toDataURL('image/png');
}
