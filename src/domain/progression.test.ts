import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSetPhysiology } from './intensity';
import { computeWorkingWeightAndTonnage } from './setMath';
import {
  computeAdaptiveNutritionTargets,
  computeCnsTrendAndAutoProfile,
  INITIAL_WORKOUT_HISTORY,
  suggestSmartProgression,
} from './progression';
import { DEFAULT_ADAPTATION_PROFILE } from './recovery';
import type { WorkoutSet } from './types';

test('Micro-phases (drop & static hold) increase both tonnage and stimulating units within a single set', () => {
  const baseSet: WorkoutSet = {
    id: 'set-mp-1',
    workoutExerciseId: 'pe-1',
    position: 1,
    mode: 'WEIGHT_REPS',
    executionTarget: 'REPS',
    laterality: 'BILATERAL',
    amplitude: 'FULL',
    endPauseSec: 0,
    rpe: 8.5,
    isDone: true,
    tag: 'D',
    weightKg: 80,
    reps: 8,
    workingWeightKg: 80,
    tonnageKg: 640,
  };

  const withMicroPhases: WorkoutSet = {
    ...baseSet,
    microPhases: [
      { id: 'mp1', kind: 'DROP', weightKg: 60, reps: 6 },
      { id: 'mp2', kind: 'HOLD', weightKg: 60, timeSec: 15 },
    ],
  };

  const tonnageResult = computeWorkingWeightAndTonnage(withMicroPhases);
  assert.equal(tonnageResult.tonnageKg, 640 + 360 + 900);

  const basePhys = computeSetPhysiology(baseSet);
  const mpPhys = computeSetPhysiology(withMicroPhases);
  assert.ok(mpPhys.tutSec > basePhys.tutSec + 20);
  assert.ok(mpPhys.stimulatingUnits > basePhys.stimulatingUnits + 0.4);
});

test('Smart progression progresses weight when CNS readiness is high and deloads when CNS is overloaded', () => {
  const currentSet: WorkoutSet = {
    id: 's-cur',
    workoutExerciseId: 'pe-demo-1',
    position: 1,
    mode: 'PAIRED_UNILATERAL_REPS',
    executionTarget: 'REPS',
    laterality: 'BILATERAL',
    amplitude: 'MAX_STRETCH',
    endPauseSec: 1,
    rpe: 8.5,
    isDone: false,
    tag: 'N',
    perSideKg: 24,
    weightKg: 24,
    reps: 10,
    workingWeightKg: 48,
    tonnageKg: 480,
  };

  const progress = suggestSmartProgression({
    exerciseId: 'ex-incline-press-db',
    weightStepKg: 1,
    history: INITIAL_WORKOUT_HISTORY,
    cnsReport: { cnsOverloadPct: 62, readinessScore: 78 },
    currentSet,
  });
  assert.equal(progress.mode, 'PROGRESS');
  assert.equal(progress.suggestedWeightKg, 25);

  const deload = suggestSmartProgression({
    exerciseId: 'ex-incline-press-db',
    weightStepKg: 1,
    history: INITIAL_WORKOUT_HISTORY,
    cnsReport: { cnsOverloadPct: 112, readinessScore: 34 },
    currentSet,
  });
  assert.equal(deload.mode, 'DELOAD');
  assert.equal(deload.suggestedWeightKg, 23);
  assert.ok(deload.suggestedRpe < 8.0);
});

test('14-day CNS trend appends today and recalibrates adaptation profile from chronic activities', () => {
  const res = computeCnsTrendAndAutoProfile({
    history: INITIAL_WORKOUT_HISTORY,
    todayLoadAu: 170,
    todayCnsPct: 79,
    todayReadiness: 68,
    activities: [
      {
        id: 'a1',
        category: 'SPA_SAUNA',
        title: 'Баня + веер',
        durationMin: 30,
        effortRpe: 8,
        temperatureC: 90,
        saunaRounds: 3,
        saunaStyle: 'FAN_WAVING',
        fanWavingMin: 12,
        loggedAt: Date.now(),
      },
    ],
    sleepLogs: [],
    currentProfile: DEFAULT_ADAPTATION_PROFILE,
  });

  assert.equal(res.points.length, 3);
  assert.equal(res.points[2].dateLabel, 'Сегодня');
  assert.ok(res.suggestedProfile.chronicBaselineLoadAu >= 120);
});

test('Adaptive nutrition adds carbs and water when gym, sauna, and hypoxia loads rise', () => {
  const restDay = computeAdaptiveNutritionTargets({
    bodyweightKg: 80,
    gymLoadAu: 0,
    thermalContrastAu: 0,
    hypoxicTotalAu: 0,
  });
  const heavySpaDay = computeAdaptiveNutritionTargets({
    bodyweightKg: 80,
    gymLoadAu: 160,
    thermalContrastAu: 45,
    hypoxicTotalAu: 80,
  });

  assert.ok(heavySpaDay.kcal > restDay.kcal + 400);
  assert.ok(heavySpaDay.carbsG > restDay.carbsG + 80);
  assert.ok(heavySpaDay.waterMl > restDay.waterMl + 900);
});
