// Compila la app en modo local (4173) y con cuentas (4174) y sirve las dos como lo hace Vercel.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { build } from 'vite';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const editions = [
  { port: 4173, dir: 'dist-e2e/local', url: '', key: '' },
  { port: 4174, dir: 'dist-e2e/cloud', url: 'http://supabase.test', key: 'clave-de-prueba' },
];
for (const e of editions) {
  process.env.VITE_SUPABASE_URL = e.url;
  process.env.VITE_SUPABASE_ANON_KEY = e.key;
  await build({ logLevel: 'error', build: { outDir: e.dir } });
}
for (const { port, dir } of editions) {
  const root = resolve(dir);
  createServer((req, res) => {
    const file = join(root, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const ok = file.startsWith(root) && existsSync(file) && statSync(file).isFile();
    const path = ok ? file : join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
  }).listen(port, '127.0.0.1');
}
