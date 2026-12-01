import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Minus,
  Plus,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SmartAutofillSuggestion } from '../domain/progression';
import {
  AMPLITUDE_LABELS,
  LATERALITY_LABELS,
} from '../domain/timerChain';
import type {
  ExecutionAmplitude,
  ExecutionTarget,
  LateralityMode,
  MicroPhaseKind,
  SetMicroPhase,
  SetTag,
  WorkoutSet,
} from '../domain/types';

interface SetExecutionRowProps {
  setItem: WorkoutSet;
  index: number;
  isActiveSet?: boolean;
  weightStepKg: number;
  autofillSuggestion?: SmartAutofillSuggestion | null;
  onApplyAutofill?: () => void;
  onUpdate: (patch: Partial<WorkoutSet>) => void;
  onConfirm: () => void;
  onDuplicate: () => void;
}

const SET_TAGS: { id: SetTag; title: string }[] = [
  { id: 'W', title: 'Разминка' },
  { id: 'F', title: 'Подводящий' },
  { id: 'N', title: 'Рабочий' },
  { id: 'D', title: 'Дроп-сет' },
  { id: 'X', title: 'Отказной' },
  { id: 'RP', title: 'Отдых-пауза' },
  { id: 'P', title: 'Частичные' },
  { id: 'C', title: 'Читинг' },
];

const AMPLITUDES: ExecutionAmplitude[] = [
  'FULL',
  'HALF',
  'PARTIAL_BOTTOM',
  'PARTIAL_TOP',
  'MAX_STRETCH',
  'LOCKOUT',
];

const LATERALITIES: LateralityMode[] = [
  'BILATERAL',
  'ALTERNATING',
  'SINGLE_LEFT',
  'SINGLE_RIGHT',
  'UNILATERAL_SEQ',
];

const MICRO_PHASE_LABELS: Record<MicroPhaseKind, string> = {
  DROP: 'Дроп-вес',
  REST_PAUSE: 'Отдых-пауза',
  PARTIAL: 'Частичные',
  HOLD: 'Статика',
};

const PAUSE_OPTIONS = [0, 1, 2, 3];
const RPE_OPTIONS = [6.5, 7.5, 8, 8.5, 9, 9.5, 10];

export function SetExecutionRow({
  setItem,
  index,
  isActiveSet = false,
  weightStepKg,
  autofillSuggestion,
  onApplyAutofill,
  onUpdate,
  onConfirm,
  onDuplicate,
}: SetExecutionRowProps) {
  const [showVariations, setShowVariations] = useState<boolean>(isActiveSet);

  const execTarget: ExecutionTarget = setItem.executionTarget ?? 'REPS';
  const lat: LateralityMode = setItem.laterality ?? 'BILATERAL';
  const amp: ExecutionAmplitude = setItem.amplitude ?? 'FULL';
  const endPause = setItem.endPauseSec ?? 0;
  const microPhases = setItem.microPhases ?? [];

  const isSplitSides = lat === 'UNILATERAL_SEQ' || lat === 'ALTERNATING';
  const displayWeight =
    setItem.mode === 'PAIRED_UNILATERAL_REPS'
      ? setItem.perSideKg ?? setItem.weightKg ?? 0
      : setItem.weightKg ?? 0;

  const adjustWeight = (delta: number) => {
    const next = Math.max(0, Math.round((displayWeight + delta) * 100) / 100);
    if (setItem.mode === 'PAIRED_UNILATERAL_REPS') {
      onUpdate({ perSideKg: next, weightKg: next });
    } else {
      onUpdate({ weightKg: next });
    }
  };

  const addMicroPhase = (kind: MicroPhaseKind) => {
    const baseW = setItem.workingWeightKg || displayWeight || 20;
    const defaultWeight =
      kind === 'DROP'
        ? Math.max(0, Math.round((baseW * 0.75) / Math.max(1, weightStepKg)) * Math.max(1, weightStepKg))
        : baseW;
    const nextPhase: SetMicroPhase = {
      id: `mp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      kind,
      weightKg: defaultWeight,
      reps: kind === 'HOLD' ? null : kind === 'REST_PAUSE' ? 3 : 6,
      timeSec: kind === 'HOLD' ? 15 : null,
      pauseBeforeSec: kind === 'REST_PAUSE' ? 15 : 0,
      amplitude: kind === 'PARTIAL' ? 'PARTIAL_BOTTOM' : 'FULL',
    };
    onUpdate({ microPhases: [...microPhases, nextPhase] });
  };

  const updateMicroPhase = (phaseId: string, patch: Partial<SetMicroPhase>) => {
    onUpdate({
      microPhases: microPhases.map((mp) => (mp.id === phaseId ? { ...mp, ...patch } : mp)),
    });
  };

  const removeMicroPhase = (phaseId: string) => {
    const remaining = microPhases.filter((mp) => mp.id !== phaseId);
    onUpdate({ microPhases: remaining.length > 0 ? remaining : null });
  };

  return (
    <div
      data-testid={`set-row-${index + 1}`}
      className={`flex flex-col gap-3 rounded-2xl border p-3.5 sm:p-4 transition-colors ${
        setItem.isDone
          ? 'border-pink-500/40 bg-pink-950/20'
          : isActiveSet
            ? 'border-pink-500/55 bg-zinc-950 shadow-[0_0_0_1px_rgba(236,72,153,0.18)]'
            : 'border-zinc-800 bg-zinc-950/80'
      }`}
    >
      {/* Header strip: Set number, Reps/Time mode, Duplicate */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${
              setItem.isDone
                ? 'border-pink-500/50 bg-pink-600/20 text-pink-300'
                : isActiveSet
                  ? 'border-pink-500 bg-pink-600 text-white'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-200'
            }`}
          >
            {index + 1}
          </span>

          {/* Execution target switcher: Повторы vs Время */}
          <div className="flex items-center rounded-xl border border-zinc-800 bg-black p-0.5">
            <button
              type="button"
              onClick={() => onUpdate({ executionTarget: 'REPS' })}
              className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                execTarget === 'REPS'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Повторы</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate({ executionTarget: 'TIME', timeSec: setItem.timeSec ?? 40 })
              }
              className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                execTarget === 'TIME'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Время</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onDuplicate}
          aria-label={`Дублировать подход ${index + 1}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-black text-zinc-400 hover:text-white"
        >
          <Copy className="h-4 w-4" />
        </button>
      </div>

      {/* Smart progression banner on active uncompleted set */}
      {isActiveSet && !setItem.isDone && autofillSuggestion && onApplyAutofill && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-500/30 bg-pink-950/15 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1 text-zinc-200">
            <span className="font-semibold text-pink-300">Умный план: </span>
            <span className="font-mono-num text-white">
              {autofillSuggestion.suggestedWeightKg ?? displayWeight} кг ·{' '}
              {execTarget === 'TIME'
                ? `${autofillSuggestion.suggestedTimeSec ?? 45}с`
                : `${autofillSuggestion.suggestedReps ?? 10} повт.`}{' '}
              · RPE {autofillSuggestion.suggestedRpe}
            </span>
            <p className="mt-0.5 text-[11px] text-zinc-400">{autofillSuggestion.reasonRu}</p>
          </div>
          <button
            type="button"
            onClick={onApplyAutofill}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-pink-600/90 px-3 text-xs font-semibold text-white hover:bg-pink-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Применить</span>
          </button>
        </div>
      )}

      {/* Primary Inputs + Confirm CTA */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
        {/* Weight stepper */}
        <div className="flex min-w-0 items-center justify-between rounded-xl border border-zinc-800 bg-black p-1">
          <button
            type="button"
            onClick={() => adjustWeight(-weightStepKg)}
            aria-label={`Уменьшить вес подхода ${index + 1}`}
            className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <label className="flex min-w-0 items-baseline justify-center gap-0.5 px-0.5">
            <span className="sr-only">Вес в килограммах</span>
            <input
              type="number"
              step={weightStepKg}
              min={0}
              value={displayWeight}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value) || 0);
                if (setItem.mode === 'PAIRED_UNILATERAL_REPS') {
                  onUpdate({ perSideKg: val, weightKg: val });
                } else {
                  onUpdate({ weightKg: val });
                }
              }}
              className="font-mono-num w-10 sm:w-12 bg-transparent text-center text-sm sm:text-base font-bold text-white focus:outline-none"
            />
            <span className="text-[11px] sm:text-xs text-zinc-400">кг</span>
          </label>
          <button
            type="button"
            onClick={() => adjustWeight(weightStepKg)}
            aria-label={`Увеличить вес подхода ${index + 1}`}
            className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Reps OR Time input */}
        {execTarget === 'TIME' ? (
          <div className="flex min-w-0 items-center justify-between rounded-xl border border-zinc-800 bg-black p-1">
            <button
              type="button"
              onClick={() =>
                onUpdate({ timeSec: Math.max(5, (setItem.timeSec ?? 40) - 5) })
              }
              aria-label={`Уменьшить время подхода ${index + 1}`}
              className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <label className="flex min-w-0 items-baseline justify-center gap-0.5 px-0.5">
              <span className="sr-only">Время подхода в секундах</span>
              <input
                type="number"
                min={1}
                value={setItem.timeSec ?? 40}
                onChange={(e) =>
                  onUpdate({ timeSec: Math.max(1, Number(e.target.value) || 1) })
                }
                className="font-mono-num w-10 sm:w-11 bg-transparent text-center text-sm sm:text-base font-bold text-white focus:outline-none"
              />
              <span className="text-[11px] sm:text-xs text-zinc-400">сек</span>
            </label>
            <button
              type="button"
              onClick={() => onUpdate({ timeSec: (setItem.timeSec ?? 40) + 5 })}
              aria-label={`Увеличить время подхода ${index + 1}`}
              className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ) : isSplitSides ? (
          <div className="flex h-[54px] min-w-0 items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-black px-1.5">
            <label className="flex items-center gap-1 text-[11px] sm:text-xs text-zinc-400">
              <span>Л</span>
              <input
                type="number"
                min={0}
                value={setItem.repsLeft ?? setItem.reps ?? 10}
                onChange={(e) =>
                  onUpdate({ repsLeft: Math.max(0, Number(e.target.value) || 0) })
                }
                className="font-mono-num h-9 w-9 sm:w-10 rounded-lg bg-zinc-900 text-center text-sm font-bold text-white focus:outline-none"
              />
            </label>
            <span className="text-zinc-600">/</span>
            <label className="flex items-center gap-1 text-[11px] sm:text-xs text-zinc-400">
              <span>П</span>
              <input
                type="number"
                min={0}
                value={setItem.repsRight ?? setItem.reps ?? 10}
                onChange={(e) =>
                  onUpdate({ repsRight: Math.max(0, Number(e.target.value) || 0) })
                }
                className="font-mono-num h-9 w-9 sm:w-10 rounded-lg bg-zinc-900 text-center text-sm font-bold text-white focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <div className="flex min-w-0 items-center justify-between rounded-xl border border-zinc-800 bg-black p-1">
            <button
              type="button"
              onClick={() =>
                onUpdate({ reps: Math.max(1, (setItem.reps ?? 10) - 1) })
              }
              aria-label={`Уменьшить повторы подхода ${index + 1}`}
              className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <label className="flex min-w-0 items-baseline justify-center gap-0.5 px-0.5">
              <span className="sr-only">Повторы</span>
              <input
                type="number"
                min={1}
                value={setItem.reps ?? 10}
                onChange={(e) =>
                  onUpdate({ reps: Math.max(1, Number(e.target.value) || 1) })
                }
                className="font-mono-num w-9 sm:w-10 bg-transparent text-center text-sm sm:text-base font-bold text-white focus:outline-none"
              />
              <span className="text-[11px] sm:text-xs text-zinc-400">повт</span>
            </label>
            <button
              type="button"
              onClick={() => onUpdate({ reps: (setItem.reps ?? 10) + 1 })}
              aria-label={`Увеличить повторы подхода ${index + 1}`}
              className="flex h-11 w-9 sm:w-10 shrink-0 items-center justify-center rounded-lg text-zinc-300 active:scale-95 hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onConfirm}
          className={`col-span-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-all active:scale-[0.98] sm:col-span-1 sm:h-[54px] sm:w-auto sm:flex-1 sm:min-w-[130px] whitespace-nowrap shrink-0 ${
            setItem.isDone
              ? 'border border-pink-500/45 bg-pink-500/15 text-pink-300'
              : 'bg-pink-600 text-white hover:bg-pink-500'
          }`}
        >
          <Check className="h-4 w-4" />
          <span>{setItem.isDone ? 'Выполнено' : 'Записать'}</span>
        </button>
      </div>

      {/* Compact Variation & Metrics Summary Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2.5 text-xs">
        <button
          type="button"
          aria-expanded={showVariations}
          onClick={() => setShowVariations((v) => !v)}
          className="flex min-w-0 max-w-full flex-1 sm:flex-initial min-h-[36px] items-center gap-1.5 rounded-lg bg-zinc-900/90 px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-pink-400" />
          <span className="truncate">
            {LATERALITY_LABELS[lat].short} · {AMPLITUDE_LABELS[amp].short}
            {endPause > 0 ? ` · пауза ${endPause}с` : ''}
            {microPhases.length > 0 ? ` · +${microPhases.length} фаз` : ''} · {setItem.tag}
            {setItem.rpe ? ` · RPE ${setItem.rpe}` : ''}
          </span>
          {showVariations ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2 font-mono-num text-zinc-400">
          <span>
            <strong className="text-white">{setItem.workingWeightKg} кг</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-white">
              {setItem.tonnageKg}{' '}
              {execTarget === 'TIME' || setItem.mode === 'TIME' ? 'кг·с' : 'кг'}
            </strong>
          </span>
          {setItem.restSecUsed != null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-pink-400">
                Отдых {setItem.restSecUsed}с
                {setItem.intraRestSec ? ` (+${setItem.intraRestSec}с)` : ''}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Variations: Laterality + Amplitude + End Pause + Tag + RPE + Micro-Phases */}
      {showVariations && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/80 bg-black/70 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-zinc-400">Выполнение:</span>
            {LATERALITIES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdate({ laterality: mode })}
                title={LATERALITY_LABELS[mode].full}
                className={`h-9 rounded-lg px-2.5 font-medium transition-colors whitespace-nowrap ${
                  lat === mode
                    ? 'bg-pink-600 text-white'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {LATERALITY_LABELS[mode].short}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-zinc-400">Амплитуда:</span>
            {AMPLITUDES.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onUpdate({ amplitude: a })}
                title={AMPLITUDE_LABELS[a].full}
                className={`h-9 rounded-lg px-2.5 font-medium transition-colors whitespace-nowrap ${
                  amp === a
                    ? 'bg-pink-600 text-white'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {AMPLITUDE_LABELS[a].short}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400">Пауза:</span>
              {PAUSE_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onUpdate({ endPauseSec: sec })}
                  className={`font-mono-num h-9 rounded-lg px-2.5 font-medium transition-colors whitespace-nowrap ${
                    endPause === sec
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {sec === 0 ? 'Нет' : `${sec}с`}
                </button>
              ))}
            </div>
          </div>

          {/* Micro-phases inside the single set (Drop / Rest-Pause / Partials / Hold) */}
          <div className="flex flex-col gap-2 border-t border-zinc-800/70 pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-zinc-400">Микро-фазы внутри подхода:</span>
              <div className="flex flex-wrap gap-1">
                {(['DROP', 'REST_PAUSE', 'PARTIAL', 'HOLD'] as MicroPhaseKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addMicroPhase(kind)}
                    className="h-8 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-[11px] font-medium text-pink-300 hover:border-pink-500/50 hover:text-white whitespace-nowrap"
                  >
                    + {MICRO_PHASE_LABELS[kind]}
                  </button>
                ))}
              </div>
            </div>

            {microPhases.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {microPhases.map((mp, mpIdx) => (
                  <div
                    key={mp.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5"
                  >
                    <span className="font-medium text-pink-300">
                      {mpIdx + 1}. {MICRO_PHASE_LABELS[mp.kind]}
                    </span>
                    <div className="flex items-center gap-2 font-mono-num">
                      <label className="flex items-center gap-1 text-zinc-400">
                        <input
                          type="number"
                          min={0}
                          step={weightStepKg}
                          value={mp.weightKg}
                          onChange={(e) =>
                            updateMicroPhase(mp.id, {
                              weightKg: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="h-7 w-14 rounded border border-zinc-800 bg-black px-1.5 text-center text-white"
                        />
                        <span>кг</span>
                      </label>
                      {mp.kind === 'HOLD' ? (
                        <label className="flex items-center gap-1 text-zinc-400">
                          <input
                            type="number"
                            min={1}
                            value={mp.timeSec ?? 15}
                            onChange={(e) =>
                              updateMicroPhase(mp.id, {
                                timeSec: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="h-7 w-12 rounded border border-zinc-800 bg-black px-1.5 text-center text-white"
                          />
                          <span>сек</span>
                        </label>
                      ) : (
                        <label className="flex items-center gap-1 text-zinc-400">
                          <input
                            type="number"
                            min={1}
                            value={mp.reps ?? 5}
                            onChange={(e) =>
                              updateMicroPhase(mp.id, {
                                reps: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="h-7 w-12 rounded border border-zinc-800 bg-black px-1.5 text-center text-white"
                          />
                          <span>повт</span>
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => removeMicroPhase(mp.id)}
                        aria-label={`Удалить микро-фазу ${MICRO_PHASE_LABELS[mp.kind]}`}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {SET_TAGS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.title}
                  onClick={() => onUpdate({ tag: t.id })}
                  className={`h-8 min-w-[30px] rounded-md px-2 font-mono-num font-medium transition-colors ${
                    setItem.tag === t.id
                      ? 'bg-pink-500/20 text-pink-300 ring-1 ring-pink-500/45'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.id}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-zinc-400">RPE:</span>
              {RPE_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdate({ rpe: r })}
                  className={`h-8 rounded-md px-2 font-mono-num font-medium transition-colors ${
                    setItem.rpe === r
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
