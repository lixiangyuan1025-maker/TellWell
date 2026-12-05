import { GoogleGenAI, Type } from '@google/genai';
import {
  calculateBMI,
  getBMICategory,
  maskSensitivePII,
} from '../shared/rulesEngine.ts';
import type {
  ClinicianProfile,
  CyclePhase,
  DeterministicSummary,
  EntryCategory,
  FlowLevel,
  LabMetric,
  MissingDataStatus,
  PeerReferenceEvaluation,
  SourcedGuidanceItem,
  TimelineEntry,
  UserBaselineProfile,
} from '../shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const SYSTEM_PROMPT_REPORT = `You are TellWell's longitudinal health organizer and pattern-finder — strictly NOT a medical advisor, diagnostician, or prescriber.

ABSOLUTE BOUNDARIES (NEVER VIOLATE):
1. Do NOT diagnose any disease, syndrome, or condition (never say "you have", "confirms diagnosis", or assign clinical conditions).
2. Do NOT prescribe, recommend, or adjust any hormone-cycle therapies, supplements, or medication dosages (never mention mg/mcg doses or tell the user to start/stop medications).
3. SEPARATE ASSOCIATION FROM MEDICAL EXPLANATION: State what co-occurred in the user's confirmed logs (evidenceSummary) and explicitly distinguish that timing/co-occurrence is NOT a medical cause (associationBoundary).
4. SEPARATE PERSONAL PATTERNS, PEER CONTEXT, AND SOURCED CLINICAL GUIDANCE:
   - Personal patterns must cite exact record IDs from Human-Confirmed entries (e.g., "REC-2026-09-25").
   - Community/peer context (if consented) is perspective only — never present community averages as a medical norm.
   - Sourced clinical guidance must only summarize general, neutral patient-education concepts (e.g., ACOG cycle-tracking literacy, standard lab reference definitions) and state the source label clearly.
5. ACCOUNT FOR DATA LIMITATIONS: Note missing data flags, unconfirmed drafts held back, and logging frequency.`;

export interface GeneratedReportPayload {
  personalObservations: Array<{
    title: string;
    evidenceSummary: string;
    associationBoundary: string;
    citedRecordIds: string[];
    confidenceNote: string;
  }>;
  sourcedClinicalGuidance: SourcedGuidanceItem[];
  lifestyleDirection: Array<{
    area: 'Nutrition' | 'Movement' | 'Rest & Rhythm';
    suggestion: string;
    rationale: string;
    citedRecordIds: string[];
  }>;
  doctorQuestions: Array<{
    question: string;
    contextWhy: string;
    citedRecordIds: string[];
  }>;
  trackingGaps: string[];
}

export interface GeneratedDetailedDoctorPayload {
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
}

export function buildConfirmedContextBlock(
  confirmedEntries: TimelineEntry[],
  deterministicSummary: DeterministicSummary,
  peerEvaluation?: PeerReferenceEvaluation,
  userProfile?: UserBaselineProfile
): string {
  const sanitizedRecords = confirmedEntries.map((entry) => ({
    id: entry.id,
    date: entry.date,
    category: entry.category,
    title: maskSensitivePII(entry.title).masked,
    summary: maskSensitivePII(entry.summary).masked,
    foodRecord: entry.foodRecord
      ? maskSensitivePII(entry.foodRecord).masked
      : null,
    exerciseRecord: entry.exerciseRecord
      ? maskSensitivePII(entry.exerciseRecord).masked
      : null,
    discomfortNotes: entry.discomfortNotes
      ? maskSensitivePII(entry.discomfortNotes).masked
      : null,
    periodNotes: entry.periodNotes
      ? maskSensitivePII(entry.periodNotes).masked
      : null,
    moodWeather: entry.mood ?? null,
    quickNote: entry.quickNote
      ? maskSensitivePII(entry.quickNote).masked
      : null,
    diagnosisRecord: entry.diagnosisRecord
      ? maskSensitivePII(entry.diagnosisRecord).masked
      : null,
    medicationRecord: entry.medicationRecord
      ? maskSensitivePII(entry.medicationRecord).masked
      : null,
    symptoms: entry.symptoms,
    cycleDay: entry.cycleDay ?? null,
    cyclePhase: entry.cyclePhase ?? 'Unmapped',
    flowLevel: entry.flowLevel ?? null,
    energy: entry.energy ?? null,
    sleepHours: entry.sleepHours ?? null,
    labMetrics: entry.labMetrics ?? [],
    source: entry.source,
    unitsSummary: entry.unitsSummary ?? 'Not specified',
    missingDataStatus: entry.missingDataStatus,
    missingDataNote: entry.missingDataNote ?? null,
  }));

  const bmi = userProfile
    ? calculateBMI(userProfile.heightCm, userProfile.weightKg)
    : null;

  return JSON.stringify(
    {
      userBaselineProfile: userProfile
        ? {
            heightCm: userProfile.heightCm,
            weightKg: userProfile.weightKg,
            bmi,
            bmiCategory: getBMICategory(bmi),
            currentMoodWeather: userProfile.mood ?? 'sunny',
            latestMenstrualStartDate: userProfile.menstrualStartDate,
          }
        : null,
      deterministicRuleFindings: deterministicSummary.findings,
      cycleLengthsDays: deterministicSummary.cycleLengths,
      averageCycleLengthDays: deterministicSummary.avgCycleLength,
      loggingFrequencyPerMonth: deterministicSummary.loggingFrequencyPerMonth,
      missingDataRecordCount: deterministicSummary.missingDataRecordCount,
      symptomPhaseBreakdown: deterministicSummary.symptomFrequencies,
      labTrends: deterministicSummary.labTrends,
      confirmedTimelineRecords: sanitizedRecords,
      optionalPeerContext:
        peerEvaluation &&
        peerEvaluation.consentGiven &&
        !peerEvaluation.suppressed &&
        peerEvaluation.admittedCohorts.length > 0
          ? peerEvaluation.admittedCohorts
          : 'Not included (either unconsented or suppressed due to small group size)',
    },
    null,
    2
  );
}

export async function generateMonthlyPatternReport(params: {
  confirmedEntries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
  peerEvaluation: PeerReferenceEvaluation;
  userProfile?: UserBaselineProfile;
  focusTopic: string;
}): Promise<{
  payload: GeneratedReportPayload;
  rawText: string;
  estimatedPromptTokens: number;
}> {
  const ai = getGeminiClient();
  const contextBlock = buildConfirmedContextBlock(
    params.confirmedEntries,
    params.deterministicSummary,
    params.peerEvaluation,
    params.userProfile
  );

  const userPrompt = `Visit / Monthly Focus Topic: "${params.focusTopic}"

Human-Confirmed Longitudinal Data & Rule-First Findings:
${contextBlock}

Generate a concise Free Brief Monthly Summary Report with clear separation between Personal Patterns, Sourced Clinical Guidance, Lifestyle Direction, and Doctor-Visit Questions:
- personalObservations: 3 to 4 observations grounded in exact confirmed record IDs, each separating "evidenceSummary" (what happened in the logs) from "associationBoundary" (why timing/co-occurrence is not a medical diagnosis or causal proof).
- sourcedClinicalGuidance: 2 neutral, educational reference points (e.g., cycle length variation literacy, ferritin reference context) citing established public sources like "ACOG Patient Education" or "NIH Office of Dietary Supplements" — strictly educational, non-prescriptive, and non-diagnostic.
- lifestyleDirection: 3 gentle, non-prescriptive directions covering Nutrition, Movement, and Rest & Rhythm grounded in cited record IDs.
- doctorQuestions: 3 to 4 concise questions for a short clinical appointment.
- trackingGaps: 2 to 3 honest limitations accounting for missing data status, excluded unconfirmed drafts, and logging frequency.`;

  const estimatedPromptTokens = Math.ceil(
    (SYSTEM_PROMPT_REPORT.length + userPrompt.length) / 4
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: SYSTEM_PROMPT_REPORT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          personalObservations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                evidenceSummary: { type: Type.STRING },
                associationBoundary: { type: Type.STRING },
                citedRecordIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                confidenceNote: { type: Type.STRING },
              },
              required: [
                'title',
                'evidenceSummary',
                'associationBoundary',
                'citedRecordIds',
                'confidenceNote',
              ],
            },
          },
          sourcedClinicalGuidance: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                guidanceNote: { type: Type.STRING },
                sourceLabel: { type: Type.STRING },
              },
              required: ['topic', 'guidanceNote', 'sourceLabel'],
            },
          },
          lifestyleDirection: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                area: { type: Type.STRING },
                suggestion: { type: Type.STRING },
                rationale: { type: Type.STRING },
                citedRecordIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['area', 'suggestion', 'rationale', 'citedRecordIds'],
            },
          },
          doctorQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                contextWhy: { type: Type.STRING },
                citedRecordIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['question', 'contextWhy', 'citedRecordIds'],
            },
          },
          trackingGaps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'personalObservations',
          'sourcedClinicalGuidance',
          'lifestyleDirection',
          'doctorQuestions',
          'trackingGaps',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as GeneratedReportPayload;

  const normalizedLifestyle = (parsed.lifestyleDirection ?? []).map((item) => {
    const areaLower = item.area.toLowerCase();
    const area: 'Nutrition' | 'Movement' | 'Rest & Rhythm' =
      areaLower.includes('nutri')
        ? 'Nutrition'
        : areaLower.includes('move')
          ? 'Movement'
          : 'Rest & Rhythm';
    return { ...item, area };
  });

  return {
    payload: {
      personalObservations: parsed.personalObservations ?? [],
      sourcedClinicalGuidance: parsed.sourcedClinicalGuidance ?? [],
      lifestyleDirection: normalizedLifestyle,
      doctorQuestions: parsed.doctorQuestions ?? [],
      trackingGaps: parsed.trackingGaps ?? [],
    },
    rawText,
    estimatedPromptTokens,
  };
}

export async function generateDetailedDoctorReport(params: {
  confirmedEntries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
  userProfile?: UserBaselineProfile;
  clinician: ClinicianProfile;
  confirmationNote: string;
}): Promise<{
  payload: GeneratedDetailedDoctorPayload;
  rawText: string;
  estimatedPromptTokens: number;
}> {
  const ai = getGeminiClient();
  const contextBlock = buildConfirmedContextBlock(
    params.confirmedEntries,
    params.deterministicSummary,
    undefined,
    params.userProfile
  );

  const clinicianInstruction = `You are assisting in preparing a Paid Detailed Monthly Health Report reviewed by a licensed physician (${params.clinician.name}, ${params.clinician.credentials}, ${params.clinician.specialty}).

REQUIREMENTS:
- Ground every analysis in the user's Human-Confirmed records, baseline metrics (height, weight, BMI, menstrual start date), food records, exercise records, physical discomfort notes, lab metrics, and medical records (diagnosis & medication history).
- Cite exact record IDs from the Human-Confirmed list in every system analysis.
- Do NOT invent new prescriptions or assign definitive new clinical diagnoses beyond what is already recorded in the patient's confirmed medical records; instead, provide precise, actionable clinical-review guidance, targeted lifestyle/nutrition adjustments, and concrete lab/visit follow-up recommendations as part of the doctor's online review summary.`;

  const userPrompt = `Patient Human-Confirmation Note: "${params.confirmationNote}"

Human-Confirmed Records & Baseline Data Submitted for Paid Real-Doctor Review:
${contextBlock}

Generate the Detailed Monthly Health Report & Doctor-Reviewed Guidance:
- executiveClinicalSummary: 3–4 sentences synthesizing body metrics (BMI), cycle interval trends, lab trajectories, medical record history, and daily lifestyle drivers.
- systemAnalyses: 4 thorough domain analyses covering:
  1. "Cycle Rhythm & Menstrual Flow"
  2. "Nutrition, Iron Stores & Lab Biomarkers"
  3. "Exercise Load, Sleep & Energy Recovery"
  4. "Physical Discomfort & Medical Record Correlation"
  Each must cite exact confirmed record IDs.
- preciseDoctorAdvice: 3 precise, individualized clinical-review recommendations tailored to the confirmed logs and reviewed by ${params.clinician.name}, each with a concrete followUpTimeline.
- recommendedLabOrVisitActions: 3 specific follow-up steps (e.g., lab re-checks, symptom tracking checkpoints, or visit scheduling).`;

  const estimatedPromptTokens = Math.ceil(
    (clinicianInstruction.length + userPrompt.length) / 4
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: clinicianInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveClinicalSummary: { type: Type.STRING },
          systemAnalyses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                domain: { type: Type.STRING },
                detailedAnalysis: { type: Type.STRING },
                citedRecordIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['domain', 'detailedAnalysis', 'citedRecordIds'],
            },
          },
          preciseDoctorAdvice: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                focusArea: { type: Type.STRING },
                clinicianAdvice: { type: Type.STRING },
                followUpTimeline: { type: Type.STRING },
              },
              required: ['focusArea', 'clinicianAdvice', 'followUpTimeline'],
            },
          },
          recommendedLabOrVisitActions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'executiveClinicalSummary',
          'systemAnalyses',
          'preciseDoctorAdvice',
          'recommendedLabOrVisitActions',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as GeneratedDetailedDoctorPayload;

  return {
    payload: {
      executiveClinicalSummary: parsed.executiveClinicalSummary ?? '',
      systemAnalyses: parsed.systemAnalyses ?? [],
      preciseDoctorAdvice: parsed.preciseDoctorAdvice ?? [],
      recommendedLabOrVisitActions: parsed.recommendedLabOrVisitActions ?? [],
    },
    rawText,
    estimatedPromptTokens,
  };
}

export async function structureImportedFragment(params: {
  rawText: string;
  sourceHint: string;
  defaultDate: string;
}): Promise<{
  draft: Omit<TimelineEntry, 'id' | 'confirmed' | 'confirmedAt'>;
  estimatedTokens: number;
}> {
  const ai = getGeminiClient();

  const systemInstruction = `You structure messy user-pasted health notes, lab portal snippets, or medical summaries into a clean timeline entry.
Rules:
- NEVER invent lab units, dates, diagnoses, medications, or values not present in the source text.
- Valid category values: "menstrual", "checkup_lab", "daily_state", "medical_record".
- If units are absent for numeric values, set missingDataStatus to "missing_units" and explain what is missing in missingDataNote.
- If cycle day or cycle phase is absent, set cyclePhase to "Unmapped".
- Never provide a diagnosis or medical advice beyond extracting what appears in the text.`;

  const userPrompt = `Source Hint: "${params.sourceHint}"
Fallback Date (only if no date appears in text): "${params.defaultDate}"

Raw Pasted Fragment:
"""
${params.rawText}
"""

Extract structured fields including foodRecord, exerciseRecord, discomfortNotes, diagnosisRecord, medicationRecord if present.`;

  const estimatedTokens = Math.ceil(
    (systemInstruction.length + userPrompt.length) / 4
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING },
          category: { type: Type.STRING },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          foodRecord: { type: Type.STRING },
          exerciseRecord: { type: Type.STRING },
          discomfortNotes: { type: Type.STRING },
          diagnosisRecord: { type: Type.STRING },
          medicationRecord: { type: Type.STRING },
          symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
          cycleDay: { type: Type.INTEGER },
          cyclePhase: { type: Type.STRING },
          flowLevel: { type: Type.STRING },
          energy: { type: Type.INTEGER },
          sleepHours: { type: Type.NUMBER },
          unitsSummary: { type: Type.STRING },
          missingDataStatus: { type: Type.STRING },
          missingDataNote: { type: Type.STRING },
          labMetrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                value: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                referenceRange: { type: Type.STRING },
              },
              required: ['name', 'value', 'unit', 'referenceRange'],
            },
          },
        },
        required: [
          'date',
          'category',
          'title',
          'summary',
          'symptoms',
          'unitsSummary',
          'missingDataStatus',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    date?: string;
    category?: string;
    title?: string;
    summary?: string;
    foodRecord?: string;
    exerciseRecord?: string;
    discomfortNotes?: string;
    diagnosisRecord?: string;
    medicationRecord?: string;
    symptoms?: string[];
    cycleDay?: number;
    cyclePhase?: string;
    flowLevel?: string;
    energy?: number;
    sleepHours?: number;
    unitsSummary?: string;
    missingDataStatus?: string;
    missingDataNote?: string;
    labMetrics?: LabMetric[];
  };

  const validCategories: EntryCategory[] = [
    'menstrual',
    'checkup_lab',
    'daily_state',
    'medical_record',
  ];
  const mappedCat =
    parsed.category === 'illness_episode' ? 'medical_record' : parsed.category;
  const category: EntryCategory = validCategories.includes(
    mappedCat as EntryCategory
  )
    ? (mappedCat as EntryCategory)
    : 'daily_state';

  const validPhases: CyclePhase[] = [
    'Menstrual',
    'Follicular',
    'Ovulatory',
    'Luteal',
    'Unmapped',
  ];
  const cyclePhase: CyclePhase = validPhases.includes(
    parsed.cyclePhase as CyclePhase
  )
    ? (parsed.cyclePhase as CyclePhase)
    : 'Unmapped';

  const validFlows: FlowLevel[] = [
    'None',
    'Spotting',
    'Light',
    'Moderate',
    'Heavy',
  ];
  const flowLevel: FlowLevel | undefined = validFlows.includes(
    parsed.flowLevel as FlowLevel
  )
    ? (parsed.flowLevel as FlowLevel)
    : undefined;

  const validMissing: MissingDataStatus[] = [
    'complete',
    'missing_units',
    'missing_cycle_context',
    'partial_note',
  ];
  const missingDataStatus: MissingDataStatus = validMissing.includes(
    parsed.missingDataStatus as MissingDataStatus
  )
    ? (parsed.missingDataStatus as MissingDataStatus)
    : 'partial_note';

  const cleanDate =
    parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
      ? parsed.date
      : params.defaultDate;

  return {
    draft: {
      date: cleanDate,
      category,
      title: parsed.title || 'Structured Import Record',
      summary: parsed.summary || params.rawText.slice(0, 300),
      foodRecord: parsed.foodRecord || undefined,
      exerciseRecord: parsed.exerciseRecord || undefined,
      discomfortNotes: parsed.discomfortNotes || undefined,
      diagnosisRecord: parsed.diagnosisRecord || undefined,
      medicationRecord: parsed.medicationRecord || undefined,
      symptoms: Array.isArray(parsed.symptoms) ? parsed.symptoms : [],
      cycleDay:
        typeof parsed.cycleDay === 'number' && parsed.cycleDay > 0
          ? parsed.cycleDay
          : undefined,
      cyclePhase,
      flowLevel,
      energy:
        typeof parsed.energy === 'number' &&
        parsed.energy >= 1 &&
        parsed.energy <= 5
          ? (Math.round(parsed.energy) as 1 | 2 | 3 | 4 | 5)
          : undefined,
      sleepHours:
        typeof parsed.sleepHours === 'number' && parsed.sleepHours > 0
          ? parsed.sleepHours
          : undefined,
      labMetrics:
        Array.isArray(parsed.labMetrics) && parsed.labMetrics.length > 0
          ? parsed.labMetrics
          : undefined,
      source: params.sourceHint || 'AI-Assisted Import',
      unitsSummary: parsed.unitsSummary || 'Standard units',
      missingDataStatus,
      missingDataNote: parsed.missingDataNote || undefined,
    },
    estimatedTokens,
  };
}

export async function answerAppointmentPrepQuestion(params: {
  question: string;
  confirmedEntries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
  userProfile?: UserBaselineProfile;
}): Promise<{
  answer: string;
  citedRecordIds: string[];
  followUpQuestions: string[];
  rawText: string;
  estimatedTokens: number;
}> {
  const ai = getGeminiClient();
  const contextBlock = buildConfirmedContextBlock(
    params.confirmedEntries,
    params.deterministicSummary,
    undefined,
    params.userProfile
  );

  const userPrompt = `User Appointment-Prep Question: "${params.question}"

Human-Confirmed Timeline & Deterministic Rules:
${contextBlock}

Answer clearly as a longitudinal organizer (not a medical advisor). Separate observed timing/association from medical explanation, cite exact record IDs used, and suggest 2 helpful questions the user could ask their clinician.`;

  const estimatedTokens = Math.ceil(
    (SYSTEM_PROMPT_REPORT.length + userPrompt.length) / 4
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: SYSTEM_PROMPT_REPORT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          citedRecordIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          followUpQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['answer', 'citedRecordIds', 'followUpQuestions'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    answer?: string;
    citedRecordIds?: string[];
    followUpQuestions?: string[];
  };

  return {
    answer: parsed.answer ?? '',
    citedRecordIds: parsed.citedRecordIds ?? [],
    followUpQuestions: parsed.followUpQuestions ?? [],
    rawText,
    estimatedTokens,
  };
}

export async function runAdvisoryChatTurn(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  confirmedEntries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
  userProfile?: UserBaselineProfile;
}): Promise<{
  reply: string;
  citedRecordIds: string[];
  suggestedQuestions: string[];
  rawText: string;
  estimatedTokens: number;
}> {
  const ai = getGeminiClient();
  const contextBlock = buildConfirmedContextBlock(
    params.confirmedEntries,
    params.deterministicSummary,
    undefined,
    params.userProfile
  );

  const advisoryInstruction = `${SYSTEM_PROMPT_REPORT}

CHAT MODE — ADVISORY LEVEL ONLY:
- You are chatting directly with the user in an advisory health organizer window.
- Reference the user's baseline profile (height, weight, BMI, latest menstrual start date), detailed Food Records, Exercise Records, Physical Discomfort Symptoms, and Medical Records (diagnosis & medication history) when giving tailored, gentle lifestyle guidance.
- Give practical, gentle, non-prescriptive guidance (e.g., pacing energy across cycle phases, hydration/sleep/iron-rich food pairings based on their food records, movement recovery based on their exercise records, preparing focused questions for an OB/GYN or primary care visit).
- NEVER diagnose a disease or suggest specific medication/supplement milligram dosages.
- If the user asks for clinical evaluation, diagnosis, or treatment, warmly explain what patterns their confirmed timeline shows and suggest using the "Monthly Report (Paid Detailed Doctor Review)" or "Doctor Consult" service.
- Keep responses concise, warm, structured (2–4 short sentences or bullets), and cite exact confirmed record IDs whenever referencing their logs.`;

  const recentHistory = params.history
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Advisor'}: ${turn.content}`)
    .join('\n');

  const userPrompt = `Confirmed Health Context & KPIs:
${contextBlock}

Recent Conversation:
${recentHistory || '(New conversation)'}

Latest User Message: "${params.message}"

Respond strictly at the advisory level with cited record IDs and 2 short follow-up suggestions.`;

  const estimatedTokens = Math.ceil(
    (advisoryInstruction.length + userPrompt.length) / 4
  );

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: advisoryInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          citedRecordIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['reply', 'citedRecordIds', 'suggestedQuestions'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    reply?: string;
    citedRecordIds?: string[];
    suggestedQuestions?: string[];
  };

  return {
    reply: parsed.reply ?? '',
    citedRecordIds: parsed.citedRecordIds ?? [],
    suggestedQuestions: parsed.suggestedQuestions ?? [],
    rawText,
    estimatedTokens,
  };
}
