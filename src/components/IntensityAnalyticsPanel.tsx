import { useState } from 'react';
import {
  Activity,
  Brain,
  CheckCircle2,
  Download,
  Flame,
  HeartPulse,
  History,
  Sparkles,
  Timer,
  Upload,
} from 'lucide-react';
import type { WorkoutIntensityReport } from '../domain/intensity';
import type { DailyCnsPoint } from '../domain/progression';
import type {
  AthleteAdaptationProfile,
  CnsOverloadReport,
  WorkoutHistoryEntry,
} from '../domain/types';
import { resolveApiUrl } from '../utils/nativeBridge';

interface IntensityAnalyticsPanelProps {
  report: WorkoutIntensityReport;
  cnsReport: CnsOverloadReport;
  exerciseNames: string[];
  history: WorkoutHistoryEntry[];
  cnsTrend: DailyCnsPoint[];
  suggestedProfile: AthleteAdaptationProfile;
  gatewayProfileId: string;
  autoFailover: boolean;
  onApplyAutoAdaptation: (profile: AthleteAdaptationProfile) => void;
  onFinishWorkoutToHistory: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

function getCnsBadgeColor(status: CnsOverloadReport['status']): string {
  switch (status) {
    case 'OVERLOADED':
      return 'border-rose-500/50 bg-rose-500/20 text-rose-200';
    case 'PRE_OVERLOAD':
      return 'border-pink-500/50 bg-pink-500/20 text-pink-200';
    case 'PRODUCTIVE_STRAIN':
      return 'border-white/30 bg-white/10 text-white';
    case 'OPTIMAL':
    default:
      return 'border-pink-400/40 bg-pink-950/35 text-pink-300';
  }
}

export function IntensityAnalyticsPanel({
  report,
  cnsReport,
  exerciseNames,
  history,
  cnsTrend,
  suggestedProfile,
  gatewayProfileId,
  autoFailover,
  onApplyAutoAdaptation,
  onFinishWorkoutToHistory,
  onExportBackup,
  onImportBackup,
}: IntensityAnalyticsPanelProps) {
  const [aiReview, setAiReview] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isLoadingReview, setIsLoadingReview] = useState(false);

  const totalZoneSets =
    report.zones.warmup +
    report.zones.easy +
    report.zones.working +
    report.zones.hard +
    report.zones.limit;

  const pct = (n: number) => (totalZoneSets > 0 ? Math.round((n / totalZoneSets) * 100) : 0);

  const handleRequestAiReview = async () => {
    setIsLoadingReview(true);
    setAiError(null);
    try {
      const res = await fetch(resolveApiUrl('/api/ai/coach-review'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          report,
          exerciseNames,
          cnsReport,
          gatewayProfileId,
          autoFailover,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка получения AI-разбора.');
      }
      setAiReview(data.reviewText || '');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Не удалось связаться с AI-сервером.');
    } finally {
      setIsLoadingReview(false);
    }
  };

  // Build SVG coordinates for 14-day trend chart
  const chartW = 560;
  const chartH = 148;
  const padX = 24;
  const padY = 16;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;
  const pts = cnsTrend.length > 0 ? cnsTrend : [{ dateLabel: 'Сегодня', acuteLoadAu: 0, cnsOverloadPct: 0, readinessScore: 100 }];

  const mapX = (i: number) =>
    pts.length <= 1 ? padX + plotW / 2 : padX + (i / (pts.length - 1)) * plotW;
  const mapY = (val: number) =>
    padY + plotH - (Math.min(140, Math.max(0, val)) / 140) * plotH;

  const cnsPolyline = pts.map((p, i) => `${mapX(i).toFixed(1)},${mapY(p.cnsOverloadPct).toFixed(1)}`).join(' ');
  const readyPolyline = pts.map((p, i) => `${mapX(i).toFixed(1)},${mapY(p.readinessScore).toFixed(1)}`).join(' ');
  const thresholdY = mapY(100);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Physiological Quality & Intensity vs Tonnage */}
      <section
        aria-label="Физиологическое качество и интенсивность тренировки"
        className="flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div>
            <p className="text-xs font-medium text-pink-400">
              Физиологическая оценка качества (вместо сырого тоннажа)
            </p>
            <h2 className="mt-1 text-xl font-semibold text-white">
              Интенсивность для организма и время под нагрузкой
            </h2>
            <p className="mt-1 text-sm text-zinc-400">{report.intensityLabelRu}</p>
          </div>

          <button
            type="button"
            onClick={handleRequestAiReview}
            disabled={isLoadingReview || report.rawCompletedSets === 0}
            className="flex h-10 items-center gap-2 rounded-lg bg-pink-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isLoadingReview ? 'Анализируем...' : 'AI-разбор качества'}</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Индекс качества</span>
              <Activity className="h-4 w-4 text-pink-400" />
            </div>
            <p className="font-mono-num mt-2 text-3xl font-bold text-white" data-testid="quality-score-value">
              {report.qualityScore}
              <span className="text-sm font-normal text-zinc-500"> / 100</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Стимул: <span className="font-mono-num text-white">{report.effectiveStimulatingSets}</span> эфф. подх.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Нагрузка на организм</span>
              <Flame className="h-4 w-4 text-pink-400" />
            </div>
            <p className="font-mono-num mt-2 text-3xl font-bold text-white">
              {report.physiologicalLoad}
              <span className="text-sm font-normal text-zinc-500"> AU</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Ср. RPE <span className="font-mono-num text-white">{report.avgRpe}</span> · Сырой тоннаж{' '}
              <span className="font-mono-num text-zinc-300">{report.rawTonnageKg} кг</span>
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Время под нагрузкой (TUT)</span>
              <Timer className="h-4 w-4 text-white" />
            </div>
            <p className="font-mono-num mt-2 text-3xl font-bold text-white">
              {report.totalTutSec}
              <span className="text-sm font-normal text-zinc-500"> сек</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Динамика <span className="font-mono-num text-white">{report.dynamicTutSec}с</span> · Статика{' '}
              <span className="font-mono-num text-pink-300">{report.staticTutSec}с</span>
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Плотность сессии</span>
              <HeartPulse className="h-4 w-4 text-pink-500" />
            </div>
            <p className="font-mono-num mt-2 text-3xl font-bold text-white">
              {report.densityScore}
              <span className="text-sm font-normal text-zinc-500"> %</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Ср. отдых <span className="font-mono-num text-white">{report.avgRestSec}с</span> · Подходов{' '}
              <span className="font-mono-num text-white">{report.rawCompletedSets}</span>
            </p>
          </div>
        </div>

        {/* Intensity zone distribution bar */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span>Распределение подходов по зонам тяжести</span>
            <div className="flex flex-wrap items-center gap-3 font-mono-num">
              <span className="text-zinc-400">Разминка {report.zones.warmup}</span>
              <span className="text-zinc-200">Лёгкие {report.zones.easy}</span>
              <span className="text-white">Рабочие {report.zones.working}</span>
              <span className="text-pink-400">Тяжёлые {report.zones.hard}</span>
              <span className="text-rose-400">Предел {report.zones.limit}</span>
            </div>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-black">
            {totalZoneSets > 0 ? (
              <>
                <div style={{ width: `${pct(report.zones.warmup)}%` }} className="bg-zinc-700" />
                <div style={{ width: `${pct(report.zones.easy)}%` }} className="bg-zinc-400" />
                <div style={{ width: `${pct(report.zones.working)}%` }} className="bg-white" />
                <div style={{ width: `${pct(report.zones.hard)}%` }} className="bg-pink-500" />
                <div style={{ width: `${pct(report.zones.limit)}%` }} className="bg-rose-600" />
              </>
            ) : (
              <div className="w-full bg-zinc-800" />
            )}
          </div>
        </div>

        {aiError && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
            {aiError}
          </p>
        )}
        {aiReview && (
          <div className="rounded-xl border border-pink-500/35 bg-pink-950/20 p-4 text-sm leading-relaxed text-zinc-100">
            <p className="mb-1 text-xs font-semibold text-pink-400">Заключение AI-физиолога</p>
            <p>{aiReview}</p>
          </div>
        )}
      </section>

      {/* 2. CNS Overload, 14-day SVG Trend & Auto-Calibration */}
      <section
        aria-label="Перегрузка ЦНС и адаптация организма"
        className="flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-pink-400">
              <Brain className="h-3.5 w-3.5" />
              <span>Центральная нервная система и адаптация</span>
            </p>
            <h2 className="mt-1 text-xl font-semibold text-white">
              Баланс нагрузки: Зал + СПА/Бассейн + Сон
            </h2>
          </div>

          <span
            data-testid="cns-status-badge"
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${getCnsBadgeColor(
              cnsReport.status,
            )}`}
          >
            {cnsReport.statusLabelRu}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <span className="text-xs text-zinc-400">Загрузка ёмкости ЦНС</span>
            <p className="font-mono-num mt-2 text-3xl font-bold text-white" data-testid="cns-overload-pct">
              {cnsReport.cnsOverloadPct}%
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Острый стресс <span className="font-mono-num text-white">{cnsReport.totalAcuteLoadAu} AU</span>
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <span className="text-xs text-zinc-400">Готовность ЦНС</span>
            <p className="font-mono-num mt-2 text-3xl font-bold text-pink-400">
              {cnsReport.readinessScore}
              <span className="text-sm font-normal text-zinc-500"> / 100</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Адаптация <span className="font-mono-num text-white">{cnsReport.adaptationIndex}/100</span>
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <span className="text-xs text-zinc-400">Внешний стресс (СПА / Вода)</span>
            <p className="font-mono-num mt-2 text-2xl font-bold text-white">
              +{cnsReport.spaAndExtraStressAu}
              <span className="text-xs font-normal text-zinc-500"> AU</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Гипоксия <span className="font-mono-num text-pink-300">{cnsReport.hypoxicTotalAu}</span> · Контраст{' '}
              <span className="font-mono-num text-white">{cnsReport.thermalContrastAu}</span>
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-4">
            <span className="text-xs text-zinc-400">Буфер восстановления (Сон + СПА)</span>
            <p className="font-mono-num mt-2 text-2xl font-bold text-white">
              {cnsReport.totalRecoveryAu}
              <span className="text-xs font-normal text-zinc-500"> AU</span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Сон <span className="font-mono-num text-white">{cnsReport.sleepRecoveryAu}</span>
              {cnsReport.postWorkoutNapBonusAu > 0
                ? ` (+${cnsReport.postWorkoutNapBonusAu} дневной)`
                : ''}{' '}
              · Растяжка/СПА <span className="font-mono-num text-white">{cnsReport.activityRecoveryAu}</span>
            </p>
          </div>
        </div>

        {/* CNS capacity meter */}
        <div className="flex flex-col gap-2">
          <div className="h-3 w-full overflow-hidden rounded-full bg-black">
            <div
              className={`h-full transition-[width] duration-300 ${
                cnsReport.cnsOverloadPct >= 115
                  ? 'bg-rose-600'
                  : cnsReport.cnsOverloadPct >= 95
                    ? 'bg-pink-500'
                    : cnsReport.cnsOverloadPct >= 72
                      ? 'bg-pink-400'
                      : 'bg-white'
              }`}
              style={{ width: `${Math.min(100, cnsReport.cnsOverloadPct)}%` }}
            />
          </div>
          <p className="text-sm text-zinc-300">{cnsReport.recommendationRu}</p>
        </div>

        {/* 14-day CNS & Readiness Trend + Auto-Calibration */}
        <div className="grid gap-4 border-t border-zinc-800/80 pt-4 lg:grid-cols-12">
          <div className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-black/70 p-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-white">Тренд нагрузки ЦНС и готовности</span>
              <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-3 bg-pink-500" /> ЦНС %
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-3 bg-white" /> Готовность
                </span>
                <span>Порог 100%</span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-36 w-full overflow-visible"
              role="img"
              aria-label="График тренда ЦНС и готовности"
            >
              <line
                x1={padX}
                y1={thresholdY}
                x2={chartW - padX}
                y2={thresholdY}
                stroke="#f43f5e"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
              />
              {pts.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeOpacity={0.75}
                    points={readyPolyline}
                  />
                  <polyline
                    fill="none"
                    stroke="#ec4899"
                    strokeWidth="2.5"
                    points={cnsPolyline}
                  />
                </>
              )}
              {pts.map((p, i) => (
                <g key={`${p.dateLabel}-${i}`}>
                  <circle cx={mapX(i)} cy={mapY(p.cnsOverloadPct)} r="4" fill="#ec4899" />
                  <circle cx={mapX(i)} cy={mapY(p.readinessScore)} r="3" fill="#ffffff" />
                  <text
                    x={mapX(i)}
                    y={chartH - 1}
                    textAnchor="middle"
                    fill="#a1a1aa"
                    fontSize="10"
                    className="font-mono-num"
                  >
                    {p.dateLabel}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-black/70 p-4 lg:col-span-4">
            <div>
              <p className="text-xs font-semibold text-pink-400">Автокалибровка адаптации</p>
              <p className="mt-1 text-xs text-zinc-400">
                По вашим завершённым сессиям, СПА и гипоксике рекомендуемые уровни:
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono-num text-xs">
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-center">
                  <span className="block text-[10px] text-zinc-400">ЦНС</span>
                  <strong className="text-pink-400">{suggestedProfile.cnsAdaptationLevel}/10</strong>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-center">
                  <span className="block text-[10px] text-zinc-400">Термо</span>
                  <strong className="text-white">{suggestedProfile.thermalAdaptationLevel}/10</strong>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-center">
                  <span className="block text-[10px] text-zinc-400">Гипокс.</span>
                  <strong className="text-pink-300">{suggestedProfile.hypoxiaToleranceLevel}/10</strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApplyAutoAdaptation(suggestedProfile)}
              className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-pink-500/45 bg-pink-600/20 px-3 text-xs font-semibold text-pink-200 hover:bg-pink-600/30"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Применить автокалибровку</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. Local Workout History Log + Plan vs Fact Rest + JSON Backup */}
      <section
        aria-label="История тренировок и резервное копирование"
        className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-pink-400" />
            <h2 className="text-base sm:text-lg font-semibold text-white">
              История тренировок · План vs Факт отдыха
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onFinishWorkoutToHistory}
              disabled={report.rawCompletedSets === 0}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-pink-600 px-3.5 text-xs font-semibold text-white hover:bg-pink-500 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Завершить в историю</span>
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-black px-3 text-xs font-medium text-white hover:border-pink-500/50"
            >
              <Download className="h-3.5 w-3.5 text-pink-400" />
              <span>Экспорт JSON</span>
            </button>
            <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-black px-3 text-xs font-medium text-white hover:border-pink-500/50">
              <Upload className="h-3.5 w-3.5 text-zinc-300" />
              <span>Импорт JSON</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {history.map((entry) => {
            const d = new Date(entry.finishedAt);
            const dateStr = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
            return (
              <article
                key={entry.id}
                className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-black/70 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">{entry.title}</p>
                    <p className="font-mono-num text-zinc-400">
                      {dateStr} · Качество <strong className="text-pink-400">{entry.qualityScore}/100</strong> · Нагрузка{' '}
                      <strong className="text-white">{entry.physiologicalLoad} AU</strong> · ЦНС{' '}
                      <strong className="text-white">{entry.cnsOverloadPct}%</strong>
                    </p>
                  </div>
                  <div className="font-mono-num text-right text-zinc-300">
                    <span>{entry.completedSets} подх. · {entry.totalTonnageKg} кг</span>
                    {entry.totalStaticKgSec > 0 && (
                      <span className="ml-2 text-pink-300">· {entry.totalStaticKgSec} кг·с</span>
                    )}
                  </div>
                </div>

                {entry.exercisesSummary.length > 0 && (
                  <div className="grid gap-1.5 border-t border-zinc-800/70 pt-2 sm:grid-cols-2">
                    {entry.exercisesSummary.map((ex, i) => {
                      const deltaRest = ex.avgRestUsedSec - ex.plannedRestSec;
                      return (
                        <div
                          key={`${entry.id}-${ex.exerciseId}-${i}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950/90 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-200">{ex.exerciseNameRu}</p>
                            <p className="truncate text-[11px] text-zinc-500">{ex.amplitudeSummary}</p>
                          </div>
                          <div className="shrink-0 text-right font-mono-num">
                            <span className="block text-white">{ex.bestWorkingWeightKg} кг</span>
                            <span
                              className={`text-[11px] ${
                                Math.abs(deltaRest) > 15 ? 'text-pink-400' : 'text-zinc-400'
                              }`}
                            >
                              Отдых {ex.avgRestUsedSec}с / {ex.plannedRestSec}с
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
