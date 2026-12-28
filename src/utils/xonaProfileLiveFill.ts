import type { WorkerProfile } from '../types';

export const XONA_LIVE_PROFILE_FILL_EVENT = 'shromik-xona-live-profile-fill';

export type XonaProfileSection = 'personal' | 'job';

export type XonaProfileEditableField =
  | 'fullName'
  | 'phone'
  | 'emergencyContact'
  | 'address'
  | 'factoryName'
  | 'factoryBranch'
  | 'department'
  | 'designation'
  | 'employeeId'
  | 'salaryGrade'
  | 'employmentType'
  | 'shiftPattern'
  | 'weeklyHolidayDay'
  | 'expectedPayDay';

export interface XonaLiveProfileFillDetail {
  token: number;
  section: XonaProfileSection;
  updates: Partial<WorkerProfile>;
  focusField?: XonaProfileEditableField;
  /** If true, visibly type values then save automatically via updateProfile(). */
  autoSave: boolean;
}

const PERSONAL_FIELDS = new Set<string>(['fullName', 'phone', 'emergencyContact', 'address']);

export function getProfileSectionForField(
  field: string | undefined
): XonaProfileSection {
  return field && PERSONAL_FIELDS.has(field) ? 'personal' : 'job';
}

export function dispatchXonaLiveProfileFill(params: {
  updates: Partial<WorkerProfile>;
  focusField?: XonaProfileEditableField;
  autoSave: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const firstKey = Object.keys(params.updates)[0] as XonaProfileEditableField | undefined;
  const focusField = params.focusField || firstKey;
  const section = getProfileSectionForField(focusField);
  window.dispatchEvent(
    new CustomEvent<XonaLiveProfileFillDetail>(XONA_LIVE_PROFILE_FILL_EVENT, {
      detail: {
        token: Date.now() + Math.random(),
        section,
        updates: params.updates,
        focusField,
        autoSave: params.autoSave,
      },
    })
  );
}

/**
 * Formats a concise human-readable label for any editable WorkerProfile field.
 */
export function getXonaProfileFieldLabel(
  field: string,
  lang: 'bn' | 'en'
): string {
  const isBn = lang === 'bn';
  switch (field) {
    case 'fullName':
      return isBn ? 'পূর্ণ নাম' : 'Full name';
    case 'phone':
      return isBn ? 'মোবাইল নম্বর' : 'Mobile number';
    case 'emergencyContact':
      return isBn ? 'জরুরি যোগাযোগ' : 'Emergency contact';
    case 'address':
      return isBn ? 'ঠিকানা' : 'Address';
    case 'factoryName':
      return isBn ? 'কারখানার নাম' : 'Factory name';
    case 'factoryBranch':
      return isBn ? 'এলাকা / শাখা' : 'Branch / area';
    case 'department':
      return isBn ? 'সেকশন / লাইন' : 'Department / line';
    case 'designation':
      return isBn ? 'পদবী' : 'Designation';
    case 'employeeId':
      return isBn ? 'আইডি নম্বর' : 'Employee ID';
    case 'salaryGrade':
      return isBn ? 'বেতন গ্রেড' : 'Salary grade';
    case 'employmentType':
      return isBn ? 'চাকরির ধরন' : 'Employment type';
    case 'shiftPattern':
      return isBn ? 'শিফট' : 'Shift';
    case 'weeklyHolidayDay':
      return isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly holiday';
    case 'expectedPayDay':
      return isBn ? 'বেতনের তারিখ' : 'Payday';
    default:
      return isBn ? 'প্রোফাইল তথ্য' : 'Profile field';
  }
}

export function formatXonaProfileValue(
  field: string,
  value: unknown,
  lang: 'bn' | 'en'
): string {
  const isBn = lang === 'bn';
  if (value === undefined || value === null || String(value).trim() === '') {
    return isBn ? 'খালি' : 'Empty';
  }
  const str = String(value).trim();
  if (field === 'shiftPattern') {
    if (str === 'day') return isBn ? 'ডে শিফট' : 'Day Shift';
    if (str === 'night') return isBn ? 'নাইট শিফট' : 'Night Shift';
    if (str === 'weekly_rotation') return isBn ? 'রোটেশন শিফট' : 'Rotating Shift';
    if (str === 'general') return isBn ? 'জেনারেল শিফট' : 'General Shift';
  }
  if (field === 'weeklyHolidayDay') {
    const map: Record<string, [string, string]> = {
      friday: ['শুক্রবার', 'Friday'],
      saturday: ['শনিবার', 'Saturday'],
      sunday: ['রবিবার', 'Sunday'],
      monday: ['সোমবার', 'Monday'],
      tuesday: ['মঙ্গলবার', 'Tuesday'],
      wednesday: ['বুধবার', 'Wednesday'],
      thursday: ['বৃহস্পতিবার', 'Thursday'],
    };
    if (map[str]) return isBn ? map[str][0] : map[str][1];
  }
  if (field === 'employmentType') {
    const map: Record<string, [string, string]> = {
      permanent: ['স্থায়ী', 'Permanent'],
      probation: ['শিক্ষানবিশ', 'Probation'],
      contractual: ['চুক্তিভিত্তিক', 'Contractual'],
      piece_rate: ['পিস রেট', 'Piece rate'],
      helper: ['হেল্পার', 'Helper'],
    };
    if (map[str]) return isBn ? map[str][0] : map[str][1];
  }
  if (field === 'expectedPayDay') {
    return isBn ? `প্রতি মাসের ${str} তারিখ` : `${str}th of every month`;
  }
  return str;
}
