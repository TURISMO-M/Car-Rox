import type {
  LanConnectionStatus,
  LanPlayerSummary,
  RemotePlayerState,
  VehicleId,
} from './types';

export interface LanCallbacks {
  onStatusChange: (status: LanConnectionStatus, error?: string) => void;
  onSelfId: (id: string | null, room: string) => void;
  onPlayersChange: (players: LanPlayerSummary[]) => void;
  onRemoteJoined: (player: RemotePlayerState) => void;
  onRemoteState: (player: RemotePlayerState) => void;
  onRemoteMeta: (id: string, name: string, vehicleId: VehicleId, paintHex: string) => void;
  onRemoteLeft: (id: string) => void;
}

export interface JoinLanOptions {
  hostUrl?: string; // e.g. "" for current origin, or "192.168.1.42:3000"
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

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class LanMultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: LanCallbacks;
  private status: LanConnectionStatus = 'disconnected';
  private selfId: string | null = null;
  private currentOptions: JoinLanOptions | null = null;
  private manualDisconnect = false;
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
      this.setStatus('error', 'Invalid LAN host address');
      return;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.setStatus('error', 'Could not open WebSocket connection');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      ws.send(
        JSON.stringify({
          type: 'join',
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
        room?: string;
        players?: RemotePlayerState[];
        player?: RemotePlayerState;
        name?: string;
        vehicleId?: VehicleId;
        paintHex?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'welcome' && msg.id) {
        this.selfId = msg.id;
        this.summaries.clear();
        this.setStatus('connected');
        this.cb.onSelfId(msg.id, msg.room || opts.room);
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) {
            if (p.id === msg.id) continue;
            this.summaries.set(p.id, {
              id: p.id,
              name: p.name,
              vehicleId: p.vehicleId,
              paintHex: p.paintHex,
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
        this.summaries.set(msg.id, { id: msg.id, name, vehicleId, paintHex });
        this.cb.onRemoteMeta(msg.id, name, vehicleId, paintHex);
        this.emitSummaries();
        return;
      }

      if (msg.type === 'player:left' && msg.id) {
        this.summaries.delete(msg.id);
        this.cb.onRemoteLeft(msg.id);
        this.emitSummaries();
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (this.status !== 'connected') {
        this.setStatus('error', 'Could not reach LAN host');
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.selfId = null;
      this.summaries.clear();
      this.emitSummaries();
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
