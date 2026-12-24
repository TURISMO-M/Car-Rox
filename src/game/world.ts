import * as THREE from 'three';
import type {
  BumpDef,
  CheckpointDef,
  DynamicPropDef,
  GroundSample,
  RampDef,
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

export interface BuiltWorld {
  group: THREE.Group;
  ramps: RampDef[];
  bumps: BumpDef[];
  colliders: StaticCollider[];
  checkpoints: CheckpointDef[];
  checkpointMeshes: THREE.Group[];
  dynamicItems: WorldDynamicItem[];
  miniMapRoads: MiniMapRoadRect[];
  waterMesh: THREE.Mesh;
  skyDome: THREE.Mesh;
  sampleGround: (x: number, z: number, refY?: number) => GroundSample;
  updateCheckpoints: (activeIndex: number, elapsed: number) => void;
  resetDynamicProps: () => void;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Loop road center geometry: rounded rectangle
const LOOP_HALF_X = 62;
const LOOP_HALF_Z = 76;
const LOOP_CORNER_R = 26;
const LOOP_ROAD_HALF_W = 7.5;

function distToRoundedRectStroke(x: number, z: number, hx: number, hz: number, r: number): number {
  const qx = Math.abs(x) - (hx - r);
  const qz = Math.abs(z) - (hz - r);
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  const outside = Math.hypot(ox, oz);
  const inside = Math.min(Math.max(qx, qz), 0);
  const sdf = outside + inside - r;
  return Math.abs(sdf);
}

function createSkyDome(): THREE.Mesh {
  const geom = new THREE.SphereGeometry(520, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2b6cb0') },
      horizonColor: { value: new THREE.Color('#d9e8f5') },
      bottomColor: { value: new THREE.Color('#8eaac2') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.58))
          : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.6));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geom, mat);
}

export function buildCarRoxWorld(textures: ProceduralTextures): BuiltWorld {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const ramps: RampDef[] = [
    // Low stunt ramp north of central plaza
    { id: 'north-kicker', x: -4, z: -42, width: 8.5, length: 12, height: 2.35, yaw: 0, surface: 'ramp' },
    // Twin tabletop jump on central-east lane
    { id: 'table-up', x: 32, z: 16, width: 7.5, length: 11, height: 2.5, yaw: 0, surface: 'ramp' },
    { id: 'table-deck', x: 32, z: 0, width: 7.5, length: 21, height: 2.5, yaw: 0, surface: 'ramp', flatDeck: true, startHeight: 2.5 },
    { id: 'table-down', x: 32, z: -16, width: 7.5, length: 11, height: 2.5, yaw: Math.PI, surface: 'ramp' },
    // West dirt kicker ramp
    { id: 'dirt-jump', x: -24, z: 22, width: 8, length: 10, height: 2.1, yaw: Math.PI * 0.15, surface: 'ramp' },
    // Mega ramp on inner south-east
    { id: 'mega-ramp', x: 12, z: 46, width: 9, length: 16, height: 4.1, yaw: Math.PI * 0.5, surface: 'ramp' },
  ];

  // Suspension test lane speed bumps on x = 14, z = -30 .. 20
  const bumps: BumpDef[] = [
    { x: 14, z: -24, width: 6.4, length: 2.2, height: 0.34, yaw: 0 },
    { x: 14, z: -15, width: 6.4, length: 2.2, height: 0.34, yaw: 0 },
    { x: 14, z: -6, width: 6.4, length: 2.4, height: 0.42, yaw: 0 },
    { x: 14, z: 3, width: 6.4, length: 2.2, height: 0.34, yaw: 0 },
    { x: 14, z: 12, width: 6.4, length: 2.4, height: 0.4, yaw: 0 },
    { x: 14, z: 21, width: 6.4, length: 2.2, height: 0.32, yaw: 0 },
  ];

  const colliders: StaticCollider[] = [];
  const checkpoints: CheckpointDef[] = [
    { x: 62, z: -18, radius: 11, yaw: 0 },
    { x: 52, z: -68, radius: 11, yaw: Math.PI * 0.32 },
    { x: 0, z: -76, radius: 11, yaw: Math.PI * 0.5 },
    { x: -52, z: -66, radius: 11, yaw: Math.PI * 0.72 },
    { x: -62, z: 0, radius: 11, yaw: 0 },
    { x: -52, z: 66, radius: 11, yaw: Math.PI * 0.28 },
    { x: 0, z: 76, radius: 11, yaw: Math.PI * 0.5 },
    { x: 52, z: 66, radius: 11, yaw: Math.PI * 0.72 },
  ];

  const miniMapRoads: MiniMapRoadRect[] = [
    { x: 0, z: -4, w: 68, h: 66, kind: 'asphalt' },
    { x: -24, z: 22, w: 28, h: 38, kind: 'dirt' },
    { x: -24, z: -20, w: 26, h: 34, kind: 'dirt' },
    { x: 62, z: 0, w: 15, h: 124, kind: 'asphalt' },
    { x: -62, z: 0, w: 15, h: 124, kind: 'asphalt' },
    { x: 0, z: -76, w: 98, h: 15, kind: 'asphalt' },
    { x: 0, z: 76, w: 98, h: 15, kind: 'asphalt' },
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
    let bestSurface: GroundSample['surface'] = 'ramp';

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(-r.yaw);
      const s = Math.sin(-r.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;

      if (Math.abs(lx) > r.width * 0.5 || Math.abs(lz) > r.length * 0.5) continue;

      let h = 0;
      let lnx = 0;
      let lny = 1;
      let lnz = 0;

      if (r.flatDeck) {
        h = r.height;
      } else {
        // Local -Z is UP slope direction
        const t = (r.length * 0.5 - lz) / r.length; // 0 at back (+length/2), 1 at peak (-length/2)
        h = Math.max(0, t * r.height);
        const slope = r.height / r.length;
        const inv = 1 / Math.hypot(slope, 1);
        lny = inv;
        lnz = slope * inv;
      }

      // Allow driving UNDER tall flat decks if vehicle is significantly below deck
      if (r.flatDeck && refY < h - 1.15) continue;
      if (refY < h - 1.8 && !r.flatDeck && h > 1.8) continue;

      if (h > bestH) {
        bestH = h;
        const wc = Math.cos(r.yaw);
        const ws = Math.sin(r.yaw);
        bestNx = lnx * wc - lnz * ws;
        bestNz = lnx * ws + lnz * wc;
        bestNy = lny;
        bestSurface = r.surface;
      }
    }

    return bestH > -Infinity ? { height: bestH, normalX: bestNx, normalY: bestNy, normalZ: bestNz, surface: bestSurface } : null;
  };

  const sampleGround = (x: number, z: number, refY = 10): GroundSample => {
    // Check base terrain height (flat island core, sandy beach dropoff)
    const radial = Math.hypot(x * 0.92, z * 0.85);
    let baseH = 0;
    let baseSurface: GroundSample['surface'] = 'grass';

    if (radial > 116) {
      const t = Math.min(1, (radial - 116) / 38);
      baseH = -t * t * 3.8;
      baseSurface = 'sand';
    }

    // Asphalt loop road
    const loopDist = distToRoundedRectStroke(x, z, LOOP_HALF_X, LOOP_HALF_Z, LOOP_CORNER_R);
    const inPlaza = x >= -12 && x <= 38 && z >= -36 && z <= 32;
    const inConnector = (Math.abs(z) < 10 && Math.abs(x) < 62) || (Math.abs(x - 12) < 9 && Math.abs(z) < 76);
    if (baseH >= -0.01 && (loopDist <= LOOP_ROAD_HALF_W || inPlaza || inConnector)) {
      baseSurface = 'asphalt';
    }

    // Dirt drift pad on west interior
    if (x >= -42 && x <= -8 && z >= -42 && z <= 42 && !(x >= -12 && x <= 38 && z >= -36 && z <= 32)) {
      baseSurface = 'dirt';
    }

    let h = baseH;
    let nx = 0;
    let ny = 1;
    let nz = 0;
    let surface: GroundSample['surface'] = baseSurface;

    // Speed bumps
    for (let i = 0; i < bumps.length; i++) {
      const b = bumps[i];
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx) <= b.width * 0.5 && Math.abs(dz) <= b.length * 0.5) {
        const u = dz / (b.length * 0.5);
        const bh = Math.max(0, Math.cos(u * Math.PI * 0.5)) * b.height;
        if (bh > h) {
          h = bh;
          const dhdZ = -Math.sin(u * Math.PI * 0.5) * (Math.PI * 0.5 / (b.length * 0.5)) * b.height;
          const inv = 1 / Math.hypot(dhdZ, 1);
          ny = inv;
          nz = -dhdZ * inv;
          surface = 'asphalt';
        }
      }
    }

    // Ramps & elevated decks
    const rampHit = sampleRamp(x, z, refY);
    if (rampHit && rampHit.height >= h - 0.05) {
      h = rampHit.height;
      nx = rampHit.normalX;
      ny = rampHit.normalY;
      nz = rampHit.normalZ;
      surface = rampHit.surface;
    }

    return { height: h, normalX: nx, normalY: ny, normalZ: nz, surface };
  };

  // Sky dome
  const skyDome = createSkyDome();
  track(skyDome.geometry);
  track(skyDome.material as THREE.Material);
  group.add(skyDome);

  // Coastal water plane extending toward horizon fog
  const waterGeom = track(new THREE.PlaneGeometry(1100, 1100));
  waterGeom.rotateX(-Math.PI / 2);
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26749c,
      roughness: 0.22,
      metalness: 0.15,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.position.y = -1.65;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Sandy outer island apron
  const sandGeom = track(new THREE.CylinderGeometry(132, 168, 3.6, 28));
  const sandMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.sand,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const sandMesh = new THREE.Mesh(sandGeom, sandMat);
  sandMesh.scale.set(1 / 0.92, 1, 1 / 0.85);
  sandMesh.position.y = -1.86;
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  // Main grassy island driving plate
  const grassGeom = track(new THREE.CylinderGeometry(118, 128, 0.28, 32));
  const grassMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const grassMesh = new THREE.Mesh(grassGeom, grassMat);
  grassMesh.scale.set(1 / 0.92, 1, 1 / 0.85);
  grassMesh.position.y = -0.14;
  grassMesh.receiveShadow = true;
  group.add(grassMesh);

  // Shared road & decal materials
  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.84,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const dirtMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.dirt,
      roughness: 0.96,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const lineWhiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe5e9f0,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const curbRedMat = track(new THREE.MeshStandardMaterial({ color: 0xc93a2b, roughness: 0.76 }));
  const curbWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.76 }));
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88 }));
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.45,
    }),
  );
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x242c38, roughness: 0.55, metalness: 0.6 }));

  // Build smooth rounded-rect asphalt circuit loop mesh from ring segments
  const buildRoadLoop = () => {
    const outerShape = new THREE.Shape();
    const innerHole = new THREE.Path();

    const traceRoundedRect = (path: THREE.Shape | THREE.Path, hx: number, hz: number, r: number) => {
      path.moveTo(-hx + r, -hz);
      path.lineTo(hx - r, -hz);
      path.absarc(hx - r, -hz + r, r, -Math.PI / 2, 0, false);
      path.lineTo(hx, hz - r);
      path.absarc(hx - r, hz - r, r, 0, Math.PI / 2, false);
      path.lineTo(-hx + r, hz);
      path.absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, false);
      path.lineTo(-hx, -hz + r);
      path.absarc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5, false);
    };

    traceRoundedRect(outerShape, LOOP_HALF_X + LOOP_ROAD_HALF_W, LOOP_HALF_Z + LOOP_ROAD_HALF_W, LOOP_CORNER_R + LOOP_ROAD_HALF_W);
    traceRoundedRect(innerHole, LOOP_HALF_X - LOOP_ROAD_HALF_W, LOOP_HALF_Z - LOOP_ROAD_HALF_W, LOOP_CORNER_R - LOOP_ROAD_HALF_W);
    outerShape.holes.push(innerHole);

    const geom = track(new THREE.ShapeGeometry(outerShape, 18));
    geom.rotateX(-Math.PI / 2);
    // Scale UVs so asphalt grain looks crisp
    const uv = geom.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 0.14, uv.getY(i) * 0.14);
    }
    const mesh = new THREE.Mesh(geom, asphaltMat);
    mesh.position.y = 0.025;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Subtle red/white blocky corner curbs around loop corners
    const corners: { cx: number; cz: number; startA: number }[] = [
      { cx: LOOP_HALF_X - LOOP_CORNER_R, cz: -(LOOP_HALF_Z - LOOP_CORNER_R), startA: -Math.PI / 2 },
      { cx: LOOP_HALF_X - LOOP_CORNER_R, cz: LOOP_HALF_Z - LOOP_CORNER_R, startA: 0 },
      { cx: -(LOOP_HALF_X - LOOP_CORNER_R), cz: LOOP_HALF_Z - LOOP_CORNER_R, startA: Math.PI / 2 },
      { cx: -(LOOP_HALF_X - LOOP_CORNER_R), cz: -(LOOP_HALF_Z - LOOP_CORNER_R), startA: Math.PI },
    ];
    const curbGeom = track(new THREE.BoxGeometry(1.1, 0.14, 3.6));
    for (const c of corners) {
      for (let i = 0; i < 8; i++) {
        const a = c.startA + (i + 0.5) * (Math.PI / 16);
        const rOut = LOOP_CORNER_R + LOOP_ROAD_HALF_W + 0.5;
        const m = new THREE.Mesh(curbGeom, i % 2 === 0 ? curbRedMat : curbWhiteMat);
        m.position.set(c.cx + Math.cos(a) * rOut, 0.06, c.cz + Math.sin(a) * rOut);
        m.rotation.y = -a;
        m.receiveShadow = true;
        group.add(m);
      }
    }
  };
  buildRoadLoop();

  // Central asphalt proving plaza & connectors
  const addFlatPad = (x: number, z: number, w: number, l: number, mat: THREE.Material, y = 0.025) => {
    const g = track(new THREE.PlaneGeometry(w, l));
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addFlatPad(13, -2, 50, 68, asphaltMat, 0.024);
  addFlatPad(0, 0, 124, 20, asphaltMat, 0.023);
  addFlatPad(12, 0, 18, 152, asphaltMat, 0.023);
  addFlatPad(-25, 0, 34, 84, dirtMat, 0.026);

  // Dashed lane lines along straights
  const dashGeom = track(new THREE.PlaneGeometry(0.45, 4.4));
  dashGeom.rotateX(-Math.PI / 2);
  for (let z = -46; z <= 46; z += 10) {
    const d1 = new THREE.Mesh(dashGeom, lineWhiteMat);
    d1.position.set(LOOP_HALF_X, 0.045, z);
    group.add(d1);
    const d2 = new THREE.Mesh(dashGeom, lineWhiteMat);
    d2.position.set(-LOOP_HALF_X, 0.045, z);
    group.add(d2);
  }
  const hDashGeom = track(new THREE.PlaneGeometry(4.4, 0.45));
  hDashGeom.rotateX(-Math.PI / 2);
  for (let x = -32; x <= 32; x += 10) {
    const d1 = new THREE.Mesh(hDashGeom, lineWhiteMat);
    d1.position.set(x, 0.045, -LOOP_HALF_Z);
    group.add(d1);
    const d2 = new THREE.Mesh(hDashGeom, lineWhiteMat);
    d2.position.set(x, 0.045, LOOP_HALF_Z);
    group.add(d2);
  }

  // Painted start/finish checkerboard line across east straight (z = 10)
  const sqGeom = track(new THREE.PlaneGeometry(1.5, 1.5));
  sqGeom.rotateX(-Math.PI / 2);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      if ((row + col) % 2 === 0) {
        const sq = new THREE.Mesh(sqGeom, lineWhiteMat);
        sq.position.set(LOOP_HALF_X - 7.5 + 0.75 + col * 1.5, 0.05, 10 + (row - 0.5) * 1.5);
        group.add(sq);
      }
    }
  }

  // Start/finish gantry arch
  const buildGantry = () => {
    const gantry = new THREE.Group();
    gantry.position.set(LOOP_HALF_X, 0, 10);
    const pillarG = track(new THREE.BoxGeometry(1.4, 7.6, 1.4));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(pillarG, darkMetalMat);
      p.position.set(s * 9.2, 3.8, 0);
      p.castShadow = true;
      p.receiveShadow = true;
      gantry.add(p);
      colliders.push({
        type: 'box',
        x: LOOP_HALF_X + s * 9.2,
        z: 10,
        halfX: 0.75,
        halfZ: 0.75,
        radius: 1.0,
        minY: 0,
        maxY: 7.6,
        yaw: 0,
        restitution: 0.35,
      });
    }
    const barG = track(new THREE.BoxGeometry(20, 1.45, 1.6));
    const bar = new THREE.Mesh(barG, amberMat);
    bar.position.set(0, 7.2, 0);
    bar.castShadow = true;
    gantry.add(bar);
    const stripeG = track(new THREE.BoxGeometry(16, 0.55, 1.72));
    const stripe = new THREE.Mesh(stripeG, darkMetalMat);
    stripe.position.set(0, 7.2, 0);
    gantry.add(stripe);
    group.add(gantry);
  };
  buildGantry();

  // Build visible ramp & deck meshes matching sampleRamp math exactly
  const rampMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.ramp,
      roughness: 0.78,
      metalness: 0.08,
    }),
  );
  for (const r of ramps) {
    const rg = new THREE.Group();
    rg.position.set(r.x, 0, r.z);
    rg.rotation.y = r.yaw;

    if (r.flatDeck) {
      const deckGeom = track(new THREE.BoxGeometry(r.width, 0.45, r.length));
      const deck = new THREE.Mesh(deckGeom, rampMat);
      deck.position.y = r.height - 0.225;
      deck.castShadow = true;
      deck.receiveShadow = true;
      rg.add(deck);

      // Corner concrete support legs
      const legGeom = track(new THREE.BoxGeometry(0.9, r.height - 0.45, 0.9));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(legGeom, concreteMat);
          leg.position.set(sx * (r.width * 0.5 - 0.65), (r.height - 0.45) * 0.5, sz * (r.length * 0.5 - 0.7));
          leg.castShadow = true;
          leg.receiveShadow = true;
          rg.add(leg);
        }
      }
    } else {
      // Exact triangular wedge ramp: +length/2 is ground (y=0), -length/2 is peak (y=r.height)
      const shape = new THREE.Shape();
      shape.moveTo(-r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, r.height);
      shape.closePath();

      const extrude = track(
        new THREE.ExtrudeGeometry(shape, {
          depth: r.width,
          bevelEnabled: false,
        }),
      );
      extrude.translate(0, 0, -r.width * 0.5);
      extrude.rotateY(Math.PI / 2);

      // Re-map UVs cleanly on slope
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

    group.add(rg);
  }

  // Suspension test lane speed bumps
  const bumpMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe59a1a,
      roughness: 0.75,
      metalness: 0.08,
    }),
  );
  for (const b of bumps) {
    const geom = track(new THREE.CylinderGeometry(b.length * 0.5, b.length * 0.5, b.width, 10, 1, false, 0, Math.PI));
    geom.rotateZ(Math.PI / 2);
    geom.scale(1, b.height / (b.length * 0.5), 1);
    const mesh = new THREE.Mesh(geom, bumpMat);
    mesh.position.set(b.x, 0.01, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Pit garage & fuel canopy beside the start straight
  const buildPitGarage = () => {
    const gx = 86;
    const gz = 14;
    const garage = new THREE.Group();
    garage.position.set(gx, 0, gz);

    const wallMat = track(new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.78 }));
    const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.68, metalness: 0.25 }));

    const main = new THREE.Mesh(track(new THREE.BoxGeometry(11, 5.2, 24)), wallMat);
    main.position.y = 2.6;
    main.castShadow = true;
    main.receiveShadow = true;
    garage.add(main);

    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.9, 24.6)), amberMat);
    trim.position.y = 5.35;
    garage.add(trim);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 0.5, 25.2)), roofMat);
    roof.position.y = 5.95;
    roof.castShadow = true;
    garage.add(roof);

    // 3 dark bay doors facing the track (-X)
    const bayGeom = track(new THREE.BoxGeometry(0.25, 3.6, 5.4));
    for (const bz of [-7, 0, 7]) {
      const bay = new THREE.Mesh(bayGeom, darkMetalMat);
      bay.position.set(-5.55, 1.8, bz);
      garage.add(bay);
    }

    // Overhanging canopy roof
    const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 0.35, 22)), roofMat);
    canopy.position.set(-8.2, 4.3, 0);
    canopy.castShadow = true;
    garage.add(canopy);

    group.add(garage);
    colliders.push({
      type: 'box',
      x: gx,
      z: gz,
      halfX: 5.7,
      halfZ: 12.2,
      radius: 12,
      minY: 0,
      maxY: 6.2,
      yaw: 0,
      restitution: 0.3,
    });
  };
  buildPitGarage();

  // Coastal lighthouse landmark on NE headland
  const buildLighthouse = () => {
    const lx = 104;
    const lz = -92;
    const lh = new THREE.Group();
    lh.position.set(lx, 0, lz);

    const base = new THREE.Mesh(track(new THREE.BoxGeometry(7.5, 2.2, 7.5)), concreteMat);
    base.position.y = 1.1;
    base.castShadow = true;
    lh.add(base);

    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.72 }));
    const redMat = track(new THREE.MeshStandardMaterial({ color: 0xc93a2b, roughness: 0.68 }));

    for (let i = 0; i < 5; i++) {
      const s = 5.4 - i * 0.48;
      const seg = new THREE.Mesh(track(new THREE.BoxGeometry(s, 3.2, s)), i % 2 === 0 ? whiteMat : redMat);
      seg.position.y = 3.8 + i * 3.2;
      seg.castShadow = true;
      lh.add(seg);
    }

    const lantern = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.2, 2.2, 3.2)),
      track(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.4, roughness: 0.2 })),
    );
    lantern.position.y = 19.3;
    lh.add(lantern);

    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 1.0, 4.2)), darkMetalMat);
    cap.position.y = 20.9;
    lh.add(cap);

    group.add(lh);
    colliders.push({
      type: 'box',
      x: lx,
      z: lz,
      halfX: 4.0,
      halfZ: 4.0,
      radius: 4.5,
      minY: 0,
      maxY: 22,
      yaw: 0,
      restitution: 0.35,
    });
  };
  buildLighthouse();

  // Instanced blocky pine trees around island perimeter & meadow pockets
  const buildTrees = () => {
    const rng = makeRng(777);
    const placements: { x: number; z: number; scale: number; tint: number }[] = [];

    for (let i = 0; i < 160; i++) {
      const angle = rng() * Math.PI * 2;
      const rad = 84 + rng() * 32;
      const x = Math.cos(angle) * rad * 1.06;
      const z = Math.sin(angle) * rad * 1.15;

      // Avoid road, pit garage, lighthouse
      if (distToRoundedRectStroke(x, z, LOOP_HALF_X, LOOP_HALF_Z, LOOP_CORNER_R) < 12.5) continue;
      if (Math.hypot(x - 86, z - 14) < 19) continue;
      if (Math.hypot(x - 104, z + 92) < 13) continue;
      if (Math.hypot(x, z) < 76) continue;
      if (sampleGround(x, z).height < -0.15) continue;

      placements.push({ x, z, scale: 0.85 + rng() * 0.45, tint: 0.86 + rng() * 0.28 });
    }

    // Add a few inner meadow accent trees safely clear of driving lanes
    const extras: [number, number][] = [
      [-10, -56], [42, -52], [44, 52], [-42, 54], [-40, -56],
    ];
    for (const [ex, ez] of extras) {
      placements.push({ x: ex, z: ez, scale: 1.05, tint: 1.0 });
    }

    const count = placements.length;
    const trunkGeom = track(new THREE.BoxGeometry(0.9, 3.2, 0.9));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.94 }));
    const foliage1Geom = track(new THREE.BoxGeometry(4.0, 2.2, 4.0));
    const foliage2Geom = track(new THREE.BoxGeometry(3.0, 2.0, 3.0));
    const foliage3Geom = track(new THREE.BoxGeometry(1.9, 1.8, 1.9));
    const foliageMat = track(new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.86 }));

    const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, count);
    const f1 = new THREE.InstancedMesh(foliage1Geom, foliageMat, count);
    const f2 = new THREE.InstancedMesh(foliage2Geom, foliageMat, count);
    const f3 = new THREE.InstancedMesh(foliage3Geom, foliageMat, count);

    trunks.castShadow = true;
    f1.castShadow = true;
    f2.castShadow = true;
    f3.castShadow = true;
    f1.receiveShadow = true;
    f2.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    placements.forEach((p, idx) => {
      const s = p.scale;
      dummy.position.set(p.x, 1.6 * s, p.z);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = (idx * 1.3) % Math.PI;
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, 3.9 * s, p.z);
      dummy.updateMatrix();
      f1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, 5.7 * s, p.z);
      dummy.updateMatrix();
      f2.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, 7.3 * s, p.z);
      dummy.updateMatrix();
      f3.setMatrixAt(idx, dummy.matrix);

      col.setRGB(0.24 * p.tint, 0.49 * p.tint, 0.24 * p.tint);
      f1.setColorAt(idx, col);
      col.setRGB(0.28 * p.tint, 0.56 * p.tint, 0.27 * p.tint);
      f2.setColorAt(idx, col);
      f3.setColorAt(idx, col);

      // Trunk collision circle
      colliders.push({
        type: 'circle',
        x: p.x,
        z: p.z,
        halfX: 0.65 * s,
        halfZ: 0.65 * s,
        radius: 0.72 * s,
        minY: 0,
        maxY: 4.5 * s,
        yaw: 0,
        restitution: 0.3,
      });
    });

    trunks.instanceMatrix.needsUpdate = true;
    f1.instanceMatrix.needsUpdate = true;
    f2.instanceMatrix.needsUpdate = true;
    f3.instanceMatrix.needsUpdate = true;
    if (f1.instanceColor) f1.instanceColor.needsUpdate = true;
    if (f2.instanceColor) f2.instanceColor.needsUpdate = true;
    if (f3.instanceColor) f3.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    f1.computeBoundingSphere();
    f2.computeBoundingSphere();
    f3.computeBoundingSphere();

    group.add(trunks, f1, f2, f3);
  };
  buildTrees();

  // Instanced blocky coastal boulders / cliffs around beach edge
  const buildRocks = () => {
    const rng = makeRng(888);
    const rocks: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const rad = 116 + rng() * 14;
      const x = Math.cos(a) * rad * 1.07;
      const z = Math.sin(a) * rad * 1.15;
      rocks.push({
        x,
        z,
        sx: 3.5 + rng() * 4.5,
        sy: 2.0 + rng() * 3.8,
        sz: 3.5 + rng() * 4.5,
        ry: rng() * Math.PI,
      });
    }

    const rGeom = track(new THREE.BoxGeometry(1, 1, 1));
    const rMat = track(new THREE.MeshStandardMaterial({ color: 0x737b84, roughness: 0.92 }));
    const mesh = new THREE.InstancedMesh(rGeom, rMat, rocks.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    rocks.forEach((rk, i) => {
      dummy.position.set(rk.x, rk.sy * 0.25 - 0.5, rk.z);
      dummy.scale.set(rk.sx, rk.sy, rk.sz);
      dummy.rotation.set(0, rk.ry, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const t = 0.85 + (i % 5) * 0.06;
      col.setRGB(0.45 * t, 0.48 * t, 0.52 * t);
      mesh.setColorAt(i, col);

      colliders.push({
        type: 'circle',
        x: rk.x,
        z: rk.z,
        halfX: rk.sx * 0.45,
        halfZ: rk.sz * 0.45,
        radius: Math.max(rk.sx, rk.sz) * 0.48,
        minY: -2,
        maxY: rk.sy,
        yaw: 0,
        restitution: 0.25,
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  buildRocks();

  // Checkpoint beacon arches
  const checkpointMeshes: THREE.Group[] = [];
  const cpActiveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.82,
      roughness: 0.25,
    }),
  );
  const cpIdleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x334155,
      emissiveIntensity: 0.15,
      transparent: true,
      opacity: 0.28,
      roughness: 0.5,
    }),
  );
  const cpPillarG = track(new THREE.BoxGeometry(0.45, 5.2, 0.45));
  const cpBeamG = track(new THREE.BoxGeometry(14.4, 0.45, 0.45));

  checkpoints.forEach((cp) => {
    const cg = new THREE.Group();
    cg.position.set(cp.x, 0, cp.z);
    cg.rotation.y = cp.yaw;
    const left = new THREE.Mesh(cpPillarG, cpIdleMat);
    left.position.set(-7.1, 2.6, 0);
    const right = new THREE.Mesh(cpPillarG, cpIdleMat);
    right.position.set(7.1, 2.6, 0);
    const top = new THREE.Mesh(cpBeamG, cpIdleMat);
    top.position.set(0, 5.1, 0);
    cg.add(left, right, top);
    group.add(cg);
    checkpointMeshes.push(cg);
  });

  // Dynamic kickable wooden crates & orange slalom cones
  const dynamicDefs: DynamicPropDef[] = [];
  // Wooden crate pyramid near central plaza
  const crateSize = 1.15;
  for (let row = 0; row < 3; row++) {
    const count = 3 - row;
    for (let i = 0; i < count; i++) {
      dynamicDefs.push({
        id: `crate-a-${row}-${i}`,
        kind: 'crate',
        x: 2 + (i - (count - 1) * 0.5) * (crateSize + 0.08),
        y: crateSize * 0.5 + row * (crateSize + 0.02),
        z: 18,
        radius: crateSize * 0.65,
        halfSize: crateSize * 0.5,
        height: crateSize,
        mass: 38,
        color: 0xc88c4b,
      });
    }
  }
  // Second crate pair near dirt pad
  for (let i = 0; i < 4; i++) {
    dynamicDefs.push({
      id: `crate-b-${i}`,
      kind: 'crate',
      x: -20 + (i % 2) * 1.3,
      y: crateSize * 0.5 + Math.floor(i / 2) * (crateSize + 0.02),
      z: -12,
      radius: crateSize * 0.65,
      halfSize: crateSize * 0.5,
      height: crateSize,
      mass: 35,
      color: 0xb97c3e,
    });
  }
  // Slalom cone line on central asphalt pad
  for (let i = 0; i < 6; i++) {
    dynamicDefs.push({
      id: `cone-${i}`,
      kind: 'cone',
      x: 24 + (i % 2 === 0 ? -1.4 : 1.4),
      y: 0.42,
      z: -28 + i * 8.5,
      radius: 0.45,
      halfSize: 0.28,
      height: 0.84,
      mass: 8,
      color: 0xf97316,
    });
  }

  const crateGeom = track(new THREE.BoxGeometry(crateSize, crateSize, crateSize));
  const crateMat = track(new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.84 }));
  const coneBodyGeom = track(new THREE.ConeGeometry(0.28, 0.78, 8));
  const coneBaseGeom = track(new THREE.BoxGeometry(0.56, 0.1, 0.56));
  const coneMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 }));
  const coneBaseMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }));
  const coneStripeGeom = track(new THREE.CylinderGeometry(0.14, 0.19, 0.16, 8));

  const dynamicItems: WorldDynamicItem[] = dynamicDefs.map((def) => {
    const mg = new THREE.Group();
    if (def.kind === 'crate') {
      const mesh = new THREE.Mesh(crateGeom, crateMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mg.add(mesh);
    } else {
      const base = new THREE.Mesh(coneBaseGeom, coneBaseMat);
      base.position.y = -0.37;
      base.castShadow = true;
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

  const updateCheckpoints = (activeIndex: number, elapsed: number) => {
    for (let i = 0; i < checkpointMeshes.length; i++) {
      const isAct = i === activeIndex;
      const cg = checkpointMeshes[i];
      cg.children.forEach((child) => {
        (child as THREE.Mesh).material = isAct ? cpActiveMat : cpIdleMat;
      });
      if (isAct) {
        cg.position.y = Math.sin(elapsed * 3.0) * 0.25;
      } else {
        cg.position.y = 0;
      }
    }
  };

  const resetDynamicProps = () => {
    for (const item of dynamicItems) {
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

  return {
    group,
    ramps,
    bumps,
    colliders,
    checkpoints,
    checkpointMeshes,
    dynamicItems,
    miniMapRoads,
    waterMesh,
    skyDome,
    sampleGround,
    updateCheckpoints,
    resetDynamicProps,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
