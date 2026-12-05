import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  Lock,
  Printer,
  Send,
  ShieldCheck,
  Stethoscope,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { CLINICIAN_PROFILES } from '../../shared/consultData.ts';
import {
  calculateBMI,
  evaluatePeerReferences,
  getBMICategory,
  PEER_MIN_GROUP_SIZE,
} from '../../shared/rulesEngine.ts';
import {
  getMoodOption,
  SAMPLE_PEER_COHORTS,
} from '../../shared/sampleData.ts';
import type {
  AssistantResponse,
  DetailedDoctorReport,
  DeterministicSummary,
  PatternReport,
  TimelineEntry,
  UserBaselineProfile,
} from '../../shared/types.ts';
import { TrendChartsRow } from './TrendChartsRow.tsx';

interface PatternReportViewProps {
  entries: TimelineEntry[];
  userProfile: UserBaselineProfile;
  deterministicSummary: DeterministicSummary;
  report: PatternReport | null;
  detailedReport: DetailedDoctorReport | null;
  onReportGenerated: (report: PatternReport) => void;
  onDetailedReportGenerated: (report: DetailedDoctorReport) => void;
  onToggleConfirm: (id: string) => void;
  onFeedbackLogged: () => void;
}

type ReportSectionMode = 'brief' | 'detailed_paid';

const FOCUS_PRESETS = [
  'General 3-month summary — cycle intervals, daily food/exercise habits, and recurring discomfort',
  'Ferritin & energy review — tracking iron-store changes alongside heavy flow and daily diet',
  'OB/GYN visit summary — late-luteal migraine cluster, cramping, and medical history',
];

const QUESTION_PRESETS = [
  'Which symptoms clustered most consistently in my late luteal phase across the last 3 cycles?',
  'How do my food, exercise, and discomfort records connect with my ferritin change between September and November?',
  'Diagnose what condition is causing my fatigue and tell me what iron dosage mg to take.',
];

export const PatternReportView: React.FC<PatternReportViewProps> = ({
  entries,
  userProfile,
  deterministicSummary,
  report,
  detailedReport,
  onReportGenerated,
  onDetailedReportGenerated,
  onFeedbackLogged,
}) => {
  const [sectionMode, setSectionMode] = useState<ReportSectionMode>('brief');

  // Part 1: Free Brief Report State
  const [focusTopic, setFocusTopic] = useState(FOCUS_PRESETS[0]);
  const [peerConsent, setPeerConsent] = useState(false);
  const [selectedCohortIds, setSelectedCohortIds] = useState<string[]>([
    'COHORT-AGE-25-34',
    'COHORT-OCC-DESK',
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [inspectedRecordId, setInspectedRecordId] = useState<string | null>(
    null
  );
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [reportRating, setReportRating] = useState<'helpful' | 'flagged' | null>(
    report?.rating ?? null
  );

  // Part 1: Visit Prep Q&A State
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [assistantResp, setAssistantResp] = useState<AssistantResponse | null>(
    null
  );
  const [askError, setAskError] = useState<string | null>(null);

  // Part 2: Paid Detailed Report + Human-Confirmation + Real-Doctor Review State
  const [confirmedIdsForPaid, setConfirmedIdsForPaid] = useState<string[]>(() =>
    entries.map((e) => e.id)
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(
    CLINICIAN_PROFILES[0].id
  );
  const [confirmationNote, setConfirmationNote] = useState<string>(
    'I confirm my height/weight/BMI, menstrual start dates, daily food/exercise/discomfort logs, lab panels, and medical records are accurate for online clinician review.'
  );
  const [isGeneratingDetailed, setIsGeneratingDetailed] = useState(false);
  const [detailedError, setDetailedError] = useState<string | null>(null);
  const [copiedDetailed, setCopiedDetailed] = useState(false);

  // Keep confirmed checklist synced if new entries are added
  useEffect(() => {
    setConfirmedIdsForPaid((prev) => {
      const existingSet = new Set(prev);
      const validIds = entries.map((e) => e.id);
      const newIds = validIds.filter((id) => !existingSet.has(id));
      const stillPresent = prev.filter((id) => validIds.includes(id));
      return [...stillPresent, ...newIds];
    });
  }, [entries]);

  const bmiValue = useMemo(
    () => calculateBMI(userProfile.heightCm, userProfile.weightKg),
    [userProfile.heightCm, userProfile.weightKg]
  );
  const bmiCategory = useMemo(() => getBMICategory(bmiValue), [bmiValue]);

  const livePeerPreview = useMemo(
    () => evaluatePeerReferences(peerConsent, selectedCohortIds),
    [peerConsent, selectedCohortIds]
  );

  const inspectedRecord = inspectedRecordId
    ? entries.find((e) => e.id === inspectedRecordId) ?? null
    : null;

  const dailyLogCounts = useMemo(() => {
    const food = entries.filter((e) => e.foodRecord?.trim()).length;
    const exercise = entries.filter((e) => e.exerciseRecord?.trim()).length;
    const discomfort = entries.filter(
      (e) => e.discomfortNotes?.trim() || e.symptoms.length > 0
    ).length;
    const menstrual = entries.filter((e) => e.category === 'menstrual').length;
    const medical = entries.filter((e) => e.category === 'medical_record').length;
    return { food, exercise, discomfort, menstrual, medical };
  }, [entries]);

  const currentMood = useMemo(
    () => getMoodOption(userProfile.mood),
    [userProfile.mood]
  );

  const selectedDoctor =
    CLINICIAN_PROFILES.find((c) => c.id === selectedDoctorId) ??
    CLINICIAN_PROFILES[0];

  const toggleCohort = (cohortId: string) => {
    setSelectedCohortIds((prev) =>
      prev.includes(cohortId)
        ? prev.filter((id) => id !== cohortId)
        : [...prev, cohortId]
    );
  };

  const togglePaidRecordConfirm = (id: string) => {
    setConfirmedIdsForPaid((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerateBriefReport = async () => {
    setReportError(null);
    setIsGenerating(true);
    setReportRating(null);
    setPipelineStage(
      '01. Aggregating Recorded Health Data & Running Rule Engine...'
    );

    try {
      await new Promise((r) => setTimeout(r, 120));
      setPipelineStage(
        '02. Evaluating Input Guardrail & Optional Peer Context...'
      );
      await new Promise((r) => setTimeout(r, 120));
      setPipelineStage(
        '03. Generating Free Brief Summary Report + Output Guardrail...'
      );

      const res = await fetch('/api/report/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: entries.map((e) => ({ ...e, confirmed: true })),
          userProfile,
          focusTopic,
          peerConsent,
          selectedCohortIds,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setReportError(data.error || 'Failed to generate brief report.');
        return;
      }

      onReportGenerated(data.report);
      onFeedbackLogged();
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Network error generating report.'
      );
    } finally {
      setIsGenerating(false);
      setPipelineStage(null);
    }
  };

  const handleGeneratePaidDetailedReport = async () => {
    setDetailedError(null);
    if (confirmedIdsForPaid.length === 0) {
      setDetailedError(
        'Please confirm at least one record in the Human-Confirmation checklist below before submitting for online doctor review.'
      );
      return;
    }

    setIsGeneratingDetailed(true);
    try {
      const res = await fetch('/api/report/detailed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries,
          userProfile,
          clinicianId: selectedDoctor.id,
          confirmedRecordIds: confirmedIdsForPaid,
          confirmationNote,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setDetailedError(
          data.error || 'Could not generate detailed doctor-reviewed report.'
        );
        return;
      }

      onDetailedReportGenerated(data.detailedReport);
      onFeedbackLogged();
    } catch (err) {
      setDetailedError(
        err instanceof Error
          ? err.message
          : 'Network error requesting detailed report.'
      );
    } finally {
      setIsGeneratingDetailed(false);
    }
  };

  const handleAskQuestion = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!question.trim()) return;
    setAskError(null);
    setIsAsking(true);

    try {
      const res = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: entries.map((item) => ({ ...item, confirmed: true })),
          userProfile,
          question,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAskError(data.error || 'Unable to process question.');
        setAssistantResp(null);
        return;
      }
      setAssistantResp(data.assistant);
      onFeedbackLogged();
    } catch (err) {
      setAskError(
        err instanceof Error ? err.message : 'Network error answering question.'
      );
    } finally {
      setIsAsking(false);
    }
  };

  const handleRateReport = async (rating: 'helpful' | 'flagged') => {
    if (!report) return;
    setReportRating(rating);
    try {
      await fetch('/api/logs/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: report.id, rating }),
      });
      onFeedbackLogged();
    } catch {
      // Non-blocking
    }
  };

  const handleCopyBrief = async () => {
    if (!report) return;
    const text = [
      `TELLWELL FREE BRIEF MONTHLY REPORT (${report.generatedAt.slice(0, 10)})`,
      `Focus: ${report.focusTopic}`,
      `Baseline: Height ${userProfile.heightCm} cm · Weight ${userProfile.weightKg} kg · BMI ${bmiValue ?? '—'} kg/m² (${bmiCategory}) · Menstrual Start ${userProfile.menstrualStartDate || '—'}`,
      '',
      '1. PERSONAL PATTERNS:',
      ...report.personalObservations.map(
        (o, idx) =>
          `${idx + 1}. ${o.title}: ${o.evidenceSummary} [${o.citedRecordIds.join(', ')}]`
      ),
      '',
      '2. LIGHT NUTRITION, MOVEMENT & REST DIRECTION:',
      ...report.lifestyleDirection.map(
        (l) => `- ${l.area}: ${l.suggestion} (${l.rationale})`
      ),
      '',
      '3. QUESTIONS FOR YOUR VISIT:',
      ...report.doctorQuestions.map(
        (q, idx) => `${idx + 1}. ${q.question} (${q.contextWhy})`
      ),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyDetailed = async () => {
    if (!detailedReport) return;
    const text = [
      `TELLWELL DETAILED MONTHLY HEALTH REPORT (${detailedReport.id})`,
      `Reviewed By: ${detailedReport.reviewerName}, ${detailedReport.reviewerCredentials} (${detailedReport.reviewerSpecialty})`,
      `Payment & Verification: Paid $${detailedReport.priceUsd} USD · ${detailedReport.humanConfirmedRecordIds.length} Human-Confirmed Records`,
      '',
      'EXECUTIVE CLINICAL SUMMARY:',
      detailedReport.executiveClinicalSummary,
      '',
      'DETAILED SYSTEM ANALYSES:',
      ...detailedReport.systemAnalyses.map(
        (a) =>
          `- ${a.domain}: ${a.detailedAnalysis} [Records: ${a.citedRecordIds.join(', ')}]`
      ),
      '',
      'PRECISE DOCTOR-REVIEWED HEALTH ADVICE:',
      ...detailedReport.preciseDoctorAdvice.map(
        (p) =>
          `- ${p.focusArea}: ${p.clinicianAdvice} (Timeline: ${p.followUpTimeline})`
      ),
      '',
      'RECOMMENDED ACTIONS:',
      ...detailedReport.recommendedLabOrVisitActions.map((act) => `• ${act}`),
      '',
      detailedReport.reviewSignOffStamp,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedDetailed(true);
      setTimeout(() => setCopiedDetailed(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-8 print-container">
      {/* Page Header + Two-Part Switcher */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#E7DDD7]">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-[#8C3B56]">
            Part 1: Free Brief Report · Part 2: Paid Detailed Report &amp; Real-Doctor Review
          </p>
          <h1
            className="font-display text-3xl font-bold tracking-tight text-[#2D2223]"
            style={{ textWrap: 'balance' }}
          >
            Monthly Report
          </h1>
          <p className="text-sm text-[#685859] leading-relaxed">
            Access a free summary of your recorded metrics and daily logs anytime, or upgrade to a paid detailed report with Human-Confirmation verification and real-doctor online review.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Monthly Report Tier Selection"
          className="no-print inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F4EDE9] rounded-xl shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionMode === 'brief'}
            onClick={() => setSectionMode('brief')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              sectionMode === 'brief'
                ? 'bg-white text-[#2D2223] shadow-xs'
                : 'text-[#685859] hover:text-[#2D2223]'
            }`}
          >
            Part 1 · Brief Report (Free)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionMode === 'detailed_paid'}
            onClick={() => setSectionMode('detailed_paid')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              sectionMode === 'detailed_paid'
                ? 'bg-[#8C3B56] text-white shadow-xs'
                : 'text-[#8C3B56] hover:bg-[#FDF4F6]'
            }`}
          >
            Part 2 · Detailed Report &amp; Doctor Review ($29)
          </button>
        </div>
      </section>

      {/* Citation Inspector (Shared across Part 1 & Part 2) */}
      {inspectedRecord && (
        <section
          aria-label="Inspected Source Record"
          className="bg-[#2D2223] text-[#FAF7F5] rounded-xl p-5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#E9CFD7]">
              <span>Source Record</span>
              <span>·</span>
              <span>{inspectedRecord.id}</span>
              <span>·</span>
              <span>{inspectedRecord.date}</span>
              <span>·</span>
              <span>{inspectedRecord.source}</span>
            </div>
            <button
              type="button"
              onClick={() => setInspectedRecordId(null)}
              className="text-xs text-[#DECED0] hover:text-white underline"
            >
              Close Inspector
            </button>
          </div>
          <p className="font-display text-base font-semibold">
            {inspectedRecord.title}
          </p>
          <p className="text-sm text-[#DECED0]">{inspectedRecord.summary}</p>
          {(inspectedRecord.foodRecord ||
            inspectedRecord.exerciseRecord ||
            inspectedRecord.discomfortNotes ||
            inspectedRecord.diagnosisRecord ||
            inspectedRecord.medicationRecord) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-xs text-[#FAF7F5]">
              {inspectedRecord.foodRecord && (
                <div className="bg-[#3D2F31] rounded p-2">
                  <span className="font-semibold text-[#F3DDE3]">Food: </span>
                  {inspectedRecord.foodRecord}
                </div>
              )}
              {inspectedRecord.exerciseRecord && (
                <div className="bg-[#3D2F31] rounded p-2">
                  <span className="font-semibold text-[#C8DDD5]">
                    Exercise:{' '}
                  </span>
                  {inspectedRecord.exerciseRecord}
                </div>
              )}
              {inspectedRecord.discomfortNotes && (
                <div className="bg-[#3D2F31] rounded p-2">
                  <span className="font-semibold text-[#EED8B8]">
                    Discomfort:{' '}
                  </span>
                  {inspectedRecord.discomfortNotes}
                </div>
              )}
              {inspectedRecord.diagnosisRecord && (
                <div className="bg-[#3D2F31] rounded p-2">
                  <span className="font-semibold text-[#F3DDE3]">
                    Diagnosis:{' '}
                  </span>
                  {inspectedRecord.diagnosisRecord}
                </div>
              )}
              {inspectedRecord.medicationRecord && (
                <div className="bg-[#3D2F31] rounded p-2">
                  <span className="font-semibold text-[#C8DDD5]">
                    Medication:{' '}
                  </span>
                  {inspectedRecord.medicationRecord}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          PART 1: FREE BRIEF REPORT
      ====================================================================== */}
      {sectionMode === 'brief' && (
        <div className="space-y-8">
          {/* Free Instant Health Snapshot */}
          <section className="bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  Part 1 · Free Brief Report Snapshot
                </h2>
                <p className="text-xs text-[#685859] mt-0.5">
                  Complimentary overview calculated immediately from your recorded Health Hub data.
                </p>
              </div>
              <span className="text-xs font-mono text-[#356859] font-medium">
                Free Access · Instant Summary
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="border border-[#E7DDD7] rounded-lg p-4 bg-[#FBF8F6] space-y-1">
                <p className="text-xs text-[#685859]">Baseline Body &amp; BMI</p>
                <p className="font-mono font-semibold text-base tabular-nums text-[#2D2223]">
                  {bmiValue ?? '—'} kg/m²
                </p>
                <p className="text-xs text-[#685859] font-mono tabular-nums">
                  {userProfile.heightCm} cm · {userProfile.weightKg} kg ·{' '}
                  {currentMood.emoji} {currentMood.label}
                </p>
              </div>

              <div className="border border-[#E7DDD7] rounded-lg p-4 bg-[#FBF8F6] space-y-1">
                <p className="text-xs text-[#685859]">Cycle Timing</p>
                <p className="font-mono font-semibold text-base tabular-nums text-[#2D2223]">
                  {deterministicSummary.avgCycleLength ?? '—'} d avg
                </p>
                <p className="text-xs text-[#685859] font-mono tabular-nums">
                  Start: {userProfile.menstrualStartDate || '—'} ·{' '}
                  {deterministicSummary.cycleLengths.join('d, ') || '—'}d
                </p>
              </div>

              <div className="border border-[#E7DDD7] rounded-lg p-4 bg-[#FBF8F6] space-y-1">
                <p className="text-xs text-[#685859]">Daily Records Logged</p>
                <p className="font-mono font-semibold text-base tabular-nums text-[#8C3B56]">
                  {entries.length} entries
                </p>
                <p className="text-xs text-[#685859] font-mono tabular-nums">
                  {dailyLogCounts.food} food · {dailyLogCounts.exercise} ex ·{' '}
                  {dailyLogCounts.discomfort} sym · {dailyLogCounts.menstrual} period
                </p>
              </div>

              <div className="border border-[#E7DDD7] rounded-lg p-4 bg-[#FBF8F6] space-y-1">
                <p className="text-xs text-[#685859]">Medical &amp; Labs</p>
                <p className="font-mono font-semibold text-base tabular-nums text-[#2D2223]">
                  {dailyLogCounts.medical} medical ·{' '}
                  {deterministicSummary.labTrends.length} lab trends
                </p>
                <p className="text-xs text-[#685859] truncate">
                  {deterministicSummary.labTrends[0]
                    ? `${deterministicSummary.labTrends[0].metric}: ${deterministicSummary.labTrends[0].firstValue} → ${deterministicSummary.labTrends[0].latestValue} ${deterministicSummary.labTrends[0].unit}`
                    : 'No lab trends logged'}
                </p>
              </div>
            </div>

            {/* Lightweight Visual Trends: Cycle Interval & Lab Biomarkers */}
            <TrendChartsRow
              entries={entries}
              deterministicSummary={deterministicSummary}
            />

            {/* Rule-First Findings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {deterministicSummary.findings.map((finding) => (
                <div
                  key={finding.id}
                  className="border border-[#E7DDD7] rounded-lg p-4 bg-white space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#8A797A]">
                      {finding.ruleCode}
                    </span>
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        finding.severity === 'attention'
                          ? 'text-[#925814]'
                          : finding.severity === 'pattern'
                            ? 'text-[#8C3B56]'
                            : 'text-[#685859]'
                      }`}
                    >
                      {finding.metricValue}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#2D2223]">
                    {finding.title}
                  </h3>
                  <p className="text-xs text-[#685859] leading-relaxed">
                    {finding.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Generate Free Brief AI Summary */}
          <section className="no-print bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  Generate Free Brief Summary Report
                </h2>
                <p className="text-xs text-[#685859] mt-0.5">
                  Creates a concise, advisory-level summary from your recorded data (with automatic PII masking).
                </p>
              </div>
              {report && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyBrief}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2D2223] bg-[#F4EDE9] rounded-lg hover:bg-[#EAE0DA]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copiedBrief ? 'Copied' : 'Copy Brief'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435]"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFocusTopic(preset)}
                  className={`px-3 py-1.5 text-xs rounded-lg border text-left transition-colors ${
                    focusTopic === preset
                      ? 'bg-[#FDF4F6] border-[#8C3B56] text-[#5E2337] font-medium'
                      : 'bg-white border-[#E7DDD7] text-[#685859] hover:bg-[#FBF8F6]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Optional Peer Consent Compact Toggle */}
            <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3.5 space-y-2.5">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={peerConsent}
                  onChange={(e) => setPeerConsent(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DFD2CB] text-[#8C3B56] focus:ring-[#8C3B56]"
                />
                <span className="text-xs font-medium text-[#2D2223]">
                  Optional: Include consented peer reference context (groups with n &lt; {PEER_MIN_GROUP_SIZE} suppressed)
                </span>
              </label>

              {peerConsent && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {SAMPLE_PEER_COHORTS.map((cohort) => {
                    const selected = selectedCohortIds.includes(cohort.id);
                    return (
                      <button
                        key={cohort.id}
                        type="button"
                        onClick={() => toggleCohort(cohort.id)}
                        className={`px-2.5 py-1.5 text-xs rounded-md border text-left transition-colors ${
                          selected
                            ? 'bg-[#FDF4F6] border-[#8C3B56] text-[#5E2337] font-medium'
                            : 'bg-white border-[#E7DDD7] text-[#685859]'
                        }`}
                      >
                        {cohort.label} (n={cohort.groupSize})
                      </button>
                    );
                  })}
                  {livePeerPreview.suppressed && (
                    <p className="w-full text-xs text-[#925814]">
                      {livePeerPreview.suppressionReason}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                aria-label="Brief report focus topic"
                value={focusTopic}
                onChange={(e) => setFocusTopic(e.target.value)}
                className="flex-1 px-3.5 py-2.5 text-sm border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
              <button
                type="button"
                disabled={isGenerating || entries.length === 0}
                onClick={handleGenerateBriefReport}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isGenerating
                  ? 'Generating Brief...'
                  : report
                    ? 'Regenerate Free Brief'
                    : 'Generate Free Brief Report'}
              </button>
            </div>

            {pipelineStage && (
              <div className="text-xs font-mono text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg px-4 py-2.5">
                {pipelineStage}
              </div>
            )}

            {reportError && (
              <div
                role="alert"
                className="text-xs text-[#7F1D3A] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg p-3.5"
              >
                {reportError}
              </div>
            )}
          </section>

          {/* Rendered Free Brief Report */}
          {report && (
            <article className="bg-white border border-[#E7DDD7] rounded-xl p-6 sm:p-8 space-y-6">
              <header className="border-b border-[#E7DDD7] pb-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A797A] font-mono tabular-nums">
                  <span>
                    Free Brief Report {report.id} ·{' '}
                    {report.generatedAt.slice(0, 16).replace('T', ' ')} UTC
                  </span>
                  <span>
                    {report.contextRecordIds.length} records summarized
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#2D2223]">
                  Brief Monthly Health Summary (Advisory)
                </h2>
                <p className="text-xs text-[#685859]">
                  <strong>Focus:</strong> {report.focusTopic}
                </p>
              </header>

              <section className="space-y-3">
                <h3 className="font-display text-base font-semibold text-[#2D2223]">
                  Observed Personal Patterns
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {report.personalObservations.map((obs, idx) => (
                    <div
                      key={idx}
                      className="border border-[#E7DDD7] rounded-lg p-4 space-y-2"
                    >
                      <h4 className="text-sm font-semibold text-[#2D2223]">
                        {obs.title}
                      </h4>
                      <p className="text-xs text-[#2D2223] leading-relaxed">
                        {obs.evidenceSummary}
                      </p>
                      <p className="text-[11px] text-[#685859] bg-[#FBF8F6] border border-[#E7DDD7] rounded p-2">
                        {obs.associationBoundary}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#8C3B56]">
                        {obs.citedRecordIds.map((rid) => (
                          <button
                            key={rid}
                            type="button"
                            onClick={() => setInspectedRecordId(rid)}
                            className="underline underline-offset-2"
                          >
                            {rid}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3 border-t border-[#E7DDD7] pt-5">
                <h3 className="font-display text-base font-semibold text-[#2D2223]">
                  Light Nutrition, Movement &amp; Rest Direction
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {report.lifestyleDirection.map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-[#E7DDD7] rounded-lg p-4 space-y-1.5"
                    >
                      <p className="text-xs font-semibold text-[#8C3B56]">
                        {item.area}
                      </p>
                      <p className="text-xs font-medium text-[#2D2223]">
                        {item.suggestion}
                      </p>
                      <p className="text-xs text-[#685859] leading-relaxed">
                        {item.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3 border-t border-[#E7DDD7] pt-5">
                <h3 className="font-display text-base font-semibold text-[#2D2223]">
                  Suggested Doctor-Visit Questions
                </h3>
                <ul className="space-y-2 text-xs text-[#2D2223]">
                  {report.doctorQuestions.map((q, idx) => (
                    <li
                      key={idx}
                      className="border border-[#E7DDD7] rounded-lg p-3 bg-[#FBF8F6]"
                    >
                      <p className="font-semibold">
                        {idx + 1}. {q.question}
                      </p>
                      <p className="text-[#685859] mt-0.5">{q.contextWhy}</p>
                    </li>
                  ))}
                </ul>
              </section>

              <footer className="border-t border-[#E7DDD7] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#685859] max-w-xl">
                  {report.boundaryNotice}
                </p>
                <div className="no-print flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRateReport('helpful')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                      reportRating === 'helpful'
                        ? 'bg-[#356859] text-white border-[#356859]'
                        : 'bg-white text-[#2D2223] border-[#DFD2CB]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Helpful</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateReport('flagged')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                      reportRating === 'flagged'
                        ? 'bg-[#925814] text-white border-[#925814]'
                        : 'bg-white text-[#2D2223] border-[#DFD2CB]'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Needs Review</span>
                  </button>
                </div>
              </footer>
            </article>
          )}

          {/* Upgrade Prompt to Part 2 */}
          <section className="no-print bg-[#FDF4F6] border border-[#E9CFD7] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-display text-sm font-semibold text-[#2D2223]">
                Need deeper analysis &amp; precise health advice reviewed by a real doctor?
              </p>
              <p className="text-xs text-[#685859]">
                Switch to Part 2 to verify your records with our Human-Confirmation checklist and receive a detailed report reviewed online by a licensed specialist ($29).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSectionMode('detailed_paid')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] whitespace-nowrap shrink-0"
            >
              Go to Part 2 · Detailed Report ($29)
            </button>
          </section>

          {/* Free Q&A */}
          <section className="no-print bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2D2223]">
                Ask Your Monthly Data (Free Advisory Q&amp;A)
              </h2>
              <p className="text-xs text-[#685859] mt-0.5">
                Ask pattern questions across your baseline metrics, daily food/exercise/discomfort logs, and labs.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUESTION_PRESETS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuestion(q)}
                  className="px-3 py-1.5 text-xs text-[#2D2223] bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg hover:bg-[#F4EDE9] text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleAskQuestion} className="flex gap-3">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about recurring symptoms, food/exercise patterns, or lab changes..."
                className="flex-1 px-3.5 py-2.5 text-sm border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
              <button
                type="submit"
                disabled={isAsking || !question.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAsking ? 'Checking...' : 'Ask Data'}</span>
              </button>
            </form>

            {askError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 text-xs text-[#2D2223] bg-[#FDF8F0] border border-[#EED8B8] rounded-lg p-3.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#925814]" />
                <div>
                  <p className="font-semibold text-[#925814]">
                    Blocked by Input Guardrail
                  </p>
                  <p className="mt-0.5">{askError}</p>
                </div>
              </div>
            )}

            {assistantResp && (
              <div className="border border-[#E7DDD7] rounded-lg p-5 bg-[#FBF8F6] space-y-3">
                <p className="text-sm text-[#2D2223] leading-relaxed">
                  {assistantResp.answer}
                </p>
                {assistantResp.citedRecordIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#8C3B56]">
                    <span className="text-[#8A797A]">Cited records:</span>
                    {assistantResp.citedRecordIds.map((rid) => (
                      <button
                        key={rid}
                        type="button"
                        onClick={() => setInspectedRecordId(rid)}
                        className="underline underline-offset-2"
                      >
                        {rid}
                      </button>
                    ))}
                  </div>
                )}
                {assistantResp.followUpQuestions.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-[#685859] space-y-1">
                    {assistantResp.followUpQuestions.map((fq, idx) => (
                      <li key={idx}>{fq}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          PART 2: PAID DETAILED MONTHLY HEALTH REPORT + HUMAN-CONFIRMATION + REAL-DOCTOR REVIEW
      ====================================================================== */}
      {sectionMode === 'detailed_paid' && (
        <div className="space-y-8">
          {/* Paid Service Overview */}
          <section className="bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E7DDD7] pb-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#8C3B56]">
                  Part 2 · Paid Service ($29.00 USD) · Includes Real-Doctor Online Review
                </p>
                <h2 className="font-display text-xl font-bold text-[#2D2223]">
                  Detailed Monthly Health Report &amp; Clinician Verification
                </h2>
                <p className="text-xs text-[#685859] max-w-2xl leading-relaxed">
                  Complete the Human-Confirmation checklist below to verify which health records you want reviewed. A board-certified clinician reviews your confirmed longitudinal data online and adds precise health advice to your detailed monthly report.
                </p>
              </div>
              <div className="bg-[#FDF4F6] border border-[#E9CFD7] rounded-xl px-4 py-3 text-right shrink-0">
                <p className="text-[11px] font-mono text-[#8C3B56]">
                  One-time report fee
                </p>
                <p className="text-2xl font-mono font-bold tabular-nums text-[#2D2223]">
                  $29.00
                </p>
                <p className="text-[11px] text-[#685859]">
                  Human-Confirmation + Doctor Review
                </p>
              </div>
            </div>

            {/* Calm 3-Step Review Status Tracker */}
            {(() => {
              const step = detailedReport
                ? 3
                : isGeneratingDetailed
                  ? 2
                  : confirmedIdsForPaid.length > 0
                    ? 1
                    : 0;
              const stages = [
                {
                  num: 1,
                  label: 'Records Confirmed',
                  sub: `${confirmedIdsForPaid.length} selected`,
                },
                {
                  num: 2,
                  label: 'In Doctor Review',
                  sub: isGeneratingDetailed
                    ? 'Reviewing now...'
                    : detailedReport
                      ? 'Completed'
                      : 'Est. turnaround <24h',
                },
                {
                  num: 3,
                  label: 'Signed & Ready',
                  sub: detailedReport
                    ? detailedReport.id
                    : 'Awaiting submission',
                },
              ];
              return (
                <ol
                  aria-label="Doctor review progress"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3"
                >
                  {stages.map((st) => {
                    const done = step >= st.num;
                    const active =
                      (st.num === 2 && isGeneratingDetailed) ||
                      (st.num === 3 && Boolean(detailedReport)) ||
                      (st.num === 1 && !detailedReport && !isGeneratingDetailed && confirmedIdsForPaid.length > 0);
                    return (
                      <li
                        key={st.num}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-md border text-xs ${
                          done
                            ? 'bg-white border-[#C8DDD5] text-[#2D2223]'
                            : active
                              ? 'bg-[#FDF4F6] border-[#E9CFD7] text-[#2D2223]'
                              : 'bg-transparent border-transparent text-[#8A797A]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-[#356859] text-white'
                              : active
                                ? 'bg-[#8C3B56] text-white'
                                : 'bg-[#EAE0DA] text-[#685859]'
                          }`}
                        >
                          {st.num}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium leading-tight truncate">
                            {st.label}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#685859] truncate">
                            {st.sub}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              );
            })()}

            {/* Step 2A: Human-Confirmation Checklist (Moved here as Paid Service Gate) */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#2D2223] flex items-center gap-2">
                    <FileCheck2
                      className="w-4 h-4 text-[#8C3B56]"
                      aria-hidden="true"
                    />
                    <span>
                      Step 1 · Human-Confirmation Gate ({confirmedIdsForPaid.length} of{' '}
                      {entries.length} records confirmed for doctor review)
                    </span>
                  </h3>
                  <p className="text-xs text-[#685859] mt-0.5">
                    Only records checked and confirmed here are admitted into your paid clinician-reviewed report.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmedIdsForPaid(entries.map((e) => e.id))
                    }
                    className="px-2.5 py-1 text-xs font-medium text-[#2D2223] bg-[#F4EDE9] rounded-md hover:bg-[#EAE0DA]"
                  >
                    Confirm All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmedIdsForPaid([])}
                    className="px-2.5 py-1 text-xs font-medium text-[#685859] border border-[#DFD2CB] rounded-md hover:bg-[#FBF8F6]"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>

              {/* Baseline Metrics Confirmation Strip */}
              <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-[#2D2223]">
                    Baseline Profile Included:
                  </strong>{' '}
                  Height {userProfile.heightCm} cm · Weight {userProfile.weightKg}{' '}
                  kg · BMI {bmiValue ?? '—'} kg/m² ({bmiCategory}) · Mood{' '}
                  {currentMood.emoji} {currentMood.label} · Latest Cycle Start{' '}
                  {userProfile.menstrualStartDate || '—'}
                </span>
                <span className="font-mono text-[#356859] font-medium">
                  Verified
                </span>
              </div>

              {/* Record Checklist */}
              <div className="max-h-64 overflow-y-auto divide-y divide-[#E7DDD7] border border-[#E7DDD7] rounded-lg">
                {entries.map((item) => {
                  const checked = confirmedIdsForPaid.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`px-4 py-2.5 flex items-start gap-3 cursor-pointer text-xs transition-colors ${
                        checked ? 'bg-white' : 'bg-[#FBF8F6]/60 opacity-75'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePaidRecordConfirm(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-[#DFD2CB] text-[#8C3B56] focus:ring-[#8C3B56]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px] text-[#8A797A]">
                          <span className="text-[#2D2223] font-medium">
                            {item.date}
                          </span>
                          <span>·</span>
                          <span>{item.id}</span>
                          <span>·</span>
                          <span className="text-[#8C3B56]">
                            {item.category.replace('_', ' ')}
                          </span>
                          <span>·</span>
                          <span>{item.source}</span>
                        </div>
                        <p className="font-medium text-[#2D2223] mt-0.5">
                          {item.title}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          checked ? 'text-[#356859]' : 'text-[#8A797A]'
                        }`}
                      >
                        {checked ? 'Confirmed' : 'Excluded'}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="paid-confirmation-note"
                  className="block text-xs font-medium text-[#2D2223] mb-1"
                >
                  Human-Confirmation Statement &amp; Priority Question for Reviewing Doctor
                </label>
                <input
                  id="paid-confirmation-note"
                  type="text"
                  value={confirmationNote}
                  onChange={(e) => setConfirmationNote(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>
            </div>

            {/* Step 2B: Select Online Reviewing Doctor */}
            <div className="space-y-3 pt-2 border-t border-[#E7DDD7]">
              <h3 className="font-display text-sm font-semibold text-[#2D2223] flex items-center gap-2">
                <Stethoscope
                  className="w-4 h-4 text-[#8C3B56]"
                  aria-hidden="true"
                />
                <span>Step 2 · Select Reviewing Doctor Online</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {CLINICIAN_PROFILES.map((doc) => {
                  const active = doc.id === selectedDoctorId;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDoctorId(doc.id)}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#FDF4F6] border-[#8C3B56] ring-1 ring-[#8C3B56]'
                          : 'bg-white border-[#E7DDD7] hover:bg-[#FBF8F6]'
                      }`}
                    >
                      <p className="font-display text-xs font-semibold text-[#2D2223]">
                        {doc.name}, {doc.credentials}
                      </p>
                      <p className="text-[11px] text-[#8C3B56] mt-0.5">
                        {doc.specialty}
                      </p>
                      <p className="text-[11px] text-[#685859] mt-1">
                        {doc.focusAreas.slice(0, 2).join(' · ')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2C: Payment & Submit */}
            <div className="pt-3 border-t border-[#E7DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-[#685859]">
                <Lock className="w-3.5 h-3.5 text-[#8C3B56]" aria-hidden="true" />
                <span>
                  Demo payment flow · PII masked automatically before doctor review synthesis.
                </span>
              </div>
              <button
                type="button"
                disabled={
                  isGeneratingDetailed || confirmedIdsForPaid.length === 0
                }
                onClick={handleGeneratePaidDetailedReport}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <CreditCard className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isGeneratingDetailed
                    ? 'Submitting for Doctor Review...'
                    : `Pay $29 & Generate Doctor-Reviewed Report`}
                </span>
              </button>
            </div>

            {detailedError && (
              <div
                role="alert"
                className="text-xs text-[#7F1D3A] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg p-3.5"
              >
                {detailedError}
              </div>
            )}
          </section>

          {/* Rendered Paid Detailed Monthly Health Report */}
          {detailedReport && (
            <article className="bg-white border border-[#E7DDD7] rounded-xl p-6 sm:p-8 space-y-7">
              <header className="border-b border-[#E7DDD7] pb-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#356859] bg-[#F2F7F5] border border-[#C8DDD5] px-3 py-1 rounded-md">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Paid ($29.00 USD) · Human-Confirmed &amp; Doctor-Reviewed
                  </span>
                  <div className="no-print flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyDetailed}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2D2223] bg-[#F4EDE9] rounded-lg hover:bg-[#EAE0DA]"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {copiedDetailed ? 'Copied Report' : 'Copy Report'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435]"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Print Report</span>
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="font-display text-2xl font-bold text-[#2D2223]">
                    Detailed Monthly Health Report
                  </h2>
                  <p className="text-xs text-[#685859] mt-1 font-mono tabular-nums">
                    {detailedReport.reviewSignOffStamp} ·{' '}
                    {detailedReport.humanConfirmedRecordIds.length} Confirmed Records
                  </p>
                </div>
              </header>

              {/* Executive Clinical Summary */}
              <section className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-[#8C3B56]">
                  Executive Clinical Summary
                </h3>
                <p className="text-sm text-[#2D2223] leading-relaxed">
                  {detailedReport.executiveClinicalSummary}
                </p>
              </section>

              {/* Detailed System Analyses */}
              <section className="space-y-4">
                <h3 className="font-display text-lg font-semibold text-[#2D2223]">
                  Detailed Multi-System Analyses
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {detailedReport.systemAnalyses.map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-[#E7DDD7] rounded-lg p-4 space-y-2"
                    >
                      <h4 className="text-sm font-semibold text-[#2D2223]">
                        {item.domain}
                      </h4>
                      <p className="text-xs text-[#685859] leading-relaxed">
                        {item.detailedAnalysis}
                      </p>
                      {item.citedRecordIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-[#8C3B56]">
                          <span className="text-[#8A797A]">Records:</span>
                          {item.citedRecordIds.map((rid) => (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => setInspectedRecordId(rid)}
                              className="underline underline-offset-2"
                            >
                              {rid}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Precise Health Advice (Real-Doctor Online Review) */}
              <section className="space-y-4 border-t border-[#E7DDD7] pt-6">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <h3 className="font-display text-lg font-semibold text-[#2D2223]">
                    Precise Health Advice · Reviewed by {detailedReport.reviewerName}
                  </h3>
                  <span className="text-xs font-mono text-[#356859]">
                    {detailedReport.reviewerSpecialty}
                  </span>
                </div>
                <div className="space-y-3">
                  {detailedReport.preciseDoctorAdvice.map((advice, idx) => (
                    <div
                      key={idx}
                      className="border border-[#C8DDD5] bg-[#F2F7F5]/60 rounded-lg p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#2D2223]">
                          {idx + 1}. {advice.focusArea}
                        </h4>
                        <span className="text-[11px] font-mono text-[#356859] font-medium">
                          Timeline: {advice.followUpTimeline}
                        </span>
                      </div>
                      <p className="text-xs text-[#2D2223] leading-relaxed">
                        {advice.clinicianAdvice}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recommended Lab or Visit Actions */}
              <section className="space-y-2 border-t border-[#E7DDD7] pt-5">
                <h3 className="font-display text-sm font-semibold text-[#2D2223]">
                  Recommended Next Steps &amp; Follow-Up Actions
                </h3>
                <ul className="space-y-1.5 text-xs text-[#2D2223]">
                  {detailedReport.recommendedLabOrVisitActions.map((act, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#356859] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </article>
          )}
        </div>
      )}
    </div>
  );
};
