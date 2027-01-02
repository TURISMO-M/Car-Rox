import { AlertTriangle, CornerUpLeft, CornerUpRight, ArrowUp, Lightbulb } from 'lucide-react';
import type { NavPrompt, PrndMode } from '../game/types';

interface CockpitDashboardProps {
  speedKmh: number;
  speedUnit: 'kmh' | 'mph';
  rpm: number;
  redlineRpm: number;
  maxRpm: number;
  prndMode: PrndMode;
  gearLabel: string;
  steerAngle: number;
  handbrake: boolean;
  absActive: boolean;
  tcActive: boolean;
  headlightsOn: boolean;
  navPrompt: NavPrompt | null;
}

export function CockpitDashboard({
  speedKmh,
  speedUnit,
  rpm,
  redlineRpm,
  maxRpm,
  prndMode,
  gearLabel,
  steerAngle,
  handbrake,
  absActive,
  tcActive,
  headlightsOn,
  navPrompt,
}: CockpitDashboardProps) {
  const displaySpeed =
    speedUnit === 'mph' ? Math.round(speedKmh * 0.621371) : Math.round(speedKmh);
  const rpmNorm = Math.max(0, Math.min(1, rpm / maxRpm));
  const speedNorm = Math.max(0, Math.min(1, speedKmh / 200));
  const rpmDeg = -125 + rpmNorm * 250;
  const speedDeg = -125 + speedNorm * 250;
  const isRedline = rpm >= redlineRpm;
  const wheelDeg = Math.max(-135, Math.min(135, -steerAngle * 220));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[12] flex flex-col items-center">
      {/* Crisp navigation prompt just above the dash cowling */}
      {navPrompt && (
        <div className="mb-1.5 flex items-center gap-2 rounded-lg border border-white/15 bg-[#0e1520]/80 px-3 py-1 text-white shadow-md">
          {navPrompt.dir === 'left' ? (
            <CornerUpLeft className="h-4 w-4 text-amber-400" />
          ) : navPrompt.dir === 'right' ? (
            <CornerUpRight className="h-4 w-4 text-amber-400" />
          ) : (
            <ArrowUp className="h-4 w-4 text-emerald-400" />
          )}
          <span className="font-display text-sm font-bold tracking-tight">{navPrompt.text}</span>
          <span className="font-mono text-xs text-slate-300 tabular-nums">{navPrompt.distM}m</span>
        </div>
      )}

      {/* Low-profile dark-charcoal dashboard silhouette keeping windshield wide open */}
      <div className="relative h-[86px] w-full max-w-[920px] sm:h-[98px]">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 920 110"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M 0 110 L 0 58 Q 140 16, 460 12 Q 780 16, 920 58 L 920 110 Z"
            fill="#11161f"
            stroke="#2a3444"
            strokeWidth="2"
          />
          <path
            d="M 190 108 Q 225 22, 460 18 Q 695 22, 730 108 Z"
            fill="#0b1017"
            stroke="#2c3748"
            strokeWidth="2"
          />
        </svg>

        {/* Instrument cluster centered inside hood */}
        <div className="relative z-10 flex h-full items-end justify-center gap-3 pb-1.5 sm:gap-5 sm:pb-2">
          {/* RPM analog gauge */}
          <div className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-slate-600/70 bg-[#080d14] shadow-inner sm:h-[78px] sm:w-[78px]">
            <svg viewBox="0 0 100 100" className="h-full w-full">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#223045"
                strokeWidth="6"
                strokeDasharray="175 252"
                strokeDashoffset="-126"
                transform="rotate(90 50 50)"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={isRedline ? '#ef4444' : '#f59e0b'}
                strokeWidth="6"
                strokeDasharray={`${rpmNorm * 175} 252`}
                strokeDashoffset="-126"
                transform="rotate(90 50 50)"
              />
              <g transform={`translate(50,50) rotate(${rpmDeg})`}>
                <line x1="0" y1="6" x2="0" y2="-33" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" />
              </g>
              <circle cx="50" cy="50" r="4.5" fill="#94a3b8" />
            </svg>
            <div className="absolute bottom-2.5 text-center leading-none">
              <div className="font-mono text-[8px] font-bold text-slate-300">
                {(rpm / 1000).toFixed(1)}
              </div>
              <div className="text-[6.5px] text-slate-500">x1000</div>
            </div>
          </div>

          {/* Center warning icons + PRND gear badge */}
          <div className="flex flex-col items-center gap-1 pb-1">
            <div className="flex items-center gap-1.5 text-[9px] font-bold">
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-sm border ${
                  handbrake
                    ? 'border-red-400 bg-red-500/30 text-red-400'
                    : 'border-white/10 text-slate-600'
                }`}
                title="Handbrake"
              >
                <AlertTriangle className="h-2.5 w-2.5" />
              </span>
              <span
                className={`rounded-sm border px-1 leading-tight ${
                  absActive
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-white/10 text-slate-600'
                }`}
              >
                ABS
              </span>
              <span
                className={`rounded-sm border px-1 leading-tight ${
                  tcActive
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-white/10 text-slate-600'
                }`}
              >
                TC
              </span>
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-sm border ${
                  headlightsOn
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                    : 'border-white/10 text-slate-600'
                }`}
                title="Lights"
              >
                <Lightbulb className="h-2.5 w-2.5" />
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-md border border-slate-600/60 bg-[#0d141f] px-2 py-0.5">
              {(['P', 'R', 'N', 'D'] as PrndMode[]).map((m) => (
                <span
                  key={m}
                  className={`font-display text-xs font-bold ${
                    prndMode === m
                      ? m === 'D'
                        ? 'text-emerald-400'
                        : m === 'R'
                          ? 'text-red-400'
                          : 'text-amber-400'
                      : 'text-slate-600'
                  }`}
                >
                  {m}
                </span>
              ))}
              <span className="ml-1 font-mono text-[10px] font-semibold text-slate-300">
                {gearLabel}
              </span>
            </div>
          </div>

          {/* Speedometer analog/digital gauge */}
          <div className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-slate-600/70 bg-[#080d14] shadow-inner sm:h-[78px] sm:w-[78px]">
            <svg viewBox="0 0 100 100" className="h-full w-full">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#223045"
                strokeWidth="6"
                strokeDasharray="175 252"
                strokeDashoffset="-126"
                transform="rotate(90 50 50)"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="6"
                strokeDasharray={`${speedNorm * 175} 252`}
                strokeDashoffset="-126"
                transform="rotate(90 50 50)"
              />
              <g transform={`translate(50,50) rotate(${speedDeg})`}>
                <line x1="0" y1="6" x2="0" y2="-33" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <circle cx="50" cy="50" r="4.5" fill="#94a3b8" />
            </svg>
            <div className="absolute bottom-2 text-center leading-none">
              <div className="font-display text-sm font-bold text-white tabular-nums">
                {displaySpeed}
              </div>
              <div className="text-[6.5px] text-slate-400">
                {speedUnit === 'mph' ? 'mph' : 'km/h'}
              </div>
            </div>
          </div>

          {/* Subtle cockpit wheel rim peek synced to wheel angle */}
          <div
            className="hidden h-[70px] w-[70px] items-center justify-center rounded-full border-[6px] border-slate-700/80 md:flex opacity-70"
            style={{ transform: `rotate(${wheelDeg}deg)` }}
            aria-hidden="true"
          >
            <div className="h-1.5 w-12 rounded-full bg-slate-600/80" />
            <div className="absolute top-0.5 h-2 w-1.5 rounded-sm bg-amber-400" />
          </div>
        </div>
      </div>
    </div>
  );
}
