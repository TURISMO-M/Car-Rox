import * as THREE from 'three';
import type {
  BumpDef,
  CheckpointDef,
  DynamicPropDef,
  GroundSample,
  MissionId,
  RampDef,
  ReflectionQuality,
  StaticCollider,
} from './types';
import type { ProceduralTextures } from './textures';

export interface MiniMapRoadRect {
  x: number;
  z: number;
  w: number;
  h: number;
  kind: 'asphalt' | 'dirt' | 'ramp';
}

export interface WorldDynamicItem {
  def: DynamicPropDef;
  mesh: THREE.Group;
  beacon?: THREE.Mesh;
  smashed: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  awake: boolean;
}

export interface RoadSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  ramps: RampDef[];
  bumps: BumpDef[];
  colliders: StaticCollider[];
  circuitCheckpoints: CheckpointDef[];
  sprintCheckpoints: CheckpointDef[];
  roadPolyline: { x: number; z: number }[];
  miniMapPads: MiniMapRoadRect[];
  dynamicItems: WorldDynamicItem[];
  waterMesh: THREE.Mesh;
  skyDome: THREE.Mesh;
  mountainRing: THREE.Group;
  sampleGround: (x: number, z: number, refY?: number) => GroundSample;
  updateMissionVisuals: (
    missionId: MissionId,
    activeCpIndex: number,
    elapsed: number,
  ) => void;
  updateStreaming: (focusX: number, focusZ: number, renderRadius: number) => void;
  setReflectionQuality: (quality: ReflectionQuality) => void;
  resetDynamicProps: () => void;
  getNearestMissionCrate: (x: number, z: number) => { x: number; z: number } | null;
  getNearestRamp: (x: number, z: number) => { x: number; z: number };
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const ROAD_HALF_WIDTH = 13.5;
const ROAD_SAMPLE_COUNT = 220;
const PLAZA_CENTER_X = 32;
const PLAZA_CENTER_Z = 10;
const PLAZA_RADIUS_X = 56;
const PLAZA_RADIUS_Z = 52;
const DIRT_CENTER_X = -96;
const DIRT_CENTER_Z = -4;
const DIRT_RADIUS_X = 52;
const DIRT_RADIUS_Z = 58;

// Grand circuit control points (~1.35 km lap through rolling hills, canyon, dirt valley & coast)
const ROAD_CONTROL_POINTS = [
  new THREE.Vector3(154, 0.0, 92),
  new THREE.Vector3(154, 0.0, -48),
  new THREE.Vector3(138, 1.4, -158),
  new THREE.Vector3(56, 3.6, -212),
  new THREE.Vector3(-28, 2.2, -162),
  new THREE.Vector3(-126, 3.8, -186),
  new THREE.Vector3(-206, 1.6, -92),
  new THREE.Vector3(-176, 0.4, 24),
  new THREE.Vector3(-202, 0.2, 128),
  new THREE.Vector3(-96, 0.0, 202),
  new THREE.Vector3(34, 0.0, 198),
  new THREE.Vector3(132, 0.0, 166),
];

function createSkyDome(): THREE.Mesh {
  const geom = new THREE.SphereGeometry(1200, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#1f5fa6') },
      horizonColor: { value: new THREE.Color('#c7def2') },
      bottomColor: { value: new THREE.Color('#7096b5') },
      sunDir: { value: new THREE.Vector3(0.55, 0.58, 0.42).normalize() },
      sunColor: { value: new THREE.Color('#fff5dc') },
      cloudColor: { value: new THREE.Color('#f7fbff') },
      cloudShadow: { value: new THREE.Color('#9ab2cf') },
      cloudStrength: { value: 1.0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform vec3 cloudColor;
      uniform vec3 cloudShadow;
      uniform float cloudStrength;
      uniform float uTime;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.04 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.6));

        // Soft sun glow and disc
        float sunDot = max(0.0, dot(dir, normalize(sunDir)));
        col += sunColor * (pow(sunDot, 14.0) * 0.22 + pow(sunDot, 360.0) * 1.1);

        // Detailed drifting multi-layer procedural clouds
        if (h > 0.015) {
          vec2 uv = dir.xz / (h + 0.22);
          vec2 drift1 = vec2(uTime * 0.012, uTime * 0.005);
          vec2 drift2 = vec2(-uTime * 0.007, uTime * 0.009);

          // High wispy cirrus layer
          float cirrus = fbm(uv * 1.45 + drift2 + vec2(4.2, 1.7));
          float cirrusMask = smoothstep(0.56, 0.84, cirrus) * 0.34;

          // Fluffy cumulus layer with sunlit top vs shaded underside
          vec2 cuv = uv * 0.82 + drift1;
          float baseN = fbm(cuv);
          float litSample = fbm(cuv + normalize(sunDir).xz * 0.09);
          float density = smoothstep(0.47, 0.77, baseN);
          float selfShade = clamp(0.52 + (baseN - litSample) * 3.1 + h * 0.28, 0.0, 1.0);
          vec3 cCol = mix(cloudShadow, cloudColor, selfShade);
          cCol += sunColor * pow(sunDot, 5.0) * 0.22 * (1.0 - density * 0.35);

          float horizonFade = smoothstep(0.015, 0.16, h) * (1.0 - smoothstep(0.88, 1.0, h) * 0.15);
          col = mix(col, mix(horizonColor, cloudColor, 0.75), cirrusMask * horizonFade * cloudStrength);
          col = mix(col, cCol, density * horizonFade * 0.9 * cloudStrength);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geom, mat);
}

function createMountainRing(track: <T extends { dispose: () => void }>(d: T) => T): THREE.Group {
  const ringGroup = new THREE.Group();

  const buildLayer = (
    name: string,
    radius: number,
    segments: number,
    baseY: number,
    minPeak: number,
    maxPeak: number,
    seed: number,
    baseHex: number,
    midHex: number,
    peakHex: number,
    snowStart: number,
    mistHex: number,
    mistBlend: number,
  ) => {
    const geom = track(new THREE.BufferGeometry());
    const verts: number[] = [];
    const cols: number[] = [];
    const cBase = new THREE.Color(baseHex);
    const cMid = new THREE.Color(midHex);
    const cPeak = new THREE.Color(peakHex);
    const cMist = new THREE.Color(mistHex);
    const cTmp = new THREE.Color();

    const heightAt = (i: number) => {
      const a = (i / segments) * Math.PI * 2;
      const w1 = Math.abs(Math.sin(a * 5.0 + seed)) * 0.55;
      const w2 = Math.abs(Math.sin(a * 11.0 - seed * 1.7)) * 0.3;
      const w3 = Math.abs(Math.cos(a * 19.0 + seed * 0.6)) * 0.15;
      const ridge = Math.pow(Math.min(1, w1 + w2 + w3), 1.35);
      // Add jagged silhouette variation so peaks look like real mountains instead of flat bumps
      const notch = 0.78 + 0.22 * Math.sin(a * 27.0 + seed * 2.3);
      return minPeak + (maxPeak - minPeak) * ridge * notch;
    };

    const pushVert = (x: number, y: number, z: number, col: THREE.Color) => {
      verts.push(x, y, z);
      cols.push(col.r, col.g, col.b);
    };

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      const h0 = heightAt(i);
      const h1 = heightAt((i + 1) % segments);
      const hMid = (h0 + h1) * 0.5 + (Math.sin(aMid * 17.0 + seed) > 0 ? 10 : -4);
      const rMid = radius - 18 - Math.abs(Math.sin(aMid * 13.0 + seed)) * 22;

      // Simple directional facet lighting (warm sunlit side vs cool shadowed side)
      const slope = h1 - h0;
      const sunFacing = Math.max(-1, Math.min(1, Math.cos(aMid - 0.75) * 0.6 + slope * 0.04));
      const shade = 0.8 + sunFacing * 0.2;

      const peakColFor = (h: number, out: THREE.Color) => {
        const t = Math.max(0, Math.min(1, (h - minPeak) / Math.max(1, maxPeak - minPeak)));
        if (t > snowStart) {
          out.copy(cMid).lerp(cPeak, smoothstep(snowStart, Math.min(0.99, snowStart + 0.22), t));
        } else {
          out.copy(cBase).lerp(cMid, t / Math.max(0.01, snowStart));
        }
        out.multiplyScalar(shade).lerp(cMist, mistBlend);
      };

      const colBase0 = cBase.clone().multiplyScalar(0.86).lerp(cMist, mistBlend + 0.14);
      const colPeak0 = new THREE.Color();
      const colPeak1 = new THREE.Color();
      const colRidge = new THREE.Color();
      peakColFor(h0, colPeak0);
      peakColFor(h1, colPeak1);
      peakColFor(Math.max(minPeak, hMid), colRidge);

      const x0 = Math.cos(a0) * radius;
      const z0 = Math.sin(a0) * radius;
      const x1 = Math.cos(a1) * radius;
      const z1 = Math.sin(a1) * radius;
      const xm = Math.cos(aMid) * rMid;
      const zm = Math.sin(aMid) * rMid;

      // Faceted skirt with mid-ridge triangle for authentic 3D mountain depth
      cTmp.copy(colBase0);
      pushVert(x0, baseY, z0, cTmp);
      pushVert(x0, h0, z0, colPeak0);
      pushVert(xm, Math.max(baseY + 8, hMid * 0.56), zm, colRidge.clone().lerp(colBase0, 0.45));

      pushVert(xm, Math.max(baseY + 8, hMid * 0.56), zm, colRidge.clone().lerp(colBase0, 0.45));
      pushVert(x0, h0, z0, colPeak0);
      pushVert(x1, h1, z1, colPeak1);

      pushVert(xm, Math.max(baseY + 8, hMid * 0.56), zm, colRidge.clone().lerp(colBase0, 0.45));
      pushVert(x1, h1, z1, colPeak1);
      pushVert(x1, baseY, z1, cTmp);
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geom.computeBoundingSphere();

    const mat = track(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        fog: false,
        side: THREE.DoubleSide,
        depthWrite: true,
      }),
    );
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = name;
    ringGroup.add(mesh);
  };

  // Outer tall alpine snow-capped mountain range
  buildLayer(
    'mountains-far',
    920,
    96,
    -26,
    24,
    178,
    0.9,
    0x4e6478,
    0x64788c,
    0xe6eef6,
    0.58,
    0xb2cde4,
    0.26,
  );

  // Inner forested slate foothills for depth layering
  buildLayer(
    'mountains-near',
    790,
    84,
    -24,
    10,
    78,
    2.4,
    0x3b5849,
    0x4f6869,
    0x7c8e99,
    0.82,
    0xaac4db,
    0.34,
  );

  return ringGroup;
}

export function buildCarRoxWorld(textures: ProceduralTextures): BuiltWorld {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Spatial streaming cells: keep far places unrendered until the player approaches
  interface StreamingCell {
    x: number;
    z: number;
    radius: number;
    obj: THREE.Object3D;
    visible: boolean;
  }
  const streamingCells: StreamingCell[] = [];
  const registerStreamable = (obj: THREE.Object3D, x: number, z: number, radius = 14) => {
    streamingCells.push({ x, z, radius, obj, visible: true });
    group.add(obj);
  };

  // Sample closed circuit spline into fast lookup arrays
  const roadCurve = new THREE.CatmullRomCurve3(ROAD_CONTROL_POINTS, true, 'catmullrom', 0.45);
  const roadSamples: RoadSample[] = [];
  const rsX = new Float32Array(ROAD_SAMPLE_COUNT);
  const rsY = new Float32Array(ROAD_SAMPLE_COUNT);
  const rsZ = new Float32Array(ROAD_SAMPLE_COUNT);

  for (let i = 0; i < ROAD_SAMPLE_COUNT; i++) {
    const t = i / ROAD_SAMPLE_COUNT;
    const p = roadCurve.getPointAt(t);
    const tan = roadCurve.getTangentAt(t);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / len;
    const tz = tan.z / len;
    roadSamples.push({ x: p.x, y: p.y, z: p.z, tx, tz, nx: -tz, nz: tx });
    rsX[i] = p.x;
    rsY[i] = p.y;
    rsZ[i] = p.z;
  }

  const roadPolyline = roadSamples.filter((_, i) => i % 3 === 0).map((s) => ({ x: s.x, z: s.z }));

  const nearestRoadInfo = (x: number, z: number): { dist: number; y: number; index: number } => {
    let bestD2 = Infinity;
    let bestI = 0;
    for (let i = 0; i < ROAD_SAMPLE_COUNT; i++) {
      const dx = x - rsX[i];
      const dz = z - rsZ[i];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestI = i;
      }
    }
    return { dist: Math.sqrt(bestD2), y: rsY[bestI], index: bestI };
  };

  // Smooth multi-biome heightfield (undulating meadows, ridges, coastal dropoff, graded roadbed)
  const rawHills = (x: number, z: number): number => {
    const h1 = Math.sin(x * 0.017 + 0.5) * Math.cos(z * 0.016 - 0.3) * 6.4;
    const h2 = Math.sin((x + z) * 0.009) * 3.8;
    const h3 = Math.cos(x * 0.032 - z * 0.025) * 1.4;
    let h = Math.max(-0.5, h1 + h2 + h3 + 1.8);

    // Scenic rocky ridge rise on NE headland for the lighthouse
    const lhDist = Math.hypot(x - 196, z + 196);
    if (lhDist < 58) {
      h += (1 - smoothstep(10, 58, lhDist)) * 8.5;
    }

    // Coastal sandy beach taper beyond r = 238
    const radial = Math.hypot(x * 0.96, z * 0.94);
    if (radial > 232) {
      const t = smoothstep(232, 310, radial);
      h = h * (1 - t) + -5.6 * t;
    }
    return h;
  };

  const sampleBaseTerrain = (x: number, z: number): { height: number; surface: GroundSample['surface'] } => {
    const radial = Math.hypot(x * 0.96, z * 0.94);
    if (radial > 325) return { height: -5.6, surface: 'sand' };

    let h = rawHills(x, z);
    let surface: GroundSample['surface'] = radial > 238 ? 'sand' : 'grass';

    // Flat Central Stunt Plaza blend
    const px = (x - PLAZA_CENTER_X) / PLAZA_RADIUS_X;
    const pz = (z - PLAZA_CENTER_Z) / PLAZA_RADIUS_Z;
    const pEll = Math.hypot(px, pz);
    if (pEll < 1.38) {
      const blend = 1 - smoothstep(0.92, 1.38, pEll);
      h = h * (1 - blend);
      if (pEll <= 0.96) surface = 'asphalt';
    }

    // Flat West Dirt Rally Basin blend
    const dx = (x - DIRT_CENTER_X) / DIRT_RADIUS_X;
    const dz = (z - DIRT_CENTER_Z) / DIRT_RADIUS_Z;
    const dEll = Math.hypot(dx, dz);
    if (dEll < 1.38) {
      const blend = 1 - smoothstep(0.9, 1.38, dEll);
      h = h * (1 - blend) + 0.15 * blend;
      if (dEll <= 0.96) surface = 'dirt';
    }

    // Connector road cross-stripes between plaza, dirt basin, and Grand Straight
    const onMainConnector = Math.abs(z - 10) < 12.8 && x >= -184 && x <= 158;
    const onNorthConnector = Math.abs(x - 32) < 12 && z >= -196 && z <= 198;
    if (onMainConnector || onNorthConnector) {
      const flatH = onNorthConnector ? 0.0 : 0.05;
      if (onMainConnector) {
        h = Math.min(h, Math.max(0.05, h * 0.15 + flatH * 0.85));
      }
      surface = 'asphalt';
    }

    // Blend smoothly onto the Grand Circuit roadbed
    const road = nearestRoadInfo(x, z);
    if (road.dist < 34) {
      const blend = 1 - smoothstep(ROAD_HALF_WIDTH + 3.0, 34, road.dist);
      h = h * (1 - blend) + road.y * blend;
      if (road.dist <= ROAD_HALF_WIDTH + 0.5) {
        h = road.y + 0.04;
        surface = 'asphalt';
      }
    }

    return { height: h, surface };
  };

  // Stunt ramps, tabletop bridge deck, & dirt jumps
  const ramps: RampDef[] = [
    // Mega ramp on Stunt Plaza
    { id: 'mega-ramp', x: 10, z: -22, width: 10, length: 18, height: 4.5, baseY: 0, yaw: 0, surface: 'ramp' },
    // Twin tabletop overpass deck in Stunt Plaza
    { id: 'table-up', x: 54, z: 32, width: 9, length: 14, height: 3.1, baseY: 0, yaw: 0, surface: 'ramp' },
    { id: 'table-deck', x: 54, z: 12, width: 9, length: 26, height: 3.1, baseY: 0, yaw: 0, surface: 'ramp', flatDeck: true },
    { id: 'table-down', x: 54, z: -8, width: 9, length: 14, height: 3.1, baseY: 0, yaw: Math.PI, surface: 'ramp' },
    // West dirt rally jump ramps
    { id: 'dirt-kicker-a', x: -96, z: 22, width: 9, length: 12, height: 2.8, baseY: 0.15, yaw: 0, surface: 'ramp' },
    { id: 'dirt-kicker-b', x: -116, z: -28, width: 9, length: 12, height: 2.6, baseY: 0.15, yaw: Math.PI * 0.5, surface: 'ramp' },
    // Long South Coastal speed jump
    { id: 'south-kicker', x: -24, z: 198, width: 9, length: 13, height: 2.7, baseY: 0.04, yaw: Math.PI * 0.5, surface: 'ramp' },
  ];

  // Suspension test lane speed bumps inside the Stunt Plaza
  const bumps: BumpDef[] = [
    { x: 28, z: -18, width: 7.5, length: 2.2, height: 0.36, baseY: 0, yaw: 0 },
    { x: 28, z: -9, width: 7.5, length: 2.2, height: 0.38, baseY: 0, yaw: 0 },
    { x: 28, z: 0, width: 7.5, length: 2.4, height: 0.44, baseY: 0, yaw: 0 },
    { x: 28, z: 9, width: 7.5, length: 2.2, height: 0.36, baseY: 0, yaw: 0 },
    { x: 28, z: 18, width: 7.5, length: 2.4, height: 0.42, baseY: 0, yaw: 0 },
    { x: 28, z: 27, width: 7.5, length: 2.2, height: 0.34, baseY: 0, yaw: 0 },
    { x: 28, z: 36, width: 7.5, length: 2.4, height: 0.36, baseY: 0, yaw: 0 },
  ];

  const colliders: StaticCollider[] = [];

  // Build 14 evenly spaced checkpoints around the Grand Circuit loop
  const circuitCheckpoints: CheckpointDef[] = [];
  for (let i = 0; i < 14; i++) {
    const idx = Math.floor(((i + 0.5) / 14) * ROAD_SAMPLE_COUNT) % ROAD_SAMPLE_COUNT;
    const s = roadSamples[idx];
    circuitCheckpoints.push({
      x: s.x,
      z: s.z,
      y: s.y,
      radius: 17.5,
      yaw: Math.atan2(s.tx, s.tz),
    });
  }

  // Build 7-checkpoint point-to-point Valley Sprint across the island
  const sprintCoords: [number, number, number][] = [
    [154, -20, 0],
    [104, 10, Math.PI * 0.5],
    [40, 10, Math.PI * 0.5],
    [-26, 10, Math.PI * 0.5],
    [-96, 18, 0.2],
    [-108, -38, -0.4],
    [-176, 18, Math.PI * 0.5],
  ];
  const sprintCheckpoints: CheckpointDef[] = sprintCoords.map(([x, z, yaw]) => ({
    x,
    z,
    y: sampleBaseTerrain(x, z).height,
    radius: 18,
    yaw,
  }));

  const miniMapPads: MiniMapRoadRect[] = [
    { x: PLAZA_CENTER_X, z: PLAZA_CENTER_Z, w: PLAZA_RADIUS_X * 1.75, h: PLAZA_RADIUS_Z * 1.75, kind: 'asphalt' },
    { x: DIRT_CENTER_X, z: DIRT_CENTER_Z, w: DIRT_RADIUS_X * 1.7, h: DIRT_RADIUS_Z * 1.7, kind: 'dirt' },
    { x: -13, z: 10, w: 334, h: 24, kind: 'asphalt' },
    ...ramps.map((r) => ({
      x: r.x,
      z: r.z,
      w: Math.abs(Math.sin(r.yaw)) > 0.5 ? r.length : r.width,
      h: Math.abs(Math.sin(r.yaw)) > 0.5 ? r.width : r.length,
      kind: 'ramp' as const,
    })),
  ];

  const sampleRamp = (x: number, z: number, refY: number) => {
    let bestH = -Infinity;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(-r.yaw);
      const s = Math.sin(-r.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) > r.width * 0.5 || Math.abs(lz) > r.length * 0.5) continue;

      let h = r.baseY;
      let lnx = 0;
      let lny = 1;
      let lnz = 0;
      if (r.flatDeck) {
        h = r.baseY + r.height;
      } else {
        const t = (r.length * 0.5 - lz) / r.length;
        h = r.baseY + Math.max(0, t * r.height);
        const slope = r.height / r.length;
        const inv = 1 / Math.hypot(slope, 1);
        lny = inv;
        lnz = slope * inv;
      }

      if (r.flatDeck && refY < h - 1.2) continue;
      if (!r.flatDeck && refY < h - 2.0 && h > r.baseY + 2.0) continue;

      if (h > bestH) {
        bestH = h;
        const wc = Math.cos(r.yaw);
        const ws = Math.sin(r.yaw);
        bestNx = lnx * wc - lnz * ws;
        bestNz = lnx * ws + lnz * wc;
        bestNy = lny;
      }
    }

    return bestH > -Infinity ? { height: bestH, normalX: bestNx, normalY: bestNy, normalZ: bestNz } : null;
  };

  const sampleGround = (x: number, z: number, refY = 20): GroundSample => {
    const base = sampleBaseTerrain(x, z);
    let h = base.height;
    let surface = base.surface;

    // Finite-difference terrain normal (smooth hills tilt the car naturally!)
    const eps = 1.2;
    const hL = sampleBaseTerrain(x - eps, z).height;
    const hR = sampleBaseTerrain(x + eps, z).height;
    const hD = sampleBaseTerrain(x, z - eps).height;
    const hU = sampleBaseTerrain(x, z + eps).height;
    let nx = hL - hR;
    let ny = 2 * eps;
    let nz = hD - hU;
    const invN = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= invN;
    ny *= invN;
    nz *= invN;

    // Speed bumps
    for (let i = 0; i < bumps.length; i++) {
      const b = bumps[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx) <= b.width * 0.5 && Math.abs(dz) <= b.length * 0.5) {
        const u = dz / (b.length * 0.5);
        const bh = b.baseY + Math.max(0, Math.cos(u * Math.PI * 0.5)) * b.height;
        if (bh > h) {
          h = bh;
          const dhdZ = -Math.sin(u * Math.PI * 0.5) * (Math.PI * 0.5 / (b.length * 0.5)) * b.height;
          const inv = 1 / Math.hypot(dhdZ, 1);
          nx = 0;
          ny = inv;
          nz = -dhdZ * inv;
          surface = 'asphalt';
        }
      }
    }

    // Ramps & flat elevated deck
    const rHit = sampleRamp(x, z, refY);
    if (rHit && rHit.height >= h - 0.06) {
      h = rHit.height;
      nx = rHit.normalX;
      ny = rHit.normalY;
      nz = rHit.normalZ;
      surface = 'ramp';
    }

    return { height: h, normalX: nx, normalY: ny, normalZ: nz, surface };
  };

  // Sky dome with detailed clouds & distant layered mountain range
  const skyDome = createSkyDome();
  track(skyDome.geometry);
  track(skyDome.material as THREE.Material);
  group.add(skyDome);

  const mountainRing = createMountainRing(track);
  group.add(mountainRing);

  // Endless coastal ocean
  const waterGeom = track(new THREE.PlaneGeometry(2400, 2400));
  waterGeom.rotateX(-Math.PI / 2);
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x206d96,
      roughness: 0.24,
      metalness: 0.16,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.position.y = -3.4;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Chunked vertex-colored big terrain heightfield (6x6 = 36 spatial chunks for distance streaming!)
  const terrainSize = 680;
  const chunkGrid = 6;
  const chunkWorldSize = terrainSize / chunkGrid;
  const chunkSegs = 22;
  const tmpColor = new THREE.Color();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  for (let gz = 0; gz < chunkGrid; gz++) {
    for (let gx = 0; gx < chunkGrid; gx++) {
      const cx = -terrainSize * 0.5 + (gx + 0.5) * chunkWorldSize;
      const cz = -terrainSize * 0.5 + (gz + 0.5) * chunkWorldSize;
      const cGeom = track(new THREE.PlaneGeometry(chunkWorldSize + 0.4, chunkWorldSize + 0.4, chunkSegs, chunkSegs));
      cGeom.rotateX(-Math.PI / 2);
      const posAttr = cGeom.attributes.position;
      const colors = new Float32Array(posAttr.count * 3);

      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + cx;
        const wz = posAttr.getZ(i) + cz;
        const sample = sampleBaseTerrain(wx, wz);
        posAttr.setY(i, sample.height);

        const subtleNoise = 0.95 + Math.sin(wx * 0.09) * Math.cos(wz * 0.09) * 0.05;
        if (sample.surface === 'sand' || sample.height < -0.2) {
          tmpColor.setHex(0xd6be86).multiplyScalar(subtleNoise);
        } else if (sample.surface === 'dirt') {
          tmpColor.setHex(0x88613c).multiplyScalar(subtleNoise);
        } else if (sample.height > 7.5) {
          tmpColor.setHex(0x646e7a).multiplyScalar(subtleNoise);
        } else if (sample.height > 4.2) {
          tmpColor.setHex(0x3f6b34).multiplyScalar(subtleNoise);
        } else {
          tmpColor.setHex(0x528240).multiplyScalar(subtleNoise);
        }
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      cGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      cGeom.computeVertexNormals();
      cGeom.computeBoundingSphere();

      const cMesh = new THREE.Mesh(cGeom, terrainMat);
      cMesh.position.set(cx, 0, cz);
      cMesh.receiveShadow = true;
      cMesh.frustumCulled = true;
      registerStreamable(cMesh, cx, cz, chunkWorldSize * 0.72);
    }
  }

  // Damp, mirror-like reflective clearcoat asphalt material (reflects sky, sun & red brake lights!)
  textures.asphalt.repeat.set(1, 1);
  textures.asphaltRoughness.repeat.set(1, 1);
  textures.asphaltBump.repeat.set(1, 1);

  const asphaltRoadMat = track(
    new THREE.MeshPhysicalMaterial({
      map: textures.asphalt,
      roughnessMap: textures.asphaltRoughness,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.015,
      roughness: 0.72,
      metalness: 0.06,
      clearcoat: 0.12,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  // Separate tiled wet asphalt material for flat plaza & connector pads
  const plazaColorTex = track(textures.asphalt.clone());
  plazaColorTex.needsUpdate = true;
  plazaColorTex.repeat.set(6, 6);
  const plazaRoughTex = track(textures.asphaltRoughness.clone());
  plazaRoughTex.needsUpdate = true;
  plazaRoughTex.repeat.set(6, 6);
  const asphaltPadMat = track(
    new THREE.MeshPhysicalMaterial({
      map: plazaColorTex,
      roughnessMap: plazaRoughTex,
      roughness: 0.7,
      metalness: 0.07,
      clearcoat: 0.13,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  const dirtMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.dirt,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const lineWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const curbRedMat = track(new THREE.MeshStandardMaterial({ color: 0xc93a2b, roughness: 0.56 }));
  const curbWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.56 }));
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x687280, roughness: 0.78 }));
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      roughness: 0.4,
    }),
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x202836,
      roughness: 0.38,
      metalness: 0.72,
    }),
  );

  const buildRoadRibbon = () => {
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let accLen = 0;

    for (let i = 0; i <= ROAD_SAMPLE_COUNT; i++) {
      const s = roadSamples[i % ROAD_SAMPLE_COUNT];
      if (i > 0) {
        const prev = roadSamples[(i - 1) % ROAD_SAMPLE_COUNT];
        accLen += Math.hypot(s.x - prev.x, s.z - prev.z);
      }
      const lx = s.x - s.nx * ROAD_HALF_WIDTH;
      const lz = s.z - s.nz * ROAD_HALF_WIDTH;
      const rx = s.x + s.nx * ROAD_HALF_WIDTH;
      const rz = s.z + s.nz * ROAD_HALF_WIDTH;
      const ry = s.y + 0.08;
      verts.push(lx, ry, lz, rx, ry, rz);
      uvs.push(0, accLen * 0.06, 1, accLen * 0.06);
      if (i < ROAD_SAMPLE_COUNT) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const rGeom = track(new THREE.BufferGeometry());
    rGeom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeom.setIndex(indices);
    rGeom.computeVertexNormals();
    const roadMesh = new THREE.Mesh(rGeom, asphaltRoadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // Group center dashes & curbs into spatial buckets along the track for smooth culling
    const bucketMap = new Map<string, THREE.Group>();
    const getBucket = (x: number, z: number) => {
      const bx = Math.round(x / 100);
      const bz = Math.round(z / 100);
      const key = `${bx}_${bz}`;
      let g = bucketMap.get(key);
      if (!g) {
        g = new THREE.Group();
        bucketMap.set(key, g);
        registerStreamable(g, bx * 100, bz * 100, 68);
      }
      return g;
    };

    const dashG = track(new THREE.BoxGeometry(0.42, 0.04, 4.6));
    const curbG = track(new THREE.BoxGeometry(0.95, 0.16, 4.8));
    for (let i = 0; i < ROAD_SAMPLE_COUNT; i += 2) {
      const s = roadSamples[i];
      const yaw = Math.atan2(s.tx, s.tz);
      const bg = getBucket(s.x, s.z);
      if (i % 4 === 0) {
        const d = new THREE.Mesh(dashG, lineWhiteMat);
        d.position.set(s.x, s.y + 0.1, s.z);
        d.rotation.y = yaw;
        bg.add(d);
      }
      const mat = i % 4 === 0 ? curbRedMat : curbWhiteMat;
      const cL = new THREE.Mesh(curbG, mat);
      cL.position.set(s.x - s.nx * (ROAD_HALF_WIDTH + 0.45), s.y + 0.08, s.z - s.nz * (ROAD_HALF_WIDTH + 0.45));
      cL.rotation.y = yaw;
      cL.receiveShadow = true;
      bg.add(cL);

      const cR = new THREE.Mesh(curbG, mat);
      cR.position.set(s.x + s.nx * (ROAD_HALF_WIDTH + 0.45), s.y + 0.08, s.z + s.nz * (ROAD_HALF_WIDTH + 0.45));
      cR.rotation.y = yaw;
      cR.receiveShadow = true;
      bg.add(cR);
    }
  };
  buildRoadRibbon();

  // Flat Stunt Plaza mirror-wet asphalt apron + West Dirt Rally pad + wide cross-island connector road
  const addFlatPad = (x: number, z: number, w: number, l: number, mat: THREE.Material, y: number) => {
    const g = track(new THREE.PlaneGeometry(w, l));
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    registerStreamable(mesh, x, z, Math.max(w, l) * 0.65);
  };
  addFlatPad(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS_X * 1.8, PLAZA_RADIUS_Z * 1.8, asphaltPadMat, 0.04);
  addFlatPad(DIRT_CENTER_X, DIRT_CENTER_Z, DIRT_RADIUS_X * 1.75, DIRT_RADIUS_Z * 1.75, dirtMat, 0.19);
  addFlatPad(-12, 10, 340, 24.5, asphaltPadMat, 0.09);

  // Start / Finish checkerboard & Grand Gantry arch spanning the full 27m road on East Grand Straight (154, 52)
  const startLines = new THREE.Group();
  const sqGeom = track(new THREE.PlaneGeometry(1.8, 1.8));
  sqGeom.rotateX(-Math.PI / 2);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 15; col++) {
      if ((row + col) % 2 === 0) {
        const sq = new THREE.Mesh(sqGeom, lineWhiteMat);
        sq.position.set(154 - 13.5 + 0.9 + col * 1.8, 0.11, 52 + (row - 0.5) * 1.8);
        startLines.add(sq);
      }
    }
  }
  registerStreamable(startLines, 154, 52, 20);
  const buildGantry = () => {
    const gantry = new THREE.Group();
    gantry.position.set(154, 0, 52);
    const pillarG = track(new THREE.BoxGeometry(1.6, 8.8, 1.6));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(pillarG, darkMetalMat);
      p.position.set(s * 15.2, 4.4, 0);
      p.castShadow = true;
      p.receiveShadow = true;
      gantry.add(p);
      colliders.push({
        type: 'box',
        x: 154 + s * 15.2,
        z: 52,
        halfX: 0.85,
        halfZ: 0.85,
        radius: 1.1,
        minY: 0,
        maxY: 8.8,
        yaw: 0,
        restitution: 0.35,
      });
    }
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(32.4, 1.7, 1.8)), amberMat);
    bar.position.set(0, 8.3, 0);
    bar.castShadow = true;
    gantry.add(bar);
    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.65, 1.92)), darkMetalMat);
    stripe.position.set(0, 8.3, 0);
    gantry.add(stripe);
    registerStreamable(gantry, 154, 52, 22);
  };
  buildGantry();

  // Build visible ramp & overpass deck meshes
  const rampMat = track(new THREE.MeshStandardMaterial({ map: textures.ramp, roughness: 0.78, metalness: 0.08 }));
  for (const r of ramps) {
    const rg = new THREE.Group();
    rg.position.set(r.x, r.baseY, r.z);
    rg.rotation.y = r.yaw;

    if (r.flatDeck) {
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(r.width, 0.48, r.length)), rampMat);
      deck.position.y = r.height - 0.24;
      deck.castShadow = true;
      deck.receiveShadow = true;
      rg.add(deck);
      const legGeom = track(new THREE.BoxGeometry(1.0, r.height - 0.48, 1.0));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(legGeom, concreteMat);
          leg.position.set(sx * (r.width * 0.5 - 0.7), (r.height - 0.48) * 0.5, sz * (r.length * 0.5 - 0.75));
          leg.castShadow = true;
          leg.receiveShadow = true;
          rg.add(leg);
        }
      }
    } else {
      const shape = new THREE.Shape();
      shape.moveTo(-r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, r.height);
      shape.closePath();

      const extrude = track(new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false }));
      extrude.translate(0, 0, -r.width * 0.5);
      extrude.rotateY(Math.PI / 2);
      const pos = extrude.attributes.position;
      const uv = extrude.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + r.width * 0.5) / r.width, (pos.getZ(i) + r.length * 0.5) / r.length);
      }
      const wedge = new THREE.Mesh(extrude, rampMat);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      rg.add(wedge);
    }
    registerStreamable(rg, r.x, r.z, Math.max(r.width, r.length) * 0.7);
  }

  // Suspension washboard bumps
  const bumpMat = track(new THREE.MeshStandardMaterial({ color: 0xe59a1a, roughness: 0.75, metalness: 0.08 }));
  for (const b of bumps) {
    const geom = track(new THREE.CylinderGeometry(b.length * 0.5, b.length * 0.5, b.width, 10, 1, false, 0, Math.PI));
    geom.rotateZ(Math.PI / 2);
    geom.scale(1, b.height / (b.length * 0.5), 1);
    const mesh = new THREE.Mesh(geom, bumpMat);
    mesh.position.set(b.x, b.baseY + 0.04, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Detailed Pit garage complex beside start straight (overhang, columns, illuminated bays, roof units)
  const buildPitGarage = () => {
    const gx = 186;
    const gz = 54;
    const baseY = sampleBaseTerrain(gx, gz).height;
    const garage = new THREE.Group();
    garage.position.set(gx, baseY, gz);
    const wallMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62, metalness: 0.08 }));
    const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.35 }));
    const bayLightMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: 0xffe4a8,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      }),
    );

    const main = new THREE.Mesh(track(new THREE.BoxGeometry(12, 5.8, 30)), wallMat);
    main.position.y = 2.9;
    main.castShadow = true;
    main.receiveShadow = true;
    garage.add(main);

    // Cantilevered overhang canopy + support columns
    const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.35, 31.2)), roofMat);
    canopy.position.set(-7.6, 4.9, 0);
    canopy.castShadow = true;
    garage.add(canopy);
    const colGeom = track(new THREE.CylinderGeometry(0.18, 0.2, 4.9, 10));
    for (const cz of [-13.5, -4.5, 4.5, 13.5]) {
      const col = new THREE.Mesh(colGeom, darkMetalMat);
      col.position.set(-9.2, 2.45, cz);
      col.castShadow = true;
      garage.add(col);
    }

    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(12.6, 0.82, 30.6)), amberMat);
    trim.position.y = 5.9;
    garage.add(trim);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(13.2, 0.48, 31.2)), roofMat);
    roof.position.y = 6.42;
    garage.add(roof);

    // Rooftop HVAC units
    const hvacG = track(new THREE.BoxGeometry(2.8, 0.9, 2.2));
    for (const hz of [-7, 2, 10]) {
      const hvac = new THREE.Mesh(hvacG, concreteMat);
      hvac.position.set(1.2, 7.1, hz);
      garage.add(hvac);
    }

    // Garage bays with glowing interior strip lights
    const bayGeom = track(new THREE.BoxGeometry(0.25, 3.8, 6.4));
    const stripG = track(new THREE.BoxGeometry(0.28, 0.14, 5.2));
    for (const bz of [-9, 0, 9]) {
      const bay = new THREE.Mesh(bayGeom, darkMetalMat);
      bay.position.set(-6.05, 1.9, bz);
      garage.add(bay);
      const strip = new THREE.Mesh(stripG, bayLightMat);
      strip.position.set(-6.12, 4.1, bz);
      garage.add(strip);
    }

    registerStreamable(garage, gx, gz, 26);
    colliders.push({
      type: 'box',
      x: gx,
      z: gz,
      halfX: 6.2,
      halfZ: 15.2,
      radius: 15,
      minY: -2,
      maxY: baseY + 7,
      yaw: 0,
      restitution: 0.3,
    });
  };
  buildPitGarage();

  // Detailed Tapered Cylindrical Coastal Lighthouse on NE rocky headland
  const buildLighthouse = () => {
    const lx = 196;
    const lz = -196;
    const baseY = sampleBaseTerrain(lx, lz).height;
    const lh = new THREE.Group();
    lh.position.set(lx, baseY - 0.5, lz);
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.62 }));
    const redMat = track(new THREE.MeshStandardMaterial({ color: 0xc93a2b, roughness: 0.58 }));

    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(5.2, 6.0, 3.2, 20)), concreteMat);
    base.position.y = 1.6;
    lh.add(base);

    for (let i = 0; i < 6; i++) {
      const rBot = 3.8 - i * 0.28;
      const rTop = rBot - 0.28;
      const seg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(rTop, rBot, 3.8, 20)),
        i % 2 === 0 ? whiteMat : redMat,
      );
      seg.position.y = 5.1 + i * 3.8;
      seg.castShadow = true;
      lh.add(seg);
    }
    // Gallery deck + railing
    const gallery = new THREE.Mesh(track(new THREE.CylinderGeometry(2.85, 2.55, 0.5, 20)), darkMetalMat);
    gallery.position.y = 26.2;
    lh.add(gallery);
    const rail = new THREE.Mesh(track(new THREE.TorusGeometry(2.75, 0.08, 8, 22)), darkMetalMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 27.1;
    lh.add(rail);
    const lantern = new THREE.Mesh(
      track(new THREE.CylinderGeometry(1.7, 1.7, 2.8, 16)),
      track(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.9, roughness: 0.15 })),
    );
    lantern.position.y = 27.8;
    lh.add(lantern);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(2.2, 2.2, 16)), darkMetalMat);
    cap.position.y = 30.3;
    lh.add(cap);
    registerStreamable(lh, lx, lz, 20);

    colliders.push({
      type: 'circle',
      x: lx,
      z: lz,
      halfX: 4.8,
      halfZ: 4.8,
      radius: 5.0,
      minY: 0,
      maxY: baseY + 32,
      yaw: 0,
      restitution: 0.35,
    });
  };
  buildLighthouse();

  // Chunked detailed multi-lobe low-poly trees (tapered trunks + faceted organic crowns!)
  const buildTrees = () => {
    const rng = makeRng(2026);
    const placements: { x: number; y: number; z: number; scale: number; tint: number; autumn: boolean }[] = [];

    for (let i = 0; i < 420; i++) {
      const angle = rng() * Math.PI * 2;
      const rad = 36 + Math.sqrt(rng()) * 215;
      const x = Math.cos(angle) * rad * 1.02;
      const z = Math.sin(angle) * rad * 1.04;

      if (nearestRoadInfo(x, z).dist < 21.0) continue;
      if (Math.hypot((x - PLAZA_CENTER_X) / (PLAZA_RADIUS_X + 10), (z - PLAZA_CENTER_Z) / (PLAZA_RADIUS_Z + 10)) < 1.08) continue;
      if (Math.hypot((x - DIRT_CENTER_X) / (DIRT_RADIUS_X + 10), (z - DIRT_CENTER_Z) / (DIRT_RADIUS_Z + 10)) < 1.08) continue;
      if (Math.abs(z - 10) < 20 && x > -186 && x < 166) continue;
      if (Math.hypot(x - 186, z - 54) < 30) continue;
      if (Math.hypot(x - 196, z + 196) < 20) continue;

      const ty = sampleBaseTerrain(x, z).height;
      if (ty < -0.15) continue;
      placements.push({
        x,
        y: ty,
        z,
        scale: 0.9 + rng() * 0.65,
        tint: 0.8 + rng() * 0.38,
        autumn: placements.length % 11 === 0,
      });
      if (placements.length >= 240) break;
    }

    // Group trees into spatial cell buckets so distant groves don't render at all
    const buckets = new Map<string, typeof placements>();
    for (const p of placements) {
      const bx = Math.round(p.x / 100);
      const bz = Math.round(p.z / 100);
      const key = `${bx}_${bz}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(p);

      colliders.push({
        type: 'circle',
        x: p.x,
        z: p.z,
        halfX: 0.65 * p.scale,
        halfZ: 0.65 * p.scale,
        radius: 0.72 * p.scale,
        minY: p.y - 1,
        maxY: p.y + 5 * p.scale,
        yaw: 0,
        restitution: 0.3,
      });
    }

    const trunkGeom = track(new THREE.CylinderGeometry(0.32, 0.54, 3.8, 7));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.94 }));
    const f1Geom = track(new THREE.IcosahedronGeometry(2.35, 1));
    const f2Geom = track(new THREE.IcosahedronGeometry(1.75, 1));
    const f3Geom = track(new THREE.IcosahedronGeometry(1.2, 0));
    const foliageMat = track(new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.86 }));

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    buckets.forEach((list, key) => {
      const [bxS, bzS] = key.split('_');
      const cellGroup = new THREE.Group();
      const count = list.length;
      const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, count);
      const f1 = new THREE.InstancedMesh(f1Geom, foliageMat, count);
      const f2 = new THREE.InstancedMesh(f2Geom, foliageMat, count);
      const f3 = new THREE.InstancedMesh(f3Geom, foliageMat, count);
      trunks.castShadow = true;
      f1.castShadow = true;
      f1.receiveShadow = true;

      list.forEach((p, idx) => {
        const s = p.scale;
        dummy.position.set(p.x, p.y + 1.85 * s, p.z);
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, (idx * 1.4) % Math.PI, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, p.y + 4.3 * s, p.z);
        dummy.scale.set(s * 1.08, s * 0.88, s * 1.02);
        dummy.updateMatrix();
        f1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x + 0.5 * s, p.y + 5.7 * s, p.z - 0.3 * s);
        dummy.scale.set(s, s * 0.92, s);
        dummy.updateMatrix();
        f2.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x - 0.35 * s, p.y + 6.9 * s, p.z + 0.25 * s);
        dummy.scale.set(s, s * 0.95, s);
        dummy.updateMatrix();
        f3.setMatrixAt(idx, dummy.matrix);

        if (p.autumn) {
          col.setRGB(0.68 * p.tint, 0.42 * p.tint, 0.16 * p.tint);
        } else {
          col.setRGB(0.22 * p.tint, 0.46 * p.tint, 0.24 * p.tint);
        }
        f1.setColorAt(idx, col);
        f2.setColorAt(idx, col);
        f3.setColorAt(idx, col);
      });

      [trunks, f1, f2, f3].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        cellGroup.add(m);
      });
      registerStreamable(cellGroup, Number(bxS) * 100, Number(bzS) * 100, 74);
    });
  };
  buildTrees();

  // Chunked sculpted faceted coastal boulders around outer beach rim
  const buildRocks = () => {
    const rng = makeRng(909);
    const buckets = new Map<string, { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rx: number }[]>();
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.06;
      const rad = 242 + rng() * 24;
      const x = Math.cos(a) * rad * 1.03;
      const z = Math.sin(a) * rad * 1.05;
      const rk = {
        x,
        y: sampleBaseTerrain(x, z).height,
        z,
        sx: 3.4 + rng() * 5.2,
        sy: 2.5 + rng() * 4.5,
        sz: 3.4 + rng() * 5.2,
        ry: rng() * Math.PI,
        rx: (rng() - 0.5) * 0.35,
      };
      const bx = Math.round(x / 100);
      const bz = Math.round(z / 100);
      const key = `${bx}_${bz}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(rk);

      colliders.push({
        type: 'circle',
        x: rk.x,
        z: rk.z,
        halfX: rk.sx * 0.65,
        halfZ: rk.sz * 0.65,
        radius: Math.max(rk.sx, rk.sz) * 0.72,
        minY: -5,
        maxY: rk.y + rk.sy,
        yaw: 0,
        restitution: 0.25,
      });
    }

    const rGeom = track(new THREE.DodecahedronGeometry(1, 0));
    const rMat = track(new THREE.MeshStandardMaterial({ color: 0x6f7882, roughness: 0.9 }));
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    buckets.forEach((list, key) => {
      const [bxS, bzS] = key.split('_');
      const mesh = new THREE.InstancedMesh(rGeom, rMat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      list.forEach((rk, i) => {
        dummy.position.set(rk.x, rk.y + rk.sy * 0.2, rk.z);
        dummy.scale.set(rk.sx, rk.sy, rk.sz);
        dummy.rotation.set(rk.rx, rk.ry, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const t = 0.82 + (i % 5) * 0.055;
        col.setRGB(0.45 * t, 0.48 * t, 0.52 * t);
        mesh.setColorAt(i, col);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      registerStreamable(mesh, Number(bxS) * 100, Number(bzS) * 100, 74);
    });
  };
  buildRocks();

  // Checkpoint gate groups (circuit + sprint)
  const cpActiveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.85,
      roughness: 0.22,
    }),
  );
  const cpIdleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x334155,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.24,
      roughness: 0.5,
    }),
  );
  const cpPillarG = track(new THREE.BoxGeometry(0.55, 6.2, 0.55));
  const cpBeamG = track(new THREE.BoxGeometry(17.8, 0.55, 0.55));

  const buildCpMeshes = (list: CheckpointDef[]) =>
    list.map((cp) => {
      const cg = new THREE.Group();
      cg.position.set(cp.x, cp.y, cp.z);
      cg.rotation.y = cp.yaw;
      const left = new THREE.Mesh(cpPillarG, cpIdleMat);
      left.position.set(-8.6, 3.1, 0);
      const right = new THREE.Mesh(cpPillarG, cpIdleMat);
      right.position.set(8.6, 3.1, 0);
      const top = new THREE.Mesh(cpBeamG, cpIdleMat);
      top.position.set(0, 6.1, 0);
      cg.add(left, right, top);
      group.add(cg);
      return cg;
    });

  const circuitCpMeshes = buildCpMeshes(circuitCheckpoints);
  const sprintCpMeshes = buildCpMeshes(sprintCheckpoints);

  // Mission crates (10 spread cleanly across Stunt Plaza, Connector Road, and Dirt Rally Basin) + extra cones
  const crateSize = 1.25;
  const missionCrateCoords: [number, number][] = [
    [154, 16],
    [98, 10],
    [40, 32],
    [14, 18],
    [38, -22],
    [4, 10],
    [-42, 10],
    [-82, 18],
    [-108, -14],
    [-90, -34],
  ];

  const dynamicDefs: DynamicPropDef[] = missionCrateCoords.map(([x, z], idx) => {
    const gy = sampleBaseTerrain(x, z).height;
    return {
      id: `mission-crate-${idx}`,
      kind: 'crate',
      x,
      y: gy + crateSize * 0.5,
      z,
      radius: crateSize * 0.72,
      halfSize: crateSize * 0.5,
      height: crateSize,
      mass: 28,
      color: 0xe59a1a,
      isMissionCrate: true,
    };
  });

  // Extra decorative smashable crate pyramid + slalom cones
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 2 - row; i++) {
      dynamicDefs.push({
        id: `bonus-crate-${row}-${i}`,
        kind: 'crate',
        x: 68 + i * 1.4,
        y: crateSize * 0.5 + row * (crateSize + 0.02),
        z: 10,
        radius: crateSize * 0.65,
        halfSize: crateSize * 0.5,
        height: crateSize,
        mass: 32,
        color: 0xc88c4b,
      });
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = 18 + (i % 2 === 0 ? -1.8 : 1.8);
    const z = -22 + i * 7.5;
    dynamicDefs.push({
      id: `cone-${i}`,
      kind: 'cone',
      x,
      y: 0.44,
      z,
      radius: 0.46,
      halfSize: 0.28,
      height: 0.84,
      mass: 8,
      color: 0xf97316,
    });
  }

  const crateGeom = track(new THREE.BoxGeometry(crateSize, crateSize, crateSize));
  const crateMat = track(new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.82 }));
  const missionCrateMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.crate,
      color: 0xffc857,
      emissive: 0xd97706,
      emissiveIntensity: 0.38,
      roughness: 0.65,
    }),
  );
  const beaconGeom = track(new THREE.CylinderGeometry(0.18, 0.42, 11, 8, 1, true));
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const coneBodyGeom = track(new THREE.ConeGeometry(0.28, 0.78, 8));
  const coneBaseGeom = track(new THREE.BoxGeometry(0.56, 0.1, 0.56));
  const coneMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 }));
  const coneBaseMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }));
  const coneStripeGeom = track(new THREE.CylinderGeometry(0.14, 0.19, 0.16, 8));

  const dynamicItems: WorldDynamicItem[] = dynamicDefs.map((def) => {
    const mg = new THREE.Group();
    let beacon: THREE.Mesh | undefined;
    if (def.kind === 'crate') {
      const mesh = new THREE.Mesh(crateGeom, def.isMissionCrate ? missionCrateMat : crateMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mg.add(mesh);
      if (def.isMissionCrate) {
        beacon = new THREE.Mesh(beaconGeom, beaconMat);
        beacon.position.y = 6.2;
        beacon.visible = false;
        mg.add(beacon);
      }
    } else {
      const base = new THREE.Mesh(coneBaseGeom, coneBaseMat);
      base.position.y = -0.37;
      const body = new THREE.Mesh(coneBodyGeom, coneMat);
      body.position.y = 0.04;
      body.castShadow = true;
      const stripe = new THREE.Mesh(coneStripeGeom, lineWhiteMat);
      stripe.position.y = 0.1;
      mg.add(base, body, stripe);
    }
    mg.position.set(def.x, def.y, def.z);
    group.add(mg);
    return {
      def,
      mesh: mg,
      beacon,
      smashed: false,
      x: def.x,
      y: def.y,
      z: def.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      awake: false,
    };
  });

  const updateMissionVisuals = (missionId: MissionId, activeCpIndex: number, elapsed: number) => {
    const showCircuit = missionId === 'freeroam' || missionId === 'grand_lap';
    const showSprint = missionId === 'ridge_sprint';
    const showCrateBeacons = missionId === 'crate_smash';

    for (let i = 0; i < circuitCpMeshes.length; i++) {
      const cg = circuitCpMeshes[i];
      cg.visible = showCircuit;
      if (!showCircuit) continue;
      const isAct = i === activeCpIndex;
      cg.children.forEach((child) => {
        (child as THREE.Mesh).material = isAct ? cpActiveMat : cpIdleMat;
      });
      cg.position.y = circuitCheckpoints[i].y + (isAct ? Math.sin(elapsed * 3.0) * 0.25 : 0);
    }

    for (let i = 0; i < sprintCpMeshes.length; i++) {
      const cg = sprintCpMeshes[i];
      cg.visible = showSprint;
      if (!showSprint) continue;
      const isAct = i === activeCpIndex;
      cg.children.forEach((child) => {
        (child as THREE.Mesh).material = isAct ? cpActiveMat : cpIdleMat;
      });
      cg.position.y = sprintCheckpoints[i].y + (isAct ? Math.sin(elapsed * 3.0) * 0.25 : 0);
    }

    for (let i = 0; i < dynamicItems.length; i++) {
      const item = dynamicItems[i];
      if (item.beacon) {
        item.beacon.visible = showCrateBeacons && !item.smashed;
        if (item.beacon.visible) {
          item.beacon.rotation.set(-item.rx, -item.ry, -item.rz);
          const s = 0.88 + Math.sin(elapsed * 4 + i) * 0.14;
          item.beacon.scale.set(s, 1, s);
        }
      }
    }
  };

  const resetDynamicProps = () => {
    for (const item of dynamicItems) {
      item.smashed = false;
      item.x = item.def.x;
      item.y = item.def.y;
      item.z = item.def.z;
      item.vx = 0;
      item.vy = 0;
      item.vz = 0;
      item.rx = 0;
      item.ry = 0;
      item.rz = 0;
      item.vrx = 0;
      item.vry = 0;
      item.vrz = 0;
      item.awake = false;
      item.mesh.position.set(item.x, item.y, item.z);
      item.mesh.rotation.set(0, 0, 0);
    }
  };

  const getNearestMissionCrate = (x: number, z: number): { x: number; z: number } | null => {
    let bestD = Infinity;
    let best: { x: number; z: number } | null = null;
    for (const item of dynamicItems) {
      if (!item.def.isMissionCrate || item.smashed) continue;
      const d = Math.hypot(item.x - x, item.z - z);
      if (d < bestD) {
        bestD = d;
        best = { x: item.x, z: item.z };
      }
    }
    return best;
  };

  const getNearestRamp = (x: number, z: number): { x: number; z: number } => {
    let bestD = Infinity;
    let best = { x: ramps[0].x, z: ramps[0].z };
    for (const r of ramps) {
      if (r.flatDeck) continue;
      const d = Math.hypot(r.x - x, r.z - z);
      if (d < bestD) {
        bestD = d;
        best = { x: r.x, z: r.z };
      }
    }
    return best;
  };

  const updateStreaming = (focusX: number, focusZ: number, renderRadius: number) => {
    for (let i = 0; i < streamingCells.length; i++) {
      const cell = streamingCells[i];
      const dist = Math.hypot(cell.x - focusX, cell.z - focusZ) - cell.radius;
      if (cell.visible && dist > renderRadius + 24) {
        cell.visible = false;
        cell.obj.visible = false;
      } else if (!cell.visible && dist < renderRadius) {
        cell.visible = true;
        cell.obj.visible = true;
      }
    }
    // Also cull far-away dynamic props cleanly when out of sight
    for (let i = 0; i < dynamicItems.length; i++) {
      const item = dynamicItems[i];
      const d = Math.hypot(item.x - focusX, item.z - focusZ);
      const showBeacon = Boolean(item.beacon && item.beacon.visible);
      item.mesh.visible = showBeacon || d < renderRadius + 30;
    }
  };

  const setReflectionQuality = (quality: ReflectionQuality) => {
    if (quality === 'off') {
      asphaltRoadMat.metalness = 0.0;
      asphaltRoadMat.roughness = 0.96;
      asphaltRoadMat.clearcoat = 0;
      asphaltRoadMat.clearcoatRoughness = 1.0;
      asphaltRoadMat.envMapIntensity = 0.0;
      asphaltPadMat.metalness = 0.0;
      asphaltPadMat.roughness = 0.96;
      asphaltPadMat.clearcoat = 0;
      asphaltPadMat.clearcoatRoughness = 1.0;
      asphaltPadMat.envMapIntensity = 0.0;
    } else if (quality === 'medium') {
      asphaltRoadMat.metalness = 0.03;
      asphaltRoadMat.roughness = 0.85;
      asphaltRoadMat.clearcoat = 0.06;
      asphaltRoadMat.clearcoatRoughness = 0.42;
      asphaltRoadMat.envMapIntensity = 0.12;
      asphaltPadMat.metalness = 0.04;
      asphaltPadMat.roughness = 0.84;
      asphaltPadMat.clearcoat = 0.07;
      asphaltPadMat.clearcoatRoughness = 0.4;
      asphaltPadMat.envMapIntensity = 0.14;
    } else {
      asphaltRoadMat.metalness = 0.07;
      asphaltRoadMat.roughness = 0.68;
      asphaltRoadMat.clearcoat = 0.12;
      asphaltRoadMat.clearcoatRoughness = 0.32;
      asphaltRoadMat.envMapIntensity = 0.22;
      asphaltPadMat.metalness = 0.08;
      asphaltPadMat.roughness = 0.66;
      asphaltPadMat.clearcoat = 0.14;
      asphaltPadMat.clearcoatRoughness = 0.3;
      asphaltPadMat.envMapIntensity = 0.24;
    }
    asphaltRoadMat.needsUpdate = true;
    asphaltPadMat.needsUpdate = true;
  };

  return {
    group,
    ramps,
    bumps,
    colliders,
    circuitCheckpoints,
    sprintCheckpoints,
    roadPolyline,
    miniMapPads,
    dynamicItems,
    waterMesh,
    skyDome,
    mountainRing,
    sampleGround,
    updateMissionVisuals,
    updateStreaming,
    setReflectionQuality,
    resetDynamicProps,
    getNearestMissionCrate,
    getNearestRamp,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
