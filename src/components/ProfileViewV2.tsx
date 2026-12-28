import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  BellRing,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  CreditCard,
  Download,
  Edit2,
  Eye,
  EyeOff,
  FolderLock,
  Globe,
  HelpCircle,
  Layers,
  LogOut,
  MessageSquare,
  Moon,
  PiggyBank,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { DateInputDMY } from './DateInputDMY';
import { LoginSecurityCard } from './LoginSecurityCard';
import {
  computeWorkplaceTenureAnalytics,
  deriveBangladeshRMGBreakdownFromGross,
  formatBDT,
  getSalaryStructure,
} from '../utils/calculations';
import { formatDateWithWeekday } from '../utils/i18n';
import {
  computeRealAchievementBadges,
  generateWorkerIdCardDataUrl,
  getRealAccountEmail,
  getRealWorkerIdDisplay,
  isDefaultProfileJoiningDate,
  isSalaryStructureDefaultUnset,
  maskProfileEmail,
} from '../utils/profileV2';
import type { EmploymentType, MoreSubView, WeeklyHolidayDay, WorkShiftPattern } from '../types';
import {
  XONA_LIVE_PROFILE_FILL_EVENT,
  type XonaLiveProfileFillDetail,
  type XonaProfileEditableField,
} from '../utils/xonaProfileLiveFill';
import { fetchXonaPublicClient } from '../utils/integrationsFirestoreClient';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_VISIBILITY_EVENT,
  XONA_VOICE_PREFS_EVENT,
  XONA_VOICE_SPEED_OPTIONS,
  getXonaHiddenStorageKey,
  getXonaVoicePrefsStorageKey,
  readXonaHiddenPreference,
  readXonaVoicePrefs,
  writeXonaHiddenPreference,
  writeXonaVoicePrefs,
  type XonaUserVoicePrefs,
} from '../utils/xonaGuide';

interface ProfileViewV2Props {
  onOpenSubView: (sub: MoreSubView) => void;
  onRequestLogout: () => void;
  onPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPhotoRemove: () => void;
  onShowNotice: (msg: string) => void;
}

export const ProfileViewV2: React.FC<ProfileViewV2Props> = ({
  onOpenSubView,
  onRequestLogout,
  onPhotoUpload,
  onPhotoRemove,
  onShowNotice,
}) => {
  const {
    user,
    profile,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    todayISO,
    payments,
    overtime,
    attendance,
    salaryRecords,
    savings,
    documents,
    expenses,
    updateProfile,
  } = useData();

  const isBn = lang === 'bn';
  const canonicalSalary = useMemo(() => getSalaryStructure(profile), [profile]);
  const [xonaAdminEnabled, setXonaAdminEnabled] = useState(false);
  const [xonaHidden, setXonaHidden] = useState<boolean>(() => readXonaHiddenPreference(user?.uid));
  const [xonaVoicePrefs, setXonaVoicePrefs] = useState<XonaUserVoicePrefs>(() =>
    readXonaVoicePrefs(user?.uid)
  );

  useEffect(() => {
    setXonaHidden(readXonaHiddenPreference(user?.uid));
    setXonaVoicePrefs(readXonaVoicePrefs(user?.uid));
    let cancelled = false;
    const syncAdminConfig = async () => {
      try {
        const cfg = await fetchXonaPublicClient();
        if (!cancelled) setXonaAdminEnabled(Boolean(cfg?.enabled));
      } catch {
        if (!cancelled) setXonaAdminEnabled(false);
      }
    };
    void syncAdminConfig();

    const onConfigUpdated = () => {
      void syncAdminConfig();
    };
    const onVisibilityEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string; hidden?: boolean }>).detail;
      if (!detail || detail.userId === (user?.uid || 'guest')) {
        setXonaHidden(
          typeof detail?.hidden === 'boolean' ? detail.hidden : readXonaHiddenPreference(user?.uid)
        );
      }
    };
    const onVoicePrefsEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string; prefs?: XonaUserVoicePrefs }>).detail;
      if (!detail || detail.userId === (user?.uid || 'guest')) {
        setXonaVoicePrefs(detail?.prefs || readXonaVoicePrefs(user?.uid));
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === getXonaHiddenStorageKey(user?.uid)) {
        setXonaHidden(readXonaHiddenPreference(user?.uid));
      }
      if (evt.key === getXonaVoicePrefsStorageKey(user?.uid)) {
        setXonaVoicePrefs(readXonaVoicePrefs(user?.uid));
      }
    };

    window.addEventListener('shromik-xona-config-updated', onConfigUpdated);
    window.addEventListener(XONA_VISIBILITY_EVENT, onVisibilityEvent);
    window.addEventListener(XONA_VOICE_PREFS_EVENT, onVoicePrefsEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('shromik-xona-config-updated', onConfigUpdated);
      window.removeEventListener(XONA_VISIBILITY_EVENT, onVisibilityEvent);
      window.removeEventListener(XONA_VOICE_PREFS_EVENT, onVoicePrefsEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, [user?.uid]);

  const handleToggleXonaVisibility = () => {
    const nextHidden = !xonaHidden;
    setXonaHidden(nextHidden);
    writeXonaHiddenPreference(user?.uid, nextHidden);
    onShowNotice(
      nextHidden
        ? isBn
          ? 'জোনা পর্দার ডান পাশে ছোট ট্যাব হিসেবে লুকানো হয়েছে।'
          : 'Xona minimized to the edge tab.'
        : isBn
        ? 'জোনা বাটন আবার চালু করা হয়েছে।'
        : 'Xona button is visible again.'
    );
  };

  const handleToggleXonaVoice = () => {
    const next = writeXonaVoicePrefs(user?.uid, {
      ...xonaVoicePrefs,
      enabled: !xonaVoicePrefs.enabled,
    });
    setXonaVoicePrefs(next);
    onShowNotice(
      next.enabled
        ? isBn
          ? 'জোনার ভয়েস উত্তর চালু হয়েছে।'
          : 'Xona voice replies turned ON.'
        : isBn
        ? 'জোনার ভয়েস উত্তর বন্ধ করা হয়েছে।'
        : 'Xona voice replies turned OFF.'
    );
  };

  const handleSelectXonaVoiceRate = (rate: number) => {
    const next = writeXonaVoicePrefs(user?.uid, {
      ...xonaVoicePrefs,
      rate,
    });
    setXonaVoicePrefs(next);
  };

  // Email masking state for Hero ID card & exported ID image
  const fullEmail = getRealAccountEmail(user?.email);
  const maskedEmail = maskProfileEmail(user?.email);
  const [showFullEmail, setShowFullEmail] = useState(false);
  const [isExportingCard, setIsExportingCard] = useState(false);

  // Edit mode state (null = locked read-only view from saved `profile`)
  const [editingSection, setEditingSection] = useState<'personal' | 'job' | null>(null);

  // Local drafts ONLY used while editingSection !== null (never syncs until explicit Save)
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmergency, setDraftEmergency] = useState('');
  const [draftAddress, setDraftAddress] = useState('');

  const [draftFactoryName, setDraftFactoryName] = useState('');
  const [draftFactoryBranch, setDraftFactoryBranch] = useState('');
  const [draftDepartment, setDraftDepartment] = useState('');
  const [draftDesignation, setDraftDesignation] = useState('');
  const [draftEmployeeId, setDraftEmployeeId] = useState('');
  const [draftEmploymentType, setDraftEmploymentType] = useState<EmploymentType>('permanent');
  const [draftJoiningDate, setDraftJoiningDate] = useState('');
  const [draftSalaryGrade, setDraftSalaryGrade] = useState('');
  const [draftGross, setDraftGross] = useState(0);
  const [draftBasic, setDraftBasic] = useState(0);
  const [draftHouseRent, setDraftHouseRent] = useState(0);
  const [draftMedical, setDraftMedical] = useState(0);
  const [draftTransportFood, setDraftTransportFood] = useState(0);
  const [draftBonus, setDraftBonus] = useState(0);
  const [draftOtRate, setDraftOtRate] = useState(0);
  const [draftShiftPattern, setDraftShiftPattern] = useState<WorkShiftPattern>('day');
  const [draftWeeklyHoliday, setDraftWeeklyHoliday] = useState<WeeklyHolidayDay>('friday');
  const [liveHighlightField, setLiveHighlightField] = useState<XonaProfileEditableField | null>(null);

  const openPersonalEdit = () => {
    setDraftName(profile.fullName || user?.displayName || '');
    setDraftPhone(profile.phone || '');
    setDraftEmergency(profile.emergencyContact || '');
    setDraftAddress(profile.address || '');
    setEditingSection('personal');
  };

  const openJobEdit = () => {
    const unset = isSalaryStructureDefaultUnset({
      basicSalary: profile.basicSalary,
      grossSalary: profile.grossSalary,
      attendanceBonus: profile.attendanceBonus,
    });
    const sal = getSalaryStructure(profile);
    setDraftFactoryName(profile.factoryName || '');
    setDraftFactoryBranch(profile.factoryBranch || '');
    setDraftDepartment(profile.department || '');
    setDraftDesignation(profile.designation || '');
    setDraftEmployeeId(profile.employeeId || '');
    setDraftEmploymentType(profile.employmentType || 'permanent');
    setDraftJoiningDate(profile.joiningDate || todayISO);
    setDraftSalaryGrade(profile.salaryGrade || '');
    setDraftGross(unset ? 0 : sal.grossSalary);
    setDraftBasic(unset ? 0 : sal.basicSalary);
    setDraftHouseRent(unset ? 0 : sal.houseRentAllowance);
    setDraftMedical(unset ? 0 : sal.medicalAllowance);
    setDraftTransportFood(unset ? 0 : sal.transportAllowance + sal.foodAllowance);
    setDraftBonus(profile.attendanceBonus || 0);
    setDraftOtRate(profile.otCustomHourlyRate || 0);
    setDraftShiftPattern(profile.shiftPattern || 'day');
    setDraftWeeklyHoliday(profile.weeklyHolidayDay || 'friday');
    setEditingSection('job');
  };

  const cancelEdit = () => {
    setEditingSection(null);
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      fullName: draftName.trim(),
      phone: draftPhone.trim(),
      emergencyContact: draftEmergency.trim(),
      address: draftAddress.trim(),
    });
    setEditingSection(null);
    onShowNotice(
      isBn ? 'ব্যক্তিগত তথ্য সংরক্ষণ করা হয়েছে।' : 'Personal information saved.'
    );
  };

  const handleAutoSplit = () => {
    const split = deriveBangladeshRMGBreakdownFromGross(draftGross);
    setDraftBasic(split.basicSalary);
    setDraftHouseRent(split.houseRentAllowance);
    setDraftMedical(split.medicalAllowance);
    setDraftTransportFood(split.transportAllowance + split.foodAllowance);
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const transportPart = Math.min(450, Math.max(0, draftTransportFood));
    const foodPart = Math.max(0, draftTransportFood - transportPart);
    await updateProfile({
      factoryName: draftFactoryName.trim(),
      factoryBranch: draftFactoryBranch.trim(),
      department: draftDepartment.trim(),
      designation: draftDesignation.trim(),
      employeeId: draftEmployeeId.trim(),
      employmentType: draftEmploymentType,
      joiningDate: draftJoiningDate,
      salaryGrade: draftSalaryGrade.trim(),
      grossSalary: Math.max(0, Number(draftGross) || 0),
      basicSalary: Math.max(0, Number(draftBasic) || 0),
      houseRentAllowance: Math.max(0, Number(draftHouseRent) || 0),
      medicalAllowance: Math.max(0, Number(draftMedical) || 0),
      transportAllowance: transportPart,
      foodAllowance: foodPart,
      attendanceBonus: Math.max(0, Number(draftBonus) || 0),
      otCustomHourlyRate: Math.max(0, Number(draftOtRate) || 0),
      otCalculationMode: draftOtRate > 0 ? 'manual' : profile.otCalculationMode,
      shiftPattern: draftShiftPattern,
      weeklyHolidayDay: draftWeeklyHoliday,
    });
    setEditingSection(null);
    onShowNotice(
      isBn ? 'চাকরি ও বেতনের তথ্য সংরক্ষণ করা হয়েছে।' : 'Job and salary details saved.'
    );
  };

  const workerIdInfo = useMemo(
    () => getRealWorkerIdDisplay({ employeeId: profile.employeeId, uid: user?.uid }),
    [profile.employeeId, user?.uid]
  );

  const isJoiningDefault = useMemo(
    () => isDefaultProfileJoiningDate(profile, todayISO),
    [profile, todayISO]
  );

  const isSalaryDefault = useMemo(
    () =>
      isSalaryStructureDefaultUnset({
        basicSalary: profile.basicSalary,
        grossSalary: profile.grossSalary,
        attendanceBonus: profile.attendanceBonus,
      }),
    [profile.basicSalary, profile.grossSalary, profile.attendanceBonus]
  );

  const profileTenure = useMemo(
    () =>
      computeWorkplaceTenureAnalytics({
        workplace: {
          id: 'current-profile-workplace',
          factoryName: profile.factoryName || '',
          designation: profile.designation || '',
          joiningDate: profile.joiningDate || todayISO,
          isCurrent: true,
          notes: '',
        },
        profile,
        payments,
        overtime,
        attendance,
        salaryRecords,
        todayISO,
      }),
    [profile, payments, overtime, attendance, salaryRecords, todayISO]
  );

  const earnedBadges = useMemo(
    () =>
      computeRealAchievementBadges({
        attendance,
        overtime,
        salaryRecords,
        savings,
        documents,
        expenses,
      }),
    [attendance, overtime, salaryRecords, savings, documents, expenses]
  );

  const shiftLabel = useMemo(() => {
    const p = profile.shiftPattern || 'day';
    if (p === 'night') return isBn ? 'নাইট শিফট' : 'Night Shift';
    if (p === 'general') return isBn ? 'জেনারেল শিফট' : 'General Shift';
    if (p === 'weekly_rotation') return isBn ? 'রোটেশন শিফট' : 'Rotating Shift';
    return isBn ? 'ডে শিফট' : 'Day Shift';
  }, [profile.shiftPattern, isBn]);

  // Listen for Xona live field-fill events so the user literally sees fields open, highlight, type, and save
  useEffect(() => {
    let timers: number[] = [];
    const clearAll = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [];
    };

    const onLiveFill = (evt: Event) => {
      const detail = (evt as CustomEvent<XonaLiveProfileFillDetail>).detail;
      if (!detail) return;
      clearAll();

      // Seed drafts from latest saved profile first
      setDraftName(profile.fullName || user?.displayName || '');
      setDraftPhone(profile.phone || '');
      setDraftEmergency(profile.emergencyContact || '');
      setDraftAddress(profile.address || '');
      const unset = isSalaryStructureDefaultUnset({
        basicSalary: profile.basicSalary,
        grossSalary: profile.grossSalary,
        attendanceBonus: profile.attendanceBonus,
      });
      const sal = getSalaryStructure(profile);
      setDraftFactoryName(profile.factoryName || '');
      setDraftFactoryBranch(profile.factoryBranch || '');
      setDraftDepartment(profile.department || '');
      setDraftDesignation(profile.designation || '');
      setDraftEmployeeId(profile.employeeId || '');
      setDraftEmploymentType(profile.employmentType || 'permanent');
      setDraftJoiningDate(profile.joiningDate || todayISO);
      setDraftSalaryGrade(profile.salaryGrade || '');
      setDraftGross(unset ? 0 : sal.grossSalary);
      setDraftBasic(unset ? 0 : sal.basicSalary);
      setDraftHouseRent(unset ? 0 : sal.houseRentAllowance);
      setDraftMedical(unset ? 0 : sal.medicalAllowance);
      setDraftTransportFood(unset ? 0 : sal.transportAllowance + sal.foodAllowance);
      setDraftBonus(profile.attendanceBonus || 0);
      setDraftOtRate(profile.otCustomHourlyRate || 0);
      setDraftShiftPattern(profile.shiftPattern || 'day');
      setDraftWeeklyHoliday(profile.weeklyHolidayDay || 'friday');

      setEditingSection(detail.section);
      const focusKey = detail.focusField;
      if (focusKey) {
        setLiveHighlightField(focusKey);
        timers.push(
          window.setTimeout(() => {
            const el = document.querySelector<HTMLElement>(`[data-xona-field="${focusKey}"]`);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              el.focus?.({ preventScroll: true });
            }
          }, 90)
        );
      }

      const setterMap: Partial<Record<XonaProfileEditableField, (v: string) => void>> = {
        fullName: setDraftName,
        phone: setDraftPhone,
        emergencyContact: setDraftEmergency,
        address: setDraftAddress,
        factoryName: setDraftFactoryName,
        factoryBranch: setDraftFactoryBranch,
        department: setDraftDepartment,
        designation: setDraftDesignation,
        employeeId: setDraftEmployeeId,
        salaryGrade: setDraftSalaryGrade,
      };

      const entries = Object.entries(detail.updates || {}) as Array<[XonaProfileEditableField, unknown]>;
      let maxAnimEndMs = 200;

      for (const [k, rawVal] of entries) {
        if (k === 'shiftPattern' && typeof rawVal === 'string') {
          timers.push(
            window.setTimeout(() => setDraftShiftPattern(rawVal as WorkShiftPattern), 180)
          );
          maxAnimEndMs = Math.max(maxAnimEndMs, 420);
        } else if (k === 'weeklyHolidayDay' && typeof rawVal === 'string') {
          timers.push(
            window.setTimeout(() => setDraftWeeklyHoliday(rawVal as WeeklyHolidayDay), 180)
          );
          maxAnimEndMs = Math.max(maxAnimEndMs, 420);
        } else if (k === 'employmentType' && typeof rawVal === 'string') {
          timers.push(
            window.setTimeout(() => setDraftEmploymentType(rawVal as EmploymentType), 180)
          );
          maxAnimEndMs = Math.max(maxAnimEndMs, 420);
        } else if (typeof rawVal === 'string' && setterMap[k]) {
          const setter = setterMap[k]!;
          const target = rawVal;
          const stepMs = target.length > 0 ? Math.min(35, Math.max(14, Math.floor(650 / target.length))) : 0;
          setter('');
          for (let i = 1; i <= target.length; i += 1) {
            const slice = target.slice(0, i);
            timers.push(window.setTimeout(() => setter(slice), 120 + i * stepMs));
          }
          maxAnimEndMs = Math.max(maxAnimEndMs, 180 + target.length * stepMs);
        }
      }

      if (detail.autoSave && entries.length > 0) {
        timers.push(
          window.setTimeout(() => {
            void updateProfile(detail.updates).then(() => {
              onShowNotice(
                isBn ? 'জোনা প্রোফাইল তথ্য আপডেট করে সেভ করেছে।' : 'Xona updated and saved your Profile.'
              );
              timers.push(
                window.setTimeout(() => {
                  setEditingSection(null);
                  setLiveHighlightField(null);
                }, 480)
              );
            });
          }, maxAnimEndMs + 140)
        );
      } else {
        timers.push(
          window.setTimeout(() => setLiveHighlightField(null), 3500)
        );
      }
    };

    window.addEventListener(XONA_LIVE_PROFILE_FILL_EVENT, onLiveFill);
    return () => {
      clearAll();
      window.removeEventListener(XONA_LIVE_PROFILE_FILL_EVENT, onLiveFill);
    };
  }, [isBn, onShowNotice, profile, todayISO, updateProfile, user?.displayName]);

  const employmentLabel = (t: EmploymentType) => {
    if (!isBn) {
      switch (t) {
        case 'probation':
          return 'Probation';
        case 'contractual':
          return 'Contractual';
        case 'piece_rate':
          return 'Piece Rate';
        case 'helper':
          return 'Helper';
        default:
          return 'Permanent';
      }
    }
    switch (t) {
      case 'probation':
        return 'শিক্ষানবিশ';
      case 'contractual':
        return 'চুক্তিভিত্তিক';
      case 'piece_rate':
        return 'পিস রেট';
      case 'helper':
        return 'হেল্পার';
      default:
        return 'স্থায়ী';
    }
  };

  const displayName =
    profile.fullName || user?.displayName || (isBn ? 'শ্রমিক প্রোফাইল' : 'Worker Profile');

  const handleDownloadIdCard = async () => {
    setIsExportingCard(true);
    try {
      const dataUrl = await generateWorkerIdCardDataUrl({
        name: displayName,
        emailText: showFullEmail ? fullEmail : maskedEmail,
        factoryName: profile.factoryName || '',
        designation: profile.designation || '',
        workerId: workerIdInfo.value,
        joiningDateText:
          profile.joiningDate && !isJoiningDefault
            ? formatDateWithWeekday(profile.joiningDate, lang)
            : '',
        shiftText: shiftLabel,
        avatarSrc: profile.photoUrl || user?.photoURL || undefined,
        lang,
      });
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `shromik-sathi-id-${workerIdInfo.value || 'card'}.png`;
      a.click();
      onShowNotice(isBn ? 'পরিচয়পত্রের ছবি ডাউনলোড হয়েছে।' : 'ID card image downloaded.');
    } finally {
      setIsExportingCard(false);
    }
  };

  const renderBadgeIcon = (key: string) => {
    switch (key) {
      case 'calendar':
        return <Calendar className="w-5 h-5" aria-hidden="true" />;
      case 'award':
        return <Award className="w-5 h-5" aria-hidden="true" />;
      case 'layers':
        return <Layers className="w-5 h-5" aria-hidden="true" />;
      case 'banknote':
        return <Banknote className="w-5 h-5" aria-hidden="true" />;
      case 'piggy':
        return <PiggyBank className="w-5 h-5" aria-hidden="true" />;
      default:
        return <ShieldCheck className="w-5 h-5" aria-hidden="true" />;
    }
  };

  const AddChip: React.FC<{ onClick: () => void; testId?: string }> = ({ onClick, testId }) => (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-[10px] bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800/70 text-[#059669] dark:text-emerald-300 text-[14px] font-bold cursor-pointer hover:bg-[#D1FAE5]/70 transition-colors motion-reduce:transition-none"
    >
      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
    </button>
  );

  const DefaultTag: React.FC = () => (
    <span
      data-testid="profile-default-tag"
      className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[14px] font-semibold"
    >
      {isBn ? 'ডিফল্ট' : 'Default'}
    </span>
  );

  const effectiveOtRate =
    profile.otCustomHourlyRate && profile.otCustomHourlyRate > 0
      ? profile.otCustomHourlyRate
      : Math.round((canonicalSalary.basicSalary / 208) * 2 * 100) / 100;

  return (
    <div
      data-testid="profile-v2-view"
      className="ss-split-even pb-24 sm:pb-8 motion-reduce:transition-none"
    >
      {/* LEFT COLUMN: Worker ID + Milestones + Login & Security */}
      <div className="space-y-4 min-w-0">
      {/* 1. WORKER ID CARD HERO */}
      <section
        data-testid="profile-id-hero-card"
        className="relative overflow-hidden rounded-[24px] p-[18px] text-white shadow-lg space-y-4"
        style={{
          background: 'linear-gradient(135deg, #064E3B 0%, #059669 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-200/20 blur-2xl"
        />

        <div className="relative flex items-start gap-3.5">
          {/* Avatar + Photo Upload */}
          <div className="relative shrink-0">
            <div
              data-testid="profile-user-avatar-box"
              className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full overflow-hidden border-2 border-[#A7F3D0] bg-white/15 flex items-center justify-center"
            >
              {profile.photoUrl || user?.photoURL ? (
                <img
                  src={profile.photoUrl || user?.photoURL || ''}
                  alt={displayName}
                  data-testid="profile-user-photo-img"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  data-testid="profile-user-photo-fallback"
                  className="text-[24px] font-black text-white"
                >
                  {displayName.trim().charAt(0)}
                </span>
              )}
            </div>
            <label
              data-testid="profile-photo-upload-label"
              aria-label={isBn ? 'ছবি পরিবর্তন করুন' : 'Change photo'}
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white text-[#064E3B] flex items-center justify-center shadow cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <input
                data-testid="profile-photo-upload-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onPhotoUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h2
              data-testid="worker-profile-heading"
              className="text-[20px] sm:text-[22px] font-extrabold leading-tight break-words"
            >
              {displayName}
            </h2>

            {/* Email strictly below the name (masked by default) */}
            {fullEmail && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <p
                  data-testid="worker-profile-email"
                  className="text-[14px] text-emerald-100 break-all"
                >
                  {showFullEmail ? fullEmail : maskedEmail}
                </p>
                <button
                  type="button"
                  data-testid="toggle-email-visibility-btn"
                  onClick={() => setShowFullEmail((v) => !v)}
                  aria-label={showFullEmail ? (isBn ? 'ইমেইল লুকান' : 'Hide email') : (isBn ? 'সম্পূর্ণ ইমেইল দেখুন' : 'Show full email')}
                  className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
                >
                  {showFullEmail ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            {(profile.factoryName || profile.designation) && (
              <p className="text-[14px] text-white/90 font-medium">
                {[profile.factoryName, profile.designation].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>

          {profile.photoUrl && (
            <button
              type="button"
              data-testid="profile-photo-remove-btn"
              onClick={onPhotoRemove}
              aria-label={isBn ? 'ছবি মুছুন' : 'Remove photo'}
              className="w-10 h-10 rounded-[12px] bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Displayed ID Card Meta */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-white/20 text-[14px]">
          {workerIdInfo.value && (
            <div className="rounded-[14px] bg-white/12 px-3 py-2">
              <div className="text-emerald-100">{isBn ? 'আইডি নম্বর' : 'Worker ID'}</div>
              <div className="font-mono font-bold text-white mt-0.5">{workerIdInfo.value}</div>
            </div>
          )}
          <div className="rounded-[14px] bg-white/12 px-3 py-2">
            <div className="text-emerald-100 flex items-center gap-1 flex-wrap">
              <span>{isBn ? 'যোগদানের তারিখ' : 'Joining date'}</span>
              {isJoiningDefault && (
                <span className="px-1.5 py-0.5 rounded bg-amber-300/30 text-amber-50 text-[14px] font-semibold leading-none">
                  {isBn ? 'ডিফল্ট' : 'Default'}
                </span>
              )}
            </div>
            <div className="font-bold text-white mt-0.5">
              {profile.joiningDate ? formatDateWithWeekday(profile.joiningDate, lang) : '—'}
            </div>
          </div>
        </div>

        {/* Share/Download ID card button (only displayed fields, respects masked email) */}
        <div className="relative flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="download-id-card-btn"
            disabled={isExportingCard}
            onClick={handleDownloadIdCard}
            className="min-h-[48px] flex-1 sm:flex-initial px-4 rounded-[14px] bg-white text-[#064E3B] hover:bg-emerald-50 font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isExportingCard
                ? isBn
                  ? 'তৈরি হচ্ছে...'
                  : 'Generating...'
                : isBn
                ? 'আইডি কার্ড ডাউনলোড'
                : 'Download ID card'}
            </span>
          </button>
        </div>
      </section>

      {/* 5. ACHIEVEMENT BADGES ROW (Strictly from real milestones) */}
      <section
        data-testid="profile-achievements-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
            <span>{isBn ? 'অর্জন ও মাইলফলক' : 'Milestones'}</span>
          </h3>
        </div>

        {earnedBadges.length === 0 ? (
          <p
            data-testid="profile-achievements-empty"
            className="text-[14px] text-[#374151] dark:text-slate-300 rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 px-4 py-4"
          >
            {isBn
              ? 'এখনো কোনো অর্জন যুক্ত হয়নি। নিয়মিত হাজিরা, বেতন বা সঞ্চয় সংরক্ষণ করলে এখানে দেখা যাবে।'
              : 'No milestones earned yet. Save real attendance, salary, or savings records to unlock them.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {earnedBadges.map((b) => (
              <div
                key={b.id}
                data-testid={`achievement-badge-${b.id}`}
                className="rounded-[16px] p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5"
              >
                <div className="w-9 h-9 rounded-[12px] bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 flex items-center justify-center shrink-0">
                  {renderBadgeIcon(b.iconKey)}
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-amber-950 dark:text-amber-100 leading-snug">
                    {isBn ? b.titleBn : b.titleEn}
                  </div>
                  <div className="text-[14px] text-amber-900/90 dark:text-amber-200/90 leading-snug">
                    {isBn ? b.detailBn : b.detailEn}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. LOGIN & SECURITY CARD (Prompt 2 — EXACT behaviour preserved!) */}
      <LoginSecurityCard />
      </div>

      {/* RIGHT COLUMN: Personal Info + Job & Salary + Mobile Settings */}
      <div className="space-y-4 min-w-0">
      {/* 2. PERSONAL INFO CARD */}
      <section
        data-testid="profile-personal-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
            <UserCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{isBn ? 'ব্যক্তিগত তথ্য' : 'Personal information'}</span>
          </h3>
          {editingSection !== 'personal' && (
            <button
              type="button"
              data-testid="edit-personal-section-btn"
              onClick={openPersonalEdit}
              className="min-h-[44px] px-3 rounded-[12px] text-[#059669] dark:text-emerald-400 hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[14px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" aria-hidden="true" />
              <span>{isBn ? 'এডিট' : 'Edit'}</span>
            </button>
          )}
        </div>

        {editingSection === 'personal' ? (
          <form onSubmit={handleSavePersonal} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'পূর্ণ নাম' : 'Full name'}
                </label>
                <input
                  type="text"
                  data-testid="profile-personal-name-input"
                  data-xona-field="fullName"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  required
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'fullName'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'মোবাইল নম্বর' : 'Phone number'}
                </label>
                <input
                  type="tel"
                  data-testid="profile-personal-phone-input"
                  data-xona-field="phone"
                  value={draftPhone}
                  onChange={(e) => setDraftPhone(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'phone'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'জরুরি যোগাযোগ' : 'Emergency contact'}
                </label>
                <input
                  type="text"
                  data-testid="profile-personal-emergency-input"
                  data-xona-field="emergencyContact"
                  value={draftEmergency}
                  onChange={(e) => setDraftEmergency(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'emergencyContact'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'ঠিকানা' : 'Address'}
                </label>
                <input
                  type="text"
                  data-testid="profile-personal-address-input"
                  data-xona-field="address"
                  value={draftAddress}
                  onChange={(e) => setDraftAddress(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'address'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="cancel-personal-section-btn"
                onClick={cancelEdit}
                className="min-h-[48px] px-5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-200 text-[14px] font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="save-personal-section-btn"
                className="min-h-[48px] px-5 rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'সংরক্ষণ করুন' : 'Save'}</span>
              </button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14px]">
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'পূর্ণ নাম' : 'Full name'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white break-words">
                {profile.fullName || user?.displayName || <AddChip onClick={openPersonalEdit} />}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'মোবাইল নম্বর' : 'Phone'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white tabular-nums break-words">
                {profile.phone || <AddChip testId="add-phone-btn" onClick={openPersonalEdit} />}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'জরুরি যোগাযোগ' : 'Emergency'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white tabular-nums break-words">
                {profile.emergencyContact || <AddChip onClick={openPersonalEdit} />}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'ঠিকানা' : 'Address'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white break-words">
                {profile.address || <AddChip testId="add-address-btn" onClick={openPersonalEdit} />}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* 3. JOB & SALARY CARD (single source from profile, locked until Edit) */}
      <section
        data-testid="profile-job-salary-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
            <Building2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{isBn ? 'চাকরি ও বেতনের তথ্য' : 'Job & salary'}</span>
          </h3>
          {editingSection !== 'job' && (
            <button
              type="button"
              data-testid="edit-job-section-btn"
              onClick={openJobEdit}
              className="min-h-[44px] px-3 rounded-[12px] text-[#059669] dark:text-emerald-400 hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[14px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" aria-hidden="true" />
              <span>{isBn ? 'এডিট' : 'Edit'}</span>
            </button>
          )}
        </div>

        {editingSection === 'job' ? (
          <form onSubmit={handleSaveJob} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'কারখানার নাম' : 'Factory name'}
                </label>
                <input
                  type="text"
                  data-testid="profile-factory-name-input"
                  data-xona-field="factoryName"
                  value={draftFactoryName}
                  onChange={(e) => setDraftFactoryName(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'factoryName'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'পদবী' : 'Designation'}
                </label>
                <input
                  type="text"
                  data-xona-field="designation"
                  value={draftDesignation}
                  onChange={(e) => setDraftDesignation(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'designation'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'কার্ড / আইডি নম্বর' : 'Employee ID'}
                </label>
                <input
                  type="text"
                  data-xona-field="employeeId"
                  value={draftEmployeeId}
                  onChange={(e) => setDraftEmployeeId(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'employeeId'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'যোগদানের তারিখ' : 'Joining date'}
                </label>
                <DateInputDMY
                  dataTestId="profile-joining-date-input"
                  value={draftJoiningDate}
                  lang={lang}
                  onChange={setDraftJoiningDate}
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px]"
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'এলাকা / শাখা' : 'Area / branch'}
                </label>
                <input
                  type="text"
                  data-xona-field="factoryBranch"
                  value={draftFactoryBranch}
                  onChange={(e) => setDraftFactoryBranch(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'factoryBranch'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'সেকশন / লাইন' : 'Department / line'}
                </label>
                <input
                  type="text"
                  data-xona-field="department"
                  value={draftDepartment}
                  onChange={(e) => setDraftDepartment(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'department'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'চাকরির ধরন' : 'Employment type'}
                </label>
                <select
                  value={draftEmploymentType}
                  onChange={(e) => setDraftEmploymentType(e.target.value as EmploymentType)}
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white"
                >
                  <option value="permanent">{isBn ? 'স্থায়ী' : 'Permanent'}</option>
                  <option value="probation">{isBn ? 'শিক্ষানবিশ' : 'Probation'}</option>
                  <option value="contractual">{isBn ? 'চুক্তিভিত্তিক' : 'Contractual'}</option>
                  <option value="piece_rate">{isBn ? 'পিস রেট' : 'Piece rate'}</option>
                  <option value="helper">{isBn ? 'হেল্পার' : 'Helper'}</option>
                </select>
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'বেতন গ্রেড' : 'Salary grade'}
                </label>
                <input
                  type="text"
                  data-xona-field="salaryGrade"
                  value={draftSalaryGrade}
                  onChange={(e) => setDraftSalaryGrade(e.target.value)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'salaryGrade'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'শিফট' : 'Shift'}
                </label>
                <select
                  data-testid="profile-shift-select"
                  data-xona-field="shiftPattern"
                  value={draftShiftPattern}
                  onChange={(e) => setDraftShiftPattern(e.target.value as WorkShiftPattern)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'shiftPattern'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                >
                  <option value="day">{isBn ? 'ডে শিফট' : 'Day Shift'}</option>
                  <option value="night">{isBn ? 'নাইট শিফট' : 'Night Shift'}</option>
                  <option value="weekly_rotation">{isBn ? 'রোটেশন শিফট' : 'Rotating Shift'}</option>
                  <option value="general">{isBn ? 'জেনারেল শিফট' : 'General Shift'}</option>
                </select>
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                  {isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly holiday'}
                </label>
                <select
                  data-testid="profile-holiday-select"
                  data-xona-field="weeklyHolidayDay"
                  value={draftWeeklyHoliday}
                  onChange={(e) => setDraftWeeklyHoliday(e.target.value as WeeklyHolidayDay)}
                  className={`w-full min-h-[48px] px-3.5 rounded-[14px] border bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white transition-all ${
                    liveHighlightField === 'weeklyHolidayDay'
                      ? 'border-[#059669] ring-2 ring-[#059669]/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/30'
                      : 'border-[#D1FAE5] dark:border-slate-600'
                  }`}
                >
                  <option value="friday">{isBn ? 'শুক্রবার' : 'Friday'}</option>
                  <option value="saturday">{isBn ? 'শনিবার' : 'Saturday'}</option>
                  <option value="sunday">{isBn ? 'রবিবার' : 'Sunday'}</option>
                  <option value="monday">{isBn ? 'সোমবার' : 'Monday'}</option>
                  <option value="tuesday">{isBn ? 'মঙ্গলবার' : 'Tuesday'}</option>
                  <option value="wednesday">{isBn ? 'বুধবার' : 'Wednesday'}</option>
                  <option value="thursday">{isBn ? 'বৃহস্পতিবার' : 'Thursday'}</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-[#D1FAE5] dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[15px] font-bold text-[#064E3B] dark:text-emerald-300">
                  {isBn ? 'বেতন কাঠামো' : 'Salary structure'}
                </span>
                <button
                  type="button"
                  data-testid="profile-auto-split-gross-btn"
                  onClick={handleAutoSplit}
                  className="min-h-[40px] px-3 rounded-[12px] bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-300 text-[14px] font-bold cursor-pointer"
                >
                  {isBn ? 'মোট থেকে অটো হিসাব' : 'Auto-calculate basic'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'মোট বেতন (৳)' : 'Gross salary (৳)'}
                  </label>
                  <input
                    type="number"
                    data-testid="profile-gross-input"
                    value={draftGross}
                    onChange={(e) => setDraftGross(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-bold tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'মূল বেতন (৳)' : 'Basic salary (৳)'}
                  </label>
                  <input
                    type="number"
                    value={draftBasic}
                    onChange={(e) => setDraftBasic(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-bold tabular-nums text-[#059669] dark:text-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'বাড়ি ভাড়া (৳)' : 'House rent (৳)'}
                  </label>
                  <input
                    type="number"
                    value={draftHouseRent}
                    onChange={(e) => setDraftHouseRent(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'চিকিৎসা ভাতা (৳)' : 'Medical (৳)'}
                  </label>
                  <input
                    type="number"
                    value={draftMedical}
                    onChange={(e) => setDraftMedical(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'যাতায়াত ও খাদ্য (৳)' : 'Transport & food (৳)'}
                  </label>
                  <input
                    type="number"
                    value={draftTransportFood}
                    onChange={(e) => setDraftTransportFood(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'হাজিরা বোনাস (৳)' : 'Attendance bonus (৳)'}
                  </label>
                  <input
                    type="number"
                    value={draftBonus}
                    onChange={(e) => setDraftBonus(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[14px] font-semibold text-[#374151] dark:text-slate-200 mb-1">
                    {isBn ? 'কাস্টম ওটি হার (৳/ঘণ্টা, ঐচ্ছিক)' : 'Custom OT rate (৳/hr, optional)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draftOtRate}
                    onChange={(e) => setDraftOtRate(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] tabular-nums text-[#1F2937] dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="cancel-job-section-btn"
                onClick={cancelEdit}
                className="min-h-[48px] px-5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-200 text-[14px] font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="save-job-section-btn"
                className="min-h-[48px] px-5 rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'সংরক্ষণ করুন' : 'Save'}</span>
              </button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14px]">
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'কারখানা' : 'Factory'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white break-words">
                {profile.factoryName || <AddChip testId="add-factory-btn" onClick={openJobEdit} />}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'শিফট' : 'Shift'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white break-words">{shiftLabel}</dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'চাকরির ধরন' : 'Type'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white break-words">
                {employmentLabel(profile.employmentType || 'permanent')}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'যোগদানের তারিখ' : 'Joining date'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white">
                <div className="inline-flex items-center flex-wrap gap-1.5">
                  <span>{profile.joiningDate ? formatDateWithWeekday(profile.joiningDate, lang) : '—'}</span>
                  {isJoiningDefault && <DefaultTag />}
                </div>
                {!isJoiningDefault && profile.joiningDate && (
                  <div className="text-[13px] font-medium text-[#059669] dark:text-emerald-400 mt-0.5">
                    {isBn ? profileTenure.formattedTenureBn : profileTenure.formattedTenureEn}
                  </div>
                )}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'মোট বেতন' : 'Gross salary'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white tabular-nums">
                {isSalaryDefault ? (
                  <span className="inline-flex items-center flex-wrap gap-1.5">
                    <AddChip testId="add-gross-salary-btn" onClick={openJobEdit} />
                    <DefaultTag />
                  </span>
                ) : (
                  formatBDT(canonicalSalary.grossSalary, lang)
                )}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'মূল বেতন' : 'Basic salary'}</dt>
              <dd className="font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                {isSalaryDefault ? '—' : formatBDT(canonicalSalary.basicSalary, lang)}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'হাজিরা বোনাস' : 'Attendance bonus'}</dt>
              <dd className="font-bold text-[#1F2937] dark:text-white tabular-nums inline-flex items-center flex-wrap gap-1.5">
                <span>{formatBDT(profile.attendanceBonus || 0, lang)}</span>
                {isSalaryDefault && <DefaultTag />}
              </dd>
            </div>
            <div className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 p-3 space-y-1">
              <dt className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">{isBn ? 'ওটি ঘণ্টা প্রতি হার' : 'OT rate / hr'}</dt>
              <dd className="font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                {isSalaryDefault ? '—' : formatBDT(effectiveOtRate, lang, true)}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* 6. SETTINGS LIST (Language & Dark Mode on mobile/tablet; জোনা দেখান toggle on ALL screens when admin enables Xona) */}
      <section
        data-testid="profile-settings-card"
        className={`${
          xonaAdminEnabled ? '' : 'lg:hidden'
        } rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-1`}
      >
        <h3 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 pb-2">
          {isBn ? 'সেটিংস ও শর্টকাট' : 'Settings'}
        </h3>

        <div className="divide-y divide-[#D1FAE5]/70 dark:divide-slate-800">
          {/* Language (mobile/tablet only) */}
          <button
            type="button"
            data-testid="profile-setting-lang"
            onClick={() => setLang(isBn ? 'en' : 'bn')}
            className="lg:hidden w-full min-h-[52px] py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[15px] font-semibold text-[#1F2937] dark:text-slate-100">
              <Globe className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
              <span>{isBn ? 'ভাষা' : 'Language'}</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 text-[14px] font-bold">
              {isBn ? 'বাংলা' : 'English'}
            </span>
          </button>

          {/* Dark Mode (mobile/tablet only) */}
          <button
            type="button"
            data-testid="profile-setting-theme"
            onClick={toggleDarkMode}
            className="lg:hidden w-full min-h-[52px] py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[15px] font-semibold text-[#1F2937] dark:text-slate-100">
              {darkMode ? (
                <Moon className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
              )}
              <span>{isBn ? 'ডার্ক মোড' : 'Dark mode'}</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 text-[14px] font-bold">
              {darkMode ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}
            </span>
          </button>

          {/* Show/Hide জোনা Toggle (always reachable on mobile + desktop when admin has Xona ON) */}
          {xonaAdminEnabled && (
            <button
              type="button"
              role="switch"
              aria-checked={!xonaHidden}
              data-testid="profile-setting-xona-visibility"
              onClick={handleToggleXonaVisibility}
              className="w-full min-h-[56px] py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <MessageSquare className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-[#1F2937] dark:text-slate-100">
                    {isBn ? `${XONA_ASSISTANT_NAME_BN} দেখান` : `Show ${XONA_ASSISTANT_NAME_BN}`}
                  </span>
                  <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">
                    {isBn
                      ? xonaHidden
                        ? 'এখন ডান পাশে ছোট ট্যাব হিসেবে লুকানো আছে'
                        : 'পর্দায় ভাসমান জোনা বাটন চালু আছে'
                      : xonaHidden
                      ? 'Minimized to the right-edge tab'
                      : 'Floating assistant button is visible'}
                  </span>
                </span>
              </span>
              <span
                className={`px-3 py-1.5 rounded-full text-[13.5px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  !xonaHidden
                    ? 'bg-[#059669] text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {!xonaHidden ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
              </span>
            </button>
          )}

          {/* Xona Voice ON/OFF + Speed Settings (synced with Xona widget) */}
          {xonaAdminEnabled && (
            <div className="py-2.5 space-y-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={xonaVoicePrefs.enabled}
                data-testid="profile-setting-xona-voice-toggle"
                onClick={handleToggleXonaVoice}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  {xonaVoicePrefs.enabled ? (
                    <Volume2 className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-[#1F2937] dark:text-slate-100">
                      {isBn ? 'জোনার কণ্ঠ (ভয়েস উত্তর)' : 'Xona Voice Replies'}
                    </span>
                    <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">
                      {isBn
                        ? xonaVoicePrefs.enabled
                          ? 'উত্তরগুলো বাংলা নারী কণ্ঠে শোনা যাবে'
                          : 'শুধু লেখা দেখা যাবে, কণ্ঠ বন্ধ আছে'
                        : xonaVoicePrefs.enabled
                        ? 'Spoken replies are enabled'
                        : 'Text only — voice playback is muted'}
                    </span>
                  </span>
                </span>
                <span
                  className={`px-3 py-1.5 rounded-full text-[13.5px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                    xonaVoicePrefs.enabled
                      ? 'bg-[#059669] text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {xonaVoicePrefs.enabled ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
                </span>
              </button>

              <div className="pl-8 space-y-1.5">
                <p className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
                  {isBn ? 'কণ্ঠের গতি' : 'Voice Speed'}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {XONA_VOICE_SPEED_OPTIONS.map((opt) => {
                    const active = Math.abs(xonaVoicePrefs.rate - opt.value) < 0.01;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`profile-xona-speed-${String(opt.value).replace('.', '_')}`}
                        onClick={() => handleSelectXonaVoiceRate(opt.value)}
                        className={`min-h-[44px] px-2 rounded-xl text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#064E3B] text-white shadow-xs'
                            : 'bg-[#ECFDF5] dark:bg-slate-800 text-[#064E3B] dark:text-slate-200 border border-[#D1FAE5] dark:border-slate-700'
                        }`}
                      >
                        {isBn ? opt.labelBn : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      </div>
    </div>
  );
};
