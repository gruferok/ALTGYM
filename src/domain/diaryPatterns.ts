import { computeWorkingWeightAndTonnage } from './setMath';
import { AMPLITUDE_LABELS, LATERALITY_LABELS } from './timerChain';
import type {
  Exercise,
  Program,
  ProgramDay,
  ProgramExercise,
  WorkoutHistoryEntry,
  WorkoutSet,
} from './types';

export interface ActivePatternLink {
  programId: string;
  dayId: string;
  programName: string;
  dayName: string;
}

export interface WorkoutCompactStats {
  durationSec: number;
  totalTonnageKg: number;
  exerciseCount: number;
  setCount: number;
  totalReps: number;
  qualityScore: number;
}

export interface DrilldownExerciseRow {
  programExerciseId: string;
  exerciseId: string;
  exerciseNameRu: string;
  equipment?: Exercise['equipment'];
  primaryMuscleId?: string;
  timingText: string;
  tonnageKg: number;
  doneSets: number;
  totalSets: number;
  totalReps: number;
  totalTimeSec: number;
  qualityPct: number;
  amplitudeLabel: string;
  lateralityLabel: string;
  sets: WorkoutSet[];
}

export interface PatternDiffResult {
  hasChanges: boolean;
  addedExercisesCount: number;
  removedExercisesCount: number;
  modifiedExercisesCount: number;
  summaryRu: string;
}

export function formatDurationHms(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatTonnageCompact(tonnageKg: number): string {
  const kg = Math.max(0, tonnageKg);
  if (kg >= 1000) {
    const tonnes = Math.round((kg / 1000) * 100) / 100;
    return `${tonnes} т`;
  }
  return `${Math.round(kg)} кг`;
}

export function formatRuWeekdayDate(timestamp: number): {
  dateLabel: string;
  timeLabel: string;
  shortDateLabel: string;
} {
  const d = new Date(timestamp);
  const weekdays = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const wd = weekdays[d.getDay()] ?? '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');

  return {
    dateLabel: `${wd}, ${dd}.${mm}.${yyyy} г.`,
    timeLabel: `${hh}:${min}`,
    shortDateLabel: d.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

function getSetRepCount(s: WorkoutSet): number {
  if (typeof s.reps === 'number' && s.reps > 0) return s.reps;
  if (typeof s.repsLeft === 'number' || typeof s.repsRight === 'number') {
    return (s.repsLeft ?? 0) + (s.repsRight ?? 0);
  }
  return 0;
}

export function computeHistoryEntryCompactStats(
  entry: WorkoutHistoryEntry,
): WorkoutCompactStats {
  const uniqueExIds = new Set<string>();
  for (const es of entry.exercisesSummary) {
    uniqueExIds.add(es.exerciseId);
  }
  for (const s of entry.setsSnapshot) {
    if (s.exerciseId) uniqueExIds.add(s.exerciseId);
  }

  let totalReps = 0;
  for (const s of entry.setsSnapshot) {
    totalReps += getSetRepCount(s);
  }
  if (totalReps === 0 && entry.completedSets > 0) {
    totalReps = entry.completedSets * 10;
  }

  return {
    durationSec: entry.durationSec,
    totalTonnageKg: Math.round(entry.totalTonnageKg),
    exerciseCount: Math.max(uniqueExIds.size, entry.exercisesSummary.length),
    setCount: entry.completedSets || entry.setsSnapshot.length,
    totalReps,
    qualityScore: Math.round(entry.qualityScore),
  };
}

export function computeActiveSessionCompactStats(params: {
  programItems: Array<{ programExercise: ProgramExercise; exercise: Exercise }>;
  setsByExercise: Record<string, WorkoutSet[]>;
  durationSec: number;
  qualityScore: number;
}): WorkoutCompactStats {
  const { programItems, setsByExercise, durationSec, qualityScore } = params;
  let totalTonnageKg = 0;
  let setCount = 0;
  let totalReps = 0;

  for (const { programExercise } of programItems) {
    const sets = setsByExercise[programExercise.id] ?? [];
    for (const s of sets) {
      if (!s.isDone) continue;
      setCount++;
      if (s.executionTarget !== 'TIME' && s.mode !== 'TIME') {
        totalTonnageKg += s.tonnageKg;
      }
      totalReps += getSetRepCount(s);
    }
  }

  return {
    durationSec,
    totalTonnageKg: Math.round(totalTonnageKg),
    exerciseCount: programItems.length,
    setCount,
    totalReps,
    qualityScore: Math.round(qualityScore),
  };
}

export function buildExerciseRowsForActiveSession(
  programItems: Array<{ programExercise: ProgramExercise; exercise: Exercise }>,
  setsByExercise: Record<string, WorkoutSet[]>,
  fallbackQualityScore = 85,
): DrilldownExerciseRow[] {
  return programItems.map(({ programExercise: pe, exercise }) => {
    const sets = setsByExercise[pe.id] ?? [];
    const done = sets.filter((s) => s.isDone);
    const activeSets = done.length > 0 ? done : sets;

    let tonnageKg = 0;
    let totalReps = 0;
    let totalTimeSec = 0;
    let rpeSum = 0;
    let rpeCount = 0;

    for (const s of done) {
      if (s.executionTarget !== 'TIME' && s.mode !== 'TIME') {
        tonnageKg += s.tonnageKg;
      } else {
        totalTimeSec += s.timeSec ?? 45;
      }
      totalReps += getSetRepCount(s);
      if (typeof s.rpe === 'number') {
        rpeSum += s.rpe;
        rpeCount++;
      }
    }

    const repRange =
      pe.executionTarget === 'TIME' || exercise.measurementModeDefault === 'TIME'
        ? `${pe.targetTimeSec ?? 45}с`
        : `${pe.targetRepsMin ?? 8}–${pe.targetRepsMax ?? pe.targetRepsMin ?? 12} повт.`;
    const restText = `${formatDurationMmSs(pe.restSec)} отдых · ${pe.targetSets}×${repRange}`;

    const first = activeSets[0];
    const ampLabel = AMPLITUDE_LABELS[first?.amplitude ?? pe.amplitude ?? 'FULL']?.short ?? 'Полн.';
    const latLabel = LATERALITY_LABELS[first?.laterality ?? pe.laterality ?? 'BILATERAL']?.short ?? 'Оба';

    const qualityPct =
      done.length === 0
        ? 0
        : rpeCount > 0
          ? Math.min(100, Math.round(70 + (rpeSum / rpeCount) * 3))
          : fallbackQualityScore;

    return {
      programExerciseId: pe.id,
      exerciseId: exercise.id,
      exerciseNameRu: exercise.nameRu,
      equipment: exercise.equipment,
      primaryMuscleId: exercise.primaryMuscleId,
      timingText: restText,
      tonnageKg: Math.round(tonnageKg),
      doneSets: done.length,
      totalSets: sets.length,
      totalReps,
      totalTimeSec,
      qualityPct,
      amplitudeLabel: ampLabel,
      lateralityLabel: latLabel,
      sets,
    };
  });
}

export function buildExerciseRowsForHistoryEntry(
  entry: WorkoutHistoryEntry,
  exerciseMap: Map<string, Exercise>,
): DrilldownExerciseRow[] {
  const setsByExId = new Map<string, WorkoutSet[]>();
  for (const s of entry.setsSnapshot) {
    if (!s.exerciseId) continue;
    const arr = setsByExId.get(s.exerciseId) ?? [];
    arr.push(s);
    setsByExId.set(s.exerciseId, arr);
  }

  const orderedIds: string[] = [];
  for (const es of entry.exercisesSummary) {
    if (!orderedIds.includes(es.exerciseId)) orderedIds.push(es.exerciseId);
  }
  for (const exId of setsByExId.keys()) {
    if (!orderedIds.includes(exId)) orderedIds.push(exId);
  }

  return orderedIds.map((exId, idx) => {
    const meta = exerciseMap.get(exId);
    const summary = entry.exercisesSummary.find((es) => es.exerciseId === exId);
    const sets = setsByExId.get(exId) ?? [];
    const totalReps = sets.reduce((acc, s) => acc + getSetRepCount(s), 0);
    const totalTimeSec = sets.reduce((acc, s) => acc + (s.timeSec ?? 0), 0);
    const rawTonnage = sets.reduce(
      (acc, s) => acc + (s.executionTarget !== 'TIME' && s.mode !== 'TIME' ? s.tonnageKg : 0),
      0,
    );
    const setCount = Math.max(sets.length, Math.round(summary?.stimulatingSets ?? 0));
    const fallbackReps = totalReps > 0 ? totalReps : setCount * 10;
    const fallbackTonnage =
      rawTonnage > 0
        ? Math.round(rawTonnage)
        : Math.round((summary?.bestWorkingWeightKg ?? 0) * fallbackReps);

    const restSec = summary?.avgRestUsedSec ?? summary?.plannedRestSec ?? 90;
    const plannedSec = summary?.plannedRestSec ?? restSec;

    return {
      programExerciseId: `${entry.id}-ex-${idx}-${exId}`,
      exerciseId: exId,
      exerciseNameRu: summary?.exerciseNameRu ?? meta?.nameRu ?? exId,
      equipment: meta?.equipment,
      primaryMuscleId: meta?.primaryMuscleId,
      timingText: `${formatDurationMmSs(restSec)} / ${formatDurationMmSs(plannedSec)} · ${summary?.amplitudeSummary ?? 'Полная'}`,
      tonnageKg: fallbackTonnage,
      doneSets: setCount,
      totalSets: setCount,
      totalReps: fallbackReps,
      totalTimeSec,
      qualityPct: Math.min(100, Math.round(entry.qualityScore)),
      amplitudeLabel: summary?.amplitudeSummary ?? 'Полн.',
      lateralityLabel: 'Оба',
      sets,
    };
  });
}

export function createSetsForProgramExercises(
  items: Array<{ programExercise: ProgramExercise; exercise: Exercise }>,
  markDone = false,
): Record<string, WorkoutSet[]> {
  const result: Record<string, WorkoutSet[]> = {};
  const ts = Date.now();
  for (const { programExercise: pe, exercise } of items) {
    const sets: WorkoutSet[] = [];
    for (let i = 0; i < Math.max(1, pe.targetSets); i++) {
      const mode = exercise.measurementModeDefault;
      const baseWeight =
        pe.targetWeightKg ??
        (mode === 'REPS_ONLY' || mode === 'TIME' ? 0 : mode === 'PAIRED_UNILATERAL_REPS' ? 16 : 50);
      const draft: WorkoutSet = {
        id: `set-${pe.id}-${i + 1}-${ts}`,
        workoutExerciseId: pe.id,
        position: i + 1,
        mode,
        executionTarget:
          pe.executionTarget ?? (mode === 'TIME' ? 'TIME' : 'REPS'),
        laterality: pe.laterality ?? exercise.lateralityDefault ?? 'BILATERAL',
        amplitude: pe.amplitude ?? 'FULL',
        endPauseSec: pe.endPauseSec ?? 0,
        tempo: pe.tempo ?? null,
        isDone: markDone,
        tag: 'N',
        weightKg: mode === 'PLATES_BASE_REPS' ? null : baseWeight,
        perSideKg: mode === 'PAIRED_UNILATERAL_REPS' ? baseWeight : null,
        baseMachineKg:
          mode === 'PLATES_BASE_REPS' ? exercise.baseMachineWeightKg ?? 40 : null,
        platesPerSideKg: mode === 'PLATES_BASE_REPS' ? [20, 20] : null,
        reps: pe.targetRepsMin ?? 10,
        repsLeft: pe.targetRepsMin ?? 10,
        repsRight: pe.targetRepsMin ?? 10,
        timeSec: pe.targetTimeSec ?? 45,
        plannedRestSec: pe.restSec,
        restSecUsed: null,
        rpe: pe.rpeTarget ?? 8,
        workingWeightKg: 0,
        tonnageKg: 0,
      };
      const computed = computeWorkingWeightAndTonnage(draft);
      sets.push({
        ...draft,
        workingWeightKg: computed.workingWeightKg,
        tonnageKg: computed.tonnageKg,
      });
    }
    result[pe.id] = sets;
  }
  return result;
}

export function startWorkoutFromPatternDay(
  day: ProgramDay,
  exerciseMap: Map<string, Exercise>,
): {
  programExercises: ProgramExercise[];
  setsByExercise: Record<string, WorkoutSet[]>;
} {
  const stamp = Date.now();
  const cloned: ProgramExercise[] = [];
  const items: Array<{ programExercise: ProgramExercise; exercise: Exercise }> = [];

  for (let i = 0; i < day.exercises.length; i++) {
    const src = day.exercises[i];
    const ex = exerciseMap.get(src.exerciseId);
    if (!ex) continue;
    const pe: ProgramExercise = {
      ...src,
      id: `pe-run-${stamp}-${i + 1}`,
      position: i + 1,
      timerChain: src.timerChain
        ? { ...src.timerChain }
        : {
            restAfterSetSec: src.restSec,
            restAfterBlockSec: day.restBigSec,
            workSec: src.targetTimeSec ?? null,
            autoAdvance: true,
            autoStartRest: true,
          },
    };
    cloned.push(pe);
    items.push({ programExercise: pe, exercise: ex });
  }

  return {
    programExercises: cloned,
    setsByExercise: createSetsForProgramExercises(items, false),
  };
}

/**
 * Проверяет, отличается ли активная тренировка от исходного паттерна ProgramDay
 * (добавлены/удалены упражнения или изменены подходы/вес/повторы/отдых).
 */
export function diffWorkoutAgainstPattern(
  day: ProgramDay | undefined | null,
  workoutExercises: ProgramExercise[],
  setsByExercise: Record<string, WorkoutSet[]>,
): PatternDiffResult {
  if (!day) {
    return {
      hasChanges: false,
      addedExercisesCount: 0,
      removedExercisesCount: 0,
      modifiedExercisesCount: 0,
      summaryRu: '',
    };
  }

  const patternIds = day.exercises.map((e) => e.exerciseId);
  const currentIds = workoutExercises.map((e) => e.exerciseId);

  let addedExercisesCount = 0;
  let removedExercisesCount = 0;
  let modifiedExercisesCount = 0;

  const patternCountMap = new Map<string, number>();
  for (const id of patternIds) {
    patternCountMap.set(id, (patternCountMap.get(id) ?? 0) + 1);
  }
  const currentCountMap = new Map<string, number>();
  for (const id of currentIds) {
    currentCountMap.set(id, (currentCountMap.get(id) ?? 0) + 1);
  }

  for (const [id, count] of currentCountMap.entries()) {
    const base = patternCountMap.get(id) ?? 0;
    if (count > base) addedExercisesCount += count - base;
  }
  for (const [id, count] of patternCountMap.entries()) {
    const curr = currentCountMap.get(id) ?? 0;
    if (count > curr) removedExercisesCount += count - curr;
  }

  // Compare common positions or matching exercises
  const minLen = Math.min(day.exercises.length, workoutExercises.length);
  for (let i = 0; i < minLen; i++) {
    const pEx = day.exercises[i];
    const wEx = workoutExercises[i];
    if (pEx.exerciseId !== wEx.exerciseId) continue;

    const liveSets = setsByExercise[wEx.id] ?? [];
    const liveSetsCount = liveSets.length || wEx.targetSets;
    const primarySet = liveSets.find((s) => s.isDone) ?? liveSets[0];

    const liveWeight =
      primarySet?.mode === 'PAIRED_UNILATERAL_REPS'
        ? primarySet.perSideKg ?? primarySet.weightKg ?? null
        : primarySet?.weightKg ?? wEx.targetWeightKg ?? null;
    const liveReps = primarySet?.reps ?? wEx.targetRepsMin ?? null;
    const liveRest = primarySet?.plannedRestSec ?? wEx.restSec;

    const setsChanged = liveSetsCount !== pEx.targetSets;
    const weightChanged =
      liveWeight != null &&
      pEx.targetWeightKg != null &&
      Math.abs(liveWeight - pEx.targetWeightKg) > 0.01;
    const repsChanged =
      liveReps != null &&
      pEx.targetRepsMin != null &&
      liveReps !== pEx.targetRepsMin;
    const restChanged = liveRest !== pEx.restSec;
    const ampChanged =
      (primarySet?.amplitude ?? wEx.amplitude ?? 'FULL') !== (pEx.amplitude ?? 'FULL');

    if (setsChanged || weightChanged || repsChanged || restChanged || ampChanged) {
      modifiedExercisesCount++;
    }
  }

  const hasChanges =
    addedExercisesCount > 0 ||
    removedExercisesCount > 0 ||
    modifiedExercisesCount > 0 ||
    patternIds.join(',') !== currentIds.join(',');

  const parts: string[] = [];
  if (addedExercisesCount > 0) parts.push(`+${addedExercisesCount} упр.`);
  if (removedExercisesCount > 0) parts.push(`-${removedExercisesCount} упр.`);
  if (modifiedExercisesCount > 0) parts.push(`изменены подходы (${modifiedExercisesCount})`);
  if (parts.length === 0 && hasChanges) parts.push('изменён порядок упражнений');

  return {
    hasChanges,
    addedExercisesCount,
    removedExercisesCount,
    modifiedExercisesCount,
    summaryRu: parts.join(' · '),
  };
}

/**
 * Записывает изменения из текущей тренировки обратно в день паттерна программы:
 * обновляет список упражнений, число подходов, рабочий вес, повторы, амплитуду и отдых.
 */
export function applyWorkoutChangesToPatternDay(
  day: ProgramDay,
  workoutExercises: ProgramExercise[],
  setsByExercise: Record<string, WorkoutSet[]>,
): ProgramDay {
  const updatedExercises: ProgramExercise[] = workoutExercises.map((wEx, idx) => {
    const sets = setsByExercise[wEx.id] ?? [];
    const doneSets = sets.filter((s) => s.isDone);
    const refSets = doneSets.length > 0 ? doneSets : sets;
    const refFirst = refSets[0];
    const refBestWeight = refSets.reduce((max, s) => {
      const w =
        s.mode === 'PAIRED_UNILATERAL_REPS'
          ? s.perSideKg ?? s.weightKg ?? 0
          : s.weightKg ?? 0;
      return Math.max(max, w);
    }, wEx.targetWeightKg ?? 0);

    const repValues = refSets
      .map((s) => s.reps ?? null)
      .filter((r): r is number => r !== null && r > 0);
    const minRep = repValues.length > 0 ? Math.min(...repValues) : wEx.targetRepsMin;
    const maxRep = repValues.length > 0 ? Math.max(...repValues) : wEx.targetRepsMax;

    const avgTime =
      refSets.length > 0
        ? Math.round(
            refSets.reduce((acc, s) => acc + (s.timeSec ?? 0), 0) / refSets.length,
          )
        : wEx.targetTimeSec;

    const restSec = refFirst?.plannedRestSec ?? wEx.restSec;

    return {
      ...wEx,
      dayId: day.id,
      position: idx + 1,
      targetSets: Math.max(1, sets.length || wEx.targetSets),
      targetWeightKg: refBestWeight > 0 ? refBestWeight : wEx.targetWeightKg ?? null,
      targetRepsMin: minRep ?? null,
      targetRepsMax: maxRep ?? minRep ?? null,
      targetTimeSec: avgTime && avgTime > 0 ? avgTime : wEx.targetTimeSec ?? null,
      executionTarget: refFirst?.executionTarget ?? wEx.executionTarget ?? 'REPS',
      laterality: refFirst?.laterality ?? wEx.laterality ?? 'BILATERAL',
      amplitude: refFirst?.amplitude ?? wEx.amplitude ?? 'FULL',
      endPauseSec: refFirst?.endPauseSec ?? wEx.endPauseSec ?? 0,
      restSec,
      timerChain: wEx.timerChain
        ? { ...wEx.timerChain, restAfterSetSec: restSec }
        : undefined,
    };
  });

  return {
    ...day,
    exercises: updatedExercises,
  };
}

export function createProgramFromWorkout(params: {
  title: string;
  description?: string;
  workoutExercises: ProgramExercise[];
  setsByExercise: Record<string, WorkoutSet[]>;
}): Program {
  const programId = `pr-custom-${Date.now()}`;
  const dayId = `${programId}-day-1`;
  const templateDay = applyWorkoutChangesToPatternDay(
    {
      id: dayId,
      programId,
      position: 1,
      nameRu: `${params.title} · День 1`,
      nameEn: `${params.title} · Day 1`,
      dayType: 'REGULAR',
      restSmallSec: 60,
      restBigSec: 120,
      exercises: [],
    },
    params.workoutExercises,
    params.setsByExercise,
  );

  return {
    id: programId,
    nameRu: params.title,
    nameEn: params.title,
    descriptionRu:
      params.description?.trim() ||
      `Пользовательский паттерн (${templateDay.exercises.length} упр.)`,
    goal: 'HYPERTROPHY',
    level: 'INTERMEDIATE',
    daysPerWeek: 1,
    durationWeeks: 6,
    isTemplate: true,
    color: '#ec4899',
    days: [templateDay],
  };
}
