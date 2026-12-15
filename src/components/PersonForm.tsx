import { useState, type FormEvent } from 'react';
import { ACTIVITY, GROUP_NAME, GROUPS, MEALS, PERSON_COLORS } from '../lib/constants';
import { today } from '../lib/dates';
import { autoPlan, autoPlanBlock, bodyOf, clonePlan, effectiveGoal, planKcal, type AutoPlanBlock } from '../lib/plan';
import type { Activity, Goal, Person, RationPlan, Sex } from '../lib/types';
import { useStore } from '../store';
import { Modal, parseNumber, Segmented } from './ui';

export const BLOCK_TEXT: Record<AutoPlanBlock, string> = {
  minor: 'Para menores de 18 años la app no calcula un plan: carga el que indique su nutricionista o pediatra.',
  goalTooLow: 'Esa meta queda por debajo de un peso saludable para su talla. Elige una meta más alta o carga el plan de un nutricionista.',
  underweight: 'Su peso ya está por debajo del rango saludable: la app no calcula un plan para bajar. Consulten con un profesional.',
};
const EMPTY_PLAN: RationPlan = { des: {}, alm: {}, mer: {}, cen: {} };
const show = (n: number) => String(n).replace('.', ',');

export function PersonForm({ person, onClose }: { person?: Person; onClose: () => void }) {
  const s = useStore();
  const now = today();
  const [name, setName] = useState(person?.name ?? '');
  const [sex, setSex] = useState<Sex>(person?.sex ?? 'F');
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '');
  const [height, setHeight] = useState(person ? show(person.heightCm) : '');
  const [start, setStart] = useState(person ? show(person.startKg) : '');
  const [goalKg, setGoalKg] = useState(person ? show(person.goalKg) : '');
  const [activity, setActivity] = useState<Activity>(person?.activity ?? 'light');
  const [goal, setGoal] = useState<Goal>(person?.goal ?? 'lose');
  const [planMode, setPlanMode] = useState<Person['planMode']>(person?.planMode ?? 'auto');
  const [manual, setManual] = useState<RationPlan>(person?.manualPlan ?? EMPTY_PLAN);
  const [trainingExtra, setTrainingExtra] = useState(person?.trainingExtra ?? true);
  const [color, setColor] = useState(
    person?.color ?? PERSON_COLORS.find((c) => !s.activePeople.some((p) => p.color === c)) ?? PERSON_COLORS[0],
  );
  const [error, setError] = useState('');

  const build = (): Person | string => {
    const h = parseNumber(height);
    const st = parseNumber(start);
    const g = goal === 'maintain' ? (parseNumber(goalKg) ?? st) : parseNumber(goalKg);
    if (!name.trim()) return 'Falta el nombre.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > now || birthDate < '1900-01-01') return 'Revisa la fecha de nacimiento.';
    if (!h || h < 50 || h > 250) return 'La talla va en centímetros, por ejemplo 165.';
    if (!st || st < 10 || st > 400) return 'Revisa el peso al empezar, en kilos.';
    if (!g || g < 10 || g > 400) return 'Revisa la meta, en kilos.';
    if (goal === 'lose' && g >= st) return 'Para bajar de peso, la meta tiene que ser menor que el peso al empezar.';
    return {
      id: person?.id ?? crypto.randomUUID(), name: name.trim(), color, sex, birthDate, heightCm: h, startKg: st, goalKg: g,
      activity, goal, planMode, manualPlan: planMode === 'manual' ? manual : (person?.manualPlan ?? null), trainingExtra, archived: false,
    };
  };
  const draft = build();
  const kg = typeof draft === 'string' ? 0 : person ? s.weightOn(draft, now) : draft.startKg;
  const block = typeof draft === 'string' ? null : autoPlanBlock(draft, kg, now);
  const suggested = typeof draft === 'string' || block ? null : autoPlan(bodyOf(draft, kg, now), draft.startKg, effectiveGoal(draft, kg));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (typeof draft === 'string') return setError(draft);
    if (planMode === 'auto' && block) return setError(BLOCK_TEXT[block]);
    if (planMode === 'manual' && planKcal(manual) === 0) return setError('Carga las raciones del plan.');
    s.savePerson(draft);
    if (!person) s.saveWeight({ personId: draft.id, date: now, kg: draft.startKg });
    onClose();
  };
  const cell = (meal: (typeof MEALS)[number]['id'], g: (typeof GROUPS)[number], d: number) => {
    const next = clonePlan(manual);
    next[meal][g] = Math.min(12, Math.max(0, (next[meal][g] ?? 0) + d));
    setManual(next);
  };

  return (
    <Modal
      title={person ? `Datos de ${person.name}` : 'Nueva persona'}
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" form="person-form" type="submit">Guardar</button>
        </>
      }
    >
      <form id="person-form" onSubmit={submit} className="grid gap-4" noValidate>
        <label className="field">Nombre<input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">Sexo (para el cálculo)
            <select className="input" value={sex} onChange={(e) => setSex(e.target.value as Sex)}>
              <option value="F">Mujer</option><option value="M">Hombre</option>
            </select>
          </label>
          <label className="field">Fecha de nacimiento<input className="input" type="date" max={now} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></label>
          <label className="field">Talla (cm)<input className="input" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} /></label>
          <label className="field">Peso al empezar (kg)<input className="input" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        </div>
        <div className="field">Objetivo
          <Segmented<Goal> label="Objetivo" value={goal} onChange={setGoal} options={[{ value: 'lose', label: 'Bajar de peso' }, { value: 'maintain', label: 'Mantener' }]} />
        </div>
        {goal === 'lose' && (
          <label className="field">Meta (kg)<input className="input" inputMode="decimal" value={goalKg} onChange={(e) => setGoalKg(e.target.value)} />
            <span className="font-normal">Al llegar, el plan pasa solo a mantener.</span>
          </label>
        )}
        <label className="field">Actividad
          <select className="input" value={activity} onChange={(e) => setActivity(e.target.value as Activity)}>
            {Object.entries(ACTIVITY).map(([k, a]) => <option key={k} value={k}>{a.n}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-brand" checked={trainingExtra} onChange={(e) => setTrainingExtra(e.target.checked)} />
          Los días de entreno, sumar 1 almidón a la merienda
        </label>
        <div className="field">Raciones
          <Segmented<Person['planMode']>
            label="Plan" value={planMode}
            onChange={(m) => {
              setPlanMode(m);
              if (m === 'manual' && planKcal(manual) === 0 && suggested) setManual(suggested);
            }}
            options={[{ value: 'auto', label: 'Calcular solo' }, { value: 'manual', label: 'Plan del nutricionista' }]}
          />
        </div>
        {planMode === 'auto' && suggested && <p className="text-sm text-muted">Le tocarían unas <b className="text-ink">{Math.round(planKcal(suggested) / 10) * 10} kcal</b> al día. Se ajusta sola cuando cambia el peso.</p>}
        {planMode === 'auto' && block && <p className="hint">{BLOCK_TEXT[block]}</p>}
        <p className="hint">No uses el cálculo automático durante el embarazo o la lactancia, ni con una condición médica: en esos casos carga el plan de un profesional.</p>
        {planMode === 'manual' && (
          <div className="grid gap-3">
            {MEALS.map((m) => (
              <fieldset key={m.id} className="rounded-xl border border-line p-3">
                <legend className="px-1 font-bold text-brand">{m.n}</legend>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  {GROUPS.map((g) => (
                    <div key={g} className="flex items-center justify-between gap-2 py-0.5 text-sm">
                      {GROUP_NAME[g]}
                      <span className="flex items-center gap-1">
                        <button type="button" className="step" aria-label={`Menos ${GROUP_NAME[g]} en ${m.n}`} onClick={() => cell(m.id, g, -0.5)}>−</button>
                        <b className="w-9 text-center">{show(manual[m.id][g] ?? 0)}</b>
                        <button type="button" className="step" aria-label={`Más ${GROUP_NAME[g]} en ${m.n}`} onClick={() => cell(m.id, g, 0.5)}>+</button>
                      </span>
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            <p className="text-sm text-muted">Total: <b className="text-ink">{Math.round(planKcal(manual))} kcal</b>. Este plan no cambia con el peso. En vegetales, 1 ración es 1 taza cocida.</p>
          </div>
        )}
        <div className="field">Color
          <div className="flex flex-wrap gap-2">
            {PERSON_COLORS.map((c, i) => (
              <button key={c} type="button" aria-label={`Color ${i + 1}`} aria-pressed={c === color} className={`size-10 rounded-full border-4 ${c === color ? 'border-ink' : 'border-white'}`} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        {error && <p role="alert" className="hint">{error}</p>}
      </form>
    </Modal>
  );
}
