import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_VERSION, deployedVersion, nothingInProgress, prepareUpdate, reloadOnce } from '../version';

const EVERY = 5 * 60_000;
const ROUTE_GAP = 60_000;

/**
 * Busca despliegues nuevos. Se actualiza sola al abrir la app, al volver a ella o al cambiar de
 * sección; si hay algo a medias, avisa y espera a que toquen el botón.
 */
export function UpdateNotice({ busy = false }: { busy?: boolean }) {
  const { pathname } = useLocation();
  const [available, setAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);
  const next = useRef<string | null>(null);
  const checkedAt = useRef(0);
  const busyNow = useRef(busy);
  busyNow.current = busy;

  const check = useCallback(async (auto: boolean) => {
    if (!next.current) {
      checkedAt.current = Date.now();
      const deployed = await deployedVersion();
      if (!deployed || deployed === APP_VERSION) return;
      next.current = deployed;
    }
    const safe = () => auto && !busyNow.current && nothingInProgress();
    if (safe()) {
      await prepareUpdate();
      if (safe() && reloadOnce(next.current)) return;
    }
    setAvailable(true);
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const back = () => { if (document.visibilityState === 'visible') void check(true); };
    back();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void check(false); }, EVERY);
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [check]);

  const first = useRef(true);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (first.current) { first.current = false; return; }
    if (next.current || Date.now() - checkedAt.current > ROUTE_GAP) void check(true);
  }, [pathname, check]);

  if (!available) return null;
  return (
    <div role="status" className="hint mb-3 flex items-center justify-between gap-2">
      Hay una versión nueva de la app.
      <button className="btn-text" disabled={updating || busy} onClick={() => { setUpdating(true); void prepareUpdate().then(() => location.reload()); }}>
        {updating ? 'Actualizando…' : 'Actualizar'}
      </button>
    </div>
  );
}
