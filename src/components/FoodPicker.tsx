import { useMemo, useState } from 'react';
import { GROUP_NAME } from '../lib/constants';
import { searchFoods } from '../lib/portions';
import type { Group, Person } from '../lib/types';
import { useStore } from '../store';
import { FoodForm } from './FoodForm';
import { Dot, Modal, PersonSwitch } from './ui';

interface Props {
  group: Group;
  /** quienes comen; `who` null elige para todos */
  people: Person[];
  who: string | null;
  has: (personId: string, foodId: string) => boolean;
  onWho: (who: string | null) => void;
  onToggle: (foodId: string) => void;
  onClose: () => void;
}

/** Elegir uno o varios alimentos de un grupo. Lo más usado sale primero. */
export function FoodPicker({ group, people, who, has, onWho, onToggle, onClose }: Props) {
  const targets = people.filter((p) => !who || p.id === who);
  const isOn = (food: string) => targets.every((p) => has(p.id, food));
  const s = useStore();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  // el orden se fija al abrir para que los botones no se muevan mientras se elige
  const [usage] = useState(() => {
    const count = new Map<string, number>();
    for (const m of Object.values(s.meals))
      for (const sel of [m.data.shared, ...Object.values(m.data.byPerson)])
        for (const p of sel[group] ?? []) count.set(p.id, (count.get(p.id) ?? 0) + 1);
    return count;
  });
  const inGroup = useMemo(() => s.catalog.filter((f) => f.group === group), [s.catalog, group]);
  const found = useMemo(
    () => searchFoods(inGroup, q).toSorted((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0)),
    [inGroup, q, usage],
  );
  const elsewhere = q.trim() ? searchFoods(s.catalog.filter((f) => f.group !== group), q).slice(0, 4) : [];

  if (creating)
    return (
      <FoodForm
        initial={{ n: q.trim(), group }}
        onClose={() => setCreating(false)}
        onSaved={(f) => {
          if (f.group === group && !isOn(f.id)) onToggle(f.id);
          setCreating(false);
          setQ('');
        }}
      />
    );

  return (
    <Modal
      title={GROUP_NAME[group]}
      onClose={onClose}
      footer={
        <>
          <button className="btn-text mr-auto" onClick={() => setCreating(true)}>+ Alimento nuevo</button>
          <button className="btn" onClick={onClose}>Listo</button>
        </>
      }
    >
      {people.length > 1 && <div className="mb-3"><PersonSwitch label="Para" people={people} value={who} onChange={onWho} /></div>}
      <input className="input mb-3" type="search" placeholder="Buscar…" aria-label="Buscar alimento" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {found.map((f) => {
          const on = isOn(f.id);
          // en «Todos», marca de quién es lo que solo lleva alguien
          const some = on ? [] : targets.filter((p) => has(p.id, f.id));
          return (
            <button key={f.id} className={`chip ${on ? 'chip-on' : ''}`} aria-pressed={on} onClick={() => onToggle(f.id)}>
              {on && <span aria-hidden>✓</span>}
              {some.map((p) => <span key={p.id}><Dot color={p.color} /><span className="sr-only">{p.name}: </span></span>)}
              {f.n}
            </button>
          );
        })}
      </div>
      {!found.length && <p className="text-muted">No está en {GROUP_NAME[group].toLowerCase()}.</p>}
      {elsewhere.length > 0 && (
        <p className="hint mt-3">
          En otros grupos: {elsewhere.map((f) => `${f.n} (${GROUP_NAME[f.group].toLowerCase()})`).join(', ')}.
        </p>
      )}
    </Modal>
  );
}
