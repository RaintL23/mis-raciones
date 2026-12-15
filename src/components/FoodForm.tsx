import { useState, type FormEvent } from 'react';
import { GROUP_NAME, GROUPS } from '../lib/constants';
import type { Food, Group } from '../lib/types';
import { useStore } from '../store';
import { Modal, parseNumber, Segmented } from './ui';

type Kind = 'cooked' | 'asis' | 'unit';
const num = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','));

/** Crear o editar un alimento propio del hogar. Los datos son de 1 ración. */
export function FoodForm({ initial, onClose, onSaved }: { initial: Partial<Food>; onClose: () => void; onSaved?: (f: Food) => void }) {
  const s = useStore();
  const [n, setN] = useState(initial.n ?? '');
  const [group, setGroup] = useState<Group>(initial.group ?? 'A');
  const [kind, setKind] = useState<Kind>(initial.u ? 'unit' : initial.fixed ? 'asis' : 'cooked');
  const [raw, setRaw] = useState(num(initial.raw));
  const [ck, setCk] = useState(num(initial.ck));
  const [fixed, setFixed] = useState(num(initial.fixed));
  const [unit, setUnit] = useState<'g' | 'mL'>(initial.unit ?? 'g');
  const [uOne, setUOne] = useState(initial.u?.[0] ?? '');
  const [uMany, setUMany] = useState(initial.u?.[1] ?? '');
  const [uPer, setUPer] = useState(num(initial.u?.[2]) || '1');
  const [whole, setWhole] = useState(initial.whole ?? false);
  const [also, setAlso] = useState<Partial<Record<Group, string>>>(
    Object.fromEntries(Object.entries(initial.also ?? {}).map(([k, v]) => [k, num(v)])),
  );
  const [alias, setAlias] = useState((initial.alias ?? []).join(', '));
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const bad = (msg: string) => setError(msg);
    if (!n.trim()) return bad('Ponle un nombre.');
    const pos = (v: string) => {
      const x = parseNumber(v);
      return x !== null && x > 0 && x <= 2000 ? x : null;
    };
    const f: Food = { id: initial.id ?? crypto.randomUUID(), group, n: n.trim() };
    if (kind === 'cooked') {
      const r = pos(raw);
      const c = pos(ck);
      if (!r || !c) return bad('Indica cuánto pesa 1 ración en crudo y en cocido.');
      Object.assign(f, { raw: r, ck: c });
    } else if (kind === 'asis') {
      const x = pos(fixed);
      if (!x) return bad('Indica cuánto pesa 1 ración.');
      Object.assign(f, { fixed: x, unit });
    } else {
      const per = pos(uPer);
      if (!uOne.trim() || !per) return bad('Indica el nombre de la unidad y cuántas son 1 ración.');
      f.u = [uOne.trim(), uMany.trim() || `${uOne.trim()}s`, per];
      const x = pos(fixed);
      if (x) f.fixed = x;
      if (whole) f.whole = true;
    }
    const extra = Object.entries(also).flatMap(([k, v]) => {
      const x = parseNumber(v ?? '');
      return k !== group && x && x > 0 ? [[k, x]] : [];
    });
    if (extra.length) f.also = Object.fromEntries(extra);
    const names = alias.split(',').map((x) => x.trim()).filter(Boolean);
    if (names.length) f.alias = names;
    s.saveFood(f);
    onSaved?.(f);
    onClose();
  };

  // solo se descuentan los grupos que se calculan después (ver ORDER en lib/portions)
  const alsoOptions: Group[] = group === 'A' || group === 'L' ? ['C', 'G'] : group === 'C' ? ['G'] : [];

  return (
    <Modal
      title={initial.id ? 'Editar alimento' : 'Alimento nuevo'}
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn" form="food-form" type="submit">Guardar</button>
        </>
      }
    >
      <form id="food-form" onSubmit={submit} className="grid gap-4" noValidate>
        <label className="field">Nombre
          <input className="input" value={n} maxLength={60} onChange={(e) => setN(e.target.value)} />
        </label>
        <label className="field">Grupo
          <select className="input" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            {GROUPS.map((g) => <option key={g} value={g}>{GROUP_NAME[g]}</option>)}
          </select>
        </label>
        <div className="field">
          Cómo se mide 1 ración
          <Segmented<Kind>
            label="Cómo se mide" value={kind} onChange={setKind}
            options={[{ value: 'cooked', label: 'Crudo y cocido' }, { value: 'asis', label: 'Tal cual' }, { value: 'unit', label: 'Unidades' }]}
          />
        </div>
        {kind === 'cooked' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="field">Crudo (g)<input className="input" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} /></label>
            <label className="field">Cocido (g)<input className="input" inputMode="decimal" value={ck} onChange={(e) => setCk(e.target.value)} /></label>
          </div>
        )}
        {kind === 'asis' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="field">Cantidad<input className="input" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} /></label>
            <label className="field">Medida
              <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'mL')}>
                <option value="g">gramos</option><option value="mL">mililitros</option>
              </select>
            </label>
          </div>
        )}
        {kind === 'unit' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="field">Unidad<input className="input" placeholder="rebanada" value={uOne} onChange={(e) => setUOne(e.target.value)} /></label>
            <label className="field">En plural<input className="input" placeholder="rebanadas" value={uMany} onChange={(e) => setUMany(e.target.value)} /></label>
            <label className="field">Unidades por ración<input className="input" inputMode="decimal" value={uPer} onChange={(e) => setUPer(e.target.value)} /></label>
            <label className="field">Gramos por ración (opcional)<input className="input" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} /></label>
            <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-brand" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
              Servir siempre unidades enteras
            </label>
          </div>
        )}
        {alsoOptions.length > 0 && (
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-1 text-sm font-semibold text-muted">¿Cada ración trae además…? Se descuenta sola.</legend>
            {alsoOptions.map((g) => (
              <label key={g} className="field">{GROUP_NAME[g]} (raciones)
                <input className="input" inputMode="decimal" placeholder="0" value={also[g] ?? ''} onChange={(e) => setAlso({ ...also, [g]: e.target.value })} />
              </label>
            ))}
          </fieldset>
        )}
        <label className="field">Otros nombres, separados por comas (opcional)
          <input className="input" value={alias} onChange={(e) => setAlias(e.target.value)} />
        </label>
        {error && <p role="alert" className="hint">{error}</p>}
      </form>
    </Modal>
  );
}
