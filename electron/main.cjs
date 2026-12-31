const { app, BrowserWindow } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');
const os = require('os');

let mainWindow = null;
let lanHttpServer = null;
const LAN_PORT = 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

function getLocalLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

async function startEmbeddedLanServer() {
  const distDir = path.join(__dirname, '..', 'dist');
  let lanRef = null;

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];

    if (reqUrl === '/api/lan-info') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      const ips = getLocalLanAddresses();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          port: LAN_PORT,
          ips,
          primaryIp: ips[0] || '127.0.0.1',
          rooms: lanRef ? lanRef.getRoomSummaries() : [],
        }),
      );
      return;
    }

    // Serve built dist static files so friends on Wi-Fi can also open http://<PC-IP>:3000 in Chrome
    const safeRel = path.normalize(reqUrl === '/' ? '/index.html' : reqUrl).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(distDir, safeRel);
    if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  try {
    const { pathToFileURL } = require('url');
    const lanModPath = path.join(__dirname, '..', 'lan-server.js');
    if (fs.existsSync(lanModPath)) {
      const { attachLanServer } = await import(pathToFileURL(lanModPath).href);
      lanRef = attachLanServer(server, { path: '/ws', port: LAN_PORT, enableDiscovery: true });
    }
  } catch (err) {
    console.warn('Could not attach WebSocket LAN server:', err?.message || err);
  }

  return new Promise((resolve) => {
    server.once('error', () => {
      // Port 3000 already in use (e.g., another instance already hosting)
      resolve(false);
    });
    server.listen(LAN_PORT, '0.0.0.0', () => {
      lanHttpServer = server;
      resolve(true);
    });
  });
}

function createWindow(useLocalHttp) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    title: 'Car-Rox',
    autoHideMenuBar: true,
    backgroundColor: '#0d131c',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  if (useLocalHttp) {
    mainWindow.loadURL(`http://127.0.0.1:${LAN_PORT}`);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  const started = await startEmbeddedLanServer();
  createWindow(started);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(Boolean(lanHttpServer));
    }
  });
});

app.on('will-quit', () => {
  if (lanHttpServer) {
    try {
      lanHttpServer.close();
    } catch {
      // ignore
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
