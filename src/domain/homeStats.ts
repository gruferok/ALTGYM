import type { Exercise, MuscleGroup, WorkoutHistoryEntry, WorkoutSet } from './types';

export type StatsRangeDays = 7 | 14 | 30 | 90 | 'all';
export type MuscleWindowDays = 3 | 5 | 7 | 14 | 30;

export type AnatomicalZoneId =
  | 'traps'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'chest'
  | 'abs'
  | 'obliques'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'lats'
  | 'mid_back'
  | 'lower_back'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves';

export interface AnatomicalZoneMetric {
  zoneId: AnatomicalZoneId;
  labelRu: string;
  effectiveSets: number;
  directSets: number;
  tonnageKg: number;
  /** 0 = не нагружена, 1 = умеренно (светло-розовый), 2 = интенсивно (ярко-розовый) */
  level: 0 | 1 | 2;
  intensity: number; // 0..1
}

export interface CalendarDayCell {
  dateKey: string; // YYYY-MM-DD (local time)
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  workoutCount: number;
  totalTonnageKg: number;
  totalDurationSec: number;
  entries: WorkoutHistoryEntry[];
}

export interface PeriodHomeStats {
  workoutsCount: number;
  exercisesCount: number;
  setsCount: number;
  repsCount: number;
  totalDurationSec: number;
  totalTonnageKg: number;
}

export interface DurationTonnageChartPoint {
  id: string;
  dateMs: number;
  dateLabel: string;
  shortDateLabel: string;
  durationMin: number;
  tonnageKg: number;
  durationPct: number; // 0..100
  tonnagePct: number; // 0..100
  title: string;
}

export const ANATOMICAL_ZONE_LABELS_RU: Record<AnatomicalZoneId, string> = {
  traps: 'Трапеции',
  front_delts: 'Передняя дельта',
  side_delts: 'Средняя дельта',
  rear_delts: 'Задняя дельта',
  chest: 'Грудные',
  abs: 'Прямая мышца живота',
  obliques: 'Косые мышцы',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  lats: 'Широчайшие',
  mid_back: 'Средняя спина',
  lower_back: 'Поясница',
  glutes: 'Ягодицы',
  quads: 'Квадрицепс',
  hamstrings: 'Бицепс бедра',
  calves: 'Икры',
};

export const MONTH_NAMES_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export const MONTH_NAMES_GENITIVE_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export const WEEKDAYS_SHORT_RU = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

export function toLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatRuDate(timestampMs: number): string {
  const d = new Date(timestampMs);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

export function formatRuDateShort(timestampMs: number): string {
  const d = new Date(timestampMs);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}`;
}

/**
 * Генерирует сетку календаря на месяц (Понедельник — первый день недели), 5 или 6 недель.
 */
export function buildMonthCalendarGrid(params: {
  year: number;
  monthIndex: number; // 0..11
  history: WorkoutHistoryEntry[];
  todayMs?: number;
  activeSessionDoneSets?: number;
  activeSessionTonnageKg?: number;
}): CalendarDayCell[] {
  const {
    year,
    monthIndex,
    history,
    todayMs = Date.now(),
    activeSessionDoneSets = 0,
    activeSessionTonnageKg = 0,
  } = params;

  const todayKey = toLocalDateKey(todayMs);

  const byDate = new Map<string, WorkoutHistoryEntry[]>();
  for (const h of history) {
    const key = toLocalDateKey(h.finishedAt);
    const list = byDate.get(key) ?? [];
    list.push(h);
    byDate.set(key, list);
  }

  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalNeeded = startOffset + daysInMonth;
  const cellCount = Math.ceil(totalNeeded / 7) * 7;

  const startDate = new Date(year, monthIndex, 1 - startOffset, 12, 0, 0, 0);
  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < cellCount; i++) {
    const cur = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + i,
      12,
      0,
      0,
      0,
    );
    const key = toLocalDateKey(cur.getTime());
    const entries = byDate.get(key) ?? [];
    const includeActiveToday = key === todayKey && activeSessionDoneSets > 0;
    const workoutCount = entries.length + (includeActiveToday && entries.length === 0 ? 1 : 0);
    const totalTonnageKg =
      entries.reduce((s, e) => s + e.totalTonnageKg, 0) +
      (includeActiveToday ? Math.round(activeSessionTonnageKg) : 0);
    const totalDurationSec = entries.reduce((s, e) => s + e.durationSec, 0);

    cells.push({
      dateKey: key,
      dayNumber: cur.getDate(),
      inCurrentMonth: cur.getMonth() === monthIndex && cur.getFullYear() === year,
      isToday: key === todayKey,
      workoutCount,
      totalTonnageKg: Math.round(totalTonnageKg),
      totalDurationSec,
      entries,
    });
  }

  return cells;
}

/**
 * Агрегирует статистику за N дней (Тренировок, Упражнений, Подходов, Повторений).
 */
export function computePeriodHomeStats(params: {
  history: WorkoutHistoryEntry[];
  days: StatsRangeDays;
  nowMs?: number;
  activeSessionSets?: Array<WorkoutSet & { exerciseId?: string }>;
  activeExerciseCount?: number;
}): PeriodHomeStats {
  const {
    history,
    days,
    nowMs = Date.now(),
    activeSessionSets = [],
    activeExerciseCount = 0,
  } = params;
  const sinceMs = days === 'all' ? -Infinity : nowMs - days * 86400_000;
  const filtered = history.filter((h) => h.finishedAt >= sinceMs);

  let workoutsCount = filtered.length;
  let exercisesCount = 0;
  let setsCount = 0;
  let repsCount = 0;
  let totalDurationSec = 0;
  let totalTonnageKg = 0;

  for (const h of filtered) {
    totalDurationSec += h.durationSec;
    totalTonnageKg += h.totalTonnageKg;
    exercisesCount += Math.max(
      h.exercisesSummary.length,
      new Set(h.setsSnapshot.map((s) => s.exerciseId).filter(Boolean)).size,
    );
    setsCount += h.completedSets;

    if (h.setsSnapshot.length > 0) {
      let snapshotReps = 0;
      for (const s of h.setsSnapshot) {
        if (!s.isDone) continue;
        if (s.repsLeft != null || s.repsRight != null) {
          snapshotReps += (s.repsLeft ?? 0) + (s.repsRight ?? 0);
        } else {
          snapshotReps += s.reps ?? 0;
        }
      }
      // If history stores summary count larger than snapshot length (compact seed), scale gently
      if (h.completedSets > h.setsSnapshot.length && h.setsSnapshot.length > 0) {
        const avgRepsPerSet = snapshotReps / h.setsSnapshot.length;
        repsCount += Math.round(avgRepsPerSet * h.completedSets);
      } else {
        repsCount += snapshotReps;
      }
    } else {
      repsCount += h.completedSets * 10;
    }
  }

  // Include ongoing active session completed sets if not yet saved
  const doneActive = activeSessionSets.filter((s) => s.isDone);
  if (doneActive.length > 0) {
    const activeDoneByToday = filtered.some(
      (h) => toLocalDateKey(h.finishedAt) === toLocalDateKey(nowMs),
    );
    if (!activeDoneByToday) {
      workoutsCount += 1;
    }
    exercisesCount += activeExerciseCount;
    setsCount += doneActive.length;
    for (const s of doneActive) {
      if (s.repsLeft != null || s.repsRight != null) {
        repsCount += (s.repsLeft ?? 0) + (s.repsRight ?? 0);
      } else {
        repsCount += s.reps ?? 0;
      }
      if (s.executionTarget !== 'TIME' && s.mode !== 'TIME') {
        totalTonnageKg += s.tonnageKg;
      }
    }
  }

  return {
    workoutsCount,
    exercisesCount,
    setsCount,
    repsCount,
    totalDurationSec,
    totalTonnageKg: Math.round(totalTonnageKg),
  };
}

/**
 * Нормализует серии Длительности и Тоннажа к шкале 0..100 для парного линейного графика.
 */
export function buildDurationTonnageChart(params: {
  history: WorkoutHistoryEntry[];
  days: StatsRangeDays;
  nowMs?: number;
}): DurationTonnageChartPoint[] {
  const { history, days, nowMs = Date.now() } = params;
  const sinceMs = days === 'all' ? -Infinity : nowMs - days * 86400_000;
  const sorted = history
    .filter((h) => h.finishedAt >= sinceMs)
    .sort((a, b) => a.finishedAt - b.finishedAt);

  if (sorted.length === 0) return [];

  const maxDur = Math.max(1, ...sorted.map((h) => h.durationSec / 60));
  const maxTon = Math.max(1, ...sorted.map((h) => h.totalTonnageKg));

  return sorted.map((h) => {
    const durationMin = Math.max(1, Math.round(h.durationSec / 60));
    const tonnageKg = Math.round(h.totalTonnageKg);
    return {
      id: h.id,
      dateMs: h.finishedAt,
      dateLabel: formatRuDate(h.finishedAt),
      shortDateLabel: formatRuDateShort(h.finishedAt),
      durationMin,
      tonnageKg,
      durationPct: Math.max(8, Math.min(100, Math.round((durationMin / maxDur) * 100))),
      tonnagePct: Math.max(8, Math.min(100, Math.round((tonnageKg / maxTon) * 100))),
      title: h.title,
    };
  });
}

function mapMuscleIdToZones(muscleId: string): AnatomicalZoneId[] {
  switch (muscleId) {
    case 'chest':
    case 'chest.mid':
    case 'chest.upper':
    case 'chest.lower':
      return ['chest'];
    case 'back.lats':
      return ['lats'];
    case 'back.mid':
      return ['mid_back'];
    case 'back.traps':
      return ['traps'];
    case 'back.lower':
      return ['lower_back'];
    case 'back':
      return ['lats', 'mid_back'];
    case 'shoulders.front':
      return ['front_delts'];
    case 'shoulders.lateral':
      return ['side_delts'];
    case 'shoulders.rear':
      return ['rear_delts'];
    case 'shoulders':
      return ['front_delts', 'side_delts', 'rear_delts'];
    case 'arms.biceps':
      return ['biceps'];
    case 'arms.triceps':
      return ['triceps'];
    case 'arms.forearms':
      return ['forearms'];
    case 'arms':
      return ['biceps', 'triceps'];
    case 'legs.quads':
      return ['quads'];
    case 'legs.hamstrings':
      return ['hamstrings'];
    case 'legs.glutes':
      return ['glutes'];
    case 'legs.calves':
      return ['calves'];
    case 'legs':
      return ['quads', 'hamstrings', 'glutes', 'calves'];
    case 'core.abs':
      return ['abs'];
    case 'core.obliques':
      return ['obliques'];
    case 'core':
      return ['abs', 'obliques'];
    default:
      return [];
  }
}

/**
 * Рассчитывает тепловую карту загруженности 17 анатомических зон за последние N дней.
 */
export function computeMuscleHeatmap(params: {
  history: WorkoutHistoryEntry[];
  exercises: Exercise[];
  muscles: MuscleGroup[];
  windowDays: MuscleWindowDays;
  nowMs?: number;
  activeSets?: Array<WorkoutSet & { exerciseId?: string }>;
}): Record<AnatomicalZoneId, AnatomicalZoneMetric> {
  const {
    history,
    exercises,
    windowDays,
    nowMs = Date.now(),
    activeSets = [],
  } = params;

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const sinceMs = nowMs - windowDays * 86400_000;

  const acc = new Map<
    AnatomicalZoneId,
    { effectiveSets: number; directSets: number; tonnageKg: number }
  >();

  for (const zoneId of Object.keys(ANATOMICAL_ZONE_LABELS_RU) as AnatomicalZoneId[]) {
    acc.set(zoneId, { effectiveSets: 0, directSets: 0, tonnageKg: 0 });
  }

  const addSetContribution = (
    exerciseId: string | undefined,
    tonnageKg: number,
    multiplier = 1,
  ) => {
    if (!exerciseId) return;
    const ex = exerciseMap.get(exerciseId);
    if (!ex) return;

    const primaryZones = mapMuscleIdToZones(ex.primaryMuscleId);
    for (const z of primaryZones) {
      const entry = acc.get(z);
      if (!entry) continue;
      entry.directSets += multiplier;
      entry.effectiveSets += multiplier;
      entry.tonnageKg += tonnageKg * multiplier;
    }

    for (const sec of ex.secondaryMuscles) {
      const coeff =
        sec.role === 'STABILIZER'
          ? Math.min(0.35, sec.involvement)
          : sec.involvement;
      for (const z of mapMuscleIdToZones(sec.muscleId)) {
        const entry = acc.get(z);
        if (!entry) continue;
        entry.effectiveSets += coeff * multiplier;
        entry.tonnageKg += tonnageKg * coeff * multiplier;
      }
    }
  };

  for (const h of history) {
    if (h.finishedAt < sinceMs) continue;
    const scaleFactor =
      h.setsSnapshot.length > 0 && h.completedSets > h.setsSnapshot.length
        ? h.completedSets / h.setsSnapshot.length
        : 1;

    for (const s of h.setsSnapshot) {
      if (!s.isDone || s.tag === 'W') continue;
      addSetContribution(s.exerciseId, s.tonnageKg, scaleFactor);
    }
  }

  for (const s of activeSets) {
    if (!s.isDone || s.tag === 'W') continue;
    addSetContribution(s.exerciseId, s.tonnageKg, 1);
  }

  const maxEffective = Math.max(
    1,
    ...Array.from(acc.values()).map((v) => v.effectiveSets),
  );

  const result = {} as Record<AnatomicalZoneId, AnatomicalZoneMetric>;
  for (const zoneId of Object.keys(ANATOMICAL_ZONE_LABELS_RU) as AnatomicalZoneId[]) {
    const raw = acc.get(zoneId) ?? { effectiveSets: 0, directSets: 0, tonnageKg: 0 };
    const effectiveRounded = Math.round(raw.effectiveSets * 10) / 10;
    const intensity = raw.effectiveSets > 0 ? Math.min(1, raw.effectiveSets / maxEffective) : 0;
    let level: 0 | 1 | 2 = 0;
    if (intensity >= 0.5 || raw.effectiveSets >= maxEffective * 0.52) {
      level = 2;
    } else if (raw.effectiveSets >= 0.5 && intensity >= 0.14) {
      level = 1;
    }

    result[zoneId] = {
      zoneId,
      labelRu: ANATOMICAL_ZONE_LABELS_RU[zoneId],
      effectiveSets: effectiveRounded,
      directSets: Math.round(raw.directSets * 10) / 10,
      tonnageKg: Math.round(raw.tonnageKg),
      level,
      intensity: Math.round(intensity * 100) / 100,
    };
  }

  return result;
}

/**
 * Считает серию регулярных тренировок (дней активности за 14 дней) и формирует краткую мотивационную сводку.
 */
export function buildMotivationInsight(params: {
  history: WorkoutHistoryEntry[];
  readinessScore: number;
  cnsOverloadPct: number;
  nowMs?: number;
}): {
  workoutsLast14Days: number;
  weeklyPace: number;
  headlineRu: string;
  sublineRu: string;
} {
  const { history, readinessScore, cnsOverloadPct, nowMs = Date.now() } = params;
  const twoWeeksMs = nowMs - 14 * 86400_000;
  const workoutsLast14Days = history.filter((h) => h.finishedAt >= twoWeeksMs).length;
  const weeklyPace = Math.round((workoutsLast14Days / 2) * 10) / 10;

  if (cnsOverloadPct >= 100 || readinessScore < 45) {
    return {
      workoutsLast14Days,
      weeklyPace,
      headlineRu: 'Режим умной разгрузки',
      sublineRu: `За 14 дней выполнено ${workoutsLast14Days} сессий. Сегодня снизьте рабочий вес на 10% или добавьте восстановительное СПА и досып.`,
    };
  }

  if (readinessScore >= 75) {
    return {
      workoutsLast14Days,
      weeklyPace,
      headlineRu: 'Отличное окно для прогрессии',
      sublineRu: `Темп ${weeklyPace} тренировок в неделю и готовность ${readinessScore}/100 позволяют прибавить 1–2.5 кг или 1 повтор в базовых движениях.`,
    };
  }

  return {
    workoutsLast14Days,
    weeklyPace,
    headlineRu: 'Стабильный тренировочный ритм',
    sublineRu: `${workoutsLast14Days} тренировок за 2 недели (${weeklyPace}/нед). Следите за плановым отдыхом между подходами и качеством амплитуды.`,
  };
}
