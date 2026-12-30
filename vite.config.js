import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', 'secrets.local.json'] }, // never served by the development server
    proxy: { '/api': { target: 'http://localhost:5050', changeOrigin: true } },
  },
});
