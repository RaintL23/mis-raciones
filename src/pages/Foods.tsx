import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FoodForm } from '../components/FoodForm';
import { Dot, Modal, parseNumber, Segmented } from '../components/ui';
import { planFor } from '../day';
import { GROUP_NAME, GROUP_SHORT, GROUPS, MEALS } from '../lib/constants';
import { today } from '../lib/dates';
import { FREE_FOODS, NOT_FREE } from '../lib/freeFoods';
import { decimal, quantity, rationsFromWeight, searchFoods } from '../lib/portions';
import type { Food, Group } from '../lib/types';
import { useStore } from '../store';

const alsoText = (f: Food) =>
  Object.entries(f.also ?? {}).map(([g, n]) => `${decimal(n, 2)} ${GROUP_SHORT[g as Group]}`).join(' y ');

export function Foods() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const view = params.get('ver') === 'libres' ? 'libres' : 'todos';
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Group | null>(null);
  const [open, setOpen] = useState<Food | null>(null);
  const [editing, setEditing] = useState<Partial<Food> | null>(null);
  const found = searchFoods(s.catalog, q).filter((f) => !group || f.group === group);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Alimentos</h1>
        <Segmented label="Ver" value={view} onChange={(v) => setParams(v === 'libres' ? { ver: 'libres' } : {}, { replace: true })} options={[{ value: 'todos', label: 'Por raciones' }, { value: 'libres', label: 'Libres' }]} />
      </div>
      {view === 'libres' ? (
        <>
          <p className="text-muted">Para cuando dé hambre: no se cuentan.</p>
          {FREE_FOODS.map((b) => (
            <section key={b.title} className="card"><h2 className="mb-2">{b.title}</h2><div className="flex flex-wrap gap-1.5">{b.items.map((i) => <span key={i} className="pill text-[13px]">{i}</span>)}</div></section>
          ))}
          <p className="hint">{NOT_FREE}</p>
        </>
      ) : (
        <>
          <input className="input" type="search" placeholder="¿En qué grupo está…? Ej.: remolacha, palta" aria-label="Buscar alimento" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {GROUPS.map((g) => <button key={g} className={`chip ${g === group ? 'chip-on' : ''}`} aria-pressed={g === group} onClick={() => setGroup(g === group ? null : g)}>{GROUP_NAME[g]}</button>)}
          </div>
          <ul className="card divide-y divide-line py-0">
            {found.map((f) => {
              const one = quantity(f, 1);
              return (
                <li key={f.id}>
                  <button className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => setOpen(f)}>
                    <span><b>{f.n}</b>{f.custom && <span className="pill ml-2">propio</span>}<span className="block text-xs text-muted">{GROUP_NAME[f.group]}{f.also && ` · trae ${alsoText(f)}`}</span></span>
                    <span className="shrink-0 text-right text-sm"><b>{one.main}</b><span className="block text-xs text-muted">{one.sub}</span></span>
                  </button>
                </li>
              );
            })}
            {!found.length && <li className="py-4 text-muted">No está en el catálogo. Puedes agregarlo.</li>}
          </ul>
          <div><button className="btn" onClick={() => setEditing({ n: q.trim(), group: group ?? 'A' })}>+ Alimento nuevo</button></div>
        </>
      )}
      {open && (
        <FoodDetail
          food={open} onClose={() => setOpen(null)}
          onEdit={() => { setEditing(open); setOpen(null); }}
          onRemove={() => { if (confirm(`¿Quitar ${open.n} de las listas? El historial no cambia.`)) { s.saveFood({ ...open, archived: true }); setOpen(null); } }}
        />
      )}
      {editing && <FoodForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Equivalencia de un alimento y cuenta al revés: de lo que hay servido a raciones. */
function FoodDetail({ food, onClose, onEdit, onRemove }: { food: Food; onClose: () => void; onEdit: () => void; onRemove: () => void }) {
  const s = useStore();
  const [text, setText] = useState('');
  const [state, setState] = useState<'raw' | 'cooked'>('cooked');
  const weighable = Boolean(food.fixed ?? food.gramsHint ?? food.raw);
  const amount = parseNumber(text);
  const r = amount ? rationsFromWeight(food, amount, food.raw && !food.ck ? 'raw' : state) : null;
  const date = today();
  const one = quantity(food, 1);
  return (
    <Modal title={food.n} onClose={onClose} footer={food.custom ? <><button className="btn-ghost" onClick={onRemove}>Quitar</button><button className="btn" onClick={onEdit}>Editar</button></> : undefined}>
      <div className="grid grid-cols-1 gap-4">
        <p>1 ración de <b>{GROUP_NAME[food.group].toLowerCase()}</b> son <b>{one.main}</b>{one.sub && ` (${one.sub})`}{food.raw && food.m ? `, ${food.m}` : ''}.{food.also && ` Trae además ${alsoText(food)}.`}</p>
        {food.note && <p className="hint">{food.note}</p>}
        {weighable && (
          <div className="rounded-xl border border-line p-3">
            <p className="mb-2 font-bold">¿Cuántas raciones son?</p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="field w-32">Tengo ({food.unit ?? 'g'})<input className="input" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} /></label>
              {food.raw && food.ck && <Segmented label="Estado" value={state} onChange={setState} options={[{ value: 'cooked', label: 'Ya listo' }, { value: 'raw', label: 'Crudo' }]} />}
            </div>
            {r !== null && <p className="mt-2" role="status">Son <b>{decimal(r)} raciones</b> de {GROUP_SHORT[food.group]}.</p>}
          </div>
        )}
        <div>
          <p className="mb-1 font-bold">Lo que le toca hoy a cada quien</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="py-1 pr-2" />{s.activePeople.map((p) => <th key={p.id} className="pr-3"><Dot color={p.color} /> {p.name}</th>)}</tr></thead>
              <tbody>
                {MEALS.map((m) => {
                  const rations = s.activePeople.map((p) => planFor(s, p, date)?.plan[m.id][food.group] ?? 0);
                  if (!rations.some(Boolean)) return null;
                  return <tr key={m.id} className="border-t border-line"><td className="py-1.5 pr-2 text-muted">{m.n}</td>{rations.map((x, i) => { const v = quantity(food, x); return <td key={i} className="pr-3"><b>{v.main}</b> <span className="text-xs text-muted">{v.sub}</span></td>; })}</tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
