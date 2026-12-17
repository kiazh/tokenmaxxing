import { defineConfig } from 'vite';

/**
 * Vite configuration for the Three.js V8 engine simulator.
 * Default build output is dist/; the dev server runs on port 5173.
 */
export default defineConfig({
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});