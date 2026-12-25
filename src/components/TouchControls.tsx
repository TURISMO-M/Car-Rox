import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import type { ControlScheme, DriveInputs, TransmissionMode } from '../game/types';

interface TouchControlsProps {
  scheme: ControlScheme;
  transmission: TransmissionMode;
  onInput: (partial: Partial<DriveInputs>) => void;
  onShift: (dir: 1 | -1) => void;
}

export function TouchControls({ scheme, transmission, onInput, onShift }: TouchControlsProps) {
  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [hbHeld, setHbHeld] = useState(false);
  const [wheelDeg, setWheelDeg] = useState(0);

  const leftPtr = useRef<number | null>(null);
  const rightPtr = useRef<number | null>(null);
  const wheelPtr = useRef<number | null>(null);
  const wheelCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wheelStartAngle = useRef(0);
  const wheelBaseDeg = useRef(0);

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
      {/* Left steering cluster */}
      <div className="pointer-events-auto flex items-end gap-2">
        {scheme === 'wheel' ? (
          <div
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            className="touch-control relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-white/25 bg-[#0d131c]/62 shadow-lg"
            style={{ transform: `rotate(${wheelDeg}deg)` }}
            role="slider"
            aria-label="Steering wheel"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round((wheelDeg / 120) * 100)}
          >
            <div className="h-20 w-20 rounded-full border-[9px] border-slate-300/80" />
            <div className="absolute h-2 w-20 bg-slate-300/80 rounded-full" />
            <div className="absolute bottom-3.5 h-9 w-2 bg-slate-300/80 rounded-full" />
            <div className="absolute top-1.5 h-2.5 w-3.5 rounded-sm bg-amber-400" />
            <div className="absolute h-7 w-7 rounded-full bg-[#161e2b] border-2 border-white/25" />
          </div>
        ) : (
          <>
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
                  ? 'border-amber-400 bg-amber-500/40'
                  : 'border-white/20 bg-[#0d131c]/62'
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
                  ? 'border-amber-400 bg-amber-500/40'
                  : 'border-white/20 bg-[#0d131c]/62'
              }`}
              aria-label="Steer right"
            >
              <ChevronRight className="h-8 w-8" />
            </button>
          </>
        )}

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onInput({ horn: true });
          }}
          onPointerUp={() => onInput({ horn: false })}
          onPointerCancel={() => onInput({ horn: false })}
          className="touch-control flex h-10 w-10 items-center justify-center rounded-lg border border-white/18 bg-[#0d131c]/60 text-slate-200 active:bg-amber-500/35 active:border-amber-400"
          aria-label="Horn"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {/* Right pedal cluster */}
      <div className="pointer-events-auto flex items-end gap-2">
        {transmission === 'manual' && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => onShift(1)}
              className="touch-control flex h-9 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#0d131c]/70 font-display text-sm font-bold text-amber-400 active:scale-95"
              aria-label="Shift up"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => onShift(-1)}
              className="touch-control flex h-9 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#0d131c]/70 font-display text-sm font-bold text-slate-200 active:scale-95"
              aria-label="Shift down"
            >
              −
            </button>
          </div>
        )}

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
          className={`touch-control flex h-12 w-12 items-center justify-center rounded-xl border font-display text-[11px] font-bold transition-transform active:scale-95 ${
            hbHeld
              ? 'border-red-400 bg-red-500/45 text-white'
              : 'border-white/20 bg-[#0d131c]/62 text-red-300'
          }`}
          aria-label="Handbrake"
        >
          HB
        </button>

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
          className={`touch-control flex h-16 w-12 sm:h-[68px] sm:w-[54px] flex-col items-center justify-end pb-2 rounded-xl border font-display text-[10px] font-bold transition-transform active:scale-95 ${
            brakeHeld
              ? 'border-red-400 bg-red-500/45 text-white'
              : 'border-white/20 bg-[#0d131c]/66 text-slate-200'
          }`}
          aria-label="Brake or reverse"
        >
          <div className="mb-auto mt-2.5 flex flex-col gap-1.5 w-6">
            <span className="h-0.5 rounded bg-current opacity-50" />
            <span className="h-0.5 rounded bg-current opacity-50" />
          </div>
          BRK
        </button>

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
          className={`touch-control flex h-[90px] w-14 sm:h-[96px] sm:w-[58px] flex-col items-center justify-end pb-2 rounded-xl border font-display text-[10px] font-bold transition-transform active:scale-95 ${
            gasHeld
              ? 'border-amber-400 bg-amber-500/45 text-white'
              : 'border-white/20 bg-[#0d131c]/66 text-amber-300'
          }`}
          aria-label="Gas pedal"
        >
          <div className="mb-auto mt-3 flex flex-col gap-1.5 w-6">
            <span className="h-0.5 rounded bg-current opacity-60" />
            <span className="h-0.5 rounded bg-current opacity-60" />
            <span className="h-0.5 rounded bg-current opacity-60" />
          </div>
          GAS
        </button>
      </div>
    </div>
  );
}
