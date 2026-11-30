import { computeExtraActivityImpact } from './recovery';
import type {
  AdaptiveNutritionTargets,
  AthleteAdaptationProfile,
  CnsOverloadReport,
  ExtraActivityLog,
  SleepLog,
  SpaTemplate,
  WorkoutHistoryEntry,
  WorkoutSet,
} from './types';

export interface SmartAutofillSuggestion {
  exerciseId: string;
  suggestedWeightKg: number | null;
  suggestedReps: number | null;
  suggestedTimeSec: number | null;
  suggestedRpe: number;
  reasonRu: string;
  mode: 'PROGRESS' | 'MAINTAIN' | 'DELOAD';
}

/**
 * Умное автозаполнение и шаг прогрессии (GymUp+):
 * анализирует последний выполненный подход из локальной истории и текущую готовность ЦНС.
 */
export function suggestSmartProgression(params: {
  exerciseId: string;
  weightStepKg: number;
  history: WorkoutHistoryEntry[];
  cnsReport: Pick<CnsOverloadReport, 'cnsOverloadPct' | 'readinessScore'>;
  currentSet: WorkoutSet;
}): SmartAutofillSuggestion {
  const { exerciseId, weightStepKg, history, cnsReport, currentSet } = params;

  const pastSets: Array<WorkoutSet & { exerciseId?: string }> = [];
  for (const h of history) {
    for (const s of h.setsSnapshot) {
      if (s.exerciseId === exerciseId && s.isDone && s.tag !== 'W') {
        pastSets.push(s);
      }
    }
  }

  const refSet = pastSets[0];
  const baseWeight =
    refSet?.mode === 'PAIRED_UNILATERAL_REPS'
      ? refSet.perSideKg ?? refSet.weightKg ?? currentSet.perSideKg ?? currentSet.weightKg ?? 0
      : refSet?.weightKg ?? currentSet.weightKg ?? 0;
  const baseReps = refSet?.reps ?? currentSet.reps ?? 10;
  const baseTime = refSet?.timeSec ?? currentSet.timeSec ?? 45;
  const baseRpe = refSet?.rpe ?? currentSet.rpe ?? 8.5;

  if (cnsReport.cnsOverloadPct >= 100 || cnsReport.readinessScore < 45) {
    const step = Math.max(1, weightStepKg);
    const reducedWeight =
      baseWeight > step ? Math.max(0, Math.round((baseWeight - step) * 100) / 100) : baseWeight;
    return {
      exerciseId,
      suggestedWeightKg: reducedWeight,
      suggestedReps: baseReps,
      suggestedTimeSec: baseTime,
      suggestedRpe: Math.max(6.5, Math.round((baseRpe - 1) * 2) / 2),
      reasonRu: `ЦНС загружена на ${cnsReport.cnsOverloadPct}%: снижен вес (-${step} кг) и целевой RPE для защиты от перетрена.`,
      mode: 'DELOAD',
    };
  }

  if (cnsReport.readinessScore >= 65 && refSet && baseRpe <= 8.5) {
    if (currentSet.executionTarget === 'TIME' || currentSet.mode === 'TIME') {
      return {
        exerciseId,
        suggestedWeightKg: baseWeight,
        suggestedReps: baseReps,
        suggestedTimeSec: baseTime + 5,
        suggestedRpe: Math.min(9.5, baseRpe + 0.5),
        reasonRu: `Готовность ${cnsReport.readinessScore}/100: добавлено +5 сек статики к прошлой сессии.`,
        mode: 'PROGRESS',
      };
    }

    const canAddWeight = baseReps >= 10;
    const nextWeight = canAddWeight
      ? Math.round((baseWeight + weightStepKg) * 100) / 100
      : baseWeight;
    const nextReps = canAddWeight ? Math.max(8, baseReps - 1) : baseReps + 1;
    return {
      exerciseId,
      suggestedWeightKg: nextWeight,
      suggestedReps: nextReps,
      suggestedTimeSec: baseTime,
      suggestedRpe: Math.min(9, baseRpe),
      reasonRu: canAddWeight
        ? `Готовность ${cnsReport.readinessScore}/100: прогрессия +${weightStepKg} кг от прошлой тренировки.`
        : `Готовность ${cnsReport.readinessScore}/100: +1 повтор к прошлому результату.`,
      mode: 'PROGRESS',
    };
  }

  return {
    exerciseId,
    suggestedWeightKg: baseWeight,
    suggestedReps: baseReps,
    suggestedTimeSec: baseTime,
    suggestedRpe: baseRpe,
    reasonRu: refSet
      ? 'Подстановка точных рабочих значений из прошлой сессии без форсирования.'
      : 'Сохранены плановые параметры подхода.',
    mode: 'MAINTAIN',
  };
}

export interface DailyCnsPoint {
  dateLabel: string;
  acuteLoadAu: number;
  cnsOverloadPct: number;
  readinessScore: number;
}

/**
 * Строит 14-дневный тренд ЦНС и автоматически калибрует профиль адаптации атлета.
 */
export function computeCnsTrendAndAutoProfile(params: {
  history: WorkoutHistoryEntry[];
  todayLoadAu: number;
  todayCnsPct: number;
  todayReadiness: number;
  activities: ExtraActivityLog[];
  sleepLogs: SleepLog[];
  currentProfile: AthleteAdaptationProfile;
}): {
  points: DailyCnsPoint[];
  suggestedProfile: AthleteAdaptationProfile;
} {
  const { history, todayLoadAu, todayCnsPct, todayReadiness, activities, currentProfile } = params;

  const sortedHist = [...history].sort((a, b) => a.finishedAt - b.finishedAt).slice(-13);
  const points: DailyCnsPoint[] = sortedHist.map((h, idx) => {
    const d = new Date(h.finishedAt);
    const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      dateLabel: label || `Д${idx + 1}`,
      acuteLoadAu: h.physiologicalLoad,
      cnsOverloadPct: h.cnsOverloadPct,
      readinessScore: Math.max(15, Math.min(100, 108 - Math.round(h.cnsOverloadPct * 0.72))),
    };
  });

  points.push({
    dateLabel: 'Сегодня',
    acuteLoadAu: Math.round(todayLoadAu),
    cnsOverloadPct: todayCnsPct,
    readinessScore: todayReadiness,
  });

  // Auto-calibrate adaptation scores from accumulated chronic workouts + thermal/hypoxia exposure
  const avgHistLoad =
    sortedHist.length > 0
      ? sortedHist.reduce((s, h) => s + h.physiologicalLoad, 0) / sortedHist.length
      : currentProfile.chronicBaselineLoadAu;

  let thermalExp = 0;
  let hypoxiaExp = 0;
  for (const act of activities) {
    const imp = computeExtraActivityImpact(act, currentProfile);
    thermalExp += imp.thermalContrastAu;
    hypoxiaExp += imp.hypoxicLoadAu;
  }

  const nextCnsLvl = Math.min(
    10,
    Math.max(2, Math.round(4 + sortedHist.length * 0.35 + (avgHistLoad > 160 ? 1 : 0))),
  );
  const nextThermalLvl = Math.min(
    10,
    Math.max(2, Math.round(3 + Math.min(6, thermalExp / 22))),
  );
  const nextHypoxiaLvl = Math.min(
    10,
    Math.max(2, Math.round(3 + Math.min(6, hypoxiaExp / 35))),
  );

  return {
    points,
    suggestedProfile: {
      cnsAdaptationLevel: nextCnsLvl,
      thermalAdaptationLevel: nextThermalLvl,
      hypoxiaToleranceLevel: nextHypoxiaLvl,
      chronicBaselineLoadAu: Math.round(Math.max(120, Math.min(450, avgHistLoad * 0.7 + todayLoadAu * 0.3))),
    },
  };
}

/**
 * Автоматический расчёт суточной нормы КБЖУ и воды/электролитов с учётом зала, бани и гипоксики.
 */
export function computeAdaptiveNutritionTargets(params: {
  bodyweightKg?: number;
  gymLoadAu: number;
  thermalContrastAu: number;
  hypoxicTotalAu: number;
}): AdaptiveNutritionTargets {
  const bw = Math.max(45, params.bodyweightKg ?? 80);
  const gymBonusKcal = Math.round(params.gymLoadAu * 2.1);
  const thermalBonusKcal = Math.round(params.thermalContrastAu * 1.4);
  const hypoxiaBonusKcal = Math.round(params.hypoxicTotalAu * 1.8);

  const kcal = Math.round(bw * 30 + gymBonusKcal + thermalBonusKcal + hypoxiaBonusKcal);
  const proteinG = Math.round(bw * (params.gymLoadAu >= 100 ? 2.1 : 1.8));
  const fatG = Math.round(bw * 0.9);
  const carbsG = Math.max(120, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
  const waterMl = Math.round(
    bw * 35 +
      params.thermalContrastAu * 9 +
      params.gymLoadAu * 2.5 +
      params.hypoxicTotalAu * 4,
  );

  const notes: string[] = [];
  if (params.gymLoadAu >= 90) notes.push('усилены углеводы под силовой TUT');
  if (params.thermalContrastAu >= 25) notes.push('добавлены электролиты и вода под баню/купель');
  if (params.hypoxicTotalAu >= 30) notes.push('повышен гликоген под ныряние');

  return {
    kcal,
    proteinG,
    fatG,
    carbsG,
    waterMl,
    electrolyteNoteRu:
      params.thermalContrastAu >= 25
        ? 'Добавьте +1.5 г натрия и магний после бани/веера'
        : 'Стандартный водно-солевой режим',
    reasonRu:
      notes.length > 0
        ? `Пересчёт на ${bw} кг: ${notes.join(', ')}.`
        : `Базовая поддерживающая норма для ${bw} кг.`,
  };
}

export const DEFAULT_SPA_TEMPLATES: SpaTemplate[] = [
  {
    id: 'spa-tpl-sauna-contrast',
    title: 'Банный цикл 3×10 + купель + растяжка',
    description: 'Классический термальный контраст с маханием веером и декомпрессией',
    items: [
      {
        category: 'SPA_SAUNA',
        title: 'Баня 3 захода + веер',
        durationMin: 30,
        effortRpe: 8,
        temperatureC: 90,
        saunaRounds: 3,
        saunaStyle: 'FAN_WAVING',
        fanWavingMin: 12,
      },
      {
        category: 'COLD_PLUNGE',
        title: 'Купель 6°C (3 цикла)',
        durationMin: 8,
        effortRpe: 6,
        coldTempC: 6,
        coldPlungeSec: 90,
        contrastCycles: 3,
      },
      {
        category: 'STRETCHING',
        title: 'Растяжка и разгрузка позвоночника',
        durationMin: 20,
        effortRpe: 4,
        isRestorative: true,
      },
    ],
  },
  {
    id: 'spa-tpl-hypoxia-pool',
    title: 'Гипоксика в бассейне + пассивный прогрев',
    description: 'Ныряние на выдохе, ползание по дну и тёплая сауна для восстановления',
    items: [
      {
        category: 'POOL',
        title: 'Под водой на выдохе',
        durationMin: 15,
        effortRpe: 8,
        poolMode: 'UNDERWATER_EXHALE',
        underwaterMeters: 100,
        breathHoldSecAvg: 30,
      },
      {
        category: 'POOL',
        title: 'Ползание по дну бассейна',
        durationMin: 12,
        effortRpe: 9,
        poolMode: 'BOTTOM_CRAWL',
        underwaterMeters: 80,
        breathHoldSecAvg: 32,
      },
      {
        category: 'SPA_SAUNA',
        title: 'Мягкий прогрев после воды',
        durationMin: 15,
        effortRpe: 5,
        temperatureC: 75,
        saunaRounds: 2,
        saunaStyle: 'PASSIVE',
        fanWavingMin: 0,
      },
    ],
  },
];

export const INITIAL_WORKOUT_HISTORY: WorkoutHistoryEntry[] = [
  {
    id: 'hist-seed-1',
    title: 'Тяга и верх тела · Вариативный блок',
    finishedAt: Date.now() - 4 * 86400_000,
    durationSec: 3420,
    qualityScore: 81,
    physiologicalLoad: 152,
    cnsOverloadPct: 78,
    totalTonnageKg: 3920,
    totalStaticKgSec: 1800,
    completedSets: 9,
    exercisesSummary: [
      {
        exerciseId: 'ex-incline-press-db',
        exerciseNameRu: 'Жим гантелей на наклонной скамье',
        amplitudeSummary: 'Макс. стретч · пауза 1с',
        bestWorkingWeightKg: 48,
        avgRestUsedSec: 95,
        plannedRestSec: 90,
        stimulatingSets: 3.4,
      },
      {
        exerciseId: 'ex-one-arm-db-row',
        exerciseNameRu: 'Тяга гантели одной рукой в наклоне',
        amplitudeSummary: 'Л → П · полная',
        bestWorkingWeightKg: 22,
        avgRestUsedSec: 75,
        plannedRestSec: 60,
        stimulatingSets: 3.2,
      },
    ],
    setsSnapshot: [
      {
        id: 'h1-s1',
        workoutExerciseId: 'pe-demo-1',
        exerciseId: 'ex-incline-press-db',
        position: 1,
        mode: 'PAIRED_UNILATERAL_REPS',
        executionTarget: 'REPS',
        laterality: 'BILATERAL',
        amplitude: 'MAX_STRETCH',
        endPauseSec: 1,
        rpe: 8.0,
        isDone: true,
        tag: 'N',
        perSideKg: 24,
        weightKg: 24,
        reps: 11,
        plannedRestSec: 90,
        restSecUsed: 95,
        workingWeightKg: 48,
        tonnageKg: 528,
      },
      {
        id: 'h1-s2',
        workoutExerciseId: 'pe-demo-2',
        exerciseId: 'ex-one-arm-db-row',
        position: 1,
        mode: 'PAIRED_UNILATERAL_REPS',
        executionTarget: 'REPS',
        laterality: 'UNILATERAL_SEQ',
        amplitude: 'FULL',
        endPauseSec: 1,
        rpe: 8.5,
        isDone: true,
        tag: 'N',
        perSideKg: 22,
        weightKg: 22,
        reps: 10,
        repsLeft: 10,
        repsRight: 10,
        plannedRestSec: 60,
        restSecUsed: 75,
        workingWeightKg: 22,
        tonnageKg: 440,
      },
    ],
  },
  {
    id: 'hist-seed-2',
    title: 'Ноги и статика · Платформа + гипоксика',
    finishedAt: Date.now() - 2 * 86400_000,
    durationSec: 3810,
    qualityScore: 86,
    physiologicalLoad: 188,
    cnsOverloadPct: 91,
    totalTonnageKg: 5400,
    totalStaticKgSec: 5400,
    completedSets: 10,
    exercisesSummary: [
      {
        exerciseId: 'ex-leg-press-plates',
        exerciseNameRu: 'Жим ногами в платформе',
        amplitudeSummary: 'Низ амплитуды · на время 45с',
        bestWorkingWeightKg: 120,
        avgRestUsedSec: 90,
        plannedRestSec: 90,
        stimulatingSets: 3.8,
      },
    ],
    setsSnapshot: [
      {
        id: 'h2-s1',
        workoutExerciseId: 'pe-demo-3',
        exerciseId: 'ex-leg-press-plates',
        position: 1,
        mode: 'PLATES_BASE_REPS',
        executionTarget: 'TIME',
        laterality: 'BILATERAL',
        amplitude: 'PARTIAL_BOTTOM',
        endPauseSec: 0,
        rpe: 8.5,
        isDone: true,
        tag: 'N',
        baseMachineKg: 40,
        platesPerSideKg: [20, 20],
        timeSec: 45,
        plannedRestSec: 90,
        restSecUsed: 90,
        workingWeightKg: 120,
        tonnageKg: 5400,
      },
    ],
  },
];
