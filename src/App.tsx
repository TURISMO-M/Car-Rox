import { useEffect, useRef, useState } from 'react';
import { Moon, Play, Sun, Sunset, Volume2, VolumeX, Wifi } from 'lucide-react';
import { DrivingHUD } from './components/DrivingHUD';
import { LanModal } from './components/LanModal';
import type { MiniMapRemotePoint } from './components/MiniMap';
import { CarRoxEngine } from './game/CarRoxEngine';
import {
  createMissionState,
  MISSION_DEFS,
  MISSION_ORDER,
} from './game/missions';
import { LanMultiplayerClient } from './game/multiplayer';
import type {
  CameraMode,
  CheckpointDef,
  ControlScheme,
  DrawDistance,
  DriveInputs,
  LanConnectionStatus,
  LanPlayerSummary,
  LightingPreset,
  MissionId,
  TelemetrySnapshot,
  TransmissionMode,
  VehicleId,
} from './game/types';
import { VEHICLE_ORDER, VEHICLE_SPECS } from './game/vehicles';
import type { MiniMapRoadRect } from './game/world';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  rpm: 950,
  redlineRpm: 7200,
  maxRpm: 7800,
  gear: 1,
  gearLabel: '1',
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

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CarRoxEngine | null>(null);
  const lanRef = useRef<LanMultiplayerClient | null>(null);

  const [started, setStarted] = useState(false);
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
  const [controlScheme, setControlScheme] = useState<ControlScheme>('buttons');
  const [showTouchControls, setShowTouchControls] = useState(() => isLikelyTouchDevice());
  const [tractionControl, setTractionControl] = useState(true);
  const [headlightsOn, setHeadlightsOn] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('day');
  const [drawDistance, setDrawDistance] = useState<DrawDistance>('medium');
  const [muted, setMuted] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [lanOpen, setLanOpen] = useState(false);
  const [lanStatus, setLanStatus] = useState<LanConnectionStatus>('disconnected');
  const [lanError, setLanError] = useState<string | undefined>(undefined);
  const [lanRoom, setLanRoom] = useState('MAIN');
  const [lanName, setLanName] = useState(() => loadDefaultDriverName());
  const [lanHostUrl, setLanHostUrl] = useState('');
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
    setRoadPolyline(engine.getRoadPolyline());
    setPads(engine.getMiniMapPads());
    setCheckpoints(engine.getCheckpoints('freeroam'));

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const client = new LanMultiplayerClient({
      onStatusChange: (status, err) => {
        setLanStatus(status);
        setLanError(err);
        if (status === 'disconnected') {
          engineRef.current?.clearRemotePlayers();
          setRemotePoints([]);
        }
      },
      onSelfId: () => {},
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
    setStarted(false);
    engineRef.current?.returnToMenu();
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

  const handleDrawDistanceChange = (dist: DrawDistance) => {
    setDrawDistance(dist);
    engineRef.current?.setDrawDistance(dist);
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

  const handleJoinLan = () => {
    const eng = engineRef.current;
    const pose = eng?.getLocalLanPose() ?? { x: 154, y: 0.7, z: 72, yaw: 0 };
    lanRef.current?.connect({
      hostUrl: lanHostUrl.trim() || undefined,
      room: lanRoom.trim().toUpperCase() || 'MAIN',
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

      {/* Sleek left-side Home Menu leaving the live 3D car framed clearly on the right */}
      {!started && !webglError && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#0b1018]/86 via-[#0b1018]/32 to-transparent safe-area-hud">
          {/* Top-right compact LAN, lighting & sound icons */}
          <div className="pointer-events-auto flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setLanOpen(true)}
              title="LAN Multiplayer"
              aria-label="LAN Multiplayer"
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                lanStatus === 'connected'
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/15 bg-[#0d131c]/70 text-slate-200 hover:bg-[#172130]'
              }`}
            >
              <Wifi className="h-4 w-4" />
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
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  lighting === id
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-white/15 bg-[#0d131c]/70 text-slate-200 hover:bg-[#172130]'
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
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0d131c]/70 text-slate-200 hover:bg-[#172130]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          {/* Left-side compact command panel */}
          <div className="pointer-events-auto my-auto flex w-full max-w-[310px] sm:max-w-[340px] flex-col gap-3 rounded-2xl border border-white/12 bg-[#0d131c]/82 p-4 sm:p-5 shadow-2xl">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-none text-white">
                Car-Rox
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                Big island 3D driving simulator
              </p>
            </div>

            {/* Vehicle selector */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                {VEHICLE_ORDER.map((id) => {
                  const v = VEHICLE_SPECS[id];
                  const active = id === vehicleId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleVehicleChange(id)}
                      className={`rounded-lg border px-1.5 py-2 text-center transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-[11px] font-semibold whitespace-nowrap">{v.name}</div>
                      <div className="text-[10px] text-slate-400">{v.drivetrain}</div>
                    </button>
                  );
                })}
              </div>

              {/* Paint swatches */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">{activeSpec.subtitle}</span>
                <div className="flex items-center gap-1.5">
                  {activeSpec.swatches.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => handlePaintChange(sw.hex)}
                      title={sw.name}
                      aria-label={sw.name}
                      className={`h-5 w-5 rounded-full border-2 transition-transform ${
                        paintHex.toLowerCase() === sw.hex.toLowerCase()
                          ? 'scale-110 border-white'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Mission mode selector */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-white/5 p-1 text-[10px]">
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
              <p className="text-[11px] leading-snug text-slate-400">
                {activeMissionDef.description}
              </p>
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={handleStart}
              className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-display text-lg font-bold tracking-wide text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
            >
              <Play className="h-5 w-5 fill-current" />
              {selectedMission === 'freeroam' ? 'Play' : `Start ${activeMissionDef.shortLabel}`}
            </button>
          </div>

          {/* Quiet bottom line */}
          <div className="flex items-center justify-between text-[11px] text-slate-200/80">
            <span>Drag screen to inspect vehicle</span>
            <span className="hidden sm:inline">WASD / Arrows · Space Handbrake · C Camera · R Reset</span>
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
          drawDistance={drawDistance}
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
          onDrawDistanceChange={handleDrawDistanceChange}
          onSpeedUnitChange={(u) => engineRef.current?.setSpeedUnit(u)}
          onToggleMute={handleToggleMute}
          onReset={() => engineRef.current?.resetCar()}
          onUpright={() => engineRef.current?.uprightCar()}
          onShift={(dir) => engineRef.current?.shiftGear(dir)}
          onTouchInput={handleTouchInput}
        />
      )}

      <LanModal
        open={lanOpen}
        status={lanStatus}
        error={lanError}
        room={lanRoom}
        playerName={lanName}
        hostUrl={lanHostUrl}
        players={lanPlayers}
        onClose={() => setLanOpen(false)}
        onChangeRoom={setLanRoom}
        onChangeName={handleLanNameChange}
        onChangeHost={setLanHostUrl}
        onJoin={handleJoinLan}
        onLeave={handleLeaveLan}
      />
    </div>
  );
}

export default App;
