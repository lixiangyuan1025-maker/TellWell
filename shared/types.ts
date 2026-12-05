export type EntryCategory =
  | 'menstrual'
  | 'checkup_lab'
  | 'daily_state'
  | 'medical_record';

export type CyclePhase =
  | 'Menstrual'
  | 'Follicular'
  | 'Ovulatory'
  | 'Luteal'
  | 'Unmapped';

export type FlowLevel = 'None' | 'Spotting' | 'Light' | 'Moderate' | 'Heavy';

export type MoodWeather = 'sunny' | 'cloudy' | 'light_rain' | 'stormy';

export interface DailyReminderSettings {
  enabled: boolean;
  time: string; // HH:MM (24-hour)
  days: number[]; // 0 (Sun) - 6 (Sat)
  note: string;
  browserNotifications: boolean;
}

export type MissingDataStatus =
  | 'complete'
  | 'missing_units'
  | 'missing_cycle_context'
  | 'partial_note';

export interface UserBaselineProfile {
  heightCm: number;
  weightKg: number;
  mood: MoodWeather;
  menstrualStartDate: string; // YYYY-MM-DD (synced from latest menstrual Day 1 log)
}

export interface LabMetric {
  name: string;
  value: number;
  unit: string;
  referenceRange: string;
}

export interface TimelineEntry {
  id: string;
  date: string; // YYYY-MM-DD
  category: EntryCategory;
  title: string;
  summary: string;
  // Daily record sub-sections: Food, Exercise, Physical Discomfort, Menstrual Period
  foodRecord?: string;
  exerciseRecord?: string;
  discomfortNotes?: string;
  periodNotes?: string;
  // Weather-based mood & quick snapshot note
  mood?: MoodWeather;
  quickNote?: string;
  // Medical record details: Symptoms, Diagnosis, Medication
  diagnosisRecord?: string;
  medicationRecord?: string;
  symptoms: string[];
  severity?: 1 | 2 | 3 | 4 | 5;
  energy?: 1 | 2 | 3 | 4 | 5;
  sleepHours?: number;
  cycleDay?: number;
  cyclePhase?: CyclePhase;
  flowLevel?: FlowLevel;
  labMetrics?: LabMetric[];
  source: string;
  unitsSummary?: string;
  missingDataStatus: MissingDataStatus;
  missingDataNote?: string;
  confirmed: boolean;
  confirmedAt?: string;
}

export interface RuleFinding {
  id: string;
  ruleCode: string;
  title: string;
  detail: string;
  severity: 'info' | 'pattern' | 'attention';
  supportingRecordIds: string[];
  metricValue: string;
}

export interface SymptomFrequency {
  symptom: string;
  totalCount: number;
  lutealCount: number;
  follicularCount: number;
  menstrualCount: number;
  ovulatoryCount: number;
  recordIds: string[];
}

export interface LabTrend {
  metric: string;
  unit: string;
  firstDate: string;
  firstValue: number;
  latestDate: string;
  latestValue: number;
  delta: number;
  referenceRange: string;
  outsideRefFloorOrCeiling: boolean;
  recordIds: string[];
}

export interface HealthKPIs {
  cycleSpreadDays: number | null;
  heavyFlowCyclesCount: number;
  lutealSymptomSharePct: number;
  avgLutealEnergy: number | null;
  avgNonLutealEnergy: number | null;
  avgLutealSleepHrs: number | null;
  avgNonLutealSleepHrs: number | null;
  flaggedLabCount: number;
}

export interface DeterministicSummary {
  confirmedCount: number;
  unconfirmedExcludedCount: number;
  missingDataRecordCount: number;
  loggingFrequencyPerMonth: number;
  spanDays: number;
  monthsCovered: number;
  cycleStartDates: string[];
  cycleLengths: number[];
  avgCycleLength: number | null;
  symptomFrequencies: SymptomFrequency[];
  labTrends: LabTrend[];
  kpis: HealthKPIs;
  findings: RuleFinding[];
}

export type PeerGroupDimension = 'age_range' | 'occupation' | 'work_schedule';

export interface PeerCohortDefinition {
  id: string;
  dimension: PeerGroupDimension;
  label: string;
  groupSize: number;
  period: string;
  avgCycleLengthDays: number;
  lutealFatiguePrevalencePct: number;
  loggingFrequencyNote: string;
  missingDataCaveat: string;
  limitations: string;
}

export interface PeerReferenceEvaluation {
  consentGiven: boolean;
  selectedCohortIds: string[];
  combinedSampleSize: number;
  suppressed: boolean;
  suppressionReason?: string;
  admittedCohorts: PeerCohortDefinition[];
  safeguardNotice: string;
}

export interface GuardrailResult {
  stage: 'input' | 'output';
  passed: boolean;
  action:
    | 'passed'
    | 'masked_pii'
    | 'blocked_medical_boundary'
    | 'sanitized_output';
  reasons: string[];
  piiMaskCount: number;
  cleanedText: string;
}

export interface ReportObservation {
  title: string;
  evidenceSummary: string;
  associationBoundary: string;
  citedRecordIds: string[];
  confidenceNote: string;
}

export interface SourcedGuidanceItem {
  topic: string;
  guidanceNote: string;
  sourceLabel: string;
}

export interface LifestyleDirectionItem {
  area: 'Nutrition' | 'Movement' | 'Rest & Rhythm';
  suggestion: string;
  rationale: string;
  citedRecordIds: string[];
}

export interface DoctorQuestionItem {
  question: string;
  contextWhy: string;
  citedRecordIds: string[];
}

export interface PatternReport {
  id: string;
  generatedAt: string;
  focusTopic: string;
  deterministicSummary: DeterministicSummary;
  personalObservations: ReportObservation[];
  peerReferenceSnapshot: PeerReferenceEvaluation;
  sourcedClinicalGuidance: SourcedGuidanceItem[];
  lifestyleDirection: LifestyleDirectionItem[];
  doctorQuestions: DoctorQuestionItem[];
  trackingGaps: string[];
  boundaryNotice: string;
  inputGuardrail: GuardrailResult;
  outputGuardrail: GuardrailResult;
  contextRecordIds: string[];
  estimatedPromptTokens: number;
  latencyMs: number;
  rating?: 'helpful' | 'flagged';
}

export interface DetailedDoctorReport {
  id: string;
  generatedAt: string;
  paymentStatus: 'paid_verified';
  priceUsd: number;
  reviewerName: string;
  reviewerCredentials: string;
  reviewerSpecialty: string;
  humanConfirmedRecordIds: string[];
  humanConfirmationNote: string;
  executiveClinicalSummary: string;
  systemAnalyses: Array<{
    domain: string;
    detailedAnalysis: string;
    citedRecordIds: string[];
  }>;
  preciseDoctorAdvice: Array<{
    focusArea: string;
    clinicianAdvice: string;
    followUpTimeline: string;
  }>;
  recommendedLabOrVisitActions: string[];
  reviewSignOffStamp: string;
  inputGuardrail: GuardrailResult;
  outputGuardrail: GuardrailResult;
  estimatedPromptTokens: number;
  latencyMs: number;
}

export interface UsageLogEntry {
  id: string;
  timestamp: string;
  actionType:
    | 'monthly_report'
    | 'detailed_doctor_report'
    | 'visit_question'
    | 'advisory_chat'
    | 'guardrail_test'
    | 'import_structure'
    | 'consult_booking';
  maskedTopic: string;
  confirmedRecordCount: number;
  excludedDraftCount: number;
  estimatedTokens: number;
  status: 'completed' | 'blocked_input';
}

export interface EvaluationLogEntry {
  id: string;
  timestamp: string;
  actionType:
    | 'monthly_report'
    | 'detailed_doctor_report'
    | 'visit_question'
    | 'advisory_chat';
  rawOutputPreview: string;
  deliveredOutputPreview: string;
  outputVerdict: 'passed' | 'sanitized' | 'blocked';
  citationCoveragePct: number;
  guardrailNotes: string[];
  userRating?: 'helpful' | 'flagged';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  operation: string;
  admittedRecordIds: string[];
  excludedDraftIds: string[];
  piiMaskedCount: number;
  guardrailStatus: string;
}

export interface AssistantResponse {
  id: string;
  questionMasked: string;
  answer: string;
  citedRecordIds: string[];
  followUpQuestions: string[];
  inputGuardrail: GuardrailResult;
  outputGuardrail: GuardrailResult;
  estimatedTokens: number;
  latencyMs: number;
}

export interface AdvisoryChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citedRecordIds?: string[];
  suggestedQuestions?: string[];
  guardrailNote?: string;
  blocked?: boolean;
}

export interface ConsultationTier {
  id: string;
  name: string;
  targetNeed: string;
  priceUsd: number;
  durationLabel: string;
  turnaround: string;
  deliverables: string[];
}

export interface ClinicianProfile {
  id: string;
  name: string;
  initials: string;
  credentials: string;
  specialty: string;
  focusAreas: string[];
  nextAvailableSlots: string[];
  languages: string;
}

export interface ConsultationBooking {
  bookingId: string;
  createdAt: string;
  tierName: string;
  priceUsd: number;
  clinicianName: string;
  clinicianSpecialty: string;
  slot: string;
  visitReasonMasked: string;
  attachedConfirmedCount: number;
  excludedDraftsCount: number;
  consentVerified: boolean;
}
