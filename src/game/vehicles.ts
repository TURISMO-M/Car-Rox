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
    length: 4.48,
    width: 1.98,
    bodyHeight: 0.6,
    wheelBase: 2.72,
    trackWidth: 1.74,
    wheelRadius: 0.36,
    wheelWidth: 0.29,
    suspensionRest: 0.33,
    suspensionMaxTravel: 0.22,
    springStiffness: 34000,
    damperCompression: 3800,
    damperRebound: 4600,
    antiRoll: 8800,
    cgHeight: 0.46,
    enginePeakTorque: 455,
    idleRpm: 950,
    redlineRpm: 7200,
    maxRpm: 7800,
    gearRatios: [3.45, 2.22, 1.56, 1.18, 0.94, 0.78],
    reverseRatio: 3.15,
    finalDrive: 3.72,
    maxBrakeForce: 15800,
    handbrakeForce: 12500,
    maxSteerAngle: 0.54,
    dragCoeff: 0.41,
    gripMultiplier: 1.12,
    defaultColor: '#e87917',
    swatches: [
      { name: 'Street Orange', hex: '#e87917', accent: '#1f2937' },
      { name: 'Signal Red', hex: '#e13b2f', accent: '#1f2937' },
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
    length: 4.42,
    width: 2.08,
    bodyHeight: 0.78,
    wheelBase: 2.7,
    trackWidth: 1.84,
    wheelRadius: 0.47,
    wheelWidth: 0.34,
    suspensionRest: 0.51,
    suspensionMaxTravel: 0.36,
    springStiffness: 29500,
    damperCompression: 3600,
    damperRebound: 4400,
    antiRoll: 5800,
    cgHeight: 0.72,
    enginePeakTorque: 510,
    idleRpm: 850,
    redlineRpm: 5800,
    maxRpm: 6300,
    gearRatios: [3.95, 2.48, 1.68, 1.24, 0.96, 0.79],
    reverseRatio: 3.4,
    finalDrive: 4.15,
    maxBrakeForce: 17200,
    handbrakeForce: 13800,
    maxSteerAngle: 0.6,
    dragCoeff: 0.66,
    gripMultiplier: 1.04,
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
    subtitle: 'AWD Sport Pickup',
    drivetrain: 'AWD',
    mass: 1920,
    length: 5.1,
    width: 2.12,
    bodyHeight: 0.76,
    wheelBase: 3.24,
    trackWidth: 1.88,
    wheelRadius: 0.44,
    wheelWidth: 0.32,
    suspensionRest: 0.45,
    suspensionMaxTravel: 0.32,
    springStiffness: 35500,
    damperCompression: 4100,
    damperRebound: 4900,
    antiRoll: 7000,
    cgHeight: 0.68,
    enginePeakTorque: 590,
    idleRpm: 800,
    redlineRpm: 5600,
    maxRpm: 6100,
    gearRatios: [3.8, 2.38, 1.62, 1.2, 0.94, 0.76],
    reverseRatio: 3.3,
    finalDrive: 3.92,
    maxBrakeForce: 19600,
    handbrakeForce: 15200,
    maxSteerAngle: 0.56,
    dragCoeff: 0.74,
    gripMultiplier: 1.02,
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
  brakeHaloMat: THREE.SpriteMaterial;
  brakePointLight: THREE.PointLight | null;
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
  setBrakeGlow: (braking: boolean, headlightsOn: boolean, roadReflectionScale?: number) => void;
  dispose: () => void;
}

export interface VehicleGlowTextures {
  redGlow?: THREE.Texture;
  headlightGlow?: THREE.Texture;
}

/**
 * Helper to create a beveled side-profile extruded chassis shell running along Z (-Z is front).
 */
function buildSculptedShell(
  pointsXZ: [number, number][],
  width: number,
  bevelSize = 0.08,
  bevelThickness = 0.08,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // In 2D shape coordinates, x maps to -z (forward) after rotateY(-Math.PI / 2)
  shape.moveTo(pointsXZ[0][0], pointsXZ[0][1]);
  for (let i = 1; i < pointsXZ.length; i++) {
    shape.lineTo(pointsXZ[i][0], pointsXZ[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.2, width - bevelThickness * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geom.translate(0, 0, -innerW * 0.5);
  // Rotate so shape +X goes to -Z (front of car) and extrude depth spans X axis (width)
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

export function buildBlockyVehicle(
  spec: VehicleSpec,
  paintHex: string,
  shadowTexture: THREE.Texture,
  glowTextures?: VehicleGlowTextures,
  isRemote = false,
): BuiltVehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Rich clearcoat metallic PBR materials
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.45,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.35,
    }),
  );

  const carbonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x171b22,
      metalness: 0.25,
      roughness: 0.36,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );

  const matteBedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x12151c,
      roughness: 0.92,
      metalness: 0.08,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.96,
      envMapIntensity: 1.5,
    }),
  );

  const alloyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd1dae6,
      roughness: 0.2,
      metalness: 0.92,
      envMapIntensity: 1.4,
    }),
  );

  const brakeDiscMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8b95a5,
      roughness: 0.36,
      metalness: 0.85,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b313c,
      roughness: 0.86,
      metalness: 0.06,
    }),
  );

  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.id === 'coupe' ? 0xe11d48 : 0xf59e0b,
      roughness: 0.32,
      metalness: 0.48,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0c1724,
      metalness: 0.18,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 1.6,
    }),
  );

  const headlightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffce8,
      emissive: 0xfff0be,
      emissiveIntensity: 1.3,
      roughness: 0.14,
    }),
  );

  const brakeLightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff0d0d,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      toneMapped: false,
    }),
  );

  const brakeHaloMat = track(
    new THREE.SpriteMaterial({
      map: glowTextures?.redGlow ?? null,
      color: 0xff1e1e,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );

  const headHaloMat = track(
    new THREE.SpriteMaterial({
      map: glowTextures?.headlightGlow ?? null,
      color: 0xfff2c6,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );

  const reverseLightsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    }),
  );

  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x202530,
      roughness: 0.85,
      metalness: 0.05,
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

  // Underbody flat pan & side aero skirts
  addPart(
    new RoundedBoxGeometry(spec.width * 0.9, 0.16, spec.length * 0.92, 2, 0.03),
    matteBedMat,
    0,
    -0.02,
    0,
  );
  for (const side of [-1, 1]) {
    addPart(
      new RoundedBoxGeometry(0.14, 0.11, spec.wheelBase - spec.wheelRadius * 1.45, 2, 0.03),
      spec.id === 'coupe' ? carbonMat : darkTrimMat,
      side * (halfW - 0.03),
      0.04,
      0,
    );
  }

  // Sculpted beveled side-profile main chassis + greenhouse per vehicle
  let cabinZ = 0.25;
  let cabinL = 2.05;
  let cabinH = 0.54;
  let cabinW = spec.width * 0.82;
  let roofY = 1.15;
  let dashZ = -0.5;
  let taillightY = 0.42;

  if (spec.id === 'coupe') {
    // Sleek low-slung sports coupe lower hull (profile in [z, y])
    // Note: in shape X coords rotated +PI/2 around Y, +X maps to -Z (front)
    const lowerProfile: [number, number][] = [
      [-halfL + 0.06, 0.06],
      [-halfL - 0.02, 0.26],
      [-halfL + 0.24, 0.54],
      [-halfL + 0.98, 0.62],
      [halfL - 0.68, 0.64],
      [halfL - 0.06, 0.56],
      [halfL + 0.04, 0.28],
      [halfL - 0.08, 0.06],
    ];
    const shell = addPart(
      buildSculptedShell(lowerProfile, spec.width, 0.075, 0.09),
      paintMat,
      0,
      0,
      0,
    );
    shell.castShadow = true;

    // Fastback greenhouse silhouette
    const glassProfile: [number, number][] = [
      [-1.08, 0.56],
      [-0.48, 1.06],
      [0.42, 1.08],
      [1.24, 0.61],
    ];
    addPart(
      buildSculptedShell(glassProfile, spec.width * 0.78, 0.03, 0.05),
      glassMat,
      0,
      0.01,
      0.0,
    );

    // Sculpted roof panel cap painted body color
    const roofProfile: [number, number][] = [
      [-0.5, 1.04],
      [0.4, 1.07],
      [0.52, 1.01],
      [-0.58, 0.99],
    ];
    addPart(buildSculptedShell(roofProfile, spec.width * 0.74, 0.025, 0.04), paintMat, 0, 0.025, 0);

    // Aggressive front carbon splitter & diffuser
    addPart(
      new RoundedBoxGeometry(spec.width * 1.02, 0.07, 0.36, 2, 0.02),
      carbonMat,
      0,
      0.02,
      -halfL - 0.04,
    );
    addPart(
      new RoundedBoxGeometry(spec.width * 0.92, 0.16, 0.24, 2, 0.02),
      carbonMat,
      0,
      0.11,
      halfL + 0.02,
    );
    // Diffuser fins
    for (const fx of [-0.48, -0.24, 0, 0.24, 0.48]) {
      addPart(new THREE.BoxGeometry(0.035, 0.14, 0.2), carbonMat, fx, 0.09, halfL + 0.08);
    }

    // Dual hood heat-extracting vents + center racing accents
    for (const side of [-1, 1]) {
      addPart(
        new THREE.BoxGeometry(0.28, 0.03, 0.52),
        carbonMat,
        side * 0.34,
        0.59,
        -1.26,
        bodyGroup,
        false,
      );
    }

    // Swan-neck carbon GT rear wing
    for (const side of [-1, 1]) {
      const pylon = addPart(
        new RoundedBoxGeometry(0.06, 0.36, 0.28, 2, 0.015),
        carbonMat,
        side * 0.56,
        0.74,
        halfL - 0.28,
      );
      pylon.rotation.x = 0.24;
    }
    const wing = addPart(
      new RoundedBoxGeometry(spec.width * 0.98, 0.055, 0.36, 2, 0.02),
      carbonMat,
      0,
      0.92,
      halfL - 0.19,
    );
    wing.rotation.x = 0.08;
    for (const side of [-1, 1]) {
      addPart(
        new RoundedBoxGeometry(0.035, 0.2, 0.42, 2, 0.01),
        paintMat,
        side * (spec.width * 0.49),
        0.92,
        halfL - 0.18,
      );
    }

    // Quad chrome exhaust tips
    for (const ex of [-0.62, -0.44, 0.44, 0.62]) {
      const tip = addPart(
        new THREE.CylinderGeometry(0.052, 0.056, 0.22, 14),
        chromeMat,
        ex,
        0.1,
        halfL + 0.06,
      );
      tip.rotation.x = Math.PI / 2;
    }

    cabinZ = 0.16;
    cabinL = 2.0;
    cabinH = 0.5;
    cabinW = spec.width * 0.78;
    roofY = 1.1;
    dashZ = -0.62;
    taillightY = 0.43;
  } else if (spec.id === 'offroad') {
    // Rugged sculpted 4x4 SUV profile
    const lowerProfile: [number, number][] = [
      [-halfL + 0.08, 0.14],
      [-halfL - 0.02, 0.42],
      [-halfL + 0.18, 0.76],
      [-0.86, 0.8],
      [halfL - 0.12, 0.78],
      [halfL + 0.03, 0.46],
      [halfL - 0.08, 0.14],
    ];
    addPart(buildSculptedShell(lowerProfile, spec.width * 0.96, 0.07, 0.08), paintMat, 0, 0, 0);

    // Tall SUV glass cabin with raked windshield
    const glassProfile: [number, number][] = [
      [-0.82, 0.76],
      [-0.44, 1.48],
      [1.72, 1.48],
      [1.88, 0.76],
    ];
    addPart(buildSculptedShell(glassProfile, spec.width * 0.86, 0.035, 0.05), glassMat, 0, 0.01, 0);

    // Dark matte roof cap
    addPart(
      new RoundedBoxGeometry(spec.width * 0.86, 0.1, 2.24, 2, 0.04),
      darkTrimMat,
      0,
      1.52,
      0.62,
    );

    // Tubular front bull bar + winch block + skid plate
    addPart(
      new RoundedBoxGeometry(spec.width * 1.01, 0.24, 0.34, 2, 0.04),
      darkTrimMat,
      0,
      0.24,
      -halfL - 0.05,
    );
    const barTop = addPart(
      new THREE.CylinderGeometry(0.038, 0.038, spec.width * 0.68, 12),
      chromeMat,
      0,
      0.62,
      -halfL - 0.22,
    );
    barTop.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      addPart(
        new THREE.CylinderGeometry(0.038, 0.038, 0.42, 12),
        chromeMat,
        side * 0.44,
        0.44,
        -halfL - 0.22,
      );
    }
    // Skid plate angled under nose
    const skid = addPart(new THREE.BoxGeometry(1.06, 0.06, 0.42), alloyMat, 0, 0.11, -halfL + 0.04);
    skid.rotation.x = -0.35;

    // Raised snorkel along right A-pillar
    addPart(
      new THREE.CylinderGeometry(0.045, 0.05, 0.72, 10),
      darkTrimMat,
      halfW - 0.02,
      1.16,
      -0.66,
    );

    // Tubular roof rack + LED light bar
    addPart(new RoundedBoxGeometry(spec.width * 0.8, 0.06, 1.9, 2, 0.02), darkTrimMat, 0, 1.63, 0.64);
    addPart(new THREE.BoxGeometry(spec.width * 0.64, 0.09, 0.11), headlightsMat, 0, 1.69, -0.32, bodyGroup, false);

    // Rear spare wheel mounted on tailgate with alloy hub
    const spare = addPart(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.88, spec.wheelRadius * 0.88, 0.28, 18),
      tireMat,
      0,
      0.86,
      halfL + 0.16,
    );
    spare.rotation.x = Math.PI / 2;
    const spareRim = addPart(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.48, spec.wheelRadius * 0.48, 0.3, 14),
      alloyMat,
      0,
      0.86,
      halfL + 0.16,
    );
    spareRim.rotation.x = Math.PI / 2;

    // Heavy rear bumper + twin exhaust
    addPart(
      new RoundedBoxGeometry(spec.width * 1.02, 0.24, 0.26, 2, 0.04),
      darkTrimMat,
      0,
      0.24,
      halfL + 0.04,
    );
    const ex = addPart(new THREE.CylinderGeometry(0.055, 0.06, 0.24, 12), chromeMat, 0.62, 0.15, halfL + 0.08);
    ex.rotation.x = Math.PI / 2;

    cabinZ = 0.56;
    cabinL = 2.4;
    cabinH = 0.72;
    cabinW = spec.width * 0.84;
    roofY = 1.56;
    dashZ = -0.58;
    taillightY = 0.58;
  } else {
    // Sculpted modern sport crew-cab pickup
    const lowerProfile: [number, number][] = [
      [-halfL + 0.08, 0.14],
      [-halfL - 0.02, 0.46],
      [-halfL + 0.22, 0.76],
      [halfL - 0.08, 0.76],
      [halfL + 0.03, 0.46],
      [halfL - 0.08, 0.14],
    ];
    addPart(buildSculptedShell(lowerProfile, spec.width * 0.96, 0.065, 0.08), paintMat, 0, 0, 0);

    // Crew-cab glass greenhouse
    const glassProfile: [number, number][] = [
      [-1.08, 0.74],
      [-0.64, 1.44],
      [0.58, 1.44],
      [0.64, 0.74],
    ];
    addPart(buildSculptedShell(glassProfile, spec.width * 0.86, 0.035, 0.05), glassMat, 0, 0.01, 0);

    // Cab roof panel
    addPart(
      new RoundedBoxGeometry(spec.width * 0.84, 0.1, 1.28, 2, 0.04),
      paintMat,
      0,
      1.48,
      -0.02,
    );

    // Recessed cargo bed liner + painted walls + tailgate cap
    addPart(new THREE.BoxGeometry(spec.width * 0.82, 0.08, 1.78), matteBedMat, 0, 0.75, 1.54);
    for (const side of [-1, 1]) {
      addPart(new RoundedBoxGeometry(0.16, 0.22, 1.84, 2, 0.03), paintMat, side * (halfW - 0.11), 0.86, 1.56);
      addPart(new THREE.BoxGeometry(0.16, 0.04, 1.84), darkTrimMat, side * (halfW - 0.11), 0.98, 1.56);
      // Side running boards / step rails
      addPart(new RoundedBoxGeometry(0.18, 0.07, 1.96, 2, 0.02), chromeMat, side * (halfW + 0.06), 0.06, -0.2);
    }
    addPart(new RoundedBoxGeometry(spec.width * 0.94, 0.22, 0.16, 2, 0.03), paintMat, 0, 0.86, halfL - 0.11);

    // Tubular sport roll bar behind cab
    for (const side of [-1, 1]) {
      addPart(new THREE.CylinderGeometry(0.045, 0.045, 0.68, 12), chromeMat, side * (halfW - 0.24), 1.24, 0.78);
      const brace = addPart(new THREE.CylinderGeometry(0.04, 0.04, 0.86, 10), chromeMat, side * (halfW - 0.24), 1.18, 1.14);
      brace.rotation.x = 0.76;
    }
    const barCross = addPart(new THREE.CylinderGeometry(0.048, 0.048, spec.width * 0.76, 12), chromeMat, 0, 1.54, 0.78);
    barCross.rotation.z = Math.PI / 2;

    // Front & rear rugged bumpers
    addPart(
      new RoundedBoxGeometry(spec.width * 1.02, 0.24, 0.3, 2, 0.04),
      darkTrimMat,
      0,
      0.24,
      -halfL - 0.05,
    );
    addPart(
      new RoundedBoxGeometry(spec.width * 1.02, 0.24, 0.28, 2, 0.04),
      darkTrimMat,
      0,
      0.24,
      halfL + 0.04,
    );
    for (const ex of [-0.55, 0.55]) {
      const tip = addPart(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 12), chromeMat, ex, 0.15, halfL + 0.07);
      tip.rotation.x = Math.PI / 2;
    }

    cabinZ = -0.22;
    cabinL = 1.6;
    cabinH = 0.68;
    cabinW = spec.width * 0.84;
    roofY = 1.5;
    dashZ = -0.82;
    taillightY = 0.58;
  }

  // Sculpted wheel-arch flares wrapping over all 4 tires
  const archOffsets: [number, number][] = [
    [-halfW - 0.01, -spec.wheelBase * 0.5],
    [halfW + 0.01, -spec.wheelBase * 0.5],
    [-halfW - 0.01, spec.wheelBase * 0.5],
    [halfW + 0.01, spec.wheelBase * 0.5],
  ];
  for (const [ax, az] of archOffsets) {
    const flareGeom = new THREE.TorusGeometry(spec.wheelRadius + 0.08, spec.id === 'coupe' ? 0.065 : 0.095, 8, 16, Math.PI);
    flareGeom.rotateY(Math.PI / 2);
    addPart(flareGeom, darkTrimMat, ax, 0.16, az);
  }

  // Recessed front grille mesh + horizontal chrome slats
  const grilleY = spec.id === 'coupe' ? 0.26 : 0.44;
  addPart(
    new RoundedBoxGeometry(spec.width * 0.54, spec.id === 'coupe' ? 0.22 : 0.3, 0.1, 2, 0.02),
    matteBedMat,
    0,
    grilleY,
    -halfL - 0.01,
  );
  for (let s = -1; s <= 1; s += 2) {
    addPart(
      new THREE.BoxGeometry(spec.width * 0.48, 0.028, 0.12),
      chromeMat,
      0,
      grilleY + s * 0.045,
      -halfL - 0.02,
      bodyGroup,
      false,
    );
  }

  // Detailed projector headlights with glowing DRL strips + soft halo sprites
  for (const side of [-1, 1]) {
    const hx = side * (halfW - 0.33);
    const hy = spec.id === 'coupe' ? 0.39 : 0.58;
    // Recessed dark bezel
    addPart(
      new RoundedBoxGeometry(0.46, 0.16, 0.08, 2, 0.02),
      darkTrimMat,
      hx,
      hy,
      -halfL - 0.005,
      bodyGroup,
      false,
    );
    // Glowing projector lens pair
    addPart(
      new THREE.BoxGeometry(0.38, 0.09, 0.09),
      headlightsMat,
      hx,
      hy + 0.01,
      -halfL - 0.015,
      bodyGroup,
      false,
    );
    // Amber corner indicator
    addPart(
      new THREE.BoxGeometry(0.11, 0.09, 0.09),
      amberMat,
      side * (halfW - 0.09),
      hy,
      -halfL - 0.015,
      bodyGroup,
      false,
    );
    if (glowTextures?.headlightGlow) {
      const sp = new THREE.Sprite(headHaloMat);
      sp.position.set(hx, hy, -halfL - 0.14);
      sp.scale.set(0.85, 0.45, 1);
      bodyGroup.add(sp);
    }
  }

  // VIVID GLOWING RED REAR TAIL LIGHTS + full-width LED bar + soft additive bloom halos
  const rearLightZ = halfL + 0.025;
  // Dark housing bezel spanning the tail
  addPart(
    new RoundedBoxGeometry(spec.width * 0.88, 0.15, 0.07, 2, 0.02),
    darkTrimMat,
    0,
    taillightY,
    halfL - 0.005,
    bodyGroup,
    false,
  );
  // Full-width glowing red LED signature strip (super crisp on sports coupe, twin bars on 4x4/pickup)
  if (spec.id === 'coupe') {
    addPart(
      new RoundedBoxGeometry(spec.width * 0.82, 0.065, 0.085, 2, 0.015),
      brakeLightsMat,
      0,
      taillightY,
      rearLightZ,
      bodyGroup,
      false,
    );
  }
  for (const side of [-1, 1]) {
    const tx = side * (halfW - 0.34);
    addPart(
      new RoundedBoxGeometry(0.46, 0.11, 0.09, 2, 0.02),
      brakeLightsMat,
      tx,
      taillightY,
      rearLightZ,
      bodyGroup,
      false,
    );
    // Reverse lamp strip
    addPart(
      new THREE.BoxGeometry(0.18, 0.045, 0.092),
      reverseLightsMat,
      side * (halfW - 0.62),
      taillightY - 0.035,
      rearLightZ + 0.005,
      bodyGroup,
      false,
    );
    // Soft additive red glow halo sprite behind each tail light
    if (glowTextures?.redGlow) {
      const halo = new THREE.Sprite(brakeHaloMat);
      halo.position.set(tx, taillightY, rearLightZ + 0.14);
      halo.scale.set(1.25, 0.62, 1);
      bodyGroup.add(halo);
    }
  }
  // Center wide red bloom halo for extra presence on wet mirror asphalt
  if (glowTextures?.redGlow) {
    const centerHalo = new THREE.Sprite(brakeHaloMat);
    centerHalo.position.set(0, taillightY, rearLightZ + 0.18);
    centerHalo.scale.set(spec.id === 'coupe' ? 2.1 : 1.4, 0.52, 1);
    bodyGroup.add(centerHalo);
  }

  // Real red PointLight behind tail lights to cast glowing red reflections onto the mirror road!
  // Only add PointLight on local player car (keeps remote LAN cars super lightweight)
  let brakePointLight: THREE.PointLight | null = null;
  if (!isRemote) {
    brakePointLight = new THREE.PointLight(0xff1a1a, 2.2, 12, 1.5);
    brakePointLight.position.set(0, taillightY + 0.05, rearLightZ + 0.85);
    brakePointLight.castShadow = false;
    bodyGroup.add(brakePointLight);
  }

  // Side aerodynamic wing mirrors on stalks + flush door handles
  for (const side of [-1, 1]) {
    const mY = spec.id === 'coupe' ? 0.68 : 0.88;
    const mZ = spec.id === 'coupe' ? -0.58 : -0.54;
    addPart(new THREE.BoxGeometry(0.14, 0.04, 0.06), darkTrimMat, side * (halfW - 0.04), mY - 0.03, mZ);
    addPart(
      new RoundedBoxGeometry(0.22, 0.11, 0.14, 2, 0.03),
      paintMat,
      side * (halfW + 0.07),
      mY,
      mZ,
    );
    // Door handle accent
    addPart(
      new RoundedBoxGeometry(0.05, 0.035, 0.18, 2, 0.01),
      chromeMat,
      side * (halfW + 0.005),
      spec.id === 'coupe' ? 0.5 : 0.68,
      0.16,
      bodyGroup,
      false,
    );
  }

  // Detailed cabin interior (bucket seats, dashboard, digital cluster, steering wheel)
  addPart(
    new RoundedBoxGeometry(cabinW * 0.88, 0.22, 0.36, 2, 0.04),
    matteBedMat,
    0,
    spec.bodyHeight + 0.06,
    dashZ,
    bodyGroup,
    false,
  );
  addPart(
    new THREE.BoxGeometry(0.36, 0.08, 0.05),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      }),
    ),
    -0.36,
    spec.bodyHeight + 0.18,
    dashZ + 0.16,
    bodyGroup,
    false,
  );
  for (const sx of [-0.36, 0.36]) {
    addPart(
      new RoundedBoxGeometry(0.42, 0.42, 0.14, 2, 0.04),
      seatMat,
      sx,
      spec.bodyHeight + 0.18,
      cabinZ + 0.12,
      bodyGroup,
      false,
    );
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.36, spec.bodyHeight + 0.2, dashZ + 0.28);
  steeringWheel.rotation.x = -0.34;
  bodyGroup.add(steeringWheel);
  addPart(new THREE.TorusGeometry(0.15, 0.025, 10, 20), darkTrimMat, 0, 0, 0, steeringWheel, false);
  addPart(new THREE.BoxGeometry(0.28, 0.03, 0.03), alloyMat, 0, 0, 0, steeringWheel, false);
  addPart(new THREE.BoxGeometry(0.03, 0.14, 0.03), alloyMat, 0, -0.07, 0, steeringWheel, false);

  // Headlight spot beams (only on player car to stay fast)
  const headlightBeams: THREE.SpotLight[] = [];
  if (!isRemote) {
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff1c9, 0, 44, Math.PI / 6.0, 0.45, 1.35);
      spot.position.set(side * (halfW - 0.33), spec.id === 'coupe' ? 0.4 : 0.6, -halfL - 0.15);
      const target = new THREE.Object3D();
      target.position.set(side * 0.6, -0.4, -20);
      bodyGroup.add(target);
      spot.target = target;
      spot.castShadow = false;
      bodyGroup.add(spot);
      headlightBeams.push(spot);
    }
  }

  // Camera anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(-0.36, spec.bodyHeight + cabinH * 0.56, cabinZ - cabinL * 0.1);
  bodyGroup.add(cockpitAnchor);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(0, spec.bodyHeight + 0.26, -halfL * 0.42);
  bodyGroup.add(hoodAnchor);

  // 4 detailed independent wheel assemblies: FL, FR, RL, RR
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

    // Non-rotating painted brake caliper
    const caliper = addPart(
      new RoundedBoxGeometry(0.11, spec.wheelRadius * 0.56, spec.wheelRadius * 0.34, 2, 0.02),
      caliperMat,
      -side * (spec.wheelWidth * 0.12),
      0.03,
      0.13,
      knuckle,
      false,
    );
    caliper.rotation.x = 0.2;

    const spinner = new THREE.Group();
    knuckle.add(spinner);

    // Rounded profile tire outer ring (Cylinder + beveled sidewalls via Torus)
    const tireGeom = track(
      new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 24),
    );
    tireGeom.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeom, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinner.add(tire);

    const sidewallGeom = track(
      new THREE.TorusGeometry(spec.wheelRadius * 0.78, spec.wheelRadius * 0.22, 8, 22),
    );
    sidewallGeom.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) {
      const sw = new THREE.Mesh(sidewallGeom, tireMat);
      sw.position.x = s * (spec.wheelWidth * 0.28);
      sw.scale.set(0.58, 1, 1);
      spinner.add(sw);
    }

    // Subtle tread grooves so wheel spin reads clearly
    const treadCount = 14;
    const treadGeom = track(new THREE.BoxGeometry(spec.wheelWidth * 0.96, 0.018, 0.045));
    for (let l = 0; l < treadCount; l++) {
      const a = (l / treadCount) * Math.PI * 2;
      const tread = new THREE.Mesh(treadGeom, darkTrimMat);
      tread.position.set(
        0,
        Math.cos(a) * (spec.wheelRadius + 0.002),
        Math.sin(a) * (spec.wheelRadius + 0.002),
      );
      tread.rotation.x = a;
      spinner.add(tread);
    }

    // Ventilated inner brake rotor disc
    const rotorGeom = track(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.56, spec.wheelRadius * 0.56, spec.wheelWidth * 0.16, 20),
    );
    rotorGeom.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeom, brakeDiscMat);
    rotor.position.x = side * (spec.wheelWidth * 0.04);
    spinner.add(rotor);

    // Alloy outer rim barrel + lip
    const lipGeom = track(
      new THREE.TorusGeometry(spec.wheelRadius * 0.61, 0.028, 10, 22),
    );
    lipGeom.rotateY(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeom, chromeMat);
    lip.position.x = side * (spec.wheelWidth * 0.48);
    spinner.add(lip);

    // 5 sculpted alloy spokes
    const spokeCount = spec.id === 'coupe' ? 5 : 6;
    const spokeGeom = track(new THREE.BoxGeometry(0.042, spec.wheelRadius * 0.56, 0.068));
    for (let s = 0; s < spokeCount; s++) {
      const a = (s / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeom, alloyMat);
      spoke.position.set(
        side * (spec.wheelWidth * 0.46),
        Math.cos(a) * (spec.wheelRadius * 0.31),
        Math.sin(a) * (spec.wheelRadius * 0.31),
      );
      spoke.rotation.x = a;
      spinner.add(spoke);
    }

    // Center lock hub cap
    const hubGeom = track(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.16, spec.wheelRadius * 0.19, 0.08, 14),
    );
    hubGeom.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeom, chromeMat);
    hub.position.x = side * (spec.wheelWidth * 0.48);
    spinner.add(hub);

    wheelKnuckles.push(knuckle);
    wheelSpinners.push(spinner);
  }

  // Contact shadow blob projected onto ground beneath car
  const shadowGeom = track(new THREE.PlaneGeometry(spec.width * 1.42, spec.length * 1.28));
  shadowGeom.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeom, shadowMat);
  shadowPlane.position.y = 0.04;

  const setBrakeGlow = (
    braking: boolean,
    headlightsOn: boolean,
    roadReflectionScale = 1,
  ) => {
    brakeLightsMat.emissiveIntensity = braking ? 3.2 : headlightsOn ? 1.45 : 0.9;
    brakeHaloMat.opacity = braking ? 0.68 : headlightsOn ? 0.34 : 0.2;
    if (brakePointLight) {
      if (roadReflectionScale <= 0) {
        brakePointLight.intensity = 0;
      } else {
        brakePointLight.intensity = (braking ? 4.2 : headlightsOn ? 1.4 : 0.55) * roadReflectionScale;
        brakePointLight.distance = braking ? 11 : 7;
      }
    }
  };

  return {
    root,
    bodyGroup,
    wheelKnuckles: wheelKnuckles as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    wheelSpinners: wheelSpinners as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    brakeLightsMat,
    brakeHaloMat,
    brakePointLight,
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
      headlightsMat.emissiveIntensity = on ? 2.8 : 0.85;
      headHaloMat.opacity = on ? 0.68 : 0.16;
      for (const spot of headlightBeams) {
        spot.intensity = on ? 18 : 0;
      }
    },
    setBrakeGlow,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
