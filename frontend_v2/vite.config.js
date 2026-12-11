import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

const buildTimestamp = Date.now();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-build-version',
      transformIndexHtml(html) {
        return html.replace(
          '</head>',
          `<meta name="hb-build" content="${buildTimestamp}"/></head>`
        );
      },
      closeBundle() {
        const versionPath = path.resolve('dist/version.json');
        fs.writeFileSync(versionPath, JSON.stringify({ build: buildTimestamp }));
      },
    },
  ],
  css: { transformer: 'postcss' },
  base: '/',
  define: {
    global: 'globalThis',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      // NOTE: '/quiz' is an SPA route (Quiz.jsx), not a backend endpoint —
      // quiz submission goes through /api/users/{id}/quiz-submit. Do NOT
      // proxy '/quiz' here: it used to return 502 in `npm run dev` whenever
      // the backend was not running.
    },
  },
});
