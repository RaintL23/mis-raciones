import type { Activity, Group, MealId } from './types';

export const GROUPS: Group[] = ['A', 'C', 'F', 'L', 'V', 'G'];
export const GROUP_NAME: Record<Group, string> = {
  A: 'Almidón',
  C: 'Carne / proteína',
  F: 'Fruta',
  L: 'Lácteo',
  V: 'Vegetales',
  G: 'Grasa',
};
export const GROUP_SHORT: Record<Group, string> = {
  A: 'almidón',
  C: 'proteína',
  F: 'fruta',
  L: 'lácteo',
  V: 'vegetales',
  G: 'grasa',
};
const GROUP_PLURAL: Record<Group, string> = {
  A: 'almidones',
  C: 'proteínas',
  F: 'frutas',
  L: 'lácteos',
  V: 'vegetales',
  G: 'grasas',
};
export const groupLabel = (g: Group, n: number) => (n > 1 ? GROUP_PLURAL[g] : GROUP_SHORT[g]);
/** kcal por ración */
export const KCAL: Record<Group, number> = { A: 80, C: 65, F: 60, L: 90, V: 25, G: 45 };

export const MEALS: { id: MealId; n: string }[] = [
  { id: 'des', n: 'Desayuno' },
  { id: 'alm', n: 'Almuerzo' },
  { id: 'mer', n: 'Merienda' },
  { id: 'cen', n: 'Cena' },
];
export const MEAL_IDS: MealId[] = MEALS.map((m) => m.id);

export const ACTIVITY: Record<Activity, { n: string; factor: number }> = {
  sedentary: { n: 'Poca: casi sin ejercicio', factor: 1.2 },
  light: { n: 'Ligera: ejercicio suave 1 a 4 días', factor: 1.375 },
  moderate: { n: 'Media: ejercicio intenso 3 a 5 días', factor: 1.55 },
  high: { n: 'Alta: ejercicio intenso casi a diario', factor: 1.725 },
};

/** Colores por persona, en orden fijo. */
export const PERSON_COLORS = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
];
