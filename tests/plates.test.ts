import { describe, expect, it } from 'vitest';
import { AREAS, CHANGELOG } from '../src/content/changelog';
import { editPlates, mergeMeal } from '../src/lib/plates';
import { emptyMeal, selectionFor } from '../src/lib/portions';
import type { MealData, MealLog, Selection } from '../src/lib/types';

const ids = ['ana', 'luis'];
const arepa: Selection = { A: [{ id: 'arepa', parts: 1 }] };
const pan: Selection = { A: [{ id: 'panpan', parts: 1 }] };
const log = (data: MealData): MealLog => ({
  date: '2026-01-01', meal: 'des', data,
  snapshot: { people: ids.filter((id) => selectionFor(data, id).A).map((id) => ({ id, name: id, color: '', lines: [{ group: 'A', food: selectionFor(data, id).A![0].id, main: '', sub: '' }] })) },
});

describe('un plato por persona', () => {
  it('cambiar el de una no toca el de la otra', () => {
    const both = editPlates(emptyMeal(), ids, ids, () => arepa);
    expect(both).toEqual({ mode: 'shared', shared: arepa, byPerson: {}, absent: [] });
    const split = editPlates(both, ids, ['luis'], () => pan);
    expect(selectionFor(split, 'ana')).toEqual(arepa);
    expect(selectionFor(split, 'luis')).toEqual(pan);
    expect(editPlates(split, ids, ['luis'], () => arepa)).toEqual(both);
  });
  it('entiende las comidas guardadas con el modo anterior', () => {
    const old: MealData = { mode: 'separate', shared: arepa, byPerson: { ana: arepa, luis: pan }, absent: [] };
    const next = editPlates(old, ids, ['ana'], () => ({}));
    expect(selectionFor(next, 'ana')).toEqual({});
    expect(selectionFor(next, 'luis')).toEqual(pan);
  });
});

describe('dos teléfonos a la vez', () => {
  const saved = log(editPlates(emptyMeal(), ids, ['luis'], () => pan));
  it('cada quien guarda lo suyo sin borrar lo del otro', () => {
    const mine = log(editPlates(emptyMeal(), ids, ['ana'], () => arepa)); // no vio lo de Luis
    const m = mergeMeal(saved, mine, new Set(['ana']), ids);
    expect(selectionFor(m.data, 'ana')).toEqual(arepa);
    expect(selectionFor(m.data, 'luis')).toEqual(pan);
    expect(m.snapshot.people.map((p) => [p.id, p.lines[0].food])).toEqual([['ana', 'arepa'], ['luis', 'panpan']]);
  });
  it('respeta que el otro haya avisado que no come', () => {
    const away = { ...saved, data: { ...saved.data, absent: ['luis'] } };
    expect(mergeMeal(away, log(emptyMeal()), new Set(['ana']), ids).data.absent).toEqual(['luis']);
  });
  it('lo que se cambia para todos sí reemplaza', () => {
    const mine = log(editPlates(emptyMeal(), ids, ids, () => arepa));
    expect(mergeMeal(saved, mine, new Set(ids), ids)).toBe(mine);
  });
});

it('las novedades van de la más nueva a la más vieja, una por día', () => {
  const dates = CHANGELOG.map((r) => r.date);
  expect(dates).toEqual([...new Set(dates)].sort().reverse());
  for (const r of CHANGELOG) {
    expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.changes.length).toBeGreaterThan(0);
    for (const c of r.changes) expect(AREAS).toContain(c.area);
  }
});
