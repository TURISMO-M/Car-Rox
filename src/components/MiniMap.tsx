import type { CheckpointDef, MissionId } from '../game/types';
import type { MiniMapRoadRect } from '../game/world';

export interface MiniMapRemotePoint {
  id: string;
  x: number;
  z: number;
  name: string;
}

interface MiniMapProps {
  roadPolyline: { x: number; z: number }[];
  pads: MiniMapRoadRect[];
  checkpoints: CheckpointDef[];
  activeCheckpoint: number;
  missionId: MissionId;
  targetPos: { x: number; z: number } | null;
  remotePlayers?: MiniMapRemotePoint[];
  carX: number;
  carZ: number;
  carYaw: number;
  size?: number;
}

export function MiniMap({
  roadPolyline,
  pads,
  checkpoints,
  activeCheckpoint,
  missionId,
  targetPos,
  remotePlayers = [],
  carX,
  carZ,
  carYaw,
  size = 86,
}: MiniMapProps) {
  const worldSpan = 540;
  const scale = size / worldSpan;
  const toX = (x: number) => size * 0.5 + x * scale;
  const toY = (z: number) => size * 0.5 + z * scale;
  const carDeg = (-carYaw * 180) / Math.PI;

  const polylinePoints = roadPolyline
    .map((p) => `${toX(p.x).toFixed(1)},${toY(p.z).toFixed(1)}`)
    .join(' ');

  const showCheckpoints =
    missionId === 'grand_lap' || missionId === 'ridge_sprint' || missionId === 'freeroam';

  return (
    <div
      className="relative rounded-xl border border-white/15 bg-[#0d131c]/82 overflow-hidden shadow-md"
      style={{ width: size, height: size }}
      aria-label="Island map"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <rect width={size} height={size} fill="#14324c" />

        <ellipse
          cx={size * 0.5}
          cy={size * 0.5}
          rx={size * 0.44}
          ry={size * 0.45}
          fill="#2f522c"
        />

        {pads.map((r, i) => (
          <rect
            key={i}
            x={toX(r.x - r.w * 0.5)}
            y={toY(r.z - r.h * 0.5)}
            width={Math.max(1.6, r.w * scale)}
            height={Math.max(1.6, r.h * scale)}
            rx={r.kind === 'asphalt' ? 2 : 0.6}
            fill={r.kind === 'dirt' ? '#805e3d' : r.kind === 'ramp' ? '#e59a1a' : '#3d4656'}
          />
        ))}

        {roadPolyline.length > 2 && (
          <polygon
            points={polylinePoints}
            fill="none"
            stroke="#363f4e"
            strokeWidth={Math.max(2.4, 18 * scale)}
            strokeLinejoin="round"
          />
        )}

        {showCheckpoints &&
          checkpoints.map((cp, i) => {
            const isNext = i === activeCheckpoint;
            return (
              <circle
                key={i}
                cx={toX(cp.x)}
                cy={toY(cp.z)}
                r={isNext ? 2.6 : 1.0}
                fill={isNext ? '#f59e0b' : 'rgba(226,232,240,0.42)'}
              />
            );
          })}

        {targetPos && missionId !== 'freeroam' && (
          <>
            <line
              x1={toX(carX)}
              y1={toY(carZ)}
              x2={toX(targetPos.x)}
              y2={toY(targetPos.z)}
              stroke="rgba(245,158,11,0.5)"
              strokeWidth="0.9"
              strokeDasharray="2 2"
            />
            <circle
              cx={toX(targetPos.x)}
              cy={toY(targetPos.z)}
              r={2.8}
              fill="#f59e0b"
              stroke="#0d131c"
              strokeWidth="0.8"
            />
          </>
        )}

        {/* Connected LAN friends */}
        {remotePlayers.map((rp) => (
          <circle
            key={rp.id}
            cx={toX(rp.x)}
            cy={toY(rp.z)}
            r={2.7}
            fill="#10b981"
            stroke="#0d131c"
            strokeWidth="0.8"
          />
        ))}

        {/* Local player car */}
        <g transform={`translate(${toX(carX)}, ${toY(carZ)}) rotate(${carDeg})`}>
          <polygon
            points="0,-4.4 3.1,3.3 0,1.5 -3.1,3.3"
            fill="#38bdf8"
            stroke="#0d131c"
            strokeWidth="0.9"
          />
        </g>
      </svg>
    </div>
  );
}
