import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { createCloudRepo } from './data/cloudRepo';
import { createLocalRepo } from './data/localRepo';
import { supabase } from './data/supabase';
import { FeedbackForm } from './components/Feedback';
import { UpdateNotice } from './components/UpdateNotice';
import { AcceptInvitation, Login } from './pages/Auth';
import { Changelog, hasNews } from './pages/Changelog';
import { Foods } from './pages/Foods';
import { History } from './pages/History';
import { People } from './pages/People';
import { Settings } from './pages/Settings';
import { Today } from './pages/Today';
import { cacheKey, StoreProvider, useStore } from './store';

const NAV = [
  { to: '/', label: 'Hoy', icon: 'M4 11h16M4 11a8 8 0 0 0 16 0M8 7V4M12 7V3M16 7V4' },
  { to: '/historial', label: 'Historial', icon: 'M4 19h16M5 15l4-5 4 3 6-8' },
  { to: '/alimentos', label: 'Alimentos', icon: 'M12 7c-5-3-8 1-7 6 1 5 4 8 7 6 3 2 6-1 7-6 1-5-2-9-7-6Zm0 0c0-2 1-4 3-4' },
  { to: '/personas', label: 'Personas', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 4-6 8-6s8 2 8 6' },
  { to: '/ajustes', label: 'Ajustes', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
];

function Status() {
  const s = useStore();
  const text = s.saving.error ? 'Hay cambios sin guardar. No cierres la app.' : s.stale ? 'Sin conexión: ves lo último guardado en este dispositivo.' : '';
  if (!text) return null;
  return <div role="alert" className="hint mb-3 flex items-center justify-between gap-2">{text}<button className="btn-text" onClick={s.retry}>Reintentar</button></div>;
}

function TopBar({ news }: { news: boolean }) {
  const [opining, setOpining] = useState(false);
  return (
    <header className="mb-2 flex items-center justify-between gap-2">
      <Link to="/" className="font-extrabold text-brand">Mis Raciones</Link>
      <div className="flex">
        <Link to="/novedades" className="btn-text text-sm">
          Novedades{news && <span className="size-2 rounded-full bg-[#ec4647]"><span className="sr-only">(hay cambios nuevos)</span></span>}
        </Link>
        {supabase && <button className="btn-text text-sm" onClick={() => setOpining(true)}>Opinar</button>}
      </div>
      {opining && <FeedbackForm onClose={() => setOpining(false)} />}
    </header>
  );
}

function Shell({ session }: { session: Session | null }) {
  const s = useStore();
  const [news, setNews] = useState(hasNews);
  const seen = useCallback(() => setNews(false), []);
  const signOut = async () => {
    if (session) localStorage.removeItem(cacheKey(session.user.id));
    await supabase!.auth.signOut({ scope: 'local' });
  };
  return (
    <div className="mx-auto max-w-3xl px-3 pt-2 pb-24 sm:pb-10">
      <TopBar news={news} />
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:mb-5 sm:rounded-2xl sm:border">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold sm:text-xs ${isActive ? 'text-brand' : 'text-muted'}`}>
              <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={n.icon} /></svg>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <main>
        <UpdateNotice busy={s.saving.pending > 0} />
        <Status />
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/historial" element={<History />} />
          <Route path="/alimentos" element={<Foods />} />
          <Route path="/personas" element={<People />} />
          <Route path="/ajustes" element={<Settings onSignOut={session ? signOut : undefined} email={session?.user.email} />} />
          <Route path="/novedades" element={<Changelog onSeen={seen} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  const userId = session?.user.id ?? null;
  // un repo por cuenta: al cambiar de usuario se descarta todo lo cargado
  const repo = useMemo(() => (supabase ? (userId ? createCloudRepo(supabase) : null) : createLocalRepo()), [userId]);
  if (session === undefined) return null;
  if (!repo)
    return (
      <>
        <UpdateNotice />
        <Routes>
          <Route path="/invitacion/:code" element={<AcceptInvitation />} />
          <Route path="*" element={<Login />} />
        </Routes>
      </>
    );
  return <StoreProvider key={userId ?? 'local'} repo={repo} userId={userId}><Shell session={session} /></StoreProvider>;
}

export const App = () => <BrowserRouter><Root /></BrowserRouter>;
