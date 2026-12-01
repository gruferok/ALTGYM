import { resolveSeverity } from './setMath';
import type {
  ExecutionAmplitude,
  LateralityMode,
  SetTag,
  SeverityLevel,
  WorkoutSet,
} from './types';

export type IntensityLevel = 'RECOVERY' | 'MODERATE' | 'HIGH' | 'PEAK';

export interface ZoneBreakdown {
  easy: number;
  working: number;
  hard: number;
  limit: number;
  warmup: number;
}

export interface SetPhysiologicalMetrics {
  setId: string;
  estimatedRpe: number;
  tutSec: number;
  isStatic: boolean;
  stimulatingUnits: number;
  physiologicalStrain: number;
  severity: SeverityLevel;
}

export interface WorkoutIntensityReport {
  qualityScore: number; // 0..100
  physiologicalLoad: number; // systemic strain units (AU)
  intensityLevel: IntensityLevel;
  intensityLabelRu: string;
  avgRpe: number;
  totalTutSec: number;
  dynamicTutSec: number;
  staticTutSec: number;
  effectiveStimulatingSets: number;
  rawCompletedSets: number;
  rawTonnageKg: number;
  avgRestSec: number;
  densityScore: number; // 0..100
  zones: ZoneBreakdown;
  perSet: SetPhysiologicalMetrics[];
}

const TAG_DEFAULT_RPE: Record<SetTag, number> = {
  W: 4.5,
  F: 6.5,
  N: 8.0,
  D: 9.0,
  X: 10.0,
  RP: 9.5,
  P: 8.5,
  C: 8.5,
};

function getRpeStimulusMultiplier(rpe: number, tag: SetTag): number {
  if (tag === 'W') return 0.15;
  if (rpe < 6.0) return 0.35;
  if (rpe < 7.0) return 0.65;
  if (rpe < 8.0) return 0.85;
  if (rpe < 9.0) return 1.0;
  if (rpe < 9.5) return 1.12;
  return 1.22;
}

function getAmplitudeTutBonus(amplitude?: ExecutionAmplitude): number {
  switch (amplitude) {
    case 'MAX_STRETCH':
      return 0.15;
    case 'PARTIAL_BOTTOM':
      return 0.1;
    case 'HALF':
    case 'PARTIAL_TOP':
      return -0.05;
    case 'LOCKOUT':
      return -0.08;
    case 'FULL':
    default:
      return 0;
  }
}

function getLateralityCostBonus(laterality?: LateralityMode): number {
  switch (laterality) {
    case 'UNILATERAL_SEQ':
      return 0.1;
    case 'ALTERNATING':
      return 0.08;
    case 'SINGLE_LEFT':
    case 'SINGLE_RIGHT':
      return 0.05;
    case 'BILATERAL':
    default:
      return 0;
  }
}

export function computeSetPhysiology(set: WorkoutSet): SetPhysiologicalMetrics {
  const estimatedRpe = set.rpe ?? TAG_DEFAULT_RPE[set.tag] ?? 8.0;
  const endPause = Math.max(0, set.endPauseSec ?? 0);
  const isStatic = set.executionTarget === 'TIME' || set.mode === 'TIME';

  let tutSec = 0;
  if (isStatic) {
    tutSec = Math.max(1, set.timeSec ?? 30);
  } else {
    const lat = set.laterality;
    const totalReps =
      lat === 'UNILATERAL_SEQ' || lat === 'ALTERNATING'
        ? (set.repsLeft ?? 0) + (set.repsRight ?? 0) || (set.reps ?? 0) * (lat === 'ALTERNATING' ? 2 : 1)
        : (set.reps ?? 0) + (set.tag === 'P' ? (set.repsPartial ?? 0) * 0.6 : 0);

    // ~2.8s baseline eccentric+concentric per rep + explicit end pause
    const secPerRep = 2.8 + endPause;
    tutSec = Math.round(Math.max(0, totalReps) * secPerRep);
  }

  const baseStimulus = getRpeStimulusMultiplier(estimatedRpe, set.tag);
  const ampBonus = getAmplitudeTutBonus(set.amplitude);
  const pauseBonus = Math.min(0.21, endPause * 0.07);
  const latBonus = getLateralityCostBonus(set.laterality);

  // Micro-phases (drop-sets, rest-pause, cluster, end holds) amplify TUT & effective stimulus
  let microTutSec = 0;
  let microStimulus = 0;
  let microStrain = 0;
  for (const mp of set.microPhases ?? []) {
    if (mp.kind === 'HOLD') {
      const sec = Math.max(1, mp.timeSec ?? 15);
      microTutSec += sec;
      microStimulus += Math.min(0.45, sec / 45);
      microStrain += sec * 0.85 * (1 + Math.log10(1 + Math.max(0, mp.weightKg) / 20) * 0.3);
    } else {
      const mpReps = Math.max(0, mp.reps ?? 0);
      const sec = Math.round(mpReps * 2.4);
      microTutSec += sec;
      microStimulus +=
        mp.kind === 'DROP'
          ? 0.32
          : mp.kind === 'REST_PAUSE'
            ? 0.38
            : 0.2;
      microStrain += sec * 0.92 * (1 + Math.log10(1 + Math.max(0, mp.weightKg) / 20) * 0.32);
    }
  }
  tutSec += microTutSec;

  // Static holds >= 20s under load carry meaningful mechanical/metabolic tension
  const staticTutorFactor = isStatic ? Math.min(1.35, Math.max(0.65, tutSec / 35)) : 1.0;

  const stimulatingUnits =
    set.tag === 'W'
      ? 0.15
      : Math.round(
          (Math.max(0.2, (baseStimulus + ampBonus + pauseBonus + latBonus) * staticTutorFactor) +
            microStimulus) *
            100,
        ) / 100;

  // Physiological strain blends TUT (minutes), RPE intensity curve, and rest compression
  const rpeIntensityFactor = Math.pow(estimatedRpe / 10, 1.85);
  const loadFactor = set.workingWeightKg > 0 ? 1 + Math.log10(1 + set.workingWeightKg / 20) * 0.35 : 1.0;
  const physiologicalStrain =
    Math.round(
      (Math.max(0, tutSec - microTutSec) *
        rpeIntensityFactor *
        loadFactor *
        (set.tag === 'W' ? 0.35 : 1.0) +
        microStrain) *
        10,
    ) / 10;

  const severity = resolveSeverity({
    tag: set.tag,
    rpe: estimatedRpe,
    workingWeightKg: set.workingWeightKg,
    reps: set.reps,
    severityOverride: set.severityOverride,
  });

  return {
    setId: set.id,
    estimatedRpe,
    tutSec,
    isStatic,
    stimulatingUnits,
    physiologicalStrain,
    severity,
  };
}

/**
 * Рассчитывает индекс качества тренировки и физиологической интенсивности для организма,
 * учитывая статику, время под нагрузкой (TUT), RPE/отказ, амплитуду, паузы и фактический отдых.
 */
export function computeWorkoutIntensityReport(sets: WorkoutSet[]): WorkoutIntensityReport {
  const completed = sets.filter((s) => s.isDone);
  if (completed.length === 0) {
    return {
      qualityScore: 0,
      physiologicalLoad: 0,
      intensityLevel: 'RECOVERY',
      intensityLabelRu: 'Нет выполненных подходов',
      avgRpe: 0,
      totalTutSec: 0,
      dynamicTutSec: 0,
      staticTutSec: 0,
      effectiveStimulatingSets: 0,
      rawCompletedSets: 0,
      rawTonnageKg: 0,
      avgRestSec: 0,
      densityScore: 0,
      zones: { easy: 0, working: 0, hard: 0, limit: 0, warmup: 0 },
      perSet: [],
    };
  }

  const perSet = completed.map(computeSetPhysiology);
  const zones: ZoneBreakdown = { easy: 0, working: 0, hard: 0, limit: 0, warmup: 0 };

  let dynamicTutSec = 0;
  let staticTutSec = 0;
  let effectiveStimulatingSets = 0;
  let totalStrain = 0;
  let workingRpeSum = 0;
  let workingCount = 0;
  let rawTonnageKg = 0;
  let restSum = 0;
  let restCount = 0;

  for (let i = 0; i < completed.length; i++) {
    const s = completed[i];
    const m = perSet[i];

    if (m.isStatic) staticTutSec += m.tutSec;
    else {
      dynamicTutSec += m.tutSec;
      rawTonnageKg += s.tonnageKg;
    }

    effectiveStimulatingSets += m.stimulatingUnits;
    totalStrain += m.physiologicalStrain;

    if (s.tag !== 'W') {
      workingRpeSum += m.estimatedRpe;
      workingCount++;
    }

    if (s.restSecUsed != null && s.restSecUsed > 0) {
      restSum += s.restSecUsed + (s.intraRestSec ?? 0);
      restCount++;
    } else if (s.plannedRestSec != null && s.plannedRestSec > 0) {
      restSum += s.plannedRestSec;
      restCount++;
    }

    switch (m.severity) {
      case 'WARMUP':
      case 'FEEDER':
        zones.warmup++;
        break;
      case 'EASY':
        zones.easy++;
        break;
      case 'WORKING':
        zones.working++;
        break;
      case 'HARD':
        zones.hard++;
        break;
      case 'LIMIT':
        zones.limit++;
        break;
    }
  }

  const totalTutSec = dynamicTutSec + staticTutSec;
  const avgRpe = workingCount > 0 ? Math.round((workingRpeSum / workingCount) * 10) / 10 : 5.0;
  const avgRestSec = restCount > 0 ? Math.round(restSum / restCount) : 90;

  // Density: ratio of work TUT to total cycle time (TUT + rest)
  const avgTutPerSet = totalTutSec / completed.length;
  const densityRatio = avgTutPerSet / Math.max(15, avgTutPerSet + avgRestSec);
  const densityScore = Math.round(Math.min(100, densityRatio * 240));

  // Quality score (0..100): rewards productive RPE (7.5-9.5), stimulating volume, controlled TUT & density
  const rpeTargetQuality =
    avgRpe >= 7.5 && avgRpe <= 9.5
      ? 40
      : avgRpe > 9.5
        ? 36
        : Math.max(10, Math.round((avgRpe / 7.5) * 40));
  const stimulusProgress = Math.min(35, Math.round((effectiveStimulatingSets / 6) * 35));
  const densityComponent = Math.round((densityScore / 100) * 25);
  const qualityScore = Math.min(100, rpeTargetQuality + stimulusProgress + densityComponent);

  const physiologicalLoad = Math.round(totalStrain);

  let intensityLevel: IntensityLevel = 'MODERATE';
  let intensityLabelRu = 'Умеренная нагрузка';
  if (avgRpe >= 9.2 || (zones.limit >= 2 && physiologicalLoad >= 180)) {
    intensityLevel = 'PEAK';
    intensityLabelRu = 'Пиковая · Высокий стресс ЦНС';
  } else if (avgRpe >= 8.0 || physiologicalLoad >= 120) {
    intensityLevel = 'HIGH';
    intensityLabelRu = 'Высокая · Выраженный стимул';
  } else if (avgRpe < 6.8 && physiologicalLoad < 65) {
    intensityLevel = 'RECOVERY';
    intensityLabelRu = 'Восстановительная / Тонизирующая';
  }

  return {
    qualityScore,
    physiologicalLoad,
    intensityLevel,
    intensityLabelRu,
    avgRpe,
    totalTutSec,
    dynamicTutSec,
    staticTutSec,
    effectiveStimulatingSets: Math.round(effectiveStimulatingSets * 10) / 10,
    rawCompletedSets: completed.length,
    rawTonnageKg: Math.round(rawTonnageKg),
    avgRestSec,
    densityScore,
    zones,
    perSet,
  };
}
