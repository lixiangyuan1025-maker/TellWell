import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  FileText,
  Info,
  NotebookPen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Stethoscope,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { calculateBMI, getBMICategory } from '../../shared/rulesEngine.ts';
import {
  getMoodOption,
  MOOD_WEATHER_OPTIONS,
} from '../../shared/sampleData.ts';
import type {
  CyclePhase,
  DailyReminderSettings,
  DeterministicSummary,
  EntryCategory,
  FlowLevel,
  MissingDataStatus,
  MoodWeather,
  TimelineEntry,
  UserBaselineProfile,
} from '../../shared/types.ts';
import {
  downloadBackupJSON,
  downloadRecordsCSV,
  parseBackupJSON,
} from '../utils/exportData.ts';
import { DailyReminderControl } from './DailyReminderControl.tsx';
import { MonthlyCalendarStrip } from './MonthlyCalendarStrip.tsx';

interface TimelineViewProps {
  entries: TimelineEntry[];
  userProfile: UserBaselineProfile;
  onUpdateProfile: (next: UserBaselineProfile) => void;
  reminder: DailyReminderSettings;
  onUpdateReminder: (next: DailyReminderSettings) => void;
  onTestReminder: (settings: DailyReminderSettings) => void;
  deterministicSummary: DeterministicSummary;
  onAddEntry: (entry: TimelineEntry) => void;
  onEditClinicalEntry: (entry: TimelineEntry) => void;
  onDeleteEntry: (id: string) => void;
  onRestoreBackup: (data: {
    entries: TimelineEntry[];
    userProfile?: UserBaselineProfile;
    reminder?: DailyReminderSettings;
  }) => void;
  onResetSample: () => void;
  onClearAll: () => void;
  onOpenLogModal: () => void;
  onGoToReport: () => void;
  onGoToConsult: () => void;
}

type ClinicalRecordCategory = 'menstrual' | 'checkup_lab' | 'medical_record';
type FilterMode = 'all' | ClinicalRecordCategory;
type DailySubSectionFilter =
  | 'all'
  | 'food'
  | 'exercise'
  | 'discomfort'
  | 'menstrual';

const CATEGORY_LABELS: Record<EntryCategory, string> = {
  menstrual: 'Menstrual Data',
  checkup_lab: 'Checkup & Lab',
  daily_state: 'Daily Record',
  medical_record: 'Medical Record',
};

const MISSING_STATUS_TEXT: Record<MissingDataStatus, string> = {
  complete: 'Complete',
  missing_units: 'Missing Units',
  missing_cycle_context: 'Missing Cycle Day',
  partial_note: 'Partial Note',
};

const QUICK_DISCOMFORT_TAGS = [
  'Afternoon Fatigue',
  'Pelvic Cramping',
  'Migraine',
  'Bloating',
  'Sleep Disruption',
  'Breast Tenderness',
];

const PERIOD_FLOW_OPTIONS: Array<Exclude<FlowLevel, 'None'>> = [
  'Spotting',
  'Light',
  'Moderate',
  'Heavy',
];

const MOOD_ACTIVE_STYLES: Record<MoodWeather, string> = {
  sunny: 'bg-[#FFF8EB] border-[#D9AE5B] text-[#5C3D08] font-semibold',
  cloudy: 'bg-[#F2EEEE] border-[#ADA0A2] text-[#2D2223] font-semibold',
  light_rain: 'bg-[#EEF5F3] border-[#7FA89E] text-[#21473F] font-semibold',
  stormy: 'bg-[#FDF2F5] border-[#B4627D] text-[#6B213A] font-semibold',
};

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function addDaysIso(isoDate: string, daysToAdd: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const ms = new Date(`${isoDate}T00:00:00Z`).getTime();
  if (Number.isNaN(ms)) return null;
  const next = new Date(ms + daysToAdd * 24 * 60 * 60 * 1000);
  return next.toISOString().slice(0, 10);
}

function computeCycleDayForDate(
  startDate: string,
  targetDate: string
): number | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)
  ) {
    return null;
  }
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const target = new Date(`${targetDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(target)) return null;
  return Math.round((target - start) / (1000 * 60 * 60 * 24)) + 1;
}

function inferPhaseFromDay(cycleDay: number | null): CyclePhase {
  if (cycleDay === null || cycleDay < 1) return 'Unmapped';
  if (cycleDay <= 5) return 'Menstrual';
  if (cycleDay <= 13) return 'Follicular';
  if (cycleDay <= 16) return 'Ovulatory';
  if (cycleDay <= 45) return 'Luteal';
  return 'Unmapped';
}

function flowTextColor(flow?: FlowLevel): string {
  if (flow === 'Heavy') return 'text-[#8C3B56] font-semibold';
  if (flow === 'Moderate') return 'text-[#925814] font-medium';
  if (flow === 'Light' || flow === 'Spotting') return 'text-[#685859] font-medium';
  return 'text-[#8A797A]';
}

function suggestPeriodDayFromPrior(
  entries: TimelineEntry[],
  targetDate: string,
  excludeId?: string | null
): { suggestedDay: number; hint: string | null } {
  const priorMenstrual = entries
    .filter(
      (e) =>
        e.category === 'menstrual' &&
        e.id !== excludeId &&
        e.date < targetDate
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  if (priorMenstrual.length === 0) {
    return { suggestedDay: 1, hint: null };
  }

  const latest = priorMenstrual[0];
  const gap = computeCycleDayForDate(latest.date, targetDate);
  if (gap !== null && gap >= 2 && gap <= 4) {
    const daysApart = gap - 1;
    const prevDay = latest.cycleDay ?? 1;
    const nextDay = Math.min(12, prevDay + daysApart);
    return {
      suggestedDay: nextDay,
      hint: `Auto-suggested from ${latest.date} (Day ${prevDay})`,
    };
  }
  return { suggestedDay: 1, hint: null };
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  entries,
  userProfile,
  onUpdateProfile,
  reminder,
  onUpdateReminder,
  onTestReminder,
  deterministicSummary,
  onAddEntry,
  onEditClinicalEntry,
  onDeleteEntry,
  onRestoreBackup,
  onResetSample,
  onClearAll,
  onOpenLogModal,
  onGoToReport,
  onGoToConsult,
}) => {
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const periodNoteInputRef = useRef<HTMLInputElement>(null);
  const foodInputRef = useRef<HTMLTextAreaElement>(null);
  const restoreFileInputRef = useRef<HTMLInputElement>(null);

  const [filter, setFilter] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [subSectionFilter, setSubSectionFilter] =
    useState<DailySubSectionFilter>('all');
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<string>(
    todayIso.slice(0, 7)
  );

  // Quick Note state for the 4 main data sections
  const [quickNoteMemo, setQuickNoteMemo] = useState('');
  const [quickNotePanelOpen, setQuickNotePanelOpen] = useState(false);
  const [lastQuickNoteTime, setLastQuickNoteTime] = useState<string | null>(
    null
  );
  const [quickNoteUpdatedFlash, setQuickNoteUpdatedFlash] = useState(false);
  const [quickNoteMergedFlag, setQuickNoteMergedFlag] = useState(false);
  const [showSavedQuickNotes, setShowSavedQuickNotes] = useState(false);

  // Inline Daily Record Input Window state (also supports inline editing!)
  const [editingDailyId, setEditingDailyId] = useState<string | null>(null);
  const [dailyDate, setDailyDate] = useState(todayIso);
  const [dailyFood, setDailyFood] = useState('');
  const [dailyExercise, setDailyExercise] = useState('');
  const [dailyDiscomfort, setDailyDiscomfort] = useState('');
  const [dailySymptoms, setDailySymptoms] = useState<string[]>([]);
  const [dailyEnergy, setDailyEnergy] = useState<number>(3);
  const [dailySleep, setDailySleep] = useState<string>('7.0');

  // 4th sub-section: Optional Menstrual Period record (blank by default)
  const [isOnPeriod, setIsOnPeriod] = useState(false);
  const [periodFlow, setPeriodFlow] =
    useState<Exclude<FlowLevel, 'None'>>('Moderate');
  const [periodDay, setPeriodDay] = useState<number>(1);
  const [periodDayHint, setPeriodDayHint] = useState<string | null>(null);
  const [periodNote, setPeriodNote] = useState('');

  const [dailySavedNotice, setDailySavedNotice] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const bmiValue = useMemo(
    () => calculateBMI(userProfile.heightCm, userProfile.weightKg),
    [userProfile.heightCm, userProfile.weightKg]
  );
  const bmiCategory = useMemo(() => getBMICategory(bmiValue), [bmiValue]);
  const selectedMood = useMemo(
    () => getMoodOption(userProfile.mood),
    [userProfile.mood]
  );

  const sortedAllEntries = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries]
  );

  // Estimated next cycle start date (non-medical math estimate based on logged cycle starts)
  const estimatedNextStartDate = useMemo(() => {
    const starts = deterministicSummary.cycleStartDates;
    const latestStart =
      starts.length > 0
        ? starts[starts.length - 1]
        : userProfile.menstrualStartDate;
    if (!latestStart) return null;
    const interval = Math.round(deterministicSummary.avgCycleLength ?? 29);
    if (interval < 18 || interval > 60) return null;
    return addDaysIso(latestStart, interval);
  }, [
    deterministicSummary.cycleStartDates,
    deterministicSummary.avgCycleLength,
    userProfile.menstrualStartDate,
  ]);

  const savedQuickNotes = useMemo(
    () =>
      sortedAllEntries.filter(
        (e) =>
          e.source === 'Health Hub Quick Note' ||
          (e.quickNote && e.quickNote.trim().length > 0)
      ),
    [sortedAllEntries]
  );

  // All Records module excludes daily_state; menstrual entries come directly from Monthly Daily Records
  const clinicalRecords = useMemo(
    () => sortedAllEntries.filter((e) => e.category !== 'daily_state'),
    [sortedAllEntries]
  );

  const menstrualClinicalCount = useMemo(
    () => clinicalRecords.filter((e) => e.category === 'menstrual').length,
    [clinicalRecords]
  );

  const filteredClinicalRecords = useMemo(() => {
    return clinicalRecords.filter((entry) => {
      if (filter !== 'all' && entry.category !== filter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${entry.id} ${entry.title} ${entry.summary} ${entry.periodNotes ?? ''} ${entry.diagnosisRecord ?? ''} ${entry.medicationRecord ?? ''} ${entry.discomfortNotes ?? ''} ${entry.flowLevel ?? ''} ${entry.symptoms.join(' ')} ${entry.date} ${entry.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clinicalRecords, filter, searchQuery]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const entry of sortedAllEntries) {
      months.add(entry.date.slice(0, 7));
    }
    return Array.from(months).sort();
  }, [sortedAllEntries]);

  const monthlyRecordsForDisplay = useMemo(() => {
    return selectedMonth === 'all'
      ? sortedAllEntries
      : sortedAllEntries.filter((e) => e.date.slice(0, 7) === selectedMonth);
  }, [sortedAllEntries, selectedMonth]);

  const foodRecords = useMemo(
    () =>
      monthlyRecordsForDisplay.filter(
        (e) => e.foodRecord && e.foodRecord.trim().length > 0
      ),
    [monthlyRecordsForDisplay]
  );

  const exerciseRecords = useMemo(
    () =>
      monthlyRecordsForDisplay.filter(
        (e) => e.exerciseRecord && e.exerciseRecord.trim().length > 0
      ),
    [monthlyRecordsForDisplay]
  );

  const discomfortRecords = useMemo(
    () =>
      monthlyRecordsForDisplay.filter(
        (e) =>
          (e.discomfortNotes && e.discomfortNotes.trim().length > 0) ||
          e.symptoms.length > 0
      ),
    [monthlyRecordsForDisplay]
  );

  const menstrualRecords = useMemo(
    () => monthlyRecordsForDisplay.filter((e) => e.category === 'menstrual'),
    [monthlyRecordsForDisplay]
  );

  const currentCycleDay = useMemo(
    () => computeCycleDayForDate(userProfile.menstrualStartDate, todayIso),
    [userProfile.menstrualStartDate, todayIso]
  );

  const toggleQuickTag = (tag: string) => {
    setDailySymptoms((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const resetDailyForm = (keepDate?: string) => {
    setEditingDailyId(null);
    setDailyDate(keepDate ?? todayIso);
    setDailyFood('');
    setDailyExercise('');
    setDailyDiscomfort('');
    setDailySymptoms([]);
    setDailyEnergy(3);
    setDailySleep('7.0');
    setIsOnPeriod(false);
    setPeriodDay(1);
    setPeriodDayHint(null);
    setPeriodFlow('Moderate');
    setPeriodNote('');
  };

  const handleTogglePeriodOn = (turnOn: boolean, dateForCheck?: string) => {
    setIsOnPeriod(turnOn);
    if (turnOn && !editingDailyId) {
      const { suggestedDay, hint } = suggestPeriodDayFromPrior(
        entries,
        dateForCheck ?? dailyDate,
        null
      );
      setPeriodDay(suggestedDay);
      setPeriodDayHint(hint);
    } else if (!turnOn) {
      setPeriodDayHint(null);
    }
  };

  const handleChangeDailyDate = (nextDate: string) => {
    setDailyDate(nextDate);
    if (nextDate.length >= 7) {
      setCalendarMonth(nextDate.slice(0, 7));
    }
    if (isOnPeriod && !editingDailyId) {
      const { suggestedDay, hint } = suggestPeriodDayFromPrior(
        entries,
        nextDate,
        null
      );
      setPeriodDay(suggestedDay);
      setPeriodDayHint(hint);
    }
  };

  const handleStartInlineEdit = (entry: TimelineEntry) => {
    setEditingDailyId(entry.id);
    setDailyDate(entry.date);
    setDailyFood(entry.foodRecord ?? '');
    setDailyExercise(entry.exerciseRecord ?? '');
    setDailyDiscomfort(entry.discomfortNotes ?? '');
    setDailySymptoms(entry.symptoms ?? []);
    setDailyEnergy(entry.energy ?? 3);
    setDailySleep(
      entry.sleepHours !== undefined ? String(entry.sleepHours) : ''
    );
    if (entry.category === 'menstrual') {
      setIsOnPeriod(true);
      setPeriodFlow(
        entry.flowLevel && entry.flowLevel !== 'None'
          ? entry.flowLevel
          : 'Moderate'
      );
      setPeriodDay(entry.cycleDay ?? 1);
      setPeriodDayHint(null);
      setPeriodNote(entry.periodNotes ?? entry.summary ?? '');
    } else {
      setIsOnPeriod(false);
      setPeriodDay(1);
      setPeriodDayHint(null);
      setPeriodNote('');
    }
    const el = document.getElementById('daily-record-input-window');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      if (entry.category === 'menstrual') {
        periodNoteInputRef.current?.focus();
      } else {
        foodInputRef.current?.focus();
      }
    }, 220);
  };

  const handleCalendarSelectDate = (isoDate: string) => {
    handleChangeDailyDate(isoDate);
    // If the clicked day has a single daily/menstrual entry, gently open it for viewing/editing; otherwise prepare a fresh log for that date
    const existing = entries.find(
      (e) =>
        e.date === isoDate &&
        (e.category === 'daily_state' || e.category === 'menstrual')
    );
    if (existing) {
      handleStartInlineEdit(existing);
    } else {
      setEditingDailyId(null);
      foodInputRef.current?.focus();
    }
  };

  // Same-day Quick Note merges cleanly into today's existing daily/menstrual entry if one exists (zero duplicates!)
  const saveQuickNoteSnapshot = (memoOverride?: string) => {
    const memo = (memoOverride ?? quickNoteMemo).trim();
    const moodInfo = getMoodOption(userProfile.mood);
    const baselineLine = `Height ${userProfile.heightCm} cm · Weight ${userProfile.weightKg} kg · BMI ${bmiValue ?? '—'} kg/m² (${bmiCategory}) · Mood: ${moodInfo.emoji} ${moodInfo.label}`;
    const quickNoteText =
      memo ||
      `${userProfile.heightCm} cm · ${userProfile.weightKg} kg · BMI ${bmiValue ?? '—'} · ${moodInfo.emoji} ${moodInfo.label}`;

    const existingToday = entries.find(
      (e) =>
        e.date === todayIso &&
        (e.category === 'daily_state' || e.category === 'menstrual')
    );

    if (existingToday && existingToday.id !== `REC-${todayIso}-QN`) {
      const merged: TimelineEntry = {
        ...existingToday,
        mood: userProfile.mood,
        quickNote: quickNoteText,
        confirmed: true,
        confirmedAt: new Date().toISOString(),
      };
      onAddEntry(merged);
      setQuickNoteMergedFlag(true);
    } else {
      const cycleDayEstimate = computeCycleDayForDate(
        userProfile.menstrualStartDate,
        todayIso
      );
      const validDay =
        cycleDayEstimate !== null &&
        cycleDayEstimate >= 1 &&
        cycleDayEstimate <= 60
          ? cycleDayEstimate
          : undefined;

      const entry: TimelineEntry = {
        id: `REC-${todayIso}-QN`,
        date: todayIso,
        category: 'daily_state',
        title: `Daily Quick Note · ${moodInfo.emoji} ${moodInfo.label}`,
        summary: memo ? `${baselineLine} — Note: ${memo}` : baselineLine,
        mood: userProfile.mood,
        quickNote: quickNoteText,
        symptoms: [],
        cycleDay: validDay,
        cyclePhase: inferPhaseFromDay(validDay ?? null),
        source: 'Health Hub Quick Note',
        unitsSummary: 'cm · kg · kg/m² · Mood',
        missingDataStatus: 'complete',
        confirmed: true,
        confirmedAt: new Date().toISOString(),
      };
      onAddEntry(entry);
      setQuickNoteMergedFlag(false);
    }

    setLastQuickNoteTime(getCurrentTimeHHMM());
    setQuickNotePanelOpen(true);
    setQuickNoteUpdatedFlash(true);
    setTimeout(() => setQuickNoteUpdatedFlash(false), 2000);
  };

  const handleOpenPeriodQuickLog = () => {
    setEditingDailyId(null);
    handleTogglePeriodOn(true, dailyDate);
    const el = document.getElementById('daily-record-input-window');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => periodNoteInputRef.current?.focus(), 250);
  };

  const canSaveDailyRecord =
    Boolean(dailyFood.trim()) ||
    Boolean(dailyExercise.trim()) ||
    Boolean(dailyDiscomfort.trim()) ||
    dailySymptoms.length > 0 ||
    isOnPeriod;

  const handleSaveDailyRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveDailyRecord) return;

    const moodInfo = getMoodOption(userProfile.mood);
    const existingEditing = editingDailyId
      ? entries.find((item) => item.id === editingDailyId)
      : undefined;

    // If not editing a specific record, check for a same-day Quick Note to merge & deduplicate cleanly
    const sameDayQuickNote = !editingDailyId
      ? entries.find((item) => item.id === `REC-${dailyDate}-QN`)
      : undefined;

    const retainedQuickNote =
      existingEditing?.quickNote ?? sameDayQuickNote?.quickNote;
    const retainedMood = existingEditing?.mood ?? sameDayQuickNote?.mood ?? userProfile.mood;

    if (isOnPeriod) {
      const normalizedDay = Math.max(1, Math.min(15, Math.round(periodDay) || 1));
      const mergedSymptoms =
        periodFlow === 'Heavy' && !dailySymptoms.includes('Heavy Flow')
          ? [...dailySymptoms, 'Heavy Flow']
          : [...dailySymptoms];

      const summaryParts: string[] = [
        `Period Day ${normalizedDay} · ${periodFlow} flow`,
      ];
      if (periodNote.trim()) summaryParts.push(periodNote.trim());
      if (dailyDiscomfort.trim())
        summaryParts.push(`Discomfort: ${dailyDiscomfort.trim()}`);
      if (dailyFood.trim()) summaryParts.push(`Food: ${dailyFood.trim()}`);
      if (dailyExercise.trim())
        summaryParts.push(`Exercise: ${dailyExercise.trim()}`);

      const newMenstrualEntry: TimelineEntry = {
        id:
          existingEditing?.id ??
          `REC-${dailyDate}-M${Math.floor(10 + Math.random() * 89)}`,
        date: dailyDate,
        category: 'menstrual',
        title:
          normalizedDay === 1
            ? `Period Start (Day 1 · ${periodFlow})`
            : `Menstrual Day ${normalizedDay} (${periodFlow} Flow)`,
        summary: summaryParts.join(' · '),
        foodRecord: dailyFood.trim() || undefined,
        exerciseRecord: dailyExercise.trim() || undefined,
        discomfortNotes: dailyDiscomfort.trim() || undefined,
        periodNotes:
          periodNote.trim() ||
          `${periodFlow} flow logged on Day ${normalizedDay}.`,
        mood: retainedMood,
        quickNote: retainedQuickNote,
        symptoms: mergedSymptoms,
        energy: dailyEnergy as 1 | 2 | 3 | 4 | 5,
        sleepHours: dailySleep ? Number(dailySleep) : undefined,
        cycleDay: normalizedDay,
        cyclePhase: 'Menstrual',
        flowLevel: periodFlow,
        source: existingEditing?.source ?? 'Monthly Daily Records',
        unitsSummary: 'Flow · Cycle Day · Scale 1–5',
        missingDataStatus: 'complete',
        confirmed: true,
        confirmedAt: new Date().toISOString(),
      };

      if (sameDayQuickNote) {
        onDeleteEntry(sameDayQuickNote.id);
      }
      onAddEntry(newMenstrualEntry);
      if (
        normalizedDay === 1 &&
        (!userProfile.menstrualStartDate ||
          dailyDate >= userProfile.menstrualStartDate)
      ) {
        onUpdateProfile({ ...userProfile, menstrualStartDate: dailyDate });
      }
      setDailySavedNotice(
        existingEditing
          ? 'Updated & synced to All Records · Menstrual'
          : sameDayQuickNote
            ? 'Saved, merged with Quick Note & synced to All Records'
            : 'Saved & synced to All Records · Menstrual'
      );
    } else {
      const cycleDayEstimate = computeCycleDayForDate(
        userProfile.menstrualStartDate,
        dailyDate
      );
      const entryDay =
        cycleDayEstimate !== null &&
        cycleDayEstimate >= 1 &&
        cycleDayEstimate <= 60
          ? cycleDayEstimate
          : undefined;

      const summaryParts: string[] = [];
      if (dailyFood.trim()) summaryParts.push(`Food: ${dailyFood.trim()}`);
      if (dailyExercise.trim())
        summaryParts.push(`Exercise: ${dailyExercise.trim()}`);
      if (dailyDiscomfort.trim())
        summaryParts.push(`Discomfort: ${dailyDiscomfort.trim()}`);
      summaryParts.push(`Mood: ${moodInfo.emoji} ${moodInfo.label}`);

      const newEntry: TimelineEntry = {
        id:
          existingEditing?.id ??
          sameDayQuickNote?.id ??
          `REC-${dailyDate}-${Math.floor(10 + Math.random() * 89)}`,
        date: dailyDate,
        category: 'daily_state',
        title: `Daily Check-In (${dailyDate})`,
        summary:
          summaryParts.join(' · ') ||
          'Daily food, exercise, and symptom log.',
        foodRecord: dailyFood.trim() || undefined,
        exerciseRecord: dailyExercise.trim() || undefined,
        discomfortNotes: dailyDiscomfort.trim() || undefined,
        mood: retainedMood,
        quickNote: retainedQuickNote,
        symptoms: dailySymptoms,
        energy: dailyEnergy as 1 | 2 | 3 | 4 | 5,
        sleepHours: dailySleep ? Number(dailySleep) : undefined,
        cycleDay: entryDay,
        cyclePhase: inferPhaseFromDay(entryDay ?? null),
        source: existingEditing?.source ?? 'Health Hub Daily Input',
        unitsSummary: 'Scale 1–5 · Hours · Text',
        missingDataStatus: 'complete',
        confirmed: true,
        confirmedAt: new Date().toISOString(),
      };

      onAddEntry(newEntry);
      setDailySavedNotice(
        existingEditing
          ? 'Daily record updated'
          : sameDayQuickNote
            ? 'Saved & merged with today’s Quick Note'
            : 'Saved to Monthly Daily Records'
      );
    }

    resetDailyForm(todayIso);
    setTimeout(() => setDailySavedNotice(null), 3200);
  };

  const handleRestoreFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupJSON(text);
      onRestoreBackup(restored);
      setBackupNotice({
        type: 'ok',
        text: `Restored ${restored.entries.length} health records from backup.`,
      });
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Could not read that backup JSON file.',
      });
    }
    setTimeout(() => setBackupNotice(null), 4000);
  };

  return (
    <div className="space-y-8">
      {/* Editorial Hero Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E7DDD7]">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-[#8C3B56] tracking-wide">
            Health Hub · Core Personal Data Recording Workspace
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#2D2223]"
            style={{ textWrap: 'balance' }}
          >
            Record your body metrics, mood, daily rhythm, and cycle history in one place.
          </h1>
          <p className="text-base text-[#685859] leading-relaxed">
            Log everyday habits and optional period days right below, and use <strong>Add Medical / Lab</strong> in the top bar for clinic visits and lab panels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Alarm setting directly before the Monthly Report jump button */}
          <DailyReminderControl
            reminder={reminder}
            onSave={onUpdateReminder}
            onTestTrigger={onTestReminder}
          />
          <button
            type="button"
            onClick={onGoToReport}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Monthly Report</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onGoToConsult}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg hover:bg-[#F8E6EB] transition-colors whitespace-nowrap shrink-0"
          >
            <Stethoscope className="w-4 h-4" aria-hidden="true" />
            <span>Doctor Consult</span>
          </button>
        </div>
      </section>

      {/* 4 Main Personal Data Sections: Height, Weight, BMI Calculation, Mood + Quick Note */}
      <section
        aria-label="Personal Body & Mood Baseline Data"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#685859]">
            <span className="font-semibold text-[#2D2223]">
              Today&apos;s Baseline
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{todayIso}</span>
            {currentCycleDay !== null &&
              currentCycleDay >= 1 &&
              currentCycleDay <= 60 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#8A797A]">
                    Cycle Day {currentCycleDay}
                    {deterministicSummary.avgCycleLength
                      ? ` (avg ${deterministicSummary.avgCycleLength}d)`
                      : ''}
                  </span>
                </>
              )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {savedQuickNotes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSavedQuickNotes((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs text-[#685859] hover:text-[#2D2223] whitespace-nowrap"
              >
                <span className="font-mono tabular-nums">
                  {savedQuickNotes.length} saved
                </span>
                {showSavedQuickNotes ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
            {lastQuickNoteTime && (
              <span className="text-[11px] font-mono tabular-nums text-[#356859] hidden sm:inline">
                Saved {lastQuickNoteTime}
              </span>
            )}
            <button
              type="button"
              onClick={() => saveQuickNoteSnapshot()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg hover:bg-[#F8E6EB] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56]"
            >
              {quickNoteUpdatedFlash ? (
                <>
                  <BookmarkCheck
                    className="w-3.5 h-3.5 text-[#356859]"
                    aria-hidden="true"
                  />
                  <span className="text-[#356859]">Saved!</span>
                </>
              ) : (
                <>
                  <NotebookPen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quick Note</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Height */}
          <div className="bg-white border border-[#E7DDD7] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-height-cm"
                className="text-xs font-medium text-[#685859]"
              >
                Height
              </label>
              <span className="text-[11px] font-mono text-[#8A797A]">
                Editable · cm
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <input
                id="profile-height-cm"
                type="number"
                min={100}
                max={230}
                step={0.5}
                value={userProfile.heightCm || ''}
                onChange={(e) =>
                  onUpdateProfile({
                    ...userProfile,
                    heightCm: Number(e.target.value) || 0,
                  })
                }
                className="w-28 px-2.5 py-1.5 text-2xl font-semibold font-mono tabular-nums text-[#2D2223] bg-[#FBF8F6] border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
              <span className="text-sm font-mono text-[#685859]">cm</span>
            </div>
            <p className="text-xs text-[#685859] font-mono tabular-nums">
              {userProfile.heightCm > 0
                ? `${(userProfile.heightCm / 100).toFixed(2)} m · Used for BMI & AI context`
                : 'Enter height in cm'}
            </p>
          </div>

          {/* 2. Weight */}
          <div className="bg-white border border-[#E7DDD7] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-weight-kg"
                className="text-xs font-medium text-[#685859]"
              >
                Weight
              </label>
              <span className="text-[11px] font-mono text-[#8A797A]">
                Editable · kg
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <input
                id="profile-weight-kg"
                type="number"
                min={25}
                max={250}
                step={0.1}
                value={userProfile.weightKg || ''}
                onChange={(e) =>
                  onUpdateProfile({
                    ...userProfile,
                    weightKg: Number(e.target.value) || 0,
                  })
                }
                className="w-28 px-2.5 py-1.5 text-2xl font-semibold font-mono tabular-nums text-[#2D2223] bg-[#FBF8F6] border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
              <span className="text-sm font-mono text-[#685859]">kg</span>
            </div>
            <p className="text-xs text-[#685859] font-mono tabular-nums">
              {userProfile.weightKg > 0
                ? `${Math.round(userProfile.weightKg * 2.20462)} lb approx.`
                : 'Enter weight in kg'}
            </p>
          </div>

          {/* 3. BMI Calculation */}
          <div className="bg-white border border-[#E7DDD7] rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#685859]">
                BMI Calculation
              </span>
              <span className="text-[11px] font-mono text-[#8C3B56]">
                Auto-computed
              </span>
            </div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#2D2223] py-1.5">
              {bmiValue !== null ? `${bmiValue}` : '—'}
              <span className="text-sm font-normal text-[#685859] ml-1.5">
                kg/m²
              </span>
            </p>
            <p
              className={`text-xs font-medium ${
                bmiValue !== null && bmiValue >= 18.5 && bmiValue < 25
                  ? 'text-[#356859]'
                  : 'text-[#925814]'
              }`}
            >
              {bmiCategory}
            </p>
          </div>

          {/* 4. Mood (Weather-based with expressive emojis) */}
          <div className="bg-white border border-[#E7DDD7] rounded-xl p-5 flex flex-col justify-between space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#685859]">Mood</span>
              <span className="text-[11px] font-medium text-[#8C3B56] whitespace-nowrap">
                {selectedMood.emoji} {selectedMood.label}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Today's weather mood"
              className="grid grid-cols-2 gap-1.5"
            >
              {MOOD_WEATHER_OPTIONS.map((option) => {
                const active = userProfile.mood === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() =>
                      onUpdateProfile({ ...userProfile, mood: option.id })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs rounded-lg border transition-all duration-150 active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] ${
                      active
                        ? MOOD_ACTIVE_STYLES[option.id]
                        : 'bg-[#FBF8F6] border-[#E7DDD7] text-[#685859] hover:border-[#CBB9B2] hover:text-[#2D2223]'
                    }`}
                  >
                    <span className="text-sm leading-none" aria-hidden="true">
                      {option.emoji}
                    </span>
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>

            <p
              className="text-[11px] text-[#685859] truncate"
              title={selectedMood.vibeNote}
            >
              {selectedMood.vibeNote}
            </p>
          </div>
        </div>

        {/* Inline confirmation + optional memo after tapping Quick Note */}
        {quickNotePanelOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveQuickNoteSnapshot(quickNoteMemo);
            }}
            className="bg-[#F2F7F5] border border-[#C8DDD5] rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 text-[#2D2223]">
              <CheckCircle2
                className="w-4 h-4 text-[#356859] shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-[#356859]">
                  {quickNoteMergedFlag
                    ? 'Merged into today’s log'
                    : 'Quick Note saved'}
                </strong>{' '}
                <span className="text-[#685859] font-mono tabular-nums">
                  ({todayIso} · {userProfile.heightCm} cm ·{' '}
                  {userProfile.weightKg} kg · BMI {bmiValue ?? '—'} ·{' '}
                  {selectedMood.emoji} {selectedMood.label})
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 flex-1 lg:max-w-md justify-end">
              <input
                type="text"
                maxLength={240}
                value={quickNoteMemo}
                onChange={(e) => setQuickNoteMemo(e.target.value)}
                placeholder="Optional memo for today (e.g. felt rested, extra tea)..."
                className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#C8DDD5] rounded-md focus:outline-none focus:ring-2 focus:ring-[#356859]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#356859] rounded-md hover:bg-[#2A5347] whitespace-nowrap shrink-0"
              >
                Update
              </button>
              <button
                type="button"
                onClick={() => setQuickNotePanelOpen(false)}
                aria-label="Close quick note notice"
                className="p-1 text-[#685859] hover:text-[#2D2223] rounded"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {/* Collapsible Saved Quick Notes strip */}
        {showSavedQuickNotes && savedQuickNotes.length > 0 && (
          <div className="bg-white border border-[#E7DDD7] rounded-xl px-4 py-3 space-y-2">
            <div className="flex items-center justify-between text-xs border-b border-[#E7DDD7] pb-2">
              <span className="font-semibold text-[#2D2223]">
                Saved Quick Notes (auto-merged with same-day entries)
              </span>
              <button
                type="button"
                onClick={() => setShowSavedQuickNotes(false)}
                className="text-[#8A797A] hover:text-[#2D2223]"
              >
                Hide
              </button>
            </div>
            <ul className="divide-y divide-[#E7DDD7] max-h-44 overflow-y-auto">
              {savedQuickNotes.map((qn) => {
                const moodOpt = getMoodOption(qn.mood);
                return (
                  <li
                    key={qn.id}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums font-medium text-[#2D2223]">
                        {qn.date}
                      </span>
                      <span className="text-[#8A797A]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#8C3B56] font-medium whitespace-nowrap">
                        {moodOpt.emoji} {moodOpt.label}
                      </span>
                      <span className="text-[#8A797A]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#685859] truncate">
                        {qn.quickNote || qn.summary}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(qn.id)}
                      aria-label={`Delete quick note from ${qn.date}`}
                      className="text-[#8A797A] hover:text-[#9E2A4B] p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Monthly Daily Records Module (Directly Beneath the 4 Main Data Sections) */}
      <section
        id="daily-record-input-window"
        aria-label="Monthly Daily Records and Quick Input Window"
        className="bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-5 scroll-mt-20"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E7DDD7] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#2D2223]">
              Monthly Daily Records · Food, Exercise, Discomfort &amp; Menstrual
            </h2>
            <p className="text-xs text-[#685859] mt-0.5">
              Same-day Quick Notes merge automatically. Click the pencil icon on any card to edit, or open the calendar for a monthly view.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!showCalendar && selectedMonth !== 'all') {
                  setCalendarMonth(selectedMonth);
                } else if (
                  !showCalendar &&
                  availableMonths.length > 0 &&
                  !entries.some((e) => e.date.startsWith(calendarMonth))
                ) {
                  setCalendarMonth(availableMonths[availableMonths.length - 1]);
                }
                setShowCalendar((prev) => !prev);
              }}
              aria-pressed={showCalendar}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                showCalendar
                  ? 'bg-[#FDF4F6] text-[#8C3B56] border-[#8C3B56]'
                  : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:bg-[#FBF8F6]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showCalendar ? 'Hide Calendar' : 'Calendar'}</span>
            </button>

            <div
              role="group"
              aria-label="Filter by month"
              className="inline-flex items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg"
            >
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedMonth === 'all'
                    ? 'bg-white text-[#2D2223] shadow-xs'
                    : 'text-[#685859] hover:text-[#2D2223]'
                }`}
              >
                All Months
              </button>
              {availableMonths.map((ym) => (
                <button
                  key={ym}
                  type="button"
                  onClick={() => {
                    setSelectedMonth(ym);
                    setCalendarMonth(ym);
                  }}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedMonth === ym
                      ? 'bg-white text-[#2D2223] shadow-xs'
                      : 'text-[#685859] hover:text-[#2D2223]'
                  }`}
                >
                  {ym}
                </button>
              ))}
            </div>

            <div
              role="tablist"
              aria-label="Daily record sub-sections"
              className="inline-flex items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg"
            >
              {(
                [
                  ['all', 'All 4'],
                  ['food', 'Food'],
                  ['exercise', 'Exercise'],
                  ['discomfort', 'Discomfort'],
                  ['menstrual', 'Menstrual'],
                ] as Array<[DailySubSectionFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={subSectionFilter === key}
                  onClick={() => setSubSectionFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    subSectionFilter === key
                      ? 'bg-white text-[#8C3B56] shadow-xs'
                      : 'text-[#685859] hover:text-[#2D2223]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Optional Visual Monthly Mood & Cycle Calendar */}
        {showCalendar && (
          <MonthlyCalendarStrip
            entries={entries}
            monthYm={calendarMonth}
            selectedDate={dailyDate}
            estimatedNextStartDate={estimatedNextStartDate}
            onChangeMonth={(nextYm) => setCalendarMonth(nextYm)}
            onSelectDate={handleCalendarSelectDate}
          />
        )}

        {/* Inline Daily Record Data Input Window with Brief Description & Edit Support */}
        <form
          onSubmit={handleSaveDailyRecord}
          className={`border rounded-xl p-5 space-y-4 transition-colors ${
            editingDailyId
              ? 'bg-[#FDF4F6]/70 border-[#D8A7B8]'
              : 'bg-[#FBF8F6] border-[#E7DDD7]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#2D2223]">
                {editingDailyId
                  ? `Editing Record · ${dailyDate}`
                  : 'Daily Record Input Window'}
              </h3>
              <p className="text-xs text-[#685859] mt-0.5">
                {editingDailyId
                  ? 'Update any field below and click Save Changes, or cancel to start a fresh entry.'
                  : 'Fill in any field you like—one, two, or all four. Leave Menstrual Period off if you are not on your period today.'}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {editingDailyId && (
                <button
                  type="button"
                  onClick={() => resetDailyForm(todayIso)}
                  className="text-xs font-medium text-[#685859] hover:text-[#2D2223] underline underline-offset-4 whitespace-nowrap"
                >
                  Cancel edit
                </button>
              )}
              {dailySavedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#356859]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {dailySavedNotice}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="daily-food-input"
                className="block text-xs font-medium text-[#8C3B56] mb-1"
              >
                1. Food Record
              </label>
              <textarea
                ref={foodInputRef}
                id="daily-food-input"
                rows={2}
                value={dailyFood}
                onChange={(e) => setDailyFood(e.target.value)}
                placeholder="Meals, protein/iron intake, snacks, water (e.g., oatmeal, spinach salmon bowl, 1.8L water)..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            <div>
              <label
                htmlFor="daily-exercise-input"
                className="block text-xs font-medium text-[#356859] mb-1"
              >
                2. Exercise Record
              </label>
              <textarea
                id="daily-exercise-input"
                rows={2}
                value={dailyExercise}
                onChange={(e) => setDailyExercise(e.target.value)}
                placeholder="Workout, walking, stretching, duration or rest day (e.g., 30 min brisk walk, light yoga)..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            <div>
              <label
                htmlFor="daily-discomfort-input"
                className="block text-xs font-medium text-[#925814] mb-1"
              >
                3. Physical Discomfort Symptoms
              </label>
              <textarea
                id="daily-discomfort-input"
                rows={2}
                value={dailyDiscomfort}
                onChange={(e) => setDailyDiscomfort(e.target.value)}
                placeholder="Cramps, headache, bloating, fatigue timing or severity (e.g., mild afternoon fatigue, lower back ache)..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>
          </div>

          {/* 4. Optional Menstrual Period Record (Simple, concise, smart Day suggestion) */}
          <div
            className={`rounded-lg border px-4 py-3 transition-colors space-y-3 ${
              isOnPeriod
                ? 'bg-[#FDF4F6] border-[#E5C5D0]'
                : 'bg-white border-[#E7DDD7]'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs">
                <Droplets
                  className="w-4 h-4 text-[#8C3B56] shrink-0"
                  aria-hidden="true"
                />
                <span className="font-medium text-[#8C3B56]">
                  4. Menstrual Period Record
                </span>
                <span
                  className="text-[#8A797A] hidden sm:inline"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="text-[#685859] hidden sm:inline">
                  Optional — leave off if not on your period
                </span>
              </div>

              <div
                role="group"
                aria-label="Menstrual period status"
                className="inline-flex items-center gap-1 p-0.5 bg-[#F4EDE9] rounded-md self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => handleTogglePeriodOn(false)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    !isOnPeriod
                      ? 'bg-white text-[#2D2223] shadow-xs'
                      : 'text-[#685859] hover:text-[#2D2223]'
                  }`}
                >
                  Not on period
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePeriodOn(true)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    isOnPeriod
                      ? 'bg-[#8C3B56] text-white shadow-xs'
                      : 'text-[#685859] hover:text-[#2D2223]'
                  }`}
                >
                  On my period
                </button>
              </div>
            </div>

            {isOnPeriod && (
              <div className="pt-2 border-t border-[#E9CFD7] space-y-2">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  {/* Flow selector */}
                  <div className="lg:col-span-4 space-y-1">
                    <span className="block text-[11px] font-medium text-[#685859]">
                      Flow Level
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {PERIOD_FLOW_OPTIONS.map((level) => {
                        const active = periodFlow === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setPeriodFlow(level)}
                            className={`py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#8C3B56] text-white border-[#8C3B56]'
                                : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:border-[#8C3B56]'
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cycle Day + Start Date */}
                  <div className="lg:col-span-3 flex items-end gap-2">
                    <div className="w-20 space-y-1">
                      <label
                        htmlFor="period-day-input"
                        className="block text-[11px] font-medium text-[#685859]"
                      >
                        Period Day
                      </label>
                      <input
                        id="period-day-input"
                        type="number"
                        min={1}
                        max={15}
                        value={periodDay}
                        onChange={(e) => {
                          setPeriodDay(
                            Math.max(1, Math.min(15, Number(e.target.value) || 1))
                          );
                          setPeriodDayHint(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                      />
                    </div>
                    <label className="flex items-center gap-1.5 py-1.5 text-xs text-[#2D2223] cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={periodDay === 1}
                        onChange={(e) => {
                          setPeriodDay(e.target.checked ? 1 : 2);
                          setPeriodDayHint(null);
                        }}
                        className="h-3.5 w-3.5 rounded border-[#DFD2CB] text-[#8C3B56] focus:ring-[#8C3B56]"
                      />
                      <span>Day 1 start</span>
                    </label>
                  </div>

                  {/* Simple note */}
                  <div className="lg:col-span-5 space-y-1">
                    <label
                      htmlFor="period-note-input"
                      className="block text-[11px] font-medium text-[#685859]"
                    >
                      Note (optional) · Syncs to All Records → Menstrual
                    </label>
                    <input
                      ref={periodNoteInputRef}
                      id="period-note-input"
                      type="text"
                      maxLength={300}
                      value={periodNote}
                      onChange={(e) => setPeriodNote(e.target.value)}
                      placeholder="e.g., Mild morning cramps, heating pad helped..."
                      className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                    />
                  </div>
                </div>
                {periodDayHint && (
                  <p className="text-[11px] text-[#8C3B56] font-mono tabular-nums">
                    {periodDayHint}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="daily-date-input"
                  className="text-xs font-medium text-[#685859]"
                >
                  Date
                </label>
                <input
                  id="daily-date-input"
                  type="date"
                  value={dailyDate}
                  onChange={(e) => handleChangeDailyDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="daily-energy-input"
                  className="text-xs font-medium text-[#685859]"
                >
                  Energy
                </label>
                <select
                  id="daily-energy-input"
                  value={dailyEnergy}
                  onChange={(e) => setDailyEnergy(Number(e.target.value))}
                  className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                >
                  <option value={1}>1/5</option>
                  <option value={2}>2/5</option>
                  <option value={3}>3/5</option>
                  <option value={4}>4/5</option>
                  <option value={5}>5/5</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="daily-sleep-input"
                  className="text-xs font-medium text-[#685859]"
                >
                  Sleep (h)
                </label>
                <input
                  id="daily-sleep-input"
                  type="number"
                  step="0.5"
                  min={0}
                  max={16}
                  value={dailySleep}
                  onChange={(e) => setDailySleep(e.target.value)}
                  className="w-16 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_DISCOMFORT_TAGS.map((tag) => {
                  const active = dailySymptoms.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleQuickTag(tag)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#8C3B56] text-white border-[#8C3B56]'
                          : 'bg-white text-[#685859] border-[#DFD2CB] hover:text-[#2D2223]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSaveDailyRecord}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {editingDailyId
                  ? 'Save Changes'
                  : isOnPeriod
                    ? 'Save Daily + Period'
                    : 'Save Daily Record'}
              </span>
            </button>
          </div>
        </form>

        {/* 4 Split Daily Record Sub-Sections */}
        <div
          className={`grid gap-4 ${
            subSectionFilter === 'all'
              ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
              : 'grid-cols-1'
          }`}
        >
          {/* Sub-section 1: Food Record */}
          {(subSectionFilter === 'all' || subSectionFilter === 'food') && (
            <div className="border border-[#E7DDD7] rounded-xl bg-[#FBF8F6] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E7DDD7] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Utensils
                    className="w-4 h-4 text-[#8C3B56] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-[#2D2223] truncate">
                    1. Food Record
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#685859] shrink-0">
                  {foodRecords.length} logs
                </span>
              </div>
              {foodRecords.length === 0 ? (
                <p className="text-xs text-[#685859] py-2">
                  No food logs recorded for this period yet.
                </p>
              ) : (
                <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {foodRecords.map((item) => (
                    <li
                      key={`food-${item.id}`}
                      className="p-3 rounded-lg border bg-white border-[#E7DDD7] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#8A797A]">
                        <span>
                          {item.date} · CD {item.cycleDay ?? '—'}
                          {item.mood
                            ? ` ${getMoodOption(item.mood).emoji}`
                            : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(item.category === 'daily_state' ||
                            item.category === 'menstrual') && (
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(item)}
                              aria-label={`Edit record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#2D2223]"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                          {item.category === 'daily_state' && (
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(item.id)}
                              aria-label={`Delete daily record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#9E2A4B]"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[#2D2223] leading-relaxed">
                        {item.foodRecord}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Sub-section 2: Exercise Record */}
          {(subSectionFilter === 'all' || subSectionFilter === 'exercise') && (
            <div className="border border-[#E7DDD7] rounded-xl bg-[#FBF8F6] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E7DDD7] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity
                    className="w-4 h-4 text-[#356859] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-[#2D2223] truncate">
                    2. Exercise Record
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#685859] shrink-0">
                  {exerciseRecords.length} logs
                </span>
              </div>
              {exerciseRecords.length === 0 ? (
                <p className="text-xs text-[#685859] py-2">
                  No exercise logs recorded for this period yet.
                </p>
              ) : (
                <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {exerciseRecords.map((item) => (
                    <li
                      key={`ex-${item.id}`}
                      className="p-3 rounded-lg border bg-white border-[#E7DDD7] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#8A797A]">
                        <span>
                          {item.date} · E{item.energy ?? '—'}/5
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(item.category === 'daily_state' ||
                            item.category === 'menstrual') && (
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(item)}
                              aria-label={`Edit record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#2D2223]"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                          {item.category === 'daily_state' && (
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(item.id)}
                              aria-label={`Delete daily record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#9E2A4B]"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[#2D2223] leading-relaxed">
                        {item.exerciseRecord}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Sub-section 3: Physical Discomfort Symptoms */}
          {(subSectionFilter === 'all' ||
            subSectionFilter === 'discomfort') && (
            <div className="border border-[#E7DDD7] rounded-xl bg-[#FBF8F6] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E7DDD7] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle
                    className="w-4 h-4 text-[#925814] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-[#2D2223] truncate">
                    3. Discomfort
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#685859] shrink-0">
                  {discomfortRecords.length} logs
                </span>
              </div>
              {discomfortRecords.length === 0 ? (
                <p className="text-xs text-[#685859] py-2">
                  No physical discomfort symptoms recorded for this period.
                </p>
              ) : (
                <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {discomfortRecords.map((item) => (
                    <li
                      key={`sym-${item.id}`}
                      className="p-3 rounded-lg border bg-white border-[#E7DDD7] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#8A797A]">
                        <span>
                          {item.date} · CD {item.cycleDay ?? '—'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(item.category === 'daily_state' ||
                            item.category === 'menstrual') && (
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(item)}
                              aria-label={`Edit record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#2D2223]"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                          {item.category === 'daily_state' && (
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(item.id)}
                              aria-label={`Delete daily record from ${item.date}`}
                              className="text-[#8A797A] hover:text-[#9E2A4B]"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      {item.symptoms.length > 0 && (
                        <p className="font-semibold text-[#8C3B56]">
                          {item.symptoms.join(' · ')}
                        </p>
                      )}
                      {item.discomfortNotes && (
                        <p className="text-[#2D2223] leading-relaxed">
                          {item.discomfortNotes}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Sub-section 4: Menstrual Period Record (Data source for All Records → Menstrual) */}
          {(subSectionFilter === 'all' ||
            subSectionFilter === 'menstrual') && (
            <div className="border border-[#E9CFD7] rounded-xl bg-[#FDF4F6]/60 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E9CFD7] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Droplets
                    className="w-4 h-4 text-[#8C3B56] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-[#2D2223] truncate">
                    4. Menstrual Period
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#8C3B56] shrink-0">
                  {menstrualRecords.length} logs
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#685859]">
                <span className="font-mono tabular-nums truncate">
                  {estimatedNextStartDate
                    ? `Est. next ~${estimatedNextStartDate.slice(5)}`
                    : 'Syncs to All Records'}
                </span>
                <button
                  type="button"
                  onClick={handleOpenPeriodQuickLog}
                  className="font-medium text-[#8C3B56] hover:underline whitespace-nowrap shrink-0"
                >
                  + Log period
                </button>
              </div>

              {menstrualRecords.length === 0 ? (
                <p className="text-xs text-[#685859] py-2">
                  No period days logged here yet. Leave blank when not menstruating.
                </p>
              ) : (
                <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {menstrualRecords.map((item) => (
                    <li
                      key={`men-${item.id}`}
                      className="p-3 rounded-lg border bg-white border-[#E9CFD7] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#8A797A]">
                        <span>
                          {item.date} · D{item.cycleDay ?? '—'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={flowTextColor(item.flowLevel)}>
                            {item.flowLevel ?? 'Logged'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStartInlineEdit(item)}
                            aria-label={`Edit menstrual log from ${item.date}`}
                            className="text-[#8A797A] hover:text-[#2D2223]"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(item.id)}
                            aria-label={`Delete menstrual log from ${item.date}`}
                            className="text-[#8A797A] hover:text-[#9E2A4B]"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {item.cycleDay === 1 && (
                        <p className="text-[11px] font-medium text-[#8C3B56]">
                          Cycle onset (Day 1)
                        </p>
                      )}
                      <p className="text-[#2D2223] leading-relaxed">
                        {item.periodNotes || item.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      {/* All Records Module (Menstrual sourced from Monthly Daily Records, Checkups & Labs, Medical Records) */}
      <section
        aria-label="All Clinical & Cycle Records"
        className="bg-white border border-[#E7DDD7] rounded-xl overflow-hidden"
      >
        <div className="p-5 border-b border-[#E7DDD7] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2D2223]">
                All Records · Menstrual, Checkups &amp; Labs, and Medical Records
              </h2>
              <p className="text-xs text-[#685859] mt-0.5">
                Menstrual entries are populated automatically from section 4 of Monthly Daily Records above. Click the pencil icon to edit any entry.
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Filter clinical records"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg"
            >
              {(
                [
                  ['all', `All Records (${clinicalRecords.length})`],
                  ['menstrual', `Menstrual (${menstrualClinicalCount})`],
                  ['checkup_lab', 'Checkups & Labs'],
                  ['medical_record', 'Medical Records'],
                ] as Array<[FilterMode, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === key
                      ? 'bg-white text-[#2D2223] shadow-xs'
                      : 'text-[#685859] hover:text-[#2D2223]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-4 h-4 text-[#8A797A] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Search diagnosis, meds, labs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FBF8F6] border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>
            <button
              type="button"
              onClick={() => downloadRecordsCSV(entries, userProfile)}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2D2223] bg-white border border-[#DFD2CB] rounded-lg hover:bg-[#FBF8F6] disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onOpenLogModal}
              className="px-3 py-1.5 text-xs font-medium text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg hover:bg-[#F8E6EB] whitespace-nowrap shrink-0"
            >
              + Medical / Lab
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-2.5 py-1.5 text-xs font-medium text-[#685859] hover:text-[#9E2A4B] hover:bg-[#FDF4F6] rounded-lg whitespace-nowrap"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {filteredClinicalRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileText
              className="w-8 h-8 text-[#8A797A] mx-auto"
              aria-hidden="true"
            />
            <h3 className="font-display text-base font-semibold text-[#2D2223]">
              No records match this filter
            </h3>
            <p className="text-sm text-[#685859] max-w-md mx-auto">
              Log a menstrual day in Monthly Daily Records above, add a checkup lab or medical record, or restore the 3-month sample dataset.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {filter === 'menstrual' ? (
                <button
                  type="button"
                  onClick={handleOpenPeriodQuickLog}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45]"
                >
                  Log Menstrual Day Above
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogModal}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45]"
                >
                  Add Medical / Lab Record
                </button>
              )}
              <button
                type="button"
                onClick={onResetSample}
                className="px-4 py-2 text-sm font-medium text-[#2D2223] border border-[#DFD2CB] rounded-lg hover:bg-[#FBF8F6]"
              >
                Load 3-Month Sample
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#E7DDD7]">
            {filteredClinicalRecords.map((entry) => {
              const entryMood = entry.mood ? getMoodOption(entry.mood) : null;
              return (
                <article
                  key={entry.id}
                  className="p-5 hover:bg-[#FBF8F6] transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#8A797A]">
                        <span className="font-mono tabular-nums font-medium text-[#2D2223]">
                          {entry.date}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{entry.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#8C3B56] font-medium">
                          {CATEGORY_LABELS[entry.category]}
                        </span>
                        {entry.cycleDay && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Cycle Day {entry.cycleDay} (
                              {entry.cyclePhase ?? 'Unmapped'})
                            </span>
                          </>
                        )}
                        {entry.flowLevel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={flowTextColor(entry.flowLevel)}>
                              Flow: {entry.flowLevel}
                            </span>
                          </>
                        )}
                        {entryMood && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Mood: {entryMood.emoji} {entryMood.label}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>Source: {entry.source}</span>
                        {entry.unitsSummary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Units: {entry.unitsSummary}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            entry.missingDataStatus === 'complete'
                              ? 'text-[#356859] font-medium'
                              : 'text-[#925814] font-medium'
                          }
                        >
                          {MISSING_STATUS_TEXT[entry.missingDataStatus]}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-semibold text-[#2D2223]">
                        {entry.title}
                      </h3>

                      <p className="text-sm text-[#685859] leading-relaxed max-w-3xl">
                        {entry.summary}
                      </p>

                      {/* Medical Record Structured Details: Symptoms, Diagnosis Records, Medication Records */}
                      {(entry.category === 'medical_record' ||
                        entry.diagnosisRecord ||
                        entry.medicationRecord) && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 text-xs">
                          <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3">
                            <p className="font-semibold text-[#925814] mb-1">
                              Symptoms
                            </p>
                            <p className="text-[#2D2223] leading-relaxed">
                              {entry.symptoms.length > 0
                                ? entry.symptoms.join(' · ')
                                : 'None listed'}
                              {entry.discomfortNotes
                                ? ` — ${entry.discomfortNotes}`
                                : ''}
                            </p>
                          </div>

                          <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3">
                            <p className="font-semibold text-[#8C3B56] mb-1">
                              Diagnosis Record
                            </p>
                            <p className="text-[#2D2223] leading-relaxed">
                              {entry.diagnosisRecord ||
                                'No clinical diagnosis recorded'}
                            </p>
                          </div>

                          <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3">
                            <p className="font-semibold text-[#356859] mb-1">
                              Medication Record
                            </p>
                            <p className="text-[#2D2223] leading-relaxed">
                              {entry.medicationRecord ||
                                'No medications recorded'}
                            </p>
                          </div>
                        </div>
                      )}

                      {entry.category !== 'medical_record' &&
                        (entry.symptoms.length > 0 ||
                          entry.energy !== undefined ||
                          entry.sleepHours !== undefined) && (
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#685859]">
                            {entry.symptoms.length > 0 && (
                              <span>
                                <strong className="font-medium text-[#2D2223]">
                                  Symptoms:
                                </strong>{' '}
                                {entry.symptoms.join(' · ')}
                              </span>
                            )}
                            {entry.energy !== undefined && (
                              <span className="font-mono tabular-nums">
                                Energy {entry.energy}/5
                              </span>
                            )}
                            {entry.sleepHours !== undefined && (
                              <span className="font-mono tabular-nums">
                                Sleep {entry.sleepHours}h
                              </span>
                            )}
                          </div>
                        )}

                      {entry.labMetrics && entry.labMetrics.length > 0 && (
                        <div className="mt-3 overflow-x-auto border border-[#E7DDD7] rounded-lg max-w-2xl">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#FBF8F6] text-[#685859] border-b border-[#E7DDD7]">
                              <tr>
                                <th className="px-3 py-2 font-medium">
                                  Biomarker
                                </th>
                                <th className="px-3 py-2 font-medium text-right">
                                  Value
                                </th>
                                <th className="px-3 py-2 font-medium">
                                  Reference
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E7DDD7] bg-white">
                              {entry.labMetrics.map((m, idx) => (
                                <tr key={idx}>
                                  <td className="px-3 py-1.5 font-medium text-[#2D2223]">
                                    {m.name}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[#2D2223]">
                                    {m.value} {m.unit}
                                  </td>
                                  <td className="px-3 py-1.5 font-mono tabular-nums text-[#685859]">
                                    {m.referenceRange}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          entry.category === 'menstrual'
                            ? handleStartInlineEdit(entry)
                            : onEditClinicalEntry(entry)
                        }
                        aria-label={`Edit ${entry.title}`}
                        className="p-2 text-[#8A797A] hover:text-[#2D2223] hover:bg-[#F4EDE9] rounded-lg transition-colors"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="p-2 text-[#8A797A] hover:text-[#9E2A4B] hover:bg-[#FDF4F6] rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Lightweight Data Protection Tip, Portable Backup/Restore & Reset Sample */}
      <section
        aria-label="Data Protection Tip and Backup Controls"
        className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl px-5 py-3.5 space-y-2 text-xs text-[#685859]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info
              className="w-4 h-4 text-[#8C3B56] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>
              <strong className="font-semibold text-[#2D2223]">
                Data protection tip:
              </strong>{' '}
              Records are saved locally in your browser and PII is masked before any AI summary runs. Download a backup anytime to keep your history portable.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadBackupJSON(entries, userProfile, reminder)
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2D2223] hover:text-[#8C3B56] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Backup JSON</span>
            </button>
            <button
              type="button"
              onClick={() => restoreFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2D2223] hover:text-[#8C3B56] whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore</span>
            </button>
            <input
              ref={restoreFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreFileChange}
              className="sr-only"
              aria-label="Restore TellWell JSON backup file"
            />
            <span className="text-[#DFD2CB]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onResetSample}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2D2223] hover:text-[#8C3B56] underline underline-offset-4 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Sample</span>
            </button>
          </div>
        </div>
        {backupNotice && (
          <p
            role="status"
            className={`text-xs font-medium pl-6 ${
              backupNotice.type === 'ok' ? 'text-[#356859]' : 'text-[#8C3B56]'
            }`}
          >
            {backupNotice.text}
          </p>
        )}
      </section>
    </div>
  );
};
