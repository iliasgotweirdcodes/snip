import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts' },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/r': 'http://localhost:3000',
    },
  },
});
