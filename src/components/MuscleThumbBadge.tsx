interface MuscleThumbBadgeProps {
  muscleGroupId: string;
  size?: number;
}

/**
 * Компактная круглая анатомическая пиктограмма с подсветкой нужной группы мышц
 * (чёрно-бело-розовая палитра ALTGYM, аналогично экрану категорий GymUp).
 */
export function MuscleThumbBadge({
  muscleGroupId,
  size = 44,
}: MuscleThumbBadgeProps) {
  const root = muscleGroupId.split('.')[0];
  const isBackView =
    root === 'back' ||
    muscleGroupId === 'arms.triceps' ||
    muscleGroupId === 'shoulders.rear' ||
    muscleGroupId === 'legs.hamstrings' ||
    muscleGroupId === 'legs.glutes' ||
    muscleGroupId === 'legs.calves';

  const pink = '#ec4899';
  const dim = '#1c1c24';
  const stroke = '#e4e4e7';

  const fillFor = (match: boolean) => (match ? pink : dim);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 rounded-full border border-zinc-700/90 bg-[#0d0d11]"
      aria-hidden="true"
    >
      {/* Head + Neck */}
      <circle cx="32" cy="11" r="4.5" fill={dim} stroke={stroke} strokeWidth="1.2" />
      <path
        d="M29.5 15.5 L34.5 15.5 L35.5 18.5 L28.5 18.5 Z"
        fill={fillFor(muscleGroupId === 'neck')}
        stroke={stroke}
        strokeWidth="1"
      />

      {!isBackView ? (
        <>
          {/* Shoulders front */}
          <path
            d="M27.5 18.5 L21 20.5 L19.5 25.5 L24 26 Z"
            fill={fillFor(root === 'shoulders')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M36.5 18.5 L43 20.5 L44.5 25.5 L40 26 Z"
            fill={fillFor(root === 'shoulders')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Chest */}
          <path
            d="M24 20 L31.5 20.5 L31.5 27.5 L24.5 26.5 Z"
            fill={fillFor(root === 'chest')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M40 20 L32.5 20.5 L32.5 27.5 L39.5 26.5 Z"
            fill={fillFor(root === 'chest')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Biceps */}
          <path
            d="M19.5 25.5 L23.5 26 L22 33.5 L18 32.5 Z"
            fill={fillFor(muscleGroupId === 'arms' || muscleGroupId === 'arms.biceps')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M44.5 25.5 L40.5 26 L42 33.5 L46 32.5 Z"
            fill={fillFor(muscleGroupId === 'arms' || muscleGroupId === 'arms.biceps')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Forearms */}
          <path
            d="M18 32.5 L22 33.5 L20 41 L16.5 40 Z"
            fill={fillFor(muscleGroupId === 'arms.forearms')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M46 32.5 L42 33.5 L44 41 L47.5 40 Z"
            fill={fillFor(muscleGroupId === 'arms.forearms')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Core / Abs */}
          <path
            d="M26 27.5 L38 27.5 L36.5 39 L27.5 39 Z"
            fill={fillFor(root === 'core')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Quads */}
          <path
            d="M25.5 40 L31.5 40.5 L30.5 52.5 L25 51.5 Z"
            fill={fillFor(root === 'legs')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M38.5 40 L32.5 40.5 L33.5 52.5 L39 51.5 Z"
            fill={fillFor(root === 'legs')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Lower legs */}
          <path d="M25.5 52.5 L30 53 L29 61 L25.5 61 Z" fill={dim} stroke={stroke} strokeWidth="1" />
          <path d="M38.5 52.5 L34 53 L35 61 L38.5 61 Z" fill={dim} stroke={stroke} strokeWidth="1" />
        </>
      ) : (
        <>
          {/* Traps */}
          <path
            d="M27.5 18 L36.5 18 L34.5 23 L29.5 23 Z"
            fill={fillFor(muscleGroupId === 'back.traps')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Shoulders back */}
          <path
            d="M27.5 18.5 L21 20.5 L19.5 25.5 L24 26 Z"
            fill={fillFor(muscleGroupId === 'shoulders.rear')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M36.5 18.5 L43 20.5 L44.5 25.5 L40 26 Z"
            fill={fillFor(muscleGroupId === 'shoulders.rear')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Lats & Mid Back */}
          <path
            d="M24 20.5 L32 22 L40 20.5 L37.5 31.5 L26.5 31.5 Z"
            fill={fillFor(root === 'back')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Triceps */}
          <path
            d="M19.5 25.5 L23.5 26 L22 33.5 L18 32.5 Z"
            fill={fillFor(muscleGroupId === 'arms.triceps')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M44.5 25.5 L40.5 26 L42 33.5 L46 32.5 Z"
            fill={fillFor(muscleGroupId === 'arms.triceps')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Lower back */}
          <path
            d="M27 31.5 L37 31.5 L36 37 L28 37 Z"
            fill={fillFor(muscleGroupId === 'back.lower' || root === 'back')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Glutes */}
          <path
            d="M25.5 37 L38.5 37 L39.5 43 L24.5 43 Z"
            fill={fillFor(muscleGroupId === 'legs.glutes')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Hamstrings */}
          <path
            d="M25 43.5 L31.5 43.5 L30.5 52.5 L25.5 52 Z"
            fill={fillFor(muscleGroupId === 'legs.hamstrings')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M39 43.5 L32.5 43.5 L33.5 52.5 L38.5 52 Z"
            fill={fillFor(muscleGroupId === 'legs.hamstrings')}
            stroke={stroke}
            strokeWidth="1"
          />
          {/* Calves */}
          <path
            d="M25.5 52.5 L30.5 52.5 L29.5 60.5 L25.5 60.5 Z"
            fill={fillFor(muscleGroupId === 'legs.calves')}
            stroke={stroke}
            strokeWidth="1"
          />
          <path
            d="M38.5 52.5 L33.5 52.5 L34.5 60.5 L38.5 60.5 Z"
            fill={fillFor(muscleGroupId === 'legs.calves')}
            stroke={stroke}
            strokeWidth="1"
          />
        </>
      )}
    </svg>
  );
}
