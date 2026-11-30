export type UnitSystem = 'kg' | 'lb';
export type Locale = 'ru' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';

export type MuscleRegion = 'UPPER' | 'LOWER' | 'CORE';
export type MuscleRole = 'PRIMARY' | 'SECONDARY' | 'STABILIZER';

export type EquipmentType =
  | 'BARBELL'
  | 'DUMBBELL'
  | 'MACHINE'
  | 'CABLE'
  | 'KETTLEBELL'
  | 'BAND'
  | 'BODYWEIGHT'
  | 'SMITH'
  | 'TRAP_BAR'
  | 'TRX'
  | 'CARDIO'
  | 'OTHER';

export type ExerciseMechanic = 'COMPOUND' | 'ISOLATION';
export type DifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

/**
 * 9 режимов учёта подхода (ALTGYM spec §06-1.2)
 */
export type MeasurementMode =
  | 'WEIGHT_REPS'
  | 'BW_ADDED_REPS'
  | 'BW_ASSISTED_REPS'
  | 'REPS_ONLY'
  | 'PAIRED_UNILATERAL_REPS'
  | 'PLATES_BASE_REPS'
  | 'TIME'
  | 'DISTANCE_TIME'
  | 'WEIGHT_DISTANCE_TIME';

/**
 * Теги типа подхода (ALTGYM spec §06-1.5)
 */
export type SetTag = 'W' | 'F' | 'N' | 'D' | 'X' | 'RP' | 'P' | 'C';

/**
 * Уровень тяжести подхода / цветовой индикатор (ALTGYM spec §06-1.5, §07-2.3)
 */
export type SeverityLevel =
  | 'EASY'
  | 'WORKING'
  | 'HARD'
  | 'LIMIT'
  | 'WARMUP'
  | 'FEEDER';

export type UnilateralSide = 'BOTH' | 'LEFT' | 'RIGHT';

/**
 * Латеральность выполнения подхода (1 рукой, 2 сразу, поочерёдно, последовательно Л→П)
 */
export type LateralityMode =
  | 'BILATERAL'
  | 'ALTERNATING'
  | 'SINGLE_LEFT'
  | 'SINGLE_RIGHT'
  | 'UNILATERAL_SEQ';

/**
 * Амплитуда / фаза движения внутри подхода
 */
export type ExecutionAmplitude =
  | 'FULL'
  | 'HALF'
  | 'PARTIAL_BOTTOM'
  | 'PARTIAL_TOP'
  | 'MAX_STRETCH'
  | 'LOCKOUT';

/**
 * Целевой формат подхода (повторения или время, даже на одном тренажёре)
 */
export type ExecutionTarget = 'REPS' | 'TIME';

export type RestAdjustmentKind =
  | 'EXTEND_15'
  | 'EXTEND_30'
  | 'SHORTEN_15'
  | 'INTRA_PAUSE_15'
  | 'INTRA_PAUSE_30'
  | 'MANUAL';

export interface RestAdjustmentEvent {
  deltaSec: number;
  kind: RestAdjustmentKind;
  at: number;
}

export interface TimerChainConfig {
  workSec?: number | null;
  intraSideRestSec?: number | null;
  restAfterSetSec: number;
  restAfterBlockSec?: number | null;
  autoAdvance: boolean;
  autoStartRest: boolean;
}

export type AutofillMode =
  | 'LAST_PROGRAM_WORKOUT'
  | 'LAST_EXERCISE_ANY'
  | 'PROGRAM_PLAN'
  | 'EMPTY';

export type ProgramGoal = 'HYPERTROPHY' | 'STRENGTH' | 'FAT_LOSS' | 'GENERAL';
export type ProgramDayType = 'REGULAR' | 'SUPERSET' | 'TRISET' | 'GIANT' | 'CIRCUIT';
export type WorkoutStatus = 'PLANNED' | 'ACTIVE' | 'FINISHED' | 'CANCELLED';

export type PersonalRecordKind =
  | 'MAX_WEIGHT'
  | 'ONE_RM'
  | 'MAX_REPS'
  | 'MAX_VOLUME_SESSION'
  | 'MAX_TIME'
  | 'MAX_DISTANCE'
  | 'BEST_PACE'
  | 'BEST_KG_PER_M';

export interface MuscleGroup {
  id: string;
  parentId: string | null;
  nameRu: string;
  nameEn: string;
  region: MuscleRegion;
  sortOrder: number;
}

export interface ExerciseMuscleInvolvement {
  muscleId: string;
  role: MuscleRole;
  involvement: number; // 0..1
}

export interface Exercise {
  id: string;
  nameRu: string;
  nameEn: string;
  aliases: string[];
  primaryMuscleId: string;
  secondaryMuscles: ExerciseMuscleInvolvement[];
  equipment: EquipmentType;
  mechanic: ExerciseMechanic;
  difficulty: DifficultyLevel;
  measurementModeDefault: MeasurementMode;
  lateralityDefault?: LateralityMode;
  baseMachineWeightKg?: number | null;
  defaultWeightStepKg: number;
  bwCoefficientDefaultPct?: number | null;
  isPairedDefault?: boolean;
  instructionsRu: string[];
  instructionsEn: string[];
  tags: string[];
  userPinnedNote?: string | null;
  isFavorite?: boolean;
  isArchived?: boolean;
  isCustom?: boolean;
  baseExerciseId?: string | null;
}

export interface ProgramExercise {
  id: string;
  dayId: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  label?: string | null;
  targetSets: number;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetTimeSec?: number | null;
  targetWeightKg?: number | null;
  executionTarget?: ExecutionTarget;
  laterality?: LateralityMode;
  amplitude?: ExecutionAmplitude;
  endPauseSec?: number | null;
  tempo?: string | null;
  restSec: number;
  timerChain?: TimerChainConfig | null;
  rpeTarget?: number | null;
  autofillMode?: AutofillMode | null;
  notes?: string | null;
}

export interface ProgramDay {
  id: string;
  programId: string;
  position: number;
  nameRu: string;
  nameEn: string;
  dayType: ProgramDayType;
  roundsCount?: number | null;
  restSmallSec: number;
  restBigSec: number;
  exercises: ProgramExercise[];
}

export interface Program {
  id: string;
  nameRu: string;
  nameEn: string;
  descriptionRu?: string;
  descriptionEn?: string;
  goal: ProgramGoal;
  level: DifficultyLevel;
  daysPerWeek: number;
  durationWeeks?: number | null;
  isTemplate: boolean;
  color?: string;
  days: ProgramDay[];
}

export interface WorkoutSet {
  id: string;
  workoutExerciseId: string;
  position: number;
  mode: MeasurementMode;
  executionTarget?: ExecutionTarget;
  laterality?: LateralityMode;
  amplitude?: ExecutionAmplitude;
  endPauseSec?: number | null;
  tempo?: string | null;
  isDone: boolean; // false = plan (ghost), true = fact
  tag: SetTag;
  weightKg?: number | null;
  reps?: number | null;
  repsPartial?: number | null;
  side?: UnilateralSide | null;
  isPaired?: boolean;
  repsLeft?: number | null;
  repsRight?: number | null;
  addedKg?: number | null;
  assistKg?: number | null;
  bodyweightSnapshotKg?: number | null;
  bwCoefficientPct?: number | null;
  baseMachineKg?: number | null;
  platesPerSideKg?: number[] | null;
  perSideKg?: number | null;
  timeSec?: number | null;
  distanceM?: number | null;
  speedKmh?: number | null;
  paceMinPerKm?: number | null;
  inclinePct?: number | null;
  caloriesKcal?: number | null;
  heartRateAvg?: number | null;
  rpe?: number | null;
  rir?: number | null;
  severityOverride?: SeverityLevel | null;
  note?: string | null;
  plannedRestSec?: number | null;
  restSecUsed?: number | null;
  intraRestSec?: number | null;
  restAdjustments?: RestAdjustmentEvent[] | null;
  microPhases?: SetMicroPhase[] | null;
  workingWeightKg: number;
  tonnageKg: number;
  completedAt?: number | null;
}

export type MicroPhaseKind = 'DROP' | 'REST_PAUSE' | 'PARTIAL' | 'HOLD';

export interface SetMicroPhase {
  id: string;
  kind: MicroPhaseKind;
  weightKg: number;
  reps?: number | null;
  timeSec?: number | null;
  pauseBeforeSec?: number | null;
  amplitude?: ExecutionAmplitude;
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  position: number;
  supersetGroup?: number | null;
  label?: string | null;
  notes?: string | null; // Level 3a: Workout Exercise Note
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  programId?: string | null;
  programDayId?: string | null;
  title: string;
  status: WorkoutStatus;
  startedAt: number;
  finishedAt?: number | null;
  plannedDate?: number | null;
  durationSec: number;
  bodyweightKg?: number | null;
  feelingRating?: number | null; // 1..5
  energyRating?: number | null; // 1..5
  notes?: string | null; // Level 4: Workout Summary Note
  exercises: WorkoutExercise[];
}

export type MeasurementParamKey =
  | 'bodyweight'
  | 'height'
  | 'bodyfat_pct'
  | 'neck'
  | 'chest'
  | 'waist'
  | 'hips'
  | 'wrist'
  | 'ankle'
  | 'biceps_relaxed'
  | 'biceps_flexed'
  | 'forearm'
  | 'thigh'
  | 'calf';

export interface BodyMeasurement {
  id: string;
  param: MeasurementParamKey;
  value: number;
  unit: 'kg' | 'lb' | 'cm' | 'in' | '%';
  measuredAt: number;
  note?: string | null;
}

export interface PersonalRecord {
  id: string;
  exerciseId: string;
  workoutId: string;
  setId: string;
  kind: PersonalRecordKind;
  value: number;
  achievedAt: number;
}

export interface PlateInventoryItem {
  weightKg: number;
  countPerSide: number;
  enabled: boolean;
}

export interface UserSettings {
  locale: Locale;
  unitSystem: UnitSystem;
  theme: ThemeMode;
  defaultRestSec: number;
  restSmallSec: number;
  restBigSec: number;
  failureExtraRestSec: number;
  countWarmupInTonnage: boolean;
  partialRepCoefficient: number;
  rpeEnabled: boolean;
  rirEnabled: boolean;
  autofillMode: AutofillMode;
  defaultOneRmFormula: OneRmFormula;
  maxPlatesPerSide: number;
  barbellWeightKg: number;
  plateInventory: PlateInventoryItem[];
  availableEquipment: EquipmentType[];
}

export type OneRmFormula =
  | 'epley'
  | 'brzycki'
  | 'lander'
  | 'lombardi'
  | 'mayhew'
  | 'oconner'
  | 'wathan';

export interface MuscleVolumeMetric {
  muscleId: string;
  muscleNameRu: string;
  muscleNameEn: string;
  region: MuscleRegion;
  effectiveSets: number;
  directSets: number;
  tonnageKg: number;
  sharePct: number;
}

export interface AnalyticsPeriodSummary {
  workoutCount: number;
  totalDurationSec: number;
  avgDurationSec: number;
  totalWorkingSets: number;
  totalReps: number;
  totalTonnageKg: number;
  totalStaticKgSec: number;
  muscleBalance: MuscleVolumeMetric[];
  undertrainedMuscles: string[];
  overloadedMuscles: string[];
}

export type ExtraActivityCategory =
  | 'SPA_SAUNA'
  | 'POOL'
  | 'COLD_PLUNGE'
  | 'STRETCHING'
  | 'CUSTOM';

export type SaunaStyle = 'PASSIVE' | 'FAN_WAVING' | 'BROOM_STEAM';
export type PoolMode =
  | 'SWIM_FREESTYLE'
  | 'UNDERWATER_INHALE'
  | 'UNDERWATER_EXHALE'
  | 'BOTTOM_CRAWL';

export interface ExtraActivityLog {
  id: string;
  category: ExtraActivityCategory;
  title: string;
  durationMin: number;
  effortRpe: number; // 1..10
  // Баня / СПА
  saunaRounds?: number | null;
  temperatureC?: number | null;
  saunaStyle?: SaunaStyle | null;
  fanWavingMin?: number | null;
  // Бассейн и гипоксика
  poolMode?: PoolMode | null;
  distanceM?: number | null;
  underwaterMeters?: number | null;
  breathHoldSecAvg?: number | null;
  // Купель / контраст
  coldTempC?: number | null;
  coldPlungeSec?: number | null;
  contrastCycles?: number | null;
  // Растяжка / кастом
  mobilityFocus?: string | null;
  isRestorative?: boolean;
  notes?: string | null;
  loggedAt: number;
}

export type SleepType = 'NIGHT' | 'NAP_POST_WORKOUT' | 'NAP_DAYTIME';

export interface SleepLog {
  id: string;
  type: SleepType;
  durationMin: number;
  qualityRating: number; // 1..10
  postWorkoutDelayMin?: number | null; // минут после тренировки (для дневного досыпа)
  awakenings?: number | null;
  notes?: string | null;
  loggedAt: number;
}

export interface AthleteAdaptationProfile {
  /** Общий уровень адаптации ЦНС к нагрузкам (1 — новичок, 10 — высокоадаптированный атлет) */
  cnsAdaptationLevel: number;
  /** Термальная адаптация к бане, парению веером и купели (1..10) */
  thermalAdaptationLevel: number;
  /** Гипоксическая адаптация к задержке дыхания и ползанию по дну (1..10) */
  hypoxiaToleranceLevel: number;
  /** Хроническая недельная нагрузка для расчёта привычного фона (AU) */
  chronicBaselineLoadAu: number;
}

export type CnsOverloadStatus =
  | 'OPTIMAL'
  | 'PRODUCTIVE_STRAIN'
  | 'PRE_OVERLOAD'
  | 'OVERLOADED';

export interface ActivityImpactBreakdown {
  id: string;
  title: string;
  category: ExtraActivityCategory;
  cnsStressAu: number;
  hypoxicLoadAu: number;
  thermalContrastAu: number;
  recoveryCreditAu: number;
}

export interface CnsOverloadReport {
  gymLoadAu: number;
  spaAndExtraStressAu: number;
  hypoxicTotalAu: number;
  thermalContrastAu: number;
  totalAcuteLoadAu: number;
  sleepRecoveryAu: number;
  postWorkoutNapBonusAu: number;
  activityRecoveryAu: number;
  adaptationBufferAu: number;
  totalRecoveryAu: number;
  netLoadAu: number;
  /** Процент заполнения текущей адаптационной ёмкости ЦНС (>100% = перегрузка) */
  cnsOverloadPct: number;
  readinessScore: number; // 0..100
  adaptationIndex: number; // 0..100
  status: CnsOverloadStatus;
  statusLabelRu: string;
  recommendationRu: string;
  activityBreakdown: ActivityImpactBreakdown[];
}

export interface MealItemEstimate {
  nameRu: string;
  portionGrams: number;
  caloriesKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface MealLog {
  id: string;
  titleRu: string;
  items: MealItemEstimate[];
  totalCaloriesKcal: number;
  totalProteinG: number;
  totalFatG: number;
  totalCarbsG: number;
  confidenceNoteRu?: string | null;
  photoDataUrl?: string | null;
  loggedAt: number;
}

export interface SpaTemplate {
  id: string;
  title: string;
  description: string;
  items: Array<Omit<ExtraActivityLog, 'id' | 'loggedAt'>>;
}

export interface HistoryExerciseSummary {
  exerciseId: string;
  exerciseNameRu: string;
  amplitudeSummary: string;
  bestWorkingWeightKg: number;
  avgRestUsedSec: number;
  plannedRestSec: number;
  stimulatingSets: number;
}

export interface WorkoutHistoryEntry {
  id: string;
  title: string;
  finishedAt: number;
  durationSec: number;
  qualityScore: number;
  physiologicalLoad: number;
  cnsOverloadPct: number;
  totalTonnageKg: number;
  totalStaticKgSec: number;
  completedSets: number;
  exercisesSummary: HistoryExerciseSummary[];
  setsSnapshot: Array<WorkoutSet & { exerciseId?: string }>;
}

export interface AdaptiveNutritionTargets {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  waterMl: number;
  electrolyteNoteRu: string;
  reasonRu: string;
}

export interface AiGatewayPublicInfo {
  id: string;
  label: string;
  hasKey: boolean;
  isCustomProxy: boolean;
}
