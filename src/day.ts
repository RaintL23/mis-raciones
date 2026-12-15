import { basePlan, dayPlan, type DayPlan } from './lib/plan';
import { personMeal, selectionFor, snapshotOf, type PersonMeal } from './lib/portions';
import type { MealData, MealId, MealSnapshot, Person } from './lib/types';
import type { useStore } from './store';

type Store = ReturnType<typeof useStore>;
export type Draft = { meal: MealId; data: MealData };

/** Plan de una persona en una fecha. `draft` es un cambio que todavía no está en el estado. */
export function planFor(s: Store, p: Person, date: string, draft?: Draft): DayPlan | null {
  const base = basePlan(p, s.weightOn(p, date), date);
  if (!base) return null;
  const data = (m: MealId) => (draft?.meal === m ? draft.data : s.meal(date, m)?.data);
  return dayPlan(base, {
    trained: s.trained(p.id, date),
    trainingExtra: p.trainingExtra,
    breakfast: selectionFor(data('des'), p.id),
    snack: selectionFor(data('mer'), p.id),
  });
}

export interface PersonResult {
  person: Person;
  day: DayPlan;
  meal: PersonMeal;
}

export function mealResults(s: Store, date: string, meal: MealId, data: MealData): PersonResult[] {
  return s.activePeople.flatMap((person) => {
    if (data.absent.includes(person.id)) return [];
    const day = planFor(s, person, date, { meal, data });
    return day ? [{ person, day, meal: personMeal(day, meal, selectionFor(data, person.id), s.index) }] : [];
  });
}

export function buildSnapshot(s: Store, date: string, meal: MealId, data: MealData): MealSnapshot {
  return snapshotOf(mealResults(s, date, meal, data));
}
