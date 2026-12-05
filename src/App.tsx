import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { runDeterministicRules } from '../shared/rulesEngine.ts';
import {
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_USER_PROFILE,
  SAMPLE_TIMELINE_ENTRIES,
} from '../shared/sampleData.ts';
import type {
  AuditLogEntry,
  DailyReminderSettings,
  DetailedDoctorReport,
  EvaluationLogEntry,
  MoodWeather,
  PatternReport,
  TimelineEntry,
  UsageLogEntry,
  UserBaselineProfile,
} from '../shared/types.ts';
import { AdvisoryChatWidget } from './components/AdvisoryChatWidget.tsx';
import { DoctorConsultView } from './components/DoctorConsultView.tsx';
import { LogEntryModal } from './components/LogEntryModal.tsx';
import { PatternReportView } from './components/PatternReportView.tsx';
import { SafeguardsView } from './components/SafeguardsView.tsx';
import { TimelineView } from './components/TimelineView.tsx';
import { MobileBottomNav, TopBar, type ActiveTab } from './components/TopBar.tsx';

const STORAGE_KEY = 'cycleledger_timeline_entries_v4';
const PROFILE_STORAGE_KEY = 'cycleledger_user_profile_v2';
const REMINDER_STORAGE_KEY = 'cycleledger_daily_reminder_v1';

const VALID_MOODS: MoodWeather[] = [
  'sunny',
  'cloudy',
  'light_rain',
  'stormy',
];

function getLatestMenstrualStartDate(
  entries: TimelineEntry[],
  fallback: string
): string {
  const dayOneStarts = entries
    .filter(
      (e) =>
        e.category === 'menstrual' &&
        (e.cycleDay === 1 || /day\s*1|start|onset/i.test(e.title))
    )
    .map((e) => e.date)
    .sort();
  if (dayOneStarts.length > 0) {
    return dayOneStarts[dayOneStarts.length - 1];
  }
  const anyMenstrual = entries
    .filter((e) => e.category === 'menstrual')
    .map((e) => e.date)
    .sort();
  return anyMenstrual.length > 0
    ? anyMenstrual[anyMenstrual.length - 1]
    : fallback;
}

function loadInitialEntries(): TimelineEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as TimelineEntry[]).map((e) => ({
          ...e,
          category:
            (e.category as string) === 'illness_episode'
              ? 'medical_record'
              : e.category,
          confirmed: true,
        }));
      }
    }
  } catch {
    // Fallback to default 3-month sample
  }
  return SAMPLE_TIMELINE_ENTRIES;
}

function loadInitialProfile(): UserBaselineProfile {
  try {
    const raw =
      localStorage.getItem(PROFILE_STORAGE_KEY) ??
      localStorage.getItem('cycleledger_user_profile_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserBaselineProfile>;
      if (
        parsed &&
        typeof parsed.heightCm === 'number' &&
        typeof parsed.weightKg === 'number'
      ) {
        const mood: MoodWeather = VALID_MOODS.includes(
          parsed.mood as MoodWeather
        )
          ? (parsed.mood as MoodWeather)
          : DEFAULT_USER_PROFILE.mood;
        return {
          heightCm: parsed.heightCm,
          weightKg: parsed.weightKg,
          mood,
          menstrualStartDate:
            typeof parsed.menstrualStartDate === 'string'
              ? parsed.menstrualStartDate
              : DEFAULT_USER_PROFILE.menstrualStartDate,
        };
      }
    }
  } catch {
    // Fallback to default profile
  }
  return DEFAULT_USER_PROFILE;
}

function loadInitialReminder(): DailyReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyReminderSettings>;
      if (parsed && typeof parsed.time === 'string') {
        return {
          enabled: Boolean(parsed.enabled),
          time: /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : '21:00',
          days:
            Array.isArray(parsed.days) && parsed.days.length > 0
              ? parsed.days.filter(
                  (d) => typeof d === 'number' && d >= 0 && d <= 6
                )
              : [0, 1, 2, 3, 4, 5, 6],
          note:
            typeof parsed.note === 'string' && parsed.note.trim()
              ? parsed.note
              : DEFAULT_REMINDER_SETTINGS.note,
          browserNotifications: Boolean(parsed.browserNotifications),
        };
      }
    }
  } catch {
    // Fallback to default reminder settings
  }
  return DEFAULT_REMINDER_SETTINGS;
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Audio playback may be restricted until user interaction
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('hub');
  const [entries, setEntries] = useState<TimelineEntry[]>(loadInitialEntries);
  const [userProfile, setUserProfile] =
    useState<UserBaselineProfile>(loadInitialProfile);
  const [reminder, setReminder] =
    useState<DailyReminderSettings>(loadInitialReminder);
  const [activeReminderBanner, setActiveReminderBanner] = useState<{
    time: string;
    note: string;
  } | null>(null);
  const lastFiredKeyRef = useRef<string>('');

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimelineEntry | null>(null);
  const [latestReport, setLatestReport] = useState<PatternReport | null>(null);
  const [detailedReport, setDetailedReport] =
    useState<DetailedDoctorReport | null>(null);

  const [systemPromptPreview, setSystemPromptPreview] = useState('');
  const [usageLogs, setUsageLogs] = useState<UsageLogEntry[]>([]);
  const [evaluationLogs, setEvaluationLogs] = useState<EvaluationLogEntry[]>(
    []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota errors
    }
  }, [entries]);

  // Keep userProfile.menstrualStartDate automatically synced from logged menstrual records
  useEffect(() => {
    const derivedStart = getLatestMenstrualStartDate(
      entries,
      userProfile.menstrualStartDate
    );
    if (derivedStart !== userProfile.menstrualStartDate) {
      setUserProfile((prev) => ({ ...prev, menstrualStartDate: derivedStart }));
    }
  }, [entries, userProfile.menstrualStartDate]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(userProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(reminder));
    } catch {
      // Ignore storage quota errors
    }
  }, [reminder]);

  const fireReminderNotification = useCallback(
    (settings: DailyReminderSettings) => {
      setActiveReminderBanner({ time: settings.time, note: settings.note });
      playGentleChime();
      if (
        settings.browserNotifications &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification('TellWell Daily Check-In', {
            body: settings.note,
          });
        } catch {
          // Ignore browser notification errors in sandboxed iframes
        }
      }
    },
    []
  );

  // Check every 20 seconds whether the scheduled daily reminder should fire
  useEffect(() => {
    if (!reminder.enabled) return;
    const checkSchedule = () => {
      const now = new Date();
      const dayOfWeek = now.getDay();
      if (!reminder.days.includes(dayOfWeek)) return;
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHHMM = `${hh}:${mm}`;
      const fireKey = `${now.toISOString().slice(0, 10)}-${currentHHMM}`;
      if (currentHHMM === reminder.time && lastFiredKeyRef.current !== fireKey) {
        lastFiredKeyRef.current = fireKey;
        fireReminderNotification(reminder);
      }
    };
    checkSchedule();
    const timer = window.setInterval(checkSchedule, 20000);
    return () => window.clearInterval(timer);
  }, [reminder, fireReminderNotification]);

  const fetchGovernanceLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/governance');
      if (!res.ok) return;
      const data = await res.json();
      setSystemPromptPreview(data.systemPromptPreview ?? '');
      setUsageLogs(data.usageLogs ?? []);
      setEvaluationLogs(data.evaluationLogs ?? []);
      setAuditLogs(data.auditLogs ?? []);
    } catch {
      // Ignore transient load errors
    }
  }, []);

  useEffect(() => {
    fetchGovernanceLogs();
  }, [fetchGovernanceLogs]);

  const deterministicSummary = useMemo(
    () => runDeterministicRules(entries),
    [entries]
  );

  const handleToggleConfirm = (id: string) => {
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== id) return entry;
        const nextConfirmed = !entry.confirmed;
        return {
          ...entry,
          confirmed: nextConfirmed,
          confirmedAt: nextConfirmed ? new Date().toISOString() : undefined,
        };
      })
    );
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleAddEntry = (entry: TimelineEntry) => {
    setEntries((prev) => {
      const existingIndex = prev.findIndex((e) => e.id === entry.id);
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = { ...entry, confirmed: true };
        return next;
      }
      return [{ ...entry, confirmed: true }, ...prev];
    });
  };

  const handleResetSample = () => {
    setEntries(SAMPLE_TIMELINE_ENTRIES);
    setUserProfile(DEFAULT_USER_PROFILE);
    setLatestReport(null);
    setDetailedReport(null);
  };

  const handleClearAll = () => {
    setEntries([]);
    setLatestReport(null);
    setDetailedReport(null);
  };

  const handleRestoreBackup = (data: {
    entries: TimelineEntry[];
    userProfile?: UserBaselineProfile;
    reminder?: DailyReminderSettings;
  }) => {
    setEntries(data.entries);
    if (data.userProfile) setUserProfile(data.userProfile);
    if (data.reminder) setReminder(data.reminder);
    setLatestReport(null);
    setDetailedReport(null);
  };

  const handleOpenNewModal = () => {
    setEditingEntry(null);
    setIsLogModalOpen(true);
  };

  const handleEditClinicalEntry = (entry: TimelineEntry) => {
    setEditingEntry(entry);
    setIsLogModalOpen(true);
  };

  const handleJumpToDailyInput = () => {
    setActiveTab('hub');
    setActiveReminderBanner(null);
    window.setTimeout(() => {
      const el = document.getElementById('daily-record-input-window');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F5] text-[#2D2223]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenLogModal={handleOpenNewModal}
      />

      {activeReminderBanner && (
        <div
          role="status"
          className="no-print bg-[#FDF4F6] border-b border-[#E9CFD7]"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 text-[#2D2223]">
              <BellRing
                className="w-4 h-4 text-[#8C3B56] shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-[#8C3B56] font-mono tabular-nums">
                  {activeReminderBanner.time} Reminder ·
                </strong>{' '}
                {activeReminderBanner.note}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleJumpToDailyInput}
                className="px-3 py-1 text-xs font-medium text-white bg-[#8C3B56] rounded-md hover:bg-[#742E45] whitespace-nowrap"
              >
                Log Now
              </button>
              <button
                type="button"
                onClick={() => setActiveReminderBanner(null)}
                aria-label="Dismiss reminder alert"
                className="p-1 text-[#685859] hover:text-[#2D2223] rounded-md"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-8">
        {activeTab === 'hub' && (
          <TimelineView
            entries={entries}
            userProfile={userProfile}
            onUpdateProfile={setUserProfile}
            reminder={reminder}
            onUpdateReminder={setReminder}
            onTestReminder={fireReminderNotification}
            deterministicSummary={deterministicSummary}
            onAddEntry={handleAddEntry}
            onEditClinicalEntry={handleEditClinicalEntry}
            onDeleteEntry={handleDeleteEntry}
            onRestoreBackup={handleRestoreBackup}
            onResetSample={handleResetSample}
            onClearAll={handleClearAll}
            onOpenLogModal={handleOpenNewModal}
            onGoToReport={() => setActiveTab('report')}
            onGoToConsult={() => setActiveTab('consult')}
          />
        )}

        {activeTab === 'report' && (
          <PatternReportView
            entries={entries}
            userProfile={userProfile}
            deterministicSummary={deterministicSummary}
            report={latestReport}
            detailedReport={detailedReport}
            onReportGenerated={(rpt) => setLatestReport(rpt)}
            onDetailedReportGenerated={(drpt) => setDetailedReport(drpt)}
            onToggleConfirm={handleToggleConfirm}
            onFeedbackLogged={fetchGovernanceLogs}
          />
        )}

        {activeTab === 'consult' && (
          <DoctorConsultView
            entries={entries}
            userProfile={userProfile}
            deterministicSummary={deterministicSummary}
            onBookingComplete={fetchGovernanceLogs}
          />
        )}

        {activeTab === 'safeguards' && (
          <SafeguardsView
            entries={entries}
            deterministicSummary={deterministicSummary}
            systemPromptPreview={systemPromptPreview}
            usageLogs={usageLogs}
            evaluationLogs={evaluationLogs}
            auditLogs={auditLogs}
            onRefreshLogs={fetchGovernanceLogs}
          />
        )}
      </main>

      <footer className="no-print border-t border-[#E7DDD7] bg-white mt-6 sm:mt-10 pb-16 md:pb-0">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] sm:text-xs text-[#685859]">
          <div className="flex items-baseline gap-2">
            <span className="font-display font-semibold text-[#2D2223]">
              TellWell
            </span>
            <span className="text-[10px] sm:text-[11px] text-[#8A797A]">
              Tell it well, live well.
            </span>
          </div>
          <span className="text-[#8A797A]">
            AI notes are advisory only — use Detailed Report or Doctor Consult for clinician review.
          </span>
        </div>
      </footer>

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <AdvisoryChatWidget
        entries={entries}
        userProfile={userProfile}
        onLogUpdated={fetchGovernanceLogs}
        onNavigateConsult={() => setActiveTab('consult')}
      />

      <LogEntryModal
        isOpen={isLogModalOpen}
        editingEntry={editingEntry}
        onClose={() => {
          setIsLogModalOpen(false);
          setEditingEntry(null);
        }}
        onAddEntry={handleAddEntry}
        onImportParsed={fetchGovernanceLogs}
      />
    </div>
  );
}
