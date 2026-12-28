import {
  Camera,
  Flag,
  Home,
  Lightbulb,
  Menu,
  RotateCcw,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { getNextMissionId, loadMissionBestTimes, MISSION_DEFS, MISSION_ORDER } from '../game/missions';
import type {
  CameraMode,
  CheckpointDef,
  ControlScheme,
  DrawDistance,
  DriveInputs,
  LanConnectionStatus,
  LightingPreset,
  MissionId,
  TelemetrySnapshot,
  TransmissionMode,
  VehicleId,
} from '../game/types';
import { VEHICLE_ORDER, VEHICLE_SPECS } from '../game/vehicles';
import type { MiniMapRoadRect } from '../game/world';
import { MiniMap, type MiniMapRemotePoint } from './MiniMap';
import { TouchControls } from './TouchControls';

interface DrivingHUDProps {
  telemetry: TelemetrySnapshot;
  roadPolyline: { x: number; z: number }[];
  pads: MiniMapRoadRect[];
  checkpoints: CheckpointDef[];
  remotePlayers: MiniMapRemotePoint[];
  lanStatus: LanConnectionStatus;
  lanCount: number;
  vehicleId: VehicleId;
  paintHex: string;
  cameraMode: CameraMode;
  transmission: TransmissionMode;
  controlScheme: ControlScheme;
  showTouchControls: boolean;
  tractionControl: boolean;
  headlightsOn: boolean;
  lighting: LightingPreset;
  drawDistance: DrawDistance;
  muted: boolean;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onOpenLan: () => void;
  onReturnToMenu: () => void;
  onStartMission: (id: MissionId) => void;
  onVehicleChange: (id: VehicleId) => void;
  onPaintChange: (hex: string) => void;
  onCycleCamera: () => void;
  onCameraMode: (mode: CameraMode) => void;
  onTransmissionChange: (mode: TransmissionMode) => void;
  onControlSchemeChange: (scheme: ControlScheme) => void;
  onToggleTouchControls: () => void;
  onToggleTractionControl: () => void;
  onToggleHeadlights: () => void;
  onLightingChange: (preset: LightingPreset) => void;
  onDrawDistanceChange: (dist: DrawDistance) => void;
  onSpeedUnitChange: (unit: 'kmh' | 'mph') => void;
  onToggleMute: () => void;
  onReset: () => void;
  onUpright: () => void;
  onShift: (dir: 1 | -1) => void;
  onTouchInput: (partial: Partial<DriveInputs>) => void;
}

function formatTime(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSec = safe / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = Math.floor(totalSec % 60);
  const tenth = Math.floor((safe % 1000) / 100);
  return `${min}:${String(sec).padStart(2, '0')}.${tenth}`;
}

export function DrivingHUD({
  telemetry,
  roadPolyline,
  pads,
  checkpoints,
  remotePlayers,
  lanStatus,
  lanCount,
  vehicleId,
  paintHex,
  cameraMode,
  transmission,
  controlScheme,
  showTouchControls,
  tractionControl,
  headlightsOn,
  lighting,
  drawDistance,
  muted,
  settingsOpen,
  onToggleSettings,
  onOpenLan,
  onReturnToMenu,
  onStartMission,
  onVehicleChange,
  onPaintChange,
  onCycleCamera,
  onCameraMode,
  onTransmissionChange,
  onControlSchemeChange,
  onToggleTouchControls,
  onToggleTractionControl,
  onToggleHeadlights,
  onLightingChange,
  onDrawDistanceChange,
  onSpeedUnitChange,
  onToggleMute,
  onReset,
  onUpright,
  onShift,
  onTouchInput,
}: DrivingHUDProps) {
  const spec = VEHICLE_SPECS[vehicleId];
  const mission = telemetry.mission;
  const missionDef = MISSION_DEFS[mission.id];
  const bestTimes = loadMissionBestTimes();
  const displaySpeed =
    telemetry.speedUnit === 'mph'
      ? Math.round(telemetry.speedKmh * 0.621371)
      : Math.round(telemetry.speedKmh);
  const rpmPct = Math.min(100, (telemetry.rpm / telemetry.maxRpm) * 100);
  const redlinePct = (telemetry.redlineRpm / telemetry.maxRpm) * 100;
  const lowTime = mission.timeLeftMs !== null && mission.timeLeftMs < 15000;
  const nextMissionId = getNextMissionId(mission.id);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 safe-area-hud">
      {/* Top-left: compact mini-map + slim mission strip */}
      <div className="fixed left-3 top-3 flex items-start gap-2.5 sm:left-4 sm:top-4">
        <MiniMap
          roadPolyline={roadPolyline}
          pads={pads}
          checkpoints={checkpoints}
          activeCheckpoint={telemetry.checkpointIndex}
          missionId={mission.id}
          targetPos={telemetry.targetPos}
          remotePlayers={remotePlayers}
          carX={telemetry.x}
          carZ={telemetry.z}
          carYaw={telemetry.yaw}
          size={82}
        />

        {mission.id !== 'freeroam' ? (
          <div className="flex flex-col gap-0.5 rounded-lg border border-white/14 bg-[#0d131c]/80 px-2.5 py-1.5 text-[11px] leading-tight text-slate-200 tabular-nums shadow-md">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Flag className="h-3 w-3 text-amber-400" />
              <span>{missionDef.shortLabel}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className={`font-mono text-sm font-bold ${lowTime ? 'text-red-400' : 'text-amber-400'}`}>
                {formatTime(mission.timeLeftMs ?? mission.elapsedMs)}
              </span>
              <span className="text-[11px] text-slate-300">
                {mission.progress}/{mission.target}
              </span>
            </div>
            {telemetry.bestJumpM > 1 && mission.id === 'sky_jumps' && (
              <span className="text-[10px] text-slate-400">Best {telemetry.bestJumpM.toFixed(0)}m</span>
            )}
          </div>
        ) : (
          (telemetry.lapTimeMs > 0 || telemetry.bestJumpM > 1) && (
            <div className="flex flex-col gap-0.5 rounded-lg border border-white/12 bg-[#0d131c]/74 px-2.5 py-1.5 text-[11px] leading-tight text-slate-200 tabular-nums">
              <span className="font-mono font-semibold text-amber-400">
                {formatTime(telemetry.lapTimeMs)}
              </span>
              <span className="text-[10px] text-slate-300">
                {telemetry.checkpointIndex}/{telemetry.checkpointCount} · L{telemetry.lapCount + 1}
              </span>
              {telemetry.bestJumpM > 1 && (
                <span className="text-[10px] text-slate-400">Jump {telemetry.bestJumpM.toFixed(0)}m</span>
              )}
            </div>
          )
        )}
      </div>

      {/* Top-right: ultra-minimal buttons (LAN, Cam, Reset, Menu) */}
      <div className="pointer-events-auto fixed right-3 top-3 flex items-center gap-1.5 sm:right-4 sm:top-4">
        <button
          type="button"
          onClick={onOpenLan}
          className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
            lanStatus === 'connected'
              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
              : 'border-white/15 bg-[#0d131c]/75 text-slate-200 hover:bg-[#172130]'
          }`}
          title="LAN Multiplayer"
        >
          <Wifi className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
            {lanStatus === 'connected' ? `LAN ${lanCount}` : 'LAN'}
          </span>
        </button>

        <button
          type="button"
          onClick={onCycleCamera}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0d131c]/75 px-2.5 text-xs font-medium text-slate-100 hover:bg-[#172130] whitespace-nowrap"
          title="Switch camera (C)"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline capitalize">{cameraMode}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0d131c]/75 text-slate-200 hover:bg-[#172130]"
          title={mission.id === 'freeroam' ? 'Reset car (R)' : 'Restart mission (R)'}
          aria-label="Reset"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
            settingsOpen
              ? 'border-amber-400/70 bg-amber-500/25 text-amber-300'
              : 'border-white/15 bg-[#0d131c]/75 text-slate-100 hover:bg-[#172130]'
          }`}
          aria-label="Open menu and garage"
        >
          <Menu className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Menu</span>
        </button>
      </div>

      {/* Recovery button only when tilted */}
      {telemetry.isFlipped && mission.status !== 'completed' && mission.status !== 'failed' && (
        <div className="pointer-events-auto fixed left-1/2 top-16 -translate-x-1/2">
          <button
            type="button"
            onClick={onUpright}
            className="rounded-lg border border-amber-400 bg-amber-500 px-3.5 py-1.5 font-display text-xs font-bold text-slate-950 shadow-lg"
          >
            Recover Vehicle
          </button>
        </div>
      )}

      {/* Mission Complete / Failed compact card */}
      {(mission.status === 'completed' || mission.status === 'failed') && (
        <div className="pointer-events-auto fixed left-1/2 top-1/2 z-20 w-[min(320px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/18 bg-[#0f1722]/96 p-5 text-center shadow-2xl">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/18 text-amber-400">
            {mission.status === 'completed' ? (
              <Trophy className="h-6 w-6" />
            ) : (
              <Flag className="h-6 w-6 text-red-400" />
            )}
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            {mission.status === 'completed' ? 'Mission Complete!' : 'Time Expired'}
          </h2>
          <p className="mt-1 text-xs text-slate-300">{missionDef.name}</p>

          <div className="mt-3 flex items-center justify-center gap-4 rounded-xl bg-white/5 py-2.5 text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-slate-400">Time</div>
              <div className="font-mono text-sm font-bold text-white">
                {formatTime(mission.elapsedMs)}
              </div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[10px] text-slate-400">
                {mission.status === 'completed' ? 'Best' : 'Progress'}
              </div>
              <div className="font-mono text-sm font-bold text-amber-400">
                {mission.status === 'completed'
                  ? mission.bestMs !== null
                    ? formatTime(mission.bestMs)
                    : formatTime(mission.elapsedMs)
                  : `${mission.progress}/${mission.target}`}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {mission.status === 'completed' && (
              <button
                type="button"
                onClick={() => onStartMission(nextMissionId)}
                className="w-full rounded-xl bg-amber-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                Next: {MISSION_DEFS[nextMissionId].name}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStartMission(mission.id)}
                className={`rounded-xl py-2 text-xs font-semibold ${
                  mission.status === 'failed'
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'border border-white/15 bg-white/8 text-white hover:bg-white/14'
                }`}
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => onStartMission('freeroam')}
                className="rounded-xl border border-white/15 bg-white/8 py-2 text-xs font-semibold text-slate-200 hover:bg-white/14"
              >
                Free Roam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-center: ultra-slim speed + gear + hairline RPM bar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 sm:bottom-4">
        <div className="flex flex-col items-center gap-1 rounded-xl border border-white/14 bg-[#0d131c]/78 px-3.5 py-1.5 shadow-lg">
          <div className="flex items-baseline gap-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl sm:text-3xl font-bold leading-none text-white tabular-nums">
                {displaySpeed}
              </span>
              <span className="text-[10px] font-medium text-slate-400">
                {telemetry.speedUnit === 'mph' ? 'mph' : 'km/h'}
              </span>
            </div>
            <span className="h-4 w-px bg-white/15 self-center" />
            <span className="font-display text-lg font-bold leading-none text-amber-400 tabular-nums">
              {telemetry.gearLabel}
            </span>
          </div>
          <div className="relative h-1 w-28 sm:w-32 overflow-hidden rounded-full bg-white/12">
            <div
              className={`h-full transition-all duration-75 ${
                rpmPct >= redlinePct ? 'bg-red-500' : 'bg-amber-400'
              }`}
              style={{ width: `${rpmPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Android touch controls pinned tight to bottom corners */}
      {showTouchControls && (
        <TouchControls
          scheme={controlScheme}
          transmission={transmission}
          onInput={onTouchInput}
          onShift={onShift}
        />
      )}

      {/* Slide-out Menu / Garage drawer */}
      {settingsOpen && (
        <aside className="pointer-events-auto fixed right-3 top-14 z-30 w-[min(320px,calc(100vw-24px))] max-h-[calc(100vh-72px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1722]/96 p-4 shadow-2xl">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="font-display text-base font-bold text-white">Menu & Garage</h2>
            <button
              type="button"
              onClick={onToggleSettings}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 space-y-3.5 text-xs">
            {/* Quick utility row */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={onToggleTouchControls}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 ${
                  showTouchControls
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span className="text-[10px]">Touch</span>
              </button>
              <button
                type="button"
                onClick={onToggleHeadlights}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 ${
                  headlightsOn
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                <Lightbulb className="h-4 w-4" />
                <span className="text-[10px]">Lights</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 ${
                  muted
                    ? 'border-white/10 bg-white/5 text-slate-400'
                    : 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                }`}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span className="text-[10px]">{muted ? 'Muted' : 'Sound'}</span>
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-white/5 py-2 text-slate-200 hover:bg-white/10"
              >
                <Home className="h-4 w-4" />
                <span className="text-[10px]">Home</span>
              </button>
            </div>

            {/* Missions picker */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Missions</div>
              <div className="space-y-1">
                {MISSION_ORDER.map((id) => {
                  const def = MISSION_DEFS[id];
                  const active = id === mission.id;
                  const best = bestTimes[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onStartMission(id);
                        onToggleSettings();
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/18 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-[11px]">{def.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {def.timeLimitSec ? `${def.targetCount} goal · ${def.timeLimitSec}s limit` : 'Explore the full island'}
                        </div>
                      </div>
                      {best !== undefined && (
                        <span className="font-mono text-[10px] text-amber-400 tabular-nums">
                          {formatTime(best)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vehicle selection */}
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
                      onClick={() => onVehicleChange(id)}
                      className={`rounded-lg border px-1.5 py-2 text-center transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold whitespace-nowrap text-[11px]">{v.name}</div>
                      <div className="text-[10px] text-slate-400">{v.drivetrain}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paint */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Paint</div>
              <div className="flex items-center gap-2">
                {spec.swatches.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => onPaintChange(sw.hex)}
                    title={sw.name}
                    aria-label={sw.name}
                    className={`h-7 w-7 rounded-lg border-2 transition-transform ${
                      paintHex.toLowerCase() === sw.hex.toLowerCase()
                        ? 'scale-110 border-white'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Camera */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Camera</div>
              <div className="grid grid-cols-5 gap-1">
                {(['chase', 'drift', 'hood', 'cockpit', 'orbit'] as CameraMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onCameraMode(m)}
                    className={`rounded-md py-1.5 capitalize text-[11px] ${
                      cameraMode === m
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Draw Distance (Streaming LOD) */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Render Distance</div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-0.5">
                {([
                  { id: 'near', label: 'Near' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'far', label: 'Far' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onDrawDistanceChange(opt.id)}
                    className={`rounded-md py-1.5 ${
                      drawDistance === opt.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Gearbox & Touch Steer */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1.5 font-medium text-slate-300">Gearbox</div>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => onTransmissionChange('auto')}
                    className={`rounded-md py-1.5 ${
                      transmission === 'auto'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => onTransmissionChange('manual')}
                    className={`rounded-md py-1.5 ${
                      transmission === 'manual'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-medium text-slate-300">Steer Style</div>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => onControlSchemeChange('buttons')}
                    className={`rounded-md py-1.5 ${
                      controlScheme === 'buttons'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    Keys
                  </button>
                  <button
                    type="button"
                    onClick={() => onControlSchemeChange('wheel')}
                    className={`rounded-md py-1.5 ${
                      controlScheme === 'wheel'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    Wheel
                  </button>
                </div>
              </div>
            </div>

            {/* Time of Day */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Time of Day</div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-0.5">
                {(['day', 'golden', 'dusk'] as LightingPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onLightingChange(p)}
                    className={`rounded-md py-1.5 capitalize ${
                      lighting === p
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* TC & Unit */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleTractionControl}
                className={`rounded-lg border px-2.5 py-2 text-left ${
                  tractionControl
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                <div className="font-semibold">Traction Ctrl</div>
                <div className="text-[10px] opacity-80">{tractionControl ? 'On' : 'Drift Mode'}</div>
              </button>

              <button
                type="button"
                onClick={() => onSpeedUnitChange(telemetry.speedUnit === 'kmh' ? 'mph' : 'kmh')}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-left text-slate-200 hover:bg-white/10"
              >
                <div className="font-semibold">Units</div>
                <div className="text-[10px] text-slate-400">
                  {telemetry.speedUnit === 'kmh' ? 'KM/H' : 'MPH'}
                </div>
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
