import { ACTIVITY, GROUPS, KCAL, MEAL_IDS } from './constants';
import { ageOn } from './dates';
import type { Goal, Group, MealId, Person, RationPlan, Rations, Selection, Sex } from './types';

interface Template {
  ref: { kg: number; cm: number; age: number };
  deficit: number;
  min: number;
  base: RationPlan;
  addA: MealId[];
  cutA: MealId[];
  addG: MealId[];
  cutG: MealId[];
  minA: number;
  minG: number;
}

/** Reparto de raciones de partida, para bajar de peso, en un cuerpo de referencia. */
const TEMPLATES: Record<Sex, Template> = {
  F: {
    ref: { kg: 64, cm: 160, age: 29 },
    deficit: 400,
    min: 1200,
    base: {
      des: { A: 2, C: 2, F: 1, V: 0.5, G: 1 },
      alm: { A: 2, C: 3, V: 1, G: 2 },
      mer: { F: 1, L: 1, G: 1 },
      cen: { A: 2, C: 2, V: 1, G: 1 },
    },
    addA: ['alm', 'des', 'cen'],
    cutA: ['cen', 'des', 'alm'],
    addG: ['alm', 'cen', 'des'],
    cutG: ['cen', 'des', 'alm', 'mer'],
    minA: 4,
    minG: 3,
  },
  M: {
    ref: { kg: 87, cm: 178, age: 29 },
    deficit: 500,
    min: 1500,
    base: {
      des: { A: 3, C: 3, F: 1, V: 0.5, G: 1 },
      alm: { A: 3, C: 4, V: 1, G: 2 },
      mer: { F: 2, L: 1, G: 1 },
      cen: { A: 3, C: 3, V: 1, G: 2 },
    },
    addA: ['alm', 'des', 'cen'],
    cutA: ['cen', 'des', 'alm'],
    addG: ['alm', 'cen', 'des'],
    cutG: ['cen', 'des', 'alm', 'mer'],
    minA: 6,
    minG: 4,
  },
};

const PROTEIN_PER_KG = 0.112;

export interface Body {
  sex: Sex;
  kg: number;
  cm: number;
  age: number;
  activityFactor: number;
}

export function clonePlan(p: RationPlan): RationPlan {
  return { des: { ...p.des }, alm: { ...p.alm }, mer: { ...p.mer }, cen: { ...p.cen } };
}

export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;

/** Gasto diario: Mifflin-St Jeor por el factor de actividad. */
export function tdee(b: Body): number {
  const bmr = 10 * b.kg + 6.25 * b.cm - 5 * b.age + (b.sex === 'M' ? 5 : -161);
  return bmr * b.activityFactor;
}

export function targetKcal(b: Body, goal: Goal): number {
  const t = TEMPLATES[b.sex];
  return goal === 'maintain' ? tdee(b) : Math.max(t.min, tdee(b) - t.deficit);
}

/**
 * Raciones de proteína del día. Usa el mayor entre el peso inicial y el actual para que no
 * bajen al adelgazar, con tope en el peso de IMC 27 para no inflarlas.
 */
export function proteinRations(b: Body, startKg: number): number {
  const cap = 27 * (b.cm / 100) ** 2;
  const kg = Math.min(Math.max(startKg, b.kg), cap);
  return Math.min(13, Math.max(5, Math.round(kg * PROTEIN_PER_KG)));
}

export function groupTotals(p: RationPlan): Record<Group, number> {
  const t: Record<Group, number> = { A: 0, C: 0, F: 0, L: 0, V: 0, G: 0 };
  for (const m of MEAL_IDS) for (const g of GROUPS) t[g] += p[m][g] ?? 0;
  return t;
}

export function rationsKcal(r: Rations): number {
  return GROUPS.reduce((s, g) => s + (r[g] ?? 0) * KCAL[g], 0);
}
export function planKcal(p: RationPlan): number {
  return MEAL_IDS.reduce((s, m) => s + rationsKcal(p[m]), 0);
}

export function autoPlan(b: Body, startKg: number, goal: Goal): RationPlan {
  const t = TEMPLATES[b.sex];
  const p = clonePlan(t.base);
  const ref: Body = { sex: b.sex, ...t.ref, activityFactor: ACTIVITY.light.factor };
  let diff = targetKcal(b, goal) - targetKcal(ref, 'lose');

  const baseC = groupTotals(t.base).C;
  let dC = proteinRations(b, startKg) - baseC;
  diff -= dC * KCAL.C;
  for (let i = 0; dC > 0; i++, dC--) {
    const m = (['des', 'cen', 'alm'] as const)[i % 3];
    p[m].C = (p[m].C ?? 0) + 1;
  }
  for (let i = 0; dC < 0; i++, dC++) {
    const m = (['alm', 'cen', 'des'] as const)[i % 3];
    p[m].C = Math.max(1, (p[m].C ?? 0) - 1);
  }

  const tot = (g: Group) => groupTotals(p)[g];
  const add = (m: MealId, g: 'A' | 'G', n: number) => {
    p[m][g] = (p[m][g] ?? 0) + n;
    diff -= n * KCAL[g];
  };
  let iA = 0;
  let iG = 0;
  for (let turn = 0; Math.abs(diff) >= 40 && turn < 40; turn++) {
    if (diff > 0) {
      // subir: alterna almidón y grasa
      if (turn % 2 === 0 && diff >= 60) add(t.addA[iA++ % t.addA.length], 'A', 1);
      else add(t.addG[iG++ % t.addG.length], 'G', 1);
    } else if (turn % 2 === 0 && tot('G') > t.minG) {
      // bajar: primero grasa, que quita menos saciedad, y luego almidón
      const m = t.cutG.find((x) => (p[x].G ?? 0) > 0 && !(x === 'mer' && (p[x].G ?? 0) <= 1));
      if (!m) break;
      add(m, 'G', -1);
    } else if (tot('A') > t.minA) {
      const m = t.cutA.find((x) => (p[x].A ?? 0) > 1);
      if (!m) break;
      add(m, 'A', -1);
    } else if (tot('G') > t.minG) {
      const m = t.cutG.find((x) => (p[x].G ?? 0) > 0);
      if (!m) break;
      add(m, 'G', -1);
    } else break;
  }
  return p;
}

export type AutoPlanBlock = 'minor' | 'goalTooLow' | 'underweight';

/** Motivos por los que la app no arma un plan sola y pide el de un profesional. */
export function autoPlanBlock(person: Person, kg: number, date: string): AutoPlanBlock | null {
  if (ageOn(person.birthDate, date) < 18) return 'minor';
  if (person.goal === 'lose') {
    if (bmi(kg, person.heightCm) < 18.5) return 'underweight';
    if (bmi(person.goalKg, person.heightCm) < 18.5) return 'goalTooLow';
  }
  return null;
}

/** Al llegar a la meta se pasa solo a mantener. */
export function effectiveGoal(person: Person, kg: number): Goal {
  return person.goal === 'lose' && kg <= person.goalKg ? 'maintain' : person.goal;
}

export function bodyOf(person: Person, kg: number, date: string): Body {
  return {
    sex: person.sex,
    kg,
    cm: person.heightCm,
    age: ageOn(person.birthDate, date),
    activityFactor: ACTIVITY[person.activity].factor,
  };
}

/** Plan del día sin contar lo que se eligió. null: hace falta cargar uno manual. */
export function basePlan(person: Person, kg: number, date: string): RationPlan | null {
  if (person.planMode === 'manual') return person.manualPlan ? clonePlan(person.manualPlan) : null;
  if (autoPlanBlock(person, kg, date)) return null;
  return autoPlan(bodyOf(person, kg, date), person.startKg, effectiveGoal(person, kg));
}

export interface DayPlan {
  plan: RationPlan;
  /** el lácteo del desayuno ocupó el lugar de 1 carne */
  dairySwap: boolean;
  /** el almidón de la merienda ocupó el lugar de 1 fruta */
  snackSwap: boolean;
  trained: boolean;
}

/** Ajusta el plan según el entreno y los cambios permitidos entre grupos. */
export function dayPlan(
  base: RationPlan,
  opts: { trained: boolean; trainingExtra: boolean; breakfast: Selection; snack: Selection },
): DayPlan {
  const plan = clonePlan(base);
  let dairySwap = false;
  let snackSwap = false;
  if (opts.breakfast.L?.length && !plan.des.L && (plan.des.C ?? 0) > 1) {
    plan.des.C = plan.des.C! - 1;
    plan.des.L = 1;
    dairySwap = true;
  }
  if (opts.trained && opts.trainingExtra) {
    plan.mer.A = (plan.mer.A ?? 0) + 1;
  } else if (opts.snack.A?.length && !plan.mer.A && (plan.mer.F ?? 0) > 0) {
    plan.mer.F = plan.mer.F! - 1;
    plan.mer.A = 1;
    snackSwap = true;
  }
  return { plan, dairySwap, snackSwap, trained: opts.trained };
}
