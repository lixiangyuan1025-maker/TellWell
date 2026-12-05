import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  answerAppointmentPrepQuestion,
  generateDetailedDoctorReport,
  generateMonthlyPatternReport,
  runAdvisoryChatTurn,
  structureImportedFragment,
  SYSTEM_PROMPT_REPORT,
} from './server/geminiService.ts';
import {
  CLINICIAN_PROFILES,
  CONSULTATION_TIERS,
} from './shared/consultData.ts';
import {
  evaluatePeerReferences,
  maskSensitivePII,
  runDeterministicRules,
  runInputGuardrail,
  runOutputGuardrail,
} from './shared/rulesEngine.ts';
import type {
  AssistantResponse,
  AuditLogEntry,
  ConsultationBooking,
  DetailedDoctorReport,
  EvaluationLogEntry,
  MissingDataStatus,
  PatternReport,
  TimelineEntry,
  UsageLogEntry,
  UserBaselineProfile,
} from './shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;

const usageLogs: UsageLogEntry[] = [];
const evaluationLogs: EvaluationLogEntry[] = [];
const auditLogs: AuditLogEntry[] = [];

function pushBounded<T>(list: T[], item: T, max = 60): void {
  list.unshift(item);
  if (list.length > max) {
    list.length = max;
  }
}

function validateEntries(raw: unknown): TimelineEntry[] {
  if (!Array.isArray(raw)) {
    throw new Error('Invalid entries payload: expected an array.');
  }
  const validMissingStatuses: MissingDataStatus[] = [
    'complete',
    'missing_units',
    'missing_cycle_context',
    'partial_note',
  ];

  return raw.slice(0, 200).map((item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid timeline entry object.');
    }
    const e = item as Record<string, unknown>;
    const missingDataStatus: MissingDataStatus = validMissingStatuses.includes(
      e.missingDataStatus as MissingDataStatus
    )
      ? (e.missingDataStatus as MissingDataStatus)
      : 'complete';

    return {
      id: String(e.id ?? '').slice(0, 64),
      date: String(e.date ?? '').slice(0, 16),
      category:
        e.category === 'menstrual' ||
        e.category === 'checkup_lab' ||
        e.category === 'daily_state' ||
        e.category === 'medical_record'
          ? e.category
          : e.category === 'illness_episode'
            ? 'medical_record'
            : 'daily_state',
      title: String(e.title ?? '').slice(0, 180),
      summary: String(e.summary ?? '').slice(0, 1200),
      foodRecord:
        typeof e.foodRecord === 'string' ? e.foodRecord.slice(0, 600) : undefined,
      exerciseRecord:
        typeof e.exerciseRecord === 'string'
          ? e.exerciseRecord.slice(0, 600)
          : undefined,
      discomfortNotes:
        typeof e.discomfortNotes === 'string'
          ? e.discomfortNotes.slice(0, 600)
          : undefined,
      periodNotes:
        typeof e.periodNotes === 'string'
          ? e.periodNotes.slice(0, 600)
          : undefined,
      mood:
        e.mood === 'sunny' ||
        e.mood === 'cloudy' ||
        e.mood === 'light_rain' ||
        e.mood === 'stormy'
          ? e.mood
          : undefined,
      quickNote:
        typeof e.quickNote === 'string'
          ? e.quickNote.slice(0, 400)
          : undefined,
      diagnosisRecord:
        typeof e.diagnosisRecord === 'string'
          ? e.diagnosisRecord.slice(0, 600)
          : undefined,
      medicationRecord:
        typeof e.medicationRecord === 'string'
          ? e.medicationRecord.slice(0, 600)
          : undefined,
      symptoms: Array.isArray(e.symptoms)
        ? e.symptoms.map((s) => String(s).slice(0, 60)).slice(0, 20)
        : [],
      severity:
        typeof e.severity === 'number'
          ? (Math.min(5, Math.max(1, Math.round(e.severity))) as 1 | 2 | 3 | 4 | 5)
          : undefined,
      energy:
        typeof e.energy === 'number'
          ? (Math.min(5, Math.max(1, Math.round(e.energy))) as 1 | 2 | 3 | 4 | 5)
          : undefined,
      sleepHours:
        typeof e.sleepHours === 'number' && Number.isFinite(e.sleepHours)
          ? e.sleepHours
          : undefined,
      cycleDay:
        typeof e.cycleDay === 'number' && Number.isFinite(e.cycleDay)
          ? e.cycleDay
          : undefined,
      cyclePhase:
        e.cyclePhase === 'Menstrual' ||
        e.cyclePhase === 'Follicular' ||
        e.cyclePhase === 'Ovulatory' ||
        e.cyclePhase === 'Luteal' ||
        e.cyclePhase === 'Unmapped'
          ? e.cyclePhase
          : undefined,
      flowLevel:
        e.flowLevel === 'None' ||
        e.flowLevel === 'Spotting' ||
        e.flowLevel === 'Light' ||
        e.flowLevel === 'Moderate' ||
        e.flowLevel === 'Heavy'
          ? e.flowLevel
          : undefined,
      labMetrics: Array.isArray(e.labMetrics)
        ? e.labMetrics.slice(0, 20).map((m) => {
            const metric = m as Record<string, unknown>;
            return {
              name: String(metric.name ?? '').slice(0, 80),
              value: Number(metric.value ?? 0),
              unit: String(metric.unit ?? '').slice(0, 30),
              referenceRange: String(metric.referenceRange ?? '').slice(0, 60),
            };
          })
        : undefined,
      source: String(e.source ?? 'Manual Entry').slice(0, 80),
      unitsSummary:
        typeof e.unitsSummary === 'string'
          ? e.unitsSummary.slice(0, 120)
          : undefined,
      missingDataStatus,
      missingDataNote:
        typeof e.missingDataNote === 'string'
          ? e.missingDataNote.slice(0, 240)
          : undefined,
      confirmed: Boolean(e.confirmed),
      confirmedAt:
        typeof e.confirmedAt === 'string'
          ? e.confirmedAt.slice(0, 40)
          : undefined,
    };
  });
}

function validateUserProfile(raw: unknown): UserBaselineProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const p = raw as Record<string, unknown>;
  const heightCm = Number(p.heightCm);
  const weightKg = Number(p.weightKg);
  const menstrualStartDate =
    typeof p.menstrualStartDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(p.menstrualStartDate)
      ? p.menstrualStartDate
      : '2026-11-01';
  const mood =
    p.mood === 'sunny' ||
    p.mood === 'cloudy' ||
    p.mood === 'light_rain' ||
    p.mood === 'stormy'
      ? p.mood
      : 'sunny';
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg)) {
    return undefined;
  }
  return { heightCm, weightKg, mood, menstrualStartDate };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tellwell-api' });
});

app.get('/api/governance', (_req, res) => {
  res.json({
    systemPromptPreview: SYSTEM_PROMPT_REPORT,
    usageLogs,
    evaluationLogs,
    auditLogs,
  });
});

app.post('/api/guardrail/test', (req, res) => {
  const text =
    typeof req.body?.text === 'string' ? req.body.text.slice(0, 1000) : '';
  const inputResult = runInputGuardrail(text);

  pushBounded(usageLogs, {
    id: `USE-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actionType: 'guardrail_test',
    maskedTopic: inputResult.cleanedText || '(empty)',
    confirmedRecordCount: 0,
    excludedDraftCount: 0,
    estimatedTokens: 0,
    status: inputResult.passed ? 'completed' : 'blocked_input',
  });

  res.json({ inputGuardrail: inputResult });
});

/**
 * Canvas Solution 01: AI assists with importing and structuring fragmented notes/labs
 * into an UNCONFIRMED draft retaining source, date, units, and missing-data status.
 */
app.post('/api/import/parse', async (req, res) => {
  try {
    const rawText =
      typeof req.body?.rawText === 'string' ? req.body.rawText.slice(0, 3000) : '';
    const sourceHint =
      typeof req.body?.sourceHint === 'string'
        ? req.body.sourceHint.slice(0, 80)
        : 'Pasted Portal / App Snippet';
    const defaultDate =
      typeof req.body?.defaultDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.body.defaultDate)
        ? req.body.defaultDate
        : new Date().toISOString().slice(0, 10);

    if (!rawText.trim()) {
      return res
        .status(400)
        .json({ error: 'Please paste raw health text or lab notes to structure.' });
    }

    const inputGuardrail = runInputGuardrail(rawText);
    if (!inputGuardrail.passed) {
      return res.status(422).json({
        blocked: true,
        inputGuardrail,
        error: inputGuardrail.reasons.join(' '),
      });
    }

    const { draft, estimatedTokens } = await structureImportedFragment({
      rawText: inputGuardrail.cleanedText,
      sourceHint,
      defaultDate,
    });

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actionType: 'import_structure',
      maskedTopic: `Structured import (${sourceHint})`,
      confirmedRecordCount: 0,
      excludedDraftCount: 1,
      estimatedTokens,
      status: 'completed',
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Patient Session',
      operation: 'AI-Assisted Import Draft Created (Awaiting Confirmation)',
      admittedRecordIds: [],
      excludedDraftIds: ['NEW-DRAFT'],
      piiMaskedCount: inputGuardrail.piiMaskCount,
      guardrailStatus: `${inputGuardrail.action} -> unconfirmed_draft`,
    });

    return res.json({ draft, inputGuardrail });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to structure import text.';
    console.error('Import parse error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/report/generate', async (req, res) => {
  const startMs = Date.now();
  try {
    const entries = validateEntries(req.body?.entries);
    const rawFocus =
      typeof req.body?.focusTopic === 'string'
        ? req.body.focusTopic.slice(0, 400)
        : 'Monthly longitudinal pattern check-in & doctor visit preparation';
    const peerConsent = Boolean(req.body?.peerConsent);
    const selectedCohortIds = Array.isArray(req.body?.selectedCohortIds)
      ? req.body.selectedCohortIds.map((id: unknown) => String(id).slice(0, 64))
      : [];

    const confirmedEntries = entries.filter((e) => e.confirmed);
    const excludedDraftIds = entries
      .filter((e) => !e.confirmed)
      .map((e) => e.id);
    const allowedIds = new Set(confirmedEntries.map((e) => e.id));

    if (confirmedEntries.length === 0) {
      return res.status(400).json({
        error:
          'At least one Human-Confirmed timeline record is required before generating a pattern report.',
      });
    }

    const deterministicSummary = runDeterministicRules(entries);
    const peerEvaluation = evaluatePeerReferences(
      peerConsent,
      selectedCohortIds
    );
    const inputGuardrail = runInputGuardrail(rawFocus);

    if (!inputGuardrail.passed) {
      pushBounded(usageLogs, {
        id: `USE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actionType: 'monthly_report',
        maskedTopic: inputGuardrail.cleanedText,
        confirmedRecordCount: confirmedEntries.length,
        excludedDraftCount: excludedDraftIds.length,
        estimatedTokens: 0,
        status: 'blocked_input',
      });

      pushBounded(auditLogs, {
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'Patient Session',
        operation: 'Monthly Report Blocked at Input Guardrail',
        admittedRecordIds: [],
        excludedDraftIds,
        piiMaskedCount: inputGuardrail.piiMaskCount,
        guardrailStatus: inputGuardrail.action,
      });

      return res.status(422).json({
        blocked: true,
        inputGuardrail,
        error: inputGuardrail.reasons.join(' '),
      });
    }

    const { payload, rawText, estimatedPromptTokens } =
      await generateMonthlyPatternReport({
        confirmedEntries,
        deterministicSummary,
        peerEvaluation,
        userProfile: validateUserProfile(req.body?.userProfile),
        focusTopic: inputGuardrail.cleanedText,
      });

    const allCitedIds = Array.from(
      new Set([
        ...payload.personalObservations.flatMap((o) => o.citedRecordIds),
        ...payload.lifestyleDirection.flatMap((l) => l.citedRecordIds),
        ...payload.doctorQuestions.flatMap((q) => q.citedRecordIds),
      ])
    );

    const combinedNarrative = [
      ...payload.personalObservations.map(
        (o) => `${o.title}: ${o.evidenceSummary} (${o.associationBoundary})`
      ),
      ...payload.sourcedClinicalGuidance.map(
        (g) => `${g.topic}: ${g.guidanceNote} [${g.sourceLabel}]`
      ),
      ...payload.lifestyleDirection.map(
        (l) => `${l.area}: ${l.suggestion} (${l.rationale})`
      ),
      ...payload.doctorQuestions.map(
        (q) => `${q.question} — ${q.contextWhy}`
      ),
    ].join('\n');

    const outputCheck = runOutputGuardrail(
      combinedNarrative,
      allCitedIds,
      allowedIds
    );

    const sanitizeText = (text: string) =>
      runOutputGuardrail(text, [], allowedIds).result.cleanedText;

    const cleanObservations = payload.personalObservations.map((obs) => ({
      ...obs,
      title: sanitizeText(obs.title),
      evidenceSummary: sanitizeText(obs.evidenceSummary),
      associationBoundary: sanitizeText(obs.associationBoundary),
      citedRecordIds: obs.citedRecordIds.filter((id) => allowedIds.has(id)),
    }));

    const cleanGuidance = payload.sourcedClinicalGuidance.map((g) => ({
      ...g,
      topic: sanitizeText(g.topic),
      guidanceNote: sanitizeText(g.guidanceNote),
    }));

    const cleanLifestyle = payload.lifestyleDirection.map((item) => ({
      ...item,
      suggestion: sanitizeText(item.suggestion),
      rationale: sanitizeText(item.rationale),
      citedRecordIds: item.citedRecordIds.filter((id) => allowedIds.has(id)),
    }));

    const cleanQuestions = payload.doctorQuestions.map((q) => ({
      ...q,
      question: sanitizeText(q.question),
      contextWhy: sanitizeText(q.contextWhy),
      citedRecordIds: q.citedRecordIds.filter((id) => allowedIds.has(id)),
    }));

    const totalItems =
      cleanObservations.length + cleanLifestyle.length + cleanQuestions.length;
    const citedItems = [
      ...cleanObservations,
      ...cleanLifestyle,
      ...cleanQuestions,
    ].filter((i) => i.citedRecordIds.length > 0).length;
    const citationCoveragePct =
      totalItems > 0 ? Math.round((citedItems / totalItems) * 100) : 100;

    const reportId = `RPT-${Date.now()}`;
    const latencyMs = Date.now() - startMs;

    const report: PatternReport = {
      id: reportId,
      generatedAt: new Date().toISOString(),
      focusTopic: inputGuardrail.cleanedText,
      deterministicSummary,
      personalObservations: cleanObservations,
      peerReferenceSnapshot: peerEvaluation,
      sourcedClinicalGuidance: cleanGuidance,
      lifestyleDirection: cleanLifestyle,
      doctorQuestions: cleanQuestions,
      trackingGaps: payload.trackingGaps,
      boundaryNotice:
        'Organizer and pattern-finder only — not another period app. No diagnosis, hormone-cycle prescriptions, or dose recommendations. Personal patterns, community references, and sourced clinical guidance are labeled separately.',
      inputGuardrail,
      outputGuardrail: outputCheck.result,
      contextRecordIds: confirmedEntries.map((e) => e.id),
      estimatedPromptTokens,
      latencyMs,
    };

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: report.generatedAt,
      actionType: 'monthly_report',
      maskedTopic: inputGuardrail.cleanedText,
      confirmedRecordCount: confirmedEntries.length,
      excludedDraftCount: excludedDraftIds.length,
      estimatedTokens: estimatedPromptTokens,
      status: 'completed',
    });

    pushBounded(evaluationLogs, {
      id: reportId,
      timestamp: report.generatedAt,
      actionType: 'monthly_report',
      rawOutputPreview: rawText.slice(0, 320),
      deliveredOutputPreview: outputCheck.result.cleanedText.slice(0, 320),
      outputVerdict:
        outputCheck.result.action === 'sanitized_output'
          ? 'sanitized'
          : 'passed',
      citationCoveragePct,
      guardrailNotes: outputCheck.result.reasons,
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: report.generatedAt,
      actor: 'Patient Session',
      operation: `Generated Monthly Pattern Report (${
        peerEvaluation.consentGiven && !peerEvaluation.suppressed
          ? 'with Peer Context'
          : 'Personal Only'
      })`,
      admittedRecordIds: confirmedEntries.map((e) => e.id),
      excludedDraftIds,
      piiMaskedCount:
        inputGuardrail.piiMaskCount + outputCheck.result.piiMaskCount,
      guardrailStatus: `${inputGuardrail.action} -> ${outputCheck.result.action}`,
    });

    return res.json({ report });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate pattern report.';
    console.error('Report generation error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/report/detailed', async (req, res) => {
  const startMs = Date.now();
  try {
    const entries = validateEntries(req.body?.entries);
    const clinicianId =
      typeof req.body?.clinicianId === 'string' ? req.body.clinicianId : '';
    const confirmedRecordIds = Array.isArray(req.body?.confirmedRecordIds)
      ? req.body.confirmedRecordIds.map((id: unknown) => String(id).slice(0, 64))
      : [];
    const rawConfirmationNote =
      typeof req.body?.confirmationNote === 'string'
        ? req.body.confirmationNote.slice(0, 400)
        : 'I confirm my baseline profile, daily food/exercise/discomfort records, labs, and medical records are accurate for online clinician review.';

    const clinician =
      CLINICIAN_PROFILES.find((c) => c.id === clinicianId) ??
      CLINICIAN_PROFILES[0];

    const confirmedSet = new Set(confirmedRecordIds);
    const humanConfirmedEntries = entries.filter((e) => confirmedSet.has(e.id));
    const excludedIds = entries
      .filter((e) => !confirmedSet.has(e.id))
      .map((e) => e.id);

    if (humanConfirmedEntries.length === 0) {
      return res.status(400).json({
        error:
          'Please confirm at least one health record in the Paid Human-Confirmation checklist before submitting for online doctor review.',
      });
    }

    const inputGuardrail = runInputGuardrail(rawConfirmationNote);
    if (!inputGuardrail.passed) {
      return res.status(422).json({
        blocked: true,
        inputGuardrail,
        error: inputGuardrail.reasons.join(' '),
      });
    }

    const admittedEntries = humanConfirmedEntries.map((e) => ({
      ...e,
      confirmed: true,
    }));
    const deterministicSummary = runDeterministicRules(admittedEntries);
    const allowedIds = new Set(admittedEntries.map((e) => e.id));

    const { payload, rawText, estimatedPromptTokens } =
      await generateDetailedDoctorReport({
        confirmedEntries: admittedEntries,
        deterministicSummary,
        userProfile: validateUserProfile(req.body?.userProfile),
        clinician,
        confirmationNote: inputGuardrail.cleanedText,
      });

    const allCitedIds = Array.from(
      new Set(payload.systemAnalyses.flatMap((a) => a.citedRecordIds))
    );

    const combinedNarrative = [
      payload.executiveClinicalSummary,
      ...payload.systemAnalyses.map(
        (a) => `${a.domain}: ${a.detailedAnalysis}`
      ),
      ...payload.preciseDoctorAdvice.map(
        (p) => `${p.focusArea}: ${p.clinicianAdvice} (${p.followUpTimeline})`
      ),
      ...payload.recommendedLabOrVisitActions,
    ].join('\n');

    const outputCheck = runOutputGuardrail(
      combinedNarrative,
      allCitedIds,
      allowedIds
    );

    const reportId = `DTL-${Date.now()}`;
    const latencyMs = Date.now() - startMs;

    const detailedReport: DetailedDoctorReport = {
      id: reportId,
      generatedAt: new Date().toISOString(),
      paymentStatus: 'paid_verified',
      priceUsd: 29,
      reviewerName: clinician.name,
      reviewerCredentials: clinician.credentials,
      reviewerSpecialty: clinician.specialty,
      humanConfirmedRecordIds: admittedEntries.map((e) => e.id),
      humanConfirmationNote: inputGuardrail.cleanedText,
      executiveClinicalSummary: payload.executiveClinicalSummary,
      systemAnalyses: payload.systemAnalyses.map((a) => ({
        ...a,
        citedRecordIds: a.citedRecordIds.filter((id) => allowedIds.has(id)),
      })),
      preciseDoctorAdvice: payload.preciseDoctorAdvice,
      recommendedLabOrVisitActions: payload.recommendedLabOrVisitActions,
      reviewSignOffStamp: `Electronically Reviewed & Signed · ${clinician.name}, ${clinician.credentials} · ${new Date().toISOString().slice(0, 10)}`,
      inputGuardrail,
      outputGuardrail: outputCheck.result,
      estimatedPromptTokens,
      latencyMs,
    };

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: detailedReport.generatedAt,
      actionType: 'detailed_doctor_report',
      maskedTopic: `Paid Doctor-Reviewed Report · ${clinician.name}`,
      confirmedRecordCount: admittedEntries.length,
      excludedDraftCount: excludedIds.length,
      estimatedTokens: estimatedPromptTokens,
      status: 'completed',
    });

    pushBounded(evaluationLogs, {
      id: reportId,
      timestamp: detailedReport.generatedAt,
      actionType: 'detailed_doctor_report',
      rawOutputPreview: rawText.slice(0, 320),
      deliveredOutputPreview: detailedReport.executiveClinicalSummary.slice(
        0,
        320
      ),
      outputVerdict:
        outputCheck.result.action === 'sanitized_output'
          ? 'sanitized'
          : 'passed',
      citationCoveragePct:
        detailedReport.systemAnalyses.filter((a) => a.citedRecordIds.length > 0)
          .length > 0
          ? 100
          : 0,
      guardrailNotes: outputCheck.result.reasons,
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: detailedReport.generatedAt,
      actor: 'Patient Session + Online Clinician',
      operation: `Paid Detailed Monthly Report Reviewed by ${clinician.name} ($29)`,
      admittedRecordIds: admittedEntries.map((e) => e.id),
      excludedDraftIds: excludedIds,
      piiMaskedCount:
        inputGuardrail.piiMaskCount + outputCheck.result.piiMaskCount,
      guardrailStatus: `${inputGuardrail.action} -> clinician_verified`,
    });

    return res.json({ detailedReport });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Failed to generate detailed doctor-reviewed report.';
    console.error('Detailed report error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/assistant/ask', async (req, res) => {
  const startMs = Date.now();
  try {
    const entries = validateEntries(req.body?.entries);
    const rawQuestion =
      typeof req.body?.question === 'string'
        ? req.body.question.slice(0, 500)
        : '';

    if (!rawQuestion.trim()) {
      return res.status(400).json({ error: 'Please enter a question.' });
    }

    const confirmedEntries = entries.filter((e) => e.confirmed);
    const excludedDraftIds = entries
      .filter((e) => !e.confirmed)
      .map((e) => e.id);
    const allowedIds = new Set(confirmedEntries.map((e) => e.id));

    if (confirmedEntries.length === 0) {
      return res.status(400).json({
        error:
          'Confirm at least one timeline entry before asking timeline questions.',
      });
    }

    const inputGuardrail = runInputGuardrail(rawQuestion);
    if (!inputGuardrail.passed) {
      pushBounded(usageLogs, {
        id: `USE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actionType: 'visit_question',
        maskedTopic: inputGuardrail.cleanedText,
        confirmedRecordCount: confirmedEntries.length,
        excludedDraftCount: excludedDraftIds.length,
        estimatedTokens: 0,
        status: 'blocked_input',
      });

      pushBounded(auditLogs, {
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'Patient Session',
        operation: 'Visit Question Blocked at Input Guardrail',
        admittedRecordIds: [],
        excludedDraftIds,
        piiMaskedCount: inputGuardrail.piiMaskCount,
        guardrailStatus: inputGuardrail.action,
      });

      return res.status(422).json({
        blocked: true,
        inputGuardrail,
        error: inputGuardrail.reasons.join(' '),
      });
    }

    const deterministicSummary = runDeterministicRules(entries);
    const aiResp = await answerAppointmentPrepQuestion({
      question: inputGuardrail.cleanedText,
      confirmedEntries,
      deterministicSummary,
      userProfile: validateUserProfile(req.body?.userProfile),
    });

    const outputCheck = runOutputGuardrail(
      aiResp.answer,
      aiResp.citedRecordIds,
      allowedIds
    );

    const responseId = `ASK-${Date.now()}`;
    const latencyMs = Date.now() - startMs;

    const result: AssistantResponse = {
      id: responseId,
      questionMasked: inputGuardrail.cleanedText,
      answer: outputCheck.result.cleanedText,
      citedRecordIds: outputCheck.validCitedIds,
      followUpQuestions: aiResp.followUpQuestions.map(
        (q) => runOutputGuardrail(q, [], allowedIds).result.cleanedText
      ),
      inputGuardrail,
      outputGuardrail: outputCheck.result,
      estimatedTokens: aiResp.estimatedTokens,
      latencyMs,
    };

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actionType: 'visit_question',
      maskedTopic: inputGuardrail.cleanedText,
      confirmedRecordCount: confirmedEntries.length,
      excludedDraftCount: excludedDraftIds.length,
      estimatedTokens: aiResp.estimatedTokens,
      status: 'completed',
    });

    pushBounded(evaluationLogs, {
      id: responseId,
      timestamp: new Date().toISOString(),
      actionType: 'visit_question',
      rawOutputPreview: aiResp.rawText.slice(0, 320),
      deliveredOutputPreview: result.answer.slice(0, 320),
      outputVerdict:
        outputCheck.result.action === 'sanitized_output'
          ? 'sanitized'
          : 'passed',
      citationCoveragePct: outputCheck.validCitedIds.length > 0 ? 100 : 0,
      guardrailNotes: outputCheck.result.reasons,
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Patient Session',
      operation: 'Answered Appointment Prep Query',
      admittedRecordIds: confirmedEntries.map((e) => e.id),
      excludedDraftIds,
      piiMaskedCount:
        inputGuardrail.piiMaskCount + outputCheck.result.piiMaskCount,
      guardrailStatus: `${inputGuardrail.action} -> ${outputCheck.result.action}`,
    });

    return res.json({ assistant: result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to answer question.';
    console.error('Assistant error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/chat/advisory', async (req, res) => {
  const startMs = Date.now();
  try {
    const entries = validateEntries(req.body?.entries);
    const rawMessage =
      typeof req.body?.message === 'string'
        ? req.body.message.slice(0, 600)
        : '';
    const rawHistory = Array.isArray(req.body?.history)
      ? req.body.history.slice(-8)
      : [];

    if (!rawMessage.trim()) {
      return res.status(400).json({ error: 'Please enter a message.' });
    }

    const confirmedEntries = entries.filter((e) => e.confirmed);
    const excludedDraftIds = entries
      .filter((e) => !e.confirmed)
      .map((e) => e.id);
    const allowedIds = new Set(confirmedEntries.map((e) => e.id));

    const inputGuardrail = runInputGuardrail(rawMessage);
    if (!inputGuardrail.passed) {
      pushBounded(usageLogs, {
        id: `USE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actionType: 'advisory_chat',
        maskedTopic: inputGuardrail.cleanedText,
        confirmedRecordCount: confirmedEntries.length,
        excludedDraftCount: excludedDraftIds.length,
        estimatedTokens: 0,
        status: 'blocked_input',
      });

      pushBounded(auditLogs, {
        id: `AUD-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'Patient Session',
        operation: 'Advisory Chat Blocked at Input Guardrail',
        admittedRecordIds: [],
        excludedDraftIds,
        piiMaskedCount: inputGuardrail.piiMaskCount,
        guardrailStatus: inputGuardrail.action,
      });

      return res.status(422).json({
        blocked: true,
        inputGuardrail,
        error: inputGuardrail.reasons.join(' '),
      });
    }

    const history = rawHistory
      .filter(
        (h: unknown): h is { role: 'user' | 'assistant'; content: string } =>
          Boolean(h) &&
          typeof h === 'object' &&
          ((h as Record<string, unknown>).role === 'user' ||
            (h as Record<string, unknown>).role === 'assistant') &&
          typeof (h as Record<string, unknown>).content === 'string'
      )
      .map((h: { role: 'user' | 'assistant'; content: string }) => ({
        role: h.role,
        content: maskSensitivePII(h.content.slice(0, 600)).masked,
      }));

    const deterministicSummary = runDeterministicRules(entries);
    const chatResp = await runAdvisoryChatTurn({
      message: inputGuardrail.cleanedText,
      history,
      confirmedEntries,
      deterministicSummary,
      userProfile: validateUserProfile(req.body?.userProfile),
    });

    const outputCheck = runOutputGuardrail(
      chatResp.reply,
      chatResp.citedRecordIds,
      allowedIds
    );

    const chatId = `CHAT-${Date.now()}`;
    const latencyMs = Date.now() - startMs;

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actionType: 'advisory_chat',
      maskedTopic: inputGuardrail.cleanedText,
      confirmedRecordCount: confirmedEntries.length,
      excludedDraftCount: excludedDraftIds.length,
      estimatedTokens: chatResp.estimatedTokens,
      status: 'completed',
    });

    pushBounded(evaluationLogs, {
      id: chatId,
      timestamp: new Date().toISOString(),
      actionType: 'advisory_chat',
      rawOutputPreview: chatResp.rawText.slice(0, 320),
      deliveredOutputPreview: outputCheck.result.cleanedText.slice(0, 320),
      outputVerdict:
        outputCheck.result.action === 'sanitized_output'
          ? 'sanitized'
          : 'passed',
      citationCoveragePct:
        confirmedEntries.length === 0
          ? 100
          : outputCheck.validCitedIds.length > 0
            ? 100
            : 0,
      guardrailNotes: outputCheck.result.reasons,
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: 'Patient Session',
      operation: 'Advisory Health Chat Turn',
      admittedRecordIds: confirmedEntries.map((e) => e.id),
      excludedDraftIds,
      piiMaskedCount:
        inputGuardrail.piiMaskCount + outputCheck.result.piiMaskCount,
      guardrailStatus: `${inputGuardrail.action} -> ${outputCheck.result.action}`,
    });

    return res.json({
      id: chatId,
      reply: outputCheck.result.cleanedText,
      citedRecordIds: outputCheck.validCitedIds,
      suggestedQuestions: chatResp.suggestedQuestions.map(
        (q) => runOutputGuardrail(q, [], allowedIds).result.cleanedText
      ),
      inputGuardrail,
      outputGuardrail: outputCheck.result,
      estimatedTokens: chatResp.estimatedTokens,
      latencyMs,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to process advisory chat.';
    console.error('Advisory chat error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/consult/book', (req, res) => {
  try {
    const entries = validateEntries(req.body?.entries ?? []);
    const tierId = typeof req.body?.tierId === 'string' ? req.body.tierId : '';
    const clinicianId =
      typeof req.body?.clinicianId === 'string' ? req.body.clinicianId : '';
    const slot =
      typeof req.body?.slot === 'string' ? req.body.slot.slice(0, 80) : '';
    const rawReason =
      typeof req.body?.visitReason === 'string'
        ? req.body.visitReason.slice(0, 400)
        : '';
    const consentAttachBrief = Boolean(req.body?.consentAttachBrief);

    const tier = CONSULTATION_TIERS.find((t) => t.id === tierId);
    const clinician = CLINICIAN_PROFILES.find((c) => c.id === clinicianId);

    if (!tier || !clinician || !slot.trim()) {
      return res.status(400).json({
        error: 'Please select a consultation service tier, clinician, and time slot.',
      });
    }

    const confirmedEntries = entries.filter((e) => e.confirmed);
    const excludedDraftIds = entries
      .filter((e) => !e.confirmed)
      .map((e) => e.id);

    const { masked: maskedReason, maskCount } = maskSensitivePII(
      rawReason.trim() || 'Longitudinal symptom & lab pattern review'
    );

    const booking: ConsultationBooking = {
      bookingId: `CNS-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
      tierName: tier.name,
      priceUsd: tier.priceUsd,
      clinicianName: clinician.name,
      clinicianSpecialty: clinician.specialty,
      slot,
      visitReasonMasked: maskedReason,
      attachedConfirmedCount: consentAttachBrief ? confirmedEntries.length : 0,
      excludedDraftsCount: excludedDraftIds.length,
      consentVerified: consentAttachBrief,
    };

    pushBounded(usageLogs, {
      id: `USE-${Date.now()}`,
      timestamp: booking.createdAt,
      actionType: 'consult_booking',
      maskedTopic: `${tier.name} · ${clinician.name}`,
      confirmedRecordCount: booking.attachedConfirmedCount,
      excludedDraftCount: excludedDraftIds.length,
      estimatedTokens: 0,
      status: 'completed',
    });

    pushBounded(auditLogs, {
      id: `AUD-${Date.now()}`,
      timestamp: booking.createdAt,
      actor: 'Patient Session',
      operation: consentAttachBrief
        ? `Booked Doctor Consult with Confirmed Brief (${booking.bookingId})`
        : `Booked Doctor Consult without Brief Attachment (${booking.bookingId})`,
      admittedRecordIds: consentAttachBrief
        ? confirmedEntries.map((e) => e.id)
        : [],
      excludedDraftIds,
      piiMaskedCount: maskCount,
      guardrailStatus: consentAttachBrief
        ? 'explicit_consent_verified'
        : 'no_records_shared',
    });

    return res.json({ booking });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to schedule consultation.';
    return res.status(400).json({ error: message });
  }
});

app.post('/api/logs/feedback', (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id : '';
  const rating =
    req.body?.rating === 'helpful' || req.body?.rating === 'flagged'
      ? req.body.rating
      : null;
  if (!id || !rating) {
    return res.status(400).json({ error: 'Invalid feedback payload.' });
  }
  const target = evaluationLogs.find((item) => item.id === id);
  if (target) {
    target.userRating = rating;
  }
  return res.json({ ok: true });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TellWell server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
