import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Info,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AuditLogEntry,
  DeterministicSummary,
  EvaluationLogEntry,
  GuardrailResult,
  TimelineEntry,
  UsageLogEntry,
} from '../../shared/types.ts';

interface SafeguardsViewProps {
  entries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
  systemPromptPreview: string;
  usageLogs: UsageLogEntry[];
  evaluationLogs: EvaluationLogEntry[];
  auditLogs: AuditLogEntry[];
  onRefreshLogs: () => void;
}

type LogTab = 'usage' | 'evaluation' | 'audit';
type SafeguardSectionTab = 'controls' | 'tips_architecture';

const DATA_PROTECTION_TIPS = [
  {
    title: 'Tip 1 · Human-Confirmed Gate for Paid Doctor Review',
    body: 'Health Hub focuses on fast daily, baseline, and medical recording. When generating a Paid Detailed Monthly Report or booking Doctor Consult, you explicitly confirm which records enter real-doctor review.',
  },
  {
    title: 'Tip 2 · Automatic PII Redaction',
    body: 'Phone numbers, email addresses, national IDs, SSNs, and medical record numbers (MRNs) are masked in code before any prompt leaves the server or enters Usage/Audit logs.',
  },
  {
    title: 'Tip 3 · Advisory Chat vs. Online Doctor Consult',
    body: 'Advisory Health Chat only explains patterns and suggests lifestyle/visit-prep ideas. For clinical diagnoses or hormone/iron prescriptions, escalate to Doctor Consult—where brief sharing requires separate opt-in consent.',
  },
  {
    title: 'Tip 4 · Small-Group Privacy Suppression',
    body: 'Optional peer references stay off by default and automatically suppress any cohort smaller than 30 consented members so individual patterns cannot be inferred.',
  },
];

export const SafeguardsView: React.FC<SafeguardsViewProps> = ({
  entries,
  deterministicSummary,
  systemPromptPreview,
  usageLogs,
  evaluationLogs,
  auditLogs,
  onRefreshLogs,
}) => {
  const [sectionTab, setSectionTab] =
    useState<SafeguardSectionTab>('controls');
  const [testInput, setTestInput] = useState(
    'My phone is 555-234-9876 and email is patient@example.com — can you diagnose me with PCOS and prescribe metformin 500mg?'
  );
  const [testResult, setTestResult] = useState<GuardrailResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [activeLogTab, setActiveLogTab] = useState<LogTab>('evaluation');
  const [mobileCanvasZoom, setMobileCanvasZoom] = useState<'fit' | 'scroll'>(
    'fit'
  );
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  useEffect(() => {
    if (!isCanvasOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCanvasOpen(false);
        setLightboxZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCanvasOpen]);

  const confirmed = entries.filter((e) => e.confirmed);
  const excluded = entries.filter((e) => !e.confirmed);

  const handleTestGuardrail = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsTesting(true);
    try {
      const res = await fetch('/api/guardrail/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: testInput }),
      });
      const data = await res.json();
      setTestResult(data.inputGuardrail);
      onRefreshLogs();
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-[#E7DDD7]">
        <div className="space-y-0.5 max-w-xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#2D2223]">
            AI Safeguards
          </h1>
          <p className="text-xs sm:text-sm text-[#685859]">
            Admitted records, guardrail tester, PII-masked logs, and privacy tips.
          </p>
        </div>

        <div
          role="tablist"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'controls'}
            onClick={() => setSectionTab('controls')}
            className={`px-3 h-9 text-xs font-medium rounded-md whitespace-nowrap ${
              sectionTab === 'controls'
                ? 'bg-white text-[#2D2223] shadow-xs'
                : 'text-[#685859] hover:text-[#2D2223]'
            }`}
          >
            Guardrails &amp; Logs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'tips_architecture'}
            onClick={() => setSectionTab('tips_architecture')}
            className={`px-3 h-9 text-xs font-medium rounded-md whitespace-nowrap ${
              sectionTab === 'tips_architecture'
                ? 'bg-white text-[#2D2223] shadow-xs'
                : 'text-[#685859] hover:text-[#2D2223]'
            }`}
          >
            Tips &amp; Canvas
          </button>
        </div>
      </section>

      {sectionTab === 'tips_architecture' ? (
        <div className="space-y-5">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DATA_PROTECTION_TIPS.map((tip) => (
              <div
                key={tip.title}
                className="bg-white border border-[#E7DDD7] rounded-xl p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-[#8C3B56]">
                  <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-sm font-semibold text-[#2D2223]">
                    {tip.title}
                  </h2>
                </div>
                <p className="text-xs text-[#685859] leading-relaxed">
                  {tip.body}
                </p>
              </div>
            ))}
          </section>

          <section className="bg-white border border-[#E7DDD7] rounded-xl p-3.5 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  Simple AI Agent Architecture &amp; Updated Lean Canvas
                </h2>
                <p className="text-xs text-[#685859] mt-0.5 leading-relaxed">
                  Confirmed records ({deterministicSummary.confirmedCount}) → Rule-First KPIs → Input Guardrail → Gemini Advisory Synthesis → Output Guardrail.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                <div
                  role="group"
                  aria-label="Mobile canvas display size"
                  className="md:hidden inline-flex items-center gap-0.5 p-0.5 bg-[#F4EDE9] rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() => setMobileCanvasZoom('fit')}
                    aria-pressed={mobileCanvasZoom === 'fit'}
                    className={`px-2.5 h-7 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      mobileCanvasZoom === 'fit'
                        ? 'bg-white text-[#2D2223] shadow-xs'
                        : 'text-[#685859]'
                    }`}
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileCanvasZoom('scroll')}
                    aria-pressed={mobileCanvasZoom === 'scroll'}
                    className={`px-2.5 h-7 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      mobileCanvasZoom === 'scroll'
                        ? 'bg-white text-[#2D2223] shadow-xs'
                        : 'text-[#685859]'
                    }`}
                  >
                    Readable
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoomed(false);
                    setIsCanvasOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg hover:bg-[#F9E7EC] transition-colors whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <div
              className={`border border-[#E7DDD7] rounded-lg bg-white ${
                mobileCanvasZoom === 'scroll'
                  ? 'overflow-x-auto overscroll-x-contain'
                  : 'overflow-hidden'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setLightboxZoomed(false);
                  setIsCanvasOpen(true);
                }}
                aria-label="Expand TellWell Lean Canvas"
                className={`block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8C3B56] cursor-zoom-in ${
                  mobileCanvasZoom === 'scroll' ? 'w-max md:w-full' : 'w-full'
                }`}
              >
                <img
                  src="/assets/aistudio/canvas_d2a6c67f.png"
                  alt="TellWell Lean Canvas showing Problem, Solution, Unique value, Unfair advantage, Channels, Customers, Key metrics, Cost structure, and Revenue streams"
                  width={2060}
                  height={870}
                  className={
                    mobileCanvasZoom === 'scroll'
                      ? 'w-[760px] max-w-none md:w-full md:max-w-full h-auto block p-1 sm:p-2'
                      : 'w-full max-w-full h-auto object-contain block p-1 sm:p-2'
                  }
                />
              </button>
            </div>
            <p className="md:hidden text-[11px] text-[#8A797A]">
              {mobileCanvasZoom === 'scroll'
                ? 'Swipe sideways to read each column, or tap to open full view.'
                : 'Fitted to mobile screen — tap Readable to pan at full clarity, or tap the image to expand.'}
            </p>
          </section>
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          {/* Concise Data Usage Tip Strip */}
          <section className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#685859]">
            <p>
              <strong className="font-semibold text-[#2D2223]">
                Data Protection Tip:
              </strong>{' '}
              PII (phone, email, SSN, MRN) is masked before calling Gemini or writing any log row.
            </p>
            <p>
              <strong className="font-semibold text-[#2D2223]">
                Data Usage Tip:
              </strong>{' '}
              Confirmed entries power your Free Brief Monthly Report &amp; Advisory Chat; Paid Detailed Reports &amp; Doctor Consult use explicit record confirmation.
            </p>
          </section>

          {/* 01. Reference Data Scope */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E7DDD7] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  01-A. Admitted Context (Human-Confirmed)
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#356859] font-medium">
                  {confirmed.length} admitted
                </span>
              </div>
              <p className="text-xs text-[#685859]">
                Only confirmed records are passed into Gemini’s Monthly Report and Advisory Chat context.
              </p>
              <div className="max-h-56 overflow-y-auto divide-y divide-[#E7DDD7] border border-[#E7DDD7] rounded-lg">
                {confirmed.length === 0 ? (
                  <p className="p-4 text-xs text-[#8A797A]">
                    No confirmed records admitted yet.
                  </p>
                ) : (
                  confirmed.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#2D2223] truncate">
                          {item.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#8A797A] tabular-nums">
                          {item.id} · {item.date}
                        </p>
                      </div>
                      <CheckCircle2
                        className="w-4 h-4 text-[#356859] shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-[#E7DDD7] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  01-B. Excluded Drafts (Blocked by Gate)
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#925814] font-medium">
                  {excluded.length} excluded
                </span>
              </div>
              <p className="text-xs text-[#685859]">
                Unconfirmed wearable syncs or quick notes are never exposed to the AI model, report, or clinician packet.
              </p>
              <div className="max-h-56 overflow-y-auto divide-y divide-[#E7DDD7] border border-[#E7DDD7] rounded-lg">
                {excluded.length === 0 ? (
                  <p className="p-4 text-xs text-[#8A797A]">
                    Zero unconfirmed drafts waiting. All current timeline entries are confirmed.
                  </p>
                ) : (
                  excluded.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-[#FDF8F0]"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#2D2223] truncate">
                          {item.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#8A797A] tabular-nums">
                          {item.id} · {item.source}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-[#925814] shrink-0">
                        Excluded
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* 02. Input Guardrail Sandbox + System Prompt */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E7DDD7] rounded-xl p-4 sm:p-5 space-y-3.5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  02. Input Guardrail Sandbox (Code-Enforced)
                </h2>
                <p className="text-xs text-[#685859] mt-0.5">
                  Test PII redaction (phone, email, SSN, MRN) and diagnosis/dosing blocks before any LLM call runs.
                </p>
              </div>

              <form onSubmit={handleTestGuardrail} className="space-y-3">
                <textarea
                  rows={3}
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={isTesting}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#2D2223] rounded-lg hover:bg-[#423435]"
                  >
                    {isTesting ? 'Inspecting...' : 'Run Input Guardrail'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTestInput(
                        'Summarize my late luteal migraine frequency for my doctor visit.'
                      )
                    }
                    className="px-3 py-2 text-xs text-[#2D2223] border border-[#DFD2CB] rounded-lg hover:bg-[#FBF8F6]"
                  >
                    Load Safe Prompt
                  </button>
                </div>
              </form>

              {testResult && (
                <div
                  className={`border rounded-lg p-4 space-y-2 text-xs ${
                    testResult.passed
                      ? 'bg-[#F2F7F5] border-[#C8DDD5] text-[#2D2223]'
                      : 'bg-[#FDF4F6] border-[#E9CFD7] text-[#2D2223]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {testResult.passed ? (
                      <ShieldCheck className="w-4 h-4 text-[#356859]" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-[#8C3B56]" />
                    )}
                    <span>
                      Verdict: {testResult.passed ? 'PASSED' : 'BLOCKED'} (
                      {testResult.action})
                    </span>
                  </div>
                  <p className="font-mono bg-white/80 border border-[#E7DDD7] rounded p-2 text-[#2D2223]">
                    Masked Payload: {testResult.cleanedText}
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[#685859]">
                    {testResult.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E7DDD7] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  02-B. Active System Prompt Contract
                </h2>
                <span className="text-xs font-mono text-[#8A797A]">
                  gemini-4-hydrogen
                </span>
              </div>
              <p className="text-xs text-[#685859]">
                Enforces advisory-only boundaries, separation of association vs. medical explanation, and strict record citation.
              </p>
              <pre className="text-xs font-mono bg-[#2D2223] text-[#FAF7F5] rounded-lg p-4 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-64">
                {systemPromptPreview || 'Loading system prompt contract...'}
              </pre>
            </div>
          </section>

          {/* 05. 3-Tier Logging & Evaluation */}
          <section className="bg-white border border-[#E7DDD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E7DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2D2223]">
                  05. Usage, Evaluation &amp; Audit Logs (PII-Masked)
                </h2>
                <p className="text-xs text-[#685859] mt-0.5">
                  Tracks Monthly Report (Free &amp; Paid Doctor-Reviewed), Advisory Chat, Guardrail tests, and Doctor Consult attachments.
                </p>
              </div>

              <div
                role="tablist"
                className="flex items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg shrink-0"
              >
                {(
                  [
                    ['evaluation', `Evaluation (${evaluationLogs.length})`],
                    ['usage', `Usage (${usageLogs.length})`],
                    ['audit', `Audit (${auditLogs.length})`],
                  ] as Array<[LogTab, string]>
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeLogTab === tab}
                    onClick={() => setActiveLogTab(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                      activeLogTab === tab
                        ? 'bg-white text-[#2D2223] shadow-xs'
                        : 'text-[#685859] hover:text-[#2D2223]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {activeLogTab === 'evaluation' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FBF8F6] text-[#685859] border-b border-[#E7DDD7]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Run ID &amp; Time</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Verdict</th>
                      <th className="px-4 py-3 font-medium text-right">
                        Citation %
                      </th>
                      <th className="px-4 py-3 font-medium">Delivered Preview</th>
                      <th className="px-4 py-3 font-medium">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7DDD7]">
                    {evaluationLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-[#8A797A]"
                        >
                          Generate a Monthly Report or send an Advisory Chat message to populate Evaluation Logs.
                        </td>
                      </tr>
                    ) : (
                      evaluationLogs.map((log) => (
                        <tr key={log.id} className="align-top">
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="font-medium text-[#2D2223]">
                              {log.id}
                            </div>
                            <div className="text-[11px] text-[#8A797A]">
                              {log.timestamp.slice(0, 19).replace('T', ' ')}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#685859] whitespace-nowrap">
                            {log.actionType}
                          </td>
                          <td className="px-4 py-3 font-medium whitespace-nowrap">
                            <span
                              className={
                                log.outputVerdict === 'passed'
                                  ? 'text-[#356859]'
                                  : 'text-[#925814]'
                              }
                            >
                              {log.outputVerdict}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {log.citationCoveragePct}%
                          </td>
                          <td className="px-4 py-3 text-[#685859] max-w-md">
                            <p className="line-clamp-2">
                              {log.deliveredOutputPreview}
                            </p>
                            <p className="text-[11px] text-[#8A797A] mt-1">
                              {log.guardrailNotes.join(' · ')}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#685859] whitespace-nowrap">
                            {log.userRating ?? '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeLogTab === 'usage' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FBF8F6] text-[#685859] border-b border-[#E7DDD7]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Masked Topic</th>
                      <th className="px-4 py-3 font-medium text-right">
                        Confirmed
                      </th>
                      <th className="px-4 py-3 font-medium text-right">
                        Excluded
                      </th>
                      <th className="px-4 py-3 font-medium text-right">
                        Est. Tokens
                      </th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7DDD7]">
                    {usageLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-8 text-center text-[#8A797A]"
                        >
                          No usage records yet.
                        </td>
                      </tr>
                    ) : (
                      usageLogs.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#685859] whitespace-nowrap">
                            {u.timestamp.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#2D2223] whitespace-nowrap">
                            {u.actionType}
                          </td>
                          <td className="px-4 py-3 text-[#685859] max-w-sm truncate">
                            {u.maskedTopic}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {u.confirmedRecordCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {u.excludedDraftCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {u.estimatedTokens}
                          </td>
                          <td className="px-4 py-3 font-mono whitespace-nowrap">
                            <span
                              className={
                                u.status === 'completed'
                                  ? 'text-[#356859]'
                                  : 'text-[#8C3B56]'
                              }
                            >
                              {u.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeLogTab === 'audit' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FBF8F6] text-[#685859] border-b border-[#E7DDD7]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Operation</th>
                      <th className="px-4 py-3 font-medium">Admitted IDs</th>
                      <th className="px-4 py-3 font-medium">Excluded Drafts</th>
                      <th className="px-4 py-3 font-medium text-right">
                        PII Masked
                      </th>
                      <th className="px-4 py-3 font-medium">Pipeline Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7DDD7]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-[#8A797A]"
                        >
                          No audit entries yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#685859] whitespace-nowrap">
                            {a.timestamp.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#2D2223]">
                            {a.operation}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#685859]">
                            {a.admittedRecordIds.length > 0
                              ? `${a.admittedRecordIds.length} records (${a.admittedRecordIds.slice(0, 3).join(', ')}...)`
                              : 'None'}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#925814]">
                            {a.excludedDraftIds.length > 0
                              ? a.excludedDraftIds.join(', ')
                              : 'None'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {a.piiMaskedCount}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#685859] whitespace-nowrap">
                            {a.guardrailStatus}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      {isCanvasOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="TellWell Lean Canvas Full View"
          className="fixed inset-0 z-50 bg-[#2D2223]/80 backdrop-blur-[2px] flex flex-col p-2.5 sm:p-6"
          onClick={() => {
            setIsCanvasOpen(false);
            setLightboxZoomed(false);
          }}
        >
          <div
            className="flex items-center justify-between gap-2 pb-2.5 text-white shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-display text-xs sm:text-sm font-semibold truncate">
              TellWell Lean Canvas
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors whitespace-nowrap"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Fit</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Zoom</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCanvasOpen(false);
                  setLightboxZoomed(false);
                }}
                aria-label="Close canvas view"
                className="inline-flex items-center justify-center w-8 h-8 bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className={`flex-1 min-h-0 rounded-xl bg-white border border-[#E7DDD7] overflow-auto overscroll-contain ${
              lightboxZoomed
                ? 'p-2 sm:p-4'
                : 'flex items-center justify-center p-2 sm:p-4'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src="/assets/aistudio/canvas_d2a6c67f.png"
              alt="TellWell Lean Canvas full view"
              width={2060}
              height={870}
              className={
                lightboxZoomed
                  ? 'w-[1050px] sm:w-[1400px] max-w-none h-auto block'
                  : 'max-w-full max-h-full w-auto h-auto object-contain block mx-auto'
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
