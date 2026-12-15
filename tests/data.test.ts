import { describe, expect, it } from 'vitest';
import { createLocalRepo } from '../src/data/localRepo';
import { exportBackup, importBackup } from '../src/data/repo';
import { SaveQueue } from '../src/data/saveQueue';

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};

describe('respaldo', () => {
  it('se puede llevar de un dispositivo a otro', async () => {
    const a = createLocalRepo(memory());
    await a.saveWeight({ personId: 'p', date: '2026-01-01', kg: 70 });
    await a.saveWeight({ personId: 'p', date: '2026-01-01', kg: 69.5 });
    await a.setTraining({ personId: 'p', date: '2026-01-01' }, true);
    await a.saveMeal({ date: '2026-01-01', meal: 'des', data: { mode: 'shared', shared: {}, byPerson: {}, absent: [] }, snapshot: { people: [] } });
    const file = await exportBackup(a);
    const b = createLocalRepo(memory());
    await importBackup(b, JSON.parse(JSON.stringify(file)));
    expect({ ...(await exportBackup(b)), exportedAt: '' }).toEqual({ ...file, exportedAt: '' });
    expect(file.weights).toEqual([{ personId: 'p', date: '2026-01-01', kg: 69.5 }]);
  });
  it('rechaza otros archivos', async () => {
    await expect(importBackup(createLocalRepo(memory()), { hola: 1 })).rejects.toThrow('no es un respaldo');
  });
});

describe('cola de guardado', () => {
  const settle = () => new Promise((r) => setTimeout(r, 20));
  it('si algo cambia mientras se guarda, al final queda lo último', async () => {
    const sent: number[] = [];
    const q = new SaveQueue(() => {});
    for (const n of [1, 2, 3]) q.add('x', async () => { await new Promise((r) => setTimeout(r, 2)); sent.push(n); });
    await settle();
    expect(sent).toEqual([1, 3]);
    expect(q.size).toBe(0);
  });
  it('lo que falla queda pendiente y se reintenta', async () => {
    let online = false;
    const states: (string | null)[] = [];
    const q = new SaveQueue((s) => states.push(s.error));
    q.add('x', async () => { if (!online) throw new Error('sin red'); });
    await settle();
    expect(q.size).toBe(1);
    expect(states.at(-1)).toBe('sin red');
    online = true;
    await q.run();
    expect(q.size).toBe(0);
    expect(states.at(-1)).toBeNull();
  });
});
