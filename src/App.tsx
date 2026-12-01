import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Dumbbell,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Waves,
} from 'lucide-react';
import { SEED_EXERCISES } from './data/exercises';
import { AiAssistantPanel, type ParsedVoiceCommand } from './components/AiAssistantPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PwaControls';
import { SetExecutionRow } from './components/SetExecutionRow';
import { formatSeconds, TimerChainRunner } from './components/TimerChainRunner';
import type { Apparatus3DMode } from './components/WeightStack3D';

const WeightStack3D = lazy(() =>
  import('./components/WeightStack3D').then((m) => ({ default: m.WeightStack3D })),
);
const IntensityAnalyticsPanel = lazy(() =>
  import('./components/IntensityAnalyticsPanel').then((m) => ({
    default: m.IntensityAnalyticsPanel,
  })),
);
const ProgramChainBuilder = lazy(() =>
  import('./components/ProgramChainBuilder').then((m) => ({
    default: m.ProgramChainBuilder,
  })),
);
const RecoveryAndNutritionPanel = lazy(() =>
  import('./components/RecoveryAndNutritionPanel').then((m) => ({
    default: m.RecoveryAndNutritionPanel,
  })),
);
import { computeWorkoutIntensityReport } from './domain/intensity';
import {
  computeAdaptiveNutritionTargets,
  computeCnsTrendAndAutoProfile,
  DEFAULT_SPA_TEMPLATES,
  INITIAL_WORKOUT_HISTORY,
  suggestSmartProgression,
} from './domain/progression';
import {
  computeCnsOverloadAndAdaptation,
  DEFAULT_ADAPTATION_PROFILE,
} from './domain/recovery';
import { computeWorkingWeightAndTonnage } from './domain/setMath';
import {
  AMPLITUDE_LABELS,
  applyLiveRestAdjustment,
  buildTimerChainForProgramDay,
  LATERALITY_LABELS,
  type LiveRestSessionState,
} from './domain/timerChain';
import type {
  AthleteAdaptationProfile,
  EquipmentType,
  ExecutionAmplitude,
  Exercise,
  ExtraActivityLog,
  HistoryExerciseSummary,
  LateralityMode,
  MealLog,
  ProgramExercise,
  RestAdjustmentKind,
  SleepLog,
  SpaTemplate,
  WorkoutHistoryEntry,
  WorkoutSet,
} from './domain/types';
import {
  playCountdownCue,
  playPlatePinSound,
  playStackClankSound,
  triggerHaptic,
} from './utils/gymAudio';
import {
  cancelRestNotification,
  initNativeShell,
  scheduleRestNotification,
  setScreenKeepAwake,
} from './utils/nativeBridge';

type ActiveTab = 'session' | 'analytics' | 'recovery' | 'builder';
type MobileSessionPane = 'sets' | 'stack' | 'ai';

const STORAGE_KEY_V2 = 'altgym_state_v2';
const STORAGE_KEY_V1 = 'altgym_state_v1';

const INITIAL_PROGRAM_EXERCISES: ProgramExercise[] = [
  {
    id: 'pe-demo-1',
    dayId: 'day-demo',
    exerciseId: 'ex-incline-press-db',
    position: 1,
    supersetGroup: null,
    targetSets: 3,
    targetRepsMin: 10,
    targetRepsMax: 12,
    targetWeightKg: 24,
    executionTarget: 'REPS',
    laterality: 'BILATERAL',
    amplitude: 'MAX_STRETCH',
    endPauseSec: 1,
    restSec: 90,
    timerChain: {
      restAfterSetSec: 90,
      restAfterBlockSec: 90,
      autoAdvance: true,
      autoStartRest: true,
    },
  },
  {
    id: 'pe-demo-2',
    dayId: 'day-demo',
    exerciseId: 'ex-one-arm-db-row',
    position: 2,
    supersetGroup: 1,
    label: 'A1',
    targetSets: 3,
    targetRepsMin: 10,
    targetRepsMax: 12,
    targetWeightKg: 22,
    executionTarget: 'REPS',
    laterality: 'UNILATERAL_SEQ',
    amplitude: 'FULL',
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
  {
    id: 'pe-demo-3',
    dayId: 'day-demo',
    exerciseId: 'ex-leg-press-plates',
    position: 3,
    supersetGroup: 1,
    label: 'A2',
    targetSets: 3,
    targetRepsMin: null,
    targetRepsMax: null,
    targetTimeSec: 45,
    targetWeightKg: 120,
    executionTarget: 'TIME',
    laterality: 'BILATERAL',
    amplitude: 'PARTIAL_BOTTOM',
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
];

const INITIAL_EXTRA_ACTIVITIES: ExtraActivityLog[] = [
  {
    id: 'act-seed-1',
    category: 'SPA_SAUNA',
    title: 'Баня с маханием веером',
    durationMin: 30,
    effortRpe: 7,
    temperatureC: 90,
    saunaRounds: 3,
    saunaStyle: 'FAN_WAVING',
    fanWavingMin: 12,
    loggedAt: Date.now() - 3600_000,
  },
  {
    id: 'act-seed-2',
    category: 'POOL',
    title: 'Под водой на выдохе',
    durationMin: 15,
    effortRpe: 8,
    poolMode: 'UNDERWATER_EXHALE',
    underwaterMeters: 90,
    breathHoldSecAvg: 28,
    loggedAt: Date.now() - 1800_000,
  },
];

const INITIAL_SLEEP_LOGS: SleepLog[] = [
  {
    id: 'sleep-seed-1',
    type: 'NIGHT',
    durationMin: 450,
    qualityRating: 8,
    loggedAt: Date.now() - 28800_000,
  },
  {
    id: 'sleep-seed-2',
    type: 'NAP_POST_WORKOUT',
    durationMin: 35,
    qualityRating: 9,
    postWorkoutDelayMin: 45,
    loggedAt: Date.now() - 7200_000,
  },
];

const INITIAL_MEALS: MealLog[] = [
  {
    id: 'meal-seed-1',
    titleRu: 'Куриная грудка, киноа и авокадо',
    items: [
      {
        nameRu: 'Филе куриное на гриле',
        portionGrams: 180,
        caloriesKcal: 295,
        proteinG: 54,
        fatG: 6.5,
        carbsG: 0,
      },
      {
        nameRu: 'Киноа отварная',
        portionGrams: 160,
        caloriesKcal: 192,
        proteinG: 7,
        fatG: 3,
        carbsG: 34,
      },
      {
        nameRu: 'Авокадо',
        portionGrams: 70,
        caloriesKcal: 112,
        proteinG: 1.4,
        fatG: 10.3,
        carbsG: 6,
      },
    ],
    totalCaloriesKcal: 599,
    totalProteinG: 62.4,
    totalFatG: 19.8,
    totalCarbsG: 40,
    confidenceNoteRu: 'Базовый приём пищи после тренировки',
    loggedAt: Date.now() - 5400_000,
  },
];

function inferApparatusMode(equipment?: EquipmentType): Apparatus3DMode {
  if (equipment === 'BARBELL' || equipment === 'SMITH' || equipment === 'TRAP_BAR') {
    return 'BARBELL';
  }
  if (equipment === 'DUMBBELL' || equipment === 'KETTLEBELL') {
    return 'DUMBBELL';
  }
  return 'STACK';
}

function buildSetsForProgram(
  items: Array<{ programExercise: ProgramExercise; exercise: Exercise }>,
): Record<string, WorkoutSet[]> {
  const result: Record<string, WorkoutSet[]> = {};
  for (const { programExercise: pe, exercise } of items) {
    const sets: WorkoutSet[] = [];
    for (let i = 0; i < pe.targetSets; i++) {
      const baseWeight = pe.targetWeightKg ?? 20;
      const mode = exercise.measurementModeDefault;
      const draft: WorkoutSet = {
        id: `set-${pe.id}-${i + 1}`,
        workoutExerciseId: pe.id,
        position: i + 1,
        mode,
        executionTarget: pe.executionTarget ?? 'REPS',
        laterality: pe.laterality ?? exercise.lateralityDefault ?? 'BILATERAL',
        amplitude: pe.amplitude ?? 'FULL',
        endPauseSec: pe.endPauseSec ?? 0,
        rpe: 8.5,
        isDone: i === 0 && pe.position === 1,
        tag: 'N',
        weightKg: mode === 'PLATES_BASE_REPS' ? null : baseWeight,
        perSideKg: mode === 'PAIRED_UNILATERAL_REPS' ? baseWeight : null,
        baseMachineKg:
          mode === 'PLATES_BASE_REPS' ? exercise.baseMachineWeightKg ?? 40 : null,
        platesPerSideKg: mode === 'PLATES_BASE_REPS' ? [20, 20] : null,
        reps: pe.targetRepsMin ?? 10,
        repsLeft: pe.targetRepsMin ?? 10,
        repsRight: pe.targetRepsMin ?? 10,
        timeSec: pe.targetTimeSec ?? 45,
        plannedRestSec: pe.restSec,
        restSecUsed: i === 0 && pe.position === 1 ? pe.restSec : null,
        workingWeightKg: 0,
        tonnageKg: 0,
      };
      const computed = computeWorkingWeightAndTonnage(draft);
      sets.push({
        ...draft,
        workingWeightKg: computed.workingWeightKg,
        tonnageKg: computed.tonnageKg,
      });
    }
    result[pe.id] = sets;
  }
  return result;
}

interface PersistedState {
  programExercises?: ProgramExercise[];
  setsByExercise?: Record<string, WorkoutSet[]>;
  extraActivities?: ExtraActivityLog[];
  sleepLogs?: SleepLog[];
  meals?: MealLog[];
  adaptationProfile?: AthleteAdaptationProfile;
  workoutHistory?: WorkoutHistoryEntry[];
  spaTemplates?: SpaTemplate[];
  bodyweightKg?: number;
  gatewayProfileId?: string;
  autoFailover?: boolean;
}

function loadPersistedState(): PersistedState | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) return JSON.parse(rawV2) as PersistedState;
    const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) return JSON.parse(rawV1) as PersistedState;
    return null;
  } catch {
    return null;
  }
}

const TAB_TITLES_RU: Record<ActiveTab, string> = {
  session: 'Тренировка',
  analytics: 'Аналитика и ЦНС',
  recovery: 'СПА, сон и питание',
  builder: 'Конструктор дня',
};

export default function App() {
  const saved = useMemo(() => loadPersistedState(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('session');
  const [mobilePane, setMobilePane] = useState<MobileSessionPane>('sets');
  const [programExercises, setProgramExercises] = useState<ProgramExercise[]>(
    () => saved?.programExercises ?? INITIAL_PROGRAM_EXERCISES,
  );

  const exerciseMap = useMemo(
    () => new Map(SEED_EXERCISES.map((ex) => [ex.id, ex])),
    [],
  );

  const programItems = useMemo(
    () =>
      programExercises
        .map((pe) => {
          const exercise = exerciseMap.get(pe.exerciseId);
          return exercise ? { programExercise: pe, exercise } : null;
        })
        .filter(
          (item): item is { programExercise: ProgramExercise; exercise: Exercise } =>
            item !== null,
        ),
    [programExercises, exerciseMap],
  );

  const timerChain = useMemo(
    () =>
      buildTimerChainForProgramDay(
        programItems.map((item) => ({
          programExercise: item.programExercise,
          exerciseName: item.exercise.nameRu,
        })),
      ),
    [programItems],
  );

  const [setsByExercise, setSetsByExercise] = useState<Record<string, WorkoutSet[]>>(
    () => saved?.setsByExercise ?? buildSetsForProgram(programItems),
  );
  const [selectedExerciseIdx, setSelectedExerciseIdx] = useState(0);

  // 3D Stack & Audio state
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [stackLiftTrigger, setStackLiftTrigger] = useState(0);

  // Extra SPA / Pool / Sleep / Meal / Adaptation / History / Gateway state
  const [extraActivities, setExtraActivities] = useState<ExtraActivityLog[]>(
    () => saved?.extraActivities ?? INITIAL_EXTRA_ACTIVITIES,
  );
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>(
    () => saved?.sleepLogs ?? INITIAL_SLEEP_LOGS,
  );
  const [meals, setMeals] = useState<MealLog[]>(() => saved?.meals ?? INITIAL_MEALS);
  const [adaptationProfile, setAdaptationProfile] = useState<AthleteAdaptationProfile>(
    () => saved?.adaptationProfile ?? DEFAULT_ADAPTATION_PROFILE,
  );
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutHistoryEntry[]>(
    () => saved?.workoutHistory ?? INITIAL_WORKOUT_HISTORY,
  );
  const [spaTemplates, setSpaTemplates] = useState<SpaTemplate[]>(
    () => saved?.spaTemplates ?? DEFAULT_SPA_TEMPLATES,
  );
  const [bodyweightKg, setBodyweightKg] = useState<number>(() => saved?.bodyweightKg ?? 80);
  const [gatewayProfileId, setGatewayProfileId] = useState<string>(
    () => saved?.gatewayProfileId ?? 'primary',
  );
  const [autoFailover, setAutoFailover] = useState<boolean>(() => saved?.autoFailover ?? true);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const sessionStartRef = useRef<number>(Date.now());

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  useEffect(() => {
    try {
      const payload: PersistedState = {
        programExercises,
        setsByExercise,
        extraActivities,
        sleepLogs,
        meals,
        adaptationProfile,
        workoutHistory,
        spaTemplates,
        bodyweightKg,
        gatewayProfileId,
        autoFailover,
      };
      window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    programExercises,
    setsByExercise,
    extraActivities,
    sleepLogs,
    meals,
    adaptationProfile,
    workoutHistory,
    spaTemplates,
    bodyweightKg,
    gatewayProfileId,
    autoFailover,
  ]);

  // Native Android StatusBar / shell initialization
  useEffect(() => {
    void initNativeShell();
  }, []);

  // Active timer chain state
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [timerState, setTimerState] = useState<LiveRestSessionState>(() => ({
    plannedSec: timerChain[0]?.plannedSec ?? 90,
    remainingSec: timerChain[0]?.plannedSec ?? 90,
    elapsedSec: 0,
    intraRestSec: 0,
    adjustments: [],
  }));
  const lastTimerTickMsRef = useRef<number>(Date.now());
  const timerNotifiedStepRef = useRef<number>(-1);
  const lastAudioCountdownRef = useRef<number>(-1);

  useEffect(() => {
    void setScreenKeepAwake(isTimerRunning);
    if (!isTimerRunning) {
      void cancelRestNotification();
      return () => {
        void setScreenKeepAwake(false);
      };
    }

    lastTimerTickMsRef.current = Date.now();
    lastAudioCountdownRef.current = -1;
    const step = timerChain[activeStepIndex];
    if (timerState.remainingSec > 3 && timerNotifiedStepRef.current !== activeStepIndex) {
      timerNotifiedStepRef.current = activeStepIndex;
      void scheduleRestNotification(
        timerState.remainingSec,
        'ALTGYM · Время отдыха вышло',
        step?.exerciseName
          ? `Переходите к подходу: ${step.exerciseName}`
          : 'Готовьтесь к следующему подходу',
      );
    }

    const id = window.setInterval(() => {
      const now = Date.now();
      const deltaSec = Math.max(1, Math.floor((now - lastTimerTickMsRef.current) / 1000));
      lastTimerTickMsRef.current += deltaSec * 1000;

      setTimerState((prev) => {
        if (prev.remainingSec <= 0) return prev;
        const nextRem = Math.max(0, prev.remainingSec - deltaSec);
        return {
          ...prev,
          remainingSec: nextRem,
          elapsedSec: prev.elapsedSec + Math.min(deltaSec, prev.remainingSec),
        };
      });
    }, 500);

    return () => {
      window.clearInterval(id);
      void setScreenKeepAwake(false);
    };
  }, [isTimerRunning, activeStepIndex, timerChain]);

  // Clean side-effects outside React state updater (avoids StrictMode double-triggers)
  useEffect(() => {
    if (!isTimerRunning) return;
    const rem = timerState.remainingSec;
    if (rem === lastAudioCountdownRef.current) return;
    lastAudioCountdownRef.current = rem;

    if (rem === 3 || rem === 2 || rem === 1) {
      if (!isAudioMuted) playCountdownCue('tick');
      triggerHaptic(30);
    } else if (rem <= 0) {
      if (!isAudioMuted) playCountdownCue('finish');
      triggerHaptic([80, 60, 120]);
      setIsTimerRunning(false);
      void cancelRestNotification();
    }
  }, [isTimerRunning, timerState.remainingSec, isAudioMuted]);

  const jumpToChainStep = (index: number, autoStart = false) => {
    const safeIdx = Math.max(0, Math.min(index, Math.max(0, timerChain.length - 1)));
    const step = timerChain[safeIdx];
    timerNotifiedStepRef.current = -1;
    lastTimerTickMsRef.current = Date.now();
    setActiveStepIndex(safeIdx);
    setTimerState({
      plannedSec: step?.plannedSec ?? 90,
      remainingSec: step?.plannedSec ?? 90,
      elapsedSec: 0,
      intraRestSec: 0,
      adjustments: [],
    });
    setIsTimerRunning(autoStart && Boolean(step));
  };

  const handleUpdateProgramItem = (id: string, patch: Partial<ProgramExercise>) => {
    setProgramExercises((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleAddProgramExercise = (exerciseId: string) => {
    const ex = exerciseMap.get(exerciseId);
    if (!ex) return;
    const nextItem: ProgramExercise = {
      id: `pe-custom-${Date.now()}`,
      dayId: 'day-demo',
      exerciseId: ex.id,
      position: programExercises.length + 1,
      supersetGroup: null,
      targetSets: 3,
      targetRepsMin: 10,
      targetRepsMax: 12,
      targetWeightKg: 20,
      executionTarget: ex.measurementModeDefault === 'TIME' ? 'TIME' : 'REPS',
      targetTimeSec: ex.measurementModeDefault === 'TIME' ? 45 : null,
      laterality: ex.lateralityDefault ?? 'BILATERAL',
      amplitude: 'FULL',
      endPauseSec: 0,
      restSec: 90,
      timerChain: {
        restAfterSetSec: 90,
        restAfterBlockSec: 90,
        autoAdvance: true,
        autoStartRest: true,
      },
    };
    setProgramExercises((prev) => [...prev, nextItem]);
  };

  const handleRemoveProgramExercise = (id: string) => {
    setProgramExercises((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLaunchFromBuilder = () => {
    setSetsByExercise(buildSetsForProgram(programItems));
    setSelectedExerciseIdx(0);
    sessionStartRef.current = Date.now();
    jumpToChainStep(0, false);
    setMobilePane('sets');
    setActiveTab('session');
  };

  const currentItem = programItems[selectedExerciseIdx] ?? programItems[0] ?? null;
  const currentSets = currentItem ? setsByExercise[currentItem.programExercise.id] ?? [] : [];
  const activeTargetSet =
    currentSets.find((s) => !s.isDone) ?? currentSets[currentSets.length - 1] ?? null;
  const activeStackWeightKg = activeTargetSet?.workingWeightKg ?? 24;

  const allWorkoutSets = useMemo(
    () => Object.values(setsByExercise).flat(),
    [setsByExercise],
  );

  const intensityReport = useMemo(
    () => computeWorkoutIntensityReport(allWorkoutSets),
    [allWorkoutSets],
  );

  const cnsReport = useMemo(
    () =>
      computeCnsOverloadAndAdaptation({
        gymLoadAu: intensityReport.physiologicalLoad,
        activities: extraActivities,
        sleepLogs,
        profile: adaptationProfile,
      }),
    [intensityReport.physiologicalLoad, extraActivities, sleepLogs, adaptationProfile],
  );

  const cnsTrendAndAuto = useMemo(
    () =>
      computeCnsTrendAndAutoProfile({
        history: workoutHistory,
        todayLoadAu: cnsReport.totalAcuteLoadAu,
        todayCnsPct: cnsReport.cnsOverloadPct,
        todayReadiness: cnsReport.readinessScore,
        activities: extraActivities,
        sleepLogs,
        currentProfile: adaptationProfile,
      }),
    [
      workoutHistory,
      cnsReport.totalAcuteLoadAu,
      cnsReport.cnsOverloadPct,
      cnsReport.readinessScore,
      extraActivities,
      sleepLogs,
      adaptationProfile,
    ],
  );

  const adaptiveNutrition = useMemo(
    () =>
      computeAdaptiveNutritionTargets({
        bodyweightKg,
        gymLoadAu: intensityReport.physiologicalLoad,
        thermalContrastAu: cnsReport.thermalContrastAu,
        hypoxicTotalAu: cnsReport.hypoxicTotalAu,
      }),
    [
      bodyweightKg,
      intensityReport.physiologicalLoad,
      cnsReport.thermalContrastAu,
      cnsReport.hypoxicTotalAu,
    ],
  );

  const smartSuggestion = useMemo(() => {
    if (!currentItem || !activeTargetSet) return null;
    return suggestSmartProgression({
      exerciseId: currentItem.exercise.id,
      weightStepKg: currentItem.exercise.defaultWeightStepKg,
      history: workoutHistory,
      cnsReport,
      currentSet: activeTargetSet,
    });
  }, [currentItem, activeTargetSet, workoutHistory, cnsReport]);

  const updateSet = (workoutExerciseId: string, setId: string, patch: Partial<WorkoutSet>) => {
    const currentList = setsByExercise[workoutExerciseId] ?? [];
    const target = currentList.find((s) => s.id === setId);
    if (target) {
      const nextPreview = computeWorkingWeightAndTonnage({ ...target, ...patch });
      if (nextPreview.workingWeightKg !== target.workingWeightKg && !isAudioMuted) {
        playPlatePinSound(
          nextPreview.workingWeightKg,
          nextPreview.workingWeightKg >= target.workingWeightKg ? 'up' : 'down',
        );
      }
    }

    setSetsByExercise((prev) => {
      const list = prev[workoutExerciseId] ?? [];
      return {
        ...prev,
        [workoutExerciseId]: list.map((s) => {
          if (s.id !== setId) return s;
          const merged = { ...s, ...patch };
          const computed = computeWorkingWeightAndTonnage(merged);
          return {
            ...merged,
            workingWeightKg: computed.workingWeightKg,
            tonnageKg: computed.tonnageKg,
          };
        }),
      };
    });
  };

  const handleApplySmartSuggestion = (targetSet: WorkoutSet) => {
    if (!currentItem || !smartSuggestion) return;
    const patch: Partial<WorkoutSet> = {
      rpe: smartSuggestion.suggestedRpe,
    };
    if (smartSuggestion.suggestedWeightKg != null) {
      if (targetSet.mode === 'PAIRED_UNILATERAL_REPS') {
        patch.perSideKg = smartSuggestion.suggestedWeightKg;
        patch.weightKg = smartSuggestion.suggestedWeightKg;
      } else {
        patch.weightKg = smartSuggestion.suggestedWeightKg;
      }
    }
    if (targetSet.executionTarget === 'TIME' || targetSet.mode === 'TIME') {
      if (smartSuggestion.suggestedTimeSec != null) {
        patch.timeSec = smartSuggestion.suggestedTimeSec;
      }
    } else if (smartSuggestion.suggestedReps != null) {
      patch.reps = smartSuggestion.suggestedReps;
    }
    updateSet(currentItem.programExercise.id, targetSet.id, patch);
    showNotice('Умный план применён к подходу');
  };

  const handleConfirmSet = (workoutExerciseId: string, setItem: WorkoutSet) => {
    const wasDone = setItem.isDone;
    if (wasDone) {
      updateSet(workoutExerciseId, setItem.id, { isDone: false });
      return;
    }

    if (!isAudioMuted) {
      playStackClankSound(setItem.workingWeightKg);
    }
    triggerHaptic(45);
    setStackLiftTrigger((n) => n + 1);

    const netAdjustmentSec = timerState.adjustments
      .filter((a) => a.kind !== 'INTRA_PAUSE_15' && a.kind !== 'INTRA_PAUSE_30')
      .reduce((sum, a) => sum + a.deltaSec, 0);
    const recordedRestSec =
      timerState.elapsedSec > 0
        ? timerState.elapsedSec
        : Math.max(0, (setItem.plannedRestSec ?? timerState.plannedSec ?? 90) + netAdjustmentSec);

    updateSet(workoutExerciseId, setItem.id, {
      isDone: true,
      restSecUsed: recordedRestSec,
      intraRestSec: timerState.intraRestSec > 0 ? timerState.intraRestSec : null,
      restAdjustments:
        timerState.adjustments.length > 0 ? timerState.adjustments : null,
      completedAt: Date.now(),
    });

    const nextIdx = Math.min(activeStepIndex + 1, Math.max(0, timerChain.length - 1));
    jumpToChainStep(nextIdx, true);
  };

  const handleDuplicateSet = (workoutExerciseId: string, setItem: WorkoutSet) => {
    setSetsByExercise((prev) => {
      const list = prev[workoutExerciseId] ?? [];
      const copy: WorkoutSet = {
        ...setItem,
        id: `set-copy-${Date.now()}`,
        position: list.length + 1,
        isDone: false,
        restSecUsed: null,
        intraRestSec: null,
        restAdjustments: null,
        completedAt: null,
      };
      return {
        ...prev,
        [workoutExerciseId]: [...list, copy],
      };
    });
  };

  const handleAddEmptySet = () => {
    if (!currentItem) return;
    const peId = currentItem.programExercise.id;
    const last = currentSets[currentSets.length - 1];
    if (last) {
      handleDuplicateSet(peId, last);
    }
  };

  const handleAdjustStackWeight = (deltaKg: number) => {
    if (!currentItem || !activeTargetSet) return;
    const next = Math.max(
      0,
      Math.round((activeTargetSet.workingWeightKg + deltaKg) * 100) / 100,
    );
    if (activeTargetSet.mode === 'PAIRED_UNILATERAL_REPS') {
      updateSet(currentItem.programExercise.id, activeTargetSet.id, {
        perSideKg: Math.max(0, (activeTargetSet.perSideKg ?? 0) + deltaKg / 2),
        weightKg: next,
      });
    } else {
      updateSet(currentItem.programExercise.id, activeTargetSet.id, { weightKg: next });
    }
  };

  const handleExecuteVoiceCommand = (cmd: ParsedVoiceCommand) => {
    if (!currentItem || !activeTargetSet) return;
    const peId = currentItem.programExercise.id;

    if (cmd.action === 'LOG_REST' && cmd.seconds != null) {
      const targetSet =
        [...currentSets].reverse().find((s) => s.isDone) ?? activeTargetSet;
      updateSet(peId, targetSet.id, { restSecUsed: Math.max(0, cmd.seconds) });
      setTimerState((prev) => ({
        ...prev,
        remainingSec: Math.max(0, cmd.seconds ?? prev.remainingSec),
        elapsedSec: Math.max(0, cmd.seconds ?? prev.elapsedSec),
      }));
      return;
    }

    if (cmd.action === 'ADJUST_TIMER' && cmd.deltaSec != null) {
      const kind: RestAdjustmentKind =
        cmd.deltaSec > 0
          ? cmd.deltaSec >= 30
            ? 'EXTEND_30'
            : 'EXTEND_15'
          : 'SHORTEN_15';
      setTimerState((prev) => applyLiveRestAdjustment(prev, cmd.deltaSec ?? 15, kind));
      return;
    }

    if (cmd.action === 'CONFIRM_SET') {
      handleConfirmSet(peId, activeTargetSet);
      return;
    }

    if (cmd.action === 'UPDATE_SET') {
      const patch: Partial<WorkoutSet> = {};
      if (cmd.weightKg != null) {
        if (activeTargetSet.mode === 'PAIRED_UNILATERAL_REPS') {
          patch.perSideKg = cmd.weightKg;
          patch.weightKg = cmd.weightKg;
        } else {
          patch.weightKg = cmd.weightKg;
        }
      }
      if (cmd.reps != null) patch.reps = cmd.reps;
      if (cmd.repsLeft != null) patch.repsLeft = cmd.repsLeft;
      if (cmd.repsRight != null) patch.repsRight = cmd.repsRight;
      if (cmd.timeSec != null) patch.timeSec = cmd.timeSec;
      if (cmd.rpe != null) patch.rpe = cmd.rpe;
      if (cmd.tag != null) patch.tag = cmd.tag;
      if (cmd.executionTarget != null) patch.executionTarget = cmd.executionTarget;
      if (cmd.laterality != null) patch.laterality = cmd.laterality;
      if (cmd.amplitude != null) patch.amplitude = cmd.amplitude;
      if (cmd.endPauseSec != null) patch.endPauseSec = cmd.endPauseSec;
      updateSet(peId, activeTargetSet.id, patch);
    }
  };

  const handleApplyMovementForm = (
    laterality: LateralityMode,
    amplitude: ExecutionAmplitude,
  ) => {
    if (!currentItem || !activeTargetSet) return;
    updateSet(currentItem.programExercise.id, activeTargetSet.id, {
      laterality,
      amplitude,
    });
  };

  const sessionTotals = useMemo(() => {
    let completedSets = 0;
    let totalTonnageKg = 0;
    let totalStaticKgSec = 0;

    for (const s of allWorkoutSets) {
      if (!s.isDone) continue;
      completedSets++;
      if (s.executionTarget === 'TIME' || s.mode === 'TIME') {
        totalStaticKgSec += s.tonnageKg;
      } else {
        totalTonnageKg += s.tonnageKg;
      }
    }
    return {
      completedSets,
      totalTonnageKg: Math.round(totalTonnageKg),
      totalStaticKgSec: Math.round(totalStaticKgSec),
    };
  }, [allWorkoutSets]);

  const handleFinishWorkoutToHistory = () => {
    const doneSets = allWorkoutSets.filter((s) => s.isDone);
    if (doneSets.length === 0) return;

    const exercisesSummary: HistoryExerciseSummary[] = [];
    const setsSnapshot: Array<WorkoutSet & { exerciseId?: string }> = [];

    for (const { programExercise: pe, exercise } of programItems) {
      const exSets = (setsByExercise[pe.id] ?? []).filter((s) => s.isDone);
      if (exSets.length === 0) continue;
      let bestWeight = 0;
      let restSum = 0;
      let restCount = 0;
      for (const s of exSets) {
        bestWeight = Math.max(bestWeight, s.workingWeightKg);
        if (s.restSecUsed != null) {
          restSum += s.restSecUsed;
          restCount++;
        }
        setsSnapshot.push({ ...s, exerciseId: exercise.id });
      }
      const first = exSets[0];
      const latLabel = LATERALITY_LABELS[first.laterality ?? 'BILATERAL']?.short ?? '';
      const ampLabel = AMPLITUDE_LABELS[first.amplitude ?? 'FULL']?.short ?? '';
      exercisesSummary.push({
        exerciseId: exercise.id,
        exerciseNameRu: exercise.nameRu,
        amplitudeSummary: `${latLabel} · ${ampLabel}`,
        bestWorkingWeightKg: bestWeight,
        avgRestUsedSec: restCount > 0 ? Math.round(restSum / restCount) : pe.restSec,
        plannedRestSec: pe.restSec,
        stimulatingSets: Math.round(exSets.length * 10) / 10,
      });
    }

    const entry: WorkoutHistoryEntry = {
      id: `hist-${Date.now()}`,
      title: `Тренировка (${programItems.map((p) => p.exercise.nameRu.split(' ')[0]).slice(0, 2).join(' + ')})`,
      finishedAt: Date.now(),
      durationSec: Math.max(300, Math.round((Date.now() - sessionStartRef.current) / 1000)),
      qualityScore: intensityReport.qualityScore,
      physiologicalLoad: intensityReport.physiologicalLoad,
      cnsOverloadPct: cnsReport.cnsOverloadPct,
      totalTonnageKg: sessionTotals.totalTonnageKg,
      totalStaticKgSec: sessionTotals.totalStaticKgSec,
      completedSets: sessionTotals.completedSets,
      exercisesSummary,
      setsSnapshot,
    };

    setWorkoutHistory((prev) => [entry, ...prev].slice(0, 30));
    showNotice('Тренировка сохранена в историю и учтена в тренде ЦНС');
  };

  const handleExportBackup = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      programExercises,
      setsByExercise,
      extraActivities,
      sleepLogs,
      meals,
      adaptationProfile,
      workoutHistory,
      spaTemplates,
      bodyweightKg,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `altgym-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Резервная копия JSON выгружена');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PersistedState;
      if (Array.isArray(parsed.programExercises)) setProgramExercises(parsed.programExercises);
      if (parsed.setsByExercise) setSetsByExercise(parsed.setsByExercise);
      if (Array.isArray(parsed.extraActivities)) setExtraActivities(parsed.extraActivities);
      if (Array.isArray(parsed.sleepLogs)) setSleepLogs(parsed.sleepLogs);
      if (Array.isArray(parsed.meals)) setMeals(parsed.meals);
      if (parsed.adaptationProfile) setAdaptationProfile(parsed.adaptationProfile);
      if (Array.isArray(parsed.workoutHistory)) setWorkoutHistory(parsed.workoutHistory);
      if (Array.isArray(parsed.spaTemplates)) setSpaTemplates(parsed.spaTemplates);
      if (typeof parsed.bodyweightKg === 'number') setBodyweightKg(parsed.bodyweightKg);
      showNotice('Данные успешно восстановлены из JSON-файла');
    } catch {
      showNotice('Не удалось прочитать JSON-файл резервной копии');
    }
  };

  const handleApplySpaTemplate = (tpl: SpaTemplate) => {
    const now = Date.now();
    const added: ExtraActivityLog[] = tpl.items.map((item, idx) => ({
      ...item,
      id: `act-tpl-${now}-${idx}`,
      loggedAt: now + idx,
    }));
    setExtraActivities((prev) => [...added, ...prev]);
    showNotice(`Добавлен СПА-цикл: ${tpl.title}`);
  };

  const handleSaveCurrentAsTemplate = (tplTitle: string) => {
    if (extraActivities.length === 0) return;
    const items = extraActivities.slice(0, 5).map(({ id: _id, loggedAt: _at, ...rest }) => rest);
    const tpl: SpaTemplate = {
      id: `custom-spa-${Date.now()}`,
      title: tplTitle,
      description: `Пользовательский цикл (${items.length} практик)`,
      items,
    };
    setSpaTemplates((prev) => [tpl, ...prev]);
    showNotice(`Сохранён СПА-шаблон «${tplTitle}»`);
  };

  const activeStep = timerChain[activeStepIndex] ?? null;

  return (
    <div className="min-h-screen bg-[#050507] text-white antialiased">
      {/* Top App Bar: Mobile compact + Safe Area + Desktop 3-Zone Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-13 md:h-auto max-w-7xl items-center justify-between gap-3 px-4 md:px-6 md:py-3.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('session');
            }}
            className="text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            ALT<span className="text-pink-500">GYM</span>
          </a>

          {/* Mobile Center Title */}
          <span className="truncate text-sm font-semibold text-zinc-200 md:hidden">
            {TAB_TITLES_RU[activeTab]}
          </span>

          {/* Desktop Navigation Tabs */}
          <nav
            aria-label="Разделы приложения"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('session')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'session'
                  ? 'text-white underline decoration-pink-500 decoration-2 underline-offset-8'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Активная сессия
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'analytics'
                  ? 'text-white underline decoration-pink-500 decoration-2 underline-offset-8'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Аналитика и ЦНС
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recovery')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'recovery'
                  ? 'text-white underline decoration-pink-500 decoration-2 underline-offset-8'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              СПА, сон и питание
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('builder')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'builder'
                  ? 'text-white underline decoration-pink-500 decoration-2 underline-offset-8'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Конструктор и цепочки
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleLaunchFromBuilder}
              aria-label="Сбросить сессию"
              className="flex h-9 md:h-auto items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 md:px-3.5 md:py-2 text-xs font-medium text-white transition-colors hover:border-pink-500/50 hover:bg-zinc-900 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-pink-400 md:hidden" />
              <span className="hidden md:inline">Сбросить сессию</span>
              <span className="md:hidden">Сброс</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="top"
        className="mx-auto flex w-full max-w-7xl flex-col gap-5 overflow-x-clip px-4 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:gap-6 md:px-6 md:py-8 md:pb-8"
      >
        {statusNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-pink-500/40 bg-pink-950/25 px-3.5 py-2 text-xs text-pink-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-pink-400" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Persistent Cross-Tab Live Timer HUD (inline at top on mobile, floating corner dock on desktop) */}
        {activeTab !== 'session' && (isTimerRunning || timerState.elapsedSec > 0) && (
          <div
            data-testid="persistent-timer-hud"
            className="flex items-center justify-between gap-3 rounded-xl border border-pink-500/45 bg-zinc-950 px-3.5 py-2 shadow-lg md:fixed md:bottom-5 md:right-5 md:z-40 md:min-w-[300px]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsTimerRunning((r) => !r)}
                aria-label={isTimerRunning ? 'Пауза сквозного таймера' : 'Старт сквозного таймера'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pink-600 text-white"
              >
                {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <div className="min-w-0">
                <p className="truncate text-[11px] text-zinc-400">
                  {activeStep?.label ?? activeStep?.exerciseName ?? 'Таймер цепочки'}
                </p>
                <p className="font-mono-num text-sm font-bold text-white">
                  {formatSeconds(timerState.remainingSec)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setTimerState((prev) => applyLiveRestAdjustment(prev, 15, 'EXTEND_15'))
                }
                className="font-mono-num h-8 rounded-lg border border-zinc-800 bg-black px-2 text-xs text-white"
              >
                +15с
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('session')}
                className="h-8 rounded-lg bg-zinc-800 px-2.5 text-xs font-medium text-white hover:bg-zinc-700"
              >
                К сессии
              </button>
            </div>
          </div>
        )}

        {activeTab === 'builder' ? (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-sm text-zinc-400">
                Загрузка конструктора программы...
              </div>
            }
          >
            <ProgramChainBuilder
              exercisesCatalog={SEED_EXERCISES}
              programItems={programItems}
              generatedChain={timerChain}
              onUpdateItem={handleUpdateProgramItem}
              onAddExercise={handleAddProgramExercise}
              onRemoveItem={handleRemoveProgramExercise}
              onStartSession={handleLaunchFromBuilder}
            />
          </Suspense>
        ) : activeTab === 'analytics' ? (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-sm text-zinc-400">
                Загрузка аналитики и ЦНС...
              </div>
            }
          >
            <IntensityAnalyticsPanel
              report={intensityReport}
              cnsReport={cnsReport}
              exerciseNames={programItems.map((i) => i.exercise.nameRu)}
              history={workoutHistory}
              cnsTrend={cnsTrendAndAuto.points}
              suggestedProfile={cnsTrendAndAuto.suggestedProfile}
              gatewayProfileId={gatewayProfileId}
              autoFailover={autoFailover}
              onApplyAutoAdaptation={(prof) => {
                setAdaptationProfile(prof);
                showNotice('Профиль адаптации откалиброван по вашей истории');
              }}
              onFinishWorkoutToHistory={handleFinishWorkoutToHistory}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          </Suspense>
        ) : activeTab === 'recovery' ? (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-sm text-zinc-400">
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
              gatewayProfileId={gatewayProfileId}
              autoFailover={autoFailover}
              onChangeBodyweightKg={setBodyweightKg}
              onApplySpaTemplate={handleApplySpaTemplate}
              onSaveCurrentAsTemplate={handleSaveCurrentAsTemplate}
              onRemoveSpaTemplate={(id) =>
                setSpaTemplates((prev) => prev.filter((t) => t.id !== id))
              }
              onAddActivity={(act) => setExtraActivities((prev) => [act, ...prev])}
              onRemoveActivity={(id) =>
                setExtraActivities((prev) => prev.filter((a) => a.id !== id))
              }
              onAddSleep={(s) => setSleepLogs((prev) => [s, ...prev])}
              onRemoveSleep={(id) => setSleepLogs((prev) => prev.filter((s) => s.id !== id))}
              onUpdateProfile={(patch) =>
                setAdaptationProfile((prev) => ({ ...prev, ...patch }))
              }
              onAddMeal={(meal) => setMeals((prev) => [meal, ...prev])}
              onRemoveMeal={(id) => setMeals((prev) => prev.filter((m) => m.id !== id))}
            />
          </Suspense>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
            {/* Mobile Live Timer & Tool Switcher */}
            <div className="flex min-w-0 flex-col gap-3 lg:hidden">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsTimerRunning((r) => !r)}
                    aria-label={isTimerRunning ? 'Пауза таймера' : 'Запустить таймер'}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-600 text-white active:scale-95"
                  >
                    {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0">
                    <div className="font-mono-num text-xl font-bold leading-none text-white">
                      {formatSeconds(timerState.remainingSec)}
                    </div>
                    <p className="mt-1 truncate text-[11px] text-zinc-400">
                      Качество <strong className="text-pink-400">{intensityReport.qualityScore}</strong> · ЦНС{' '}
                      <strong className="text-white">{cnsReport.cnsOverloadPct}%</strong>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setTimerState((prev) => applyLiveRestAdjustment(prev, 15, 'EXTEND_15'))
                    }
                    className="font-mono-num h-10 rounded-xl border border-zinc-800 bg-black px-2.5 text-xs font-medium text-white active:scale-95"
                  >
                    +15с
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTimerState((prev) =>
                        applyLiveRestAdjustment(prev, 15, 'INTRA_PAUSE_15'),
                      )
                    }
                    className="font-mono-num h-10 rounded-xl border border-pink-500/40 bg-pink-500/15 px-2.5 text-xs font-medium text-pink-300 active:scale-95"
                  >
                    Пауза
                  </button>
                </div>
              </div>

              {/* Mobile Session Sub-Pane Segmented Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-zinc-800 bg-zinc-950 p-1 text-[11px] font-medium sm:text-xs">
                <button
                  type="button"
                  onClick={() => setMobilePane('sets')}
                  className={`h-10 truncate rounded-xl px-1.5 transition-colors ${
                    mobilePane === 'sets' ? 'bg-pink-600 text-white' : 'text-zinc-400'
                  }`}
                >
                  Подходы ({currentSets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('stack')}
                  className={`h-10 truncate rounded-xl px-1.5 transition-colors ${
                    mobilePane === 'stack' ? 'bg-pink-600 text-white' : 'text-zinc-400'
                  }`}
                >
                  3D-стек · {activeStackWeightKg}кг
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('ai')}
                  className={`h-10 truncate rounded-xl px-1.5 transition-colors ${
                    mobilePane === 'ai' ? 'bg-pink-600 text-white' : 'text-zinc-400'
                  }`}
                >
                  AI-голос
                </button>
              </div>
            </div>

            {/* Main Workout Execution Column */}
            <section
              className={`${
                mobilePane === 'sets' ? 'flex' : 'hidden'
              } min-w-0 lg:flex flex-col gap-4 lg:gap-5 lg:col-span-7`}
            >
              <div className="hidden lg:flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div>
                  <h1 className="text-xl font-semibold text-white">
                    Активная тренировка · Вариативные подходы
                  </h1>
                  <p className="mt-1 text-sm text-zinc-400">
                    Качество:{' '}
                    <span className="font-mono-num text-pink-400">
                      {intensityReport.qualityScore}/100
                    </span>{' '}
                    · ЦНС:{' '}
                    <span className="font-mono-num text-white">
                      {cnsReport.cnsOverloadPct}%
                    </span>{' '}
                    · Подходов:{' '}
                    <span className="font-mono-num text-white">
                      {sessionTotals.completedSets}
                    </span>{' '}
                    · Тоннаж:{' '}
                    <span className="font-mono-num text-zinc-200">
                      {sessionTotals.totalTonnageKg} кг
                    </span>
                    {sessionTotals.totalStaticKgSec > 0 && (
                      <>
                        {' '}
                        · Статика:{' '}
                        <span className="font-mono-num text-pink-300">
                          {sessionTotals.totalStaticKgSec} кг·с
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleFinishWorkoutToHistory}
                  disabled={sessionTotals.completedSets === 0}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-pink-500/40 bg-pink-600/15 px-3.5 text-xs font-semibold text-pink-200 hover:bg-pink-600/25 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Завершить в историю</span>
                </button>
              </div>

              {/* Exercise Switcher Tabs */}
              <div
                role="tablist"
                aria-label="Упражнения тренировки"
                className="flex gap-1.5 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950/90 p-1.5"
              >
                {programItems.map((item, idx) => {
                  const sets = setsByExercise[item.programExercise.id] ?? [];
                  const doneCount = sets.filter((s) => s.isDone).length;
                  const isActive = idx === selectedExerciseIdx;
                  return (
                    <button
                      key={item.programExercise.id}
                      role="tab"
                      aria-selected={isActive}
                      type="button"
                      onClick={() => setSelectedExerciseIdx(idx)}
                      className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-pink-600 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {item.programExercise.label && (
                        <span
                          className={`font-mono-num ${
                            isActive ? 'text-white/90' : 'text-pink-400'
                          }`}
                        >
                          {item.programExercise.label}
                        </span>
                      )}
                      <span>{item.exercise.nameRu}</span>
                      <span
                        className={`font-mono-num ${
                          isActive ? 'text-white/80' : 'text-zinc-500'
                        }`}
                      >
                        {doneCount}/{sets.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Exercise Sets */}
              {currentItem ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white">
                      {currentItem.exercise.nameRu}
                    </h2>
                    <div className="flex items-center gap-1.5">
                      {activeTargetSet && smartSuggestion && (
                        <button
                          type="button"
                          onClick={() => handleApplySmartSuggestion(activeTargetSet)}
                          className="flex h-11 items-center gap-1.5 rounded-xl border border-pink-500/35 bg-pink-950/25 px-3 text-xs font-medium text-pink-200 hover:bg-pink-950/45 whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-pink-400" />
                          <span>Автоплан</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleAddEmptySet}
                        className="flex h-11 items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs font-medium text-white hover:border-pink-500/45 hover:bg-zinc-900 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-4 w-4 text-pink-400" />
                        <span>Добавить подход</span>
                      </button>
                    </div>
                  </div>

                  {currentSets.map((setItem, sIdx) => (
                    <SetExecutionRow
                      key={setItem.id}
                      setItem={setItem}
                      index={sIdx}
                      isActiveSet={setItem.id === activeTargetSet?.id}
                      weightStepKg={currentItem.exercise.defaultWeightStepKg}
                      autofillSuggestion={
                        setItem.id === activeTargetSet?.id ? smartSuggestion : null
                      }
                      onApplyAutofill={() => handleApplySmartSuggestion(setItem)}
                      onUpdate={(patch) =>
                        updateSet(currentItem.programExercise.id, setItem.id, patch)
                      }
                      onConfirm={() =>
                        handleConfirmSet(currentItem.programExercise.id, setItem)
                      }
                      onDuplicate={() =>
                        handleDuplicateSet(currentItem.programExercise.id, setItem)
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-zinc-800 p-6 text-sm text-zinc-400">
                  В дне пока нет упражнений. Перейдите в «Конструктор», чтобы добавить их.
                </p>
              )}
            </section>

            {/* Right Column: Calibrated 3D Equipment + Timer Chain + AI Walkie-Talkie & Tracker */}
            <aside
              className={`${
                mobilePane === 'sets' ? 'hidden' : 'flex'
              } min-w-0 lg:flex flex-col gap-5 lg:col-span-5`}
            >
              <div className={mobilePane === 'stack' ? 'block' : 'hidden lg:block'}>
                <Suspense
                  fallback={
                    <div className="flex h-64 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
                      Инициализация 3D-тренажёра...
                    </div>
                  }
                >
                  <WeightStack3D
                    weightKg={activeStackWeightKg}
                    exerciseName={currentItem?.exercise.nameRu ?? 'Блочный стек'}
                    weightStepKg={currentItem?.exercise.defaultWeightStepKg ?? 5}
                    defaultApparatusMode={inferApparatusMode(currentItem?.exercise.equipment)}
                    liftTrigger={stackLiftTrigger}
                    isMuted={isAudioMuted}
                    onToggleMute={() => setIsAudioMuted((m) => !m)}
                    onAdjustWeight={handleAdjustStackWeight}
                  />
                </Suspense>
              </div>

              <div className={mobilePane === 'stack' ? 'block' : 'hidden lg:block'}>
                <TimerChainRunner
                  steps={timerChain}
                  activeStepIndex={activeStepIndex}
                  timerState={timerState}
                  isRunning={isTimerRunning}
                  onToggleRun={() => setIsTimerRunning((r) => !r)}
                  onSkipStep={() => jumpToChainStep(activeStepIndex + 1, isTimerRunning)}
                  onResetStep={() => jumpToChainStep(activeStepIndex, false)}
                  onSelectStep={(idx) => jumpToChainStep(idx, false)}
                  onAdjustRest={(delta, kind: RestAdjustmentKind) => {
                    setTimerState((prev) => applyLiveRestAdjustment(prev, delta, kind));
                  }}
                />
              </div>

              <div className={mobilePane === 'ai' ? 'block' : 'hidden lg:block'}>
                <AiAssistantPanel
                  activeExerciseName={currentItem?.exercise.nameRu ?? 'Упражнение'}
                  currentWeightKg={activeStackWeightKg}
                  gatewayProfileId={gatewayProfileId}
                  autoFailover={autoFailover}
                  isMuted={isAudioMuted}
                  onChangeGateway={setGatewayProfileId}
                  onToggleFailover={setAutoFailover}
                  onExecuteCommand={handleExecuteVoiceCommand}
                  onApplyMovementForm={handleApplyMovementForm}
                />
              </div>
            </aside>
          </div>
        )}
      </main>

      <OfflineIndicator />

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Мобильная навигация"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 grid min-h-16 grid-cols-4 border-t border-zinc-800 bg-black/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => setActiveTab('session')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1.5 transition-colors ${
            activeTab === 'session' ? 'text-pink-400' : 'text-zinc-400'
          }`}
        >
          <Dumbbell className="h-5 w-5" />
          <span className="text-[11px] font-medium tracking-tight">Тренировка</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1.5 transition-colors ${
            activeTab === 'analytics' ? 'text-pink-400' : 'text-zinc-400'
          }`}
        >
          <BarChart3 className="h-5 w-5" />
          <span className="text-[11px] font-medium tracking-tight">Аналитика</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('recovery')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1.5 transition-colors ${
            activeTab === 'recovery' ? 'text-pink-400' : 'text-zinc-400'
          }`}
        >
          <Waves className="h-5 w-5" />
          <span className="text-[11px] font-medium tracking-tight">СПА и сон</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('builder')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1.5 transition-colors ${
            activeTab === 'builder' ? 'text-pink-400' : 'text-zinc-400'
          }`}
        >
          <Sliders className="h-5 w-5" />
          <span className="text-[11px] font-medium tracking-tight">Программа</span>
        </button>
      </nav>
    </div>
  );
}
