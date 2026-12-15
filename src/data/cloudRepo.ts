import type { SupabaseClient } from '@supabase/supabase-js';
import type { Food, MealLog, Person } from '../lib/types';
import { emptyBase, type Base, type Repo } from './repo';

const PAGE = 1000;

interface PersonRow {
  id: string; name: string; color: string; sex: Person['sex']; birth_date: string;
  height_cm: number; start_kg: number; goal_kg: number; activity: Person['activity'];
  goal: Person['goal']; plan_mode: Person['planMode']; manual_plan: Person['manualPlan'];
  training_extra: boolean; archived: boolean;
}
const fromRow = (r: PersonRow): Person => ({
  id: r.id, name: r.name, color: r.color, sex: r.sex, birthDate: r.birth_date,
  heightCm: Number(r.height_cm), startKg: Number(r.start_kg), goalKg: Number(r.goal_kg),
  activity: r.activity, goal: r.goal, planMode: r.plan_mode, manualPlan: r.manual_plan,
  trainingExtra: r.training_extra, archived: r.archived,
});
const toRow = (p: Person): PersonRow => ({
  id: p.id, name: p.name, color: p.color, sex: p.sex, birth_date: p.birthDate,
  height_cm: p.heightCm, start_kg: p.startKg, goal_kg: p.goalKg, activity: p.activity,
  goal: p.goal, plan_mode: p.planMode, manual_plan: p.manualPlan,
  training_extra: p.trainingExtra, archived: p.archived,
});

type Result<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
async function must<T>(q: Result<T>): Promise<T | null> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
/** La API devuelve como mucho 1000 filas por consulta. */
async function all<T>(page: (from: number, to: number) => Result<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += PAGE) {
    const rows = (await must(page(i, i + PAGE - 1))) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Datos del hogar en Supabase. Los permisos por hogar los aplica la base de datos. */
export function createCloudRepo(db: SupabaseClient): Repo {
  return {
    kind: 'cloud',
    async load(): Promise<Base> {
      const [people, weights, foods, training] = await Promise.all([
        all<PersonRow>((a, b) => db.from('people').select('*').order('created_at').order('id').range(a, b)),
        all<{ person_id: string; date: string; kg: number }>((a, b) =>
          db.from('weight_logs').select('person_id,date,kg').order('date').order('person_id').range(a, b)),
        all<{ id: string; data: Food }>((a, b) => db.from('foods').select('id,data').order('id').range(a, b)),
        all<{ person_id: string; date: string }>((a, b) =>
          db.from('training_days').select('person_id,date').order('date').order('person_id').range(a, b)),
      ]);
      return {
        ...emptyBase(),
        people: people.map(fromRow),
        weights: weights.map((w) => ({ personId: w.person_id, date: w.date, kg: Number(w.kg) })),
        foods: foods.map((f) => ({ ...f.data, id: f.id })),
        training: training.map((t) => ({ personId: t.person_id, date: t.date })),
      };
    },
    loadMeals: (from, to) =>
      all<MealLog>((a, b) =>
        db.from('meal_logs').select('date,meal,data,snapshot').gte('date', from).lte('date', to)
          .order('date').order('meal').range(a, b)),
    async savePerson(p) {
      await must(db.from('people').upsert(toRow(p)));
    },
    async saveWeight(w) {
      await must(db.from('weight_logs').upsert(
        { person_id: w.personId, date: w.date, kg: w.kg }, { onConflict: 'person_id,date' }));
    },
    async deleteWeight(personId, date) {
      await must(db.from('weight_logs').delete().eq('person_id', personId).eq('date', date));
    },
    async setTraining(t, on) {
      if (on)
        await must(db.from('training_days').upsert(
          { person_id: t.personId, date: t.date }, { onConflict: 'person_id,date', ignoreDuplicates: true }));
      else await must(db.from('training_days').delete().eq('person_id', t.personId).eq('date', t.date));
    },
    async saveFood(f) {
      await must(db.from('foods').upsert({ id: f.id, data: f }));
    },
    async saveMeal(m) {
      await must(db.from('meal_logs').upsert(
        { ...m, updated_at: new Date().toISOString() }, { onConflict: 'household_id,date,meal' }));
    },
    async deleteMeal(date, meal) {
      await must(db.from('meal_logs').delete().eq('date', date).eq('meal', meal));
    },
  };
}
