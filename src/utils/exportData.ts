import { calculateBMI, getBMICategory } from '../../shared/rulesEngine.ts';
import { getMoodOption } from '../../shared/sampleData.ts';
import type {
  ConsultationBooking,
  DailyReminderSettings,
  MoodWeather,
  TimelineEntry,
  UserBaselineProfile,
} from '../../shared/types.ts';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadRecordsCSV(
  entries: TimelineEntry[],
  userProfile: UserBaselineProfile
): void {
  const today = new Date().toISOString().slice(0, 10);
  const bmi = calculateBMI(userProfile.heightCm, userProfile.weightKg);
  const moodOpt = getMoodOption(userProfile.mood);

  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const headers = [
    'Date',
    'Record ID',
    'Category',
    'Title',
    'Cycle Day',
    'Cycle Phase',
    'Flow Level',
    'Mood',
    'Energy (1-5)',
    'Sleep (hrs)',
    'Food Record',
    'Exercise Record',
    'Discomfort / Period Notes',
    'Symptoms',
    'Diagnosis Record',
    'Medication Record',
    'Lab Biomarkers',
    'Quick Note / Summary',
    'Source',
  ];

  const metaLine = [
    `TellWell Health Export (${today})`,
    `Height: ${userProfile.heightCm} cm`,
    `Weight: ${userProfile.weightKg} kg`,
    `BMI: ${bmi ?? '—'} kg/m² (${getBMICategory(bmi)})`,
    `Current Mood: ${moodOpt.label}`,
    `Latest Cycle Start: ${userProfile.menstrualStartDate || '—'}`,
  ]
    .map(escapeCsvCell)
    .join(',');

  const rows = sorted.map((e) => {
    const labs =
      e.labMetrics && e.labMetrics.length > 0
        ? e.labMetrics
            .map((m) => `${m.name}: ${m.value} ${m.unit} (ref ${m.referenceRange})`)
            .join('; ')
        : '';
    const notesCombined = [e.discomfortNotes, e.periodNotes]
      .filter(Boolean)
      .join(' | ');
    return [
      e.date,
      e.id,
      e.category,
      e.title,
      e.cycleDay ?? '',
      e.cyclePhase ?? '',
      e.flowLevel ?? '',
      e.mood ? getMoodOption(e.mood).label : '',
      e.energy ?? '',
      e.sleepHours ?? '',
      e.foodRecord ?? '',
      e.exerciseRecord ?? '',
      notesCombined,
      e.symptoms.join('; '),
      e.diagnosisRecord ?? '',
      e.medicationRecord ?? '',
      labs,
      e.quickNote || e.summary,
      e.source,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [metaLine, '', headers.join(','), ...rows].join('\n');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `tellwell-records-${today}.csv`
  );
}

export interface TellWellBackupPayload {
  app: 'TellWell';
  version: number;
  exportedAt: string;
  userProfile: UserBaselineProfile;
  reminder: DailyReminderSettings;
  entries: TimelineEntry[];
}

export function downloadBackupJSON(
  entries: TimelineEntry[],
  userProfile: UserBaselineProfile,
  reminder: DailyReminderSettings
): void {
  const today = new Date().toISOString().slice(0, 10);
  const payload: TellWellBackupPayload = {
    app: 'TellWell',
    version: 1,
    exportedAt: new Date().toISOString(),
    userProfile,
    reminder,
    entries,
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    }),
    `tellwell-backup-${today}.json`
  );
}

const VALID_MOODS: MoodWeather[] = ['sunny', 'cloudy', 'light_rain', 'stormy'];

export function parseBackupJSON(rawText: string): {
  entries: TimelineEntry[];
  userProfile?: UserBaselineProfile;
  reminder?: DailyReminderSettings;
} {
  const parsed = JSON.parse(rawText) as Partial<TellWellBackupPayload>;
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('Invalid backup file: missing health entries array.');
  }

  const normalizedEntries: TimelineEntry[] = parsed.entries
    .filter((item): item is TimelineEntry => Boolean(item && typeof item === 'object'))
    .slice(0, 500)
    .map((e, idx) => ({
      ...e,
      id: typeof e.id === 'string' && e.id.trim() ? e.id : `REC-IMP-${idx}`,
      date:
        typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
          ? e.date
          : new Date().toISOString().slice(0, 10),
      category:
        e.category === 'menstrual' ||
        e.category === 'checkup_lab' ||
        e.category === 'daily_state' ||
        e.category === 'medical_record'
          ? e.category
          : 'daily_state',
      title: typeof e.title === 'string' ? e.title : 'Imported Record',
      summary: typeof e.summary === 'string' ? e.summary : '',
      symptoms: Array.isArray(e.symptoms) ? e.symptoms.map(String) : [],
      source: typeof e.source === 'string' ? e.source : 'Backup Restore',
      missingDataStatus: e.missingDataStatus ?? 'complete',
      confirmed: true,
    }));

  let userProfile: UserBaselineProfile | undefined;
  if (
    parsed.userProfile &&
    typeof parsed.userProfile.heightCm === 'number' &&
    typeof parsed.userProfile.weightKg === 'number'
  ) {
    userProfile = {
      heightCm: parsed.userProfile.heightCm,
      weightKg: parsed.userProfile.weightKg,
      mood: VALID_MOODS.includes(parsed.userProfile.mood as MoodWeather)
        ? parsed.userProfile.mood
        : 'sunny',
      menstrualStartDate:
        typeof parsed.userProfile.menstrualStartDate === 'string'
          ? parsed.userProfile.menstrualStartDate
          : '2026-11-01',
    };
  }

  let reminder: DailyReminderSettings | undefined;
  if (parsed.reminder && typeof parsed.reminder.time === 'string') {
    reminder = {
      enabled: Boolean(parsed.reminder.enabled),
      time: /^\d{2}:\d{2}$/.test(parsed.reminder.time)
        ? parsed.reminder.time
        : '21:00',
      days: Array.isArray(parsed.reminder.days)
        ? parsed.reminder.days.filter((d) => typeof d === 'number' && d >= 0 && d <= 6)
        : [0, 1, 2, 3, 4, 5, 6],
      note:
        typeof parsed.reminder.note === 'string'
          ? parsed.reminder.note
          : 'Time for a 1-minute daily check-in.',
      browserNotifications: Boolean(parsed.reminder.browserNotifications),
    };
  }

  return { entries: normalizedEntries, userProfile, reminder };
}

function escapeICS(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function downloadReminderICS(reminder: DailyReminderSettings): void {
  const [hhStr = '21', mmStr = '00'] = reminder.time.split(':');
  const hh = hhStr.padStart(2, '0');
  const mm = mmStr.padStart(2, '0');

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');

  const endMin = (Number(mm) + 10) % 60;
  const endHr = (Number(hh) + Math.floor((Number(mm) + 10) / 60)) % 24;
  const dtStart = `${y}${m}${d}T${hh}${mm}00`;
  const dtEnd = `${y}${m}${d}T${String(endHr).padStart(2, '0')}${String(endMin).padStart(2, '0')}00`;
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

  const days =
    reminder.days.length > 0 ? reminder.days : [0, 1, 2, 3, 4, 5, 6];
  const rrule =
    days.length === 7
      ? 'FREQ=DAILY'
      : `FREQ=WEEKLY;BYDAY=${days.map((dayIdx) => ICS_DAYS[dayIdx]).join(',')}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TellWell//Daily Health Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:tellwell-daily-reminder-${Date.now()}@tellwell.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `RRULE:${rrule}`,
    'SUMMARY:TellWell Daily Check-In',
    `DESCRIPTION:${escapeICS(reminder.note || 'Tell it well, live well. Log today’s mood, food, movement & cycle.')}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:TellWell Daily Check-In Reminder',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  triggerDownload(
    new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' }),
    'tellwell-daily-reminder.ics'
  );
}

export function downloadConsultICS(booking: ConsultationBooking): void {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const d = String(tomorrow.getDate()).padStart(2, '0');
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TellWell//Doctor Consultation//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${booking.bookingId}@tellwell.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${y}${m}${d}T100000`,
    `DTEND:${y}${m}${d}T103000`,
    `SUMMARY:${escapeICS(`TellWell Consult: ${booking.clinicianName}`)}`,
    `DESCRIPTION:${escapeICS(`${booking.tierName} ($${booking.priceUsd}) · Slot: ${booking.slot} · Booking ID: ${booking.bookingId} · Attached records: ${booking.consentVerified ? booking.attachedConfirmedCount : 0}`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Upcoming TellWell Doctor Consultation in 15 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  triggerDownload(
    new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' }),
    `tellwell-consult-${booking.bookingId}.ics`
  );
}
