import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ServerGatewayProfile {
  id: string;
  label: string;
  apiKey?: string;
  baseUrl?: string;
}

function loadServerGateways(): ServerGatewayProfile[] {
  const list: ServerGatewayProfile[] = [];
  const primaryKey = process.env.GEMINI_API_KEY?.trim();
  const primaryBase =
    process.env.AI_PROXY_BASE_URL?.trim() || process.env.GEMINI_BASE_URL?.trim();

  list.push({
    id: 'primary',
    label: primaryBase ? 'Основной серверный прокси' : 'Основной шлюз Gemini',
    apiKey: primaryKey && primaryKey !== 'MY_GEMINI_API_KEY' ? primaryKey : undefined,
    baseUrl: primaryBase || undefined,
  });

  const backupKey = process.env.GEMINI_API_KEY_BACKUP?.trim() || primaryKey;
  const backupBase = process.env.AI_PROXY_BACKUP_URL?.trim();
  if (backupBase || (process.env.GEMINI_API_KEY_BACKUP?.trim() && backupKey !== 'MY_GEMINI_API_KEY')) {
    list.push({
      id: 'backup',
      label: backupBase ? 'Резервный прокси-сервер' : 'Резервный ключ Gemini',
      apiKey: backupKey && backupKey !== 'MY_GEMINI_API_KEY' ? backupKey : undefined,
      baseUrl: backupBase || undefined,
    });
  }

  const rawJson = process.env.AI_PROXIES_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Array<{
        id?: string;
        label?: string;
        apiKeyEnv?: string;
        baseUrl?: string;
      }>;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item.id !== 'string' || typeof item.label !== 'string') continue;
          const resolvedKey =
            (typeof item.apiKeyEnv === 'string' && process.env[item.apiKeyEnv]?.trim()) ||
            primaryKey;
          list.push({
            id: item.id,
            label: item.label,
            apiKey: resolvedKey && resolvedKey !== 'MY_GEMINI_API_KEY' ? resolvedKey : undefined,
            baseUrl: typeof item.baseUrl === 'string' ? item.baseUrl.trim() || undefined : undefined,
          });
        }
      }
    } catch {
      // Ignore invalid optional JSON env
    }
  }

  return list;
}

function createClientForProfile(profile: ServerGatewayProfile): GoogleGenAI {
  if (!profile.apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  return new GoogleGenAI({
    apiKey: profile.apiKey,
    httpOptions: {
      ...(profile.baseUrl ? { baseUrl: profile.baseUrl } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithGatewayFallback<T>(
  preferredId: string | undefined,
  autoFailover: boolean,
  runner: (ai: GoogleGenAI, profile: ServerGatewayProfile) => Promise<T>,
): Promise<{ result: T; gatewayUsed: string; gatewayLabel: string; latencyMs: number; fallbackUsed: boolean }> {
  const gateways = loadServerGateways();
  const preferred = gateways.find((g) => g.id === preferredId) ?? gateways[0];
  const ordered = autoFailover
    ? [preferred, ...gateways.filter((g) => g.id !== preferred.id && Boolean(g.apiKey))]
    : [preferred];

  let lastError: unknown = null;
  for (let i = 0; i < ordered.length; i++) {
    const gw = ordered[i];
    const started = performance.now();
    try {
      const ai = createClientForProfile(gw);
      const result = await runner(ai, gw);
      return {
        result,
        gatewayUsed: gw.id,
        gatewayLabel: gw.label,
        latencyMs: Math.round(performance.now() - started),
        fallbackUsed: i > 0,
      };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function handleGeminiError(res: express.Response, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_NOT_CONFIGURED') {
    return res.status(503).json({
      error: 'GEMINI_API_KEY не настроен. Проверьте панель Settings > Secrets.',
    });
  }
  const status =
    (err as { status?: number })?.status ||
    (msg.includes('403') ? 403 : msg.includes('429') ? 429 : 500);
  return res.status(status).json({ error: msg });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set([
      'capacitor://localhost',
      'https://localhost',
      'http://localhost',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...(process.env.APP_URL ? [process.env.APP_URL.replace(/\/+$/, '')] : []),
      ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : []),
    ]);
    if (origin && (allowedOrigins.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // 0. Non-secret server gateway profiles & live ping latency check
  app.get('/api/ai/gateways', (_req, res) => {
    const gateways = loadServerGateways();
    return res.json({
      gateways: gateways.map((g) => ({
        id: g.id,
        label: g.label,
        hasKey: Boolean(g.apiKey),
        isCustomProxy: Boolean(g.baseUrl),
      })),
    });
  });

  app.post('/api/ai/gateways/test', async (req, res) => {
    const { gatewayProfileId } = req.body ?? {};
    const gateways = loadServerGateways();
    const targets =
      typeof gatewayProfileId === 'string' && gatewayProfileId !== 'all'
        ? gateways.filter((g) => g.id === gatewayProfileId)
        : gateways;

    const checks = await Promise.all(
      targets.map(async (gw) => {
        if (!gw.apiKey) {
          return {
            id: gw.id,
            label: gw.label,
            ok: false,
            latencyMs: null,
            error: 'Ключ не задан в Secrets',
          };
        }
        const started = performance.now();
        try {
          const ai = createClientForProfile(gw);
          await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: 'Ответь словом OK',
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          return {
            id: gw.id,
            label: gw.label,
            ok: true,
            latencyMs: Math.round(performance.now() - started),
            error: null,
          };
        } catch (err) {
          return {
            id: gw.id,
            label: gw.label,
            ok: false,
            latencyMs: Math.round(performance.now() - started),
            error: err instanceof Error ? err.message : 'Сбой проверки',
          };
        }
      }),
    );

    return res.json({ checks });
  });

  // 1. Voice / natural gym command parser (e.g. "Время 19", "Вес 85 на 8 отказ")
  app.post('/api/ai/parse-command', async (req, res) => {
    try {
      const {
        transcript,
        audioBase64,
        mimeType,
        activeExerciseName,
        currentWeightKg,
        gatewayProfileId,
        autoFailover = true,
      } = req.body ?? {};

      if (
        (typeof transcript !== 'string' || !transcript.trim()) &&
        (typeof audioBase64 !== 'string' || !audioBase64.trim())
      ) {
        return res.status(400).json({
          error: 'Передайте текстовую команду (transcript) или аудиозапись (audioBase64).',
        });
      }

      const execution = await runWithGatewayFallback(
        typeof gatewayProfileId === 'string' ? gatewayProfileId : undefined,
        Boolean(autoFailover),
        async (ai) => {
          let resolvedTranscript = typeof transcript === 'string' ? transcript.trim() : '';

          if (typeof audioBase64 === 'string' && audioBase64.trim()) {
            const audioMime =
              typeof mimeType === 'string' && mimeType.startsWith('audio/')
                ? mimeType
                : 'audio/webm';
            const transcribeRes = await ai.models.generateContent({
              model: 'gemini-3.5-transcribe',
              contents: {
                parts: [
                  { inlineData: { mimeType: audioMime, data: audioBase64 } },
                  {
                    text: 'Транскрибируй короткую голосовую команду атлета в тренажёрном зале на русском языке. Выведи только услышанный текст.',
                  },
                ],
              },
            });
            resolvedTranscript = (transcribeRes.text ?? '').trim() || resolvedTranscript;
          }

          if (!resolvedTranscript) {
            throw new Error('EMPTY_TRANSCRIPT');
          }

          const parseRes = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Контекст: активное упражнение "${activeExerciseName || 'Не выбрано'}", текущий вес ${currentWeightKg ?? 0} кг.
Команда атлета: "${resolvedTranscript}"

Разбери команду в структурированное действие для дневника тренировок:
- LOG_REST: если сказано про время отдыха ("время 19", "отдохнул 45", "отдых 30") -> seconds = число.
- ADJUST_TIMER: если просят добавить/уменьшить/поставить мини-паузу ("пауза 15", "добавь 30", "минус 15") -> deltaSec = число (+ или -).
- UPDATE_SET: если меняют вес, повторы, время работы, RPE, тег (W/F/N/D/X/RP/P/C), латеральность (BILATERAL, ALTERNATING, SINGLE_LEFT, SINGLE_RIGHT, UNILATERAL_SEQ), амплитуду (FULL, HALF, PARTIAL_BOTTOM, PARTIAL_TOP, MAX_STRETCH, LOCKOUT) или паузу в точке (0..3).
- CONFIRM_SET: если просят записать/подтвердить подход ("записать", "готово", "сделано").`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  action: {
                    type: Type.STRING,
                    enum: ['LOG_REST', 'ADJUST_TIMER', 'UPDATE_SET', 'CONFIRM_SET'],
                  },
                  seconds: { type: Type.INTEGER, nullable: true },
                  deltaSec: { type: Type.INTEGER, nullable: true },
                  weightKg: { type: Type.NUMBER, nullable: true },
                  reps: { type: Type.INTEGER, nullable: true },
                  repsLeft: { type: Type.INTEGER, nullable: true },
                  repsRight: { type: Type.INTEGER, nullable: true },
                  timeSec: { type: Type.INTEGER, nullable: true },
                  rpe: { type: Type.NUMBER, nullable: true },
                  tag: {
                    type: Type.STRING,
                    enum: ['W', 'F', 'N', 'D', 'X', 'RP', 'P', 'C'],
                    nullable: true,
                  },
                  executionTarget: {
                    type: Type.STRING,
                    enum: ['REPS', 'TIME'],
                    nullable: true,
                  },
                  laterality: {
                    type: Type.STRING,
                    enum: [
                      'BILATERAL',
                      'ALTERNATING',
                      'SINGLE_LEFT',
                      'SINGLE_RIGHT',
                      'UNILATERAL_SEQ',
                    ],
                    nullable: true,
                  },
                  amplitude: {
                    type: Type.STRING,
                    enum: [
                      'FULL',
                      'HALF',
                      'PARTIAL_BOTTOM',
                      'PARTIAL_TOP',
                      'MAX_STRETCH',
                      'LOCKOUT',
                    ],
                    nullable: true,
                  },
                  endPauseSec: { type: Type.INTEGER, nullable: true },
                  summaryRu: { type: Type.STRING },
                },
                required: ['action', 'summaryRu'],
              },
            },
          });

          return {
            transcript: resolvedTranscript,
            command: JSON.parse((parseRes.text ?? '{}').trim()),
          };
        },
      );

      return res.json({
        ...execution.result,
        gatewayUsed: execution.gatewayUsed,
        gatewayLabel: execution.gatewayLabel,
        latencyMs: execution.latencyMs,
        fallbackUsed: execution.fallbackUsed,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMPTY_TRANSCRIPT') {
        return res.status(422).json({ error: 'Не удалось распознать речь из аудиофрагмента.' });
      }
      return handleGeminiError(res, err);
    }
  });

  // 2. Multimodal limb movement & form recognition from webcam/photo frame
  app.post('/api/ai/analyze-movement', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType,
        exerciseName,
        gatewayProfileId,
        autoFailover = true,
      } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        return res.status(400).json({
          error: 'Передайте кадр (imageBase64) для анализа положения конечностей и техники.',
        });
      }

      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('image/')
          ? mimeType
          : 'image/jpeg';

      const execution = await runWithGatewayFallback(
        typeof gatewayProfileId === 'string' ? gatewayProfileId : undefined,
        Boolean(autoFailover),
        async (ai) => {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                { inlineData: { mimeType: safeMime, data: imageBase64 } },
                {
                  text: `Проанализируй кадр выполнения упражнения (${exerciseName || 'определи по фото'}).
Оцени:
1) Какое упражнение или движение выполняется.
2) Положение конечностей и латеральность (BILATERAL — обе стороны одновременно, ALTERNATING — поочерёдно, SINGLE_LEFT / SINGLE_RIGHT — одной рукой/ногой, UNILATERAL_SEQ).
3) Оцениваемая амплитуда (FULL, HALF, PARTIAL_BOTTOM, PARTIAL_TOP, MAX_STRETCH, LOCKOUT).
4) Симметрия, углы в суставах и 2-3 коротких практических совета по технике и безопасности на русском.`,
                },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  detectedExercise: { type: Type.STRING },
                  laterality: {
                    type: Type.STRING,
                    enum: [
                      'BILATERAL',
                      'ALTERNATING',
                      'SINGLE_LEFT',
                      'SINGLE_RIGHT',
                      'UNILATERAL_SEQ',
                    ],
                  },
                  amplitude: {
                    type: Type.STRING,
                    enum: [
                      'FULL',
                      'HALF',
                      'PARTIAL_BOTTOM',
                      'PARTIAL_TOP',
                      'MAX_STRETCH',
                      'LOCKOUT',
                    ],
                  },
                  limbNotesRu: { type: Type.STRING },
                  cuesRu: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  'detectedExercise',
                  'laterality',
                  'amplitude',
                  'limbNotesRu',
                  'cuesRu',
                ],
              },
            },
          });

          return JSON.parse((response.text ?? '{}').trim());
        },
      );

      return res.json({
        analysis: execution.result,
        gatewayUsed: execution.gatewayUsed,
        latencyMs: execution.latencyMs,
        fallbackUsed: execution.fallbackUsed,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // 3. Physiological quality & intensity review from AI coach
  app.post('/api/ai/coach-review', async (req, res) => {
    try {
      const { report, exerciseNames, cnsReport, gatewayProfileId, autoFailover = true } =
        req.body ?? {};
      if (!report || typeof report !== 'object') {
        return res.status(400).json({ error: 'Отсутствуют данные интенсивности (report).' });
      }

      const execution = await runWithGatewayFallback(
        typeof gatewayProfileId === 'string' ? gatewayProfileId : undefined,
        Boolean(autoFailover),
        async (ai) => {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Ты спортивный физиолог и силовой тренер ALTGYM. Оцени качество текущей тренировки (не по тоннажу, а по физиологической нагрузке, времени под нагрузкой TUT, статике, RPE, плотности отдыха и перегрузке ЦНС).
Упражнения: ${Array.isArray(exerciseNames) ? exerciseNames.join(', ') : 'не указаны'}
Метрики тренировки: ${JSON.stringify(report)}
${cnsReport ? `Состояние ЦНС (зал + СПА + сон): ${JSON.stringify(cnsReport)}` : ''}

Дай краткий структурированный разбор на русском (3-4 предложения):
1) Насколько адекватен стимул и нагрузка на ЦНС.
2) Как сработали статика / TUT / вариации амплитуды.
3) Конкретная рекомендация на следующий подход или следующую тренировку.`,
          });
          return (response.text ?? '').trim();
        },
      );

      return res.json({
        reviewText: execution.result,
        gatewayUsed: execution.gatewayUsed,
        latencyMs: execution.latencyMs,
        fallbackUsed: execution.fallbackUsed,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // 4. Meal photo recognition -> itemized calorie & macro breakdown via server proxy
  app.post('/api/ai/analyze-meal', async (req, res) => {
    try {
      const { imageBase64, mimeType, noteRu, gatewayProfileId, autoFailover = true } =
        req.body ?? {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        return res.status(400).json({
          error: 'Передайте фотографию блюда (imageBase64) для разметки калорий и БЖУ.',
        });
      }

      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('image/')
          ? mimeType
          : 'image/jpeg';

      const execution = await runWithGatewayFallback(
        typeof gatewayProfileId === 'string' ? gatewayProfileId : undefined,
        Boolean(autoFailover),
        async (ai) => {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                { inlineData: { mimeType: safeMime, data: imageBase64 } },
                {
                  text: `Распознай еду на фотографии и оцени её калорийность и БЖУ для атлета.
Уточнение пользователя: ${typeof noteRu === 'string' && noteRu.trim() ? noteRu.trim() : 'не указано'}.
Выдели отдельные компоненты блюда, примерный вес в граммах, калории (ккал), белки, жиры и углеводы.`,
                },
              ],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  mealTitleRu: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        nameRu: { type: Type.STRING },
                        portionGrams: { type: Type.INTEGER },
                        caloriesKcal: { type: Type.INTEGER },
                        proteinG: { type: Type.NUMBER },
                        fatG: { type: Type.NUMBER },
                        carbsG: { type: Type.NUMBER },
                      },
                      required: [
                        'nameRu',
                        'portionGrams',
                        'caloriesKcal',
                        'proteinG',
                        'fatG',
                        'carbsG',
                      ],
                    },
                  },
                  totalCaloriesKcal: { type: Type.INTEGER },
                  totalProteinG: { type: Type.NUMBER },
                  totalFatG: { type: Type.NUMBER },
                  totalCarbsG: { type: Type.NUMBER },
                  confidenceNoteRu: { type: Type.STRING },
                },
                required: [
                  'mealTitleRu',
                  'items',
                  'totalCaloriesKcal',
                  'totalProteinG',
                  'totalFatG',
                  'totalCarbsG',
                  'confidenceNoteRu',
                ],
              },
            },
          });

          return JSON.parse((response.text ?? '{}').trim());
        },
      );

      return res.json({
        meal: execution.result,
        gatewayUsed: execution.gatewayUsed,
        latencyMs: execution.latencyMs,
        fallbackUsed: execution.fallbackUsed,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ALTGYM server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ALTGYM server:', err);
  process.exit(1);
});
