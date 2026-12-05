import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, FileText } from 'lucide-react';
import type {
  CyclePhase,
  EntryCategory,
  FlowLevel,
  LabMetric,
  MissingDataStatus,
  TimelineEntry,
} from '../../shared/types.ts';

interface LogEntryModalProps {
  isOpen: boolean;
  editingEntry?: TimelineEntry | null;
  onClose: () => void;
  onAddEntry: (entry: TimelineEntry) => void;
  onImportParsed?: () => void;
}

const SYMPTOM_PRESETS = [
  'Pelvic Cramping',
  'Afternoon Fatigue',
  'Migraine',
  'Bloating',
  'Heavy Flow',
  'Sleep Disruption',
  'Breast Tenderness',
  'Lightheadedness',
];

const MISSING_STATUS_LABELS: Record<MissingDataStatus, string> = {
  complete: 'Complete (date, source & units verified)',
  missing_units: 'Missing units — verify later',
  missing_cycle_context: 'Missing cycle day / phase',
  partial_note: 'Partial note — context incomplete',
};

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const LogEntryModal: React.FC<LogEntryModalProps> = ({
  isOpen,
  editingEntry,
  onClose,
  onAddEntry,
  onImportParsed,
}) => {
  const isEditing = Boolean(editingEntry);
  const [entryMode, setEntryMode] = useState<'manual' | 'ai_import'>('manual');

  // AI-Assisted Import State
  const [rawImportText, setRawImportText] = useState('');
  const [importSourceHint, setImportSourceHint] = useState(
    'Clinic Lab Portal Copy-Paste'
  );
  const [isStructuring, setIsStructuring] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Structured Form State
  const [date, setDate] = useState(getTodayIso);
  const [category, setCategory] = useState<EntryCategory>('checkup_lab');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [foodRecord, setFoodRecord] = useState('');
  const [exerciseRecord, setExerciseRecord] = useState('');
  const [discomfortNotes, setDiscomfortNotes] = useState('');
  const [diagnosisRecord, setDiagnosisRecord] = useState('');
  const [medicationRecord, setMedicationRecord] = useState('');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [customSymptom, setCustomSymptom] = useState('');
  const [cycleDay, setCycleDay] = useState<string>('');
  const [cyclePhase, setCyclePhase] = useState<CyclePhase>('Unmapped');
  const [flowLevel, setFlowLevel] = useState<FlowLevel>('None');
  const [energy, setEnergy] = useState<number>(3);
  const [sleepHours, setSleepHours] = useState<string>('');
  const [source, setSource] = useState<string>('Clinic Visit / Lab Portal');
  const [unitsSummary, setUnitsSummary] = useState<string>(
    'ng/mL · mIU/L · mg'
  );
  const [missingDataStatus, setMissingDataStatus] =
    useState<MissingDataStatus>('complete');
  const [missingDataNote, setMissingDataNote] = useState<string>('');
  const [labMetrics, setLabMetrics] = useState<LabMetric[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setImportError(null);
    setEntryMode('manual');
    if (editingEntry) {
      setDate(editingEntry.date);
      setCategory(editingEntry.category);
      setTitle(editingEntry.title);
      setSummary(editingEntry.summary);
      setFoodRecord(editingEntry.foodRecord ?? '');
      setExerciseRecord(editingEntry.exerciseRecord ?? '');
      setDiscomfortNotes(editingEntry.discomfortNotes ?? '');
      setDiagnosisRecord(editingEntry.diagnosisRecord ?? '');
      setMedicationRecord(editingEntry.medicationRecord ?? '');
      setSelectedSymptoms(editingEntry.symptoms ?? []);
      setCycleDay(editingEntry.cycleDay ? String(editingEntry.cycleDay) : '');
      setCyclePhase(editingEntry.cyclePhase ?? 'Unmapped');
      setFlowLevel(editingEntry.flowLevel ?? 'None');
      setEnergy(editingEntry.energy ?? 3);
      setSleepHours(
        editingEntry.sleepHours !== undefined
          ? String(editingEntry.sleepHours)
          : ''
      );
      setSource(editingEntry.source ?? 'Manual Entry');
      setUnitsSummary(editingEntry.unitsSummary ?? 'Standard units');
      setMissingDataStatus(editingEntry.missingDataStatus ?? 'complete');
      setMissingDataNote(editingEntry.missingDataNote ?? '');
      setLabMetrics(editingEntry.labMetrics ? [...editingEntry.labMetrics] : []);
    } else {
      setDate(getTodayIso());
      setCategory('checkup_lab');
      setTitle('');
      setSummary('');
      setFoodRecord('');
      setExerciseRecord('');
      setDiscomfortNotes('');
      setDiagnosisRecord('');
      setMedicationRecord('');
      setSelectedSymptoms([]);
      setCustomSymptom('');
      setCycleDay('');
      setCyclePhase('Unmapped');
      setFlowLevel('None');
      setEnergy(3);
      setSleepHours('');
      setSource('Clinic Visit / Lab Portal');
      setUnitsSummary('ng/mL · mIU/L · mg');
      setMissingDataStatus('complete');
      setMissingDataNote('');
      setLabMetrics([]);
    }
  }, [isOpen, editingEntry]);

  if (!isOpen) return null;

  const toggleSymptom = (sym: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]
    );
  };

  const handleAddCustomSymptom = () => {
    const clean = customSymptom.trim();
    if (!clean) return;
    if (!selectedSymptoms.includes(clean)) {
      setSelectedSymptoms((prev) => [...prev, clean]);
    }
    setCustomSymptom('');
  };

  const handleLoadMessyLabPreset = () => {
    setImportSourceHint('External Lab Portal Copy-Paste');
    setRawImportText(
      '2026-11-22 Follow-up blood draw: Vitamin D 25-OH = 24 ng/mL (ref 30-100), Vitamin B12 = 310 pg/mL (ref 232-1245). Mild afternoon fatigue noted.'
    );
  };

  const handleStructureWithAI = async () => {
    if (!rawImportText.trim()) return;
    setImportError(null);
    setIsStructuring(true);

    try {
      const res = await fetch('/api/import/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: rawImportText,
          sourceHint: importSourceHint,
          defaultDate: date,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || 'Could not structure pasted text.');
        return;
      }

      const d = data.draft as Omit<
        TimelineEntry,
        'id' | 'confirmed' | 'confirmedAt'
      >;
      setDate(d.date);
      setCategory(d.category);
      setTitle(d.title);
      setSummary(d.summary);
      setFoodRecord(d.foodRecord ?? '');
      setExerciseRecord(d.exerciseRecord ?? '');
      setDiscomfortNotes(d.discomfortNotes ?? '');
      setDiagnosisRecord(d.diagnosisRecord ?? '');
      setMedicationRecord(d.medicationRecord ?? '');
      setSelectedSymptoms(d.symptoms ?? []);
      setCycleDay(d.cycleDay ? String(d.cycleDay) : '');
      setCyclePhase(d.cyclePhase ?? 'Unmapped');
      if (d.flowLevel) setFlowLevel(d.flowLevel);
      if (d.energy) setEnergy(d.energy);
      if (d.sleepHours) setSleepHours(String(d.sleepHours));
      setSource(d.source);
      setUnitsSummary(d.unitsSummary ?? 'Standard units');
      setMissingDataStatus(d.missingDataStatus ?? 'partial_note');
      setMissingDataNote(d.missingDataNote ?? '');
      setLabMetrics(d.labMetrics ?? []);
      setEntryMode('manual');
      onImportParsed?.();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Network error during structuring.'
      );
    } finally {
      setIsStructuring(false);
    }
  };

  const handleAddLabRow = () => {
    setLabMetrics((prev) => [
      ...prev,
      { name: '', value: 0, unit: '', referenceRange: '' },
    ]);
  };

  const handleUpdateLab = (
    idx: number,
    field: keyof LabMetric,
    val: string
  ) => {
    setLabMetrics((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              [field]: field === 'value' ? Number(val) || 0 : val,
            }
          : row
      )
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim() || !date) return;

    const newEntry: TimelineEntry = {
      id:
        editingEntry?.id ??
        `REC-${date}-${Math.floor(10 + Math.random() * 89)}`,
      date,
      category,
      title: title.trim(),
      summary: summary.trim(),
      mood: editingEntry?.mood,
      quickNote: editingEntry?.quickNote,
      periodNotes: editingEntry?.periodNotes,
      foodRecord: foodRecord.trim() || undefined,
      exerciseRecord: exerciseRecord.trim() || undefined,
      discomfortNotes: discomfortNotes.trim() || undefined,
      diagnosisRecord:
        category === 'medical_record'
          ? diagnosisRecord.trim() || undefined
          : undefined,
      medicationRecord:
        category === 'medical_record'
          ? medicationRecord.trim() || undefined
          : undefined,
      symptoms: selectedSymptoms,
      energy: energy as 1 | 2 | 3 | 4 | 5,
      sleepHours: sleepHours ? Number(sleepHours) : undefined,
      cycleDay: cycleDay ? Number(cycleDay) : undefined,
      cyclePhase,
      flowLevel: category === 'menstrual' ? flowLevel : undefined,
      labMetrics:
        category === 'checkup_lab' && labMetrics.length > 0
          ? labMetrics.filter((m) => m.name.trim())
          : undefined,
      source: source.trim() || 'Manual Entry',
      unitsSummary: unitsSummary.trim() || 'Standard log units',
      missingDataStatus,
      missingDataNote: missingDataNote.trim() || undefined,
      confirmed: true,
      confirmedAt: new Date().toISOString(),
    };

    onAddEntry(newEntry);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-entry-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D2223]/40 backdrop-blur-[2px] p-4"
    >
      <div className="bg-white border border-[#E7DDD7] rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7DDD7] sticky top-0 bg-white z-10">
          <div>
            <h2
              id="log-entry-title"
              className="font-display text-lg font-semibold text-[#2D2223]"
            >
              {isEditing ? 'Edit Health Record' : 'Add Medical or Lab Record'}
            </h2>
            <p className="text-xs text-[#685859] mt-0.5">
              {isEditing
                ? `Updating ${editingEntry?.id}. Changes apply immediately across TellWell.`
                : 'Log clinic checkups, lab panels, or medical visits (diagnosis & medications). For daily meals, mood, or period days, use Health Hub directly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#685859] hover:text-[#2D2223] rounded-lg hover:bg-[#F4EDE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isEditing && (
          <div className="px-6 pt-4">
            <div
              role="tablist"
              className="inline-flex items-center gap-1 p-1 bg-[#F4EDE9] rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'manual'}
                onClick={() => setEntryMode('manual')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  entryMode === 'manual'
                    ? 'bg-white text-[#2D2223] shadow-xs'
                    : 'text-[#685859] hover:text-[#2D2223]'
                }`}
              >
                Structured Form
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'ai_import'}
                onClick={() => setEntryMode('ai_import')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  entryMode === 'ai_import'
                    ? 'bg-white text-[#2D2223] shadow-xs'
                    : 'text-[#685859] hover:text-[#2D2223]'
                }`}
              >
                Paste &amp; Auto-Structure Lab / Note
              </button>
            </div>
          </div>
        )}

        {entryMode === 'ai_import' ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#685859]">
                Paste clinic visit notes, lab portal text, or medication summaries. Gemini extracts structured fields so you can edit and save directly.
              </p>
              <button
                type="button"
                onClick={handleLoadMessyLabPreset}
                className="px-3 py-1.5 text-xs font-medium text-[#8C3B56] bg-[#FDF4F6] border border-[#E9CFD7] rounded-md hover:bg-[#F8E6EB] whitespace-nowrap shrink-0"
              >
                Load Sample Lab Snippet
              </button>
            </div>

            <div>
              <label
                htmlFor="import-source"
                className="block text-xs font-medium text-[#2D2223] mb-1.5"
              >
                Original Record Source
              </label>
              <input
                id="import-source"
                type="text"
                value={importSourceHint}
                onChange={(e) => setImportSourceHint(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            <div>
              <label
                htmlFor="import-raw-text"
                className="block text-xs font-medium text-[#2D2223] mb-1.5"
              >
                Raw Fragmented Text (PII auto-masked before AI structuring)
              </label>
              <textarea
                id="import-raw-text"
                rows={5}
                value={rawImportText}
                onChange={(e) => setRawImportText(e.target.value)}
                placeholder="Paste clinic visit diagnosis, medication details, lab results, or daily notes..."
                className="w-full px-3 py-2 text-sm font-mono border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            {importError && (
              <div
                role="alert"
                className="text-xs text-[#7F1D3A] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg p-3"
              >
                {importError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#685859] hover:bg-[#F4EDE9] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isStructuring || !rawImportText.trim()}
                onClick={handleStructureWithAI}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#8C3B56] hover:bg-[#742E45] disabled:opacity-50 rounded-lg"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isStructuring ? 'Structuring...' : 'Structure into Form'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="entry-date"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Date
                </label>
                <input
                  id="entry-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-category"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Record Type
                </label>
                <select
                  id="entry-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EntryCategory)}
                  className="w-full px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                >
                  <option value="checkup_lab">Checkup &amp; Lab Panel</option>
                  <option value="medical_record">
                    Medical Record (Symptoms, Diagnosis, Meds)
                  </option>
                  {(isEditing || category === 'menstrual') && (
                    <option value="menstrual">Menstrual Period Log</option>
                  )}
                  {(isEditing || category === 'daily_state') && (
                    <option value="daily_state">Daily Check-In</option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="entry-title"
                className="block text-xs font-medium text-[#2D2223] mb-1.5"
              >
                Record Title
              </label>
              <input
                id="entry-title"
                type="text"
                required
                placeholder="e.g., OB/GYN Follow-Up Visit or Cycle 4 Day 1 Onset"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            <div>
              <label
                htmlFor="entry-summary"
                className="block text-xs font-medium text-[#2D2223] mb-1.5"
              >
                Summary Notes
              </label>
              <textarea
                id="entry-summary"
                rows={2}
                required
                placeholder="Describe visit context, timing, duration, or highlights..."
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
              />
            </div>

            {/* Medical Record Specific Fields: Diagnosis & Medication */}
            {category === 'medical_record' && (
              <div className="grid grid-cols-1 gap-3 bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-4">
                <p className="text-xs font-semibold text-[#2D2223]">
                  Medical Record Details (Symptoms, Diagnosis &amp; Medications)
                </p>
                <div>
                  <label
                    htmlFor="entry-diagnosis"
                    className="block text-xs font-medium text-[#8C3B56] mb-1"
                  >
                    Diagnosis Record
                  </label>
                  <input
                    id="entry-diagnosis"
                    type="text"
                    placeholder="e.g., Mild iron depletion without anemia; outpatient visit assessment..."
                    value={diagnosisRecord}
                    onChange={(e) => setDiagnosisRecord(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="entry-medication"
                    className="block text-xs font-medium text-[#356859] mb-1"
                  >
                    Medication Record
                  </label>
                  <input
                    id="entry-medication"
                    type="text"
                    placeholder="e.g., Prescribed medications, supplements, schedule..."
                    value={medicationRecord}
                    onChange={(e) => setMedicationRecord(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="entry-med-discomfort"
                    className="block text-xs font-medium text-[#925814] mb-1"
                  >
                    Symptom Notes
                  </label>
                  <input
                    id="entry-med-discomfort"
                    type="text"
                    placeholder="Describe symptom intensity, onset, or triggers..."
                    value={discomfortNotes}
                    onChange={(e) => setDiscomfortNotes(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>
              </div>
            )}

            {/* Daily Breakdown (for daily_state or optional context on other types) */}
            {category !== 'medical_record' && (
              <div className="grid grid-cols-1 gap-3 bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-4">
                <p className="text-xs font-semibold text-[#2D2223]">
                  Daily Context (Food, Exercise, Physical Discomfort)
                </p>

                <div>
                  <label
                    htmlFor="entry-food"
                    className="block text-xs font-medium text-[#8C3B56] mb-1"
                  >
                    1. Food Record
                  </label>
                  <input
                    id="entry-food"
                    type="text"
                    placeholder="Meals, snacks, hydration, iron/vitamin-rich foods..."
                    value={foodRecord}
                    onChange={(e) => setFoodRecord(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="entry-exercise"
                    className="block text-xs font-medium text-[#356859] mb-1"
                  >
                    2. Exercise Record
                  </label>
                  <input
                    id="entry-exercise"
                    type="text"
                    placeholder="Activity type, duration, intensity..."
                    value={exerciseRecord}
                    onChange={(e) => setExerciseRecord(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="entry-discomfort"
                    className="block text-xs font-medium text-[#925814] mb-1"
                  >
                    3. Physical Discomfort Symptoms Notes
                  </label>
                  <input
                    id="entry-discomfort"
                    type="text"
                    placeholder="Location, timing, severity, or triggers..."
                    value={discomfortNotes}
                    onChange={(e) => setDiscomfortNotes(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                  />
                </div>
              </div>
            )}

            {/* Retained Provenance */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-4">
              <div>
                <label
                  htmlFor="entry-source"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Source
                </label>
                <input
                  id="entry-source"
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-units"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Units Retained
                </label>
                <input
                  id="entry-units"
                  type="text"
                  value={unitsSummary}
                  onChange={(e) => setUnitsSummary(e.target.value)}
                  placeholder="e.g., ng/mL, hours, mg"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-missing"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Completeness
                </label>
                <select
                  id="entry-missing"
                  value={missingDataStatus}
                  onChange={(e) =>
                    setMissingDataStatus(e.target.value as MissingDataStatus)
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                >
                  {(
                    Object.keys(MISSING_STATUS_LABELS) as MissingDataStatus[]
                  ).map((statusKey) => (
                    <option key={statusKey} value={statusKey}>
                      {MISSING_STATUS_LABELS[statusKey]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="entry-cycle-day"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Cycle Day
                </label>
                <input
                  id="entry-cycle-day"
                  type="number"
                  min={1}
                  max={60}
                  value={cycleDay}
                  onChange={(e) => setCycleDay(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-phase"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Cycle Phase
                </label>
                <select
                  id="entry-phase"
                  value={cyclePhase}
                  onChange={(e) => setCyclePhase(e.target.value as CyclePhase)}
                  className="w-full px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                >
                  <option value="Menstrual">Menstrual</option>
                  <option value="Follicular">Follicular</option>
                  <option value="Ovulatory">Ovulatory</option>
                  <option value="Luteal">Luteal</option>
                  <option value="Unmapped">Unmapped</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="entry-energy"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Energy (1–5)
                </label>
                <select
                  id="entry-energy"
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#DFD2CB] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                >
                  <option value={1}>1 / 5</option>
                  <option value={2}>2 / 5</option>
                  <option value={3}>3 / 5</option>
                  <option value={4}>4 / 5</option>
                  <option value={5}>5 / 5</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="entry-sleep"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Sleep (hrs)
                </label>
                <input
                  id="entry-sleep"
                  type="number"
                  step="0.5"
                  min={0}
                  max={16}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                />
              </div>
            </div>

            {category === 'menstrual' && (
              <div>
                <label
                  htmlFor="entry-flow"
                  className="block text-xs font-medium text-[#2D2223] mb-1.5"
                >
                  Flow Intensity
                </label>
                <select
                  id="entry-flow"
                  value={flowLevel}
                  onChange={(e) => setFlowLevel(e.target.value as FlowLevel)}
                  className="w-full sm:w-56 px-3 py-2 text-sm border border-[#DFD2CB] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
                >
                  <option value="Spotting">Spotting</option>
                  <option value="Light">Light</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Heavy">Heavy</option>
                  <option value="None">None</option>
                </select>
              </div>
            )}

            {category === 'checkup_lab' && (
              <div className="border border-[#E7DDD7] rounded-lg p-4 space-y-3 bg-[#FBF8F6]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#2D2223]">
                    Lab Biomarkers
                  </span>
                  <button
                    type="button"
                    onClick={handleAddLabRow}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#8C3B56] hover:text-[#742E45]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Marker
                  </button>
                </div>
                {labMetrics.map((m, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Marker"
                      value={m.name}
                      onChange={(e) =>
                        handleUpdateLab(idx, 'name', e.target.value)
                      }
                      className="col-span-4 px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Value"
                      value={m.value}
                      onChange={(e) =>
                        handleUpdateLab(idx, 'value', e.target.value)
                      }
                      className="col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#DFD2CB] rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="Unit"
                      value={m.unit}
                      onChange={(e) =>
                        handleUpdateLab(idx, 'unit', e.target.value)
                      }
                      className="col-span-2 px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="Ref range"
                      value={m.referenceRange}
                      onChange={(e) =>
                        handleUpdateLab(idx, 'referenceRange', e.target.value)
                      }
                      className="col-span-3 px-2.5 py-1.5 text-xs bg-white border border-[#DFD2CB] rounded-md"
                    />
                    <button
                      type="button"
                      aria-label="Remove lab row"
                      onClick={() =>
                        setLabMetrics((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 p-1.5 text-[#8A797A] hover:text-[#9E2A4B]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <span className="block text-xs font-medium text-[#2D2223] mb-2">
                Symptom Tags
              </span>
              <div className="flex flex-wrap gap-2 mb-2.5">
                {SYMPTOM_PRESETS.map((sym) => {
                  const active = selectedSymptoms.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleSymptom(sym)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-[#8C3B56] text-white border-[#8C3B56]'
                          : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:bg-[#FBF8F6]'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add custom symptom..."
                  value={customSymptom}
                  onChange={(e) => setCustomSymptom(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSymptom();
                    }
                  }}
                  className="flex-1 px-3 py-1.5 text-xs border border-[#DFD2CB] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSymptom}
                  className="px-3 py-1.5 text-xs font-medium text-[#2D2223] bg-[#F4EDE9] rounded-lg hover:bg-[#EAE0DA]"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E7DDD7] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#685859] hover:bg-[#F4EDE9] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium text-white bg-[#8C3B56] hover:bg-[#742E45] rounded-lg"
              >
                {isEditing ? 'Save Changes' : 'Save Record'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
