import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowUpFromLine, Minus, Plus, Volume2, VolumeX } from 'lucide-react';
import { playPlatePinSound, playStackClankSound } from '../utils/gymAudio';

export type Apparatus3DMode = 'STACK' | 'BARBELL' | 'DUMBBELL';

interface WeightStack3DProps {
  weightKg: number;
  exerciseName: string;
  weightStepKg?: number;
  defaultApparatusMode?: Apparatus3DMode;
  liftTrigger?: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onAdjustWeight?: (deltaKg: number) => void;
}

const TOTAL_PLATES = 20;
const PLATE_HEIGHT = 0.068;
const PLATE_GAP = 0.012;
const PLATE_PITCH = PLATE_HEIGHT + PLATE_GAP;
const STACK_BOTTOM_Y = 0.16;

const BARBELL_PLATE_DENOMS = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

function decomposeBarbellPlatesPerSide(totalKg: number): number[] {
  const perSide = Math.max(0, (totalKg - 20) / 2);
  let rem = perSide;
  const result: number[] = [];
  for (const denom of BARBELL_PLATE_DENOMS) {
    while (rem + 0.01 >= denom && result.length < 7) {
      result.push(denom);
      rem -= denom;
    }
  }
  return result;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function WeightStack3D({
  weightKg,
  exerciseName,
  weightStepKg = 5,
  defaultApparatusMode = 'STACK',
  liftTrigger = 0,
  isMuted,
  onToggleMute,
  onAdjustWeight,
}: WeightStack3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hasWebGL, setHasWebGL] = useState(true);
  const [apparatusMode, setApparatusMode] = useState<Apparatus3DMode>(defaultApparatusMode);
  const [stackPlateKg, setStackPlateKg] = useState<number>(5);

  useEffect(() => {
    setApparatusMode(defaultApparatusMode);
  }, [defaultApparatusMode]);

  const effectiveWeight = Math.max(0, weightKg);
  const clampedPlates = Math.max(
    1,
    Math.min(TOTAL_PLATES, Math.round(Math.max(stackPlateKg, effectiveWeight) / stackPlateKg)),
  );
  const residualKg =
    apparatusMode === 'STACK'
      ? Math.round((effectiveWeight - clampedPlates * stackPlateKg) * 100) / 100
      : 0;
  const hasMicroOverload =
    effectiveWeight > TOTAL_PLATES * stackPlateKg || Math.abs(residualKg) >= 0.5;

  const barbellPlatesPerSide = useMemo(
    () => decomposeBarbellPlatesPerSide(effectiveWeight),
    [effectiveWeight],
  );

  const targetStateRef = useRef({
    apparatusMode,
    engagedCount: clampedPlates,
    hasOverload: hasMicroOverload,
    barbellPlates: barbellPlatesPerSide,
    dumbbellWeightKg: effectiveWeight,
    liftPulse: 0,
    pinOutAmount: 0,
  });

  const requestRenderRef = useRef<(() => void) | null>(null);
  const prevWeightRef = useRef<number>(effectiveWeight);
  const prevTriggerRef = useRef<number>(liftTrigger);

  useEffect(() => {
    const prevW = prevWeightRef.current;
    targetStateRef.current.apparatusMode = apparatusMode;
    targetStateRef.current.engagedCount = clampedPlates;
    targetStateRef.current.hasOverload = hasMicroOverload;
    targetStateRef.current.barbellPlates = barbellPlatesPerSide;
    targetStateRef.current.dumbbellWeightKg = effectiveWeight;
    if (prevW !== effectiveWeight) {
      prevWeightRef.current = effectiveWeight;
      targetStateRef.current.pinOutAmount = 1;
      targetStateRef.current.liftPulse = effectiveWeight > prevW ? 0.14 : 0.05;
    }
    requestRenderRef.current?.();
  }, [apparatusMode, effectiveWeight, clampedPlates, hasMicroOverload, barbellPlatesPerSide]);

  useEffect(() => {
    if (prevTriggerRef.current !== liftTrigger) {
      prevTriggerRef.current = liftTrigger;
      targetStateRef.current.liftPulse = 0.24;
      requestRenderRef.current?.();
    }
  }, [liftTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setHasWebGL(false);
      return;
    }

    const initialW = container.clientWidth || 420;
    const initialH = container.clientHeight || 300;
    renderer.setSize(initialW, initialH);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    let lastCanvasW = initialW;
    let lastCanvasH = initialH;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setHasWebGL(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(34, initialW / initialH, 0.1, 40);
    camera.position.set(1.58, 1.32, 2.24);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.88, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.35;
    controls.maxDistance = 3.8;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#d4e4ff', '#18181b', 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8ed', 2.1);
    keyLight.position.set(2.5, 4.2, 2.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#f472b6', 1.25);
    rimLight.position.set(-2.4, 2.2, -1.8);
    scene.add(rimLight);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const floorShadowTex = createContactShadowTexture();
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: floorShadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const frameMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e2026',
        metalness: 0.72,
        roughness: 0.42,
      }),
    );
    const rubberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#111215',
        metalness: 0.08,
        roughness: 0.88,
      }),
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e4e4e7',
        metalness: 0.94,
        roughness: 0.12,
      }),
    );
    const cableMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a1a1aa',
        metalness: 0.85,
        roughness: 0.25,
      }),
    );
    const plateRestMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#27272a',
        metalness: 0.58,
        roughness: 0.52,
      }),
    );
    const plateEngagedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#27272e',
        metalness: 0.78,
        roughness: 0.34,
        emissive: new THREE.Color('#831843'),
        emissiveIntensity: 0.32,
      }),
    );
    const overloadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f4f4f5',
        metalness: 0.8,
        roughness: 0.22,
      }),
    );
    const pinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ec4899',
        metalness: 0.52,
        roughness: 0.22,
        emissive: new THREE.Color('#db2777'),
        emissiveIntensity: 0.55,
      }),
    );
    const platePinkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#db2777',
        metalness: 0.35,
        roughness: 0.45,
      }),
    );
    const plateWhiteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f4f4f5',
        metalness: 0.25,
        roughness: 0.48,
      }),
    );

    const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 1.5)), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.002;
    scene.add(shadowDisc);

    // ==================== 1. STACK MACHINE GROUP ====================
    const machineGroup = new THREE.Group();
    scene.add(machineGroup);

    const basePad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.04, 0.54)), rubberMat);
    basePad.position.y = 0.02;
    basePad.receiveShadow = !isSoftwareGl;
    machineGroup.add(basePad);

    const stackTopY = STACK_BOTTOM_Y + TOTAL_PLATES * PLATE_PITCH + 0.36;
    const frameHeight = stackTopY + 0.08;
    const uprightGeo = trackGeo(new THREE.BoxGeometry(0.065, frameHeight, 0.065));

    [-0.41, 0.41].forEach((x) => {
      const upright = new THREE.Mesh(uprightGeo, frameMat);
      upright.position.set(x, frameHeight / 2, 0);
      upright.castShadow = !isSoftwareGl;
      machineGroup.add(upright);
    });

    const topBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.075, 0.14)), frameMat);
    topBeam.position.set(0, frameHeight + 0.02, 0);
    machineGroup.add(topBeam);

    const bumperGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 16));
    [-0.17, 0.17].forEach((x) => {
      const bumper = new THREE.Mesh(bumperGeo, rubberMat);
      bumper.position.set(x, 0.1, 0);
      machineGroup.add(bumper);
    });

    const rodHeight = frameHeight - 0.04;
    const rodGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, rodHeight, 14));
    [-0.17, 0.17].forEach((x) => {
      const rod = new THREE.Mesh(rodGeo, chromeMat);
      rod.position.set(x, 0.04 + rodHeight / 2, 0);
      machineGroup.add(rod);
    });

    const pulleyGroup = new THREE.Group();
    pulleyGroup.position.set(0, frameHeight - 0.07, 0);
    const pulleyWheel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.036, 24)),
      chromeMat,
    );
    pulleyWheel.rotation.z = Math.PI / 2;
    pulleyGroup.add(pulleyWheel);
    const pulleyGroove = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.108, 0.01, 10, 24)),
      frameMat,
    );
    pulleyGroove.rotation.y = Math.PI / 2;
    pulleyGroup.add(pulleyGroove);
    machineGroup.add(pulleyGroup);

    const stemGroup = new THREE.Group();
    machineGroup.add(stemGroup);

    const headPlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.052, 0.23)),
      frameMat,
    );
    const headBaseY = STACK_BOTTOM_Y + TOTAL_PLATES * PLATE_PITCH + 0.028;
    headPlate.position.set(0, headBaseY, 0);
    stemGroup.add(headPlate);

    const overloadPlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.19)),
      overloadMat,
    );
    overloadPlate.position.set(0, headBaseY + 0.048, 0);
    overloadPlate.visible = hasMicroOverload;
    stemGroup.add(overloadPlate);

    const stemBar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.014, TOTAL_PLATES * PLATE_PITCH, 12)),
      chromeMat,
    );
    stemBar.position.set(0, STACK_BOTTOM_Y + (TOTAL_PLATES * PLATE_PITCH) / 2, 0);
    stemGroup.add(stemBar);

    const cableMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.36, 8)),
      cableMat,
    );
    cableMesh.position.set(0, headBaseY + 0.18, 0);
    machineGroup.add(cableMesh);

    const plateGeo = trackGeo(new THREE.BoxGeometry(0.58, PLATE_HEIGHT, 0.24));
    const slotGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.246, 12));
    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.06, PLATE_HEIGHT * 0.55, 0.246));

    const plateMeshes: THREE.Group[] = [];
    const plateMainBodies: THREE.Mesh[] = [];
    const plateRestY: number[] = [];

    for (let i = 0; i < TOTAL_PLATES; i++) {
      const y = STACK_BOTTOM_Y + (TOTAL_PLATES - 1 - i) * PLATE_PITCH + PLATE_HEIGHT / 2;
      plateRestY.push(y);

      const plateGroup = new THREE.Group();
      plateGroup.position.set(0, y, 0);

      const body = new THREE.Mesh(plateGeo, plateRestMat);
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = !isSoftwareGl;
      plateGroup.add(body);
      plateMainBodies.push(body);

      const pinBushing = new THREE.Mesh(slotGeo, chromeMat);
      pinBushing.rotation.x = Math.PI / 2;
      plateGroup.add(pinBushing);

      if ((i + 1) % 2 === 0) {
        const stripe = new THREE.Mesh(stripeGeo, chromeMat);
        stripe.position.set(-0.22, 0, 0);
        plateGroup.add(stripe);
      }

      machineGroup.add(plateGroup);
      plateMeshes.push(plateGroup);
    }

    const pinGroup = new THREE.Group();
    const pinShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.27, 12)),
      chromeMat,
    );
    pinShaft.rotation.x = Math.PI / 2;
    pinShaft.position.z = 0.05;
    pinGroup.add(pinShaft);

    const pinHandle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.042, 16)),
      pinMat,
    );
    pinHandle.rotation.x = Math.PI / 2;
    pinHandle.position.z = 0.165;
    pinGroup.add(pinHandle);

    const pinCross = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.02, 0.02)),
      pinMat,
    );
    pinCross.position.z = 0.185;
    pinGroup.add(pinCross);

    machineGroup.add(pinGroup);

    // ==================== 2. OLYMPIC BARBELL GROUP ====================
    const barbellGroup = new THREE.Group();
    scene.add(barbellGroup);

    // Low rack uprights supporting barbell sleeves
    [-0.56, 0.56].forEach((x) => {
      const stand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.72, 0.12)), frameMat);
      stand.position.set(x, 0.36, 0);
      barbellGroup.add(stand);

      const rackCup = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.04, 0.14)), rubberMat);
      rackCup.position.set(x, 0.73, 0);
      barbellGroup.add(rackCup);
    });

    const barbellLiftGroup = new THREE.Group();
    barbellLiftGroup.position.set(0, 0.78, 0);
    barbellGroup.add(barbellLiftGroup);

    const barShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 1.24, 16)),
      chromeMat,
    );
    barShaft.rotation.z = Math.PI / 2;
    barbellLiftGroup.add(barShaft);

    [-0.64, 0.64].forEach((x) => {
      const flange = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 18)),
        chromeMat,
      );
      flange.rotation.z = Math.PI / 2;
      flange.position.x = x;
      barbellLiftGroup.add(flange);

      const sleeve = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.029, 0.029, 0.44, 18)),
        chromeMat,
      );
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.x = x > 0 ? x + 0.23 : x - 0.23;
      barbellLiftGroup.add(sleeve);
    });

    // Pool of up to 7 Olympic plate slots per side
    const olympicPlateGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.036, 28));
    const olympicHubGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16));
    const leftBarbellSlots: THREE.Group[] = [];
    const rightBarbellSlots: THREE.Group[] = [];
    const leftBarbellBodies: THREE.Mesh[] = [];
    const rightBarbellBodies: THREE.Mesh[] = [];

    for (let s = 0; s < 7; s++) {
      const xOff = 0.69 + s * 0.042;
      [
        { sign: -1, arr: leftBarbellSlots, bodies: leftBarbellBodies },
        { sign: 1, arr: rightBarbellSlots, bodies: rightBarbellBodies },
      ].forEach(({ sign, arr, bodies }) => {
        const pg = new THREE.Group();
        pg.position.set(sign * xOff, 0, 0);
        const disc = new THREE.Mesh(olympicPlateGeo, plateRestMat);
        disc.rotation.z = Math.PI / 2;
        pg.add(disc);
        const hub = new THREE.Mesh(olympicHubGeo, chromeMat);
        hub.rotation.z = Math.PI / 2;
        pg.add(hub);
        pg.visible = false;
        barbellLiftGroup.add(pg);
        arr.push(pg);
        bodies.push(disc);
      });
    }

    const leftCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 18)),
      pinMat,
    );
    leftCollar.rotation.z = Math.PI / 2;
    barbellLiftGroup.add(leftCollar);

    const rightCollar = leftCollar.clone();
    barbellLiftGroup.add(rightCollar);

    // ==================== 3. PAIR / HERO DUMBBELL GROUP ====================
    const dumbbellGroup = new THREE.Group();
    scene.add(dumbbellGroup);

    const dbPedestal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.52, 0.44)), frameMat);
    dbPedestal.position.set(0, 0.26, 0);
    dumbbellGroup.add(dbPedestal);

    const dbPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.04, 0.46)), rubberMat);
    dbPad.position.set(0, 0.54, 0);
    dumbbellGroup.add(dbPad);

    const dbLiftGroup = new THREE.Group();
    dbLiftGroup.position.set(0, 0.78, 0);
    dumbbellGroup.add(dbLiftGroup);

    const dbHandle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 16)),
      chromeMat,
    );
    dbHandle.rotation.z = Math.PI / 2;
    dbLiftGroup.add(dbHandle);

    const dbDiscGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.034, 8));
    const dbDiscGroupsL: THREE.Mesh[] = [];
    const dbDiscGroupsR: THREE.Mesh[] = [];
    for (let d = 0; d < 5; d++) {
      const dl = new THREE.Mesh(dbDiscGeo, d === 0 ? platePinkMat : plateRestMat);
      dl.rotation.z = Math.PI / 2;
      dl.position.x = -0.155 - d * 0.038;
      dbLiftGroup.add(dl);
      dbDiscGroupsL.push(dl);

      const dr = new THREE.Mesh(dbDiscGeo, d === 0 ? platePinkMat : plateRestMat);
      dr.rotation.z = Math.PI / 2;
      dr.position.x = 0.155 + d * 0.038;
      dbLiftGroup.add(dr);
      dbDiscGroupsR.push(dr);
    }

    const dbCapL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 16)), pinMat);
    dbCapL.rotation.z = Math.PI / 2;
    dbLiftGroup.add(dbCapL);
    const dbCapR = dbCapL.clone();
    dbLiftGroup.add(dbCapR);

    // Simulation state
    const sim = {
      pinY: plateRestY[Math.max(0, clampedPlates - 1)],
      pinZOffset: 0,
      liftY: 0,
    };

    let lastFrameMs = performance.now();
    let frameId = 0;
    let frameActive = false;
    let controlsActive = false;

    const updatePlateAppearance = (engagedCount: number) => {
      for (let i = 0; i < TOTAL_PLATES; i++) {
        plateMainBodies[i].material = i < engagedCount ? plateEngagedMat : plateRestMat;
      }
    };
    updatePlateAppearance(targetStateRef.current.engagedCount);

    const syncBarbellVisuals = (plates: number[], liftY: number) => {
      barbellLiftGroup.position.y = 0.78 + liftY;
      for (let s = 0; s < 7; s++) {
        const kg = plates[s];
        const lSlot = leftBarbellSlots[s];
        const rSlot = rightBarbellSlots[s];
        if (!kg) {
          lSlot.visible = false;
          rSlot.visible = false;
          continue;
        }
        lSlot.visible = true;
        rSlot.visible = true;
        const scaleR = kg >= 25 ? 1.04 : kg >= 20 ? 0.98 : kg >= 15 ? 0.88 : kg >= 10 ? 0.76 : kg >= 5 ? 0.62 : 0.48;
        lSlot.scale.set(1, scaleR, scaleR);
        rSlot.scale.set(1, scaleR, scaleR);
        const mat =
          kg >= 25 ? platePinkMat : kg >= 20 ? plateEngagedMat : kg >= 10 ? plateRestMat : plateWhiteMat;
        leftBarbellBodies[s].material = mat;
        rightBarbellBodies[s].material = mat;
      }
      const collarX = 0.69 + plates.length * 0.042 + 0.015;
      leftCollar.position.x = -collarX;
      rightCollar.position.x = collarX;
    };

    const syncDumbbellVisuals = (kg: number, liftY: number) => {
      dbLiftGroup.position.y = 0.78 + liftY;
      const discsPerSide = Math.max(1, Math.min(5, Math.round(Math.max(4, kg) / 6)));
      for (let d = 0; d < 5; d++) {
        const show = d < discsPerSide;
        dbDiscGroupsL[d].visible = show;
        dbDiscGroupsR[d].visible = show;
        const radiusScale = 0.78 + Math.min(0.32, (kg / 45) * 0.32) - d * 0.03;
        dbDiscGroupsL[d].scale.set(1, radiusScale, radiusScale);
        dbDiscGroupsR[d].scale.set(1, radiusScale, radiusScale);
      }
      const capOffset = 0.155 + discsPerSide * 0.038;
      dbCapL.position.x = -capOffset;
      dbCapR.position.x = capOffset;
    };

    const scheduleSoftwareAfterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    };

    const renderFrame = () => {
      frameActive = false;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const target = targetStateRef.current;

      machineGroup.visible = target.apparatusMode === 'STACK';
      barbellGroup.visible = target.apparatusMode === 'BARBELL';
      dumbbellGroup.visible = target.apparatusMode === 'DUMBBELL';

      updatePlateAppearance(target.engagedCount);
      overloadPlate.visible = target.hasOverload;

      const targetPinIdx = Math.max(0, Math.min(TOTAL_PLATES - 1, target.engagedCount - 1));
      const targetPinY = plateRestY[targetPinIdx];

      sim.pinY = THREE.MathUtils.damp(sim.pinY, targetPinY, 14, dt);

      if (target.pinOutAmount > 0.02) {
        const pinDist = Math.abs(sim.pinY - targetPinY);
        if (pinDist < 0.04) {
          target.pinOutAmount = 0;
        }
      }
      sim.pinZOffset = THREE.MathUtils.damp(sim.pinZOffset, target.pinOutAmount * 0.12, 16, dt);

      if (target.liftPulse > 0.001) {
        target.liftPulse = THREE.MathUtils.damp(target.liftPulse, 0, 5.2, dt);
        if (target.liftPulse < 0.002) target.liftPulse = 0;
      }
      sim.liftY = THREE.MathUtils.damp(sim.liftY, target.liftPulse, 14, dt);

      for (let i = 0; i < TOTAL_PLATES; i++) {
        const yOffset = i < target.engagedCount ? sim.liftY : 0;
        plateMeshes[i].position.y = plateRestY[i] + yOffset;
      }

      stemGroup.position.y = sim.liftY;
      pinGroup.position.set(0, sim.pinY + sim.liftY, sim.pinZOffset);
      pulleyGroup.rotation.x = sim.liftY * 9.5;

      const cableTopY = frameHeight - 0.07;
      const cableBottomY = headBaseY + sim.liftY;
      const cableLen = Math.max(0.06, cableTopY - cableBottomY);
      cableMesh.scale.y = cableLen / 0.36;
      cableMesh.position.y = cableBottomY + cableLen / 2;

      syncBarbellVisuals(target.barbellPlates, sim.liftY);
      syncDumbbellVisuals(target.dumbbellWeightKg, sim.liftY);

      controls.update();
      renderer.render(scene, camera);

      const isMoving =
        controlsActive ||
        Math.abs(sim.pinY - targetPinY) > 0.001 ||
        Math.abs(sim.pinZOffset) > 0.001 ||
        Math.abs(sim.liftY - target.liftPulse) > 0.001 ||
        target.liftPulse > 0.001;

      if (isMoving) {
        frameActive = true;
        if (isSoftwareGl) {
          scheduleSoftwareAfterDraw(renderFrame);
        } else {
          frameId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    const requestRender = () => {
      if (!frameActive) {
        frameActive = true;
        lastFrameMs = performance.now();
        frameId = window.requestAnimationFrame(renderFrame);
      }
    };
    requestRenderRef.current = requestRender;

    const onControlsStart = () => {
      controlsActive = true;
      requestRender();
    };
    const onControlsChange = () => {
      requestRender();
    };
    const onControlsEnd = () => {
      controlsActive = false;
      requestRender();
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);
    controls.addEventListener('end', onControlsEnd);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width < 10 || entry.contentRect.height < 10) continue;
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        if (w === lastCanvasW && h === lastCanvasH) continue;
        lastCanvasW = w;
        lastCanvasH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      requestRenderRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.removeEventListener('end', onControlsEnd);
      controls.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      floorShadowTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  const handleStep = (delta: number) => {
    if (!isMuted) {
      playPlatePinSound(Math.max(0, effectiveWeight + delta), delta >= 0 ? 'up' : 'down');
    }
    onAdjustWeight?.(delta);
  };

  const handleTestLift = () => {
    if (!isMuted) {
      playStackClankSound(effectiveWeight);
    }
    targetStateRef.current.liftPulse = 0.28;
    requestRenderRef.current?.();
  };

  const activeStepDisplay = apparatusMode === 'STACK' ? stackPlateKg : weightStepKg;

  return (
    <section
      aria-label="Интерактивный 3D-тренажёр отягощения"
      className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/90"
    >
      {/* Header metadata bar (outside WebGL canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-pink-400">
            {apparatusMode === 'STACK'
              ? 'Калиброванный 3D-стек'
              : apparatusMode === 'BARBELL'
                ? 'Олимпийский гриф 20 кг + диски'
                : 'Свободный вес (гантель)'}
          </p>
          <h3 className="truncate text-sm font-semibold text-white">{exerciseName}</h3>
        </div>
        <div className="flex items-baseline gap-2 font-mono-num">
          <span className="text-xl font-bold text-white" data-testid="stack-3d-weight">
            {effectiveWeight} кг
          </span>
          <span className="text-xs text-zinc-400">
            {apparatusMode === 'STACK'
              ? `· ${clampedPlates}×${stackPlateKg}кг${hasMicroOverload ? ' + догруз' : ''}`
              : apparatusMode === 'BARBELL'
                ? `· блинов ${barbellPlatesPerSide.length}×2`
                : '· сборная'}
          </span>
        </div>
      </div>

      {/* Mode & Stack Plate Calibration Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 bg-black/70 px-3 py-2 text-[11px]">
        <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-0.5">
          {(
            [
              { id: 'STACK', label: 'Стек' },
              { id: 'BARBELL', label: 'Штанга' },
              { id: 'DUMBBELL', label: 'Гантель' },
            ] as Array<{ id: Apparatus3DMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setApparatusMode(m.id)}
              className={`h-7 rounded-md px-2.5 font-medium transition-colors whitespace-nowrap ${
                apparatusMode === m.id
                  ? 'bg-pink-600 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {apparatusMode === 'STACK' && (
          <div className="flex items-center gap-1 font-mono-num text-zinc-400">
            <span>Шаг:</span>
            {[5, 7.5, 10].map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setStackPlateKg(step)}
                className={`h-7 rounded px-2 font-medium transition-colors ${
                  stackPlateKg === step
                    ? 'bg-white text-black'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {step}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Isolated empty WebGL container */}
      <div className="relative h-64 w-full bg-gradient-to-b from-black via-zinc-950 to-zinc-900">
        {hasWebGL ? (
          <div
            ref={mountRef}
            data-testid="weight-stack-canvas-host"
            data-apparatus-mode={apparatusMode}
            className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 p-4 text-center text-xs text-zinc-400">
            <span>WebGL недоступен — табличный режим отягощения</span>
            <span className="font-mono-num text-sm font-semibold text-white">
              {effectiveWeight} кг
            </span>
          </div>
        )}
      </div>

      {/* Bottom control dock */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 bg-black/90 px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStep(-activeStepDisplay)}
            aria-label="Снять плиту со стека"
            className="flex h-9 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Minus className="h-3.5 w-3.5" />
            <span className="font-mono-num">{activeStepDisplay} кг</span>
          </button>
          <button
            type="button"
            onClick={() => handleStep(activeStepDisplay)}
            aria-label="Подцепить плиту на стек"
            className="flex h-9 items-center gap-1 rounded-lg border border-pink-500/45 bg-pink-600/20 px-2.5 text-xs font-medium text-pink-300 hover:bg-pink-600/30"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="font-mono-num">{activeStepDisplay} кг</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTestLift}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <ArrowUpFromLine className="h-3.5 w-3.5 text-pink-400" />
            <span>Тест тяги</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Включить звук стека' : 'Выключить звук стека'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-white hover:bg-zinc-800"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-zinc-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-pink-400" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
