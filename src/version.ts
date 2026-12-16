/**
 * Cada compilación lleva su identificador en `__APP_VERSION__` y lo publica en `/version.json`
 * (ver vite.config.ts). Si son distintos, hay un despliegue más nuevo.
 */
export const APP_VERSION = __APP_VERSION__;

const GUARD = 'raciones-ui:recarga';
const GUARD_MS = 30_000;

export async function deployedVersion(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    const { version } = (res.ok ? await res.json() : {}) as { version?: unknown };
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/** Recargar no puede borrar algo a medio escribir. */
export function nothingInProgress(): boolean {
  return (
    !document.querySelector('dialog[open]') &&
    !document.activeElement?.matches('input, textarea, select') &&
    ![...document.querySelectorAll<HTMLInputElement>('form input, form textarea')].some((i) => i.value)
  );
}

/**
 * La app instalada abre desde la copia del service worker: sin esperar a que se renueve,
 * recargar mostraría otra vez la versión vieja.
 */
export async function prepareUpdate(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!reg) return;
  await reg.update().catch(() => undefined);
  const worker = reg.installing ?? reg.waiting;
  if (!worker) return;
  await new Promise<void>((done) => {
    const check = () => (worker.state === 'activated' || worker.state === 'redundant') && done();
    worker.addEventListener('statechange', check);
    setTimeout(done, 15_000);
    check();
  });
}

/** Recarga una sola vez por versión cada 30 segundos, por si el servidor todavía entrega la vieja. */
export function reloadOnce(version: string): boolean {
  const last = JSON.parse(sessionStorage.getItem(GUARD) ?? 'null') as { version: string; at: number } | null;
  if (last?.version === version && Date.now() - last.at < GUARD_MS) return false;
  sessionStorage.setItem(GUARD, JSON.stringify({ version, at: Date.now() }));
  location.reload();
  return true;
}
