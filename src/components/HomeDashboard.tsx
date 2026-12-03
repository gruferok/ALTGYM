import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Play,
  Sparkles,
} from 'lucide-react';
import { SEED_EXERCISES } from '../data/exercises';
import { MUSCLE_GROUPS } from '../data/muscles';
import {
  buildDurationTonnageChart,
  buildMonthCalendarGrid,
  buildMotivationInsight,
  computeMuscleHeatmap,
  computePeriodHomeStats,
  MONTH_NAMES_GENITIVE_RU,
  MONTH_NAMES_RU,
  type MuscleWindowDays,
  type StatsRangeDays,
  toLocalDateKey,
  WEEKDAYS_SHORT_RU,
} from '../domain/homeStats';
import type { CnsOverloadReport, WorkoutHistoryEntry, WorkoutSet } from '../domain/types';
import { MuscleBodyMap } from './MuscleBodyMap';

interface HomeDashboardProps {
  history: WorkoutHistoryEntry[];
  activeSets: Array<WorkoutSet & { exerciseId?: string }>;
  activeExerciseCount: number;
  cnsReport: CnsOverloadReport;
  onStartWorkout: () => void;
  onOpenAnalytics: () => void;
  onOpenHistory: () => void;
}

const STATS_RANGES: Array<{ value: StatsRangeDays; label: string }> = [
  { value: 7, label: '7 дней' },
  { value: 14, label: '14 дней' },
  { value: 30, label: '30 дней' },
  { value: 90, label: '90 дней' },
  { value: 'all', label: 'Всё время' },
];

const MUSCLE_WINDOWS: Array<{ value: MuscleWindowDays; label: string }> = [
  { value: 3, label: '3 дня' },
  { value: 5, label: '5 дней' },
  { value: 7, label: '7 дней' },
  { value: 14, label: '14 дней' },
  { value: 30, label: '30 дней' },
];

export function HomeDashboard({
  history,
  activeSets,
  activeExerciseCount,
  cnsReport,
  onStartWorkout,
  onOpenAnalytics,
  onOpenHistory,
}: HomeDashboardProps) {
  const now = useMemo(() => new Date(), []);
  const nowMs = now.getTime();

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(() => toLocalDateKey(nowMs));
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);

  const [statsDays, setStatsDays] = useState<StatsRangeDays>(30);
  const [muscleDays, setMuscleDays] = useState<MuscleWindowDays>(5);
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);

  const activeDoneSets = useMemo(
    () => activeSets.filter((s) => s.isDone),
    [activeSets],
  );
  const activeDoneTonnage = useMemo(
    () =>
      activeDoneSets.reduce(
        (sum, s) =>
          s.executionTarget !== 'TIME' && s.mode !== 'TIME' ? sum + s.tonnageKg : sum,
        0,
      ),
    [activeDoneSets],
  );

  const calendarCells = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: viewYear,
        monthIndex: viewMonthIndex,
        history,
        todayMs: nowMs,
        activeSessionDoneSets: activeDoneSets.length,
        activeSessionTonnageKg: activeDoneTonnage,
      }),
    [viewYear, viewMonthIndex, history, nowMs, activeDoneSets.length, activeDoneTonnage],
  );

  const selectedCell = useMemo(
    () => calendarCells.find((c) => c.dateKey === selectedDateKey) ?? null,
    [calendarCells, selectedDateKey],
  );

  const periodStats = useMemo(
    () =>
      computePeriodHomeStats({
        history,
        days: statsDays,
        nowMs,
        activeSessionSets: activeSets,
        activeExerciseCount,
      }),
    [history, statsDays, nowMs, activeSets, activeExerciseCount],
  );

  const chartPoints = useMemo(
    () =>
      buildDurationTonnageChart({
        history,
        days: statsDays,
        nowMs,
      }),
    [history, statsDays, nowMs],
  );

  const muscleHeatmap = useMemo(
    () =>
      computeMuscleHeatmap({
        history,
        exercises: SEED_EXERCISES,
        muscles: MUSCLE_GROUPS,
        windowDays: muscleDays,
        nowMs,
        activeSets,
      }),
    [history, muscleDays, nowMs, activeSets],
  );

  const motivation = useMemo(
    () =>
      buildMotivationInsight({
        history,
        readinessScore: cnsReport.readinessScore,
        cnsOverloadPct: cnsReport.cnsOverloadPct,
        nowMs,
      }),
    [history, cnsReport.readinessScore, cnsReport.cnsOverloadPct, nowMs],
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonthIndex + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonthIndex(next.getMonth());
  };

  // Chart SVG dimensions
  const chartW = 560;
  const chartH = 222;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 34;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;

  const yTicks = [100, 80, 60, 40, 20];
  const mapChartX = (idx: number) =>
    chartPoints.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (chartPoints.length - 1)) * plotW;
  const mapChartY = (pct: number) =>
    padTop + plotH - ((Math.max(15, Math.min(100, pct)) - 15) / 85) * plotH;

  const durationPolyline = chartPoints
    .map((p, i) => `${mapChartX(i).toFixed(1)},${mapChartY(p.durationPct).toFixed(1)}`)
    .join(' ');
  const tonnagePolyline = chartPoints
    .map((p, i) => `${mapChartX(i).toFixed(1)},${mapChartY(p.tonnagePct).toFixed(1)}`)
    .join(' ');

  const midPoint =
    chartPoints.length >= 3 ? chartPoints[Math.floor((chartPoints.length - 1) / 2)] : null;
  const firstPoint = chartPoints[0] ?? null;
  const lastPoint = chartPoints[chartPoints.length - 1] ?? null;

  const inspectedPoint =
    hoveredChartIdx != null ? chartPoints[hoveredChartIdx] ?? null : null;

  const selectedDateLabel = useMemo(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    if (!y || !m || !d) return selectedDateKey;
    return `${d} ${MONTH_NAMES_GENITIVE_RU[m - 1] ?? ''} ${y}`;
  }, [selectedDateKey]);

  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
      {/* LEFT / TOP COLUMN: Calendar + Statistics + Motivation */}
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
        {/* 1. Month Calendar */}
        <section
          aria-label="Календарь тренировок"
          className="flex flex-col gap-3 rounded-2xl border border-zinc-800/90 bg-[#0b0b0f] p-3.5 sm:p-4"
        >
          {/* Month Switcher Row */}
          <div className="relative flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Предыдущий месяц"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-pink-500 transition-colors hover:bg-zinc-900 active:scale-95"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => setIsMonthPickerOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-lg font-medium text-white transition-colors hover:bg-zinc-900"
            >
              <span>
                {MONTH_NAMES_RU[viewMonthIndex]}
                {viewYear !== now.getFullYear() ? ` ${viewYear}` : ''}
              </span>
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Следующий месяц"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-pink-500 transition-colors hover:bg-zinc-900 active:scale-95"
            >
              <ChevronRight className="h-6 w-6" />
            </button>

            {isMonthPickerOpen && (
              <div className="absolute left-1/2 top-11 z-20 w-64 -translate-x-1/2 rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 shadow-2xl">
                <div className="mb-2 flex items-center justify-between px-1 text-xs text-zinc-400">
                  <button
                    type="button"
                    onClick={() => setViewYear((y) => y - 1)}
                    className="rounded-lg px-2 py-1 hover:bg-zinc-800 text-white"
                  >
                    ‹ {viewYear - 1}
                  </button>
                  <span className="font-mono-num font-semibold text-white">{viewYear}</span>
                  <button
                    type="button"
                    onClick={() => setViewYear((y) => y + 1)}
                    className="rounded-lg px-2 py-1 hover:bg-zinc-800 text-white"
                  >
                    {viewYear + 1} ›
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {MONTH_NAMES_RU.map((mName, mIdx) => (
                    <button
                      key={mName}
                      type="button"
                      onClick={() => {
                        setViewMonthIndex(mIdx);
                        setIsMonthPickerOpen(false);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                        mIdx === viewMonthIndex
                          ? 'bg-pink-600 text-white'
                          : 'text-zinc-300 hover:bg-zinc-900'
                      }`}
                    >
                      {mName.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] font-medium tracking-wider text-zinc-400">
            {WEEKDAYS_SHORT_RU.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          {/* 7-Column Square Day Tiles */}
          <div
            data-testid="home-calendar-grid"
            className="grid grid-cols-7 gap-[1px] overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-800/80"
          >
            {calendarCells.map((cell) => {
              const isSelected = cell.dateKey === selectedDateKey;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  aria-label={`${cell.dateKey}${cell.workoutCount > 0 ? `, тренировок: ${cell.workoutCount}` : ''}`}
                  aria-pressed={isSelected}
                  className={`relative flex min-h-[43px] sm:min-h-[52px] flex-col items-center justify-between px-1 py-1 transition-colors ${
                    cell.inCurrentMonth ? 'bg-[#131318]' : 'bg-[#09090c]'
                  } ${
                    isSelected
                      ? 'ring-2 ring-inset ring-pink-500 z-10'
                      : 'hover:bg-zinc-900'
                  }`}
                >
                  <span
                    className={`font-mono-num text-[13px] sm:text-sm font-medium leading-none ${
                      cell.isToday
                        ? 'text-pink-400 font-bold'
                        : cell.inCurrentMonth
                          ? 'text-zinc-100'
                          : 'text-zinc-500'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  <div className="flex h-3.5 items-center justify-center">
                    {cell.workoutCount > 0 && (
                      <span
                        title={`Тренировок: ${cell.workoutCount}`}
                        className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-pink-500 text-black shadow-sm"
                      >
                        <Dumbbell className="h-2.5 w-2.5 stroke-[2.5]" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Day Interactive Summary */}
          <div
            data-testid="selected-day-summary"
            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-[#141418] px-3 py-1.5 text-xs"
          >
            <div className="min-w-0 truncate">
              <span className="font-semibold text-white">{selectedDateLabel}</span>
              {selectedCell && selectedCell.workoutCount > 0 ? (
                <span className="ml-2 text-zinc-400">
                  ·{' '}
                  <span className="font-mono-num text-pink-400">
                    {selectedCell.totalTonnageKg.toLocaleString('ru-RU')} кг
                  </span>
                </span>
              ) : (
                <span className="ml-2 text-zinc-500">· без записей</span>
              )}
            </div>

            {selectedCell && selectedCell.entries.length > 0 ? (
              <button
                type="button"
                onClick={onOpenHistory}
                className="flex h-7 items-center gap-1 rounded-lg border border-zinc-700 bg-black px-2.5 text-[11px] font-medium text-white hover:border-pink-500/60 whitespace-nowrap shrink-0"
              >
                <span>Детали</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartWorkout}
                className="flex h-7 items-center gap-1 rounded-lg bg-pink-600 px-2.5 text-[11px] font-semibold text-white hover:bg-pink-500 whitespace-nowrap shrink-0"
              >
                <Play className="h-3 w-3" />
                <span>Начать</span>
              </button>
            )}
          </div>
        </section>

        {/* 2. Statistics Card */}
        <section
          aria-label="Статистика за период"
          className="flex flex-col gap-2 rounded-2xl border border-zinc-800/90 bg-[#141418] p-3.5 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1 text-base font-semibold text-white">
              <span>Статистика,</span>
              <select
                aria-label="Период статистики"
                value={String(statsDays)}
                onChange={(e) => {
                  const v = e.target.value;
                  setStatsDays(v === 'all' ? 'all' : (Number(v) as StatsRangeDays));
                }}
                className="cursor-pointer rounded-lg bg-transparent py-0.5 pr-1 font-semibold text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
              >
                {STATS_RANGES.map((r) => (
                  <option key={String(r.value)} value={String(r.value)} className="bg-zinc-950 text-white">
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="text-sm font-medium text-pink-500 hover:text-pink-400 whitespace-nowrap shrink-0"
            >
              Подробнее
            </button>
          </div>

          <dl className="divide-y divide-zinc-800/70 text-[15px]">
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-200">Тренировок</dt>
              <dd className="font-mono-num font-semibold text-white" data-testid="stat-workouts-count">
                {periodStats.workoutsCount}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-200">Упражнений</dt>
              <dd className="font-mono-num font-semibold text-white" data-testid="stat-exercises-count">
                {periodStats.exercisesCount}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-zinc-200">Подходов</dt>
              <dd className="font-mono-num font-semibold text-white" data-testid="stat-sets-count">
                {periodStats.setsCount}
              </dd>
            </div>
            <div className="flex items-center justify-between pt-2 pb-0.5">
              <dt className="text-zinc-200">Повторений</dt>
              <dd className="font-mono-num font-semibold text-white" data-testid="stat-reps-count">
                {periodStats.repsCount}
              </dd>
            </div>
          </dl>
        </section>

        {/* 5. Motivation Card (Desktop bottom-left / Mobile bottom) */}
        <section
          aria-label="Мотивация и готовность"
          className="hidden lg:flex flex-col gap-3 rounded-2xl border border-zinc-800/90 bg-[#141418] p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Sparkles className="h-4 w-4 text-pink-500" />
              <span>Мотивация</span>
            </h2>
            <span className="font-mono-num text-xs text-pink-400">
              Готовность {cnsReport.readinessScore}/100
            </span>
          </div>
          <p className="text-sm font-semibold text-white">{motivation.headlineRu}</p>
          <p className="text-xs leading-relaxed text-zinc-400">{motivation.sublineRu}</p>
        </section>
      </div>

      {/* RIGHT / BOTTOM COLUMN: Dual-Line Charts + Anatomical Muscle Map + Mobile Motivation */}
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
        {/* 3. Dual Normalized Chart: Длительность & Тоннаж */}
        <section
          aria-label="Графики длительности и тоннажа"
          className="flex flex-col gap-2 rounded-2xl border border-zinc-800/90 bg-[#141418] p-4"
        >
          <div className="relative flex items-center justify-center">
            <h2 className="text-base font-semibold text-white">Графики</h2>
            {inspectedPoint && (
              <div className="absolute right-0 rounded-lg border border-pink-500/40 bg-black/90 px-2.5 py-1 text-[11px] font-mono-num text-zinc-200">
                {inspectedPoint.shortDateLabel}:{' '}
                <strong className="text-pink-400">{inspectedPoint.durationMin} мин</strong> ·{' '}
                <strong className="text-white">{inspectedPoint.tonnageKg} кг</strong>
              </div>
            )}
          </div>

          {chartPoints.length > 0 ? (
            <div className="relative w-full">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-52 sm:h-56 w-full select-none overflow-visible"
                role="img"
                aria-label="Нормализованный график длительности и тоннажа тренировок"
              >
                {/* Horizontal gridlines & Y ticks */}
                {yTicks.map((tick) => {
                  const y = mapChartY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={chartW - padRight}
                        y2={y}
                        stroke="#27272a"
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 6}
                        y={y + 4}
                        textAnchor="end"
                        fill="#a1a1aa"
                        fontSize="11"
                        className="font-mono-num"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Vertical reference gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const x = padLeft + ratio * plotW;
                  return (
                    <line
                      key={ratio}
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={padTop + plotH}
                      stroke="#27272a"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Tonnage line (silver/white) */}
                {chartPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#d4d4d8"
                    strokeOpacity={0.75}
                    strokeWidth="2"
                    points={tonnagePolyline}
                  />
                )}

                {/* Duration line (vibrant pink) */}
                {chartPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#ec4899"
                    strokeWidth="2.5"
                    points={durationPolyline}
                  />
                )}

                {/* Vertex points */}
                {chartPoints.map((pt, i) => {
                  const cx = mapChartX(i);
                  const cyDur = mapChartY(pt.durationPct);
                  const cyTon = mapChartY(pt.tonnagePct);
                  const isHovered = hoveredChartIdx === i;
                  return (
                    <g
                      key={pt.id}
                      onMouseEnter={() => setHoveredChartIdx(i)}
                      onMouseLeave={() => setHoveredChartIdx(null)}
                      onClick={() => setHoveredChartIdx((c) => (c === i ? null : i))}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - 12}
                        y={padTop}
                        width="24"
                        height={plotH}
                        fill="transparent"
                      />
                      <circle
                        cx={cx}
                        cy={cyTon}
                        r={isHovered ? 5 : 3.4}
                        fill="#d4d4d8"
                      />
                      <circle
                        cx={cx}
                        cy={cyDur}
                        r={isHovered ? 5.5 : 3.8}
                        fill="#ec4899"
                      />
                    </g>
                  );
                })}

                {/* X-axis dates */}
                {firstPoint && (
                  <text
                    x={padLeft}
                    y={chartH - 3}
                    textAnchor="start"
                    fill="#d4d4d8"
                    fontSize="10.5"
                    className="font-mono-num"
                  >
                    {firstPoint.dateLabel}
                  </text>
                )}
                {midPoint && (
                  <text
                    x={padLeft + plotW / 2}
                    y={chartH - 3}
                    textAnchor="middle"
                    fill="#d4d4d8"
                    fontSize="10.5"
                    className="font-mono-num"
                  >
                    {midPoint.dateLabel}
                  </text>
                )}
                {lastPoint && lastPoint !== firstPoint && (
                  <text
                    x={chartW - padRight}
                    y={chartH - 3}
                    textAnchor="end"
                    fill="#d4d4d8"
                    fontSize="10.5"
                    className="font-mono-num"
                  >
                    {lastPoint.dateLabel}
                  </text>
                )}
              </svg>

              {/* Floating Legend Box cleanly positioned inside plot area above X-axis dates */}
              <div className="pointer-events-none absolute bottom-12 right-2.5 flex flex-col gap-1 rounded-lg border border-zinc-700/70 bg-black/80 px-2.5 py-1.5 text-[11px] backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-pink-500" />
                  <span className="text-zinc-100">Длительность</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-zinc-300" />
                  <span className="text-zinc-300">Тоннаж</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-500">
              Завершите первую тренировку, чтобы построить график динамики.
            </div>
          )}
        </section>

        {/* 4. Loaded Muscles Anatomical Map */}
        <section aria-label="Загруженные мышцы" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <label className="flex items-center gap-1 text-base font-semibold text-white">
              <span>Загруженные мышцы,</span>
              <select
                aria-label="Период нагрузки мышц"
                value={muscleDays}
                onChange={(e) => setMuscleDays(Number(e.target.value) as MuscleWindowDays)}
                className="cursor-pointer rounded-lg bg-transparent py-0.5 pr-1 font-semibold text-white focus:outline-none focus:ring-1 focus:ring-pink-500"
              >
                {MUSCLE_WINDOWS.map((w) => (
                  <option key={w.value} value={w.value} className="bg-zinc-950 text-white">
                    {w.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="text-sm font-medium text-pink-500 hover:text-pink-400 whitespace-nowrap shrink-0"
            >
              Подробнее
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-[#141418] p-4">
            <MuscleBodyMap heatmap={muscleHeatmap} />
          </div>
        </section>

        {/* 5. Motivation Card (Mobile View) */}
        <section
          aria-label="Мотивация"
          className="flex lg:hidden flex-col gap-2.5 rounded-2xl border border-zinc-800/90 bg-[#141418] p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Flame className="h-4 w-4 text-pink-500" />
              <span>Мотивация</span>
            </h2>
            <span className="font-mono-num text-xs text-pink-400">
              ЦНС: {cnsReport.readinessScore}/100
            </span>
          </div>
          <p className="text-sm font-semibold text-white">{motivation.headlineRu}</p>
          <p className="text-xs leading-relaxed text-zinc-400">{motivation.sublineRu}</p>
        </section>
      </div>
    </div>
  );
}
