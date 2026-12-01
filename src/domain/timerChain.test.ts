import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLiveRestAdjustment,
  buildTimerChainForProgramDay,
  type LiveRestSessionState,
} from './timerChain';
import { computeWorkingWeightAndTonnage } from './setMath';
import type { ProgramExercise } from './types';

test('Laterality variants and timed execution on machine calculate accurately', () => {
  // Alternating 16 kg dumbbells, 10 reps per arm (20 total)
  const alt = computeWorkingWeightAndTonnage({
    mode: 'PAIRED_UNILATERAL_REPS',
    laterality: 'ALTERNATING',
    perSideKg: 16,
    reps: 10,
  });
  assert.deepEqual(alt, { workingWeightKg: 16, tonnageKg: 320, isStaticMetric: false });

  // Single left arm only, 12 reps at 18 kg
  const singleL = computeWorkingWeightAndTonnage({
    mode: 'PAIRED_UNILATERAL_REPS',
    laterality: 'SINGLE_LEFT',
    perSideKg: 18,
    repsLeft: 12,
  });
  assert.deepEqual(singleL, { workingWeightKg: 18, tonnageKg: 216, isStaticMetric: false });

  // Sequential L->R with independent reps 10 + 9 at 20 kg
  const seq = computeWorkingWeightAndTonnage({
    mode: 'PAIRED_UNILATERAL_REPS',
    laterality: 'UNILATERAL_SEQ',
    perSideKg: 20,
    repsLeft: 10,
    repsRight: 9,
  });
  assert.deepEqual(seq, { workingWeightKg: 20, tonnageKg: 380, isStaticMetric: false });

  // Machine set switched to timed execution (60 kg x 45 sec under tension)
  const timedMachine = computeWorkingWeightAndTonnage({
    mode: 'WEIGHT_REPS',
    executionTarget: 'TIME',
    weightKg: 60,
    timeSec: 45,
  });
  assert.deepEqual(timedMachine, { workingWeightKg: 60, tonnageKg: 2700, isStaticMetric: true });
});

test('Timer chain builds ordered work, intra-side, transition, and rest steps', () => {
  const items: Array<{ programExercise: ProgramExercise; exerciseName: string }> = [
    {
      exerciseName: 'Тяга гантели одной рукой',
      programExercise: {
        id: 'pe1',
        dayId: 'd1',
        exerciseId: 'ex-one-arm-db-row',
        position: 1,
        supersetGroup: 1,
        label: 'A1',
        targetSets: 2,
        targetRepsMin: 10,
        targetRepsMax: 12,
        executionTarget: 'REPS',
        laterality: 'UNILATERAL_SEQ',
        amplitude: 'MAX_STRETCH',
        endPauseSec: 1,
        restSec: 20,
        timerChain: {
          intraSideRestSec: 15,
          restAfterSetSec: 20,
          restAfterBlockSec: 90,
          autoAdvance: true,
          autoStartRest: true,
        },
      },
    },
    {
      exerciseName: 'Планка с отягощением',
      programExercise: {
        id: 'pe2',
        dayId: 'd1',
        exerciseId: 'ex-plank-static',
        position: 2,
        supersetGroup: 1,
        label: 'A2',
        targetSets: 2,
        targetRepsMin: null,
        targetRepsMax: null,
        targetTimeSec: 45,
        executionTarget: 'TIME',
        laterality: 'BILATERAL',
        amplitude: 'FULL',
        endPauseSec: 0,
        restSec: 90,
        timerChain: {
          workSec: 45,
          restAfterSetSec: 90,
          restAfterBlockSec: 90,
          autoAdvance: true,
          autoStartRest: true,
        },
      },
    },
  ];

  const chain = buildTimerChainForProgramDay(items, { restSmallSec: 20, restBigSec: 90 });
  // Round 1: intra-side 15s (A1) -> transition 20s (A1->A2) -> work 45s (A2) -> round rest 90s
  // Round 2: intra-side 15s (A1) -> transition 20s (A1->A2) -> work 45s (A2)
  assert.equal(chain.length, 7);
  assert.equal(chain[0].phase, 'INTRA_SIDE_REST');
  assert.equal(chain[0].plannedSec, 15);
  assert.equal(chain[1].phase, 'SUPERSET_TRANSITION');
  assert.equal(chain[2].phase, 'WORK_TIMED');
  assert.equal(chain[2].plannedSec, 45);
  assert.equal(chain[3].phase, 'ROUND_REST');
  assert.equal(chain[3].plannedSec, 90);
});

test('Live rest adjustment logs delta and intra-set breather seconds automatically', () => {
  let state: LiveRestSessionState = {
    plannedSec: 90,
    remainingSec: 40,
    elapsedSec: 50,
    intraRestSec: 0,
    adjustments: [],
  };
  state = applyLiveRestAdjustment(state, 15, 'EXTEND_15', 1000);
  assert.equal(state.remainingSec, 55);
  state = applyLiveRestAdjustment(state, 30, 'INTRA_PAUSE_30', 2000);
  assert.equal(state.remainingSec, 85);
  assert.equal(state.intraRestSec, 30);
  assert.equal(state.adjustments.length, 2);
});
