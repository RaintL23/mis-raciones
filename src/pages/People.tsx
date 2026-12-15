import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PersonForm } from '../components/PersonForm';
import { Dot } from '../components/ui';
import { ageOn, today } from '../lib/dates';
import { decimal } from '../lib/portions';
import type { Person } from '../lib/types';
import { useStore } from '../store';

export function People() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Person | 'new' | null>(params.has('nueva') ? 'new' : null);
  const archived = s.people.filter((p) => p.archived);
  const close = () => {
    setEditing(null);
    if (params.has('nueva')) setParams({}, { replace: true });
  };
  return (
    <div className="grid grid-cols-1 gap-4">
      <h1>Personas</h1>
      <p className="text-muted">Quienes comen en casa. No hace falta que tengan cuenta.</p>
      {s.activePeople.map((p) => (
        <section key={p.id} className="card flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-ink"><Dot color={p.color} />{p.name}</h2>
            <p className="text-sm text-muted">{ageOn(p.birthDate, today())} años · {decimal(p.heightCm)} cm · {decimal(s.weightOn(p, today()))} kg · {p.planMode === 'manual' ? 'plan del nutricionista' : p.goal === 'lose' ? `bajar a ${decimal(p.goalKg)} kg` : 'mantener'}</p>
          </div>
          <div className="flex gap-1">
            <button className="btn-text" aria-label={`Quitar a ${p.name}`} onClick={() => confirm(`¿Quitar a ${p.name}? Su historial se conserva y puedes volver a activarle.`) && s.savePerson({ ...p, archived: true })}>Quitar</button>
            <button className="btn-ghost" aria-label={`Editar a ${p.name}`} onClick={() => setEditing(p)}>Editar</button>
          </div>
        </section>
      ))}
      <div><button className="btn" onClick={() => setEditing('new')}>+ Agregar persona</button></div>
      {archived.length > 0 && (
        <section><h2 className="mb-2">Fuera de la lista</h2>{archived.map((p) => <p key={p.id} className="flex items-center gap-2"><Dot color={p.color} />{p.name}<button className="btn-text" onClick={() => s.savePerson({ ...p, archived: false })}>Volver a activar</button></p>)}</section>
      )}
      {editing && <PersonForm person={editing === 'new' ? undefined : editing} onClose={close} />}
    </div>
  );
}
