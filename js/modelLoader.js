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
  legs: 'landing_legs',
  satellite: 'satellite_payload',
  fairing: 'payload_fairing',
  heatshield: 'heat_shield',
  parachute: 'parachute'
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

/* --------------------------------------------------------- flag decal */
/* The local ./assets file is preferred for offline halls, then the online
   source, and finally a procedural canvas so the decal is never black. */
const FLAG_SOURCES = [
  './assets/flag.svg',
  './assets/flag.png',
  'https://upload.wikimedia.org/wikipedia/commons/6/68/Flag_of_Shan_State.svg'
];
let flagTexture = null;

function drawFallbackFlag() {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 600;
  const ctx = c.getContext('2d');
  const h = c.height / 3;
  ctx.fillStyle = '#F5D033'; ctx.fillRect(0, 0, c.width, h);
  ctx.fillStyle = '#009E49'; ctx.fillRect(0, h, c.width, h);
  ctx.fillStyle = '#EA2839'; ctx.fillRect(0, h * 2, c.width, h);
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, c.height * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  return c;
}

/** Shared flag texture (starts as the canvas fallback, upgrades async). */
export function getFlagTexture() {
  if (flagTexture) return flagTexture;
  const tex = new THREE.CanvasTexture(drawFallbackFlag());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  flagTexture = tex;

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const trySource = (i) => {
    if (i >= FLAG_SOURCES.length) return;
    loader.load(
      FLAG_SOURCES[i],
      (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 8;
        tex.image = loaded.image;
        tex.needsUpdate = true;
      },
      undefined,
      () => trySource(i + 1)
    );
  };
  trySource(0);
  return tex;
}

/** Curved flag emblem that hugs the cylindrical hull (+5 mm offset). */
function buildFlagDecal(centerAngle = 0) {
  const radius = 1.005; // 5 mm above the 1.0 m tank hull
  const arc = 0.7;
  const height = 0.47;
  const decal = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 32, 1, true, centerAngle - arc / 2, arc),
    new THREE.MeshBasicMaterial({
      map: getFlagTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false
    })
  );
  decal.castShadow = false;
  decal.receiveShadow = false;
  decal.renderOrder = 2;
  decal.userData.flagDecal = true;
  decal.userData.keep = true;
  return decal;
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
  // Curved flag emblem beside the vertical team-name decal.
  // Team name spans ±(π·0.18) around the front (+Z); place the flag just
  // past its right edge with a small gap so the two never overlap.
  const TEAM_HALF_ARC = Math.PI * 0.18;
  const FLAG_HALF_ARC = 0.35;
  const FLAG_GAP = 0.12;
  const flag = buildFlagDecal(TEAM_HALF_ARC + FLAG_GAP + FLAG_HALF_ARC);
  flag.position.y = 4.35;
  g.add(flag);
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

/* ------------------------------------------- payload / recovery meshes */
function buildFairing() {
  const g = new THREE.Group();
  const h = PART_DEFS.fairing.height;
  const shell = mesh(new THREE.CylinderGeometry(1.05, 1.16, h - 0.7, 40, 1, true), M(PALETTE.hull, 0.4, 0.48));
  shell.material.side = THREE.DoubleSide;
  shell.position.y = (h - 0.7) / 2;
  g.add(shell);
  const cap = mesh(new THREE.SphereGeometry(1.05, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.hull, 0.4, 0.48));
  cap.scale.y = 0.62;
  cap.position.y = h - 0.7;
  g.add(cap);
  for (const y of [0.12, h - 0.82]) {
    const ring = mesh(new THREE.TorusGeometry(1.1, 0.022, 6, 48), M(PALETTE.accent, 0.35, 0.3, PALETTE.accent, 1.2));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }
  const seam = mesh(new THREE.BoxGeometry(0.03, h - 0.9, 0.05), M(PALETTE.steel, 0.9, 0.3));
  seam.position.set(0, (h - 0.9) / 2, 1.1);
  g.add(seam);
  return g;
}

function buildSatellitePart() {
  const g = new THREE.Group();
  const h = PART_DEFS.satellite.height;
  g.add(mesh(new THREE.BoxGeometry(0.82, 0.5, 0.82), M(0xd6deea, 0.7, 0.32), 0, h * 0.45, 0));
  g.add(mesh(new THREE.BoxGeometry(0.84, 0.16, 0.84), M(PALETTE.gold, 0.85, 0.3), 0, h * 0.16, 0));
  for (const side of [-1, 1]) {
    const panel = mesh(new THREE.BoxGeometry(0.05, 0.3, 0.66), M(0x1d4ed8, 0.5, 0.4), side * 0.46, h * 0.45, 0);
    panel.userData.solarPanel = true;
    g.add(panel);
  }
  const dish = mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.hull, 0.6, 0.4), 0, h * 0.78, 0);
  dish.rotation.x = Math.PI;
  g.add(dish);
  return g;
}

function buildHeatShield() {
  const g = new THREE.Group();
  const h = PART_DEFS.heatshield.height;
  g.add(mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.1, 44), M(0x2a1d17, 0.25, 0.92), 0, h - 0.06, 0));
  const ablative = mesh(new THREE.ConeGeometry(1.18, 0.52, 44), M(0x4a2c22, 0.2, 0.95));
  ablative.rotation.x = Math.PI;
  ablative.position.y = 0.18;
  g.add(ablative);
  const rim = mesh(new THREE.TorusGeometry(1.19, 0.032, 8, 52), M(PALETTE.accent2, 0.5, 0.35, PALETTE.accent2, 0.8));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = h - 0.06;
  g.add(rim);
  return g;
}

function buildParachute() {
  const g = new THREE.Group();
  const h = PART_DEFS.parachute.height;
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.56, h * 0.55, 26), M(PALETTE.hullShade, 0.5, 0.5), 0, h * 0.28, 0));
  const cap = mesh(new THREE.SphereGeometry(0.5, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.accent2, 0.4, 0.45));
  cap.scale.y = 0.55;
  cap.position.y = h * 0.55;
  g.add(cap);
  const cord = mesh(new THREE.TorusGeometry(0.34, 0.014, 5, 30), M(PALETTE.steel, 0.8, 0.4));
  cord.rotation.x = Math.PI / 2;
  cord.position.y = h * 0.08;
  g.add(cord);
  return g;
}

const BUILDERS = {
  nose: buildNose, pod: buildPod, tank: buildTank, decoupler: buildDecoupler, legs: buildLegs,
  fairing: buildFairing, satellite: buildSatellitePart, heatshield: buildHeatShield, parachute: buildParachute
};

/* --------------------------------------------------------- team decals */
/** Draw the team name vertically on a tall canvas (no external fonts needed). */
function drawTeamTexture(canvas, rawText) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const text = String(rawText || '').toUpperCase().slice(0, 24);
  if (!text) return;

  // subtle dark strip so the white lettering stays readable on any hull
  const band = ctx.createLinearGradient(0, 0, W, 0);
  band.addColorStop(0, 'rgba(5, 16, 26, 0)');
  band.addColorStop(0.18, 'rgba(5, 16, 26, 0.62)');
  band.addColorStop(0.82, 'rgba(5, 16, 26, 0.62)');
  band.addColorStop(1, 'rgba(5, 16, 26, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 40, W, H - 80);

  const chars = [...text];
  const size = Math.max(34, Math.min(120, Math.floor((H - 140) / Math.max(chars.length, 1))));
  ctx.font = `700 ${size}px "Segoe UI", "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8fbff';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.95)';
  ctx.shadowBlur = Math.max(10, size * 0.22);

  const step = size * 0.98;
  let y = H / 2 - (chars.length - 1) * step / 2;
  for (const ch of chars) {
    ctx.fillText(ch, W / 2, y);
    y += step;
  }
}

function createTeamDecal(text, radius, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  drawTeamTexture(canvas, text);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const arc = Math.PI * 0.36;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 32, 1, true, -arc / 2, arc);
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false,
    side: THREE.FrontSide, opacity: 0.96
  });
  const decal = new THREE.Mesh(geo, material);
  decal.castShadow = false;
  decal.receiveShadow = false;
  decal.renderOrder = 3;
  decal.userData.teamDecal = true;
  decal.userData.keep = true;
  decal.userData.decalCanvas = canvas;
  decal.userData.decalTexture = texture;
  return decal;
}

/** Repaint every team decal on a rocket (called live while the name is typed). */
export function updateTeamDecal(rocket, text) {
  if (!rocket) return;
  rocket.traverse((o) => {
    if (o.userData?.teamDecal && o.userData.decalCanvas) {
      drawTeamTexture(o.userData.decalCanvas, text);
      o.userData.decalTexture.needsUpdate = true;
    }
  });
}

/* ------------------------------------------- free-flying satellite prop */
export function createSatellite() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), M(0xd6deea, 0.7, 0.32)));
  g.add(mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), M(PALETTE.gold, 0.85, 0.3), 0, -0.32, 0));
  const dish = mesh(new THREE.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(PALETTE.hull, 0.6, 0.4), 0, 0.3, 0);
  dish.rotation.x = Math.PI;
  g.add(dish);
  const panels = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.46, 0, 0);
    const panel = mesh(new THREE.BoxGeometry(1.5, 0.03, 0.62), M(0x1d4ed8, 0.45, 0.4), side * 0.75, 0, 0);
    panel.castShadow = false;
    pivot.add(panel);
    pivot.rotation.z = side * Math.PI / 2; // folded against the bus
    g.add(pivot);
    panels.push({ pivot, side });
  }
  g.userData.panels = panels;
  g.userData.deploy = 0;
  return g;
}

/** Unfold the solar panels from 0 (stowed) to 1 (open). */
export function updateSatelliteDeploy(sat, progress) {
  if (!sat) return;
  const p = clamp(progress, 0, 1);
  sat.userData.deploy = p;
  for (const { pivot, side } of sat.userData.panels || []) {
    pivot.rotation.z = side * (Math.PI / 2) * (1 - p);
  }
}

/* ------------------------------------------------------- explosion VFX */
const fxTextureCache = new Map();

function radialTexture(key, stops) {
  if (fxTextureCache.has(key)) return fxTextureCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  fxTextureCache.set(key, tex);
  return tex;
}

const smokeMap = () => radialTexture('smoke', [
  [0, 'rgba(210,220,230,0.85)'],
  [0.45, 'rgba(120,130,145,0.45)'],
  [1, 'rgba(40,45,55,0)']
]);
const scorchMap = () => radialTexture('scorch', [
  [0, 'rgba(10,8,6,0.95)'],
  [0.5, 'rgba(25,18,12,0.7)'],
  [0.85, 'rgba(40,30,20,0.25)'],
  [1, 'rgba(0,0,0,0)']
]);

function fireball(color, radius, opacity) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 16),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
}

/**
 * Spawn a multi-layered explosion at a world position: fireball, plasma
 * shell, shockwave, tumbling debris, smoke and a ground scorch mark.
 * Animate with updateExplosions(scene, dt).
 */
export function triggerExplosion(scene, position, failureReason = '', opts = {}) {
  if (!scene) return null;
  const pos = position?.isVector3 ? position.clone() : new THREE.Vector3(position?.x || 0, position?.y || 0, position?.z || 0);
  const gravity = opts.gravity ?? 4;
  const ground = opts.ground ?? pos.y < 12;

  const group = new THREE.Group();
  group.position.copy(pos);
  scene.add(group);

  const particles = [];
  const add = (mesh, data) => { group.add(mesh); particles.push({ mesh, age: 0, ...data }); };

  // inner core: white → amber
  {
    const m = fireball(0xffffff, 1, 1);
    add(m, { kind: 'fire', life: 0.55, from: 0.6, to: 5.2, alpha: 1, c0: new THREE.Color(0xffffff), c1: new THREE.Color(0xfbbf24) });
  }
  // outer plasma shell: orange → red
  {
    const m = fireball(0xf97316, 1.6, 0.85);
    add(m, { kind: 'fire', life: 0.95, from: 0.5, to: 8.5, alpha: 0.85, c0: new THREE.Color(0xf97316), c1: new THREE.Color(0xef4444) });
  }
  // secondary plasma lobes for an irregular fireball
  for (let i = 0; i < 4; i++) {
    const m = fireball(i % 2 ? 0xff8a2a : 0xff4d2a, 0.8, 0.75);
    const a = (i / 4) * Math.PI * 2;
    m.position.set(Math.cos(a) * 0.8, Math.random() * 0.8, Math.sin(a) * 0.8);
    add(m, { kind: 'fire', life: 0.8 + i * 0.08, from: 0.4, to: 4.4 + i, alpha: 0.7, c0: new THREE.Color(0xffb347), c1: new THREE.Color(0xd92b1f) });
  }
  // shockwave ring
  {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 72),
      new THREE.MeshBasicMaterial({ color: 0xbdf6ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    add(m, { kind: 'shock', life: 0.9, to: 22 });
  }
  // tumbling debris
  const debrisColors = [PALETTE.hull, PALETTE.hullShade, PALETTE.steel, PALETTE.metal, PALETTE.accent2, PALETTE.dark];
  for (let i = 0; i < 16; i++) {
    const big = i < 4;
    const size = big ? 0.6 + Math.random() * 0.7 : 0.16 + Math.random() * 0.4;
    const geo = i % 3 === 0
      ? new THREE.CylinderGeometry(size * 0.4, size * 0.55, size * 1.6, 8)
      : new THREE.BoxGeometry(size, size * (0.5 + Math.random()), size * 0.8);
    const mat = new THREE.MeshStandardMaterial({ color: debrisColors[i % debrisColors.length], metalness: 0.6, roughness: 0.4 });
    const m = new THREE.Mesh(geo, mat);
    const a = Math.random() * Math.PI * 2;
    const up = 0.4 + Math.random() * 1.4;
    const out = 3 + Math.random() * 9;
    add(m, {
      kind: 'debris', life: 3 + Math.random() * 1.8, gravity,
      vel: new THREE.Vector3(Math.cos(a) * out, up * 4, Math.sin(a) * out),
      spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9)
    });
  }
  // billowing smoke
  for (let i = 0; i < 10; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeMap(), color: 0x8c98a8, transparent: true, opacity: 0.5, depthWrite: false
    }));
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 2.2;
    sprite.position.set(Math.cos(a) * r, Math.random() * 1.5, Math.sin(a) * r);
    add(sprite, {
      kind: 'smoke', life: 3.5 + Math.random() * 2,
      from: 1.5 + Math.random(), to: 6 + Math.random() * 4,
      rise: 2.2 + Math.random() * 2,
      drift: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0, (Math.random() - 0.5) * 1.4)
    });
  }
  // scorch mark on the surface
  if (ground) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 48),
      new THREE.MeshBasicMaterial({ map: scorchMap(), transparent: true, opacity: 0, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, -pos.y + 0.03, 0);
    add(m, { kind: 'scorch', life: 14 });
  }

  const fx = { group, particles, age: 0, duration: 6, reason: failureReason, done: false };
  if (!scene.userData.explosions) scene.userData.explosions = [];
  scene.userData.explosions.push(fx);
  return fx;
}

/** Advance every active explosion in a scene and dispose finished ones. */
export function updateExplosions(scene, dt) {
  const list = scene?.userData?.explosions;
  if (!list || !list.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const fx = list[i];
    fx.age += dt;
    for (const p of fx.particles) {
      p.age += dt;
      const u = clamp(p.age / p.life, 0, 1);
      if (u >= 1) { p.mesh.visible = false; continue; }
      if (p.kind === 'fire') {
        p.mesh.scale.setScalar(p.from + (p.to - p.from) * Math.sqrt(u));
        p.mesh.material.opacity = (1 - u) * p.alpha;
        p.mesh.material.color.copy(p.c0).lerp(p.c1, Math.min(1, u * 1.6));
      } else if (p.kind === 'shock') {
        p.mesh.scale.setScalar(1 + u * p.to);
        p.mesh.material.opacity = (1 - u) * 0.7;
      } else if (p.kind === 'debris') {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        p.mesh.material.transparent = u > 0.65;
        p.mesh.material.opacity = u > 0.65 ? (1 - u) / 0.35 : 1;
      } else if (p.kind === 'smoke') {
        p.mesh.position.y += p.rise * dt;
        p.mesh.position.addScaledVector(p.drift, dt);
        p.mesh.scale.setScalar(p.from + (p.to - p.from) * u);
        p.mesh.material.opacity = 0.45 * (1 - u);
      } else if (p.kind === 'scorch') {
        p.mesh.material.opacity = Math.min(u * 6, 0.9) * (u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1);
      }
    }
    fx.particles = fx.particles.filter((p) => {
      if (p.age < p.life) return true;
      p.mesh.removeFromParent();
      p.mesh.geometry?.dispose?.();
      if (p.mesh.material?.map && !fxTextureCache.has('smoke')) p.mesh.material.map.dispose?.();
      p.mesh.material?.dispose?.();
      return false;
    });
    if (fx.age > fx.duration && !fx.particles.length) {
      scene.remove(fx.group);
      fx.done = true;
      list.splice(i, 1);
    }
  }
}

/**
 * Pad exhaust at ignition: flames + billowing smoke under the nozzles.
 * Uses the same particle updater as the explosions (no debris/shockwave).
 */
export function triggerLaunchFX(scene, position, opts = {}) {
  if (!scene) return null;
  const pos = position?.isVector3 ? position.clone() : new THREE.Vector3(position?.x || 0, position?.y || 0, position?.z || 0);
  const group = new THREE.Group();
  group.position.copy(pos);
  scene.add(group);

  const particles = [];
  const add = (mesh, data) => { group.add(mesh); particles.push({ mesh, age: 0, ...data }); };

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const m = fireball(i % 2 ? 0xffd166 : 0xff7b21, 0.9, 0.9);
    m.position.set(Math.cos(a) * 0.8, -0.5, Math.sin(a) * 0.8);
    add(m, {
      kind: 'fire', life: 0.7 + i * 0.05, from: 0.5, to: 3.4, alpha: 0.85,
      c0: new THREE.Color(0xffe08a), c1: new THREE.Color(0xff4d1a)
    });
  }
  for (let i = 0; i < 12; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeMap(), color: 0xcfd8e3, transparent: true, opacity: 0.55, depthWrite: false
    }));
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 2.2;
    sprite.position.set(Math.cos(a) * r, -0.3, Math.sin(a) * r);
    add(sprite, {
      kind: 'smoke', life: 2.6 + Math.random() * 2,
      from: 1.2 + Math.random(), to: 5 + Math.random() * 3,
      rise: 1.6 + Math.random() * 1.2,
      drift: new THREE.Vector3((Math.random() - 0.5) * 2.6, 0, (Math.random() - 0.5) * 2.6)
    });
  }

  const fx = { group, particles, age: 0, duration: 4.5, reason: opts.reason || 'liftoff', done: false };
  if (!scene.userData.explosions) scene.userData.explosions = [];
  scene.userData.explosions.push(fx);
  return fx;
}

/** Remove every explosion effect (used when the arena/scene is reset). */
export function clearExplosions(scene) {
  const list = scene?.userData?.explosions;
  if (!list) return;
  for (const fx of list) {
    scene.remove(fx.group);
    fx.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  }
  list.length = 0;
}

/* -------------------------------------------------------------- rocket */
/**
 * Build a complete stacked rocket. Returns a THREE.Group whose base is y=0.
 * userData: { height, radius, flames, enginePositions, lights }
 */
export function createRocket(parts, engineCfg, opts = {}) {
  const { withFlames = true, external = true, teamName = '' } = opts;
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

    // Team name decal along the hull of tanks and the command pod.
    if (part.type === 'tank' || part.type === 'pod') {
      const decalH = part.type === 'tank' ? Math.min(def.height * 0.72, 3.9) : Math.min(def.height * 0.62, 1.5);
      const decal = createTeamDecal(teamName, def.radius + 0.012, decalH);
      decal.position.y = def.height / 2;
      g.add(decal);
    }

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
    if (!o.isMesh) return;
    if (o.userData.teamDecal || o.userData.flagDecal) { o.castShadow = false; o.receiveShadow = false; return; }
    o.castShadow = true;
    o.receiveShadow = true;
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
