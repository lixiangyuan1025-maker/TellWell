import React, { useMemo, useState } from 'react';
import type { DeterministicSummary, TimelineEntry } from '../../shared/types.ts';

interface TrendChartsRowProps {
  entries: TimelineEntry[];
  deterministicSummary: DeterministicSummary;
}

function parseRefBounds(rangeStr: string): { floor: number | null; ceil: number | null } {
  const match = rangeStr.match(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/);
  if (!match) return { floor: null, ceil: null };
  return { floor: Number(match[1]), ceil: Number(match[2]) };
}

export const TrendChartsRow: React.FC<TrendChartsRowProps> = ({
  entries,
  deterministicSummary,
}) => {
  // Collect multi-point lab series across all confirmed entries
  const labSeriesMap = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        unit: string;
        referenceRange: string;
        points: Array<{ date: string; value: number }>;
      }
    >();
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    for (const e of sorted) {
      if (!e.labMetrics) continue;
      for (const m of e.labMetrics) {
        const key = m.name.trim();
        if (!key) continue;
        const existing = map.get(key) ?? {
          name: key,
          unit: m.unit,
          referenceRange: m.referenceRange,
          points: [],
        };
        existing.points.push({ date: e.date, value: m.value });
        map.set(key, existing);
      }
    }
    return Array.from(map.values()).filter((s) => s.points.length >= 2);
  }, [entries]);

  const [activeMarker, setActiveMarker] = useState<string>('');
  const currentSeries =
    labSeriesMap.find((s) => s.name === activeMarker) ?? labSeriesMap[0] ?? null;

  const cycleBars = useMemo(() => {
    const starts = deterministicSummary.cycleStartDates;
    const lengths = deterministicSummary.cycleLengths;
    return lengths.map((days, idx) => ({
      label: starts[idx + 1] ? starts[idx + 1].slice(5) : `C${idx + 2}`,
      span:
        starts[idx] && starts[idx + 1]
          ? `${starts[idx].slice(5)}→${starts[idx + 1].slice(5)}`
          : `Cycle ${idx + 1}`,
      days,
    }));
  }, [deterministicSummary.cycleLengths, deterministicSummary.cycleStartDates]);

  const avgCycle = deterministicSummary.avgCycleLength;
  const maxCycleBar = Math.max(36, ...cycleBars.map((b) => b.days + 4));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Cycle Length Trend */}
      <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#2D2223]">
              Cycle Interval Trend
            </h3>
            <p className="text-[11px] text-[#685859]">
              Days between consecutive Day-1 period starts
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-[#8C3B56]">
            {avgCycle ? `Avg ${avgCycle} d` : 'Need ≥2 starts'}
          </span>
        </div>

        {cycleBars.length === 0 ? (
          <div className="h-36 flex items-center justify-center text-xs text-[#8A797A] border border-dashed border-[#DFD2CB] rounded-lg bg-white/70">
            Log at least 2 Day-1 period starts to view cycle intervals.
          </div>
        ) : (
          <div className="bg-white border border-[#E7DDD7] rounded-lg p-3">
            <svg
              viewBox="0 0 360 130"
              role="img"
              aria-label={`Cycle length chart showing ${cycleBars.map((b) => `${b.days} days`).join(', ')}`}
              className="w-full h-32 block"
            >
              {/* Reference average line */}
              {avgCycle && (
                <>
                  <line
                    x1="28"
                    x2="346"
                    y1={102 - (avgCycle / maxCycleBar) * 82}
                    y2={102 - (avgCycle / maxCycleBar) * 82}
                    stroke="#8C3B56"
                    strokeDasharray="4 3"
                    strokeWidth="1"
                    opacity="0.65"
                  />
                  <text
                    x="344"
                    y={98 - (avgCycle / maxCycleBar) * 82}
                    textAnchor="end"
                    className="fill-[#8C3B56] text-[9px] font-mono"
                  >
                    avg {avgCycle}d
                  </text>
                </>
              )}

              {/* Baseline */}
              <line
                x1="28"
                x2="346"
                y1="102"
                y2="102"
                stroke="#DFD2CB"
                strokeWidth="1"
              />

              {/* Bars */}
              {cycleBars.map((bar, i) => {
                const slotW = 300 / Math.max(1, cycleBars.length);
                const barW = Math.min(54, slotW * 0.56);
                const x = 36 + i * slotW + (slotW - barW) / 2;
                const h = Math.max(10, (bar.days / maxCycleBar) * 82);
                const y = 102 - h;
                return (
                  <g key={bar.span}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="5"
                      fill="#E5B9C7"
                      stroke="#8C3B56"
                      strokeWidth="1"
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      className="fill-[#2D2223] text-[10px] font-mono font-semibold"
                    >
                      {bar.days}d
                    </text>
                    <text
                      x={x + barW / 2}
                      y="118"
                      textAnchor="middle"
                      className="fill-[#685859] text-[9px] font-mono"
                    >
                      {bar.span}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* 2. Lab Biomarker Trend */}
      <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#2D2223]">
              Biomarker Trend
            </h3>
            <p className="text-[11px] text-[#685859]">
              {currentSeries
                ? `Ref range: ${currentSeries.referenceRange}`
                : 'Track changes across checkup lab panels'}
            </p>
          </div>

          {labSeriesMap.length > 1 && (
            <div className="inline-flex items-center gap-1 p-0.5 bg-[#EFE6E1] rounded-md">
              {labSeriesMap.map((series) => {
                const active = currentSeries?.name === series.name;
                return (
                  <button
                    key={series.name}
                    type="button"
                    onClick={() => setActiveMarker(series.name)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#2D2223] shadow-xs'
                        : 'text-[#685859] hover:text-[#2D2223]'
                    }`}
                  >
                    {series.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!currentSeries ? (
          <div className="h-36 flex items-center justify-center text-xs text-[#8A797A] border border-dashed border-[#DFD2CB] rounded-lg bg-white/70">
            Log at least 2 checkup panels sharing a biomarker to view trends.
          </div>
        ) : (
          (() => {
            const vals = currentSeries.points.map((p) => p.value);
            const { floor } = parseRefBounds(currentSeries.referenceRange);
            const candidates = floor !== null ? [...vals, floor] : vals;
            const minVal = Math.min(...candidates);
            const maxVal = Math.max(...candidates);
            const pad = Math.max(0.5, (maxVal - minVal) * 0.25);
            const yLow = Math.max(0, minVal - pad);
            const yHigh = maxVal + pad;
            const scaleY = (v: number) =>
              98 - ((v - yLow) / Math.max(0.001, yHigh - yLow)) * 72;

            const coords = currentSeries.points.map((pt, i) => {
              const x =
                currentSeries.points.length === 1
                  ? 180
                  : 58 + (i / (currentSeries.points.length - 1)) * 244;
              return { ...pt, x, y: scaleY(pt.value) };
            });

            const poly = coords.map((c) => `${c.x},${c.y}`).join(' ');
            const first = coords[0].value;
            const last = coords[coords.length - 1].value;
            const delta = Math.round((last - first) * 10) / 10;
            const belowFloor = floor !== null && last < floor;

            return (
              <div className="bg-white border border-[#E7DDD7] rounded-lg p-3 space-y-1">
                <svg
                  viewBox="0 0 360 124"
                  role="img"
                  aria-label={`${currentSeries.name} trend from ${first} to ${last} ${currentSeries.unit}`}
                  className="w-full h-30 block"
                >
                  {/* Reference floor line */}
                  {floor !== null && floor >= yLow && floor <= yHigh && (
                    <>
                      <line
                        x1="28"
                        x2="342"
                        y1={scaleY(floor)}
                        y2={scaleY(floor)}
                        stroke="#925814"
                        strokeDasharray="4 3"
                        strokeWidth="1"
                        opacity="0.7"
                      />
                      <text
                        x="340"
                        y={scaleY(floor) - 4}
                        textAnchor="end"
                        className="fill-[#925814] text-[9px] font-mono"
                      >
                        ref min {floor}
                      </text>
                    </>
                  )}

                  {/* Baseline */}
                  <line
                    x1="28"
                    x2="342"
                    y1="102"
                    y2="102"
                    stroke="#DFD2CB"
                    strokeWidth="1"
                  />

                  {/* Connecting line */}
                  <polyline
                    fill="none"
                    stroke={belowFloor ? '#8C3B56' : '#356859'}
                    strokeWidth="2"
                    points={poly}
                  />

                  {/* Points */}
                  {coords.map((pt) => {
                    const isLow = floor !== null && pt.value < floor;
                    return (
                      <g key={`${pt.date}-${pt.value}`}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="4.5"
                          fill={isLow ? '#8C3B56' : '#356859'}
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 9}
                          textAnchor="middle"
                          className={`text-[10px] font-mono font-semibold ${
                            isLow ? 'fill-[#8C3B56]' : 'fill-[#2D2223]'
                          }`}
                        >
                          {pt.value} {currentSeries.unit}
                        </text>
                        <text
                          x={pt.x}
                          y="116"
                          textAnchor="middle"
                          className="fill-[#685859] text-[9px] font-mono"
                        >
                          {pt.date}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums px-1">
                  <span className="text-[#685859]">
                    Change: {delta > 0 ? `+${delta}` : delta} {currentSeries.unit}
                  </span>
                  <span
                    className={
                      belowFloor
                        ? 'text-[#8C3B56] font-semibold'
                        : 'text-[#356859] font-medium'
                    }
                  >
                    {belowFloor ? 'Below ref floor' : 'Within ref range'}
                  </span>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
