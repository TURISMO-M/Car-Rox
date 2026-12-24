import {
  Camera,
  Lightbulb,
  RotateCcw,
  SlidersHorizontal,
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
  onToggleSettings: () => void;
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
  onToggleSettings,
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
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-area-hud">
      {/* Top minimal bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Left: compact wordmark + unboxed lap metadata */}
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-3 rounded-xl border border-white/12 bg-[#0d131c]/82 px-3.5 py-2">
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Car-Rox
            </span>
            <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              Lap {telemetry.lapCount + 1} · {telemetry.checkpointIndex}/{telemetry.checkpointCount}
            </span>
            {telemetry.lapTimeMs > 0 && (
              <span className="font-mono text-xs font-medium text-amber-400 tabular-nums whitespace-nowrap shrink-0">
                {formatLap(telemetry.lapTimeMs)}
              </span>
            )}
          </div>
          {telemetry.bestJumpM > 1 && (
            <div className="px-2 text-xs text-slate-200/90 tabular-nums drop-shadow">
              Best jump {telemetry.bestJumpM.toFixed(1)} m
              {telemetry.bestLapMs !== null && ` · Best lap ${formatLap(telemetry.bestLapMs)}`}
            </div>
          )}
        </div>

        {/* Right: compact functional controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#0d131c]/82 px-3 text-xs font-medium text-slate-100 hover:bg-[#172130] whitespace-nowrap shrink-0"
            title="Switch camera (C)"
          >
            <Camera className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline capitalize">{cameraMode}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchControls}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              showTouchControls
                ? 'border-amber-400/60 bg-amber-500/25 text-amber-300'
                : 'border-white/15 bg-[#0d131c]/82 text-slate-200 hover:bg-[#172130]'
            }`}
            title="Toggle touch controls"
            aria-label="Toggle touch controls"
          >
            <Smartphone className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleHeadlights}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              headlightsOn
                ? 'border-amber-400/60 bg-amber-500/25 text-amber-300'
                : 'border-white/15 bg-[#0d131c]/82 text-slate-200 hover:bg-[#172130]'
            }`}
            title="Headlights (L)"
            aria-label="Toggle headlights"
          >
            <Lightbulb className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0d131c]/82 text-slate-200 hover:bg-[#172130]"
            title={muted ? 'Unmute audio' : 'Mute audio'}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0d131c]/82 text-slate-200 hover:bg-[#172130]"
            title="Reset car (R)"
            aria-label="Reset car"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSettings}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              settingsOpen
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-300'
                : 'border-white/15 bg-[#0d131c]/82 text-slate-100 hover:bg-[#172130]'
            }`}
            aria-label="Open garage and settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Garage</span>
          </button>
        </div>
      </div>

      {/* Recovery button when tilted sharply */}
      {telemetry.isFlipped && (
        <div className="pointer-events-auto self-center">
          <button
            type="button"
            onClick={onUpright}
            className="rounded-xl border border-amber-400 bg-amber-500 px-4 py-2 font-display text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-400"
          >
            Recover Vehicle
          </button>
        </div>
      )}

      {/* Bottom cluster: mini-map + speed/gear/RPM instrument bar */}
      <div
        className={`flex items-end justify-between gap-3 ${
          showTouchControls ? 'mb-36 sm:mb-40' : ''
        }`}
      >
        {/* Left: island mini-map */}
        <div className="hidden sm:block">
          <MiniMap
            roads={roads}
            checkpoints={checkpoints}
            activeCheckpoint={telemetry.checkpointIndex}
            carX={telemetry.x}
            carZ={telemetry.z}
            carYaw={telemetry.yaw}
          />
        </div>

        {/* Center: compact dashboard instrument dock */}
        <div className="mx-auto flex items-center gap-4 rounded-2xl border border-white/15 bg-[#0d131c]/86 px-4 py-2.5 shadow-xl">
          {/* Speed */}
          <div className="flex items-baseline gap-1.5 min-w-[78px]">
            <span className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
              {displaySpeed}
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              {telemetry.speedUnit === 'mph' ? 'mph' : 'km/h'}
            </span>
          </div>

          <div className="h-8 w-px bg-white/10" />

          {/* Gear */}
          <div className="flex flex-col items-center min-w-[34px]">
            <span className="font-display text-2xl font-bold leading-none text-amber-400 tabular-nums">
              {telemetry.gearLabel}
            </span>
            <span className="text-[10px] text-slate-400">
              {transmission === 'auto' ? 'Auto' : 'Man'}
            </span>
          </div>

          {/* RPM bar + surface + subtle physics readout */}
          <div className="flex flex-col gap-1.5 w-36 sm:w-44">
            <div className="relative h-2.5 w-full overflow-hidden rounded-sm bg-white/10">
              <div
                className={`h-full transition-all duration-75 ${
                  rpmPct >= redlinePct ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${rpmPct}%` }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-red-400/90"
                style={{ left: `${redlinePct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span className="capitalize">{telemetry.surface}</span>
              <span>
                {telemetry.airborne
                  ? `Air ${telemetry.airTimeSec.toFixed(1)}s`
                  : telemetry.absActive
                    ? 'ABS'
                    : telemetry.tcActive
                      ? 'TC'
                      : `${Math.round(telemetry.rpm)} rpm`}
              </span>
            </div>
          </div>

          {/* 4-corner live suspension compression bars */}
          <div className="hidden md:grid grid-cols-2 gap-1 pl-1" title="Suspension compression">
            {telemetry.suspensionComp.map((c, idx) => (
              <div key={idx} className="relative h-4 w-2 rounded-sm bg-white/12 overflow-hidden">
                <div
                  className="absolute inset-x-0 bottom-0 bg-sky-400"
                  style={{ height: `${Math.max(8, Math.min(100, c * 100))}%` }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Right: compact desktop key hint */}
        {!showTouchControls ? (
          <div className="hidden lg:flex flex-col items-end gap-0.5 text-[11px] text-slate-200/85 drop-shadow tabular-nums whitespace-nowrap">
            <span>WASD / Arrows · Drive</span>
            <span>Space Handbrake · Q/E Shift · C Cam</span>
          </div>
        ) : (
          <div className="hidden sm:block w-[104px]" />
        )}
      </div>

      {/* On-screen Android touch controls */}
      {showTouchControls && (
        <TouchControls
          scheme={controlScheme}
          transmission={transmission}
          onInput={onTouchInput}
          onShift={onShift}
        />
      )}

      {/* Collapsible Garage & Settings Panel */}
      {settingsOpen && (
        <aside className="pointer-events-auto fixed right-3 top-16 z-30 w-[min(320px,calc(100vw-24px))] max-h-[calc(100vh-88px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#0f1722]/96 p-4 shadow-2xl">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="font-display text-base font-bold text-white">Garage & Settings</h2>
            <button
              type="button"
              onClick={onToggleSettings}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
              aria-label="Close garage"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 space-y-4 text-xs">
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
                      className={`rounded-lg border px-2 py-2 text-center transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold whitespace-nowrap">{v.name}</div>
                      <div className="text-[10px] text-slate-400">{v.drivetrain}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paint swatches */}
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

            {/* Camera view */}
            <div>
              <div className="mb-1.5 font-medium text-slate-300">Camera View</div>
              <div className="grid grid-cols-5 gap-1">
                {(['chase', 'drift', 'hood', 'cockpit', 'orbit'] as CameraMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onCameraMode(m)}
                    className={`rounded-md py-1.5 capitalize transition-colors ${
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

            {/* Transmission & Touch Control Scheme */}
            <div className="grid grid-cols-2 gap-2.5">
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
                <div className="mb-1.5 font-medium text-slate-300">Touch Steer</div>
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

            {/* Lighting preset */}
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

            {/* Toggles */}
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
                <div className="text-[10px] opacity-80">{tractionControl ? 'On' : 'Off (Drift)'}</div>
              </button>

              <button
                type="button"
                onClick={() => onSpeedUnitChange(telemetry.speedUnit === 'kmh' ? 'mph' : 'kmh')}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-left text-slate-200 hover:bg-white/10"
              >
                <div className="font-semibold">Speed Unit</div>
                <div className="text-[10px] text-slate-400">
                  {telemetry.speedUnit === 'kmh' ? 'KM/H' : 'MPH'}
                </div>
              </button>
            </div>

            {/* Android APK workflow info */}
            <div className="rounded-lg border border-white/10 bg-black/25 p-2.5 text-[11px] leading-relaxed text-slate-300">
              <div className="font-semibold text-white mb-0.5">Android APK Build</div>
              Push to GitHub and run the <span className="font-mono text-amber-300">Build Car-Rox Android APK</span> workflow to download the debug APK artifact.
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
