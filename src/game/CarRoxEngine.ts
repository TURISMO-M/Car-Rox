import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
import type {
  CameraMode,
  DriveInputs,
  LightingPreset,
  MissionId,
  MissionState,
  SurfaceType,
  TelemetrySnapshot,
  TransmissionMode,
  VehicleId,
} from './types';
import { buildBlockyVehicle, VEHICLE_SPECS, type BuiltVehicleRig } from './vehicles';
import { buildCarRoxWorld, type BuiltWorld, type MiniMapRoadRect } from './world';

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
  private tractionControl = true;
  private headlightsOn = false;
  private speedUnit: 'kmh' | 'mph' = 'kmh';
  private lighting: LightingPreset = 'day';
  private missionState: MissionState = createMissionState('freeroam');
  private currentTarget: { x: number; z: number } | null = null;
  private guideArrow!: THREE.Group;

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

  // Blocky particle pool for tire smoke / dirt dust
  private dustPool: PuffParticle[] = [];
  private dustMesh!: THREE.InstancedMesh;
  private dustIdx = 0;
  private readonly maxDust = 90;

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

    // Procedural studio environment map for crisp metallic & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.15, 1400);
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

    // Procedural textures & world
    this.textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    this.world = buildCarRoxWorld(this.textures);
    scene.add(this.world.group);

    // Blocky tire dust / smoke particle instanced mesh
    const dustGeom = new THREE.BoxGeometry(1, 1, 1);
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.65,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeom, dustMat, this.maxDust);
    this.dustMesh.frustumCulled = false;
    for (let i = 0; i < this.maxDust; i++) {
      this.dustPool.push({
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.25,
        color: new THREE.Color(0xe5e7eb),
        active: false,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, _dummy.matrix);
      this.dustMesh.setColorAt(i, new THREE.Color(0xe5e7eb));
    }
    scene.add(this.dustMesh);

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
    this.carRig = buildBlockyVehicle(spec, colorHex, this.textures.shadowBlob);
    this.carRig.setHeadlights(this.headlightsOn);
    this.scene.add(this.carRig.root);
    this.scene.add(this.carRig.shadowPlane);
    this.state.y = this.world.sampleGround(this.state.x, this.state.z, this.state.y).height + spec.suspensionRest + spec.wheelRadius * 0.82;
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
    return id === 'ridge_sprint' ? this.world.sprintCheckpoints : this.world.circuitCheckpoints;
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
    this.state.checkpointIndex = 0;
    this.state.lapCount = 0;
    this.state.lapTimeMs = 0;
    this.state.lapStarted = id === 'grand_lap' || id === 'ridge_sprint';
    this.camPosInitialized = false;
    this.running = true;
    this.audio.unlock();
    if (this.cameraMode === 'orbit') {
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
    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.fog = new THREE.Fog(cfg.fog, cfg.fogNear, cfg.fogFar);

    const skyMat = this.world.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.topColor.value.set(cfg.skyTop);
    skyMat.uniforms.horizonColor.value.set(cfg.skyHorizon);
    skyMat.uniforms.bottomColor.value.set(cfg.skyBottom);

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.renderer.toneMappingExposure = cfg.exposure;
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
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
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
    const p = this.dustPool[this.dustIdx % this.maxDust];
    this.dustIdx++;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.28;
    p.y = y + 0.08;
    p.z = z + (Math.random() - 0.5) * 0.28;
    p.vx = (Math.random() - 0.5) * 1.6;
    p.vy = 0.8 + Math.random() * 1.4 * intensity;
    p.vz = (Math.random() - 0.5) * 1.6;
    p.maxLife = 0.45 + Math.random() * 0.35;
    p.life = p.maxLife;
    p.size = 0.2 + Math.random() * 0.26 * intensity;

    if (surface === 'dirt') p.color.setHex(0xb38a5e);
    else if (surface === 'sand') p.color.setHex(0xd8c38d);
    else if (surface === 'grass') p.color.setHex(0x6e8c54);
    else p.color.setHex(0xd9dee5);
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
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy *= 0.94;
      const ratio = p.life / p.maxLife;
      const s = p.size * (1.8 - ratio * 0.8);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 2, p.life * 1.5, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, _dummy.matrix);
      this.dustMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.dustMesh.instanceMatrix.needsUpdate = true;
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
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

    // Dynamic brake & reverse light emissive intensity
    const braking = s.brakeSmooth > 0.1 || this.keys.has('Space') || this.touchInputs.handbrake;
    this.carRig.brakeLightsMat.emissiveIntensity = braking ? 2.4 : this.headlightsOn ? 0.65 : 0.18;
    this.carRig.reverseLightsMat.emissiveIntensity = s.gear === -1 ? 2.2 : 0.0;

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
      // Offset look target slightly to camera-left on the Home Menu so the car sits cleanly in the right spotlight
      if (!this.running) {
        const camRightX = Math.cos(this.orbitYaw);
        const camRightZ = -Math.sin(this.orbitYaw);
        const isWide = this.camera.aspect >= 1.2;
        const shift = isWide ? -1.85 : 0;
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
    if (id === 'crate_smash') {
      return this.world.getNearestMissionCrate(s.x, s.z);
    }
    if (id === 'sky_jumps') {
      return this.world.getNearestRamp(s.x, s.z);
    }
    const cps = id === 'ridge_sprint' ? this.world.sprintCheckpoints : this.world.circuitCheckpoints;
    if (cps.length === 0) return null;
    const cp = cps[Math.min(cps.length - 1, Math.max(0, s.checkpointIndex))];
    return { x: cp.x, z: cp.z };
  }

  private completeMission() {
    if (this.missionState.status !== 'active') return;
    this.missionState.status = 'completed';
    const best = saveMissionBestTime(this.missionState.id, this.missionState.elapsedMs);
    this.missionState.bestMs = best;
    this.missionState.message = `Completed ${MISSION_DEFS[this.missionState.id].name}!`;
    this.audio.playMissionComplete();
    this.emitTelemetry();
  }

  private failMission() {
    if (this.missionState.status !== 'active') return;
    this.missionState.status = 'failed';
    this.missionState.timeLeftMs = 0;
    this.missionState.message = 'Time expired! Try again.';
    this.audio.playMissionFail();
    this.emitTelemetry();
  }

  private emitTelemetry() {
    const s = this.state;
    const spec = VEHICLE_SPECS[this.vehicleId];
    const gearLabel = s.gear === -1 ? 'R' : s.gear === 0 ? 'N' : String(s.gear);
    const activeCps = this.getCheckpoints(this.missionState.id);

    this.callbacks.onTelemetry({
      speedKmh: s.speedKmh,
      rpm: s.rpm,
      redlineRpm: spec.redlineRpm,
      maxRpm: spec.maxRpm,
      gear: s.gear,
      gearLabel,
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
              (this.missionState.id === 'grand_lap' || this.missionState.id === 'ridge_sprint') &&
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
      );
      this.physicsAccum -= fixedDt;
    }

    if (this.running && this.missionState.status === 'active') {
      this.missionState.elapsedMs += frameDt * 1000;
      if (this.missionState.timeLeftMs !== null) {
        this.missionState.timeLeftMs -= frameDt * 1000;
        if (this.missionState.timeLeftMs <= 0) {
          this.failMission();
        }
      }
    }

    this.currentTarget = this.computeTargetPos();
    this.world.updateMissionVisuals(this.missionState.id, this.state.checkpointIndex, this.elapsed);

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

    this.updateDust(frameDt);
    this.syncVehicleVisuals();
    this.updateCamera(frameDt);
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

    this.audio.dispose();
    this.carRig?.dispose();
    this.world?.dispose();
    this.textures?.dispose();
    this.dustMesh?.geometry.dispose();
    (this.dustMesh?.material as THREE.Material | undefined)?.dispose();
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
