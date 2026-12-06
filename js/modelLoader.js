/* =========================================================================
   modelLoader.js — Hybrid 3D asset system
   Procedural Three.js meshes by default; silently upgraded by ./models/*.glb
   ========================================================================= */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PART_DEFS, clamp } from './physics.js';

export const PALETTE = {
  hull: 0xe9eef7,
  hullShade: 0xbfc8d8,
  dark: 0x0b1220,
  metal: 0x9aa7bd,
  steel: 0x5a6579,
  accent: 0x35e6ff,
  accent2: 0xffb020,
  accent3: 0xff5f7e,
  flameOuter: 0xff7b21,
  flameInner: 0x9df3ff,
  gold: 0xf6c453
};

/* GLB asset keys. Drop matching files into /models/ to auto-upgrade. */
export const PART_ASSETS = {
  nose: 'nose_cone',
  pod: 'command_pod',
  tank: 'fuel_tank',
  decoupler: 'decoupler',
  engine: 'engine',
  legs: 'landing_legs'
};
export const BODY_ASSETS = { earth: 'earth', moon: 'moon', mars: 'mars', saturn: 'saturn', custom: 'planet' };

/* --------------------------------------------------------- GLTF loading */
let gltfLoader = null;
const glbCache = new Map();
let modelIndexPromise = null;

/**
 * Discover which .glb files actually exist before requesting them so a
 * normal run never produces a burst of 404s. `models/manifest.json` is the
 * authoritative list; if it is missing, fall back to parsing a directory
 * listing (python http.server, some dev servers). Returns a Set of base names.
 */
function addGlbName(names, entry) {
  let file = String(entry || '').split('?')[0].split('#')[0];
  file = decodeURIComponent(file.split('/').pop() || '');
  if (file.toLowerCase().endsWith('.glb')) file = file.slice(0, -4);
  if (file) names.add(file);
}

function discoverModelNames() {
  if (!modelIndexPromise) {
    modelIndexPromise = (async () => {
      const names = new Set();
      try {
        const res = await fetch('./models/manifest.json', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data?.models;
          if (Array.isArray(list)) {
            for (const entry of list) addGlbName(names, entry);
            return names;
          }
        }
      } catch { /* no manifest — try a directory listing */ }

      try {
        const res = await fetch('./models/', { cache: 'no-store' });
        if (res.ok) {
          const html = await res.text();
          const rx = /href\s*=\s*["']([^"']+\.glb)["']/gi;
          let m;
          while ((m = rx.exec(html))) addGlbName(names, m[1]);
        }
      } catch { /* directory listings are optional */ }
      return names;
    })();
  }
  return modelIndexPromise;
}

export function loadGLB(name) {
  if (glbCache.has(name)) return glbCache.get(name);
  if (!gltfLoader) gltfLoader = new GLTFLoader();
  const p = discoverModelNames().then((names) => {
    if (!names.has(name)) return null;
    return new Promise((resolve) => {
      gltfLoader.load(
        `./models/${encodeURIComponent(name)}.glb`,
        (gltf) => resolve(gltf.scene || gltf.scenes?.[0] || null),
        undefined,
        () => resolve(null) // silent fallback on parse error
      );
    });
  });
  glbCache.set(name, p);
  return p;
}

/** Normalise a loaded GLB and park it at the part's base. */
export async function overridePartModel(partGroup, assetKey, targetHeight) {
  const model = await loadGLB(assetKey);
  if (!model || !partGroup) return null;
  const clone = cloneClean(model);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0.0001) return null;
  const s = targetHeight / size.y;
  clone.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(clone);
  const center = box2.getCenter(new THREE.Vector3());
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= box2.min.y;
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) o.material.side = THREE.FrontSide;
    }
  });
  partGroup.children.forEach((c) => { if (!c.userData.keep) c.visible = false; });
  partGroup.add(clone);
  return clone;
}

export async function overrideBodyModel(bodyGroup, kind, radius) {
  const key = BODY_ASSETS[kind] || kind;
  const model = await loadGLB(key);
  if (!model || !bodyGroup) return null;
  const clone = cloneClean(model);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDim) || maxDim <= 0) return null;
  clone.scale.setScalar((radius * 2) / maxDim);
  const box2 = new THREE.Box3().setFromObject(clone);
  const center = box2.getCenter(new THREE.Vector3());
  clone.position.sub(center);
  bodyGroup.add(clone);
  return clone;
}

function cloneClean(src) {
  const clone = src.clone(true);
  clone.traverse((o) => {
    if (o.isMesh) {
      o.geometry = o.geometry.clone();
      if (Array.isArray(o.material)) o.material = o.material.map((m) => m.clone());
      else if (o.material) o.material = o.material.clone();
    }
  });
  return clone;
}

/* ----------------------------------------------------------- materials */
const matCache = new Map();
function M(color, metalness = 0.6, roughness = 0.42, emissive = 0x000000, emissiveIntensity = 0) {
  const key = `${color}|${metalness}|${roughness}|${emissive}|${emissiveIntensity}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, metalness, roughness, emissive, emissiveIntensity
    }));
  }
  return matCache.get(key);
}
const basic = (color, opacity = 1, blending = THREE.NormalBlending) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, blending, depthWrite: opacity >= 1 });

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ------------------------------------------------------------ part meshes */
function buildNose() {
  const g = new THREE.Group();
  const h = PART_DEFS.nose.height;
  const cone = mesh(new THREE.ConeGeometry(0.92, h, 40), M(PALETTE.hull, 0.35, 0.5));
  cone.position.y = h / 2;
  g.add(cone);
  const tip = mesh(new THREE.SphereGeometry(0.07, 16, 12), M(PALETTE.metal));
  tip.position.y = h + 0.02;
  g.add(tip);
  const band = mesh(new THREE.TorusGeometry(0.83, 0.035, 8, 40), M(PALETTE.accent, 0.4, 0.3, PALETTE.accent, 1.6));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.35;
  g.add(band);
  return g;
}

function buildPod() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.15, 36), M(PALETTE.hull, 0.35, 0.42), 0, 0.575, 0));
  const shoulder = mesh(new THREE.CylinderGeometry(0.5, 1.15, 1.05, 36), M(PALETTE.hull, 0.35, 0.42));
  shoulder.position.y = 1.675;
  g.add(shoulder);
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32), M(PALETTE.dark), 0, 2.2, 0));
  // windows
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const frame = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 20), M(PALETTE.steel, 0.9, 0.25));
    frame.rotation.z = Math.PI / 2;
    frame.rotation.y = a;
    frame.position.set(Math.sin(a) * 1.04, 0.82, Math.cos(a) * 1.04);
    g.add(frame);
    const glass = mesh(new THREE.CircleGeometry(0.14, 20), basic(0x9ff6ff, 0.95));
    glass.position.set(Math.sin(a) * 1.08, 0.82, Math.cos(a) * 1.08);
    glass.lookAt(Math.sin(a) * 4, 0.82, Math.cos(a) * 4);
    glass.castShadow = false;
    g.add(glass);
  }
  // hatch + RCS
  const hatch = mesh(new THREE.BoxGeometry(0.42, 0.62, 0.08), M(PALETTE.steel, 0.8, 0.35));
  hatch.position.set(0, 0.6, -1.1);
  g.add(hatch);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const rcs = mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), M(PALETTE.steel, 0.9, 0.3));
    rcs.position.set(Math.sin(a) * 0.62, 2.14, Math.cos(a) * 0.62);
    g.add(rcs);
  }
  const antenna = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), M(PALETTE.metal));
  antenna.position.set(0.32, 2.5, 0.1);
  g.add(antenna);
  const beacon = mesh(new THREE.SphereGeometry(0.055, 10, 8), basic(PALETTE.accent3));
  beacon.position.set(0.32, 2.87, 0.1);
  beacon.userData.beacon = true;
  g.add(beacon);
  return g;
}

function buildTank() {
  const g = new THREE.Group();
  const h = PART_DEFS.tank.height;
  const r = 1.0;
  g.add(mesh(new THREE.CylinderGeometry(r, r, h - 0.5, 40), M(PALETTE.hull, 0.42, 0.38), 0, h / 2, 0));
  const capTop = mesh(new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.hull, 0.42, 0.38));
  capTop.scale.y = 0.45;
  capTop.position.y = h - 0.25;
  g.add(capTop);
  const capBot = mesh(new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.hull, 0.42, 0.38));
  capBot.scale.y = -0.45;
  capBot.position.y = 0.25;
  g.add(capBot);
  for (const y of [1.35, 2.7, 4.05]) {
    const ring = mesh(new THREE.TorusGeometry(r + 0.008, 0.045, 8, 44), M(PALETTE.hullShade, 0.7, 0.35));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  const stripe = mesh(new THREE.TorusGeometry(r + 0.012, 0.028, 8, 44), M(PALETTE.accent, 0.3, 0.25, PALETTE.accent, 1.8));
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 3.38;
  g.add(stripe);
  // raceway conduit
  const conduit = mesh(new THREE.BoxGeometry(0.12, h - 1.2, 0.12), M(PALETTE.steel, 0.85, 0.32));
  conduit.position.set(0.98, h / 2, 0);
  g.add(conduit);
  // flag decal
  const flag = mesh(new THREE.BoxGeometry(0.5, 0.3, 0.02), basic(0x2b6cff));
  flag.position.set(0.0, 4.55, 1.0);
  g.add(flag);
  const flag2 = mesh(new THREE.BoxGeometry(0.5, 0.1, 0.022), basic(0xff5f7e));
  flag2.position.set(0, 4.63, 1.02);
  g.add(flag2);
  return g;
}

function buildDecoupler() {
  const g = new THREE.Group();
  const h = PART_DEFS.decoupler.height;
  g.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, h, 32), M(PALETTE.dark, 0.8, 0.3), 0, h / 2, 0));
  for (const y of [0.03, h - 0.03]) {
    const ring = mesh(new THREE.TorusGeometry(1.005, 0.028, 8, 36), M(PALETTE.accent2, 0.5, 0.3, PALETTE.accent2, 1.4));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), M(PALETTE.steel, 0.9, 0.25));
    b.position.set(Math.sin(a) * 0.98, h / 2, Math.cos(a) * 0.98);
    g.add(b);
  }
  return g;
}

function buildEngine(engineCfg) {
  const g = new THREE.Group();
  const nozzle = engineCfg?.nozzle || 'bell';
  const scale = clamp(engineCfg?.scale || 1, 0.5, 1.5);
  const accent = engineCfg?.fuel === 'solid' ? PALETTE.accent2 : PALETTE.accent;

  if (nozzle === 'aerospike') {
    const ring = mesh(new THREE.CylinderGeometry(0.86, 0.52, 1.5, 36, 1, true), M(PALETTE.steel, 0.95, 0.28));
    ring.material.side = THREE.DoubleSide;
    ring.position.y = 0.75;
    g.add(ring);
    const spike = mesh(new THREE.ConeGeometry(0.42, 1.6, 28), M(PALETTE.metal, 0.95, 0.22));
    spike.rotation.x = Math.PI;
    spike.position.y = 0.95;
    g.add(spike);
    const throat = mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.35, 28), M(PALETTE.steel, 0.9, 0.3));
    throat.position.y = 1.62;
    g.add(throat);
  } else if (nozzle === 'delta') {
    const bell = mesh(new THREE.CylinderGeometry(0.36, 0.78, 1.45, 32, 1, true), M(PALETTE.steel, 0.95, 0.25));
    bell.material.side = THREE.DoubleSide;
    bell.position.y = 0.8;
    g.add(bell);
  } else {
    const points = [];
    const n = 22;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const y = 0.1 + t * 1.45;
      const r = 0.36 + 0.4 * Math.pow(1 - t, 2.3);
      points.push(new THREE.Vector2(r, y));
    }
    const bell = mesh(new THREE.LatheGeometry(points, 40), M(PALETTE.steel, 0.95, 0.24));
    bell.material.side = THREE.DoubleSide;
    g.add(bell);
  }

  // glowing throat
  const glow = mesh(new THREE.CircleGeometry(0.42, 28), basic(PALETTE.flameOuter));
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.08;
  glow.castShadow = false;
  g.add(glow);

  // chamber + pumps
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.85, 28), M(PALETTE.metal, 0.9, 0.3), 0, 1.95, 0));
  const pump = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.78, 18), M(PALETTE.steel, 0.9, 0.28));
  pump.position.set(0.56, 1.85, 0.1);
  g.add(pump);
  const exhaustPipe = mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16, Math.PI * 1.2), M(PALETTE.steel, 0.9, 0.32));
  exhaustPipe.position.set(0.5, 1.45, 0.1);
  exhaustPipe.rotation.set(Math.PI / 2, 0, 0.3);
  g.add(exhaustPipe);
  const gimbal = mesh(new THREE.TorusGeometry(0.44, 0.07, 10, 28), M(PALETTE.dark, 0.8, 0.35));
  gimbal.rotation.x = Math.PI / 2;
  gimbal.position.y = 2.35;
  g.add(gimbal);
  g.add(mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.22, 24), M(PALETTE.steel, 0.9, 0.3), 0, 2.55, 0));
  const trim = mesh(new THREE.TorusGeometry(0.79, 0.02, 6, 40), M(accent, 0.3, 0.3, accent, 2));
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.12;
  g.add(trim);
  g.scale.setScalar(scale);
  return g;
}

function buildLegs() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const strut = mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.9, 10), M(PALETTE.metal, 0.9, 0.3));
    strut.position.set(0.68, 0.0, 0);
    strut.rotation.z = -0.62;
    pivot.add(strut);
    const piston = mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 10), M(PALETTE.steel, 0.9, 0.28));
    piston.position.set(0.42, 0.25, 0);
    piston.rotation.z = -0.62;
    pivot.add(piston);
    const foot = mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.09, 18), M(PALETTE.dark, 0.8, 0.4));
    foot.position.set(1.12, -0.72, 0);
    pivot.add(foot);
    const strip = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), basic(PALETTE.accent2));
    strip.position.set(0.8, 0.5, 0);
    pivot.add(strip);
    g.add(pivot);
  }
  g.add(mesh(new THREE.TorusGeometry(1.0, 0.04, 8, 36), M(PALETTE.steel, 0.9, 0.3), 0, 0.85, 0));
  return g;
}

const BUILDERS = { nose: buildNose, pod: buildPod, tank: buildTank, decoupler: buildDecoupler, legs: buildLegs };

/* -------------------------------------------------------------- rocket */
/**
 * Build a complete stacked rocket. Returns a THREE.Group whose base is y=0.
 * userData: { height, radius, flames, enginePositions, lights }
 */
export function createRocket(parts, engineCfg, opts = {}) {
  const { withFlames = true, external = true } = opts;
  const group = new THREE.Group();
  const flames = [];
  const enginePositions = [];
  let cursor = 0;
  let maxRadius = 0.5;

  for (const part of parts) {
    const def = PART_DEFS[part.type];
    if (!def) continue;
    let g;
    if (part.type === 'engine') g = buildEngine(engineCfg);
    else g = BUILDERS[part.type] ? BUILDERS[part.type]() : null;
    if (!g) continue;
    g.position.y = cursor;
    g.userData.partId = part.id;
    g.userData.partType = part.type;
    group.add(g);
    maxRadius = Math.max(maxRadius, def.radius * (part.type === 'engine' ? clamp(engineCfg?.scale || 1, 0.5, 1.5) : 1));

    if (part.type === 'engine' && withFlames) {
      const flame = createFlame(engineCfg?.scale || 1);
      flame.position.set(0, cursor, 0);
      group.add(flame);
      flames.push(flame);
      enginePositions.push(cursor);
    }
    if (part.type === 'legs') {
      g.userData.legs = true;
    }
    cursor += def.height;

    if (external) {
      overridePartModel(g, PART_ASSETS[part.type], def.height * (part.type === 'engine' ? 1.02 : 0.98))
        .then((m) => { if (m) g.userData.overridden = true; })
        .catch(() => {});
    }
  }

  if (withFlames && flames.length) {
    const light = new THREE.PointLight(PALETTE.flameOuter, 0, 30, 2);
    light.position.set(0, Math.max(cursor * 0.15, 0.5), 0);
    group.add(light);
    group.userData.engineLight = light;
  }

  group.userData.height = cursor;
  group.userData.radius = maxRadius;
  group.userData.flames = flames;
  group.userData.enginePositions = enginePositions;
  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return group;
}

export function createFlame(scale = 1) {
  const g = new THREE.Group();
  const outer = mesh(
    new THREE.ConeGeometry(0.52 * scale, 2.6 * scale, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: PALETTE.flameOuter, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })
  );
  outer.rotation.x = Math.PI;
  outer.position.y = -1.3 * scale;
  outer.castShadow = false;
  g.add(outer);
  const inner = mesh(
    new THREE.ConeGeometry(0.26 * scale, 1.45 * scale, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: PALETTE.flameInner, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })
  );
  inner.rotation.x = Math.PI;
  inner.position.y = -0.75 * scale;
  inner.castShadow = false;
  g.add(inner);
  g.userData.outer = outer;
  g.userData.inner = inner;
  g.visible = false;
  return g;
}

/** Animate flames + beacon. */
export function updateRocketFX(rocket, time, throttle = 0, active = true) {
  const flames = rocket?.userData?.flames || [];
  const power = clamp(throttle / 100, 0, 1);
  for (let i = 0; i < flames.length; i++) {
    const f = flames[i];
    const on = active && power > 0.01;
    f.visible = on;
    if (!on) continue;
    const flick = 0.82 + Math.sin(time * 47 + i * 2.1) * 0.12 + Math.random() * 0.12;
    f.scale.set(0.85 + power * 0.35, (0.55 + power * 0.9) * flick, 0.85 + power * 0.35);
    f.userData.outer.material.opacity = 0.5 + power * 0.35;
    f.userData.inner.material.opacity = 0.65 + power * 0.3;
  }
  const light = rocket?.userData?.engineLight;
  if (light) light.intensity = active && power > 0.01 ? 60 + power * 140 + Math.random() * 20 : 0;
  rocket?.traverse((o) => {
    if (o.userData?.beacon) o.material.opacity = 0.35 + (Math.sin(time * 4) * 0.5 + 0.5) * 0.65;
  });
}

/* --------------------------------------------------------------- bodies */
const textureCache = new Map();

function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function planetTexture(kind) {
  if (textureCache.has(kind)) return textureCache.get(kind);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const rnd = seeded({ earth: 7, moon: 31, mars: 19, saturn: 41, custom: 73 }[kind] || 11);

  if (kind === 'earth') {
    const grd = ctx.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#dff6ff');
    grd.addColorStop(0.12, '#1b6fd0');
    grd.addColorStop(0.5, '#0e4d9b');
    grd.addColorStop(0.88, '#1b6fd0');
    grd.addColorStop(1, '#e8f8ff');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1024, 512);
    // continents
    ctx.globalAlpha = 0.92;
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1024, y = 90 + rnd() * 330;
      const r = 25 + rnd() * 95;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += 0.35) {
        const rr = r * (0.55 + rnd() * 0.7);
        const px = x + Math.cos(a) * rr * 1.5;
        const py = y + Math.sin(a) * rr;
        a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = ['#2c7a3f', '#3d8a49', '#7d6b3a', '#275f36'][Math.floor(rnd() * 4)];
      ctx.fill();
    }
    // clouds
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 1024, y = 40 + rnd() * 430;
      ctx.beginPath();
      ctx.ellipse(x, y, 14 + rnd() * 55, 4 + rnd() * 11, rnd() * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // ice caps
    ctx.fillStyle = '#f2fbff'; ctx.fillRect(0, 0, 1024, 22); ctx.fillRect(0, 490, 1024, 22);
  } else if (kind === 'moon') {
    ctx.fillStyle = '#9aa3b0'; ctx.fillRect(0, 0, 1024, 512);
    // maria
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(70,78,92,${0.14 + rnd() * 0.18})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * 1024, rnd() * 512, 45 + rnd() * 130, 30 + rnd() * 80, rnd(), 0, Math.PI * 2);
      ctx.fill();
    }
    // craters
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 1024, y = rnd() * 512, r = 1.5 + rnd() * 14;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(55,62,74,${0.12 + rnd() * 0.3})`; ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(215,221,230,${0.08 + rnd() * 0.18})`; ctx.fill();
    }
  } else if (kind === 'mars') {
    const grd = ctx.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#e8d9c2'); grd.addColorStop(0.18, '#c96a3c');
    grd.addColorStop(0.5, '#a9472a'); grd.addColorStop(0.85, '#c96a3c'); grd.addColorStop(1, '#eadcc7');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(${90 + rnd() * 70},${38 + rnd() * 30},${22 + rnd() * 20},${0.1 + rnd() * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * 1024, rnd() * 512, 20 + rnd() * 120, 8 + rnd() * 45, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,245,235,0.82)';
    ctx.fillRect(0, 0, 1024, 26); ctx.fillRect(0, 488, 1024, 24);
  } else if (kind === 'saturn') {
    const grd = ctx.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#c9b184'); grd.addColorStop(0.16, '#e8d5a8');
    grd.addColorStop(0.32, '#d8bf8e'); grd.addColorStop(0.48, '#f2e2bd');
    grd.addColorStop(0.6, '#cbb17e'); grd.addColorStop(0.76, '#e6d2a3');
    grd.addColorStop(0.9, '#c2a878'); grd.addColorStop(1, '#ab9268');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = `rgba(${120 + rnd() * 90},${95 + rnd() * 70},${55 + rnd() * 55},${0.08 + rnd() * 0.2})`;
      ctx.fillRect(0, rnd() * 512, 1024, 1 + rnd() * 9);
    }
    ctx.fillStyle = 'rgba(180,160,120,0.5)';
    ctx.beginPath(); ctx.ellipse(700, 260, 140, 42, 0.2, 0, Math.PI * 2); ctx.fill();
  } else {
    const grd = ctx.createLinearGradient(0, 0, 1024, 512);
    grd.addColorStop(0, '#0d3b46'); grd.addColorStop(0.5, '#1f7f7a'); grd.addColorStop(1, '#0b2a3a');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 130; i++) {
      ctx.fillStyle = `rgba(${80 + rnd() * 120},${200 + rnd() * 55},${190 + rnd() * 55},${0.05 + rnd() * 0.22})`;
      ctx.beginPath(); ctx.arc(rnd() * 1024, rnd() * 512, 3 + rnd() * 38, 0, Math.PI * 2); ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(kind, tex);
  return tex;
}

function glowTexture(color) {
  const key = `glow-${color}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.28, `${color}bb`);
  g.addColorStop(0.65, `${color}22`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

const BODY_TINTS = {
  earth: { atmo: '#5fc8ff', emissive: 0x03101f },
  moon: { atmo: '#8fb4c9', emissive: 0x02040a },
  mars: { atmo: '#ff9a5c', emissive: 0x140704 },
  saturn: { atmo: '#ffe0a3', emissive: 0x1a1206 },
  custom: { atmo: '#8affea', emissive: 0x021814 }
};

export function createCelestialBody(kind = 'earth', { radius = 40, external = true, clouds = true } = {}) {
  const group = new THREE.Group();
  const tex = planetTexture(kind);
  const tint = BODY_TINTS[kind] || BODY_TINTS.custom;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.94, metalness: 0.05,
    emissive: new THREE.Color(tint.emissive), emissiveIntensity: 0.6
  });
  const sphere = mesh(new THREE.SphereGeometry(radius, 72, 48), mat);
  group.add(sphere);

  if (kind === 'earth' && clouds) {
    const cloudMat = new THREE.MeshStandardMaterial({
      map: planetTexture('earth'), transparent: true, opacity: 0.14,
      roughness: 1, metalness: 0, depthWrite: false
    });
    const cloud = mesh(new THREE.SphereGeometry(radius * 1.008, 64, 40), cloudMat);
    group.add(cloud);
    group.userData.clouds = cloud;
  }

  // atmospheric glow sprite
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(tint.atmo), color: 0xffffff, transparent: true,
    opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  const glowScale = radius * 2.9;
  glow.scale.set(glowScale, glowScale, 1);
  glow.userData.isGlow = true;
  group.add(glow);

  if (kind === 'saturn') {
    const rings = new THREE.Group();
    const bands = 34;
    const inner = radius * 1.32;
    const outer = radius * 2.3;
    const rnd = seeded(97);
    for (let i = 0; i < bands; i++) {
      const t0 = i / bands;
      const t1 = (i + 0.82) / bands;
      if (rnd() < 0.13) continue;
      const geo = new THREE.RingGeometry(inner + (outer - inner) * t0, inner + (outer - inner) * t1, 128);
      const shade = 0.55 + rnd() * 0.4;
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.85 * shade, 0.78 * shade, 0.6 * shade),
        transparent: true, opacity: 0.35 + rnd() * 0.4,
        side: THREE.DoubleSide, depthWrite: false
      });
      const ring = new THREE.Mesh(geo, m);
      ring.rotation.x = Math.PI / 2;
      rings.add(ring);
    }
    group.add(rings);
    group.userData.rings = rings;
  }

  group.userData.kind = kind;
  group.userData.radius = radius;
  group.userData.sphere = sphere;

  if (external) {
    overrideBodyModel(group, kind, radius).then((m) => {
      if (m) {
        sphere.visible = false;
        if (group.userData.clouds) group.userData.clouds.visible = false;
        group.userData.overridden = true;
      }
    }).catch(() => {});
  }
  return group;
}

/* --------------------------------------------------------------- extras */
export function createStars({ count = 2600, minRadius = 320, maxRadius = 900 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = minRadius + Math.random() * (maxRadius - minRadius);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const tint = Math.random();
    colors[i * 3] = 0.6 + tint * 0.4;
    colors[i * 3 + 1] = 0.75 + tint * 0.25;
    colors[i * 3 + 2] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.35, sizeAttenuation: true, vertexColors: true,
    transparent: true, opacity: 0.9, depthWrite: false
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'starfield';
  return points;
}

export function createLaunchPad({ size = 1 } = {}) {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(4.4 * size, 4.9 * size, 0.55, 8), M(0x1a2434, 0.4, 0.85));
  base.position.y = -0.275;
  base.receiveShadow = true;
  g.add(base);
  const deck = mesh(new THREE.CylinderGeometry(3.2 * size, 3.5 * size, 0.16, 8), M(0x27334a, 0.5, 0.7));
  deck.position.y = 0.06;
  g.add(deck);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strip = mesh(new THREE.BoxGeometry(0.14, 0.03, 3.2 * size), basic(PALETTE.accent, 0.8));
    strip.position.set(Math.sin(a) * 2.1 * size, 0.15, Math.cos(a) * 2.1 * size);
    strip.rotation.y = a;
    g.add(strip);
  }
  const ring = mesh(new THREE.TorusGeometry(3.0 * size, 0.05, 8, 8), M(PALETTE.accent, 0.4, 0.3, PALETTE.accent, 1.5));
  ring.rotation.x = Math.PI / 2;
  ring.rotation.z = Math.PI / 8;
  ring.position.y = 0.16;
  g.add(ring);
  // service tower
  const tower = new THREE.Group();
  const H = 8.5 * size;
  for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) {
    const leg = mesh(new THREE.BoxGeometry(0.13, H, 0.13), M(0x7c8698, 0.85, 0.35));
    leg.position.set(x * size, H / 2, z * size);
    tower.add(leg);
  }
  for (let y = 1; y < 8; y += 1.3) {
    const beam = mesh(new THREE.BoxGeometry(4.7 * size, 0.08, 0.08), M(0x5c6577, 0.85, 0.4));
    beam.position.set(0, y * size, -2.3 * size);
    tower.add(beam);
    const beam2 = beam.clone();
    beam2.position.z = 2.3 * size;
    tower.add(beam2);
  }
  const arm = mesh(new THREE.BoxGeometry(2.2 * size, 0.16, 0.6 * size), M(0x6d7788, 0.85, 0.35));
  arm.position.set(-1.3 * size, 5.6 * size, 0);
  tower.add(arm);
  const beacon = mesh(new THREE.SphereGeometry(0.08, 8, 8), basic(PALETTE.accent3));
  beacon.position.set(0, H + 0.08, 0);
  tower.add(beacon);
  g.add(tower);
  g.userData.tower = tower;
  return g;
}

export function createGroundGrid(size = 160) {
  const grid = new THREE.GridHelper(size, size / 2, 0x18465a, 0x0d2430);
  grid.position.y = 0;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  return grid;
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isSprite && o.material?.map && !textureCache.has(o.material.map)) {
      // sprite textures are cached; nothing to release
    }
  });
  if (root.parent) root.parent.remove(root);
}
