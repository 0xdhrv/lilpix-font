import { animate, createAnimatable, createTimeline, createTimer, spring, stagger } from 'animejs';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FOV, SHOTS, type Shot } from '../shots';
import { createDebris } from './debris';
import type { Data, Reading } from './reader';

/** A multimeter for feelings, with the lilpix robot as its display. */

export type Part = 'head' | 'mood' | 'energy' | 'control' | 'dial' | 'not' | 'very' | 'but';

const YELLOW = '#f7b200';
const PLATE = '#26262a';
const GRAPHITE = '#2d2c2d';
const RED = '#d5283f';
const GREEN = '#14934d';
const BLUE = '#2f56e0';

/** Font units: one costume pixel is 0.86 of the units the robot is drawn in. */
const PX = 0.86;
const HEAD = 0.42;
const HEAD_Y = 16.1;
const DEPTH = 12;
const FRONT = DEPTH / 2;
const BODY_Z = 2.5;
const PLATE_Z = BODY_Z + 0.16;
const BODY_Y = 6.3;

/** Each stop of the knob warms the meter by one, and it cools by this much a second. */
const COOLING = 6;
/** The heat it burns out at: a few seconds of steady, fast turning. */
const TOO_HOT = 60;

interface Options {
  canvas: HTMLCanvasElement;
  data: Data;
  /** Where the camera stands for each section, from the top of the page down. */
  shots: Shot[];
  /** The empty box in the page the meter should fill. */
  frame: () => DOMRect;
  /** Where the red probe touches down, in the window. Null parks it. */
  probe: () => { x: number; y: number } | null;
  onPress: (part: Part) => void;
  /** A finger landed on a part, or came off it again. */
  onTouch: (part: Part, down: boolean) => void;
  /** The knob went one stop round: 1 is clockwise. */
  onTurn: (way: 1 | -1) => void;
  /** The knob was turned too much and the meter burnt out. */
  onFry: () => void;
  /** The next meter lands. */
  onLand: () => void;
}

/** For what chases a target that never holds still: the pointer, a drag, the end
    of the line. It keeps its speed when the target moves. Anime.js moves the rest. */
class Spring {
  value: number; target: number; speed = 0;
  constructor(value: number, private stiffness = 120, private damping = 14) { this.value = this.target = value; }
  step(dt: number) {
    this.speed += (this.stiffness * (this.target - this.value) - this.damping * this.speed) * dt;
    this.value += this.speed * dt;
  }
  settle() { this.value = this.target; this.speed = 0; }
  get resting() { return Math.abs(this.speed) < 1e-3 && Math.abs(this.target - this.value) < 1e-3; }
}

let worked = 0;
/** Lets the page breathe between two steps of the build, once they have taken a frame's worth of time. */
async function pause() {
  if (performance.now() - worked < 10) return;
  const { scheduler } = window as unknown as { scheduler?: { yield?(): Promise<void> } };
  await (scheduler?.yield?.() ?? new Promise<void>((done) => { setTimeout(done); }));
  worked = performance.now();
}

/** Joins everything under `root` that shares a material and never moves on its own
    into one mesh each. What does move is in `loose` and stays apart. */
function join(root: THREE.Object3D, loose: Set<THREE.Object3D>) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const alike = new Map<string, THREE.Mesh[]>();
  const collect = (o: THREE.Object3D) => {
    for (const child of o.children) {
      if (loose.has(child) || !child.visible) continue;
      if (child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh)) {
        const key = `${(child.material as THREE.Material).uuid} ${child.castShadow}`;
        alike.set(key, [...(alike.get(key) ?? []), child]);
      }
      collect(child);
    }
  };
  collect(root);
  for (const meshes of alike.values()) {
    if (meshes.length < 2) continue;
    const joined = new THREE.Mesh(mergeGeometries(meshes.map(({ geometry, matrixWorld }) => {
      const g = geometry.clone().applyMatrix4(matrixWorld).applyMatrix4(home);
      if (!g.index) g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.getAttribute('position').count).map((_, i) => i), 1));
      return g;
    })), meshes[0]!.material);
    joined.castShadow = meshes[0]!.castShadow;
    joined.receiveShadow = true;
    for (const old of meshes) { old.removeFromParent(); old.geometry.dispose(); }
    root.add(joined);
  }
}

export async function createMeter({ canvas, data, shots, frame, probe, onPress, onTouch, onTurn, onFry, onLand }: Options) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Shadows are drawn again only when something that casts one has moved.
  renderer.shadowMap.autoUpdate = false;

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  /** Everything Anime.js moves. `hop` lifts the head, `spin` turns the dial on top of
      where it points, and the gauges and keys go by name. */
  const pose = { hop: 0, lids: 1, dial: 0, spin: 0, mood: 0, energy: 0, control: 0, not: 0, very: 0, but: 0,
    // For when it burns out: how black it is, how hard it shakes, how bright it flashes, how high up it is and how squashed.
    char: 0, rattle: 0, flash: 0, drop: 0, squash: 1 };

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  await pause();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);

  const key = new THREE.DirectionalLight('#fff6e8', 2.4);
  key.position.set(-13, 30, 22);
  key.target.position.set(0, 8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.05;
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 80 });
  const rim = new THREE.DirectionalLight('#cfe0ff', 1.1);
  rim.position.set(16, 14, -14);
  scene.add(key, key.target, rim);

  // ---- helpers ---------------------------------------------------------------
  const solid = (color: string, roughness = 0.5, metalness = 0, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...extra });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const block = (w: number, h: number, d: number, r: number, steps = 4) => new RoundedBoxGeometry(w, h, d, steps, r);
  const disc = (r: number, d: number, r2 = r, sides = 48) => new THREE.CylinderGeometry(r2, r, d, sides).rotateX(Math.PI / 2);
  const prints: THREE.Texture[] = [];
  /** Ink on a transparent sheet, laid a hair above a surface. */
  const print = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, parent: THREE.Object3D, x: number, y: number, z: number, density = 110) => {
    const sheet = document.createElement('canvas');
    sheet.width = Math.round(w * density); sheet.height = Math.round(h * density);
    const c = sheet.getContext('2d')!;
    c.scale(density, density); c.translate(w / 2, h / 2);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    draw(c);
    const map = new THREE.CanvasTexture(sheet);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    prints.push(map);
    const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), x, y, z, parent);
    m.castShadow = false;
    return m;
  };
  const sans = (size: number, weight = 600) => `${weight} ${size}px "Geist Variable", sans-serif`;
  const pixel = (size: number) => `${size}px "Lilpix Feels"`;

  const metal = solid('#b9bcc2', 0.28, 1);
  const rubber = solid('#1b1b1e', 0.82);
  const ink = solid('#070708', 0.6);

  const rig = new THREE.Group();
  scene.add(rig);

  // ---- body ------------------------------------------------------------------
  const body = new THREE.Group();
  body.position.y = BODY_Y;
  rig.add(body);
  const holster = solid(YELLOW, 0.42, 0, { clearcoat: 0.35, clearcoatRoughness: 0.45 });
  mesh(block(11.8, 11.4, 5, 0.85, 8), holster, 0, 0, 0, body);
  // The grips down each side, and the seam between the two halves of the shell.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) mesh(block(0.3, 0.32, 3.1, 0.12), rubber, side * 5.88, 2.4 - i * 0.6, 0.1, body);
    mesh(block(1.7, 0.6, 3.8, 0.25), rubber, side * 3.7, -5.85, 0, body);
  }
  const seam = new THREE.Shape(), sw = 11.83 / 2, sh = 11.43 / 2, sr = 0.86;
  seam.moveTo(-sw + sr, -sh);
  seam.absarc(sw - sr, -sh + sr, sr, -Math.PI / 2, 0, false);
  seam.absarc(sw - sr, sh - sr, sr, 0, Math.PI / 2, false);
  seam.absarc(-sw + sr, sh - sr, sr, Math.PI / 2, Math.PI, false);
  seam.absarc(-sw + sr, -sh + sr, sr, Math.PI, Math.PI * 1.5, false);
  mesh(new THREE.ExtrudeGeometry(seam, { depth: 0.07, bevelEnabled: false, curveSegments: 12 }), solid('#a87804', 0.7), 0, 0, -1.6, body);
  mesh(block(10.4, 10, 0.5, 0.24, 6), solid(PLATE, 0.58, 0, { clearcoat: 0.15, clearcoatRoughness: 0.6 }), 0, 0, BODY_Z - 0.09, body);

  for (const [x, y, turn] of [[-4.82, 4.62, 0.4], [4.82, 4.62, 1.1], [-4.82, -4.62, 2], [4.82, -4.62, 0.1]] as const) {
    mesh(disc(0.19, 0.08), metal, x, y, PLATE_Z + 0.03, body);
    const slot = mesh(new THREE.BoxGeometry(0.28, 0.05, 0.03), ink, x, y, PLATE_Z + 0.065, body);
    slot.rotation.z = turn;
  }

  await pause();

  // ---- gauges ----------------------------------------------------------------
  const GAUGES = { mood: ['bad', 'good'], energy: ['calm', 'loud'], control: ['small', 'in charge'] } as const;
  type Gauge = keyof typeof GAUGES;
  const SWEEP = 0.82;
  const paper = new THREE.MeshStandardMaterial({ color: '#fbf3da', roughness: 0.8, emissive: '#ffdf9a', emissiveIntensity: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.04, transparent: true, opacity: 0.09, depthWrite: false, clearcoat: 1, envMapIntensity: 1.6 });
  const hits: THREE.Object3D[] = [];
  const parts = new Map<THREE.Object3D, Part>();
  const hit = (part: Part, w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
    m.position.set(x, y, z);
    m.visible = false;
    parent.add(m); hits.push(m); parts.set(m, part);
  };

  const needles = {} as Record<Gauge, THREE.Object3D>;
  (Object.keys(GAUGES) as Gauge[]).forEach((name, i) => {
    const g = new THREE.Group();
    g.position.set((i - 1) * 3.28, 3.05, PLATE_Z);
    body.add(g);
    mesh(block(3.08, 2.66, 0.44, 0.2), rubber, 0, 0, 0.1, g);
    mesh(block(2.72, 2.3, 0.1, 0.05), paper, 0, 0, 0.3, g);
    const R = 1.45, low = -0.92;
    print(2.72, 2.3, (c) => {
      c.lineCap = 'butt';
      const arc = (r: number, a: number, b: number, w: number, color: string) => {
        c.beginPath(); c.lineWidth = w; c.strokeStyle = color;
        c.arc(0, -low, r, a - Math.PI / 2, b - Math.PI / 2); c.stroke();
      };
      const [from, to] = name === 'mood' ? [RED, GREEN] : ['#1d1c1a', '#1d1c1a'];
      arc(R + 0.1, -SWEEP, 0, 0.055, from);
      arc(R + 0.1, 0, SWEEP, 0.055, to);
      if (name === 'energy') arc(R + 0.1, SWEEP * 0.5, SWEEP, 0.13, RED);
      for (let n = -8; n <= 8; n++) {
        const a = (n / 8) * SWEEP, long = n % 4 === 0;
        c.save(); c.translate(0, -low); c.rotate(a);
        c.fillStyle = '#1d1c1a';
        c.fillRect(-0.017, -(R + 0.07), 0.034, long ? 0.24 : 0.12);
        if (long) { c.font = sans(0.21, 600); c.fillText(String(Math.abs(n)), 0, -(R + 0.27)); }
        c.restore();
      }
      c.fillStyle = '#1d1c1a';
      c.font = sans(0.27, 700); c.fillText(name, 0, 0.12);
      c.font = sans(0.19, 600);
      c.textAlign = 'left'; c.fillText(GAUGES[name][0], -1.2, 0.98);
      c.textAlign = 'right'; c.fillText(GAUGES[name][1], 1.2, 0.98);
    }, g, 0, 0, 0.36, 190);
    const arm = new THREE.Group();
    arm.position.set(0, low, 0.42);
    g.add(arm);
    mesh(new THREE.BoxGeometry(0.045, R + 0.1, 0.02), solid('#c51f30', 0.5), 0, (R + 0.1) / 2, 0, arm);
    mesh(disc(0.17, 0.12, 0.17, 24), rubber, 0, low, 0.43, g);
    const cover = mesh(block(2.72, 2.3, 0.05, 0.02), glass, 0, 0, 0.55, g);
    cover.castShadow = false;
    needles[name] = arm;
    hit(name, 3.08, 2.66, 0.8, 0, 0, 0.3, g);
  });

  await pause();

  // ---- name strip ------------------------------------------------------------
  print(10, 0.7, (c) => {
    c.fillStyle = '#f3f1ea';
    c.textAlign = 'left'; c.font = pixel(0.4); 
    // Set letter by letter: the font knows the word “lilpix” and would tint it.
    let x = -4.75;
    for (const letter of 'lilpix feels') { c.fillText(letter, x, 0.02); x += c.measureText(letter).width; }
  }, body, 0, 1.18, PLATE_Z + 0.012, 130);

  // ---- topic dial ------------------------------------------------------------
  const stops = ['', ...Object.keys(data.topics)];
  const stopAngle = (topic: string | null) => (stops.indexOf(topic ?? '') / stops.length) * Math.PI * 2;
  const DIAL = [-1.95, -2.0] as const;
  print(5.9, 5.9, (c) => {
    stops.forEach((name, i) => {
      const a = (i / stops.length) * 360, flip = a > 180;
      c.save();
      c.rotate(((a - 90) * Math.PI) / 180);
      c.fillStyle = name ? '#f3f1ea' : YELLOW;
      c.fillRect(1.72, -0.018, 0.12, 0.036);
      c.translate(1.93, 0);
      if (flip) c.rotate(Math.PI);
      c.textAlign = flip ? 'right' : 'left';
      c.font = sans(0.255, name ? 550 : 700);
      c.fillText(name || 'any', 0, 0.01);
      c.restore();
    });
  }, body, DIAL[0], DIAL[1], PLATE_Z + 0.012, 190);
  const dial = new THREE.Group();
  dial.position.set(DIAL[0], DIAL[1], PLATE_Z);
  body.add(dial);
  mesh(disc(1.6, 0.14, 1.52, 72), rubber, 0, 0, 0.07, dial);
  const hot = { emissive: '#ff3c00', emissiveIntensity: 0 };
  const knob = [solid('#34343a', 0.5, 0, hot), solid(YELLOW, 0.4, 0, { clearcoat: 0.4, ...hot })] as const;
  mesh(disc(1.42, 0.55, 1.34, 72), knob[0], 0, 0, 0.36, dial);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    mesh(new THREE.BoxGeometry(0.09, 0.07, 0.42), rubber, Math.sin(a) * 1.4, Math.cos(a) * 1.4, 0.36, dial).rotation.z = -a;
  }
  mesh(block(0.62, 2.62, 0.6, 0.2), knob[1], 0, 0, 0.78, dial);
  mesh(new THREE.BoxGeometry(0.09, 0.8, 0.02), ink, 0, 0.78, 1.085, dial);
  hit('dial', 3.4, 3.4, 1.4, 0, 0, 0.6, dial);
  // The case itself does nothing when pressed, but it is part of what the wheel can turn over.
  const bulk = new THREE.Mesh(new THREE.BoxGeometry(11.8, 11.4, 5), new THREE.MeshBasicMaterial());
  bulk.visible = false;
  body.add(bulk);

  await pause();

  // ---- not, very, but --------------------------------------------------------
  const keys = {} as Record<'not' | 'very' | 'but', THREE.Group>;
  ([['not', RED], ['very', GREEN], ['but', BLUE]] as const).forEach(([name, color], i) => {
    const y = 0.02 - i * 1.32;
    mesh(block(2.5, 1.2, 0.2, 0.09), ink, 3.35, y, PLATE_Z, body);
    const cap = new THREE.Group();
    cap.position.set(3.35, y, PLATE_Z);
    body.add(cap);
    mesh(block(2.28, 0.98, 0.62, 0.17, 6), solid(color, 0.38, 0, { clearcoat: 0.5, clearcoatRoughness: 0.3 }), 0, 0, 0.36, cap);
    // A space inside each word would change what it says, so the ink is set plain.
    print(2.1, 0.8, (c) => { c.fillStyle = '#fff'; c.font = pixel(0.62); c.fontKerning = 'none'; c.fillText(name, 0.03, name === 'very' ? 0.02 : 0.06); }, cap, 0, 0, 0.677, 170);
    keys[name] = cap;
    hit(name, 2.5, 1.2, 1, 3.35, y, PLATE_Z + 0.4, body);
  });

  // ---- sockets ---------------------------------------------------------------
  const socket = (x: number, color: string, label: string) => {
    mesh(new THREE.TorusGeometry(0.4, 0.1, 16, 40), solid(color, 0.4), x, -3.95, PLATE_Z + 0.03, body);
    mesh(disc(0.33, 0.04), ink, x, -3.95, PLATE_Z, body);
    print(1.2, 0.4, (c) => { c.fillStyle = '#f3f1ea'; c.font = sans(0.24, 600); c.textAlign = 'right'; c.fillText(label, 0.55, 0); }, body, x - 1.15, -3.95, PLATE_Z + 0.012, 170);
    mesh(disc(0.27, 0.9, 0.24, 28), solid(color, 0.5), x, -3.95, PLATE_Z + 0.42, body);
    mesh(disc(0.15, 0.5, 0.12, 20), solid(color, 0.5), x, -3.95, PLATE_Z + 1.05, body);
    return new THREE.Vector3(x, BODY_Y - 3.95, PLATE_Z + 1.25);
  };
  const redSocket = socket(2.7, RED, 'line');
  const blackSocket = socket(4, '#141416', '');

  // The black lead lies on the ground and runs back under the meter.
  const floorLead = new THREE.CatmullRomCurve3([
    blackSocket, new THREE.Vector3(4.1, 1.6, 5.4), new THREE.Vector3(4.9, 0.25, 6.6), new THREE.Vector3(7.2, 0.17, 6.4),
    new THREE.Vector3(9.3, 0.17, 3.6), new THREE.Vector3(8.4, 0.17, 0.6), new THREE.Vector3(5.4, 0.17, -0.4), new THREE.Vector3(1, 0.17, -0.6),
  ]);
  mesh(new THREE.TubeGeometry(floorLead, 160, 0.15, 10), rubber, 0, 0, 0, rig);

  await pause();

  // ---- probe -----------------------------------------------------------------
  const probeBody = new THREE.Group();
  scene.add(probeBody);
  const redRubber = solid(RED, 0.55);
  // Built tip first, so the group's origin is the point that touches the text.
  const along = (r1: number, r2: number, from: number, to: number, material: THREE.Material) =>
    mesh(new THREE.CylinderGeometry(r2, r1, to - from, 28), material, 0, (from + to) / 2, 0, probeBody);
  along(0.02, 0.09, 0, 0.9, metal);
  along(0.09, 0.09, 0.9, 1.3, metal);
  along(0.2, 0.24, 1.3, 1.75, redRubber);
  along(0.44, 0.44, 1.75, 1.92, redRubber);
  along(0.27, 0.32, 1.92, 4.7, redRubber);
  for (let i = 0; i < 6; i++) along(0.325, 0.33, 2.3 + i * 0.24, 2.4 + i * 0.24, rubber);
  along(0.32, 0.15, 4.7, 5.3, redRubber);
  const LEAD_STEPS = 56, LEAD_SIDES = 10;
  const lead = mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), LEAD_STEPS, 0.15, LEAD_SIDES), redRubber, 0, 0, 0, scene);
  lead.frustumCulled = false;
  const tip = [new Spring(0, 90, 15), new Spring(0, 90, 15), new Spring(0, 90, 15)] as const;
  let probePlaced = false;

  await pause();

  // ---- neck and head ---------------------------------------------------------
  for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(1.5, 0.17, 12, 48).rotateX(Math.PI / 2), rubber, 0, 12.08 + i * 0.24, 0, rig);
  mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.2, 40), rubber, 0, 12.4, 0, rig);

  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  head.scale.setScalar(HEAD);
  rig.add(head);
  const shell = solid(GRAPHITE, 0.5, 0.05, { clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const ears = solid(GRAPHITE, 0.6);
  mesh(block(15.8, 15.8, DEPTH, 0.55, 5), shell, 0, 0, 0, head);
  mesh(block(17.7, 14, DEPTH - 1, 0.45, 5), ears, 0, 0, 0, head);
  for (const side of [-1, 1]) for (let i = -5; i <= 5; i++) mesh(new THREE.BoxGeometry(0.06, 6.7, 0.3), ink, side * 8.86, 0, i * 0.73, head);
  mesh(block(14.8, 10.4, 0.3, 0.14), ink, 0, -1.4, FRONT, head);
  const screen = solid('#08080a', 0.14, 0, { clearcoat: 1, clearcoatRoughness: 0.08 });
  mesh(block(14.2, 9.8, 0.3, 0.1), screen, 0, -1.4, FRONT + 0.06, head);
  hit('head', 17.7, 15.8, DEPTH + 1, 0, 0, 0, head);

  const leds = [-6.16, -3.5, -0.88].map((x) => {
    mesh(block(1.9, 1.9, 0.24, 0.1), ink, x, 6.2, FRONT + 0.02, head);
    const m = new THREE.MeshBasicMaterial({ toneMapped: false });
    mesh(block(1.15, 1.15, 0.2, 0.08), m, x, 6.2, FRONT + 0.1, head).castShadow = false;
    return m;
  });
  const glow = new THREE.PointLight('#fff', 0, 14, 1.8);
  glow.position.set(-1.4, 6.4 * HEAD + HEAD_Y, FRONT * HEAD + 1.2);
  rig.add(glow);

  const eyes = new THREE.InstancedMesh(new THREE.PlaneGeometry(PX, PX), new THREE.MeshBasicMaterial({ color: '#f6f6f6', toneMapped: false }), 13 * 9 * 2);
  eyes.frustumCulled = false;
  const gaze = new THREE.Group();
  gaze.position.set(0, -0.95, FRONT + 0.24);
  gaze.add(eyes);
  head.add(gaze);
  const place = new THREE.Object3D();
  const pixels = Array.from({ length: 13 * 9 * 2 }, () => ({ x: 0, y: 0, size: 1 }));
  function drawPixels() {
    place.rotation.set(0, 0, 0);
    for (let i = 0; i < eyes.count; i++) {
      const p = pixels[i]!;
      place.position.set(p.x, p.y, 0); place.scale.setScalar(p.size); place.updateMatrix();
      eyes.setMatrixAt(i, place.matrix);
    }
    eyes.instanceMatrix.needsUpdate = true;
    wake();
  }

  let faceName = '';
  function setFace(name: string) {
    if (name === faceName) return;
    faceName = name;
    const face = data.faces[name]!;
    const drawings: [number, string[]][] = face.wide ? [[0, face.wide]] : [[-2.58, face.left!], [2.58, face.right!]];
    let n = 0;
    for (const [x, rows] of drawings) {
      rows.forEach((row, r) => [...row].forEach((cell, col) => {
        if (cell !== '#') return;
        Object.assign(pixels[n++]!, { x: x + (col - (row.length - 1) / 2) * PX, y: ((rows.length - 1) / 2 - r) * PX, size: 1 });
      }));
    }
    eyes.count = n;
    drawPixels();
    face.leds.forEach((c, i) => leds[i]!.color.set(c));
    glow.color.set(face.leds[1]!);
    // The face comes on from the middle of the screen outward.
    if (!still.matches) animate(pixels.slice(0, n), { size: { from: 0.2, to: 1 }, duration: 200, ease: 'out(3)', delay: stagger([0, 140], { from: 'center' }), onUpdate: drawPixels });
  }

  // ---- costumes --------------------------------------------------------------
  const outfit = new THREE.Group();
  head.add(outfit);
  const cloth = new Map(Object.entries(data.cloth).map(([k, c]) => [k, solid(c, 0.72)]));
  const voxel = new THREE.BoxGeometry(1, 1, 1);
  let costumeName: string | null = null;

  /** Costumes are flat pixel art. Each unbroken run of pixels in a row is turned
      on its own axis, so a crown gets round and two horns stay two horns. */
  function dress(name: string | null) {
    if (name === costumeName) return;
    costumeName = name;
    outfit.traverse((child) => { if (child instanceof THREE.InstancedMesh) child.dispose(); });
    outfit.clear();
    const c = name ? data.costumes[name]! : null;
    shade = true;
    shell.color.set(c?.shell ?? GRAPHITE);
    ears.color.set(c?.shell ?? GRAPHITE).multiplyScalar(c ? 0.72 : 1);
    screen.color.set(c?.screen ?? '#08080a');
    if (!c) return;
    let boxes = new Map<string, { x: number; y: number; d: number }[]>();
    const add = (cell: string, x: number, y: number, d: number) => {
      if (!boxes.has(cell)) boxes.set(cell, []);
      boxes.get(cell)!.push({ x, y, d });
    };
    c.rows.forEach((row, r) => {
      boxes = new Map();
      const y = 7.9 + (c.rows.length - 1 - r - c.over + 0.5) * PX;
      const onHead = c.rows.length - 1 - r < c.over;
      for (const run of row.matchAll(/[^.]+/g)) {
        const w = run[0].length, middle = (w - 1) / 2;
        [...run[0]].forEach((cell, i) => {
          const round = Math.sqrt(Math.max(0, (w / 2) ** 2 - (i - middle) ** 2)) * 2;
          const d = onHead ? DEPTH / PX + 1.4 : Math.min(13, Math.max(1, Math.round(round * 0.86)));
          add(cell, (run.index + i - (row.length - 1) / 2) * PX, y, d);
        });
      }
      const layer = new THREE.Group();
      for (const [cell, list] of boxes) {
        const m = new THREE.InstancedMesh(voxel, cloth.get(cell)!, list.length);
        m.castShadow = m.receiveShadow = true;
        list.forEach(({ x, y, d }, i) => {
          place.position.set(x, y, 0); place.rotation.set(0, 0, 0); place.scale.set(PX, PX, d * PX); place.updateMatrix();
          m.setMatrixAt(i, place.matrix);
        });
        layer.add(m);
      }
      outfit.add(layer);
    });
    // The costume lands a layer at a time, bottom one first.
    if (!still.matches) animate(outfit.children.map((l) => l.position), { y: { from: 7, to: 0 }, ease: spring({ bounce: 0.28, duration: 300 }), delay: stagger(34, { from: 'last' }), onUpdate: () => { shade = true; wake(); } });
  }

  // ---- ground ----------------------------------------------------------------
  const ground = mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }), 0, 0, 0);
  ground.castShadow = false;

  const debris = createDebris(scene);
  /** How bright the gauges and the lights on the head are with this theme. */
  const lamps = { paper: 0.1, glow: 4 };

  function light() {
    const dark = document.documentElement.dataset.theme === 'dark';
    scene.environmentIntensity = dark ? 0.34 : 0.5;
    key.intensity = dark ? 1.5 : 1.9;
    rim.intensity = dark ? 2.4 : 1;
    lamps.paper = dark ? 0.62 : 0.1;
    (ground.material as THREE.ShadowMaterial).opacity = dark ? 0.55 : 0.2;
    lamps.glow = dark ? 9 : 4;
    dirty = shade = true;
  }

  // Drawn part by part this takes some three hundred calls a frame.
  await pause();
  const loose = new Set<THREE.Object3D>([dial, head, gaze, outfit, ...Object.values(needles), ...Object.values(keys)]);
  for (const part of [rig, probeBody, ...loose]) if (part !== gaze && part !== outfit) { join(part, loose); await pause(); }

  // ---- movement --------------------------------------------------------------
  const stand = (name: Shot) => { const { at: [x, y, z], w, h, yaw, pitch } = SHOTS[name]; return { x, y, z, w, h, yaw, pitch }; };
  const view = stand(shots[0]!);
  /** The camera's way down the page: a second for each step to the next section. Scrolling plays it. */
  const path = createTimeline({ autoplay: false, defaults: { duration: 1000, ease: 'inOut(2)' } });
  shots.slice(1).forEach((name, i) => {
    const a = stand(shots[i]!), b = stand(name);
    path.add(view, {
      x: { from: a.x, to: b.x }, y: { from: a.y, to: b.y }, z: { from: a.z, to: b.z }, w: { from: a.w, to: b.w }, h: { from: a.h, to: b.h },
      yaw: { from: a.yaw, to: b.yaw }, pitch: { from: a.pitch, to: b.pitch },
    }, i * 1000);
  });
  const walk = { step: 0 };
  const stroll = createAnimatable(walk, { step: { duration: 420, ease: 'out(3)' } });
  let walked = -1, section = 0;
  const orbit = { yaw: new Spring(0, 60, 14), pitch: new Spring(0, 60, 14) };
  const nod = { x: new Spring(0, 60, 9), y: new Spring(0, 60, 11), z: new Spring(0, 60, 8) };
  const look = { x: new Spring(0, 90, 16), y: new Spring(0, 90, 16) };
  const springs = [
    ...Object.values(orbit), ...Object.values(nod), ...Object.values(look), ...tip,
  ];
  const tilt = { mood: 0 };
  let dirty = true, shade = true, open = false, running = false, visible = true, last = 0;
  let scores = { mood: 0, energy: 0, control: 0 };
  let greeting: ReturnType<typeof createTimeline> | null = null;
  let drawn: number[] = [];
  let size = { w: 0, h: 0 };
  /** The page's empty box, measured from the canvas. Both stick together, so only a resize changes it. */
  let room = { x: 0, y: 0, w: 1, h: 1 };
  let sharpness = Math.min(devicePixelRatio, 2), late = 0, timed = 0;

  /** Walks the camera to a point on the path: 1.5 is halfway from the second section to the third. */
  function walkTo(step: number, now = false) {
    // Without motion the camera cuts from one section to the next.
    if (still.matches) step = Math.round(step);
    if (Math.round(step) !== section) { section = Math.round(step); orbit.yaw.target = orbit.pitch.target = 0; }
    if (now || still.matches) walk.step = step;
    stroll.step!(step, now || still.matches ? 0 : 420);
  }

  const at = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const f = frame(), c = canvas.getBoundingClientRect();
    room = { x: f.left - c.left, y: f.top - c.top, w: f.width, h: f.height };
    dirty = true;
    if (w === size.w && h === size.h && renderer.getPixelRatio() === sharpness) return;
    size = { w, h };
    renderer.setPixelRatio(sharpness);
    renderer.setSize(w, h, false);
  }

  function aim() {
    const slope = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Far enough back that the shot fits the page's empty box, both ways.
    const distance = Math.max((view.h * size.h) / room.h, (view.w * size.h) / room.w) / slope;
    const yaw = view.yaw + orbit.yaw.value, pitch = view.pitch + orbit.pitch.value;
    at.set(view.x, view.y, view.z);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(at);
    camera.lookAt(at);
    camera.aspect = size.w / size.h;
    camera.setViewOffset(size.w, size.h, size.w / 2 - (room.x + room.w / 2), size.h / 2 - (room.y + room.h / 2), size.w, size.h);
    camera.updateMatrixWorld();
    return distance;
  }

  const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), handle = new THREE.Vector3(), end = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);

  function holdProbe(distance: number) {
    const target = probe();
    aimed = !!target;
    camera.matrixWorld.extractBasis(right, up, back);
    if (target) {
      const c = canvas.getBoundingClientRect();
      point.set(((target.x - c.left) / size.w) * 2 - 1, 1 - ((target.y - c.top) / size.h) * 2);
      ray.setFromCamera(point, camera);
      end.copy(ray.ray.direction).multiplyScalar(distance * 0.86).add(camera.position);
      handle.copy(right).multiplyScalar(0.62).addScaledVector(up, -0.7).addScaledVector(back, 0.35).normalize();
    } else {
      // Parked: lying on the ground in front of the meter.
      end.set(-7.4, 0.35, 7.2);
      handle.set(0.96, 0.01, -0.28).normalize();
    }
    tip[0].target = end.x; tip[1].target = end.y; tip[2].target = end.z;
    if (!probePlaced || still.matches) { tip.forEach((s) => s.settle()); lean.copy(handle); probePlaced = true; }
    lean.lerp(handle, still.matches ? 1 : 0.12).normalize();
    probeBody.position.set(tip[0].value, tip[1].value, tip[2].value);
    probeBody.quaternion.setFromUnitVectors(Y, lean);

    // A lead that hasn't moved keeps its shape.
    const now = [...probeBody.position.toArray(), ...lean.toArray(), ...rig.localToWorld(plug.copy(redSocket)).toArray()];
    const turning = lean.distanceTo(handle) > 1e-3;
    if (now.every((v, i) => Math.abs(v - held[i]!) < 1e-4)) return turning;
    held = now;
    shade = true;

    const start = probeBody.position.clone().addScaledVector(lean, 5.2);
    const reach = Math.max(3, start.distanceTo(plug) * 0.5);
    const a = start.clone().addScaledVector(lean, reach * 0.7);
    const b = plug.clone().add(new THREE.Vector3(-0.4, -reach * 0.35, reach * 0.55));
    a.y = Math.max(a.y - (target ? reach * 0.25 : 0), 0.2); b.y = Math.max(b.y, -0.4);
    const curve = new THREE.CubicBezierCurve3(start, a, b, plug);
    const tube = new THREE.TubeGeometry(curve, LEAD_STEPS, 0.15, LEAD_SIDES);
    lead.geometry.dispose();
    lead.geometry = tube;
    return turning;
  }
  let aimed = false, held: number[] = Array(9).fill(Infinity);
  const lean = new THREE.Vector3(), plug = new THREE.Vector3();

  // ---- burning out -----------------------------------------------------------
  let heat = 0, fried = false, smoking = 0;
  const vents = { knob: new THREE.Vector3(DIAL[0], BODY_Y + DIAL[1], PLATE_Z + 1.2), neck: new THREE.Vector3(0, 12.8, 1.4), middle: new THREE.Vector3(0, 7, 1.5), head: new THREE.Vector3(0, HEAD_Y - 0.8, 1.5), feet: new THREE.Vector3(0, 0.5, 2) };
  const SOOT = new THREE.Color('#121113');
  type Tinted = THREE.Material & { color: THREE.Color };
  /** Every colour on the meter, as it was before the fire. */
  const clean = new Map<Tinted, THREE.Color>();

  function strain() {
    if (fried) return;
    heat++;
    if (heat > TOO_HOT) fry();
  }

  /** Blows up, sits there smoking, and is swapped for a new one. */
  function fry() {
    fried = true;
    heat = 0;
    greeting?.complete();
    rig.traverse((o) => {
      const m = (o as THREE.Mesh).material as Tinted | undefined;
      if (m?.color && o !== eyes) clean.set(m, m.color.clone());
    });
    onFry();
    const dead = () => {
      setFace('dead');
      for (const m of leds) m.color.set('#000');
      nod.x.target = 0.24; nod.y.target = 0.1; nod.z.target = -0.13;
      look.x.target = look.y.target = 0;
    };
    const empty = { mood: -8, energy: -8, control: -8 };
    if (still.matches) {
      dead();
      Object.assign(pose, empty, { char: 1 });
      createTimeline().call(() => { renew(); land(); }, 4200);
      return;
    }
    setFace('glitch');
    glow.color.set('#ff8a2a');
    debris.spark(vents.knob, 34);
    debris.puff(vents.knob, 8);
    createTimeline({ defaults: { ease: 'out(3)' } })
      .add(pose, { flash: [{ to: 1, duration: 40 }, { to: 0, duration: 420 }] }, 0)
      .add(pose, { rattle: [{ to: 1, duration: 40 }, { to: 0, duration: 1000 }] }, 0)
      .add(pose, { spin: Math.PI * 7, duration: 1500 }, 0)
      .add(pose, { hop: [{ to: 1.5, duration: 160 }, { to: 0, duration: 420, ease: 'outBounce' }] }, 0)
      .add(pose, { mood: [8, -8, 7, -8], duration: 1000 }, 0)
      .add(pose, { energy: [-8, 8, -6, -8], duration: 1000 }, 0)
      .add(pose, { control: [8, -7, 8, -8], duration: 1000 }, 0)
      .add(pose, { char: 1, duration: 700 }, 250)
      .call(() => { debris.spark(vents.neck, 26); debris.puff(vents.neck, 10, 1.2); }, 560)
      .call(() => { dead(); smoking = 1; }, 950)
      .call(() => { debris.spark(vents.knob, 8); }, 2100)
      .call(() => { smoking = 0; debris.puff(vents.middle, 105, 5.2, 1.5); debris.puff(vents.head, 70, 3.6, 1.6); }, 4000)
      .call(() => { renew(); rig.visible = probeBody.visible = lead.visible = false; shade = true; wake(); }, 4260)
      .call(() => {
        rig.visible = probeBody.visible = lead.visible = true;
        pose.drop = 26;
        tip[1].value += 26;
        // Started here: a timeline would lift the old meter to the new one's starting height.
        animate(pose, { drop: 0, duration: 380, ease: 'in(2)' });
      }, 5000)
      .call(() => { land(); debris.puff(vents.feet, 14, 4, 0.7); }, 5380)
      .add(pose, { squash: [{ to: 0.9, duration: 70 }, { to: 1, ease: spring({ bounce: 0.45, duration: 380 }) }] }, 5380);
  }

  /** Everything as it left the factory. */
  function renew() {
    for (const [m, color] of clean) m.color.copy(color);
    clean.clear();
    Object.assign(pose, { char: 0, spin: 0, mood: 0, energy: 0, control: 0 });
    for (const s of Object.values(nod)) { s.target = 0; s.settle(); }
  }
  function land() {
    fried = false;
    wake();
    onLand();
  }

  /** Heat, soot and smoke for one frame. True while any of it is changing. */
  function burn(dt: number) {
    heat = Math.max(0, heat - COOLING * dt);
    const warm = heat / TOO_HOT, busy = heat > 0 || smoking > 0 || pose.rattle > 0;
    for (const m of knob) m.emissiveIntensity = warm * warm * 1.6 * (1 - pose.char);
    if (!still.matches) {
      if (warm > 0.45 && Math.random() < warm * 14 * dt) debris.puff(vents.knob, 1, 0.5, 0.6);
      if (smoking > 0) {
        smoking = Math.max(0.35, smoking - dt * 0.25);
        if (Math.random() < smoking * 30 * dt) debris.puff(Math.random() < 0.6 ? vents.neck : vents.knob, 1, 0.9, 0.95);
      }
    }
    for (const [m, color] of clean) m.color.copy(color).lerp(SOOT, pose.char * 0.86);
    if (fried && faceName === 'dead') for (const m of leds) m.color.set('#000');
    paper.emissiveIntensity = lamps.paper * (1 - pose.char);
    glow.intensity = lamps.glow * (1 - pose.char) + pose.flash * 120;
    // It trembles before it goes.
    const shake = still.matches ? 0 : pose.rattle * 0.34 + Math.max(0, warm - 0.5) * 0.16;
    const jolt = () => (Math.random() - 0.5) * shake;
    rig.position.set(jolt(), pose.drop + Math.abs(jolt()), jolt());
    rig.rotation.z = jolt() * 0.09;
    rig.scale.set(1 / Math.sqrt(pose.squash), pose.squash, 1 / Math.sqrt(pose.squash));
    rig.updateMatrixWorld();
    if (shake) shade = true;
    return debris.step(dt) || busy;
  }

  function tick() {
    const t = performance.now() / 1000, dt = Math.min(t - last, 1 / 24);
    last = t;
    if (walk.step !== walked) { walked = walk.step; path.seek(walked * 1000); }
    // Blinking and looking around cast no shadow, and neither does the camera.
    const { lids, ...solid } = pose;
    const now = [...Object.values(solid), lids, ...Object.values(view)], casting = Object.keys(solid).length;
    let moving = dirty || now.some((v, i) => v !== drawn[i]);
    if (now.some((v, i) => i < casting && v !== drawn[i]) || Object.values(nod).some((s) => !s.resting)) shade = true;
    drawn = now;
    for (const s of springs) {
      if (still.matches) { if (!s.resting) moving = true; s.settle(); }
      else if (!s.resting) { s.step(dt / 2); s.step(dt / 2); moving = true; }
    }
    if (burn(dt)) moving = true;
    if (moving && size.w) {
      dirty = false;
      const distance = aim();
      for (const name of Object.keys(needles) as Gauge[]) needles[name].rotation.z = -THREE.MathUtils.clamp(pose[name] / 8, -1.08, 1.08) * SWEEP;
      for (const name of ['not', 'very', 'but'] as const) keys[name].position.z = PLATE_Z - pose[name] * 0.24;
      dial.rotation.z = -(pose.dial + pose.spin);
      head.rotation.set(nod.x.value, nod.y.value, nod.z.value);
      head.position.y = HEAD_Y + pose.hop;
      gaze.scale.y = fried ? 1 : pose.lids;
      gaze.position.x = look.x.value * 1.1;
      gaze.position.y = -0.95 + look.y.value * 0.75;
      if (holdProbe(distance)) dirty = true;
      renderer.shadowMap.needsUpdate = shade;
      shade = false;
      renderer.render(scene, camera);
    }
    // A computer that can't keep up gets a slightly softer picture instead of a slow one.
    if (!moving) { late = timed = 0; return; }
    if (dt > 0.024) late++;
    if (++timed === 60) {
      if (late > 40 && sharpness > 1) { sharpness = Math.max(1, sharpness - 0.5); resize(); }
      late = timed = 0;
    }
  }
  function wake() { dirty = true; }
  // Anime.js runs the drawing too, so there is one clock.
  const loop = createTimer({ autoplay: false, onUpdate: tick });
  function run() {
    const go = open && visible && !document.hidden;
    if (go === running) return;
    running = go;
    last = performance.now() / 1000;
    if (go) loop.play(); else loop.pause();
  }

  // ---- hands -----------------------------------------------------------------
  function under(e: PointerEvent | MouseEvent): Part | null {
    if (fried) return null;
    const c = canvas.getBoundingClientRect();
    point.set(((e.clientX - c.left) / c.width) * 2 - 1, 1 - ((e.clientY - c.top) / c.height) * 2);
    ray.setFromCamera(point, camera);
    // Raycaster skips nothing that is invisible, so the hit boxes stay testable.
    const first = ray.intersectObjects(hits, false)[0];
    return first ? parts.get(first.object)! : null;
  }
  /** Whether the pointer is over any of the meter. */
  function over(e: MouseEvent) { return !fried && (under(e) !== null || ray.intersectObject(bulk, false).length > 0); }

  // ---- the knob ----
  const STOP = (Math.PI * 2) / stops.length;
  /** Turns the knob part of the way to its next stop. It gives a little, then drops in. */
  function twist(part: number) {
    if (fried) return;
    greeting?.complete();
    if (!still.matches) animate(pose, { spin: part * STOP * 0.45, duration: 60, ease: 'out(2)' });
  }
  function turn(way: 1 | -1) {
    if (fried) return;
    // Carry on from where the knob has got to.
    pose.dial += pose.spin;
    animate(pose, { spin: 0, duration: 0 });
    onTurn(way);
  }
  const letGo = () => { if (pose.spin && !fried) animate(pose, { spin: 0, duration: 180, ease: 'out(3)' }); };

  /** Wheel travel for one stop, in pixels: about one notch of a mouse wheel. */
  const NOTCH = 48;
  let travel = 0, turned = -Infinity, paged = -Infinity, resting = 0;
  canvas.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return; // That is a pinch.
    const now = performance.now();
    if (now - turned > 220) {
      travel = 0;
      // A scroll that is already moving the page keeps moving it, even when the meter passes under the pointer.
      if (now - paged < 220 || !e.cancelable || !over(e)) { paged = now; return; }
    }
    e.preventDefault();
    turned = now;
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const delta = THREE.MathUtils.clamp(raw * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1), -NOTCH, NOTCH);
    if (delta * travel < 0) travel = 0;
    travel += delta;
    if (Math.abs(travel) >= NOTCH) {
      const way = travel > 0 ? 1 : -1;
      travel -= way * NOTCH;
      turn(way);
    } else twist(travel / NOTCH);
    clearTimeout(resting);
    resting = window.setTimeout(letGo, 140);
  }, { passive: false });

  /** The pointer's angle around the knob, clockwise. */
  const hub = new THREE.Vector3();
  function bearing(e: PointerEvent) {
    const c = canvas.getBoundingClientRect();
    dial.getWorldPosition(hub).project(camera);
    return Math.atan2(e.clientY - c.top - ((1 - hub.y) / 2) * c.height, e.clientX - c.left - ((hub.x + 1) / 2) * c.width);
  }
  // A finger on the knob turns it. Anywhere else it scrolls the page.
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0]!;
    if (e.touches.length === 1 && under(new MouseEvent('touch', { clientX: t.clientX, clientY: t.clientY })) === 'dial') e.preventDefault();
  }, { passive: false });

  let grab: { angle: number; round: number; x: number; y: number; yaw: number; pitch: number; moved: boolean; part: Part | null } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    grab = { angle: bearing(e), round: 0, x: e.clientX, y: e.clientY, yaw: orbit.yaw.value, pitch: orbit.pitch.value, moved: false, part: under(e) };
    if (grab.part) onTouch(grab.part, true);
    if (grab.part && grab.part in keys) animate(pose, { [grab.part]: 1, duration: still.matches ? 0 : 90, ease: 'out(2)' });
    if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grab) { if (e.pointerType === 'mouse') { const part = under(e); canvas.style.cursor = part === 'dial' ? 'ew-resize' : part ? 'pointer' : 'grab'; } return; }
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
    if (!grab.moved && Math.hypot(dx, dy) < 6) return;
    grab.moved = true;
    canvas.style.cursor = 'grabbing';
    if (grab.part === 'dial') {
      const angle = bearing(e);
      // The short way, across the seam at half past.
      grab.round += Math.atan2(Math.sin(angle - grab.angle), Math.cos(angle - grab.angle));
      grab.angle = angle;
      while (Math.abs(grab.round) >= STOP) { const way = grab.round > 0 ? 1 : -1; grab.round -= way * STOP; turn(way); }
      twist(grab.round / STOP);
      return;
    }
    // Any further round and there is only the back of it to see.
    orbit.yaw.target = THREE.MathUtils.clamp(grab.yaw - dx * 0.006, -0.98 - view.yaw, 0.8 - view.yaw);
    orbit.pitch.target = THREE.MathUtils.clamp(grab.pitch + dy * 0.004, -0.16, 0.6);
  });
  const release = (e: PointerEvent) => {
    if (grab?.part) onTouch(grab.part, false);
    if (grab?.part === 'dial') letGo();
    if (grab?.part && grab.part in keys) animate(pose, { [grab.part]: 0, duration: still.matches ? 0 : 220, ease: 'out(3)' });
    if (grab && !grab.moved && grab.part && !fried && e.type === 'pointerup') onPress(grab.part);
    grab = null;
    canvas.style.cursor = '';
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  addEventListener('pointermove', (e) => {
    if (still.matches || fried || e.pointerType !== 'mouse' || !size.w) return;
    const c = canvas.getBoundingClientRect();
    const x = THREE.MathUtils.clamp((e.clientX - c.left - room.x - room.w / 2) / (innerWidth / 2), -1, 1);
    const y = THREE.MathUtils.clamp((c.top + room.y + room.h * 0.25 - e.clientY) / (innerHeight / 2), -1, 1);
    look.x.target = x; look.y.target = y;
    nod.y.target = x * 0.26;
    nod.x.target = tilt.mood - y * 0.13;
  }, { passive: true });

  new ResizeObserver(() => { resize(); wake(); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e!.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  // Scrolling only matters while the probe has a line to touch. The camera sees to itself.
  addEventListener('scroll', () => { if (aimed || probe()) wake(); }, { passive: true });
  document.addEventListener('themechange', light);

  resize();
  light();
  if (!still.matches) animate(pose, { lids: [{ to: 0.06, duration: 80 }, { to: 1, duration: 140 }], ease: 'inOut(2)', delay: 2600, loop: true, loopDelay: 3300 });
  run();

  return {
    walkTo,
    /** Gets the graphics card ready a piece at a time, draws the first picture, then starts. */
    async open() {
      for (const map of prints) { renderer.initTexture(map); await pause(); }
      await renderer.compileAsync(scene, camera);
      open = true;
      last = performance.now() / 1000;
      tick();
      run();
    },
    wake,
    strain,
    press(name: 'not' | 'very' | 'but') {
      if (!still.matches) animate(pose, { [name]: [{ to: 1, duration: 70 }, { to: 0, duration: 240 }], ease: 'out(3)' });
    },
    /** Switches on like an instrument: the needles sweep, the dial turns, the keys ripple. */
    greet() {
      if (still.matches) return;
      const { mood, energy, control } = scores;
      greeting = createTimeline({ defaults: { ease: 'out(3)' }, onComplete: () => { greeting = null; } })
        .add(pose, { spin: { from: -Math.PI * 1.5, to: 0 }, duration: 1100 }, 150)
        .add(pose, { mood: [{ to: 8, duration: 380 }, { to: mood, duration: 620, ease: 'inOut(3)' }] }, 300)
        .add(pose, { energy: [{ to: 8, duration: 380 }, { to: energy, duration: 620, ease: 'inOut(3)' }] }, 390)
        .add(pose, { control: [{ to: 8, duration: 380 }, { to: control, duration: 620, ease: 'inOut(3)' }] }, 480)
        .add(pose, { not: [{ to: 1, duration: 90 }, { to: 0, duration: 260 }] }, 620)
        .add(pose, { very: [{ to: 1, duration: 90 }, { to: 0, duration: 260 }] }, 690)
        .add(pose, { but: [{ to: 1, duration: 90 }, { to: 0, duration: 260 }] }, 760);
    },
    show(r: Reading) {
      // The next meter reads the line when it lands.
      if (fried) return;
      // Someone is typing already: skip to the end of the greeting.
      greeting?.complete();
      // Take the short way round.
      const full = Math.PI * 2, to = stopAngle(r.topic);
      const dial = to + Math.round((pose.dial - to) / full) * full;
      const { mood, energy, control } = r;
      scores = { mood, energy, control };
      if (still.matches) Object.assign(pose, { mood, energy, control, dial });
      else {
        animate(pose, { mood, energy, control, ease: spring({ bounce: 0.32, duration: 420 }) });
        animate(pose, { dial, ease: spring({ bounce: 0.12, duration: 360 }) });
      }
      if (!still.matches && (r.face !== faceName || r.costume !== costumeName)) {
        animate(pose, { hop: [{ to: 0.24, duration: 90, ease: 'out(2)' }, { to: 0, ease: spring({ bounce: 0.4, duration: 300 }) }] });
      }
      setFace(r.face);
      dress(r.costume);
      // A bad mood hangs its head, a good one cocks it.
      tilt.mood = r.mood < 0 ? -r.mood * 0.022 : 0;
      nod.x.target = tilt.mood;
      nod.z.target = r.mood > 0 ? r.mood * 0.012 : 0;
      wake();
    },
  };
}
