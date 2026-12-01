import { Play, Plus, Trash2 } from 'lucide-react';
import {
  AMPLITUDE_LABELS,
  LATERALITY_LABELS,
  type TimerChainStep,
} from '../domain/timerChain';
import type {
  ExecutionAmplitude,
  ExecutionTarget,
  Exercise,
  LateralityMode,
  ProgramExercise,
} from '../domain/types';
import { formatSeconds } from './TimerChainRunner';

interface ProgramChainBuilderProps {
  exercisesCatalog: Exercise[];
  programItems: Array<{ programExercise: ProgramExercise; exercise: Exercise }>;
  generatedChain: TimerChainStep[];
  onUpdateItem: (id: string, patch: Partial<ProgramExercise>) => void;
  onAddExercise: (exerciseId: string) => void;
  onRemoveItem: (id: string) => void;
  onStartSession: () => void;
}

export function ProgramChainBuilder({
  exercisesCatalog,
  programItems,
  generatedChain,
  onUpdateItem,
  onAddExercise,
  onRemoveItem,
  onStartSession,
}: ProgramChainBuilderProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left 7 columns: Program Exercise & Execution Variations Configurator */}
      <section className="flex min-w-0 flex-col gap-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Конструктор дня и вариативности подходов
            </h2>
            <p className="text-sm text-zinc-400">
              Настройте формат (повторы/время), латеральность, амплитуду, паузы и суперсеты
            </p>
          </div>
          <button
            type="button"
            onClick={onStartSession}
            className="flex h-11 items-center gap-2 rounded-lg bg-pink-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-pink-500 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4" />
            <span>Запустить в сессию</span>
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {programItems.map(({ programExercise: pe, exercise }, idx) => {
            const execTarget: ExecutionTarget = pe.executionTarget ?? 'REPS';
            const lat: LateralityMode = pe.laterality ?? 'BILATERAL';
            const amp: ExecutionAmplitude = pe.amplitude ?? 'FULL';
            const intraSideSec = pe.timerChain?.intraSideRestSec ?? 15;

            return (
              <article
                key={pe.id}
                className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-400">
                      <span className="font-mono-num text-zinc-300">#{idx + 1}</span>
                      {pe.supersetGroup != null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-pink-400">
                            Суперсет {pe.label ?? `G${pe.supersetGroup}`}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{exercise.equipment}</span>
                    </div>
                    <h3 className="mt-0.5 text-base font-medium text-white">
                      {exercise.nameRu}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(pe.id)}
                    aria-label={`Удалить ${exercise.nameRu} из дня`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 hover:border-red-500/40 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Формат подхода</span>
                    <select
                      value={execTarget}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          executionTarget: e.target.value as ExecutionTarget,
                          targetTimeSec: e.target.value === 'TIME' ? pe.targetTimeSec ?? 45 : null,
                        })
                      }
                      className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="REPS">Повторы</option>
                      <option value="TIME">На время (сек)</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Латеральность</span>
                    <select
                      value={lat}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          laterality: e.target.value as LateralityMode,
                        })
                      }
                      className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      {(Object.keys(LATERALITY_LABELS) as LateralityMode[]).map((k) => (
                        <option key={k} value={k}>
                          {LATERALITY_LABELS[k].short}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Амплитуда</span>
                    <select
                      value={amp}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          amplitude: e.target.value as ExecutionAmplitude,
                        })
                      }
                      className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      {(Object.keys(AMPLITUDE_LABELS) as ExecutionAmplitude[]).map((k) => (
                        <option key={k} value={k}>
                          {AMPLITUDE_LABELS[k].short}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Пауза в конечной точке</span>
                    <select
                      value={pe.endPauseSec ?? 0}
                      onChange={(e) =>
                        onUpdateItem(pe.id, { endPauseSec: Number(e.target.value) })
                      }
                      className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      <option value={0}>Без паузы</option>
                      <option value={1}>1 сек</option>
                      <option value={2}>2 сек</option>
                      <option value={3}>3 сек</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 border-t border-zinc-800/80 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Подходов</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={pe.targetSets}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          targetSets: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="font-mono-num h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
                    />
                  </label>

                  {execTarget === 'TIME' ? (
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Время работы (сек)</span>
                      <input
                        type="number"
                        min={5}
                        step={5}
                        value={pe.targetTimeSec ?? 45}
                        onChange={(e) =>
                          onUpdateItem(pe.id, {
                            targetTimeSec: Math.max(5, Number(e.target.value) || 5),
                          })
                        }
                        className="font-mono-num h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
                      />
                    </label>
                  ) : (
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Цель повторов</span>
                      <input
                        type="number"
                        min={1}
                        value={pe.targetRepsMin ?? 10}
                        onChange={(e) =>
                          onUpdateItem(pe.id, {
                            targetRepsMin: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="font-mono-num h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Отдых после (сек)</span>
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={pe.restSec}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          restSec: Math.max(0, Number(e.target.value) || 0),
                          timerChain: {
                            ...(pe.timerChain ?? {
                              autoAdvance: true,
                              autoStartRest: true,
                              restAfterSetSec: pe.restSec,
                            }),
                            restAfterSetSec: Math.max(0, Number(e.target.value) || 0),
                          },
                        })
                      }
                      className="font-mono-num h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Суперсет-блок</span>
                    <select
                      value={pe.supersetGroup ?? ''}
                      onChange={(e) =>
                        onUpdateItem(pe.id, {
                          supersetGroup: e.target.value === '' ? null : Number(e.target.value),
                          label: e.target.value === '' ? null : `A${idx + 1}`,
                        })
                      }
                      className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="">Обычное</option>
                      <option value="1">Суперсет A</option>
                      <option value="2">Суперсет B</option>
                    </select>
                  </label>

                  {lat === 'UNILATERAL_SEQ' && (
                    <label className="flex flex-col gap-1 text-xs text-pink-300 sm:col-span-2 lg:col-span-4">
                      <span>Пауза между сторонами Л → П (сек)</span>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={intraSideSec}
                        onChange={(e) =>
                          onUpdateItem(pe.id, {
                            timerChain: {
                              ...(pe.timerChain ?? {
                                restAfterSetSec: pe.restSec,
                                autoAdvance: true,
                                autoStartRest: true,
                              }),
                              intraSideRestSec: Math.max(0, Number(e.target.value) || 0),
                            },
                          })
                        }
                        className="font-mono-num h-10 max-w-xs rounded-lg border border-pink-500/45 bg-black px-3 text-sm text-white"
                      />
                    </label>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Add exercise row */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-zinc-800 p-3">
          <Plus className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          <label className="flex-1 text-sm">
            <span className="sr-only">Добавить упражнение в день</span>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  onAddExercise(e.target.value);
                  e.target.value = '';
                }
              }}
              className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-200"
            >
              <option value="" disabled>
                + Добавить упражнение в программу…
              </option>
              {exercisesCatalog.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.nameRu} ({ex.equipment})
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Right 5 columns: Auto-generated Timer Chain Preview */}
      <aside className="flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 sm:p-5 lg:col-span-5">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Авто-цепочка таймеров ({generatedChain.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Выстраивается автоматически под форматы, паузы Л→П и суперсеты
            </p>
          </div>
          <span className="font-mono-num text-xs text-zinc-300">
            Σ {formatSeconds(generatedChain.reduce((s, st) => s + st.plannedSec, 0))}
          </span>
        </div>

        <ol className="flex max-h-[540px] flex-col gap-2 overflow-y-auto pr-1">
          {generatedChain.map((step, i) => (
            <li
              key={step.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-zinc-200">
                  {i + 1}. {step.label}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {LATERALITY_LABELS[step.laterality].short} ·{' '}
                  {AMPLITUDE_LABELS[step.amplitude].short}
                  {step.endPauseSec > 0 ? ` · пауза ${step.endPauseSec}с` : ''}
                </div>
              </div>
              <span className="font-mono-num shrink-0 font-semibold text-pink-400">
                {formatSeconds(step.plannedSec)}
              </span>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
