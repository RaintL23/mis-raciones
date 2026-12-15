import type { Food, MealId, MealLog, Person, TrainingDay, WeightLog } from '../lib/types';

export interface Base {
  people: Person[];
  weights: WeightLog[];
  foods: Food[];
  training: TrainingDay[];
}
export const emptyBase = (): Base => ({ people: [], weights: [], foods: [], training: [] });

/** Dónde se guardan los datos: este dispositivo o la nube. */
export interface Repo {
  kind: 'local' | 'cloud';
  load(): Promise<Base>;
  loadMeals(from: string, to: string): Promise<MealLog[]>;
  savePerson(p: Person): Promise<void>;
  saveWeight(w: WeightLog): Promise<void>;
  deleteWeight(personId: string, date: string): Promise<void>;
  setTraining(t: TrainingDay, on: boolean): Promise<void>;
  saveFood(f: Food): Promise<void>;
  saveMeal(m: MealLog): Promise<void>;
  deleteMeal(date: string, meal: MealId): Promise<void>;
}

export interface Backup extends Base {
  app: 'mis-raciones';
  version: 1;
  exportedAt: string;
  meals: MealLog[];
}

export const ALL_FROM = '2000-01-01';
export const ALL_TO = '2999-12-31';

export async function exportBackup(repo: Repo): Promise<Backup> {
  const [base, meals] = await Promise.all([repo.load(), repo.loadMeals(ALL_FROM, ALL_TO)]);
  return { app: 'mis-raciones', version: 1, exportedAt: new Date().toISOString(), ...base, meals };
}

/** Agrega el respaldo a lo que ya hay; lo que coincide se reemplaza. */
export async function importBackup(repo: Repo, b: unknown): Promise<void> {
  const x = b as Backup;
  if (x?.app !== 'mis-raciones' || x.version !== 1 || !Array.isArray(x.people))
    throw new Error('Ese archivo no es un respaldo de Mis Raciones.');
  for (const p of x.people) await repo.savePerson(p);
  for (const f of x.foods) await repo.saveFood(f);
  for (const w of x.weights) await repo.saveWeight(w);
  for (const t of x.training) await repo.setTraining(t, true);
  for (const m of x.meals) await repo.saveMeal(m);
}
