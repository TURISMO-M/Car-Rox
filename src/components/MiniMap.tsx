import type { CheckpointDef } from '../game/types';
import type { MiniMapRoadRect } from '../game/world';

interface MiniMapProps {
  roads: MiniMapRoadRect[];
  checkpoints: CheckpointDef[];
  activeCheckpoint: number;
  carX: number;
  carZ: number;
  carYaw: number;
  size?: number;
}

export function MiniMap({
  roads,
  checkpoints,
  activeCheckpoint,
  carX,
  carZ,
  carYaw,
  size = 82,
}: MiniMapProps) {
  const worldSpan = 210;
  const scale = size / worldSpan;
  const toX = (x: number) => size * 0.5 + x * scale;
  const toY = (z: number) => size * 0.5 + z * scale;
  const carDeg = (-carYaw * 180) / Math.PI;

  return (
    <div
      className="relative rounded-xl border border-white/15 bg-[#0d131c]/78 overflow-hidden shadow-md"
      style={{ width: size, height: size }}
      aria-label="Island map"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <ellipse
          cx={size * 0.5}
          cy={size * 0.5}
          rx={size * 0.43}
          ry={size * 0.46}
          fill="#2a4727"
        />

        {roads.map((r, i) => (
          <rect
            key={i}
            x={toX(r.x - r.w * 0.5)}
            y={toY(r.z - r.h * 0.5)}
            width={Math.max(1.8, r.w * scale)}
            height={Math.max(1.8, r.h * scale)}
            rx={r.kind === 'asphalt' ? 2 : 0.5}
            fill={r.kind === 'dirt' ? '#7c5c3b' : r.kind === 'ramp' ? '#e59a1a' : '#3d4656'}
          />
        ))}

        {checkpoints.map((cp, i) => (
          <circle
            key={i}
            cx={toX(cp.x)}
            cy={toY(cp.z)}
            r={i === activeCheckpoint ? 3 : 1.3}
            fill={i === activeCheckpoint ? '#f59e0b' : 'rgba(226,232,240,0.4)'}
          />
        ))}

        <g transform={`translate(${toX(carX)}, ${toY(carZ)}) rotate(${carDeg})`}>
          <polygon points="0,-4.5 3.2,3.5 0,1.6 -3.2,3.5" fill="#38bdf8" stroke="#0d131c" strokeWidth="0.9" />
        </g>
      </svg>
    </div>
  );
}
