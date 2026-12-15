import { GROUPS, MEALS } from './constants';
import type { DayPlan } from './plan';
import type {
  Food,
  Group,
  MealData,
  MealId,
  MealSnapshot,
  Person,
  Pick,
  Rations,
  Selection,
} from './types';

export type FoodIndex = Map<string, Food>;

/** Fracciones fáciles de leer en la cocina. */
export function fraction(x: number): string {
  const w = Math.floor(x + 1e-9);
  const d = x - w;
  const steps: [number, string][] = [
    [0, ''],
    [0.25, '¼'],
    [0.333, '⅓'],
    [0.5, '½'],
    [0.667, '⅔'],
    [0.75, '¾'],
    [1, ''],
  ];
  let best = steps[0];
  for (const s of steps) if (Math.abs(d - s[0]) < Math.abs(d - best[0])) best = s;
  const whole = best[0] === 1 ? w + 1 : w;
  if (whole === 0 && best[1] === '') return '0';
  return (whole || '') + best[1];
}

export const decimal = (x: number, digits = 1) =>
  (Math.round(x * 10 ** digits) / 10 ** digits).toString().replace('.', ',');

const grams = (x: number) => (x < 20 ? Math.round(x) : Math.round(x / 5) * 5);

export interface Qty {
  main: string;
  sub: string;
}

/** Cantidad de un alimento para r raciones. */
export function quantity(f: Food, r: number): Qty {
  if (r <= 0) return { main: '—', sub: '' };
  const unit = f.unit ?? 'g';
  if (f.u) {
    const n = r * f.u[2];
    const weight = f.fixed ?? f.gramsHint;
    return {
      main: `${fraction(n)} ${n > 1 ? f.u[1] : f.u[0]}`,
      sub: weight ? `${grams(weight * r)} ${unit}` : '',
    };
  }
  if (f.fixed)
    return {
      main: `${grams(f.fixed * r)} ${unit}`,
      sub: f.m ? `≈ ${f.m}${r !== 1 ? ' × ' + fraction(r) : ''}` : '',
    };
  const raw = `${grams((f.raw ?? 0) * r)} ${unit} ${f.rawLbl ?? 'crudo'}`;
  if (f.ckU) {
    const n = r * f.ckU[2];
    return { main: raw, sub: `${fraction(n)} ${n > 1 ? f.ckU[1] : f.ckU[0]} hechas` };
  }
  return { main: raw, sub: f.ck ? `${grams(f.ck * r)} ${unit} ${f.ckLbl ?? 'cocido'}` : '' };
}

/** Raciones que representa un peso dado, medido en crudo o ya cocido. */
export function rationsFromWeight(f: Food, weight: number, state: 'raw' | 'cooked'): number | null {
  const per = f.fixed ?? f.gramsHint ?? (state === 'raw' ? f.raw : f.ck);
  return per && weight > 0 ? weight / per : null;
}

/**
 * Reparte r raciones de un grupo según las partes elegidas. Huevos, rebanadas y similares
 * salen enteros; lo que falta lo completan los demás ingredientes.
 */
export function allocate(foods: Food[], r: number, parts: number[]): number[] {
  const n = foods.length;
  const out = new Array<number>(n).fill(0);
  if (!n || r <= 0) return out;
  const sum = parts.reduce((a, b) => a + b, 0);
  const flexible = foods.map((f, i) => (f.whole ? -1 : i)).filter((i) => i >= 0);
  let used = 0;
  foods.forEach((f, i) => {
    if (!f.whole) return;
    const u = f.u?.[2] ?? 1;
    const isLast = !flexible.length && foods.slice(i + 1).every((x) => !x.whole);
    const share = isLast ? r - used : (r * parts[i]) / sum;
    out[i] = Math.max(0, Math.min(flexible.length || !isLast ? r - used : Infinity, Math.round(share * u) / u));
    used += out[i];
  });
  const flexSum = flexible.reduce((a, i) => a + parts[i], 0);
  for (const i of flexible) out[i] = Math.max(0, ((r - used) * parts[i]) / flexSum);
  return out;
}

export function selectionFor(data: MealData | undefined, personId: string): Selection {
  if (!data) return {};
  return data.mode === 'separate' ? (data.byPerson[personId] ?? {}) : data.shared;
}
export const emptyMeal = (): MealData => ({ mode: 'shared', shared: {}, byPerson: {}, absent: [] });

export const selectionCount = (s: Selection) =>
  GROUPS.reduce((t, g) => t + (s[g]?.length ?? 0), 0);

export function isMealEmpty(d: MealData): boolean {
  return (
    selectionCount(d.shared) === 0 && Object.values(d.byPerson).every((s) => selectionCount(s) === 0)
  );
}

function resolve(picks: Pick[] | undefined, index: FoodIndex) {
  const ok = (picks ?? []).filter((p) => index.has(p.id));
  return { picks: ok, foods: ok.map((p) => index.get(p.id)!), parts: ok.map((p) => p.parts) };
}

export interface Line {
  group: Group;
  food: Food;
  parts: number;
  rations: number;
  qty: Qty;
}
export interface PersonMeal {
  /** raciones por grupo, ya descontado lo que aportan otros alimentos */
  rations: Rations;
  planned: Rations;
  lines: Line[];
  /** raciones aportadas de más que no se pudieron descontar en esta comida */
  excess: Rations;
}

// Orden de cálculo: almidones y lácteos descuentan carne o grasa; las carnes gordas, grasa.
const ORDER: Group[] = ['A', 'L', 'F', 'V', 'C', 'G'];

export function personMeal(
  day: DayPlan,
  meal: MealId,
  sel: Selection,
  index: FoodIndex,
): PersonMeal {
  const planned = { ...day.plan[meal] };
  const rations: Rations = { ...planned };
  const excess: Rations = {};
  const byGroup = new Map<Group, Line[]>();
  for (const g of ORDER) {
    const { foods, parts } = resolve(sel[g], index);
    const alloc = allocate(foods, rations[g] ?? 0, parts);
    byGroup.set(
      g,
      foods.map((food, i) => ({
        group: g,
        food,
        parts: parts[i],
        rations: alloc[i],
        qty: quantity(food, alloc[i]),
      })),
    );
    foods.forEach((food, i) => {
      for (const [k, per] of Object.entries(food.also ?? {}) as [Group, number][]) {
        if (ORDER.indexOf(k) <= ORDER.indexOf(g)) continue;
        const left = (rations[k] ?? 0) - alloc[i] * per;
        rations[k] = Math.max(0, left);
        if (left < -1e-9) excess[k] = (excess[k] ?? 0) - left;
      }
    });
  }
  return { rations, planned, lines: GROUPS.flatMap((g) => byGroup.get(g) ?? []), excess };
}

/** Grupos que se muestran en una comida. */
export function visibleGroups(meal: MealId, plans: DayPlan[]): Group[] {
  return GROUPS.filter(
    (g) =>
      plans.some((p) => (p.plan[meal][g] ?? 0) > 0) ||
      (meal === 'mer' && g === 'A') ||
      (meal === 'des' && g === 'L'),
  );
}

export function snapshotOf(
  people: { person: Person; meal: PersonMeal }[],
): MealSnapshot {
  return {
    people: people
      .filter((p) => p.meal.lines.length)
      .map(({ person, meal }) => ({
        id: person.id,
        name: person.name,
        color: person.color,
        lines: meal.lines.map((l) => ({ group: l.group, food: l.food.n, ...l.qty })),
      })),
  };
}

export function summaryText(meals: { meal: MealId; snapshot: MealSnapshot }[]): string {
  const blocks = meals
    .filter((m) => m.snapshot.people.length)
    .map(({ meal, snapshot }) => {
      const title = MEALS.find((m) => m.id === meal)!.n.toUpperCase();
      const people = snapshot.people.map(
        (p) =>
          `${p.name}\n` +
          p.lines
            .filter((l) => l.main !== '—')
            .map((l) => `• ${l.food}: ${l.main}${l.sub ? ` (${l.sub})` : ''}`)
            .join('\n'),
      );
      return `${title}\n${people.join('\n')}`;
    });
  return blocks.join('\n\n');
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Busca por nombre o sinónimo, sin importar acentos. */
export function searchFoods(foods: Food[], q: string): Food[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  if (!words.length) return foods;
  return foods.filter((f) => {
    const hay = plain([f.n, ...(f.alias ?? [])].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
