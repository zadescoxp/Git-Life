import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Rapier ships its WebAssembly inside the script, so one big chunk is expected.
  build: { chunkSizeWarningLimit: 6000 },
});
