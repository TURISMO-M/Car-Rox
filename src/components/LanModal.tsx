import { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Globe,
  Lock,
  LogIn,
  Radio,
  RefreshCw,
  Unlock,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  DEFAULT_ONLINE_RELAY_URL,
  OPEN_ROOM_CODE,
  UDP_GAME_PORT,
  buildApiLanInfoUrl,
  generateRoomCode,
  getNativeAndroidLanInfo,
  isCapacitorAndroidApp,
  isNativeAndroidLanHostAvailable,
  scanNativeLanHosts,
  testNativeLanConnection,
} from '../game/multiplayer';
import type { DiscoveredLanRoom, LanPingTestResult } from '../game/multiplayer';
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
  onHost: (roomCode: string, isOpen: boolean) => void;
  onJoin: (roomCode: string, isOpen: boolean, overrideHostUrl?: string) => void;
  onLeave: () => void;
}

interface LanInfoResp {
  port: number;
  ips: string[];
  primaryIp: string;
  networkType?: string;
  rooms: { room: string; count: number; hostName?: string; open?: boolean }[];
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
  const [discovered, setDiscovered] = useState<DiscoveredLanRoom[]>([]);
  const [scanning, setScanning] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [view, setView] = useState<'host' | 'join'>('host');
  const [roomPrivacy, setRoomPrivacy] = useState<'open' | 'private'>('open');
  const [privateCode, setPrivateCode] = useState(() => generateRoomCode());
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testingPing, setTestingPing] = useState(false);
  const [pingResult, setPingResult] = useState<LanPingTestResult | null>(null);

  const isAndroid = isCapacitorAndroidApp();
  const canHostOnDevice = !isAndroid || isNativeAndroidLanHostAvailable();

  const refreshAll = async () => {
    setScanning(true);
    const merged = new Map<string, DiscoveredLanRoom>();

    // 1. Read local device IP/info (Android embedded server or PC/browser API)
    const nativeInfo = getNativeAndroidLanInfo();
    if (nativeInfo) {
      setLanInfo({
        port: nativeInfo.port,
        ips: nativeInfo.ips,
        primaryIp: nativeInfo.primaryIp,
        networkType: nativeInfo.networkType,
        rooms: nativeInfo.rooms,
      });
    }

    // 2. Scan nearby Wi-Fi / Hotspot hosts on Android
    const scanPromise = isNativeAndroidLanHostAvailable()
      ? scanNativeLanHosts(4500).then((items) => {
          for (const item of items) {
            merged.set(`${item.ip}:${item.room}`, item);
          }
        })
      : Promise.resolve();

    // 3. Also fetch HTTP /api/lan-info for current PC server or typed Manual IP
    const url = buildApiLanInfoUrl(hostUrl);
    const httpPromise = url
      ? fetch(url)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: LanInfoResp | null) => {
            if (!data) return;
            if (!nativeInfo) setLanInfo(data);
            const fallbackIp =
              hostUrl.trim() ||
              (data.primaryIp && data.primaryIp !== '127.0.0.1' ? `${data.primaryIp}:${data.port}` : '');
            const cleanIp = fallbackIp.replace(/^https?:\/\//, '').replace(/^wss?:\/\//, '').replace(/\/ws$/, '').split(':')[0];
            const cleanPort = data.port || 3000;
            if (Array.isArray(data.rooms)) {
              for (const r of data.rooms) {
                const keyIp = cleanIp || 'local';
                merged.set(`${keyIp}:${r.room}`, {
                  ip: keyIp,
                  port: cleanPort,
                  room: r.room,
                  hostName: r.hostName || 'Host',
                  count: r.count || 1,
                  open: r.open ?? r.room === OPEN_ROOM_CODE,
                });
              }
            }
          })
          .catch(() => {
            if (!nativeInfo) setLanInfo(null);
          })
      : Promise.resolve();

    await Promise.all([scanPromise, httpPromise]);
    setDiscovered(Array.from(merged.values()));
    setScanning(false);
  };

  useEffect(() => {
    if (!open) return;
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status]);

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
    if (roomPrivacy === 'open') {
      onChangeRoom(OPEN_ROOM_CODE);
      onHost(OPEN_ROOM_CODE, true);
    } else {
      const code = privateCode.trim().toUpperCase() || generateRoomCode();
      setPrivateCode(code);
      onChangeRoom(code);
      onHost(code, false);
    }
  };

  const handleJoinManual = () => {
    if (roomPrivacy === 'open') {
      onChangeRoom(OPEN_ROOM_CODE);
      onJoin(OPEN_ROOM_CODE, true);
    } else {
      const code = privateCode.trim().toUpperCase();
      if (!code) return;
      onChangeRoom(code);
      onJoin(code, false);
    }
  };

  const handleJoinDiscovered = (entry: DiscoveredLanRoom) => {
    const targetHost =
      entry.ip && entry.ip !== 'local' && entry.ip !== '127.0.0.1'
        ? `${entry.ip}:${entry.port || UDP_GAME_PORT}`
        : undefined;
    if (targetHost) {
      onChangeHost(targetHost);
    }
    const isOpen = entry.open || entry.room === OPEN_ROOM_CODE;
    onChangeRoom(entry.room);
    onJoin(entry.room, isOpen, targetHost);
  };

  const handleTestPing = async () => {
    const candidate = hostUrl.trim() || discovered[0]?.ip || '';
    if (!candidate) {
      setPingResult({
        ok: false,
        ip: '',
        port: UDP_GAME_PORT,
        sent: 0,
        received: 0,
        avgMs: 0,
        message: 'Tap Scan or enter a Host IP in Manual IP first.',
      });
      return;
    }
    setTestingPing(true);
    setPingResult(null);
    const res = await testNativeLanConnection(candidate);
    setPingResult(res);
    setTestingPing(false);
  };

  const isHostingBusy = status === 'connecting' && pendingMode === 'host';
  const isJoiningBusy = status === 'connecting' && pendingMode === 'join';
  const isCurrentRoomOpen = room === OPEN_ROOM_CODE;
  const networkLabel =
    lanInfo?.networkType ||
    (isPrivateIp ? 'Wi-Fi / LAN' : isAndroid ? 'Checking...' : 'Local');

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2">
      <div className="w-full max-w-[410px] max-h-[calc(100vh-12px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1722] p-3 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-sm sm:text-base font-bold text-white">
              LAN Multiplayer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            aria-label="Close LAN menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 space-y-2 text-xs">
          {/* Driver Name */}
          <div className="flex items-center gap-2">
            <label className="shrink-0 text-[11px] text-slate-300">Name</label>
            <input
              type="text"
              value={playerName}
              maxLength={18}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Driver"
              className="w-full rounded-lg border border-white/15 bg-[#182230] px-2.5 py-1 text-white outline-none focus:border-amber-400"
            />
          </div>

          {/* Compact Network Status & Quick UDP Test Ping */}
          <div className="rounded-lg border border-white/10 bg-[#151f2d] px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <div className="min-w-0 truncate text-slate-300">
                <span className="text-slate-400">Your Network: </span>
                <span
                  className={`font-semibold ${
                    networkLabel === 'Offline' ? 'text-red-300' : 'text-emerald-300'
                  }`}
                >
                  {networkLabel}
                </span>
                {isPrivateIp && (
                  <span className="font-mono text-slate-200"> · {lanInfo!.primaryIp}</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleTestPing}
                disabled={testingPing}
                className="flex shrink-0 items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60"
              >
                <Activity className={`h-3 w-3 ${testingPing ? 'animate-pulse' : ''}`} />
                <span>{testingPing ? 'Testing...' : 'Test Ping'}</span>
              </button>
            </div>
            {pingResult && (
              <div
                className={`mt-1.5 rounded px-2 py-1 text-[10px] leading-snug ${
                  pingResult.ok
                    ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-200'
                    : 'border border-red-400/30 bg-red-500/15 text-red-200'
                }`}
              >
                <div>{pingResult.message}</div>
                {(pingResult.localIp || pingResult.firstError) && (
                  <div className="mt-0.5 font-mono text-[9px] opacity-80">
                    {pingResult.localIp ? `via ${pingResult.localIp}` : ''}
                    {pingResult.localIp && pingResult.firstError ? ' · ' : ''}
                    {pingResult.firstError ? pingResult.firstError : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          {status === 'connected' ? (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-emerald-200/80">
                      {role === 'host' ? 'Hosting' : 'Joined'} ·{' '}
                      {isCurrentRoomOpen ? 'Open Room' : 'Private Room'}
                    </div>
                    <div className="font-display text-xl font-bold tracking-wide text-white">
                      {isCurrentRoomOpen ? 'Open (No Code)' : room}
                    </div>
                  </div>
                  {!isCurrentRoomOpen && (
                    <button
                      type="button"
                      onClick={() => copyText(room, 'room')}
                      className="flex h-8 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      {copiedKey === 'room' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'room' ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}
                </div>
                {shareAddress && (
                  <div className="mt-2 flex items-center justify-between border-t border-emerald-400/20 pt-2 text-[11px]">
                    <span className="text-emerald-100/75">Manual IP (backup):</span>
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
                      Waiting for friends on the same Wi-Fi or Hotspot to tap Scan &amp; Join...
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onLeave}
                className="w-full rounded-xl border border-red-400/40 bg-red-500/15 py-2 font-display text-sm font-bold text-red-300 hover:bg-red-500/25"
              >
                Leave Room
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Two separate Host / Join tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setView('host')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-display text-sm font-bold transition-colors ${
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
                  onClick={() => {
                    setView('join');
                    refreshAll();
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-display text-sm font-bold transition-colors ${
                    view === 'join'
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-white/15 bg-[#182230] text-slate-200 hover:bg-[#1f2c3d]'
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                  <span>Join</span>
                </button>
              </div>

              {/* Open (default) vs Private Code toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#151f2d] p-1">
                <button
                  type="button"
                  onClick={() => setRoomPrivacy('open')}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                    roomPrivacy === 'open'
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Unlock className="h-3 w-3" />
                  <span>Open (No Code)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRoomPrivacy('private')}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                    roomPrivacy === 'private'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  <span>Private Code</span>
                </button>
              </div>

              {view === 'host' ? (
                <div className="space-y-2 rounded-xl border border-amber-500/25 bg-[#151f2d] p-3">
                  {roomPrivacy === 'open' ? (
                    <div className="rounded-lg bg-[#0e151f] px-3 py-2 text-[11px] text-slate-300">
                      Anyone on your <span className="text-emerald-300">Wi-Fi</span> or{' '}
                      <span className="text-emerald-300">Hotspot</span> will see this open room and
                      join with one tap.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-300">Room Code</span>
                        <button
                          type="button"
                          onClick={() => setPrivateCode(generateRoomCode())}
                          className="flex items-center gap-1 text-[10px] font-semibold text-amber-400 hover:text-amber-300"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Random</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={privateCode}
                        maxLength={12}
                        onChange={(e) => setPrivateCode(e.target.value.toUpperCase())}
                        placeholder="CX48"
                        className="w-full rounded-lg border border-white/15 bg-[#0e151f] px-3 py-1.5 text-center font-mono text-lg font-bold tracking-widest text-amber-300 outline-none focus:border-amber-400"
                      />
                    </div>
                  )}

                  {shareAddress && (
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Your Host IP:</span>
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
                      disabled={status === 'connecting' || !canHostOnDevice}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-2 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                    >
                      <Radio className="h-4 w-4" />
                      <span>
                        {isHostingBusy
                          ? 'Starting...'
                          : roomPrivacy === 'open'
                            ? 'Host Open Room'
                            : 'Host Private Room'}
                      </span>
                    </button>
                    {status === 'connecting' && (
                      <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-sky-500/25 bg-[#151f2d] p-3">
                  {/* Auto-discovered rooms list */}
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                      <span>Nearby Rooms</span>
                      <button
                        type="button"
                        onClick={refreshAll}
                        disabled={scanning}
                        className="flex items-center gap-1 font-semibold text-sky-400 hover:text-sky-300 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
                        <span>{scanning ? 'Scanning...' : 'Scan'}</span>
                      </button>
                    </div>
                    {discovered.length > 0 ? (
                      <div className="space-y-1.5">
                        {discovered.map((r) => (
                          <button
                            key={`${r.ip}:${r.room}`}
                            type="button"
                            onClick={() => handleJoinDiscovered(r)}
                            disabled={status === 'connecting'}
                            className="flex w-full items-center justify-between rounded-lg border border-sky-400/35 bg-[#0e151f] px-2.5 py-2 text-left hover:border-sky-300"
                          >
                            <div>
                              <div className="flex items-center gap-1.5 font-semibold text-white">
                                <span>{r.hostName}</span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                    r.open
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {r.open ? 'Open' : r.room}
                                </span>
                                {r.netType && (
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-medium text-slate-200">
                                    {r.netType}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {r.ip === 'local' ? 'This device' : `${r.ip}:${r.port || UDP_GAME_PORT}`} ·{' '}
                                {r.count} {r.count === 1 ? 'driver' : 'drivers'}
                              </div>
                            </div>
                            <span className="rounded-md bg-sky-500 px-2.5 py-1 font-display text-[11px] font-bold text-slate-950">
                              Join
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[#0e151f] px-2.5 py-2 text-center text-[10px] text-slate-400">
                        {scanning
                          ? 'Searching Wi-Fi and Hotspot for hosts...'
                          : 'No rooms found yet. Tap Host on another phone/PC, then tap Scan.'}
                      </div>
                    )}
                  </div>

                  {roomPrivacy === 'private' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        Friend&apos;s Room Code
                      </label>
                      <input
                        type="text"
                        value={privateCode}
                        maxLength={12}
                        onChange={(e) => setPrivateCode(e.target.value.toUpperCase())}
                        placeholder="CX48"
                        className="w-full rounded-lg border border-white/15 bg-[#0e151f] px-3 py-1.5 text-center font-mono text-lg font-bold tracking-widest text-sky-300 outline-none focus:border-sky-400"
                      />
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleJoinManual}
                      disabled={
                        status === 'connecting' || (roomPrivacy === 'private' && !privateCode.trim())
                      }
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 py-2 font-display text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>
                        {isJoiningBusy
                          ? 'Joining...'
                          : roomPrivacy === 'open'
                            ? 'Join Open Room'
                            : 'Join by Code'}
                      </span>
                    </button>
                    {status === 'connecting' && (
                      <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Collapsible Manual IP / Online Relay */}
              <div className="rounded-xl border border-white/10 bg-[#151f2d] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between text-[11px] font-medium text-slate-300"
                >
                  <span className="flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      Manual IP / Relay:{' '}
                      <span className="font-mono text-slate-200">
                        {hostUrl.trim() ? hostUrl.trim() : 'Auto'}
                      </span>
                    </span>
                  </span>
                  <span className="text-[10px] text-amber-400">
                    {showAdvanced ? 'Hide' : 'Edit'}
                  </span>
                </button>

                {showAdvanced && (
                  <div className="mt-2 space-y-1.5">
                    <input
                      type="text"
                      value={hostUrl}
                      onChange={(e) => onChangeHost(e.target.value)}
                      placeholder="192.168.43.1:41234 or wss://your-relay"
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
                          Clear (Auto)
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {status === 'error' && error && (
                <div className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-[11px] font-medium text-red-200">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
