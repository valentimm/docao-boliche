/** Docão Boliche — protótipo estilo Wii Sports Bowling. Three.js + cannon-es, tudo procedural. */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { makeDocao } from './docao.js';
import { SKINS } from './skins.js';
import { scoreGame, frameState } from './score.js';
import * as sfx from './audio.js';

// ---------- medidas (metros, pista oficial) ----------
const LANE_HALF = 0.525;
const GUT_OUT = 0.8;
const LANE_END = -19.45;
const HEAD_Z = -18.29;
const BALL_R = 0.109;
const PIN_COM = 0.14;
const S = 0.62; // escala do Docão
const HAND_X = 0.46 * S;
const MAX_POS = LANE_HALF - 0.13;
const MAX_ANGLE = 0.11;
const BALL_COLORS = ['#e23b6b', '#2f7df6', '#1fb36b', '#f2a516'];
const PIN_SPOTS = (() => {
  const out = [];
  const dz = 0.264;
  const dx = 0.1524;
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k <= row; k++) out.push([(k - row / 2) * 2 * dx, HEAD_Z - row * dz]);
  }
  return out;
})();

// ---------- render ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1b0b2b');
scene.fog = new THREE.Fog('#1b0b2b', 26, 46);
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 80);
const camLook = new THREE.Vector3(0, 0.2, -12);
const camWant = { pos: new THREE.Vector3(0, 1.4, 3), look: new THREE.Vector3(0, 0.2, -12), k: 4 };
camera.position.copy(camWant.pos);

scene.add(new THREE.HemisphereLight('#fff4ff', '#4a2a55', 1.5));
const keyLight = new THREE.DirectionalLight('#ffffff', 1.4);
keyLight.position.set(1.5, 6, -14.5);
keyLight.target.position.set(0, 0, -18.7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
Object.assign(keyLight.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -2.2, near: 1, far: 12 });
scene.add(keyLight, keyLight.target);
const front = new THREE.DirectionalLight('#ffe9d0', 0.9);
front.position.set(-2, 5, 6);
scene.add(front);
const pinSpot = new THREE.PointLight('#ffd8f0', 3, 6, 1.6);
pinSpot.position.set(0, 1.6, -17.6);
scene.add(pinSpot);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

const laneTex = canvasTex(256, 4096, (g, w, h) => {
  const boards = 39;
  for (let i = 0; i < boards; i++) {
    const l = 62 + ((i * 37) % 9) - 4;
    g.fillStyle = `hsl(${32 + (i % 3)}, 62%, ${l}%)`;
    g.fillRect((i * w) / boards, 0, w / boards + 1, h);
    g.fillStyle = 'rgba(120,60,20,.12)';
    g.fillRect((i * w) / boards, 0, 1, h);
  }
  for (let k = 0; k < 400; k++) {
    g.fillStyle = `rgba(110,55,15,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 30 + Math.random() * 160);
  }
  // pin deck mais claro
  const deckPx = (1 - (-HEAD_Z + 0.25) / -LANE_END) * h;
  g.fillStyle = 'rgba(255,240,215,.35)';
  g.fillRect(0, 0, w, deckPx);
  const zPx = (dist) => (1 - dist / -LANE_END) * h;
  const boardX = (b) => w - (b - 0.5) * (w / boards);
  // pontos a 2 m
  g.fillStyle = '#5a1f6e';
  for (const b of [3, 5, 8, 11, 14]) for (const s of [-1, 1]) {
    const x = s > 0 ? boardX(b) : w - boardX(b);
    g.beginPath(); g.arc(x, zPx(2.1), 3, 0, Math.PI * 2); g.fill();
  }
  // setas a ~4,6 m (formato V)
  g.fillStyle = '#d81e5b';
  for (const b of [5, 10, 15, 20, 25, 30, 35]) {
    const x = w - (b - 0.5) * (w / boards);
    const dist = 3.7 + Math.abs(b - 20) * 0.06;
    const y = zPx(dist);
    g.beginPath(); g.moveTo(x, y - 28); g.lineTo(x - 5, y + 6); g.lineTo(x + 5, y + 6); g.closePath(); g.fill();
  }
  // linha de falta
  g.fillStyle = '#2a1240';
  g.fillRect(0, h - 6, w, 6);
  // marcas dos pinos
  g.fillStyle = 'rgba(90,40,10,.35)';
  for (const [x, z] of PIN_SPOTS) {
    g.beginPath(); g.arc(((x + LANE_HALF) / (2 * LANE_HALF)) * w, zPx(-z), 4, 0, Math.PI * 2); g.fill();
  }
});

const M = {
  lane: new THREE.MeshStandardMaterial({ map: laneTex, roughness: 0.55, metalness: 0.0 }),
  gutter: new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.4, metalness: 0.5 }),
  cap: new THREE.MeshStandardMaterial({ color: '#6d3fae', roughness: 0.5 }),
  approach: new THREE.MeshStandardMaterial({ color: '#c98a4a', roughness: 0.5 }),
  carpet: new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#2b1040'; g.fillRect(0, 0, w, h);
      const cols = ['#ff4fa3', '#7DF9FF', '#ffd23f', '#9b6bd6'];
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = cols[i % 4]; g.lineWidth = 3;
        const x = Math.random() * w; const y = Math.random() * h;
        g.beginPath(); g.arc(x, y, 6 + Math.random() * 10, 0, Math.PI * (0.6 + Math.random())); g.stroke();
      }
    }, [10, 10]),
    roughness: 0.95,
  }),
  wall: new THREE.MeshStandardMaterial({ color: '#3b1858', roughness: 0.9 }),
  pit: new THREE.MeshStandardMaterial({ color: '#0c0614', roughness: 1 }),
};

function box(w, h, d, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildLaneVisual(xOff) {
  const g = new THREE.Group();
  g.position.x = xOff;
  const len = -LANE_END;
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(LANE_HALF * 2, len), M.lane);
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0, -len / 2);
  lane.receiveShadow = true;
  g.add(lane);
  for (const s of [-1, 1]) {
    const gut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len, 14, 1, true, -Math.PI / 2, Math.PI), M.gutter);
    gut.rotation.x = Math.PI / 2;
    gut.rotation.y = 0;
    gut.scale.set(1, 1, 0.55);
    gut.position.set(s * 0.6625, 0.0, -len / 2);
    gut.material.side = THREE.DoubleSide;
    g.add(gut);
    box(0.1, 0.06, len + 0.2, M.cap, s * (GUT_OUT + 0.05), 0.03, -len / 2, g);
    box(0.05, 0.4, 3.0, M.cap, s * (GUT_OUT + 0.03), 0.2, -19.1, g); // kickback
  }
  box(LANE_HALF * 2 + 0.7, 0.02, 2.2, M.pit, 0, -0.48, -20.3, g);
  box(LANE_HALF * 2 + 0.7, 1.0, 0.1, M.pit, 0, 0, -21.0, g);
  return g;
}

// sala
scene.add(buildLaneVisual(0));
const sideLanes = [-2.3, 2.3, -4.6, 4.6].map((x) => {
  const g = buildLaneVisual(x);
  scene.add(g);
  return g;
});
box(12, 0.02, 7, M.approach, 0, -0.011, 3.5);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.carpet);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -0.16, 6);
scene.add(floor);
box(16, 6, 0.3, M.wall, 0, 2.4, -21.3);
// painel acima dos pinos com o letreiro
const signTex = canvasTex(1024, 256, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, '#7b2f8f'); grd.addColorStop(0.5, '#c2457a'); grd.addColorStop(1, '#7b2f8f');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.font = '900 120px Trebuchet MS, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = '#2a1240'; g.strokeText('DOCÃO BOLICHE', w / 2, h / 2 + 6);
  g.fillStyle = '#ffd23f'; g.fillText('DOCÃO BOLICHE', w / 2, h / 2 + 6);
  g.fillStyle = '#ee9c22';
  for (const x of [70, w - 70]) {
    g.beginPath(); g.arc(x, h / 2, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ec5c0c'; g.beginPath(); g.ellipse(x, h / 2 + 10, 26, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a0806'; g.beginPath(); g.arc(x - 9, h / 2 + 10, 5, 0, 7); g.arc(x + 9, h / 2 + 10, 5, 0, 7); g.fill();
    g.fillStyle = '#ee9c22';
  }
});
const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: signTex }));
sign.position.set(0, 2.75, -19.2);
scene.add(sign);
for (let i = 0; i < 6; i++) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(10, 0.05, 0.25), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff4fa3' : '#7DF9FF' }));
  strip.position.set(0, 4.2, -2 - i * 3.2);
  scene.add(strip);
}

// ---------- pinos ----------
let pinProfile = null;
const pinMat = new THREE.MeshToonMaterial({ color: '#fffaf2' });
const stripeMat = new THREE.MeshToonMaterial({ color: '#d81e2a' });
const snoutMat = new THREE.MeshToonMaterial({ color: '#ec5c0c' });
const earMat = new THREE.MeshToonMaterial({ color: '#ee9c22' });
const darkMat = new THREE.MeshBasicMaterial({ color: '#2a0a05' });
function makePinMesh() {
  if (!pinProfile) {
    const pts = [[0, 0], [0.026, 0], [0.034, 0.02], [0.048, 0.06], [0.057, 0.11], [0.06, 0.14], [0.056, 0.18], [0.043, 0.22], [0.028, 0.255], [0.023, 0.27], [0.026, 0.29], [0.032, 0.315], [0.031, 0.34], [0.024, 0.365], [0.012, 0.378], [0, 0.381]];
    pinProfile = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y - PIN_COM)), 20);
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(pinProfile, pinMat);
  body.castShadow = true;
  g.add(body);
  for (const y of [0.255, 0.28]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(y === 0.255 ? 0.029 : 0.025, 0.004, 4, 16), stripeMat);
    t.rotation.x = Math.PI / 2;
    t.position.y = y - PIN_COM;
    g.add(t);
  }
  // carinha de porquinho
  const hy = 0.33 - PIN_COM;
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, hy - 0.006, 0.031);
  g.add(snout);
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 4), darkMat);
    n.position.set(s * 0.005, hy - 0.006, 0.0375);
    g.add(n);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 4), darkMat);
    e.position.set(s * 0.012, hy + 0.014, 0.027);
    g.add(e);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.02, 6), earMat);
    ear.position.set(s * 0.019, hy + 0.033, 0.004);
    ear.rotation.z = -s * 0.5;
    g.add(ear);
  }
  return g;
}

for (const g of sideLanes) {
  for (const [px, pz] of PIN_SPOTS) {
    const p = makePinMesh();
    p.position.set(px, PIN_COM, pz);
    g.add(p);
  }
}

// ---------- física ----------
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.solver.iterations = 14;
const mat = {
  lane: new CANNON.Material('lane'),
  ball: new CANNON.Material('ball'),
  pin: new CANNON.Material('pin'),
  wall: new CANNON.Material('wall'),
};
const cm = (a, b, friction, restitution) => world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }));
cm(mat.ball, mat.lane, 0.02, 0.05);
cm(mat.pin, mat.lane, 0.3, 0.2);
cm(mat.ball, mat.pin, 0.1, 0.45);
cm(mat.pin, mat.pin, 0.15, 0.5);
cm(mat.ball, mat.wall, 0.1, 0.2);
cm(mat.pin, mat.wall, 0.2, 0.4);

function staticBox(hx, hy, hz, x, y, z, material) {
  const b = new CANNON.Body({ mass: 0, material });
  b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
  b.position.set(x, y, z);
  world.addBody(b);
  return b;
}
const laneLen = -LANE_END + 1;
staticBox(LANE_HALF, 0.05, laneLen / 2, 0, -0.05, 1 - laneLen / 2, mat.lane);
for (const s of [-1, 1]) {
  staticBox(0.1375, 0.05, -LANE_END / 2, s * 0.6625, -0.13, LANE_END / 2, mat.lane);
  staticBox(0.03, 0.35, (-LANE_END + 2) / 2, s * (GUT_OUT + 0.03), 0.2, LANE_END / 2 - 1, mat.wall);
}
staticBox(1.2, 0.05, 1.6, 0, -0.55, -19.6, mat.lane);
staticBox(1.2, 0.6, 0.05, 0, 0, -20.95, mat.wall);

const ballBody = new CANNON.Body({ mass: 6.5, material: mat.ball, shape: new CANNON.Sphere(BALL_R), linearDamping: 0.01, angularDamping: 0.01 });
ballBody.allowSleep = false;
let ballInWorld = false;

const pins = PIN_SPOTS.map(([x, z], i) => {
  const b = new CANNON.Body({ mass: 1.5, material: mat.pin, linearDamping: 0.05, angularDamping: 0.12 });
  b.addShape(new CANNON.Cylinder(0.058, 0.03, 0.12, 10), new CANNON.Vec3(0, 0.06 - PIN_COM, 0));
  b.addShape(new CANNON.Sphere(0.059), new CANNON.Vec3(0, 0, 0));
  b.addShape(new CANNON.Cylinder(0.026, 0.05, 0.12, 8), new CANNON.Vec3(0, 0.1, 0));
  b.addShape(new CANNON.Sphere(0.032), new CANNON.Vec3(0, 0.18, 0));
  b.allowSleep = false; // pino dormindo vira parede no 1º contato do cannon
  const mesh = makePinMesh();
  scene.add(mesh);
  const pin = { body: b, mesh, spot: [x, z], inWorld: false, id: i + 1 };
  b.addEventListener('collide', (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    sfx.pinClack(v);
  });
  return pin;
});

function resetPin(pin, x, z) {
  const b = pin.body;
  b.position.set(x, PIN_COM + 0.001, z);
  b.quaternion.set(0, 0, 0, 1);
  b.velocity.setZero();
  b.angularVelocity.setZero();
  if (!pin.inWorld) { world.addBody(b); pin.inWorld = true; }
  pin.mesh.visible = true;
}

function rackAll() {
  for (const p of pins) resetPin(p, p.spot[0], p.spot[1]);
}

const UP = new CANNON.Vec3();
function isStanding(pin) {
  if (!pin.inWorld) return false;
  const b = pin.body;
  b.quaternion.vmult(new CANNON.Vec3(0, 1, 0), UP);
  return UP.y > 0.75 && b.position.y > 0.08 && Math.abs(b.position.x) < LANE_HALF + 0.02 && b.position.z > LANE_END;
}
const standingCount = () => pins.filter(isStanding).length;

function sweepFallen() {
  for (const p of pins) {
    if (!p.inWorld) continue;
    if (isStanding(p)) {
      // repõe de pé no mesmo lugar (como a máquina faz)
      resetPin(p, p.body.position.x, p.body.position.z);
    } else {
      world.removeBody(p.body);
      p.inWorld = false;
      p.mesh.visible = false;
    }
  }
}

// ---------- bola ----------
function ballTexture(color) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`;
      g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 6 + Math.random() * 16, Math.random() * 3, 0, 7); g.fill();
    }
    g.fillStyle = '#1a0a14';
    for (const [x, y, r] of [[250, 95, 13], [282, 92, 13], [266, 150, 15]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.font = '900 54px Trebuchet MS'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillText('C!', 120, 150);
  });
}
const ballMats = BALL_COLORS.map((c) => new THREE.MeshStandardMaterial({ map: ballTexture(c), roughness: 0.18, metalness: 0.1 }));
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 18), ballMats[0]);
ballMesh.castShadow = true;
ballMesh.visible = false;
scene.add(ballMesh);
const blob = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * 1.1, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
blob.rotation.x = -Math.PI / 2;
blob.visible = false;
scene.add(blob);
ballBody.addEventListener('collide', (e) => {
  const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
  if (pins.some((p) => p.body === e.body)) sfx.pinClack(v * 1.6);
  else if (v > 1.2) sfx.thud();
});

// mira
const aimTex = canvasTex(64, 512, (g, w, h) => {
  for (let y = 0; y < h; y += 48) {
    g.fillStyle = 'rgba(255,210,63,.95)';
    g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w - 6, y + 30); g.lineTo(w / 2, y + 20); g.lineTo(6, y + 30); g.closePath(); g.fill();
  }
});
const aimGeo = new THREE.PlaneGeometry(0.09, 7);
aimGeo.rotateX(-Math.PI / 2);
aimGeo.translate(0, 0.004, -3.5);
const aim = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial({ map: aimTex, transparent: true, opacity: 0.85, depthWrite: false }));
scene.add(aim);

// ---------- confete ----------
const confetti = [];
const confGeo = new THREE.PlaneGeometry(0.05, 0.03);
function burstConfetti(at) {
  const cols = ['#ff4fa3', '#7DF9FF', '#ffd23f', '#9b6bd6', '#1fb36b'];
  for (let i = 0; i < 140; i++) {
    const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: cols[i % 5], side: THREE.DoubleSide }));
    m.position.copy(at);
    m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4);
    m.userData.r = new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0);
    m.userData.life = 2.5 + Math.random();
    scene.add(m);
    confetti.push(m);
  }
}
function updateConfetti(dt) {
  for (let i = confetti.length - 1; i >= 0; i--) {
    const m = confetti[i];
    const d = m.userData;
    d.v.y -= 4 * dt;
    d.v.multiplyScalar(1 - dt * 1.2);
    m.position.addScaledVector(d.v, dt);
    m.rotation.x += d.r.x * dt;
    m.rotation.y += d.r.y * dt;
    d.life -= dt;
    if (d.life <= 0 || m.position.y < 0) { scene.remove(m); m.material.dispose(); confetti.splice(i, 1); }
  }
}

// ---------- jogadores ----------
const state = {
  phase: 'menu',
  players: [],
  cur: 0,
  pos: 0,
  angle: 0,
  shot: null,
  t: 0,
  standingBefore: 10,
  replay: [],
  inGutter: false,
  stillT: 0,
  ballDoneT: 0,
};
let docao = null;
let held = null;

function setupPlayers(list) {
  state.players = list.map((p, i) => ({ ...p, rolls: [], color: BALL_COLORS[i], model: null }));
  state.cur = 0;
}

function playerModel(p, i) {
  if (!p.model) {
    const g = makeDocao(p.skin);
    g.scale.setScalar(S);
    g.rotation.order = 'YXZ';
    g.rotation.y = Math.PI;
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    const rig = g.userData.rig;
    const hb = new THREE.Mesh(new THREE.SphereGeometry(BALL_R / S, 20, 14), ballMats[i]);
    hb.position.set(0, -0.62, 0.12);
    rig.arms[0].add(hb);
    p.model = { group: g, rig, held: hb };
  }
  return p.model;
}

function showPlayer() {
  if (docao) scene.remove(docao.group);
  const p = state.players[state.cur];
  docao = playerModel(p, state.cur);
  held = docao.held;
  scene.add(docao.group);
  ballMesh.material = ballMats[state.cur];
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const ui = {
  menu: $('menu'), hud: $('hud'), over: $('over'), board: $('board'), who: $('who'), hint: $('hint'),
  next: $('next'), back: $('back'), banner: $('banner'), toast: $('toast'), mute: $('mute'),
};
let menuCount = Number(localStorage.getItem('docao-boliche-n') || 1);
let menuPlayers = JSON.parse(localStorage.getItem('docao-boliche-players') || 'null') || [
  { name: 'Matheus', skin: 'docao-matheus' }, { name: 'Jogador 2', skin: 'clube' },
  { name: 'Jogador 3', skin: 'choquinho' }, { name: 'Jogador 4', skin: 'bone' },
];
function renderMenu() {
  $('count').innerHTML = [1, 2, 3, 4].map((n) => `<button data-n="${n}" class="${n === menuCount ? 'on' : ''}">${n}</button>`).join('');
  $('players').innerHTML = menuPlayers.slice(0, menuCount).map((p, i) => `
    <div class="prow"><span class="dot" style="background:${BALL_COLORS[i]}"></span>
    <input data-i="${i}" maxlength="14" value="${p.name.replace(/"/g, '&quot;')}">
    <select data-i="${i}">${SKINS.map((s) => `<option value="${s.id}" ${s.id === p.skin ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>`).join('');
}
$('count').addEventListener('click', (e) => {
  const n = Number(e.target.dataset.n);
  if (n) { menuCount = n; sfx.unlock(); sfx.click(); renderMenu(); }
});
$('players').addEventListener('input', (e) => {
  const i = Number(e.target.dataset.i);
  if (e.target.tagName === 'INPUT') menuPlayers[i].name = e.target.value;
  else menuPlayers[i].skin = e.target.value;
});
$('players').addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') menuPlayers[Number(e.target.dataset.i)].skin = e.target.value; });
$('play').addEventListener('click', () => {
  sfx.unlock();
  sfx.oink();
  localStorage.setItem('docao-boliche-n', String(menuCount));
  localStorage.setItem('docao-boliche-players', JSON.stringify(menuPlayers));
  startGame(menuPlayers.slice(0, menuCount).map((p, i) => ({ name: (p.name || '').trim() || `Jogador ${i + 1}`, skin: p.skin })));
});
$('again').addEventListener('click', () => startGame(state.players.map((p) => ({ name: p.name, skin: p.skin }))));
$('tomenu').addEventListener('click', toMenu);
$('quit').addEventListener('click', () => { if (confirm('Sair pro menu? O jogo atual se perde.')) toMenu(); });
ui.mute.textContent = sfx.isMuted() ? '🔇' : '🔊';
ui.mute.addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.isMuted()); ui.mute.textContent = sfx.isMuted() ? '🔇' : '🔊'; });
ui.next.addEventListener('click', () => advance(1));
ui.back.addEventListener('click', () => advance(-1));

function toMenu() {
  state.phase = 'menu';
  ui.hud.classList.add('hidden');
  ui.over.classList.add('hidden');
  ui.menu.classList.remove('hidden');
  renderMenu();
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

function renderBoard() {
  const html = state.players.map((p, i) => {
    const sc = scoreGame(p.rolls);
    const fs = frameState(p.rolls);
    const cells = sc.frames.map((f, k) => {
      const marks = (k === 9 ? f.marks.concat(['', '', '']).slice(0, 3) : f.marks.concat(['', '']).slice(0, 2))
        .map((m) => `<span class="${m === 'X' ? 'x' : m === '/' ? 's' : ''}">${m}</span>`).join('');
      const now = i === state.cur && !fs.done && fs.frame === k ? ' now' : '';
      return `<div class="fr${k === 9 ? ' t' : ''}${now}"><div class="mk">${marks}</div><div class="tt">${f.total ?? ''}</div></div>`;
    }).join('');
    return `<div class="sc${i === state.cur ? ' cur' : ''}"><div class="nm" style="background:${p.color}">${esc(p.name)}</div>${cells}<div class="tot">${sc.total}</div></div>`;
  }).join('');
  ui.board.innerHTML = html;
  const p = state.players[state.cur];
  const fs = frameState(p.rolls);
  const others = state.players.length > 1 ? ' · ' + state.players.filter((_, i) => i !== state.cur).map((o) => `${esc(o.name)} ${scoreGame(o.rolls).total}`).join(' · ') : '';
  ui.who.innerHTML = `<span style="color:${p.color}">●</span> ${esc(p.name)} — Frame ${Math.min(10, fs.frame + 1)}, bola ${fs.ball + 1}${others}`;
}

let bannerTimer = 0;
function banner(text, sub, ms = 1600) {
  ui.banner.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
  ui.banner.classList.remove('hidden');
  ui.banner.style.animation = 'none';
  void ui.banner.offsetWidth;
  ui.banner.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => ui.banner.classList.add('hidden'), ms);
}
let toastTimer = 0;
function toast(text, ms = 1800) {
  ui.toast.textContent = text;
  ui.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), ms);
}

const HINTS = {
  position: '↔ Arraste pros lados (ou ← →) pra escolher a <b>posição</b>.',
  aim: '🎯 Arraste pros lados (ou ← →) pra <b>mirar</b>.',
  throw: '🎳 Segure, puxe pra <b>baixo</b> e jogue pra <b>cima</b> soltando. Curve pro lado = efeito.',
};
function setPhase(ph) {
  state.phase = ph;
  const setup = ph === 'position' || ph === 'aim' || ph === 'throw';
  ui.hint.innerHTML = HINTS[ph] || '';
  ui.hint.classList.toggle('hidden', !HINTS[ph]);
  ui.next.classList.toggle('hidden', !(ph === 'position' || ph === 'aim'));
  ui.back.classList.toggle('hidden', !(ph === 'aim' || ph === 'throw'));
  aim.visible = setup;
  aim.material.opacity = ph === 'aim' ? 0.95 : 0.45;
}
function advance(dir) {
  sfx.unlock();
  sfx.click();
  const order = ['position', 'aim', 'throw'];
  const i = order.indexOf(state.phase);
  if (i < 0) return;
  const j = Math.max(0, Math.min(2, i + dir));
  setPhase(order[j]);
}

// ---------- fluxo de jogo ----------
function startGame(list) {
  setupPlayers(list);
  ui.menu.classList.add('hidden');
  ui.over.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  rackAll();
  beginTurn(true);
  state.snapCam = true;
}

function beginTurn(announce) {
  showPlayer();
  state.standingBefore = standingCount();
  ballMesh.visible = false;
  blob.visible = false;
  held.visible = true;
  if (ballInWorld) { world.removeBody(ballBody); ballInWorld = false; }
  state.shot = null;
  resetPose();
  renderBoard();
  setPhase('position');
  if (announce && state.players.length > 1) banner(esc(state.players[state.cur].name), 'sua vez!', 1100);
}

function resetPose() {
  const r = docao.rig;
  docao.group.position.set(state.pos - HAND_X, 0, 0.75);
  docao.group.rotation.x = 0;
  r.arms[0].rotation.set(-1.15, 0, 0);
  r.arms[1].rotation.set(-0.3, 0, 0.15);
  r.head.rotation.set(0, 0, 0);
  state.anim = { kind: 'idle', t: 0 };
}

function releaseBall() {
  const shot = state.shot;
  held.visible = false;
  ballBody.position.set(state.pos, BALL_R + 0.003, 0.15);
  const dir = new CANNON.Vec3(Math.sin(state.angle), 0, -Math.cos(state.angle));
  ballBody.velocity.set(dir.x * shot.speed, -0.2, dir.z * shot.speed);
  ballBody.angularVelocity.set(-shot.speed / BALL_R * Math.cos(state.angle), shot.spin * 8, -shot.speed / BALL_R * Math.sin(state.angle));
  ballBody.quaternion.setFromEuler(0, 0, 0);
  if (!ballInWorld) { world.addBody(ballBody); ballInWorld = true; }
  ballMesh.visible = true;
  blob.visible = true;
  state.inGutter = false;
  state.stillT = 0;
  state.ballDoneT = 0;
  state.t = 0;
  state.replay = [];
  state.gutterSaid = false;
  setPhase('rolling');
  sfx.whoosh();
}

// efeito (hook): mais forte no fim da pista, onde ela está seca
world.addEventListener('preStep', () => {
  if (!state.shot || !ballInWorld) return;
  const b = ballBody;
  if (Math.abs(b.position.x) > LANE_HALF || b.position.y > BALL_R + 0.03 || b.position.z < HEAD_Z + 0.2) return;
  const dist = -b.position.z;
  if (dist < 6) return;
  const k = Math.min(1, (dist - 6) / 5);
  const speed = Math.max(4, Math.hypot(b.velocity.x, b.velocity.z));
  b.applyForce(new CANNON.Vec3(state.shot.spin * 14 * k * (7.5 / speed), 0, 0));
});

function ballDone() {
  const b = ballBody.position;
  return b.z < HEAD_Z - 1.4 || b.y < -0.3 || state.stillT > 1.2;
}

function finishRoll() {
  const p = state.players[state.cur];
  const before = frameState(p.rolls);
  const standingNow = standingCount();
  const knocked = Math.max(0, state.standingBefore - standingNow);
  p.rolls.push(knocked);
  const after = frameState(p.rolls);
  renderBoard();
  let kind = 'normal';
  if (before.freshRack && knocked === 10) kind = 'strike';
  else if (!before.freshRack && standingNow === 0) kind = 'spare';
  else if (knocked === 0) kind = state.inGutter ? 'gutter' : 'zero';
  const turnOver = after.done || after.frame !== before.frame;
  state.pending = { turnOver, after };
  if (kind === 'strike') {
    banner('STRIKE!', '10 pinos! 🐷', 1500);
    sfx.fanfare('strike');
    setPhase('celebrate');
    setTimeout(startReplay, 1100);
  } else if (kind === 'spare') {
    banner('SPARE!', `${knocked} pino${knocked === 1 ? '' : 's'}`, 1500);
    sfx.fanfare('spare');
    burstConfetti(new THREE.Vector3(0, 0.6, HEAD_Z - 0.3));
    setPhase('result');
    setTimeout(nextRoll, 1900);
  } else {
    if (kind === 'gutter') { toast('Canaleta... 🐽'); sfx.gutter(); } else if (kind === 'zero') toast('Nenhum pino!');
    else toast(`${knocked} pino${knocked === 1 ? '' : 's'}`);
    setPhase('result');
    setTimeout(nextRoll, 1500);
  }
  state.lastKind = kind;
}

function nextRoll() {
  const { turnOver } = state.pending;
  if (turnOver) {
    if (state.players.every((pl) => frameState(pl.rolls).done)) return gameOver();
    let n = state.cur;
    do { n = (n + 1) % state.players.length; } while (frameState(state.players[n].rolls).done);
    state.cur = n;
    rackAll();
    beginTurn(true);
    return;
  }
  const fs = frameState(state.players[state.cur].rolls);
  if (fs.freshRack) rackAll();
  else sweepFallen();
  beginTurn(false);
}

function gameOver() {
  state.phase = 'over';
  sfx.fanfare('spare');
  const ranked = state.players.map((p) => ({ p, s: scoreGame(p.rolls).total })).sort((a, b) => b.s - a.s);
  $('final').innerHTML = ranked.map((r, i) => `<div class="rk"><span>${i === 0 ? '🏆' : `${i + 1}º`} <span style="color:${r.p.color}">●</span> ${esc(r.p.name)}</span><b>${r.s}</b></div>`).join('');
  ui.hud.classList.add('hidden');
  ui.over.classList.remove('hidden');
}

// replay curto em câmera lenta + comemoração do Docão
function startReplay() {
  if (state.replay.length < 5) return startCheer();
  state.phase = 'replay';
  state.rp = { t: state.replay[0].t, i: 0 };
  ui.hint.innerHTML = '⏪ REPLAY';
  ui.hint.classList.remove('hidden');
}
function startCheer() {
  setPhase('cheer');
  state.anim = { kind: 'cheer', t: 0 };
  const g = docao.group.position;
  burstConfetti(new THREE.Vector3(g.x, 1.3, g.z - 0.2));
  setTimeout(() => { sfx.oink(); }, 300);
  setTimeout(nextRoll, 2000);
}

function snapshot() {
  const f = { t: state.t, b: [ballBody.position.x, ballBody.position.y, ballBody.position.z, ballBody.quaternion.x, ballBody.quaternion.y, ballBody.quaternion.z, ballBody.quaternion.w], p: [] };
  for (const pin of pins) {
    const b = pin.body;
    f.p.push(pin.inWorld ? [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w] : null);
  }
  state.replay.push(f);
}
function applySnap(f) {
  ballMesh.position.set(f.b[0], f.b[1], f.b[2]);
  ballMesh.quaternion.set(f.b[3], f.b[4], f.b[5], f.b[6]);
  f.p.forEach((s, i) => {
    if (!s) return;
    pins[i].mesh.position.set(s[0], s[1], s[2]);
    pins[i].mesh.quaternion.set(s[3], s[4], s[5], s[6]);
  });
}

// ---------- entrada (mouse / touch) ----------
const trail = $('trail');
const tctx = trail.getContext('2d');
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (!['position', 'aim', 'throw'].includes(state.phase)) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dx = e.clientX - drag.x;
  if (state.phase === 'position') state.pos = THREE.MathUtils.clamp(state.pos + (dx / W) * 1.3, -MAX_POS, MAX_POS);
  else if (state.phase === 'aim') state.angle = THREE.MathUtils.clamp(state.angle + (dx / W) * 0.3, -MAX_ANGLE, MAX_ANGLE);
  else if (state.phase === 'throw') {
    drag.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    const start = drag.pts[0];
    const d = (e.clientY - start.y) / (0.22 * H);
    docao.rig.arms[0].rotation.x = THREE.MathUtils.clamp(-0.2 + d * 1.6, -1.2, 1.7);
  }
  drag.x = e.clientX;
  drag.y = e.clientY;
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (state.phase === 'throw') analyzeGesture(d.pts);
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { drag = null; if (state.phase === 'throw') resetPose(); } });

function analyzeGesture(pts) {
  const H = window.innerHeight;
  let lo = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].y >= pts[lo].y) lo = i;
  const fwd = pts.slice(lo);
  const end = fwd[fwd.length - 1];
  const len = pts[lo].y - end.y;
  if (fwd.length < 2 || len < 0.1 * H) {
    resetPose();
    toast('Puxe pra baixo e jogue pra CIMA soltando!');
    return;
  }
  let vmax = 0;
  for (let i = 1; i < fwd.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const dt = fwd[i].t - fwd[j].t;
      if (dt >= 40) { vmax = Math.max(vmax, (fwd[j].y - fwd[i].y) / dt); break; }
    }
  }
  if (vmax === 0) vmax = len / Math.max(16, end.t - pts[lo].t);
  const vNorm = (vmax * 1000) / H; // alturas de tela por segundo
  const ratio = (end.x - pts[lo].x) / len;
  // curva: desvio do meio do gesto em relação à reta início-fim
  const mid = fwd[Math.floor(fwd.length / 2)];
  const lineX = pts[lo].x + (end.x - pts[lo].x) * ((pts[lo].y - mid.y) / len);
  const bend = (end.x - pts[lo].x) === 0 && mid.x === lineX ? 0 : (mid.x - lineX) / len;
  let spin = THREE.MathUtils.clamp(ratio * 1.3 - bend * 1.5, -1, 1);
  if (Math.abs(spin) < 0.08) spin = 0;
  const speed = THREE.MathUtils.clamp(3 + vNorm * 1.6, 3, 11);
  throwBall({ speed, spin });
}

function throwBall({ speed, spin, pos, angle }) {
  if (pos !== undefined) state.pos = THREE.MathUtils.clamp(pos, -MAX_POS, MAX_POS);
  if (angle !== undefined) state.angle = THREE.MathUtils.clamp(angle, -MAX_ANGLE, MAX_ANGLE);
  state.shot = { speed, spin };
  const kmh = Math.round(speed * 3.6);
  const eff = spin === 0 ? 'sem efeito' : `efeito ${spin > 0 ? '→' : '←'} ${Math.round(Math.abs(spin) * 100)}%`;
  toast(`${kmh} km/h · ${eff}`, 1600);
  setPhase('swing');
  state.anim = { kind: 'swing', t: 0, from: Math.max(0.6, docao.rig.arms[0].rotation.x), released: false };
}

window.addEventListener('keydown', (e) => {
  if (state.phase === 'menu' || state.phase === 'over') return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const s = e.key === 'ArrowLeft' ? -1 : 1;
    if (state.phase === 'position') state.pos = THREE.MathUtils.clamp(state.pos + s * 0.03, -MAX_POS, MAX_POS);
    if (state.phase === 'aim') state.angle = THREE.MathUtils.clamp(state.angle + s * 0.006, -MAX_ANGLE, MAX_ANGLE);
  }
  if (e.key === 'Enter' || e.key === ' ') advance(1);
  if (e.key === 'Escape' || e.key === 'Backspace') advance(-1);
});

// ---------- loop ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 62 : 50;
  camera.updateProjectionMatrix();
  trail.width = w * Math.min(2, window.devicePixelRatio || 1);
  trail.height = h * Math.min(2, window.devicePixelRatio || 1);
}
window.addEventListener('resize', resize);
resize();

function animateDocao(dt) {
  if (!docao) return;
  const a = state.anim || { kind: 'idle', t: 0 };
  a.t += dt;
  const g = docao.group;
  const r = docao.rig;
  if (['position', 'aim', 'throw'].includes(state.phase) || a.kind === 'idle') {
    if (!(state.phase === 'throw' && drag)) {
      g.position.x = THREE.MathUtils.damp(g.position.x, state.pos - HAND_X, 14, dt);
      g.position.y = Math.sin(a.t * 2.4) * 0.008;
    }
  }
  if (a.kind === 'swing') {
    const T = 0.32;
    const u = Math.min(1, a.t / T);
    const e = u * u * (3 - 2 * u);
    r.arms[0].rotation.x = THREE.MathUtils.lerp(a.from, -1.3, e);
    r.arms[1].rotation.z = 0.15 + e * 0.9;
    g.position.z = 0.75 - e * 0.3;
    g.position.y = -e * 0.06;
    g.rotation.x = e * 0.22;
    if (!a.released && r.arms[0].rotation.x < -0.1) { a.released = true; releaseBall(); }
    if (u >= 1) state.anim = { kind: 'follow', t: 0 };
  } else if (a.kind === 'follow') {
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, 0.12, 3, dt);
  } else if (a.kind === 'cheer') {
    const hop = Math.abs(Math.sin(a.t * 9)) * 0.18;
    g.position.y = hop;
    g.rotation.x = 0;
    g.rotation.y = Math.PI + Math.sin(a.t * 6) * 0.35;
    r.arms[0].rotation.set(Math.PI, 0, -0.3 + Math.sin(a.t * 14) * 0.25);
    r.arms[1].rotation.set(Math.PI, 0, 0.3 - Math.sin(a.t * 14) * 0.25);
  }
  if (a.kind !== 'cheer') g.rotation.y = Math.PI;
  if (state.lastKind === 'gutter' && state.phase === 'result') r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.4, 4, dt);
}

function updateCamera(dt) {
  const ph = state.phase;
  const bp = ballBody.position;
  if (['position', 'aim', 'throw', 'swing'].includes(ph) || ph === 'menu') {
    const portrait = camera.aspect < 0.8;
    camWant.pos.set(state.pos * 0.7 + 0.22, portrait ? 2.15 : 1.85, portrait ? 4.9 : 4.0);
    camWant.look.set(state.pos * 0.2 + Math.sin(state.angle) * 6, 0, -11);
    camWant.k = 5;
    if (ph === 'menu') { camWant.pos.set(Math.sin(performance.now() / 4000) * 0.8, 1.2, 2.5); camWant.look.set(0, 0.2, -18); camWant.k = 1.5; }
  } else if (ph === 'rolling' && bp.z > -12) {
    camWant.pos.set(bp.x * 0.7, 0.75, bp.z + 2.0);
    camWant.look.set(bp.x, 0.05, bp.z - 3);
    camWant.k = 6;
  } else if (ph === 'rolling' || ph === 'settle' || ph === 'result' || ph === 'celebrate') {
    camWant.pos.set(0.15, 1.15, -14.9);
    camWant.look.set(0, 0.12, -18.75);
    camWant.k = 3;
  } else if (ph === 'replay') {
    camWant.pos.set(-1.05, 0.45, -17.1);
    camWant.look.set(0.1, 0.12, -18.6);
    camWant.k = 8;
  } else if (ph === 'cheer') {
    const g = docao.group.position;
    camWant.pos.set(g.x + 0.3, 1.0, g.z - 2.3);
    camWant.look.set(g.x, 0.65, g.z);
    camWant.k = 5;
  }
  const f = state.snapCam ? 1 : 1 - Math.exp(-dt * camWant.k);
  state.snapCam = false;
  camera.position.lerp(camWant.pos, f);
  camLook.lerp(camWant.look, f);
  camera.lookAt(camLook);
}

let trailOn = false;
function drawTrail() {
  const on = !!drag && state.phase === 'throw' && drag.pts.length >= 2;
  if (on !== trailOn) { trailOn = on; trail.style.visibility = on ? 'visible' : 'hidden'; }
  if (!on) return;
  const dpr = trail.width / window.innerWidth;
  tctx.clearRect(0, 0, trail.width, trail.height);
  tctx.lineCap = 'round';
  tctx.lineJoin = 'round';
  tctx.strokeStyle = 'rgba(255,210,63,.75)';
  tctx.lineWidth = 10 * dpr;
  tctx.beginPath();
  drag.pts.forEach((p, i) => (i ? tctx.lineTo(p.x * dpr, p.y * dpr) : tctx.moveTo(p.x * dpr, p.y * dpr)));
  tctx.stroke();
}

const STEP = 1 / 240;
let acc = 0;
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  try { tick(now); } catch (err) { console.error('tick', err && err.stack); }
}
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const ph = state.phase;

  if (ph === 'replay') {
    const rp = state.rp;
    rp.t += dt * 0.4;
    while (rp.i < state.replay.length - 1 && state.replay[rp.i + 1].t <= rp.t) rp.i++;
    applySnap(state.replay[rp.i]);
    if (rp.i >= state.replay.length - 1 || rp.t > state.replay[0].t + 1.7) startCheer();
  } else {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 14) { world.step(STEP); acc -= STEP; n++; }
    if (n >= 14) acc = 0;
    for (const p of pins) {
      p.mesh.position.copy(p.body.position);
      p.mesh.quaternion.copy(p.body.quaternion);
    }
    if (ballInWorld) {
      ballMesh.position.copy(ballBody.position);
      ballMesh.quaternion.copy(ballBody.quaternion);
    }
  }
  if (blob.visible) blob.position.set(ballMesh.position.x, ballMesh.position.y < -0.05 ? -0.1 : 0.002, ballMesh.position.z);

  if (ph === 'rolling' || ph === 'settle') {
    state.t += dt;
    const v = Math.hypot(ballBody.velocity.x, ballBody.velocity.z);
    const bp = ballBody.position;
    if (Math.abs(bp.x) > LANE_HALF && bp.y < BALL_R - 0.01 && bp.z > HEAD_Z + 0.3) {
      if (!state.inGutter) { state.inGutter = true; }
    }
    sfx.setRoll(bp.y > -0.2 && bp.z > HEAD_Z - 0.3 ? v : 0, state.inGutter);
    state.stillT = v < 0.25 ? state.stillT + dt : 0;
    if (bp.z < HEAD_Z + 3.5) snapshot();
    if (ph === 'rolling' && ballDone()) { state.phase = 'settle'; state.ballDoneT = 0; }
    if (state.phase === 'settle') {
      state.ballDoneT += dt;
      const moving = pins.some((p) => p.inWorld && p.body.position.y > -0.3 && (p.body.velocity.length() > 0.06 || p.body.angularVelocity.length() > 0.3));
      if ((state.ballDoneT > 1.4 && !moving) || state.ballDoneT > 4) { sfx.setRoll(0); finishRoll(); }
    }
    if (state.t > 14 && state.phase === 'rolling') { state.phase = 'settle'; }
  }
  animateDocao(dt);
  updateCamera(dt);
  updateConfetti(dt);
  // mira
  aim.position.set(state.pos, 0, 0.15);
  aim.rotation.y = -state.angle;
  drawTrail();
  renderer.render(scene, camera);
}

// ---------- início ----------
rackAll();
renderMenu();
setPhase('menu');
requestAnimationFrame(frame);

// gancho pra testes automáticos
window.__boliche = {
  state,
  start: (names) => startGame(names.map((name, i) => ({ name, skin: SKINS[i % SKINS.length].id }))),
  throwBall: (o) => { if (['position', 'aim', 'throw'].includes(state.phase)) { if (state.phase !== 'throw') setPhase('throw'); throwBall(o); return true; } return false; },
  score: () => state.players.map((p) => ({ name: p.name, rolls: p.rolls.slice(), total: scoreGame(p.rolls).total })),
  standing: standingCount,
  debug: { scene, camera, camLook, ballBody, pins, THREE },
};
