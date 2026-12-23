import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The game and its server share one address in development, as they do once built.
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
  // Rapier ships its WebAssembly inside the script, so one big chunk is expected.
  build: { chunkSizeWarningLimit: 6000 },
});
