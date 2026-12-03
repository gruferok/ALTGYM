import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Search } from 'lucide-react';
import { SEED_EXERCISES } from '../data/exercises';
import { MUSCLE_GROUPS } from '../data/muscles';
import {
  calculateAll1RM,
  calculatePlates,
  calculateWorkingWeightFrom1RM,
  ONE_RM_FORMULAS,
} from '../domain/calculators';
import type { EquipmentType, Exercise } from '../domain/types';

interface ExerciseDirectoryPanelProps {
  initialSection?: 'catalog' | 'calculators';
  addedExerciseIds: Set<string>;
  onAddExerciseToWorkout: (exerciseId: string) => void;
}

const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  BARBELL: 'Штанга',
  DUMBBELL: 'Гантели',
  MACHINE: 'Тренажёр',
  CABLE: 'Блок',
  KETTLEBELL: 'Гиря',
  BAND: 'Резина',
  BODYWEIGHT: 'Свой вес',
  SMITH: 'Смит',
  TRAP_BAR: 'Трэп-гриф',
  TRX: 'TRX',
  CARDIO: 'Кардио',
  OTHER: 'Другое',
};

export function ExerciseDirectoryPanel({
  initialSection = 'catalog',
  addedExerciseIds,
  onAddExerciseToWorkout,
}: ExerciseDirectoryPanelProps) {
  const section = initialSection;
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Calculator state
  const [rmWeight, setRmWeight] = useState(100);
  const [rmReps, setRmReps] = useState(5);
  const [plateTargetKg, setPlateTargetKg] = useState(112.5);
  const [barbellKg, setBarbellKg] = useState(20);

  const rootMuscles = useMemo(
    () => MUSCLE_GROUPS.filter((m) => m.parentId === null),
    [],
  );

  const muscleMap = useMemo(
    () => new Map(MUSCLE_GROUPS.map((m) => [m.id, m])),
    [],
  );

  const filteredExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SEED_EXERCISES.filter((ex) => {
      if (muscleFilter !== 'all') {
        const m = muscleMap.get(ex.primaryMuscleId);
        const rootId = m?.parentId ?? m?.id;
        if (rootId !== muscleFilter) return false;
      }
      if (!q) return true;
      return (
        ex.nameRu.toLowerCase().includes(q) ||
        ex.nameEn.toLowerCase().includes(q) ||
        ex.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [query, muscleFilter, muscleMap]);

  const all1Rm = useMemo(() => calculateAll1RM(rmWeight, rmReps), [rmWeight, rmReps]);
  const plateResult = useMemo(
    () => calculatePlates(plateTargetKg, barbellKg),
    [plateTargetKg, barbellKg],
  );

  const getMuscleLabel = (ex: Exercise) => {
    const m = muscleMap.get(ex.primaryMuscleId);
    return m?.nameRu ?? ex.primaryMuscleId;
  };

  return (
    <div className="flex flex-col gap-4">
      {section === 'catalog' ? (
        <div className="flex flex-col gap-4">
          {/* Search & Muscle Filter */}
          <div className="grid gap-3 sm:grid-cols-12">
            <label className="relative sm:col-span-8">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск упражнения (жим, присед, планка, тяга)..."
                aria-label="Поиск упражнения в каталоге"
                className="h-11 w-full rounded-xl border border-zinc-800 bg-[#141418] pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="sr-only">Фильтр по группе мышц</span>
              <select
                value={muscleFilter}
                onChange={(e) => setMuscleFilter(e.target.value)}
                aria-label="Фильтр по группе мышц"
                className="h-11 w-full rounded-xl border border-zinc-800 bg-[#141418] px-3 text-sm text-white focus:border-pink-500 focus:outline-none"
              >
                <option value="all">Все группы мышц</option>
                {rootMuscles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nameRu}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Exercise List */}
          <div className="grid gap-3 md:grid-cols-2">
            {filteredExercises.map((ex) => {
              const isAdded = addedExerciseIds.has(ex.id);
              const isExpanded = expandedId === ex.id;
              return (
                <article
                  key={ex.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-[#141418] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-pink-400">
                        {getMuscleLabel(ex)} · {EQUIPMENT_LABELS[ex.equipment]}
                      </p>
                      <h3 className="mt-0.5 text-sm font-semibold text-white">
                        {ex.nameRu}
                      </h3>
                      <p className="text-xs text-zinc-500">{ex.nameEn}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddExerciseToWorkout(ex.id)}
                      className={`flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isAdded
                          ? 'border border-pink-500/40 bg-pink-950/30 text-pink-200 hover:bg-pink-950/50'
                          : 'bg-pink-600 text-white hover:bg-pink-500'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>В дне (+1)</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>В тренировку</span>
                        </>
                      )}
                    </button>
                  </div>

                  {ex.instructionsRu.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId((curr) => (curr === ex.id ? null : ex.id))
                        }
                        className="text-xs font-medium text-zinc-400 hover:text-pink-400"
                      >
                        {isExpanded ? 'Скрыть технику' : 'Техника выполнения'}
                      </button>
                      {isExpanded && (
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-zinc-300">
                          {ex.instructionsRu.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* 1RM Calculator */}
          <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            <div>
              <h3 className="text-base font-semibold text-white">
                Калькулятор 1ПМ (7 формул)
              </h3>
              <p className="text-xs text-zinc-400">
                Расчёт разового максимума и рабочих процентов под целевое число повторений
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Рабочий вес (кг)</span>
                <input
                  type="number"
                  min={1}
                  step={2.5}
                  value={rmWeight}
                  onChange={(e) => setRmWeight(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-num h-10 rounded-xl border border-zinc-800 bg-black px-3 text-sm text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Повторения</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={rmReps}
                  onChange={(e) =>
                    setRmReps(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                  }
                  className="font-mono-num h-10 rounded-xl border border-zinc-800 bg-black px-3 text-sm text-white"
                />
              </label>
            </div>

            <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800 bg-black/70 px-3.5 text-sm">
              {ONE_RM_FORMULAS.map((f) => (
                <div key={f.id} className="flex items-center justify-between py-2">
                  <span className="text-zinc-300">{f.nameRu}</span>
                  <span className="font-mono-num font-semibold text-pink-400">
                    {all1Rm[f.id]} кг
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              {[5, 8, 10, 12].map((reps) => {
                const w = calculateWorkingWeightFrom1RM(all1Rm.epley, reps, 2.5);
                return (
                  <div
                    key={reps}
                    className="rounded-xl border border-zinc-800 bg-black/70 p-2"
                  >
                    <span className="block text-zinc-400">{reps} повт.</span>
                    <strong className="font-mono-num text-white">{w.roundedKg} кг</strong>
                    <span className="block font-mono-num text-[10px] text-pink-400">
                      {w.pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Barbell Plate Calculator */}
          <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            <div>
              <h3 className="text-base font-semibold text-white">
                Калькулятор блинов на штангу
              </h3>
              <p className="text-xs text-zinc-400">
                Подбор блинов на каждую сторону грифа по стандартному зальному ряду
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Целевой вес (кг)</span>
                <input
                  type="number"
                  min={20}
                  step={2.5}
                  value={plateTargetKg}
                  onChange={(e) =>
                    setPlateTargetKg(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="font-mono-num h-10 rounded-xl border border-zinc-800 bg-black px-3 text-sm text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Вес грифа (кг)</span>
                <select
                  value={barbellKg}
                  onChange={(e) => setBarbellKg(Number(e.target.value))}
                  className="font-mono-num h-10 rounded-xl border border-zinc-800 bg-black px-3 text-sm text-white"
                >
                  <option value={20}>20 кг (Олимп.)</option>
                  <option value={15}>15 кг (Женск.)</option>
                  <option value={10}>10 кг (EZ-гриф)</option>
                </select>
              </label>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black/80 p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Собранный вес</span>
                <strong className="font-mono-num text-lg text-white">
                  {plateResult.achievedWeightKg} кг
                </strong>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-400">На сторону:</span>
                {plateResult.platesPerSide.length > 0 ? (
                  plateResult.platesPerSide.map((p, i) => (
                    <span
                      key={`${p}-${i}`}
                      className="font-mono-num rounded-lg border border-pink-500/40 bg-pink-950/35 px-2.5 py-1 text-xs font-semibold text-pink-200"
                    >
                      {p} кг
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-zinc-500">Только пустой гриф</span>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
