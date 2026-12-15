import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../data/supabase';

const Shell = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-4">
    <p className="text-center text-2xl font-extrabold text-brand">Mis Raciones</p>
    <div className="card"><h1 className="mb-3">{title}</h1>{children}</div>
  </main>
);

export function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const { error } = await supabase!.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) });
    setBusy(false);
    if (error) setError(error.status === 400 ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar. Revisa la conexión.');
  };
  return (
    <Shell title="Entrar">
      <form className="grid gap-3" onSubmit={(e) => void submit(e)}>
        <label className="field">Correo<input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label className="field">Contraseña<input className="input" name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="hint">{error}</p>}
        <button className="btn" disabled={busy}>Entrar</button>
      </form>
      <p className="mt-3 text-sm text-muted">Para crear una cuenta hace falta un enlace de invitación.</p>
    </Shell>
  );
}

export function AcceptInvitation() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [kind, setKind] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void supabase!.rpc('check_invitation', { invite_code: code }).then(({ data, error }) => {
      if (error) setError('No se pudo revisar la invitación. Revisa la conexión y recarga.');
      else setKind(data as string | null);
    });
  }, [code]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password'));
    if (password.length < 8) return setError('La contraseña necesita al menos 8 caracteres.');
    setBusy(true);
    setError('');
    const { data, error } = await supabase!.auth.signUp({ email: String(f.get('email')), password, options: { data: { invite_code: code } } });
    setBusy(false);
    if (error) return setError(error.code === 'user_already_exists' ? 'Ya hay una cuenta con ese correo.' : error.code === 'weak_password' ? 'Elige una contraseña más segura.' : 'No se pudo crear la cuenta. Es posible que la invitación ya se haya usado.');
    if (!data.session) return setError('Cuenta creada. Revisa tu correo para confirmarla y luego entra.');
    navigate('/', { replace: true });
  };
  return (
    <Shell title="Te invitaron">
      {kind === undefined && !error && <p className="text-muted">Revisando la invitación…</p>}
      {kind === null && <p className="hint">Esta invitación no es válida, ya se usó o venció. Pide un enlace nuevo.</p>}
      {kind && (
        <form className="grid gap-3" onSubmit={(e) => void submit(e)}>
          <p className="text-sm text-muted">{kind === 'household' ? 'Vas a compartir personas, comidas e historial con el hogar que te invitó.' : 'Vas a tener tu propio hogar, que solo ves tú y a quien invites.'}</p>
          <label className="field">Correo<input className="input" name="email" type="email" autoComplete="email" required /></label>
          <label className="field">Contraseña<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <button className="btn" disabled={busy}>Crear cuenta</button>
        </form>
      )}
      {error && <p role="alert" className="hint mt-3">{error}</p>}
    </Shell>
  );
}
