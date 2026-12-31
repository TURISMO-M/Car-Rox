import type {
  LanConnectionStatus,
  LanJoinMode,
  LanPlayerSummary,
  RemotePlayerState,
  VehicleId,
} from './types';

export const DEFAULT_ONLINE_RELAY_URL =
  'wss://ais-pre-34nigp4xqrr6in5u2rsyqw-1002596861071.asia-southeast1.run.app';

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
  hostUrl?: string; // e.g. "" for local/current server, or "192.168.1.42:3000"
  room: string;
  name: string;
  vehicleId: VehicleId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export function buildWsUrl(customHost?: string): string {
  const trimmed = (customHost || '').trim();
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

  // Packaged Windows desktop app connects to its own built-in LAN server!
  if (isElectronFileApp()) {
    return 'ws://127.0.0.1:3000/ws';
  }

  // Android APK has no built-in Node server — caller should provide the Host PC's Wi-Fi IP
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

export class LanMultiplayerClient {
  private ws: WebSocket | null = null;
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
    this.openSocket();
  }

  private clearTimers() {
    window.clearTimeout(this.connectTimer);
    window.clearTimeout(this.reconnectTimer);
  }

  private openSocket() {
    const opts = this.currentOptions;
    if (!opts) return;

    this.clearTimers();

    let url = '';
    try {
      url = buildWsUrl(opts.hostUrl);
    } catch {
      this.fatalError = true;
      this.setStatus('error', 'Invalid Host IP address.');
      return;
    }

    if (!url) {
      this.fatalError = true;
      this.setStatus(
        'error',
        'Enter the Host PC Wi-Fi IP first (shown on PC LAN menu, e.g. 192.168.1.42:3000).',
      );
      return;
    }

    this.setStatus('connecting', undefined, opts.mode);

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.fatalError = true;
      this.setStatus('error', `Could not connect to ${opts.hostUrl || 'local server'}.`);
      return;
    }
    this.ws = ws;

    // 6-second timeout so Hosting / Joining never gets stuck spinning forever
    this.connectTimer = window.setTimeout(() => {
      if (this.ws !== ws || this.status !== 'connecting') return;
      this.fatalError = true;
      this.manualDisconnect = true;
      this.setStatus(
        'error',
        opts.hostUrl?.includes('ais-pre-')
          ? 'Online Relay did not respond. Publish/share the app first, or use a PC Wi-Fi Host IP.'
          : opts.hostUrl
            ? `Timed out reaching ${opts.hostUrl}. Check same Wi-Fi, firewall, or server URL.`
            : 'Local LAN server did not respond. Restart Car-Rox or enter a Host IP / Relay URL.',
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
      ws.send(
        JSON.stringify({
          type: opts.mode === 'host' ? 'host' : 'join',
          strict: opts.mode === 'join',
          room: opts.room,
          name: opts.name,
          vehicleId: opts.vehicleId,
          paintHex: opts.paintHex,
          x: opts.x,
          y: opts.y,
          z: opts.z,
          yaw: opts.yaw,
        }),
      );
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let msg: {
        type: string;
        id?: string;
        hostId?: string;
        role?: 'host' | 'guest';
        room?: string;
        message?: string;
        players?: (RemotePlayerState & { isHost?: boolean })[];
        player?: RemotePlayerState & { isHost?: boolean };
        name?: string;
        vehicleId?: VehicleId;
        paintHex?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'error') {
        this.clearTimers();
        this.fatalError = true;
        this.manualDisconnect = true;
        this.setStatus('error', msg.message || 'Room error.');
        try {
          ws.close();
        } catch {
          // ignore
        }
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
          msg.room || opts.room,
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
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      if (!this.everConnected && !this.fatalError) {
        this.fatalError = true;
        this.manualDisconnect = true;
        this.setStatus(
          'error',
          opts.hostUrl?.includes('ais-pre-')
            ? 'Cannot reach the Online Relay. Publish/share the app first, or use a PC Wi-Fi Host IP.'
            : opts.hostUrl
              ? `Cannot reach ${opts.hostUrl}. Check Wi-Fi and that Host / Relay is running.`
              : 'Local LAN server not running. Start Car-Rox on PC or enter a Host IP / Relay URL.',
        );
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      this.ws = null;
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
            this.openSocket();
          }
        }, 2500);
      }
    };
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
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    // ~18 Hz delta updates for crisp motion with tiny LAN bandwidth
    if (now - this.lastSendTime < 55) return;
    this.lastSendTime = now;
    this.ws.send(JSON.stringify({ type: 'state', ...payload }));
  }

  public sendMeta(meta: { name?: string; vehicleId?: VehicleId; paintHex?: string }) {
    if (this.currentOptions) {
      if (meta.name !== undefined) this.currentOptions.name = meta.name;
      if (meta.vehicleId !== undefined) this.currentOptions.vehicleId = meta.vehicleId;
      if (meta.paintHex !== undefined) this.currentOptions.paintHex = meta.paintHex;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'meta', ...meta }));
  }

  public disconnect(notify = true) {
    this.manualDisconnect = true;
    this.fatalError = false;
    this.everConnected = false;
    this.clearTimers();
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
    this.selfId = null;
    this.summaries.clear();
    if (notify) {
      this.emitSummaries();
      this.setStatus('disconnected');
      this.cb.onSelfId(null, '');
    }
  }
}
