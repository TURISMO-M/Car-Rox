import {
  Camera,
  Home,
  Lightbulb,
  Menu,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CameraMode,
  CheckpointDef,
  ControlScheme,
  DriveInputs,
  LightingPreset,
  TelemetrySnapshot,
  TransmissionMode,
  VehicleId,
} from '../game/types';
import { VEHICLE_ORDER, VEHICLE_SPECS } from '../game/vehicles';
import type { MiniMapRoadRect } from '../game/world';
import { MiniMap } from './MiniMap';
import { TouchControls } from './TouchControls';

interface DrivingHUDProps {
  telemetry: TelemetrySnapshot;
  roads: MiniMapRoadRect[];
  checkpoints: CheckpointDef[];
  vehicleId: VehicleId;
  paintHex: string;
  cameraMode: CameraMode;
  transmission: TransmissionMode;
  controlScheme: ControlScheme;
  showTouchControls: boolean;
  tractionControl: boolean;
  headlightsOn: boolean;
  lighting: LightingPreset;
  muted: boolean;
  settingsOpen: boolean;
  gameMode: 'freeroam' | 'timetrial';
  onToggleSettings: () => void;
  onReturnToMenu: () => void;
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
  onSpeedUnitChange: (unit: 'kmh' | 'mph') => void;
  onToggleMute: () => void;
  onReset: () => void;
  onUpright: () => void;
  onShift: (dir: 1 | -1) => void;
  onTouchInput: (partial: Partial<DriveInputs>) => void;
}

function formatLap(ms: number): string {
  const totalSec = ms / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = Math.floor(totalSec % 60);
  const tenth = Math.floor((ms % 1000) / 100);
  return `${min}:${String(sec).padStart(2, '0')}.${tenth}`;
}

export function DrivingHUD({
  telemetry,
  roads,
  checkpoints,
  vehicleId,
  paintHex,
  cameraMode,
  transmission,
  controlScheme,
  showTouchControls,
  tractionControl,
  headlightsOn,
  lighting,
  muted,
  settingsOpen,
  gameMode,
  onToggleSettings,
  onReturnToMenu,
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
  onSpeedUnitChange,
  onToggleMute,
  onReset,
  onUpright,
  onShift,
  onTouchInput,
}: DrivingHUDProps) {
  const spec = VEHICLE_SPECS[vehicleId];
  const displaySpeed =
    telemetry.speedUnit === 'mph'
      ? Math.round(telemetry.speedKmh * 0.621371)
      : Math.round(telemetry.speedKmh);
  const rpmPct = Math.min(100, (telemetry.rpm / telemetry.maxRpm) * 100);
  const redlinePct = (telemetry.redlineRpm / telemetry.maxRpm) * 100;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 safe-area-hud">
      {/* Top-left: compact mini-map + lap time only */}
      <div className="fixed left-3 top-3 flex items-start gap-2.5 sm:left-4 sm:top-4">
        <MiniMap
          roads={roads}
          checkpoints={checkpoints}
          activeCheckpoint={telemetry.checkpointIndex}
          carX={telemetry.x}
          carZ={telemetry.z}
          carYaw={telemetry.yaw}
          size={72}
        />
        {(gameMode === 'timetrial' || telemetry.lapTimeMs > 0 || telemetry.bestJumpM > 1) && (
          <div className="flex flex-col gap-0.5 rounded-lg border border-white/12 bg-[#0d131c]/74 px-2.5 py-1.5 text-[11px] leading-tight text-slate-200 tabular-nums">
            <span className="font-mono text-amber-400 font-semibold">
              {formatLap(telemetry.lapTimeMs)}
            </span>
            <span className="text-[10px] text-slate-300">
              {telemetry.checkpointIndex}/{telemetry.checkpointCount} · L{telemetry.lapCount + 1}
            </span>
            {telemetry.bestJumpM > 1 && (
              <span className="text-[10px] text-slate-400">
                Jump {telemetry.bestJumpM.toFixed(0)}m
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top-right: ultra-minimal 3 buttons (Cam, Reset, Menu) */}
      <div className="pointer-events-auto fixed right-3 top-3 flex items-center gap-1.5 sm:right-4 sm:top-4">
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
          title="Reset car (R)"
          aria-label="Reset car"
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
      {telemetry.isFlipped && (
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

      {/* Bottom-center: ultra-slim speed + gear + hairline RPM bar pinned to very bottom edge */}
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
        <aside className="pointer-events-auto fixed right-3 top-14 z-30 w-[min(310px,calc(100vw-24px))] max-h-[calc(100vh-72px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1722]/96 p-4 shadow-2xl">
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
