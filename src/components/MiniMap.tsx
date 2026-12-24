import type { CheckpointDef } from '../game/types';
import type { MiniMapRoadRect } from '../game/world';

interface MiniMapProps {
  roads: MiniMapRoadRect[];
  checkpoints: CheckpointDef[];
  activeCheckpoint: number;
  carX: number;
  carZ: number;
  carYaw: number;
}

export function MiniMap({
  roads,
  checkpoints,
  activeCheckpoint,
  carX,
  carZ,
  carYaw,
}: MiniMapProps) {
  const size = 104;
  const worldSpan = 210;
  const scale = size / worldSpan;
  const toX = (x: number) => size * 0.5 + x * scale;
  const toY = (z: number) => size * 0.5 + z * scale;
  const carDeg = (-carYaw * 180) / Math.PI;

  return (
    <div
      className="relative rounded-xl border border-white/15 bg-[#0d131c]/85 overflow-hidden shadow-lg"
      style={{ width: size, height: size }}
      aria-label="Island map"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Island meadow silhouette */}
        <ellipse cx={size * 0.5} cy={size * 0.5} rx={45} ry={49} fill="#2d4c2a" />

        {/* Roads, dirt pad & ramps */}
        {roads.map((r, i) => (
          <rect
            key={i}
            x={toX(r.x - r.w * 0.5)}
            y={toY(r.z - r.h * 0.5)}
            width={Math.max(2, r.w * scale)}
            height={Math.max(2, r.h * scale)}
            rx={r.kind === 'asphalt' ? 3 : 1}
            fill={r.kind === 'dirt' ? '#7c5c3b' : r.kind === 'ramp' ? '#e59a1a' : '#3a4250'}
          />
        ))}

        {/* Checkpoints */}
        {checkpoints.map((cp, i) => (
          <circle
            key={i}
            cx={toX(cp.x)}
            cy={toY(cp.z)}
            r={i === activeCheckpoint ? 3.5 : 1.6}
            fill={i === activeCheckpoint ? '#f59e0b' : 'rgba(226,232,240,0.45)'}
          />
        ))}

        {/* Car heading arrow */}
        <g transform={`translate(${toX(carX)}, ${toY(carZ)}) rotate(${carDeg})`}>
          <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#38bdf8" stroke="#0d131c" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
}
