import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Sparkles,
  Trash2,
  TrendingUp,
  Waves,
} from 'lucide-react';
import { MUSCLE_GROUPS } from '../data/muscles';
import {
  calculateAll1RM,
  calculateMcCallumProportions,
  calculateUsNavyBodyFat,
} from '../domain/calculators';
import {
  buildExerciseRowsForActiveSession,
  buildExerciseRowsForHistoryEntry,
  computeActiveSessionCompactStats,
  computeHistoryEntryCompactStats,
  diffWorkoutAgainstPattern,
  formatDurationHms,
  formatDurationMmSs,
  formatRuWeekdayDate,
  formatTonnageCompact,
  type ActivePatternLink,
  type DrilldownExerciseRow,
} from '../domain/diaryPatterns';
import type { DailyCnsPoint, SmartAutofillSuggestion } from '../domain/progression';
import {
  applyLiveRestAdjustment,
  type LiveRestSessionState,
  type TimerChainStep,
} from '../domain/timerChain';
import type { WorkoutIntensityReport } from '../domain/intensity';
import type {
  AdaptiveNutritionTargets,
  AthleteAdaptationProfile,
  BodyMeasurement,
  CnsOverloadReport,
  EquipmentType,
  ExecutionAmplitude,
  Exercise,
  ExtraActivityLog,
  LateralityMode,
  MealLog,
  MeasurementParamKey,
  Program,
  ProgramDay,
  ProgramExercise,
  RestAdjustmentKind,
  SleepLog,
  SpaTemplate,
  WorkoutHistoryEntry,
  WorkoutSet,
} from '../domain/types';
import { AiAssistantPanel, type ParsedVoiceCommand } from './AiAssistantPanel';
import { ExercisePickerSheet } from './ExercisePickerSheet';
import { MuscleThumbBadge } from './MuscleThumbBadge';
import { SetExecutionRow } from './SetExecutionRow';
import { formatSeconds, TimerChainRunner } from './TimerChainRunner';
import type { Apparatus3DMode } from './WeightStack3D';

const WeightStack3D = lazy(() =>
  import('./WeightStack3D').then((m) => ({ default: m.WeightStack3D })),
);
const RecoveryAndNutritionPanel = lazy(() =>
  import('./RecoveryAndNutritionPanel').then((m) => ({
    default: m.RecoveryAndNutritionPanel,
  })),
);

export type DiarySubView =
  | 'root'
  | 'all-workouts'
  | 'all-programs'
  | 'program-detail'
  | 'workout-detail'
  | 'exercise-detail'
  | 'measurements'
  | 'recovery';

interface DiariesSectionProps {
  subView: DiarySubView;
  onChangeSubView: (view: DiarySubView) => void;
  openedWorkoutMode: 'active' | 'history';
  openedHistoryId: string | null;
  onOpenActiveWorkout: () => void;
  onOpenHistoryWorkout: (historyId: string) => void;
  hasActiveSessionStarted: boolean;
  workoutStartedAt: number;
  activePatternLink: ActivePatternLink | null;
  programs: Program[];
  allExercises: Exercise[];
  programItems: Array<{ programExercise: ProgramExercise; exercise: Exercise }>;
  setsByExercise: Record<string, WorkoutSet[]>;
  selectedExerciseIdx: number;
  onSelectExerciseIdx: (idx: number) => void;
  workoutHistory: WorkoutHistoryEntry[];
  bodyMeasurements: BodyMeasurement[];
  bodyweightKg: number;
  onChangeBodyweightKg: (kg: number) => void;
  onAddBodyMeasurement: (param: MeasurementParamKey, value: number, unit: BodyMeasurement['unit']) => void;
  onStartEmptyWorkout: () => void;
  onStartFromPatternDay: (program: Program, day: ProgramDay) => void;
  onUpdatePatternFromWorkout: () => void;
  onSaveWorkoutAsProgram: (title: string) => void;
  onAddExerciseToPatternDay: (programId: string, dayId: string, exercise: Exercise) => void;
  onRemoveExerciseFromPatternDay: (programId: string, dayId: string, programExerciseId: string) => void;
  onAddExerciseToWorkout: (exerciseId: string) => void;
  onRemoveExerciseFromWorkout: (programExerciseId: string) => void;
  onCreateCustomExercise: (exercise: Exercise) => void;
  onAddSetToExercise: (programExerciseId: string) => void;
  onUpdateSet: (programExerciseId: string, setId: string, patch: Partial<WorkoutSet>) => void;
  onConfirmSet: (programExerciseId: string, setItem: WorkoutSet) => void;
  onDuplicateSet: (programExerciseId: string, setItem: WorkoutSet) => void;
  smartSuggestion: SmartAutofillSuggestion | null;
  onApplySmartSuggestion: (setItem: WorkoutSet) => void;
  onFinishWorkoutToHistory: (updatePatternAlso?: boolean) => void;
  onResetActiveSession: () => void;
  onRepeatHistoryWorkout: (entry: WorkoutHistoryEntry) => void;
  // 3D + Timer + AI + Recovery Props
  intensityReport: WorkoutIntensityReport;
  cnsReport: CnsOverloadReport;
  cnsTrend: DailyCnsPoint[];
  activeStackWeightKg: number;
  stackLiftTrigger: number;
  isAudioMuted: boolean;
  onToggleAudioMute: () => void;
  onAdjustStackWeight: (kg: number) => void;
  timerChain: TimerChainStep[];
  activeStepIndex: number;
  timerState: LiveRestSessionState;
  isTimerRunning: boolean;
  onToggleTimerRun: () => void;
  onJumpToChainStep: (idx: number, autoStart: boolean) => void;
  onAdjustRestTimer: (deltaSec: number, kind: RestAdjustmentKind) => void;
  gatewayProfileId: string;
  autoFailover: boolean;
  onChangeGateway: (id: string) => void;
  onToggleFailover: (val: boolean) => void;
  onExecuteVoiceCommand: (cmd: ParsedVoiceCommand) => void;
  onApplyMovementForm: (lat: LateralityMode, amp: ExecutionAmplitude) => void;
  extraActivities: ExtraActivityLog[];
  sleepLogs: SleepLog[];
  meals: MealLog[];
  adaptationProfile: AthleteAdaptationProfile;
  spaTemplates: SpaTemplate[];
  adaptiveNutrition: AdaptiveNutritionTargets;
  onApplySpaTemplate: (tpl: SpaTemplate) => void;
  onSaveCurrentAsTemplate: (title: string) => void;
  onRemoveSpaTemplate: (id: string) => void;
  onAddActivity: (act: ExtraActivityLog) => void;
  onRemoveActivity: (id: string) => void;
  onAddSleep: (s: SleepLog) => void;
  onRemoveSleep: (id: string) => void;
  onUpdateProfile: (patch: Partial<AthleteAdaptationProfile>) => void;
  onAddMeal: (meal: MealLog) => void;
  onRemoveMeal: (id: string) => void;
  onOpenAnalytics: () => void;
}

const MEASUREMENT_LABELS: Record<MeasurementParamKey, { label: string; unit: BodyMeasurement['unit'] }> = {
  bodyweight: { label: 'Вес тела', unit: 'kg' },
  height: { label: 'Рост', unit: 'cm' },
  bodyfat_pct: { label: 'Жировая прослойка', unit: '%' },
  neck: { label: 'Шея', unit: 'cm' },
  chest: { label: 'Грудь', unit: 'cm' },
  waist: { label: 'Талия', unit: 'cm' },
  hips: { label: 'Таз / бёдра', unit: 'cm' },
  wrist: { label: 'Запястье', unit: 'cm' },
  ankle: { label: 'Лодыжка', unit: 'cm' },
  biceps_relaxed: { label: 'Бицепс (расслабленный)', unit: 'cm' },
  biceps_flexed: { label: 'Бицепс (напряжённый)', unit: 'cm' },
  forearm: { label: 'Предплечье', unit: 'cm' },
  thigh: { label: 'Бедро', unit: 'cm' },
  calf: { label: 'Икры', unit: 'cm' },
};

function inferApparatusMode(equipment?: EquipmentType): Apparatus3DMode {
  if (equipment === 'BARBELL' || equipment === 'SMITH' || equipment === 'TRAP_BAR') {
    return 'BARBELL';
  }
  if (equipment === 'DUMBBELL' || equipment === 'KETTLEBELL') {
    return 'DUMBBELL';
  }
  return 'STACK';
}

function getSeverityStripClass(setItem: WorkoutSet): string {
  if (setItem.tag === 'X' || setItem.severityOverride === 'LIMIT' || (setItem.rpe ?? 0) >= 9.5) {
    return 'bg-rose-500';
  }
  if (setItem.isDone) {
    return 'bg-pink-500';
  }
  if (setItem.tag === 'W') {
    return 'bg-zinc-500';
  }
  return 'bg-zinc-700';
}

export function DiariesSection(props: DiariesSectionProps) {
  const {
    subView,
    onChangeSubView,
    openedWorkoutMode,
    openedHistoryId,
    onOpenActiveWorkout,
    onOpenHistoryWorkout,
    hasActiveSessionStarted,
    workoutStartedAt,
    activePatternLink,
    programs,
    allExercises,
    programItems,
    setsByExercise,
    selectedExerciseIdx,
    onSelectExerciseIdx,
    workoutHistory,
    bodyMeasurements,
    bodyweightKg,
    onChangeBodyweightKg,
    onAddBodyMeasurement,
    onStartEmptyWorkout,
    onStartFromPatternDay,
    onUpdatePatternFromWorkout,
    onSaveWorkoutAsProgram,
    onAddExerciseToPatternDay,
    onRemoveExerciseFromPatternDay,
    onAddExerciseToWorkout,
    onRemoveExerciseFromWorkout,
    onCreateCustomExercise,
    onAddSetToExercise,
    onUpdateSet,
    onConfirmSet,
    onDuplicateSet,
    smartSuggestion,
    onApplySmartSuggestion,
    onFinishWorkoutToHistory,
    onResetActiveSession,
    onRepeatHistoryWorkout,
    intensityReport,
    cnsReport,
    activeStackWeightKg,
    stackLiftTrigger,
    isAudioMuted,
    onToggleAudioMute,
    onAdjustStackWeight,
    timerChain,
    activeStepIndex,
    timerState,
    isTimerRunning,
    onToggleTimerRun,
    onJumpToChainStep,
    onAdjustRestTimer,
    gatewayProfileId,
    autoFailover,
    onChangeGateway,
    onToggleFailover,
    onExecuteVoiceCommand,
    onApplyMovementForm,
    extraActivities,
    sleepLogs,
    meals,
    adaptationProfile,
    spaTemplates,
    adaptiveNutrition,
    onApplySpaTemplate,
    onSaveCurrentAsTemplate,
    onRemoveSpaTemplate,
    onAddActivity,
    onRemoveActivity,
    onAddSleep,
    onRemoveSleep,
    onUpdateProfile,
    onAddMeal,
    onRemoveMeal,
    onOpenAnalytics,
  } = props;

  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id ?? '');
  const [pickerTarget, setPickerTarget] = useState<
    | null
    | { mode: 'workout' }
    | { mode: 'pattern'; programId: string; dayId: string }
  >(null);
  const [openedHistoryExIdx, setOpenedHistoryExIdx] = useState(0);
  const [expandedSetId, setExpandedSetId] = useState<string | null>(null);
  const [setFilterMode, setSetFilterMode] = useState<'current' | 'with_previous'>('with_previous');
  const [considerMeasures, setConsiderMeasures] = useState(true);
  const [exercisePane, setExercisePane] = useState<'sets' | 'stack' | 'ai'>('sets');
  const [menuOpen, setMenuOpen] = useState(false);
  const [rootFabOpen, setRootFabOpen] = useState(false);
  const [savePatternName, setSavePatternName] = useState('');
  const [showSavePatternPrompt, setShowSavePatternPrompt] = useState(false);
  const [showExerciseTrend, setShowExerciseTrend] = useState(false);

  // Body measurement quick form
  const [measureParam, setMeasureParam] = useState<MeasurementParamKey>('waist');
  const [measureValue, setMeasureValue] = useState('80');

  const exerciseMap = useMemo(
    () => new Map(allExercises.map((ex) => [ex.id, ex])),
    [allExercises],
  );

  const sortedHistory = useMemo(
    () =>
      [...workoutHistory].sort(
        (a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime(),
      ),
    [workoutHistory],
  );

  const activeSessionCompact = useMemo(
    () =>
      computeActiveSessionCompactStats({
        programItems,
        setsByExercise,
        durationSec: Math.max(60, Math.round((Date.now() - workoutStartedAt) / 1000)),
        qualityScore: intensityReport.qualityScore,
      }),
    [programItems, setsByExercise, workoutStartedAt, intensityReport.qualityScore],
  );

  const activeExerciseRows = useMemo(
    () =>
      buildExerciseRowsForActiveSession(
        programItems,
        setsByExercise,
        intensityReport.qualityScore,
      ),
    [programItems, setsByExercise, intensityReport.qualityScore],
  );

  const openedHistoryEntry = useMemo(
    () => workoutHistory.find((h) => h.id === openedHistoryId) ?? workoutHistory[0] ?? null,
    [workoutHistory, openedHistoryId],
  );

  const openedHistoryRows = useMemo(
    () =>
      openedHistoryEntry
        ? buildExerciseRowsForHistoryEntry(openedHistoryEntry, exerciseMap)
        : [],
    [openedHistoryEntry, exerciseMap],
  );

  const isViewingActiveWorkout = openedWorkoutMode === 'active';
  const currentWorkoutRows = isViewingActiveWorkout ? activeExerciseRows : openedHistoryRows;

  // Linked Pattern Lookup & Live Diff
  const linkedProgramDay = useMemo(() => {
    if (!activePatternLink) return null;
    const prog = programs.find((p) => p.id === activePatternLink.programId);
    return prog?.days.find((d) => d.id === activePatternLink.dayId) ?? null;
  }, [activePatternLink, programs]);

  const patternDiff = useMemo(() => {
    if (!isViewingActiveWorkout || !linkedProgramDay) {
      return {
        hasChanges: false,
        addedExercisesCount: 0,
        removedExercisesCount: 0,
        modifiedExercisesCount: 0,
        summaryRu: '',
      };
    }
    return diffWorkoutAgainstPattern(
      linkedProgramDay,
      programItems.map((i) => i.programExercise),
      setsByExercise,
    );
  }, [isViewingActiveWorkout, linkedProgramDay, programItems, setsByExercise]);

  const addedExerciseIdsSet = useMemo(
    () => new Set(programItems.map((i) => i.exercise.id)),
    [programItems],
  );

  // Selected Exercise inside exercise-detail
  const activeItem = isViewingActiveWorkout ? programItems[selectedExerciseIdx] ?? null : null;
  const currentDrilldownRow: DrilldownExerciseRow | null = isViewingActiveWorkout
    ? activeExerciseRows[selectedExerciseIdx] ?? null
    : openedHistoryRows[openedHistoryExIdx] ?? null;

  const activeTargetSet = useMemo(() => {
    if (!activeItem) return null;
    const sets = setsByExercise[activeItem.programExercise.id] ?? [];
    return sets.find((s) => !s.isDone) ?? sets[0] ?? null;
  }, [activeItem, setsByExercise]);

  // Previous historical workout sets for this exact exercise (for Screenshot 5 "+Предыдущие" & deltas!)
  const previousExerciseSession = useMemo(() => {
    if (!currentDrilldownRow) return null;
    const exId = currentDrilldownRow.exerciseId;
    for (const h of sortedHistory) {
      if (!isViewingActiveWorkout && openedHistoryEntry?.id === h.id) continue;
      const matchingSets = h.setsSnapshot.filter((s) => s.exerciseId === exId);
      const matchingSummary = h.exercisesSummary.find((es) => es.exerciseId === exId);
      if (matchingSets.length > 0 || matchingSummary) {
        const sets: WorkoutSet[] =
          matchingSets.length > 0
            ? matchingSets
            : Array.from(
                { length: Math.max(1, Math.round(matchingSummary?.stimulatingSets ?? 3)) },
                (_, i): WorkoutSet => ({
                  id: `hist-virtual-${h.id}-${i}`,
                  workoutExerciseId: h.id,
                  position: i + 1,
                  mode: 'WEIGHT_REPS',
                  isDone: true,
                  tag: 'N',
                  weightKg: matchingSummary?.bestWorkingWeightKg ?? 0,
                  reps: 10,
                  workingWeightKg: matchingSummary?.bestWorkingWeightKg ?? 0,
                  tonnageKg: (matchingSummary?.bestWorkingWeightKg ?? 0) * 10,
                }),
              );
        const totalTonnage = sets.reduce((sum, s) => sum + s.tonnageKg, 0);
        const totalReps = sets.reduce((sum, s) => sum + (s.reps ?? 0), 0);
        return {
          entry: h,
          dateShort: formatRuWeekdayDate(h.finishedAt).shortDateLabel,
          sets,
          totalTonnageKg: Math.round(totalTonnage),
          totalReps,
          qualityScore: Math.round(h.qualityScore),
          restSec: matchingSummary?.avgRestUsedSec ?? 90,
        };
      }
    }
    return null;
  }, [currentDrilldownRow, sortedHistory, isViewingActiveWorkout, openedHistoryEntry]);

  // Latest body measurement map
  const latestMeasurementsMap = useMemo(() => {
    const map = new Map<MeasurementParamKey, BodyMeasurement>();
    for (const m of bodyMeasurements) {
      if (!map.has(m.param)) map.set(m.param, m);
    }
    return map;
  }, [bodyMeasurements]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? programs[0] ?? null,
    [programs, selectedProgramId],
  );

  // Latest active workout summary if started
  const { dateLabel: activeDateLabel, timeLabel: activeTimeLabel } =
    formatRuWeekdayDate(workoutStartedAt);

  // -------------------------
  // RENDER: SUBVIEW = RECOVERY (СПА, сон и питание)
  // -------------------------
  if (subView === 'recovery') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-zinc-800/90 pb-3">
          <button
            type="button"
            onClick={() => onChangeSubView('root')}
            className="flex min-h-[44px] items-center gap-2 text-sm font-medium text-white hover:text-pink-400"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Дневники · СПА, сон и питание</span>
          </button>
        </div>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-6 text-sm text-zinc-400">
              Загрузка модуля СПА, сна и питания...
            </div>
          }
        >
          <RecoveryAndNutritionPanel
            activities={extraActivities}
            sleepLogs={sleepLogs}
            meals={meals}
            adaptationProfile={adaptationProfile}
            cnsReport={cnsReport}
            spaTemplates={spaTemplates}
            adaptiveNutrition={adaptiveNutrition}
            bodyweightKg={bodyweightKg}
            onChangeBodyweightKg={onChangeBodyweightKg}
            gatewayProfileId={gatewayProfileId}
            autoFailover={autoFailover}
            onApplySpaTemplate={onApplySpaTemplate}
            onSaveCurrentAsTemplate={onSaveCurrentAsTemplate}
            onRemoveSpaTemplate={onRemoveSpaTemplate}
            onAddActivity={onAddActivity}
            onRemoveActivity={onRemoveActivity}
            onAddSleep={onAddSleep}
            onRemoveSleep={onRemoveSleep}
            onUpdateProfile={onUpdateProfile}
            onAddMeal={onAddMeal}
            onRemoveMeal={onRemoveMeal}
          />
        </Suspense>
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = MEASUREMENTS (ЗАМЕРЫ ТЕЛА)
  // -------------------------
  if (subView === 'measurements') {
    const waist = latestMeasurementsMap.get('waist')?.value ?? 81;
    const neck = latestMeasurementsMap.get('neck')?.value ?? 39;
    const height = latestMeasurementsMap.get('height')?.value ?? 180;
    const wrist = latestMeasurementsMap.get('wrist')?.value ?? 17.5;
    const bodyFatPct = calculateUsNavyBodyFat({
      sex: 'male',
      heightCm: height,
      waistCm: waist,
      neckCm: neck,
    });
    const idealProps = calculateMcCallumProportions(wrist);

    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-zinc-800/90 pb-3">
          <button
            type="button"
            onClick={() => onChangeSubView('root')}
            className="flex min-h-[44px] items-center gap-2 text-base font-semibold text-white hover:text-pink-400"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Замеры тела</span>
          </button>
          <span className="font-mono-num text-xs text-pink-400">
            Жир (USMC): {bodyFatPct}%
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Quick Measurement Logger */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = Number(measureValue);
              if (!Number.isFinite(num) || num <= 0) return;
              onAddBodyMeasurement(
                measureParam,
                num,
                MEASUREMENT_LABELS[measureParam].unit,
              );
            }}
            className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-[#111116] p-4 lg:col-span-5"
          >
            <h3 className="text-sm font-semibold text-white">Добавить новый замер</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Параметр</span>
                <select
                  value={measureParam}
                  onChange={(e) =>
                    setMeasureParam(e.target.value as MeasurementParamKey)
                  }
                  className="h-11 rounded-xl border border-zinc-800 bg-black px-2.5 text-sm text-white"
                >
                  {(Object.keys(MEASUREMENT_LABELS) as MeasurementParamKey[]).map((key) => (
                    <option key={key} value={key}>
                      {MEASUREMENT_LABELS[key].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Значение ({MEASUREMENT_LABELS[measureParam].unit})</span>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={measureValue}
                  onChange={(e) => setMeasureValue(e.target.value)}
                  className="font-mono-num h-11 rounded-xl border border-zinc-800 bg-black px-3 text-sm text-white"
                />
              </label>
            </div>
            <button
              type="submit"
              className="h-11 rounded-xl bg-pink-600 text-sm font-semibold text-white hover:bg-pink-500"
            >
              Записать замер
            </button>

            <div className="mt-2 rounded-xl border border-zinc-800/80 bg-black/60 p-3 text-xs">
              <p className="font-semibold text-zinc-200">
                Ориентир пропорций (МакКаллум при запястье {wrist} см)
              </p>
              <div className="font-mono-num mt-2 grid grid-cols-2 gap-1.5 text-zinc-400">
                <span>Грудь: {idealProps.chestCm} см</span>
                <span>Талия: {idealProps.waistCm} см</span>
                <span>Бицепс: {idealProps.bicepsCm} см</span>
                <span>Бедро: {idealProps.thighCm} см</span>
              </div>
            </div>
          </form>

          {/* Latest & History List */}
          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116] lg:col-span-7">
            {bodyMeasurements.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">
                    {MEASUREMENT_LABELS[m.param].label}
                  </p>
                  <p className="font-mono-num text-xs text-zinc-500">
                    {formatRuWeekdayDate(m.measuredAt).dateLabel}
                  </p>
                </div>
                <span className="font-mono-num text-base font-semibold text-pink-400">
                  {m.value} {m.unit === 'kg' ? 'кг' : m.unit === 'cm' ? 'см' : m.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = PROGRAM DETAIL / ALL PROGRAMS (ПРОГРАММЫ / ПАТТЕРНЫ)
  // -------------------------
  if (subView === 'all-programs' || subView === 'program-detail') {
    const activeProgram = subView === 'program-detail' ? selectedProgram : null;
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-zinc-800/90 pb-3">
          <button
            type="button"
            onClick={() =>
              onChangeSubView(activeProgram ? 'all-programs' : 'root')
            }
            className="flex min-h-[44px] items-center gap-2 text-base font-semibold text-white hover:text-pink-400"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>
              {activeProgram ? activeProgram.nameRu : 'Программы и паттерны'}
            </span>
          </button>

          {!activeProgram && programItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSavePatternPrompt((v) => !v)}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-pink-600 px-3 text-xs font-semibold text-white hover:bg-pink-500"
            >
              <Plus className="h-4 w-4" />
              <span>Из текущей тренировки</span>
            </button>
          )}
        </div>

        {showSavePatternPrompt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!savePatternName.trim()) return;
              onSaveWorkoutAsProgram(savePatternName.trim());
              setSavePatternName('');
              setShowSavePatternPrompt(false);
            }}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-pink-500/40 bg-[#141418] p-3.5"
          >
            <input
              type="text"
              required
              value={savePatternName}
              onChange={(e) => setSavePatternName(e.target.value)}
              placeholder="Название нового паттерна (напр. Фуллбоди Сила)"
              className="h-10 min-w-[220px] flex-1 rounded-xl border border-zinc-700 bg-black px-3 text-sm text-white"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-pink-600 px-4 text-xs font-semibold text-white hover:bg-pink-500"
            >
              Сохранить паттерн
            </button>
          </form>
        )}

        {activeProgram ? (
          <div className="flex flex-col gap-4">
            {activeProgram.descriptionRu && (
              <p className="text-sm text-zinc-400">{activeProgram.descriptionRu}</p>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              {activeProgram.days.map((day) => (
                <article
                  key={day.id}
                  className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-[#111116] p-4"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-zinc-800/80 pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        {day.nameRu}
                      </h3>
                      <p className="font-mono-num mt-0.5 text-xs text-zinc-400">
                        {day.exercises.length} упр. · Отдых {day.restBigSec}с
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartFromPatternDay(activeProgram, day)}
                      className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-pink-600 px-3.5 text-xs font-semibold text-white hover:bg-pink-500"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Начать</span>
                    </button>
                  </div>

                  <div className="divide-y divide-zinc-800/60">
                    {day.exercises.map((pe, idx) => {
                      const ex = exerciseMap.get(pe.exerciseId);
                      return (
                        <div
                          key={pe.id}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="font-mono-num w-5 shrink-0 text-zinc-500">
                              {idx + 1}.
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-white">
                                {ex?.nameRu ?? pe.exerciseId}
                              </p>
                              <p className="font-mono-num text-zinc-400">
                                {pe.targetSets} подх. ×{' '}
                                {pe.executionTarget === 'TIME'
                                  ? `${pe.targetTimeSec ?? 45}с`
                                  : `${pe.targetRepsMin ?? 8}–${pe.targetRepsMax ?? pe.targetRepsMin ?? 12}`}{' '}
                                {pe.targetWeightKg ? `· ${pe.targetWeightKg} кг` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveExerciseFromPatternDay(
                                activeProgram.id,
                                day.id,
                                pe.id,
                              )
                            }
                            aria-label={`Удалить ${ex?.nameRu ?? pe.exerciseId} из паттерна`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-900 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPickerTarget({
                        mode: 'pattern',
                        programId: activeProgram.id,
                        dayId: day.id,
                      })
                    }
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-black/70 text-xs font-medium text-pink-400 hover:border-pink-500/40"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Добавить упражнение в паттерн</span>
                  </button>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116]">
            {programs.map((prog) => {
              const exCount = prog.days.reduce((s, d) => s + d.exercises.length, 0);
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setSelectedProgramId(prog.id);
                    onChangeSubView('program-detail');
                  }}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-zinc-900/60"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
                    <ClipboardList className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium text-white">{prog.nameRu}</p>
                    {prog.descriptionRu && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">
                        {prog.descriptionRu}
                      </p>
                    )}
                    <p className="font-mono-num mt-1 text-xs text-zinc-500">
                      {prog.days.length} дн. · {exCount} упр. · {prog.daysPerWeek} раз/нед
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {pickerTarget && (
          <ExercisePickerSheet
            exercises={allExercises}
            muscleGroups={MUSCLE_GROUPS}
            onSelectExercise={(ex) => {
              if (pickerTarget.mode === 'pattern') {
                onAddExerciseToPatternDay(pickerTarget.programId, pickerTarget.dayId, ex);
              }
              setPickerTarget(null);
            }}
            onCreateCustomExercise={onCreateCustomExercise}
            onClose={() => setPickerTarget(null)}
          />
        )}
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = ALL WORKOUTS (ВСЕ ТРЕНИРОВКИ)
  // -------------------------
  if (subView === 'all-workouts') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-zinc-800/90 pb-3">
          <button
            type="button"
            onClick={() => onChangeSubView('root')}
            className="flex min-h-[44px] items-center gap-2 text-base font-semibold text-white hover:text-pink-400"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Все тренировки ({workoutHistory.length})</span>
          </button>
          <button
            type="button"
            onClick={onStartEmptyWorkout}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-pink-600 px-3 text-xs font-semibold text-white hover:bg-pink-500"
          >
            <Plus className="h-4 w-4" />
            <span>Начать</span>
          </button>
        </div>

        <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116]">
          {hasActiveSessionStarted && (
            <button
              type="button"
              onClick={onOpenActiveWorkout}
              className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-zinc-900/70"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-pink-500 bg-pink-600/15 text-pink-400">
                <Dumbbell className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-white">
                    {activeDateLabel} · Текущая
                  </span>
                  <span className="font-mono-num shrink-0 text-xs text-pink-400">
                    {activeTimeLabel}
                  </span>
                </div>
                <p className="font-mono-num mt-1 text-right text-xs text-zinc-400">
                  {formatDurationHms(activeSessionCompact.durationSec)} •{' '}
                  {formatTonnageCompact(activeSessionCompact.totalTonnageKg)} •{' '}
                  {activeSessionCompact.exerciseCount} / {activeSessionCompact.setCount} /{' '}
                  {activeSessionCompact.totalReps} •{' '}
                  <span className="text-pink-400">{activeSessionCompact.qualityScore}%</span>
                </p>
              </div>
            </button>
          )}

          {sortedHistory.map((entry) => {
            const compact = computeHistoryEntryCompactStats(entry);
            const { dateLabel, timeLabel } = formatRuWeekdayDate(entry.finishedAt);
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenHistoryWorkout(entry.id)}
                className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-zinc-900/70"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
                  <Dumbbell className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-white">
                      {dateLabel}
                    </span>
                    <span className="font-mono-num shrink-0 text-xs text-zinc-400">
                      {timeLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">{entry.title}</p>
                  <p className="font-mono-num mt-1 text-right text-xs text-zinc-400">
                    {formatDurationHms(compact.durationSec)} •{' '}
                    {formatTonnageCompact(compact.totalTonnageKg)} •{' '}
                    {compact.exerciseCount} / {compact.setCount} / {compact.totalReps} •{' '}
                    <span className="text-pink-400">{compact.qualityScore}%</span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = EXERCISE DETAIL (УПРАЖНЕНИЕ — SCREENSHOT 5)
  // -------------------------
  if (subView === 'exercise-detail' && currentDrilldownRow) {
    const activeSets = isViewingActiveWorkout
      ? setsByExercise[currentDrilldownRow.programExerciseId] ?? []
      : currentDrilldownRow.sets;
    const prevSets = previousExerciseSession?.sets ?? [];

    const currentExTonnage = currentDrilldownRow.tonnageKg;
    const currentExReps = currentDrilldownRow.totalReps;
    const currentExDoneCount = currentDrilldownRow.doneSets;

    return (
      <div className="flex flex-col gap-4">
        {/* Top Screen Bar mirroring Screenshot 5 */}
        <div className="relative flex items-center justify-between border-b border-zinc-800/90 pb-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSubView('workout-detail')}
              aria-label="Назад к упражнениям тренировки"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-zinc-900"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold text-white">Упражнение</h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowExerciseTrend((v) => !v)}
              aria-label="График упражнения"
              className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                showExerciseTrend ? 'bg-pink-600/20 text-pink-400' : 'text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              <TrendingUp className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Меню упражнения"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-200 hover:bg-zinc-900"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 z-30 flex min-w-[220px] flex-col rounded-2xl border border-zinc-800 bg-[#141418] p-1.5 shadow-2xl"
            >
              {isViewingActiveWorkout && activeTargetSet && smartSuggestion && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onApplySmartSuggestion(activeTargetSet);
                    setMenuOpen(false);
                  }}
                  className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-pink-300 hover:bg-zinc-900"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Применить автоплан ИИ</span>
                </button>
              )}
              {isViewingActiveWorkout && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAddSetToExercise(currentDrilldownRow.programExerciseId);
                      setMenuOpen(false);
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-white hover:bg-zinc-900"
                  >
                    <Plus className="h-4 w-4 text-pink-400" />
                    <span>Добавить подход</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const peId = currentDrilldownRow.programExerciseId;
                      setMenuOpen(false);
                      onRemoveExerciseFromWorkout(peId);
                      onChangeSubView('workout-detail');
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-rose-400 hover:bg-zinc-900"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Удалить из тренировки</span>
                  </button>
                </>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAnalytics();
                }}
                className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-zinc-300 hover:bg-zinc-900"
              >
                <TrendingUp className="h-4 w-4" />
                <span>Подробная аналитика</span>
              </button>
            </div>
          )}
        </div>

        {/* Exercise Title & Setup Strip */}
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex min-w-0 items-center gap-3">
            <MuscleThumbBadge
              muscleGroupId={currentDrilldownRow.primaryMuscleId ?? 'chest.mid'}
              size={48}
            />
            <div className="min-w-0">
              <h3 className="text-base font-semibold leading-snug text-white">
                {currentDrilldownRow.exerciseNameRu}
              </h3>
              <p className="font-mono-num mt-0.5 truncate text-xs text-zinc-400">
                {currentDrilldownRow.timingText} · {currentDrilldownRow.lateralityLabel} ·{' '}
                {currentDrilldownRow.amplitudeLabel}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 text-xs font-medium ${
              currentDrilldownRow.doneSets >= currentDrilldownRow.totalSets &&
              currentDrilldownRow.totalSets > 0
                ? 'text-pink-400'
                : 'text-zinc-400'
            }`}
          >
            {isViewingActiveWorkout
              ? currentDrilldownRow.doneSets >= currentDrilldownRow.totalSets
                ? 'Завершено'
                : `${currentDrilldownRow.doneSets}/${currentDrilldownRow.totalSets}`
              : 'Завершено'}
          </span>
        </div>

        {/* Inline 1RM quick badge if toggled */}
        {showExerciseTrend && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#111116] p-3.5 text-xs">
            <span className="text-zinc-300">
              Расчётный 1ПМ по лучшему подходу:
            </span>
            <span className="font-mono-num font-semibold text-pink-400">
              {(() => {
                const best = activeSets[0];
                if (!best || best.workingWeightKg <= 0) return '—';
                return `${calculateAll1RM(best.workingWeightKg, best.reps ?? 8).epley} кг (Эпли)`;
              })()}
            </span>
          </div>
        )}

        {/* Mobile Segmented Tabs inside Exercise View (keeps Podhody ultra-clean on phone!) */}
        {isViewingActiveWorkout && (
          <div className="grid grid-cols-3 gap-1 rounded-2xl border border-zinc-800 bg-zinc-950 p-1 text-xs font-medium lg:hidden">
            <button
              type="button"
              onClick={() => setExercisePane('sets')}
              className={`h-10 rounded-xl px-2 transition-colors ${
                exercisePane === 'sets' ? 'bg-pink-600 text-white' : 'text-zinc-400'
              }`}
            >
              Подходы ({activeSets.length})
            </button>
            <button
              type="button"
              onClick={() => setExercisePane('stack')}
              className={`h-10 rounded-xl px-2 transition-colors ${
                exercisePane === 'stack' ? 'bg-pink-600 text-white' : 'text-zinc-400'
              }`}
            >
              3D · {activeStackWeightKg}кг
            </button>
            <button
              type="button"
              onClick={() => setExercisePane('ai')}
              className={`h-10 rounded-xl px-2 transition-colors ${
                exercisePane === 'ai' ? 'bg-pink-600 text-white' : 'text-zinc-400'
              }`}
            >
              AI-голос
            </button>
          </div>
        )}

        {/* 2-Column Responsive Layout: Left 7 = Sets Table + Stats; Right 5 = 3D + Timer + AI */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div
            className={`${
              !isViewingActiveWorkout || exercisePane === 'sets' ? 'flex' : 'hidden'
            } min-w-0 flex-col gap-5 ${
              isViewingActiveWorkout ? 'lg:flex lg:col-span-7' : 'lg:col-span-12'
            }`}
          >
            {/* Sets Table (GymUp Screenshot 5 Structure) */}
            <section aria-label="Подходы" className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Подходы</h4>
                {isViewingActiveWorkout && (
                  <button
                    type="button"
                    onClick={() => onAddSetToExercise(currentDrilldownRow.programExerciseId)}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-pink-600 px-3 text-xs font-semibold text-white hover:bg-pink-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Добавить подход</span>
                  </button>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111116]">
                {/* Table Header */}
                <div className="grid grid-cols-12 items-center border-b border-zinc-800/80 px-3 py-2 text-xs font-medium text-zinc-400">
                  <span className="col-span-2">№</span>
                  <span className="col-span-4 text-center">Вес, кг</span>
                  <span className="col-span-4 text-center">Повторения</span>
                  <span className="col-span-2 text-right">Действ.</span>
                </div>

                <div className="divide-y divide-zinc-800/70">
                  {activeSets.map((setItem, sIdx) => {
                    const prevSameIndex = prevSets[sIdx];
                    const wCurrent =
                      setItem.mode === 'PAIRED_UNILATERAL_REPS'
                        ? setItem.perSideKg ?? setItem.workingWeightKg
                        : setItem.workingWeightKg;
                    const wPrev = prevSameIndex?.workingWeightKg;
                    const deltaW =
                      wPrev != null ? Math.round((wCurrent - wPrev) * 10) / 10 : null;

                    const repsCurrent =
                      setItem.executionTarget === 'TIME' || setItem.mode === 'TIME'
                        ? setItem.timeSec ?? 0
                        : setItem.reps ?? (setItem.repsLeft ?? 0) + (setItem.repsRight ?? 0);
                    const repsPrev =
                      prevSameIndex == null
                        ? null
                        : prevSameIndex.executionTarget === 'TIME' || prevSameIndex.mode === 'TIME'
                          ? prevSameIndex.timeSec ?? 0
                          : prevSameIndex.reps ?? 0;
                    const deltaReps = repsPrev != null ? repsCurrent - repsPrev : null;
                    const isExpanded = expandedSetId === setItem.id;

                    return (
                      <div key={setItem.id} className="flex flex-col">
                        <div className="relative grid min-h-[54px] grid-cols-12 items-center px-3 py-2">
                          {/* Left Vertical Severity Stripe */}
                          <span
                            aria-hidden="true"
                            className={`absolute bottom-1 left-0 top-1 w-1 rounded-r ${getSeverityStripClass(setItem)}`}
                          />

                          <div className="col-span-2 flex items-center gap-1.5 pl-1.5">
                            <span className="font-mono-num text-lg font-medium text-zinc-200">
                              {sIdx + 1}
                            </span>
                            {setItem.tag !== 'N' && (
                              <span className="font-mono-num text-[10px] font-semibold text-pink-400">
                                {setItem.tag}
                              </span>
                            )}
                          </div>

                          <div className="col-span-4 flex items-baseline justify-center gap-1">
                            <span className="font-mono-num text-xl font-semibold text-white">
                              {wCurrent}
                            </span>
                            {deltaW != null && (
                              <sup
                                className={`font-mono-num text-[11px] font-medium ${
                                  deltaW > 0
                                    ? 'text-pink-400'
                                    : deltaW < 0
                                      ? 'text-rose-400'
                                      : 'text-zinc-500'
                                }`}
                              >
                                {deltaW > 0 ? `+${deltaW}` : deltaW === 0 ? '+0' : deltaW}
                              </sup>
                            )}
                          </div>

                          <div className="col-span-4 flex items-baseline justify-center gap-1">
                            <span className="font-mono-num text-xl font-semibold text-white">
                              {setItem.executionTarget === 'TIME' || setItem.mode === 'TIME'
                                ? `${repsCurrent}с`
                                : repsCurrent}
                            </span>
                            {deltaReps != null && (
                              <sup
                                className={`font-mono-num text-[11px] font-medium ${
                                  deltaReps > 0
                                    ? 'text-pink-400'
                                    : deltaReps < 0
                                      ? 'text-rose-400'
                                      : 'text-zinc-500'
                                }`}
                              >
                                {deltaReps > 0
                                  ? `+${deltaReps}`
                                  : deltaReps === 0
                                    ? '+0'
                                    : deltaReps}
                              </sup>
                            )}
                          </div>

                          <div className="col-span-2 flex items-center justify-end gap-1">
                            {isViewingActiveWorkout && (
                              <button
                                type="button"
                                onClick={() =>
                                  onConfirmSet(
                                    currentDrilldownRow.programExerciseId,
                                    setItem,
                                  )
                                }
                                aria-label={`Подтвердить подход ${sIdx + 1}`}
                                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                                  setItem.isDone
                                    ? 'bg-pink-600 text-white'
                                    : 'border border-zinc-700 bg-black text-zinc-400 hover:border-pink-500 hover:text-white'
                                }`}
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSetId((curr) =>
                                  curr === setItem.id ? null : setItem.id,
                                )
                              }
                              aria-label={`Редактировать подход ${sIdx + 1}`}
                              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                                isExpanded
                                  ? 'bg-pink-600/20 text-pink-400'
                                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                              }`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Full SetExecutionRow Drawer (preserves 9 modes, micro-phases, amplitudes, RPE) */}
                        {isExpanded && activeItem && isViewingActiveWorkout && (
                          <div className="border-t border-zinc-800 bg-black/70 p-2.5">
                            <SetExecutionRow
                              setItem={setItem}
                              index={sIdx}
                              isActiveSet={setItem.id === activeTargetSet?.id}
                              weightStepKg={activeItem.exercise.defaultWeightStepKg}
                              autofillSuggestion={
                                setItem.id === activeTargetSet?.id ? smartSuggestion : null
                              }
                              onApplyAutofill={() => onApplySmartSuggestion(setItem)}
                              onUpdate={(patch) =>
                                onUpdateSet(
                                  currentDrilldownRow.programExerciseId,
                                  setItem.id,
                                  patch,
                                )
                              }
                              onConfirm={() =>
                                onConfirmSet(
                                  currentDrilldownRow.programExerciseId,
                                  setItem,
                                )
                              }
                              onDuplicate={() =>
                                onDuplicateSet(
                                  currentDrilldownRow.programExerciseId,
                                  setItem,
                                )
                              }
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Statistics Block mirroring Screenshot 5 */}
            <section
              aria-label="Статистика упражнения"
              className="flex flex-col gap-1.5 border-t border-zinc-800/80 pt-3"
            >
              <h4 className="text-sm font-semibold text-white">Статистика</h4>
              <p className="font-mono-num text-right text-sm text-zinc-200">
                {formatTonnageCompact(currentExTonnage)} • {currentExDoneCount} /{' '}
                {currentExReps} •{' '}
                {formatDurationMmSs(activeItem?.programExercise.restSec ?? 90)} •{' '}
                <span className="text-pink-400">{currentDrilldownRow.qualityPct}%</span>
              </p>
              {previousExerciseSession && (
                <p className="font-mono-num text-right text-xs text-zinc-400">
                  {formatTonnageCompact(previousExerciseSession.totalTonnageKg)} •{' '}
                  {previousExerciseSession.sets.length} / {previousExerciseSession.totalReps} •{' '}
                  {formatDurationMmSs(previousExerciseSession.restSec)} •{' '}
                  <span className="text-pink-400">
                    {previousExerciseSession.qualityScore}% *
                  </span>
                </p>
              )}
            </section>

            {/* Set Filter Block mirroring Screenshot 5 */}
            <section
              aria-label="Фильтр подходов"
              className="flex flex-col gap-3 border-t border-zinc-800/80 pt-3"
            >
              <h4 className="text-sm font-semibold text-white">Фильтр подходов</h4>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <button
                  type="button"
                  onClick={() => setSetFilterMode('current')}
                  className="flex min-h-[44px] items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      setFilterMode === 'current'
                        ? 'border-pink-500'
                        : 'border-zinc-500'
                    }`}
                  >
                    {setFilterMode === 'current' && (
                      <span className="h-2.5 w-2.5 rounded-full bg-pink-500" />
                    )}
                  </span>
                  <span className="text-white">Текущие</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSetFilterMode('with_previous')}
                  className="flex min-h-[44px] items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      setFilterMode === 'with_previous'
                        ? 'border-pink-500'
                        : 'border-zinc-500'
                    }`}
                  >
                    {setFilterMode === 'with_previous' && (
                      <span className="h-2.5 w-2.5 rounded-full bg-pink-500" />
                    )}
                  </span>
                  <span className="text-white">+Предыдущие</span>
                </button>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-zinc-200">
                <input
                  type="checkbox"
                  checked={considerMeasures}
                  onChange={(e) => setConsiderMeasures(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-600 accent-pink-500"
                />
                <span>Учитывать меры и амплитуду</span>
              </label>

              {setFilterMode === 'with_previous' && previousExerciseSession && (
                <div className="rounded-2xl border border-zinc-800 bg-[#111116] p-3">
                  <p className="text-xs text-zinc-400">
                    * от {previousExerciseSession.dateShort} ({previousExerciseSession.sets.length} подх.)
                    {considerMeasures ? ' · учтена мера веса и амплитуды' : ''}
                  </p>
                  <div className="mt-2 divide-y divide-zinc-800/60">
                    {previousExerciseSession.sets.map((ps, idx) => (
                      <div
                        key={ps.id}
                        className="font-mono-num flex items-center justify-between py-1.5 text-xs text-zinc-300"
                      >
                        <span>Подход {idx + 1}</span>
                        <span>
                          {ps.workingWeightKg} кг × {ps.reps ?? 10}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: 3D Equipment + Timer Chain + AI Assistant */}
          {isViewingActiveWorkout && (
            <aside
              className={`${
                exercisePane === 'sets' ? 'hidden' : 'flex'
              } min-w-0 flex-col gap-4 lg:col-span-5 lg:flex`}
            >
              {/* Compact Mobile Timer Bar on 3D pane */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#111116] px-3 py-2 lg:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleTimerRun}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-600 text-white"
                    aria-label={isTimerRunning ? 'Пауза таймера' : 'Запуск таймера'}
                  >
                    {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <span className="font-mono-num text-lg font-bold text-white">
                    {formatSeconds(timerState.remainingSec)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onAdjustRestTimer(15, 'EXTEND_15')}
                  className="font-mono-num h-9 rounded-xl border border-zinc-800 bg-black px-2.5 text-xs text-white"
                >
                  +15с
                </button>
              </div>

              <div className={exercisePane === 'stack' ? 'block' : 'hidden lg:block'}>
                <Suspense
                  fallback={
                    <div className="flex h-60 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
                      Загрузка 3D-тренажёра...
                    </div>
                  }
                >
                  <WeightStack3D
                    weightKg={activeStackWeightKg}
                    exerciseName={currentDrilldownRow.exerciseNameRu}
                    weightStepKg={activeItem?.exercise.defaultWeightStepKg ?? 5}
                    defaultApparatusMode={inferApparatusMode(currentDrilldownRow.equipment)}
                    liftTrigger={stackLiftTrigger}
                    isMuted={isAudioMuted}
                    onToggleMute={onToggleAudioMute}
                    onAdjustWeight={onAdjustStackWeight}
                  />
                </Suspense>
              </div>

              <div className={exercisePane === 'stack' ? 'block' : 'hidden lg:block'}>
                <TimerChainRunner
                  steps={timerChain}
                  activeStepIndex={activeStepIndex}
                  timerState={timerState}
                  isRunning={isTimerRunning}
                  onToggleRun={onToggleTimerRun}
                  onSkipStep={() => onJumpToChainStep(activeStepIndex + 1, isTimerRunning)}
                  onResetStep={() => onJumpToChainStep(activeStepIndex, false)}
                  onSelectStep={(idx) => onJumpToChainStep(idx, false)}
                  onAdjustRest={onAdjustRestTimer}
                />
              </div>

              <div className={exercisePane === 'ai' ? 'block' : 'hidden lg:block'}>
                <AiAssistantPanel
                  activeExerciseName={currentDrilldownRow.exerciseNameRu}
                  currentWeightKg={activeStackWeightKg}
                  gatewayProfileId={gatewayProfileId}
                  autoFailover={autoFailover}
                  isMuted={isAudioMuted}
                  onChangeGateway={onChangeGateway}
                  onToggleFailover={onToggleFailover}
                  onExecuteCommand={onExecuteVoiceCommand}
                  onApplyMovementForm={onApplyMovementForm}
                />
              </div>
            </aside>
          )}
        </div>
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = WORKOUT DETAIL (ТРЕНИРОВКА — SCREENSHOT 2)
  // -------------------------
  if (subView === 'workout-detail') {
    const workoutDateObj = isViewingActiveWorkout
      ? { dateLabel: activeDateLabel, timeLabel: activeTimeLabel }
      : formatRuWeekdayDate(openedHistoryEntry?.finishedAt ?? Date.now());
    const workoutStats = isViewingActiveWorkout
      ? activeSessionCompact
      : openedHistoryEntry
        ? computeHistoryEntryCompactStats(openedHistoryEntry)
        : activeSessionCompact;

    return (
      <div className="flex flex-col gap-4 pb-16">
        {/* Top App Bar mirroring Screenshot 2 */}
        <div className="relative flex items-center justify-between border-b border-zinc-800/90 pb-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSubView('root')}
              aria-label="Назад в Дневники"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-zinc-900"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold text-white">Тренировка</h2>
          </div>

          <div className="flex items-center gap-2">
            {isViewingActiveWorkout && workoutStats.setCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onFinishWorkoutToHistory(patternDiff.hasChanges)
                }
                className="flex h-9 items-center gap-1.5 rounded-xl bg-pink-600 px-3 text-xs font-semibold text-white hover:bg-pink-500 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Завершить</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Действия тренировки"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-200 hover:bg-zinc-900"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 z-30 flex min-w-[235px] flex-col rounded-2xl border border-zinc-800 bg-[#141418] p-1.5 shadow-2xl"
            >
              {isViewingActiveWorkout ? (
                <>
                  {activePatternLink && patternDiff.hasChanges && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onUpdatePatternFromWorkout();
                        setMenuOpen(false);
                      }}
                      className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-pink-300 hover:bg-zinc-900"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>Обновить паттерн «{activePatternLink.dayName}»</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowSavePatternPrompt((v) => !v);
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-white hover:bg-zinc-900"
                  >
                    <BookmarkCheck className="h-4 w-4 text-pink-400" />
                    <span>Сохранить как новый паттерн</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onResetActiveSession();
                      setMenuOpen(false);
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-zinc-300 hover:bg-zinc-900"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Сбросить текущую сессию</span>
                  </button>
                </>
              ) : (
                openedHistoryEntry && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onRepeatHistoryWorkout(openedHistoryEntry);
                      setMenuOpen(false);
                    }}
                    className="flex h-10 items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-pink-300 hover:bg-zinc-900"
                  >
                    <Play className="h-4 w-4" />
                    <span>Повторить эту тренировку</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {/* Save As New Pattern Inline Form */}
        {showSavePatternPrompt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!savePatternName.trim()) return;
              onSaveWorkoutAsProgram(savePatternName.trim());
              setSavePatternName('');
              setShowSavePatternPrompt(false);
            }}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-pink-500/40 bg-[#141418] p-3"
          >
            <input
              type="text"
              required
              value={savePatternName}
              onChange={(e) => setSavePatternName(e.target.value)}
              placeholder="Название паттерна программы..."
              className="h-10 min-w-[200px] flex-1 rounded-xl border border-zinc-700 bg-black px-3 text-sm text-white"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-pink-600 px-3.5 text-xs font-semibold text-white hover:bg-pink-500"
            >
              Сохранить
            </button>
          </form>
        )}

        {/* Workout Summary Header Row matching Screenshot 2 */}
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
              <Dumbbell className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-medium text-white">
                {workoutDateObj.dateLabel}
              </p>
              <p className="font-mono-num mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-400">
                <span>{formatDurationHms(workoutStats.durationSec)}</span>
                <span>•</span>
                <span>{formatTonnageCompact(workoutStats.totalTonnageKg)}</span>
                <span>•</span>
                <span>
                  {workoutStats.exerciseCount} / {workoutStats.setCount} /{' '}
                  {workoutStats.totalReps}
                </span>
                <span>•</span>
                <span className="text-pink-400">{workoutStats.qualityScore}%</span>
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="font-mono-num text-sm text-white">
              {workoutDateObj.timeLabel}
            </p>
            <p
              className={`text-xs ${
                isViewingActiveWorkout ? 'text-pink-400' : 'text-zinc-400'
              }`}
            >
              {isViewingActiveWorkout ? 'В процессе' : 'Завершена'}
            </p>
          </div>
        </div>

        {/* Linked Pattern Status & Sync Banner */}
        {isViewingActiveWorkout && activePatternLink && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
              patternDiff.hasChanges
                ? 'border-pink-500/50 bg-pink-950/25'
                : 'border-zinc-800/80 bg-[#111116]'
            }`}
          >
            <div className="min-w-0">
              <p className="font-medium text-white">
                Паттерн: {activePatternLink.programName} · {activePatternLink.dayName}
              </p>
              <p className="mt-0.5 text-zinc-400">
                {patternDiff.hasChanges
                  ? `Обнаружены изменения (${patternDiff.summaryRu}) — можно обновить паттерн`
                  : 'Состав упражнений и подходов соответствует паттерну'}
              </p>
            </div>
            {patternDiff.hasChanges && (
              <button
                type="button"
                onClick={onUpdatePatternFromWorkout}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-pink-600 px-3 text-xs font-semibold text-white hover:bg-pink-500"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Обновить паттерн</span>
              </button>
            )}
          </div>
        )}

        {/* Exercises List inside THIS Workout (Screenshot 2 exact pattern!) */}
        <section aria-label="Упражнения тренировки" className="flex flex-col gap-2 pb-20">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-zinc-300">Упражнения</h3>
            {isViewingActiveWorkout && (
              <button
                type="button"
                onClick={() => setPickerTarget({ mode: 'workout' })}
                className="text-xs font-medium text-pink-400 hover:text-pink-300"
              >
                + Добавить упражнение
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116]">
            {currentWorkoutRows.length === 0 ? (
              <div className="p-6 text-center text-sm text-zinc-400">
                В этой тренировке пока нет упражнений. Нажмите «+» чтобы выбрать упражнения.
              </div>
            ) : (
              currentWorkoutRows.map((row, idx) => (
                <button
                  key={row.programExerciseId}
                  type="button"
                  onClick={() => {
                    if (isViewingActiveWorkout) {
                      onSelectExerciseIdx(idx);
                    } else {
                      setOpenedHistoryExIdx(idx);
                    }
                    onChangeSubView('exercise-detail');
                  }}
                  className="flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors hover:bg-zinc-900/70"
                >
                  <MuscleThumbBadge
                    muscleGroupId={row.primaryMuscleId ?? 'chest.mid'}
                    size={46}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-white">
                      {row.exerciseNameRu}
                    </p>
                    <p className="font-mono-num mt-0.5 truncate text-xs text-zinc-400">
                      {row.timingText}
                    </p>
                    <p className="font-mono-num mt-1 text-right text-xs text-zinc-300">
                      {formatTonnageCompact(row.tonnageKg)} • {row.doneSets} /{' '}
                      {row.totalReps} •{' '}
                      <span className="text-pink-400">
                        {row.qualityPct > 0 ? `${row.qualityPct}%` : `${row.doneSets}/${row.totalSets}`}
                      </span>
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Pink + FAB inside active workout mirroring Screenshot 2 */}
        {isViewingActiveWorkout && (
          <button
            type="button"
            onClick={() => setPickerTarget({ mode: 'workout' })}
            aria-label="Добавить упражнение в тренировку"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-pink-600 text-white shadow-xl shadow-pink-950/60 transition-transform hover:bg-pink-500 active:scale-95 md:bottom-7 md:right-7"
          >
            <Plus className="h-7 w-7" />
          </button>
        )}

        {pickerTarget?.mode === 'workout' && (
          <ExercisePickerSheet
            exercises={allExercises}
            muscleGroups={MUSCLE_GROUPS}
            alreadyAddedIds={addedExerciseIdsSet}
            onSelectExercise={(ex) => {
              onAddExerciseToWorkout(ex.id);
              setPickerTarget(null);
            }}
            onCreateCustomExercise={onCreateCustomExercise}
            onClose={() => setPickerTarget(null)}
          />
        )}
      </div>
    );
  }

  // -------------------------
  // RENDER: SUBVIEW = ROOT (ДНЕВНИКИ — SCREENSHOT 1)
  // -------------------------
  const nearestWorkouts = sortedHistory.slice(0, 3);
  const previewPrograms = programs.slice(0, 3);

  const latestWeight = latestMeasurementsMap.get('bodyweight')?.value ?? bodyweightKg;
  const latestWaist = latestMeasurementsMap.get('waist')?.value;
  const latestBiceps = latestMeasurementsMap.get('biceps_flexed')?.value;
  const latestSleep = sleepLogs[0];

  return (
    <div className="flex flex-col gap-5 pb-24">
      {/* Section Header Strip (Desktop shows title + analytics; Mobile uses outer top bar) */}
      <div className="hidden md:flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl font-semibold text-white">Дневники</h2>
          {hasActiveSessionStarted && (
            <button
              type="button"
              onClick={onOpenActiveWorkout}
              className="text-xs font-medium text-pink-400 hover:text-pink-300"
            >
              · Активная сессия ({activeSessionCompact.exerciseCount} упр.)
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenAnalytics}
          aria-label="Перейти к аналитике и прогрессу"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-200 hover:bg-zinc-900 hover:text-pink-400"
        >
          <TrendingUp className="h-5 w-5" />
        </button>
      </div>

      {hasActiveSessionStarted && (
        <div className="flex items-center justify-between rounded-xl border border-pink-500/35 bg-pink-950/20 px-3 py-2 text-xs md:hidden">
          <button
            type="button"
            onClick={onOpenActiveWorkout}
            className="font-medium text-pink-300 hover:text-pink-200"
          >
            Продолжить активную тренировку ({activeSessionCompact.exerciseCount} упр.)
          </button>
          <span className="font-mono-num text-pink-400">
            {activeSessionCompact.qualityScore}%
          </span>
        </div>
      )}

      {/* SECTION 1: ТРЕНИРОВКИ (Nearest Workouts + Compact Stats) */}
      <section aria-label="Ближайшие тренировки" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-white">Тренировки</h3>
          <button
            type="button"
            onClick={() => onChangeSubView('all-workouts')}
            className="text-xs font-medium text-pink-500 hover:text-pink-400"
          >
            Все
          </button>
        </div>

        <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116]">
          {hasActiveSessionStarted && (
            <button
              type="button"
              onClick={onOpenActiveWorkout}
              className="flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors hover:bg-zinc-900/70"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-pink-500 bg-pink-600/20 text-pink-400">
                <Dumbbell className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-white">
                    {activeDateLabel} ·{' '}
                    <span className="text-pink-400">
                      {activePatternLink ? activePatternLink.dayName : 'В процессе'}
                    </span>
                  </span>
                  <span className="font-mono-num shrink-0 text-xs text-pink-400">
                    {activeTimeLabel}
                  </span>
                </div>
                <p className="font-mono-num mt-1 text-right text-xs text-zinc-300">
                  {formatDurationHms(activeSessionCompact.durationSec)} •{' '}
                  {formatTonnageCompact(activeSessionCompact.totalTonnageKg)} •{' '}
                  {activeSessionCompact.exerciseCount} / {activeSessionCompact.setCount} /{' '}
                  {activeSessionCompact.totalReps} •{' '}
                  <span className="text-pink-400">{activeSessionCompact.qualityScore}%</span>
                </p>
              </div>
            </button>
          )}

          {nearestWorkouts.map((entry) => {
            const compact = computeHistoryEntryCompactStats(entry);
            const { dateLabel, timeLabel } = formatRuWeekdayDate(entry.finishedAt);
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenHistoryWorkout(entry.id)}
                className="flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors hover:bg-zinc-900/70"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
                  <Dumbbell className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-white">
                      {dateLabel}
                    </span>
                    <span className="font-mono-num shrink-0 text-xs text-zinc-300">
                      {timeLabel}
                    </span>
                  </div>
                  <p className="font-mono-num mt-1 text-right text-xs text-zinc-400">
                    {formatDurationHms(compact.durationSec)} •{' '}
                    {formatTonnageCompact(compact.totalTonnageKg)} •{' '}
                    {compact.exerciseCount} / {compact.setCount} / {compact.totalReps} •{' '}
                    <span className="text-pink-400">{compact.qualityScore}%</span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: ПРОГРАММЫ / ПАТТЕРНЫ ГОТОВЫХ ТРЕНИРОВОК */}
      <section aria-label="Программы и паттерны тренировок" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-white">Программы</h3>
          <button
            type="button"
            onClick={() => onChangeSubView('all-programs')}
            className="text-xs font-medium text-pink-500 hover:text-pink-400"
          >
            Все
          </button>
        </div>

        <div className="divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800 bg-[#111116]">
          {previewPrograms.map((prog) => {
            const totalEx = prog.days.reduce((s, d) => s + d.exercises.length, 0);
            return (
              <button
                key={prog.id}
                type="button"
                onClick={() => {
                  setSelectedProgramId(prog.id);
                  onChangeSubView('program-detail');
                }}
                className="flex w-full items-start gap-3.5 px-3.5 py-3.5 text-left transition-colors hover:bg-zinc-900/70"
              >
                <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
                  <ClipboardList className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium text-white">{prog.nameRu}</p>
                  {prog.descriptionRu && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">
                      {prog.descriptionRu}
                    </p>
                  )}
                  <p className="font-mono-num mt-1 text-xs text-zinc-500">
                    {prog.days.length} дн. · {totalEx} упр. · {prog.daysPerWeek} трен/нед
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: ЗАМЕРЫ ТЕЛА */}
      <section aria-label="Замеры тела" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-white">Замеры тела</h3>
          <button
            type="button"
            onClick={() => onChangeSubView('measurements')}
            className="text-xs font-medium text-pink-500 hover:text-pink-400"
          >
            Все
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeSubView('measurements')}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-[#111116] px-3.5 py-3.5 text-left transition-colors hover:bg-zinc-900/70"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-200">
              <Ruler className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                Антропометрия и состав тела
              </p>
              <p className="font-mono-num mt-0.5 truncate text-xs text-zinc-400">
                Вес {latestWeight} кг
                {latestWaist ? ` · Талия ${latestWaist} см` : ''}
                {latestBiceps ? ` · Бицепс ${latestBiceps} см` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-pink-400 shrink-0">Открыть</span>
        </button>
      </section>

      {/* SECTION 4: СПА, СОН И ПИТАНИЕ (Clean Separate Sub-View Entry) */}
      <section aria-label="СПА, сон и питание" className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-white">СПА, сон и питание</h3>
          <button
            type="button"
            onClick={() => onChangeSubView('recovery')}
            className="text-xs font-medium text-pink-500 hover:text-pink-400"
          >
            Открыть
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeSubView('recovery')}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-[#111116] px-3.5 py-3.5 text-left transition-colors hover:bg-zinc-900/70"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-pink-400">
              <Waves className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                Баня, бассейн, досып и рацион ИИ
              </p>
              <p className="font-mono-num mt-0.5 truncate text-xs text-zinc-400">
                ЦНС {cnsReport.cnsOverloadPct}% · Цель {adaptiveNutrition.kcal} ккал
                {latestSleep ? ` · Сон ${Math.round((latestSleep.durationMin / 60) * 10) / 10} ч` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-pink-400 shrink-0">Открыть</span>
        </button>
      </section>

      {/* Pink + FAB on Diaries Root */}
      <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex flex-col items-end gap-2 md:bottom-7 md:right-7">
        {rootFabOpen && (
          <div
            role="menu"
            className="flex flex-col gap-1.5 rounded-2xl border border-zinc-800 bg-[#141418] p-2 shadow-2xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setRootFabOpen(false);
                onStartEmptyWorkout();
              }}
              className="flex h-10 items-center gap-2 rounded-xl bg-pink-600 px-3.5 text-xs font-semibold text-white hover:bg-pink-500 whitespace-nowrap"
            >
              <Dumbbell className="h-4 w-4" />
              <span>Пустая тренировка</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setRootFabOpen(false);
                onChangeSubView('all-programs');
              }}
              className="flex h-10 items-center gap-2 rounded-xl border border-zinc-800 bg-black px-3.5 text-xs font-medium text-white hover:border-pink-500/50 whitespace-nowrap"
            >
              <ClipboardList className="h-4 w-4 text-pink-400" />
              <span>По паттерну программы</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setRootFabOpen(false);
                onChangeSubView('measurements');
              }}
              className="flex h-10 items-center gap-2 rounded-xl border border-zinc-800 bg-black px-3.5 text-xs font-medium text-white hover:border-pink-500/50 whitespace-nowrap"
            >
              <Ruler className="h-4 w-4 text-zinc-300" />
              <span>Добавить замер тела</span>
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setRootFabOpen((o) => !o)}
          aria-label="Добавить тренировку или замер"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-pink-600 text-white shadow-xl shadow-pink-950/60 transition-transform hover:bg-pink-500 active:scale-95"
        >
          <Plus className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
