import type {
  DriveInputs,
  MissionId,
  SurfaceType,
  TransmissionMode,
  VehicleSpec,
} from './types';
import type { BuiltWorld } from './world';

const GRAVITY = 9.81;

const SURFACE_GRIP: Record<SurfaceType, number> = {
  asphalt: 1.16,
  ramp: 1.04,
  wood: 0.96,
  dirt: 0.72,
  grass: 0.64,
  sand: 0.52,
};

const SURFACE_DRAG: Record<SurfaceType, number> = {
  asphalt: 0.014,
  ramp: 0.016,
  wood: 0.02,
  dirt: 0.045,
  grass: 0.052,
  sand: 0.088,
};

export interface WheelRuntime {
  compression: number;
  prevCompression: number;
  grounded: boolean;
  contactY: number;
  spinAngle: number;
  slip: number;
  surface: SurfaceType;
  worldX: number;
  worldZ: number;
}

export interface CarPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  yawRate: number;
  pitch: number;
  pitchRate: number;
  roll: number;
  rollRate: number;
  steerAngle: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..N = forward
  shiftCooldown: number;
  throttleSmooth: number;
  brakeSmooth: number;
  absActive: boolean;
  tcActive: boolean;
  airborne: boolean;
  airTime: number;
  jumpStartX: number;
  jumpStartZ: number;
  bestJumpM: number;
  speedKmh: number;
  signedForwardSpeed: number;
  slipRatio: number;
  surface: SurfaceType;
  wheels: [WheelRuntime, WheelRuntime, WheelRuntime, WheelRuntime];
  checkpointIndex: number;
  lapCount: number;
  lapTimeMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  lapStarted: boolean;
}

export interface PhysicsCallbacks {
  onImpact?: (strength: number) => void;
  onShift?: () => void;
  onCheckpoint?: (lapFinished: boolean) => void;
  onMissionCrateSmashed?: () => void;
  onJumpLanded?: (distanceM: number) => void;
  onTireDust?: (x: number, y: number, z: number, surface: SurfaceType, intensity: number) => void;
}

export function createInitialPhysicsState(spawnX = 154, spawnZ = 72, spawnYaw = 0): CarPhysicsState {
  const mkWheel = (): WheelRuntime => ({
    compression: 0.14,
    prevCompression: 0.14,
    grounded: true,
    contactY: 0,
    spinAngle: 0,
    slip: 0,
    surface: 'asphalt',
    worldX: spawnX,
    worldZ: spawnZ,
  });

  return {
    x: spawnX,
    y: 0.56,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: spawnYaw,
    yawRate: 0,
    pitch: 0,
    pitchRate: 0,
    roll: 0,
    rollRate: 0,
    steerAngle: 0,
    rpm: 950,
    gear: 1,
    shiftCooldown: 0,
    throttleSmooth: 0,
    brakeSmooth: 0,
    absActive: false,
    tcActive: false,
    airborne: false,
    airTime: 0,
    jumpStartX: spawnX,
    jumpStartZ: spawnZ,
    bestJumpM: 0,
    speedKmh: 0,
    signedForwardSpeed: 0,
    slipRatio: 0,
    surface: 'asphalt',
    wheels: [mkWheel(), mkWheel(), mkWheel(), mkWheel()],
    checkpointIndex: 0,
    lapCount: 0,
    lapTimeMs: 0,
    bestLapMs: null,
    lastLapMs: null,
    lapStarted: false,
  };
}

export function resetCarToSpawn(state: CarPhysicsState, spec: VehicleSpec) {
  const groundY = 0.08;
  state.x = 154;
  state.z = 72;
  state.y = groundY + spec.suspensionRest + spec.wheelRadius * 0.85;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.yaw = 0;
  state.yawRate = 0;
  state.pitch = 0;
  state.pitchRate = 0;
  state.roll = 0;
  state.rollRate = 0;
  state.steerAngle = 0;
  state.rpm = spec.idleRpm;
  state.gear = 1;
  state.shiftCooldown = 0;
  state.airborne = false;
  state.airTime = 0;
  state.speedKmh = 0;
  state.signedForwardSpeed = 0;
  state.slipRatio = 0;
  state.absActive = false;
  state.tcActive = false;
}

function getTorqueCurve(rpm: number, spec: VehicleSpec): number {
  const t = Math.max(0, Math.min(1, (rpm - spec.idleRpm) / (spec.maxRpm - spec.idleRpm)));
  // Realistic mid-range torque swell with gentle high-RPM dropoff
  if (t < 0.25) return 0.62 + (t / 0.25) * 0.26;
  if (t < 0.72) return 0.88 + Math.sin(((t - 0.25) / 0.47) * Math.PI) * 0.14;
  return 0.96 - ((t - 0.72) / 0.28) * 0.34;
}

export function shiftGearManual(state: CarPhysicsState, spec: VehicleSpec, dir: 1 | -1, cb?: PhysicsCallbacks) {
  const next = state.gear + dir;
  if (next < -1 || next > spec.gearRatios.length) return;
  if (next !== state.gear) {
    state.gear = next;
    state.shiftCooldown = 0.14;
    cb?.onShift?.();
  }
}

export function stepCarPhysics(
  state: CarPhysicsState,
  spec: VehicleSpec,
  world: BuiltWorld,
  inputs: DriveInputs,
  dt: number,
  transmission: TransmissionMode,
  tractionControl: boolean,
  cb?: PhysicsCallbacks,
  activeMission: MissionId = 'freeroam',
) {
  // Smooth driver pedal & steering response
  const throttleRate = inputs.throttle > state.throttleSmooth ? 9.5 : 11;
  const brakeRate = inputs.brake > state.brakeSmooth ? 12 : 11;
  state.throttleSmooth += (inputs.throttle - state.throttleSmooth) * Math.min(1, dt * throttleRate);
  state.brakeSmooth += (inputs.brake - state.brakeSmooth) * Math.min(1, dt * brakeRate);

  // Speed-sensitive steering limit so highway driving stays controllable
  const speedMs = Math.hypot(state.vx, state.vz);
  const speedSteerScale = 1 / (1 + speedMs * 0.032);
  const targetSteer = -inputs.steer * spec.maxSteerAngle * (0.45 + 0.55 * speedSteerScale);
  const steerSpeed = Math.abs(inputs.steer) > 0.02 ? 7.5 : 10.5;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * steerSpeed);

  // Local frame basis (forward is -Z in Three.js)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const vForward = state.vx * fwdX + state.vz * fwdZ;
  const vLateral = state.vx * rightX + state.vz * rightZ;
  state.signedForwardSpeed = vForward;

  // Interpret throttle & brake seamlessly in AUTO mode (hold brake at stop to reverse)
  let effectiveThrottle = state.throttleSmooth;
  let effectiveBrake = state.brakeSmooth;

  if (transmission === 'auto') {
    if (state.gear === -1) {
      effectiveThrottle = state.brakeSmooth;
      effectiveBrake = state.throttleSmooth;
      if (state.throttleSmooth > 0.1 && vForward > -0.8) {
        state.gear = 1;
        state.shiftCooldown = 0.16;
        cb?.onShift?.();
      }
    } else if (state.brakeSmooth > 0.2 && vForward < 0.7 && state.throttleSmooth < 0.08) {
      state.gear = -1;
      state.shiftCooldown = 0.16;
      cb?.onShift?.();
      effectiveThrottle = state.brakeSmooth;
      effectiveBrake = 0;
    }
  } else if (state.gear === -1) {
    // In manual reverse, throttle drives backward, brake stops
    effectiveThrottle = state.throttleSmooth;
    effectiveBrake = state.brakeSmooth;
  }

  // Wheel anchor positions in local coordinates: FL, FR, RL, RR
  const halfTrack = spec.trackWidth * 0.5;
  const halfBase = spec.wheelBase * 0.5;
  const localWheels: [number, number][] = [
    [-halfTrack, -halfBase],
    [halfTrack, -halfBase],
    [-halfTrack, halfBase],
    [halfTrack, halfBase],
  ];

  // 4-wheel suspension spring-damper integration
  let groundedCount = 0;
  let totalVertForce = 0;
  let totalPitchTorque = 0;
  let totalRollTorque = 0;
  let avgGrip = 0;
  let avgRollDrag = 0;
  let primarySurface: SurfaceType = 'asphalt';
  const maxExt = spec.suspensionRest + spec.suspensionMaxTravel * 0.5;

  for (let i = 0; i < 4; i++) {
    const [lx, lz] = localWheels[i];
    const wx = state.x + rightX * lx + fwdX * (-lz);
    const wz = state.z + rightZ * lx + fwdZ * (-lz);

    const sample = world.sampleGround(wx, wz, state.y);
    const wheel = state.wheels[i];
    wheel.worldX = wx;
    wheel.worldZ = wz;
    wheel.surface = sample.surface;
    wheel.contactY = sample.height;
    wheel.prevCompression = wheel.compression;

    // Height of wheel mount relative to ground including pitch & roll
    const mountY = state.y - lz * Math.sin(state.pitch) + lx * Math.sin(state.roll);
    const distToGround = mountY - sample.height;
    const targetRest = spec.suspensionRest + spec.wheelRadius;
    const rawComp = targetRest - distToGround;

    if (rawComp > -0.04 && distToGround < targetRest + maxExt * 0.25) {
      wheel.grounded = true;
      groundedCount++;
      wheel.compression = Math.max(0, Math.min(spec.suspensionMaxTravel, rawComp));
      const compVel = (wheel.compression - wheel.prevCompression) / dt;

      // Asymmetric damping: softer bump, firmer rebound
      const damperRate = compVel > 0 ? spec.damperCompression : spec.damperRebound;
      const springF = wheel.compression * spec.springStiffness;
      const dampF = compVel * damperRate;
      let wheelF = Math.max(0, springF + dampF);

      // Extra hard bump-stop if fully bottomed out
      if (rawComp > spec.suspensionMaxTravel) {
        wheelF += (rawComp - spec.suspensionMaxTravel) * spec.springStiffness * 3.5;
      }

      totalVertForce += wheelF;
      // Local pitch: front wheels at -lz push nose UP (+pitch)
      totalPitchTorque += wheelF * (-lz) * 0.42;
      // Local roll: right wheels (+lx) push right side UP (+roll)
      totalRollTorque += wheelF * lx * 0.56;

      avgGrip += SURFACE_GRIP[sample.surface];
      avgRollDrag += SURFACE_DRAG[sample.surface];
      if (i === 0 || i === 2) primarySurface = sample.surface;
    } else {
      wheel.grounded = false;
      wheel.compression = Math.max(0, wheel.compression - dt * 1.4);
    }
  }

  // Anti-roll bars resist body roll difference across front and rear axles
  // When left wheel compresses more than right (diff > 0), push left side UP (-roll)
  const frontDiff = state.wheels[0].compression - state.wheels[1].compression;
  const rearDiff = state.wheels[2].compression - state.wheels[3].compression;
  totalRollTorque -= (frontDiff + rearDiff) * spec.antiRoll;

  // Track airborne launch & landing distance
  const wasAirborne = state.airborne;
  state.airborne = groundedCount === 0;
  if (state.airborne) {
    if (!wasAirborne) {
      state.jumpStartX = state.x;
      state.jumpStartZ = state.z;
      state.airTime = 0;
    }
    state.airTime += dt;
  } else if (wasAirborne) {
    const landingImpact = Math.abs(state.vy);
    if (landingImpact > 2.2) {
      cb?.onImpact?.(landingImpact * 1.4);
    }
    if (state.airTime > 0.32) {
      const dist = Math.hypot(state.x - state.jumpStartX, state.z - state.jumpStartZ);
      if (dist > state.bestJumpM) state.bestJumpM = dist;
      if (dist >= 10) cb?.onJumpLanded?.(dist);
    }
    state.airTime = 0;
  }

  // Vertical integration
  const ay = totalVertForce / spec.mass - GRAVITY;
  state.vy += ay * dt;
  state.y += state.vy * dt;

  // Hard floor safety so car chassis never sinks into terrain
  const centerSample = world.sampleGround(state.x, state.z, state.y);
  const minChassisY = centerSample.height + spec.wheelRadius * 0.72;
  if (state.y < minChassisY) {
    if (state.vy < -3.5) cb?.onImpact?.(Math.abs(state.vy));
    state.y = minChassisY;
    state.vy = Math.max(0, -state.vy * 0.12);
  }

  // Engine RPM & gear ratio math
  state.shiftCooldown = Math.max(0, state.shiftCooldown - dt);
  const currentRatio =
    state.gear === -1
      ? spec.reverseRatio
      : state.gear === 0
        ? 0
        : spec.gearRatios[Math.min(state.gear - 1, spec.gearRatios.length - 1)];

  const wheelAngVel = Math.abs(vForward) / spec.wheelRadius;
  const wheelRpm =
    currentRatio > 0 ? (wheelAngVel * currentRatio * spec.finalDrive * 60) / (Math.PI * 2) : spec.idleRpm;

  const targetRpm =
    state.gear === 0 || state.airborne
      ? spec.idleRpm + effectiveThrottle * (spec.maxRpm - spec.idleRpm) * 0.92
      : Math.max(spec.idleRpm, wheelRpm);

  // Smooth RPM with rev-limiter bounce
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * (state.airborne ? 10 : 12));
  if (state.rpm > spec.maxRpm) {
    state.rpm = spec.maxRpm - 180;
  }

  // Automatic transmission shifting
  if (transmission === 'auto' && state.gear >= 1 && state.shiftCooldown <= 0 && !state.airborne) {
    const upshiftRpm = spec.redlineRpm * (0.76 + effectiveThrottle * 0.2);
    const downshiftRpm = spec.redlineRpm * 0.36;
    if (state.rpm > upshiftRpm && state.gear < spec.gearRatios.length && vForward > 3) {
      state.gear++;
      state.shiftCooldown = 0.28;
      cb?.onShift?.();
    } else if (state.rpm < downshiftRpm && state.gear > 1) {
      state.gear--;
      state.shiftCooldown = 0.26;
      cb?.onShift?.();
    }
  }

  // Longitudinal & lateral tire forces
  let longForce = 0;
  let latForce = 0;
  let yawTorque = 0;
  let maxSlip = 0;
  state.absActive = false;
  state.tcActive = false;

  if (groundedCount > 0) {
    const surfGrip = (avgGrip / groundedCount) * spec.gripMultiplier;
    const rollDrag = avgRollDrag / groundedCount;
    const contactRatio = groundedCount / 4;

    // Engine wheel drive force
    let driveForce = 0;
    if (state.gear !== 0) {
      const torque = spec.enginePeakTorque * getTorqueCurve(state.rpm, spec) * effectiveThrottle;
      const totalRatio = currentRatio * spec.finalDrive;
      const rawWheelForce = (torque * totalRatio * 0.9) / spec.wheelRadius;
      const dir = state.gear === -1 ? -1 : 1;
      // Rev limiter cuts force near maxRpm
      const revCut = state.rpm >= spec.maxRpm - 260 ? 0.12 : 1;
      driveForce = rawWheelForce * dir * revCut;
    }

    // Braking force with smooth ABS modulation on all surfaces to prevent violent lockup & spin
    let brakeForce = 0;
    if (effectiveBrake > 0.02) {
      if (Math.abs(vForward) > 0.4) {
        brakeForce = -Math.sign(vForward) * spec.maxBrakeForce * effectiveBrake;
        if (effectiveBrake > 0.8 && Math.abs(vForward) > 6.5) {
          brakeForce *= surfGrip < 0.9 ? 0.86 : 0.92;
          state.absActive = true;
        }
      }
    }

    // Handbrake slows smoothly with controlled rear pivot (much less slip/spin)
    if (inputs.handbrake && Math.abs(vForward) > 0.35) {
      brakeForce += -Math.sign(vForward) * spec.handbrakeForce * 0.46;
    }

    // Rolling resistance + engine braking + aero drag
    const engineBrake =
      effectiveThrottle < 0.05 && state.gear !== 0 ? -Math.sign(vForward) * Math.min(900, Math.abs(vForward) * 95) : 0;
    const rollingRes = -Math.sign(vForward) * rollDrag * spec.mass * GRAVITY * Math.min(1, Math.abs(vForward) * 0.5);
    const aeroDrag = -vForward * Math.abs(vForward) * spec.dragCoeff;

    // Front & rear tire traction budget
    const maxTotalGrip = spec.mass * GRAVITY * surfGrip * contactRatio;
    const requestedLong = driveForce + brakeForce;

    // Traction control limits excessive wheelspin
    if (tractionControl && Math.abs(requestedLong) > maxTotalGrip * 0.96 && effectiveThrottle > 0.2) {
      longForce = Math.sign(requestedLong) * maxTotalGrip * 0.92;
      state.tcActive = true;
    } else {
      longForce = Math.max(-maxTotalGrip * 1.05, Math.min(maxTotalGrip * 1.05, requestedLong));
    }

    // Slip angle & lateral cornering force — kept planted under braking and handbrake
    const rearGripScale = inputs.handbrake
      ? 0.64
      : effectiveBrake > 0.35
        ? 0.94
        : spec.drivetrain === 'RWD' && effectiveThrottle > 0.75
          ? 0.88
          : 1.0;
    const vAbs = Math.max(2.2, Math.abs(vForward));
    const frontSlip = Math.atan2(vLateral + state.yawRate * halfBase, vAbs) - state.steerAngle * Math.sign(vForward || 1);
    const rearSlip = Math.atan2(vLateral - state.yawRate * halfBase, vAbs);

    const frontCornerStiff = maxTotalGrip * 0.52 * 4.5;
    const rearCornerStiff = maxTotalGrip * 0.48 * 4.7 * rearGripScale;

    let frontLat = -Math.sin(Math.min(Math.PI * 0.48, Math.abs(frontSlip) * 1.85)) * Math.sign(frontSlip) * (frontCornerStiff * 0.33);
    let rearLat = -Math.sin(Math.min(Math.PI * 0.48, Math.abs(rearSlip) * 1.85)) * Math.sign(rearSlip) * (rearCornerStiff * 0.33);

    // Clamp low-speed lateral force smoothly to avoid jitter
    const lowSpeedFade = Math.min(1, speedMs / 1.4);
    frontLat *= lowSpeedFade;
    rearLat *= lowSpeedFade;

    // Gentle low-speed steering torque so turning from standstill feels crisp
    if (speedMs > 0.15 && speedMs < 6) {
      const targetYaw = (vForward / spec.wheelBase) * Math.tan(state.steerAngle);
      state.yawRate += (targetYaw - state.yawRate) * Math.min(1, dt * 8);
    }

    // Straight-line & turn stabilization during braking / handbrake so the rear stays predictable
    if (effectiveBrake > 0.35 || inputs.handbrake) {
      const stabilityDamp = inputs.handbrake ? 0.55 : 0.3;
      state.yawRate *= Math.pow(stabilityDamp, dt);
      if (effectiveBrake > 0.35 && Math.abs(state.steerAngle) < 0.08) {
        latForce -= vLateral * spec.mass * 2.4;
      }
    }

    // Slope gravity projection along road normal
    const slopeFwdForce = spec.mass * GRAVITY * (centerSample.normalX * fwdX + centerSample.normalZ * fwdZ);
    const slopeLatForce = spec.mass * GRAVITY * (centerSample.normalX * rightX + centerSample.normalZ * rightZ);

    longForce += rollingRes + aeroDrag + engineBrake + slopeFwdForce;
    latForce = frontLat + rearLat + slopeLatForce;
    yawTorque = frontLat * halfBase - rearLat * halfBase;

    // Gentle sideways friction stop at very low speed
    if (speedMs < 1.6 && effectiveThrottle < 0.05) {
      latForce -= vLateral * spec.mass * 5.0;
      if (effectiveBrake > 0.25 && speedMs < 0.55) {
        state.vx *= 0.72;
        state.vz *= 0.72;
      }
    }

    // Compute normalized tire slip ratio (lowered brake/handbrake spike for calmer, realistic feel)
    const latSlipMag = Math.abs(vLateral) / Math.max(5.0, speedMs);
    const handbrakeSlip = inputs.handbrake && speedMs > 6 ? 0.68 : 0;
    const accelSlip = effectiveThrottle > 0.85 && Math.abs(driveForce) > maxTotalGrip * 0.85 ? 0.58 : 0;
    maxSlip = Math.min(1.05, Math.max(latSlipMag * 1.15, handbrakeSlip, accelSlip));

    // Emit realistic wet-road mist spray behind fast tires OR denser spray/dust on slip
    for (let i = 0; i < 4; i++) {
      state.wheels[i].slip = i >= 2 ? maxSlip : maxSlip * 0.45;
      const wetRoadSpray =
        i >= 2 &&
        (state.wheels[i].surface === 'asphalt' || state.wheels[i].surface === 'ramp') &&
        speedMs > 11.5;
      const slipMist = maxSlip > 0.46 && speedMs > 6.5;
      if (state.wheels[i].grounded && (wetRoadSpray || slipMist) && cb?.onTireDust) {
        const sprayStrength = slipMist
          ? Math.max(0.45, maxSlip)
          : Math.min(0.62, (speedMs - 11.0) / 28);
        cb.onTireDust(
          state.wheels[i].worldX,
          state.wheels[i].contactY + 0.08,
          state.wheels[i].worldZ,
          state.wheels[i].surface,
          sprayStrength,
        );
      }
    }

    state.surface = primarySurface;

    // Weight transfer into body pitch (squat on launch / nose lift, dive on brake) and roll (subtle lean in turns)
    const aLong = longForce / spec.mass;
    const aLat = latForce / spec.mass;
    totalPitchTorque += aLong * spec.mass * spec.cgHeight * 0.28;
    totalRollTorque += aLat * spec.mass * spec.cgHeight * 0.16;
  } else {
    // Minimal aerodynamic drag in the air
    const airDrag = -spec.dragCoeff * 0.35;
    longForce = vForward * Math.abs(vForward) * airDrag;
    latForce = vLateral * Math.abs(vLateral) * airDrag;
    yawTorque = -state.yawRate * 1400;
  }

  state.slipRatio += (maxSlip - state.slipRatio) * Math.min(1, dt * 9);

  // Convert local forces to world acceleration & integrate
  const worldFx = fwdX * longForce + rightX * latForce;
  const worldFz = fwdZ * longForce + rightZ * latForce;

  state.vx += (worldFx / spec.mass) * dt;
  state.vz += (worldFz / spec.mass) * dt;
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Yaw rotational inertia
  const yawInertia = spec.mass * (spec.length * spec.length + spec.width * spec.width) * 0.12;
  state.yawRate += (yawTorque / yawInertia) * dt;
  state.yawRate *= Math.pow(0.28, dt);
  state.yaw += state.yawRate * dt;

  // Pitch & roll spring-back toward ground slope (smooth realistic body motion)
  const targetPitch = Math.atan2(
    -(centerSample.normalX * fwdX + centerSample.normalZ * fwdZ),
    centerSample.normalY,
  );
  const targetRoll = Math.atan2(
    centerSample.normalX * rightX + centerSample.normalZ * rightZ,
    centerSample.normalY,
  );

  const pitchInertia = spec.mass * 2.4;
  const rollInertia = spec.mass * 1.5;
  state.pitchRate += ((totalPitchTorque / pitchInertia) + (targetPitch - state.pitch) * 24 - state.pitchRate * 8.4) * dt;
  state.rollRate += ((totalRollTorque / rollInertia) + (targetRoll - state.roll) * 38 - state.rollRate * 11.2) * dt;

  state.pitch = Math.max(-0.26, Math.min(0.26, state.pitch + state.pitchRate * dt));
  state.roll = Math.max(-0.14, Math.min(0.14, state.roll + state.rollRate * dt));

  // Spin wheels proportional to forward velocity
  const wheelSpinDelta = (vForward / spec.wheelRadius) * dt;
  for (let i = 0; i < 4; i++) {
    if (inputs.handbrake && i >= 2) continue;
    state.wheels[i].spinAngle += wheelSpinDelta;
  }

  // Static collider response (pit garage, lighthouse, gantry, trees, rocks)
  const carRadius = spec.width * 0.56;
  for (let i = 0; i < world.colliders.length; i++) {
    const col = world.colliders[i];
    if (state.y > col.maxY + 0.5) continue;

    if (col.type === 'circle') {
      const dx = state.x - col.x;
      const dz = state.z - col.z;
      const dist = Math.hypot(dx, dz);
      const minD = carRadius + col.radius;
      if (dist < minD && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = minD - dist;
        state.x += nx * pen;
        state.z += nz * pen;
        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          const bounce = -(1 + col.restitution) * vn;
          state.vx += nx * bounce;
          state.vz += nz * bounce;
          state.vx *= 0.84;
          state.vz *= 0.84;
          cb?.onImpact?.(Math.abs(vn));
        }
      }
    } else {
      const dx = state.x - col.x;
      const dz = state.z - col.z;
      const clx = Math.max(-col.halfX, Math.min(col.halfX, dx));
      const clz = Math.max(-col.halfZ, Math.min(col.halfZ, dz));
      const diffX = dx - clx;
      const diffZ = dz - clz;
      const dist = Math.hypot(diffX, diffZ);
      if (dist < carRadius && dist > 0.0001) {
        const nx = diffX / dist;
        const nz = diffZ / dist;
        const pen = carRadius - dist;
        state.x += nx * pen;
        state.z += nz * pen;
        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          const bounce = -(1 + col.restitution) * vn;
          state.vx += nx * bounce;
          state.vz += nz * bounce;
          state.vx *= 0.82;
          state.vz *= 0.82;
          cb?.onImpact?.(Math.abs(vn));
        }
      }
    }
  }

  // Soft water boundary reset if player plunges far into ocean
  if (centerSample.height < -4.2 && state.y < -2.4) {
    resetCarToSpawn(state, spec);
    cb?.onImpact?.(6);
  }

  // Dynamic kickable crates & cones physics
  for (let i = 0; i < world.dynamicItems.length; i++) {
    const item = world.dynamicItems[i];
    const dx = item.x - state.x;
    const dz = item.z - state.z;
    const dist = Math.hypot(dx, dz);
    const minDist = carRadius + item.def.radius * 0.92;
    if (dist < minDist && Math.abs(item.y - state.y) < 1.8 && dist > 0.001) {
      const nx = dx / dist;
      const nz = dz / dist;
      const pen = minDist - dist;
      item.x += nx * pen;
      item.z += nz * pen;
      const relSpeed = Math.max(2.5, Math.hypot(state.vx, state.vz));
      const impulse = Math.min(18, relSpeed * (spec.mass / (spec.mass + item.def.mass * 22)) * 1.45);
      item.vx += nx * impulse + state.vx * 0.35;
      item.vz += nz * impulse + state.vz * 0.35;
      item.vy += Math.min(7.5, impulse * 0.42);
      item.vrx += (Math.random() - 0.5) * impulse * 0.8;
      item.vry += (Math.random() - 0.5) * impulse * 0.8;
      item.vrz += (Math.random() - 0.5) * impulse * 0.8;
      item.awake = true;
      if (item.def.isMissionCrate && !item.smashed) {
        item.smashed = true;
        cb?.onMissionCrateSmashed?.();
      }
      // Gentle slowdown feedback on car
      state.vx *= item.def.kind === 'crate' ? 0.97 : 0.995;
      state.vz *= item.def.kind === 'crate' ? 0.97 : 0.995;
      if (item.def.kind === 'crate') cb?.onImpact?.(Math.min(5, impulse * 0.4));
    }

    if (item.awake) {
      item.vy -= GRAVITY * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      item.rx += item.vrx * dt;
      item.ry += item.vry * dt;
      item.rz += item.vrz * dt;

      const gs = world.sampleGround(item.x, item.z, item.y);
      const minY = gs.height + item.def.halfSize;
      if (item.y <= minY) {
        item.y = minY;
        item.vy = Math.abs(item.vy) > 1.2 ? -item.vy * 0.32 : 0;
        item.vx *= Math.pow(0.14, dt);
        item.vz *= Math.pow(0.14, dt);
        item.vrx *= Math.pow(0.08, dt);
        item.vry *= Math.pow(0.1, dt);
        item.vrz *= Math.pow(0.08, dt);
        if (Math.hypot(item.vx, item.vz, item.vy) < 0.08) {
          item.vx = 0;
          item.vy = 0;
          item.vz = 0;
          item.vrx = 0;
          item.vry = 0;
          item.vrz = 0;
          item.awake = false;
        }
      }
      item.mesh.position.set(item.x, item.y, item.z);
      item.mesh.rotation.set(item.rx, item.ry, item.rz);
    }
  }

  // Checkpoint & lap timer update
  if (state.lapStarted) {
    state.lapTimeMs += dt * 1000;
  }
  const activeCheckpoints =
    activeMission === 'ridge_sprint' ? world.sprintCheckpoints : world.circuitCheckpoints;
  const cp = activeCheckpoints[state.checkpointIndex];
  if (cp && Math.hypot(state.x - cp.x, state.z - cp.z) < cp.radius) {
    if (activeMission === 'freeroam') {
      if (state.checkpointIndex === 0 && !state.lapStarted) {
        state.lapStarted = true;
        state.lapTimeMs = 0;
        state.checkpointIndex = 1;
        cb?.onCheckpoint?.(false);
      } else if (state.checkpointIndex === activeCheckpoints.length - 1) {
        const finishedMs = state.lapTimeMs;
        state.lastLapMs = finishedMs;
        if (state.bestLapMs === null || finishedMs < state.bestLapMs) {
          state.bestLapMs = finishedMs;
        }
        state.lapCount++;
        state.lapTimeMs = 0;
        state.checkpointIndex = 0;
        cb?.onCheckpoint?.(true);
      } else {
        state.checkpointIndex++;
        cb?.onCheckpoint?.(false);
      }
    } else if (activeMission === 'grand_lap' || activeMission === 'ridge_sprint') {
      if (state.checkpointIndex >= activeCheckpoints.length - 1) {
        state.checkpointIndex = activeCheckpoints.length - 1;
        cb?.onCheckpoint?.(true);
      } else {
        state.checkpointIndex++;
        cb?.onCheckpoint?.(false);
      }
    }
  }

  state.speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
}
