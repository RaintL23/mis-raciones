// Compila la app y la sirve como lo hace Vercel: modo local (4173), con cuentas (4174) y una
// que recibe un despliegue nuevo al llamar a /__desplegar (4175).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { build } from 'vite';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const editions = [
  { port: 4173, dir: 'dist-e2e/local', url: '', key: '' },
  { port: 4174, dir: 'dist-e2e/cloud', url: 'http://supabase.test', key: 'clave-de-prueba' },
  { port: 4175, dir: 'dist-e2e/v1', next: 'dist-e2e/v2', url: '', key: '', version: 'v1' },
  { dir: 'dist-e2e/v2', url: '', key: '', version: 'v2' },
];
for (const e of editions) {
  process.env.SUPABASE_URL = e.url;
  process.env.SUPABASE_ANON_KEY = e.key;
  process.env.VERCEL_GIT_COMMIT_SHA = e.version ?? '';
  await build({ logLevel: 'error', build: { outDir: e.dir } });
}
for (const { port, dir, next } of editions.filter((e) => e.port)) {
  let root = resolve(dir);
  createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (next && pathname === '/__desplegar') {
      root = resolve(next);
      return res.end();
    }
    const file = join(root, normalize(decodeURIComponent(pathname)));
    const ok = file.startsWith(root) && existsSync(file) && statSync(file).isFile();
    const path = ok ? file : join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=0' }).end(readFileSync(path));
  }).listen(port, '127.0.0.1');
}
