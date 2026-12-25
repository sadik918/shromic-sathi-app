import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Baby,
  Banknote,
  BellRing,
  BookOpen,
  Briefcase,
  Calculator as CalcIcon,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Delete,
  FileCheck2,
  FileX2,
  Gift,
  Globe,
  History,
  LogOut,
  Mic,
  MicOff,
  Moon,
  PauseCircle,
  PhoneCall,
  Printer,
  RotateCcw,
  Save,
  Scale,
  Search,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Sun,
  Timer,
  Trash2,
  TrendingUp,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { formatBDT, toBengaliDigits } from '../utils/calculations';
import {
  calculateExactServiceDuration,
  deleteUserCalculationRecord,
  executeGarmentBenefitCalculation,
  loadAdminCalculatorConfig,
  loadUserCalculationHistory,
  resolveStatutoryWageBasis,
  saveUserCalculationRecord,
  type BenefitCalculatorId,
  type CalculatorCatalogMeta,
  type SavedBenefitCalculationRecord,
} from '../utils/garmentBenefitsEngine';
import { loadAdminStore } from '../utils/adminLogic';
import {
  answerLabourLawQuestion,
  LABOUR_LAW_DISCLAIMER_BN,
  LABOUR_LAW_DISCLAIMER_EN,
  type LabourLawAnswerResult,
} from '../utils/labourLawHelper';
import {
  buildSavedUserPrefill,
  CALCULATOR_FILTER_CHIPS,
  createZeroCalculatorInputs,
  evaluateSalaryChecker,
  formatOneLineFormula,
  loadRecentCalculators,
  MAP_CALCULATOR_TO_CATEGORY,
  matchesCalculatorSearch,
  parseBilingualNumericInput,
  recordRecentCalculator,
  resolveRealHelplines,
  VERIFIED_LABOUR_LAW_TOPICS,
  type CalculatorFilterCategory,
} from '../utils/calculatorsLawV2';
import { printElementSafely } from '../utils/printHelper';
import { calculateRMGIncrement } from '../utils/featureHelpers';
import { FinalSettlementWizardModal } from './FinalSettlementWizardModal';

export type CalculatorsLawSubTab = 'calculators' | 'law';

export interface CalculatorViewProps {
  initialSubTab?: CalculatorsLawSubTab;
  onSubTabChange?: (sub: CalculatorsLawSubTab) => void;
  onOpenProfile?: () => void;
  onOpenAttendance?: () => void;
  onOpenSupport?: () => void;
}

const CLEAN_TITLES_BN: Partial<Record<BenefitCalculatorId, string>> = {
  final_settlement: 'চাকরি শেষে মোট পাওনা হিসাব',
  special_overtime: 'বিশেষ ও ডাবল ওভারটাইম হিসাব',
};

function getLocalizedTitle(calc: CalculatorCatalogMeta, lang: 'bn' | 'en'): string {
  if (lang === 'en') return calc.titleEn;
  return CLEAN_TITLES_BN[calc.id] || calc.titleBn;
}

function cleanDisplayText(text: string): string {
  return text.replace(/\s*\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Strictly 21 DISTINCT Lucide icons — zero icon duplicates across all 21 calculators.
 */
function renderDistinctCalculatorIcon(id: BenefitCalculatorId, className = 'w-5 h-5') {
  switch (id) {
    case 'overtime_calc':
      return <Clock className={className} />;
    case 'special_overtime':
      return <Moon className={className} />;
    case 'holiday_work':
      return <Sun className={className} />;
    case 'monthly_salary':
      return <Banknote className={className} />;
    case 'increment_calc':
      return <TrendingUp className={className} />;
    case 'daily_wage':
      return <CalendarDays className={className} />;
    case 'hourly_wage':
      return <Timer className={className} />;
    case 'absence_deduction':
      return <UserMinus className={className} />;
    case 'annual_leave':
      return <CalendarCheck2 className={className} />;
    case 'maternity_benefit':
      return <Baby className={className} />;
    case 'festival_holiday_wage':
      return <Sparkles className={className} />;
    case 'festival_bonus':
      return <Gift className={className} />;
    case 'service_benefit':
      return <Award className={className} />;
    case 'retrenchment_benefit':
      return <Briefcase className={className} />;
    case 'termination_benefit':
      return <FileX2 className={className} />;
    case 'death_compensation':
      return <ShieldAlert className={className} />;
    case 'final_settlement':
      return <CheckCircle2 className={className} />;
    case 'notice_pay':
      return <BellRing className={className} />;
    case 'layoff_compensation':
      return <PauseCircle className={className} />;
    case 'discharge_benefit':
      return <Stethoscope className={className} />;
    case 'resignation_benefit':
      return <LogOut className={className} />;
  }
}

function getIconTintClasses(id: BenefitCalculatorId): string {
  const cat = MAP_CALCULATOR_TO_CATEGORY[id];
  switch (cat) {
    case 'overtime':
      return 'bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 border-[#D1FAE5] dark:border-emerald-800/80';
    case 'leave':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70';
    case 'salary':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400 border-[#D1FAE5] dark:border-emerald-800/80';
    case 'other':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700';
  }
}

function useCountUpNumber(targetValue: number, durationMs = 600): number {
  const [displayValue, setDisplayValue] = useState(targetValue);
  const prevRef = useRef(targetValue);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = targetValue;
    if (targetValue <= 0 || Math.abs(targetValue - startVal) < 0.005) {
      setDisplayValue(targetValue);
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setDisplayValue(targetValue);
      return;
    }

    let rafId = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (targetValue - startVal) * eased;
      setDisplayValue(t >= 1 ? targetValue : current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [targetValue, durationMs]);

  return displayValue;
}

interface BilingualNumericInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  lang: 'bn' | 'en';
  placeholder?: string;
  className?: string;
  dataTestId?: string;
  id?: string;
  max?: number;
}

const BilingualNumericInput: React.FC<BilingualNumericInputProps> = ({
  value,
  onChangeValue,
  lang,
  placeholder,
  className = '',
  dataTestId,
  id,
  max,
}) => {
  const [draft, setDraft] = useState<string>(() =>
    value > 0 ? (lang === 'bn' ? toBengaliDigits(value) : String(value)) : ''
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value > 0 ? (lang === 'bn' ? toBengaliDigits(value) : String(value)) : '');
    }
  }, [value, lang, focused]);

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      data-testid={dataTestId}
      value={draft}
      placeholder={placeholder || (lang === 'bn' ? '০' : '0')}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseBilingualNumericInput(draft);
        const clamped = max !== undefined ? Math.min(max, parsed) : parsed;
        if (clamped !== parsed) onChangeValue(clamped);
        setDraft(clamped > 0 ? (lang === 'bn' ? toBengaliDigits(clamped) : String(clamped)) : '');
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseBilingualNumericInput(raw);
        const clamped = max !== undefined ? Math.min(max, parsed) : parsed;
        onChangeValue(clamped);
      }}
      className={className}
    />
  );
};

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function resolveSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  initialSubTab = 'calculators',
  onSubTabChange,
  onOpenProfile,
  onOpenAttendance,
  onOpenSupport,
}) => {
  const {
    user,
    profile,
    attendance,
    overtime,
    salaryRecords,
    payments,
    contacts,
    todayISO,
    selectedMonth,
    lang,
  } = useData();

  const effectiveUserId = user?.uid || profile.userId || 'demo_worker';

  const [subTab, setSubTab] = useState<CalculatorsLawSubTab>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleChangeSubTab = (next: CalculatorsLawSubTab) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  // Admin catalog config
  const [adminCalcConfig, setAdminCalcConfig] = useState(() => loadAdminCalculatorConfig());
  useEffect(() => {
    setAdminCalcConfig(loadAdminCalculatorConfig());
  }, []);

  const activeRuleVersion = useMemo(() => {
    return (
      adminCalcConfig.ruleVersions.find((r) => r.versionId === adminCalcConfig.activeRuleVersionId) ||
      adminCalcConfig.ruleVersions[0]
    );
  }, [adminCalcConfig]);

  const enabledCatalog = useMemo(() => {
    return adminCalcConfig.catalog.filter((c) => c.enabled);
  }, [adminCalcConfig.catalog]);

  const validCalcIds = useMemo(() => new Set<string>(enabledCatalog.map((c) => c.id)), [enabledCatalog]);

  // Directory filters & recent tracking
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CalculatorFilterCategory>('all');
  const [recentIds, setRecentIds] = useState<BenefitCalculatorId[]>(() =>
    loadRecentCalculators(effectiveUserId, validCalcIds)
  );
  useEffect(() => {
    setRecentIds(loadRecentCalculators(effectiveUserId, validCalcIds));
  }, [effectiveUserId, validCalcIds]);

  // Active Calculator Detail View — ALWAYS starts at ALL ZERO
  const [activeCalculatorId, setActiveCalculatorId] = useState<BenefitCalculatorId | null>(null);
  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>(() =>
    createZeroCalculatorInputs()
  );
  const [hasInteractedWithCalc, setHasInteractedWithCalc] = useState(false);

  // Modals / Drawers for Standard Keypad, Saved History, Final Settlement Wizard
  const [showSettlementWizard, setShowSettlementWizard] = useState(false);
  const [showKeypadModal, setShowKeypadModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Saved calculation history
  const [savedHistory, setSavedHistory] = useState<SavedBenefitCalculationRecord[]>(() =>
    loadUserCalculationHistory(effectiveUserId)
  );
  useEffect(() => {
    setSavedHistory(loadUserCalculationHistory(effectiveUserId));
  }, [effectiveUserId]);

  const [toastNotice, setToastNotice] = useState('');
  const [prefillWarning, setPrefillWarning] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // "আমার বেতন ঠিক আছে?" (One-Tap Salary Checker)
  const [receivedSalaryInput, setReceivedSalaryInput] = useState(0);
  const [hasTypedCheckerReceived, setHasTypedCheckerReceived] = useState(false);

  const salaryCheckerEval = useMemo(() => {
    return evaluateSalaryChecker({
      selectedMonth,
      profile,
      salaryRecords,
      attendance,
      overtime,
      payments,
      receivedAmountInput: receivedSalaryInput,
      hasTypedReceived: hasTypedCheckerReceived,
    });
  }, [
    selectedMonth,
    profile,
    salaryRecords,
    attendance,
    overtime,
    payments,
    receivedSalaryInput,
    hasTypedCheckerReceived,
  ]);

  // Standard Keypad state
  const [useBengaliDigitsKeypad, setUseBengaliDigitsKeypad] = useState(true);
  const [displayValue, setDisplayValue] = useState('0');
  const [formula, setFormula] = useState('');
  const [keypadHistory, setKeypadHistory] = useState<Array<{ expr: string; result: string }>>([]);
  const [copiedKeypad, setCopiedKeypad] = useState(false);

  // Labour Law Q&A state
  const [lawQuery, setLawQuery] = useState('');
  const [lawResult, setLawResult] = useState<LabourLawAnswerResult | null>(null);
  const [openTopicId, setOpenTopicId] = useState<string | null>('overtime_108');
  const [speechSupported] = useState(() => Boolean(resolveSpeechRecognitionCtor()));
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup
      }
    };
  }, []);

  // Real saved / admin-set helpline numbers ONLY (never placeholder numbers)
  const realHelplines = useMemo(() => {
    let adminPhone = '';
    try {
      adminPhone = loadAdminStore()?.config?.supportPhone || '';
    } catch {
      adminPhone = '';
    }
    return resolveRealHelplines({
      profile,
      contacts,
      adminSupportPhone: adminPhone,
    });
  }, [profile, contacts]);

  const showToast = (msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => setToastNotice(''), 3200);
  };

  const openCalculatorZeroStart = (id: BenefitCalculatorId) => {
    setInputs(createZeroCalculatorInputs());
    setHasInteractedWithCalc(false);
    setPrefillWarning('');
    setActiveCalculatorId(id);
    const updatedRecent = recordRecentCalculator(effectiveUserId, id, validCalcIds);
    setRecentIds(updatedRecent);
  };

  const updateInput = (key: string, value: string | number | boolean) => {
    setHasInteractedWithCalc(true);
    setPrefillWarning('');
    setInputs((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleResetToZero = () => {
    setInputs(createZeroCalculatorInputs());
    setHasInteractedWithCalc(false);
    setPrefillWarning('');
    showToast(lang === 'bn' ? 'সব ঘর শূন্য (০) করা হয়েছে।' : 'All fields reset to 0.');
  };

  const handleFillSavedUserInfo = () => {
    const res = buildSavedUserPrefill({
      profile,
      todayISO,
      selectedMonth,
      attendance,
      overtime,
    });
    if (!res.ok || !res.inputs) {
      setPrefillWarning(lang === 'bn' ? res.missingReasonBn || '' : res.missingReasonEn || '');
      return;
    }
    setPrefillWarning('');
    setHasInteractedWithCalc(true);
    setInputs(res.inputs);
    showToast(lang === 'bn' ? 'আপনার সংরক্ষিত তথ্য বসানো হয়েছে।' : 'Filled from your saved profile.');
  };

  const filteredCalculators = useMemo(() => {
    return enabledCatalog.filter((item) => {
      if (selectedCategory !== 'all' && MAP_CALCULATOR_TO_CATEGORY[item.id] !== selectedCategory) {
        return false;
      }
      return matchesCalculatorSearch(item, searchQuery);
    });
  }, [enabledCatalog, searchQuery, selectedCategory]);

  const recentCatalogItems = useMemo(() => {
    return recentIds
      .map((id) => enabledCatalog.find((c) => c.id === id))
      .filter((c): c is CalculatorCatalogMeta => Boolean(c));
  }, [recentIds, enabledCatalog]);

  const activeCalculatorMeta = useMemo(() => {
    if (!activeCalculatorId) return undefined;
    return (
      adminCalcConfig.catalog.find((c) => c.id === activeCalculatorId) ||
      enabledCatalog.find((c) => c.id === activeCalculatorId)
    );
  }, [activeCalculatorId, adminCalcConfig.catalog, enabledCatalog]);

  const calculationOutput = useMemo(() => {
    if (!activeCalculatorId) return null;
    return executeGarmentBenefitCalculation(activeCalculatorId, inputs, activeRuleVersion);
  }, [activeCalculatorId, inputs, activeRuleVersion]);

  const displayTotalBDT = calculationOutput?.isComplete
    ? calculationOutput.totalEstimatedPayableBDT
    : 0;
  const animatedTotalBDT = useCountUpNumber(displayTotalBDT, 600);

  const liveWagePreview = useMemo(() => {
    return resolveStatutoryWageBasis({
      basicSalary: Number(inputs.basicSalary) || 0,
      houseRentAllowance: Number(inputs.houseRentAllowance) || 0,
      medicalAllowance: Number(inputs.medicalAllowance) || 0,
      transportAllowance: Number(inputs.transportAllowance) || 0,
      foodAllowance: Number(inputs.foodAllowance) || 0,
    });
  }, [
    inputs.basicSalary,
    inputs.houseRentAllowance,
    inputs.medicalAllowance,
    inputs.transportAllowance,
    inputs.foodAllowance,
  ]);

  const liveDurationPreview = useMemo(() => {
    const endIso =
      activeCalculatorId === 'maternity_benefit'
        ? String(inputs.expectedDeliveryDate || inputs.calculationDate || '')
        : String(inputs.calculationDate || '');
    return calculateExactServiceDuration(String(inputs.joiningDate || ''), endIso);
  }, [activeCalculatorId, inputs.joiningDate, inputs.calculationDate, inputs.expectedDeliveryDate]);

  const isZeroStateFresh = useMemo(() => {
    return (
      !hasInteractedWithCalc &&
      (Number(inputs.basicSalary) || 0) === 0 &&
      (Number(inputs.overtimeHours) || 0) === 0 &&
      !String(inputs.joiningDate || '').trim()
    );
  }, [hasInteractedWithCalc, inputs.basicSalary, inputs.overtimeHours, inputs.joiningDate]);

  const handleSaveCalculation = () => {
    if (!activeCalculatorId || !calculationOutput || !calculationOutput.isComplete) {
      showToast(
        lang === 'bn'
          ? 'সংরক্ষণের আগে প্রয়োজনীয় বেতন বা তথ্য বসান।'
          : 'Please enter valid numbers before saving.'
      );
      return;
    }
    const record: SavedBenefitCalculationRecord = {
      id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: effectiveUserId,
      calculatorId: activeCalculatorId,
      calculatorTitleBn: calculationOutput.calculatorTitleBn,
      calculationDate: calculationOutput.calculationDate || todayISO,
      createdAtISO: new Date().toISOString(),
      inputs: { ...inputs },
      output: calculationOutput,
    };
    const next = saveUserCalculationRecord(effectiveUserId, record);
    setSavedHistory(next);
    showToast(lang === 'bn' ? 'হিসাবটি সংরক্ষিত হয়েছে।' : 'Calculation saved.');
  };

  const handleReopenSavedRecord = (rec: SavedBenefitCalculationRecord) => {
    setInputs({ ...rec.inputs });
    setHasInteractedWithCalc(true);
    setActiveCalculatorId(rec.calculatorId);
    setShowHistoryModal(false);
    handleChangeSubTab('calculators');
  };

  const handleDeleteSavedRecord = (recordId: string) => {
    const next = deleteUserCalculationRecord(effectiveUserId, recordId);
    setSavedHistory(next);
    showToast(lang === 'bn' ? 'সংরক্ষিত হিসাব মুছে ফেলা হয়েছে।' : 'Saved calculation deleted.');
  };

  const handleShareOrCopySummary = async () => {
    if (!calculationOutput) return;
    const lines = [
      `${lang === 'bn' ? 'শ্রমিক সাথী' : 'Shromik Sathi'} — ${
        lang === 'bn' ? calculationOutput.calculatorTitleBn : calculationOutput.calculatorTitleEn
      }`,
      `${lang === 'bn' ? 'মোট প্রাপ্য' : 'Total Estimated'}: ${formatBDT(calculationOutput.totalEstimatedPayableBDT, lang)}`,
      `${lang === 'bn' ? 'আইন' : 'Rule'}: ${calculationOutput.legalInfo.sectionBn}`,
      lang === 'bn' ? LABOUR_LAW_DISCLAIMER_BN : LABOUR_LAW_DISCLAIMER_EN,
    ].filter(Boolean);

    const text = lines.join('\n');
    try {
      if (navigator.share) {
        await navigator.share({
          title: calculationOutput.calculatorTitleBn,
          text,
        });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2400);
      showToast(lang === 'bn' ? 'হিসাব কপি করা হয়েছে।' : 'Copied to clipboard.');
    } catch {
      showToast(lang === 'bn' ? 'কপি করা সম্ভব হয়নি।' : 'Could not copy.');
    }
  };

  const handlePrintResult = () => {
    printElementSafely({
      elementId: 'printable-calculator-result',
      title: calculationOutput?.calculatorTitleBn || 'শ্রমিক সাথী ক্যালকুলেটর',
    });
  };

  // Standard Keypad handlers
  const renderDisplay = (val: string) => (useBengaliDigitsKeypad ? toBengaliDigits(val) : val);
  const handleDigit = (digit: string) => {
    setDisplayValue((prev) => {
      if (prev === '0' || prev === 'Error') return digit;
      if (prev.length >= 14) return prev;
      return prev + digit;
    });
  };
  const handleDecimal = () => {
    setDisplayValue((prev) => (prev.includes('.') ? prev : prev + '.'));
  };
  const handleOperator = (op: string) => {
    if (displayValue === 'Error') return;
    setFormula(`${displayValue} ${op} `);
    setDisplayValue('0');
  };
  const handleClear = () => {
    setDisplayValue('0');
    setFormula('');
  };
  const handleBackspace = () => {
    setDisplayValue((prev) => (prev === 'Error' || prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };
  const handlePercentage = () => {
    const num = parseFloat(displayValue);
    if (Number.isNaN(num)) return;
    setDisplayValue(String(num / 100));
  };
  const handleToggleSign = () => {
    const num = parseFloat(displayValue);
    if (Number.isNaN(num) || num === 0) return;
    setDisplayValue(String(-num));
  };
  const handleEquals = () => {
    if (!formula) return;
    const parts = formula.trim().split(' ');
    if (parts.length < 2) return;
    const op1 = parseFloat(parts[0]);
    const op = parts[1];
    const op2 = parseFloat(displayValue);
    if (Number.isNaN(op1) || Number.isNaN(op2)) return;

    let res = 0;
    switch (op) {
      case '+':
        res = op1 + op2;
        break;
      case '-':
        res = op1 - op2;
        break;
      case '×':
      case '*':
        res = op1 * op2;
        break;
      case '÷':
      case '/':
        if (op2 === 0) {
          setDisplayValue('Error');
          setFormula('');
          return;
        }
        res = op1 / op2;
        break;
      default:
        return;
    }
    const resStr = String(Math.round(res * 10000) / 10000);
    const fullExpr = `${parts[0]} ${op} ${displayValue}`;
    setKeypadHistory((prev) => [{ expr: fullExpr, result: resStr }, ...prev.slice(0, 9)]);
    setFormula('');
    setDisplayValue(resStr);
  };

  // Labour Law Q&A submit (Strictly grounded local knowledge + exact user numbers, zero hallucination)
  const submitLawQuestion = (rawText?: string) => {
    const q = (rawText ?? lawQuery).trim();
    if (!q) return;
    if (rawText !== undefined) {
      setLawQuery(rawText);
    }
    const result = answerLabourLawQuestion(q, profile, lang);
    setLawResult(result);
  };

  const handleToggleVoiceLawInput = () => {
    const Ctor = resolveSpeechRecognitionCtor();
    if (!Ctor) return;
    if (isListeningVoice) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListeningVoice(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
      if (spoken) {
        setLawQuery(spoken);
        const result = answerLabourLawQuestion(spoken, profile, lang);
        setLawResult(result);
      }
      setIsListeningVoice(false);
    };
    rec.onerror = () => setIsListeningVoice(false);
    rec.onend = () => setIsListeningVoice(false);
    recognitionRef.current = rec;
    setIsListeningVoice(true);
    rec.start();
  };

  const needsServiceDates =
    activeCalculatorId &&
    [
      'annual_leave',
      'maternity_benefit',
      'service_benefit',
      'retrenchment_benefit',
      'termination_benefit',
      'death_compensation',
      'final_settlement',
      'festival_bonus',
      'layoff_compensation',
      'discharge_benefit',
      'resignation_benefit',
    ].includes(activeCalculatorId);

  const labelClass =
    'block text-xs sm:text-sm font-bold text-[#374151] dark:text-slate-300 mb-1.5 leading-snug';
  const inputClass =
    'w-full min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-base font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#059669] focus:bg-white dark:focus:bg-slate-900 transition-colors tabular-nums';

  const lawSuggestions =
    lang === 'bn'
      ? [
          'basic 8000 + 10 hours',
          'মূল বেতন ৬৭০০, ৪০ ঘণ্টা ওভারটাইম',
          'মাতৃত্বকালীন ছুটি কত দিন?',
          'বেতন কবে পাব?',
        ]
      : [
          'basic 8000 + 10 hours',
          'Basic 6700 and 40 hours OT',
          'Maternity leave days?',
          'Wage payment deadline?',
        ];

  return (
    <div
      data-testid="garment-benefits-calculator-module"
      className="w-full space-y-[14px]"
    >
      {/* Top Emerald Gradient Hero + 2 Sub-Tab Switch ([ক্যালকুলেটর] [শ্রম আইন]) */}
      <section
        data-testid="calculators-law-hero"
        className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#064E3B] to-[#059669] text-white p-[18px] shadow-[0_12px_32px_-12px_rgba(6,78,59,0.45)] no-print"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-emerald-300/20 blur-2xl"
        />
        <div className="relative z-10 flex flex-col gap-[14px]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                {subTab === 'calculators' ? (
                  <CalcIcon className="w-5 h-5 text-white" />
                ) : (
                  <Scale className="w-5 h-5 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <h1
                  data-testid="calculator-home-title"
                  className="text-lg sm:text-xl font-extrabold tracking-tight text-white leading-tight"
                >
                  {lang === 'bn' ? 'ক্যালকুলেটর ও শ্রম আইন' : 'Calculators & Labour Law'}
                </h1>
                <p className="text-xs sm:text-sm text-emerald-100/95 font-medium mt-0.5">
                  {lang === 'bn'
                    ? 'সঠিক পয়সা পর্যন্ত হিসাব ও বাংলাদেশ শ্রম আইন সহায়তা'
                    : 'Exact paisa calculations & Bangladesh Labour Act guide'}
                </p>
              </div>
            </div>

            {subTab === 'calculators' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="open-standard-keypad-btn"
                  onClick={() => setShowKeypadModal(true)}
                  aria-label={lang === 'bn' ? 'সাধারণ ক্যালকুলেটর' : 'Standard Keypad'}
                  title={lang === 'bn' ? 'সাধারণ ক্যালকুলেটর' : 'Standard Keypad'}
                  className="min-h-[44px] px-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <CalcIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">
                    {lang === 'bn' ? 'সাধারণ হিসাব' : 'Keypad'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="open-saved-calc-history-btn"
                  onClick={() => setShowHistoryModal(true)}
                  aria-label={lang === 'bn' ? 'সংরক্ষিত হিসাব' : 'Saved Calculations'}
                  title={lang === 'bn' ? 'সংরক্ষিত হিসাব' : 'Saved Calculations'}
                  className="min-h-[44px] px-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <History className="w-4 h-4 shrink-0" />
                  <span className="tabular-nums">
                    {lang === 'bn' ? toBengaliDigits(savedHistory.length) : savedHistory.length}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Two Sub-Tabs: [ক্যালকুলেটর] [শ্রম আইন] */}
          <div
            role="tablist"
            aria-label={lang === 'bn' ? 'ক্যালকুলেটর ও শ্রম আইন' : 'Calculators and Labour Law'}
            className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-black/20 border border-white/15"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'calculators'}
              data-testid="subtab-calculators"
              onClick={() => handleChangeSubTab('calculators')}
              className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                subTab === 'calculators'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <CalcIcon className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'ক্যালকুলেটর' : 'Calculators'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'law'}
              data-testid="subtab-law"
              onClick={() => handleChangeSubTab('law')}
              className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                subTab === 'law'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'শ্রম আইন' : 'Labour Law'}</span>
            </button>
          </div>
        </div>
      </section>

      {toastNotice && (
        <div
          role="status"
          data-testid="calculator-toast-notice"
          className="px-4 py-3 rounded-[24px] bg-emerald-50 dark:bg-emerald-950/70 border border-[#D1FAE5] dark:border-emerald-800 text-sm font-bold text-[#064E3B] dark:text-emerald-200 flex items-center gap-2 no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 1: ক্যালকুলেটর (CALCULATORS) */}
      {/* =================================================================== */}
      {subTab === 'calculators' && !activeCalculatorId && (
        <div data-testid="calculator-directory-home" className="space-y-[14px]">
          {/* 1-Tap Salary Checker ("আমার বেতন ঠিক আছে?") */}
          <section
            data-testid="salary-checker-card"
            className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-[14px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                  <span>
                    {lang === 'bn' ? 'আমার বেতন ঠিক আছে?' : 'Is My Salary Right?'}
                  </span>
                </h2>
                <p className="text-sm text-[#374151] dark:text-slate-300">
                  {lang === 'bn'
                    ? 'আপনার সংরক্ষিত হাজিরা ও ওভারটাইম অনুযায়ী হাতে পাওয়া বেতন মিলিয়ে দেখুন'
                    : 'Compare cash received against your saved attendance & overtime'}
                </p>
              </div>
            </div>

            {salaryCheckerEval.status === 'missing_data' ? (
              <div
                data-testid="salary-checker-missing-data"
                className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="space-y-1.5 text-sm text-amber-950 dark:text-amber-100">
                    <p className="font-extrabold">
                      {lang === 'bn'
                        ? 'সঠিক যাচাইয়ের জন্য সংরক্ষিত তথ্য প্রয়োজন:'
                        : 'Saved info needed before checking:'}
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-[#374151] dark:text-amber-200">
                      {salaryCheckerEval.missingItems.map((m) => (
                        <li key={m.key}>{lang === 'bn' ? m.labelBn : m.labelEn}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {salaryCheckerEval.missingItems.some((m) => m.key === 'wage') && onOpenProfile && (
                    <button
                      type="button"
                      data-testid="checker-goto-profile-btn"
                      onClick={onOpenProfile}
                      className="min-h-[44px] px-4 rounded-2xl bg-[#064E3B] hover:bg-[#059669] text-white text-sm font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'প্রোফাইলে বেতন সেট করুন' : 'Set Salary in Profile'}
                    </button>
                  )}
                  {salaryCheckerEval.missingItems.some((m) => m.key === 'activity') && onOpenAttendance && (
                    <button
                      type="button"
                      data-testid="checker-goto-attendance-btn"
                      onClick={onOpenAttendance}
                      className="min-h-[44px] px-4 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 text-sm font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'হাজিরা ও ওটি লিখুন' : 'Add Attendance / OT'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label htmlFor="salary-checker-received-input" className={labelClass}>
                      {lang === 'bn' ? 'হাতে পাওয়া বেতন (৳)' : 'Salary Received in Hand (৳)'}
                    </label>
                    <BilingualNumericInput
                      id="salary-checker-received-input"
                      dataTestId="salary-checker-received-input"
                      value={receivedSalaryInput}
                      onChangeValue={(v) => {
                        setHasTypedCheckerReceived(true);
                        setReceivedSalaryInput(v);
                      }}
                      lang={lang}
                      placeholder={lang === 'bn' ? 'যেমন: ১২,৫০০' : 'e.g. 12500'}
                      className={inputClass}
                    />
                  </div>

                  <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 px-4 py-2.5 flex items-center justify-between gap-2 min-h-[48px]">
                    <span className="text-sm font-semibold text-[#374151] dark:text-slate-300">
                      {lang === 'bn' ? 'অ্যাপের হিসাব অনুযায়ী প্রাপ্য' : 'Expected Net Payable'}
                    </span>
                    <span
                      data-testid="salary-checker-expected-net"
                      className="text-base font-black text-[#064E3B] dark:text-emerald-300 tabular-nums"
                    >
                      {formatBDT(salaryCheckerEval.expectedNetPayable, lang)}
                    </span>
                  </div>
                </div>

                {salaryCheckerEval.loggedReceivedInApp > 0 && (
                  <button
                    type="button"
                    data-testid="checker-fill-logged-payment-btn"
                    onClick={() => {
                      setHasTypedCheckerReceived(true);
                      setReceivedSalaryInput(salaryCheckerEval.loggedReceivedInApp);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-50 hover:bg-[#D1FAE5] dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800 text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 cursor-pointer"
                  >
                    {lang === 'bn'
                      ? `লগ করা পেমেন্ট বসাও (${formatBDT(salaryCheckerEval.loggedReceivedInApp, 'bn')})`
                      : `Use logged payment (${formatBDT(salaryCheckerEval.loggedReceivedInApp, 'en')})`}
                  </button>
                )}

                {salaryCheckerEval.status !== 'awaiting_input' && (
                  <div
                    data-testid="salary-checker-verdict"
                    className={`rounded-2xl p-4 border text-sm font-bold space-y-1 ${
                      salaryCheckerEval.status === 'match'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#D1FAE5] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200'
                        : salaryCheckerEval.status === 'underpaid'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                        : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-950 dark:text-sky-100'
                    }`}
                  >
                    {salaryCheckerEval.status === 'match' && (
                      <p>
                        {lang === 'bn'
                          ? `একদম ঠিক আছে! আপনার হাতে পাওয়া বেতন (${formatBDT(salaryCheckerEval.receivedEntered, 'bn')}) প্রাপ্য হিসাবের সাথে পুরোপুরি মিলেছে।`
                          : `Exact match! Your received amount (${formatBDT(salaryCheckerEval.receivedEntered, 'en')}) matches expected pay.`}
                      </p>
                    )}
                    {salaryCheckerEval.status === 'underpaid' && (
                      <p>
                        {lang === 'bn'
                          ? `সতর্কতা: আপনি ${formatBDT(salaryCheckerEval.absDifferenceBDT, 'bn')} কম পেয়েছেন। বেতন শিট, ওভারটাইম ঘণ্টা ও অনুপস্থিতি কর্তন যাচাই করুন।`
                          : `Notice: You received ${formatBDT(salaryCheckerEval.absDifferenceBDT, 'en')} less than expected. Check OT hours and deductions.`}
                      </p>
                    )}
                    {salaryCheckerEval.status === 'overpaid' && (
                      <p>
                        {lang === 'bn'
                          ? `প্রাপ্য হিসাবের চেয়ে ${formatBDT(salaryCheckerEval.absDifferenceBDT, 'bn')} বেশি পেয়েছেন (বোনাস বা পূর্বের বকেয়া হতে পারে)।`
                          : `You received ${formatBDT(salaryCheckerEval.absDifferenceBDT, 'en')} more than expected (may include bonus or arrears).`}
                      </p>
                    )}
                    <p className="text-xs font-medium text-[#374151] dark:text-slate-300">
                      {lang === 'bn' ? LABOUR_LAW_DISCLAIMER_BN : LABOUR_LAW_DISCLAIMER_EN}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Recently Used Row (ONLY shown when user has actually clicked calculators) */}
          {recentCatalogItems.length > 0 && !searchQuery.trim() && (
            <section
              data-testid="recent-calculators-row"
              className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3"
            >
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                <span>{lang === 'bn' ? 'সম্প্রতি ব্যবহৃত' : 'Recently Used'}</span>
              </h2>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {recentCatalogItems.map((calc) => (
                  <button
                    key={`recent-${calc.id}`}
                    type="button"
                    data-testid={`recent-calc-${calc.id}`}
                    onClick={() => openCalculatorZeroStart(calc.id)}
                    className="min-h-[48px] px-3.5 py-2 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] inline-flex items-center gap-2.5 shrink-0 transition-transform active:scale-[0.98] cursor-pointer"
                  >
                    <span
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${getIconTintClasses(calc.id)}`}
                    >
                      {renderDistinctCalculatorIcon(calc.id, 'w-4 h-4')}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {getLocalizedTitle(calc, lang)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Search & Category Filter Chips */}
          <section className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="calculator-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'ক্যালকুলেটর খুঁজুন (যেমন: ওভারটাইম, ছুটি, বোনাস, overtime)...'
                    : 'Search calculators (e.g. overtime, maternity, bonus)...'
                }
                className="w-full min-h-[48px] pl-10 pr-10 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#059669]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                  onClick={() => setSearchQuery('')}
                  className="w-9 h-9 rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {CALCULATOR_FILTER_CHIPS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`calc-filter-${cat.id}`}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[44px] px-4 py-1.5 rounded-2xl text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                      : 'bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-300 hover:border-[#059669]'
                  }`}
                >
                  {lang === 'bn' ? cat.labelBn : cat.labelEn}
                </button>
              ))}
            </div>
          </section>

          {/* Featured Final Settlement Guided Wizard Card */}
          {(selectedCategory === 'all' || selectedCategory === 'other') && !searchQuery.trim() && (
            <button
              type="button"
              data-testid="featured-final-settlement-card"
              onClick={() => setShowSettlementWizard(true)}
              className="w-full text-left rounded-[24px] p-[18px] bg-gradient-to-r from-[#064E3B]/5 via-[#D1FAE5]/45 to-white dark:from-emerald-950/60 dark:to-slate-900 border border-[#D1FAE5] dark:border-emerald-800 hover:border-[#059669] shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] flex items-center justify-between gap-3 transition-transform active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#059669] text-white flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug sm:whitespace-normal">
                    {lang === 'bn' ? 'চাকরি শেষের চূড়ান্ত হিসাব উইজার্ড' : 'Final Settlement Wizard'}
                  </p>
                  <p className="text-sm text-[#374151] dark:text-slate-300 leading-snug sm:whitespace-normal">
                    {lang === 'bn'
                      ? 'ধাপে ধাপে পদত্যাগ বা চাকরি অবসানের সব পাওনা হিসাব করুন'
                      : 'Step-by-step exit dues estimator'}
                  </p>
                </div>
              </div>
              <span className="min-h-[44px] px-3.5 rounded-2xl bg-[#064E3B] text-white text-sm font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>{lang === 'bn' ? 'শুরু' : 'Start'}</span>
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          )}

          {/* 21 Calculators Grid: 2-Column Mobile, 3-4 Columns Desktop, Distinct Icons */}
          {filteredCalculators.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-[24px] p-8 border border-[#D1FAE5] dark:border-slate-800 text-center space-y-2">
              <Search className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-[#374151] dark:text-slate-300">
                {lang === 'bn'
                  ? 'এই নামে কোনো ক্যালকুলেটর পাওয়া যায়নি।'
                  : 'No matching calculator found.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="min-h-[44px] px-4 rounded-2xl bg-[#064E3B] text-white text-sm font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সব ক্যালকুলেটর দেখুন' : 'Show All Calculators'}
              </button>
            </div>
          ) : (
            <div
              data-testid="calculators-grid"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-[14px]"
            >
              {filteredCalculators.map((calc) => (
                <button
                  key={calc.id}
                  type="button"
                  data-testid={`calc-card-${calc.id}`}
                  onClick={() => openCalculatorZeroStart(calc.id)}
                  className="text-left bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 hover:border-[#059669] dark:hover:border-emerald-600 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] flex flex-col justify-between gap-3 transition-all active:scale-[0.98] cursor-pointer min-h-[144px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      data-testid={`calc-icon-${calc.id}`}
                      className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${getIconTintClasses(calc.id)}`}
                    >
                      {renderDistinctCalculatorIcon(calc.id, 'w-5 h-5')}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2 sm:line-clamp-none break-words">
                      {getLocalizedTitle(calc, lang)}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#374151] dark:text-slate-300 line-clamp-2 sm:line-clamp-none leading-snug">
                      {lang === 'bn' ? calc.shortDescBn : calc.shortDescEn}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* ACTIVE CALCULATOR WORKSPACE (ALL ZERO START + EXPLICIT FILL MY INFO) */}
      {/* =================================================================== */}
      {subTab === 'calculators' && activeCalculatorId && activeCalculatorMeta && (
        <div
          data-testid={`active-calculator-${activeCalculatorId}`}
          className="space-y-[14px]"
        >
          {/* Back & Quick Actions Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                data-testid="back-to-calculator-list-btn"
                onClick={() => setActiveCalculatorId(null)}
                className="min-h-[48px] px-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 shrink-0 transition-transform active:scale-[0.98] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'সব ক্যালকুলেটর' : 'All'}</span>
              </button>

              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${getIconTintClasses(activeCalculatorId)}`}
                >
                  {renderDistinctCalculatorIcon(activeCalculatorId, 'w-5 h-5')}
                </span>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                    {getLocalizedTitle(activeCalculatorMeta, lang)}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#374151] dark:text-slate-300 leading-snug break-words">
                    {activeCalculatorMeta.legalSectionBn}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="fill-my-info-btn"
                onClick={handleFillSavedUserInfo}
                className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-transform active:scale-[0.98] cursor-pointer"
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'আমার তথ্য বসান' : 'Fill My Info'}</span>
              </button>

              <button
                type="button"
                data-testid="reset-calculator-zero-btn"
                onClick={handleResetToZero}
                className="min-h-[48px] px-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-200 text-sm font-bold inline-flex items-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'শূন্য (০)' : 'Reset (0)'}</span>
              </button>
            </div>
          </div>

          {prefillWarning && (
            <div
              role="alert"
              data-testid="fill-my-info-warning"
              className="rounded-[24px] bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-[18px] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                <p className="text-sm font-bold text-amber-950 dark:text-amber-100">
                  {prefillWarning}
                </p>
              </div>
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#064E3B] text-white text-sm font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'প্রোফাইল খুলুন' : 'Open Profile'}
                </button>
              )}
            </div>
          )}

          {/* Result Hero Banner (Always at top so workers see immediate paisa feedback) */}
          <section
            id="printable-calculator-result"
            data-testid="calculation-results-card"
            className="rounded-[24px] bg-gradient-to-br from-[#064E3B] to-[#059669] text-white p-[18px] shadow-[0_12px_32px_-12px_rgba(6,78,59,0.45)] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-semibold text-emerald-100">
                  {lang === 'bn' ? 'মোট প্রাক্কলিত হিসাব' : 'Total Estimated Amount'}
                </p>
                <p
                  data-testid="result-total-payable-bdt"
                  className="text-3xl sm:text-4xl font-black text-white tracking-tight tabular-nums mt-0.5"
                >
                  {formatBDT(animatedTotalBDT, lang)}
                </p>
              </div>

              {calculationOutput && calculationOutput.isComplete && (
                <span className="self-start sm:self-center px-3.5 py-1.5 rounded-2xl bg-white/15 border border-white/25 text-xs sm:text-sm font-bold text-white">
                  {cleanDisplayText(calculationOutput.eligibilityStatusBn)}
                </span>
              )}
            </div>

            {calculationOutput && calculationOutput.isComplete && (
              <p
                data-testid="calculator-one-line-formula"
                className="text-sm font-bold text-emerald-50 bg-black/20 rounded-2xl px-3.5 py-2.5 tabular-nums"
              >
                {formatOneLineFormula(activeCalculatorId, inputs, calculationOutput, lang)}
              </p>
            )}

            <p
              data-testid="calculation-legal-disclaimer"
              className="text-xs sm:text-sm text-emerald-100/90 font-medium"
            >
              {lang === 'bn' ? LABOUR_LAW_DISCLAIMER_BN : LABOUR_LAW_DISCLAIMER_EN}
            </p>
          </section>

          {/* Inputs Form Card */}
          <section className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-5 no-print">
            {/* Step 1: Salary & Allowances */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn' ? '১. বেতন ও ভাতা (৳)' : '1. Salary & Allowances (৳)'}
                </h3>
                <span className="px-3 py-1 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums">
                  {lang === 'bn' ? 'মোট বেতন: ' : 'Gross: '}
                  {formatBDT(liveWagePreview.grossSalary, lang)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="calc-input-basic" className={labelClass}>
                    {lang === 'bn' ? 'মূল বেতন (Basic)' : 'Basic Salary'}
                  </label>
                  <BilingualNumericInput
                    id="calc-input-basic"
                    dataTestId="calc-input-basic-salary"
                    value={Number(inputs.basicSalary) || 0}
                    onChangeValue={(v) => updateInput('basicSalary', v)}
                    lang={lang}
                    className={`${inputClass} border-[#059669]`}
                  />
                </div>
                <div>
                  <label htmlFor="calc-input-house" className={labelClass}>
                    {lang === 'bn' ? 'বাড়ি ভাড়া' : 'House Rent'}
                  </label>
                  <BilingualNumericInput
                    id="calc-input-house"
                    dataTestId="calc-input-house-rent"
                    value={Number(inputs.houseRentAllowance) || 0}
                    onChangeValue={(v) => updateInput('houseRentAllowance', v)}
                    lang={lang}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="calc-input-medical" className={labelClass}>
                    {lang === 'bn' ? 'চিকিৎসা ভাতা' : 'Medical'}
                  </label>
                  <BilingualNumericInput
                    id="calc-input-medical"
                    value={Number(inputs.medicalAllowance) || 0}
                    onChangeValue={(v) => updateInput('medicalAllowance', v)}
                    lang={lang}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="calc-input-transport" className={labelClass}>
                    {lang === 'bn' ? 'যাতায়াত ভাতা' : 'Transport'}
                  </label>
                  <BilingualNumericInput
                    id="calc-input-transport"
                    value={Number(inputs.transportAllowance) || 0}
                    onChangeValue={(v) => updateInput('transportAllowance', v)}
                    lang={lang}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="calc-input-food" className={labelClass}>
                    {lang === 'bn' ? 'খাদ্য ভাতা' : 'Food'}
                  </label>
                  <BilingualNumericInput
                    id="calc-input-food"
                    value={Number(inputs.foodAllowance) || 0}
                    onChangeValue={(v) => updateInput('foodAllowance', v)}
                    lang={lang}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Service Dates (Only when relevant to selected calculator) */}
            {needsServiceDates && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    {lang === 'bn' ? '২. চাকরিকাল ও ধরন' : '2. Service Dates & Type'}
                  </h3>
                  {liveDurationPreview.valid && (
                    <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800 text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300">
                      {lang === 'bn' ? liveDurationPreview.formattedBn : liveDurationPreview.formattedEn}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className={labelClass}>
                      {lang === 'bn' ? 'যোগদানের তারিখ' : 'Joining Date'}
                    </label>
                    <input
                      type="date"
                      data-testid="calc-input-joining-date"
                      value={String(inputs.joiningDate || '')}
                      onChange={(e) => updateInput('joiningDate', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      {activeCalculatorId === 'maternity_benefit'
                        ? lang === 'bn'
                          ? 'প্রসবের তারিখ'
                          : 'Delivery Date'
                        : lang === 'bn'
                        ? 'হিসাবের তারিখ'
                        : 'Calculation Date'}
                    </label>
                    <input
                      type="date"
                      data-testid="calc-input-end-date"
                      value={String(
                        activeCalculatorId === 'maternity_benefit'
                          ? inputs.expectedDeliveryDate || inputs.calculationDate || ''
                          : inputs.calculationDate || ''
                      )}
                      onChange={(e) => {
                        if (activeCalculatorId === 'maternity_benefit') {
                          updateInput('expectedDeliveryDate', e.target.value);
                        }
                        updateInput('calculationDate', e.target.value);
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      {lang === 'bn' ? 'চাকরির ধরন' : 'Employment Type'}
                    </label>
                    <select
                      value={String(inputs.employmentType || 'permanent')}
                      onChange={(e) => updateInput('employmentType', e.target.value)}
                      className={inputClass}
                    >
                      <option value="permanent">{lang === 'bn' ? 'স্থায়ী' : 'Permanent'}</option>
                      <option value="probation">{lang === 'bn' ? 'শিক্ষানবিশ' : 'Probation'}</option>
                      <option value="contractual">{lang === 'bn' ? 'চুক্তিভিত্তিক' : 'Contractual'}</option>
                      <option value="piece_rate">{lang === 'bn' ? 'পিস রেট' : 'Piece Rate'}</option>
                      <option value="helper">{lang === 'bn' ? 'হেল্পার' : 'Helper'}</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Calculator-Specific Fields — ALL ZERO BY DEFAULT */}
            <div className="space-y-3">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
                {needsServiceDates
                  ? lang === 'bn'
                    ? '৩. নির্দিষ্ট হিসাবের তথ্য'
                    : '3. Calculator Inputs'
                  : lang === 'bn'
                  ? '২. নির্দিষ্ট হিসাবের তথ্য'
                  : '2. Calculator Inputs'}
              </h3>

              {/* Increment Calculator */}
              {activeCalculatorId === 'increment_calc' && (() => {
                const incBasic = Number(inputs.basicSalary) || 0;
                const incMed = Number(inputs.medicalAllowance) || 0;
                const incTrans = Number(inputs.transportAllowance) || 0;
                const incFood = Number(inputs.foodAllowance) || 0;
                const incHouse = Number(inputs.houseRentAllowance) || 0;
                const incGross = incBasic + incHouse + incMed + incTrans + incFood;
                const incMode = String(inputs.incrementMode || 'percent') === 'amount' ? 'amount' : 'percent';
                const incPreview = calculateRMGIncrement({
                  currentBasic: incBasic,
                  currentGross: incGross,
                  medicalAllowance: incMed,
                  transportAllowance: incTrans,
                  foodAllowance: incFood,
                  mode: incMode,
                  incrementPercent: Number(inputs.incrementPercent) || 0,
                  incrementAmountBDT: Number(inputs.incrementAmountBDT) || 0,
                });

                return (
                  <div data-testid="increment-calc-inputs" className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className={labelClass}>
                          {lang === 'bn' ? 'ইনক্রিমেন্ট হার (%)' : 'Increment (%)'}
                        </label>
                        <BilingualNumericInput
                          dataTestId="increment-percent-input"
                          value={
                            incMode === 'percent'
                              ? Number(inputs.incrementPercent) || 0
                              : incPreview.effectivePercent
                          }
                          max={100}
                          onChangeValue={(pct) => {
                            const nextCalc = calculateRMGIncrement({
                              currentBasic: incBasic,
                              currentGross: incGross,
                              medicalAllowance: incMed,
                              transportAllowance: incTrans,
                              foodAllowance: incFood,
                              mode: 'percent',
                              incrementPercent: pct,
                              incrementAmountBDT: 0,
                            });
                            setHasInteractedWithCalc(true);
                            setInputs((prev) => ({
                              ...prev,
                              incrementMode: 'percent',
                              incrementPercent: pct,
                              incrementAmountBDT: nextCalc.monthlyGrossIncrease,
                            }));
                          }}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          {lang === 'bn' ? 'নির্দিষ্ট বৃদ্ধি (৳)' : 'Fixed Increase (৳)'}
                        </label>
                        <BilingualNumericInput
                          dataTestId="increment-amount-input"
                          value={
                            incMode === 'amount'
                              ? Number(inputs.incrementAmountBDT) || 0
                              : incPreview.monthlyGrossIncrease
                          }
                          onChangeValue={(amt) => {
                            const nextCalc = calculateRMGIncrement({
                              currentBasic: incBasic,
                              currentGross: incGross,
                              medicalAllowance: incMed,
                              transportAllowance: incTrans,
                              foodAllowance: incFood,
                              mode: 'amount',
                              incrementPercent: 0,
                              incrementAmountBDT: amt,
                            });
                            setHasInteractedWithCalc(true);
                            setInputs((prev) => ({
                              ...prev,
                              incrementMode: 'amount',
                              incrementAmountBDT: amt,
                              incrementPercent: nextCalc.effectivePercent,
                            }));
                          }}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          {lang === 'bn' ? 'কার্যকর তারিখ' : 'Effective Date'}
                        </label>
                        <input
                          type="date"
                          value={String(inputs.incrementEffectiveDate || '')}
                          onChange={(e) => updateInput('incrementEffectiveDate', e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Annual Leave */}
              {activeCalculatorId === 'annual_leave' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'মোট কর্মদিবস' : 'Days Worked'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.totalDaysWorkedInPeriod) || 0}
                      onChangeValue={(v) => updateInput('totalDaysWorkedInPeriod', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অর্জিত ছুটি (ম্যানুয়াল)' : 'Earned Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.manualLeaveEarned) || 0}
                      onChangeValue={(v) => updateInput('manualLeaveEarned', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'ভোগকৃত ছুটি' : 'Used Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.leaveUsedDays) || 0}
                      onChangeValue={(v) => updateInput('leaveUsedDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'মজুরির ভিত্তি' : 'Wage Basis'}</label>
                    <select
                      value={String(inputs.leaveWageBasisMode || 'statutory_sec119')}
                      onChange={(e) => updateInput('leaveWageBasisMode', e.target.value)}
                      className={inputClass}
                    >
                      <option value="statutory_sec119">ধারা ১১৯ মজুরি</option>
                      <option value="gross_30">মোট বেতন ভিত্তি</option>
                      <option value="basic_30">মূল বেতন ভিত্তি</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Maternity Benefit */}
              {activeCalculatorId === 'maternity_benefit' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'জীবিত সন্তান সংখ্যা' : 'Living Children'}</label>
                    <BilingualNumericInput
                      dataTestId="calc-input-living-children"
                      value={Number(inputs.livingChildrenCount) || 0}
                      max={10}
                      onChangeValue={(v) => updateInput('livingChildrenCount', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? '৩ মাসের মোট মজুরি' : '3-Mo Wages'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.priorThreeMonthsTotalWages) || 0}
                      onChangeValue={(v) => updateInput('priorThreeMonthsTotalWages', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? '৩ মাসের কর্মদিবস' : '3-Mo Days'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.priorThreeMonthsDaysWorked) || 0}
                      max={92}
                      onChangeValue={(v) => updateInput('priorThreeMonthsDaysWorked', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <label className="flex items-center gap-2.5 min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.noticeGivenToEmployer)}
                      onChange={(e) => updateInput('noticeGivenToEmployer', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'নোটিশ দেওয়া হয়েছে' : 'Notice Given'}</span>
                  </label>
                </div>
              )}

              {/* Service Benefit */}
              {activeCalculatorId === 'service_benefit' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <label className="flex items-center gap-2.5 min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.hasGratuityPolicy)}
                      onChange={(e) => updateInput('hasGratuityPolicy', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span>{lang === 'bn' ? 'গ্র্যাচুইটি নীতি চালু আছে' : 'Gratuity Policy'}</span>
                  </label>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'গৃহীত অগ্রিম বা কর্তন' : 'Advance Deduction'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.alreadyPaidAdvanceBDT) || 0}
                      onChangeValue={(v) => updateInput('alreadyPaidAdvanceBDT', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Retrenchment Benefit */}
              {activeCalculatorId === 'retrenchment_benefit' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  <label className="flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.noticeProvidedByEmployer)}
                      onChange={(e) => updateInput('noticeProvidedByEmployer', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'নোটিশ দিয়েছে' : 'Notice Given'}</span>
                  </label>
                  <label className="flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.hasGratuityPolicy)}
                      onChange={(e) => updateInput('hasGratuityPolicy', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'গ্র্যাচুইটি তুলনা' : 'Gratuity Check'}</span>
                  </label>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অব্যবহৃত ছুটি' : 'Unused Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unusedAnnualLeaveDays) || 0}
                      onChangeValue={(v) => updateInput('unusedAnnualLeaveDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অন্যান্য বকেয়া' : 'Other Dues'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.otherLawfulDuesBDT) || 0}
                      onChangeValue={(v) => updateInput('otherLawfulDuesBDT', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Termination Benefit */}
              {activeCalculatorId === 'termination_benefit' && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>{lang === 'bn' ? 'অবসানের ধরন' : 'Termination Type'}</label>
                    <select
                      data-testid="calc-select-termination-category"
                      value={String(inputs.terminationCategory || 'employer_section_26_permanent')}
                      onChange={(e) => updateInput('terminationCategory', e.target.value)}
                      className={inputClass}
                    >
                      <option value="employer_section_26_permanent">মালিক কর্তৃক স্থায়ী শ্রমিকের টার্মিনেশন</option>
                      <option value="employer_section_26_temporary">মালিক কর্তৃক অস্থায়ী শ্রমিকের টার্মিনেশন</option>
                      <option value="discharge_incapacity_sec_22">শারীরিক/মানসিক অক্ষমতা ডিসচার্জ</option>
                      <option value="misconduct_dismissal_sec_23">অসদাচরণের কারণে বরখাস্ত</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.noticeProvidedByEmployer)}
                      onChange={(e) => updateInput('noticeProvidedByEmployer', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'নোটিশ দিয়েছে' : 'Notice Given'}</span>
                  </label>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অব্যবহৃত ছুটি' : 'Unused Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unusedAnnualLeaveDays) || 0}
                      onChangeValue={(v) => updateInput('unusedAnnualLeaveDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Death Compensation */}
              {activeCalculatorId === 'death_compensation' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <label className="flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.deathDuringEmployment)}
                      onChange={(e) => updateInput('deathDuringEmployment', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'চাকরিরত অবস্থায়' : 'While Employed'}</span>
                  </label>
                  <label className="flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 text-sm font-bold text-rose-900 dark:text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="calc-checkbox-workplace-accident"
                      checked={Boolean(inputs.deathByWorkplaceAccident)}
                      onChange={(e) => updateInput('deathByWorkplaceAccident', e.target.checked)}
                      className="w-4 h-4 accent-rose-600 shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'কর্মক্ষেত্র দুর্ঘটনা' : 'Duty Accident'}</span>
                  </label>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অব্যবহৃত ছুটি' : 'Unused Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unusedAnnualLeaveDays) || 0}
                      onChangeValue={(v) => updateInput('unusedAnnualLeaveDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'নমিনির সম্পর্ক' : 'Nominee Relation'}</label>
                    <input
                      type="text"
                      value={String(inputs.nomineeRelation || '')}
                      onChange={(e) => updateInput('nomineeRelation', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Final Settlement */}
              {activeCalculatorId === 'final_settlement' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                  <div className="col-span-2 sm:col-span-1">
                    <label className={labelClass}>{lang === 'bn' ? 'অবসানের কারণ' : 'Separation Mode'}</label>
                    <select
                      data-testid="calc-select-final-separation-mode"
                      value={String(inputs.separationModeForFinalSettlement || 'resignation')}
                      onChange={(e) => updateInput('separationModeForFinalSettlement', e.target.value)}
                      className={inputClass}
                    >
                      <option value="resignation">স্বেচ্ছায় পদত্যাগ</option>
                      <option value="retrenchment">কারখানা ছাঁটাই</option>
                      <option value="termination_sec26">মালিক কর্তৃক অবসান</option>
                      <option value="discharge_sec22">অক্ষমতাজনিত ডিসচার্জ</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'বকেয়া বেতন দিন' : 'Unpaid Days'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unpaidSalaryDays) || 0}
                      max={31}
                      onChangeValue={(v) => updateInput('unpaidSalaryDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'বকেয়া ওটি ঘণ্টা' : 'Unpaid OT Hrs'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unpaidOvertimeHours) || 0}
                      onChangeValue={(v) => updateInput('unpaidOvertimeHours', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অব্যবহৃত ছুটি' : 'Unused Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unusedAnnualLeaveDays) || 0}
                      onChangeValue={(v) => updateInput('unusedAnnualLeaveDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অন্যান্য পাওনা' : 'Other Dues'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.otherLawfulDuesBDT) || 0}
                      onChangeValue={(v) => updateInput('otherLawfulDuesBDT', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অগ্রিম কর্তন' : 'Advance Ded.'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.lawfulAdvanceDeductionBDT) || 0}
                      onChangeValue={(v) => updateInput('lawfulAdvanceDeductionBDT', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Monthly Salary / Overtime / Special OT / Absence Deduction */}
              {(activeCalculatorId === 'monthly_salary' ||
                activeCalculatorId === 'overtime_calc' ||
                activeCalculatorId === 'special_overtime' ||
                activeCalculatorId === 'absence_deduction') && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  {(activeCalculatorId === 'monthly_salary' ||
                    activeCalculatorId === 'overtime_calc' ||
                    activeCalculatorId === 'special_overtime') && (
                    <div>
                      <label htmlFor="calc-input-ot-hours" className={labelClass}>
                        {lang === 'bn' ? 'ওভারটাইম ঘণ্টা' : 'OT Hours'}
                      </label>
                      <BilingualNumericInput
                        id="calc-input-ot-hours"
                        dataTestId="calc-input-ot-hours"
                        value={Number(inputs.overtimeHours) || 0}
                        onChangeValue={(v) => updateInput('overtimeHours', v)}
                        lang={lang}
                        className={inputClass}
                      />
                    </div>
                  )}

                  {(activeCalculatorId === 'overtime_calc' ||
                    activeCalculatorId === 'special_overtime') && (
                    <div>
                      <label htmlFor="calc-input-ot-minutes" className={labelClass}>
                        {lang === 'bn' ? 'অতিরিক্ত মিনিট' : 'Extra Minutes'}
                      </label>
                      <BilingualNumericInput
                        id="calc-input-ot-minutes"
                        dataTestId="calc-input-ot-minutes"
                        value={Number(inputs.overtimeMinutes) || 0}
                        max={59}
                        onChangeValue={(v) => updateInput('overtimeMinutes', v)}
                        lang={lang}
                        className={inputClass}
                      />
                    </div>
                  )}

                  {activeCalculatorId === 'special_overtime' && (
                    <>
                      <div>
                        <label className={labelClass}>{lang === 'bn' ? 'নাইট ডিউটির দিন' : 'Night Days'}</label>
                        <BilingualNumericInput
                          value={Number(inputs.specialNightDays) || 0}
                          onChangeValue={(v) => updateInput('specialNightDays', v)}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{lang === 'bn' ? 'দৈনিক বিশেষ ভাতা' : 'Daily Night Allow.'}</label>
                        <BilingualNumericInput
                          value={Number(inputs.specialNightAllowancePerDay) || 0}
                          onChangeValue={(v) => updateInput('specialNightAllowancePerDay', v)}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>
                    </>
                  )}

                  {(activeCalculatorId === 'monthly_salary' ||
                    activeCalculatorId === 'absence_deduction') && (
                    <div>
                      <label className={labelClass}>{lang === 'bn' ? 'অনুপস্থিত দিন' : 'Absent Days'}</label>
                      <BilingualNumericInput
                        dataTestId="calc-input-absent-days"
                        value={Number(inputs.absentDays) || 0}
                        max={31}
                        onChangeValue={(v) => updateInput('absentDays', v)}
                        lang={lang}
                        className={inputClass}
                      />
                    </div>
                  )}

                  {activeCalculatorId === 'monthly_salary' && (
                    <>
                      <div>
                        <label className={labelClass}>{lang === 'bn' ? 'হাজিরা বোনাস' : 'Attendance Bonus'}</label>
                        <BilingualNumericInput
                          value={Number(inputs.attendanceBonus) || 0}
                          onChangeValue={(v) => updateInput('attendanceBonus', v)}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>{lang === 'bn' ? 'অগ্রিম কর্তন' : 'Advance Ded.'}</label>
                        <BilingualNumericInput
                          value={Number(inputs.lawfulAdvanceDeductionBDT) || 0}
                          onChangeValue={(v) => updateInput('lawfulAdvanceDeductionBDT', v)}
                          lang={lang}
                          className={inputClass}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Holiday Work / Festival Holiday Wage */}
              {(activeCalculatorId === 'holiday_work' ||
                activeCalculatorId === 'festival_holiday_wage') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'ছুটির দিনে কাজের দিন' : 'Holiday Work Days'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.holidayWorkDays) || 0}
                      max={31}
                      onChangeValue={(v) => updateInput('holidayWorkDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Festival Bonus */}
              {activeCalculatorId === 'festival_bonus' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'উৎসব বোনাস হার (%)' : 'Festival Bonus (%)'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.festivalBonusPct) || 0}
                      max={200}
                      onChangeValue={(v) => updateInput('festivalBonusPct', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Notice Pay */}
              {activeCalculatorId === 'notice_pay' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'নোটিশের দিন' : 'Notice Days'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.noticeDaysServedOrGiven) || 0}
                      max={180}
                      onChangeValue={(v) => updateInput('noticeDaysServedOrGiven', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Layoff Compensation */}
              {activeCalculatorId === 'layoff_compensation' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'মোট লে-অফ দিন' : 'Layoff Days'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.layoffDaysTotal) || 0}
                      max={180}
                      onChangeValue={(v) => updateInput('layoffDaysTotal', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* Discharge / Resignation Benefit */}
              {(activeCalculatorId === 'discharge_benefit' ||
                activeCalculatorId === 'resignation_benefit') && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className={labelClass}>{lang === 'bn' ? 'অব্যবহৃত ছুটি' : 'Unused Leave'}</label>
                    <BilingualNumericInput
                      value={Number(inputs.unusedAnnualLeaveDays) || 0}
                      onChangeValue={(v) => updateInput('unusedAnnualLeaveDays', v)}
                      lang={lang}
                      className={inputClass}
                    />
                  </div>
                  {activeCalculatorId === 'resignation_benefit' && (
                    <div>
                      <label className={labelClass}>{lang === 'bn' ? 'নোটিশ প্রদানের দিন' : 'Notice Days'}</label>
                      <BilingualNumericInput
                        value={Number(inputs.noticeDaysServedOrGiven) || 0}
                        max={120}
                        onChangeValue={(v) => updateInput('noticeDaysServedOrGiven', v)}
                        lang={lang}
                        className={inputClass}
                      />
                    </div>
                  )}
                  <label className="col-span-2 sm:col-span-1 flex items-center gap-2 min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(inputs.hasGratuityPolicy)}
                      onChange={(e) => updateInput('hasGratuityPolicy', e.target.checked)}
                      className="w-4 h-4 accent-[#059669] shrink-0"
                    />
                    <span className="truncate">{lang === 'bn' ? 'গ্র্যাচুইটি তুলনা' : 'Gratuity Check'}</span>
                  </label>
                </div>
              )}

              {(activeCalculatorId === 'daily_wage' || activeCalculatorId === 'hourly_wage') && (
                <p className="text-sm text-[#374151] dark:text-slate-300">
                  {lang === 'bn'
                    ? 'উপরের মূল বেতন ও ভাতার ওপর ভিত্তি করে দৈনিক ও প্রতি ঘণ্টার হার হিসাব হবে।'
                    : 'Calculated directly from the Basic Salary and allowances entered above.'}
                </p>
              )}
            </div>
          </section>

          {/* Missing-info prompt only if user interacted with incomplete inputs */}
          {calculationOutput && !calculationOutput.isComplete && !isZeroStateFresh && (
            <div
              role="alert"
              data-testid="calculation-incomplete-safeguard"
              className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-[24px] p-[18px] flex items-center gap-3"
            >
              <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0" />
              <p className="text-sm font-bold text-amber-950 dark:text-amber-100">
                {calculationOutput.incompleteMessageBn}
              </p>
            </div>
          )}

          {/* Detailed Breakdown + Save / Share / Print */}
          {calculationOutput && calculationOutput.isComplete && (
            <section className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-4">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'হিসাবের বিস্তারিত বিভাজন' : 'Detailed Breakdown'}
              </h3>

              <div className="border border-[#D1FAE5] dark:border-slate-800 rounded-2xl divide-y divide-[#D1FAE5]/70 dark:divide-slate-800 overflow-hidden">
                {calculationOutput.breakdownItems.map((item, i) => (
                  <div
                    key={i}
                    className={`p-3.5 flex items-center justify-between gap-3 text-sm ${
                      item.isExcluded
                        ? 'bg-slate-50 dark:bg-slate-800/30 text-slate-500'
                        : item.isDeduction
                        ? 'bg-rose-50/40 dark:bg-rose-950/20'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p
                        className={`font-bold ${
                          item.isDeduction
                            ? 'text-[#DC2626] dark:text-rose-400'
                            : item.isExcluded
                            ? 'text-slate-600 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {lang === 'bn' ? cleanDisplayText(item.labelBn) : item.labelEn}
                      </p>
                      <p className="text-xs sm:text-sm text-[#374151] dark:text-slate-400">
                        {item.formulaBn}
                      </p>
                    </div>

                    <div className="text-right font-extrabold text-sm sm:text-base whitespace-nowrap shrink-0 tabular-nums">
                      {item.isExcluded ? (
                        <span className="text-slate-400">{formatBDT(0, lang)}</span>
                      ) : item.isDeduction ? (
                        <span className="text-[#DC2626] dark:text-rose-400">
                          - {formatBDT(item.amountBDT, lang)}
                        </span>
                      ) : (
                        <span className="text-slate-900 dark:text-white">
                          {formatBDT(item.amountBDT, lang)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 pt-1 no-print">
                <button
                  type="button"
                  data-testid="save-benefit-calculation-btn"
                  onClick={handleSaveCalculation}
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  data-testid="share-benefit-calculation-btn"
                  onClick={handleShareOrCopySummary}
                  className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-slate-900 dark:text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  {copiedSummary ? (
                    <Check className="w-4 h-4 text-[#059669] shrink-0" />
                  ) : (
                    <Share2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{copiedSummary ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : lang === 'bn' ? 'কপি ও শেয়ার' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  data-testid="print-benefit-calculation-btn"
                  onClick={handlePrintResult}
                  className="col-span-2 sm:col-span-1 min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-slate-900 dark:text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{lang === 'bn' ? 'প্রিন্ট ও PDF' : 'Print'}</span>
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: শ্রম আইন (LABOUR LAW) */}
      {/* =================================================================== */}
      {subTab === 'law' && (
        <div data-testid="labour-law-subtab-view" className="space-y-[14px]">
          {/* Q&A Assistant Card (Grounded BLA 2006 + User Numbers, Honest Unknown Fallback) */}
          <section className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-[14px]">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'শ্রম আইন ও বেতন-ওটি প্রশ্নোত্তর'
                    : 'Labour Law & Wage Q&A'}
                </span>
              </h2>
              <p className="text-sm text-[#374151] dark:text-slate-300">
                {lang === 'bn'
                  ? 'আপনার মূল বেতন, ওভারটাইম ঘণ্টা, ছুটি বা শ্রম আইন নিয়ে সরাসরি প্রশ্ন করুন'
                  : 'Ask about overtime pay, leave rights, maternity benefit, or payment deadlines'}
              </p>
            </div>

            {/* Quick Example Chips */}
            <div className="flex flex-wrap gap-2">
              {lawSuggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submitLawQuestion(prompt)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitLawQuestion();
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                data-testid="labour-law-query-input"
                value={lawQuery}
                onChange={(e) => setLawQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'লিখুন: যেমন "basic 8000 + 10 hours" বা "বেতন কবে পাব?"'
                    : 'Type e.g. "basic 8000 + 10 hours" or "wage deadline?"'
                }
                className="w-full rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2]/70 dark:bg-slate-800 p-3.5 text-sm sm:text-base font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#059669]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    data-testid="labour-law-submit-btn"
                    className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'উত্তর দেখুন' : 'Get Answer'}</span>
                  </button>

                  {speechSupported && (
                    <button
                      type="button"
                      data-testid="labour-law-voice-btn"
                      onClick={handleToggleVoiceLawInput}
                      aria-label={lang === 'bn' ? 'ভয়েস দিয়ে প্রশ্ন করুন' : 'Ask by voice'}
                      className={`min-h-[48px] px-4 rounded-2xl border text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                        isListeningVoice
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-slate-950'
                          : 'bg-[#FFFBF2] dark:bg-slate-800 border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300'
                      }`}
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>
                        {isListeningVoice
                          ? lang === 'bn'
                            ? 'শুনছি...'
                            : 'Listening...'
                          : lang === 'bn'
                          ? 'ভয়েস'
                          : 'Voice'}
                      </span>
                    </button>
                  )}
                </div>

                {!speechSupported && (
                  <p
                    data-testid="voice-unsupported-note"
                    className="text-xs sm:text-sm text-[#374151] dark:text-slate-400 inline-flex items-center gap-1.5"
                  >
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয় — লিখে প্রশ্ন করুন'
                        : 'Voice input is unavailable in this browser — type your question'}
                    </span>
                  </p>
                )}
              </div>
            </form>

            {lawResult && (
              <div
                data-testid="labour-law-answer-box"
                className={`rounded-2xl p-4 border space-y-3 ${
                  lawResult.isKnownAnswer === false
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-[#D1FAE5] dark:border-emerald-800'
                }`}
              >
                <div className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-line leading-relaxed font-medium">
                  {lang === 'bn' ? lawResult.answerBn : lawResult.answerEn}
                </div>

                {lawResult.isKnownAnswer === false && onOpenSupport && (
                  <button
                    type="button"
                    onClick={onOpenSupport}
                    className="min-h-[44px] px-4 rounded-2xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-sm font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'সহায়তা কেন্দ্রে যান' : 'Open Support Center'}
                  </button>
                )}

                <p
                  data-testid="labour-law-answer-disclaimer"
                  className="text-xs sm:text-sm font-bold text-[#374151] dark:text-slate-300 pt-2 border-t border-black/10 dark:border-white/10"
                >
                  {lang === 'bn'
                    ? lawResult.disclaimerBn || LABOUR_LAW_DISCLAIMER_BN
                    : lawResult.disclaimerEn || LABOUR_LAW_DISCLAIMER_EN}
                </p>
              </div>
            )}
          </section>

          {/* Verified Labour Law Topics Accordion */}
          <section
            data-testid="labour-law-topics-card"
            className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                <span>
                  {lang === 'bn' ? 'বাংলাদেশ শ্রম আইন মূল নিয়মাবলি' : 'Key Bangladesh Labour Act Rules'}
                </span>
              </h2>
            </div>

            <div className="space-y-2.5">
              {VERIFIED_LABOUR_LAW_TOPICS.map((topic) => {
                const isOpen = openTopicId === topic.id;
                return (
                  <div
                    key={topic.id}
                    className="rounded-2xl border border-[#D1FAE5] dark:border-slate-800 bg-[#FFFBF2]/60 dark:bg-slate-800/50 overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      data-testid={`law-topic-toggle-${topic.id}`}
                      onClick={() => setOpenTopicId(isOpen ? null : topic.id)}
                      className="w-full min-h-[56px] p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="inline-block text-xs font-extrabold text-[#059669] dark:text-emerald-400">
                          {lang === 'bn' ? topic.sectionBn : topic.sectionEn}
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                          {lang === 'bn' ? topic.titleBn : topic.titleEn}
                        </h3>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#059669]' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-4 pt-1 space-y-2 border-t border-[#D1FAE5]/70 dark:border-slate-700/70">
                        <p className="text-sm font-bold text-[#374151] dark:text-slate-200">
                          {lang === 'bn' ? topic.summaryBn : topic.summaryEn}
                        </p>
                        <ul className="list-disc pl-5 space-y-1 text-sm text-[#374151] dark:text-slate-300">
                          {(lang === 'bn' ? topic.detailsBn : topic.detailsEn).map((line, idx) => (
                            <li key={idx}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-xs sm:text-sm font-semibold text-[#374151] dark:text-slate-400 pt-1">
              {lang === 'bn' ? LABOUR_LAW_DISCLAIMER_BN : LABOUR_LAW_DISCLAIMER_EN}
            </p>
          </section>

          {/* Helpline Card: ONLY rendered when real saved or admin-set numbers exist (no placeholders!) */}
          {realHelplines.length > 0 && (
            <section
              data-testid="real-helplines-card"
              className="bg-white dark:bg-slate-900 rounded-[24px] p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3"
            >
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <PhoneCall className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0" />
                <span>{lang === 'bn' ? 'সংরক্ষিত সহায়তা ও জরুরি নম্বর' : 'Saved Helplines'}</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {realHelplines.map((hl) => (
                  <div
                    key={hl.id}
                    className="p-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                        {lang === 'bn' ? hl.labelBn : hl.labelEn}
                      </p>
                      <p className="text-sm font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                        {lang === 'bn' ? hl.numberDisplayBn : hl.numberDisplayEn}
                      </p>
                    </div>
                    <a
                      href={hl.telHref}
                      className="min-h-[44px] px-3.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'কল' : 'Call'}</span>
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: STANDARD KEYPAD CALCULATOR */}
      {/* =================================================================== */}
      {showKeypadModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'সাধারণ ক্যালকুলেটর' : 'Standard Keypad Calculator'}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-[28px] sm:rounded-[28px] border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সাধারণ ক্যালকুলেটর' : 'Standard Calculator'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="toggle-calc-digits-btn"
                  onClick={() => setUseBengaliDigitsKeypad((prev) => !prev)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{useBengaliDigitsKeypad ? 'বাংলা' : 'EN'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowKeypadModal(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="w-10 h-10 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="bg-[#FFFBF2] dark:bg-slate-950 rounded-2xl p-4 border border-[#D1FAE5] dark:border-slate-800 text-right">
              <div className="min-h-[20px] text-xs font-mono font-medium text-slate-500 overflow-x-auto">
                {formula ? renderDisplay(formula) : ' '}
              </div>
              <div
                data-testid="calc-display"
                className="text-3xl font-black text-slate-900 dark:text-white tracking-tight overflow-x-auto py-1 tabular-nums"
              >
                {renderDisplay(displayValue)}
              </div>
              <div className="flex items-center justify-end pt-2 border-t border-[#D1FAE5]/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(displayValue);
                    setCopiedKeypad(true);
                    window.setTimeout(() => setCopiedKeypad(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] dark:text-emerald-400 cursor-pointer"
                >
                  {copiedKeypad ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKeypad ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : lang === 'bn' ? 'কপি' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[50px] rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-300 font-extrabold text-base cursor-pointer"
              >
                C
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                className="min-h-[50px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handlePercentage}
                className="min-h-[50px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-base cursor-pointer"
              >
                %
              </button>
              <button
                type="button"
                onClick={() => handleOperator('÷')}
                className="min-h-[50px] rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 font-extrabold text-lg cursor-pointer"
              >
                ÷
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-white font-extrabold text-lg cursor-pointer"
                >
                  {renderDisplay(d)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('×')}
                className="min-h-[52px] rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 font-extrabold text-lg cursor-pointer"
              >
                ×
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-white font-extrabold text-lg cursor-pointer"
                >
                  {renderDisplay(d)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('-')}
                className="min-h-[52px] rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 font-extrabold text-xl cursor-pointer"
              >
                -
              </button>

              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-white font-extrabold text-lg cursor-pointer"
                >
                  {renderDisplay(d)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('+')}
                className="min-h-[52px] rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 font-extrabold text-xl cursor-pointer"
              >
                +
              </button>

              <button
                type="button"
                onClick={handleToggleSign}
                className="min-h-[52px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm cursor-pointer"
              >
                ±
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-white font-extrabold text-lg cursor-pointer"
              >
                {renderDisplay('0')}
              </button>
              <button
                type="button"
                onClick={handleDecimal}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-900 dark:text-white font-extrabold text-lg cursor-pointer"
              >
                .
              </button>
              <button
                type="button"
                onClick={handleEquals}
                className="min-h-[52px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white font-extrabold text-xl cursor-pointer"
              >
                =
              </button>
            </div>

            {keypadHistory.length > 0 && (
              <div className="pt-2 border-t border-[#D1FAE5] dark:border-slate-800 space-y-1 max-h-24 overflow-y-auto text-xs text-[#374151] dark:text-slate-400">
                {keypadHistory.slice(0, 3).map((item, idx) => (
                  <div key={idx} className="flex justify-between tabular-nums">
                    <span>{renderDisplay(item.expr)}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      = {renderDisplay(item.result)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: SAVED CALCULATION HISTORY */}
      {/* =================================================================== */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'সংরক্ষিত হিসাব তালিকা' : 'Saved Calculations'}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
        >
          <div className="w-full sm:max-w-lg max-h-[85dvh] bg-white dark:bg-slate-900 rounded-t-[28px] sm:rounded-[28px] border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D1FAE5] dark:border-slate-800">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সংরক্ষিত হিসাব তালিকা' : 'Saved Calculations'}
              </h2>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-10 h-10 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5">
              {savedHistory.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-[#374151] dark:text-slate-300">
                    {lang === 'bn' ? 'এখনো কোনো হিসাব সংরক্ষণ করা হয়নি।' : 'No saved calculations yet.'}
                  </p>
                </div>
              ) : (
                savedHistory.map((rec) => (
                  <div
                    key={rec.id}
                    data-testid={`saved-calc-item-${rec.calculatorId}`}
                    className="p-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                        {rec.calculatorTitleBn}
                      </p>
                      <p className="text-sm font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                        {formatBDT(rec.output.totalEstimatedPayableBDT, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReopenSavedRecord(rec)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
                      >
                        {lang === 'bn' ? 'খুলুন' : 'Open'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedRecord(rec.id)}
                        aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                        className="min-h-[40px] px-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-[#DC2626] dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Final Settlement Guided 3-Step Wizard Modal */}
      <FinalSettlementWizardModal
        isOpen={showSettlementWizard}
        onClose={() => setShowSettlementWizard(false)}
        onSavedCalculation={() => {
          setSavedHistory(loadUserCalculationHistory(effectiveUserId));
          showToast(lang === 'bn' ? 'চূড়ান্ত হিসাব সংরক্ষিত হয়েছে!' : 'Settlement saved!');
        }}
      />
    </div>
  );
};
