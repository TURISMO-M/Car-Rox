import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  ramp: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  puff: THREE.CanvasTexture;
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

function buildAsphaltCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(101);

  ctx.fillStyle = '#313742';
  ctx.fillRect(0, 0, size, size);

  // Blocky pixel grain for asphalt aggregate
  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const v = Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${49 + v}, ${55 + v}, ${66 + v})`;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Subtle tile seam lines
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return c;
}

function buildGrassCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(202);

  // Crisp blocky checker base
  const tile = 64;
  for (let ty = 0; ty < size / tile; ty++) {
    for (let tx = 0; tx < size / tile; tx++) {
      const even = (tx + ty) % 2 === 0;
      ctx.fillStyle = even ? '#5b8f47' : '#538540';
      ctx.fillRect(tx * tile, ty * tile, tile, tile);
    }
  }

  // Micro voxel speckles
  const px = 8;
  for (let y = 0; y < size; y += px) {
    for (let x = 0; x < size; x += px) {
      const r = rng();
      if (r < 0.22) {
        ctx.fillStyle = 'rgba(130, 185, 92, 0.22)';
        ctx.fillRect(x, y, px, px);
      } else if (r > 0.84) {
        ctx.fillStyle = 'rgba(54, 92, 42, 0.22)';
        ctx.fillRect(x, y, px, px);
      }
    }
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

  ctx.fillStyle = '#9c734b';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const d = Math.floor((rng() - 0.5) * 26);
      ctx.fillStyle = `rgb(${156 + d}, ${115 + Math.floor(d * 0.8)}, ${75 + Math.floor(d * 0.6)})`;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Tiny pebbles
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rng() * 32) * 8;
    const y = Math.floor(rng() * 32) * 8;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(205, 178, 145, 0.35)' : 'rgba(92, 62, 36, 0.35)';
    ctx.fillRect(x, y, 6, 6);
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

  ctx.fillStyle = '#d8c38d';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const d = Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${216 + d}, ${195 + d}, ${141 + Math.floor(d * 0.8)})`;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  return c;
}

function buildRampCanvas(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#475161';
  ctx.fillRect(0, 0, size, size);

  // Side hazard curbs
  for (let y = 0; y < size; y += 32) {
    const amber = (y / 32) % 2 === 0;
    ctx.fillStyle = amber ? '#f59e0b' : '#1f2937';
    ctx.fillRect(0, y, 22, 32);
    ctx.fillRect(size - 22, y, 22, 32);
  }

  // Forward chevron stripes
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.82)';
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

  // Planks
  ctx.fillStyle = '#b1783c';
  for (let y = 0; y < size; y += 26) {
    ctx.fillRect(0, y, size, 3);
  }

  // Diagonal brace
  ctx.strokeStyle = '#8b5723';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(14, 14);
  ctx.lineTo(size - 14, size - 14);
  ctx.stroke();

  // Outer frame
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
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function buildPuffCanvas(): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.55, 'rgba(235, 235, 235, 0.5)');
  grad.addColorStop(1, 'rgba(235, 235, 235, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, maxAnisotropy);
  const asphalt = configureColorTexture(buildAsphaltCanvas(), 1, 1, aniso);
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

  return {
    asphalt,
    grass,
    dirt,
    sand,
    ramp,
    crate,
    shadowBlob,
    puff,
    dispose: () => {
      asphalt.dispose();
      grass.dispose();
      dirt.dispose();
      sand.dispose();
      ramp.dispose();
      crate.dispose();
      shadowBlob.dispose();
      puff.dispose();
    },
  };
}
