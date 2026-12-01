import type { MuscleGroup } from '../domain/types';

export const MUSCLE_GROUPS: MuscleGroup[] = [
  // Root groups
  { id: 'chest', parentId: null, nameRu: 'Грудь', nameEn: 'Chest', region: 'UPPER', sortOrder: 1 },
  { id: 'back', parentId: null, nameRu: 'Спина', nameEn: 'Back', region: 'UPPER', sortOrder: 2 },
  { id: 'shoulders', parentId: null, nameRu: 'Плечи', nameEn: 'Shoulders', region: 'UPPER', sortOrder: 3 },
  { id: 'arms', parentId: null, nameRu: 'Руки', nameEn: 'Arms', region: 'UPPER', sortOrder: 4 },
  { id: 'legs', parentId: null, nameRu: 'Ноги', nameEn: 'Legs', region: 'LOWER', sortOrder: 5 },
  { id: 'core', parentId: null, nameRu: 'Кор и пресс', nameEn: 'Core & Abs', region: 'CORE', sortOrder: 6 },

  // Subgroups — Chest
  { id: 'chest.mid', parentId: 'chest', nameRu: 'Средняя грудь', nameEn: 'Mid Chest', region: 'UPPER', sortOrder: 11 },
  { id: 'chest.upper', parentId: 'chest', nameRu: 'Верхняя грудь', nameEn: 'Upper Chest', region: 'UPPER', sortOrder: 12 },
  { id: 'chest.lower', parentId: 'chest', nameRu: 'Нижняя грудь', nameEn: 'Lower Chest', region: 'UPPER', sortOrder: 13 },

  // Subgroups — Back
  { id: 'back.lats', parentId: 'back', nameRu: 'Широчайшие', nameEn: 'Lats', region: 'UPPER', sortOrder: 21 },
  { id: 'back.mid', parentId: 'back', nameRu: 'Средняя спина / ромбовидные', nameEn: 'Mid Back', region: 'UPPER', sortOrder: 22 },
  { id: 'back.traps', parentId: 'back', nameRu: 'Трапеции', nameEn: 'Traps', region: 'UPPER', sortOrder: 23 },
  { id: 'back.lower', parentId: 'back', nameRu: 'Разгибатели спины', nameEn: 'Lower Back', region: 'CORE', sortOrder: 24 },

  // Subgroups — Shoulders
  { id: 'shoulders.front', parentId: 'shoulders', nameRu: 'Передняя дельта', nameEn: 'Front Delts', region: 'UPPER', sortOrder: 31 },
  { id: 'shoulders.lateral', parentId: 'shoulders', nameRu: 'Средняя дельта', nameEn: 'Side Delts', region: 'UPPER', sortOrder: 32 },
  { id: 'shoulders.rear', parentId: 'shoulders', nameRu: 'Задняя дельта', nameEn: 'Rear Delts', region: 'UPPER', sortOrder: 33 },

  // Subgroups — Arms
  { id: 'arms.biceps', parentId: 'arms', nameRu: 'Бицепс', nameEn: 'Biceps', region: 'UPPER', sortOrder: 41 },
  { id: 'arms.triceps', parentId: 'arms', nameRu: 'Трицепс', nameEn: 'Triceps', region: 'UPPER', sortOrder: 42 },
  { id: 'arms.forearms', parentId: 'arms', nameRu: 'Предплечья', nameEn: 'Forearms', region: 'UPPER', sortOrder: 43 },

  // Subgroups — Legs
  { id: 'legs.quads', parentId: 'legs', nameRu: 'Квадрицепс', nameEn: 'Quads', region: 'LOWER', sortOrder: 51 },
  { id: 'legs.hamstrings', parentId: 'legs', nameRu: 'Бицепс бедра', nameEn: 'Hamstrings', region: 'LOWER', sortOrder: 52 },
  { id: 'legs.glutes', parentId: 'legs', nameRu: 'Ягодицы', nameEn: 'Glutes', region: 'LOWER', sortOrder: 53 },
  { id: 'legs.calves', parentId: 'legs', nameRu: 'Икры', nameEn: 'Calves', region: 'LOWER', sortOrder: 54 },

  // Subgroups — Core
  { id: 'core.abs', parentId: 'core', nameRu: 'Прямая мышца живота', nameEn: 'Abs', region: 'CORE', sortOrder: 61 },
  { id: 'core.obliques', parentId: 'core', nameRu: 'Косые мышцы', nameEn: 'Obliques', region: 'CORE', sortOrder: 62 },
];
