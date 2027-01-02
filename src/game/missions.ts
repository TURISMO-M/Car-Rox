import type { MissionDef, MissionId, MissionState } from './types';

export const MISSION_ORDER: MissionId[] = [
  'freeroam',
  'parking',
  'driving_test',
  'grand_lap',
  'crate_smash',
  'sky_jumps',
  'ridge_sprint',
];

export const MISSION_DEFS: Record<MissionId, MissionDef> = {
  freeroam: {
    id: 'freeroam',
    name: 'Free Roam',
    shortLabel: 'Free',
    description: 'Explore the full island, city arterial, hills, dirt valley, and stunt plaza.',
    timeLimitSec: null,
    targetCount: 0,
  },
  parking: {
    id: 'parking',
    name: 'Parking',
    shortLabel: 'Park',
    description: 'Cruise down the highway corridor, collect coins, and stop cleanly inside the green bay without hitting traffic.',
    timeLimitSec: 45,
    targetCount: 1,
  },
  driving_test: {
    id: 'driving_test',
    name: 'Driving Test',
    shortLabel: 'Test',
    description: 'Follow the turn prompts cleanly through the city blocks and highway corridor without crashing.',
    timeLimitSec: 65,
    targetCount: 6,
  },
  grand_lap: {
    id: 'grand_lap',
    name: 'Grand Circuit',
    shortLabel: 'Circuit',
    description: 'Clear all 14 checkpoints around the full big island track before time runs out.',
    timeLimitSec: 115,
    targetCount: 14,
  },
  crate_smash: {
    id: 'crate_smash',
    name: 'Crate Smash',
    shortLabel: 'Crates',
    description: 'Hunt down and smash all 10 glowing cargo crates across the plaza and dirt valley.',
    timeLimitSec: 95,
    targetCount: 10,
  },
  sky_jumps: {
    id: 'sky_jumps',
    name: 'Sky Jump Stunt',
    shortLabel: 'Jumps',
    description: 'Launch off the stunt ramps and land 3 jumps of at least 10 meters.',
    timeLimitSec: 105,
    targetCount: 3,
  },
  ridge_sprint: {
    id: 'ridge_sprint',
    name: 'Valley Sprint',
    shortLabel: 'Sprint',
    description: 'Blast through 7 rally checkpoints cutting across the dirt basin and hills.',
    timeLimitSec: 70,
    targetCount: 7,
  },
};

const STORAGE_KEY = 'car_rox_best_times_v1';

export function loadMissionBestTimes(): Partial<Record<MissionId, number>> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Record<MissionId, number>>) : {};
  } catch {
    return {};
  }
}

export function saveMissionBestTime(id: MissionId, ms: number): number {
  const map = loadMissionBestTimes();
  const prev = map[id];
  const best = prev === undefined ? ms : Math.min(prev, ms);
  map[id] = best;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  return best;
}

export function createMissionState(id: MissionId): MissionState {
  const def = MISSION_DEFS[id];
  const bestMap = loadMissionBestTimes();
  return {
    id,
    status: id === 'freeroam' ? 'idle' : 'active',
    progress: 0,
    target: def.targetCount,
    elapsedMs: 0,
    timeLeftMs: def.timeLimitSec !== null ? def.timeLimitSec * 1000 : null,
    bestMs: bestMap[id] ?? null,
    message: def.description,
  };
}

export function getNextMissionId(current: MissionId): MissionId {
  const order: MissionId[] = [
    'parking',
    'driving_test',
    'grand_lap',
    'crate_smash',
    'sky_jumps',
    'ridge_sprint',
  ];
  const idx = order.indexOf(current);
  if (idx === -1) return 'parking';
  return order[(idx + 1) % order.length];
}
