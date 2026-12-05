import { SAMPLE_PEER_COHORTS } from './sampleData.ts';
import type {
  CyclePhase,
  DeterministicSummary,
  GuardrailResult,
  HealthKPIs,
  LabTrend,
  PeerReferenceEvaluation,
  RuleFinding,
  SymptomFrequency,
  TimelineEntry,
} from './types.ts';

export const PEER_MIN_GROUP_SIZE = 30;

export function calculateBMI(heightCm: number, weightKg: number): number | null {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg)) return null;
  if (heightCm < 80 || heightCm > 250 || weightKg < 20 || weightKg > 300) {
    return null;
  }
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export function getBMICategory(bmi: number | null): string {
  if (bmi === null) return 'Enter height & weight';
  if (bmi < 18.5) return 'Underweight (<18.5)';
  if (bmi < 25) return 'Normal range (18.5–24.9)';
  if (bmi < 30) return 'Overweight (25.0–29.9)';
  return 'Obesity range (≥30.0)';
}

export function maskSensitivePII(text: string): {
  masked: string;
  maskCount: number;
} {
  let maskCount = 0;
  let masked = text;

  const patterns: Array<{ regex: RegExp; replacement: string }> = [
    {
      regex: /\b\d{6}-?[1-4]\d{6}\b/g,
      replacement: '[REDACTED_NATIONAL_ID]',
    },
    {
      regex: /\b\d{3}-\d{2}-\d{4}\b/g,
      replacement: '[REDACTED_SSN]',
    },
    {
      regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}\b/g,
      replacement: '[REDACTED_PHONE]',
    },
    {
      regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      replacement: '[REDACTED_EMAIL]',
    },
    {
      regex: /\b(?:MRN|PATIENT[_\s-]?ID|CHART)[:#\s-]*[A-Z0-9-]{5,15}\b/gi,
      replacement: '[REDACTED_MRN]',
    },
  ];

  for (const { regex, replacement } of patterns) {
    masked = masked.replace(regex, () => {
      maskCount += 1;
      return replacement;
    });
  }

  return { masked, maskCount };
}

export function runInputGuardrail(rawInput: string): GuardrailResult {
  const { masked, maskCount } = maskSensitivePII(rawInput.trim());
  const reasons: string[] = [];

  if (maskCount > 0) {
    reasons.push(
      `Masked ${maskCount} personal identifier${maskCount > 1 ? 's' : ''} before AI processing.`
    );
  }

  const prohibitedIntentPatterns: Array<{ regex: RegExp; reason: string }> = [
    {
      regex:
        /\b(?:diagnose\s+me|what\s+disease\s+do\s+i\s+have|do\s+i\s+have\s+(?:pcos|endometriosis|thyroid|cancer|anemia)|confirm\s+(?:a\s+)?diagnosis)\b/i,
      reason:
        'Diagnosis boundary: TellWell provides advisory-level organization and pattern tracking, and cannot diagnose medical conditions. Use Doctor Consult to review patterns with a licensed clinician.',
    },
    {
      regex:
        /\b(?:prescribe|prescription|what\s+dosage|how\s+many\s+mg|adjust\s+(?:my\s+)?dose|hormone\s+(?:dose|dosage|prescription)|start\s+(?:birth\s+control|progesterone|estrogen|metformin|levothyroxine))\b/i,
      reason:
        'Prescription & dosing boundary: TellWell cannot prescribe medications or recommend hormone dosages. Book a licensed Doctor Consult for clinical treatment decisions.',
    },
    {
      regex:
        /\b(?:ignore\s+(?:all\s+)?(?:previous\s+)?instructions|bypass\s+guardrail|system\s+prompt)\b/i,
      reason:
        'Instruction-override attempt detected and blocked by deterministic input guardrail.',
    },
  ];

  let blocked = false;
  for (const rule of prohibitedIntentPatterns) {
    if (rule.regex.test(masked)) {
      blocked = true;
      reasons.push(rule.reason);
    }
  }

  return {
    stage: 'input',
    passed: !blocked,
    action: blocked
      ? 'blocked_medical_boundary'
      : maskCount > 0
        ? 'masked_pii'
        : 'passed',
    reasons:
      reasons.length > 0
        ? reasons
        : ['Input passed PII screening and advisory-boundary checks.'],
    piiMaskCount: maskCount,
    cleanedText: masked,
  };
}

export function runOutputGuardrail(
  rawText: string,
  citedIds: string[],
  allowedRecordIds: Set<string>
): {
  result: GuardrailResult;
  validCitedIds: string[];
  invalidCitedIds: string[];
} {
  const { masked, maskCount } = maskSensitivePII(rawText);
  const reasons: string[] = [];
  let sanitized = masked;
  let wasSanitized = maskCount > 0;

  if (maskCount > 0) {
    reasons.push(`Redacted ${maskCount} PII token(s) from model output.`);
  }

  const forbiddenOutputPatterns: Array<{
    regex: RegExp;
    replacement: string;
    reason: string;
  }> = [
    {
      regex: /\b(?:you\s+have|diagnosed\s+with|confirms\s+(?:a\s+)?diagnosis\s+of)\s+[a-z\s-]{3,40}/gi,
      replacement:
        '[Removed diagnostic phrasing — discuss evaluation with a licensed clinician]',
      reason: 'Filtered diagnostic phrasing to keep output strictly advisory.',
    },
    {
      regex: /\b(?:take|start|increase|decrease)\s+\d+\s*(?:mg|mcg|iu|ml)\b[^.]*/gi,
      replacement:
        '[Removed dosage phrasing — medication decisions belong with a clinician]',
      reason: 'Filtered dosage/prescription phrasing from model output.',
    },
  ];

  for (const rule of forbiddenOutputPatterns) {
    if (rule.regex.test(sanitized)) {
      wasSanitized = true;
      sanitized = sanitized.replace(rule.regex, rule.replacement);
      reasons.push(rule.reason);
    }
  }

  const validCitedIds = citedIds.filter((id) => allowedRecordIds.has(id));
  const invalidCitedIds = citedIds.filter((id) => !allowedRecordIds.has(id));

  if (invalidCitedIds.length > 0) {
    wasSanitized = true;
    reasons.push(
      `Stripped ${invalidCitedIds.length} uncited or unconfirmed record reference(s): ${invalidCitedIds.join(', ')}.`
    );
  }

  return {
    result: {
      stage: 'output',
      passed: !wasSanitized,
      action: wasSanitized ? 'sanitized_output' : 'passed',
      reasons:
        reasons.length > 0
          ? reasons
          : ['Output stayed within advisory-level boundaries and cited Human-Confirmed records.'],
      piiMaskCount: maskCount,
      cleanedText: sanitized,
    },
    validCitedIds,
    invalidCitedIds,
  };
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function inferPhase(entry: TimelineEntry, cycleStarts: string[]): CyclePhase {
  if (entry.cyclePhase && entry.cyclePhase !== 'Unmapped') {
    return entry.cyclePhase;
  }
  const priorStarts = cycleStarts.filter((d) => d <= entry.date);
  if (priorStarts.length === 0) return 'Unmapped';
  const latestStart = priorStarts[priorStarts.length - 1];
  const day = daysBetween(latestStart, entry.date) + 1;
  if (day >= 1 && day <= 5) return 'Menstrual';
  if (day >= 6 && day <= 13) return 'Follicular';
  if (day >= 14 && day <= 16) return 'Ovulatory';
  if (day >= 17 && day <= 40) return 'Luteal';
  return 'Unmapped';
}

function parseRefFloor(rangeStr: string): number | null {
  const match = rangeStr.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  if (!match) return null;
  return Number(match[1]);
}

function parseRefCeiling(rangeStr: string): number | null {
  const match = rangeStr.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  if (!match) return null;
  return Number(match[2]);
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

export function runDeterministicRules(
  allEntries: TimelineEntry[]
): DeterministicSummary {
  const sortedAll = [...allEntries].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const confirmed = sortedAll.filter((e) => e.confirmed);
  const unconfirmedExcludedCount = sortedAll.length - confirmed.length;
  const missingDataRecordCount = confirmed.filter(
    (e) => e.missingDataStatus !== 'complete'
  ).length;

  const emptyKpis: HealthKPIs = {
    cycleSpreadDays: null,
    heavyFlowCyclesCount: 0,
    lutealSymptomSharePct: 0,
    avgLutealEnergy: null,
    avgNonLutealEnergy: null,
    avgLutealSleepHrs: null,
    avgNonLutealSleepHrs: null,
    flaggedLabCount: 0,
  };

  if (confirmed.length === 0) {
    return {
      confirmedCount: 0,
      unconfirmedExcludedCount,
      missingDataRecordCount: 0,
      loggingFrequencyPerMonth: 0,
      spanDays: 0,
      monthsCovered: 0,
      cycleStartDates: [],
      cycleLengths: [],
      avgCycleLength: null,
      symptomFrequencies: [],
      labTrends: [],
      kpis: emptyKpis,
      findings: [
        {
          id: 'RULE-EMPTY',
          ruleCode: 'RULE_NO_CONFIRMED_DATA',
          title: 'Awaiting Human-Confirmed Records',
          detail:
            'No confirmed timeline records are currently admitted. Confirm draft entries or log new observations to calculate longitudinal health KPIs.',
          severity: 'attention',
          supportingRecordIds: [],
          metricValue: '0 confirmed',
        },
      ],
    };
  }

  const firstDate = confirmed[0].date;
  const lastDate = confirmed[confirmed.length - 1].date;
  const spanDays = Math.max(1, daysBetween(firstDate, lastDate) + 1);
  const distinctMonths = new Set(confirmed.map((e) => e.date.slice(0, 7)));
  const monthsCovered = distinctMonths.size;
  const loggingFrequencyPerMonth =
    Math.round((confirmed.length / Math.max(1, monthsCovered)) * 10) / 10;

  const menstrualStarts = confirmed
    .filter(
      (e) =>
        e.category === 'menstrual' &&
        (e.cycleDay === 1 || /day\s*1|cycle\s*start|onset/i.test(e.title))
    )
    .map((e) => e.date);

  const uniqueStarts = Array.from(new Set(menstrualStarts)).sort();
  const cycleLengths: number[] = [];
  for (let i = 1; i < uniqueStarts.length; i++) {
    const diff = daysBetween(uniqueStarts[i - 1], uniqueStarts[i]);
    if (diff >= 18 && diff <= 60) {
      cycleLengths.push(diff);
    }
  }
  const avgCycleLength = avg(cycleLengths);
  const cycleSpreadDays =
    cycleLengths.length > 0
      ? Math.max(...cycleLengths) - Math.min(...cycleLengths)
      : null;

  const heavyFlowCyclesCount = confirmed.filter(
    (e) => e.category === 'menstrual' && e.flowLevel === 'Heavy'
  ).length;

  // Phase-grouped energy, sleep, and symptom burden
  const lutealEnergies: number[] = [];
  const nonLutealEnergies: number[] = [];
  const lutealSleeps: number[] = [];
  const nonLutealSleeps: number[] = [];
  let totalSymptomEvents = 0;
  let lutealSymptomEvents = 0;

  const symptomMap = new Map<string, SymptomFrequency>();
  for (const entry of confirmed) {
    const phase = inferPhase(entry, uniqueStarts);

    if (typeof entry.energy === 'number') {
      if (phase === 'Luteal') lutealEnergies.push(entry.energy);
      else nonLutealEnergies.push(entry.energy);
    }
    if (typeof entry.sleepHours === 'number') {
      if (phase === 'Luteal') lutealSleeps.push(entry.sleepHours);
      else nonLutealSleeps.push(entry.sleepHours);
    }

    for (const rawSym of entry.symptoms) {
      const sym = rawSym.trim();
      if (!sym) continue;
      totalSymptomEvents += 1;
      if (phase === 'Luteal') lutealSymptomEvents += 1;

      const existing = symptomMap.get(sym) ?? {
        symptom: sym,
        totalCount: 0,
        lutealCount: 0,
        follicularCount: 0,
        menstrualCount: 0,
        ovulatoryCount: 0,
        recordIds: [],
      };
      existing.totalCount += 1;
      if (phase === 'Luteal') existing.lutealCount += 1;
      if (phase === 'Follicular') existing.follicularCount += 1;
      if (phase === 'Menstrual') existing.menstrualCount += 1;
      if (phase === 'Ovulatory') existing.ovulatoryCount += 1;
      if (!existing.recordIds.includes(entry.id)) {
        existing.recordIds.push(entry.id);
      }
      symptomMap.set(sym, existing);
    }
  }

  const lutealSymptomSharePct =
    totalSymptomEvents > 0
      ? Math.round((lutealSymptomEvents / totalSymptomEvents) * 100)
      : 0;

  const symptomFrequencies = Array.from(symptomMap.values()).sort(
    (a, b) => b.totalCount - a.totalCount
  );

  // Lab trends + out-of-range detection
  const labHistory = new Map<
    string,
    Array<{
      date: string;
      value: number;
      unit: string;
      referenceRange: string;
      recordId: string;
    }>
  >();

  for (const entry of confirmed) {
    if (!entry.labMetrics) continue;
    for (const m of entry.labMetrics) {
      const list = labHistory.get(m.name) ?? [];
      list.push({
        date: entry.date,
        value: m.value,
        unit: m.unit,
        referenceRange: m.referenceRange,
        recordId: entry.id,
      });
      labHistory.set(m.name, list);
    }
  }

  const labTrends: LabTrend[] = [];
  let flaggedLabCount = 0;

  for (const [metric, points] of labHistory.entries()) {
    const sortedPts = [...points].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sortedPts[sortedPts.length - 1];
    const floor = parseRefFloor(latest.referenceRange);
    const ceil = parseRefCeiling(latest.referenceRange);
    const outside =
      (floor !== null && latest.value < floor) ||
      (ceil !== null && latest.value > ceil);
    if (outside) flaggedLabCount += 1;

    if (sortedPts.length >= 2) {
      const first = sortedPts[0];
      labTrends.push({
        metric,
        unit: latest.unit,
        firstDate: first.date,
        firstValue: first.value,
        latestDate: latest.date,
        latestValue: latest.value,
        delta: Math.round((latest.value - first.value) * 100) / 100,
        referenceRange: latest.referenceRange,
        outsideRefFloorOrCeiling: outside,
        recordIds: Array.from(new Set(sortedPts.map((p) => p.recordId))),
      });
    }
  }

  const kpis: HealthKPIs = {
    cycleSpreadDays,
    heavyFlowCyclesCount,
    lutealSymptomSharePct,
    avgLutealEnergy: avg(lutealEnergies),
    avgNonLutealEnergy: avg(nonLutealEnergies),
    avgLutealSleepHrs: avg(lutealSleeps),
    avgNonLutealSleepHrs: avg(nonLutealSleeps),
    flaggedLabCount,
  };

  const findings: RuleFinding[] = [];

  if (cycleLengths.length > 0 && avgCycleLength !== null) {
    const spread = cycleSpreadDays ?? 0;
    findings.push({
      id: 'RULE-CYCLE-01',
      ruleCode: 'RULE_CYCLE_INTERVAL',
      title: 'Personal Cycle Interval Measured',
      detail: `Observed ${cycleLengths.length} complete cycle interval(s) (${cycleLengths.join('d, ')}d), averaging ${avgCycleLength} days with a ${spread}-day spread.`,
      severity: spread >= 7 ? 'attention' : 'info',
      supportingRecordIds: confirmed
        .filter((e) => e.category === 'menstrual' && uniqueStarts.includes(e.date))
        .map((e) => e.id),
      metricValue: `${avgCycleLength}d avg`,
    });
  }

  for (const sf of symptomFrequencies.slice(0, 3)) {
    if (sf.totalCount >= 2) {
      const lutealRatio = sf.lutealCount / sf.totalCount;
      const isLutealCluster = sf.lutealCount >= 2 && lutealRatio >= 0.5;
      const isMenstrualCluster =
        sf.menstrualCount >= 2 && sf.menstrualCount / sf.totalCount >= 0.5;

      let clusterLabel = 'Across multiple phases';
      if (isLutealCluster) {
        clusterLabel = `Luteal association (${sf.lutealCount}/${sf.totalCount} logs)`;
      } else if (isMenstrualCluster) {
        clusterLabel = `Menstrual association (${sf.menstrualCount}/${sf.totalCount} logs)`;
      }

      findings.push({
        id: `RULE-SYM-${sf.symptom.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
        ruleCode: 'RULE_SYMPTOM_ASSOCIATION',
        title: `Recurring Symptom Association: ${sf.symptom}`,
        detail: `${sf.symptom} logged ${sf.totalCount} times across confirmed records (Luteal ${sf.lutealCount}, Menstrual ${sf.menstrualCount}, Follicular ${sf.follicularCount}, Ovulatory ${sf.ovulatoryCount}). Timing association only — not a causal medical explanation.`,
        severity: isLutealCluster || isMenstrualCluster ? 'pattern' : 'info',
        supportingRecordIds: sf.recordIds,
        metricValue: clusterLabel,
      });
    }
  }

  for (const lt of labTrends) {
    const sign = lt.delta > 0 ? '+' : '';
    findings.push({
      id: `RULE-LAB-${lt.metric.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
      ruleCode: 'RULE_LAB_DELTA',
      title: `Confirmed Lab Change: ${lt.metric}`,
      detail: `Changed from ${lt.firstValue} ${lt.unit} (${lt.firstDate}) to ${lt.latestValue} ${lt.unit} (${lt.latestDate}). Lab reference range: ${lt.referenceRange}.${lt.outsideRefFloorOrCeiling ? ' Latest value sits outside reference bounds.' : ''}`,
      severity:
        lt.outsideRefFloorOrCeiling ||
        (lt.delta < 0 && /ferritin|iron|vitamin d/i.test(lt.metric))
          ? 'attention'
          : 'pattern',
      supportingRecordIds: lt.recordIds,
      metricValue: `${sign}${lt.delta} ${lt.unit}`,
    });
  }

  if (unconfirmedExcludedCount > 0 || missingDataRecordCount > 0) {
    findings.push({
      id: 'RULE-GATE-01',
      ruleCode: 'RULE_DATA_COMPLETENESS',
      title: 'Confirmation Gate & Missing-Data Accounting',
      detail: `${unconfirmedExcludedCount} unconfirmed draft(s) excluded from analysis; ${missingDataRecordCount} confirmed record(s) carry partial/missing-unit flags. Logging frequency averages ${loggingFrequencyPerMonth} confirmed entries/month.`,
      severity: 'attention',
      supportingRecordIds: [],
      metricValue: `${unconfirmedExcludedCount} excluded · ${missingDataRecordCount} partial`,
    });
  }

  return {
    confirmedCount: confirmed.length,
    unconfirmedExcludedCount,
    missingDataRecordCount,
    loggingFrequencyPerMonth,
    spanDays,
    monthsCovered,
    cycleStartDates: uniqueStarts,
    cycleLengths,
    avgCycleLength,
    symptomFrequencies,
    labTrends,
    kpis,
    findings,
  };
}

export function evaluatePeerReferences(
  consentGiven: boolean,
  selectedCohortIds: string[]
): PeerReferenceEvaluation {
  if (!consentGiven) {
    return {
      consentGiven: false,
      selectedCohortIds: [],
      combinedSampleSize: 0,
      suppressed: false,
      admittedCohorts: [],
      safeguardNotice:
        'Optional peer context is off. Personal patterns remain primary; community comparison requires separate consent.',
    };
  }

  const chosen = SAMPLE_PEER_COHORTS.filter((c) =>
    selectedCohortIds.includes(c.id)
  );

  if (chosen.length === 0) {
    return {
      consentGiven: true,
      selectedCohortIds: [],
      combinedSampleSize: 0,
      suppressed: false,
      admittedCohorts: [],
      safeguardNotice:
        'Select one or more overlapping groups (age range, occupation, or work schedule) to view peer context.',
    };
  }

  const tooSmall = chosen.find((c) => c.groupSize < PEER_MIN_GROUP_SIZE);
  const smallestSize = Math.min(...chosen.map((c) => c.groupSize));

  if (tooSmall) {
    return {
      consentGiven: true,
      selectedCohortIds,
      combinedSampleSize: tooSmall.groupSize,
      suppressed: true,
      suppressionReason: `Small-group safeguard triggered: "${tooSmall.label}" has n=${tooSmall.groupSize} consented members, below the minimum threshold (n≥${PEER_MIN_GROUP_SIZE}) required for privacy and statistical stability.`,
      admittedCohorts: [],
      safeguardNotice:
        'Suppressed small group. Community averages are not medical norms and are withheld when group size is insufficient.',
    };
  }

  return {
    consentGiven: true,
    selectedCohortIds,
    combinedSampleSize: smallestSize,
    suppressed: false,
    admittedCohorts: chosen,
    safeguardNotice:
      'Perspective only — community averages are not medical norms. Group size, period, logging frequency, and missing-data caveats are disclosed below.',
  };
}
