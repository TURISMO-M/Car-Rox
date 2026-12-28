const { app, BrowserWindow } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWindow = null;
let lanHttpServer = null;

async function startEmbeddedLanServer() {
  try {
    const express = require('express');
    const { pathToFileURL } = require('url');
    const lanModPath = path.join(__dirname, '..', 'lan-server.js');
    if (!fs.existsSync(lanModPath)) return;
    const { attachLanServer, getLocalLanAddresses } = await import(pathToFileURL(lanModPath).href);

    const expressApp = express();
    const server = http.createServer(expressApp);
    const lan = attachLanServer(server, { path: '/ws' });
    const PORT = 3000;

    expressApp.get('/api/lan-info', (_req, res) => {
      const ips = getLocalLanAddresses();
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.json({
        port: PORT,
        ips,
        primaryIp: ips[0] || 'localhost',
        rooms: lan.getRoomSummaries(),
      });
    });

    const distDir = path.join(__dirname, '..', 'dist');
    if (fs.existsSync(distDir)) {
      expressApp.use(express.static(distDir));
    }

    server.on('error', () => {
      // Port 3000 already in use (e.g., another host running) — skip silently
    });

    server.listen(PORT, '0.0.0.0', () => {
      lanHttpServer = server;
    });
  } catch {
    // LAN server optional if dependencies unavailable
  }
}

function createWindow() {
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

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadFile(indexPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  startEmbeddedLanServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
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
