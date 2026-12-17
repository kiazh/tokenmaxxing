import { defineConfig } from 'vite';

/**
 * Vite config — 기본 설정.
 * three.js 는 npm 으로 직접 import 하므로 별도 플러그인/번들러 불필요.
 * 빌드 타깃: es2022 (모던 브라우저, WebGL2 GPU 가속).
 */
export default defineConfig({
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
  },
});