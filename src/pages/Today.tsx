import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FoodPicker } from '../components/FoodPicker';
import { PersonCard } from '../components/PersonCard';
import { Dot, PersonSwitch } from '../components/ui';
import { buildSnapshot, mealResults, planFor } from '../day';
import { GROUP_NAME, GROUP_SHORT, MEALS } from '../lib/constants';
import { addDays, longDate, today } from '../lib/dates';
import { editPlates, sameSelection } from '../lib/plates';
import { emptyMeal, fraction, quantity, selectionCount, selectionFor, summaryText, visibleGroups } from '../lib/portions';
import type { Group, MealData, MealId, Selection } from '../lib/types';
import { useStore } from '../store';

const mealByHour = (): MealId => {
  const h = new Date().getHours();
  return h < 11 ? 'des' : h < 16 ? 'alm' : h < 19 ? 'mer' : 'cen';
};
/** A quién se está viendo, recordado en este dispositivo. */
const WHO = 'raciones-ui:quien';

export function Today() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const asked = params.get('fecha');
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today();
  // en la dirección, para que recargar no cambie de comida
  const go = (next: { date?: string; meal?: MealId }) => {
    const d = next.date ?? date;
    setParams({ ...(d === today() ? {} : { fecha: d }), comida: next.meal ?? meal }, { replace: true });
  };
  const [byHour] = useState(mealByHour);
  const meal = MEALS.find((m) => m.id === params.get('comida'))?.id ?? byHour;
  const [chosen, setChosen] = useState(() => localStorage.getItem(WHO));
  const [picking, setPicking] = useState<{ group: Group; who: string | null } | null>(null);
  const [message, setMessage] = useState('');

  // El peso y el entreno cambian cantidades ya guardadas de ese día: se rehacen.
  const refresh = useRef<string | null>(null);
  useEffect(() => {
    const id = refresh.current;
    if (!id) return;
    refresh.current = null;
    for (const m of MEALS) {
      const log = s.meal(date, m.id);
      if (!log) continue;
      const snapshot = buildSnapshot(s, date, m.id, log.data);
      if (JSON.stringify(snapshot) !== JSON.stringify(log.snapshot)) s.saveMeal({ ...log, snapshot }, [id]);
    }
  }, [s, date]);

  const people = s.activePeople;
  if (!people.length)
    return (
      <div className="card text-center">
        <h1>Empieza por las personas</h1>
        <p className="my-3 text-muted">Registra a quienes comen en casa y la app calcula cuánto le toca a cada quien.</p>
        <Link className="btn" to="/personas?nueva=1">Agregar persona</Link>
      </div>
    );

  const everyone = people.map((p) => p.id);
  const person = people.length > 1 ? people.find((p) => p.id === chosen) : undefined;
  const viewed = person ? [person] : people;
  const choose = (id: string | null) => {
    setChosen(id);
    if (id) localStorage.setItem(WHO, id);
    else localStorage.removeItem(WHO);
  };

  const data = s.meal(date, meal)?.data ?? emptyMeal();
  const plate = (id: string) => selectionFor(data, id);
  const isAbsent = (id: string) => data.absent.includes(id);
  const eating = viewed.filter((p) => !isAbsent(p.id));
  const results = mealResults(s, date, meal, data).filter((r) => eating.includes(r.person));
  const groups = visibleGroups(meal, results.map((r) => r.day));

  const save = (next: MealData, touched: string[]) =>
    s.saveMeal({ date, meal, data: next, snapshot: buildSnapshot(s, date, meal, next) }, touched);
  /** who null: el cambio es para todos */
  const edit = (who: string | null, fn: (sel: Selection, id: string) => Selection) => {
    const ids = who ? [who] : everyone;
    save(editPlates(data, everyone, ids, fn), ids);
  };
  const setPicks = (who: string | null, g: Group, fn: (picks: NonNullable<Selection[Group]>) => NonNullable<Selection[Group]>) =>
    edit(who, (sel) => {
      const { [g]: picks = [], ...rest } = sel;
      const next = fn(picks);
      return next.length ? { ...rest, [g]: next } : rest;
    });
  const has = (id: string, g: Group, food: string) => plate(id)[g]?.some((p) => p.id === food) ?? false;
  const remove = (who: string | null, g: Group, food: string) => setPicks(who, g, (picks) => picks.filter((p) => p.id !== food));
  const toggle = (who: string | null, g: Group, food: string) => {
    const targets = who ? [who] : everyone.filter((id) => !isAbsent(id));
    if (targets.every((id) => has(id, g, food))) remove(who, g, food);
    else setPicks(who, g, (picks) => (picks.some((p) => p.id === food) ? picks : [...picks, { id: food, parts: 1 }]));
  };
  const toggleEating = (id: string) =>
    save({ ...data, absent: isAbsent(id) ? data.absent.filter((x) => x !== id) : [...data.absent, id] }, [id]);

  const empty = eating.every((p) => selectionCount(plate(p.id)) === 0);
  const previous = [1, 2, 3, 4, 5, 6, 7]
    .map((n) => s.meal(addDays(date, -n), meal))
    .find((m) => m && eating.some((p) => selectionCount(selectionFor(m.data, p.id)) > 0));
  const others = person
    ? people.filter((p) => p !== person && !isAbsent(p.id) && selectionCount(plate(p.id)) > 0 && !sameSelection(plate(p.id), plate(person.id)))
    : [];

  const dayMeals = MEALS.map((m) => {
    const d = s.meal(date, m.id)?.data;
    const snapshot = d ? buildSnapshot(s, date, m.id, d) : { people: [] };
    const shown = { people: snapshot.people.filter((x) => viewed.some((p) => p.id === x.id)) };
    const expected = viewed.filter((p) => !d?.absent.includes(p.id));
    const missing = expected.filter((p) => !shown.people.some((x) => x.id === p.id));
    const status = !expected.length ? 'fuera de casa' : missing.length === expected.length ? 'sin elegir'
      : !missing.length ? 'elegida' : missing.length === 1 ? `falta ${missing[0].name}` : `faltan ${missing.length}`;
    return { meal: m.id, n: m.n, snapshot: shown, status };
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
        <button className="step" aria-label="Día anterior" onClick={() => go({ date: addDays(date, -1) })}>‹</button>
        <div className="text-center">
          <h1 className="first-letter:uppercase">{longDate(date)}</h1>
          {date !== today() && <button className="btn-text min-h-8 text-sm" onClick={() => go({ date: today() })}>Volver a hoy</button>}
        </div>
        <button className="step" aria-label="Día siguiente" disabled={date >= addDays(today(), 60)} onClick={() => go({ date: addDays(date, 1) })}>›</button>
      </div>

      {people.length > 1 && <PersonSwitch label="Ver a" people={people} value={person?.id ?? null} onChange={choose} />}

      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {viewed.map((p) => (
          <PersonCard
            key={p.id} person={p} date={date} compact={viewed.length > 1} day={planFor(s, p, date)}
            onWeight={(kg) => { refresh.current = p.id; s.saveWeight({ personId: p.id, date, kg }); }}
            onTraining={(on) => { refresh.current = p.id; s.setTraining(p.id, date, on); }}
          />
        ))}
      </div>

      <div role="tablist" aria-label="Comidas" className="grid grid-cols-4 gap-1.5">
        {dayMeals.map((m) => {
          const on = m.meal === meal;
          return (
            <button key={m.meal} role="tab" aria-selected={on} className={`min-h-13 min-w-0 rounded-xl border-[1.5px] px-1 text-[13px] font-bold sm:text-sm ${on ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`} onClick={() => go({ meal: m.meal })}>
              {m.n}
              <span className={`block truncate text-[11px] font-medium ${on ? 'text-[#d9eee1]' : 'text-muted'}`}>{m.status}</span>
            </button>
          );
        })}
      </div>

      {person && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={`chip ${isAbsent(person.id) ? 'chip-on' : ''}`} aria-pressed={isAbsent(person.id)} onClick={() => toggleEating(person.id)}>
            {isAbsent(person.id) && <span aria-hidden>✓</span>}No come en casa
          </button>
          {!isAbsent(person.id) && others.map((o) => (
            <button key={o.id} className="chip" onClick={() => edit(person.id, () => plate(o.id))}><Dot color={o.color} />Lo mismo que {o.name}</button>
          ))}
        </div>
      )}
      {!person && people.some((p) => isAbsent(p.id)) && (
        <p className="text-sm text-muted">No come en casa: {people.filter((p) => isAbsent(p.id)).map((p) => p.name).join(', ')}.</p>
      )}
      {previous && empty && eating.length > 0 && (
        <button className="btn-ghost" onClick={() => edit(person?.id ?? null, (_, id) => selectionFor(previous.data, id))}>
          Repetir lo de {longDate(previous.date).toLowerCase()}
        </button>
      )}

      {results.length === 0 && eating.length > 0 && <p className="card text-muted">Falta cargar un plan para calcular esta comida. Puedes hacerlo en Personas.</p>}

      {groups.map((g) => {
        const foods = [...new Set(eating.flatMap((p) => (plate(p.id)[g] ?? []).map((x) => x.id)))];
        const without = foods.length ? results.filter((r) => !plate(r.person.id)[g]?.length && (r.meal.planned[g] ?? 0) > 0) : [];
        // las partes se ajustan juntas solo si todos llevan lo mismo en este grupo
        const model = plate(eating[0]?.id ?? '')[g] ?? [];
        const alike = eating.every((p) => sameSelection({ [g]: plate(p.id)[g] ?? [] }, { [g]: model }));
        const sum = model.reduce((t, p) => t + p.parts, 0);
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
          if (!foods.length && results.some((r) => !r.day.plan.mer.A)) hints.push('Es opcional: si eligen uno, ocupa el lugar de 1 fruta.');
        }
        if (g === 'L' && meal === 'des' && results.some((r) => r.day.dairySwap || !r.day.plan.des.L)) hints.push('En el desayuno, el yogurt o la leche ocupa el lugar de 1 proteína.');
        return (
          <section key={g} className="card" aria-label={GROUP_NAME[g]}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2>{GROUP_NAME[g]}</h2>
                <p className="flex flex-wrap gap-x-3 text-[13px] text-muted">
                  {person ? results.map((r) => <span key={r.person.id}><b className="text-ink">{fraction(r.meal.rations[g] ?? 0)}</b> {(r.meal.rations[g] ?? 0) > 1 ? 'raciones' : 'ración'}</span>) : results.map((r) => (
                    <span key={r.person.id} className="inline-flex items-center gap-1"><Dot color={r.person.color} />{r.person.name} <b className="text-ink">{fraction(r.meal.rations[g] ?? 0)}</b></span>
                  ))}
                </p>
              </div>
              <button className="btn-ghost shrink-0 px-3 text-sm" aria-label={`${foods.length ? 'Cambiar' : 'Elegir'} ${GROUP_NAME[g]}`} onClick={() => setPicking({ group: g, who: person?.id ?? null })}>{foods.length ? 'Cambiar' : 'Elegir'}</button>
            </div>
            {foods.map((id) => {
              const food = s.index.get(id);
              if (!food) return null;
              const lines = results.flatMap((r) => {
                const line = r.meal.lines.find((l) => l.group === g && l.food.id === id);
                return line ? [{ person: r.person, line }] : [];
              });
              const total = quantity(food, lines.reduce((t, l) => t + l.line.rations, 0));
              const parts = alike && model.length > 1 ? model.find((p) => p.id === id)!.parts : null;
              const setParts = (d: number) => setPicks(person?.id ?? null, g, (picks) => picks.map((x) => (x.id === id ? { ...x, parts: Math.min(9, Math.max(1, x.parts + d)) } : x)));
              return (
                <div key={id} className="mt-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-32 flex-1">
                      <p className="font-bold">{food.n}</p>
                      {food.note && <p className="text-xs text-muted">{food.note}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      {parts !== null && (
                        <>
                          <button className="step" aria-label={`Menos ${food.n}`} disabled={parts <= 1} onClick={() => setParts(-1)}>−</button>
                          <span className="min-w-16 text-center text-xs text-muted"><b className="text-ink">{parts} {parts > 1 ? 'partes' : 'parte'}</b><br />{Math.round((parts / sum) * 100)}%</span>
                          <button className="step" aria-label={`Más ${food.n}`} disabled={parts >= 9} onClick={() => setParts(1)}>+</button>
                        </>
                      )}
                      <button className="step bg-transparent text-muted" aria-label={`Quitar ${food.n}`} onClick={() => remove(person?.id ?? null, g, id)}>×</button>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
                    {lines.map(({ person: p, line }) => (
                      <div key={p.id} className="rounded-xl border-l-4 bg-page px-2.5 py-2" style={{ borderColor: p.color }}>
                        {!person && <p className="text-xs text-muted">{p.name}</p>}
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
            {without.map((r) => (
              <button key={r.person.id} className="btn-text mt-2 text-sm" onClick={() => setPicking({ group: g, who: r.person.id })}><Dot color={r.person.color} />+ Elegir {GROUP_SHORT[g]} para {r.person.name}</button>
            ))}
            {hints.map((h) => <p key={h} className="hint mt-3">{h}</p>)}
            {g === 'V' && <p className="mt-3 text-[13px] text-muted">Además, vegetales crudos de hoja y agua a gusto. <Link className="font-semibold text-brand underline" to="/alimentos?ver=libres">Ver los libres</Link></p>}
          </section>
        );
      })}

      <section className="card">
        <h2>Resumen del día{person && ` de ${person.name}`}</h2>
        <p className="my-2 text-sm whitespace-pre-wrap">{text || 'Todavía no hay nada elegido.'}</p>
        {text && <button className="btn" onClick={() => void share()}>Compartir o copiar</button>}
        <span role="status" className="ml-2 text-sm text-muted">{message}</span>
      </section>

      {picking && (
        <FoodPicker
          group={picking.group} who={picking.who} people={people.filter((p) => !isAbsent(p.id))}
          has={(id, food) => has(id, picking.group, food)}
          onWho={(who) => setPicking({ ...picking, who })}
          onToggle={(food) => toggle(picking.who, picking.group, food)} onClose={() => setPicking(null)}
        />
      )}
    </div>
  );
}
