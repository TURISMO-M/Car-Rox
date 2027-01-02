import { useEffect, useRef, useState } from 'react';
import {
  Car,
  ChevronLeft,
  LogOut,
  Moon,
  Play,
  SlidersHorizontal,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { DrivingHUD } from './components/DrivingHUD';
import { LanModal } from './components/LanModal';
import type { MiniMapRemotePoint } from './components/MiniMap';
import { OptionsPanel } from './components/OptionsPanel';
import { CarRoxEngine } from './game/CarRoxEngine';
import {
  createMissionState,
  MISSION_DEFS,
  MISSION_ORDER,
} from './game/missions';
import {
  LanMultiplayerClient,
  OPEN_ROOM_CODE,
} from './game/multiplayer';
import {
  GRAPHICS_PRESETS,
  type CameraMode,
  type CheckpointDef,
  type ControlScheme,
  type DriveInputs,
  type GraphicsSettings,
  type LanConnectionStatus,
  type LanJoinMode,
  type LanPlayerSummary,
  type LightingPreset,
  type MissionId,
  type TelemetrySnapshot,
  type TransmissionMode,
  type VehicleId,
} from './game/types';
import { VEHICLE_ORDER, VEHICLE_SPECS } from './game/vehicles';
import type { MiniMapRoadRect } from './game/world';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  rpm: 950,
  redlineRpm: 7200,
  maxRpm: 7800,
  gear: 1,
  gearLabel: 'D1',
  prndMode: 'D',
  throttle: 0,
  brake: 0,
  steerAngle: 0,
  handbrake: false,
  absActive: false,
  tcActive: false,
  surface: 'asphalt',
  slipRatio: 0,
  airborne: false,
  bodyRollDeg: 0,
  bodyPitchDeg: 0,
  suspensionComp: [0.3, 0.3, 0.3, 0.3],
  x: 154,
  z: 72,
  y: 0.7,
  yaw: 0,
  checkpointIndex: 0,
  checkpointCount: 14,
  lapCount: 0,
  lapTimeMs: 0,
  bestLapMs: null,
  lastLapMs: null,
  airTimeSec: 0,
  bestJumpM: 0,
  isFlipped: false,
  speedUnit: 'kmh',
  mission: createMissionState('freeroam'),
  targetPos: null,
  coins: 0,
  coinToastId: 0,
  missionProgressPct: 0,
  parkingDistM: null,
  parkingAligned: false,
  parkingCompletedSweep: false,
  navPrompt: null,
};

function isLikelyTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

function loadDefaultDriverName(): string {
  try {
    const saved = window.localStorage.getItem('carrox_driver_name');
    if (saved && saved.trim()) return saved.trim().slice(0, 18);
  } catch {
    // ignore storage errors
  }
  return `Driver-${Math.floor(10 + Math.random() * 89)}`;
}

function loadSavedHostUrl(): string {
  try {
    return window.localStorage.getItem('carrox_lan_host') || '';
  } catch {
    return '';
  }
}

function loadSavedGraphics(): GraphicsSettings {
  try {
    const raw = window.localStorage.getItem('carrox_graphics');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
      return {
        ...GRAPHICS_PRESETS.high,
        ...parsed,
        brightness:
          typeof parsed.brightness === 'number'
            ? Math.max(0.8, Math.min(1.25, parsed.brightness))
            : 1.0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...GRAPHICS_PRESETS[isLikelyTouchDevice() ? 'medium' : 'high'] };
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CarRoxEngine | null>(null);
  const lanRef = useRef<LanMultiplayerClient | null>(null);

  const [started, setStarted] = useState(false);
  const [menuView, setMenuView] = useState<'home' | 'garage' | 'options'>('home');
  const [exitMessage, setExitMessage] = useState<string | null>(null);
  const [selectedMission, setSelectedMission] = useState<MissionId>('freeroam');
  const [webglError, setWebglError] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [roadPolyline, setRoadPolyline] = useState<{ x: number; z: number }[]>([]);
  const [pads, setPads] = useState<MiniMapRoadRect[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointDef[]>([]);

  const [vehicleId, setVehicleId] = useState<VehicleId>('coupe');
  const [paintHex, setPaintHex] = useState(VEHICLE_SPECS.coupe.defaultColor);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [transmission, setTransmission] = useState<TransmissionMode>('auto');
  const [controlScheme, setControlScheme] = useState<ControlScheme>('wheel');
  const [showTouchControls, setShowTouchControls] = useState(() => isLikelyTouchDevice());
  const [tractionControl, setTractionControl] = useState(true);
  const [headlightsOn, setHeadlightsOn] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('day');
  const [graphics, setGraphics] = useState<GraphicsSettings>(() => loadSavedGraphics());
  const [muted, setMuted] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [lanOpen, setLanOpen] = useState(false);
  const [lanStatus, setLanStatus] = useState<LanConnectionStatus>('disconnected');
  const [lanPendingMode, setLanPendingMode] = useState<LanJoinMode | null>(null);
  const [lanError, setLanError] = useState<string | undefined>(undefined);
  const [lanRole, setLanRole] = useState<'host' | 'guest' | null>(null);
  const [lanRoom, setLanRoom] = useState(OPEN_ROOM_CODE);
  const [lanName, setLanName] = useState(() => loadDefaultDriverName());
  const [lanHostUrl, setLanHostUrl] = useState(() => loadSavedHostUrl());
  const [lanPlayers, setLanPlayers] = useState<LanPlayerSummary[]>([]);
  const [remotePoints, setRemotePoints] = useState<MiniMapRemotePoint[]>([]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new CarRoxEngine(el, {
      onTelemetry: (snap) => setTelemetry(snap),
      onWebGLUnavailable: () => setWebglError(true),
    });
    engineRef.current = engine;
    engine.setGraphicsSettings(graphics);
    setRoadPolyline(engine.getRoadPolyline());
    setPads(engine.getMiniMapPads());
    setCheckpoints(engine.getCheckpoints('freeroam'));

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && started && !lanOpen) {
        setSettingsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started, lanOpen]);

  useEffect(() => {
    const client = new LanMultiplayerClient({
      onStatusChange: (status, err, mode) => {
        setLanStatus(status);
        setLanPendingMode(mode ?? null);
        setLanError(err);
        if (status === 'disconnected') {
          setLanRole(null);
          engineRef.current?.clearRemotePlayers();
          setRemotePoints([]);
        }
      },
      onSelfId: (_id, room, role) => {
        if (room) setLanRoom(room);
        setLanRole(role ?? null);
      },
      onPlayersChange: (players) => setLanPlayers(players),
      onRemoteJoined: (p) => engineRef.current?.syncRemoteJoined(p),
      onRemoteState: (p) => engineRef.current?.syncRemoteState(p),
      onRemoteMeta: (id, name, vId, pHex) =>
        engineRef.current?.syncRemoteMeta(id, name, vId, pHex),
      onRemoteLeft: (id) => engineRef.current?.removeRemotePlayer(id),
    });
    lanRef.current = client;
    return () => {
      client.disconnect(false);
      lanRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (lanStatus !== 'connected') return;
    const timer = window.setInterval(() => {
      const eng = engineRef.current;
      const lan = lanRef.current;
      if (!eng || !lan) return;
      lan.sendState(eng.getLocalLanPose());
      setRemotePoints(eng.getRemoteMiniMapPoints());
    }, 55);
    return () => window.clearInterval(timer);
  }, [lanStatus]);

  const handleStart = () => {
    setSettingsOpen(false);
    setMenuView('home');
    setStarted(true);
    setCheckpoints(engineRef.current?.getCheckpoints(selectedMission) ?? []);
    engineRef.current?.startGame(selectedMission);
  };

  const handleStartMission = (id: MissionId) => {
    setSelectedMission(id);
    setCheckpoints(engineRef.current?.getCheckpoints(id) ?? []);
    engineRef.current?.startMission(id);
  };

  const handleReturnToMenu = () => {
    setSettingsOpen(false);
    setMenuView('home');
    setStarted(false);
    engineRef.current?.returnToMenu();
  };

  const handleExitGame = () => {
    const win = window as unknown as {
      CarRoxNative?: { exitApp?: () => void };
      Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
    };
    if (win.CarRoxNative?.exitApp) {
      win.CarRoxNative.exitApp();
      return;
    }
    if (win.Capacitor?.Plugins?.App?.exitApp) {
      win.Capacitor.Plugins.App.exitApp();
      return;
    }
    try {
      window.close();
    } catch {
      // ignore
    }
    setExitMessage('Close this browser tab to exit.');
    window.setTimeout(() => setExitMessage(null), 2600);
  };

  const handleVehicleChange = (id: VehicleId) => {
    const defaultPaint = VEHICLE_SPECS[id].defaultColor;
    setVehicleId(id);
    setPaintHex(defaultPaint);
    engineRef.current?.setVehicle(id);
    lanRef.current?.sendMeta({ vehicleId: id, paintHex: defaultPaint });
  };

  const handlePaintChange = (hex: string) => {
    setPaintHex(hex);
    engineRef.current?.setPaint(hex);
    lanRef.current?.sendMeta({ paintHex: hex });
  };

  const handleGraphicsChange = (next: GraphicsSettings) => {
    setGraphics(next);
    engineRef.current?.setGraphicsSettings(next);
    try {
      window.localStorage.setItem('carrox_graphics', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleLanNameChange = (name: string) => {
    setLanName(name);
    try {
      window.localStorage.setItem('carrox_driver_name', name.trim().slice(0, 18));
    } catch {
      // ignore storage errors
    }
    if (lanStatus === 'connected' && name.trim()) {
      lanRef.current?.sendMeta({ name: name.trim().slice(0, 18) });
    }
  };

  const handleLanHostChange = (url: string) => {
    setLanHostUrl(url);
    try {
      window.localStorage.setItem('carrox_lan_host', url.trim());
    } catch {
      // ignore storage errors
    }
  };

  const handleHostLan = (roomCode: string, isOpen: boolean) => {
    const eng = engineRef.current;
    const pose = eng?.getLocalLanPose() ?? { x: 154, y: 0.7, z: 72, yaw: 0 };
    const code = isOpen ? OPEN_ROOM_CODE : roomCode.trim().toUpperCase() || OPEN_ROOM_CODE;
    setLanRoom(code);
    lanRef.current?.connect({
      mode: 'host',
      hostUrl: lanHostUrl.trim() || undefined,
      room: code,
      open: isOpen,
      name: lanName.trim().slice(0, 18) || 'Driver',
      vehicleId,
      paintHex,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      yaw: pose.yaw,
    });
  };

  const handleJoinLan = (roomCode: string, isOpen: boolean, overrideHostUrl?: string) => {
    const eng = engineRef.current;
    const pose = eng?.getLocalLanPose() ?? { x: 154, y: 0.7, z: 72, yaw: 0 };
    const code = isOpen ? OPEN_ROOM_CODE : roomCode.trim().toUpperCase();
    if (!code) return;
    setLanRoom(code);
    lanRef.current?.connect({
      mode: 'join',
      hostUrl: (overrideHostUrl ?? lanHostUrl).trim() || undefined,
      room: code,
      open: isOpen,
      name: lanName.trim().slice(0, 18) || 'Driver',
      vehicleId,
      paintHex,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      yaw: pose.yaw,
    });
  };

  const handleLeaveLan = () => {
    lanRef.current?.disconnect(true);
    setLanRole(null);
    engineRef.current?.clearRemotePlayers();
    setRemotePoints([]);
  };

  const handleCycleCamera = () => {
    const next = engineRef.current?.cycleCamera();
    if (next) setCameraMode(next);
  };

  const handleCameraMode = (mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleTransmissionChange = (mode: TransmissionMode) => {
    setTransmission(mode);
    engineRef.current?.setTransmission(mode);
  };

  const handleToggleTraction = () => {
    const next = !tractionControl;
    setTractionControl(next);
    engineRef.current?.setTractionControl(next);
  };

  const handleToggleHeadlights = () => {
    const next = !headlightsOn;
    setHeadlightsOn(next);
    engineRef.current?.setHeadlights(next);
  };

  const handleLightingChange = (preset: LightingPreset) => {
    setLighting(preset);
    setHeadlightsOn(preset !== 'day');
    engineRef.current?.setLighting(preset);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleTouchInput = (partial: Partial<DriveInputs>) => {
    engineRef.current?.setTouchInputs(partial);
  };

  const activeSpec = VEHICLE_SPECS[vehicleId];
  const activePaintName =
    activeSpec.swatches.find((sw) => sw.hex.toLowerCase() === paintHex.toLowerCase())?.name ??
    'Custom';
  const activeMissionDef = MISSION_DEFS[selectedMission];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d131c]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Fallback when WebGL is unavailable */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d131c] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#151e2c] p-6">
            <h1 className="font-display text-2xl font-bold text-white">Car-Rox</h1>
            <p className="mt-2 text-sm text-slate-300">
              WebGL is unavailable in this browser. Enable hardware acceleration or try a modern mobile/desktop browser to run the 3D driving simulator.
            </p>
          </div>
        </div>
      )}

      {/* Slanted dark-navy Home Menu with diagonal amber edge matching reference layout */}
      {!started && !webglError && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {/* Top-right compact LAN, lighting & sound icons */}
          <div className="pointer-events-auto fixed right-3 top-3 z-30 flex items-center gap-1.5 sm:right-5 sm:top-4">
            <button
              type="button"
              onClick={() => setLanOpen(true)}
              title="LAN Multiplayer"
              aria-label="LAN Multiplayer"
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                lanStatus === 'connected'
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/15 bg-[#16202e]/88 text-slate-100 hover:bg-[#1f2c3f]'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              <span>{lanStatus === 'connected' ? `LAN ${lanPlayers.length + 1}` : 'LAN'}</span>
            </button>
            {([
              { id: 'day', icon: Sun, label: 'Day' },
              { id: 'golden', icon: Sunset, label: 'Golden hour' },
              { id: 'dusk', icon: Moon, label: 'Dusk' },
            ] as const).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleLightingChange(id)}
                title={label}
                aria-label={label}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  lighting === id
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-white/15 bg-[#16202e]/88 text-slate-200 hover:bg-[#1f2c3f]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#16202e]/88 text-slate-200 hover:bg-[#1f2c3f]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          {/* Left slanted dark-navy panel with glowing amber diagonal separator */}
          <div className="pointer-events-auto relative h-full w-[min(390px,82vw)] sm:w-[410px]">
            {/* Clipped dark navy background */}
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#0d1420] via-[#0e1622] to-[#0a1019] shadow-2xl"
              style={{
                clipPath: 'polygon(0 0, 100% 0, calc(100% - 42px) 100%, 0 100%)',
              }}
            />
            {/* Crisp pixel-accurate diagonal amber accent line matching calc(100% - 42px) edge */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 right-0 w-[44px] overflow-hidden"
              aria-hidden="true"
            >
              <svg className="h-full w-full" viewBox="0 0 44 100" preserveAspectRatio="none">
                <line x1="43" y1="0" x2="1" y2="100" stroke="#f59e0b" strokeWidth="1.8" />
              </svg>
            </div>

            {/* Menu content container */}
            <div className="relative z-10 flex h-full flex-col justify-between px-6 py-3.5 pr-14 sm:px-9 sm:py-6 sm:pr-16">
              {/* Header */}
              <div>
                {menuView === 'home' ? (
                  <>
                    <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-none text-white">
                      Car-Rox
                    </h1>
                    <p className="mt-1 text-xs sm:text-sm text-slate-300/85">
                      Big island 3D driving simulator
                    </p>
                  </>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMenuView('home')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1a2432] text-slate-200 hover:bg-[#243245]"
                      aria-label="Back to main menu"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div>
                      <h2 className="font-display text-2xl font-bold leading-none text-white">
                        {menuView === 'garage' ? 'Garage' : 'Options'}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {menuView === 'garage'
                          ? 'Vehicle, paint & game mode'
                          : 'Controls & graphics settings'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Body */}
              {menuView === 'home' && (
                <div className="my-auto flex flex-col gap-2 sm:gap-3 py-1">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="carrox-slant-btn flex items-center gap-3.5 bg-amber-500 px-5 py-2.5 sm:py-3.5 text-left font-display text-base sm:text-lg font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99]"
                  >
                    <Play className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
                    <span>Start</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMenuView('garage')}
                    className="carrox-slant-btn flex items-center gap-3.5 bg-[#1b2430] px-5 py-2.5 sm:py-3.5 text-left font-display text-base sm:text-lg font-bold text-white transition-colors hover:bg-[#253142]"
                  >
                    <Car className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400" />
                    <span>Garage</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMenuView('options')}
                    className="carrox-slant-btn flex items-center gap-3.5 bg-[#1b2430] px-5 py-2.5 sm:py-3.5 text-left font-display text-base sm:text-lg font-bold text-white transition-colors hover:bg-[#253142]"
                  >
                    <SlidersHorizontal className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400" />
                    <span>Options</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExitGame}
                    className="carrox-slant-btn flex items-center gap-3.5 bg-[#1b2430] px-5 py-2.5 sm:py-3.5 text-left font-display text-base sm:text-lg font-bold text-slate-200 transition-colors hover:bg-[#253142]"
                  >
                    <LogOut className="h-4 w-4 sm:h-5 sm:w-5 text-slate-400" />
                    <span>Exit Game</span>
                  </button>

                  {exitMessage && (
                    <div className="text-[11px] text-amber-300">{exitMessage}</div>
                  )}
                </div>
              )}

              {menuView === 'garage' && (
                <div className="my-2 flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
                  <div>
                    <div className="mb-1.5 font-medium text-slate-300">Vehicle</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VEHICLE_ORDER.map((id) => {
                        const v = VEHICLE_SPECS[id];
                        const active = id === vehicleId;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleVehicleChange(id)}
                            className={`rounded-lg border px-1.5 py-2.5 text-center transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-[#182230] text-slate-300 hover:bg-[#223044]'
                            }`}
                          >
                            <div className="text-[11px] font-semibold whitespace-nowrap">{v.name}</div>
                            <div className="text-[10px] text-slate-400">{v.drivetrain}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-slate-300">
                      <span className="font-medium">Paint</span>
                      <span className="text-[11px] text-amber-300">{activePaintName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeSpec.swatches.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => handlePaintChange(sw.hex)}
                          title={sw.name}
                          aria-label={sw.name}
                          className={`h-8 w-8 rounded-full border-2 transition-transform ${
                            paintHex.toLowerCase() === sw.hex.toLowerCase()
                              ? 'scale-110 border-white'
                              : 'border-white/25'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-medium text-slate-300">Mode / Mission</div>
                    <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#182230] p-1 text-[10px]">
                      {MISSION_ORDER.map((id) => {
                        const def = MISSION_DEFS[id];
                        const active = selectedMission === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setSelectedMission(id)}
                            className={`rounded-md py-1.5 font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-amber-500 text-slate-950 font-semibold'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {def.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                      {activeMissionDef.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleStart}
                    className="carrox-slant-btn flex w-full items-center justify-center gap-2 bg-amber-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Drive {activeSpec.name}</span>
                  </button>
                </div>
              )}

              {menuView === 'options' && (
                <div className="my-2 flex-1 overflow-y-auto pr-1">
                  <OptionsPanel
                    graphics={graphics}
                    transmission={transmission}
                    controlScheme={controlScheme}
                    showTouchControls={showTouchControls}
                    tractionControl={tractionControl}
                    headlightsOn={headlightsOn}
                    speedUnit={telemetry.speedUnit}
                    muted={muted}
                    onGraphicsChange={handleGraphicsChange}
                    onTransmissionChange={handleTransmissionChange}
                    onControlSchemeChange={setControlScheme}
                    onToggleTouchControls={() => setShowTouchControls((v) => !v)}
                    onToggleTractionControl={handleToggleTraction}
                    onToggleHeadlights={handleToggleHeadlights}
                    onSpeedUnitChange={(u) => engineRef.current?.setSpeedUnit(u)}
                    onToggleMute={handleToggleMute}
                  />
                </div>
              )}

              {/* Bottom summary line matching reference screenshot */}
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="font-medium text-slate-300">{activeSpec.name}</span>
                <span>·</span>
                <span>{activePaintName}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setMenuView('garage')}
                  className="hover:text-amber-300 transition-colors"
                >
                  {activeMissionDef.shortLabel}
                </button>
                <span className="ml-auto font-mono text-[10px] text-slate-500">v0.17</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active gameplay HUD */}
      {started && !webglError && (
        <DrivingHUD
          telemetry={telemetry}
          roadPolyline={roadPolyline}
          pads={pads}
          checkpoints={checkpoints}
          remotePlayers={remotePoints}
          lanStatus={lanStatus}
          lanCount={lanPlayers.length + 1}
          vehicleId={vehicleId}
          paintHex={paintHex}
          cameraMode={cameraMode}
          transmission={transmission}
          controlScheme={controlScheme}
          showTouchControls={showTouchControls}
          tractionControl={tractionControl}
          headlightsOn={headlightsOn}
          lighting={lighting}
          graphics={graphics}
          muted={muted}
          settingsOpen={settingsOpen}
          onToggleSettings={() => setSettingsOpen((v) => !v)}
          onOpenLan={() => setLanOpen(true)}
          onReturnToMenu={handleReturnToMenu}
          onStartMission={handleStartMission}
          onVehicleChange={handleVehicleChange}
          onPaintChange={handlePaintChange}
          onCycleCamera={handleCycleCamera}
          onCameraMode={handleCameraMode}
          onTransmissionChange={handleTransmissionChange}
          onControlSchemeChange={setControlScheme}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onToggleTractionControl={handleToggleTraction}
          onToggleHeadlights={handleToggleHeadlights}
          onLightingChange={handleLightingChange}
          onGraphicsChange={handleGraphicsChange}
          onSpeedUnitChange={(u) => engineRef.current?.setSpeedUnit(u)}
          onToggleMute={handleToggleMute}
          onReset={() => engineRef.current?.resetCar()}
          onUpright={() => engineRef.current?.uprightCar()}
          onShift={(dir) => engineRef.current?.shiftGear(dir)}
          onPrndChange={(mode) => engineRef.current?.setPrndMode(mode)}
          onTouchInput={handleTouchInput}
        />
      )}

      <LanModal
        open={lanOpen}
        status={lanStatus}
        pendingMode={lanPendingMode}
        error={lanError}
        role={lanRole}
        room={lanRoom}
        playerName={lanName}
        hostUrl={lanHostUrl}
        players={lanPlayers}
        onClose={() => setLanOpen(false)}
        onChangeRoom={setLanRoom}
        onChangeName={handleLanNameChange}
        onChangeHost={handleLanHostChange}
        onHost={handleHostLan}
        onJoin={handleJoinLan}
        onLeave={handleLeaveLan}
      />
    </div>
  );
}

export default App;
