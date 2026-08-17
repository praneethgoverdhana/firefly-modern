import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    proxy: {
      '/api': {
        target: process.env.FIREFLY_UPSTREAM ?? 'http://localhost:8080',
        changeOrigin: true,
        configure: (proxy) => proxy.on('proxyReq', (request) => {
          if (process.env.FIREFLY_ACCESS_TOKEN) request.setHeader('Authorization', `Bearer ${process.env.FIREFLY_ACCESS_TOKEN}`);
        })
      }
    }
  }
});
