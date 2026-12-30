import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { attachLanServer, getLocalLanAddresses } from './lan-server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const lan = attachLanServer(server, { path: '/ws' });

app.get('/api/lan-info', (_req, res) => {
  const ips = getLocalLanAddresses();
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json({
    port: PORT,
    ips,
    primaryIp: ips[0] || 'localhost',
    rooms: lan.getRoomSummaries(),
  });
});

const distDir = path.join(__dirname, 'dist');
const aaaDir = path.join(__dirname, 'aaa');

app.use('/aaa', express.static(aaaDir));

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.use((_req, res) => {
    res.sendFile(path.join(aaaDir, 'index.html'));
  });
}

server.listen(PORT, HOST, () => {
  const ips = getLocalLanAddresses();
  console.log(`Car-Rox LAN server running at http://localhost:${PORT}`);
  for (const ip of ips) {
    console.log(`  LAN share URL: http://${ip}:${PORT}`);
  }
});
