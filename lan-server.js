import os from 'os';
import dgram from 'dgram';
import { WebSocketServer } from 'ws';

const VALID_VEHICLES = new Set(['coupe', 'offroad', 'pickup']);
const UDP_GAME_PORT = 41234;
const DISCOVERY_PORT = 41235;
const UDP_PEER_TIMEOUT_MS = 9000;

function sanitizeRoom(raw) {
  const cleaned = String(raw || 'OPEN')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned || 'OPEN';
}

function sanitizeName(raw) {
  const cleaned = String(raw || 'Driver')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || 'Driver';
}

function sanitizeVehicle(raw) {
  return VALID_VEHICLES.has(raw) ? raw : 'coupe';
}

function sanitizeHex(raw) {
  const s = String(raw || '#e13b2f');
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#e13b2f';
}

function safeNum(v, fallback = 0, limit = 2000) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-limit, Math.min(limit, n));
}

export function getLocalLanAddresses() {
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

export function attachLanServer(httpServer, options = {}) {
  const path = options.path || '/ws';
  const rooms = new Map(); // roomId -> Map<clientId, clientRecord>
  let nextId = 1;

  const wss = new WebSocketServer({ server: httpServer, path });

  const getRoom = (roomId) => {
    let room = rooms.get(roomId);
    if (!room) {
      room = new Map();
      rooms.set(roomId, room);
    }
    return room;
  };

  let udpGameSocket = null;
  const udpClients = new Map(); // `${address}:${port}` -> clientRecord

  const sendToClient = (client, payload) => {
    const msg = typeof payload === 'string' ? payload : JSON.stringify(payload);
    if (client.transport === 'udp') {
      if (!udpGameSocket) return;
      const buf = Buffer.from(msg);
      try {
        udpGameSocket.send(buf, 0, buf.length, client.port, client.address);
      } catch {
        // ignore transient send error
      }
      return;
    }
    if (client.ws && client.ws.readyState === 1) {
      client.ws.send(msg);
    }
  };

  const broadcastToRoom = (roomId, payload, excludeId = null) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const msg = JSON.stringify(payload);
    for (const [id, client] of room.entries()) {
      if (id === excludeId) continue;
      sendToClient(client, msg);
    }
  };

  const roomHosts = new Map(); // roomId -> clientId
  const roomMeta = new Map(); // roomId -> { open: boolean }

  const removeClient = (client) => {
    if (!client.room) return;
    const roomId = client.room;
    const room = rooms.get(roomId);
    if (!room) return;
    room.delete(client.id);
    if (roomHosts.get(roomId) === client.id) {
      const next = room.keys().next().value || null;
      if (next) roomHosts.set(roomId, next);
      else roomHosts.delete(roomId);
    }
    broadcastToRoom(roomId, {
      type: 'player:left',
      id: client.id,
      hostId: roomHosts.get(roomId) || null,
    });
    if (room.size === 0) {
      rooms.delete(roomId);
      roomHosts.delete(roomId);
      roomMeta.delete(roomId);
    }
    client.room = null;
  };

  const getRoomSummaries = () => {
    const list = [];
    for (const [roomId, room] of rooms.entries()) {
      const hostId = roomHosts.get(roomId);
      const host = hostId ? room.get(hostId) : null;
      list.push({
        room: roomId,
        count: room.size,
        hostName: host?.state?.name || 'Host',
        open: roomId === 'OPEN' || Boolean(roomMeta.get(roomId)?.open),
      });
    }
    return list;
  };

  wss.on('connection', (ws) => {
    const client = {
      id: `p${nextId++}_${Math.random().toString(36).slice(2, 6)}`,
      transport: 'ws',
      ws,
      room: null,
      alive: true,
      state: {
        id: '',
        name: 'Driver',
        room: 'MAIN',
        vehicleId: 'coupe',
        paintHex: '#e13b2f',
        x: 154,
        y: 0.7,
        z: 72,
        yaw: 0,
        pitch: 0,
        roll: 0,
        steerAngle: 0,
        speedKmh: 0,
        braking: false,
        reversing: false,
        headlights: false,
        wheelSpin: 0,
        ts: Date.now(),
      },
    };
    client.state.id = client.id;

    ws.on('pong', () => {
      client.alive = true;
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'host' || msg.type === 'join') {
        if (client.room) {
          removeClient(client);
        }
        const isHosting = msg.type === 'host';
        const roomId = sanitizeRoom(msg.open ? 'OPEN' : msg.room);
        const isOpenRoom = roomId === 'OPEN' || Boolean(msg.open);
        const existingRoom = rooms.get(roomId);

        if (!isHosting && !isOpenRoom && msg.strict === true && (!existingRoom || existingRoom.size === 0)) {
          if (ws.readyState === 1) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'ROOM_NOT_FOUND',
                message: `Room ${roomId} not found. Tap Host Room first.`,
              }),
            );
          }
          return;
        }

        client.room = roomId;
        client.state.room = roomId;
        client.state.name = sanitizeName(msg.name);
        client.state.vehicleId = sanitizeVehicle(msg.vehicleId);
        client.state.paintHex = sanitizeHex(msg.paintHex);
        client.state.x = safeNum(msg.x, 154);
        client.state.y = safeNum(msg.y, 0.7);
        client.state.z = safeNum(msg.z, 72);
        client.state.yaw = safeNum(msg.yaw, 0, 20);
        client.state.ts = Date.now();

        const room = getRoom(roomId);
        if (isHosting || !roomHosts.has(roomId)) {
          roomHosts.set(roomId, client.id);
          roomMeta.set(roomId, { open: isOpenRoom });
        }
        room.set(client.id, client);

        const hostId = roomHosts.get(roomId) || client.id;
        const existingPlayers = [];
        for (const [id, peer] of room.entries()) {
          if (id === client.id) continue;
          existingPlayers.push({ ...peer.state, isHost: id === hostId });
        }

        if (ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              type: 'welcome',
              id: client.id,
              room: roomId,
              open: isOpenRoom,
              role: client.id === hostId ? 'host' : 'guest',
              hostId,
              players: existingPlayers,
            }),
          );
        }

        broadcastToRoom(
          roomId,
          {
            type: 'player:joined',
            player: { ...client.state, isHost: client.id === hostId },
          },
          client.id,
        );
        return;
      }

      if (!client.room) return;

      if (msg.type === 'state') {
        client.state.x = safeNum(msg.x, client.state.x);
        client.state.y = safeNum(msg.y, client.state.y, 200);
        client.state.z = safeNum(msg.z, client.state.z);
        client.state.yaw = safeNum(msg.yaw, client.state.yaw, 100);
        client.state.pitch = safeNum(msg.pitch, 0, 2);
        client.state.roll = safeNum(msg.roll, 0, 2);
        client.state.steerAngle = safeNum(msg.steerAngle, 0, 1.5);
        client.state.speedKmh = safeNum(msg.speedKmh, 0, 400);
        client.state.braking = Boolean(msg.braking);
        client.state.reversing = Boolean(msg.reversing);
        client.state.headlights = Boolean(msg.headlights);
        client.state.wheelSpin = safeNum(msg.wheelSpin, 0, 1000000);
        client.state.ts = Date.now();

        broadcastToRoom(
          client.room,
          { type: 'player:state', player: client.state },
          client.id,
        );
        return;
      }

      if (msg.type === 'meta') {
        if (msg.name !== undefined) client.state.name = sanitizeName(msg.name);
        if (msg.vehicleId !== undefined) client.state.vehicleId = sanitizeVehicle(msg.vehicleId);
        if (msg.paintHex !== undefined) client.state.paintHex = sanitizeHex(msg.paintHex);
        broadcastToRoom(
          client.room,
          {
            type: 'player:meta',
            id: client.id,
            name: client.state.name,
            vehicleId: client.state.vehicleId,
            paintHex: client.state.paintHex,
          },
          client.id,
        );
        return;
      }

      if (msg.type === 'leave') {
        removeClient(client);
      }
    });

    ws.on('close', () => {
      removeClient(client);
    });

    ws.on('error', () => {
      removeClient(client);
    });
  });

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const client of room.values()) {
        if (client.transport === 'udp') continue;
        if (!client.alive) {
          client.ws.terminate();
          removeClient(client);
          continue;
        }
        client.alive = false;
        if (client.ws.readyState === 1) {
          client.ws.ping();
        }
      }
    }
  }, 25000);

  // Pure UDP game server (port 41234) + UDP discovery beacon (port 41235)
  // Shares rooms/roomHosts/roomMeta seamlessly with WebSocket clients
  let beaconSocket = null;
  let beaconTimer = null;
  let udpReaper = null;

  const getBroadcastTargets = (ips) => {
    const targets = new Set(['255.255.255.255', '192.168.43.255', '192.168.49.255']);
    for (const ip of ips) {
      const parts = ip.split('.');
      if (parts.length === 4) {
        targets.add(`${parts[0]}.${parts[1]}.${parts[2]}.255`);
      }
    }
    return Array.from(targets);
  };

  if (options.enableDiscovery) {
    try {
      udpGameSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udpGameSocket.on('error', () => {});
      udpGameSocket.on('message', (raw, rinfo) => {
        if (!raw || raw.length > 4096) return;
        const rawText = raw.toString().trim();
        if (rawText === 'CARROX_DISCOVER') {
          const summaries = getRoomSummaries();
          const ips = getLocalLanAddresses();
          const primaryIp = ips[0] || '';
          for (const summary of summaries) {
            const buf = Buffer.from(
              JSON.stringify({
                app: 'car-rox',
                ip: primaryIp,
                port: UDP_GAME_PORT,
                proto: 'udp',
                netType: 'PC',
                room: summary.room,
                hostName: summary.hostName,
                count: summary.count,
                open: summary.open,
              }),
            );
            try {
              udpGameSocket.send(buf, 0, buf.length, rinfo.port, rinfo.address);
            } catch {
              // ignore
            }
          }
          return;
        }
        let msg;
        try {
          msg = JSON.parse(rawText);
        } catch {
          return;
        }
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'ping') {
          const summaries = getRoomSummaries();
          const first = summaries[0] || null;
          const replyObj = {
            type: 'pong',
            seq: Number.isFinite(Number(msg.seq)) ? Number(msg.seq) : 0,
            netType: 'PC',
            proto: 'udp',
            rooms: summaries.length,
          };
          if (first) {
            replyObj.room = first.room;
            replyObj.hostName = first.hostName;
            replyObj.count = first.count;
            replyObj.open = first.open;
          }
          const reply = Buffer.from(JSON.stringify(replyObj));
          try {
            udpGameSocket.send(reply, 0, reply.length, rinfo.port, rinfo.address);
          } catch {
            // ignore
          }
          return;
        }

        const addrKey = `${rinfo.address}:${rinfo.port}`;

        if (msg.type === 'host' || msg.type === 'join') {
          const incomingKey = typeof msg.clientKey === 'string' ? msg.clientKey.slice(0, 48) : '';
          let existing = udpClients.get(addrKey);
          if (!existing && incomingKey) {
            for (const [k, c] of udpClients.entries()) {
              if (c.address === rinfo.address && c.clientKey === incomingKey) {
                removeClient(c);
                udpClients.delete(k);
                break;
              }
            }
          }
          if (existing && existing.room) {
            removeClient(existing);
          }

          const isHosting = msg.type === 'host';
          const roomId = sanitizeRoom(msg.open ? 'OPEN' : msg.room);
          const isOpenRoom = roomId === 'OPEN' || Boolean(msg.open);
          const existingRoom = rooms.get(roomId);

          if (!isHosting && !isOpenRoom && msg.strict === true && (!existingRoom || existingRoom.size === 0)) {
            const errBuf = Buffer.from(
              JSON.stringify({
                type: 'error',
                code: 'ROOM_NOT_FOUND',
                message: `Room ${roomId} not found. Tap Host Room first.`,
              }),
            );
            try {
              udpGameSocket.send(errBuf, 0, errBuf.length, rinfo.port, rinfo.address);
            } catch {
              // ignore
            }
            return;
          }

          const client = existing || {
            id: `u${nextId++}_${Math.random().toString(36).slice(2, 6)}`,
            transport: 'udp',
            address: rinfo.address,
            port: rinfo.port,
            clientKey: incomingKey,
            room: null,
            lastSeen: Date.now(),
            state: {
              id: '',
              name: 'Driver',
              room: roomId,
              vehicleId: 'coupe',
              paintHex: '#e13b2f',
              x: 154,
              y: 0.7,
              z: 72,
              yaw: 0,
              pitch: 0,
              roll: 0,
              steerAngle: 0,
              speedKmh: 0,
              braking: false,
              reversing: false,
              headlights: false,
              wheelSpin: 0,
              ts: Date.now(),
            },
          };
          client.address = rinfo.address;
          client.port = rinfo.port;
          client.clientKey = incomingKey;
          client.lastSeen = Date.now();
          client.state.id = client.id;
          client.room = roomId;
          client.state.room = roomId;
          client.state.name = sanitizeName(msg.name);
          client.state.vehicleId = sanitizeVehicle(msg.vehicleId);
          client.state.paintHex = sanitizeHex(msg.paintHex);
          client.state.x = safeNum(msg.x, 154);
          client.state.y = safeNum(msg.y, 0.7);
          client.state.z = safeNum(msg.z, 72);
          client.state.yaw = safeNum(msg.yaw, 0, 20);
          client.state.ts = Date.now();

          udpClients.set(addrKey, client);

          const room = getRoom(roomId);
          if (isHosting || !roomHosts.has(roomId)) {
            roomHosts.set(roomId, client.id);
            roomMeta.set(roomId, { open: isOpenRoom });
          }
          room.set(client.id, client);

          const hostId = roomHosts.get(roomId) || client.id;
          const existingPlayers = [];
          for (const [id, peer] of room.entries()) {
            if (id === client.id) continue;
            existingPlayers.push({ ...peer.state, isHost: id === hostId });
          }

          sendToClient(client, {
            type: 'welcome',
            id: client.id,
            room: roomId,
            open: isOpenRoom,
            role: client.id === hostId ? 'host' : 'guest',
            hostId,
            players: existingPlayers,
          });

          broadcastToRoom(
            roomId,
            {
              type: 'player:joined',
              player: { ...client.state, isHost: client.id === hostId },
            },
            client.id,
          );
          return;
        }

        const client = udpClients.get(addrKey);
        if (!client) return;
        client.lastSeen = Date.now();

        if (msg.type === 'heartbeat') {
          sendToClient(client, { type: 'heartbeat_ack' });
          return;
        }

        if (msg.type === 'leave') {
          removeClient(client);
          udpClients.delete(addrKey);
          return;
        }

        if (!client.room) return;

        if (msg.type === 'state') {
          if (msg.name !== undefined) client.state.name = sanitizeName(msg.name);
          if (msg.vehicleId !== undefined) client.state.vehicleId = sanitizeVehicle(msg.vehicleId);
          if (msg.paintHex !== undefined) client.state.paintHex = sanitizeHex(msg.paintHex);
          client.state.x = safeNum(msg.x, client.state.x);
          client.state.y = safeNum(msg.y, client.state.y, 200);
          client.state.z = safeNum(msg.z, client.state.z);
          client.state.yaw = safeNum(msg.yaw, client.state.yaw, 100);
          client.state.pitch = safeNum(msg.pitch, 0, 2);
          client.state.roll = safeNum(msg.roll, 0, 2);
          client.state.steerAngle = safeNum(msg.steerAngle, 0, 1.5);
          client.state.speedKmh = safeNum(msg.speedKmh, 0, 400);
          client.state.braking = Boolean(msg.braking);
          client.state.reversing = Boolean(msg.reversing);
          client.state.headlights = Boolean(msg.headlights);
          client.state.wheelSpin = safeNum(msg.wheelSpin, 0, 1000000);
          client.state.ts = Date.now();

          broadcastToRoom(
            client.room,
            { type: 'player:state', player: client.state },
            client.id,
          );
          return;
        }

        if (msg.type === 'meta') {
          if (msg.name !== undefined) client.state.name = sanitizeName(msg.name);
          if (msg.vehicleId !== undefined) client.state.vehicleId = sanitizeVehicle(msg.vehicleId);
          if (msg.paintHex !== undefined) client.state.paintHex = sanitizeHex(msg.paintHex);
          broadcastToRoom(
            client.room,
            {
              type: 'player:meta',
              id: client.id,
              name: client.state.name,
              vehicleId: client.state.vehicleId,
              paintHex: client.state.paintHex,
            },
            client.id,
          );
        }
      });
      udpGameSocket.bind(UDP_GAME_PORT, '0.0.0.0');

      udpReaper = setInterval(() => {
        const now = Date.now();
        for (const [k, client] of udpClients.entries()) {
          if (now - client.lastSeen > UDP_PEER_TIMEOUT_MS) {
            removeClient(client);
            udpClients.delete(k);
          }
        }
      }, 3000);
    } catch {
      udpGameSocket = null;
    }

    try {
      beaconSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      beaconSocket.on('error', () => {});
      beaconSocket.on('message', (msg, rinfo) => {
        if (msg.toString().trim() !== 'CARROX_DISCOVER') return;
        const summaries = getRoomSummaries();
        const ips = getLocalLanAddresses();
        const primaryIp = ips[0] || '';
        if (!primaryIp) return;
        for (const summary of summaries) {
          const buf = Buffer.from(
            JSON.stringify({
              app: 'car-rox',
              ip: primaryIp,
              port: UDP_GAME_PORT,
              proto: 'udp',
              netType: 'PC',
              room: summary.room,
              hostName: summary.hostName,
              count: summary.count,
              open: summary.open,
            }),
          );
          try {
            beaconSocket.send(buf, 0, buf.length, rinfo.port, rinfo.address);
          } catch {
            // ignore
          }
        }
      });
      beaconSocket.bind(DISCOVERY_PORT, '0.0.0.0', () => {
        try {
          beaconSocket.setBroadcast(true);
        } catch {
          // ignore
        }
      });
      beaconTimer = setInterval(() => {
        const summaries = getRoomSummaries();
        if (summaries.length === 0) return;
        const ips = getLocalLanAddresses();
        const primaryIp = ips[0] || '';
        if (!primaryIp) return;
        const targets = getBroadcastTargets(ips);
        for (const summary of summaries) {
          const buf = Buffer.from(
            JSON.stringify({
              app: 'car-rox',
              ip: primaryIp,
              port: UDP_GAME_PORT,
              proto: 'udp',
              netType: 'PC',
              room: summary.room,
              hostName: summary.hostName,
              count: summary.count,
              open: summary.open,
            }),
          );
          for (const target of targets) {
            try {
              beaconSocket.send(buf, 0, buf.length, DISCOVERY_PORT, target);
            } catch {
              // ignore
            }
          }
        }
      }, 1200);
    } catch {
      beaconSocket = null;
    }
  }

  const cleanupUdp = () => {
    if (udpReaper) {
      clearInterval(udpReaper);
      udpReaper = null;
    }
    if (beaconTimer) {
      clearInterval(beaconTimer);
      beaconTimer = null;
    }
    if (beaconSocket) {
      try {
        beaconSocket.close();
      } catch {
        // ignore
      }
      beaconSocket = null;
    }
    if (udpGameSocket) {
      try {
        udpGameSocket.close();
      } catch {
        // ignore
      }
      udpGameSocket = null;
    }
    udpClients.clear();
  };

  wss.on('close', () => {
    clearInterval(heartbeat);
    cleanupUdp();
  });

  return {
    wss,
    getRoomSummaries,
    close: () => {
      clearInterval(heartbeat);
      cleanupUdp();
      wss.close();
    },
  };
}
