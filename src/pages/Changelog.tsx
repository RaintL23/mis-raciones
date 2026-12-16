import { useEffect } from 'react';
import { AREAS, CHANGE_LABEL, CHANGELOG, LATEST_ID, type ChangeType } from '../content/changelog';
import { parseISO } from '../lib/dates';

const SEEN = 'raciones-ui:novedades';
export const hasNews = () => localStorage.getItem(SEEN) !== LATEST_ID;

const COLOR: Record<ChangeType, string> = {
  new: 'bg-soft text-brand',
  better: 'bg-[#e6effa] text-[#1d4f8c]',
  fixed: 'bg-hint text-hint-ink',
};

export function Changelog({ onSeen }: { onSeen: () => void }) {
  useEffect(() => {
    localStorage.setItem(SEEN, LATEST_ID);
    onSeen();
  }, [onSeen]);
  return (
    <div className="grid grid-cols-1 gap-4">
      <h1>Novedades</h1>
      {CHANGELOG.map((r) => (
        <section key={r.date} className="card" aria-label={r.date}>
          <h2>{parseISO(r.date).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          {AREAS.filter((a) => r.changes.some((c) => c.area === a)).map((a) => (
            <div key={a} className="mt-3">
              <h3 className="font-bold">{a}</h3>
              <ul className="mt-1 grid gap-2">
                {r.changes.filter((c) => c.area === a).map((c) => (
                  <li key={c.text} className="flex items-start gap-2 text-sm">
                    <span className={`mt-px w-16 shrink-0 rounded-full py-0.5 text-center text-[11px] font-bold ${COLOR[c.type]}`}>{CHANGE_LABEL[c.type]}</span>
                    <span>{c.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
