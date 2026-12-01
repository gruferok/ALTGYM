import type {
  ExecutionAmplitude,
  LateralityMode,
  ProgramExercise,
  RestAdjustmentEvent,
  RestAdjustmentKind,
} from './types';

export type TimerPhaseKind =
  | 'WORK_TIMED'
  | 'INTRA_SIDE_REST'
  | 'INTRA_SET_PAUSE'
  | 'SUPERSET_TRANSITION'
  | 'SET_REST'
  | 'ROUND_REST';

export interface TimerChainStep {
  id: string;
  exerciseIndex: number;
  exerciseId: string;
  exerciseName: string;
  setIndex: number; // 0-based
  totalSets: number;
  phase: TimerPhaseKind;
  label: string;
  plannedSec: number;
  laterality: LateralityMode;
  amplitude: ExecutionAmplitude;
  endPauseSec: number;
  autoStart: boolean;
}

export const AMPLITUDE_LABELS: Record<ExecutionAmplitude, { short: string; full: string }> = {
  FULL: { short: 'Полная', full: 'Полная амплитуда' },
  HALF: { short: '1/2', full: 'Половина амплитуды' },
  PARTIAL_BOTTOM: { short: 'Низ', full: 'Нижняя часть (от растяжения)' },
  PARTIAL_TOP: { short: 'Верх', full: 'Верхняя часть (дожим)' },
  MAX_STRETCH: { short: 'Макс. стретч', full: 'Максимальное растяжение' },
  LOCKOUT: { short: 'Локаут', full: 'Фиксация / локаут' },
};

export const LATERALITY_LABELS: Record<LateralityMode, { short: string; full: string }> = {
  BILATERAL: { short: '2 сразу', full: 'Двумя сторонами одновременно' },
  ALTERNATING: { short: 'Поочерёдно', full: 'Поочерёдно (Л/П внутри подхода)' },
  SINGLE_LEFT: { short: '1 (Л)', full: 'Только левая сторона' },
  SINGLE_RIGHT: { short: '1 (П)', full: 'Только правая сторона' },
  UNILATERAL_SEQ: { short: 'Л → П', full: 'Последовательно: сначала Л, потом П' },
};

/**
 * Автоматически выстраивает цепочку таймеров и пауз на основе
 * конфигурации упражнения, латеральности, суперсетов и временных подходов.
 */
export function buildTimerChainForProgramDay(
  items: Array<{
    programExercise: ProgramExercise;
    exerciseName: string;
  }>,
  options?: {
    restSmallSec?: number;
    restBigSec?: number;
    roundsCount?: number | null;
  },
): TimerChainStep[] {
  const steps: TimerChainStep[] = [];
  const restSmall = options?.restSmallSec ?? 20;
  const restBig = options?.restBigSec ?? 90;

  let i = 0;
  while (i < items.length) {
    const current = items[i];
    const group = current.programExercise.supersetGroup;

    if (group != null) {
      // Collect contiguous superset block
      const block: typeof items = [];
      let j = i;
      while (j < items.length && items[j].programExercise.supersetGroup === group) {
        block.push(items[j]);
        j++;
      }

      const maxRounds = Math.max(...block.map((b) => b.programExercise.targetSets));
      for (let round = 0; round < maxRounds; round++) {
        for (let bIdx = 0; bIdx < block.length; bIdx++) {
          const entry = block[bIdx];
          const pe = entry.programExercise;
          if (round >= pe.targetSets) continue;

          const lat = pe.laterality ?? 'BILATERAL';
          const amp = pe.amplitude ?? 'FULL';
          const endPause = pe.endPauseSec ?? 0;
          const chain = pe.timerChain;

          if (pe.executionTarget === 'TIME' && (pe.targetTimeSec ?? 0) > 0) {
            steps.push({
              id: `step-${pe.id}-r${round}-work`,
              exerciseIndex: i + bIdx,
              exerciseId: pe.exerciseId,
              exerciseName: entry.exerciseName,
              setIndex: round,
              totalSets: pe.targetSets,
              phase: 'WORK_TIMED',
              label: `${entry.exerciseName} · Подход ${round + 1}/${pe.targetSets} (${pe.targetTimeSec}с)`,
              plannedSec: pe.targetTimeSec!,
              laterality: lat,
              amplitude: amp,
              endPauseSec: endPause,
              autoStart: chain?.autoStartRest ?? true,
            });
          }

          if (lat === 'UNILATERAL_SEQ' && (chain?.intraSideRestSec ?? 0) > 0) {
            steps.push({
              id: `step-${pe.id}-r${round}-side`,
              exerciseIndex: i + bIdx,
              exerciseId: pe.exerciseId,
              exerciseName: entry.exerciseName,
              setIndex: round,
              totalSets: pe.targetSets,
              phase: 'INTRA_SIDE_REST',
              label: `Смена стороны (Л → П): ${entry.exerciseName}`,
              plannedSec: chain!.intraSideRestSec!,
              laterality: lat,
              amplitude: amp,
              endPauseSec: endPause,
              autoStart: true,
            });
          }

          const isLastInRound = bIdx === block.length - 1;
          const isLastRound = round === maxRounds - 1;

          if (!isLastInRound) {
            steps.push({
              id: `step-${pe.id}-r${round}-trans`,
              exerciseIndex: i + bIdx,
              exerciseId: pe.exerciseId,
              exerciseName: entry.exerciseName,
              setIndex: round,
              totalSets: pe.targetSets,
              phase: 'SUPERSET_TRANSITION',
              label: `Переход к ${block[bIdx + 1].exerciseName}`,
              plannedSec: pe.restSec > 0 && pe.restSec <= 45 ? pe.restSec : restSmall,
              laterality: lat,
              amplitude: amp,
              endPauseSec: endPause,
              autoStart: chain?.autoStartRest ?? true,
            });
          } else if (!isLastRound) {
            steps.push({
              id: `step-${pe.id}-r${round}-roundrest`,
              exerciseIndex: i + bIdx,
              exerciseId: pe.exerciseId,
              exerciseName: entry.exerciseName,
              setIndex: round,
              totalSets: pe.targetSets,
              phase: 'ROUND_REST',
              label: `Отдых после раунда ${round + 1}/${maxRounds}`,
              plannedSec: chain?.restAfterBlockSec ?? (pe.restSec > 0 ? pe.restSec : restBig),
              laterality: lat,
              amplitude: amp,
              endPauseSec: endPause,
              autoStart: chain?.autoStartRest ?? true,
            });
          }
        }
      }
      i = j;
    } else {
      const pe = current.programExercise;
      const lat = pe.laterality ?? 'BILATERAL';
      const amp = pe.amplitude ?? 'FULL';
      const endPause = pe.endPauseSec ?? 0;
      const chain = pe.timerChain;

      for (let setIdx = 0; setIdx < pe.targetSets; setIdx++) {
        if (pe.executionTarget === 'TIME' && (pe.targetTimeSec ?? 0) > 0) {
          steps.push({
            id: `step-${pe.id}-s${setIdx}-work`,
            exerciseIndex: i,
            exerciseId: pe.exerciseId,
            exerciseName: current.exerciseName,
            setIndex: setIdx,
            totalSets: pe.targetSets,
            phase: 'WORK_TIMED',
            label: `${current.exerciseName} · Подход ${setIdx + 1}/${pe.targetSets} (${pe.targetTimeSec}с)`,
            plannedSec: pe.targetTimeSec!,
            laterality: lat,
            amplitude: amp,
            endPauseSec: endPause,
            autoStart: chain?.autoStartRest ?? true,
          });
        }

        if (lat === 'UNILATERAL_SEQ' && (chain?.intraSideRestSec ?? 0) > 0) {
          steps.push({
            id: `step-${pe.id}-s${setIdx}-side`,
            exerciseIndex: i,
            exerciseId: pe.exerciseId,
            exerciseName: current.exerciseName,
            setIndex: setIdx,
            totalSets: pe.targetSets,
            phase: 'INTRA_SIDE_REST',
            label: `Пауза Л → П (${current.exerciseName})`,
            plannedSec: chain!.intraSideRestSec!,
            laterality: lat,
            amplitude: amp,
            endPauseSec: endPause,
            autoStart: true,
          });
        }

        const isLastSet = setIdx === pe.targetSets - 1;
        const restDuration = isLastSet
          ? chain?.restAfterBlockSec ?? pe.restSec
          : chain?.restAfterSetSec ?? pe.restSec;

        if (restDuration > 0 && !(isLastSet && i === items.length - 1)) {
          steps.push({
            id: `step-${pe.id}-s${setIdx}-rest`,
            exerciseIndex: i,
            exerciseId: pe.exerciseId,
            exerciseName: current.exerciseName,
            setIndex: setIdx,
            totalSets: pe.targetSets,
            phase: isLastSet ? 'SUPERSET_TRANSITION' : 'SET_REST',
            label: isLastSet
              ? `Переход к следующему упражнению`
              : `Отдых после подхода ${setIdx + 1}/${pe.targetSets}`,
            plannedSec: restDuration,
            laterality: lat,
            amplitude: amp,
            endPauseSec: endPause,
            autoStart: chain?.autoStartRest ?? true,
          });
        }
      }
      i++;
    }
  }

  return steps;
}

export interface LiveRestSessionState {
  plannedSec: number;
  remainingSec: number;
  elapsedSec: number;
  intraRestSec: number;
  adjustments: RestAdjustmentEvent[];
}

/**
 * Применяет мгновенную поправку отдыха на лету (+15с, +30с, -15с, микро-пауза 15с/30с)
 * и сохраняет событие для автоматической записи факта в подход.
 */
export function applyLiveRestAdjustment(
  state: LiveRestSessionState,
  deltaSec: number,
  kind: RestAdjustmentKind,
  now = Date.now(),
): LiveRestSessionState {
  const isIntra = kind === 'INTRA_PAUSE_15' || kind === 'INTRA_PAUSE_30';
  const nextRemaining = Math.max(0, state.remainingSec + deltaSec);
  return {
    plannedSec: state.plannedSec,
    remainingSec: nextRemaining,
    elapsedSec: state.elapsedSec,
    intraRestSec: isIntra ? state.intraRestSec + Math.abs(deltaSec) : state.intraRestSec,
    adjustments: [...state.adjustments, { deltaSec, kind, at: now }],
  };
}
