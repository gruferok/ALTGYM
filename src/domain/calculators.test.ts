import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate1RM,
  calculateAll1RM,
  calculateBMI,
  calculateBMR,
  calculateCaseyButtPotential,
  calculateHeartRateZones,
  calculateJacksonPollockBodyFat,
  calculateMcCallumProportions,
  calculatePlates,
  calculateTDEE,
  calculateUsNavyBodyFat,
  calculateWorkingWeightFrom1RM,
  getPercentageForReps,
} from './calculators';

test('1RM formulas return exact weight for 1 rep and match Epley/Brzycki equations', () => {
  assert.equal(calculate1RM(100, 1, 'epley'), 100);
  assert.equal(calculate1RM(100, 1, 'brzycki'), 100);
  assert.equal(calculate1RM(100, 1, 'wathan'), 100);

  // Epley: 100 * (1 + 10/30) = 133.33
  assert.equal(calculate1RM(100, 10, 'epley'), 133.33);
  // Brzycki: 100 * 36 / (37 - 10) = 133.33
  assert.equal(calculate1RM(100, 10, 'brzycki'), 133.33);

  const all = calculateAll1RM(100, 5);
  assert.ok(all.epley > 115 && all.epley < 118);
  assert.ok(all.oconner < all.epley);
});

test('%1RM interpolation and working weight rounding work accurately', () => {
  assert.equal(getPercentageForReps(1), 100);
  assert.equal(getPercentageForReps(8), 80);
  assert.equal(getPercentageForReps(11), 72.5); // midpoint between 10 (75%) and 12 (70%)

  const work = calculateWorkingWeightFrom1RM(120, 8, 2.5);
  assert.equal(work.pct, 80);
  assert.equal(work.exactKg, 96);
  assert.equal(work.roundedKg, 95);
});

test('Plate calculator resolves exact weights and reports delta when exact plate unavailable', () => {
  const exact = calculatePlates(100, 20);
  assert.equal(exact.isExact, true);
  assert.equal(exact.achievedWeightKg, 100);
  assert.deepEqual(exact.platesPerSide, [25, 15]);

  const nearest = calculatePlates(63, 20);
  assert.equal(nearest.isExact, false);
  assert.equal(nearest.achievedWeightKg, 62.5);
  assert.equal(nearest.deltaKg, -0.5);
});

test('Body proportions (McCallum & Casey Butt) compute realistic cm outputs', () => {
  const mc = calculateMcCallumProportions(17.5);
  assert.equal(mc.chestCm, 113.8);
  assert.equal(mc.waistCm, 79.6);

  const cb = calculateCaseyButtPotential(17.5, 22.5, 180);
  assert.ok(cb.chestCm > 105 && cb.chestCm < 130);
  assert.ok(cb.bicepsCm > 40 && cb.bicepsCm < 50);
});

test('Body fat, BMI, BMR/TDEE, and Heart Rate zones calculate accurately', () => {
  const navyMale = calculateUsNavyBodyFat({
    sex: 'male',
    heightCm: 180,
    waistCm: 84,
    neckCm: 39,
  });
  assert.ok(navyMale > 10 && navyMale < 20);

  const jp3 = calculateJacksonPollockBodyFat({
    mode: '3',
    skinfoldsMm: [12, 18, 15],
    ageYears: 28,
  });
  assert.ok(jp3 > 8 && jp3 < 20);

  const bmi = calculateBMI(80, 180);
  assert.equal(bmi.bmi, 24.7);
  assert.equal(bmi.category, 'NORMAL');

  const bmr = calculateBMR({
    formula: 'mifflin',
    sex: 'male',
    weightKg: 80,
    heightCm: 180,
    ageYears: 30,
  });
  assert.equal(bmr, 1780);
  assert.equal(calculateTDEE(bmr, 1.55), 2759);

  const hr = calculateHeartRateZones({ ageYears: 30, formula: 'standard' });
  assert.equal(hr.hrMax, 190);
  assert.equal(hr.zones[0].minBpm, 95);
  assert.equal(hr.zones[4].maxBpm, 190);
});
