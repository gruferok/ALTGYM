import { useState } from 'react';
import type { AnatomicalZoneId, AnatomicalZoneMetric } from '../domain/homeStats';

interface MuscleBodyMapProps {
  heatmap: Record<AnatomicalZoneId, AnatomicalZoneMetric>;
}

const STROKE_BASE = '#e4e4e7';
const FILL_IDLE = '#18181f';
const FILL_MODERATE = '#f9a8d4'; // soft light pink
const FILL_HIGH = '#ec4899'; // vibrant hot pink

function getZoneFill(level: 0 | 1 | 2): string {
  if (level === 2) return FILL_HIGH;
  if (level === 1) return FILL_MODERATE;
  return FILL_IDLE;
}

export function MuscleBodyMap({ heatmap }: MuscleBodyMapProps) {
  const [selectedZone, setSelectedZone] = useState<AnatomicalZoneId | null>(null);

  const z = (id: AnatomicalZoneId) => heatmap[id];
  const activeMetric = selectedZone ? heatmap[selectedZone] : null;

  const zoneProps = (id: AnatomicalZoneId) => {
    const metric = z(id);
    const isSelected = selectedZone === id;
    return {
      fill: getZoneFill(metric.level),
      stroke: isSelected ? '#ffffff' : STROKE_BASE,
      strokeWidth: isSelected ? 2 : 1.15,
      strokeLinejoin: 'round' as const,
      className: 'cursor-pointer transition-opacity hover:opacity-85 focus:outline-none',
      tabIndex: 0,
      role: 'button' as const,
      'aria-label': `${metric.labelRu}: ${metric.effectiveSets} эфф. подходов`,
      onClick: () => setSelectedZone((curr) => (curr === id ? null : id)),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setSelectedZone((curr) => (curr === id ? null : id));
        }
      },
    };
  };

  const loadedList = Object.values(heatmap)
    .filter((m) => m.level > 0)
    .sort((a, b) => b.effectiveSets - a.effectiveSets);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:gap-5 items-center justify-items-center">
        {/* FRONT ANATOMICAL VIEW */}
        <svg
          viewBox="0 0 210 420"
          className="h-64 sm:h-76 w-full max-w-[185px] select-none"
          role="img"
          aria-label="Анатомическая карта загруженных мышц — вид спереди"
        >
          {/* Head & Neck silhouette */}
          <path
            d="M105 14 C91 14 85 26 86 40 C87 52 93 60 105 60 C117 60 123 52 124 40 C125 26 119 14 105 14 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.3"
          />
          <path
            d="M93 58 L91 74 L119 74 L117 58 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />

          {/* Upper Traps (Front) */}
          <path d="M91 72 L66 84 L80 90 L96 78 Z" {...zoneProps('traps')} />
          <path d="M119 72 L144 84 L130 90 L114 78 Z" {...zoneProps('traps')} />

          {/* Front & Side Delts */}
          <path
            d="M65 85 C50 88 43 102 45 119 L58 118 C61 106 67 97 74 90 Z"
            {...zoneProps('side_delts')}
          />
          <path
            d="M145 85 C160 88 167 102 165 119 L152 118 C149 106 143 97 136 90 Z"
            {...zoneProps('side_delts')}
          />
          <path
            d="M74 90 C65 98 61 108 59 120 L71 117 C75 106 79 98 84 93 Z"
            {...zoneProps('front_delts')}
          />
          <path
            d="M136 90 C145 98 149 108 151 120 L139 117 C135 106 131 98 126 93 Z"
            {...zoneProps('front_delts')}
          />

          {/* Pectorals (Chest) */}
          <path
            d="M104 88 L82 91 C74 99 71 112 73 125 C82 132 95 131 104 127 Z"
            {...zoneProps('chest')}
          />
          <path
            d="M106 88 L128 91 C136 99 139 112 137 125 C128 132 115 131 106 127 Z"
            {...zoneProps('chest')}
          />

          {/* Biceps */}
          <path
            d="M47 121 C41 136 40 153 43 168 L58 169 C62 153 63 137 60 121 Z"
            {...zoneProps('biceps')}
          />
          <path
            d="M163 121 C169 136 170 153 167 168 L152 169 C148 153 147 137 150 121 Z"
            {...zoneProps('biceps')}
          />

          {/* Forearms & Hands (Front) */}
          <path
            d="M42 171 C34 188 27 207 24 225 L36 228 C44 211 52 192 57 172 Z"
            {...zoneProps('forearms')}
          />
          <path
            d="M168 171 C176 188 183 207 186 225 L174 228 C166 211 158 192 153 172 Z"
            {...zoneProps('forearms')}
          />
          <path
            d="M23 227 C17 236 16 248 22 254 C28 256 34 248 36 238 L36 229 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
          <path
            d="M187 227 C193 236 194 248 188 254 C182 256 176 248 174 238 L174 229 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />

          {/* Obliques (Side Core) */}
          <path
            d="M73 129 C71 148 72 168 75 186 L86 196 L87 134 Z"
            {...zoneProps('obliques')}
          />
          <path
            d="M137 129 C139 148 138 168 135 186 L124 196 L123 134 Z"
            {...zoneProps('obliques')}
          />

          {/* Rectus Abdominis (6-pack segments) */}
          <g {...zoneProps('abs')}>
            <path d="M89 131 L104 131 L104 148 L88 148 Z" />
            <path d="M106 131 L121 131 L122 148 L106 148 Z" />
            <path d="M88 150 L104 150 L104 167 L88 167 Z" />
            <path d="M106 150 L122 150 L122 167 L106 167 Z" />
            <path d="M88 169 L104 169 L104 187 L90 187 Z" />
            <path d="M106 169 L122 169 L120 187 L106 187 Z" />
            <path d="M90 189 L104 189 L104 209 L95 204 Z" />
            <path d="M106 189 L120 189 L115 204 L106 209 Z" />
          </g>

          {/* Pelvis / Hip contour */}
          <path
            d="M75 189 L89 205 L105 216 L121 205 L135 189 L140 212 L105 227 L70 212 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.15"
          />

          {/* Quadriceps (Sweep + Teardrop + Adductor line) */}
          <g {...zoneProps('quads')}>
            {/* Left Leg */}
            <path d="M69 214 C60 236 59 266 66 297 L78 299 C76 266 78 238 83 221 Z" />
            <path d="M84 221 C78 244 77 271 80 298 L93 297 C96 268 95 241 94 224 Z" />
            <path d="M95 226 L102 228 C100 256 98 278 93 296 L88 295 Z" />
            {/* Right Leg */}
            <path d="M141 214 C150 236 151 266 144 297 L132 299 C134 266 132 238 127 221 Z" />
            <path d="M126 221 C132 244 133 271 130 298 L117 297 C114 268 115 241 116 224 Z" />
            <path d="M115 226 L108 228 C110 256 112 278 117 296 L122 295 Z" />
          </g>

          {/* Knees */}
          <path
            d="M70 301 L91 300 L88 317 L73 317 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.15"
          />
          <path
            d="M119 300 L140 301 L137 317 L122 317 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.15"
          />

          {/* Lower Leg / Calves & Tibialis (Front) */}
          <g {...zoneProps('calves')}>
            <path d="M71 319 C64 338 66 360 74 378 L84 378 C84 356 83 336 81 319 Z" />
            <path d="M83 319 C88 336 90 356 86 378 L93 378 C98 355 97 334 91 319 Z" />
            <path d="M139 319 C146 338 144 360 136 378 L126 378 C126 356 127 336 129 319 Z" />
            <path d="M127 319 C122 336 120 356 124 378 L117 378 C112 355 113 334 119 319 Z" />
          </g>

          {/* Feet (Front) */}
          <path
            d="M75 380 L89 380 L92 401 C83 405 70 404 66 399 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
          <path
            d="M121 380 L135 380 L144 399 C140 404 127 405 118 401 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
        </svg>

        {/* BACK ANATOMICAL VIEW */}
        <svg
          viewBox="0 0 210 420"
          className="h-64 sm:h-76 w-full max-w-[185px] select-none"
          role="img"
          aria-label="Анатомическая карта загруженных мышц — вид со спины"
        >
          {/* Head & Neck silhouette (Back) */}
          <path
            d="M105 14 C91 14 85 26 86 40 C87 52 93 60 105 60 C117 60 123 52 124 40 C125 26 119 14 105 14 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.3"
          />
          <path
            d="M93 56 L91 71 L119 71 L117 56 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />

          {/* Traps Diamond (Upper + Mid Traps) */}
          <path
            d="M105 66 L87 73 L66 86 L86 98 L105 135 L124 98 L144 86 L123 73 Z"
            {...zoneProps('traps')}
          />

          {/* Rear Delts */}
          <path
            d="M66 86 C51 89 43 102 45 118 L63 116 C69 107 75 99 81 94 Z"
            {...zoneProps('rear_delts')}
          />
          <path
            d="M144 86 C159 89 167 102 165 118 L147 116 C141 107 135 99 129 94 Z"
            {...zoneProps('rear_delts')}
          />

          {/* Mid Back / Rhomboids & Infraspinatus */}
          <path
            d="M84 98 L65 115 L74 134 L104 137 Z"
            {...zoneProps('mid_back')}
          />
          <path
            d="M126 98 L145 115 L136 134 L106 137 Z"
            {...zoneProps('mid_back')}
          />

          {/* Latissimus Dorsi (Lats V-taper) */}
          <path
            d="M72 135 C72 152 77 169 86 181 L104 162 L104 137 Z"
            {...zoneProps('lats')}
          />
          <path
            d="M138 135 C138 152 133 169 124 181 L106 162 L106 137 Z"
            {...zoneProps('lats')}
          />

          {/* Lower Back / Erectors */}
          <path
            d="M87 180 L104 164 L104 198 L91 196 Z"
            {...zoneProps('lower_back')}
          />
          <path
            d="M123 180 L106 164 L106 198 L119 196 Z"
            {...zoneProps('lower_back')}
          />

          {/* Triceps */}
          <path
            d="M46 119 C40 135 40 153 44 168 L58 168 C62 153 63 135 61 118 Z"
            {...zoneProps('triceps')}
          />
          <path
            d="M164 119 C170 135 170 153 166 168 L152 168 C148 153 147 135 149 118 Z"
            {...zoneProps('triceps')}
          />

          {/* Forearms & Hands (Back) */}
          <path
            d="M42 170 C34 188 27 207 24 225 L36 228 C44 211 52 192 57 170 Z"
            {...zoneProps('forearms')}
          />
          <path
            d="M168 170 C176 188 183 207 186 225 L174 228 C166 211 158 192 153 170 Z"
            {...zoneProps('forearms')}
          />
          <path
            d="M23 227 C17 236 16 248 22 254 C28 256 34 248 36 238 L36 229 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
          <path
            d="M187 227 C193 236 194 248 188 254 C182 256 176 248 174 238 L174 229 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />

          {/* Glutes */}
          <path
            d="M85 194 C71 200 66 219 72 239 C81 245 96 243 104 234 L104 198 Z"
            {...zoneProps('glutes')}
          />
          <path
            d="M125 194 C139 200 144 219 138 239 C129 245 114 243 106 234 L106 198 Z"
            {...zoneProps('glutes')}
          />

          {/* Hamstrings */}
          <g {...zoneProps('hamstrings')}>
            <path d="M72 241 C65 262 66 286 72 308 L85 308 C83 284 85 262 89 243 Z" />
            <path d="M90 243 C86 264 85 286 87 308 L98 306 C101 282 102 259 102 238 Z" />
            <path d="M138 241 C145 262 144 286 138 308 L125 308 C127 284 125 262 121 243 Z" />
            <path d="M120 243 C124 264 125 286 123 308 L112 306 C109 282 108 259 108 238 Z" />
          </g>

          {/* Back Knees */}
          <path
            d="M73 309 L95 309 L93 322 L75 322 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.1"
          />
          <path
            d="M115 309 L137 309 L135 322 L117 322 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.1"
          />

          {/* Calves (Gastrocnemius medial + lateral) */}
          <g {...zoneProps('calves')}>
            <path d="M73 324 C65 340 68 358 76 373 L84 373 C84 355 83 338 82 324 Z" />
            <path d="M84 324 C92 338 95 356 89 373 L85 373 Z" />
            <path d="M137 324 C145 340 142 358 134 373 L126 373 C126 355 127 338 128 324 Z" />
            <path d="M126 324 C118 338 115 356 121 373 L125 373 Z" />
          </g>

          {/* Achilles & Feet (Back) */}
          <path
            d="M76 374 L88 374 L91 401 L71 401 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
          <path
            d="M122 374 L134 374 L139 401 L119 401 Z"
            fill="#121217"
            stroke={STROKE_BASE}
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Selected Zone Detail or Compact Legend */}
      {activeMetric ? (
        <div
          data-testid="selected-muscle-detail"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-500/40 bg-black/75 px-3.5 py-2.5 text-xs"
        >
          <div>
            <span className="font-semibold text-white">{activeMetric.labelRu}</span>
            <span className="ml-2 text-zinc-400">
              {activeMetric.level === 2
                ? 'Высокая нагрузка'
                : activeMetric.level === 1
                  ? 'Умеренная нагрузка'
                  : 'Отдых / не нагружена'}
            </span>
          </div>
          <div className="font-mono-num flex items-center gap-3 text-zinc-200">
            <span>
              <strong className="text-pink-400">{activeMetric.effectiveSets}</strong> эфф. подх.
            </span>
            <span>
              <strong className="text-white">{activeMetric.tonnageKg}</strong> кг
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-pink-500" />
              Основная
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-pink-300" />
              Умеренная
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-zinc-600 bg-zinc-900" />
              Свободна
            </span>
          </div>
          <span className="truncate text-zinc-500">
            {loadedList.length > 0
              ? `Активно зон: ${loadedList.length} (нажмите на мышцу)`
              : 'Нажмите на группу мышц для деталей'}
          </span>
        </div>
      )}
    </div>
  );
}
