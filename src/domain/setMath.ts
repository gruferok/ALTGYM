import { calculate1RM } from './calculators';
import type {
  AutofillMode,
  MeasurementMode,
  OneRmFormula,
  ProgramExercise,
  SetTag,
  SeverityLevel,
  UnitSystem,
  WorkoutSet,
} from './types';

const KG_TO_LB = 2.2046226218;

export function kgToDisplay(kg: number, unit: UnitSystem): number {
  if (unit === 'kg') return Math.round(kg * 100) / 100;
  return Math.round(kg * KG_TO_LB * 10) / 10;
}

export function displayToKg(value: number, unit: UnitSystem): number {
  if (unit === 'kg') return Math.round(value * 100) / 100;
  return Math.round((value / KG_TO_LB) * 100) / 100;
}

export interface SetComputeOptions {
  countWarmupInTonnage?: boolean;
  partialRepCoefficient?: number;
}

/**
 * Вычисляет реальный рабочий вес (workingWeightKg) и тоннаж (tonnageKg)
 * для любого из 9 режимов учёта подхода (ALTGYM spec §06-1.2 и §06-1.5).
 */
export function computeWorkingWeightAndTonnage(
  set: Partial<WorkoutSet> & { mode: MeasurementMode; tag?: SetTag },
  options: SetComputeOptions = {},
): { workingWeightKg: number; tonnageKg: number; isStaticMetric: boolean } {
  const tag = set.tag ?? 'N';
  const countWarmup = options.countWarmupInTonnage ?? false;
  const partialCoeff = options.partialRepCoefficient ?? 0.5;

  const baseReps = Math.max(0, set.reps ?? 0);
  const partialReps = tag === 'P' ? Math.max(0, set.repsPartial ?? 0) : 0;
  const effectiveReps = baseReps + partialReps * partialCoeff;
  const lat = set.laterality;
  const isTimedOverride = set.executionTarget === 'TIME';
  const timeSec = Math.max(0, set.timeSec ?? 0);

  let workingWeightKg = 0;
  let tonnageKg = 0;
  let isStaticMetric = isTimedOverride;

  switch (set.mode) {
    case 'WEIGHT_REPS': {
      workingWeightKg = Math.max(0, set.weightKg ?? 0);
      if (lat === 'UNILATERAL_SEQ' || lat === 'ALTERNATING') {
        const left = Math.max(0, set.repsLeft ?? 0);
        const right = Math.max(0, set.repsRight ?? 0);
        const uniReps = left + right > 0 ? left + right : effectiveReps * (lat === 'ALTERNATING' ? 2 : 1);
        tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * uniReps;
      } else {
        tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      }
      break;
    }
    case 'BW_ADDED_REPS': {
      const bw = Math.max(0, set.bodyweightSnapshotKg ?? 0);
      const added = Math.max(0, set.addedKg ?? 0);
      workingWeightKg = bw + added;
      tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      break;
    }
    case 'BW_ASSISTED_REPS': {
      const bw = Math.max(0, set.bodyweightSnapshotKg ?? 0);
      const assist = Math.max(0, set.assistKg ?? 0);
      workingWeightKg = Math.max(0, bw - assist);
      tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      break;
    }
    case 'REPS_ONLY': {
      const bw = Math.max(0, set.bodyweightSnapshotKg ?? 0);
      const k = Math.max(0, set.bwCoefficientPct ?? 0);
      workingWeightKg = (bw * k) / 100;
      tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      break;
    }
    case 'PAIRED_UNILATERAL_REPS': {
      const perSide = Math.max(0, set.perSideKg ?? set.weightKg ?? 0);
      if (lat === 'BILATERAL' || (!lat && set.isPaired !== false && (set.side === 'BOTH' || set.side == null))) {
        workingWeightKg = 2 * perSide;
        tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      } else if (lat === 'ALTERNATING') {
        workingWeightKg = perSide;
        const left = Math.max(0, set.repsLeft ?? 0);
        const right = Math.max(0, set.repsRight ?? 0);
        const totalAltReps = left + right > 0 ? left + right : effectiveReps * 2;
        tonnageKg = isTimedOverride ? perSide * timeSec : perSide * totalAltReps;
      } else if (lat === 'SINGLE_LEFT' || lat === 'SINGLE_RIGHT') {
        workingWeightKg = perSide;
        const singleReps =
          lat === 'SINGLE_LEFT'
            ? Math.max(0, set.repsLeft ?? effectiveReps)
            : Math.max(0, set.repsRight ?? effectiveReps);
        tonnageKg = isTimedOverride ? perSide * timeSec : perSide * singleReps;
      } else {
        // UNILATERAL_SEQ or legacy unilateral
        workingWeightKg = perSide;
        const left = Math.max(0, set.repsLeft ?? 0);
        const right = Math.max(0, set.repsRight ?? 0);
        const totalUniReps = left + right > 0 ? left + right : effectiveReps;
        tonnageKg = isTimedOverride ? perSide * timeSec : perSide * totalUniReps;
      }
      break;
    }
    case 'PLATES_BASE_REPS': {
      const baseMachine = Math.max(0, set.baseMachineKg ?? 0);
      const platesSum = (set.platesPerSideKg ?? []).reduce((a, b) => a + b, 0);
      workingWeightKg = baseMachine + 2 * platesSum;
      tonnageKg = isTimedOverride ? workingWeightKg * timeSec : workingWeightKg * effectiveReps;
      break;
    }
    case 'TIME': {
      isStaticMetric = true;
      const bw = Math.max(0, set.bodyweightSnapshotKg ?? 0);
      const k = Math.max(0, set.bwCoefficientPct ?? 0);
      const loadedWeight = Math.max(0, set.weightKg ?? 0);
      workingWeightKg = loadedWeight > 0 ? loadedWeight : k > 0 ? (bw * k) / 100 : 0;
      tonnageKg = workingWeightKg > 0 ? workingWeightKg * timeSec : 0;
      break;
    }
    case 'DISTANCE_TIME': {
      workingWeightKg = 0;
      tonnageKg = 0;
      break;
    }
    case 'WEIGHT_DISTANCE_TIME': {
      const perHand = Math.max(0, set.perSideKg ?? set.weightKg ?? 0);
      workingWeightKg = set.isPaired !== false ? 2 * perHand : perHand;
      const dist = Math.max(0, set.distanceM ?? 0);
      tonnageKg = workingWeightKg * dist; // кг·м
      break;
    }
  }

  const microPhases = set.microPhases ?? [];
  if (microPhases.length > 0 && !(tag === 'W' && !countWarmup)) {
    for (const phase of microPhases) {
      const pw = Math.max(0, phase.weightKg);
      if (phase.kind === 'HOLD') {
        tonnageKg += pw * Math.max(1, phase.timeSec ?? 15);
      } else {
        const mult = phase.kind === 'PARTIAL' ? partialCoeff : 1;
        tonnageKg += pw * Math.max(0, phase.reps ?? 0) * mult;
      }
    }
  }

  if (tag === 'W' && !countWarmup) {
    tonnageKg = 0;
  }

  return {
    workingWeightKg: Math.round(workingWeightKg * 100) / 100,
    tonnageKg: Math.round(tonnageKg * 100) / 100,
    isStaticMetric,
  };
}

/**
 * Разрешение цветовой точки тяжести подхода (ALTGYM spec §06-1.5):
 * Приоритет: ручной override → тег подхода (W/F/X) → RPE → % от рекорда → WORKING.
 */
export function resolveSeverity(params: {
  tag: SetTag;
  rpe?: number | null;
  workingWeightKg: number;
  reps?: number | null;
  best1RmKg?: number | null;
  formula?: OneRmFormula;
  severityOverride?: SeverityLevel | null;
}): SeverityLevel {
  if (params.severityOverride) return params.severityOverride;
  if (params.tag === 'W') return 'WARMUP';
  if (params.tag === 'F') return 'FEEDER';
  if (params.tag === 'X') return 'LIMIT';

  if (params.rpe != null) {
    if (params.rpe >= 9.5) return 'LIMIT';
    if (params.rpe >= 8.5) return 'HARD';
    if (params.rpe >= 7.0) return 'WORKING';
    return 'EASY';
  }

  if (
    params.best1RmKg &&
    params.best1RmKg > 0 &&
    params.workingWeightKg > 0
  ) {
    const est1Rm =
      params.reps && params.reps > 1
        ? calculate1RM(params.workingWeightKg, params.reps, params.formula ?? 'epley')
        : params.workingWeightKg;
    if (est1Rm > params.best1RmKg) return 'LIMIT';
    const pct = (params.workingWeightKg / params.best1RmKg) * 100;
    if (pct >= 95) return 'LIMIT';
    if (pct >= 85) return 'HARD';
    if (pct >= 70) return 'WORKING';
    return 'EASY';
  }

  return 'WORKING';
}

export interface AutofillValues {
  weightKg: number | null;
  reps: number | null;
  platesPerSideKg: number[] | null;
  assistKg: number | null;
  addedKg: number | null;
  source: AutofillMode;
}

/**
 * Автоподстановка значений подхода по цепочке fallback A → B → C → D (ALTGYM spec §06-1.4)
 */
export function resolveAutofill(params: {
  preferredMode: AutofillMode;
  lastProgramSet?: WorkoutSet | null;
  lastAnySet?: WorkoutSet | null;
  programExercise?: ProgramExercise | null;
}): AutofillValues {
  const { preferredMode, lastProgramSet, lastAnySet, programExercise } = params;

  const order: AutofillMode[] = (() => {
    switch (preferredMode) {
      case 'LAST_PROGRAM_WORKOUT':
        return ['LAST_PROGRAM_WORKOUT', 'LAST_EXERCISE_ANY', 'PROGRAM_PLAN', 'EMPTY'];
      case 'LAST_EXERCISE_ANY':
        return ['LAST_EXERCISE_ANY', 'PROGRAM_PLAN', 'EMPTY'];
      case 'PROGRAM_PLAN':
        return ['PROGRAM_PLAN', 'EMPTY'];
      case 'EMPTY':
        return ['EMPTY'];
    }
  })();

  for (const mode of order) {
    if (mode === 'LAST_PROGRAM_WORKOUT' && lastProgramSet) {
      return {
        weightKg: lastProgramSet.weightKg ?? lastProgramSet.workingWeightKg ?? null,
        reps: lastProgramSet.reps ?? null,
        platesPerSideKg: lastProgramSet.platesPerSideKg ?? null,
        assistKg: lastProgramSet.assistKg ?? null,
        addedKg: lastProgramSet.addedKg ?? null,
        source: mode,
      };
    }
    if (mode === 'LAST_EXERCISE_ANY' && lastAnySet) {
      return {
        weightKg: lastAnySet.weightKg ?? lastAnySet.workingWeightKg ?? null,
        reps: lastAnySet.reps ?? null,
        platesPerSideKg: lastAnySet.platesPerSideKg ?? null,
        assistKg: lastAnySet.assistKg ?? null,
        addedKg: lastAnySet.addedKg ?? null,
        source: mode,
      };
    }
    if (mode === 'PROGRAM_PLAN' && programExercise) {
      return {
        weightKg: programExercise.targetWeightKg ?? null,
        reps: programExercise.targetRepsMin ?? programExercise.targetRepsMax ?? null,
        platesPerSideKg: null,
        assistKg: null,
        addedKg: null,
        source: mode,
      };
    }
  }

  return {
    weightKg: null,
    reps: null,
    platesPerSideKg: null,
    assistKg: null,
    addedKg: null,
    source: 'EMPTY',
  };
}
