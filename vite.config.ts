import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { attachLanServer, getLocalLanAddresses } from './lan-server.js';

function carRoxLanDevPlugin() {
  return {
    name: 'car-rox-lan-dev',
    configureServer(server) {
      if (!server.httpServer) return;
      const lan = attachLanServer(server.httpServer, { path: '/ws' });
      server.middlewares.use('/api/lan-info', (_req, res) => {
        const ips = getLocalLanAddresses();
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            port: 3000,
            ips,
            primaryIp: ips[0] || 'localhost',
            rooms: lan.getRoomSummaries(),
          }),
        );
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), carRoxLanDevPlugin()],
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});
