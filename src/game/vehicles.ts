import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleId, VehicleSpec } from './types';

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  coupe: {
    id: 'coupe',
    name: 'Apex GT',
    subtitle: 'RWD Sports Coupe',
    drivetrain: 'RWD',
    mass: 1280,
    length: 4.35,
    width: 1.98,
    bodyHeight: 0.62,
    wheelBase: 2.68,
    trackWidth: 1.72,
    wheelRadius: 0.36,
    wheelWidth: 0.28,
    suspensionRest: 0.34,
    suspensionMaxTravel: 0.22,
    springStiffness: 34000,
    damperCompression: 3800,
    damperRebound: 4600,
    antiRoll: 8500,
    cgHeight: 0.48,
    enginePeakTorque: 440,
    idleRpm: 950,
    redlineRpm: 7200,
    maxRpm: 7800,
    gearRatios: [3.45, 2.22, 1.56, 1.18, 0.94, 0.78],
    reverseRatio: 3.15,
    finalDrive: 3.72,
    maxBrakeForce: 15500,
    handbrakeForce: 13500,
    maxSteerAngle: 0.54,
    dragCoeff: 0.42,
    gripMultiplier: 1.08,
    defaultColor: '#e14b3b',
    swatches: [
      { name: 'Signal Red', hex: '#e14b3b', accent: '#1f2937' },
      { name: 'Amber Gold', hex: '#e59a1a', accent: '#1e293b' },
      { name: 'Cobalt', hex: '#2e6fe0', accent: '#0f172a' },
      { name: 'Pearl White', hex: '#e7ebf0', accent: '#1e293b' },
      { name: 'Emerald', hex: '#1e9e6b', accent: '#111827' },
    ],
  },
  offroad: {
    id: 'offroad',
    name: 'Ridge 4x4',
    subtitle: 'AWD Trail Crawler',
    drivetrain: 'AWD',
    mass: 1680,
    length: 4.32,
    width: 2.08,
    bodyHeight: 0.82,
    wheelBase: 2.66,
    trackWidth: 1.84,
    wheelRadius: 0.47,
    wheelWidth: 0.34,
    suspensionRest: 0.52,
    suspensionMaxTravel: 0.36,
    springStiffness: 29000,
    damperCompression: 3600,
    damperRebound: 4400,
    antiRoll: 5200,
    cgHeight: 0.74,
    enginePeakTorque: 500,
    idleRpm: 850,
    redlineRpm: 5800,
    maxRpm: 6300,
    gearRatios: [3.95, 2.48, 1.68, 1.24, 0.96, 0.79],
    reverseRatio: 3.4,
    finalDrive: 4.15,
    maxBrakeForce: 17000,
    handbrakeForce: 15000,
    maxSteerAngle: 0.6,
    dragCoeff: 0.68,
    gripMultiplier: 1.0,
    defaultColor: '#d99a26',
    swatches: [
      { name: 'Ochre Sand', hex: '#d99a26', accent: '#1f2937' },
      { name: 'Pine Green', hex: '#386f4c', accent: '#111827' },
      { name: 'Slate Blue', hex: '#486581', accent: '#0f172a' },
      { name: 'Rust Clay', hex: '#b85037', accent: '#1f2937' },
      { name: 'Chalk Gray', hex: '#cfd6dc', accent: '#111827' },
    ],
  },
  pickup: {
    id: 'pickup',
    name: 'Hauler XT',
    subtitle: 'AWD Blocky Pickup',
    drivetrain: 'AWD',
    mass: 1920,
    length: 5.05,
    width: 2.12,
    bodyHeight: 0.78,
    wheelBase: 3.24,
    trackWidth: 1.88,
    wheelRadius: 0.44,
    wheelWidth: 0.32,
    suspensionRest: 0.46,
    suspensionMaxTravel: 0.32,
    springStiffness: 35000,
    damperCompression: 4100,
    damperRebound: 4900,
    antiRoll: 6500,
    cgHeight: 0.7,
    enginePeakTorque: 580,
    idleRpm: 800,
    redlineRpm: 5600,
    maxRpm: 6100,
    gearRatios: [3.8, 2.38, 1.62, 1.2, 0.94, 0.76],
    reverseRatio: 3.3,
    finalDrive: 3.92,
    maxBrakeForce: 19500,
    handbrakeForce: 16500,
    maxSteerAngle: 0.56,
    dragCoeff: 0.76,
    gripMultiplier: 0.98,
    defaultColor: '#3a72b8',
    swatches: [
      { name: 'Steel Blue', hex: '#3a72b8', accent: '#111827' },
      { name: 'Graphite', hex: '#4a5568', accent: '#f59e0b' },
      { name: 'Desert Tan', hex: '#c8a978', accent: '#1f2937' },
      { name: 'Crimson', hex: '#b83232', accent: '#111827' },
      { name: 'Off White', hex: '#e5e7eb', accent: '#1f2937' },
    ],
  },
};

export const VEHICLE_ORDER: VehicleId[] = ['coupe', 'offroad', 'pickup'];

export interface BuiltVehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelKnuckles: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  wheelSpinners: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  brakeLightsMat: THREE.MeshStandardMaterial;
  reverseLightsMat: THREE.MeshStandardMaterial;
  headlightsMat: THREE.MeshStandardMaterial;
  headlightBeams: THREE.SpotLight[];
  paintMaterials: THREE.MeshPhysicalMaterial[];
  steeringWheel: THREE.Group;
  shadowPlane: THREE.Mesh;
  cockpitAnchor: THREE.Object3D;
  hoodAnchor: THREE.Object3D;
  setPaint: (hex: string) => void;
  setHeadlights: (on: boolean) => void;
  dispose: () => void;
}

export function buildBlockyVehicle(
  spec: VehicleSpec,
  paintHex: string,
  shadowTexture: THREE.Texture,
): BuiltVehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials with clear PBR contrast
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.32,
      roughness: 0.32,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c212b,
      roughness: 0.78,
      metalness: 0.18,
    }),
  );

  const matteBedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x151921,
      roughness: 0.92,
      metalness: 0.08,
    }),
  );

  const alloyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe59a1a,
      roughness: 0.4,
      metalness: 0.45,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2838,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.76,
    }),
  );

  const headlightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe9a8,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
  );

  const brakeLightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b1515,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.18,
      roughness: 0.28,
    }),
  );

  const reverseLightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7c8490,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    }),
  );

  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      roughness: 0.35,
    }),
  );

  const addPart = (
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = bodyGroup,
    castShadow = true,
  ) => {
    track(geom);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Forward direction is -Z in Three.js standard car frame
  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const chassisBottom = 0.0;
  const bodyCenterY = chassisBottom + spec.bodyHeight * 0.5;

  // Underbody skid plate / lower frame rail
  addPart(
    new THREE.BoxGeometry(spec.width * 0.88, 0.2, spec.length * 0.94),
    matteBedMat,
    0,
    -0.05,
    0,
  );

  // Main beveled blocky hull
  addPart(
    new RoundedBoxGeometry(spec.width, spec.bodyHeight, spec.length, 3, 0.08),
    paintMat,
    0,
    bodyCenterY,
    0,
  );

  // Front & rear blocky bumpers
  addPart(
    new RoundedBoxGeometry(spec.width * 1.03, 0.24, 0.3, 2, 0.04),
    darkTrimMat,
    0,
    0.16,
    -halfL - 0.04,
  );
  addPart(
    new RoundedBoxGeometry(spec.width * 1.03, 0.24, 0.28, 2, 0.04),
    darkTrimMat,
    0,
    0.16,
    halfL + 0.03,
  );

  // Front radiator grille + license plate
  addPart(
    new THREE.BoxGeometry(spec.width * 0.52, spec.bodyHeight * 0.42, 0.12),
    matteBedMat,
    0,
    bodyCenterY - 0.03,
    -halfL - 0.01,
  );
  // Horizontal grille slats
  addPart(
    new THREE.BoxGeometry(spec.width * 0.48, 0.04, 0.14),
    alloyMat,
    0,
    bodyCenterY + 0.03,
    -halfL - 0.015,
  );
  addPart(
    new THREE.BoxGeometry(spec.width * 0.48, 0.04, 0.14),
    alloyMat,
    0,
    bodyCenterY - 0.07,
    -halfL - 0.015,
  );

  // Wheel arch fenders (blocky flares)
  const archOffsets: [number, number][] = [
    [-halfW - 0.02, -spec.wheelBase * 0.5],
    [halfW + 0.02, -spec.wheelBase * 0.5],
    [-halfW - 0.02, spec.wheelBase * 0.5],
    [halfW + 0.02, spec.wheelBase * 0.5],
  ];
  for (const [ax, az] of archOffsets) {
    const flareW = spec.id === 'coupe' ? 0.1 : 0.16;
    addPart(
      new THREE.BoxGeometry(flareW, 0.22, spec.wheelRadius * 2.15),
      darkTrimMat,
      ax,
      spec.bodyHeight * 0.36,
      az,
    );
  }

  // Cabin geometry varies per vehicle
  let cabinZ = 0.2;
  let cabinL = 2.05;
  let cabinH = 0.6;
  let cabinW = spec.width * 0.84;
  if (spec.id === 'coupe') {
    cabinZ = 0.22;
    cabinL = 2.05;
    cabinH = 0.52;
    cabinW = spec.width * 0.82;
  } else if (spec.id === 'offroad') {
    cabinZ = 0.35;
    cabinL = 2.55;
    cabinH = 0.78;
    cabinW = spec.width * 0.88;
  } else {
    cabinZ = -0.35;
    cabinL = 1.9;
    cabinH = 0.72;
    cabinW = spec.width * 0.88;
  }

  const cabinBaseY = spec.bodyHeight;
  const roofY = cabinBaseY + cabinH;

  // Inner cabin dark block (slightly inset for window frame look)
  addPart(
    new THREE.BoxGeometry(cabinW * 0.94, cabinH * 0.9, cabinL * 0.94),
    glassMat,
    0,
    cabinBaseY + cabinH * 0.45,
    cabinZ,
  );

  // Roof cap
  addPart(
    new RoundedBoxGeometry(cabinW, 0.14, cabinL, 2, 0.05),
    spec.id === 'offroad' ? darkTrimMat : paintMat,
    0,
    roofY - 0.04,
    cabinZ,
  );

  // 4 corner pillars (blocky A & C pillars)
  const pOffsets: [number, number][] = [
    [-cabinW * 0.46, cabinZ - cabinL * 0.46],
    [cabinW * 0.46, cabinZ - cabinL * 0.46],
    [-cabinW * 0.46, cabinZ + cabinL * 0.46],
    [cabinW * 0.46, cabinZ + cabinL * 0.46],
  ];
  for (const [px, pz] of pOffsets) {
    addPart(new THREE.BoxGeometry(0.11, cabinH, 0.12), darkTrimMat, px, cabinBaseY + cabinH * 0.48, pz);
  }

  // Interior dashboard + steering wheel (visible from cockpit cam)
  const dashZ = cabinZ - cabinL * 0.38;
  addPart(
    new THREE.BoxGeometry(cabinW * 0.86, 0.24, 0.34),
    matteBedMat,
    0,
    cabinBaseY + 0.12,
    dashZ,
    bodyGroup,
    false,
  );
  // Instrument cluster glow bar
  addPart(
    new THREE.BoxGeometry(0.36, 0.09, 0.06),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      }),
    ),
    -0.36,
    cabinBaseY + 0.24,
    dashZ + 0.16,
    bodyGroup,
    false,
  );

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.36, cabinBaseY + 0.26, dashZ + 0.26);
  steeringWheel.rotation.x = -0.34;
  bodyGroup.add(steeringWheel);
  addPart(new THREE.TorusGeometry(0.15, 0.025, 8, 16), darkTrimMat, 0, 0, 0, steeringWheel, false);
  addPart(new THREE.BoxGeometry(0.28, 0.03, 0.03), alloyMat, 0, 0, 0, steeringWheel, false);
  addPart(new THREE.BoxGeometry(0.03, 0.14, 0.03), alloyMat, 0, -0.07, 0, steeringWheel, false);

  // Side mirrors
  for (const side of [-1, 1]) {
    addPart(
      new THREE.BoxGeometry(0.22, 0.12, 0.14),
      paintMat,
      side * (halfW + 0.08),
      cabinBaseY + 0.12,
      cabinZ - cabinL * 0.32,
    );
  }

  // Headlights & turn signals
  for (const side of [-1, 1]) {
    addPart(
      new THREE.BoxGeometry(0.38, 0.16, 0.08),
      headlightsMat,
      side * (halfW - 0.32),
      bodyCenterY + 0.09,
      -halfL - 0.015,
      bodyGroup,
      false,
    );
    addPart(
      new THREE.BoxGeometry(0.14, 0.12, 0.08),
      amberMat,
      side * (halfW - 0.09),
      bodyCenterY + 0.09,
      -halfL - 0.015,
      bodyGroup,
      false,
    );
    // Rear brake + reverse lights
    addPart(
      new THREE.BoxGeometry(0.42, 0.16, 0.08),
      brakeLightsMat,
      side * (halfW - 0.3),
      bodyCenterY + 0.1,
      halfL + 0.015,
      bodyGroup,
      false,
    );
    addPart(
      new THREE.BoxGeometry(0.16, 0.1, 0.085),
      reverseLightsMat,
      side * (halfW - 0.62),
      bodyCenterY + 0.06,
      halfL + 0.018,
      bodyGroup,
      false,
    );
  }

  // Exhaust tips
  const exhaustXs = spec.id === 'coupe' ? [-0.46, 0.46] : [0.58];
  for (const ex of exhaustXs) {
    const tip = addPart(
      new THREE.CylinderGeometry(0.065, 0.075, 0.24, 8),
      alloyMat,
      ex,
      0.03,
      halfL + 0.06,
    );
    tip.rotation.x = Math.PI / 2;
  }

  // Vehicle-specific accent silhouettes
  if (spec.id === 'coupe') {
    // Hood air scoop
    addPart(new THREE.BoxGeometry(0.76, 0.09, 0.92), darkTrimMat, 0, spec.bodyHeight + 0.02, -1.12);
    // Racing stripe
    addPart(new THREE.BoxGeometry(0.32, 0.02, spec.length * 0.96), alloyMat, 0, spec.bodyHeight + 0.01, 0, bodyGroup, false);
    // Rear GT wing spoiler
    addPart(new THREE.BoxGeometry(0.1, 0.32, 0.24), darkTrimMat, -0.58, spec.bodyHeight + 0.16, halfL - 0.24);
    addPart(new THREE.BoxGeometry(0.1, 0.32, 0.24), darkTrimMat, 0.58, spec.bodyHeight + 0.16, halfL - 0.24);
    addPart(new THREE.BoxGeometry(spec.width * 0.94, 0.08, 0.38), darkTrimMat, 0, spec.bodyHeight + 0.34, halfL - 0.22);
  } else if (spec.id === 'offroad') {
    // Bull bar on front bumper
    addPart(new THREE.BoxGeometry(spec.width * 0.65, 0.08, 0.08), alloyMat, 0, spec.bodyHeight * 0.72, -halfL - 0.2);
    addPart(new THREE.BoxGeometry(0.08, 0.34, 0.08), alloyMat, -0.45, spec.bodyHeight * 0.54, -halfL - 0.2);
    addPart(new THREE.BoxGeometry(0.08, 0.34, 0.08), alloyMat, 0.45, spec.bodyHeight * 0.54, -halfL - 0.2);
    // Roof rack + light bar
    addPart(new THREE.BoxGeometry(cabinW * 0.92, 0.09, cabinL * 0.8), darkTrimMat, 0, roofY + 0.08, cabinZ);
    addPart(new THREE.BoxGeometry(cabinW * 0.72, 0.09, 0.1), headlightsMat, 0, roofY + 0.12, cabinZ - cabinL * 0.42, bodyGroup, false);
    // Rear-mounted spare tire
    const spare = addPart(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.9, spec.wheelRadius * 0.9, 0.28, 12),
      tireMat,
      0,
      spec.bodyHeight + 0.12,
      halfL + 0.16,
    );
    spare.rotation.x = Math.PI / 2;
  } else {
    // Pickup cargo bed liner + walls
    addPart(new THREE.BoxGeometry(spec.width * 0.82, 0.08, 1.95), matteBedMat, 0, spec.bodyHeight + 0.01, 1.32);
    addPart(new THREE.BoxGeometry(0.14, 0.34, 2.02), paintMat, -halfW + 0.12, spec.bodyHeight + 0.16, 1.34);
    addPart(new THREE.BoxGeometry(0.14, 0.34, 2.02), paintMat, halfW - 0.12, spec.bodyHeight + 0.16, 1.34);
    addPart(new THREE.BoxGeometry(spec.width * 0.92, 0.34, 0.14), paintMat, 0, spec.bodyHeight + 0.16, halfL - 0.12);
    // Rollbar behind cab
    addPart(new THREE.BoxGeometry(0.1, 0.62, 0.1), alloyMat, -halfW + 0.28, spec.bodyHeight + 0.38, 0.72);
    addPart(new THREE.BoxGeometry(0.1, 0.62, 0.1), alloyMat, halfW - 0.28, spec.bodyHeight + 0.38, 0.72);
    addPart(new THREE.BoxGeometry(spec.width * 0.78, 0.1, 0.1), alloyMat, 0, spec.bodyHeight + 0.66, 0.72);
  }

  // Headlight spot beams (toggled on/off, default low intensity in daylight)
  const headlightBeams: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    const spot = new THREE.SpotLight(0xfff1c9, 0, 38, Math.PI / 6.2, 0.45, 1.4);
    spot.position.set(side * (halfW - 0.32), bodyCenterY + 0.1, -halfL - 0.15);
    const target = new THREE.Object3D();
    target.position.set(side * 0.6, -0.4, -18);
    bodyGroup.add(target);
    spot.target = target;
    spot.castShadow = false;
    bodyGroup.add(spot);
    headlightBeams.push(spot);
  }

  // Camera anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(-0.36, cabinBaseY + cabinH * 0.62, cabinZ - cabinL * 0.08);
  bodyGroup.add(cockpitAnchor);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(0, spec.bodyHeight + 0.34, -halfL * 0.42);
  bodyGroup.add(hoodAnchor);

  // 4 independent wheel assemblies: FL, FR, RL, RR
  const halfTrack = spec.trackWidth * 0.5;
  const halfBase = spec.wheelBase * 0.5;
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfBase],
    [halfTrack, -halfBase],
    [-halfTrack, halfBase],
    [halfTrack, halfBase],
  ];

  const wheelKnuckles: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wz] = wheelCoords[i];
    const side = wx < 0 ? -1 : 1;
    const knuckle = new THREE.Group();
    knuckle.position.set(wx, -spec.suspensionRest, wz);
    root.add(knuckle);

    // Non-rotating brake caliper
    const caliper = addPart(
      new THREE.BoxGeometry(0.11, spec.wheelRadius * 0.65, spec.wheelRadius * 0.45),
      caliperMat,
      -side * (spec.wheelWidth * 0.25),
      0.04,
      0.12,
      knuckle,
      false,
    );
    caliper.rotation.x = 0.2;

    const spinner = new THREE.Group();
    knuckle.add(spinner);

    // Tire outer cylinder
    const tireGeom = track(
      new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 16),
    );
    tireGeom.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeom, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinner.add(tire);

    // Blocky tread lugs around tire so rotation is super clear
    const lugCount = 10;
    const lugGeom = track(new THREE.BoxGeometry(spec.wheelWidth * 1.02, 0.04, 0.09));
    for (let l = 0; l < lugCount; l++) {
      const a = (l / lugCount) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeom, darkTrimMat);
      lug.position.set(0, Math.cos(a) * (spec.wheelRadius - 0.005), Math.sin(a) * (spec.wheelRadius - 0.005));
      lug.rotation.x = a;
      spinner.add(lug);
    }

    // Alloy rim hub + cross spokes
    const rimGeom = track(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.58, spec.wheelRadius * 0.58, spec.wheelWidth * 1.04, 10),
    );
    rimGeom.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeom, alloyMat);
    spinner.add(rim);

    const spokeGeom = track(new THREE.BoxGeometry(spec.wheelWidth * 1.08, spec.wheelRadius * 0.92, 0.07));
    const spokeA = new THREE.Mesh(spokeGeom, darkTrimMat);
    const spokeB = new THREE.Mesh(spokeGeom, darkTrimMat);
    spokeB.rotation.x = Math.PI / 2;
    spinner.add(spokeA);
    spinner.add(spokeB);

    wheelKnuckles.push(knuckle);
    wheelSpinners.push(spinner);
  }

  // Contact shadow blob projected onto ground beneath car
  const shadowGeom = track(new THREE.PlaneGeometry(spec.width * 1.38, spec.length * 1.24));
  shadowGeom.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeom, shadowMat);
  shadowPlane.position.y = 0.04;

  return {
    root,
    bodyGroup,
    wheelKnuckles: wheelKnuckles as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    wheelSpinners: wheelSpinners as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    brakeLightsMat,
    reverseLightsMat,
    headlightsMat,
    headlightBeams,
    paintMaterials: [paintMat],
    steeringWheel,
    shadowPlane,
    cockpitAnchor,
    hoodAnchor,
    setPaint: (hex: string) => {
      paintMat.color.set(hex);
    },
    setHeadlights: (on: boolean) => {
      headlightsMat.emissiveIntensity = on ? 2.4 : 0.7;
      for (const spot of headlightBeams) {
        spot.intensity = on ? 16 : 0;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
