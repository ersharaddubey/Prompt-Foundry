import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  // Relative base so the same build works on Render (same origin as API)
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
