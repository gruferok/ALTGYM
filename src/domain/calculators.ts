import type { OneRmFormula, PlateInventoryItem } from './types';

export const ONE_RM_FORMULAS: { id: OneRmFormula; nameRu: string; nameEn: string }[] = [
  { id: 'epley', nameRu: 'Эпли (Epley)', nameEn: 'Epley' },
  { id: 'brzycki', nameRu: 'Бжицки (Brzycki)', nameEn: 'Brzycki' },
  { id: 'lander', nameRu: 'Ландер (Lander)', nameEn: 'Lander' },
  { id: 'lombardi', nameRu: 'Ломбарди (Lombardi)', nameEn: 'Lombardi' },
  { id: 'mayhew', nameRu: 'Мейхью (Mayhew)', nameEn: 'Mayhew' },
  { id: 'oconner', nameRu: "О'Коннор (O'Conner)", nameEn: "O'Conner" },
  { id: 'wathan', nameRu: 'Ватан (Wathan)', nameEn: 'Wathan' },
];

/**
 * Расчёт 1ПМ по одной из 7 формул (ALTGYM spec §06-6.1)
 */
export function calculate1RM(
  weightKg: number,
  reps: number,
  formula: OneRmFormula = 'epley',
): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return roundTo(weightKg, 2);

  let raw = weightKg;
  switch (formula) {
    case 'epley':
      raw = weightKg * (1 + reps / 30);
      break;
    case 'brzycki':
      raw = reps >= 37 ? weightKg * (36 / 1) : (weightKg * 36) / (37 - reps);
      break;
    case 'lander': {
      const denom = 101.3 - 2.67123 * reps;
      raw = denom <= 1 ? weightKg : (weightKg * 100) / denom;
      break;
    }
    case 'lombardi':
      raw = weightKg * Math.pow(reps, 0.1);
      break;
    case 'mayhew':
      raw = (weightKg * 100) / (52.2 + 41.9 * Math.exp(-0.055 * reps));
      break;
    case 'oconner':
      raw = weightKg * (1 + 0.025 * reps);
      break;
    case 'wathan':
      raw = (100 * weightKg) / (48.8 + 53.8 * Math.exp(-0.075 * reps));
      break;
  }
  return roundTo(raw, 2);
}

export function calculateAll1RM(
  weightKg: number,
  reps: number,
): Record<OneRmFormula, number> {
  return {
    epley: calculate1RM(weightKg, reps, 'epley'),
    brzycki: calculate1RM(weightKg, reps, 'brzycki'),
    lander: calculate1RM(weightKg, reps, 'lander'),
    lombardi: calculate1RM(weightKg, reps, 'lombardi'),
    mayhew: calculate1RM(weightKg, reps, 'mayhew'),
    oconner: calculate1RM(weightKg, reps, 'oconner'),
    wathan: calculate1RM(weightKg, reps, 'wathan'),
  };
}

/**
 * Таблица %1ПМ ↔ Повторения (ALTGYM spec §06-6.2)
 */
const ONE_RM_PERCENT_TABLE: ReadonlyArray<{ reps: number; pct: number }> = [
  { reps: 1, pct: 100 },
  { reps: 2, pct: 95 },
  { reps: 3, pct: 93 },
  { reps: 4, pct: 90 },
  { reps: 5, pct: 87 },
  { reps: 6, pct: 85 },
  { reps: 7, pct: 83 },
  { reps: 8, pct: 80 },
  { reps: 9, pct: 77 },
  { reps: 10, pct: 75 },
  { reps: 12, pct: 70 },
  { reps: 15, pct: 65 },
  { reps: 18, pct: 60 },
];

export function getPercentageForReps(targetReps: number): number {
  if (targetReps <= 1) return 100;
  const last = ONE_RM_PERCENT_TABLE[ONE_RM_PERCENT_TABLE.length - 1];
  if (targetReps >= last.reps) return last.pct;

  for (let i = 0; i < ONE_RM_PERCENT_TABLE.length - 1; i++) {
    const a = ONE_RM_PERCENT_TABLE[i];
    const b = ONE_RM_PERCENT_TABLE[i + 1];
    if (targetReps === a.reps) return a.pct;
    if (targetReps === b.reps) return b.pct;
    if (targetReps > a.reps && targetReps < b.reps) {
      const t = (targetReps - a.reps) / (b.reps - a.reps);
      return roundTo(a.pct + t * (b.pct - a.pct), 1);
    }
  }
  return last.pct;
}

export function roundToWeightStep(weightKg: number, stepKg: number): number {
  if (stepKg <= 0) return roundTo(weightKg, 2);
  return roundTo(Math.round(weightKg / stepKg) * stepKg, 2);
}

export function calculateWorkingWeightFrom1RM(
  oneRmKg: number,
  targetReps: number,
  weightStepKg = 2.5,
): { pct: number; exactKg: number; roundedKg: number } {
  const pct = getPercentageForReps(targetReps);
  const exactKg = roundTo((oneRmKg * pct) / 100, 2);
  return {
    pct,
    exactKg,
    roundedKg: roundToWeightStep(exactKg, weightStepKg),
  };
}

export interface PlateCalculationResult {
  targetWeightKg: number;
  barbellWeightKg: number;
  achievedWeightKg: number;
  deltaKg: number;
  platesPerSide: number[];
  isExact: boolean;
  exceededMaxPlates: boolean;
}

export const DEFAULT_PLATE_INVENTORY: PlateInventoryItem[] = [
  { weightKg: 25, countPerSide: 4, enabled: true },
  { weightKg: 20, countPerSide: 4, enabled: true },
  { weightKg: 15, countPerSide: 2, enabled: true },
  { weightKg: 10, countPerSide: 2, enabled: true },
  { weightKg: 5, countPerSide: 2, enabled: true },
  { weightKg: 2.5, countPerSide: 2, enabled: true },
  { weightKg: 1.25, countPerSide: 2, enabled: true },
];

/**
 * Калькулятор блинов с профилем инвентаря (ALTGYM spec §06-6.3)
 */
export function calculatePlates(
  targetWeightKg: number,
  barbellWeightKg = 20,
  inventory: PlateInventoryItem[] = DEFAULT_PLATE_INVENTORY,
  maxPlatesPerSide = 6,
): PlateCalculationResult {
  if (targetWeightKg <= barbellWeightKg) {
    return {
      targetWeightKg,
      barbellWeightKg,
      achievedWeightKg: barbellWeightKg,
      deltaKg: roundTo(barbellWeightKg - targetWeightKg, 2),
      platesPerSide: [],
      isExact: Math.abs(targetWeightKg - barbellWeightKg) < 0.001,
      exceededMaxPlates: false,
    };
  }

  const targetPerSide = (targetWeightKg - barbellWeightKg) / 2;
  const sorted = [...inventory]
    .filter((item) => item.enabled && item.countPerSide > 0 && item.weightKg > 0)
    .sort((a, b) => b.weightKg - a.weightKg);

  const platesPerSide: number[] = [];
  let remaining = targetPerSide;
  let hitMaxCap = false;

  for (const item of sorted) {
    let used = 0;
    while (used < item.countPerSide && remaining + 1e-6 >= item.weightKg) {
      if (platesPerSide.length >= maxPlatesPerSide) {
        hitMaxCap = true;
        break;
      }
      platesPerSide.push(item.weightKg);
      remaining -= item.weightKg;
      used++;
    }
    if (hitMaxCap) break;
  }

  const perSideSum = platesPerSide.reduce((acc, w) => acc + w, 0);
  const achievedWeightKg = roundTo(barbellWeightKg + 2 * perSideSum, 2);
  const deltaKg = roundTo(achievedWeightKg - targetWeightKg, 2);

  return {
    targetWeightKg,
    barbellWeightKg,
    achievedWeightKg,
    deltaKg,
    platesPerSide,
    isExact: Math.abs(deltaKg) < 0.01,
    exceededMaxPlates: hitMaxCap && Math.abs(deltaKg) >= 0.01,
  };
}

export interface BodyProportionsIdeal {
  chestCm: number;
  waistCm: number;
  hipsCm: number;
  neckCm: number;
  bicepsCm: number;
  forearmCm: number;
  thighCm: number;
  calfCm: number;
}

/**
 * Формула МакКаллума по обхвату запястья W (ALTGYM spec §06-6.4)
 */
export function calculateMcCallumProportions(wristCm: number): BodyProportionsIdeal {
  const chest = wristCm * 6.5;
  return {
    chestCm: roundTo(chest, 1),
    waistCm: roundTo(chest * 0.7, 1),
    hipsCm: roundTo(chest * 0.85, 1),
    neckCm: roundTo(chest * 0.37, 1),
    bicepsCm: roundTo(chest * 0.36, 1),
    forearmCm: roundTo(chest * 0.29, 1),
    thighCm: roundTo(chest * 0.53, 1),
    calfCm: roundTo(chest * 0.34, 1),
  };
}

export interface CaseyButtPotential {
  chestCm: number;
  bicepsCm: number;
  forearmCm: number;
  thighCm: number;
  calfCm: number;
}

/**
 * Формулы Кейси Батта — максимальный мышечный потенциал (ALTGYM spec §06-6.4)
 */
export function calculateCaseyButtPotential(
  wristCm: number,
  ankleCm: number,
  heightCm: number,
): CaseyButtPotential {
  const cmToIn = (cm: number) => cm / 2.54;
  const inToCm = (inch: number) => inch * 2.54;

  const w = cmToIn(wristCm);
  const a = cmToIn(ankleCm);
  const h = cmToIn(heightCm);

  return {
    chestCm: roundTo(inToCm(1.625 * w + 1.3682 * a + 0.3562 * h), 1),
    bicepsCm: roundTo(inToCm(1.2033 * w + 0.1236 * h), 1),
    forearmCm: roundTo(inToCm(0.9626 * w + 0.0989 * h), 1),
    thighCm: roundTo(inToCm(1.3868 * a + 0.1805 * h), 1),
    calfCm: roundTo(inToCm(0.9298 * a + 0.121 * h), 1),
  };
}

export type BiologicalSex = 'male' | 'female';

/**
 * Процент жира US Navy (ALTGYM spec §06-6.5)
 */
export function calculateUsNavyBodyFat(params: {
  sex: BiologicalSex;
  heightCm: number;
  waistCm: number;
  neckCm: number;
  hipsCm?: number;
}): number {
  const { sex, heightCm, waistCm, neckCm, hipsCm = 0 } = params;
  if (heightCm <= 0 || neckCm <= 0 || waistCm <= 0) return 0;

  if (sex === 'male') {
    const diff = waistCm - neckCm;
    if (diff <= 0) return 0;
    const pct =
      495 / (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm)) -
      450;
    return clamp(roundTo(pct, 1), 2, 65);
  }

  const sum = waistCm + hipsCm - neckCm;
  if (sum <= 0) return 0;
  const pct =
    495 / (1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(heightCm)) -
    450;
  return clamp(roundTo(pct, 1), 5, 70);
}

/**
 * Калиперометрия Джексона–Поллока (3 или 7 складок) + уравнение Сири (ALTGYM spec §06-6.5)
 */
export function calculateJacksonPollockBodyFat(params: {
  mode: '3' | '7';
  skinfoldsMm: number[];
  ageYears: number;
}): number {
  const sum = params.skinfoldsMm.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (sum <= 0) return 0;
  const age = clamp(params.ageYears, 15, 90);

  const density =
    params.mode === '3'
      ? 1.10938 - 0.0008267 * sum + 0.0000016 * sum * sum - 0.0002574 * age
      : 1.112 - 0.00043499 * sum + 0.00000055 * sum * sum - 0.00028826 * age;

  if (density <= 0) return 0;
  return clamp(roundTo(495 / density - 450, 1), 2, 65);
}

export type BmiCategory = 'UNDERWEIGHT' | 'NORMAL' | 'OVERWEIGHT' | 'OBESE';

export function calculateBMI(
  weightKg: number,
  heightCm: number,
): { bmi: number; category: BmiCategory } {
  if (weightKg <= 0 || heightCm <= 0) return { bmi: 0, category: 'NORMAL' };
  const hM = heightCm / 100;
  const bmi = roundTo(weightKg / (hM * hM), 1);
  let category: BmiCategory = 'NORMAL';
  if (bmi < 18.5) category = 'UNDERWEIGHT';
  else if (bmi < 25) category = 'NORMAL';
  else if (bmi < 30) category = 'OVERWEIGHT';
  else category = 'OBESE';
  return { bmi, category };
}

export type BmrFormula = 'mifflin' | 'harris' | 'katch';

export function calculateBMR(params: {
  formula: BmrFormula;
  sex: BiologicalSex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
  bodyFatPct?: number;
}): number {
  const { formula, sex, weightKg, heightCm, ageYears, bodyFatPct = 15 } = params;
  if (weightKg <= 0) return 0;

  if (formula === 'katch') {
    const lbm = weightKg * (1 - clamp(bodyFatPct, 3, 60) / 100);
    return Math.round(370 + 21.6 * lbm);
  }
  if (formula === 'harris') {
    const raw =
      sex === 'male'
        ? 88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * ageYears
        : 447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * ageYears;
    return Math.round(raw);
  }
  const raw =
    sex === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * ageYears + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * ageYears - 161;
  return Math.round(raw);
}

export type ActivityMultiplier = 1.2 | 1.375 | 1.55 | 1.725 | 1.9;

export function calculateTDEE(bmr: number, activity: ActivityMultiplier): number {
  return Math.round(bmr * activity);
}

export interface HeartRateZone {
  zone: number;
  nameRu: string;
  nameEn: string;
  minPct: number;
  maxPct: number;
  minBpm: number;
  maxBpm: number;
}

export function calculateHeartRateZones(params: {
  ageYears: number;
  formula?: 'standard' | 'tanaka';
  restingHr?: number;
}): { hrMax: number; zones: HeartRateZone[] } {
  const { ageYears, formula = 'standard', restingHr } = params;
  const hrMax =
    formula === 'tanaka'
      ? Math.round(208 - 0.7 * ageYears)
      : Math.round(220 - ageYears);

  const defs = [
    { zone: 1, nameRu: 'Разминка', nameEn: 'Warm-up', minPct: 50, maxPct: 60 },
    { zone: 2, nameRu: 'Жиросжигание', nameEn: 'Fat Burn', minPct: 60, maxPct: 70 },
    { zone: 3, nameRu: 'Аэробная', nameEn: 'Aerobic', minPct: 70, maxPct: 80 },
    { zone: 4, nameRu: 'Анаэробная', nameEn: 'Anaerobic', minPct: 80, maxPct: 90 },
    { zone: 5, nameRu: 'Максимум', nameEn: 'Maximum', minPct: 90, maxPct: 100 },
  ];

  const calcBpm = (pct: number) =>
    restingHr != null && restingHr > 30
      ? Math.round(restingHr + (pct / 100) * (hrMax - restingHr))
      : Math.round((pct / 100) * hrMax);

  return {
    hrMax,
    zones: defs.map((d) => ({
      ...d,
      minBpm: calcBpm(d.minPct),
      maxBpm: calcBpm(d.maxPct),
    })),
  };
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}
