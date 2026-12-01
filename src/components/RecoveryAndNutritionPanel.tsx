import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Droplets,
  Flame,
  Moon,
  Plus,
  Snowflake,
  Sparkles,
  Trash2,
  Upload,
  Utensils,
  Waves,
} from 'lucide-react';
import {
  computeExtraActivityImpact,
  EXTRA_CATEGORY_LABELS,
  POOL_MODE_LABELS,
  SAUNA_STYLE_LABELS,
} from '../domain/recovery';
import type {
  AdaptiveNutritionTargets,
  AthleteAdaptationProfile,
  CnsOverloadReport,
  ExtraActivityCategory,
  ExtraActivityLog,
  MealLog,
  PoolMode,
  SaunaStyle,
  SleepLog,
  SleepType,
  SpaTemplate,
} from '../domain/types';
import { resolveApiUrl } from '../utils/nativeBridge';

interface RecoveryAndNutritionPanelProps {
  activities: ExtraActivityLog[];
  sleepLogs: SleepLog[];
  meals: MealLog[];
  adaptationProfile: AthleteAdaptationProfile;
  cnsReport: CnsOverloadReport;
  spaTemplates: SpaTemplate[];
  adaptiveNutrition: AdaptiveNutritionTargets;
  bodyweightKg: number;
  gatewayProfileId: string;
  autoFailover: boolean;
  onChangeBodyweightKg: (kg: number) => void;
  onApplySpaTemplate: (tpl: SpaTemplate) => void;
  onSaveCurrentAsTemplate: (title: string) => void;
  onRemoveSpaTemplate: (id: string) => void;
  onAddActivity: (activity: ExtraActivityLog) => void;
  onRemoveActivity: (id: string) => void;
  onAddSleep: (sleep: SleepLog) => void;
  onRemoveSleep: (id: string) => void;
  onUpdateProfile: (patch: Partial<AthleteAdaptationProfile>) => void;
  onAddMeal: (meal: MealLog) => void;
  onRemoveMeal: (id: string) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать фото.'));
    reader.readAsDataURL(file);
  });
}

function compressDataUrl(
  sourceDataUrl: string,
  maxSidePx: number,
  quality: number,
): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSidePx / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || maxSidePx) * scale));
      const h = Math.max(1, Math.round((img.height || maxSidePx) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: sourceDataUrl, mimeType: 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', quality),
        mimeType: 'image/jpeg',
      });
    };
    img.onerror = () => resolve({ dataUrl: sourceDataUrl, mimeType: 'image/jpeg' });
    img.src = sourceDataUrl;
  });
}

export function RecoveryAndNutritionPanel({
  activities,
  sleepLogs,
  meals,
  adaptationProfile,
  cnsReport,
  spaTemplates,
  adaptiveNutrition,
  bodyweightKg,
  gatewayProfileId,
  autoFailover,
  onChangeBodyweightKg,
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
}: RecoveryAndNutritionPanelProps) {
  // --- Activity Builder State ---
  const [category, setCategory] = useState<ExtraActivityCategory>('SPA_SAUNA');
  const [title, setTitle] = useState('Баня с маханием веером');
  const [durationMin, setDurationMin] = useState(30);
  const [effortRpe, setEffortRpe] = useState(7);

  // Sauna fields
  const [temperatureC, setTemperatureC] = useState(90);
  const [saunaRounds, setSaunaRounds] = useState(3);
  const [saunaStyle, setSaunaStyle] = useState<SaunaStyle>('FAN_WAVING');
  const [fanWavingMin, setFanWavingMin] = useState(12);

  // Pool fields
  const [poolMode, setPoolMode] = useState<PoolMode>('UNDERWATER_EXHALE');
  const [underwaterMeters, setUnderwaterMeters] = useState(120);
  const [breathHoldSecAvg, setBreathHoldSecAvg] = useState(35);

  // Cold plunge fields
  const [coldTempC, setColdTempC] = useState(6);
  const [coldPlungeSec, setColdPlungeSec] = useState(90);
  const [contrastCycles, setContrastCycles] = useState(3);

  // Custom restorative & SPA template title
  const [isRestorative, setIsRestorative] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');

  // --- Sleep Builder State ---
  const [sleepType, setSleepType] = useState<SleepType>('NAP_POST_WORKOUT');
  const [sleepHours, setSleepHours] = useState(0);
  const [sleepMinutes, setSleepMinutes] = useState(40);
  const [sleepQuality, setSleepQuality] = useState(8);
  const [postWorkoutDelayMin, setPostWorkoutDelayMin] = useState(45);

  // --- Meal Photo Vision State ---
  const [mealNote, setMealNote] = useState('');
  const [isAnalyzingMeal, setIsAnalyzingMeal] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const mealVideoRef = useRef<HTMLVideoElement | null>(null);
  const mealStreamRef = useRef<MediaStream | null>(null);
  const [isMealCameraOpen, setIsMealCameraOpen] = useState(false);

  useEffect(() => {
    return () => {
      mealStreamRef.current?.getTracks().forEach((t) => t.stop());
      mealStreamRef.current = null;
    };
  }, []);

  // Manual quick meal fallback
  const [manualTitle, setManualTitle] = useState('');
  const [manualKcal, setManualKcal] = useState(520);
  const [manualProtein, setManualProtein] = useState(42);
  const [manualFat, setManualFat] = useState(16);
  const [manualCarbs, setManualCarbs] = useState(48);

  const applyActivityPreset = (preset: {
    category: ExtraActivityCategory;
    title: string;
    durationMin: number;
    effortRpe: number;
    saunaStyle?: SaunaStyle;
    fanWavingMin?: number;
    poolMode?: PoolMode;
    underwaterMeters?: number;
    breathHoldSecAvg?: number;
    isRestorative?: boolean;
  }) => {
    setCategory(preset.category);
    setTitle(preset.title);
    setDurationMin(preset.durationMin);
    setEffortRpe(preset.effortRpe);
    if (preset.saunaStyle) setSaunaStyle(preset.saunaStyle);
    if (preset.fanWavingMin !== undefined) setFanWavingMin(preset.fanWavingMin);
    if (preset.poolMode) setPoolMode(preset.poolMode);
    if (preset.underwaterMeters !== undefined) setUnderwaterMeters(preset.underwaterMeters);
    if (preset.breathHoldSecAvg !== undefined) setBreathHoldSecAvg(preset.breathHoldSecAvg);
    setIsRestorative(Boolean(preset.isRestorative));
  };

  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const newAct: ExtraActivityLog = {
      id: `act-${Date.now()}`,
      category,
      title: title.trim() || EXTRA_CATEGORY_LABELS[category],
      durationMin: Math.max(1, durationMin),
      effortRpe: Math.min(10, Math.max(1, effortRpe)),
      temperatureC: category === 'SPA_SAUNA' ? temperatureC : null,
      saunaRounds: category === 'SPA_SAUNA' ? saunaRounds : null,
      saunaStyle: category === 'SPA_SAUNA' ? saunaStyle : null,
      fanWavingMin: category === 'SPA_SAUNA' ? fanWavingMin : null,
      poolMode: category === 'POOL' ? poolMode : null,
      underwaterMeters: category === 'POOL' ? underwaterMeters : null,
      breathHoldSecAvg: category === 'POOL' ? breathHoldSecAvg : null,
      coldTempC: category === 'COLD_PLUNGE' ? coldTempC : null,
      coldPlungeSec: category === 'COLD_PLUNGE' ? coldPlungeSec : null,
      contrastCycles: category === 'COLD_PLUNGE' ? contrastCycles : null,
      isRestorative: category === 'STRETCHING' ? true : isRestorative,
      loggedAt: Date.now(),
    };
    onAddActivity(newAct);
  };

  const handleCreateSleep = (e: React.FormEvent) => {
    e.preventDefault();
    const totalMin = Math.max(10, sleepHours * 60 + sleepMinutes);
    onAddSleep({
      id: `sleep-${Date.now()}`,
      type: sleepType,
      durationMin: totalMin,
      qualityRating: sleepQuality,
      postWorkoutDelayMin: sleepType === 'NAP_POST_WORKOUT' ? postWorkoutDelayMin : null,
      loggedAt: Date.now(),
    });
  };

  const analyzeMealPhoto = async (rawUrl: string) => {
    setIsAnalyzingMeal(true);
    setMealError(null);
    try {
      const [aiImage, thumbImage] = await Promise.all([
        compressDataUrl(rawUrl, 800, 0.82),
        compressDataUrl(rawUrl, 180, 0.65),
      ]);
      const b64 = aiImage.dataUrl.includes(',') ? aiImage.dataUrl.split(',')[1] : aiImage.dataUrl;
      const res = await fetch(resolveApiUrl('/api/ai/analyze-meal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: b64,
          mimeType: aiImage.mimeType,
          noteRu: mealNote.trim() || undefined,
          gatewayProfileId,
          autoFailover,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось разметить блюдо по фото.');
      }
      const parsed = data.meal;
      onAddMeal({
        id: `meal-${Date.now()}`,
        titleRu: parsed.mealTitleRu || 'Приём пищи по фото',
        items: Array.isArray(parsed.items) ? parsed.items : [],
        totalCaloriesKcal: Math.round(Number(parsed.totalCaloriesKcal) || 0),
        totalProteinG: Math.round((Number(parsed.totalProteinG) || 0) * 10) / 10,
        totalFatG: Math.round((Number(parsed.totalFatG) || 0) * 10) / 10,
        totalCarbsG: Math.round((Number(parsed.totalCarbsG) || 0) * 10) / 10,
        confidenceNoteRu: parsed.confidenceNoteRu || null,
        photoDataUrl: thumbImage.dataUrl,
        loggedAt: Date.now(),
      });
      setMealNote('');
    } catch (err) {
      setMealError(err instanceof Error ? err.message : 'Сбой подключения к прокси AI.');
    } finally {
      setIsAnalyzingMeal(false);
    }
  };

  const handleMealFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await analyzeMealPhoto(dataUrl);
    e.target.value = '';
  };

  const toggleMealCamera = async () => {
    if (isMealCameraOpen) {
      mealStreamRef.current?.getTracks().forEach((t) => t.stop());
      mealStreamRef.current = null;
      setIsMealCameraOpen(false);
      return;
    }
    setMealError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      mealStreamRef.current = stream;
      setIsMealCameraOpen(true);
      window.setTimeout(() => {
        if (mealVideoRef.current) {
          mealVideoRef.current.srcObject = stream;
          mealVideoRef.current.play().catch(() => {});
        }
      }, 40);
    } catch {
      setMealError('Камера недоступна. Загрузите фото тарелки через кнопку «Выбрать фото».');
    }
  };

  const captureMealFrame = async () => {
    const video = mealVideoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    await analyzeMealPhoto(dataUrl);
  };

  const handleAddManualMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    onAddMeal({
      id: `meal-manual-${Date.now()}`,
      titleRu: manualTitle.trim(),
      items: [],
      totalCaloriesKcal: Math.max(0, manualKcal),
      totalProteinG: Math.max(0, manualProtein),
      totalFatG: Math.max(0, manualFat),
      totalCarbsG: Math.max(0, manualCarbs),
      confidenceNoteRu: 'Добавлено вручную',
      loggedAt: Date.now(),
    });
    setManualTitle('');
  };

  const nutritionTotals = meals.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.totalCaloriesKcal,
      protein: Math.round((acc.protein + m.totalProteinG) * 10) / 10,
      fat: Math.round((acc.fat + m.totalFatG) * 10) / 10,
      carbs: Math.round((acc.carbs + m.totalCarbsG) * 10) / 10,
    }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 },
  );

  const kcalPct = Math.min(100, Math.round((nutritionTotals.kcal / Math.max(1, adaptiveNutrition.kcal)) * 100));

  return (
    <div className="flex flex-col gap-6">
      {/* Top summary bar tying Extra Activities + Sleep + CNS Overload together */}
      <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-medium text-pink-400">Восстановление, СПА и питание</p>
          <h1 className="mt-1 text-lg sm:text-xl font-semibold text-white">
            Внетренировочная нагрузка, сон и питание
          </h1>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-black/70 p-2.5 text-center font-mono-num text-xs sm:flex sm:items-center sm:gap-4 sm:border-0 sm:bg-transparent sm:p-0 sm:text-sm">
          <div>
            <span className="block text-[11px] text-zinc-400 sm:inline">ЦНС </span>
            <strong className="text-white">{cnsReport.cnsOverloadPct}%</strong>
          </div>
          <div>
            <span className="block text-[11px] text-zinc-400 sm:inline">Готовность </span>
            <strong className="text-pink-400">{cnsReport.readinessScore}/100</strong>
          </div>
          <div>
            <span className="block text-[11px] text-zinc-400 sm:inline">Питание </span>
            <strong className="text-white">{nutritionTotals.kcal} ккал</strong>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): SPA Templates + Extra Activity + Sleep & Adaptation */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <section
            aria-label="СПА, бассейн, растяжка и кастомные активности"
            className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                СПА, бассейн, растяжка и кастомные упражнения
              </h2>
            </div>

            {/* 1-tap SPA Cycles / Templates */}
            <div className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-black/60 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-pink-400">Готовые СПА-циклы (1 тап)</span>
                {activities.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newTemplateTitle}
                      onChange={(e) => setNewTemplateTitle(e.target.value)}
                      placeholder="Название цикла..."
                      className="h-8 w-36 rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveCurrentAsTemplate(newTemplateTitle.trim() || 'Мой СПА-цикл');
                        setNewTemplateTitle('');
                      }}
                      className="flex h-8 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-white hover:border-pink-500/45"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-pink-400" />
                      <span>Сохранить</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {spaTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onApplySpaTemplate(tpl)}
                      className="min-w-0 flex-1 text-left hover:text-pink-300"
                    >
                      <p className="truncate font-semibold text-white">{tpl.title}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {tpl.items.length} практик · добавить в день
                      </p>
                    </button>
                    {!tpl.id.startsWith('spa-tpl-') && (
                      <button
                        type="button"
                        onClick={() => onRemoveSpaTemplate(tpl.id)}
                        aria-label={`Удалить шаблон ${tpl.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'SPA_SAUNA',
                    title: 'Баня + махание веером',
                    durationMin: 35,
                    effortRpe: 8,
                    saunaStyle: 'FAN_WAVING',
                    fanWavingMin: 15,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Flame className="h-3.5 w-3.5 text-pink-400" />
                <span>Баня + веер</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'POOL',
                    title: 'Под водой на вдохе',
                    durationMin: 20,
                    effortRpe: 7,
                    poolMode: 'UNDERWATER_INHALE',
                    underwaterMeters: 150,
                    breathHoldSecAvg: 42,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Waves className="h-3.5 w-3.5 text-pink-300" />
                <span>Под водой (вдох)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'POOL',
                    title: 'Под водой на выдохе',
                    durationMin: 18,
                    effortRpe: 9,
                    poolMode: 'UNDERWATER_EXHALE',
                    underwaterMeters: 100,
                    breathHoldSecAvg: 28,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Droplets className="h-3.5 w-3.5 text-pink-400" />
                <span>Под водой (выдох)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'POOL',
                    title: 'Ползание по дну бассейна',
                    durationMin: 15,
                    effortRpe: 9,
                    poolMode: 'BOTTOM_CRAWL',
                    underwaterMeters: 90,
                    breathHoldSecAvg: 32,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Waves className="h-3.5 w-3.5 text-white" />
                <span>Ползание по дну</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'COLD_PLUNGE',
                    title: 'Купель и контраст',
                    durationMin: 10,
                    effortRpe: 6,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Snowflake className="h-3.5 w-3.5 text-zinc-200" />
                <span>Купель</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  applyActivityPreset({
                    category: 'STRETCHING',
                    title: 'Глубокая растяжка и декомпрессия',
                    durationMin: 25,
                    effortRpe: 4,
                    isRestorative: true,
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-xs text-white hover:border-pink-500/45"
              >
                <Sparkles className="h-3.5 w-3.5 text-pink-400" />
                <span>Растяжка</span>
              </button>
            </div>

            <form
              onSubmit={handleCreateActivity}
              className="grid gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 sm:grid-cols-2"
            >
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Категория</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExtraActivityCategory)}
                  className="h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                >
                  {(Object.keys(EXTRA_CATEGORY_LABELS) as ExtraActivityCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {EXTRA_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Название активности</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Длительность (мин)</span>
                <input
                  type="number"
                  min={1}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Тяжесть RPE (1–10)</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={effortRpe}
                  onChange={(e) =>
                    setEffortRpe(Math.min(10, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              {category === 'SPA_SAUNA' && (
                <>
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Формат парения</span>
                    <select
                      value={saunaStyle}
                      onChange={(e) => setSaunaStyle(e.target.value as SaunaStyle)}
                      className="h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                    >
                      {(Object.keys(SAUNA_STYLE_LABELS) as SaunaStyle[]).map((s) => (
                        <option key={s} value={s}>
                          {SAUNA_STYLE_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>°C</span>
                      <input
                        type="number"
                        value={temperatureC}
                        onChange={(e) => setTemperatureC(Number(e.target.value) || 80)}
                        className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Заходов</span>
                      <input
                        type="number"
                        min={1}
                        value={saunaRounds}
                        onChange={(e) => setSaunaRounds(Math.max(1, Number(e.target.value) || 1))}
                        className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Веер (мин)</span>
                      <input
                        type="number"
                        min={0}
                        value={fanWavingMin}
                        onChange={(e) => setFanWavingMin(Math.max(0, Number(e.target.value) || 0))}
                        className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                      />
                    </label>
                  </div>
                </>
              )}

              {category === 'POOL' && (
                <>
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Режим в воде</span>
                    <select
                      value={poolMode}
                      onChange={(e) => setPoolMode(e.target.value as PoolMode)}
                      className="h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                    >
                      {(Object.keys(POOL_MODE_LABELS) as PoolMode[]).map((p) => (
                        <option key={p} value={p}>
                          {POOL_MODE_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Под водой (м)</span>
                      <input
                        type="number"
                        min={0}
                        value={underwaterMeters}
                        onChange={(e) =>
                          setUnderwaterMeters(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-zinc-400">
                      <span>Задержка ср. (с)</span>
                      <input
                        type="number"
                        min={0}
                        value={breathHoldSecAvg}
                        onChange={(e) =>
                          setBreathHoldSecAvg(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                      />
                    </label>
                  </div>
                </>
              )}

              {category === 'COLD_PLUNGE' && (
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Вода (°C)</span>
                    <input
                      type="number"
                      value={coldTempC}
                      onChange={(e) => setColdTempC(Number(e.target.value) || 6)}
                      className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Погружение (сек)</span>
                    <input
                      type="number"
                      min={10}
                      value={coldPlungeSec}
                      onChange={(e) => setColdPlungeSec(Math.max(10, Number(e.target.value) || 10))}
                      className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-zinc-400">
                    <span>Циклов</span>
                    <input
                      type="number"
                      min={1}
                      value={contrastCycles}
                      onChange={(e) => setContrastCycles(Math.max(1, Number(e.target.value) || 1))}
                      className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-2 text-sm text-white"
                    />
                  </label>
                </div>
              )}

              {category === 'CUSTOM' && (
                <label className="flex items-center gap-2 text-xs text-zinc-300 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={isRestorative}
                    onChange={(e) => setIsRestorative(e.target.checked)}
                    className="h-4 w-4 accent-pink-500"
                  />
                  <span>Восстановительная практика (снижает напряжение ЦНС)</span>
                </label>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="flex h-10 items-center gap-1.5 rounded-lg bg-pink-600 px-4 text-xs font-semibold text-white hover:bg-pink-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Записать активность</span>
                </button>
              </div>
            </form>

            {/* Logged activities list */}
            <div className="flex flex-col gap-2">
              {activities.map((act) => {
                const impact = computeExtraActivityImpact(act, adaptationProfile);
                return (
                  <div
                    key={act.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-white">{act.title}</p>
                      <p className="mt-0.5 font-mono-num text-zinc-400">
                        {act.durationMin} мин · RPE {act.effortRpe} · Стресс ЦНС +{impact.cnsStressAu} AU
                        {impact.hypoxicLoadAu > 0 ? ` · Гипоксия ${impact.hypoxicLoadAu} AU` : ''}
                        {impact.recoveryCreditAu > 0
                          ? ` · Восстановление +${impact.recoveryCreditAu} AU`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveActivity(act.id)}
                      aria-label={`Удалить активность ${act.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Sleep Tracking & CNS Adaptation Sliders */}
          <section
            aria-label="Учёт сна и адаптация ЦНС"
            className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5"
          >
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 shrink-0 text-pink-400" />
              <h2 className="text-base font-semibold text-white">
                Ночной и дневной сон · Адаптация ЦНС
              </h2>
            </div>

            <form onSubmit={handleCreateSleep} className="grid gap-3 rounded-xl border border-zinc-800/80 bg-black/60 p-4 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs text-zinc-400 sm:col-span-2">
                <span>Тип сна</span>
                <select
                  value={sleepType}
                  onChange={(e) => {
                    const next = e.target.value as SleepType;
                    setSleepType(next);
                    if (next === 'NIGHT') {
                      setSleepHours(7);
                      setSleepMinutes(30);
                    } else {
                      setSleepHours(0);
                      setSleepMinutes(40);
                    }
                  }}
                  className="h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                >
                  <option value="NAP_POST_WORKOUT">Дневной сон после тренировки</option>
                  <option value="NIGHT">Постоянный (ночной сон)</option>
                  <option value="NAP_DAYTIME">Обычный дневной сон</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Часов</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                <span>Минут</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={sleepMinutes}
                  onChange={(e) => setSleepMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-400 sm:col-span-2">
                <span>Качество сна (1–10)</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={sleepQuality}
                  onChange={(e) =>
                    setSleepQuality(Math.min(10, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                />
              </label>

              {sleepType === 'NAP_POST_WORKOUT' && (
                <label className="flex flex-col gap-1 text-xs text-zinc-400 sm:col-span-2">
                  <span>Через сколько мин после тренировки</span>
                  <input
                    type="number"
                    min={5}
                    value={postWorkoutDelayMin}
                    onChange={(e) =>
                      setPostWorkoutDelayMin(Math.max(5, Number(e.target.value) || 30))
                    }
                    className="font-mono-num h-10 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-white"
                  />
                </label>
              )}

              <div className="sm:col-span-4">
                <button
                  type="submit"
                  className="flex h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200"
                >
                  <Plus className="h-4 w-4" />
                  <span>Добавить сон</span>
                </button>
              </div>
            </form>

            {/* Sleep list */}
            <div className="flex flex-col gap-2">
              {sleepLogs.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-800 bg-black/60 px-3.5 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-white">
                      {s.type === 'NIGHT'
                        ? 'Ночной сон'
                        : s.type === 'NAP_POST_WORKOUT'
                          ? 'Сон после тренировки'
                          : 'Дневной сон'}
                    </span>
                    <span className="font-mono-num ml-2 text-zinc-400">
                      {Math.floor(s.durationMin / 60)}ч {s.durationMin % 60}м · качество {s.qualityRating}/10
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSleep(s.id)}
                    aria-label="Удалить запись сна"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adaptation sliders */}
            <div className="grid gap-3 border-t border-zinc-800/80 pt-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs text-zinc-300">
                <span>
                  Адаптация ЦНС:{' '}
                  <strong className="font-mono-num text-pink-400">
                    {adaptationProfile.cnsAdaptationLevel}/10
                  </strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={adaptationProfile.cnsAdaptationLevel}
                  onChange={(e) =>
                    onUpdateProfile({ cnsAdaptationLevel: Number(e.target.value) })
                  }
                  className="accent-pink-500"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-300">
                <span>
                  Термо-адаптация (баня/купель):{' '}
                  <strong className="font-mono-num text-white">
                    {adaptationProfile.thermalAdaptationLevel}/10
                  </strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={adaptationProfile.thermalAdaptationLevel}
                  onChange={(e) =>
                    onUpdateProfile({ thermalAdaptationLevel: Number(e.target.value) })
                  }
                  className="accent-pink-500"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-zinc-300">
                <span>
                  Гипоксическая адаптация (вода):{' '}
                  <strong className="font-mono-num text-pink-300">
                    {adaptationProfile.hypoxiaToleranceLevel}/10
                  </strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={adaptationProfile.hypoxiaToleranceLevel}
                  onChange={(e) =>
                    onUpdateProfile({ hypoxiaToleranceLevel: Number(e.target.value) })
                  }
                  className="accent-pink-500"
                />
              </label>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Adaptive Nutrition Targets & Meal by Photo via Server-Side Proxy */}
        <section
          aria-label="Учёт питания по фото и калории"
          className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-5 lg:col-span-5"
        >
          <div className="border-b border-zinc-800/80 pb-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-pink-400">
                <Utensils className="h-3.5 w-3.5" />
                <span>Питание по фото · Прокси /api/ai/analyze-meal</span>
              </p>
            </div>
            <h2 className="mt-1 text-base font-semibold text-white">
              AI-разметка калорий и БЖУ по фотографии блюда
            </h2>
          </div>

          {/* Adaptive Daily Targets tied to Bodyweight + Gym + SPA + Hypoxia */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-black/80 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-zinc-200">Адаптивная норма дня</span>
              <label className="flex items-center gap-1.5 font-mono-num text-zinc-400">
                <span>Вес тела:</span>
                <input
                  type="number"
                  min={40}
                  max={180}
                  value={bodyweightKg}
                  onChange={(e) => onChangeBodyweightKg(Math.max(40, Number(e.target.value) || 80))}
                  className="h-7 w-14 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-center text-white"
                />
                <span>кг</span>
              </label>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center font-mono-num">
              <div>
                <p className="text-[11px] text-zinc-400">Ккал</p>
                <p className="text-sm font-bold text-white" data-testid="total-kcal">
                  {nutritionTotals.kcal}
                </p>
                <p className="text-[10px] text-zinc-500">/ {adaptiveNutrition.kcal}</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Белки</p>
                <p className="text-sm font-bold text-pink-400">{nutritionTotals.protein}г</p>
                <p className="text-[10px] text-zinc-500">/ {adaptiveNutrition.proteinG}г</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Жиры</p>
                <p className="text-sm font-bold text-white">{nutritionTotals.fat}г</p>
                <p className="text-[10px] text-zinc-500">/ {adaptiveNutrition.fatG}г</p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Углев.</p>
                <p className="text-sm font-bold text-pink-300">{nutritionTotals.carbs}г</p>
                <p className="text-[10px] text-zinc-500">/ {adaptiveNutrition.carbsG}г</p>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
              <div
                className="h-full bg-pink-500 transition-[width] duration-300"
                style={{ width: `${kcalPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span>
                Вода: <strong className="font-mono-num text-white">{adaptiveNutrition.waterMl} мл</strong>
              </span>
              <span className="text-pink-300">{adaptiveNutrition.electrolyteNoteRu}</span>
            </div>
            <p className="text-[11px] text-zinc-500">{adaptiveNutrition.reasonRu}</p>
          </div>

          {/* Photo upload + camera trigger */}
          <div className="flex flex-col gap-2.5">
            <input
              type="text"
              value={mealNote}
              onChange={(e) => setMealNote(e.target.value)}
              placeholder="Уточнение: напр. 200 г риса, масло"
              className="h-10 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-white placeholder:text-zinc-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-pink-600 text-xs font-semibold text-white hover:bg-pink-500">
                <Upload className="h-4 w-4" />
                <span>{isAnalyzingMeal ? 'Разметка...' : 'Выбрать фото еды'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={isAnalyzingMeal}
                  onChange={handleMealFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={toggleMealCamera}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-black text-xs font-medium text-white hover:bg-zinc-900"
              >
                <Camera className="h-4 w-4 text-pink-400" />
                <span>{isMealCameraOpen ? 'Закрыть камеру' : 'Снять на камеру'}</span>
              </button>
            </div>

            {isMealCameraOpen && (
              <div className="flex flex-col gap-2 rounded-lg border border-zinc-800 bg-black p-2">
                <video
                  ref={mealVideoRef}
                  muted
                  playsInline
                  className="h-40 w-full rounded object-cover"
                />
                <button
                  type="button"
                  onClick={captureMealFrame}
                  disabled={isAnalyzingMeal}
                  className="h-9 rounded-lg bg-pink-600 text-xs font-semibold text-white hover:bg-pink-500"
                >
                  {isAnalyzingMeal ? 'Распознаём блюдо...' : 'Распознать калории с фото'}
                </button>
              </div>
            )}

            {mealError && (
              <p className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs text-rose-200">
                {mealError}
              </p>
            )}
          </div>

          {/* Manual quick entry */}
          <form
            onSubmit={handleAddManualMeal}
            className="flex flex-col gap-2 border-t border-zinc-800/80 pt-3"
          >
            <span className="text-xs font-medium text-zinc-400">Или быстро внести вручную</span>
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Название приёма пищи"
              className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-white"
            />
            <div className="grid grid-cols-4 gap-1.5">
              <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                <span>Ккал</span>
                <input
                  type="number"
                  value={manualKcal}
                  onChange={(e) => setManualKcal(Number(e.target.value) || 0)}
                  className="font-mono-num h-8 rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-white"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                <span>Б (г)</span>
                <input
                  type="number"
                  value={manualProtein}
                  onChange={(e) => setManualProtein(Number(e.target.value) || 0)}
                  className="font-mono-num h-8 rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-white"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                <span>Ж (г)</span>
                <input
                  type="number"
                  value={manualFat}
                  onChange={(e) => setManualFat(Number(e.target.value) || 0)}
                  className="font-mono-num h-8 rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-white"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                <span>У (г)</span>
                <input
                  type="number"
                  value={manualCarbs}
                  onChange={(e) => setManualCarbs(Number(e.target.value) || 0)}
                  className="font-mono-num h-8 rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-white"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={!manualTitle.trim()}
              className="h-9 rounded-lg border border-zinc-700 bg-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-40"
            >
              Добавить приём пищи
            </button>
          </form>

          {/* Meal feed */}
          <div className="flex flex-col gap-2 border-t border-zinc-800/80 pt-3">
            {meals.map((meal) => (
              <div
                key={meal.id}
                className="flex flex-col gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {meal.photoDataUrl && (
                      <img
                        src={meal.photoDataUrl}
                        alt={meal.titleRu}
                        className="h-11 w-11 rounded-md object-cover"
                      />
                    )}
                    <div>
                      <p className="font-medium text-white">{meal.titleRu}</p>
                      <p className="font-mono-num text-zinc-400">
                        {meal.totalCaloriesKcal} ккал · Б {meal.totalProteinG}г · Ж{' '}
                        {meal.totalFatG}г · У {meal.totalCarbsG}г
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMeal(meal.id)}
                    aria-label={`Удалить ${meal.titleRu}`}
                    className="flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {meal.items.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-zinc-800/60 pt-2 text-[11px] text-zinc-400">
                    {meal.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between gap-2">
                        <span>
                          {item.nameRu} ({item.portionGrams}г)
                        </span>
                        <span className="font-mono-num text-zinc-300">
                          {item.caloriesKcal} ккал · Б{item.proteinG}/Ж{item.fatG}/У{item.carbsG}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
