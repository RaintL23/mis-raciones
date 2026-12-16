import { useEffect, useRef, type ReactNode } from 'react';
import type { Person } from '../lib/types';

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="flex items-center justify-between border-b border-line py-1 pr-1 pl-4">
        <h2>{title}</h2>
        <button className="grid size-11 place-items-center text-2xl text-muted" aria-label="Cerrar" onClick={onClose}>×</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line p-3">{footer}</div>}
    </dialog>
  );
}

export const Dot = ({ color }: { color: string }) => (
  <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />
);

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex self-start rounded-xl border-[1.5px] border-line bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          className={`min-h-10 rounded-[10px] px-3 text-sm font-bold ${value === o.value ? 'bg-brand text-white' : 'text-muted'}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Todos o una sola persona (null: todos). */
export function PersonSwitch({ people, value, onChange, label }: { people: Person[]; value: string | null; onChange: (id: string | null) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-0.5 rounded-xl border-[1.5px] border-line bg-white p-0.5">
      {[null, ...people].map((p) => {
        const on = value === (p?.id ?? null);
        return (
          <button key={p?.id ?? 'todos'} type="button" aria-pressed={on} className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3 text-sm font-bold ${on ? 'bg-brand text-white' : 'text-muted'}`} onClick={() => onChange(p?.id ?? null)}>
            {p && <span className="rounded-full bg-white p-0.5 leading-none"><Dot color={p.color} /></span>}
            <span className="truncate">{p?.name ?? 'Todos'}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Acepta coma o punto decimal. */
export const parseNumber = (s: string) => {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(n) ? n : null;
};
