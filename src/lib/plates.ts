import { selectionFor } from './portions';
import type { MealData, MealLog, Pick, Selection } from './types';

const samePicks = (a: Pick[] = [], b: Pick[] = []) =>
  a.length === b.length && a.every((p, i) => p.id === b[i].id && p.parts === b[i].parts);
export function sameSelection(a: Selection, b: Selection): boolean {
  const groups = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof Selection)[]);
  return [...groups].every((g) => samePicks(a[g], b[g]));
}

/** Arma la comida a partir del plato de cada quien. Si todos son iguales se guarda una sola vez. */
function fromPlates(data: MealData, ids: string[], plates: Record<string, Selection>, absent: string[]): MealData {
  const first = plates[ids[0]] ?? {};
  if (ids.every((id) => sameSelection(plates[id], first))) return { mode: 'shared', shared: first, byPerson: {}, absent };
  return { mode: 'separate', shared: {}, byPerson: { ...data.byPerson, ...plates }, absent };
}

/** Cambia solo los platos de `who`; los demás quedan como estaban. */
export function editPlates(data: MealData, ids: string[], who: string[], fn: (s: Selection, id: string) => Selection): MealData {
  const plates = Object.fromEntries(
    ids.map((id) => [id, who.includes(id) ? fn(selectionFor(data, id), id) : selectionFor(data, id)]),
  );
  return fromPlates(data, ids, plates, data.absent);
}

/**
 * Une lo que cambió este dispositivo con lo que ya está guardado: de las personas que no se
 * tocaron aquí vale lo guardado, por si alguien más las editó desde su teléfono.
 */
export function mergeMeal(saved: MealLog | undefined, mine: MealLog, touched: ReadonlySet<string>, ids: string[]): MealLog {
  if (!saved || ids.every((id) => touched.has(id))) return mine;
  const source = (id: string) => (touched.has(id) ? mine : saved);
  const absent = ids.filter((id) => source(id).data.absent.includes(id));
  const plates = Object.fromEntries(ids.map((id) => [id, selectionFor(source(id).data, id)]));
  return {
    ...mine,
    data: fromPlates(saved.data, ids, plates, absent),
    snapshot: { people: ids.flatMap((id) => source(id).snapshot.people.filter((p) => p.id === id)) },
  };
}
