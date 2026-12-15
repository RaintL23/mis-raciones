import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Dot } from '../components/ui';
import { WeightChart } from '../components/WeightChart';
import { MEALS } from '../lib/constants';
import { longDate, shortDate } from '../lib/dates';
import { decimal } from '../lib/portions';
import { useStore } from '../store';

export function History() {
  const s = useStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const days = [...new Set(Object.values(s.meals).filter((m) => m.snapshot.people.length).map((m) => m.date))].sort().reverse();
  const older = async () => {
    setLoading(true);
    setError('');
    try {
      await s.loadOlder();
    } catch {
      setError('No se pudo cargar. Revisa la conexión.');
    }
    setLoading(false);
  };
  return (
    <div className="grid grid-cols-1 gap-4">
      <h1>Historial</h1>
      {s.activePeople.map((p) => {
        const logs = s.weights.filter((w) => w.personId === p.id).toSorted((a, b) => a.date.localeCompare(b.date));
        return (
          <section key={p.id} className="card">
            <h2 className="mb-2 flex items-center gap-2 text-ink"><Dot color={p.color} />Peso de {p.name}</h2>
            {logs.length > 1 ? <WeightChart person={p} logs={logs} /> : <p className="text-sm text-muted">La curva aparece a partir del segundo registro de peso.</p>}
            {logs.length > 0 && (
              <details className="mt-2">
                <summary className="min-h-10 cursor-pointer content-center text-sm font-semibold text-brand">Ver registros</summary>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted"><th className="py-1">Fecha</th><th>Peso</th><th /></tr></thead>
                  <tbody>
                    {logs.toReversed().map((l) => (
                      <tr key={l.date} className="border-t border-line">
                        <td>{shortDate(l.date)} {l.date.slice(0, 4)}</td><td className="font-bold">{decimal(l.kg)} kg</td>
                        <td className="text-right"><button className="btn-text" aria-label={`Borrar el peso del ${shortDate(l.date)}`} onClick={() => confirm('¿Borrar este registro de peso?') && s.deleteWeight(p.id, l.date)}>Borrar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </section>
        );
      })}
      <h2>Comidas</h2>
      {!days.length && <p className="card text-muted">Lo que elijan en Hoy queda guardado aquí, día por día.</p>}
      {days.map((d) => (
        <details key={d} className="card">
          <summary className="cursor-pointer font-bold first-letter:uppercase">
            {longDate(d)}
            <span className="ml-2 text-xs font-medium text-muted">{MEALS.filter((m) => s.meal(d, m.id)?.snapshot.people.length).map((m) => m.n.toLowerCase()).join(', ')}</span>
          </summary>
          {MEALS.map((m) => {
            const snap = s.meal(d, m.id)?.snapshot;
            if (!snap?.people.length) return null;
            return (
              <div key={m.id} className="mt-3">
                <h3 className="font-bold text-brand">{m.n}</h3>
                <div className="grid gap-x-6 sm:grid-cols-2">
                  {snap.people.map((p) => (
                    <div key={p.id} className="mt-1 text-sm">
                      <p className="flex items-center gap-1.5 font-semibold"><Dot color={p.color} />{p.name}</p>
                      <ul>{p.lines.filter((l) => l.main !== '—').map((l, i) => <li key={i}>{l.food}: <b>{l.main}</b>{l.sub && <span className="text-muted"> ({l.sub})</span>}</li>)}</ul>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <Link className="btn-text mt-2" to={`/?fecha=${d}`}>Abrir este día</Link>
        </details>
      ))}
      <div><button className="btn-ghost" disabled={loading} onClick={() => void older()}>{loading ? 'Cargando…' : 'Cargar días anteriores'}</button> <span role="status" className="text-sm text-muted">{error}</span></div>
    </div>
  );
}
