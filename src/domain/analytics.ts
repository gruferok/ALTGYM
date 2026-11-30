import { calculate1RM } from './calculators';
import type {
  AnalyticsPeriodSummary,
  Exercise,
  MuscleGroup,
  MuscleVolumeMetric,
  OneRmFormula,
  Workout,
} from './types';

export interface ExerciseProgressPoint {
  workoutId: string;
  date: number;
  bestWeightKg: number;
  best1RmKg: number;
  totalReps: number;
  tonnageKg: number;
  workingSets: number;
  avgRpe: number | null;
}

/**
 * Аналитика прогресса конкретного упражнения по истории тренировок
 */
export function buildExerciseProgressSeries(
  workouts: Workout[],
  exerciseId: string,
  formula: OneRmFormula = 'epley',
): ExerciseProgressPoint[] {
  const finished = workouts
    .filter((w) => w.status === 'FINISHED')
    .sort((a, b) => a.startedAt - b.startedAt);

  const series: ExerciseProgressPoint[] = [];

  for (const w of finished) {
    const we = w.exercises.find((e) => e.exerciseId === exerciseId);
    if (!we) continue;

    const doneSets = we.sets.filter((s) => s.isDone);
    if (doneSets.length === 0) continue;

    let bestWeightKg = 0;
    let best1RmKg = 0;
    let totalReps = 0;
    let tonnageKg = 0;
    let rpeSum = 0;
    let rpeCount = 0;
    let workingSets = 0;

    for (const s of doneSets) {
      if (s.tag !== 'W') workingSets++;
      totalReps += s.reps ?? 0;
      tonnageKg += s.tonnageKg;
      if (s.workingWeightKg > bestWeightKg) {
        bestWeightKg = s.workingWeightKg;
      }
      if (s.tag !== 'W' && s.workingWeightKg > 0 && (s.reps ?? 0) > 0) {
        const est = calculate1RM(s.workingWeightKg, s.reps!, formula);
        if (est > best1RmKg) best1RmKg = est;
      }
      if (s.rpe != null) {
        rpeSum += s.rpe;
        rpeCount++;
      }
    }

    series.push({
      workoutId: w.id,
      date: w.startedAt,
      bestWeightKg: Math.round(bestWeightKg * 100) / 100,
      best1RmKg: Math.round(best1RmKg * 100) / 100,
      totalReps,
      tonnageKg: Math.round(tonnageKg * 100) / 100,
      workingSets,
      avgRpe: rpeCount > 0 ? Math.round((rpeSum / rpeCount) * 10) / 10 : null,
    });
  }

  return series;
}

/**
 * Сводка аналитики за период + Muscle Balance (объём по группам мышц, перекосы)
 */
export function buildPeriodAnalytics(
  workouts: Workout[],
  exercises: Exercise[],
  muscles: MuscleGroup[],
  sinceTimestamp?: number,
): AnalyticsPeriodSummary {
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const muscleMap = new Map(muscles.map((m) => [m.id, m]));

  const filtered = workouts.filter(
    (w) =>
      w.status === 'FINISHED' &&
      (sinceTimestamp == null || w.startedAt >= sinceTimestamp),
  );

  let totalDurationSec = 0;
  let totalWorkingSets = 0;
  let totalReps = 0;
  let totalTonnageKg = 0;
  let totalStaticKgSec = 0;

  const muscleAgg = new Map<
    string,
    { effectiveSets: number; directSets: number; tonnageKg: number }
  >();

  for (const m of muscles) {
    if (m.parentId === null) {
      muscleAgg.set(m.id, { effectiveSets: 0, directSets: 0, tonnageKg: 0 });
    }
  }

  const getRootMuscleId = (muscleId: string): string => {
    const m = muscleMap.get(muscleId);
    if (!m) return muscleId;
    return m.parentId ?? m.id;
  };

  for (const w of filtered) {
    totalDurationSec += w.durationSec;

    for (const we of w.exercises) {
      const ex = exerciseMap.get(we.exerciseId);
      const doneSets = we.sets.filter((s) => s.isDone && s.tag !== 'W');
      if (doneSets.length === 0) continue;

      for (const s of doneSets) {
        totalWorkingSets++;
        totalReps += s.reps ?? 0;
        if (s.mode === 'TIME') {
          totalStaticKgSec += s.tonnageKg;
        } else if (s.mode !== 'DISTANCE_TIME') {
          totalTonnageKg += s.tonnageKg;
        }

        if (ex) {
          const primaryRoot = getRootMuscleId(ex.primaryMuscleId);
          const pEntry = muscleAgg.get(primaryRoot) ?? {
            effectiveSets: 0,
            directSets: 0,
            tonnageKg: 0,
          };
          pEntry.directSets += 1;
          pEntry.effectiveSets += 1;
          pEntry.tonnageKg += s.mode === 'TIME' ? 0 : s.tonnageKg;
          muscleAgg.set(primaryRoot, pEntry);

          for (const sec of ex.secondaryMuscles) {
            const secRoot = getRootMuscleId(sec.muscleId);
            if (secRoot === primaryRoot) continue;
            const sEntry = muscleAgg.get(secRoot) ?? {
              effectiveSets: 0,
              directSets: 0,
              tonnageKg: 0,
            };
            const coeff = sec.role === 'STABILIZER' ? Math.min(sec.involvement, 0.3) : sec.involvement;
            sEntry.effectiveSets += coeff;
            sEntry.tonnageKg += (s.mode === 'TIME' ? 0 : s.tonnageKg) * coeff;
            muscleAgg.set(secRoot, sEntry);
          }
        }
      }
    }
  }

  const totalEffectiveSets = Array.from(muscleAgg.values()).reduce(
    (sum, item) => sum + item.effectiveSets,
    0,
  );

  const muscleBalance: MuscleVolumeMetric[] = [];
  for (const [muscleId, agg] of muscleAgg.entries()) {
    const m = muscleMap.get(muscleId);
    if (!m) continue;
    const sharePct =
      totalEffectiveSets > 0
        ? Math.round((agg.effectiveSets / totalEffectiveSets) * 1000) / 10
        : 0;
    muscleBalance.push({
      muscleId,
      muscleNameRu: m.nameRu,
      muscleNameEn: m.nameEn,
      region: m.region,
      effectiveSets: Math.round(agg.effectiveSets * 10) / 10,
      directSets: agg.directSets,
      tonnageKg: Math.round(agg.tonnageKg),
      sharePct,
    });
  }

  muscleBalance.sort((a, b) => b.effectiveSets - a.effectiveSets);

  const avgSets =
    muscleBalance.length > 0 ? totalEffectiveSets / muscleBalance.length : 0;
  const undertrainedMuscles =
    totalEffectiveSets > 0
      ? muscleBalance
          .filter((m) => m.effectiveSets < avgSets * 0.5)
          .map((m) => m.muscleId)
      : [];
  const overloadedMuscles =
    totalEffectiveSets > 0
      ? muscleBalance
          .filter((m) => m.effectiveSets > avgSets * 1.75)
          .map((m) => m.muscleId)
      : [];

  return {
    workoutCount: filtered.length,
    totalDurationSec,
    avgDurationSec:
      filtered.length > 0 ? Math.round(totalDurationSec / filtered.length) : 0,
    totalWorkingSets,
    totalReps,
    totalTonnageKg: Math.round(totalTonnageKg),
    totalStaticKgSec: Math.round(totalStaticKgSec),
    muscleBalance,
    undertrainedMuscles,
    overloadedMuscles,
  };
}

export interface PlateauDetectionResult {
  exerciseId: string;
  isPlateau: boolean;
  sessionsAnalyzed: number;
  best1RmRecentKg: number;
  deltaPct: number;
  suggestion: 'PROGRESS' | 'MAINTAIN' | 'DELOAD_OR_VARIATION';
}

/**
 * Офлайн-эвристика детекта плато для AI-коуча и аналитики прогрессии
 */
export function detectExercisePlateau(
  series: ExerciseProgressPoint[],
  exerciseId: string,
  windowSize = 4,
): PlateauDetectionResult {
  if (series.length < 3) {
    const latest = series[series.length - 1]?.best1RmKg ?? 0;
    return {
      exerciseId,
      isPlateau: false,
      sessionsAnalyzed: series.length,
      best1RmRecentKg: latest,
      deltaPct: 0,
      suggestion: 'PROGRESS',
    };
  }

  const recent = series.slice(-windowSize);
  const first1Rm = recent[0].best1RmKg;
  const last1Rm = recent[recent.length - 1].best1RmKg;
  const max1Rm = Math.max(...recent.map((p) => p.best1RmKg));
  const deltaPct =
    first1Rm > 0 ? Math.round(((last1Rm - first1Rm) / first1Rm) * 1000) / 10 : 0;

  const isStagnating = recent.length >= 3 && deltaPct <= 1.0 && last1Rm <= max1Rm;
  const highRpeCount = recent.filter((p) => (p.avgRpe ?? 0) >= 9).length;

  return {
    exerciseId,
    isPlateau: isStagnating,
    sessionsAnalyzed: recent.length,
    best1RmRecentKg: max1Rm,
    deltaPct,
    suggestion:
      isStagnating && highRpeCount >= 2
        ? 'DELOAD_OR_VARIATION'
        : isStagnating
          ? 'MAINTAIN'
          : 'PROGRESS',
  };
}
