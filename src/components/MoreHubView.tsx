import React, { Suspense, useEffect, useState } from 'react';
import { isTestHostname } from '../utils/firebaseEnvironment';
import {
  ArrowLeft,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  Download,
  Edit2,
  FileSpreadsheet,
  FolderLock,
  HelpCircle,
  BellRing,
  Calculator as CalcIcon,
  Check,
  History,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
  Layers,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { DateInputDMY } from './DateInputDMY';
import { SalaryView } from './SalaryView';
import { ExpensesView } from './ExpensesView';
import { ContactsFactoryView } from './ContactsFactoryView';
import { AlarmView } from './AlarmView';
import { CalculatorView } from './CalculatorView';
import { LoginSecurityCard } from './LoginSecurityCard';
import { PWAInstallButton } from './PWAInstallButton';
import { ShareAppModal } from './ShareAppModal';
import { UserSubscriptionView } from './UserSubscriptionView';
import { ReportsView } from './ReportsView';
import { SupportFeedbackView } from './SupportFeedbackView';
import { DocumentVaultView } from './DocumentVaultView';
import { ProfileViewV2 } from './ProfileViewV2';
import { parseCalendarReminderMeta } from '../utils/calendarReminders';
import { buildGroupedMoreNav } from '../utils/moreNavigation';
import { resolveHeaderSyncStatus } from '../utils/syncStatusDisplay';
import { filterVisibleUserAnnouncements } from '../utils/homeDashboardV2';
import { isInternalTrackerVaultDoc } from '../utils/expensesV2';
import type {
  DocumentCategory,
  EmploymentType,
  FeedbackCategory,
  MoreSubView,
  NavTab,
  ReminderCategory,
  WorkShiftPattern,
} from '../types';
import {
  computeWorkplaceTenureAnalytics,
  deriveBangladeshRMGBreakdownFromGross,
  formatBDT,
  formatNumber,
  getSalaryStructure,
  getTodayISO,
  resolveWorkerShiftForDate,
  shiftDateISO,
  validateVaultFile,
  type BackupBundle,
} from '../utils/calculations';
import { formatDateReadable, formatDateSlashDMY } from '../utils/i18n';
import type { XonaHighlightTarget } from '../utils/xonaSourceTag';

interface MoreHubViewProps {
  activeSubView: MoreSubView;
  onChangeSubView: (sub: MoreSubView) => void;
  onNavigateTab?: (tab: NavTab, sub?: MoreSubView, targetDateISO?: string) => void;
  openDrawerTrigger?: number;
  openRenewalTrigger?: number;
  calculatorSubTab?: 'calculators' | 'law';
  onChangeCalculatorSubTab?: (subTab: 'calculators' | 'law') => void;
  alarmSubTab?: 'alarm' | 'reminders';
  onChangeAlarmSubTab?: (subTab: 'alarm' | 'reminders') => void;
  contactsFactorySubTab?: 'contacts' | 'factory';
  onChangeContactsFactorySubTab?: (subTab: 'contacts' | 'factory') => void;
  highlightTarget?: XonaHighlightTarget | null;
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({
  activeSubView,
  onChangeSubView,
  onNavigateTab,
  openDrawerTrigger = 0,
  openRenewalTrigger = 0,
  calculatorSubTab = 'calculators',
  onChangeCalculatorSubTab,
  alarmSubTab = 'alarm',
  onChangeAlarmSubTab,
  contactsFactorySubTab = 'contacts',
  onChangeContactsFactorySubTab,
  highlightTarget,
}) => {
  const {
    user,
    profile,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    todayISO,
    selectedMonth,
    overtime,
    salaryRecords,
    payments,
    attendance,
    expenses,
    savings,
    documents,
    reminders,
    loans,
    editHistory,
    feedbackList,
    publishedAnnouncements,
    isAdminUser,
    updateProfile,
    saveVaultDocument,
    deleteVaultDocument,
    saveReminder,
    toggleReminder,
    deleteReminder,
    restoreDeletedRecord,
    submitFeedback,
    replyToFeedback,
    resolveFeedback,
    importBackupNonDestructive,
    deleteAccountAndData,
    logout,
    syncOfflineDataToCloud,
    pendingWritesCount,
    offlinePendingCount,
    syncState,
  } = useData();

  const visibleAnnouncements = filterVisibleUserAnnouncements(publishedAnnouncements, isAdminUser);
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string | null>(null);
  const selectedAnnouncement = visibleAnnouncements.find((a) => a.id === selectedAnnouncementId) || null;

  const headerSyncMeta = resolveHeaderSyncStatus({
    syncState,
    pendingCount: pendingWritesCount + offlinePendingCount,
    lang,
  });
  const profileTenure = computeWorkplaceTenureAnalytics({
    workplace: {
      id: 'current-profile-workplace',
      factoryName: profile.factoryName || '',
      designation: profile.designation || '',
      joiningDate: profile.joiningDate || todayISO,
      isCurrent: true,
      grossSalary: profile.grossSalary,
      basicSalary: profile.basicSalary,
      createdAt: todayISO,
    },
    profile,
    payments,
    overtime,
    attendance,
    salaryRecords,
    todayISO,
  });
  const canonicalSalary = getSalaryStructure(profile);

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isDrawerOpen, setIsDrawerOpen] = useState(
    () => openDrawerTrigger > 0 && typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);

  useEffect(() => {
    if (openDrawerTrigger > 0) {
      setNotice('');
      setErrorMsg('');
    }
  }, [openDrawerTrigger]);

  // Profile Form state
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [emergencyContact, setEmergencyContact] = useState(profile.emergencyContact);
  const [factoryName, setFactoryName] = useState(profile.factoryName);
  const [factoryBranch, setFactoryBranch] = useState(profile.factoryBranch);
  const [department, setDepartment] = useState(profile.department);
  const [designation, setDesignation] = useState(profile.designation);
  const [employeeId, setEmployeeId] = useState(profile.employeeId);
  const [employmentType, setEmploymentType] = useState<EmploymentType>(profile.employmentType);
  const [joiningDate, setJoiningDate] = useState(profile.joiningDate);
  const [salaryGrade, setSalaryGrade] = useState(profile.salaryGrade);
  const [basicSalary, setBasicSalary] = useState(profile.basicSalary);
  const [grossSalary, setGrossSalary] = useState(profile.grossSalary);
  const [houseRentAllowance, setHouseRentAllowance] = useState(profile.houseRentAllowance);
  const [medicalAllowance, setMedicalAllowance] = useState(profile.medicalAllowance);
  const [transportAllowance, setTransportAllowance] = useState(profile.transportAllowance);
  const [foodAllowance, setFoodAllowance] = useState(profile.foodAllowance);
  const [attendanceBonus, setAttendanceBonus] = useState(profile.attendanceBonus);
  const [otCustomHourlyRate, setOtCustomHourlyRate] = useState(profile.otCustomHourlyRate || 0);
  const [shiftPattern, setShiftPattern] = useState<WorkShiftPattern>(
    profile.shiftPattern || 'day'
  );
  const [dayShiftStartTime, setDayShiftStartTime] = useState(
    profile.dayShiftStartTime || '08:00'
  );
  const [nightShiftStartTime, setNightShiftStartTime] = useState(
    profile.nightShiftStartTime || '20:00'
  );
  const [rotationStartDate, setRotationStartDate] = useState(
    profile.rotationStartDate || '2026-10-01'
  );

  useEffect(() => {
    const resolved = getSalaryStructure(profile);
    setFullName(profile.fullName || '');
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
    setEmergencyContact(profile.emergencyContact || '');
    setFactoryName(profile.factoryName || '');
    setFactoryBranch(profile.factoryBranch || '');
    setDepartment(profile.department || '');
    setDesignation(profile.designation || '');
    setEmployeeId(profile.employeeId || '');
    setEmploymentType(profile.employmentType || 'permanent');
    setJoiningDate(profile.joiningDate || todayISO);
    setSalaryGrade(profile.salaryGrade || '');
    setBasicSalary(resolved.basicSalary);
    setGrossSalary(resolved.grossSalary);
    setHouseRentAllowance(resolved.houseRentAllowance);
    setMedicalAllowance(resolved.medicalAllowance);
    setTransportAllowance(resolved.transportAllowance);
    setFoodAllowance(resolved.foodAllowance);
    setAttendanceBonus(profile.attendanceBonus || 0);
    setOtCustomHourlyRate(profile.otCustomHourlyRate || 0);
    setShiftPattern(profile.shiftPattern || 'day');
    setDayShiftStartTime(profile.dayShiftStartTime || '08:00');
    setNightShiftStartTime(profile.nightShiftStartTime || '20:00');
    setRotationStartDate(profile.rotationStartDate || '2026-10-01');
  }, [profile, todayISO]);

  // Document Vault state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('payslip');
  const [docIssueDate, setDocIssueDate] = useState(`${selectedMonth}-05`);
  const [docNotes, setDocNotes] = useState('');

  // Reminder state
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState<ReminderCategory>('salary_date');
  const [remDate, setRemDate] = useState(`${selectedMonth}-10`);
  const [remNotes, setRemNotes] = useState('');

  const [editingSection, setEditingSection] = useState<'personal' | 'job' | 'salary' | null>(null);

  const getEmploymentTypeLabel = (type: EmploymentType) => {
    if (lang !== 'bn') return type;
    switch (type) {
      case 'permanent':
        return 'স্থায়ী';
      case 'probation':
        return 'শিক্ষানবিশ';
      case 'contractual':
        return 'চুক্তিভিত্তিক';
      case 'piece_rate':
        return 'পিস রেট';
      case 'helper':
        return 'হেল্পার';
      default:
        return 'স্থায়ী';
    }
  };

  const handleAutoSplitGross = () => {
    const split = deriveBangladeshRMGBreakdownFromGross(grossSalary);
    setBasicSalary(split.basicSalary);
    setHouseRentAllowance(split.houseRentAllowance);
    setMedicalAllowance(split.medicalAllowance);
    setTransportAllowance(split.transportAllowance);
    setFoodAllowance(split.foodAllowance);
    setNotice(
      lang === 'bn'
        ? `মোট বেতন ${formatBDT(grossSalary, 'bn')} হতে বাংলাদেশ গার্মেন্টস মজুরি কাঠামো অনুযায়ী মূল বেতন ${formatBDT(split.basicSalary, 'bn')} ও ভাতাসমূহ নির্ধারণ করা হয়েছে।`
        : `Calculated Basic Salary (${formatBDT(split.basicSalary, 'en')}) and standard allowances from Gross Salary.`
    );
  };

  const handleSavePersonal = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    await updateProfile({
      fullName,
      phone,
      address,
      emergencyContact,
    });
    setEditingSection(null);
    setNotice(
      lang === 'bn'
        ? 'ব্যক্তিগত তথ্য সফলভাবে সংরক্ষিত হয়েছে।'
        : 'Personal information saved successfully.'
    );
  };

  const handleSaveJob = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    await updateProfile({
      factoryName,
      factoryBranch,
      department,
      designation,
      employeeId,
      employmentType,
      joiningDate,
      salaryGrade,
    });
    setEditingSection(null);
    setNotice(
      lang === 'bn'
        ? 'চাকরির পদবী ও বিবরণ সফলভাবে সংরক্ষিত হয়েছে।'
        : 'Job details saved successfully.'
    );
  };

  const handleSaveSalary = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    await updateProfile({
      basicSalary,
      grossSalary,
      houseRentAllowance,
      medicalAllowance,
      transportAllowance,
      foodAllowance,
      attendanceBonus,
      otCustomHourlyRate,
      otCalculationMode: otCustomHourlyRate > 0 ? 'manual' : profile.otCalculationMode,
    });
    setEditingSection(null);
    setNotice(
      lang === 'bn'
        ? 'বেতন ও ভাতার হিসাব সফলভাবে সংরক্ষিত হয়েছে।'
        : 'Salary structure saved successfully.'
    );
  };

  const handleSaveWorkerProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    await updateProfile({
      fullName,
      phone,
      address,
      emergencyContact,
      factoryName,
      factoryBranch,
      department,
      designation,
      employeeId,
      employmentType,
      joiningDate,
      salaryGrade,
      basicSalary,
      grossSalary,
      houseRentAllowance,
      medicalAllowance,
      transportAllowance,
      foodAllowance,
      attendanceBonus,
      otCustomHourlyRate,
      otCalculationMode: otCustomHourlyRate > 0 ? 'manual' : profile.otCalculationMode,
    });
    setEditingSection(null);
    setNotice(
      lang === 'bn'
        ? 'প্রোফাইল ও বেতন বিবরণ সফলভাবে সংরক্ষিত হয়েছে।'
        : 'Worker profile and salary structure saved successfully.'
    );
  };

  const handleProfilePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setNotice('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি বৈধ ছবির ফাইল (PNG, JPG, WEBP) নির্বাচন করুন।'
          : 'Please select a valid image file (PNG, JPG, WEBP).'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;

      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const MAX_SIDE = 128;
          let width = img.width || MAX_SIDE;
          let height = img.height || MAX_SIDE;
          if (width > height) {
            if (width > MAX_SIDE) {
              height = Math.max(1, Math.round((height * MAX_SIDE) / width));
              width = MAX_SIDE;
            }
          } else if (height > MAX_SIDE) {
            width = Math.max(1, Math.round((width * MAX_SIDE) / height));
            height = MAX_SIDE;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          let finalDataUrl = rawDataUrl;
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            finalDataUrl = canvas.toDataURL('image/jpeg', 0.78);
          }
          await updateProfile({ photoUrl: finalDataUrl });
          setNotice(
            lang === 'bn'
              ? 'আপনার প্রোফাইল ছবি সফলভাবে সংরক্ষিত হয়েছে!'
              : 'Your profile photo has been updated!'
          );
        } catch {
          await updateProfile({ photoUrl: rawDataUrl.slice(0, 145000) });
          setNotice(
            lang === 'bn'
              ? 'আপনার প্রোফাইল ছবি সফলভাবে সংরক্ষিত হয়েছে!'
              : 'Your profile photo has been updated!'
          );
        }
      };
      img.onerror = async () => {
        await updateProfile({ photoUrl: rawDataUrl.slice(0, 145000) });
        setNotice(
          lang === 'bn'
            ? 'আপনার প্রোফাইল ছবি সফলভাবে সংরক্ষিত হয়েছে!'
            : 'Your profile photo has been updated!'
        );
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveProfilePhoto = async () => {
    await updateProfile({ photoUrl: '' });
    setNotice(
      lang === 'bn'
        ? 'প্রোফাইল ছবি সরানো হয়েছে।'
        : 'Profile photo removed.'
    );
  };

  const [showFactoryForm, setShowFactoryForm] = useState(false);

  const handleSaveFactorySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    await updateProfile({
      factoryName,
      factoryBranch,
      department,
      designation,
      employeeId,
      shiftPattern,
      dayShiftStartTime,
      nightShiftStartTime,
      rotationStartDate,
    });
    setShowFactoryForm(false);
    setNotice(
      lang === 'bn'
        ? 'কারখানা ও শিফট সেটিংস সফলভাবে সংরক্ষিত হয়েছে।'
        : 'Factory information and shift settings saved successfully.'
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setNotice('');
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateVaultFile(file.name, file.type, file.size);
    if (!validation.valid) {
      setErrorMsg(
        lang === 'bn'
          ? 'শুধুমাত্র PNG, JPG, WEBP বা PDF ফাইল (সর্বোচ্চ ৫০০ কিলোবাইট) আপলোড করা যাবে।'
          : 'Only PNG, JPG, WEBP, or PDF files up to 500 KB are permitted.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      await saveVaultDocument({
        title: docTitle.trim() || file.name,
        category: docCategory,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileData: dataUrl,
        issueDate: docIssueDate,
        notes: docNotes.trim(),
      });
      setDocTitle('');
      setDocNotes('');
      setNotice(
        lang === 'bn'
          ? 'নথিটি আপনার ব্যক্তিগত ভল্টে নিরাপদে সংরক্ষিত হয়েছে।'
          : 'Document securely saved in your private vault.'
      );
    };
    reader.readAsDataURL(file);
  };

  const handleExportCSV = () => {
    const rows = [
      ['Type', 'Date/Month', 'Category/Hours', 'Amount(BDT)', 'Notes'],
      ...overtime.map((o) => [
        'Overtime',
        o.date,
        `${o.approvedHours} hrs`,
        String(o.estimatedEarnings),
        `"${(o.notes || '').replace(/"/g, '""')}"`,
      ]),
      ...payments.map((p) => [
        'SalaryPayment',
        p.paymentDate,
        p.paymentMethod,
        String(p.amountReceived),
        `"${(p.referenceNote || '').replace(/"/g, '""')}"`,
      ]),
      ...expenses.map((e) => [
        'Expense',
        e.date,
        e.category,
        String(e.amount),
        `"${(e.description || '').replace(/"/g, '""')}"`,
      ]),
      ...attendance.map((a) => [
        'Attendance',
        a.date,
        a.status,
        '0',
        `"${(a.notes || '').replace(/"/g, '""')}"`,
      ]),
      ...loans.map((l) => [
        'Loan',
        l.nextDueDate || l.transactionDate || '',
        l.lenderType || l.direction || '',
        String(Math.max(0, (l.totalLoanAmount || l.originalAmount || 0) - (l.paidAmount || 0))),
        `"${(l.title || l.personName || '').replace(/"/g, '""')}"`,
      ]),
    ];
    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shromik_sathi_report_${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(
      lang === 'bn' ? 'CSV রিপোর্ট ডাউনলোড শুরু হয়েছে।' : 'CSV report downloaded.'
    );
  };

  const handleExportBackupJSON = () => {
    const bundle: BackupBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      overtime,
      salaryRecords,
      payments,
      attendance,
      expenses,
      savings,
      documents,
      reminders,
      loans,
      editHistory,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shromik_sathi_backup_${selectedMonth}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(
      lang === 'bn'
        ? 'সম্পূর্ণ ব্যাকআপ ফাইল (.json) ডাউনলোড সম্পন্ন হয়েছে।'
        : 'Backup file downloaded.'
    );
  };

  const handleImportBackupJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupBundle;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid JSON');
      }
      const res = await importBackupNonDestructive(parsed);
      setNotice(
        lang === 'bn'
          ? `ব্যাকআপ পুনরুদ্ধার সম্পন্ন: ${formatNumber(res.added, 'bn')}টি নতুন রেকর্ড যোগ হয়েছে (${formatNumber(res.skipped, 'bn')}টি পূর্ববর্তী রেকর্ড অপরিবর্তিত রাখা হয়েছে)।`
          : `Backup restored: ${res.added} new records added (${res.skipped} existing records preserved).`
      );
    } catch {
      setErrorMsg(
        lang === 'bn'
          ? 'ব্যাকআপ ফাইলটি সঠিক নয়। অনুগ্রহ করে বৈধ JSON ব্যাকআপ ফাইল নির্বাচন করুন।'
          : 'Invalid backup file format.'
      );
    }
  };

  const subTabs: Array<{
    id: MoreSubView;
    labelBn: string;
    labelEn: string;
    descBn: string;
    descEn: string;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      id: 'profile',
      labelBn: 'শ্রমিক প্রোফাইল',
      labelEn: 'Worker Profile',
      descBn: 'আইডি, বেতন কাঠামো ও নিরাপত্তা',
      descEn: 'ID card, salary setup & security',
      icon: <UserCheck className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-emerald-50 text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300',
    },
    {
      id: 'alarm',
      labelBn: 'অ্যালার্ম ও রিমাইন্ডার',
      labelEn: 'Alarms & Reminders',
      descBn: 'শিফট অ্যালার্ম ও জরুরি রিমাইন্ডার',
      descEn: 'Shift alarms & due reminders',
      icon: <BellRing className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      id: 'calculator',
      labelBn: 'ক্যালকুলেটর ও শ্রম আইন',
      labelEn: 'Calculators & Law',
      descBn: '২১টি ক্যালকুলেটর ও শ্রম আইন',
      descEn: '21 calculators & labour law guide',
      icon: <CalcIcon className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
    },
    {
      id: 'contacts',
      labelBn: 'যোগাযোগ ও কারখানা',
      labelEn: 'Contacts & Factory',
      descBn: 'জরুরি নম্বর, সুপারভাইজার ও শিফট',
      descEn: 'Numbers, supervisors & workplace',
      icon: <BookOpen className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    },
    {
      id: 'documents',
      labelBn: 'কাগজপত্র ভল্ট',
      labelEn: 'Document Vault',
      descBn: 'ব্যক্তিগত কাগজ ও নিরাপদ শেয়ার',
      descEn: 'Private documents & family share',
      icon: <FolderLock className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
    {
      id: 'reports',
      labelBn: 'রিপোর্টসমূহ',
      labelEn: 'Reports',
      descBn: 'হাজিরা, ছুটি, বেতন ও এক্সপোর্ট',
      descEn: 'Attendance, leave, salary & export',
      icon: <Download className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    {
      id: 'support',
      labelBn: 'সাপোর্ট ও নোটিশ',
      labelEn: 'Support & Notices',
      descBn: 'সাহায্য বার্তা ও প্রকাশিত নোটিশ',
      descEn: 'Help messages & official notices',
      icon: <HelpCircle className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      id: 'subscriptions',
      labelBn: 'সাবস্ক্রিপশন ও প্ল্যান',
      labelEn: 'Subscriptions',
      descBn: 'বর্তমান প্ল্যান ও পেমেন্ট ইতিহাস',
      descEn: 'Active plan & payment history',
      icon: <Layers className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
    },
    {
      id: 'settings',
      labelBn: 'ব্যাকআপ ও সেটিংস',
      labelEn: 'Backup & Settings',
      descBn: 'JSON ব্যাকআপ ও রেকর্ড পুনরুদ্ধার',
      descEn: 'JSON backup & record recovery',
      icon: <Settings className="w-5 h-5 shrink-0" />,
      accentClass: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
    },
  ];

  const legacyLabelFallback: Partial<Record<MoreSubView, { bn: string; en: string }>> = {
    factory: { bn: 'যোগাযোগ ও কারখানা', en: 'Contacts & Factory' },
    reminders: { bn: 'অ্যালার্ম ও রিমাইন্ডার', en: 'Alarms & Reminders' },
    announcements: { bn: 'সাপোর্ট ও নোটিশ', en: 'Support & Notices' },
    salary: { bn: 'বেতন ও পে-স্লিপ', en: 'Salary & Payslip' },
    finance: { bn: 'হিসাব ও ধার-দেনা', en: 'Expenses & Loans' },
    personal_loans: { bn: 'হিসাব ও ধার-দেনা', en: 'Expenses & Loans' },
  };
  const currentTabInfo = subTabs.find((s) => s.id === activeSubView) || (
    legacyLabelFallback[activeSubView]
      ? {
          id: activeSubView,
          labelBn: legacyLabelFallback[activeSubView]!.bn,
          labelEn: legacyLabelFallback[activeSubView]!.en,
          descBn: '',
          descEn: '',
          icon: null,
          accentClass: '',
        }
      : undefined
  );

  const groupedDesktopSections = buildGroupedMoreNav(subTabs, isAdminUser);

  const openSubView = (id: MoreSubView) => {
    if ((id === 'personal_loans' || id === 'finance') && onNavigateTab) {
      onNavigateTab('expenses', id);
      return;
    }
    onChangeSubView(id);
    setNotice('');
    setErrorMsg('');
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Back Bar when inside any More sub-view (zero double sidebar) */}
      {activeSubView !== 'menu' && (
        <div
          data-testid="more-subview-backbar"
          className="lg:hidden flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 rounded-[20px] px-3 py-2.5 no-print"
        >
          <button
            type="button"
            data-testid="more-back-to-menu-btn"
            onClick={() => openSubView('menu')}
            className="min-h-[42px] px-3 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'আরও মেনু' : 'More Menu'}</span>
          </button>

          <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate px-2">
            {lang === 'bn' ? currentTabInfo?.labelBn : currentTabInfo?.labelEn}
          </span>
        </div>
      )}

      {/* Full-Width Single Workspace */}
      <div
        data-testid="more-desktop-workspace"
        className="w-full min-w-0 space-y-4 sm:space-y-5"
      >
        {/* 0. UNIFIED MORE MENU (Mobile 2-col icon grid / Desktop 3-col card grid) */}
        {activeSubView === 'menu' && (
          <div data-testid="more-unified-menu" className="space-y-4">
            {/* Compact Worker Identity Card */}
            <section className="rounded-[24px] p-4 sm:p-5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openSubView('profile')}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                {profile.photoUrl || user?.photoURL ? (
                  <img
                    src={profile.photoUrl || user?.photoURL || ''}
                    alt={profile.fullName || (lang === 'bn' ? 'প্রোফাইল' : 'Profile')}
                    className="w-12 h-12 rounded-full object-cover border-2 border-[#D1FAE5] dark:border-emerald-800 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#D1FAE5] dark:bg-emerald-950/80 border-2 border-emerald-200 dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 flex items-center justify-center text-base font-extrabold shrink-0">
                    {(profile.fullName || user?.displayName || 'স').charAt(0)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {profile.fullName ||
                      user?.displayName ||
                      (lang === 'bn' ? 'শ্রমিক প্রোফাইল' : 'Worker Profile')}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
                    {user?.email && !user.email.endsWith('@shromiksathi.app')
                      ? user.email
                      : factoryName || (lang === 'bn' ? 'সব সুবিধা ও সেটিংস' : 'All tools & settings')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openSubView('profile')}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 text-xs sm:text-sm font-bold shrink-0 cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? 'প্রোফাইল' : 'Profile'}
              </button>
            </section>

            {/* Grouped Feature Grid: mobile 2-col icon cards / desktop 3-col cards */}
            {groupedDesktopSections.map((section) => (
              <section key={section.id} className="space-y-2.5">
                <h2 className="px-1 text-sm font-bold text-[#064E3B] dark:text-emerald-300">
                  {lang === 'bn' ? section.titleBn : section.titleEn}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {section.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`more-menu-card-${item.id}`}
                      onClick={() => openSubView(item.id)}
                      className="rounded-[24px] p-4 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 hover:border-[#059669] shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] flex flex-col items-start gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${item.accentClass}`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0 w-full space-y-0.5">
                        <p className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-snug">
                          {lang === 'bn' ? item.labelBn : item.labelEn}
                        </p>
                        <p className="hidden sm:block text-xs text-slate-600 dark:text-slate-400 leading-snug">
                          {lang === 'bn' ? item.descBn : item.descEn}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}

            {/* Quick Preferences & Actions Strip (Language + Dark Mode on mobile, Share, Install, Logout) */}
            <section className="rounded-[24px] p-3.5 sm:p-4 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] grid grid-cols-2 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                data-testid="more-menu-lang-toggle-btn"
                onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                className="min-h-[48px] px-3 sm:px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[13px] sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap min-w-0 active:scale-[0.98] transition-transform"
              >
                <span className="truncate">{lang === 'bn' ? 'ভাষা' : 'Language'}</span>
                <span className="text-xs font-extrabold text-[#059669] dark:text-emerald-300 shrink-0">
                  {lang === 'bn' ? 'বাংলা' : 'EN'}
                </span>
              </button>

              <button
                type="button"
                data-testid="more-menu-theme-toggle-btn"
                onClick={toggleDarkMode}
                className="min-h-[48px] px-3 sm:px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[13px] sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap min-w-0 active:scale-[0.98] transition-transform"
              >
                <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#064E3B] shrink-0" />
                  )}
                  <span>{lang === 'bn' ? 'থিম' : 'Theme'}</span>
                </span>
                <span className="text-xs font-extrabold text-[#059669] dark:text-emerald-300">
                  {darkMode
                    ? lang === 'bn'
                      ? 'ডার্ক'
                      : 'Dark'
                    : lang === 'bn'
                      ? 'লাইট'
                      : 'Light'}
                </span>
              </button>

              <button
                type="button"
                data-testid="more-desktop-share-app-btn"
                onClick={() => setIsShareModalOpen(true)}
                className="min-h-[48px] px-3 sm:px-4 rounded-2xl bg-teal-50/90 hover:bg-teal-100/90 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/70 text-teal-800 dark:text-teal-200 text-[13px] sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap min-w-0"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'অ্যাপ শেয়ার' : 'Share App'}</span>
              </button>

              <div className="flex items-center min-w-0">
                <PWAInstallButton lang={lang} variant="menu-item" />
              </div>

              <button
                type="button"
                data-testid="more-menu-logout-btn"
                onClick={() => setIsLogoutConfirmOpen(true)}
                className="min-h-[48px] px-3 sm:px-4 rounded-2xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 border border-red-200/80 dark:border-red-800/70 text-red-700 dark:text-red-300 text-[13px] sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap min-w-0"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
              </button>
            </section>
          </div>
        )}

      {notice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {/* 1. WORKER PROFILE SUBVIEW (WOW v2) */}
      {activeSubView === 'profile' && (
        <ProfileViewV2
          onOpenSubView={onChangeSubView}
          onRequestLogout={() => setIsLogoutConfirmOpen(true)}
          onPhotoUpload={handleProfilePhotoUpload}
          onPhotoRemove={handleRemoveProfilePhoto}
          onShowNotice={setNotice}
        />
      )}

      {/* 2. MERGED CONTACTS & FACTORY/SHIFT SUBVIEW */}
      {activeSubView === 'contacts' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <ContactsFactoryView
            initialSubTab={contactsFactorySubTab}
            onSubTabChange={(sub) => onChangeContactsFactorySubTab?.(sub)}
            onShowNotice={setNotice}
          />
        </Suspense>
      )}

      {/* 3. FACTORY ENTRY REDIRECTS TO MERGED SCREEN ON FACTORY SUB-TAB */}
      {activeSubView === 'factory' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <ContactsFactoryView
            initialSubTab="factory"
            onSubTabChange={(sub) => onChangeContactsFactorySubTab?.(sub)}
            onShowNotice={setNotice}
          />
        </Suspense>
      )}

      {/* 3. SALARY & PAYSLIP SUBVIEW INSIDE MORE */}
      {activeSubView === 'salary' && (
        <div className="space-y-4">
          <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
            <SalaryView />
          </Suspense>
        </div>
      )}

      {/* 4. PERSONAL FINANCE & LOANS SUBVIEW INSIDE MORE */}
      {activeSubView === 'finance' && (
        <div className="space-y-4">
          <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
            <ExpensesView initialSubTab="expenses" />
          </Suspense>
        </div>
      )}
      {/* 2. PRIVATE DOCUMENT VAULT */}
      {activeSubView === 'documents' && <DocumentVaultView />}

      {/* 3. REPORTS (read-only analytics — Backup & Edit History moved once to Settings) */}
      {activeSubView === 'reports' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <ReportsView
            onExportCSV={handleExportCSV}
            onOpenAttendance={(targetDateISO) => onNavigateTab?.('attendance', undefined, targetDateISO)}
          />
        </Suspense>
      )}

      {/* 3B. SETTINGS & BACKUP (single home for JSON backup, restore & edit history recovery) */}
      {activeSubView === 'settings' && (
        <div data-testid="settings-backup-view" className="ss-split-main">
          <section className="lg:hidden rounded-[24px] p-5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              {lang === 'bn' ? 'অ্যাপ পছন্দসমূহ' : 'App Preferences'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                className="min-h-[52px] px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>{lang === 'bn' ? 'ভাষা' : 'Language'}</span>
                <span className="text-[#059669] dark:text-emerald-300">
                  {lang === 'bn' ? 'বাংলা' : 'English'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="min-h-[52px] px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
              >
                <span>{lang === 'bn' ? 'ডার্ক মোড' : 'Dark Mode'}</span>
                <span className="text-[#059669] dark:text-emerald-300">
                  {darkMode ? (lang === 'bn' ? 'চালু' : 'On') : lang === 'bn' ? 'বন্ধ' : 'Off'}
                </span>
              </button>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 rounded-[24px] p-5 space-y-4 no-print">
            <h2 className="text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              {lang === 'bn'
                ? 'নিরাপদ ডেটা ব্যাকআপ ও পুনরুদ্ধার (Non-Destructive)'
                : 'Safe Backup & Non-Destructive Restore'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'bn'
                ? 'ব্যাকআপ ইমপোর্ট করার সময় আপনার বিদ্যমান কোনো রেকর্ড মুছে যাবে না বা ওভাররাইট হবে না — শুধুমাত্র নতুন অনুপস্থিত রেকর্ডগুলো যুক্ত হবে।'
                : 'Restoring a backup never overwrites or deletes your existing records — only missing records are merged.'}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportBackupJSON}
                className="min-h-[48px] px-4 py-2 rounded-2xl bg-[#064E3B] hover:bg-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'ব্যাকআপ ডাউনলোড (.json)' : 'Download JSON Backup'}</span>
              </button>

              <label className="min-h-[48px] px-4 py-2 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 hover:bg-[#ECFDF5]/60 dark:hover:bg-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'ব্যাকআপ ইমপোর্ট করুন' : 'Restore from JSON'}</span>
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportBackupJSON}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          {/* Data Editing History & 1-Tap Safe Record Recovery */}
          <section
            data-testid="edit-history-recovery-card"
            className="bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 rounded-[24px] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                <span>
                  {lang === 'bn'
                    ? 'তথ্য সম্পাদনা ইতিহাস ও মুছে ফেলা রেকর্ড পুনরুদ্ধার'
                    : 'Data Editing History & Safe Record Recovery'}
                </span>
              </h2>
            </div>

            {editHistory.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                {lang === 'bn'
                  ? 'এখনো কোনো সম্পাদনা বা মুছে ফেলার ইতিহাস নেই।'
                  : 'No editing or deletion history recorded yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {editHistory.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-lg ${
                            item.action === 'delete'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : item.action === 'restore'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.action === 'delete'
                            ? lang === 'bn'
                              ? 'মুছে ফেলা হয়েছে'
                              : 'Deleted'
                            : item.action === 'restore'
                            ? lang === 'bn'
                              ? 'পুনরুদ্ধার সম্পন্ন'
                              : 'Restored'
                            : lang === 'bn'
                            ? 'আপডেট'
                            : 'Updated'}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {formatDateReadable(item.timestamp.slice(0, 10), lang)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {lang === 'bn' ? item.summaryBn : item.summaryEn}
                      </p>
                    </div>

                    {Boolean(item.recoverablePayload) && (
                      <button
                        type="button"
                        data-testid={`restore-record-${item.id}`}
                        onClick={async () => {
                          const ok = await restoreDeletedRecord(item.id);
                          if (ok) {
                            setNotice(
                              lang === 'bn'
                                ? 'মুছে ফেলা রেকর্ডটি সফলভাবে পুনরুদ্ধার করা হয়েছে!'
                                : 'Deleted record restored!'
                            );
                          }
                        }}
                        className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'পুনরুদ্ধার করুন' : 'Restore Record'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 4. REMINDERS (redirects cleanly into merged Alarms & Reminders screen on reminders sub-tab) */}
      {activeSubView === 'reminders' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <AlarmView
            initialSubTab="reminders"
            onSubTabChange={(sub) => onChangeAlarmSubTab?.(sub)}
            onOpenFactoryShift={() => onChangeSubView('factory')}
            onOpenCalculatorLaw={() => {
              onChangeCalculatorSubTab?.('law');
              onChangeSubView('calculator');
            }}
            highlightTarget={highlightTarget}
          />
        </Suspense>
      )}

      {/* 4B & 5. MERGED SUPPORT & NOTICE INBOX */}
      {(activeSubView === 'announcements' || activeSubView === 'support') && (
        <Suspense fallback={<div className="py-12 text-center text-sm font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <SupportFeedbackView
            lang={lang}
            todayISO={todayISO}
            userId={user?.uid || null}
            initialSubTab={activeSubView === 'announcements' ? 'notices' : 'support'}
            onSubTabChange={(tab) =>
              onChangeSubView(tab === 'notices' ? 'announcements' : 'support')
            }
            feedbackList={feedbackList}
            publishedAnnouncements={visibleAnnouncements}
            isAdminUser={isAdminUser}
            onSubmitFeedback={submitFeedback}
            onReplyFeedback={replyToFeedback}
            onResolveFeedback={resolveFeedback}
            onDeleteAccount={deleteAccountAndData}
            onSuccessToast={(msg) => setNotice(msg)}
          />
        </Suspense>
      )}

      {/* 10. MERGED ALARMS & REMINDERS SUBVIEW */}
      {activeSubView === 'alarm' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <AlarmView
            initialSubTab={alarmSubTab}
            onSubTabChange={(sub) => onChangeAlarmSubTab?.(sub)}
            onOpenFactoryShift={() => onChangeSubView('factory')}
            onOpenCalculatorLaw={() => {
              onChangeCalculatorSubTab?.('law');
              onChangeSubView('calculator');
            }}
            highlightTarget={highlightTarget}
          />
        </Suspense>
      )}

      {/* 11. CALCULATOR & LABOUR LAW SUBVIEW */}
      {activeSubView === 'calculator' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <CalculatorView
            initialSubTab={calculatorSubTab}
            onSubTabChange={(sub) => onChangeCalculatorSubTab?.(sub)}
            onOpenProfile={() => onChangeSubView('profile')}
            onOpenAttendance={() => onNavigateTab?.('attendance')}
            onOpenSupport={() => onChangeSubView('support')}
          />
        </Suspense>
      )}

      {/* 12. PERSONAL LOANS SUBVIEW */}
      {activeSubView === 'personal_loans' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <ExpensesView initialSubTab="loans" highlightTarget={highlightTarget} />
        </Suspense>
      )}

      {/* 13. SUBSCRIPTION & PLANS SUBVIEW */}
      {activeSubView === 'subscriptions' && (
        <Suspense fallback={<div className="py-12 text-center text-xs font-semibold text-slate-500">লোড হচ্ছে...</div>}>
          <UserSubscriptionView
            onBack={() => onChangeSubView('profile')}
            openRenewalTrigger={openRenewalTrigger}
          />
        </Suspense>
      )}
      </div>

      <ShareAppModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        lang={lang}
      />

      {isLogoutConfirmOpen && (
        <div
          data-testid="logout-confirm-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
        >
          <div className="w-full max-w-sm rounded-[24px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="space-y-1.5">
              <h3 className="text-[18px] font-bold text-[#064E3B] dark:text-white">
                {lang === 'bn' ? 'আপনি কি লগআউট করতে চান?' : 'Do you want to log out?'}
              </h3>
              <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার সংরক্ষিত সব তথ্য নিরাপদ থাকবে। পরে আবার লগইন করে দেখতে পারবেন।'
                  : 'All your saved data remains safe. You can sign back in anytime.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="logout-cancel-btn"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="min-h-[48px] px-4 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 font-bold text-[14px] cursor-pointer"
              >
                {lang === 'bn' ? 'না, থাকুন' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="logout-confirm-btn"
                onClick={() => {
                  setIsLogoutConfirmOpen(false);
                  logout();
                }}
                className="min-h-[48px] px-4 rounded-[14px] bg-red-600 hover:bg-red-700 text-white font-bold text-[14px] cursor-pointer"
              >
                {lang === 'bn' ? 'হ্যাঁ, লগআউট' : 'Log out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
