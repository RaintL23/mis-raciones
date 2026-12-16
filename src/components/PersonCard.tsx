import { useEffect, useState } from 'react';
import { groupLabel, GROUPS } from '../lib/constants';
import { shortDate } from '../lib/dates';
import { autoPlanBlock, effectiveGoal, groupTotals, planKcal, type DayPlan } from '../lib/plan';
import { decimal, fraction } from '../lib/portions';
import type { Person } from '../lib/types';
import { useStore } from '../store';
import { BLOCK_TEXT } from './PersonForm';
import { Dot, parseNumber } from './ui';

/** `compact`: sin raciones del día ni meta, para ver a varias personas a la vez. */
export function PersonCard({ person, date, day, compact, onWeight, onTraining }: { person: Person; date: string; day: DayPlan | null; compact: boolean; onWeight: (kg: number) => void; onTraining: (on: boolean) => void }) {
  const s = useStore();
  const kg = s.weightOn(person, date);
  const [text, setText] = useState(decimal(kg));
  useEffect(() => setText(decimal(kg)), [kg]);
  const commit = () => {
    const v = parseNumber(text);
    if (v && v >= 10 && v <= 400) {
      const rounded = Math.round(v * 10) / 10;
      if (rounded !== kg) onWeight(rounded);
      setText(decimal(rounded));
    } else setText(decimal(kg));
  };
  const nudge = (d: number) => onWeight(Math.round((kg + d) * 10) / 10);
  const lastLog = s.weights.filter((w) => w.personId === person.id && w.date <= date).reduce<string>((m, w) => (w.date > m ? w.date : m), '');
  const trained = s.trained(person.id, date);
  const block = person.planMode === 'auto' ? autoPlanBlock(person, kg, date) : null;
  const lost = person.startKg - kg;
  const left = kg - person.goalKg;
  const totals = day && groupTotals(day.plan);

  return (
    <section className="card" aria-label={person.name}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-ink"><Dot color={person.color} />{person.name}</h2>
        {day && <p className="text-xl font-extrabold text-brand">{Math.round(planKcal(day.plan) / 10) * 10} <span className="text-xs font-semibold text-muted">kcal</span></p>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <div className="flex items-center overflow-hidden rounded-xl border-[1.5px] border-line">
          <button className="step rounded-none" aria-label={`Bajar peso de ${person.name}`} onClick={() => nudge(-0.1)}>−</button>
          <input className="h-10 w-16 text-center text-base font-bold" inputMode="decimal" aria-label={`Peso de ${person.name} en kilos`} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          <button className="step rounded-none" aria-label={`Subir peso de ${person.name}`} onClick={() => nudge(0.1)}>+</button>
        </div>
        <span className="text-sm text-muted">kg</span>
        <button className={`chip ml-auto ${trained ? 'chip-on' : ''}`} aria-pressed={trained} onClick={() => onTraining(!trained)}>
          {trained ? '✓ Entrena' : 'Entrena'}
        </button>
      </div>
      {lastLog !== date && (
        <p className="text-[13px] text-muted">
          {lastLog ? `Último registro: ${shortDate(lastLog)}.` : 'Sin registros de peso.'}
          <button className="btn-text text-[13px]" aria-label={`El peso de ${person.name} sigue igual`} onClick={() => onWeight(kg)}>Sigue igual</button>
        </p>
      )}
      {block && <p className="hint mt-2">{BLOCK_TEXT[block]}</p>}
      {totals && !compact && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {GROUPS.filter((g) => totals[g] > 0).map((g) => <span key={g} className="pill">{fraction(totals[g])} {groupLabel(g, totals[g])}</span>)}
        </div>
      )}
      {!compact && <p className="mt-2 text-[13px] text-muted">
        {lost >= 0.1 && `${decimal(lost)} kg menos que al empezar. `}
        {person.goal === 'lose' && (effectiveGoal(person, kg) === 'maintain' ? 'Llegó a la meta: ahora el plan es para mantener.' : `Faltan ${decimal(left)} kg para ${decimal(person.goalKg)}.`)}
        {person.goal === 'maintain' && 'Plan para mantener.'}
      </p>}
    </section>
  );
}
