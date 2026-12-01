import type {
  ActivityImpactBreakdown,
  AthleteAdaptationProfile,
  CnsOverloadReport,
  CnsOverloadStatus,
  ExtraActivityLog,
  SleepLog,
} from './types';

export const DEFAULT_ADAPTATION_PROFILE: AthleteAdaptationProfile = {
  cnsAdaptationLevel: 6,
  thermalAdaptationLevel: 5,
  hypoxiaToleranceLevel: 5,
  chronicBaselineLoadAu: 180,
};

export const EXTRA_CATEGORY_LABELS: Record<ExtraActivityLog['category'], string> = {
  SPA_SAUNA: 'Баня / Сауна',
  POOL: 'Бассейн и ныряние',
  COLD_PLUNGE: 'Купель / Контраст',
  STRETCHING: 'Растяжка и мобильность',
  CUSTOM: 'Кастомное упражнение',
};

export const POOL_MODE_LABELS: Record<NonNullable<ExtraActivityLog['poolMode']>, string> = {
  SWIM_FREESTYLE: 'Обычное плавание',
  UNDERWATER_INHALE: 'Под водой на вдохе',
  UNDERWATER_EXHALE: 'Под водой на выдохе (гипоксика)',
  BOTTOM_CRAWL: 'Ползание по дну',
};

export const SAUNA_STYLE_LABELS: Record<NonNullable<ExtraActivityLog['saunaStyle']>, string> = {
  PASSIVE: 'Спокойный прогрев',
  FAN_WAVING: 'Махание веером (парение)',
  BROOM_STEAM: 'Парение с веником',
};

export function computeExtraActivityImpact(
  activity: ExtraActivityLog,
  profile: AthleteAdaptationProfile = DEFAULT_ADAPTATION_PROFILE,
): ActivityImpactBreakdown {
  const rpeFactor = Math.max(0.25, activity.effortRpe / 7);
  const thermalDamp = 1 - (Math.min(10, Math.max(1, profile.thermalAdaptationLevel)) - 1) * 0.045;
  const hypoxiaDamp = 1 - (Math.min(10, Math.max(1, profile.hypoxiaToleranceLevel)) - 1) * 0.045;

  let cnsStressAu = 0;
  let hypoxicLoadAu = 0;
  let thermalContrastAu = 0;
  let recoveryCreditAu = 0;

  switch (activity.category) {
    case 'SPA_SAUNA': {
      const temp = activity.temperatureC ?? 85;
      const rounds = Math.max(1, activity.saunaRounds ?? 2);
      const fanMin = Math.max(0, activity.fanWavingMin ?? 0);
      const tempFactor = Math.max(0.7, (temp - 55) / 35);
      const passiveMin = Math.max(0, activity.durationMin - fanMin);

      const styleBonus =
        activity.saunaStyle === 'FAN_WAVING'
          ? 1.45
          : activity.saunaStyle === 'BROOM_STEAM'
            ? 1.25
            : 1.0;

      // Махание веером в жаре даёт реальную симпатическую/сердечно-сосудистую нагрузку
      const fanStress = fanMin * 2.5 * tempFactor * rpeFactor * thermalDamp;
      const baseHeatStress = passiveMin * 0.75 * tempFactor * styleBonus * thermalDamp;
      cnsStressAu = Math.round((fanStress + baseHeatStress) * 10) / 10;

      thermalContrastAu = Math.round(rounds * tempFactor * 12 * 10) / 10;
      // Умеренная баня (до 3 заходов, без экстремального махания) даёт восстановительный профит
      const gentleRatio = rounds <= 3 && fanMin <= 10 ? 1.0 : 0.45;
      recoveryCreditAu = Math.round(Math.min(28, passiveMin * 0.65 * gentleRatio) * 10) / 10;
      break;
    }

    case 'POOL': {
      const mode = activity.poolMode ?? 'SWIM_FREESTYLE';
      const underwaterM = Math.max(0, activity.underwaterMeters ?? 0);
      const holdSec = Math.max(0, activity.breathHoldSecAvg ?? 0);

      if (mode === 'SWIM_FREESTYLE') {
        cnsStressAu = Math.round(activity.durationMin * 0.85 * rpeFactor * 10) / 10;
        if (activity.effortRpe <= 6) {
          recoveryCreditAu = Math.round(Math.min(26, activity.durationMin * 0.55) * 10) / 10;
        }
      } else {
        const modeMultiplier =
          mode === 'BOTTOM_CRAWL' ? 1.85 : mode === 'UNDERWATER_EXHALE' ? 1.65 : 1.15;
        const apneaUnit =
          underwaterM > 0 ? underwaterM * 0.65 : activity.durationMin * 3.2;
        const holdFactor = holdSec > 0 ? Math.max(0.8, holdSec / 30) : 1.0;

        hypoxicLoadAu =
          Math.round(apneaUnit * modeMultiplier * holdFactor * hypoxiaDamp * 10) / 10;
        cnsStressAu =
          Math.round((hypoxicLoadAu * 0.72 + activity.durationMin * 0.45 * rpeFactor) * 10) / 10;
      }
      break;
    }

    case 'COLD_PLUNGE': {
      const temp = activity.coldTempC ?? 6;
      const sec = Math.max(15, activity.coldPlungeSec ?? activity.durationMin * 60);
      const cycles = Math.max(1, activity.contrastCycles ?? 2);
      const coldSeverity = Math.max(0.6, (16 - temp) / 10);

      thermalContrastAu = Math.round(cycles * (sec / 45) * coldSeverity * 14 * 10) / 10;
      // Острый симпатический всплеск холода
      cnsStressAu = Math.round(thermalContrastAu * 0.55 * thermalDamp * 10) / 10;
      // Вагусный отскок после короткой купели (<= 3 мин)
      recoveryCreditAu =
        sec <= 240 ? Math.round(Math.min(24, cycles * 6.5) * 10) / 10 : 4;
      break;
    }

    case 'STRETCHING': {
      cnsStressAu = Math.round(activity.durationMin * 0.22 * rpeFactor * 10) / 10;
      recoveryCreditAu =
        Math.round(Math.min(34, activity.durationMin * 0.95 * (activity.effortRpe <= 7 ? 1.1 : 0.75)) * 10) /
        10;
      break;
    }

    case 'CUSTOM':
    default: {
      if (activity.isRestorative) {
        cnsStressAu = Math.round(activity.durationMin * 0.3 * rpeFactor * 10) / 10;
        recoveryCreditAu = Math.round(Math.min(30, activity.durationMin * 0.8) * 10) / 10;
      } else {
        cnsStressAu = Math.round(activity.durationMin * 1.15 * rpeFactor * 10) / 10;
      }
      break;
    }
  }

  return {
    id: activity.id,
    title: activity.title,
    category: activity.category,
    cnsStressAu,
    hypoxicLoadAu,
    thermalContrastAu,
    recoveryCreditAu,
  };
}

export function computeSleepRecoveryScore(sleepLogs: SleepLog[]): {
  sleepRecoveryAu: number;
  postWorkoutNapBonusAu: number;
  totalSleepMin: number;
} {
  let sleepRecoveryAu = 0;
  let postWorkoutNapBonusAu = 0;
  let totalSleepMin = 0;

  for (const log of sleepLogs) {
    totalSleepMin += Math.max(0, log.durationMin);
    const qualityMult = Math.max(0.4, Math.min(1.25, log.qualityRating / 8));
    const awakePenalty = Math.max(0.7, 1 - (log.awakenings ?? 0) * 0.06);

    if (log.type === 'NIGHT') {
      // 480 мин (8 ч) эталонного ночного сна даёт ~130 AU восстановления
      sleepRecoveryAu += log.durationMin * 0.27 * qualityMult * awakePenalty;
    } else if (log.type === 'NAP_POST_WORKOUT') {
      // Короткий/глубокий сон после тренировки (оптимум 20..90 мин) даёт усиленный сброс напряжения ЦНС
      const delayFactor =
        log.postWorkoutDelayMin != null && log.postWorkoutDelayMin <= 120 ? 1.18 : 1.0;
      const napPoints = Math.min(55, log.durationMin * 0.48 * qualityMult * delayFactor);
      sleepRecoveryAu += napPoints;
      postWorkoutNapBonusAu += napPoints * 0.35;
    } else {
      sleepRecoveryAu += Math.min(40, log.durationMin * 0.36 * qualityMult);
    }
  }

  return {
    sleepRecoveryAu: Math.round(sleepRecoveryAu * 10) / 10,
    postWorkoutNapBonusAu: Math.round(postWorkoutNapBonusAu * 10) / 10,
    totalSleepMin,
  };
}

/**
 * Рассчитывает перегрузку ЦНС с учётом тренировки в зале, СПА/бассейна/гипоксики/растяжки,
 * постоянного и дневного сна, а также накопленной адаптации организма.
 */
export function computeCnsOverloadAndAdaptation(params: {
  gymLoadAu: number;
  activities: ExtraActivityLog[];
  sleepLogs: SleepLog[];
  profile?: AthleteAdaptationProfile;
}): CnsOverloadReport {
  const profile = params.profile ?? DEFAULT_ADAPTATION_PROFILE;
  const activityBreakdown = params.activities.map((a) =>
    computeExtraActivityImpact(a, profile),
  );

  const spaAndExtraStressAu =
    Math.round(activityBreakdown.reduce((s, x) => s + x.cnsStressAu, 0) * 10) / 10;
  const hypoxicTotalAu =
    Math.round(activityBreakdown.reduce((s, x) => s + x.hypoxicLoadAu, 0) * 10) / 10;
  const thermalContrastAu =
    Math.round(activityBreakdown.reduce((s, x) => s + x.thermalContrastAu, 0) * 10) / 10;
  const activityRecoveryAu =
    Math.round(activityBreakdown.reduce((s, x) => s + x.recoveryCreditAu, 0) * 10) / 10;

  const { sleepRecoveryAu, postWorkoutNapBonusAu } = computeSleepRecoveryScore(
    params.sleepLogs,
  );

  // Адаптационный буфер: чем выше адаптация и привычная базовая нагрузка, тем выше порог перегрузки ЦНС
  const cnsCapacityAu =
    95 +
    profile.cnsAdaptationLevel * 18 +
    Math.min(110, profile.chronicBaselineLoadAu * 0.25);

  const adaptationBufferAu = Math.round((cnsCapacityAu - 95) * 0.38 * 10) / 10;

  const totalAcuteLoadAu = Math.round((params.gymLoadAu + spaAndExtraStressAu) * 10) / 10;
  const totalRecoveryAu =
    Math.round((sleepRecoveryAu + activityRecoveryAu + adaptationBufferAu) * 10) / 10;

  // Баланс между острым стрессом (зал + баня/веер + гипоксика) и восстановительной ёмкостью
  const netLoadAu = Math.round((totalAcuteLoadAu - totalRecoveryAu * 0.68) * 10) / 10;
  const cnsOverloadPct = Math.max(
    0,
    Math.round((totalAcuteLoadAu / Math.max(80, cnsCapacityAu * 0.72 + sleepRecoveryAu * 0.55)) * 100),
  );

  const readinessScore = Math.max(
    5,
    Math.min(100, Math.round(108 - cnsOverloadPct * 0.72 + (postWorkoutNapBonusAu > 0 ? 5 : 0))),
  );

  const adaptationIndex = Math.min(
    100,
    Math.round(
      ((profile.cnsAdaptationLevel +
        profile.thermalAdaptationLevel +
        profile.hypoxiaToleranceLevel) /
        30) *
        75 +
        Math.min(25, (thermalContrastAu + hypoxicTotalAu) * 0.25),
    ),
  );

  let status: CnsOverloadStatus = 'OPTIMAL';
  let statusLabelRu = 'Оптимум · Высокая адаптация';
  let recommendationRu =
    'ЦНС сбалансирована: текущий объём в зале, СПА и сон дают чистый адаптационный прогресс.';

  if (cnsOverloadPct >= 115) {
    status = 'OVERLOADED';
    statusLabelRu = 'Перегрузка ЦНС';
    recommendationRu =
      'Острая нагрузка превысила адаптационный буфер. Добавьте дневной сон (30–60 мин), исключите отказные подходы, махание веером и ныряние на выдохе.';
  } else if (cnsOverloadPct >= 95) {
    status = 'PRE_OVERLOAD';
    statusLabelRu = 'Предперегрузка ЦНС';
    recommendationRu =
      'ЦНС на границе ёмкости. Рекомендуется сон после тренировки (25–45 мин), мягкая растяжка и снижение гипоксической задержки дыхания.';
  } else if (cnsOverloadPct >= 72) {
    status = 'PRODUCTIVE_STRAIN';
    statusLabelRu = 'Рабочее напряжение';
    recommendationRu =
      'Хороший тренировочный и термально-гипоксический стимул. Поддержите восстановление ночным сном 7.5–8.5 ч.';
  }

  return {
    gymLoadAu: Math.round(params.gymLoadAu * 10) / 10,
    spaAndExtraStressAu,
    hypoxicTotalAu,
    thermalContrastAu,
    totalAcuteLoadAu,
    sleepRecoveryAu,
    postWorkoutNapBonusAu,
    activityRecoveryAu,
    adaptationBufferAu,
    totalRecoveryAu,
    netLoadAu,
    cnsOverloadPct,
    readinessScore,
    adaptationIndex,
    status,
    statusLabelRu,
    recommendationRu,
    activityBreakdown,
  };
}
