import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  CheckCircle2,
  Mic,
  MicOff,
  Radio,
  Send,
  Server,
  Upload,
  Video,
} from 'lucide-react';
import { AMPLITUDE_LABELS, LATERALITY_LABELS } from '../domain/timerChain';
import type {
  AiGatewayPublicInfo,
  ExecutionAmplitude,
  LateralityMode,
  SetTag,
} from '../domain/types';
import { speakRussianCue } from '../utils/gymAudio';
import {
  getRemoteGatewayBaseUrl,
  isCapacitorNative,
  resolveApiUrl,
  setRemoteGatewayBaseUrl,
} from '../utils/nativeBridge';

export interface ParsedVoiceCommand {
  action: 'LOG_REST' | 'ADJUST_TIMER' | 'UPDATE_SET' | 'CONFIRM_SET';
  seconds?: number | null;
  deltaSec?: number | null;
  weightKg?: number | null;
  reps?: number | null;
  repsLeft?: number | null;
  repsRight?: number | null;
  timeSec?: number | null;
  rpe?: number | null;
  tag?: SetTag | null;
  executionTarget?: 'REPS' | 'TIME' | null;
  laterality?: LateralityMode | null;
  amplitude?: ExecutionAmplitude | null;
  endPauseSec?: number | null;
  summaryRu: string;
}

export interface MovementAnalysisResult {
  detectedExercise: string;
  laterality: LateralityMode;
  amplitude: ExecutionAmplitude;
  limbNotesRu: string;
  cuesRu: string[];
}

interface GatewayPingResult {
  id: string;
  label: string;
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

interface AiAssistantPanelProps {
  activeExerciseName: string;
  currentWeightKg: number;
  gatewayProfileId: string;
  autoFailover: boolean;
  isMuted?: boolean;
  onChangeGateway: (id: string) => void;
  onToggleFailover: (val: boolean) => void;
  onExecuteCommand: (cmd: ParsedVoiceCommand) => void;
  onApplyMovementForm: (laterality: LateralityMode, amplitude: ExecutionAmplitude) => void;
}

const VOICE_EXAMPLES = [
  'Время 19',
  '85 кг 8 повторов отказ',
  'Левой 12 правой 10 пауза 2',
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(blob);
  });
}

export function AiAssistantPanel({
  activeExerciseName,
  currentWeightKg,
  gatewayProfileId,
  autoFailover,
  isMuted = false,
  onChangeGateway,
  onToggleFailover,
  onExecuteCommand,
  onApplyMovementForm,
}: AiAssistantPanelProps) {
  const [textCmd, setTextCmd] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isWalkieActive, setIsWalkieActive] = useState(false);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [lastGatewayMeta, setLastGatewayMeta] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Server gateways state (non-secret profile metadata)
  const [gateways, setGateways] = useState<AiGatewayPublicInfo[]>([]);
  const [pingResults, setPingResults] = useState<GatewayPingResult[] | null>(null);
  const [isTestingPing, setIsTestingPing] = useState(false);
  const [remoteServerUrl, setRemoteServerUrl] = useState(() => getRemoteGatewayBaseUrl());
  const isNativeApk = isCapacitorNative();

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);

  // Vision / camera movement analysis + live rep/hold motion tracker
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAnalyzingFrame, setIsAnalyzingFrame] = useState(false);
  const [movementResult, setMovementResult] = useState<MovementAnalysisResult | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);

  // Live optical flow / cadence rep counter
  const [liveReps, setLiveReps] = useState(0);
  const [liveHoldSec, setLiveHoldSec] = useState(0);
  const [liveTempoLabel, setLiveTempoLabel] = useState('Ожидание движения');

  useEffect(() => {
    let active = true;
    fetch(resolveApiUrl('/api/ai/gateways'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.gateways)) {
          setGateways(data.gateways);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [remoteServerUrl]);

  useEffect(() => {
    return () => {
      speechRecRef.current?.stop?.();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Live lightweight frame-diff rep & hold detector while camera is open
  useEffect(() => {
    if (!isCameraOpen) return;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 48;
    sampleCanvas.height = 36;
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let prevFrame: Uint8ClampedArray | null = null;
    let phase: 'IDLE' | 'MOVING' = 'IDLE';
    let lastPhaseSwitchMs = performance.now();
    let stillAccumMs = 0;

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, 48, 36);
      const data = ctx.getImageData(0, 0, 48, 36).data;

      if (prevFrame) {
        let diffSum = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lumaNow = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
          const lumaPrev = prevFrame[i] * 0.3 + prevFrame[i + 1] * 0.59 + prevFrame[i + 2] * 0.11;
          diffSum += Math.abs(lumaNow - lumaPrev);
        }
        const avgDiff = diffSum / (48 * 36);
        const now = performance.now();

        if (avgDiff > 11.5) {
          stillAccumMs = 0;
          if (phase === 'IDLE' && now - lastPhaseSwitchMs > 550) {
            phase = 'MOVING';
            lastPhaseSwitchMs = now;
            setLiveTempoLabel('Активная фаза');
          }
        } else if (avgDiff < 5.5) {
          stillAccumMs += 120;
          if (phase === 'MOVING' && now - lastPhaseSwitchMs > 450) {
            phase = 'IDLE';
            const cycleSec = Math.round(((now - lastPhaseSwitchMs) / 1000) * 10) / 10;
            lastPhaseSwitchMs = now;
            setLiveReps((r) => r + 1);
            setLiveTempoLabel(`Цикл ~${cycleSec}с`);
          }
          setLiveHoldSec(Math.round((stillAccumMs / 1000) * 10) / 10);
        }
      }
      if (!prevFrame) {
        prevFrame = new Uint8ClampedArray(data.length);
      }
      prevFrame.set(data);
    }, 120);

    return () => window.clearInterval(interval);
  }, [isCameraOpen]);

  const handleTestGateways = async () => {
    setIsTestingPing(true);
    try {
      const res = await fetch(resolveApiUrl('/api/ai/gateways/test'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gatewayProfileId: 'all' }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.checks)) {
        setPingResults(data.checks);
      }
    } catch {
      // Ignore network hiccup on ping UI
    } finally {
      setIsTestingPing(false);
    }
  };

  const sendCommandPayload = async (
    payload: {
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
    },
    speakFeedback = false,
  ) => {
    setIsParsing(true);
    setVoiceError(null);
    try {
      const res = await fetch(resolveApiUrl('/api/ai/parse-command'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          activeExerciseName,
          currentWeightKg,
          gatewayProfileId,
          autoFailover,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка распознавания команды.');
      }
      setLastTranscript(data.transcript || payload.transcript || null);
      if (data.gatewayUsed) {
        setLastGatewayMeta(
          `${data.gatewayLabel || data.gatewayUsed} · ${data.latencyMs ?? 0} мс${
            data.fallbackUsed ? ' (авто-резерв)' : ''
          }`,
        );
      }
      if (data.command) {
        const summary = data.command.summaryRu || 'Команда выполнена';
        setLastSummary(summary);
        onExecuteCommand(data.command);
        if (speakFeedback && !isMuted) {
          speakRussianCue(summary);
        }
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Сбой подключения к серверу AI.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textCmd.trim()) return;
    const cmd = textCmd.trim();
    setTextCmd('');
    await sendCommandPayload({ transcript: cmd }, false);
  };

  const toggleWalkieTalkie = () => {
    if (isWalkieActive) {
      speechRecRef.current?.stop?.();
      speechRecRef.current = null;
      setIsWalkieActive(false);
      return;
    }

    setVoiceError(null);
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError(
        'Непрерывная рация Speech API не поддерживается этим браузером. Используйте кнопку «Голос» или ввод текстом.',
      );
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = 'ru-RU';
      rec.continuous = true;
      rec.interimResults = false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        const lastIdx = event.results.length - 1;
        const phrase = String(event.results[lastIdx]?.[0]?.transcript || '').trim();
        if (phrase) {
          sendCommandPayload({ transcript: phrase }, true);
        }
      };
      rec.onerror = () => {
        setIsWalkieActive(false);
      };
      rec.onend = () => {
        setIsWalkieActive(false);
      };
      rec.start();
      speechRecRef.current = rec;
      setIsWalkieActive(true);
    } catch {
      setVoiceError('Не удалось запустить непрерывный микрофон рации.');
    }
  };

  const toggleMicRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const b64 = await blobToBase64(blob);
        await sendCommandPayload(
          {
            audioBase64: b64,
            mimeType: blob.type || 'audio/webm',
          },
          true,
        );
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setVoiceError('Нет доступа к микрофону. Используйте текстовую строку команды ниже.');
    }
  };

  const analyzeImageBase64 = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzingFrame(true);
    setVisionError(null);
    try {
      const res = await fetch(resolveApiUrl('/api/ai/analyze-movement'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          exerciseName: activeExerciseName,
          gatewayProfileId,
          autoFailover,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка анализа движения.');
      }
      setMovementResult(data.analysis);
    } catch (err) {
      setVisionError(err instanceof Error ? err.message : 'Сбой анализа кадра.');
    } finally {
      setIsAnalyzingFrame(false);
    }
  };

  const toggleCamera = async () => {
    if (isCameraOpen) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setIsCameraOpen(false);
      return;
    }
    setVisionError(null);
    setLiveReps(0);
    setLiveHoldSec(0);
    setLiveTempoLabel('Ожидание движения');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 40);
    } catch {
      setVisionError('Камера недоступна. Загрузите фото подхода файлом.');
    }
  };

  const captureAndAnalyze = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const b64 = dataUrl.split(',')[1] || '';
    await analyzeImageBase64(b64, 'image/jpeg');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const b64 = await blobToBase64(file);
    await analyzeImageBase64(b64, file.type || 'image/jpeg');
    e.target.value = '';
  };

  return (
    <section
      aria-label="Нейросеть: голосовые команды и распознавание техники"
      className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
        <div>
          <p className="text-xs font-medium text-pink-400">AI-ассистент быстрых подходов</p>
          <h3 className="text-sm font-semibold text-white">Рация, голос и счётчик повторов</h3>
        </div>

        <button
          type="button"
          onClick={toggleWalkieTalkie}
          className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
            isWalkieActive
              ? 'bg-pink-600 text-white'
              : 'border border-zinc-700 bg-black text-zinc-200 hover:border-pink-500/50'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span>{isWalkieActive ? 'Рация вкл.' : 'Рация без рук'}</span>
        </button>
      </div>

      {/* Server Proxy Gateway Selector (strictly non-secret env profiles, zero API key inputs) */}
      <div className="flex flex-col gap-2 rounded-lg border border-zinc-800/80 bg-black/70 p-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Server className="h-3.5 w-3.5 text-pink-400" />
            <span>Серверный прокси / шлюз AI</span>
          </span>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
              <input
                type="checkbox"
                checked={autoFailover}
                onChange={(e) => onToggleFailover(e.target.checked)}
                className="h-3.5 w-3.5 accent-pink-500"
              />
              <span>Авто-резерв</span>
            </label>
            <button
              type="button"
              onClick={handleTestGateways}
              disabled={isTestingPing}
              className="h-7 rounded border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-medium text-white hover:border-pink-500/45 disabled:opacity-50"
            >
              {isTestingPing ? 'Пинг...' : 'Пинг'}
            </button>
          </div>
        </div>

        <select
          aria-label="Профиль серверного AI-шлюза"
          value={gatewayProfileId}
          onChange={(e) => onChangeGateway(e.target.value)}
          className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-white"
        >
          {(gateways.length > 0
            ? gateways
            : [{ id: 'primary', label: 'Основной шлюз Gemini', hasKey: false, isCustomProxy: false }]
          ).map((gw) => (
            <option key={gw.id} value={gw.id}>
              {gw.label}
              {gw.isCustomProxy ? ' (Proxy)' : ''}
              {gw.hasKey ? ' · Ключ задан' : ' · Ожидает Secret'}
            </option>
          ))}
        </select>

        {isNativeApk && (
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              value={remoteServerUrl}
              onChange={(e) => setRemoteServerUrl(setRemoteGatewayBaseUrl(e.target.value))}
              placeholder="URL вашего AI-сервера (https://...)"
              aria-label="URL серверного прокси ALTGYM"
              className="h-8 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-[11px] text-white placeholder:text-zinc-500"
            />
          </div>
        )}

        {pingResults && (
          <div className="flex flex-wrap gap-2 font-mono-num text-[11px]">
            {pingResults.map((pr) => (
              <span
                key={pr.id}
                className={pr.ok ? 'text-pink-300' : 'text-rose-300'}
              >
                {pr.label}: {pr.ok ? `${pr.latencyMs} мс` : pr.error || 'ошибка'}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 1. Voice / Fast Command Bar */}
      <form onSubmit={handleTextSubmit} className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMicRecording}
            disabled={isParsing}
            aria-label={isRecording ? 'Остановить запись голоса' : 'Записать голосовую команду'}
            className={`flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              isRecording
                ? 'bg-rose-600 text-white'
                : 'border border-pink-500/45 bg-pink-600/20 text-pink-300 hover:bg-pink-600/30'
            }`}
          >
            {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            <span>{isRecording ? 'Стоп' : 'Голос'}</span>
          </button>

          <input
            type="text"
            value={textCmd}
            onChange={(e) => setTextCmd(e.target.value)}
            placeholder='Например: "Время 19" или "85 кг 8 отказ"'
            className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-white placeholder:text-zinc-500 focus:border-pink-500/60 focus:outline-none"
          />

          <button
            type="submit"
            disabled={isParsing || !textCmd.trim()}
            aria-label="Отправить команду"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-zinc-500">Примеры:</span>
          {VOICE_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => sendCommandPayload({ transcript: ex }, false)}
              disabled={isParsing}
              className="rounded border border-zinc-800 bg-black px-2 py-1 text-[11px] text-zinc-300 hover:border-pink-500/40 hover:text-white"
            >
              {ex}
            </button>
          ))}
        </div>

        {voiceError && (
          <p className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs text-rose-200">
            {voiceError}
          </p>
        )}

        {lastSummary && (
          <div className="flex items-start gap-2 rounded-lg border border-pink-500/35 bg-pink-950/20 px-3 py-2 text-xs text-pink-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pink-400" />
            <div className="min-w-0">
              {lastTranscript && (
                <span className="text-zinc-400">«{lastTranscript}» → </span>
              )}
              <span>{lastSummary}</span>
              {lastGatewayMeta && (
                <p className="mt-0.5 font-mono-num text-[10px] text-zinc-400">
                  {lastGatewayMeta}
                </p>
              )}
            </div>
          </div>
        )}
      </form>

      {/* 2. Limb Movement & Live Camera Rep Tracker */}
      <div className="flex flex-col gap-2.5 border-t border-zinc-800/80 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-300">Камера: техника и трекер повторов</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleCamera}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-black px-3 text-xs text-white hover:bg-zinc-900"
            >
              <Video className="h-3.5 w-3.5 text-pink-400" />
              <span>{isCameraOpen ? 'Закрыть' : 'Камера'}</span>
            </button>
            <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-black px-3 text-xs text-white hover:bg-zinc-900">
              <Upload className="h-3.5 w-3.5 text-zinc-300" />
              <span>Фото кадра</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {isCameraOpen && (
          <div className="flex flex-col gap-2 rounded-lg border border-zinc-800 bg-black p-2.5">
            <video
              ref={videoRef}
              muted
              playsInline
              className="h-44 w-full rounded object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 font-mono-num">
                <Activity className="h-3.5 w-3.5 text-pink-400" />
                <span>
                  Повторы: <strong className="text-white">{liveReps}</strong>
                </span>
                <span className="text-zinc-500">·</span>
                <span>
                  Пауза: <strong className="text-pink-300">{liveHoldSec}с</strong>
                </span>
                <span className="text-zinc-400">· {liveTempoLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onExecuteCommand({
                      action: 'UPDATE_SET',
                      reps: Math.max(1, liveReps),
                      endPauseSec: Math.min(3, Math.round(liveHoldSec)),
                      summaryRu: `Записано с камеры: ${Math.max(1, liveReps)} повторов`,
                    });
                    setLastSummary(`Камера → записано ${Math.max(1, liveReps)} повторов`);
                  }}
                  className="h-8 rounded bg-white px-2.5 text-[11px] font-semibold text-black hover:bg-zinc-200"
                >
                  В подход
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveReps(0);
                    setLiveHoldSec(0);
                  }}
                  className="h-8 rounded border border-zinc-700 px-2 text-[11px] text-zinc-300"
                >
                  Сброс
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={captureAndAnalyze}
              disabled={isAnalyzingFrame}
              className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-pink-600 text-xs font-semibold text-white hover:bg-pink-500"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{isAnalyzingFrame ? 'Анализ кадра...' : 'Снять кадр и оценить технику'}</span>
            </button>
          </div>
        )}

        {visionError && (
          <p className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs text-rose-200">
            {visionError}
          </p>
        )}

        {movementResult && (
          <div className="flex flex-col gap-2 rounded-lg border border-pink-500/35 bg-pink-950/20 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-white">{movementResult.detectedExercise}</span>
              <button
                type="button"
                onClick={() =>
                  onApplyMovementForm(movementResult.laterality, movementResult.amplitude)
                }
                className="rounded bg-pink-600 px-2.5 py-1 font-medium text-white hover:bg-pink-500"
              >
                Применить к подходу
              </button>
            </div>
            <p className="text-zinc-200">
              Латеральность: <strong>{LATERALITY_LABELS[movementResult.laterality]?.full}</strong> · Амплитуда:{' '}
              <strong>{AMPLITUDE_LABELS[movementResult.amplitude]?.full}</strong>
            </p>
            <p className="text-zinc-400">{movementResult.limbNotesRu}</p>
            {movementResult.cuesRu.length > 0 && (
              <ul className="list-inside list-disc text-zinc-200">
                {movementResult.cuesRu.map((cue, idx) => (
                  <li key={idx}>{cue}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
