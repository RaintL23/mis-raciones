import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../data/supabase';
import { APP_VERSION } from '../version';
import { Modal, Segmented } from './ui';

type Kind = 'idea' | 'problem' | 'other';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'idea', label: 'Falta algo' },
  { value: 'problem', label: 'No funciona' },
  { value: 'other', label: 'Otra cosa' },
];

export function FeedbackForm({ onClose }: { onClose: () => void }) {
  const { pathname } = useLocation();
  const [kind, setKind] = useState<Kind>('idea');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('sending');
    const { error } = await supabase!.from('feedback').insert({ kind, message: message.trim(), page: pathname, app_version: APP_VERSION });
    setState(error ? 'failed' : 'sent');
  };
  if (state === 'sent')
    return (
      <Modal title="Opinar" onClose={onClose} footer={<button className="btn" onClick={onClose}>Cerrar</button>}>
        <p role="status">¡Gracias! Tu opinión ya se envió.</p>
      </Modal>
    );
  return (
    <Modal title="Opinar" onClose={onClose}>
      <form className="grid gap-3" onSubmit={(e) => void submit(e)}>
        <Segmented label="Tipo de opinión" value={kind} onChange={setKind} options={KINDS} />
        <label className="field">Cuéntanos
          <textarea className="input min-h-32 py-2" required minLength={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)}
            placeholder={kind === 'problem' ? 'Qué estabas haciendo y qué pasó' : 'Qué te gustaría que tuviera la app'} />
        </label>
        <p className="text-[13px] text-muted">Lo lee quien administra la app, junto con tu correo y la sección en la que estás.</p>
        {state === 'failed' && <p role="alert" className="hint">No se pudo enviar. Tu texto sigue aquí: revisa la conexión e inténtalo otra vez.</p>}
        <button className="btn" disabled={state === 'sending' || message.trim().length < 3}>{state === 'sending' ? 'Enviando…' : 'Enviar'}</button>
      </form>
    </Modal>
  );
}

interface Row { id: string; email: string | null; kind: Kind; message: string; page: string; done: boolean; created_at: string }

/** Solo para quien administra: lo que fueron mandando. */
export function FeedbackInbox() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const admin = await supabase!.from('app_admins').select('user_id').maybeSingle();
    if (!admin.data) return;
    const { data, error } = await supabase!.from('feedback').select('id,email,kind,message,page,done,created_at').order('done').order('created_at', { ascending: false }).limit(100);
    if (error) setError('No se pudieron cargar las opiniones.');
    setRows((data as Row[] | null) ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!rows) return null;
  const mark = async (r: Row) => {
    const { error } = await supabase!.from('feedback').update({ done: !r.done }).eq('id', r.id);
    setError(error ? 'No se pudo guardar el cambio.' : '');
    await load();
  };
  return (
    <section className="card" aria-label="Opiniones recibidas">
      <h2>Opiniones recibidas</h2>
      {error && <p role="alert" className="hint mt-2">{error}</p>}
      {!rows.length && !error && <p className="mt-2 text-sm text-muted">Todavía no hay ninguna.</p>}
      {rows.map((r) => (
        <div key={r.id} className={`mt-2 border-t border-line pt-2 text-sm ${r.done ? 'opacity-60' : ''}`}>
          <p className="text-xs text-muted">{KINDS.find((k) => k.value === r.kind)!.label} · {new Date(r.created_at).toLocaleDateString('es')} · {r.email} · {r.page}</p>
          <p className="break-words whitespace-pre-wrap">{r.message}</p>
          <button className="btn-text" onClick={() => void mark(r)}>{r.done ? 'Volver a abrir' : 'Marcar como resuelta'}</button>
        </div>
      ))}
    </section>
  );
}
