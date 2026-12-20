import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { interactiveRunners } from './interactive/build.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), interactiveRunners()],
  base: './',
  server: {
    fs: { allow: [fileURLToPath(new URL('../', import.meta.url))] },
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    license: { fileName: 'third-party-licenses.txt' },
  },
});
