import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  ramp: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  puff: THREE.CanvasTexture;
  redGlow: THREE.CanvasTexture;
  headlightGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function configureLinearTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildAsphaltCanvas(): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(101);

  // Damp dark slate asphalt base for mirror-like specular contrast
  ctx.fillStyle = '#202630';
  ctx.fillRect(0, 0, size, size);

  // Fine mineral aggregate speckle
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2.2;
    const v = Math.floor(24 + rng() * 28);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    ctx.fillRect(x, y, s, s);
  }

  // Subtle darker wet puddle streaks so reflection breaks organically
  for (let i = 0; i < 14; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 40 + rng() * 90;
    const ry = 26 + rng() * 65;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, rx);
    grad.addColorStop(0, 'rgba(12, 16, 23, 0.55)');
    grad.addColorStop(0.65, 'rgba(16, 21, 30, 0.25)');
    grad.addColorStop(1, 'rgba(20, 26, 36, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = grad;
    ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
    ctx.restore();
  }

  // Faint tire-wear longitudinal tracks
  const tGrad = ctx.createLinearGradient(0, 0, size, 0);
  tGrad.addColorStop(0, 'rgba(255,255,255,0)');
  tGrad.addColorStop(0.24, 'rgba(10,14,20,0.22)');
  tGrad.addColorStop(0.32, 'rgba(10,14,20,0.08)');
  tGrad.addColorStop(0.68, 'rgba(10,14,20,0.08)');
  tGrad.addColorStop(0.76, 'rgba(10,14,20,0.22)');
  tGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = tGrad;
  ctx.fillRect(0, 0, size, size);

  return c;
}

function buildAsphaltRoughnessCanvas(): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(151);

  // Damp base (~0.32 roughness = gray 82)
  ctx.fillStyle = 'rgb(88, 88, 88)';
  ctx.fillRect(0, 0, size, size);

  // Fine matte grain patches (~0.48)
  for (let i = 0; i < 2400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 2 + rng() * 5;
    const g = Math.floor(85 + rng() * 55);
    ctx.fillStyle = `rgba(${g}, ${g}, ${g}, 0.35)`;
    ctx.fillRect(x, y, s, s);
  }

  // Mirror-smooth wet puddle patches (dark = low roughness ~0.04..0.12)
  for (let i = 0; i < 18; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 38 + rng() * 96;
    const ry = 28 + rng() * 72;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, rx);
    grad.addColorStop(0, 'rgba(8, 8, 8, 0.92)');
    grad.addColorStop(0.55, 'rgba(18, 18, 18, 0.7)');
    grad.addColorStop(1, 'rgba(88, 88, 88, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = grad;
    ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
    ctx.restore();
  }

  return c;
}

function buildAsphaltBumpCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(191);

  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const g = Math.floor(96 + rng() * 64);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return c;
}

function buildGrassCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(202);

  ctx.fillStyle = '#4e7f3c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = rng();
    if (r < 0.45) {
      ctx.fillStyle = 'rgba(108, 158, 72, 0.25)';
    } else {
      ctx.fillStyle = 'rgba(42, 74, 34, 0.26)';
    }
    ctx.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 4);
  }

  return c;
}

function buildDirtCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(303);

  ctx.fillStyle = '#7e5c3c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const d = Math.floor((rng() - 0.5) * 32);
    ctx.fillStyle = `rgba(${126 + d}, ${92 + Math.floor(d * 0.8)}, ${60 + Math.floor(d * 0.6)}, 0.5)`;
    ctx.fillRect(x, y, 3 + rng() * 6, 3 + rng() * 5);
  }

  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(195, 168, 138, 0.35)' : 'rgba(62, 42, 26, 0.38)';
    ctx.beginPath();
    ctx.arc(x, y, 1 + rng() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function buildSandCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(404);

  ctx.fillStyle = '#cfba84';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const d = Math.floor((rng() - 0.5) * 20);
    ctx.fillStyle = `rgba(${207 + d}, ${186 + d}, ${132 + Math.floor(d * 0.8)}, 0.45)`;
    ctx.fillRect(x, y, 4 + rng() * 8, 2 + rng() * 4);
  }

  return c;
}

function buildRampCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal deck streaks
  for (let x = 0; x < size; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, 4, size);
  }

  // Side hazard curbs
  for (let y = 0; y < size; y += 32) {
    const amber = (y / 32) % 2 === 0;
    ctx.fillStyle = amber ? '#f59e0b' : '#181f29';
    ctx.fillRect(0, y, 22, 32);
    ctx.fillRect(size - 22, y, 22, 32);
  }

  // Forward chevron stripes
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.88)';
  ctx.lineWidth = 10;
  for (let y = 44; y < size; y += 84) {
    ctx.beginPath();
    ctx.moveTo(64, y + 26);
    ctx.lineTo(size / 2, y - 10);
    ctx.lineTo(size - 64, y + 26);
    ctx.stroke();
  }

  return c;
}

function buildCrateCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#c88c4b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#b1783c';
  for (let y = 0; y < size; y += 26) {
    ctx.fillRect(0, y, size, 3);
  }

  ctx.strokeStyle = '#8b5723';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(14, 14);
  ctx.lineTo(size - 14, size - 14);
  ctx.stroke();

  ctx.strokeStyle = '#7c4c1e';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  return c;
}

function buildShadowBlobCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

// Multi-lobe soft feathered mist/moisture spray texture (no hard cube edges!)
function buildPuffCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(707);

  ctx.clearRect(0, 0, size, size);

  // Overlapping soft radial vapor lobes create authentic organic mist/spray
  const lobes = 14;
  for (let i = 0; i < lobes; i++) {
    const a = rng() * Math.PI * 2;
    const dist = rng() * size * 0.16;
    const cx = size * 0.5 + Math.cos(a) * dist;
    const cy = size * 0.5 + Math.sin(a) * dist;
    const r = size * (0.24 + rng() * 0.2);
    const g = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    g.addColorStop(0, 'rgba(248, 252, 255, 0.26)');
    g.addColorStop(0.45, 'rgba(226, 236, 246, 0.14)');
    g.addColorStop(1, 'rgba(215, 228, 242, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle brighter vapor core
  const core = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.36);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
  core.addColorStop(0.6, 'rgba(240, 248, 255, 0.12)');
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  return c;
}

function buildGlowCanvas(inner: string, mid: string, outer: string): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.28, mid);
  grad.addColorStop(0.65, outer);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, maxAnisotropy);
  const asphalt = configureColorTexture(buildAsphaltCanvas(), 1, 1, aniso);
  const asphaltRoughness = configureLinearTexture(buildAsphaltRoughnessCanvas(), 1, 1, aniso);
  const asphaltBump = configureLinearTexture(buildAsphaltBumpCanvas(), 1, 1, aniso);
  const grass = configureColorTexture(buildGrassCanvas(), 48, 48, aniso);
  const dirt = configureColorTexture(buildDirtCanvas(), 6, 6, aniso);
  const sand = configureColorTexture(buildSandCanvas(), 36, 36, aniso);
  const ramp = configureColorTexture(buildRampCanvas(), 1, 1, aniso);
  const crate = configureColorTexture(buildCrateCanvas(), 1, 1, aniso);

  const shadowBlob = new THREE.CanvasTexture(buildShadowBlobCanvas());
  shadowBlob.colorSpace = THREE.SRGBColorSpace;
  shadowBlob.needsUpdate = true;

  const puff = new THREE.CanvasTexture(buildPuffCanvas());
  puff.colorSpace = THREE.SRGBColorSpace;
  puff.needsUpdate = true;

  const redGlow = new THREE.CanvasTexture(
    buildGlowCanvas(
      'rgba(255, 195, 195, 0.95)',
      'rgba(255, 28, 28, 0.78)',
      'rgba(210, 0, 0, 0.22)',
    ),
  );
  redGlow.colorSpace = THREE.SRGBColorSpace;
  redGlow.needsUpdate = true;

  const headlightGlow = new THREE.CanvasTexture(
    buildGlowCanvas(
      'rgba(255, 252, 232, 0.95)',
      'rgba(255, 235, 175, 0.6)',
      'rgba(255, 215, 130, 0.14)',
    ),
  );
  headlightGlow.colorSpace = THREE.SRGBColorSpace;
  headlightGlow.needsUpdate = true;

  return {
    asphalt,
    asphaltRoughness,
    asphaltBump,
    grass,
    dirt,
    sand,
    ramp,
    crate,
    shadowBlob,
    puff,
    redGlow,
    headlightGlow,
    dispose: () => {
      asphalt.dispose();
      asphaltRoughness.dispose();
      asphaltBump.dispose();
      grass.dispose();
      dirt.dispose();
      sand.dispose();
      ramp.dispose();
      crate.dispose();
      shadowBlob.dispose();
      puff.dispose();
      redGlow.dispose();
      headlightGlow.dispose();
    },
  };
}
