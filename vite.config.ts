import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Lo que empiece así queda visible en el navegador. Van los nombres completos, no 'SUPABASE_',
// para que una clave como SUPABASE_SERVICE_ROLE_KEY nunca se publique.
const PUBLIC_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];

/** Detiene la compilación si en lugar de la clave pública pusieron una secreta. */
function rejectSecretKey(key = '') {
  const role = Buffer.from(key.split('.')[1] ?? '', 'base64url').toString();
  if (key.startsWith('sb_secret_') || role.includes('"service_role"')) {
    throw new Error('SUPABASE_ANON_KEY tiene una clave secreta. Usa la publishable (sb_publishable_…) o la anon.');
  }
}

/** Identifica el despliegue: la app compara el suyo con el de `/version.json` (ver src/version.ts). */
const appVersion = () => process.env.VERCEL_GIT_COMMIT_SHA || `build-${Date.now()}`;
const versionFile = (version: string): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
  },
});

export default defineConfig(({ mode }) => {
  rejectSecretKey(loadEnv(mode, process.cwd(), PUBLIC_ENV).SUPABASE_ANON_KEY);
  const version = appVersion();
  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    envPrefix: PUBLIC_ENV,
    plugins: [
      react(),
      tailwindcss(),
      versionFile(version),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'Mis Raciones',
          short_name: 'Raciones',
          description: 'Calculadora de porciones para todas las personas de la casa',
          lang: 'es',
          theme_color: '#2f6b4f',
          background_color: '#f6f8f6',
          display: 'standalone',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        },
      }),
    ],
  };
});
