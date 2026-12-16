import { useCallback, useEffect, useState } from 'react';
import { FeedbackInbox } from '../components/Feedback';
import { exportBackup, importBackup } from '../data/repo';
import { supabase } from '../data/supabase';
import { today } from '../lib/dates';
import { useStore } from '../store';

interface Invitation { code: string; household_id: string | null; expires_at: string; used_at: string | null }

export function Settings({ onSignOut, email }: { onSignOut?: () => Promise<void>; email?: string }) {
  const s = useStore();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Algo falló.');
    }
    setBusy(false);
  };
  const download = () => run(async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await exportBackup(s.repo), null, 1)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `mis-raciones-${today()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'Respaldo descargado.';
  });
  const upload = (file: File) => run(async () => {
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      throw new Error('Ese archivo no es un respaldo de Mis Raciones.');
    }
    await importBackup(s.repo, json);
    await s.reload();
    return 'Respaldo cargado.';
  });
  return (
    <div className="grid grid-cols-1 gap-4">
      <h1>Ajustes</h1>
      {s.kind === 'cloud' ? <><Invitations /><FeedbackInbox /></> : (
        <p className="hint">Modo local: los datos quedan solo en este navegador. Descarga un respaldo para llevarlos a otro dispositivo.</p>
      )}
      <section className="card">
        <h2>Respaldo</h2>
        <p className="my-2 text-sm text-muted">Un archivo con personas, pesos, alimentos propios y comidas. Contiene datos de salud: guárdalo en un lugar privado.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={busy} onClick={() => void download()}>Descargar respaldo</button>
          <label className="btn-ghost cursor-pointer focus-within:outline-2">Cargar respaldo
            <input className="sr-only" type="file" accept="application/json,.json" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
          </label>
        </div>
        <p role="status" className="mt-2 text-sm text-muted">{msg}</p>
      </section>
      <section className="card text-sm text-muted">
        <h2>Cómo se calcula</h2>
        <p className="mt-2">Gasto diario con la fórmula de Mifflin-St Jeor por el nivel de actividad. Para bajar se restan 400 kcal a mujeres y 500 a hombres, con un mínimo de 1200 y 1500. La proteína no baja al adelgazar: se ajustan grasas y almidones.</p>
        <p className="mt-2">Es una herramienta casera y no reemplaza a un nutricionista.</p>
      </section>
      {onSignOut && (
        <section className="card flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-muted">{email}</span>
          <button className="btn-ghost" disabled={s.saving.pending > 0} onClick={() => void onSignOut()}>Cerrar sesión</button>
        </section>
      )}
    </div>
  );
}

function Invitations() {
  const [list, setList] = useState<Invitation[]>([]);
  const [can, setCan] = useState({ household: false, fresh: false });
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const { data: { session } } = await supabase!.auth.getSession();
    if (!session) return;
    const [inv, me, admin] = await Promise.all([
      supabase!.from('invitations').select('code,household_id,expires_at,used_at').is('used_at', null).gt('expires_at', new Date().toISOString()).order('created_at'),
      supabase!.from('household_members').select('role').eq('user_id', session.user.id).maybeSingle(),
      supabase!.from('app_admins').select('user_id').maybeSingle(),
    ]);
    setList((inv.data as Invitation[] | null) ?? []);
    setCan({ household: me.data?.role === 'owner', fresh: Boolean(admin.data) });
  }, []);
  useEffect(() => { void load(); }, [load]);
  const link = (code: string) => `${location.origin}/invitacion/${code}`;
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(link(code));
      setMsg('Enlace copiado. Vale 7 días y una sola vez.');
    } catch {
      setMsg(link(code));
    }
  };
  const create = async (kind: 'household' | 'new') => {
    const { data, error } = await supabase!.rpc('create_invitation', { kind });
    if (error) return setMsg('No se pudo crear la invitación.');
    await load();
    await copy(data as string);
  };
  if (!can.household && !can.fresh) return null;
  return (
    <section className="card">
      <h2>Invitaciones</h2>
      <p className="my-2 text-sm text-muted">Solo se puede crear una cuenta con un enlace de invitación.</p>
      <div className="flex flex-wrap gap-2">
        {can.household && <button className="btn" onClick={() => void create('household')}>Invitar a mi hogar</button>}
        {can.fresh && <button className="btn-ghost" onClick={() => void create('new')}>Invitar a otro hogar</button>}
      </div>
      <p role="status" className="mt-2 text-sm break-all text-muted">{msg}</p>
      {list.map((i) => (
        <div key={i.code} className="mt-1 flex flex-wrap items-center gap-x-2 border-t border-line text-sm">
          {i.household_id ? 'A mi hogar' : 'A otro hogar'}, vence el {new Date(i.expires_at).toLocaleDateString('es')}
          <button className="btn-text" onClick={() => void copy(i.code)}>Copiar enlace</button>
          <button className="btn-text" onClick={() => void supabase!.from('invitations').delete().eq('code', i.code).then(load)}>Anular</button>
        </div>
      ))}
    </section>
  );
}
