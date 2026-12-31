import type {
  LanConnectionStatus,
  LanJoinMode,
  LanPlayerSummary,
  RemotePlayerState,
  VehicleId,
} from './types';

export const OPEN_ROOM_CODE = 'OPEN';
export const DEFAULT_ONLINE_RELAY_URL =
  'wss://ais-pre-34nigp4xqrr6in5u2rsyqw-1002596861071.asia-southeast1.run.app';

export interface DiscoveredLanRoom {
  ip: string;
  port: number;
  room: string;
  hostName: string;
  count: number;
  open: boolean;
}

interface CarRoxNativeApi {
  exitApp?: () => void;
  startLanServer?: () => string;
  stopLanServer?: () => void;
  hostConnect?: (joinJson: string) => void;
  hostSend?: (msgJson: string) => void;
  hostDisconnect?: () => void;
  peerConnect?: (hostAddress: string, port: number, joinJson: string) => void;
  peerSend?: (msgJson: string) => void;
  peerDisconnect?: () => void;
  getLanInfo?: () => string;
  scanLanHosts?: (callbackName: string) => void;
}

function getNativeBridge(): CarRoxNativeApi | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { CarRoxNative?: CarRoxNativeApi };
  return win.CarRoxNative ?? null;
}

export function isElectronFileApp(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'file:';
}

export function isCapacitorAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'capacitor:') return true;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function isNativeAndroidLanHostAvailable(): boolean {
  return Boolean(getNativeBridge()?.hostConnect || getNativeBridge()?.startLanServer);
}

export function isOnlineRelayUrl(url?: string): boolean {
  const s = (url || '').trim().toLowerCase();
  return s.startsWith('wss://') || s.startsWith('https://') || s.includes('ais-pre-');
}

export function isStandaloneNativeApp(): boolean {
  return isCapacitorAndroidApp();
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function parseHostAndPort(rawHost: string): { host: string; port: number } {
  let clean = rawHost.trim();
  clean = clean.replace(/^wss?:\/\//i, '').replace(/^https?:\/\//i, '');
  clean = clean.split('/')[0];
  const colon = clean.lastIndexOf(':');
  if (colon > 0) {
    const h = clean.slice(0, colon);
    const p = Number(clean.slice(colon + 1));
    return { host: h, port: Number.isFinite(p) && p > 0 ? p : 3000 };
  }
  return { host: clean, port: 3000 };
}

export function startNativeAndroidLanServer(): {
  ok: boolean;
  port: number;
  ips: string[];
  primaryIp: string;
  error?: string;
} | null {
  const bridge = getNativeBridge();
  if (!bridge?.startLanServer) return null;
  try {
    const raw = bridge.startLanServer();
    return JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      port: 3000,
      ips: [],
      primaryIp: '',
      error: err instanceof Error ? err.message : 'Failed to start phone server',
    };
  }
}

export function getNativeAndroidLanInfo(): {
  running: boolean;
  port: number;
  ips: string[];
  primaryIp: string;
  rooms: { room: string; count: number; hostName?: string; open?: boolean }[];
} | null {
  const bridge = getNativeBridge();
  if (!bridge?.getLanInfo) return null;
  try {
    return JSON.parse(bridge.getLanInfo());
  } catch {
    return null;
  }
}

export function scanNativeLanHosts(timeoutMs = 3000): Promise<DiscoveredLanRoom[]> {
  const bridge = getNativeBridge();
  if (!bridge?.scanLanHosts) {
    return Promise.resolve([]);
  }
  return new Promise((resolve) => {
    const cbName = `__carRoxScan_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const win = window as unknown as Record<string, unknown>;
    let done = false;
    const finish = (rooms: DiscoveredLanRoom[]) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      delete win[cbName];
      resolve(rooms);
    };
    const timer = window.setTimeout(() => finish([]), timeoutMs);
    win[cbName] = (jsonStr: string) => {
      try {
        const parsed = JSON.parse(jsonStr);
        finish(Array.isArray(parsed) ? parsed : []);
      } catch {
        finish([]);
      }
    };
    try {
      bridge.scanLanHosts!(cbName);
    } catch {
      finish([]);
    }
  });
}

export interface LanCallbacks {
  onStatusChange: (status: LanConnectionStatus, error?: string, mode?: LanJoinMode | null) => void;
  onSelfId: (id: string | null, room: string, role?: 'host' | 'guest') => void;
  onPlayersChange: (players: LanPlayerSummary[]) => void;
  onRemoteJoined: (player: RemotePlayerState) => void;
  onRemoteState: (player: RemotePlayerState) => void;
  onRemoteMeta: (id: string, name: string, vehicleId: VehicleId, paintHex: string) => void;
  onRemoteLeft: (id: string) => void;
}

export interface JoinLanOptions {
  mode: LanJoinMode;
  hostUrl?: string;
  room: string;
  open?: boolean;
  name: string;
  vehicleId: VehicleId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export function buildWsUrl(customHost?: string, mode?: LanJoinMode): string {
  const trimmed = (customHost || '').trim();

  if (mode === 'host' && isNativeAndroidLanHostAvailable() && !isOnlineRelayUrl(trimmed)) {
    return 'ws://127.0.0.1:3000/ws';
  }

  if (trimmed) {
    if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
      return trimmed.endsWith('/ws') ? trimmed : `${trimmed.replace(/\/$/, '')}/ws`;
    }
    if (trimmed.startsWith('http://')) {
      return `${trimmed.replace('http://', 'ws://').replace(/\/$/, '')}/ws`;
    }
    if (trimmed.startsWith('https://')) {
      return `${trimmed.replace('https://', 'wss://').replace(/\/$/, '')}/ws`;
    }
    const withPort = trimmed.includes(':') ? trimmed : `${trimmed}:3000`;
    return `ws://${withPort.replace(/\/$/, '')}/ws`;
  }

  if (isElectronFileApp()) {
    return 'ws://127.0.0.1:3000/ws';
  }

  if (isCapacitorAndroidApp()) {
    return '';
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function buildApiLanInfoUrl(customHost?: string): string {
  const trimmed = (customHost || '').trim();
  if (trimmed) {
    if (trimmed.startsWith('https://')) return `${trimmed.replace(/\/$/, '')}/api/lan-info`;
    if (trimmed.startsWith('http://')) return `${trimmed.replace(/\/$/, '')}/api/lan-info`;
    if (trimmed.startsWith('wss://')) {
      return `${trimmed.replace('wss://', 'https://').replace(/\/ws$/, '').replace(/\/$/, '')}/api/lan-info`;
    }
    if (trimmed.startsWith('ws://')) {
      return `${trimmed.replace('ws://', 'http://').replace(/\/ws$/, '').replace(/\/$/, '')}/api/lan-info`;
    }
    const withPort = trimmed.includes(':') ? trimmed : `${trimmed}:3000`;
    return `http://${withPort.replace(/\/$/, '')}/api/lan-info`;
  }
  if (isElectronFileApp()) {
    return 'http://127.0.0.1:3000/api/lan-info';
  }
  if (isCapacitorAndroidApp()) {
    return '';
  }
  return '/api/lan-info';
}

type TransportKind = 'none' | 'ws' | 'native-host' | 'native-peer';

interface IncomingLanMessage {
  type: string;
  id?: string;
  hostId?: string;
  role?: 'host' | 'guest';
  room?: string;
  open?: boolean;
  message?: string;
  players?: (RemotePlayerState & { isHost?: boolean })[];
  player?: RemotePlayerState & { isHost?: boolean };
  name?: string;
  vehicleId?: VehicleId;
  paintHex?: string;
}

export class LanMultiplayerClient {
  private ws: WebSocket | null = null;
  private transport: TransportKind = 'none';
  private cb: LanCallbacks;
  private status: LanConnectionStatus = 'disconnected';
  private pendingMode: LanJoinMode | null = null;
  private selfId: string | null = null;
  private currentOptions: JoinLanOptions | null = null;
  private manualDisconnect = false;
  private fatalError = false;
  private everConnected = false;
  private connectTimer = 0;
  private reconnectTimer = 0;
  private lastSendTime = 0;
  private summaries = new Map<string, LanPlayerSummary>();

  constructor(callbacks: LanCallbacks) {
    this.cb = callbacks;
  }

  private setStatus(status: LanConnectionStatus, error?: string, mode: LanJoinMode | null = null) {
    this.status = status;
    this.pendingMode = status === 'connecting' ? mode : null;
    this.cb.onStatusChange(status, error, this.pendingMode);
  }

  private emitSummaries() {
    this.cb.onPlayersChange(Array.from(this.summaries.values()));
  }

  public getStatus(): LanConnectionStatus {
    return this.status;
  }

  public connect(options: JoinLanOptions) {
    this.disconnect(false);
    this.manualDisconnect = false;
    this.fatalError = false;
    this.everConnected = false;
    this.currentOptions = { ...options };
    this.openConnection();
  }

  private clearTimers() {
    window.clearTimeout(this.connectTimer);
    window.clearTimeout(this.reconnectTimer);
  }

  private installNativeEventHook() {
    const win = window as unknown as { __carRoxLanNativeEvent?: (raw: string) => void };
    win.__carRoxLanNativeEvent = (raw: string) => {
      if (this.transport !== 'native-host' && this.transport !== 'native-peer') return;
      let msg: IncomingLanMessage;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.type === '__native_error') {
        this.clearTimers();
        this.fatalError = true;
        this.manualDisconnect = true;
        this.transport = 'none';
        this.setStatus('error', msg.message || 'Could not reach host.');
        this.cb.onSelfId(null, '');
        return;
      }
      if (msg.type === '__native_close') {
        this.clearTimers();
        this.transport = 'none';
        this.selfId = null;
        this.summaries.clear();
        this.emitSummaries();
        if (!this.fatalError) {
          this.setStatus('disconnected');
        }
        this.cb.onSelfId(null, '');
        return;
      }
      this.handleMessage(msg);
    };
  }

  private buildJoinPayload(opts: JoinLanOptions): string {
    const isOpenRoom = opts.open !== false && (opts.open === true || opts.room === OPEN_ROOM_CODE);
    return JSON.stringify({
      type: opts.mode === 'host' ? 'host' : 'join',
      open: isOpenRoom,
      strict: opts.mode === 'join' && !isOpenRoom,
      room: isOpenRoom ? OPEN_ROOM_CODE : opts.room,
      name: opts.name,
      vehicleId: opts.vehicleId,
      paintHex: opts.paintHex,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      yaw: opts.yaw,
    });
  }

  private handleMessage(msg: IncomingLanMessage) {
    const opts = this.currentOptions;
    if (!opts) return;

    if (msg.type === 'error') {
      this.clearTimers();
      this.fatalError = true;
      this.manualDisconnect = true;
      this.setStatus('error', msg.message || 'Room error.');
      this.closeTransportOnly();
      return;
    }

    if (msg.type === 'welcome' && msg.id) {
      this.clearTimers();
      this.selfId = msg.id;
      this.everConnected = true;
      this.summaries.clear();
      this.setStatus('connected', undefined, null);
      this.cb.onSelfId(
        msg.id,
        msg.room || opts.room || OPEN_ROOM_CODE,
        msg.role || (opts.mode === 'host' ? 'host' : 'guest'),
      );
      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          if (p.id === msg.id) continue;
          this.summaries.set(p.id, {
            id: p.id,
            name: p.name,
            vehicleId: p.vehicleId,
            paintHex: p.paintHex,
            isHost: Boolean(p.isHost),
          });
          this.cb.onRemoteJoined(p);
        }
      }
      this.emitSummaries();
      return;
    }

    if (msg.type === 'player:joined' && msg.player) {
      const p = msg.player;
      if (p.id === this.selfId) return;
      this.summaries.set(p.id, {
        id: p.id,
        name: p.name,
        vehicleId: p.vehicleId,
        paintHex: p.paintHex,
        isHost: Boolean(p.isHost),
      });
      this.cb.onRemoteJoined(p);
      this.emitSummaries();
      return;
    }

    if (msg.type === 'player:state' && msg.player) {
      const p = msg.player;
      if (p.id === this.selfId) return;
      if (!this.summaries.has(p.id)) {
        this.summaries.set(p.id, {
          id: p.id,
          name: p.name,
          vehicleId: p.vehicleId,
          paintHex: p.paintHex,
        });
        this.cb.onRemoteJoined(p);
        this.emitSummaries();
      } else {
        this.cb.onRemoteState(p);
      }
      return;
    }

    if (msg.type === 'player:meta' && msg.id) {
      if (msg.id === this.selfId) return;
      const existing = this.summaries.get(msg.id);
      const name = msg.name ?? existing?.name ?? 'Driver';
      const vehicleId = msg.vehicleId ?? existing?.vehicleId ?? 'coupe';
      const paintHex = msg.paintHex ?? existing?.paintHex ?? '#e13b2f';
      this.summaries.set(msg.id, {
        id: msg.id,
        name,
        vehicleId,
        paintHex,
        isHost: existing?.isHost,
      });
      this.cb.onRemoteMeta(msg.id, name, vehicleId, paintHex);
      this.emitSummaries();
      return;
    }

    if (msg.type === 'player:left' && msg.id) {
      this.summaries.delete(msg.id);
      if (msg.hostId && this.summaries.has(msg.hostId)) {
        const nextHost = this.summaries.get(msg.hostId)!;
        this.summaries.set(msg.hostId, { ...nextHost, isHost: true });
      }
      this.cb.onRemoteLeft(msg.id);
      this.emitSummaries();
    }
  }

  private openConnection() {
    const opts = this.currentOptions;
    if (!opts) return;

    this.clearTimers();
    const bridge = getNativeBridge();
    const usingRelay = isOnlineRelayUrl(opts.hostUrl);

    // 1. Android APK HOST -> direct in-process Java server (bypasses WebView loopback completely!)
    if (opts.mode === 'host' && !usingRelay && bridge?.hostConnect) {
      this.installNativeEventHook();
      this.transport = 'native-host';
      this.setStatus('connecting', undefined, 'host');
      this.connectTimer = window.setTimeout(() => {
        if (this.status !== 'connecting' || this.transport !== 'native-host') return;
        this.fatalError = true;
        this.setStatus('error', 'Phone host server timed out. Please try again.');
        this.closeTransportOnly();
      }, 6000);
      try {
        bridge.hostConnect(this.buildJoinPayload(opts));
      } catch (err) {
        this.clearTimers();
        this.fatalError = true;
        this.transport = 'none';
        this.setStatus(
          'error',
          err instanceof Error ? err.message : 'Failed to start phone host server.',
        );
      }
      return;
    }

    // 2. Android APK JOIN (Wi-Fi / Hotspot LAN IP) -> native Java TCP WebSocket client (bypasses WebView ws:// blocks!)
    if (opts.mode === 'join' && !usingRelay && opts.hostUrl?.trim() && bridge?.peerConnect) {
      const { host, port } = parseHostAndPort(opts.hostUrl);
      if (!host) {
        this.fatalError = true;
        this.setStatus('error', 'Invalid Host IP address.');
        return;
      }
      this.installNativeEventHook();
      this.transport = 'native-peer';
      this.setStatus('connecting', undefined, 'join');
      this.connectTimer = window.setTimeout(() => {
        if (this.status !== 'connecting' || this.transport !== 'native-peer') return;
        this.fatalError = true;
        this.manualDisconnect = true;
        this.setStatus(
          'error',
          `Timed out reaching ${host}:${port}. Check same Wi-Fi/Hotspot and that Host is open.`,
        );
        this.closeTransportOnly();
      }, 6500);
      try {
        bridge.peerConnect(host, port, this.buildJoinPayload(opts));
      } catch (err) {
        this.clearTimers();
        this.fatalError = true;
        this.transport = 'none';
        this.setStatus(
          'error',
          err instanceof Error ? err.message : `Could not reach ${host}:${port}.`,
        );
      }
      return;
    }

    // 3. Fallback / PC / Web / Online Relay (standard WebSocket)
    let url = '';
    try {
      url = buildWsUrl(opts.hostUrl, opts.mode);
    } catch {
      this.fatalError = true;
      this.setStatus('error', 'Invalid Host IP address.');
      return;
    }

    if (!url) {
      this.fatalError = true;
      this.setStatus(
        'error',
        'No room selected. Tap Scan to find nearby hosts, or enter the Host IP.',
      );
      return;
    }

    this.transport = 'ws';
    this.setStatus('connecting', undefined, opts.mode);

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.fatalError = true;
      this.transport = 'none';
      this.setStatus('error', `Could not connect to ${opts.hostUrl || 'local server'}.`);
      return;
    }
    this.ws = ws;

    this.connectTimer = window.setTimeout(() => {
      if (this.ws !== ws || this.status !== 'connecting') return;
      this.fatalError = true;
      this.manualDisconnect = true;
      this.setStatus(
        'error',
        usingRelay
          ? 'Online Relay did not respond. Publish the web app first, or host on Wi-Fi / Hotspot.'
          : opts.hostUrl
            ? `Timed out reaching ${opts.hostUrl}. Make sure both devices share the same Wi-Fi/Hotspot (and allow port 3000 in PC Firewall).`
            : 'Local LAN server did not respond. Try again or tap Scan.',
      );
      try {
        ws.close();
      } catch {
        // ignore
      }
    }, 6000);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      window.clearTimeout(this.connectTimer);
      ws.send(this.buildJoinPayload(opts));
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let msg: IncomingLanMessage;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      this.handleMessage(msg);
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      if (!this.everConnected && !this.fatalError) {
        this.fatalError = true;
        this.manualDisconnect = true;
        this.setStatus(
          'error',
          usingRelay
            ? 'Cannot reach the Online Relay. Publish the web app first, or host directly on Wi-Fi / Hotspot.'
            : opts.hostUrl
              ? `Cannot reach ${opts.hostUrl}. Check same Wi-Fi/Hotspot, host is running, and PC Firewall allows port 3000.`
              : 'Local LAN server not running. Tap Host Open Room or Scan for nearby hosts.',
        );
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      this.ws = null;
      this.transport = 'none';
      this.selfId = null;
      this.summaries.clear();
      this.emitSummaries();
      if (this.fatalError || this.manualDisconnect || !this.everConnected) {
        if (!this.fatalError) {
          this.setStatus('disconnected');
        }
        this.cb.onSelfId(null, '');
        return;
      }
      if (this.currentOptions) {
        this.setStatus('connecting', 'Reconnecting...', this.currentOptions.mode);
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.manualDisconnect && this.currentOptions) {
            this.openConnection();
          }
        }, 2500);
      }
    };
  }

  private sendRaw(jsonStr: string) {
    const bridge = getNativeBridge();
    if (this.transport === 'native-host') {
      bridge?.hostSend?.(jsonStr);
      return;
    }
    if (this.transport === 'native-peer') {
      bridge?.peerSend?.(jsonStr);
      return;
    }
    if (this.transport === 'ws' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(jsonStr);
    }
  }

  private closeTransportOnly() {
    const bridge = getNativeBridge();
    const prev = this.transport;
    this.transport = 'none';
    if (prev === 'native-host') {
      bridge?.hostDisconnect?.();
    } else if (prev === 'native-peer') {
      bridge?.peerDisconnect?.();
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public sendState(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    roll: number;
    steerAngle: number;
    speedKmh: number;
    braking: boolean;
    reversing: boolean;
    headlights: boolean;
    wheelSpin: number;
  }) {
    if (this.transport === 'none' || this.status !== 'connected') return;
    const now = performance.now();
    if (now - this.lastSendTime < 55) return;
    this.lastSendTime = now;
    this.sendRaw(JSON.stringify({ type: 'state', ...payload }));
  }

  public sendMeta(meta: { name?: string; vehicleId?: VehicleId; paintHex?: string }) {
    if (this.currentOptions) {
      if (meta.name !== undefined) this.currentOptions.name = meta.name;
      if (meta.vehicleId !== undefined) this.currentOptions.vehicleId = meta.vehicleId;
      if (meta.paintHex !== undefined) this.currentOptions.paintHex = meta.paintHex;
    }
    if (this.transport === 'none' || this.status !== 'connected') return;
    this.sendRaw(JSON.stringify({ type: 'meta', ...meta }));
  }

  public disconnect(notify = true) {
    this.manualDisconnect = true;
    this.fatalError = false;
    this.everConnected = false;
    this.clearTimers();
    this.closeTransportOnly();
    this.selfId = null;
    this.summaries.clear();
    if (notify) {
      this.emitSummaries();
      this.setStatus('disconnected');
      this.cb.onSelfId(null, '');
    }
  }
}
