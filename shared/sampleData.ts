import type {
  DailyReminderSettings,
  MoodWeather,
  PeerCohortDefinition,
  TimelineEntry,
  UserBaselineProfile,
} from './types.ts';

export interface MoodWeatherOption {
  id: MoodWeather;
  emoji: string;
  label: string;
  tagline: string;
  vibeNote: string;
}

export const MOOD_WEATHER_OPTIONS: MoodWeatherOption[] = [
  {
    id: 'sunny',
    emoji: '☀️',
    label: 'Sunny',
    tagline: 'Bright & upbeat',
    vibeNote: 'Feeling energized, clear, and warm today ✨',
  },
  {
    id: 'cloudy',
    emoji: '☁️',
    label: 'Cloudy',
    tagline: 'Soft & low-key',
    vibeNote: 'Quiet skies — moving at a gentle pace 🫧',
  },
  {
    id: 'light_rain',
    emoji: '🌦️',
    label: 'Light Rain',
    tagline: 'Tender or tired',
    vibeNote: 'Gentle drizzle — tea, rest & comfort 🍵',
  },
  {
    id: 'stormy',
    emoji: '⛈️',
    label: 'Stormy',
    tagline: 'Stressed or heavy',
    vibeNote: 'Passing storm — be extra kind to yourself 🫂',
  },
];

export function getMoodOption(mood?: MoodWeather): MoodWeatherOption {
  return (
    MOOD_WEATHER_OPTIONS.find((m) => m.id === mood) ?? MOOD_WEATHER_OPTIONS[0]
  );
}

export const DEFAULT_REMINDER_SETTINGS: DailyReminderSettings = {
  enabled: false,
  time: '21:00',
  days: [0, 1, 2, 3, 4, 5, 6],
  note: 'Time for a 1-minute daily check-in (mood, meals, movement & period).',
  browserNotifications: false,
};

export const DEFAULT_USER_PROFILE: UserBaselineProfile = {
  heightCm: 164,
  weightKg: 57.5,
  mood: 'sunny',
  menstrualStartDate: '2026-11-01',
};

export const SAMPLE_TIMELINE_ENTRIES: TimelineEntry[] = [
  {
    id: 'REC-2026-09-02',
    date: '2026-09-02',
    category: 'menstrual',
    title: 'Cycle 1 Onset (Day 1)',
    summary:
      'Cycle began on schedule. Moderate flow on Days 1–2 with lower abdominal cramping and mild afternoon fatigue.',
    foodRecord:
      'Warm oatmeal with chia seeds, lentil soup lunch, ginger-chamomile tea, salmon bowl dinner (1.8L water).',
    exerciseRecord: '20 min gentle restorative yoga & light pelvic stretching.',
    discomfortNotes:
      'Lower abdominal cramping (3/5) in morning; mild afternoon heaviness.',
    symptoms: ['Pelvic Cramping', 'Afternoon Fatigue'],
    severity: 3,
    energy: 3,
    sleepHours: 7.0,
    cycleDay: 1,
    cyclePhase: 'Menstrual',
    flowLevel: 'Moderate',
    source: 'Manual Cycle Log',
    unitsSummary: 'Scale 1–5 · Hours · Liters',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-09-02T20:15:00Z',
  },
  {
    id: 'REC-2026-09-08',
    date: '2026-09-08',
    category: 'checkup_lab',
    title: 'Baseline Primary Care Lab Panel',
    summary:
      'Annual preventive blood draw performed fasting at 08:30. Ferritin noted on lower end of reference range; thyroid panel within reference bounds.',
    foodRecord:
      'Fasting until 08:45 blood draw; post-draw egg & spinach toast with orange slices.',
    exerciseRecord: '25 min brisk morning walk after clinic visit.',
    discomfortNotes: 'No physical discomfort; steady energy throughout afternoon.',
    symptoms: [],
    energy: 4,
    sleepHours: 7.5,
    cycleDay: 7,
    cyclePhase: 'Follicular',
    labMetrics: [
      {
        name: 'Ferritin',
        value: 21,
        unit: 'ng/mL',
        referenceRange: '15–150 ng/mL',
      },
      {
        name: 'TSH',
        value: 2.1,
        unit: 'mIU/L',
        referenceRange: '0.4–4.5 mIU/L',
      },
      {
        name: 'Hemoglobin',
        value: 12.6,
        unit: 'g/dL',
        referenceRange: '12.0–15.5 g/dL',
      },
    ],
    source: 'Clinic Lab Portal',
    unitsSummary: 'ng/mL · mIU/L · g/dL',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-09-10T09:10:00Z',
  },
  {
    id: 'REC-2026-09-16',
    date: '2026-09-16',
    category: 'daily_state',
    title: 'Mid-Cycle Steady Energy Check-In',
    mood: 'sunny',
    summary:
      'Completed workout without post-exercise crash. Sleep felt restorative.',
    foodRecord:
      'Greek yogurt + walnuts, grilled chicken quinoa bowl, dark leafy greens + pumpkin seeds, 2.1L water.',
    exerciseRecord:
      '40 min brisk outdoor walk + 25 min moderate dumbbell strength training.',
    discomfortNotes: 'Zero cramping or headache; comfortable digestion.',
    symptoms: [],
    severity: 1,
    energy: 5,
    sleepHours: 7.8,
    cycleDay: 15,
    cyclePhase: 'Ovulatory',
    source: 'Daily Check-In',
    unitsSummary: 'Scale 1–5 · Minutes · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-09-16T21:00:00Z',
  },
  {
    id: 'REC-2026-09-25',
    date: '2026-09-25',
    category: 'daily_state',
    title: 'Late Luteal Energy Dip & Migraine',
    mood: 'stormy',
    summary:
      'Woke with unilateral temple headache and noticeable brain fog by 14:00. Light sensitivity lasted 5 hours.',
    foodRecord:
      'Iced latte + pastry breakfast (skipped protein), takeout noodle lunch, light vegetable soup dinner (1.1L water).',
    exerciseRecord: 'Rest day — skipped planned jog due to migraine.',
    discomfortNotes:
      'Unilateral temple migraine (4/5), afternoon brain fog, lower belly bloating.',
    symptoms: ['Migraine', 'Afternoon Fatigue', 'Bloating'],
    severity: 4,
    energy: 2,
    sleepHours: 6.1,
    cycleDay: 24,
    cyclePhase: 'Luteal',
    source: 'Daily Check-In',
    unitsSummary: 'Scale 1–5 · Hours · Liters',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-09-25T22:05:00Z',
  },
  {
    id: 'REC-2026-10-01',
    date: '2026-10-01',
    category: 'menstrual',
    title: 'Cycle 2 Onset (Day 1)',
    summary:
      '29-day interval from prior cycle. Heavy flow on Day 1–2 requiring more frequent rest; pelvic cramping peaked evening of Day 1.',
    foodRecord:
      'Warm tofu & seaweed broth, lean beef & broccoli rice bowl, warm raspberry leaf tea (1.6L water).',
    exerciseRecord: '15 min gentle floor stretching only; avoided intense cardio.',
    discomfortNotes:
      'Peaking evening pelvic cramping (4/5) and heavy menstrual flow fatigue.',
    symptoms: ['Pelvic Cramping', 'Heavy Flow'],
    severity: 4,
    energy: 2,
    sleepHours: 6.5,
    cycleDay: 1,
    cyclePhase: 'Menstrual',
    flowLevel: 'Heavy',
    source: 'Manual Cycle Log',
    unitsSummary: 'Scale 1–5 · Minutes · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-10-01T19:40:00Z',
  },
  {
    id: 'REC-2026-10-12',
    date: '2026-10-12',
    category: 'medical_record',
    title: 'Urgent Care Visit · Viral Upper Respiratory Infection',
    summary:
      'Evaluated at outpatient clinic for 4-day fever (37.9°C), sore throat, and disrupted sleep. Cleared after 1 week of rest.',
    foodRecord:
      'Low appetite; chicken congee, honey-lemon warm water, steamed pears (1.9L fluids).',
    exerciseRecord: 'Full physical rest (0 min) during fever recovery.',
    discomfortNotes:
      'Low-grade fever (37.9°C), throat soreness, fragmented overnight sleep.',
    diagnosisRecord:
      'Acute viral upper respiratory tract infection (negative rapid strep & COVID-19 test).',
    medicationRecord:
      'Acetaminophen 500mg as needed for fever/aches; isotonic saline throat & nasal rinse.',
    symptoms: ['Low-Grade Fever', 'Sore Throat', 'Sleep Disruption'],
    severity: 3,
    energy: 2,
    sleepHours: 5.8,
    cycleDay: 12,
    cyclePhase: 'Follicular',
    source: 'Outpatient Medical Record',
    unitsSummary: '°C · mg · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-10-15T18:30:00Z',
  },
  {
    id: 'REC-2026-10-26',
    date: '2026-10-26',
    category: 'daily_state',
    title: 'Luteal Brain Fog & Cramping Pre-Onset',
    mood: 'light_rain',
    summary:
      'Recurring late-luteal afternoon exhaustion, bloating, and mild dull pelvic ache 5 days before expected flow.',
    foodRecord:
      'Two morning coffees, late 14:30 sandwich lunch, salty stir-fry dinner (1.2L water).',
    exerciseRecord: '20 min evening walk after dinner (light intensity).',
    discomfortNotes:
      'Afternoon energy crash around 14:30 (4/5), mild temple ache, abdominal bloating.',
    symptoms: ['Afternoon Fatigue', 'Migraine', 'Bloating'],
    severity: 4,
    energy: 2,
    sleepHours: 6.2,
    cycleDay: 26,
    cyclePhase: 'Luteal',
    source: 'Daily Check-In',
    unitsSummary: 'Scale 1–5 · Minutes · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-10-26T21:15:00Z',
  },
  {
    id: 'REC-2026-11-01',
    date: '2026-11-01',
    category: 'menstrual',
    title: 'Cycle 3 Onset (Day 1)',
    summary:
      '31-day interval following mid-October viral illness. Heavy Day 1 flow and cramping moderated slightly with warm hydration and gentle stretching.',
    foodRecord:
      'Iron-fortified buckwheat porridge, spinach & red bean soup, bell pepper snack (vitamin C), 2.0L warm water.',
    exerciseRecord: '20 min slow mobility & breathing routine.',
    discomfortNotes:
      'Moderate-to-strong Day 1 uterine cramping (3/5), heavy flow in morning.',
    symptoms: ['Pelvic Cramping', 'Heavy Flow'],
    severity: 3,
    energy: 3,
    sleepHours: 6.8,
    cycleDay: 1,
    cyclePhase: 'Menstrual',
    flowLevel: 'Heavy',
    source: 'Manual Cycle Log',
    unitsSummary: 'Scale 1–5 · Minutes · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-11-01T20:00:00Z',
  },
  {
    id: 'REC-2026-11-12',
    date: '2026-11-12',
    category: 'checkup_lab',
    title: 'Follow-Up Iron & Thyroid Re-Check',
    summary:
      'Follow-up blood panel requested ahead of gynecology appointment. Ferritin drifted down to 14 ng/mL; Hemoglobin remains borderline.',
    foodRecord:
      'Fasting morning draw; turkey avocado wrap lunch, roasted chickpeas & citrus salad dinner.',
    exerciseRecord: '30 min steady cycling (moderate intensity).',
    discomfortNotes:
      'Mild afternoon sluggishness around 15:00; no headache or cramping.',
    symptoms: ['Afternoon Fatigue'],
    energy: 3,
    sleepHours: 7.1,
    cycleDay: 12,
    cyclePhase: 'Follicular',
    labMetrics: [
      {
        name: 'Ferritin',
        value: 14,
        unit: 'ng/mL',
        referenceRange: '15–150 ng/mL',
      },
      {
        name: 'TSH',
        value: 2.4,
        unit: 'mIU/L',
        referenceRange: '0.4–4.5 mIU/L',
      },
      {
        name: 'Hemoglobin',
        value: 12.1,
        unit: 'g/dL',
        referenceRange: '12.0–15.5 g/dL',
      },
    ],
    source: 'Clinic Lab Portal',
    unitsSummary: 'ng/mL · mIU/L · g/dL',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-11-13T10:20:00Z',
  },
  {
    id: 'REC-2026-11-18',
    date: '2026-11-18',
    category: 'daily_state',
    title: 'Late Dinner & Short Sleep Check-In',
    mood: 'cloudy',
    summary:
      'Shortened sleep window (5.4h) after late dinner; mild morning grogginess resolved after hydration.',
    foodRecord:
      'Late dinner at 21:30 (grilled fish & rice); warm ginger tea next morning.',
    exerciseRecord: '6,200 daily steps; 15 min lunchtime stretch.',
    discomfortNotes: 'Mild morning neck stiffness and overnight sleep disruption.',
    symptoms: ['Sleep Disruption'],
    severity: 2,
    energy: 3,
    sleepHours: 5.4,
    cycleDay: 18,
    cyclePhase: 'Luteal',
    source: 'Daily Check-In',
    unitsSummary: 'Hours (sleep) · Steps',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-11-18T21:10:00Z',
  },
  {
    id: 'REC-2026-11-20',
    date: '2026-11-20',
    category: 'daily_state',
    title: 'Cycle 3 Luteal Fatigue & Headache Cluster',
    mood: 'light_rain',
    summary:
      'Third consecutive month noticing afternoon fatigue, bloating, and pre-menstrual migraine around Cycle Day 20–26.',
    foodRecord:
      'Light toast breakfast, missed mid-day protein, dark chocolate + chamomile tea evening (1.3L water).',
    exerciseRecord: '15 min slow evening walk; felt too drained for pilates.',
    discomfortNotes:
      'Throbbing temple migraine (4/5), noticeable bloating, heavy eyelids after 14:00.',
    symptoms: ['Afternoon Fatigue', 'Migraine', 'Bloating'],
    severity: 4,
    energy: 2,
    sleepHours: 6.0,
    cycleDay: 20,
    cyclePhase: 'Luteal',
    source: 'Daily Check-In',
    unitsSummary: 'Scale 1–5 · Minutes · Hours',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-11-20T21:30:00Z',
  },
  {
    id: 'REC-2026-11-24',
    date: '2026-11-24',
    category: 'medical_record',
    title: 'OB/GYN Outpatient Consult · Ferritin & Luteal Migraine',
    summary:
      'Reviewed downward ferritin (21 → 14 ng/mL) alongside recurring Day 20–26 migraines and heavy Day 1 flow.',
    foodRecord:
      'Balanced iron-rich lunch (beef & kale salad) with vitamin C citrus dressing.',
    exerciseRecord: '20 min gentle morning mobility.',
    discomfortNotes:
      'Mild dizziness upon standing after long desk session; pre-menstrual breast tenderness.',
    diagnosisRecord:
      'Mild iron depletion without anemia; suspected hormonally associated pre-menstrual migraine.',
    medicationRecord:
      'Oral ferrous bisglycinate 25mg elemental every other day with vitamin C; sumatriptan 50mg PRN for acute migraine.',
    symptoms: ['Lightheadedness', 'Migraine', 'Breast Tenderness'],
    severity: 3,
    energy: 3,
    sleepHours: 6.9,
    cycleDay: 24,
    cyclePhase: 'Luteal',
    source: 'OB/GYN Clinic Visit Summary',
    unitsSummary: 'mg · ng/mL',
    missingDataStatus: 'complete',
    confirmed: true,
    confirmedAt: '2026-11-24T17:15:00Z',
  },
];

export const SAMPLE_PEER_COHORTS: PeerCohortDefinition[] = [
  {
    id: 'COHORT-AGE-25-34',
    dimension: 'age_range',
    label: 'Age Range: 25–34',
    groupSize: 412,
    period: 'Sep–Nov 2026 (90 days)',
    avgCycleLengthDays: 29.4,
    lutealFatiguePrevalencePct: 48,
    loggingFrequencyNote: 'Median 9.2 confirmed logs/month',
    missingDataCaveat: '21% of members missed at least 1 luteal week',
    limitations:
      'Self-reported consumer cohort; not a population-representative clinical sample.',
  },
  {
    id: 'COHORT-OCC-DESK',
    dimension: 'occupation',
    label: 'Occupation: Desk / Knowledge Work',
    groupSize: 286,
    period: 'Sep–Nov 2026 (90 days)',
    avgCycleLengthDays: 29.8,
    lutealFatiguePrevalencePct: 54,
    loggingFrequencyNote: 'Median 10.4 confirmed logs/month',
    missingDataCaveat: 'Higher weekday afternoon fatigue reporting bias',
    limitations:
      'Reflects indoor sedentary workday patterns rather than medical baseline.',
  },
  {
    id: 'COHORT-SCHED-DAYTIME',
    dimension: 'work_schedule',
    label: 'Work Schedule: Regular Daytime',
    groupSize: 338,
    period: 'Sep–Nov 2026 (90 days)',
    avgCycleLengthDays: 29.1,
    lutealFatiguePrevalencePct: 46,
    loggingFrequencyNote: 'Median 8.8 confirmed logs/month',
    missingDataCaveat: 'Weekend logs 32% sparser than weekday logs',
    limitations:
      'Community average reflects shared routine timing, not an individual health norm.',
  },
  {
    id: 'COHORT-SCHED-ROTATING',
    dimension: 'work_schedule',
    label: 'Work Schedule: Rotating / Night Shift',
    groupSize: 18,
    period: 'Sep–Nov 2026 (90 days)',
    avgCycleLengthDays: 32.1,
    lutealFatiguePrevalencePct: 67,
    loggingFrequencyNote: 'Median 5.1 confirmed logs/month',
    missingDataCaveat: 'High missing-sleep-day rate (39%)',
    limitations:
      'Below privacy & statistical stability minimum (n < 30); automatically suppressed.',
  },
];
