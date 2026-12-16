import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Base, Repo } from './data/repo';
import { SaveQueue } from './data/saveQueue';
import { CATALOG } from './lib/catalog';
import { addDays, today } from './lib/dates';
import { mergeMeal } from './lib/plates';
import { isMealEmpty } from './lib/portions';
import type { Food, MealId, MealLog, Person, WeightLog } from './lib/types';

/** Días de comidas que se cargan al abrir. */
const WINDOW = 45;
const mealKey = (date: string, meal: MealId) => `${date}|${meal}`;

interface State extends Base {
  meals: Record<string, MealLog>;
  mealsFrom: string;
}

interface Store extends State {
  kind: Repo['kind'];
  repo: Repo;
  /** datos guardados en el dispositivo porque no hubo conexión */
  stale: boolean;
  saving: { pending: number; error: string | null };
  catalog: Food[];
  index: Map<string, Food>;
  activePeople: Person[];
  meal(date: string, meal: MealId): MealLog | undefined;
  weightOn(p: Person, date: string): number;
  trained(personId: string, date: string): boolean;
  reload(): Promise<void>;
  loadOlder(): Promise<void>;
  retry(): void;
  savePerson(p: Person): void;
  saveWeight(w: WeightLog): void;
  deleteWeight(personId: string, date: string): void;
  setTraining(personId: string, date: string, on: boolean): void;
  saveFood(f: Food): void;
  /** `touched`: personas cuyo plato cambió; las demás conservan lo que haya guardado */
  saveMeal(m: MealLog, touched: string[]): void;
}

const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('Falta StoreProvider');
  return s;
}

const toMap = (list: MealLog[]) => Object.fromEntries(list.map((m) => [mealKey(m.date, m.meal), m]));

export const cacheKey = (userId: string) => `mis-raciones:cache:${userId}`;

export function StoreProvider({ repo, userId, children }: { repo: Repo; userId: string | null; children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [stale, setStale] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState<Store['saving']>({ pending: 0, error: null });
  const queueRef = useRef<SaveQueue>(null);
  queueRef.current ??= new SaveQueue(setSaving);
  const queue = queueRef.current;
  const edits = useRef(0);
  const unsavedMeals = useRef(new Map<string, { log: MealLog; touched: Set<string> }>());
  const from = useRef(addDays(today(), -WINDOW));
  const cache = userId ? cacheKey(userId) : null;

  const reload = useCallback(async () => {
    if (queue.size) return;
    const before = edits.current;
    try {
      const [base, meals] = await Promise.all([repo.load(), repo.loadMeals(from.current, addDays(today(), 60))]);
      // si alguien tocó algo mientras cargaba, lo local es más nuevo
      if (edits.current !== before) return;
      setState({ ...base, meals: toMap(meals), mealsFrom: from.current });
      setStale(false);
      setLoadError(null);
    } catch (e) {
      const saved = cache && localStorage.getItem(cache);
      setState((s) => s ?? (saved ? (JSON.parse(saved) as State) : null));
      setStale(true);
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [repo, queue, cache]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // otra persona del hogar pudo cambiar algo: se actualiza al volver a la app
  useEffect(() => {
    if (repo.kind !== 'cloud') return;
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      if (queue.size) void queue.run();
      else void reload();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [repo, queue, reload]);

  useEffect(() => {
    if (cache && state && !stale) localStorage.setItem(cache, JSON.stringify(state));
  }, [cache, state, stale]);

  useEffect(() => {
    if (!saving.pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving.pending]);

  const store = useMemo<Store | null>(() => {
    if (!state) return null;
    const edit = (key: string, fn: (s: State) => State, job: () => Promise<void>) => {
      edits.current++;
      setState((s) => (s ? fn(s) : s));
      queue.add(key, job);
    };
    const custom = state.foods.map((f) => ({ ...f, custom: true }));
    const index = new Map([...CATALOG, ...custom].map((f) => [f.id, f]));
    const byPerson = new Map<string, WeightLog[]>();
    for (const w of [...state.weights].sort((a, b) => a.date.localeCompare(b.date)))
      byPerson.set(w.personId, [...(byPerson.get(w.personId) ?? []), w]);
    const trainedSet = new Set(state.training.map((t) => `${t.personId}|${t.date}`));
    const replace = <T,>(list: T[], item: T, same: (x: T) => boolean) =>
      list.some(same) ? list.map((x) => (same(x) ? item : x)) : [...list, item];

    return {
      ...state,
      kind: repo.kind,
      repo,
      stale,
      saving,
      index,
      catalog: [...custom.filter((f) => !f.archived), ...CATALOG],
      activePeople: state.people.filter((p) => !p.archived),
      meal: (date, meal) => state.meals[mealKey(date, meal)],
      weightOn: (p, date) => byPerson.get(p.id)?.findLast((w) => w.date <= date)?.kg ?? p.startKg,
      trained: (id, date) => trainedSet.has(`${id}|${date}`),
      reload,
      loadOlder: async () => {
        const to = addDays(from.current, -1);
        const next = addDays(from.current, -90);
        const older = await repo.loadMeals(next, to);
        from.current = next;
        setState((s) => s && { ...s, meals: { ...toMap(older), ...s.meals }, mealsFrom: next });
      },
      retry: () => void (queue.size ? queue.run() : reload()),
      savePerson: (p) =>
        edit(`person|${p.id}`, (s) => ({ ...s, people: replace(s.people, p, (x) => x.id === p.id) }), () => repo.savePerson(p)),
      saveWeight: (w) =>
        edit(
          `weight|${w.personId}|${w.date}`,
          (s) => ({ ...s, weights: replace(s.weights, w, (x) => x.personId === w.personId && x.date === w.date) }),
          () => repo.saveWeight(w),
        ),
      deleteWeight: (id, date) =>
        edit(
          `weight|${id}|${date}`,
          (s) => ({ ...s, weights: s.weights.filter((x) => !(x.personId === id && x.date === date)) }),
          () => repo.deleteWeight(id, date),
        ),
      setTraining: (id, date, on) =>
        edit(
          `training|${id}|${date}`,
          (s) => {
            const rest = s.training.filter((t) => !(t.personId === id && t.date === date));
            return { ...s, training: on ? [...rest, { personId: id, date }] : rest };
          },
          () => repo.setTraining({ personId: id, date }, on),
        ),
      saveFood: (f) =>
        edit(`food|${f.id}`, (s) => ({ ...s, foods: replace(s.foods, f, (x) => x.id === f.id) }), () => repo.saveFood(f)),
      saveMeal: (m, touched) => {
        const key = mealKey(m.date, m.meal);
        const isEmpty = (x: MealLog) => isMealEmpty(x.data) && !x.data.absent.length;
        const put = (st: State, x: MealLog) => {
          const meals = { ...st.meals };
          if (isEmpty(x)) delete meals[key];
          else meals[key] = x;
          return { ...st, meals };
        };
        const change = { log: m, touched: new Set([...(unsavedMeals.current.get(key)?.touched ?? []), ...touched]) };
        unsavedMeals.current.set(key, change);
        const ids = state.people.filter((p) => !p.archived).map((p) => p.id);
        edit(`meal|${key}`, (st) => put(st, m), async () => {
          const saved = (await repo.loadMeals(m.date, m.date)).find((x) => x.meal === m.meal);
          const merged = mergeMeal(saved, m, change.touched, ids);
          await (isEmpty(merged) ? repo.deleteMeal(m.date, m.meal) : repo.saveMeal(merged));
          if (unsavedMeals.current.get(key) !== change) return;
          unsavedMeals.current.delete(key);
          if (merged !== m) setState((st) => st && put(st, merged));
        });
      },
    };
  }, [state, stale, saving, repo, queue, reload]);

  if (!store)
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center text-muted">
        {loadError ? (
          <div>
            <p className="mb-3">No se pudieron cargar los datos. Revisa la conexión.</p>
            <button className="btn" onClick={() => void reload()}>Reintentar</button>
          </div>
        ) : (
          <p>Cargando…</p>
        )}
      </div>
    );
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
