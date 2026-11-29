import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Preview the same policy as production except for embedding in Arena's viewer.
const productionHeaders: { key: string; value: string }[] = JSON.parse(
  readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'),
).headers[0].headers;
const previewHeaders = Object.fromEntries(
  productionHeaders
    .filter((h) => h.key !== 'X-Frame-Options')
    .map((h) => [h.key, h.value.replace("frame-ancestors 'none'; ", '')]),
);

export default defineConfig({
  root: 'web',
  appType: 'mpa',
  plugins: [react()],
  server: {
    fs: {
      strict: true,
      allow: ['./web/', './node_modules/'].map((path) =>
        fileURLToPath(new URL(path, import.meta.url)),
      ),
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    sourcemap: false,
    modulePreload: { polyfill: false },
    target: 'es2022',
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: ['.e2b.app'],
    headers: { ...previewHeaders, 'Cache-Control': 'no-store' },
  },
});
