import { useEffect, useState } from 'react';
import { Check, Copy, Users, Wifi, X } from 'lucide-react';
import type { LanConnectionStatus, LanPlayerSummary } from '../game/types';

interface LanModalProps {
  open: boolean;
  status: LanConnectionStatus;
  error?: string;
  room: string;
  playerName: string;
  hostUrl: string;
  players: LanPlayerSummary[];
  onClose: () => void;
  onChangeRoom: (v: string) => void;
  onChangeName: (v: string) => void;
  onChangeHost: (v: string) => void;
  onJoin: () => void;
  onLeave: () => void;
}

interface LanInfoResp {
  port: number;
  ips: string[];
  primaryIp: string;
  rooms: { room: string; count: number }[];
}

export function LanModal({
  open,
  status,
  error,
  room,
  playerName,
  hostUrl,
  players,
  onClose,
  onChangeRoom,
  onChangeName,
  onChangeHost,
  onJoin,
  onLeave,
}: LanModalProps) {
  const [lanInfo, setLanInfo] = useState<LanInfoResp | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/lan-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.primaryIp) setLanInfo(data);
      })
      .catch(() => {
        // Standalone file:// desktop build may reach localhost:3000 instead
        fetch('http://localhost:3000/api/lan-info')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.primaryIp) setLanInfo(data);
          })
          .catch(() => {});
      });
  }, [open, status]);

  if (!open) return null;

  const shareAddress = lanInfo ? `${lanInfo.primaryIp}:${lanInfo.port}` : '';

  const handleCopy = () => {
    if (!shareAddress) return;
    navigator.clipboard?.writeText(shareAddress).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-[360px] rounded-2xl border border-white/15 bg-[#0f1722] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-base font-bold text-white">LAN Multiplayer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            aria-label="Close LAN menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          {shareAddress && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
              <div>
                <div className="text-[10px] text-emerald-200/80">Your LAN Host Address</div>
                <div className="font-mono text-xs font-semibold text-emerald-300">{shareAddress}</div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex h-7 items-center gap-1 rounded-md bg-emerald-500/20 px-2 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/30"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          <div>
            <label className="mb-1 block text-slate-300">Driver Name</label>
            <input
              type="text"
              value={playerName}
              maxLength={18}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Driver"
              className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-slate-300">Room Code</label>
              <input
                type="text"
                value={room}
                maxLength={16}
                onChange={(e) => onChangeRoom(e.target.value.toUpperCase())}
                placeholder="MAIN"
                className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 font-mono text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-300">Host IP (optional)</label>
              <input
                type="text"
                value={hostUrl}
                onChange={(e) => onChangeHost(e.target.value)}
                placeholder="Auto / same Wi-Fi"
                className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 font-mono text-[11px] text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-[11px]">
            <span className="text-slate-400">Status</span>
            <span
              className={`font-semibold capitalize ${
                status === 'connected'
                  ? 'text-emerald-400'
                  : status === 'connecting'
                    ? 'text-amber-400'
                    : status === 'error'
                      ? 'text-red-400'
                      : 'text-slate-300'
              }`}
            >
              {status === 'error' && error ? error : status}
            </span>
          </div>

          {status === 'connected' && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                <span>In Room {room || 'MAIN'} ({players.length + 1})</span>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-white">
                  <span>{playerName || 'Driver'} (You)</span>
                  <span className="text-[10px] text-amber-400">Active</span>
                </div>
                {players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: p.paintHex }}
                      />
                      {p.name}
                    </span>
                    <span className="text-[10px] uppercase text-slate-400">{p.vehicleId}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            {status === 'connected' ? (
              <button
                type="button"
                onClick={onLeave}
                className="w-full rounded-xl border border-red-400/40 bg-red-500/15 py-2.5 font-display text-sm font-bold text-red-300 hover:bg-red-500/25"
              >
                Leave LAN Room
              </button>
            ) : (
              <button
                type="button"
                onClick={onJoin}
                className="w-full rounded-xl bg-emerald-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                {status === 'connecting' ? 'Connecting...' : 'Join / Host Room'}
              </button>
            )}
          </div>
          <p className="text-center text-[10px] leading-snug text-slate-400">
            Leave Host IP blank to use this server, or enter a friend&apos;s PC LAN IP (e.g. 192.168.1.42:3000) on the same Wi-Fi.
          </p>
        </div>
      </div>
    </div>
  );
}
