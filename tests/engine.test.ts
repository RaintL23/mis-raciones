import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/lib/catalog';
import { ACTIVITY, GROUPS, MEAL_IDS } from '../src/lib/constants';
import { autoPlan, autoPlanBlock, basePlan, dayPlan, planKcal, proteinRations, targetKcal, type Body } from '../src/lib/plan';
import { allocate, personMeal, quantity, rationsFromWeight, searchFoods } from '../src/lib/portions';
import type { Person, RationPlan, Selection } from '../src/lib/types';
import legacy from './fixtures/legacy.json';

const index = new Map(CATALOG.map((f) => [f.id, f]));
const food = (id: string) => index.get(id)!;
const light = ACTIVITY.light.factor;
const body = (sex: 'F' | 'M', kg: number): Body =>
  sex === 'F' ? { sex, kg, cm: 160, age: 29, activityFactor: light } : { sex, kg, cm: 178, age: 29, activityFactor: light };
const clean = (p: RationPlan) =>
  Object.fromEntries(MEAL_IDS.map((m) => [m, Object.fromEntries(GROUPS.filter((g) => p[m][g]).map((g) => [g, p[m][g]]))]));
const picks = (s: Record<string, string[]>): Selection =>
  Object.fromEntries(Object.entries(s).map(([g, ids]) => [g, ids.map((id) => ({ id, parts: 1 }))]));
const person = (over: Partial<Person> = {}): Person => ({
  id: 'p', name: 'Persona', color: '#257de0', sex: 'F', birthDate: '1997-01-01', heightCm: 160, startKg: 64, goalKg: 54,
  activity: 'light', goal: 'lose', planMode: 'auto', manualPlan: null, trainingExtra: true, archived: false, ...over,
});

describe('igual que la calculadora original', () => {
  it.each(legacy.plans.map((c) => [`${c.sex} ${c.w} kg entreno=${c.train} ${JSON.stringify(c.sel)}`, c] as const))('%s', (_, c) => {
    const base = autoPlan(body(c.sex as 'F' | 'M', c.w), c.sex === 'F' ? 64 : 87, 'lose');
    const sel = c.sel as Record<string, Record<string, string[]>>;
    const d = dayPlan(base, { trained: c.train, trainingExtra: true, breakfast: picks(sel.des ?? {}), snack: picks(sel.mer ?? {}) });
    expect(clean(d.plan)).toEqual(clean(c.plan as unknown as RationPlan));
  });
  it('reparte los ingredientes igual', () => {
    for (const c of legacy.alloc) {
      const a = allocate(c.sel.map(food), c.r, c.parts);
      a.forEach((x, i) => expect(x).toBeCloseTo(c.alloc[i]));
    }
  });
  it('da las mismas cantidades', () => {
    for (const c of legacy.qty) {
      const q = quantity(food(c.id), c.r);
      expect({ id: c.id, main: q.main }).toEqual({ id: c.id, main: c.main });
      if (c.id !== 'panpan') expect({ id: c.id, sub: q.sub }).toEqual({ id: c.id, sub: c.sub });
    }
  });
});

describe('planes para otras personas', () => {
  it('se acerca al objetivo en cuerpos muy distintos', () => {
    for (const sex of ['F', 'M'] as const)
      for (const cm of [150, 165, 180, 195])
        for (const imc of [22, 27, 33, 40])
          for (const age of [18, 40, 70])
            for (const goal of ['lose', 'maintain'] as const) {
              const b: Body = { sex, kg: imc * (cm / 100) ** 2, cm, age, activityFactor: light };
              const p = autoPlan(b, b.kg, goal);
              const gap = planKcal(p) - targetKcal(b, goal);
              expect(Math.abs(gap), JSON.stringify({ b, goal, p })).toBeLessThan(170);
              for (const m of MEAL_IDS) for (const g of GROUPS) expect(p[m][g] ?? 0).toBeGreaterThanOrEqual(0);
            }
  });
  it('la proteína sube con el cuerpo y no baja al adelgazar', () => {
    expect(proteinRations(body('F', 64), 64)).toBe(7);
    expect(proteinRations(body('M', 87), 87)).toBe(10);
    expect(proteinRations(body('F', 55), 64)).toBe(7);
  });
  it('al llegar a la meta pasa a mantener', () => {
    const p = person();
    expect(planKcal(basePlan(p, 54, '2026-12-15')!)).toBeGreaterThan(planKcal(basePlan(p, 55, '2026-12-15')!) + 200);
  });
  it('no arma plan automático a menores ni con metas de bajo peso', () => {
    expect(autoPlanBlock(person({ birthDate: '2010-01-01' }), 60, '2026-12-15')).toBe('minor');
    expect(autoPlanBlock(person({ goalKg: 45 }), 60, '2026-12-15')).toBe('goalTooLow');
    expect(autoPlanBlock(person({ goalKg: 50 }), 46, '2026-12-15')).toBe('underweight');
    expect(autoPlanBlock(person(), 64, '2026-12-15')).toBeNull();
  });
  it('respeta el plan manual', () => {
    const manualPlan: RationPlan = { des: { A: 3, L: 1 }, alm: { C: 3 }, mer: { A: 1, F: 2 }, cen: {} };
    const base = basePlan(person({ planMode: 'manual', manualPlan }), 64, '2026-12-15')!;
    const d = dayPlan(base, { trained: false, trainingExtra: true, breakfast: picks({ L: ['yogdes'] }), snack: picks({ A: ['granola'] }) });
    expect(clean(d.plan)).toEqual(clean(manualPlan));
    expect(d.dairySwap || d.snackSwap).toBe(false);
  });
});

describe('cantidades', () => {
  const day = { plan: autoPlan(body('F', 64), 64, 'lose'), dairySwap: false, snackSwap: false, trained: false };
  it('los granos descuentan carne', () => {
    const r = personMeal(day, 'alm', { A: [{ id: 'arroz', parts: 1 }, { id: 'garbanzos', parts: 1 }], C: [{ id: 'pollo', parts: 1 }] }, index);
    expect(r.rations.C).toBe(2);
    expect(r.lines.find((l) => l.food.id === 'pollo')!.qty.main).toBe('80 g crudo');
  });
  it('avisa cuando la medialuna trae más grasa que la del plan', () => {
    const r = personMeal(day, 'des', { A: [{ id: 'medialuna', parts: 1 }, { id: 'panint', parts: 1 }] }, index);
    expect(r.rations.G).toBe(0);
    expect(r.excess.G).toBe(1);
  });
  it('los huevos siempre salen enteros', () => {
    for (const r of [1, 2, 3, 4]) for (const parts of [[1, 1], [2, 1], [1, 3]]) {
      const [h, c] = allocate([food('huevo'), food('claras')], r, parts);
      expect(Number.isInteger(h)).toBe(true);
      expect(h + c).toBeCloseTo(r);
    }
  });
  it('convierte un peso en raciones', () => {
    expect(rationsFromWeight(food('arepa'), 100, 'cooked')).toBeCloseTo(2.5);
    expect(rationsFromWeight(food('arepa'), 50, 'raw')).toBeCloseTo(2.5);
  });
  it('busca por sinónimos y sin acentos', () => {
    expect(searchFoods(CATALOG, 'palta').map((f) => f.id)).toContain('aguacate');
    expect(searchFoods(CATALOG, 'limon').length).toBe(0);
    expect(searchFoods(CATALOG, 'platano').map((f) => f.id)).toContain('platano');
  });
});
