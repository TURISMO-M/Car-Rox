import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  LogIn,
  Radio,
  RefreshCw,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  DEFAULT_ONLINE_RELAY_URL,
  buildApiLanInfoUrl,
  generateRoomCode,
  isCapacitorAndroidApp,
} from '../game/multiplayer';
import type { LanConnectionStatus, LanJoinMode, LanPlayerSummary } from '../game/types';

interface LanModalProps {
  open: boolean;
  status: LanConnectionStatus;
  pendingMode: LanJoinMode | null;
  error?: string;
  role: 'host' | 'guest' | null;
  room: string;
  playerName: string;
  hostUrl: string;
  players: LanPlayerSummary[];
  onClose: () => void;
  onChangeRoom: (v: string) => void;
  onChangeName: (v: string) => void;
  onChangeHost: (v: string) => void;
  onHost: (roomCode: string) => void;
  onJoin: (roomCode: string) => void;
  onLeave: () => void;
}

interface LanInfoResp {
  port: number;
  ips: string[];
  primaryIp: string;
  rooms: { room: string; count: number; hostName?: string }[];
}

export function LanModal({
  open,
  status,
  pendingMode,
  error,
  role,
  room,
  playerName,
  hostUrl,
  players,
  onClose,
  onChangeRoom,
  onChangeName,
  onChangeHost,
  onHost,
  onJoin,
  onLeave,
}: LanModalProps) {
  const [lanInfo, setLanInfo] = useState<LanInfoResp | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [view, setView] = useState<'host' | 'join'>(() =>
    isCapacitorAndroidApp() ? 'join' : 'host',
  );
  const [showServerBox, setShowServerBox] = useState(() => isCapacitorAndroidApp());

  const isAndroid = isCapacitorAndroidApp();

  const fetchRooms = () => {
    const url = buildApiLanInfoUrl(hostUrl);
    if (!url) {
      setLanInfo(null);
      return;
    }
    setLoadingInfo(true);
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setLanInfo(data);
      })
      .catch(() => {
        setLanInfo(null);
      })
      .finally(() => setLoadingInfo(false));
  };

  useEffect(() => {
    if (!open) return;
    fetchRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status, hostUrl]);

  if (!open) return null;

  const isPrivateIp =
    lanInfo?.primaryIp &&
    lanInfo.primaryIp !== 'localhost' &&
    lanInfo.primaryIp !== '127.0.0.1' &&
    /^(\d{1,3}\.){3}\d{1,3}$/.test(lanInfo.primaryIp);
  const shareAddress = isPrivateIp ? `${lanInfo!.primaryIp}:${lanInfo!.port}` : '';

  const copyText = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleHostClick = () => {
    const code = room.trim().toUpperCase() || generateRoomCode();
    onChangeRoom(code);
    onHost(code);
  };

  const handleJoinClick = (overrideCode?: string) => {
    const code = (overrideCode ?? room).trim().toUpperCase();
    if (!code) return;
    onChangeRoom(code);
    onJoin(code);
  };

  const isHostingBusy = status === 'connecting' && pendingMode === 'host';
  const isJoiningBusy = status === 'connecting' && pendingMode === 'join';

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3">
      <div className="w-full max-w-[395px] max-h-[calc(100vh-20px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1722] p-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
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

        <div className="mt-3 space-y-3 text-xs">
          {/* Driver Name */}
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Driver Name</label>
            <input
              type="text"
              value={playerName}
              maxLength={18}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Driver"
              className="w-full rounded-lg border border-white/15 bg-[#182230] px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </div>

          {status === 'connected' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-emerald-200/80">
                      {role === 'host' ? 'Hosting Room' : 'Joined Room'}
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-widest text-white">
                      {room || 'MAIN'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(room || 'MAIN', 'room')}
                    className="flex h-8 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    {copiedKey === 'room' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'room' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
                {shareAddress && (
                  <div className="mt-2 flex items-center justify-between border-t border-emerald-400/20 pt-2 text-[11px]">
                    <span className="text-emerald-100/75">Friends enter Host IP:</span>
                    <button
                      type="button"
                      onClick={() => copyText(shareAddress, 'ip')}
                      className="flex items-center gap-1 font-mono font-semibold text-emerald-300 hover:text-emerald-200"
                    >
                      <span>{shareAddress}</span>
                      {copiedKey === 'ip' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#182230] p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                  <Users className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Drivers in Room ({players.length + 1})</span>
                </div>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-white">
                    <span>
                      {playerName || 'Driver'} (You){' '}
                      {role === 'host' && (
                        <span className="ml-1 rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                          Host
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-emerald-400">Online</span>
                  </div>
                  {players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: p.paintHex }}
                        />
                        <span>{p.name}</span>
                        {p.isHost && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            Host
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] uppercase text-slate-400">{p.vehicleId}</span>
                    </div>
                  ))}
                  {players.length === 0 && (
                    <div className="pt-1 text-[10px] text-slate-400">
                      {shareAddress
                        ? `On Android/other PC, enter IP ${shareAddress} and code ${room}.`
                        : `Waiting for friends to join room ${room}...`}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onLeave}
                className="w-full rounded-xl border border-red-400/40 bg-red-500/15 py-2.5 font-display text-sm font-bold text-red-300 hover:bg-red-500/25"
              >
                Leave Room
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Two separate Host / Join mode tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setView('host')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 font-display text-sm font-bold transition-colors ${
                    view === 'host'
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-white/15 bg-[#182230] text-slate-200 hover:bg-[#1f2c3d]'
                  }`}
                >
                  <Radio className="h-4 w-4" />
                  <span>Host</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('join')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 font-display text-sm font-bold transition-colors ${
                    view === 'join'
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-white/15 bg-[#182230] text-slate-200 hover:bg-[#1f2c3d]'
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                  <span>Join</span>
                </button>
              </div>

              {/* Host IP box (required on Android APK, optional on PC/browser) */}
              <div className="rounded-xl border border-white/10 bg-[#151f2d] p-2.5">
                <button
                  type="button"
                  onClick={() => setShowServerBox((v) => !v)}
                  className="flex w-full items-center justify-between text-[11px] font-medium text-slate-300"
                >
                  <span className="flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      Host IP:{' '}
                      <span className="font-mono text-white">
                        {hostUrl.trim()
                          ? hostUrl.trim()
                          : isAndroid
                            ? 'Required on Android'
                            : shareAddress || 'This PC (auto)'}
                      </span>
                    </span>
                  </span>
                  <span className="text-[10px] text-amber-400">
                    {showServerBox ? 'Hide' : 'Edit'}
                  </span>
                </button>

                {showServerBox && (
                  <div className="mt-2 space-y-1.5">
                    <input
                      type="text"
                      value={hostUrl}
                      onChange={(e) => onChangeHost(e.target.value)}
                      placeholder="192.168.1.42:3000 or wss://your-relay"
                      className="w-full rounded-lg border border-white/15 bg-[#0e151f] px-2.5 py-1.5 font-mono text-[11px] text-white outline-none focus:border-amber-400"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeHost(DEFAULT_ONLINE_RELAY_URL)}
                        className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25"
                      >
                        Use Online Relay
                      </button>
                      {hostUrl && (
                        <button
                          type="button"
                          onClick={() => onChangeHost('')}
                          className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] text-slate-300 hover:bg-white/10"
                        >
                          Clear (This PC)
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] leading-snug text-slate-400">
                      <span className="text-slate-200">Online Relay</span> lets phones connect
                      anywhere without a PC, but only works once the web app is published online.
                    </p>
                  </div>
                )}
              </div>

              {view === 'host' ? (
                <div className="space-y-2.5 rounded-xl border border-amber-500/25 bg-[#151f2d] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">Room Code</span>
                    <button
                      type="button"
                      onClick={() => onChangeRoom(generateRoomCode())}
                      className="flex items-center gap-1 text-[10px] font-semibold text-amber-400 hover:text-amber-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Random</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={room}
                    maxLength={12}
                    onChange={(e) => onChangeRoom(e.target.value.toUpperCase())}
                    placeholder="MAIN"
                    className="w-full rounded-lg border border-white/15 bg-[#0e151f] px-3 py-2 text-center font-mono text-lg font-bold tracking-widest text-amber-300 outline-none focus:border-amber-400"
                  />
                  {shareAddress && (
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Your PC Wi-Fi IP:</span>
                      <button
                        type="button"
                        onClick={() => copyText(shareAddress, 'ip2')}
                        className="flex items-center gap-1 font-mono text-emerald-300"
                      >
                        <span>{shareAddress}</span>
                        {copiedKey === 'ip2' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleHostClick}
                      disabled={status === 'connecting'}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                    >
                      <Radio className="h-4 w-4" />
                      <span>{isHostingBusy ? 'Starting...' : 'Host Room'}</span>
                    </button>
                    {status === 'connecting' && (
                      <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-sky-500/25 bg-[#151f2d] p-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-300">
                      Friend&apos;s Room Code
                    </label>
                    <input
                      type="text"
                      value={room}
                      maxLength={12}
                      onChange={(e) => onChangeRoom(e.target.value.toUpperCase())}
                      placeholder="e.g. CX48"
                      className="w-full rounded-lg border border-white/15 bg-[#0e151f] px-3 py-2 text-center font-mono text-lg font-bold tracking-widest text-sky-300 outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Open Rooms</span>
                      <button
                        type="button"
                        onClick={fetchRooms}
                        className="flex items-center gap-1 text-sky-400 hover:text-sky-300"
                      >
                        <RefreshCw className={`h-3 w-3 ${loadingInfo ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>
                    {lanInfo?.rooms && lanInfo.rooms.length > 0 ? (
                      <div className="space-y-1">
                        {lanInfo.rooms.map((r) => (
                          <button
                            key={r.room}
                            type="button"
                            onClick={() => handleJoinClick(r.room)}
                            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#0e151f] px-2.5 py-1.5 text-left hover:border-sky-400/60"
                          >
                            <span className="font-mono font-bold text-white">{r.room}</span>
                            <span className="text-[10px] text-slate-300">
                              {r.hostName ? `${r.hostName} · ` : ''}
                              {r.count} {r.count === 1 ? 'driver' : 'drivers'}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[#0e151f] px-2.5 py-2 text-center text-[10px] text-slate-400">
                        No open rooms found yet.
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleJoinClick()}
                      disabled={status === 'connecting' || !room.trim()}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>{isJoiningBusy ? 'Joining...' : 'Join Room'}</span>
                    </button>
                    {status === 'connecting' && (
                      <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              )}

              {status === 'error' && error && (
                <div className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-[11px] font-medium text-red-200">
                  {error}
                </div>
              )}

              <p className="text-center text-[10px] leading-snug text-slate-400">
                <span className="text-amber-300">Same Wi-Fi:</span> Host on PC and enter its IP on
                phones. <span className="text-sky-300">Phone-to-phone:</span> use{' '}
                <span className="text-white">Online Relay</span> (requires published web app).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
