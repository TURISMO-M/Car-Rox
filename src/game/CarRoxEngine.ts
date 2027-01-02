import * as THREE from 'three';
import { CarAudioEngine } from './audio';
import {
  createInitialPhysicsState,
  resetCarToSpawn,
  shiftGearManual,
  stepCarPhysics,
  type CarPhysicsState,
} from './physics';
import {
  createMissionState,
  MISSION_DEFS,
  saveMissionBestTime,
} from './missions';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  GRAPHICS_PRESETS,
  type CameraMode,
  type DrawDistance,
  type DriveInputs,
  type GraphicsSettings,
  type LightingPreset,
  type MissionId,
  type MissionState,
  type NavPrompt,
  type PrndMode,
  type RemotePlayerState,
  type SurfaceType,
  type TelemetrySnapshot,
  type TransmissionMode,
  type VehicleId,
} from './types';
import { buildBlockyVehicle, VEHICLE_SPECS, type BuiltVehicleRig } from './vehicles';
import { buildCarRoxWorld, type BuiltWorld, type MiniMapRoadRect } from './world';

interface RemoteCarEntry {
  id: string;
  name: string;
  vehicleId: VehicleId;
  paintHex: string;
  rig: BuiltVehicleRig;
  nameSprite: THREE.Sprite;
  nameTexture: THREE.CanvasTexture;
  target: RemotePlayerState;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  curPitch: number;
  curRoll: number;
  curSteer: number;
  curSpin: number;
}

const DRAW_DISTANCE_RADIUS: Record<DrawDistance, { radius: number; fogNear: number; fogFar: number }> = {
  near: { radius: 155, fogNear: 78, fogFar: 175 },
  medium: { radius: 220, fogNear: 115, fogFar: 250 },
  far: { radius: 330, fogNear: 175, fogFar: 380 },
};

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onWebGLUnavailable: () => void;
}

interface PuffParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  active: boolean;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _dummy = new THREE.Object3D();

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: string;
    fog: string;
    fogNear: number;
    fogFar: number;
    skyTop: string;
    skyHorizon: string;
    skyBottom: string;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    exposure: number;
    autoHeadlights: boolean;
  }
> = {
  day: {
    bg: '#b9d5ea',
    fog: '#cfe2f2',
    fogNear: 185,
    fogFar: 640,
    skyTop: '#2466ab',
    skyHorizon: '#cfe2f2',
    skyBottom: '#7ea2bf',
    sunColor: 0xfff1d6,
    sunIntensity: 2.35,
    sunPos: [82, 112, 58],
    hemiSky: 0x8cc3f0,
    hemiGround: 0x5c6e46,
    hemiIntensity: 0.92,
    exposure: 1.08,
    autoHeadlights: false,
  },
  golden: {
    bg: '#e6b289',
    fog: '#e4b891',
    fogNear: 155,
    fogFar: 580,
    skyTop: '#36588c',
    skyHorizon: '#f1b983',
    skyBottom: '#7d6963',
    sunColor: 0xffb36c,
    sunIntensity: 2.55,
    sunPos: [-110, 40, 52],
    hemiSky: 0x99b3d9,
    hemiGround: 0x5f4a3a,
    hemiIntensity: 0.78,
    exposure: 1.06,
    autoHeadlights: true,
  },
  dusk: {
    bg: '#1c273b',
    fog: '#1e2a40',
    fogNear: 135,
    fogFar: 520,
    skyTop: '#0d1324',
    skyHorizon: '#35486b',
    skyBottom: '#141b29',
    sunColor: 0x8ab4f8,
    sunIntensity: 0.95,
    sunPos: [-78, 60, -78],
    hemiSky: 0x3b537e,
    hemiGround: 0x1c212b,
    hemiIntensity: 0.58,
    exposure: 1.0,
    autoHeadlights: true,
  },
};

export class CarRoxEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private textures!: ProceduralTextures;
  private world!: BuiltWorld;
  private carRig!: BuiltVehicleRig;
  private state: CarPhysicsState;
  private audio = new CarAudioEngine();

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private running = false;
  private lastTime = 0;
  private physicsAccum = 0;
  private elapsed = 0;
  private telemetryTimer = 0;
  private dustCooldown = 0;
  private skidCooldown = 0;

  private vehicleId: VehicleId = 'coupe';
  private paintHex = VEHICLE_SPECS.coupe.defaultColor;
  private cameraMode: CameraMode = 'chase';
  private transmission: TransmissionMode = 'auto';
  private prndMode: PrndMode = 'D';
  private tractionControl = true;
  private headlightsOn = false;
  private speedUnit: 'kmh' | 'mph' = 'kmh';
  private lighting: LightingPreset = 'day';
  private drawDistance: DrawDistance = 'medium';
  private graphics: GraphicsSettings = { ...GRAPHICS_PRESETS.high };
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private lastStreamX = 9999;
  private lastStreamZ = 9999;
  private lastStreamDist: DrawDistance = 'medium';
  private remoteCars = new Map<string, RemoteCarEntry>();
  private missionState: MissionState = createMissionState('freeroam');
  private currentTarget: { x: number; z: number } | null = null;
  private guideArrow!: THREE.Group;
  private coins = 0;
  private coinToastId = 0;
  private parkingAligned = false;
  private parkingDistM: number | null = null;
  private parkingHoldTimer = 0;
  private parkingSweepTimer = 0;
  private parkingSweepActive = false;
  private navPrompt: NavPrompt | null = null;
  private impactCooldown = 0;

  private keys = new Set<string>();
  private touchInputs: DriveInputs = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    horn: false,
  };

  private orbitYaw = 0.55;
  private orbitPitch = 0.28;
  private orbitDist = 9.5;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private camPosInitialized = false;
  private camCurrentPos = new THREE.Vector3(154, 6, 82);
  private camCurrentLook = new THREE.Vector3(154, 1, 72);

  // Soft realistic moisture / mist / spray billboard particle pool
  private dustPool: PuffParticle[] = [];
  private dustPoints!: THREE.Points;
  private dustPositions!: Float32Array;
  private dustColors!: Float32Array;
  private dustSizes!: Float32Array;
  private dustAlphas!: Float32Array;
  private dustIdx = 0;
  private readonly maxDust = 160;

  // Skid mark pool
  private skidMesh!: THREE.InstancedMesh;
  private skidIdx = 0;
  private readonly maxSkids = 220;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.state = createInitialPhysicsState(154, 72, 0);

    try {
      this.init();
    } catch {
      this.callbacks.onWebGLUnavailable();
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private init() {
    this.isSoftwareGl = this.detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.15, 2400);
    this.camera = camera;
    renderer.setSize(width, height);

    // Three-point outdoor warm/cool rig
    const hemi = new THREE.HemisphereLight(0x8cc3f0, 0x5c6e46, 0.92);
    scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.35);
    sun.position.set(82, 112, 58);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 280;
    const d = 70;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);
    this.sunLight = sun;

    // Procedural textures & chunked world
    this.textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    this.world = buildCarRoxWorld(this.textures);
    scene.add(this.world.group);

    // Soft realistic moisture / mist spray billboard particle system (custom ShaderMaterial for smooth alpha & size)
    this.dustPositions = new Float32Array(this.maxDust * 3);
    this.dustColors = new Float32Array(this.maxDust * 3);
    this.dustSizes = new Float32Array(this.maxDust);
    this.dustAlphas = new Float32Array(this.maxDust);
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    dustGeom.setAttribute('aColor', new THREE.BufferAttribute(this.dustColors, 3));
    dustGeom.setAttribute('aSize', new THREE.BufferAttribute(this.dustSizes, 1));
    dustGeom.setAttribute('aAlpha', new THREE.BufferAttribute(this.dustAlphas, 1));

    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.textures.puff },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (340.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor * tex.rgb, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.dustPoints = new THREE.Points(dustGeom, dustMat);
    this.dustPoints.frustumCulled = false;
    for (let i = 0; i < this.maxDust; i++) {
      this.dustPool.push({
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.9,
        color: new THREE.Color(0xe6eff8),
        active: false,
      });
      this.dustPositions[i * 3 + 1] = -80;
    }
    scene.add(this.dustPoints);

    // Tire skid mark pool
    const skidGeom = new THREE.PlaneGeometry(0.32, 0.9);
    skidGeom.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111318,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeom, skidMat, this.maxSkids);
    this.skidMesh.frustumCulled = false;
    for (let i = 0; i < this.maxSkids; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    scene.add(this.skidMesh);

    // Build floating 3D waypoint arrow above the car for active missions
    const arrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.1,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.9), arrowMat);
    shaft.position.set(0, 0, 0.25);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.72, 4), arrowMat);
    tip.rotation.x = -Math.PI / 2;
    tip.rotation.y = Math.PI / 4;
    tip.position.set(0, 0, -0.42);
    arrowGroup.add(shaft, tip);
    arrowGroup.visible = false;
    scene.add(arrowGroup);
    this.guideArrow = arrowGroup;

    // Build initial vehicle
    this.mountVehicle(this.vehicleId, this.paintHex);
    this.setLighting('day');
    this.syncVehicleVisuals();

    // Events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private mountVehicle(id: VehicleId, colorHex: string) {
    if (this.carRig) {
      this.scene.remove(this.carRig.root);
      this.scene.remove(this.carRig.shadowPlane);
      this.carRig.dispose();
    }
    this.vehicleId = id;
    this.paintHex = colorHex;
    const spec = VEHICLE_SPECS[id];
    this.carRig = buildBlockyVehicle(spec, colorHex, this.textures.shadowBlob, {
      redGlow: this.textures.redGlow,
      headlightGlow: this.textures.headlightGlow,
    });
    this.carRig.setHeadlights(this.headlightsOn);
    this.scene.add(this.carRig.root);
    this.scene.add(this.carRig.shadowPlane);
    this.state.y = this.world.sampleGround(this.state.x, this.state.z, this.state.y).height + spec.suspensionRest + spec.wheelRadius * 0.82;
  }

  private rebuildSkyEnvironment(preset: LightingPreset) {
    if (!this.renderer || !this.scene) return;
    const cfg = LIGHTING_CONFIGS[preset];
    const envScene = new THREE.Scene();

    // Gradient sky sphere with sun disc & soft horizon reflection band so wet floor mirrors real sky & sun!
    const domeGeom = new THREE.SphereGeometry(50, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(cfg.skyTop) },
        horizonColor: { value: new THREE.Color(cfg.skyHorizon) },
        bottomColor: { value: new THREE.Color(cfg.skyBottom) },
        sunDir: {
          value: new THREE.Vector3(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]).normalize(),
        },
        sunColor: { value: new THREE.Color(cfg.sunColor) },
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
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.5))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.55));
          float sunDot = max(0.0, dot(vDir, sunDir));
          col += sunColor * (pow(sunDot, 18.0) * 0.14 + pow(sunDot, 240.0) * 0.65);
          float cloudBand = smoothstep(0.02, 0.25, h) * (1.0 - smoothstep(0.32, 0.75, h));
          col += vec3(0.025) * cloudBand * (0.5 + 0.5 * sin(vDir.x * 7.0 + vDir.z * 5.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeom, domeMat);
    envScene.add(dome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const nextRt = pmrem.fromScene(envScene, 0.025);
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = nextRt;
    this.scene.environment = nextRt.texture;
    domeGeom.dispose();
    domeMat.dispose();
    pmrem.dispose();
  }

  public setDrawDistance(dist: DrawDistance) {
    this.drawDistance = dist;
    this.graphics = { ...this.graphics, renderDistance: dist };
    const cfg = LIGHTING_CONFIGS[this.lighting];
    const dd = DRAW_DISTANCE_RADIUS[dist];
    this.scene.fog = new THREE.Fog(cfg.fog, dd.fogNear, dd.fogFar);
    this.world?.updateStreaming(this.state.x, this.state.z, dd.radius);
    this.lastStreamDist = dist;
    this.lastStreamX = this.state.x;
    this.lastStreamZ = this.state.z;
  }

  private getTargetPixelRatio(quality: GraphicsSettings['resolution']): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'eco') return 0.75;
    if (quality === 'standard') return Math.min(dpr, 1.25);
    return Math.min(dpr, 2);
  }

  public setGraphicsSettings(next: GraphicsSettings) {
    const prev = this.graphics;
    this.graphics = { ...next };

    // 1. Render distance & chunk streaming
    this.setDrawDistance(next.renderDistance);

    // 2. Shadows
    if (this.renderer && this.sunLight) {
      if (next.shadows === 'off' || this.isSoftwareGl) {
        this.renderer.shadowMap.enabled = false;
        this.sunLight.castShadow = false;
      } else {
        const size = next.shadows === 'high' ? 2048 : 1024;
        this.renderer.shadowMap.enabled = true;
        this.sunLight.castShadow = true;
        if (this.sunLight.shadow.mapSize.width !== size) {
          this.sunLight.shadow.mapSize.width = size;
          this.sunLight.shadow.mapSize.height = size;
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      if (prev.shadows !== next.shadows) {
        this.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m.needsUpdate = true;
          }
        });
      }
    }

    // 3. Reflections on wet asphalt & environment intensity (0 = completely matte on Low)
    this.world?.setReflectionQuality(next.reflections);
    if (this.scene) {
      const envInt = next.reflections === 'off' ? 0.0 : next.reflections === 'medium' ? 0.28 : 0.45;
      (this.scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = envInt;
    }

    // 4. Moisture / mist particles
    if (this.dustPoints) {
      this.dustPoints.visible = next.particles !== 'off';
    }

    // 5. Resolution scaling
    if (this.renderer) {
      const pr = this.getTargetPixelRatio(next.resolution);
      this.renderer.setPixelRatio(pr);
      const dustMat = this.dustPoints?.material as THREE.ShaderMaterial | undefined;
      if (dustMat?.uniforms?.uPixelRatio) {
        dustMat.uniforms.uPixelRatio.value = pr;
      }
    }

    // 6. Brightness / Exposure
    if (this.renderer) {
      const cfg = LIGHTING_CONFIGS[this.lighting];
      this.renderer.toneMappingExposure = cfg.exposure * Math.max(0.75, Math.min(1.3, next.brightness));
    }

    // 7. Scale horizon mountains & clouds cleanly by graphics tier
    this.applyAtmosphereQuality();
  }

  private applyAtmosphereQuality() {
    if (!this.world) return;
    const tier =
      this.graphics.preset === 'custom'
        ? this.graphics.renderDistance === 'far'
          ? 'high'
          : this.graphics.renderDistance === 'medium'
            ? 'medium'
            : 'low'
        : this.graphics.preset;

    const farMt = this.world.mountainRing.getObjectByName('mountains-far');
    const nearMt = this.world.mountainRing.getObjectByName('mountains-near');
    if (tier === 'high') {
      if (farMt) farMt.visible = true;
      if (nearMt) nearMt.visible = true;
      this.world.mountainRing.scale.y = 1.0;
    } else if (tier === 'medium') {
      if (farMt) farMt.visible = false;
      if (nearMt) nearMt.visible = true;
      this.world.mountainRing.scale.y = 0.65;
    } else {
      if (farMt) farMt.visible = false;
      if (nearMt) nearMt.visible = true;
      this.world.mountainRing.scale.y = 0.32;
    }

    const skyMat = this.world.skyDome.material as THREE.ShaderMaterial;
    if (skyMat.uniforms?.cloudStrength) {
      const lightingBase = this.lighting === 'dusk' ? 0.62 : 1.0;
      const tierCloud = tier === 'high' ? 1.0 : tier === 'medium' ? 0.55 : 0.22;
      skyMat.uniforms.cloudStrength.value = lightingBase * tierCloud;
    }
  }

  private createNameSprite(name: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(13, 19, 28, 0.76)';
    ctx.beginPath();
    ctx.roundRect(24, 14, 208, 36, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.8, 0.7, 1);
    return { sprite, tex };
  }

  public syncRemoteJoined(player: RemotePlayerState) {
    if (!this.scene || !this.textures) return;
    if (this.remoteCars.has(player.id)) {
      this.syncRemoteState(player);
      return;
    }
    const spec = VEHICLE_SPECS[player.vehicleId] || VEHICLE_SPECS.coupe;
    const rig = buildBlockyVehicle(
      spec,
      player.paintHex,
      this.textures.shadowBlob,
      { redGlow: this.textures.redGlow, headlightGlow: this.textures.headlightGlow },
      true,
    );
    const { sprite, tex } = this.createNameSprite(player.name);
    sprite.position.set(0, 2.25, 0);
    rig.root.add(sprite);
    this.scene.add(rig.root);
    this.scene.add(rig.shadowPlane);
    this.remoteCars.set(player.id, {
      id: player.id,
      name: player.name,
      vehicleId: player.vehicleId,
      paintHex: player.paintHex,
      rig,
      nameSprite: sprite,
      nameTexture: tex,
      target: { ...player },
      curX: player.x,
      curY: player.y,
      curZ: player.z,
      curYaw: player.yaw,
      curPitch: player.pitch,
      curRoll: player.roll,
      curSteer: player.steerAngle,
      curSpin: player.wheelSpin,
    });
  }

  public syncRemoteState(player: RemotePlayerState) {
    const entry = this.remoteCars.get(player.id);
    if (!entry) {
      this.syncRemoteJoined(player);
      return;
    }
    entry.target = { ...player };
  }

  public syncRemoteMeta(id: string, name: string, vehicleId: VehicleId, paintHex: string) {
    const entry = this.remoteCars.get(id);
    if (!entry) return;
    if (entry.vehicleId !== vehicleId) {
      const target = { ...entry.target, name, vehicleId, paintHex };
      this.removeRemotePlayer(id);
      this.syncRemoteJoined(target);
      return;
    }
    entry.paintHex = paintHex;
    entry.rig.setPaint(paintHex);
    if (entry.name !== name) {
      entry.name = name;
      entry.rig.root.remove(entry.nameSprite);
      (entry.nameSprite.material as THREE.SpriteMaterial).dispose();
      entry.nameTexture.dispose();
      const { sprite, tex } = this.createNameSprite(name);
      sprite.position.set(0, 2.25, 0);
      entry.nameSprite = sprite;
      entry.nameTexture = tex;
      entry.rig.root.add(sprite);
    }
  }

  public removeRemotePlayer(id: string) {
    const entry = this.remoteCars.get(id);
    if (!entry) return;
    this.scene.remove(entry.rig.root);
    this.scene.remove(entry.rig.shadowPlane);
    (entry.nameSprite.material as THREE.SpriteMaterial).dispose();
    entry.nameTexture.dispose();
    entry.rig.dispose();
    this.remoteCars.delete(id);
  }

  public clearRemotePlayers() {
    for (const id of Array.from(this.remoteCars.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  public getLocalLanPose() {
    const s = this.state;
    return {
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      pitch: s.pitch,
      roll: s.roll,
      steerAngle: s.steerAngle,
      speedKmh: s.speedKmh,
      braking: s.brakeSmooth > 0.1 || this.keys.has('Space') || this.touchInputs.handbrake,
      reversing: s.gear === -1,
      headlights: this.headlightsOn,
      wheelSpin: s.wheels[2].spinAngle,
    };
  }

  public getRemoteMiniMapPoints(): { id: string; x: number; z: number; name: string }[] {
    const list: { id: string; x: number; z: number; name: string }[] = [];
    this.remoteCars.forEach((entry) => {
      list.push({ id: entry.id, x: entry.curX, z: entry.curZ, name: entry.name });
    });
    return list;
  }

  private updateRemoteCars(dt: number) {
    const dd = DRAW_DISTANCE_RADIUS[this.drawDistance].radius + 35;
    this.remoteCars.forEach((entry) => {
      const t = entry.target;
      const k = 1 - Math.exp(-12 * dt);
      entry.curX += (t.x - entry.curX) * k;
      entry.curY += (t.y - entry.curY) * k;
      entry.curZ += (t.z - entry.curZ) * k;

      // Shortest-angle yaw interpolation
      let dyaw = t.yaw - entry.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      entry.curYaw += dyaw * k;
      entry.curPitch += (t.pitch - entry.curPitch) * k;
      entry.curRoll += (t.roll - entry.curRoll) * k;
      entry.curSteer += (t.steerAngle - entry.curSteer) * k;
      entry.curSpin += (t.wheelSpin - entry.curSpin) * k;

      const dist = Math.hypot(entry.curX - this.state.x, entry.curZ - this.state.z);
      const visible = dist < dd;
      entry.rig.root.visible = visible;
      entry.rig.shadowPlane.visible = visible;
      if (!visible) return;

      entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
      entry.rig.root.rotation.set(0, entry.curYaw, 0);
      entry.rig.bodyGroup.rotation.set(entry.curPitch, 0, entry.curRoll);
      for (let i = 0; i < 4; i++) {
        entry.rig.wheelKnuckles[i].rotation.y = i < 2 ? entry.curSteer : 0;
        entry.rig.wheelSpinners[i].rotation.x = -entry.curSpin;
      }
      entry.rig.setHeadlights(t.headlights);
      entry.rig.setBrakeGlow(t.braking, t.headlights);
      entry.rig.reverseLightsMat.emissiveIntensity = t.reversing ? 2.2 : 0;

      const g = this.world.sampleGround(entry.curX, entry.curZ, entry.curY);
      entry.rig.shadowPlane.position.set(entry.curX, g.height + 0.045, entry.curZ);
      entry.rig.shadowPlane.rotation.y = entry.curYaw;
    });
  }

  public getMiniMapPads(): MiniMapRoadRect[] {
    return this.world ? this.world.miniMapPads : [];
  }

  public getRoadPolyline(): { x: number; z: number }[] {
    return this.world ? this.world.roadPolyline : [];
  }

  public getCheckpoints(missionId?: MissionId) {
    if (!this.world) return [];
    const id = missionId ?? this.missionState.id;
    if (id === 'ridge_sprint') return this.world.sprintCheckpoints;
    if (id === 'driving_test') return this.world.drivingTestCheckpoints;
    return this.world.circuitCheckpoints;
  }

  public startGame(missionId?: MissionId) {
    this.running = true;
    this.audio.unlock();
    if (this.cameraMode === 'orbit') {
      this.cameraMode = 'chase';
    }
    if (missionId) {
      this.startMission(missionId);
    }
  }

  public startMission(id: MissionId) {
    this.missionState = createMissionState(id);
    const spec = VEHICLE_SPECS[this.vehicleId];
    resetCarToSpawn(this.state, spec);
    this.world.resetDynamicProps();
    this.world.resetCoins();
    this.world.resetTraffic();
    this.state.checkpointIndex = 0;
    this.state.lapCount = 0;
    this.state.lapTimeMs = 0;
    this.state.lapStarted = id === 'grand_lap' || id === 'ridge_sprint' || id === 'driving_test';
    this.prndMode = 'D';
    this.parkingAligned = false;
    this.parkingDistM = id === 'parking' ? Math.hypot(this.world.parkingBay.x - this.state.x, this.world.parkingBay.z - this.state.z) : null;
    this.parkingHoldTimer = 0;
    this.parkingSweepTimer = 0;
    this.parkingSweepActive = false;
    this.navPrompt = null;
    this.camPosInitialized = false;
    this.running = true;
    this.audio.unlock();
    if (id === 'driving_test') {
      this.cameraMode = 'cockpit';
    } else if (this.cameraMode === 'orbit' || (id === 'parking' && this.cameraMode === 'cockpit')) {
      this.cameraMode = 'chase';
    }
    this.currentTarget = this.computeTargetPos();
    this.emitTelemetry();
  }

  public returnToMenu() {
    this.running = false;
    this.keys.clear();
    this.touchInputs = { throttle: 0, brake: 0, steer: 0, handbrake: false, horn: false };
    this.camPosInitialized = false;
    if (this.guideArrow) this.guideArrow.visible = false;
  }

  public setVehicle(id: VehicleId) {
    const spec = VEHICLE_SPECS[id];
    this.mountVehicle(id, spec.defaultColor);
    resetCarToSpawn(this.state, spec);
    this.syncVehicleVisuals();
    this.emitTelemetry();
  }

  public setPaint(hex: string) {
    this.paintHex = hex;
    this.carRig?.setPaint(hex);
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'drift', 'hood', 'cockpit', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public setTransmission(mode: TransmissionMode) {
    this.transmission = mode;
  }

  public setTractionControl(enabled: boolean) {
    this.tractionControl = enabled;
  }

  public setHeadlights(on: boolean) {
    this.headlightsOn = on;
    this.carRig?.setHeadlights(on);
  }

  public setSpeedUnit(unit: 'kmh' | 'mph') {
    this.speedUnit = unit;
    this.emitTelemetry();
  }

  public setLighting(preset: LightingPreset) {
    this.lighting = preset;
    const cfg = LIGHTING_CONFIGS[preset];
    const dd = DRAW_DISTANCE_RADIUS[this.drawDistance];
    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.fog = new THREE.Fog(cfg.fog, dd.fogNear, dd.fogFar);

    const skyMat = this.world.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.topColor.value.set(cfg.skyTop);
    skyMat.uniforms.horizonColor.value.set(cfg.skyHorizon);
    skyMat.uniforms.bottomColor.value.set(cfg.skyBottom);
    skyMat.uniforms.sunDir.value.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]).normalize();
    skyMat.uniforms.sunColor.value.setHex(cfg.sunColor);
    if (preset === 'day') {
      skyMat.uniforms.cloudColor.value.set('#f8fbff');
      skyMat.uniforms.cloudShadow.value.set('#8fa8c7');
    } else if (preset === 'golden') {
      skyMat.uniforms.cloudColor.value.set('#ffd6a6');
      skyMat.uniforms.cloudShadow.value.set('#6d5b7d');
    } else {
      skyMat.uniforms.cloudColor.value.set('#4c5e82');
      skyMat.uniforms.cloudShadow.value.set('#1a243d');
    }
    this.applyAtmosphereQuality();

    const mtTint = preset === 'day' ? 0xffffff : preset === 'golden' ? 0xffcfa8 : 0x3b4d70;
    this.world.mountainRing.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
        obj.material.color.setHex(mtTint);
      }
    });

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.renderer.toneMappingExposure = cfg.exposure * this.graphics.brightness;
    this.rebuildSkyEnvironment(preset);
    this.setHeadlights(cfg.autoHeadlights);
  }

  public setMuted(muted: boolean) {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public shiftGear(dir: 1 | -1) {
    this.audio.unlock();
    shiftGearManual(this.state, VEHICLE_SPECS[this.vehicleId], dir, {
      onShift: () => this.audio.playShift(),
    });
  }

  public setPrndMode(mode: PrndMode) {
    this.audio.unlock();
    if (this.prndMode === mode) return;
    this.prndMode = mode;
    this.audio.playShift();
    this.emitTelemetry();
  }

  public setTouchInputs(partial: Partial<DriveInputs>) {
    this.audio.unlock();
    Object.assign(this.touchInputs, partial);
  }

  public resetCar() {
    if (this.missionState.id !== 'freeroam' && this.missionState.status !== 'idle') {
      this.startMission(this.missionState.id);
      return;
    }
    const spec = VEHICLE_SPECS[this.vehicleId];
    resetCarToSpawn(this.state, spec);
    this.world.resetDynamicProps();
    this.camPosInitialized = false;
    this.emitTelemetry();
  }

  public uprightCar() {
    const spec = VEHICLE_SPECS[this.vehicleId];
    const g = this.world.sampleGround(this.state.x, this.state.z, this.state.y);
    this.state.y = g.height + spec.suspensionRest + spec.wheelRadius + 0.5;
    this.state.pitch = 0;
    this.state.roll = 0;
    this.state.pitchRate = 0;
    this.state.rollRate = 0;
    this.state.vy = 0;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.getTargetPixelRatio(this.graphics.resolution));
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    this.keys.add(e.code);

    if (e.repeat) return;
    if (e.code === 'KeyR') this.resetCar();
    if (e.code === 'KeyC') this.cycleCamera();
    if (e.code === 'KeyL') this.setHeadlights(!this.headlightsOn);
    if (e.code === 'KeyE') this.shiftGear(1);
    if (e.code === 'KeyQ') this.shiftGear(-1);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.cameraMode === 'orbit' || !this.running) {
      this.orbitYaw -= dx * 0.0065;
      this.orbitPitch = Math.max(0.1, Math.min(1.05, this.orbitPitch + dy * 0.005));
    }
  };

  private handlePointerUp = () => {
    this.isDraggingOrbit = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.cameraMode === 'orbit' || !this.running) {
      this.orbitDist = Math.max(5.5, Math.min(20, this.orbitDist + e.deltaY * 0.008));
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    if (!this.disposed) this.tick();
  };

  private gatherInputs(): DriveInputs {
    if (!this.running) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: true, horn: false };
    }
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kbSteer = kbRight - kbLeft;

    return {
      throttle: Math.max(kbThrottle, this.touchInputs.throttle),
      brake: Math.max(kbBrake, this.touchInputs.brake),
      steer: Math.abs(this.touchInputs.steer) > 0.01 ? this.touchInputs.steer : kbSteer,
      handbrake: this.keys.has('Space') || this.touchInputs.handbrake,
      horn: this.keys.has('KeyH') || this.touchInputs.horn,
    };
  }

  private spawnDust(x: number, y: number, z: number, surface: SurfaceType, intensity: number) {
    if (this.graphics.particles === 'off') return;
    if (this.graphics.particles === 'low' && Math.random() > 0.36) return;
    const p = this.dustPool[this.dustIdx % this.maxDust];
    this.dustIdx++;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.34;
    p.y = y + 0.1;
    p.z = z + (Math.random() - 0.5) * 0.34;
    // Slight backward wake + curling upward mist turbulence
    p.vx = -this.state.vx * 0.1 + (Math.random() - 0.5) * 1.4;
    p.vy = 0.55 + Math.random() * 1.35 * intensity;
    p.vz = -this.state.vz * 0.1 + (Math.random() - 0.5) * 1.4;
    p.maxLife = surface === 'asphalt' || surface === 'ramp' ? 0.62 + Math.random() * 0.45 : 0.72 + Math.random() * 0.48;
    p.life = p.maxLife;
    p.size = 1.05 + Math.random() * 1.1 * Math.max(0.45, intensity);

    if (surface === 'dirt') p.color.setHex(0xb48c62);
    else if (surface === 'sand') p.color.setHex(0xdcc996);
    else if (surface === 'grass') p.color.setHex(0x889e6f);
    else p.color.setHex(0xdce8f4); // Cool realistic moist road mist spray!
  }

  private spawnSkid(x: number, y: number, z: number, yaw: number) {
    _dummy.position.set(x, y + 0.03, z);
    _dummy.rotation.set(0, yaw, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIdx % this.maxSkids, _dummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidIdx++;
  }

  private updateDust(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.maxDust; i++) {
      const p = this.dustPool[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dustPositions[i * 3 + 1] = -80;
        this.dustAlphas[i] = 0;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.pow(0.28, dt);
      p.vz *= Math.pow(0.28, dt);
      p.vy *= Math.pow(0.42, dt);

      const ratio = p.life / p.maxLife; // 1 -> 0
      const age = 1 - ratio;
      // Softly bloom outward and fade out smoothly like real tire mist
      const fadeIn = Math.min(1, age / 0.14);
      const fadeOut = Math.pow(ratio, 1.35);

      this.dustPositions[i * 3] = p.x;
      this.dustPositions[i * 3 + 1] = p.y;
      this.dustPositions[i * 3 + 2] = p.z;
      this.dustColors[i * 3] = p.color.r;
      this.dustColors[i * 3 + 1] = p.color.g;
      this.dustColors[i * 3 + 2] = p.color.b;
      this.dustSizes[i] = p.size * (0.8 + age * 2.15);
      this.dustAlphas[i] = fadeIn * fadeOut * 0.42;
    }
    if (dirty) {
      this.dustPoints.geometry.attributes.position.needsUpdate = true;
      this.dustPoints.geometry.attributes.aColor.needsUpdate = true;
      this.dustPoints.geometry.attributes.aSize.needsUpdate = true;
      this.dustPoints.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }

  private syncVehicleVisuals() {
    const spec = VEHICLE_SPECS[this.vehicleId];
    const s = this.state;

    this.carRig.root.position.set(s.x, s.y, s.z);
    this.carRig.root.rotation.set(0, s.yaw, 0);

    // Body pitch & roll around CG
    this.carRig.bodyGroup.rotation.set(s.pitch, 0, s.roll);

    // Steering wheel rotates in cockpit
    this.carRig.steeringWheel.rotation.z = s.steerAngle * 3.8;

    // Independent 4-wheel suspension travel, steering knuckle angle, and wheel spin
    for (let i = 0; i < 4; i++) {
      const wr = s.wheels[i];
      const travelY = -spec.suspensionRest + wr.compression;
      this.carRig.wheelKnuckles[i].position.y = travelY;
      this.carRig.wheelKnuckles[i].rotation.y = i < 2 ? s.steerAngle : 0;
      this.carRig.wheelSpinners[i].rotation.x = -wr.spinAngle;
    }

    // Vivid glowing red rear tail lights + halo + road reflection scaled by Graphics → Reflections
    const braking =
      this.running && (s.brakeSmooth > 0.1 || this.keys.has('Space') || this.touchInputs.handbrake);
    const reflScale =
      this.graphics.reflections === 'off'
        ? 0
        : this.graphics.reflections === 'medium'
          ? 0.48
          : 0.78;
    this.carRig.setBrakeGlow(braking, this.headlightsOn, reflScale);
    this.carRig.reverseLightsMat.emissiveIntensity = s.gear === -1 ? 2.4 : 0.0;

    // Grounded contact shadow directly underneath car
    const g = this.world.sampleGround(s.x, s.z, s.y);
    const airHeight = Math.max(0, s.y - g.height - spec.suspensionRest - spec.wheelRadius * 0.6);
    this.carRig.shadowPlane.position.set(s.x, g.height + 0.045, s.z);
    this.carRig.shadowPlane.rotation.y = s.yaw;
    const shadowScale = 1 + airHeight * 0.09;
    this.carRig.shadowPlane.scale.set(shadowScale, shadowScale, 1);
    (this.carRig.shadowPlane.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.54 - airHeight * 0.09);

    // Move sun shadow frustum smoothly with car so shadows stay razor sharp everywhere
    const sunCfg = LIGHTING_CONFIGS[this.lighting];
    this.sunLight.position.set(s.x + sunCfg.sunPos[0], s.y + sunCfg.sunPos[1], s.z + sunCfg.sunPos[2]);
    this.sunLight.target.position.set(s.x, s.y, s.z);
  }

  private updateCamera(dt: number) {
    const s = this.state;
    const speedNorm = Math.min(1, s.speedKmh / 150);

    // Dynamic FOV widening with speed
    const targetFov = this.cameraMode === 'cockpit' ? 66 : 56 + speedNorm * 14;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
    this.camera.updateProjectionMatrix();

    // Brief elevated completion camera sweep around parked car inside green bay
    if (this.parkingSweepActive && this.missionState.id === 'parking' && this.missionState.status === 'completed') {
      this.parkingSweepTimer += dt;
      const sweepAngle = Math.min(Math.PI * 0.85, this.parkingSweepTimer * 0.72);
      const dist = 10.5;
      _vec3A.set(
        s.x + Math.sin(sweepAngle - 0.35) * dist,
        s.y + 6.8,
        s.z + Math.cos(sweepAngle - 0.35) * dist,
      );
      _vec3B.set(s.x, s.y + 0.6, s.z);
      this.camCurrentPos.lerp(_vec3A, 1 - Math.exp(-3.8 * dt));
      this.camCurrentLook.lerp(_vec3B, 1 - Math.exp(-6.5 * dt));
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
      return;
    }

    if (!this.running || this.cameraMode === 'orbit') {
      if (!this.running && !this.isDraggingOrbit) {
        this.orbitYaw += dt * 0.2;
      }
      const dist = this.running ? this.orbitDist : 8.8;
      const pitch = this.running ? this.orbitPitch : 0.24;
      const ox = s.x + Math.sin(this.orbitYaw) * Math.cos(pitch) * dist;
      const oy = s.y + Math.sin(pitch) * dist + 0.9;
      const oz = s.z + Math.cos(this.orbitYaw) * Math.cos(pitch) * dist;
      _vec3A.set(ox, oy, oz);
      // Offset look target slightly to camera-left on the Home Menu so the car sits cleanly in the right viewport beside the slanted panel
      if (!this.running) {
        const camRightX = Math.cos(this.orbitYaw);
        const camRightZ = -Math.sin(this.orbitYaw);
        const isWide = this.camera.aspect >= 1.15;
        const shift = isWide ? -2.35 : 0;
        _vec3B.set(s.x + camRightX * shift, s.y + 0.85, s.z + camRightZ * shift);
      } else {
        _vec3B.set(s.x, s.y + 0.9, s.z);
      }
      if (!this.camPosInitialized) {
        this.camCurrentPos.copy(_vec3A);
        this.camCurrentLook.copy(_vec3B);
        this.camPosInitialized = true;
      }
      this.camCurrentPos.lerp(_vec3A, 1 - Math.exp(-8 * dt));
      this.camCurrentLook.lerp(_vec3B, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camCurrentLook);
      return;
    }

    if (this.cameraMode === 'cockpit') {
      this.carRig.cockpitAnchor.getWorldPosition(_vec3A);
      this.camera.position.copy(_vec3A);
      this.carRig.bodyGroup.getWorldQuaternion(_quat);
      _vec3B.set(0, 0.02, -12).applyQuaternion(_quat).add(_vec3A);
      this.camera.lookAt(_vec3B);
      return;
    }

    if (this.cameraMode === 'hood') {
      this.carRig.hoodAnchor.getWorldPosition(_vec3A);
      this.camera.position.copy(_vec3A);
      const fwdX = -Math.sin(s.yaw);
      const fwdZ = -Math.cos(s.yaw);
      _vec3B.set(_vec3A.x + fwdX * 18, _vec3A.y - 0.55 - s.pitch * 6, _vec3A.z + fwdZ * 18);
      this.camera.lookAt(_vec3B);
      return;
    }

    // Chase or Drift camera
    const isDrift = this.cameraMode === 'drift';
    const followDist = isDrift ? 8.8 : 7.8 + speedNorm * 1.4;
    const followHeight = isDrift ? 3.9 : 3.25 + speedNorm * 0.4;

    // Velocity-aligned drift offset
    const velYaw = s.speedKmh > 18 ? Math.atan2(-s.vx, -s.vz) : s.yaw;
    let camYaw = s.yaw;
    if (isDrift && s.speedKmh > 15) {
      let diff = velYaw - s.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      camYaw = s.yaw + diff * 0.48;
    }

    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);

    _vec3A.set(s.x - fwdX * followDist, Math.max(1.4, s.y + followHeight), s.z - fwdZ * followDist);
    // Keep camera above terrain
    const camGround = this.world.sampleGround(_vec3A.x, _vec3A.z, _vec3A.y + 4);
    if (_vec3A.y < camGround.height + 1.2) {
      _vec3A.y = camGround.height + 1.2;
    }

    _vec3B.set(s.x + fwdX * 5.2, s.y + 1.05, s.z + fwdZ * 5.2);

    if (!this.camPosInitialized) {
      this.camCurrentPos.copy(_vec3A);
      this.camCurrentLook.copy(_vec3B);
      this.camPosInitialized = true;
    }

    const posLambda = isDrift ? 6.2 : 9.2;
    this.camCurrentPos.lerp(_vec3A, 1 - Math.exp(-posLambda * dt));
    this.camCurrentLook.lerp(_vec3B, 1 - Math.exp(-12 * dt));
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  private computeTargetPos(): { x: number; z: number } | null {
    if (!this.world) return null;
    const id = this.missionState.id;
    const s = this.state;
    if (id === 'parking') {
      return { x: this.world.parkingBay.x, z: this.world.parkingBay.z };
    }
    if (id === 'crate_smash') {
      return this.world.getNearestMissionCrate(s.x, s.z);
    }
    if (id === 'sky_jumps') {
      return this.world.getNearestRamp(s.x, s.z);
    }
    const cps =
      id === 'ridge_sprint'
        ? this.world.sprintCheckpoints
        : id === 'driving_test'
          ? this.world.drivingTestCheckpoints
          : this.world.circuitCheckpoints;
    if (cps.length === 0) return null;
    const cp = cps[Math.min(cps.length - 1, Math.max(0, s.checkpointIndex))];
    return { x: cp.x, z: cp.z };
  }

  private resolveCarCircleCollision(
    otherX: number,
    otherZ: number,
    otherYaw: number,
    otherVx: number,
    otherVz: number,
    isStatic: boolean,
  ): number {
    const s = this.state;
    const pSin = Math.sin(s.yaw);
    const pCos = Math.cos(s.yaw);
    const oSin = Math.sin(otherYaw);
    const oCos = Math.cos(otherYaw);
    const circleR = 1.02;
    const minDist = circleR * 2;
    const offsets = [-1.18, 1.18];
    let maxImpact = 0;

    for (const po of offsets) {
      const px = s.x + -pSin * po;
      const pz = s.z + -pCos * po;
      for (const oo of offsets) {
        const ox = otherX + -oSin * oo;
        const oz = otherZ + -oCos * oo;
        const dx = px - ox;
        const dz = pz - oz;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const pen = minDist - dist;
          s.x += nx * pen * (isStatic ? 1.0 : 0.72);
          s.z += nz * pen * (isStatic ? 1.0 : 0.72);

          const rvx = s.vx - otherVx;
          const rvz = s.vz - otherVz;
          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            const impact = -vn;
            const bounce = Math.min(8.5, impact * 1.28);
            s.vx += nx * bounce;
            s.vz += nz * bounce;
            // Subtle glancing yaw kick on off-center bump
            s.yawRate += (po > 0 ? -1 : 1) * Math.min(0.8, impact * 0.08) * Math.sign(pCos * nx - pSin * nz || 1);
            if (impact > maxImpact) maxImpact = impact;
          }
        }
      }
    }
    return maxImpact;
  }

  private resolveVehicleBumpCollisions() {
    let strongest = 0;
    let hitTraffic = false;

    // 1. Remote multiplayer cars — physical bump, no ghost phasing!
    this.remoteCars.forEach((entry) => {
      if (!entry.rig.root.visible) return;
      const rSpeed = entry.target.speedKmh / 3.6;
      const ovx = -Math.sin(entry.curYaw) * rSpeed;
      const ovz = -Math.cos(entry.curYaw) * rSpeed;
      const imp = this.resolveCarCircleCollision(
        entry.curX,
        entry.curZ,
        entry.curYaw,
        ovx,
        ovz,
        false,
      );
      if (imp > strongest) strongest = imp;
    });

    // 2. City traffic & parked sedans framing the parking bay
    for (const tc of this.world.trafficCars) {
      if (Math.hypot(tc.x - this.state.x, tc.z - this.state.z) > 7.5) continue;
      const imp = this.resolveCarCircleCollision(
        tc.x,
        tc.z,
        tc.yaw,
        tc.vx,
        tc.vz,
        tc.isParked,
      );
      if (imp > 0.35) {
        if (imp > strongest) strongest = imp;
        if (imp > 1.8) hitTraffic = true;
      }
    }

    if (strongest > 0.8 && this.impactCooldown <= 0) {
      this.audio.playImpact(Math.min(12, strongest * 1.4));
      this.impactCooldown = 0.25;
    }

    if (
      hitTraffic &&
      this.running &&
      this.missionState.status === 'active' &&
      (this.missionState.id === 'parking' || this.missionState.id === 'driving_test')
    ) {
      this.failMission('Hit traffic! Try again.');
    }
  }

  private completeMission() {
    if (this.missionState.status !== 'active') return;
    this.missionState.status = 'completed';
    const best = saveMissionBestTime(this.missionState.id, this.missionState.elapsedMs);
    this.missionState.bestMs = best;
    this.missionState.message = `Completed ${MISSION_DEFS[this.missionState.id].name}!`;
    if (this.missionState.id === 'parking') {
      this.parkingSweepActive = true;
      this.parkingSweepTimer = 0;
      this.coins += 50;
      this.coinToastId++;
    } else if (this.missionState.id === 'driving_test') {
      this.coins += 80;
      this.coinToastId++;
    }
    this.audio.playMissionComplete();
    this.emitTelemetry();
  }

  private failMission(reason = 'Time expired! Try again.') {
    if (this.missionState.status !== 'active') return;
    this.missionState.status = 'failed';
    if (reason.startsWith('Time')) {
      this.missionState.timeLeftMs = 0;
    }
    this.missionState.message = reason;
    this.audio.playMissionFail();
    this.emitTelemetry();
  }

  private emitTelemetry() {
    const s = this.state;
    const spec = VEHICLE_SPECS[this.vehicleId];
    const gearLabel =
      this.transmission === 'auto'
        ? this.prndMode === 'P'
          ? 'P'
          : this.prndMode === 'N'
            ? 'N'
            : this.prndMode === 'R'
              ? 'R'
              : `D${Math.max(1, s.gear)}`
        : s.gear === -1
          ? 'R'
          : s.gear === 0
            ? 'N'
            : String(s.gear);
    const activeCps = this.getCheckpoints(this.missionState.id);
    const missionProgressPct =
      this.missionState.id === 'parking'
        ? this.parkingDistM !== null
          ? Math.max(0, Math.min(100, Math.round((1 - this.parkingDistM / 106) * 100)))
          : 0
        : this.missionState.target > 0
          ? Math.max(0, Math.min(100, Math.round((this.missionState.progress / this.missionState.target) * 100)))
          : 0;

    this.callbacks.onTelemetry({
      speedKmh: s.speedKmh,
      rpm: s.rpm,
      redlineRpm: spec.redlineRpm,
      maxRpm: spec.maxRpm,
      gear: s.gear,
      gearLabel,
      prndMode: this.prndMode,
      throttle: s.throttleSmooth,
      brake: s.brakeSmooth,
      steerAngle: s.steerAngle,
      handbrake: this.keys.has('Space') || this.touchInputs.handbrake,
      absActive: s.absActive,
      tcActive: s.tcActive,
      surface: s.surface,
      slipRatio: s.slipRatio,
      airborne: s.airborne,
      bodyRollDeg: (s.roll * 180) / Math.PI,
      bodyPitchDeg: (s.pitch * 180) / Math.PI,
      suspensionComp: [
        s.wheels[0].compression / spec.suspensionMaxTravel,
        s.wheels[1].compression / spec.suspensionMaxTravel,
        s.wheels[2].compression / spec.suspensionMaxTravel,
        s.wheels[3].compression / spec.suspensionMaxTravel,
      ],
      x: s.x,
      z: s.z,
      y: s.y,
      yaw: s.yaw,
      checkpointIndex: s.checkpointIndex,
      checkpointCount: activeCps.length,
      lapCount: s.lapCount,
      lapTimeMs: s.lapTimeMs,
      bestLapMs: s.bestLapMs,
      lastLapMs: s.lastLapMs,
      airTimeSec: s.airTime,
      bestJumpM: s.bestJumpM,
      isFlipped: Math.abs(s.roll) > 0.34,
      speedUnit: this.speedUnit,
      mission: { ...this.missionState },
      targetPos: this.currentTarget,
      coins: this.coins,
      coinToastId: this.coinToastId,
      missionProgressPct,
      parkingDistM: this.parkingDistM,
      parkingAligned: this.parkingAligned,
      parkingCompletedSweep: this.parkingSweepActive,
      navPrompt: this.navPrompt,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const frameDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += frameDt;

    const inputs = this.gatherInputs();
    const spec = VEHICLE_SPECS[this.vehicleId];

    // Fixed 120Hz physics sub-stepping for rock-solid springs & dampers
    const fixedDt = 1 / 120;
    this.physicsAccum = Math.min(0.1, this.physicsAccum + frameDt);
    this.dustCooldown = Math.max(0, this.dustCooldown - frameDt);
    this.skidCooldown = Math.max(0, this.skidCooldown - frameDt);
    this.impactCooldown = Math.max(0, this.impactCooldown - frameDt);

    // Move AI city traffic smoothly along arterial corridor
    this.world.updateCityTraffic(frameDt);

    const activePrnd = this.transmission === 'auto' ? this.prndMode : undefined;

    while (this.physicsAccum >= fixedDt) {
      stepCarPhysics(
        this.state,
        spec,
        this.world,
        inputs,
        fixedDt,
        this.transmission,
        this.tractionControl,
        {
          onImpact: (str) => this.audio.playImpact(str),
          onShift: () => this.audio.playShift(),
          onCheckpoint: (finished) => {
            this.audio.playCheckpoint();
            if (
              (this.missionState.id === 'grand_lap' ||
                this.missionState.id === 'ridge_sprint' ||
                this.missionState.id === 'driving_test') &&
              this.missionState.status === 'active'
            ) {
              if (finished) {
                this.missionState.progress = this.missionState.target;
                this.completeMission();
              } else {
                this.missionState.progress = Math.min(
                  this.missionState.target,
                  this.state.checkpointIndex,
                );
              }
            }
          },
          onMissionCrateSmashed: () => {
            if (this.missionState.id === 'crate_smash' && this.missionState.status === 'active') {
              this.audio.playCrateSmash();
              this.missionState.progress = Math.min(
                this.missionState.target,
                this.missionState.progress + 1,
              );
              if (this.missionState.progress >= this.missionState.target) {
                this.completeMission();
              }
            } else {
              this.audio.playImpact(5);
            }
          },
          onJumpLanded: (distanceM) => {
            if (this.missionState.id === 'sky_jumps' && this.missionState.status === 'active') {
              this.audio.playCheckpoint();
              this.missionState.progress = Math.min(
                this.missionState.target,
                this.missionState.progress + 1,
              );
              this.missionState.message = `Landed ${distanceM.toFixed(0)}m jump!`;
              if (this.missionState.progress >= this.missionState.target) {
                this.completeMission();
              }
            }
          },
          onTireDust: (x, y, z, surf, intensity) => {
            if (this.dustCooldown <= 0) {
              this.spawnDust(x, y, z, surf, intensity);
              this.dustCooldown = 0.025;
            }
            if (this.skidCooldown <= 0 && (surf === 'asphalt' || surf === 'dirt' || surf === 'ramp')) {
              this.spawnSkid(x, y, z, this.state.yaw);
              this.skidCooldown = 0.022;
            }
          },
        },
        this.missionState.id,
        activePrnd,
      );
      this.physicsAccum -= fixedDt;
    }

    // Physical bump collisions against remote multiplayer cars & AI traffic cars
    if (this.running) {
      this.resolveVehicleBumpCollisions();
      const gained = this.world.collectCoins(this.state.x, this.state.z);
      if (gained > 0) {
        this.coins += gained;
        this.coinToastId++;
        this.audio.playCheckpoint();
      }
    }

    if (this.running && this.missionState.status === 'active') {
      this.missionState.elapsedMs += frameDt * 1000;
      if (this.missionState.timeLeftMs !== null) {
        this.missionState.timeLeftMs -= frameDt * 1000;
        if (this.missionState.timeLeftMs <= 0) {
          this.failMission('Time expired! Try again.');
        }
      }
    }

    // Parking bay distance, green highlight alignment & clean stop completion
    if (this.missionState.id === 'parking') {
      const bay = this.world.parkingBay;
      const dx = this.state.x - bay.x;
      const dz = this.state.z - bay.z;
      this.parkingDistM = Math.max(0, Math.round(Math.hypot(dx, dz)));
      let yawErr = Math.abs(this.state.yaw - bay.yaw);
      while (yawErr > Math.PI) yawErr = Math.abs(yawErr - Math.PI * 2);
      const alignedYaw = Math.min(yawErr, Math.abs(yawErr - Math.PI)) < 0.38;
      this.parkingAligned =
        Math.abs(dx) < bay.width * 0.56 &&
        Math.abs(dz) < bay.length * 0.52 &&
        alignedYaw;

      if (this.running && this.missionState.status === 'active') {
        if (this.parkingAligned && this.state.speedKmh < 2.2) {
          this.parkingHoldTimer += frameDt;
          if (this.parkingHoldTimer >= 0.45) {
            this.missionState.progress = 1;
            this.completeMission();
          }
        } else {
          this.parkingHoldTimer = 0;
        }
        // Overshoot fail if player blasts way past the bay
        if (this.state.z < bay.z - 28) {
          this.failMission('Overshot the parking bay!');
        }
      }
      this.navPrompt = null;
    } else if (this.missionState.id === 'driving_test') {
      this.parkingDistM = null;
      this.parkingAligned = false;
      const cps = this.world.drivingTestCheckpoints;
      const cp = cps[Math.min(cps.length - 1, Math.max(0, this.state.checkpointIndex))];
      if (cp) {
        this.navPrompt = {
          dir: cp.dir,
          distM: Math.max(0, Math.round(Math.hypot(cp.x - this.state.x, cp.z - this.state.z))),
          text: cp.text,
        };
      }
    } else {
      this.parkingDistM = null;
      this.parkingAligned = false;
      this.navPrompt = null;
    }

    this.currentTarget = this.computeTargetPos();
    this.world.updateMissionVisuals(
      this.missionState.id,
      this.state.checkpointIndex,
      this.elapsed,
      this.parkingAligned,
    );

    if (this.guideArrow) {
      const showArrow =
        this.running &&
        this.missionState.status === 'active' &&
        this.currentTarget !== null &&
        this.cameraMode !== 'cockpit';
      this.guideArrow.visible = showArrow;
      if (showArrow && this.currentTarget) {
        const bob = Math.sin(this.elapsed * 4.2) * 0.16;
        this.guideArrow.position.set(this.state.x, this.state.y + 2.55 + bob, this.state.z);
        const angle = Math.atan2(
          -(this.currentTarget.x - this.state.x),
          -(this.currentTarget.z - this.state.z),
        );
        this.guideArrow.rotation.set(0, angle, 0);
      }
    }

    // Distance-based chunk streaming: keep far terrain/props unrendered until you approach
    if (
      Math.hypot(this.state.x - this.lastStreamX, this.state.z - this.lastStreamZ) > 6 ||
      this.lastStreamDist !== this.drawDistance
    ) {
      this.lastStreamX = this.state.x;
      this.lastStreamZ = this.state.z;
      this.lastStreamDist = this.drawDistance;
      this.world.updateStreaming(
        this.state.x,
        this.state.z,
        DRAW_DISTANCE_RADIUS[this.drawDistance].radius,
      );
    }

    this.updateRemoteCars(frameDt);
    this.updateDust(frameDt);
    this.syncVehicleVisuals();
    this.updateCamera(frameDt);
    // Keep sky dome locked on camera (zero clipping/fast parallax) and drift clouds slowly
    this.world.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);
    const skyShader = this.world.skyDome.material as THREE.ShaderMaterial;
    if (skyShader.uniforms?.uTime) {
      skyShader.uniforms.uTime.value = this.elapsed;
    }
    // Gentle distant mountain parallax so peaks feel huge and far away
    this.world.mountainRing.position.set(
      this.camera.position.x * 0.92,
      -6,
      this.camera.position.z * 0.92,
    );
    this.audio.update(
      this.state.rpm,
      spec.maxRpm,
      this.state.throttleSmooth,
      this.state.slipRatio,
      this.state.surface,
      this.state.airborne,
      inputs.horn,
      this.running,
    );

    this.renderer.render(this.scene, this.camera);

    this.telemetryTimer += frameDt;
    if (this.telemetryTimer >= 0.05) {
      this.telemetryTimer = 0;
      this.emitTelemetry();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.clearRemotePlayers();
    this.audio.dispose();
    this.carRig?.dispose();
    this.world?.dispose();
    this.textures?.dispose();
    this.envRenderTarget?.dispose();
    this.dustPoints?.geometry.dispose();
    (this.dustPoints?.material as THREE.Material | undefined)?.dispose();
    this.skidMesh?.geometry.dispose();
    (this.skidMesh?.material as THREE.Material | undefined)?.dispose();
    this.guideArrow?.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
