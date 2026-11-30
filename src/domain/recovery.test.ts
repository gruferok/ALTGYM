import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCnsOverloadAndAdaptation,
  computeExtraActivityImpact,
} from './recovery';
import type { AthleteAdaptationProfile, ExtraActivityLog, SleepLog } from './types';

const baseProfile: AthleteAdaptationProfile = {
  cnsAdaptationLevel: 6,
  thermalAdaptationLevel: 5,
  hypoxiaToleranceLevel: 5,
  chronicBaselineLoadAu: 180,
};

test('Sauna fan waving adds significantly more CNS stress than passive sauna', () => {
  const passiveSauna: ExtraActivityLog = {
    id: 'a1',
    category: 'SPA_SAUNA',
    title: 'Спокойная баня',
    durationMin: 30,
    effortRpe: 5,
    temperatureC: 85,
    saunaRounds: 2,
    saunaStyle: 'PASSIVE',
    fanWavingMin: 0,
    loggedAt: Date.now(),
  };
  const fanSauna: ExtraActivityLog = {
    ...passiveSauna,
    id: 'a2',
    title: 'Баня с маханием веером',
    effortRpe: 8,
    saunaStyle: 'FAN_WAVING',
    fanWavingMin: 18,
  };

  const pImpact = computeExtraActivityImpact(passiveSauna, baseProfile);
  const fImpact = computeExtraActivityImpact(fanSauna, baseProfile);

  assert.ok(fImpact.cnsStressAu > pImpact.cnsStressAu * 1.5);
  assert.ok(pImpact.recoveryCreditAu > fImpact.recoveryCreditAu);
});

test('Underwater exhale and bottom crawling generate higher hypoxic and CNS load than freestyle swim', () => {
  const freestyle: ExtraActivityLog = {
    id: 'p1',
    category: 'POOL',
    title: 'Плавание',
    durationMin: 25,
    effortRpe: 5,
    poolMode: 'SWIM_FREESTYLE',
    loggedAt: Date.now(),
  };
  const exhaleApnea: ExtraActivityLog = {
    id: 'p2',
    category: 'POOL',
    title: 'Ныряние на выдохе',
    durationMin: 20,
    effortRpe: 8,
    poolMode: 'UNDERWATER_EXHALE',
    underwaterMeters: 150,
    breathHoldSecAvg: 40,
    loggedAt: Date.now(),
  };
  const bottomCrawl: ExtraActivityLog = {
    id: 'p3',
    category: 'POOL',
    title: 'Ползание по дну',
    durationMin: 15,
    effortRpe: 9,
    poolMode: 'BOTTOM_CRAWL',
    underwaterMeters: 120,
    breathHoldSecAvg: 35,
    loggedAt: Date.now(),
  };

  const mFree = computeExtraActivityImpact(freestyle, baseProfile);
  const mExhale = computeExtraActivityImpact(exhaleApnea, baseProfile);
  const mCrawl = computeExtraActivityImpact(bottomCrawl, baseProfile);

  assert.equal(mFree.hypoxicLoadAu, 0);
  assert.ok(mExhale.hypoxicLoadAu > 80);
  assert.ok(mCrawl.cnsStressAu > mFree.cnsStressAu * 2);
});

test('Post-workout nap and higher CNS adaptation lower CNS overload percentage', () => {
  const activities: ExtraActivityLog[] = [
    {
      id: 's1',
      category: 'SPA_SAUNA',
      title: 'Баня + веер',
      durationMin: 35,
      effortRpe: 8,
      temperatureC: 90,
      saunaRounds: 3,
      saunaStyle: 'FAN_WAVING',
      fanWavingMin: 15,
      loggedAt: Date.now(),
    },
    {
      id: 'st1',
      category: 'STRETCHING',
      title: 'Вечерняя растяжка',
      durationMin: 20,
      effortRpe: 4,
      loggedAt: Date.now(),
    },
  ];

  const nightOnly: SleepLog[] = [
    { id: 'sl1', type: 'NIGHT', durationMin: 390, qualityRating: 7, loggedAt: Date.now() },
  ];
  const nightPlusNap: SleepLog[] = [
    ...nightOnly,
    {
      id: 'sl2',
      type: 'NAP_POST_WORKOUT',
      durationMin: 45,
      qualityRating: 9,
      postWorkoutDelayMin: 60,
      loggedAt: Date.now(),
    },
  ];

  const lowAdapt: AthleteAdaptationProfile = {
    cnsAdaptationLevel: 2,
    thermalAdaptationLevel: 2,
    hypoxiaToleranceLevel: 2,
    chronicBaselineLoadAu: 80,
  };
  const highAdapt: AthleteAdaptationProfile = {
    cnsAdaptationLevel: 9,
    thermalAdaptationLevel: 9,
    hypoxiaToleranceLevel: 8,
    chronicBaselineLoadAu: 280,
  };

  const strained = computeCnsOverloadAndAdaptation({
    gymLoadAu: 185,
    activities,
    sleepLogs: nightOnly,
    profile: lowAdapt,
  });
  const adapted = computeCnsOverloadAndAdaptation({
    gymLoadAu: 185,
    activities,
    sleepLogs: nightPlusNap,
    profile: highAdapt,
  });

  assert.ok(adapted.postWorkoutNapBonusAu > 0);
  assert.ok(adapted.cnsOverloadPct < strained.cnsOverloadPct);
  assert.ok(adapted.readinessScore > strained.readinessScore);
});
