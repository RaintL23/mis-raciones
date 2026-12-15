import type { MealLog } from '../lib/types';
import { emptyBase, type Base, type Repo } from './repo';

const KEY = 'mis-raciones:local:v1';
type Db = Base & { meals: MealLog[] };

/** Guarda todo en este navegador. Sirve para probar la app sin cuenta. */
export function createLocalRepo(storage: Storage = localStorage): Repo {
  const read = (): Db => {
    const raw = storage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Db) : { ...emptyBase(), meals: [] };
  };
  const change = async (fn: (db: Db) => void) => {
    const db = read();
    fn(db);
    storage.setItem(KEY, JSON.stringify(db));
  };
  const put = <T>(list: T[], item: T, same: (x: T) => boolean) => {
    const i = list.findIndex(same);
    if (i < 0) list.push(item);
    else list[i] = item;
  };
  return {
    kind: 'local',
    load: async () => {
      const { people, weights, foods, training } = read();
      return { people, weights, foods, training };
    },
    loadMeals: async (from, to) => read().meals.filter((m) => m.date >= from && m.date <= to),
    savePerson: (p) => change((d) => put(d.people, p, (x) => x.id === p.id)),
    saveWeight: (w) =>
      change((d) => put(d.weights, w, (x) => x.personId === w.personId && x.date === w.date)),
    deleteWeight: (id, date) =>
      change((d) => {
        d.weights = d.weights.filter((x) => !(x.personId === id && x.date === date));
      }),
    setTraining: (t, on) =>
      change((d) => {
        d.training = d.training.filter((x) => !(x.personId === t.personId && x.date === t.date));
        if (on) d.training.push(t);
      }),
    saveFood: (f) => change((d) => put(d.foods, f, (x) => x.id === f.id)),
    saveMeal: (m) => change((d) => put(d.meals, m, (x) => x.date === m.date && x.meal === m.meal)),
    deleteMeal: (date, meal) =>
      change((d) => {
        d.meals = d.meals.filter((x) => !(x.date === date && x.meal === meal));
      }),
  };
}
