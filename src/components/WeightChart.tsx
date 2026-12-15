import { useEffect, useRef, useState } from 'react';
import { parseISO, shortDate } from '../lib/dates';
import { decimal } from '../lib/portions';
import type { Person, WeightLog } from '../lib/types';

const H = 190;
const PAD = { l: 38, r: 52, t: 14, b: 24 };

/** Curva de peso de una persona con su meta. Los mismos datos están en la tabla de abajo. */
export function WeightChart({ person, logs }: { person: Person; logs: WeightLog[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const showGoal = person.goal === 'lose';
  const values = logs.map((l) => l.kg).concat(showGoal ? [person.goalKg] : []);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = [1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 4) ?? 50;
  const y0 = Math.floor((lo - 0.5) / step) * step;
  const y1 = Math.ceil((hi + 0.5) / step) * step;
  const ticks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);
  const t = logs.map((l) => parseISO(l.date).getTime());
  const x = (i: number) => PAD.l + ((t[i] - t[0]) / Math.max(1, t[t.length - 1] - t[0])) * (w - PAD.l - PAD.r);
  const y = (kg: number) => PAD.t + ((y1 - kg) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const last = logs.length - 1;

  const pointer = (clientX: number) => {
    const px = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    logs.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    setAt(best);
  };

  return (
    <div
      ref={box} className="relative touch-pan-y overflow-hidden" tabIndex={0} role="img"
      aria-label={`Peso de ${person.name}: de ${decimal(logs[0].kg)} a ${decimal(logs[last].kg)} kg`}
      onPointerMove={(e) => pointer(e.clientX)} onPointerDown={(e) => pointer(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, (i ?? last) - 1));
        if (e.key === 'ArrowRight') setAt((i) => Math.min(last, (i ?? last) + 1));
      }}
    >
      <svg width={w} height={H} className="block" aria-hidden>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} stroke="#e6efe9" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#5c6e63">{v}</text>
          </g>
        ))}
        {showGoal && (
          <>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(person.goalKg)} y2={y(person.goalKg)} stroke="#5c6e63" strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={PAD.l + 4} y={y(person.goalKg) - 6} fontSize="11" fill="#5c6e63">Meta {decimal(person.goalKg)} kg</text>
          </>
        )}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={H - PAD.b} stroke="#9fb3a7" />}
        <polyline points={logs.map((l, i) => `${x(i)},${y(l.kg)}`).join(' ')} fill="none" stroke={person.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {[...new Set([last, ...(at === null ? [] : [at])])].map((i) => (
          <circle key={i} cx={x(i)} cy={y(logs[i].kg)} r="5" fill={person.color} stroke="#fff" strokeWidth="2" />
        ))}
        <text x={x(last) + 9} y={y(logs[last].kg) + 4} fontSize="12" fontWeight="700" fill="#22322a">{decimal(logs[last].kg)}</text>
        <text x={PAD.l} y={H - 6} fontSize="11" fill="#5c6e63">{shortDate(logs[0].date)}</text>
        <text x={w - PAD.r} y={H - 6} textAnchor="end" fontSize="11" fill="#5c6e63">{shortDate(logs[last].date)}</text>
      </svg>
      {at !== null && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-white px-2 py-1 text-xs shadow" style={{ left: Math.min(Math.max(0, x(at) - 45), w - 100) }}>
          <b>{decimal(logs[at].kg)} kg</b> · {shortDate(logs[at].date)}
        </div>
      )}
    </div>
  );
}
