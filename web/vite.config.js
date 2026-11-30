import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // BASE=/waapsi-ginti/ for GitHub Pages; "/" everywhere else.
  base: process.env.BASE || '/',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
