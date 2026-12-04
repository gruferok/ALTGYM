import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { EquipmentType, Exercise, MuscleGroup } from '../domain/types';
import { MuscleThumbBadge } from './MuscleThumbBadge';

interface ExercisePickerSheetProps {
  exercises: Exercise[];
  muscleGroups: MuscleGroup[];
  alreadyAddedIds?: Set<string>;
  title?: string;
  subtitle?: string;
  onSelectExercise: (exercise: Exercise) => void;
  onCreateCustomExercise?: (exercise: Exercise) => void;
  onClose: () => void;
}

interface PickerGroupBucket {
  id: string;
  label: string;
  thumbId: string;
  items: Exercise[];
}

const MECHANIC_LABELS: Record<Exercise['mechanic'], string> = {
  COMPOUND: 'Базовое',
  ISOLATION: 'Изолирующее',
};

const DIFFICULTY_LABELS: Record<Exercise['difficulty'], string> = {
  BEGINNER: 'Начинающий',
  INTERMEDIATE: 'Средний',
  ADVANCED: 'Продвинутый',
};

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

const PICKER_BUCKETS: Array<{ id: string; label: string; thumbId: string; prefixes: string[] }> = [
  { id: 'chest', label: 'Грудь', thumbId: 'chest.mid', prefixes: ['chest'] },
  { id: 'back.lats', label: 'Широчайшие', thumbId: 'back.lats', prefixes: ['back.lats'] },
  { id: 'back.other', label: 'Спина и трапеции', thumbId: 'back.traps', prefixes: ['back.mid', 'back.traps', 'back.lower', 'back'] },
  { id: 'shoulders', label: 'Плечи', thumbId: 'shoulders.lateral', prefixes: ['shoulders'] },
  { id: 'arms.biceps', label: 'Бицепсы', thumbId: 'arms.biceps', prefixes: ['arms.biceps'] },
  { id: 'arms.triceps', label: 'Трицепсы', thumbId: 'arms.triceps', prefixes: ['arms.triceps'] },
  { id: 'arms.forearms', label: 'Предплечья', thumbId: 'arms.forearms', prefixes: ['arms.forearms', 'arms'] },
  { id: 'legs.quads', label: 'Ноги и ягодицы', thumbId: 'legs.quads', prefixes: ['legs.quads', 'legs.glutes'] },
  { id: 'legs.hamstrings', label: 'Бицепс бедра', thumbId: 'legs.hamstrings', prefixes: ['legs.hamstrings'] },
  { id: 'legs.calves', label: 'Икры', thumbId: 'legs.calves', prefixes: ['legs.calves', 'legs'] },
  { id: 'core', label: 'Кор и пресс', thumbId: 'core.abs', prefixes: ['core'] },
];

export function ExercisePickerSheet({
  exercises,
  alreadyAddedIds,
  title = 'Упражнения',
  subtitle = 'Выберите группу или упражнение...',
  onSelectExercise,
  onCreateCustomExercise,
  onClose,
}: ExercisePickerSheetProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState<string>('ALL');
  const [showFilters, setShowFilters] = useState(false);
  const [expandedBuckets, setExpandedBuckets] = useState<Record<string, boolean>>({});
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('chest.mid');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('MACHINE');

  const filteredExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (equipmentFilter !== 'ALL' && ex.equipment !== equipmentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ex.nameRu.toLowerCase().includes(q) ||
        ex.nameEn.toLowerCase().includes(q) ||
        ex.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [exercises, query, equipmentFilter]);

  const buckets = useMemo<PickerGroupBucket[]>(() => {
    const customItems = filteredExercises.filter((ex) => ex.isCustom);
    const assigned = new Set<string>(customItems.map((c) => c.id));
    const list: PickerGroupBucket[] = [];

    if (customItems.length > 0) {
      list.push({
        id: 'custom',
        label: 'Пользовательские',
        thumbId: 'chest.mid',
        items: customItems,
      });
    }

    for (const bucket of PICKER_BUCKETS) {
      const items = filteredExercises.filter((ex) => {
        if (assigned.has(ex.id)) return false;
        const hit = bucket.prefixes.some(
          (pref) => ex.primaryMuscleId === pref || ex.primaryMuscleId.startsWith(`${pref}.`),
        );
        if (hit) assigned.add(ex.id);
        return hit;
      });
      if (items.length > 0) {
        list.push({
          id: bucket.id,
          label: bucket.label,
          thumbId: bucket.thumbId,
          items,
        });
      }
    }

    const leftovers = filteredExercises.filter((ex) => !assigned.has(ex.id));
    if (leftovers.length > 0) {
      list.push({
        id: 'other',
        label: 'Не задано',
        thumbId: 'core.abs',
        items: leftovers,
      });
    }

    return list;
  }, [filteredExercises]);

  const toggleBucket = (id: string) => {
    setExpandedBuckets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name || !onCreateCustomExercise) return;
    const created: Exercise = {
      id: `ex-custom-${Date.now()}`,
      nameRu: name,
      nameEn: name,
      aliases: [name.toLowerCase()],
      primaryMuscleId: customMuscle,
      secondaryMuscles: [],
      equipment: customEquipment,
      mechanic: 'ISOLATION',
      difficulty: 'INTERMEDIATE',
      measurementModeDefault: customEquipment === 'BODYWEIGHT' ? 'REPS_ONLY' : 'WEIGHT_REPS',
      defaultWeightStepKg: customEquipment === 'BARBELL' ? 2.5 : 2.0,
      instructionsRu: ['Пользовательское упражнение.'],
      instructionsEn: ['Custom exercise.'],
      tags: ['custom'],
      isCustom: true,
    };
    onCreateCustomExercise(created);
    onSelectExercise(created);
    setCustomName('');
    setCustomModalOpen(false);
  };

  const isSearching = query.trim().length > 0 || equipmentFilter !== 'ALL';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Выбор упражнения"
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] md:items-center md:justify-center md:bg-black/80 md:p-6 md:backdrop-blur-sm"
    >
      <div className="flex h-full w-full flex-col bg-[#050507] md:max-h-[88vh] md:max-w-2xl md:overflow-hidden md:rounded-3xl md:border md:border-zinc-800">
        {/* Top App Bar mirroring GymUp Screenshots 3 & 4 */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-800/90 bg-[#0b0b0f] px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Назад к тренировке"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white hover:bg-zinc-900"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold leading-tight text-white">
                {title}
              </h2>
              <p className="truncate text-xs text-zinc-400">{subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen((o) => !o)}
              aria-label="Поиск упражнения"
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                searchOpen ? 'bg-pink-600/20 text-pink-400' : 'text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((o) => !o)}
              aria-label="Фильтр оборудования"
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                showFilters || equipmentFilter !== 'ALL'
                  ? 'bg-pink-600/20 text-pink-400'
                  : 'text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </button>
            {onCreateCustomExercise && (
              <button
                type="button"
                onClick={() => setCustomModalOpen((o) => !o)}
                aria-label="Создать своё упражнение"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-200 hover:bg-zinc-900"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}
          </div>
        </header>

        {/* Search Input Bar */}
        {(searchOpen || isSearching) && (
          <div className="border-b border-zinc-800/80 bg-[#0b0b0f] px-4 py-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Название упражнения или мышцы..."
                aria-label="Название упражнения или мышцы"
                className="h-10 w-full rounded-xl border border-zinc-800 bg-black pl-9 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                  className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Equipment Filter */}
        {showFilters && (
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 bg-[#0b0b0f] px-4 py-2.5">
            <span className="text-xs text-zinc-400">Оборудование:</span>
            <select
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
              aria-label="Оборудование"
              className="h-9 rounded-xl border border-zinc-800 bg-black px-2.5 text-xs text-white focus:border-pink-500 focus:outline-none"
            >
              <option value="ALL">Все типы</option>
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                <option key={eq} value={eq}>
                  {EQUIPMENT_LABELS[eq]}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Inline Custom Exercise Form */}
        {customModalOpen && (
          <form
            onSubmit={handleSaveCustom}
            className="flex flex-col gap-3 border-b border-pink-500/30 bg-[#141418] p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Новое пользовательское упражнение</p>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Отмена
              </button>
            </div>
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Например: Статика на шею в блоке"
              className="h-10 rounded-xl border border-zinc-700 bg-black px-3 text-sm text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value)}
                aria-label="Группа мышц"
                className="h-10 rounded-xl border border-zinc-700 bg-black px-2.5 text-xs text-white"
              >
                <option value="chest.mid">Грудь</option>
                <option value="back.lats">Спина / Широчайшие</option>
                <option value="back.traps">Трапеции / Шея</option>
                <option value="shoulders.lateral">Плечи</option>
                <option value="arms.biceps">Бицепс</option>
                <option value="arms.triceps">Трицепс</option>
                <option value="arms.forearms">Предплечья</option>
                <option value="legs.quads">Ноги</option>
                <option value="legs.calves">Икры</option>
                <option value="core.abs">Пресс и кор</option>
              </select>
              <select
                value={customEquipment}
                onChange={(e) => setCustomEquipment(e.target.value as EquipmentType)}
                aria-label="Инвентарь"
                className="h-10 rounded-xl border border-zinc-700 bg-black px-2.5 text-xs text-white"
              >
                {(Object.keys(EQUIPMENT_LABELS) as EquipmentType[]).map((eq) => (
                  <option key={eq} value={eq}>
                    {EQUIPMENT_LABELS[eq]}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="h-10 rounded-xl bg-pink-600 text-xs font-semibold text-white hover:bg-pink-500"
            >
              Создать и добавить в тренировку
            </button>
          </form>
        )}

        {/* Muscle Accordion + Exercises List */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
          {buckets.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              Упражнения не найдены. Попробуйте другой запрос или создайте своё через «+».
            </div>
          ) : (
            buckets.map((bucket) => {
              const isOpen = isSearching || Boolean(expandedBuckets[bucket.id]);
              return (
                <div key={bucket.id} className="bg-[#050507]">
                  <button
                    type="button"
                    onClick={() => toggleBucket(bucket.id)}
                    aria-expanded={isOpen}
                    className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-zinc-900/60"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-pink-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                      <span className="truncate text-base font-medium text-white">
                        {bucket.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-3.5">
                      <span className="font-mono-num text-sm text-zinc-300">
                        {bucket.items.length}
                      </span>
                      <MuscleThumbBadge muscleGroupId={bucket.thumbId} size={42} />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="divide-y divide-zinc-800/50 bg-[#0b0b0f]/80">
                      {bucket.items.map((ex) => {
                        const isAdded = alreadyAddedIds?.has(ex.id);
                        const showInfo = infoOpenId === ex.id;
                        return (
                          <div key={ex.id} className="flex flex-col">
                            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                              <button
                                type="button"
                                onClick={() => onSelectExercise(ex)}
                                className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-left transition-colors hover:opacity-90"
                              >
                                <span
                                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                                    isAdded
                                      ? 'border-pink-500 bg-pink-600/20 text-pink-400'
                                      : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                                  }`}
                                >
                                  {isAdded ? (
                                    <Check className="h-5 w-5" />
                                  ) : (
                                    <Dumbbell className="h-5 w-5" />
                                  )}
                                </span>

                                <div className="min-w-0">
                                  <p className="text-sm font-medium leading-snug text-white">
                                    {ex.nameRu}
                                  </p>
                                  <p className="mt-0.5 truncate text-xs text-zinc-400">
                                    {bucket.label} · {MECHANIC_LABELS[ex.mechanic]} ·{' '}
                                    {DIFFICULTY_LABELS[ex.difficulty]} ·{' '}
                                    {EQUIPMENT_LABELS[ex.equipment]}
                                    {isAdded ? ' · В тренировке' : ''}
                                  </p>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setInfoOpenId((curr) => (curr === ex.id ? null : ex.id))
                                }
                                aria-label={`Техника: ${ex.nameRu}`}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white"
                              >
                                <Info className="h-5 w-5" />
                              </button>
                            </div>

                            {showInfo && ex.instructionsRu.length > 0 && (
                              <ol className="mx-4 mb-3 list-decimal space-y-1 rounded-xl border border-zinc-800 bg-black/70 p-3 pl-7 text-xs text-zinc-300">
                                {ex.instructionsRu.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
