import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so a build also works from a sub-folder (GitHub Pages later).
  base: './',
  // Not Vite's default 5173, which another local app may already be using.
  server: { port: 5180, strictPort: true },
  // Three.js and Rapier (with its embedded WASM) are large by nature.
  build: { target: 'es2022', chunkSizeWarningLimit: 6000 },
});
