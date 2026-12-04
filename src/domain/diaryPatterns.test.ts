import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EXERCISES } from '../data/exercises';
import { SEED_PROGRAMS } from '../data/programs';
import {
  applyWorkoutChangesToPatternDay,
  buildExerciseRowsForActiveSession,
  buildExerciseRowsForHistoryEntry,
  computeHistoryEntryCompactStats,
  createProgramFromWorkout,
  diffWorkoutAgainstPattern,
  formatDurationHms,
  formatTonnageCompact,
  startWorkoutFromPatternDay,
} from './diaryPatterns';
import { HOME_SEED_WORKOUT_HISTORY } from './progression';

const exerciseMap = new Map(SEED_EXERCISES.map((ex) => [ex.id, ex]));

test('duration & tonnage compact formatters match GymUp diary format', () => {
  assert.equal(formatDurationHms(7380), '02:03:00');
  assert.equal(formatTonnageCompact(17650), '17.65 т');
  assert.equal(formatTonnageCompact(640), '640 кг');
});

test('history entry compact stats and exercise breakdown compute accurately', () => {
  const entry = HOME_SEED_WORKOUT_HISTORY[2]; // hist-seed-3
  const compact = computeHistoryEntryCompactStats(entry);
  assert.equal(compact.durationSec, 4140);
  assert.equal(compact.totalTonnageKg, 6180);
  assert.ok(compact.exerciseCount >= 3);
  assert.equal(compact.setCount, 18);

  const rows = buildExerciseRowsForHistoryEntry(entry, exerciseMap);
  assert.ok(rows.length >= 3);
  assert.equal(rows[0].exerciseId, 'ex-lat-pulldown');
  assert.ok(rows[0].tonnageKg > 0);
});

test('startWorkoutFromPatternDay clones exercises and generates planned sets', () => {
  const pplPush = SEED_PROGRAMS[0].days[0];
  const { programExercises, setsByExercise } = startWorkoutFromPatternDay(pplPush, exerciseMap);

  assert.equal(programExercises.length, pplPush.exercises.length);
  for (const pe of programExercises) {
    const sets = setsByExercise[pe.id];
    assert.ok(Array.isArray(sets) && sets.length === pe.targetSets);
    assert.equal(sets[0].isDone, false);
  }
});

test('diffWorkoutAgainstPattern detects added exercise & modified sets, and applyWorkoutChangesToPatternDay updates pattern', () => {
  const pplPush = SEED_PROGRAMS[0].days[0];
  const { programExercises, setsByExercise } = startWorkoutFromPatternDay(pplPush, exerciseMap);

  const initialDiff = diffWorkoutAgainstPattern(pplPush, programExercises, setsByExercise);
  assert.equal(initialDiff.hasChanges, false);

  // Add a new exercise and modify first exercise sets (done + weight + added set)
  const extraExerciseId = 'ex-cable-fly';
  const extraPe = {
    id: 'pe-run-extra',
    dayId: pplPush.id,
    exerciseId: extraExerciseId,
    position: programExercises.length + 1,
    supersetGroup: null,
    targetSets: 3,
    targetRepsMin: 12,
    targetRepsMax: 15,
    targetWeightKg: 25,
    restSec: 60,
  };
  const updatedProgramExercises = [...programExercises, extraPe];
  const firstPeId = programExercises[0].id;
  const firstSets = [...setsByExercise[firstPeId]];
  firstSets[0] = {
    ...firstSets[0],
    isDone: true,
    weightKg: 90,
    workingWeightKg: 90,
    reps: 8,
    tonnageKg: 720,
  };
  firstSets.push({ ...firstSets[0], id: 'set-extra-5', position: 5 });

  const updatedSetsByExercise = {
    ...setsByExercise,
    [firstPeId]: firstSets,
    [extraPe.id]: [
      {
        ...firstSets[0],
        id: 'set-fly-1',
        workoutExerciseId: extraPe.id,
        weightKg: 25,
        workingWeightKg: 25,
        reps: 14,
        tonnageKg: 350,
      },
    ],
  };

  const modifiedDiff = diffWorkoutAgainstPattern(
    pplPush,
    updatedProgramExercises,
    updatedSetsByExercise,
  );
  assert.equal(modifiedDiff.hasChanges, true);
  assert.equal(modifiedDiff.addedExercisesCount, 1);
  assert.equal(modifiedDiff.modifiedExercisesCount, 1);

  const nextPatternDay = applyWorkoutChangesToPatternDay(
    pplPush,
    updatedProgramExercises,
    updatedSetsByExercise,
  );
  assert.equal(nextPatternDay.exercises.length, pplPush.exercises.length + 1);
  assert.equal(nextPatternDay.exercises[0].targetSets, 5);
  assert.equal(nextPatternDay.exercises[0].targetWeightKg, 90);
  assert.equal(nextPatternDay.exercises.at(-1)?.exerciseId, extraExerciseId);

  // After applying back to pattern day, diff must drop back to clean
  const postSyncDiff = diffWorkoutAgainstPattern(
    nextPatternDay,
    updatedProgramExercises,
    updatedSetsByExercise,
  );
  assert.equal(postSyncDiff.hasChanges, false);

  // Also test creating new pattern from workout and building active rows
  const created = createProgramFromWorkout({
    title: 'Грудь и кроссовер',
    workoutExercises: updatedProgramExercises,
    setsByExercise: updatedSetsByExercise,
  });
  assert.equal(created.days[0].exercises.length, updatedProgramExercises.length);

  const items = updatedProgramExercises.map((pe) => ({
    programExercise: pe,
    exercise: exerciseMap.get(pe.exerciseId)!,
  }));
  const activeRows = buildExerciseRowsForActiveSession(items, updatedSetsByExercise, 90);
  assert.equal(activeRows.length, updatedProgramExercises.length);
  assert.equal(activeRows[0].doneSets, 2);
});
