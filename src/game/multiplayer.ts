import type {
  LanConnectionStatus,
  LanJoinMode,
  LanPlayerSummary,
  RemotePlayerState,
  VehicleId,
} from './types';

export const DEFAULT_ONLINE_RELAY_URL =
  'wss://ais-pre-34nigp4xqrr6in5u2rsyqw-1002596861071.asia-southeast1.run.app/ws';

export function isStandaloneNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:') return true;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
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
  onStatusChange: (status: LanConnectionStatus, error?: string) => void;
  onSelfId: (id: string | null, room: string, role?: 'host' | 'guest') => void;
  onPlayersChange: (players: LanPlayerSummary[]) => void;
  onRemoteJoined: (player: RemotePlayerState) => void;
  onRemoteState: (player: RemotePlayerState) => void;
  onRemoteMeta: (id: string, name: string, vehicleId: VehicleId, paintHex: string) => void;
  onRemoteLeft: (id: string) => void;
}

export interface JoinLanOptions {
  mode: LanJoinMode;
  hostUrl?: string; // e.g. "" for current origin, or "192.168.1.42:3000" or "wss://..."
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
    return `ws://${trimmed.replace(/\/$/, '')}/ws`;
  }

  if (isStandaloneNativeApp()) {
    return DEFAULT_ONLINE_RELAY_URL;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function buildApiLanInfoUrl(customHost?: string): string {
  const trimmed = (customHost || '').trim();
  if (trimmed) {
    if (trimmed.startsWith('https://')) return `${trimmed.replace(/\/$/, '')}/api/lan-info`;
    if (trimmed.startsWith('http://')) return `${trimmed.replace(/\/$/, '')}/api/lan-info`;
    if (trimmed.startsWith('wss://')) return `${trimmed.replace('wss://', 'https://').replace(/\/ws$/, '').replace(/\/$/, '')}/api/lan-info`;
    if (trimmed.startsWith('ws://')) return `${trimmed.replace('ws://', 'http://').replace(/\/ws$/, '').replace(/\/$/, '')}/api/lan-info`;
    return `http://${trimmed.replace(/\/$/, '')}/api/lan-info`;
  }
  if (isStandaloneNativeApp()) {
    return DEFAULT_ONLINE_RELAY_URL.replace('wss://', 'https://').replace(/\/ws$/, '/api/lan-info');
  }
  return '/api/lan-info';
}

export class LanMultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: LanCallbacks;
  private status: LanConnectionStatus = 'disconnected';
  private selfId: string | null = null;
  private currentOptions: JoinLanOptions | null = null;
  private manualDisconnect = false;
  private fatalError = false;
  private reconnectTimer = 0;
  private lastSendTime = 0;
  private summaries = new Map<string, LanPlayerSummary>();

  constructor(callbacks: LanCallbacks) {
    this.cb = callbacks;
  }

  private setStatus(status: LanConnectionStatus, error?: string) {
    this.status = status;
    this.cb.onStatusChange(status, error);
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
    this.currentOptions = { ...options };
    this.openSocket();
  }

  private openSocket() {
    const opts = this.currentOptions;
    if (!opts) return;

    this.setStatus('connecting');
    let url = '';
    try {
      url = buildWsUrl(opts.hostUrl);
    } catch {
      this.fatalError = true;
      this.setStatus('error', 'Invalid server / host IP');
      return;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.fatalError = true;
      this.setStatus('error', 'Could not open WebSocket connection');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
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
        this.fatalError = true;
        this.manualDisconnect = true;
        this.setStatus('error', msg.message || 'Room error');
        try {
          ws.close();
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'welcome' && msg.id) {
        this.selfId = msg.id;
        this.summaries.clear();
        this.setStatus('connected');
        this.cb.onSelfId(msg.id, msg.room || opts.room, msg.role || (opts.mode === 'host' ? 'host' : 'guest'));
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
      if (this.status !== 'connected' && !this.fatalError) {
        this.setStatus(
          'error',
          isStandaloneNativeApp() && !opts.hostUrl
            ? 'Server unreachable — check Wi-Fi or enter Host IP'
            : 'Could not reach server / host IP',
        );
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.selfId = null;
      this.summaries.clear();
      this.emitSummaries();
      if (this.fatalError) {
        this.cb.onSelfId(null, '');
        return;
      }
      if (!this.manualDisconnect && this.currentOptions) {
        this.setStatus('connecting', 'Reconnecting...');
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.manualDisconnect && this.currentOptions) {
            this.openSocket();
          }
        }, 2500);
      } else {
        this.setStatus('disconnected');
        this.cb.onSelfId(null, '');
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
    window.clearTimeout(this.reconnectTimer);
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
