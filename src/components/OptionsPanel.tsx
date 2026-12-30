import { useState } from 'react';
import { Gamepad2, Monitor } from 'lucide-react';
import {
  GRAPHICS_PRESETS,
  type ControlScheme,
  type DrawDistance,
  type GraphicsSettings,
  type ParticleQuality,
  type ReflectionQuality,
  type ResolutionQuality,
  type ShadowQuality,
  type TransmissionMode,
} from '../game/types';

interface OptionsPanelProps {
  graphics: GraphicsSettings;
  transmission: TransmissionMode;
  controlScheme: ControlScheme;
  showTouchControls: boolean;
  tractionControl: boolean;
  headlightsOn: boolean;
  speedUnit: 'kmh' | 'mph';
  muted: boolean;
  onGraphicsChange: (next: GraphicsSettings) => void;
  onTransmissionChange: (mode: TransmissionMode) => void;
  onControlSchemeChange: (scheme: ControlScheme) => void;
  onToggleTouchControls: () => void;
  onToggleTractionControl: () => void;
  onToggleHeadlights: () => void;
  onSpeedUnitChange: (unit: 'kmh' | 'mph') => void;
  onToggleMute: () => void;
  compact?: boolean;
}

function SegRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (val: T) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-300">
        <span>{label}</span>
      </div>
      <div
        className="grid gap-1 rounded-lg bg-[#182230] p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
              value === opt.id
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OptionsPanel({
  graphics,
  transmission,
  controlScheme,
  showTouchControls,
  tractionControl,
  headlightsOn,
  speedUnit,
  muted,
  onGraphicsChange,
  onTransmissionChange,
  onControlSchemeChange,
  onToggleTouchControls,
  onToggleTractionControl,
  onToggleHeadlights,
  onSpeedUnitChange,
  onToggleMute,
  compact = false,
}: OptionsPanelProps) {
  const [tab, setTab] = useState<'controls' | 'graphics'>('graphics');

  const updateGfx = <K extends keyof GraphicsSettings>(key: K, val: GraphicsSettings[K]) => {
    onGraphicsChange({
      ...graphics,
      preset: key === 'preset' ? (val as GraphicsSettings['preset']) : 'custom',
      [key]: val,
    });
  };

  const applyPreset = (preset: 'low' | 'medium' | 'high') => {
    onGraphicsChange({
      ...GRAPHICS_PRESETS[preset],
      brightness: graphics.brightness,
    });
  };

  return (
    <div className="space-y-3">
      {/* Section Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#182230] p-1">
        <button
          type="button"
          onClick={() => setTab('controls')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
            tab === 'controls'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          <span>Control Settings</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('graphics')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
            tab === 'graphics'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Monitor className="h-3.5 w-3.5" />
          <span>Graphics Settings</span>
        </button>
      </div>

      {tab === 'graphics' ? (
        <div className={`space-y-2.5 ${compact ? '' : 'pr-0.5'}`}>
          <SegRow<'low' | 'medium' | 'high'>
            label={`Graphics Preset${graphics.preset === 'custom' ? ' (Custom)' : ''}`}
            value={graphics.preset === 'custom' ? 'medium' : graphics.preset}
            options={[
              { id: 'low', label: 'Low' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
            ]}
            onChange={applyPreset}
          />

          <SegRow<DrawDistance>
            label="Render Distance"
            value={graphics.renderDistance}
            options={[
              { id: 'near', label: 'Near' },
              { id: 'medium', label: 'Medium' },
              { id: 'far', label: 'Far' },
            ]}
            onChange={(v) => updateGfx('renderDistance', v)}
          />

          <SegRow<ShadowQuality>
            label="Shadows"
            value={graphics.shadows}
            options={[
              { id: 'off', label: 'Off' },
              { id: 'low', label: 'Low' },
              { id: 'high', label: 'High' },
            ]}
            onChange={(v) => updateGfx('shadows', v)}
          />

          <SegRow<ReflectionQuality>
            label="Road Reflections"
            value={graphics.reflections}
            options={[
              { id: 'off', label: 'Off' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
            ]}
            onChange={(v) => updateGfx('reflections', v)}
          />

          <SegRow<ParticleQuality>
            label="Mist & Particles"
            value={graphics.particles}
            options={[
              { id: 'off', label: 'Off' },
              { id: 'low', label: 'Low' },
              { id: 'high', label: 'High' },
            ]}
            onChange={(v) => updateGfx('particles', v)}
          />

          <SegRow<ResolutionQuality>
            label="Resolution"
            value={graphics.resolution}
            options={[
              { id: 'eco', label: 'Eco' },
              { id: 'standard', label: 'Standard' },
              { id: 'sharp', label: 'Sharp' },
            ]}
            onChange={(v) => updateGfx('resolution', v)}
          />

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span>Brightness</span>
              <span className="font-mono text-amber-400 tabular-nums">
                {Math.round(graphics.brightness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.25}
              step={0.05}
              value={graphics.brightness}
              onChange={(e) =>
                onGraphicsChange({ ...graphics, brightness: Number(e.target.value) })
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#182230] accent-amber-500"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <SegRow<TransmissionMode>
            label="Transmission"
            value={transmission}
            options={[
              { id: 'auto', label: 'Automatic' },
              { id: 'manual', label: 'Manual (Q/E)' },
            ]}
            onChange={onTransmissionChange}
          />

          <SegRow<ControlScheme>
            label="Touch Steering Style"
            value={controlScheme}
            options={[
              { id: 'buttons', label: 'Buttons' },
              { id: 'wheel', label: 'Steering Wheel' },
            ]}
            onChange={onControlSchemeChange}
          />

          <SegRow<'kmh' | 'mph'>
            label="Speed Units"
            value={speedUnit}
            options={[
              { id: 'kmh', label: 'KM/H' },
              { id: 'mph', label: 'MPH' },
            ]}
            onChange={onSpeedUnitChange}
          />

          <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
            <button
              type="button"
              onClick={onToggleTouchControls}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                showTouchControls
                  ? 'border-amber-400/70 bg-amber-500/18 text-amber-200'
                  : 'border-white/10 bg-[#182230] text-slate-300'
              }`}
            >
              <div className="font-semibold">Touch Controls</div>
              <div className="text-[10px] opacity-80">{showTouchControls ? 'Shown' : 'Hidden'}</div>
            </button>

            <button
              type="button"
              onClick={onToggleTractionControl}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                tractionControl
                  ? 'border-amber-400/70 bg-amber-500/18 text-amber-200'
                  : 'border-white/10 bg-[#182230] text-slate-300'
              }`}
            >
              <div className="font-semibold">Traction Ctrl</div>
              <div className="text-[10px] opacity-80">{tractionControl ? 'On' : 'Drift Mode'}</div>
            </button>

            <button
              type="button"
              onClick={onToggleHeadlights}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                headlightsOn
                  ? 'border-amber-400/70 bg-amber-500/18 text-amber-200'
                  : 'border-white/10 bg-[#182230] text-slate-300'
              }`}
            >
              <div className="font-semibold">Headlights</div>
              <div className="text-[10px] opacity-80">{headlightsOn ? 'On' : 'Off'}</div>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                !muted
                  ? 'border-amber-400/70 bg-amber-500/18 text-amber-200'
                  : 'border-white/10 bg-[#182230] text-slate-400'
              }`}
            >
              <div className="font-semibold">Audio</div>
              <div className="text-[10px] opacity-80">{muted ? 'Muted' : 'On'}</div>
            </button>
          </div>

          <div className="rounded-lg bg-[#182230] px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
            <span className="font-semibold text-slate-200">Keys:</span> WASD / Arrows drive · Space handbrake · C camera · L lights · Q/E shift · R reset · Esc pause
          </div>
        </div>
      )}
    </div>
  );
}
