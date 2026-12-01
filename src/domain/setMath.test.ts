import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWorkingWeightAndTonnage,
  displayToKg,
  kgToDisplay,
  resolveAutofill,
  resolveSeverity,
} from './setMath';
import { buildExerciseProgressSeries, buildPeriodAnalytics, detectExercisePlateau } from './analytics';
import { MUSCLE_GROUPS } from '../data/muscles';
import { SEED_EXERCISES } from '../data/exercises';
import type { Workout } from './types';

test('All 9 measurement modes compute workingWeightKg and tonnageKg correctly', () => {
  // 1. WEIGHT_REPS
  assert.deepEqual(
    computeWorkingWeightAndTonnage({ mode: 'WEIGHT_REPS', weightKg: 80, reps: 8 }),
    { workingWeightKg: 80, tonnageKg: 640, isStaticMetric: false },
  );

  // 2. BW_ADDED_REPS
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'BW_ADDED_REPS',
      bodyweightSnapshotKg: 80,
      addedKg: 15,
      reps: 8,
    }),
    { workingWeightKg: 95, tonnageKg: 760, isStaticMetric: false },
  );

  // 3. BW_ASSISTED_REPS
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'BW_ASSISTED_REPS',
      bodyweightSnapshotKg: 80,
      assistKg: 25,
      reps: 10,
    }),
    { workingWeightKg: 55, tonnageKg: 550, isStaticMetric: false },
  );

  // 4. REPS_ONLY (k = 64% push-ups)
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'REPS_ONLY',
      bodyweightSnapshotKg: 75,
      bwCoefficientPct: 64,
      reps: 20,
    }),
    { workingWeightKg: 48, tonnageKg: 960, isStaticMetric: false },
  );

  // 5. PAIRED_UNILATERAL_REPS (paired vs unilateral)
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'PAIRED_UNILATERAL_REPS',
      perSideKg: 24,
      isPaired: true,
      side: 'BOTH',
      reps: 10,
    }),
    { workingWeightKg: 48, tonnageKg: 480, isStaticMetric: false },
  );
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'PAIRED_UNILATERAL_REPS',
      perSideKg: 24,
      isPaired: false,
      side: 'LEFT',
      repsLeft: 10,
      repsRight: 9,
    }),
    { workingWeightKg: 24, tonnageKg: 456, isStaticMetric: false },
  );

  // 6. PLATES_BASE_REPS
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'PLATES_BASE_REPS',
      baseMachineKg: 40,
      platesPerSideKg: [25, 25],
      reps: 10,
    }),
    { workingWeightKg: 140, tonnageKg: 1400, isStaticMetric: false },
  );

  // 7. TIME (static hold)
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'TIME',
      bodyweightSnapshotKg: 80,
      bwCoefficientPct: 100,
      timeSec: 60,
    }),
    { workingWeightKg: 80, tonnageKg: 4800, isStaticMetric: true },
  );

  // 8. DISTANCE_TIME
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'DISTANCE_TIME',
      distanceM: 3000,
      timeSec: 900,
    }),
    { workingWeightKg: 0, tonnageKg: 0, isStaticMetric: false },
  );

  // 9. WEIGHT_DISTANCE_TIME (Farmer's Walk)
  assert.deepEqual(
    computeWorkingWeightAndTonnage({
      mode: 'WEIGHT_DISTANCE_TIME',
      perSideKg: 32,
      isPaired: true,
      distanceM: 40,
    }),
    { workingWeightKg: 64, tonnageKg: 2560, isStaticMetric: false },
  );

  // Warmup tag excludes tonnage by default, Partial tag uses 0.5 coeff
  assert.equal(
    computeWorkingWeightAndTonnage({ mode: 'WEIGHT_REPS', tag: 'W', weightKg: 60, reps: 10 }).tonnageKg,
    0,
  );
  assert.equal(
    computeWorkingWeightAndTonnage({
      mode: 'WEIGHT_REPS',
      tag: 'P',
      weightKg: 100,
      reps: 8,
      repsPartial: 4,
    }).tonnageKg,
    1000,
  );
});

test('Severity priority and autofill fallback chain behave according to spec', () => {
  assert.equal(
    resolveSeverity({ tag: 'W', rpe: 9.5, workingWeightKg: 100, best1RmKg: 100 }),
    'WARMUP',
  );
  assert.equal(
    resolveSeverity({
      tag: 'N',
      rpe: 7,
      workingWeightKg: 100,
      severityOverride: 'HARD',
    }),
    'HARD',
  );
  assert.equal(
    resolveSeverity({ tag: 'N', rpe: 9.5, workingWeightKg: 80 }),
    'LIMIT',
  );

  const fallbackToPlan = resolveAutofill({
    preferredMode: 'LAST_PROGRAM_WORKOUT',
    lastProgramSet: null,
    lastAnySet: null,
    programExercise: {
      id: 'pe1',
      dayId: 'd1',
      exerciseId: 'ex-bench-press-barbell',
      position: 1,
      supersetGroup: null,
      targetSets: 4,
      targetRepsMin: 6,
      targetRepsMax: 8,
      targetWeightKg: 85,
      restSec: 120,
    },
  });
  assert.equal(fallbackToPlan.source, 'PROGRAM_PLAN');
  assert.equal(fallbackToPlan.weightKg, 85);
  assert.equal(fallbackToPlan.reps, 6);

  assert.equal(kgToDisplay(100, 'lb'), 220.5);
  assert.equal(Math.round(displayToKg(220.46, 'lb')), 100);
});

test('Analytics computes exercise progression, muscle balance, and plateau detection', () => {
  const workouts: Workout[] = [1, 2, 3, 4].map((idx) => ({
    id: `w-${idx}`,
    title: `Push #${idx}`,
    status: 'FINISHED',
    startedAt: idx * 86400_000 * 4,
    durationSec: 3600,
    exercises: [
      {
        id: `we-${idx}`,
        workoutId: `w-${idx}`,
        exerciseId: 'ex-bench-press-barbell',
        position: 1,
        sets: [
          {
            id: `s-${idx}-1`,
            workoutExerciseId: `we-${idx}`,
            position: 1,
            mode: 'WEIGHT_REPS',
            isDone: true,
            tag: 'N',
            weightKg: 80,
            reps: 8,
            rpe: 9.5,
            workingWeightKg: 80,
            tonnageKg: 640,
          },
        ],
      },
    ],
  }));

  const series = buildExerciseProgressSeries(workouts, 'ex-bench-press-barbell');
  assert.equal(series.length, 4);
  assert.equal(series[0].tonnageKg, 640);

  const plateau = detectExercisePlateau(series, 'ex-bench-press-barbell');
  assert.equal(plateau.isPlateau, true);
  assert.equal(plateau.suggestion, 'DELOAD_OR_VARIATION');

  const summary = buildPeriodAnalytics(workouts, SEED_EXERCISES, MUSCLE_GROUPS);
  assert.equal(summary.workoutCount, 4);
  assert.equal(summary.totalTonnageKg, 2560);
  const chest = summary.muscleBalance.find((m) => m.muscleId === 'chest');
  assert.ok(chest && chest.directSets === 4);
});
