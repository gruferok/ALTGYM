import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSetPhysiology, computeWorkoutIntensityReport } from './intensity';
import type { WorkoutSet } from './types';

function makeSet(overrides: Partial<WorkoutSet>): WorkoutSet {
  return {
    id: 's1',
    workoutExerciseId: 'we1',
    position: 1,
    mode: 'WEIGHT_REPS',
    isDone: true,
    tag: 'N',
    weightKg: 80,
    reps: 10,
    workingWeightKg: 80,
    tonnageKg: 800,
    ...overrides,
  };
}

test('Static timed hold contributes meaningful TUT and physiological strain even when raw tonnage is zero', () => {
  const staticHold = makeSet({
    mode: 'TIME',
    executionTarget: 'TIME',
    timeSec: 50,
    weightKg: 40,
    workingWeightKg: 40,
    tonnageKg: 0,
    rpe: 9.0,
  });

  const metrics = computeSetPhysiology(staticHold);
  assert.equal(metrics.isStatic, true);
  assert.equal(metrics.tutSec, 50);
  assert.ok(metrics.stimulatingUnits >= 1.1);
  assert.ok(metrics.physiologicalStrain > 30);
});

test('High-RPE max-stretch set with end-pause produces higher stimulating load than easy partial set', () => {
  const hardStretch = makeSet({
    id: 's-hard',
    rpe: 9.5,
    amplitude: 'MAX_STRETCH',
    endPauseSec: 2,
    laterality: 'UNILATERAL_SEQ',
    repsLeft: 10,
    repsRight: 10,
  });
  const easyPartial = makeSet({
    id: 's-easy',
    rpe: 5.5,
    amplitude: 'HALF',
    endPauseSec: 0,
  });

  const mHard = computeSetPhysiology(hardStretch);
  const mEasy = computeSetPhysiology(easyPartial);

  assert.ok(mHard.stimulatingUnits > mEasy.stimulatingUnits * 3);
  assert.ok(mHard.physiologicalStrain > mEasy.physiologicalStrain * 2);
});

test('Workout intensity report aggregates zones, static/dynamic TUT, and intensity level', () => {
  const report = computeWorkoutIntensityReport([
    makeSet({ id: 'w1', tag: 'W', rpe: 4.5, restSecUsed: 45 }),
    makeSet({ id: 'n1', tag: 'N', rpe: 8.5, restSecUsed: 90 }),
    makeSet({
      id: 'st1',
      mode: 'TIME',
      executionTarget: 'TIME',
      timeSec: 45,
      rpe: 9.5,
      tag: 'X',
      workingWeightKg: 100,
      tonnageKg: 4500,
      restSecUsed: 105,
    }),
  ]);

  assert.equal(report.rawCompletedSets, 3);
  assert.equal(report.staticTutSec, 45);
  assert.ok(report.dynamicTutSec > 0);
  assert.equal(report.zones.warmup, 1);
  assert.equal(report.zones.hard, 1);
  assert.equal(report.zones.limit, 1);
  assert.ok(report.qualityScore >= 50 && report.qualityScore <= 100);
  assert.equal(report.intensityLevel, 'HIGH');
});
