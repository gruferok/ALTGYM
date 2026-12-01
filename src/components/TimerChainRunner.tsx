import { Play, Pause, SkipForward, RotateCcw } from 'lucide-react';
import type { RestAdjustmentKind } from '../domain/types';
import type { LiveRestSessionState, TimerChainStep } from '../domain/timerChain';

interface TimerChainRunnerProps {
  steps: TimerChainStep[];
  activeStepIndex: number;
  timerState: LiveRestSessionState;
  isRunning: boolean;
  onToggleRun: () => void;
  onSkipStep: () => void;
  onResetStep: () => void;
  onSelectStep: (index: number) => void;
  onAdjustRest: (deltaSec: number, kind: RestAdjustmentKind) => void;
}

export function formatSeconds(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getPhaseLabel(phase: TimerChainStep['phase']): string {
  switch (phase) {
    case 'WORK_TIMED':
      return 'Работа по времени';
    case 'INTRA_SIDE_REST':
      return 'Пауза между сторонами (Л → П)';
    case 'INTRA_SET_PAUSE':
      return 'Мини-пауза внутри подхода';
    case 'SUPERSET_TRANSITION':
      return 'Переход к следующему упражнению';
    case 'ROUND_REST':
      return 'Отдых после раунда';
    case 'SET_REST':
    default:
      return 'Отдых после подхода';
  }
}

export function TimerChainRunner({
  steps,
  activeStepIndex,
  timerState,
  isRunning,
  onToggleRun,
  onSkipStep,
  onResetStep,
  onSelectStep,
  onAdjustRest,
}: TimerChainRunnerProps) {
  const currentStep = steps[activeStepIndex] ?? null;
  const upcoming = steps.slice(activeStepIndex + 1, activeStepIndex + 5);

  const netDelta = timerState.adjustments.reduce((sum, a) => sum + a.deltaSec, 0);
  const progressPct =
    timerState.plannedSec > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((timerState.plannedSec + netDelta - timerState.remainingSec) /
              Math.max(1, timerState.plannedSec + netDelta)) *
              100,
          ),
        )
      : 0;

  return (
    <section
      aria-label="Цепочка таймеров и коррекция отдыха"
      className="flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-pink-400">
            {currentStep ? getPhaseLabel(currentStep.phase) : 'Цепочка завершена'}
          </span>
          <h2 className="text-base font-semibold text-white">
            {currentStep ? currentStep.label : 'Все шаги цепочки выполнены'}
          </h2>
          {currentStep && (
            <p className="text-xs text-zinc-400">
              Шаг {activeStepIndex + 1} из {steps.length} · План{' '}
              <span className="font-mono-num text-zinc-200">
                {formatSeconds(timerState.plannedSec)}
              </span>
              {netDelta !== 0 && (
                <>
                  {' '}
                  · Поправка{' '}
                  <span className="font-mono-num text-pink-400">
                    {netDelta > 0 ? `+${netDelta}` : netDelta}с
                  </span>
                </>
              )}
              {timerState.intraRestSec > 0 && (
                <>
                  {' '}
                  · Внутри подхода{' '}
                  <span className="font-mono-num text-white">
                    +{timerState.intraRestSec}с
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div
            data-testid="timer-display"
            className="font-mono-num text-4xl font-semibold tracking-tight text-white"
          >
            {formatSeconds(timerState.remainingSec)}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleRun}
              aria-label={isRunning ? 'Пауза таймера' : 'Запустить таймер'}
              className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-pink-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-pink-500 whitespace-nowrap shrink-0"
            >
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isRunning ? 'Пауза' : 'Старт'}</span>
            </button>
            <button
              type="button"
              onClick={onSkipStep}
              aria-label="Следующий шаг таймера"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/80 text-zinc-200 transition-colors hover:bg-zinc-700"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onResetStep}
              aria-label="Сбросить текущий шаг"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/80 text-zinc-400 transition-colors hover:text-zinc-100"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
        <div
          className="h-full bg-pink-500 transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>Быстрая поправка на лету (автоматически запишется в факт подхода):</span>
          <span className="font-mono-num text-zinc-300">
            Факт: {timerState.elapsedSec}с
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAdjustRest(-15, 'SHORTEN_15')}
            className="h-11 rounded-lg border border-zinc-700 bg-zinc-800/70 px-3.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-700 whitespace-nowrap"
          >
            −15с
          </button>
          <button
            type="button"
            onClick={() => onAdjustRest(15, 'EXTEND_15')}
            className="h-11 rounded-lg border border-zinc-700 bg-zinc-800/70 px-3.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-700 whitespace-nowrap"
          >
            +15с
          </button>
          <button
            type="button"
            onClick={() => onAdjustRest(30, 'EXTEND_30')}
            className="h-11 rounded-lg border border-zinc-700 bg-zinc-800/70 px-3.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-700 whitespace-nowrap"
          >
            +30с
          </button>
          <button
            type="button"
            onClick={() => onAdjustRest(15, 'INTRA_PAUSE_15')}
            className="h-11 rounded-lg border border-pink-500/45 bg-pink-500/15 px-3.5 text-sm font-medium text-pink-300 transition-colors hover:bg-pink-500/25 whitespace-nowrap"
          >
            Пауза в подходе +15с
          </button>
          <button
            type="button"
            onClick={() => onAdjustRest(30, 'INTRA_PAUSE_30')}
            className="h-11 rounded-lg border border-pink-500/45 bg-pink-500/15 px-3.5 text-sm font-medium text-pink-300 transition-colors hover:bg-pink-500/25 whitespace-nowrap"
          >
            Пауза в подходе +30с
          </button>
        </div>
      </div>

      {upcoming.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-zinc-800/80 pt-3">
          <span className="text-xs font-medium text-zinc-400">Далее по цепочке</span>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {upcoming.map((step, offset) => {
              const targetIdx = activeStepIndex + 1 + offset;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onSelectStep(targetIdx)}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-left text-xs transition-colors hover:border-zinc-700"
                >
                  <span className="truncate text-zinc-300">{step.label}</span>
                  <span className="font-mono-num shrink-0 text-zinc-400">
                    {formatSeconds(step.plannedSec)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
