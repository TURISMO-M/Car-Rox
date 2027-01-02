export type VehicleId = 'coupe' | 'offroad' | 'pickup';

export type SurfaceType = 'asphalt' | 'dirt' | 'grass' | 'sand' | 'ramp' | 'wood';

export type CameraMode = 'chase' | 'drift' | 'hood' | 'cockpit' | 'orbit';

export type TransmissionMode = 'auto' | 'manual';

export type PrndMode = 'P' | 'R' | 'N' | 'D';

export type ControlScheme = 'buttons' | 'wheel';

export type LightingPreset = 'day' | 'golden' | 'dusk';

export type DrawDistance = 'near' | 'medium' | 'far';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'high';
export type ReflectionQuality = 'off' | 'medium' | 'high';
export type ParticleQuality = 'off' | 'low' | 'high';
export type ResolutionQuality = 'eco' | 'standard' | 'sharp';

export interface GraphicsSettings {
  preset: GraphicsQuality;
  renderDistance: DrawDistance;
  shadows: ShadowQuality;
  reflections: ReflectionQuality;
  particles: ParticleQuality;
  resolution: ResolutionQuality;
  brightness: number; // 0.8 to 1.25
}

export const GRAPHICS_PRESETS: Record<'low' | 'medium' | 'high', GraphicsSettings> = {
  low: {
    preset: 'low',
    renderDistance: 'near',
    shadows: 'off',
    reflections: 'off',
    particles: 'off',
    resolution: 'eco',
    brightness: 1.0,
  },
  medium: {
    preset: 'medium',
    renderDistance: 'medium',
    shadows: 'low',
    reflections: 'medium',
    particles: 'low',
    resolution: 'standard',
    brightness: 1.0,
  },
  high: {
    preset: 'high',
    renderDistance: 'far',
    shadows: 'high',
    reflections: 'high',
    particles: 'high',
    resolution: 'sharp',
    brightness: 1.0,
  },
};

export type LanJoinMode = 'host' | 'join';

export interface RemotePlayerState {
  id: string;
  name: string;
  room: string;
  vehicleId: VehicleId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  steerAngle: number;
  speedKmh: number;
  braking: boolean;
  reversing: boolean;
  headlights: boolean;
  wheelSpin: number;
  ts: number;
}

export interface LanPlayerSummary {
  id: string;
  name: string;
  vehicleId: VehicleId;
  paintHex: string;
  isHost?: boolean;
}

export type LanConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type MissionId =
  | 'freeroam'
  | 'parking'
  | 'driving_test'
  | 'grand_lap'
  | 'crate_smash'
  | 'sky_jumps'
  | 'ridge_sprint';

export type MissionStatus = 'idle' | 'active' | 'completed' | 'failed';

export interface MissionDef {
  id: MissionId;
  name: string;
  shortLabel: string;
  description: string;
  timeLimitSec: number | null;
  targetCount: number;
}

export interface MissionState {
  id: MissionId;
  status: MissionStatus;
  progress: number;
  target: number;
  elapsedMs: number;
  timeLeftMs: number | null;
  bestMs: number | null;
  message: string;
}

export interface PaintSwatch {
  name: string;
  hex: string;
  accent: string;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  subtitle: string;
  drivetrain: 'RWD' | 'AWD';
  mass: number;
  length: number;
  width: number;
  bodyHeight: number;
  wheelBase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  suspensionRest: number;
  suspensionMaxTravel: number;
  springStiffness: number;
  damperCompression: number;
  damperRebound: number;
  antiRoll: number;
  cgHeight: number;
  enginePeakTorque: number;
  idleRpm: number;
  redlineRpm: number;
  maxRpm: number;
  gearRatios: number[];
  reverseRatio: number;
  finalDrive: number;
  maxBrakeForce: number;
  handbrakeForce: number;
  maxSteerAngle: number;
  dragCoeff: number;
  gripMultiplier: number;
  defaultColor: string;
  swatches: PaintSwatch[];
}

export interface DriveInputs {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  horn: boolean;
}

export interface NavPrompt {
  dir: 'left' | 'right' | 'straight';
  distM: number;
  text: string;
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  maxRpm: number;
  gear: number;
  gearLabel: string;
  prndMode: PrndMode;
  throttle: number;
  brake: number;
  steerAngle: number;
  handbrake: boolean;
  absActive: boolean;
  tcActive: boolean;
  surface: SurfaceType;
  slipRatio: number;
  airborne: boolean;
  bodyRollDeg: number;
  bodyPitchDeg: number;
  suspensionComp: [number, number, number, number];
  x: number;
  z: number;
  y: number;
  yaw: number;
  checkpointIndex: number;
  checkpointCount: number;
  lapCount: number;
  lapTimeMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  airTimeSec: number;
  bestJumpM: number;
  isFlipped: boolean;
  speedUnit: 'kmh' | 'mph';
  mission: MissionState;
  targetPos: { x: number; z: number } | null;
  coins: number;
  coinToastId: number;
  missionProgressPct: number;
  parkingDistM: number | null;
  parkingAligned: boolean;
  parkingCompletedSweep: boolean;
  navPrompt: NavPrompt | null;
}

export interface GroundSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  surface: SurfaceType;
}

export interface StaticCollider {
  type: 'box' | 'circle';
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  radius: number;
  minY: number;
  maxY: number;
  yaw: number;
  restitution: number;
}

export interface RampDef {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  baseY: number;
  yaw: number;
  surface: SurfaceType;
  flatDeck?: boolean;
}

export interface BumpDef {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  baseY: number;
  yaw: number;
}

export interface CheckpointDef {
  x: number;
  z: number;
  y: number;
  radius: number;
  yaw: number;
}

export interface DynamicPropDef {
  id: string;
  kind: 'crate' | 'cone';
  x: number;
  y: number;
  z: number;
  radius: number;
  halfSize: number;
  height: number;
  mass: number;
  color: number;
  isMissionCrate?: boolean;
}
