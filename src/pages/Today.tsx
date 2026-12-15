import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FoodPicker } from '../components/FoodPicker';
import { PersonCard } from '../components/PersonCard';
import { Dot, Segmented } from '../components/ui';
import { buildSnapshot, mealResults, planFor } from '../day';
import { GROUP_NAME, GROUP_SHORT, MEALS } from '../lib/constants';
import { addDays, longDate, today } from '../lib/dates';
import { emptyMeal, fraction, quantity, selectionCount, selectionFor, summaryText, visibleGroups } from '../lib/portions';
import type { Group, MealData, MealId, Pick, Selection } from '../lib/types';
import { useStore } from '../store';

const mealByHour = (): MealId => {
  const h = new Date().getHours();
  return h < 11 ? 'des' : h < 16 ? 'alm' : h < 19 ? 'mer' : 'cen';
};

export function Today() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const asked = params.get('fecha');
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today();
  const goTo = (d: string) => setParams(d === today() ? {} : { fecha: d }, { replace: true });
  const [meal, setMeal] = useState<MealId>(mealByHour);
  const [who, setWho] = useState('');
  const [picking, setPicking] = useState<Group | null>(null);
  const [message, setMessage] = useState('');

  // El peso y el entreno cambian cantidades ya guardadas de ese día: se rehacen.
  const refresh = useRef(false);
  useEffect(() => {
    if (!refresh.current) return;
    refresh.current = false;
    for (const m of MEALS) {
      const log = s.meal(date, m.id);
      if (!log) continue;
      const snapshot = buildSnapshot(s, date, m.id, log.data);
      if (JSON.stringify(snapshot) !== JSON.stringify(log.snapshot)) s.saveMeal({ ...log, snapshot });
    }
  }, [s, date]);

  if (!s.activePeople.length)
    return (
      <div className="card text-center">
        <h1>Empieza por las personas</h1>
        <p className="my-3 text-muted">Registra a quienes comen en casa y la app calcula cuánto le toca a cada quien.</p>
        <Link className="btn" to="/personas?nueva=1">Agregar persona</Link>
      </div>
    );

  const data = s.meal(date, meal)?.data ?? emptyMeal();
  const eating = s.activePeople.filter((p) => !data.absent.includes(p.id));
  const editing = eating.find((p) => p.id === who) ?? eating[0];
  const separate = data.mode === 'separate' && eating.length > 1;
  const results = mealResults(s, date, meal, data).filter((r) => !separate || r.person.id === editing?.id);
  const selection: Selection = data.mode === 'separate' ? (editing ? selectionFor(data, editing.id) : {}) : data.shared;
  const groups = visibleGroups(meal, results.map((r) => r.day));

  const save = (next: MealData) => s.saveMeal({ date, meal, data: next, snapshot: buildSnapshot(s, date, meal, next) });
  const setPicks = (g: Group, picks: Pick[]) => {
    const sel = { ...selection, [g]: picks };
    if (!picks.length) delete sel[g];
    save(data.mode === 'separate' && editing ? { ...data, byPerson: { ...data.byPerson, [editing.id]: sel } } : { ...data, shared: sel });
  };
  const toggle = (g: Group, id: string) => {
    const cur = selection[g] ?? [];
    setPicks(g, cur.some((p) => p.id === id) ? cur.filter((p) => p.id !== id) : [...cur, { id, parts: 1 }]);
  };
  const setMode = (mode: MealData['mode']) => {
    if (mode === data.mode) return;
    // al separar, cada quien arranca con lo que ya estaba elegido
    if (mode === 'separate') save({ ...data, mode, byPerson: Object.fromEntries(s.activePeople.map((p) => [p.id, data.byPerson[p.id] ?? data.shared])) });
    else save({ ...data, mode });
  };
  const toggleEating = (id: string) =>
    save({ ...data, absent: data.absent.includes(id) ? data.absent.filter((x) => x !== id) : [...data.absent, id] });

  const previous = [1, 2, 3, 4, 5, 6, 7].map((n) => s.meal(addDays(date, -n), meal)).find((m) => m && selectionCount(m.data.shared) + Object.values(m.data.byPerson).reduce((t, x) => t + selectionCount(x), 0) > 0);

  const dayMeals = MEALS.map((m) => {
    const d = s.meal(date, m.id)?.data;
    return { meal: m.id, snapshot: d ? buildSnapshot(s, date, m.id, d) : { people: [] } };
  });
  const text = summaryText(dayMeals);
  const share = async () => {
    const full = `${longDate(date)}\n\n${text}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text: full });
      else {
        await navigator.clipboard.writeText(full);
        setMessage('Copiado.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage('No se pudo copiar. Selecciona el texto y cópialo a mano.');
    }
    setTimeout(() => setMessage(''), 3000);
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex items-center justify-between gap-2">
        <button className="step" aria-label="Día anterior" onClick={() => goTo(addDays(date, -1))}>‹</button>
        <div className="text-center">
          <h1 className="first-letter:uppercase">{longDate(date)}</h1>
          {date !== today() && <button className="btn-text min-h-8 text-sm" onClick={() => goTo(today())}>Volver a hoy</button>}
        </div>
        <button className="step" aria-label="Día siguiente" disabled={date >= addDays(today(), 60)} onClick={() => goTo(addDays(date, 1))}>›</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {s.activePeople.map((p) => (
          <PersonCard
            key={p.id} person={p} date={date} day={planFor(s, p, date)}
            onWeight={(kg) => { refresh.current = true; s.saveWeight({ personId: p.id, date, kg }); }}
            onTraining={(on) => { refresh.current = true; s.setTraining(p.id, date, on); }}
          />
        ))}
      </div>

      <div role="tablist" aria-label="Comidas" className="grid grid-cols-4 gap-1.5">
        {MEALS.map((m) => {
          const on = m.id === meal;
          const n = dayMeals.find((x) => x.meal === m.id)!.snapshot.people.length;
          return (
            <button key={m.id} role="tab" aria-selected={on} className={`min-h-13 rounded-xl border-[1.5px] px-1 text-[13px] font-bold sm:text-sm ${on ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`} onClick={() => setMeal(m.id)}>
              {m.n}
              <span className={`block text-[11px] font-medium ${on ? 'text-[#d9eee1]' : 'text-muted'}`}>{n ? 'elegida' : 'sin elegir'}</span>
            </button>
          );
        })}
      </div>

      {s.activePeople.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Comen:</span>
          {s.activePeople.map((p) => {
            const on = !data.absent.includes(p.id);
            return (
              <button key={p.id} className={`chip ${on ? '' : 'opacity-60'}`} aria-pressed={on} onClick={() => toggleEating(p.id)}>
                <Dot color={on ? p.color : '#c3cfc8'} />{on ? p.name : <s>{p.name}</s>}
              </button>
            );
          })}
          {eating.length > 1 && (
            <Segmented label="Qué comen" value={data.mode} onChange={setMode} options={[{ value: 'shared', label: 'Lo mismo' }, { value: 'separate', label: 'Cada quien lo suyo' }]} />
          )}
        </div>
      )}
      {separate && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Plato de">
          {eating.map((p) => (
            <button key={p.id} className={`chip ${p.id === editing?.id ? 'chip-on' : ''}`} aria-pressed={p.id === editing?.id} onClick={() => setWho(p.id)}>
              <Dot color={p.color} />Plato de {p.name}
            </button>
          ))}
        </div>
      )}
      {previous && selectionCount(selection) === 0 && (
        <button className="btn-ghost" onClick={() => save({ ...previous.data, absent: previous.data.absent })}>
          Repetir lo de {longDate(previous.date).toLowerCase()}
        </button>
      )}

      {results.length === 0 && <p className="card text-muted">{eating.length ? 'Falta cargar un plan para calcular esta comida. Puedes hacerlo en Personas.' : 'Nadie come esta comida en casa.'}</p>}

      {groups.map((g) => {
        const picks = selection[g] ?? [];
        const sum = picks.reduce((t, p) => t + p.parts, 0);
        const hints: string[] = [];
        const reduced = results.some((r) => (r.meal.planned[g] ?? 0) > (r.meal.rations[g] ?? 0));
        if (g === 'C' && reduced) hints.push('Otro alimento de esta comida ya aporta proteína, así que la carne bajó un poco.');
        if (g === 'G' && reduced) hints.push('Otro alimento de esta comida ya trae grasa, así que la grasa bajó.');
        const over = results.filter((r) => (r.meal.excess[g] ?? 0) >= 0.25);
        if (over.length)
          hints.push(`Lo elegido trae más ${GROUP_SHORT[g]} que la de esta comida (${over.map((r) => `${r.person.name} +${fraction(r.meal.excess[g]!)}`).join(', ')}). ${g === 'G' ? 'Usen menos aceite en las otras comidas o mézclenlo con otra opción.' : 'Mézclenlo con otra opción.'}`);
        if (g === 'A' && meal === 'mer') {
          if (results.some((r) => r.day.trained && r.person.trainingExtra)) hints.push('Incluye el almidón extra por entreno: mejor antes de entrenar.');
          if (results.some((r) => r.day.snackSwap)) hints.push('Sin entreno, este almidón ocupa el lugar de 1 fruta.');
          if (!picks.length && results.some((r) => !r.day.plan.mer.A)) hints.push('Es opcional: si eligen uno, ocupa el lugar de 1 fruta.');
        }
        if (g === 'L' && meal === 'des' && results.some((r) => r.day.dairySwap || !r.day.plan.des.L)) hints.push('En el desayuno, el yogurt o la leche ocupa el lugar de 1 proteína.');
        return (
          <section key={g} className="card" aria-label={GROUP_NAME[g]}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2>{GROUP_NAME[g]}</h2>
                <p className="flex flex-wrap gap-x-3 text-[13px] text-muted">
                  {results.map((r) => (
                    <span key={r.person.id} className="inline-flex items-center gap-1"><Dot color={r.person.color} />{r.person.name} <b className="text-ink">{fraction(r.meal.rations[g] ?? 0)}</b></span>
                  ))}
                </p>
              </div>
              <button className="btn-ghost shrink-0 px-3 text-sm" aria-label={`${picks.length ? 'Cambiar' : 'Elegir'} ${GROUP_NAME[g]}`} onClick={() => setPicking(g)}>{picks.length ? 'Cambiar' : 'Elegir'}</button>
            </div>
            {picks.map((p) => {
              const food = s.index.get(p.id);
              if (!food) return null;
              const lines = results.map((r) => ({ person: r.person, line: r.meal.lines.find((l) => l.group === g && l.food.id === p.id)! }));
              const total = quantity(food, lines.reduce((t, l) => t + l.line.rations, 0));
              const setParts = (d: number) => setPicks(g, picks.map((x) => (x.id === p.id ? { ...x, parts: Math.min(9, Math.max(1, x.parts + d)) } : x)));
              return (
                <div key={p.id} className="mt-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{food.n}</p>
                      {food.note && <p className="text-xs text-muted">{food.note}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      {picks.length > 1 && (
                        <>
                          <button className="step" aria-label={`Menos ${food.n}`} disabled={p.parts <= 1} onClick={() => setParts(-1)}>−</button>
                          <span className="min-w-16 text-center text-xs text-muted"><b className="text-ink">{p.parts} {p.parts > 1 ? 'partes' : 'parte'}</b><br />{Math.round((p.parts / sum) * 100)}%</span>
                          <button className="step" aria-label={`Más ${food.n}`} disabled={p.parts >= 9} onClick={() => setParts(1)}>+</button>
                        </>
                      )}
                      <button className="step bg-transparent text-muted" aria-label={`Quitar ${food.n}`} onClick={() => toggle(g, p.id)}>×</button>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
                    {lines.map(({ person, line }) => (
                      <div key={person.id} className="rounded-xl border-l-4 bg-page px-2.5 py-2" style={{ borderColor: person.color }}>
                        <p className="text-xs text-muted">{person.name}</p>
                        <p className="font-extrabold">{line.qty.main}</p>
                        <p className="text-xs text-muted">{line.qty.sub}</p>
                      </div>
                    ))}
                    {lines.length > 1 && (
                      <div className="rounded-xl bg-soft px-2.5 py-2">
                        <p className="text-xs text-muted">Total a cocinar</p>
                        <p className="font-extrabold">{total.main}</p>
                        <p className="text-xs text-muted">{total.sub}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {hints.map((h) => <p key={h} className="hint mt-3">{h}</p>)}
            {g === 'V' && <p className="mt-3 text-[13px] text-muted">Además, vegetales crudos de hoja y agua a gusto. <Link className="font-semibold text-brand underline" to="/alimentos?ver=libres">Ver los libres</Link></p>}
          </section>
        );
      })}

      <section className="card">
        <h2>Resumen del día</h2>
        <p className="my-2 text-sm whitespace-pre-wrap">{text || 'Todavía no hay nada elegido.'}</p>
        {text && <button className="btn" onClick={() => void share()}>Compartir o copiar</button>}
        <span role="status" className="ml-2 text-sm text-muted">{message}</span>
      </section>

      {picking && (
        <FoodPicker
          group={picking} selected={(selection[picking] ?? []).map((p) => p.id)}
          onToggle={(id) => toggle(picking, id)} onClose={() => setPicking(null)}
        />
      )}
    </div>
  );
}
