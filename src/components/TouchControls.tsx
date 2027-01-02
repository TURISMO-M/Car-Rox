import { useRef, useState } from 'react';
import { ArrowDown, Camera, ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import type { ControlScheme, DriveInputs, PrndMode, TransmissionMode } from '../game/types';

interface TouchControlsProps {
  scheme: ControlScheme;
  transmission: TransmissionMode;
  prndMode: PrndMode;
  speedKmh: number;
  steerAngle: number;
  parkingBrakeCue?: boolean;
  onInput: (partial: Partial<DriveInputs>) => void;
  onShift: (dir: 1 | -1) => void;
  onPrndChange: (mode: PrndMode) => void;
  onCycleCamera: () => void;
}

const PRND_ORDER: PrndMode[] = ['P', 'R', 'N', 'D'];

export function TouchControls({
  scheme,
  transmission,
  prndMode,
  speedKmh,
  steerAngle,
  parkingBrakeCue = false,
  onInput,
  onShift,
  onPrndChange,
  onCycleCamera,
}: TouchControlsProps) {
  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [hbHeld, setHbHeld] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [shifterPinned, setShifterPinned] = useState(false);

  const leftPtr = useRef<number | null>(null);
  const rightPtr = useRef<number | null>(null);
  const wheelPtr = useRef<number | null>(null);
  const wheelCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wheelStartAngle = useRef(0);
  const wheelBaseDeg = useRef(0);

  // Auto-expand vertical PRND selector under 15 km/h so Reverse works easily anywhere
  const shifterExpanded = transmission === 'auto' && (shifterPinned || speedKmh < 15);
  // Sync visible wheel angle smoothly with actual physics wheel angle when using keyboard
  const visualWheelDeg = wheelPtr.current !== null ? wheelDeg : Math.max(-125, Math.min(125, -steerAngle * 220));

  const syncSteerButtons = (left: boolean, right: boolean) => {
    setLeftHeld(left);
    setRightHeld(right);
    onInput({ steer: (right ? 1 : 0) - (left ? 1 : 0) });
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    wheelCenter.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    wheelStartAngle.current = Math.atan2(e.clientY - wheelCenter.current.y, e.clientX - wheelCenter.current.x);
    wheelBaseDeg.current = wheelDeg;
    wheelPtr.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPtr.current !== e.pointerId) return;
    e.stopPropagation();
    const cur = Math.atan2(e.clientY - wheelCenter.current.y, e.clientX - wheelCenter.current.x);
    let delta = ((cur - wheelStartAngle.current) * 180) / Math.PI;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    const clamped = Math.max(-120, Math.min(120, wheelBaseDeg.current + delta));
    setWheelDeg(clamped);
    onInput({ steer: clamped / 120 });
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPtr.current !== e.pointerId) return;
    e.stopPropagation();
    wheelPtr.current = null;
    setWheelDeg(0);
    onInput({ steer: 0 });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pb-3 sm:px-5 sm:pb-4">
      {/* Bottom-left: Camera toggle + Brake / Throttle pedals (Dr. Driving layout) + HB */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            className="touch-control flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#0d131c]/68 text-slate-100 active:scale-95 active:border-amber-400"
            aria-label="Switch camera"
            title="Switch camera"
          >
            <Camera className="h-4 w-4 text-amber-400" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onInput({ horn: true });
            }}
            onPointerUp={() => onInput({ horn: false })}
            onPointerCancel={() => onInput({ horn: false })}
            className="touch-control flex h-9 w-9 items-center justify-center rounded-lg border border-white/18 bg-[#0d131c]/64 text-slate-200 active:border-amber-400 active:bg-amber-500/35"
            aria-label="Horn"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-end gap-2">
          {/* Brake pedal */}
          <div className="relative flex flex-col items-center">
            {parkingBrakeCue && (
              <div className="mb-1 animate-bounce rounded-full bg-sky-500 p-1 text-white shadow-lg">
                <ArrowDown className="h-4 w-4" />
              </div>
            )}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setBrakeHeld(true);
                onInput({ brake: 1 });
              }}
              onPointerUp={() => {
                setBrakeHeld(false);
                onInput({ brake: 0 });
              }}
              onPointerCancel={() => {
                setBrakeHeld(false);
                onInput({ brake: 0 });
              }}
              className={`touch-control flex h-16 w-12 sm:h-[70px] sm:w-[54px] flex-col items-center justify-end pb-2 rounded-xl border font-display text-[10px] font-bold transition-transform active:scale-95 ${
                brakeHeld
                  ? 'border-red-400 bg-red-500/50 text-white'
                  : 'border-white/25 bg-[#121923]/78 text-slate-200'
              }`}
              aria-label="Brake pedal"
            >
              <div className="mb-auto mt-2.5 flex w-6 flex-col gap-1.5">
                <span className="h-0.5 rounded bg-current opacity-60" />
                <span className="h-0.5 rounded bg-current opacity-60" />
              </div>
              BRK
            </button>
          </div>

          {/* Throttle / Gas pedal */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setGasHeld(true);
              onInput({ throttle: 1 });
            }}
            onPointerUp={() => {
              setGasHeld(false);
              onInput({ throttle: 0 });
            }}
            onPointerCancel={() => {
              setGasHeld(false);
              onInput({ throttle: 0 });
            }}
            className={`touch-control flex h-[88px] w-14 sm:h-[96px] sm:w-[58px] flex-col items-center justify-end pb-2 rounded-xl border font-display text-[10px] font-bold transition-transform active:scale-95 ${
              gasHeld
                ? 'border-amber-400 bg-amber-500/50 text-white'
                : 'border-white/25 bg-[#121923]/78 text-amber-300'
            }`}
            aria-label="Gas pedal"
          >
            <div className="mb-auto mt-3 flex w-6 flex-col gap-1.5">
              <span className="h-0.5 rounded bg-current opacity-65" />
              <span className="h-0.5 rounded bg-current opacity-65" />
              <span className="h-0.5 rounded bg-current opacity-65" />
            </div>
            GAS
          </button>

          {/* Compact Handbrake beside pedals */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setHbHeld(true);
              onInput({ handbrake: true });
            }}
            onPointerUp={() => {
              setHbHeld(false);
              onInput({ handbrake: false });
            }}
            onPointerCancel={() => {
              setHbHeld(false);
              onInput({ handbrake: false });
            }}
            className={`touch-control flex h-11 w-11 items-center justify-center rounded-xl border font-display text-[11px] font-bold transition-transform active:scale-95 ${
              hbHeld
                ? 'border-red-400 bg-red-500/50 text-white'
                : 'border-white/20 bg-[#0d131c]/66 text-red-300'
            }`}
            aria-label="Handbrake"
          >
            HB
          </button>
        </div>
      </div>

      {/* Bottom-right: Vertical PRND Shifter (auto-expands under 15 km/h) + Steering Wheel / Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {transmission === 'auto' ? (
          <div className="flex flex-col items-end">
            {shifterExpanded ? (
              <div className="flex flex-col gap-1 rounded-xl border border-white/20 bg-[#0d131c]/82 p-1 shadow-xl">
                {PRND_ORDER.map((m) => {
                  const active = prndMode === m;
                  const activeClass =
                    m === 'D'
                      ? 'bg-emerald-500 text-slate-950'
                      : m === 'R'
                        ? 'bg-red-500 text-white'
                        : m === 'P'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-sky-400 text-slate-950';
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onPrndChange(m)}
                      className={`touch-control flex h-7 w-9 items-center justify-center rounded-lg font-display text-xs font-bold transition-colors ${
                        active ? activeClass : 'text-slate-300 hover:bg-white/10'
                      }`}
                      aria-label={`Gear ${m}`}
                    >
                      {m}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShifterPinned(false)}
                  className="text-[8px] font-semibold text-slate-500 hover:text-slate-300 pt-0.5"
                >
                  auto
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShifterPinned(true)}
                className="touch-control flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[#0d131c]/75 font-display text-sm font-bold text-emerald-400 shadow-lg"
                title="Open PRND shifter"
                aria-label="Open PRND shifter"
              >
                {prndMode}
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onShift(1)}
              className="touch-control flex h-9 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#0d131c]/75 font-display text-sm font-bold text-amber-400 active:scale-95"
              aria-label="Shift up"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => onShift(-1)}
              className="touch-control flex h-9 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#0d131c]/75 font-display text-sm font-bold text-slate-200 active:scale-95"
              aria-label="Shift down"
            >
              −
            </button>
          </div>
        )}

        {scheme === 'wheel' ? (
          <div
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            className="touch-control relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border-4 border-white/25 bg-[#0d131c]/58 shadow-xl"
            style={{ transform: `rotate(${visualWheelDeg}deg)` }}
            role="slider"
            aria-label="Steering wheel"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round((visualWheelDeg / 120) * 100)}
          >
            <div className="h-[82px] w-[82px] sm:h-24 sm:w-24 rounded-full border-[10px] border-slate-300/85" />
            <div className="absolute h-2.5 w-20 sm:w-24 rounded-full bg-slate-300/85" />
            <div className="absolute bottom-3.5 h-10 w-2.5 rounded-full bg-slate-300/85" />
            <div className="absolute top-1.5 h-2.5 w-3.5 rounded-sm bg-amber-400" />
            <div className="absolute h-8 w-8 rounded-full border-2 border-white/30 bg-[#161e2b]" />
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                leftPtr.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                syncSteerButtons(true, rightHeld);
              }}
              onPointerUp={(e) => {
                if (leftPtr.current === e.pointerId) {
                  leftPtr.current = null;
                  syncSteerButtons(false, rightHeld);
                }
              }}
              onPointerCancel={() => {
                leftPtr.current = null;
                syncSteerButtons(false, rightHeld);
              }}
              className={`touch-control flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl border text-white transition-transform active:scale-95 ${
                leftHeld
                  ? 'border-amber-400 bg-amber-500/45'
                  : 'border-white/20 bg-[#0d131c]/66'
              }`}
              aria-label="Steer left"
            >
              <ChevronLeft className="h-8 w-8" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                rightPtr.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                syncSteerButtons(leftHeld, true);
              }}
              onPointerUp={(e) => {
                if (rightPtr.current === e.pointerId) {
                  rightPtr.current = null;
                  syncSteerButtons(leftHeld, false);
                }
              }}
              onPointerCancel={() => {
                rightPtr.current = null;
                syncSteerButtons(leftHeld, false);
              }}
              className={`touch-control flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-xl border text-white transition-transform active:scale-95 ${
                rightHeld
                  ? 'border-amber-400 bg-amber-500/45'
                  : 'border-white/20 bg-[#0d131c]/66'
              }`}
              aria-label="Steer right"
            >
              <ChevronRight className="h-8 w-8" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
