import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMoodOption } from '../../shared/sampleData.ts';
import type { TimelineEntry } from '../../shared/types.ts';

interface MonthlyCalendarStripProps {
  entries: TimelineEntry[];
  monthYm: string; // YYYY-MM
  selectedDate: string; // YYYY-MM-DD
  estimatedNextStartDate: string | null;
  onChangeMonth: (nextYm: string) => void;
  onSelectDate: (isoDate: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shiftMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return d.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function isWithinEstimatedWindow(
  isoDate: string,
  estStart: string | null
): boolean {
  if (!estStart || !/^\d{4}-\d{2}-\d{2}$/.test(estStart)) return false;
  const a = new Date(`${estStart}T00:00:00Z`).getTime();
  const b = new Date(`${isoDate}T00:00:00Z`).getTime();
  const diff = Math.round((b - a) / (1000 * 60 * 60 * 24));
  return diff >= 0 && diff <= 4;
}

export const MonthlyCalendarStrip: React.FC<MonthlyCalendarStripProps> = ({
  entries,
  monthYm,
  selectedDate,
  estimatedNextStartDate,
  onChangeMonth,
  onSelectDate,
}) => {
  const [year, month] = useMemo(() => {
    const [y, m] = monthYm.split('-').map(Number);
    return [y || 2026, m || 11];
  }, [monthYm]);

  const byDate = useMemo(() => {
    const map = new Map<string, TimelineEntry[]>();
    for (const e of entries) {
      if (!e.date.startsWith(monthYm)) continue;
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return map;
  }, [entries, monthYm]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const result: Array<{ iso: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      result.push({ iso, dayNum: d });
    }
    return result;
  }, [year, month]);

  const selectedDayEntries = byDate.get(selectedDate) ?? [];

  return (
    <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl p-3 sm:p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(monthYm, -1))}
            aria-label="Previous month"
            className="w-8 h-8 inline-flex items-center justify-center text-[#685859] hover:text-[#2D2223] bg-white border border-[#E7DDD7] rounded-md"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="font-display text-xs sm:text-sm font-semibold text-[#2D2223] min-w-[116px] sm:min-w-[132px] text-center">
            {formatMonthLabel(monthYm)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(monthYm, 1))}
            aria-label="Next month"
            className="w-8 h-8 inline-flex items-center justify-center text-[#685859] hover:text-[#2D2223] bg-white border border-[#E7DDD7] rounded-md"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[10px] sm:text-[11px] text-[#685859]">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-xs bg-[#F6DCE4] border border-[#8C3B56]"
            />
            Period
          </span>
          {estimatedNextStartDate && (
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-xs border border-dashed border-[#8C3B56] bg-white"
              />
              Est. ({estimatedNextStartDate.slice(5)})
            </span>
          )}
          <span className="hidden sm:inline text-[#8A797A]">Tap any day to log</span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] sm:text-[11px] font-medium text-[#8A797A]">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-0.5">
            <span className="sm:hidden">{w[0]}</span>
            <span className="hidden sm:inline">{w}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-10 sm:h-12" />;
          }
          const dayItems = byDate.get(cell.iso) ?? [];
          const menstrualItem = dayItems.find((e) => e.category === 'menstrual');
          const moodItem = dayItems.find((e) => e.mood);
          const hasDailyLog = dayItems.some(
            (e) =>
              e.foodRecord?.trim() ||
              e.exerciseRecord?.trim() ||
              e.discomfortNotes?.trim() ||
              e.symptoms.length > 0
          );
          const hasClinical = dayItems.some(
            (e) => e.category === 'checkup_lab' || e.category === 'medical_record'
          );
          const isEstPeriod =
            !menstrualItem &&
            isWithinEstimatedWindow(cell.iso, estimatedNextStartDate);
          const isSelected = cell.iso === selectedDate;
          const moodEmoji = moodItem?.mood
            ? getMoodOption(moodItem.mood).emoji
            : null;

          const baseStyle = menstrualItem
            ? menstrualItem.flowLevel === 'Heavy'
              ? 'bg-[#F4D5DF] border-[#8C3B56] text-[#2D2223]'
              : 'bg-[#FDF1F5] border-[#DC9FB3] text-[#2D2223]'
            : isEstPeriod
              ? 'bg-white border-dashed border-[#C7859B] text-[#685859]'
              : dayItems.length > 0
                ? 'bg-white border-[#DFD2CB] text-[#2D2223]'
                : 'bg-white/60 border-[#EFE7E2] text-[#685859] hover:border-[#DFD2CB]';

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelectDate(cell.iso)}
              title={
                dayItems.length > 0
                  ? `${cell.iso}: ${dayItems.map((i) => i.title).join(', ')}`
                  : `Log data for ${cell.iso}`
              }
              className={`h-10 sm:h-12 rounded-lg border px-1 sm:px-1.5 py-0.5 sm:py-1 flex flex-col justify-between text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] ${baseStyle} ${
                isSelected ? 'ring-2 ring-[#8C3B56] ring-offset-1' : ''
              }`}
            >
              <div className="flex items-center justify-between w-full leading-none">
                <span className="text-[10px] sm:text-[11px] font-mono tabular-nums font-medium">
                  {cell.dayNum}
                </span>
                {moodEmoji && (
                  <span className="text-[10px] sm:text-xs leading-none" aria-hidden="true">
                    {moodEmoji}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between w-full text-[9px] font-mono leading-none text-[#685859] truncate">
                {menstrualItem ? (
                  <span className="text-[#8C3B56] font-semibold truncate">
                    D{menstrualItem.cycleDay ?? '·'}
                  </span>
                ) : hasClinical ? (
                  <span className="text-[#356859] font-medium truncate">
                    Lab/Med
                  </span>
                ) : hasDailyLog ? (
                  <span className="text-[#8A797A] truncate">Logged</span>
                ) : isEstPeriod ? (
                  <span className="text-[#A8697E] truncate">Est.</span>
                ) : (
                  <span />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day Snapshot */}
      <div className="pt-2 border-t border-[#E7DDD7] flex flex-wrap items-center justify-between gap-2 text-xs text-[#685859]">
        <div>
          <span className="font-mono tabular-nums font-semibold text-[#2D2223]">
            {selectedDate}
          </span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          {selectedDayEntries.length === 0 ? (
            <span>No logs yet — ready to enter in the form below.</span>
          ) : (
            <span>
              {selectedDayEntries.map((e) => e.title).join(' · ')}
            </span>
          )}
        </div>
        {estimatedNextStartDate && (
          <span className="text-[11px] text-[#8A797A]">
            Cycle window is a math estimate only, not medical prediction.
          </span>
        )}
      </div>
    </div>
  );
};
