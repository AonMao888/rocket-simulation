/* =========================================================================
   studentApp.js — VAB, live engineering, Blockly flight computer, 3D launch
   ========================================================================= */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  FUEL_TYPES, NOZZLE_TYPES, PART_DEFS, DEFAULT_ENGINE, GOALS, DESTINATIONS, MISSION_TYPES,
  defaultMission, defaultRocketParts, createPart, buildRocketStats, normalizeMission,
  computeScore, FlightSim, clamp
} from './physics.js';
import {
  createRocket, createCelestialBody, createStars, createLaunchPad, createGroundGrid,
  disposeObject, updateRocketFX, PALETTE, updateTeamDecal, createSatellite, updateSatelliteDeploy,
  triggerExplosion, updateExplosions, clearExplosions, triggerLaunchFX
} from './modelLoader.js';
import { playExplosion, toggleMuted, isMuted } from './sfx.js';
import { Countdown } from './countdown.js';
import { checkInTeam, setTeamStatus, submitRocket, onSyncState } from './syncClient.js';
import {
  createWorkspace, createHeadlessWorkspace, starterProgram, makeRunner,
  serializeWorkspace, workspaceXml, resizeWorkspace, loadProgram
} from './blocklySetup.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ------------------------------------------------------------------ state */
const storedTeam = localStorage.getItem('of.team') || 'Team Vulcan';
const state = {
  mission: defaultMission(),
  parts: defaultRocketParts(),
  engine: { ...DEFAULT_ENGINE },
  stats: null,
  team: storedTeam,
  school: localStorage.getItem('of.school') || '',
  mode: 'vab',
  ws: null,
  headlessWs: null,
  runner: null,
  sim: null,
  warp: 1,
  cameraMode: 'follow',
  resultShown: false,
  flightLoopOn: false,
  lastScore: null
};

let vabView = null;
let flightView = null;
let lastFrameTime = 0;
let rebuildTimer = null;
let flightLoopToken = 0;
let launchCountdown = null;
let pendingLaunchStats = null;

/* Drag-and-drop state for the VAB. */
const PART_DRAG_MIME = 'application/x-orbital-forge-part';
let dragPayload = null;
let dropHint = null;

/* ---------------------------------------------------------------- helpers */
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMoney = (n) => {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}k`;
  return `$${Math.round(n)}`;
};
const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const fmtNum = (n, d = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const safeName = (s) => (String(s || 'Team').trim().replace(/[^a-zA-Z0-9 _-]/g, '').replace(/\s+/g, '_') || 'Team');

function toast(message, type = '') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast'; }, 3400);
}

function refreshIcons() {
  try { window.lucide?.createIcons?.(); } catch { /* icons are optional */ }
}

function downloadJSON(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ------------------------------------------------------------- draft save */
const DRAFT_KEY = `of.draft.${window.location.pathname.toLowerCase().includes('train') ? 'train' : 'student'}`;
const DRAFT_VERSION = 1;
let draftTimer = null;
let pendingProgram = null;
let draftRestored = false;

function collectDraft() {
  const ws = state.ws || state.headlessWs;
  return {
    v: DRAFT_VERSION,
    savedAt: Date.now(),
    team: $('#teamName')?.value ?? state.team,
    school: $('#schoolName')?.value ?? state.school,
    parts: state.parts,
    engine: state.engine,
    mission: state.mission,
    program: ws ? serializeWorkspace(ws) : null
  };
}

function saveDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collectDraft())); } catch { /* storage full or blocked */ }
}

function scheduleDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 1200);
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    return draft && draft.v === DRAFT_VERSION ? draft : null;
  } catch { return null; }
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

function restoreDraft() {
  const draft = loadDraft();
  if (!draft) return;
  if (draft.team) state.team = draft.team;
  if (draft.school != null) state.school = draft.school;
  if (Array.isArray(draft.parts) && draft.parts.length) state.parts = draft.parts;
  if (draft.engine) state.engine = { ...DEFAULT_ENGINE, ...draft.engine };
  if (draft.mission) state.mission = normalizeMission(draft.mission);
  pendingProgram = draft.program || null;
  draftRestored = true;
}

/* ================================================================ VAB view */
class VabView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040a12);
    this.scene.fog = new THREE.FogExp2(0x040a12, 0.011);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
    this.camera.position.set(14, 14, 22);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 70;
    this.controls.maxPolarAngle = Math.PI * 0.53;
    this.controls.target.set(0, 8, 0);

    this.rocket = null;
    this.framedHeight = -1;
    this.time = 0;
    this.running = false;
    this.raf = null;

    this._buildEnvironment();
    this._observe();
    this.start();
  }

  _buildEnvironment() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x9fe6ff, 0x0a1622, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 2.7);
    sun.position.set(9, 20, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -6;
    s.add(sun);
    const cyan = new THREE.PointLight(0x35e6ff, 70, 30, 2);
    cyan.position.set(-11, 8, 8);
    s.add(cyan);
    const warm = new THREE.PointLight(0xffb020, 40, 24, 2);
    warm.position.set(9, 2, -8);
    s.add(warm);

    s.add(createStars({ count: 900, minRadius: 80, maxRadius: 220 }));

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(13, 72),
      new THREE.MeshStandardMaterial({ color: 0x081420, metalness: 0.55, roughness: 0.75 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    const grid = createGroundGrid(30);
    grid.position.y = 0.02;
    s.add(grid);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.9, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a2a3c, metalness: 0.7, roughness: 0.45 })
    );
    pad.position.y = 0.17;
    pad.receiveShadow = true;
    pad.castShadow = true;
    s.add(pad);

    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.9, 0.045, 8, 10),
      new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.8 })
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.rotation.z = Math.PI / 10;
    padRing.position.y = 0.36;
    s.add(padRing);

    this.scanRings = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const r = 4.6 + i * 1.7;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.012, 6, 96),
        new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.14 - i * 0.025 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 4 + i * 5.2;
      ring.userData.speed = 0.1 + i * 0.045;
      this.scanRings.add(ring);
    }
    s.add(this.scanRings);
  }

  _observe() {
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas.parentElement);
    this.resize();
  }

  resize() {
    const el = this.canvas.parentElement;
    if (!el) return;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setRocket(parts, engine, teamName = '') {
    if (this.rocket) { disposeObject(this.rocket); this.rocket = null; }
    const rocket = createRocket(parts, engine, { withFlames: true, external: true, teamName });
    rocket.position.y = 0.36;
    rocket.rotation.y = Math.PI * 0.08;
    this.scene.add(rocket);
    this.rocket = rocket;

    const height = rocket.userData.height || 10;
    const targetY = Math.max(3, height * 0.52);
    this.controls.target.set(0, targetY, 0);
    if (Math.abs(height - this.framedHeight) > 0.4) {
      const d = height * 1.18 + 8;
      this.camera.position.set(d * 0.64, targetY + d * 0.2, d * 0.98);
      this.controls.update();
      this.framedHeight = height;
    }
  }

  /** Small holographic target planet beside the assembly bay. */
  setTargetPlanet(kind) {
    if (this.targetPlanet) { disposeObject(this.targetPlanet); this.targetPlanet = null; }
    if (!kind) return;
    const g = new THREE.Group();
    g.add(createCelestialBody(kind, { radius: 3.2, external: false, clouds: false }));
    const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.5 });
    for (const r of [4.6, 5.6]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 100), ringMat);
      ring.rotation.x = Math.PI / 2.3;
      g.add(ring);
    }
    g.position.set(-10.5, 10, -7);
    this.scene.add(g);
    this.targetPlanet = g;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (t) => {
      if (!this.running) return;
      const dt = Math.min((t - (this.last || t)) / 1000, 0.05);
      this.last = t;
      this.time += dt;
      this.controls.update();
      if (this.scanRings) this.scanRings.rotation.y += dt * 0.12;
      if (this.rocket) updateRocketFX(this.rocket, this.time, 0, false);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }
}

/* ============================================================== flight view */
const BODY_RADIUS = 38;

class FlightView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x01040a);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 4000);
    this.camera.position.set(18, BODY_RADIUS + 12, 34);

    this.scene.add(new THREE.HemisphereLight(0xa9e8ff, 0x071018, 0.9));
    const sun = new THREE.DirectionalLight(0xfff4e0, 3.0);
    sun.position.set(120, 180, 90);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x4d9cff, 0.55);
    fill.position.set(-90, -40, -70);
    this.scene.add(fill);

    this.stars = createStars({ count: 3200, minRadius: 500, maxRadius: 1400 });
    this.scene.add(this.stars);

    this.rocketAnchor = new THREE.Group();
    this.scene.add(this.rocketAnchor);
    this.rocket = null;
    this.bodyGroup = null;
    this.padGroup = null;
    this.bodyKind = null;
    this.cameraMode = 'follow';
    this.time = 0;
    this.mountHeight = 0.4;
    this.secondaryGroup = null;
    this.secondaryKind = null;
    this.trajectory = null;
    this.travelMarker = null;
    this.pathCurve = null;
    this.satelliteProp = null;
    this.satelliteDeploy = 0;
    this.missionDest = 'moon';
    this.teamName = '';
    this.lastExplosionSim = null;
    this.shake = 0;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.82;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.85;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 2600;
    this.controls.target.set(0, BODY_RADIUS, 0);
    this.controls.update();

    this.cameraTween = null;
    this.lastFocus = new THREE.Vector3(0, BODY_RADIUS, 0);
    this.controls.addEventListener('start', () => {
      this.cameraTween = null;
      this.lastFocus.copy(this.followPoint());
    });
    this.controls.addEventListener('end', () => {
      this.cameraTween = null;
      this.lastFocus.copy(this.followPoint());
    });

    this._observe();
  }

  _observe() {
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas.parentElement);
    this.resize();
  }

  resize() {
    const el = this.canvas.parentElement;
    if (!el) return;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setWorld(kind) {
    const normalized = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
    if (this.bodyGroup) disposeObject(this.bodyGroup);
    if (this.padGroup) disposeObject(this.padGroup);
    this.bodyKind = normalized;
    this.bodyGroup = createCelestialBody(normalized, { radius: BODY_RADIUS, external: true, clouds: true });
    this.scene.add(this.bodyGroup);
    this.padGroup = createLaunchPad({ size: 0.62 });
    this.padGroup.position.set(0, BODY_RADIUS, 0);
    this.scene.add(this.padGroup);
    this.rocketAnchor.position.set(0, BODY_RADIUS + this.mountHeight, 0);
    this.surfaceY = BODY_RADIUS + this.mountHeight;
    this.rocketAnchor.rotation.set(0, 0, 0);
    if (this.rocket) this.rocket.rotation.set(0, 0, 0);
  }

  setRocket(parts, engine, stats, teamName = '') {
    if (this.rocket) { disposeObject(this.rocket); this.rocket = null; }
    const rocket = createRocket(parts, engine, { withFlames: true, external: true, teamName });
    rocket.position.set(0, 0, 0);
    rocket.rotation.y = Math.PI * 0.1;
    this.rocketAnchor.add(rocket);
    this.rocket = rocket;
    this.mountHeight = 0.45;
  }

  prepare() {
    this.setWorld('earth');
    this.rocketAnchor.position.set(0, BODY_RADIUS + 0.45, 0);
    if (this.rocket) this.rocket.rotation.set(0, Math.PI * 0.1, 0);
    this.snapCamera('follow');
  }

  /** World-space point the camera should orbit around. */
  followPoint(out = new THREE.Vector3()) {
    const h = this.rocket?.userData?.height || 18;
    if (this.rocket) {
      return this.rocket.localToWorld(out.set(0, h * 0.5, 0));
    }
    const a = this.rocketAnchor.position;
    return out.set(a.x, a.y + h * 0.5, a.z);
  }

  /** Camera pose for a named view. Follow offsets are relative to the rocket. */
  _preset(mode, focus = this.followPoint()) {
    const h = this.rocket?.userData?.height || 18;
    const sec = this.secondaryGroup ? this.secondaryGroup.position : new THREE.Vector3(-280, 0, 0);
    if (mode === 'system' || mode === 'overview') {
      const mid = sec.clone().multiplyScalar(0.5);
      return {
        target: new THREE.Vector3(mid.x, BODY_RADIUS * 0.8, mid.z),
        position: new THREE.Vector3(mid.x + 180, 300, 520)
      };
    }
    if (mode === 'target') {
      return {
        target: new THREE.Vector3(sec.x, 24, sec.z),
        position: new THREE.Vector3(sec.x + 70, 60, sec.z + 110)
      };
    }
    if (mode === 'earth') {
      return {
        target: new THREE.Vector3(0, BODY_RADIUS + 6, 0),
        position: new THREE.Vector3(0, BODY_RADIUS * 1.9, BODY_RADIUS * 3.4)
      };
    }
    if (mode === 'pad') {
      return {
        target: new THREE.Vector3(0, BODY_RADIUS + 5, 0),
        position: new THREE.Vector3(7.5, BODY_RADIUS + 4.6, 12)
      };
    }
    const dist = 9 + h * 0.85;
    return {
      target: focus.clone(),
      position: focus.clone().add(new THREE.Vector3(dist * 0.55, dist * 0.34, dist * 1.05))
    };
  }

  setDestination(kind) {
    this.missionDest = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
  }

  /** Second planet in the same scene, parked at a scaled orbital distance. */
  setSecondary(kind) {
    const normalized = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
    if (this.secondaryGroup) disposeObject(this.secondaryGroup);
    this.secondaryKind = normalized;
    const group = new THREE.Group();
    const body = createCelestialBody(normalized, { radius: 22, external: true, clouds: false });
    group.add(body);
    const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.25 });
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(30 + i * 10, 0.07, 6, 120), ringMat);
      ring.rotation.x = Math.PI / 2 - 0.32 - i * 0.22;
      group.add(ring);
    }
    const zone = new THREE.Mesh(
      new THREE.TorusGeometry(36, 0.13, 8, 110),
      new THREE.MeshBasicMaterial({ color: 0x2ee6b8, transparent: true, opacity: 0.7 })
    );
    zone.rotation.x = Math.PI / 2;
    group.add(zone);
    group.position.set(-280, 0, 0);
    this.scene.add(group);
    this.secondaryGroup = group;
    this._buildTrajectory();
  }

  _buildTrajectory() {
    if (this.trajectory) {
      this.scene.remove(this.trajectory);
      this.trajectory.geometry?.dispose();
      this.trajectory.material?.dispose();
      this.trajectory = null;
    }
    if (this.travelMarker) {
      this.scene.remove(this.travelMarker);
      this.travelMarker.geometry?.dispose();
      this.travelMarker.material?.dispose();
      this.travelMarker = null;
    }
    const from = new THREE.Vector3(0, BODY_RADIUS + 2, 0);
    const to = (this.secondaryGroup ? this.secondaryGroup.position.clone() : new THREE.Vector3(-280, 0, 0))
      .add(new THREE.Vector3(0, 22, 0));
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 120, 0));
    this.pathCurve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const geo = new THREE.BufferGeometry().setFromPoints(this.pathCurve.getPoints(90));
    this.trajectory = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: PALETTE.accent, transparent: true, opacity: 0.4
    }));
    this.scene.add(this.trajectory);
    this.travelMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.8, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x2ee6b8 })
    );
    this.scene.add(this.travelMarker);
  }

  _updateTrajectory(sim) {
    if (!this.pathCurve || !this.travelMarker) return;
    let u = 0;
    if (sim) {
      if (sim.phase === 'ascent') u = clamp(sim.progress / 0.55, 0, 1) * 0.16;
      else if (sim.phase === 'transfer') u = 0.5;
      else if (sim.phase === 'descent') u = 0.82;
      else if (sim.phase === 'return') u = 0.9;
      else if (sim.phase === 'complete') u = sim.returned ? 1 : 0.9;
    }
    this.travelMarker.position.copy(this.pathCurve.getPointAt(clamp(u, 0, 1)));
  }

  _updateSatellite(sim, dt) {
    if (!sim || !sim.satelliteDeployed) {
      if (this.satelliteProp) {
        disposeObject(this.satelliteProp);
        this.satelliteProp = null;
        this.satelliteDeploy = 0;
      }
      return;
    }
    if (!this.satelliteProp) {
      this.satelliteProp = createSatellite();
      this.satelliteProp.position.copy(this.rocketAnchor.position);
      this.scene.add(this.satelliteProp);
      this.satelliteDeploy = 0;
    }
    this.satelliteDeploy = Math.min(1, this.satelliteDeploy + dt * 0.55);
    updateSatelliteDeploy(this.satelliteProp, this.satelliteDeploy);
    const t = this.satelliteDeploy;
    const a = this.rocketAnchor.position;
    this.satelliteProp.position.set(
      THREE.MathUtils.lerp(a.x, -280, t * 0.8),
      THREE.MathUtils.lerp(a.y, 26, t * 0.8),
      0
    );
    this.satelliteProp.rotation.y += dt * 0.5;
  }

  /** Place the camera at a preset immediately (reset, launch, world change). */
  snapCamera(mode) {
    this.cameraMode = mode;
    this.cameraTween = null;
    const focus = this.followPoint();
    const preset = this._preset(mode, focus);
    this.controls.target.copy(preset.target);
    this.camera.position.copy(preset.position);
    this.lastFocus.copy(focus);
    this.controls.update();
  }

  /** Smoothly move to a preset; the follow-mode target keeps tracking. */
  setCameraMode(mode) {
    this.cameraMode = mode;
    const focus = this.followPoint();
    const preset = this._preset(mode, focus);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) {
      this.snapCamera(mode);
      return;
    }
    this.cameraTween = {
      elapsed: 0,
      duration: 0.75,
      follow: mode === 'follow',
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      offset: preset.position.clone().sub(preset.target),
      fixedPos: preset.position.clone(),
      fixedTarget: preset.target.clone()
    };
    this.lastFocus.copy(focus);
  }

  _stepCameraTween(dt) {
    const tw = this.cameraTween;
    if (!tw) return;
    tw.elapsed += Math.max(0, dt);
    const u = clamp(tw.elapsed / tw.duration, 0, 1);
    const k = u * u * (3 - 2 * u);
    const focus = this.followPoint();
    const endTarget = tw.follow ? focus : tw.fixedTarget;
    const endPos = tw.follow ? focus.clone().add(tw.offset) : tw.fixedPos;
    this.controls.target.lerpVectors(tw.fromTarget, endTarget, k);
    this.camera.position.lerpVectors(tw.fromPos, endPos, k);
    if (u >= 1) {
      this.cameraTween = null;
      this.lastFocus.copy(focus);
    }
  }

  update(sim, dt = 0.016, warp = 1) {
    this.time += dt;
    const dest = sim?.mission?.destination || this.missionDest;
    const targetKind = sim && sim.phase === 'descent' ? dest : 'earth';
    if (targetKind !== this.bodyKind) {
      this.setWorld(targetKind);
      this.snapCamera(this.cameraMode);
    }
    const secondaryKind = targetKind === 'earth' ? dest : 'earth';
    if (secondaryKind !== this.secondaryKind) this.setSecondary(secondaryKind);

    const h = this.rocket?.userData?.height || 18;
    const orbitAlt = Math.max(1000, sim ? sim.orbitAltitude : 100000);
    let visAlt = 0.2;
    if (sim) {
      if (sim.phase === 'descent') {
        visAlt = 0.3 + clamp(sim.altitude / Math.max(1, sim.descentStartAltitude), 0, 1) * 55;
      } else if (sim.phase === 'return') {
        const corridor = Math.max(1, sim.mission.milestones.returnCorridorKm) * 1000;
        visAlt = 0.3 + clamp(sim.altitude / corridor, 0, 1) * 55;
      } else if (sim.phase === 'transfer') {
        visAlt = 80;
      } else if (sim.phase === 'complete') {
        visAlt = sim.status === 'success' && sim.touchdownSpeed > 0 ? 0.3 : clamp(sim.altitude / orbitAlt, 0, 1) * 80;
      } else {
        visAlt = clamp(sim.altitude / orbitAlt, 0, 1.06) * 80;
      }
    }
    this.rocketAnchor.position.set(0, BODY_RADIUS + 0.45 + visAlt, 0);
    if (this.rocket) {
      this.rocket.rotation.z = -THREE.MathUtils.degToRad(sim ? sim.pitch : 0) * 0.92;
      this.rocket.rotation.y = Math.PI * 0.1 + (sim ? sim.t * 0.015 : 0);
    }
    if (this.bodyGroup) this.bodyGroup.rotation.y += dt * 0.008;
    if (this.padGroup) this.padGroup.visible = !sim || sim.phase !== 'descent';

    const flying = sim && sim.isFlying;
    updateRocketFX(this.rocket, this.time, sim ? sim.throttle : 0, flying);

    // OrbitControls owns camera orientation/zoom. Follow mode only translates
    // the camera + target by the rocket's movement, preserving the user's
    // custom orbit angle, pan and zoom distance.
    if (this.cameraTween) {
      this._stepCameraTween(Math.min(dt, 0.12));
    } else if (this.cameraMode === 'follow') {
      const focus = this.followPoint();
      const dx = focus.x - this.lastFocus.x;
      const dy = focus.y - this.lastFocus.y;
      const dz = focus.z - this.lastFocus.z;
      if (dx || dy || dz) {
        this.controls.target.x += dx;
        this.controls.target.y += dy;
        this.controls.target.z += dz;
        this.camera.position.x += dx;
        this.camera.position.y += dy;
        this.camera.position.z += dz;
      }
      this.lastFocus.copy(focus);
    }
    this._updateTrajectory(sim);
    this._updateSatellite(sim, dt);

    // Failure: once per simulation, spawn the debris explosion.
    if (sim && sim.isFinished && sim.status === 'failed' && this.lastExplosionSim !== sim) {
      this.lastExplosionSim = sim;
      this._explode(sim);
    } else if (!sim || !sim.isFinished) {
      this.lastExplosionSim = null;
    }
    updateExplosions(this.scene, dt);

    this.controls.update();
    // Camera shake decays after an explosion; OrbitControls re-bases next frame.
    if (this.shake > 0) {
      const mag = this.shake * 1.8;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.camera.position.z += (Math.random() - 0.5) * mag;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    if (this.stars) this.stars.rotation.y += dt * 0.0006;
    if (this.secondaryGroup) this.secondaryGroup.rotation.y += dt * 0.002;
    this.renderer.render(this.scene, this.camera);
  }

  _explode(sim) {
    const pos = this.rocket
      ? this.rocket.localToWorld(new THREE.Vector3(0, 1.5, 0))
      : this.rocketAnchor.position.clone();
    const ground = sim.altitude < 5;
    if (ground) pos.y = BODY_RADIUS + 0.4;
    triggerExplosion(this.scene, pos, sim.outcome || '', { ground, gravity: 5 });
    if (this.rocket) this.rocket.visible = false;
    this.shake = 1;
    playExplosion();
  }
}

/* ============================================================ engine controls */
function initEngineControls() {
  const wrap = $('#fuelSegmented');
  wrap.innerHTML = Object.entries(FUEL_TYPES).map(([key, fuel]) => `
    <button class="seg ${key === state.engine.fuel ? 'active' : ''}" data-fuel="${key}">
      ${fuel.label}<small>${fuel.short}</small>
    </button>`).join('');
  wrap.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fuel]');
    if (!btn) return;
    state.engine.fuel = btn.dataset.fuel;
    $$('[data-fuel]', wrap).forEach((b) => b.classList.toggle('active', b === btn));
    onChangeDesign();
  });

  const select = $('#nozzleSelect');
  select.innerHTML = Object.entries(NOZZLE_TYPES).map(([key, nz]) =>
    `<option value="${key}">${nz.label} · Isp ×${nz.ispMul.toFixed(2)}</option>`).join('');
  select.value = state.engine.nozzle;
  select.addEventListener('change', () => { state.engine.nozzle = select.value; onChangeDesign(); });

  const scale = $('#scaleRange');
  const pressure = $('#pressureRange');
  scale.value = Math.round(state.engine.scale * 100);
  pressure.value = state.engine.pressure;
  scale.addEventListener('input', () => {
    state.engine.scale = Number(scale.value) / 100;
    $('#scaleVal').textContent = `${scale.value}%`;
    onChangeDesign();
  });
  pressure.addEventListener('input', () => {
    state.engine.pressure = Number(pressure.value);
    $('#pressureVal').textContent = `${Number(pressure.value).toFixed(1)} MPa`;
    onChangeDesign();
  });
  $('#scaleVal').textContent = `${Math.round(state.engine.scale * 100)}%`;
  $('#pressureVal').textContent = `${state.engine.pressure.toFixed(1)} MPa`;
}

/* ================================================================ VAB drag */
function isPartDrag(e) {
  if (dragPayload) return true;
  const types = Array.from(e.dataTransfer?.types || []);
  return types.includes(PART_DRAG_MIME);
}

function beginPartDrag(e, payload, sourceEl) {
  if (!e.dataTransfer) return;
  if (touchDrag) { e.preventDefault(); return; } // the pointer fallback owns this gesture
  dragPayload = payload;
  e.dataTransfer.effectAllowed = payload.kind === 'move' ? 'move' : 'copy';
  try {
    e.dataTransfer.setData(PART_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', payload.type || 'rocket-part');
  } catch { /* some browsers restrict custom drag data */ }
  document.body.classList.add('part-dragging');
  if (sourceEl) sourceEl.classList.add('is-dragging');
}

function readPartDrag(e) {
  if (dragPayload) return dragPayload;
  try {
    const raw = e.dataTransfer?.getData(PART_DRAG_MIME);
    if (raw) return JSON.parse(raw);
    const type = e.dataTransfer?.getData('text/plain');
    if (PART_DEFS[type]) return { kind: 'new', type };
  } catch { /* ignore malformed external drags */ }
  return null;
}

function setVabDropActive(active) {
  const viewport = $('#vabViewport');
  const overlay = $('#vabDropOverlay');
  if (!viewport || !overlay) return;
  viewport.classList.toggle('drop-active', active);
  overlay.classList.toggle('is-visible', active);
  overlay.setAttribute('aria-hidden', active ? 'false' : 'true');
  const title = overlay.querySelector('b');
  if (title) title.textContent = dragPayload?.kind === 'move' ? 'Drop to move part' : 'Drop to install part';
}

function endPartDrag() {
  dragPayload = null;
  document.body.classList.remove('part-dragging');
  $$('.catalog-btn.is-dragging, .stack-item.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
  clearDropHint();
  $('#stackList')?.classList.remove('drop-active');
  setVabDropActive(false);
}

/* Touch fallback: HTML5 DnD is unavailable on most tablets, so a long-press
   starts a pointer-driven drag that mirrors the same drop hints. */
let touchDrag = null;
let touchHoldTimer = null;
let touchHoldCleanup = null;
let touchSuppressClick = false;

function startTouchHold(e, payload, sourceEl) {
  if (e.pointerType !== 'touch' || e.button !== 0) return;
  cancelTouchHold();
  const startX = e.clientX;
  const startY = e.clientY;
  const onMove = (ev) => {
    // Moving before the hold completes means the user is scrolling.
    if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) cancelTouchHold();
  };
  const onUp = () => cancelTouchHold();
  touchHoldCleanup = () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
  };
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
  touchHoldTimer = setTimeout(() => {
    cancelTouchHold();
    try { navigator.vibrate?.(12); } catch { /* optional */ }
    beginTouchDrag(payload, sourceEl, startX, startY);
  }, 240);
}

function cancelTouchHold() {
  clearTimeout(touchHoldTimer);
  touchHoldTimer = null;
  if (touchHoldCleanup) {
    touchHoldCleanup();
    touchHoldCleanup = null;
  }
}

function beginTouchDrag(payload, sourceEl, x, y) {
  if (touchDrag) return;
  dragPayload = payload;
  document.body.classList.add('part-dragging');
  sourceEl?.classList.add('is-dragging');
  const ghost = document.createElement('div');
  ghost.className = 'touch-drag-ghost';
  ghost.textContent = PART_DEFS[payload.type]?.label || 'Part';
  ghost.style.left = `${x}px`;
  ghost.style.top = `${y}px`;
  document.body.appendChild(ghost);
  touchDrag = { payload, sourceEl, ghost, hint: null };
  const stopMenu = (ev) => ev.preventDefault();
  document.addEventListener('contextmenu', stopMenu);

  const onMove = (ev) => {
    ev.preventDefault();
    const g = touchDrag?.ghost;
    if (!g) return;
    g.style.left = `${ev.clientX}px`;
    g.style.top = `${ev.clientY}px`;
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const list = $('#stackList');
    if (list && el && list.contains(el)) {
      setVabDropActive(false);
      list.classList.add('drop-active');
      touchDrag.hint = computeDropHint(list, ev.clientY, el);
      markDropHint(touchDrag.hint);
    } else if (el && $('#vabViewport')?.contains(el)) {
      clearDropHint();
      $('#stackList')?.classList.remove('drop-active');
      setVabDropActive(true);
      touchDrag.hint = { targetId: null, side: 'viewport' };
    } else {
      clearDropHint();
      $('#stackList')?.classList.remove('drop-active');
      setVabDropActive(false);
      touchDrag.hint = null;
    }
  };
  const onUp = () => {
    document.removeEventListener('pointermove', onMove, { passive: false });
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
    document.removeEventListener('contextmenu', stopMenu);
    const hint = touchDrag?.hint;
    const payloadNow = touchDrag?.payload;
    touchDrag?.ghost.remove();
    touchDrag = null;
    touchSuppressClick = true;
    setTimeout(() => { touchSuppressClick = false; }, 350);
    endPartDrag();
    if (!payloadNow || !hint) return;
    if (hint.side === 'viewport') {
      let part = null;
      if (payloadNow.kind === 'new') {
        if (PART_DEFS[payloadNow.type]) part = createPart(payloadNow.type);
      } else {
        const from = state.parts.findIndex((p) => p.id === payloadNow.id);
        if (from >= 0) [part] = state.parts.splice(from, 1);
      }
      if (part) { state.parts.push(part); onChangeDesign({ immediate: true }); }
      return;
    }
    if (applyPartDrop(payloadNow, hint)) onChangeDesign({ immediate: true });
  };
  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
}

function clearDropHint() {
  const list = $('#stackList');
  if (list) {
    $$('.stack-item', list).forEach((row) => row.classList.remove('drop-before', 'drop-after'));
    $('.stack-empty', list)?.classList.remove('drop-target');
  }
  dropHint = null;
}

function markDropHint(hint) {
  const next = hint || null;
  const key = next ? `${next.targetId || 'empty'}:${next.side}` : '';
  const prevKey = dropHint ? `${dropHint.targetId || 'empty'}:${dropHint.side}` : '';
  if (key === prevKey) return;
  clearDropHint();
  if (!next) return;
  dropHint = next;
  const list = $('#stackList');
  if (!list) return;
  if (next.side === 'empty') {
    $('.stack-empty', list)?.classList.add('drop-target');
    return;
  }
  const row = $$('.stack-item', list).find((r) => r.dataset.partId === next.targetId);
  if (row) row.classList.add(next.side === 'before' ? 'drop-before' : 'drop-after');
}

function computeDropHint(list, clientY, target) {
  if (target instanceof Element) {
    const row = target.closest('.stack-item');
    if (row && list.contains(row)) {
      const rect = row.getBoundingClientRect();
      return {
        targetId: row.dataset.partId,
        side: clientY < rect.top + rect.height / 2 ? 'before' : 'after'
      };
    }
  }
  const rows = $$('.stack-item', list);
  if (!rows.length) return { targetId: null, side: 'empty' };
  const first = rows[0].getBoundingClientRect();
  const last = rows[rows.length - 1].getBoundingClientRect();
  if (clientY < first.top) return { targetId: rows[0].dataset.partId, side: 'before' };
  if (clientY > last.bottom) return { targetId: rows[rows.length - 1].dataset.partId, side: 'after' };
  return { targetId: rows[rows.length - 1].dataset.partId, side: 'after' };
}

function applyPartDrop(payload, hint) {
  if (!payload) return false;
  let part;
  if (payload.kind === 'new') {
    if (!PART_DEFS[payload.type]) return false;
    part = createPart(payload.type);
  } else {
    const from = state.parts.findIndex((p) => p.id === payload.id);
    if (from < 0) return false;
    part = state.parts[from];
    if (hint?.targetId && hint.targetId === payload.id) return false;
    state.parts.splice(from, 1);
  }

  let insertIndex = state.parts.length;
  if (hint?.side === 'empty') {
    insertIndex = 0;
  } else if (hint?.targetId) {
    const targetIndex = state.parts.findIndex((p) => p.id === hint.targetId);
    if (targetIndex >= 0) insertIndex = hint.side === 'before' ? targetIndex + 1 : targetIndex;
  }
  state.parts.splice(insertIndex, 0, part);
  return true;
}

/* =============================================================== catalog UI */
const CATALOG_ICONS = {
  nose: 'triangle', pod: 'circle-user', tank: 'database',
  decoupler: 'minus', engine: 'flame', legs: 'move-down'
};

function renderCatalog() {
  const el = $('#catalog');
  el.innerHTML = Object.entries(PART_DEFS).map(([type, def]) => `
    <button class="catalog-btn" data-add="${type}" draggable="true" title="${def.description} — click or drag to add">
      <i data-lucide="${CATALOG_ICONS[type] || 'box'}"></i>
      <b>${def.label}</b>
      <small>${def.mass} kg · <span class="cost">${fmtMoney(def.cost)}</span></small>
    </button>`).join('');

  el.ondragstart = (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    beginPartDrag(e, { kind: 'new', type: btn.dataset.add }, btn);
  };
  el.ondragend = endPartDrag;
  el.onpointerdown = (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    startTouchHold(e, { kind: 'new', type: btn.dataset.add }, btn);
  };

  el.onclick = (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    state.parts.push(createPart(btn.dataset.add));
    onChangeDesign({ immediate: true });
  };
}

function renderStack() {
  const list = $('#stackList');
  const count = state.parts.length;
  $('#partCount').textContent = `${count} part${count === 1 ? '' : 's'}`;
  if (!count) {
    list.innerHTML = '<div class="stack-empty">Empty stack — add a part above or drag one here</div>';
    bindStackDrop(list);
    refreshIcons();
    return;
  }
  // Displayed top → bottom: highest index first (index 0 is the base).
  const rows = state.parts.map((part, index) => ({ part, index })).reverse();
  list.innerHTML = rows.map(({ part, index }) => {
    const def = PART_DEFS[part.type];
    return `
      <div class="stack-item ${part.type}" draggable="true" data-part-id="${part.id}" data-i="${index}"
           title="Drag to reorder · ${def.label}">
        <span class="ord">${String(index + 1).padStart(2, '0')}</span>
        <span class="name">${def.label}<small>${def.mass} kg${part.type === 'tank' ? ' + 9 t propellant' : ''}</small></span>
        <span class="tools">
          <button class="icon-btn" data-act="up" data-i="${index}" title="Move up" ${index === count - 1 ? 'disabled' : ''}><i data-lucide="chevron-up"></i></button>
          <button class="icon-btn" data-act="down" data-i="${index}" title="Move down" ${index === 0 ? 'disabled' : ''}><i data-lucide="chevron-down"></i></button>
          <button class="icon-btn" data-act="remove" data-i="${index}" title="Remove"><i data-lucide="x"></i></button>
        </span>
      </div>`;
  }).join('');

  list.onclick = (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = Number(btn.dataset.i);
    const act = btn.dataset.act;
    if (act === 'remove') state.parts.splice(i, 1);
    if (act === 'up' && i < state.parts.length - 1) {
      [state.parts[i], state.parts[i + 1]] = [state.parts[i + 1], state.parts[i]];
    }
    if (act === 'down' && i > 0) {
      [state.parts[i], state.parts[i - 1]] = [state.parts[i - 1], state.parts[i]];
    }
    onChangeDesign({ immediate: true });
  };

  list.ondragstart = (e) => {
    const row = e.target.closest('.stack-item');
    if (!row) return;
    const i = Number(row.dataset.i);
    const part = state.parts[i];
    if (!part) return;
    beginPartDrag(e, { kind: 'move', id: part.id, type: part.type }, row);
  };
  list.ondragend = endPartDrag;
  list.onpointerdown = (e) => {
    const row = e.target.closest('.stack-item');
    if (!row) return;
    const part = state.parts[Number(row.dataset.i)];
    if (!part) return;
    startTouchHold(e, { kind: 'move', id: part.id, type: part.type }, row);
  };

  bindStackDrop(list);
  refreshIcons();
}

/** Shared dragover/drop wiring for the stack list (catalog → stack and reorder). */
function bindStackDrop(list) {
  list.ondragover = (e) => {
    if (!isPartDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragPayload?.kind === 'move' ? 'move' : 'copy';
    list.classList.add('drop-active');
    markDropHint(computeDropHint(list, e.clientY, e.target));
  };
  list.ondragleave = (e) => {
    if (e.relatedTarget && list.contains(e.relatedTarget)) return;
    list.classList.remove('drop-active');
    clearDropHint();
  };
  list.ondrop = (e) => {
    if (!isPartDrag(e)) return;
    e.preventDefault();
    const payload = readPartDrag(e);
    const hint = computeDropHint(list, e.clientY, e.target);
    const changed = applyPartDrop(payload, hint);
    endPartDrag();
    if (changed) onChangeDesign({ immediate: true });
  };
}

/* ============================================================== stats render */
function updateStatsUi() {
  const stats = buildRocketStats(state.parts, state.engine, state.mission);
  state.stats = stats;
  const mission = state.mission;
  const budget = mission.constraints.maxBudget;
  const maxMass = mission.constraints.maxMass;

  $('#statDv').innerHTML = `${(stats.totalDeltaV / 1000).toFixed(2)}<small>km/s</small>`;
  $('#statTwr').textContent = stats.twr.toFixed(2);
  $('#dvCard').classList.toggle('warn', stats.totalDeltaV > 0 && stats.totalDeltaV < stats.requiredDeltaV);
  $('#dvCard').classList.toggle('bad', stats.totalDeltaV === 0);
  $('#twrCard').classList.toggle('bad', stats.twr > 0 && stats.twr < 1);
  $('#twrCard').classList.toggle('warn', stats.twr >= 1 && stats.twr < 1.2);

  const budgetPct = clamp(stats.totalCost / budget * 100, 0, 100);
  const massPct = clamp(stats.wetMassT / maxMass * 100, 0, 100);
  $('#budgetLabel').textContent = `${fmtMoney(stats.totalCost)} / ${fmtMoney(budget)}`;
  $('#massLabel').textContent = `${stats.wetMassT.toFixed(1)} / ${maxMass} t`;
  const bBar = $('#budgetBar');
  const mBar = $('#massBar');
  bBar.firstElementChild.style.width = `${budgetPct}%`;
  mBar.firstElementChild.style.width = `${massPct}%`;
  bBar.className = `bar ${stats.totalCost > budget ? 'bad' : budgetPct > 80 ? 'warn' : ''}`;
  mBar.className = `bar ${stats.wetMassT > maxMass ? 'bad' : massPct > 82 ? 'warn' : ''}`;

  $('#statMass').textContent = `${stats.wetMassT.toFixed(2)} t`;
  $('#statDry').textContent = `${(stats.dryMass / 1000).toFixed(2)} t`;
  if ($('#statCom')) $('#statCom').textContent = `${stats.centerOfMass.toFixed(2)} m · ${stats.centerOfMassPct.toFixed(0)}%`;
  $('#statThrust').textContent = `${fmtNum(stats.thrustVac)} kN`;
  $('#statIspSl').textContent = `${stats.ispSl.toFixed(1)} s`;
  $('#statIspVac').textContent = `${stats.ispVac.toFixed(1)} s`;
  $('#statBurn').textContent = `${stats.burnTime.toFixed(0)} s`;
  $('#statEngines').textContent = String(stats.totalEngines);
  $('#statStages').textContent = String(stats.stages.length);
  $('#statCost').textContent = fmtMoney(stats.totalCost);
  $('#statReqDv').textContent = `${(stats.requiredDeltaV / 1000).toFixed(1)} km/s`;

  $('#vabHeight').textContent = `${stats.height.toFixed(1)} m`;
  $('#vabStages').textContent = String(stats.stages.length);
  $('#vabConfigLabel').textContent = `${state.engine.fuel.toUpperCase()} / ${state.engine.nozzle.toUpperCase()} / ${Math.round(state.engine.scale * 100)}%`;

  const readiness = $('#readinessBadge');
  if (stats.flightReady) {
    readiness.textContent = 'FLIGHT READY';
    readiness.className = 'badge ok';
  } else if (stats.totalEngines === 0) {
    readiness.textContent = 'NO ENGINE';
    readiness.className = 'badge bad';
  } else {
    readiness.textContent = 'CHECK WARNINGS';
    readiness.className = 'badge warn';
  }

  const warnList = $('#warningList');
  warnList.innerHTML = stats.warnings.map((w) => `<div class="warning"><span>${escapeHtml(w)}</span></div>`).join('');
  $('#allClear').classList.toggle('is-hidden', stats.warnings.length > 0);
  return stats;
}

function onChangeDesign(opts = {}) {
  const stats = updateStatsUi();
  if (state.runner) { state.runner.abort(); state.runner = null; }
  clearTimeout(rebuildTimer);
  const rebuild = () => {
    if (vabView) vabView.setRocket(state.parts, state.engine, state.team);
    if (flightView && (!state.sim || !state.sim.isFlying)) {
      flightView.setRocket(state.parts, state.engine, stats, state.team);
      flightView.snapCamera(flightView.cameraMode);
    }
  };
  // Drops (and clicks) rebuild immediately so the 3D stack syncs with the list.
  if (opts.immediate) rebuild();
  else rebuildTimer = setTimeout(rebuild, 70);
  renderStack();
  scheduleDraftSave();
}

/* ================================================================ mission UI */
function renderMissionUi() {
  const m = state.mission;
  const type = MISSION_TYPES[m.missionType] || MISSION_TYPES.orbit;
  $('#missionName').textContent = m.name;
  $('#missionGoal').textContent = (type.short || GOALS[m.constraints.goal]?.short || 'Orbit').toUpperCase();
  $('#missionBudget').textContent = fmtMoney(m.constraints.maxBudget);
  $('#missionMass').textContent = `${m.constraints.maxMass} t`;
  $('#missionTarget').textContent = DESTINATIONS[m.destination]?.label || 'Custom';
  $('#missionOrbit').textContent = `${m.orbitAltitudeKm} km`;
  $('#missionPressure').textContent = `${m.pressure} kPa · g ${m.gravity}`;
  if ($('#missionProfile')) $('#missionProfile').textContent = type.short || 'Orbit';
  if ($('#missionDeployZone')) {
    $('#missionDeployZone').textContent = m.missionType === 'satellite'
      ? `${m.milestones.satelliteMinKm}–${m.milestones.satelliteMaxKm} km`
      : m.missionType === 'return'
        ? `Return ≤ ${m.milestones.returnCorridorKm} km`
        : m.milestones.stageSeparationKm > 0 ? `Stage ≥ ${m.milestones.stageSeparationKm} km` : 'Standard';
  }
  updateStatsUi();
  renderMissionBrief();
}

/** Reveal and briefly highlight the Mission Brief tab after an import. */
function revealMissionTab() {
  const tab = $('#missionTab');
  if (!tab) return;
  tab.classList.remove('is-hidden');
  tab.classList.add('attention');
  setTimeout(() => tab.classList.remove('attention'), 2600);
}

/** Full mission brief: every parsed parameter plus actionable hints. */
function renderMissionBrief() {
  const nameEl = $('#briefName');
  if (!nameEl) return;
  const m = state.mission;
  const type = MISSION_TYPES[m.missionType] || MISSION_TYPES.orbit;
  const ms = m.milestones;
  nameEl.textContent = m.name;
  $('#briefSub').textContent = `${type.label} · ${DESTINATIONS[m.destination]?.label || 'Custom planet'} · ${m.author || 'Mission Control'}`;

  const rows = [
    ['Target planet', DESTINATIONS[m.destination]?.label || 'Custom'],
    ['Gravity', `${m.gravity.toFixed(2)} m/s²`],
    ['Atmospheric pressure', `${m.pressure} kPa`],
    ['Distance', `${fmtNum(m.distanceKm)} km`],
    ['Target orbit', `${m.orbitAltitudeKm} km`],
    ['Transfer Δv', `${m.transferDeltaV} m/s`],
    ['Budget / Mass limit', `${fmtMoney(m.constraints.maxBudget)} · ${m.constraints.maxMass} t`],
    ['Touchdown limit', `${m.constraints.maxTouchdownSpeed} m/s`],
    ['Stage separation', ms.stageSeparationKm > 0 ? `≥ ${ms.stageSeparationKm} km` : 'Not required'],
    ['Satellite zone', `${ms.satelliteMinKm}–${ms.satelliteMaxKm} km`],
    ['Return to Earth', m.returnToEarth ? `Yes · corridor ${ms.returnCorridorKm} km` : 'No']
  ];
  $('#briefGrid').innerHTML = rows.map(([k, v]) =>
    `<div class="brief-row"><span>${escapeHtml(k)}</span><b>${escapeHtml(v)}</b></div>`).join('');

  $('#briefBadges').innerHTML = `
    <span class="badge">${escapeHtml(type.short)}</span>
    <span class="badge">${escapeHtml(DESTINATIONS[m.destination]?.label || 'Custom')}</span>
    ${m.returnToEarth ? '<span class="badge">Return</span>' : ''}`;

  const hints = [];
  if (m.pressure < 1) hints.push('Near-vacuum target: a Hydrolox upper stage gets the most Δv, and landing legs are the only way to touch down above 2.5 m/s.');
  else if (m.pressure > 50) hints.push(`Thick atmosphere (${m.pressure} kPa): Aerospike nozzles lose less efficiency, and drag helps you slow down.`);
  if (m.gravity < 3) hints.push(`Low gravity (${m.gravity} m/s²): the descent engine is likely overpowered — use small throttle values.`);
  else if (m.gravity > 8) hints.push(`High gravity (${m.gravity} m/s²): reserve extra descent Δv and keep the lander light.`);
  if (m.missionType === 'satellite') hints.push(`Install a Satellite Payload and deploy it between ${ms.satelliteMinKm} and ${ms.satelliteMaxKm} km.`);
  if (m.missionType === 'return') hints.push('Install a Heat Shield under the pod and a Parachute, then deploy them before Earth touchdown.');
  if (ms.stageSeparationKm > 0) hints.push(`Separate the booster above ${ms.stageSeparationKm} km to earn the staging milestone.`);
  if (m.constraints.maxBudget < 1000000) hints.push('Tight budget: prefer fewer, lighter tanks over extra engines.');
  if (m.constraints.maxMass < 30) hints.push('Light vehicle limit: every tank is 9 t of propellant plus dry mass — watch the wet-mass bar.');
  if (state.stats?.requiredDeltaV) hints.push(`The live stats panel targets ~${(state.stats.requiredDeltaV / 1000).toFixed(1)} km/s of required Δv.`);
  $('#briefHints').innerHTML = hints.map((h) => `<li>${escapeHtml(h)}</li>`).join('');
  refreshIcons();
}

/* ============================================================== Blockly init */
function ensureBlockly() {
  if (state.ws) { resizeWorkspace(state.ws); return state.ws; }
  const container = $('#blocklyDiv');
  state.ws = createWorkspace(container, { loadStarter: true });
  state.ws.addChangeListener((e) => { if (!e.isUiEvent) scheduleDraftSave(); });
  if (pendingProgram) {
    state.ws.clear();
    loadProgram(state.ws, pendingProgram);
    pendingProgram = null;
  }
  resizeWorkspace(state.ws);
  requestAnimationFrame(() => resizeWorkspace(state.ws));
  return state.ws;
}

function getProgramWorkspace() {
  if (state.ws) return state.ws;
  if (!state.headlessWs) {
    state.headlessWs = createHeadlessWorkspace(starterProgram());
  }
  return state.headlessWs;
}

async function resetStarterProgram() {
  const ws = ensureBlockly();
  loadProgram(ws, starterProgram());
  toast('Starter ascent program loaded.', 'ok');
}

/* ================================================================ mode / tabs */
function setMode(mode, opts = {}) {
  state.mode = mode;
  $$('.mode-tab').forEach((t) => {
    const on = t.dataset.mode === mode;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('.mode-panel').forEach((p) => p.classList.toggle('active', p.id === `mode-${mode}`));
  closeDrawers();

  if (mode === 'blocks') {
    ensureBlockly();
    requestAnimationFrame(() => resizeWorkspace(state.ws));
  }
  if (mode === 'vab') {
    if (vabView) { vabView.resize(); vabView.start(); }
  } else if (vabView) {
    vabView.stop();
  }

  if (mode === 'launch') {
    ensureFlightView();
    flightView.resize();
    if (!opts.keepScene && (!state.sim || state.sim.isFinished)) {
      prepareFlightScene();
    }
    startFlightLoop();
  } else {
    launchCountdown?.abort(true);
    stopFlightLoop();
  }
  refreshIcons();
}

function closeDrawers() {
  $$('.parts-panel, .stats-panel').forEach((p) => p.classList.remove('open'));
  $('#drawerBackdrop').classList.remove('show');
}

/* ================================================================ flight view */
function ensureFlightView() {
  if (flightView) return flightView;
  flightView = new FlightView($('#flightCanvas'));
  flightView.setRocket(state.parts, state.engine, state.stats, state.team);
  flightView.setDestination(state.mission.destination);
  return flightView;
}

function prepareFlightScene() {
  ensureFlightView();
  flightView.setRocket(state.parts, state.engine, state.stats, state.team);
  flightView.setDestination(state.mission.destination);
  flightView.setWorld('earth');
  flightView.rocketAnchor.position.set(0, BODY_RADIUS + 0.45, 0);
  flightView.rocket.rotation.set(0, Math.PI * 0.1, 0);
  flightView.setCameraMode('follow');
  flightView.snapCamera('follow');
  state.sim = null;
  state.resultShown = false;
  lastLogKey = '';
  $('#resultOverlay').classList.add('is-hidden');
  $('#failureBanner')?.classList.add('is-hidden');
  clearExplosions(flightView?.scene);
  updateHud();
  $('#flightLog').innerHTML = '<div class="entry"><span class="t">T+00:00</span><span>Awaiting launch command. Verify the stack in the VAB, then launch.</span></div>';
}

/* =================================================================== launch */
function initCountdown() {
  const root = $('#countdownOverlay');
  if (!root) return;
  launchCountdown = new Countdown(root, {
    onLiftoff: () => {
      if (flightView) triggerLaunchFX(flightView.scene, flightView.rocketAnchor.position.clone(), { reason: 'liftoff' });
    },
    onComplete: () => beginFlight(),
    onAbort: (silent) => {
      pendingLaunchStats = null;
      flightView?.setCameraMode('follow');
      if (!silent) toast('Countdown aborted.', '');
      updateHud();
    }
  });
}

function startFlight() {
  if (launchCountdown?.isActive) return;
  const stats = updateStatsUi();
  if (!stats.stages.some((s) => s.engines > 0)) {
    toast('No engine installed — add one in the VAB first.', 'bad');
    setMode('vab');
    return;
  }
  if (state.mode !== 'launch') setMode('launch', { keepScene: true });
  ensureFlightView();

  flightView.setRocket(state.parts, state.engine, stats, state.team);
  flightView.setDestination(state.mission.destination);
  flightView.setWorld('earth');
  flightView.rocketAnchor.position.set(0, BODY_RADIUS + 0.45, 0);
  flightView.rocket.rotation.set(0, Math.PI * 0.1, 0);
  flightView.snapCamera('pad');

  $('#resultOverlay').classList.add('is-hidden');
  $('#failureBanner')?.classList.add('is-hidden');
  clearExplosions(flightView.scene);

  pendingLaunchStats = stats;
  if (activeTeamName()) setTeamStatus(activeTeamName(), 'Testing');
  launchCountdown.start();
}

/** Runs at T-0, after the countdown overlay finishes. */
function beginFlight() {
  const stats = pendingLaunchStats || updateStatsUi();
  pendingLaunchStats = null;
  flightView?.setCameraMode('follow');

  const sim = new FlightSim(state.mission, stats);
  sim.partsInfo = state.parts;
  const runner = makeRunner(getProgramWorkspace(), sim, {
    log: (msg) => sim.log(msg, 'info')
  });
  state.sim = sim;
  state.runner = runner;
  state.resultShown = false;
  state.lastScore = null;
  lastLogKey = '';
  runner.start();
  sim.launch();
  updateHud();
  lastFrameTime = performance.now();
}

function abortFlight() {
  if (!state.sim || !state.sim.isFlying) return;
  state.sim.fail('Flight aborted by range safety.');
  if (state.runner) state.runner.abort();
  updateHud();
}

function onFlightFinished() {
  if (!state.sim || !state.sim.isFinished || state.resultShown) return;
  state.resultShown = true;
  if (state.runner) state.runner.abort();
  const sim = state.sim;
  const score = computeScore(sim, state.stats, state.mission);
  state.lastScore = score;
  const ok = sim.status === 'success';
  const icon = $('#resultIcon');
  icon.className = `icon ${ok ? '' : 'fail'}`;
  icon.innerHTML = `<i data-lucide="${ok ? 'trophy' : 'triangle-alert'}"></i>`;
  $('#resultTitle').textContent = ok ? 'Mission complete' : 'Mission lost';
  $('#resultSub').textContent = `${state.mission.name} · ${ok ? 'OBJECTIVE MET' : 'OBJECTIVE FAILED'}`;
  $('#resultScore').textContent = String(score.score);
  $('#resultFuel').textContent = `${score.fuelPct}%`;
  $('#resultTime').textContent = fmtClock(score.flightTime);
  $('#resultOutcome').textContent = sim.outcome || 'Telemetry closed.';
  $('#resultOverlay').classList.remove('is-hidden');
  const banner = $('#failureBanner');
  if (banner) {
    banner.classList.toggle('is-hidden', ok);
    if (!ok) $('#failureReason').textContent = sim.outcome || 'Unknown anomaly.';
  }
  if (activeTeamName()) setTeamStatus(activeTeamName(), 'Online');
  refreshIcons();
  updateHud();
}

function resetFlight() {
  launchCountdown?.abort(true);
  if (state.runner) { state.runner.abort(); state.runner = null; }
  state.sim = null;
  state.resultShown = false;
  $('#resultOverlay').classList.add('is-hidden');
  $('#failureBanner')?.classList.add('is-hidden');
  prepareFlightScene();
  updateHud();
}

/* ================================================================ HUD update */
let lastLogKey = '';
function updateHud() {
  const sim = state.sim;
  const flying = sim && sim.isFlying;
  const status = sim ? sim.status : 'ready';

  $('#flightStatus').textContent = !sim ? 'PAD' : status === 'flying' ? 'IN FLIGHT' : status === 'success' ? 'SUCCESS' : status === 'failed' ? 'FAILED' : 'PAD';
  $('#flightStatusPill').className = `pill ${status === 'success' ? 'ok' : status === 'failed' ? 'bad' : ''}`;
  $('#flightPhase').textContent = (sim ? sim.phase : 'prelaunch').toUpperCase();
  const programState = !state.runner ? 'IDLE' : state.runner.error ? 'ERROR' : state.runner.finished ? 'COMPLETE' : state.runner.started ? 'RUNNING' : 'IDLE';
  $('#flightProgramState').textContent = programState;

  const alt = sim ? sim.altitude : 0;
  const vel = sim ? sim.vel : 0;
  const fuel = sim ? sim.fuelPct : (state.stats?.propellantMass ? 100 : 0);
  const throttle = sim ? sim.throttle : 0;
  const gravity = sim ? sim.gravity : state.mission.launchGravity;
  const distance = sim ? sim.distanceToTargetKm : state.mission.orbitAltitudeKm;

  $('#tmAlt').innerHTML = alt >= 1000 ? `${(alt / 1000).toFixed(2)}<small>km</small>` : `${Math.round(alt)}<small>m</small>`;
  $('#tmVel').innerHTML = `${vel >= 0 ? '+' : ''}${Math.round(vel)}<small>m/s</small>`;
  $('#tmVel').parentElement.className = `tm ${vel < -20 ? 'warn' : ''}`;
  $('#tmFuel').innerHTML = `${fuel.toFixed(fuel < 10 ? 1 : 0)}<small>%</small>`;
  $('#tmFuel').parentElement.className = `tm ${fuel < 10 ? 'bad' : fuel < 30 ? 'warn' : ''}`;
  $('#tmThrottle').innerHTML = `${Math.round(throttle)}<small>%</small>`;
  $('#tmThrottle').parentElement.className = `tm ${throttle > 0 ? 'ok' : ''}`;
  $('#tmTwr').innerHTML = `${gravity.toFixed(2)}<small>m/s²</small>`;
  $('#tmDist').innerHTML = distance >= 1000 ? `${Math.round(distance).toLocaleString()}<small>km</small>` : `${distance.toFixed(1)}<small>km</small>`;

  const progress = sim ? clamp(sim.progress, 0, 1) : 0;
  $('#progressBar').style.width = `${progress * 100}%`;
  $('#progressLabel').textContent = `${Math.round(progress * 100)}%`;
  $('#missionClock').textContent = `T+${fmtClock(sim ? sim.t : 0)}`;

  $('#launchBtn').disabled = !!flying || !!launchCountdown?.isActive;
  $('#abortBtn').disabled = !flying;

  if (sim) {
    const key = `${sim.events.length}|${sim.events[0]?.msg}|${Math.floor(sim.t / 2)}`;
    if (key !== lastLogKey) {
      lastLogKey = key;
      $('#flightLog').innerHTML = sim.events.slice(0, 9).map((e) =>
        `<div class="entry ${e.type}"><span class="t">T+${fmtClock(e.t)}</span><span>${escapeHtml(e.msg)}</span></div>`
      ).join('');
    }
  }

  renderChecklist(sim);
}

/** Live milestone checklist shared by the flight HUD and the judge arena. */
function renderChecklist(sim) {
  const el = $('#missionChecklist');
  if (!el) return;
  if (!sim) {
    el.innerHTML = '';
    el.dataset.key = '';
    return;
  }
  const key = sim.checklist.map((i) => (i.done ? '1' : '0')).join('');
  if (key === el.dataset.key) return;
  el.dataset.key = key;
  const done = sim.checklist.filter((i) => i.done).length;
  el.innerHTML = `<div class="mc-head"><span>Mission milestones</span><b>${done}/${sim.checklist.length}</b></div>` +
    sim.checklist.map((i) => `
      <div class="mc-item ${i.done ? 'done' : ''}">
        <span class="st">${i.done ? '✓' : '○'}</span>
        <span>${escapeHtml(i.label)}</span>
      </div>`).join('');
}

/* ================================================================= flight loop */
function startFlightLoop() {
  if (state.flightLoopOn) return;
  state.flightLoopOn = true;
  const token = ++flightLoopToken;
  lastFrameTime = performance.now();

  const frame = async (now) => {
    if (token !== flightLoopToken || !state.flightLoopOn || state.mode !== 'launch') return;
    const dtReal = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.08);
    lastFrameTime = now;
    const sim = state.sim;

    if (sim && sim.isFlying) {
      const dt = clamp(dtReal * state.warp, 0, 2.4);
      const steps = Math.max(1, Math.ceil(dt / 0.05));
      const sub = dt / steps;
      for (let i = 0; i < steps; i++) {
        sim.step(sub);
        if (sim.isFinished) break;
      }
      if (state.runner) state.runner.tick(dt);
      await Promise.resolve();
      await Promise.resolve();
      if (token !== flightLoopToken) return;
      if (sim.isFinished) onFlightFinished();
    }

    if (flightView) flightView.update(sim, dtReal, state.warp);
    updateHud();
    if (token === flightLoopToken && state.flightLoopOn && state.mode === 'launch') {
      requestAnimationFrame(frame);
    }
  };
  requestAnimationFrame(frame);
}

function stopFlightLoop() {
  state.flightLoopOn = false;
  flightLoopToken++;
}

/* ============================================================ team name */
const TEAM_PLACEHOLDERS = ['', 'team', 'team alpha', 'unnamed team', 'student team', 'team vulcan'];

function currentTeamName() { return ($('#teamName').value || '').trim(); }

function teamNameIsValid() {
  const name = currentTeamName();
  return name.length > 0 && !TEAM_PLACEHOLDERS.includes(name.toLowerCase());
}

function openTeamModal() {
  const modal = $('#teamModal');
  if (!modal) return;
  $('#teamModalInput').value = currentTeamName();
  modal.classList.remove('is-hidden');
  setTimeout(() => $('#teamModalInput')?.focus(), 40);
  refreshIcons();
}

function closeTeamModal() { $('#teamModal')?.classList.add('is-hidden'); }

function applyTeamName(name) {
  const value = String(name || '').trim().slice(0, 32);
  $('#teamName').value = value;
  state.team = value;
  localStorage.setItem('of.team', state.team);
  updateTeamDecal(vabView?.rocket, state.team);
  updateTeamDecal(flightView?.rocket, state.team);
  scheduleDraftSave();
}

function requestExport() {
  if (teamNameIsValid()) { exportSubmission(); return; }
  openTeamModal();
}

/* ================================================================== export */
function buildSubmissionPayload() {
  const stats = state.stats || buildRocketStats(state.parts, state.engine, state.mission);
  const ws = state.ws || state.headlessWs;
  const program = ws ? serializeWorkspace(ws) : starterProgram();
  const xml = ws ? workspaceXml(ws) : '';
  return {
    schema: 'orbital-forge/submission/v1',
    team: $('#teamName').value.trim() || 'Team',
    school: $('#schoolName')?.value.trim() || '',
    missionId: state.mission.id,
    missionName: state.mission.name,
    mission: state.mission,
    rocket: {
      parts: state.parts,
      engine: { ...state.engine },
      height: Number(stats.height.toFixed(2)),
      stages: stats.stages.length
    },
    program,
    programXml: xml,
    stats: {
      totalMass: stats.totalMass,
      wetMassT: Number(stats.wetMassT.toFixed(3)),
      dryMass: stats.dryMass,
      totalCost: Math.round(stats.totalCost),
      deltaV: Math.round(stats.totalDeltaV),
      twr: Number(stats.twr.toFixed(3)),
      thrustVac: stats.thrustVac,
      ispSl: stats.ispSl,
      ispVac: stats.ispVac,
      burnTime: stats.burnTime,
      warnings: stats.warnings
    },
    exportedAt: new Date().toISOString()
  };
}

function exportSubmission() {
  const team = safeName($('#teamName').value || state.team);
  downloadJSON(`${team}_submission.json`, buildSubmissionPayload());
  toast(`Submission exported: ${team}_submission.json`, 'ok');
}

/** Send the rocket + program straight to the judge over the LAN. */
async function submitToJudge() {
  if (!teamNameIsValid()) { openTeamModal(); return; }
  const payload = buildSubmissionPayload();
  await submitRocket(payload.team, payload);
  toast(`Sent to the judge over Wi-Fi: ${payload.team}`, 'ok');
}

/* ================================================================== import */
/** Apply a mission room from a file, the LAN sync or the default room. */
function applyMission(raw, sourceLabel = 'Mission', opts = {}) {
  state.mission = normalizeMission(raw);
  renderMissionUi();
  if (state.runner) { state.runner.abort(); state.runner = null; }
  state.sim = null;
  state.resultShown = false;
  $('#resultOverlay').classList.add('is-hidden');
  if (flightView) prepareFlightScene();
  revealMissionTab();
  if (opts.focus) setMode('mission');
  vabView?.setTargetPlanet(state.mission.destination);
  scheduleDraftSave();
  toast(`${sourceLabel}: ${state.mission.name}`, 'ok');
}

async function importMissionFile(file) {
  try {
    const text = await file.text();
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || (!raw.constraints && !raw.destination)) {
      throw new Error('This file is not a mission room.');
    }
    applyMission(raw, 'Mission loaded', { focus: true });
  } catch (err) {
    toast(`Mission import failed: ${err.message}`, 'bad');
  }
}

/* =============================================================== LAN sync */
let lanSyncReady = false;
let lastSyncedMissionKey = '';
let checkinTimer = null;

function missionSyncKey(m) {
  return m ? `${m.id || ''}|${m.name || ''}|${m.createdAt || ''}|${m.publishedAt || ''}` : '';
}

/** Receive mission rooms published by the judge console. */
function handleSyncState(s) {
  const wasReady = lanSyncReady;
  lanSyncReady = true;
  const m = s?.activeMission;
  if (!m || state.sim?.isFlying) return;
  const key = missionSyncKey(m);
  if (!key || key === lastSyncedMissionKey) return;
  lastSyncedMissionKey = key;
  applyMission(m, 'Mission room synced', { focus: wasReady });
}

function activeTeamName() {
  const name = ($('#teamName').value || '').trim();
  return name && !TEAM_PLACEHOLDERS.includes(name.toLowerCase()) ? name : '';
}

/** Announce this team on the LAN roster (debounced while typing). */
function scheduleCheckin() {
  clearTimeout(checkinTimer);
  checkinTimer = setTimeout(() => {
    const name = activeTeamName();
    if (!name) return;
    checkInTeam({ teamName: name, school: ($('#schoolName')?.value || '').trim(), status: 'Online' });
  }, 900);
}

/* ==================================================================== boot */
function bindEvents() {
  const schoolInput = $('#schoolName');
  if (schoolInput) {
    schoolInput.value = state.school;
    schoolInput.addEventListener('input', (e) => {
      state.school = e.target.value;
      localStorage.setItem('of.school', state.school);
      scheduleDraftSave();
      scheduleCheckin();
    });
  }

  const muteBtn = $('#muteBtn');
  if (muteBtn) {
    const paintMute = () => {
      muteBtn.innerHTML = `<i data-lucide="${isMuted() ? 'volume-x' : 'volume-2'}"></i>`;
      muteBtn.classList.toggle('muted', isMuted());
      refreshIcons();
    };
    muteBtn.addEventListener('click', () => { toggleMuted(); paintMute(); });
    paintMute();
  }
  $('#failureClose')?.addEventListener('click', () => $('#failureBanner').classList.add('is-hidden'));

  $('#teamName').value = state.team;
  $('#teamName').addEventListener('input', (e) => {
    state.team = e.target.value;
    localStorage.setItem('of.team', state.team);
    // Live 3D hull decal: repaint the canvas texture without rebuilding meshes.
    updateTeamDecal(vabView?.rocket, state.team);
    updateTeamDecal(flightView?.rocket, state.team);
    scheduleDraftSave();
    scheduleCheckin();
  });

  $$('.mode-tab').forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));

  $('#exportBtn').addEventListener('click', requestExport);
  $('#wifiSubmitBtn')?.addEventListener('click', submitToJudge);
  $('#resultExport').addEventListener('click', requestExport);
  $('#teamModalCancel')?.addEventListener('click', closeTeamModal);
  $('#teamModal')?.addEventListener('click', (e) => { if (e.target === $('#teamModal')) closeTeamModal(); });
  $('#teamModalSave')?.addEventListener('click', () => {
    applyTeamName($('#teamModalInput').value);
    if (!teamNameIsValid()) {
      toast('Enter a real team name to export.', 'bad');
      $('#teamModalInput').focus();
      return;
    }
    closeTeamModal();
    exportSubmission();
  });
  $('#teamModalInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#teamModalSave').click();
    if (e.key === 'Escape') closeTeamModal();
  });
  $('#importMissionBtn').addEventListener('click', () => $('#missionFile').click());
  $('#missionFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await importMissionFile(f);
    e.target.value = '';
  });

  $('#resetBtn').addEventListener('click', () => {
    state.parts = defaultRocketParts();
    onChangeDesign();
    toast('Default stack restored.', '');
  });

  $('#clearDraftBtn')?.addEventListener('click', () => {
    if (!window.confirm('Clear the saved draft and reset the studio?')) return;
    clearDraft();
    state.parts = defaultRocketParts();
    state.engine = { ...DEFAULT_ENGINE };
    state.mission = defaultMission();
    state.team = 'Team Vulcan';
    pendingProgram = null;
    $('#teamName').value = state.team;
    $('#scaleRange').value = Math.round(state.engine.scale * 100);
    $('#scaleVal').textContent = '100%';
    $('#pressureRange').value = state.engine.pressure;
    $('#pressureVal').textContent = `${state.engine.pressure.toFixed(1)} MPa`;
    $('#nozzleSelect').value = state.engine.nozzle;
    $$('#fuelSegmented .seg').forEach((b) => b.classList.toggle('active', b.dataset.fuel === state.engine.fuel));
    if (state.ws) { state.ws.clear(); loadProgram(state.ws, starterProgram()); }
    renderMissionUi();
    onChangeDesign({ immediate: true });
    vabView?.setTargetPlanet(state.mission.destination);
    toast('Draft cleared.', '');
  });

  window.addEventListener('beforeunload', saveDraft);

  $('#starterBtn').addEventListener('click', resetStarterProgram);
  $('#runProgramBtn').addEventListener('click', startFlight);
  $('#launchBtn').addEventListener('click', (e) => {
    e.preventDefault();
    if (state.sim?.isFlying) return;
    startFlight();
  });
  $('#abortBtn').addEventListener('click', abortFlight);
  $('#resetFlightBtn').addEventListener('click', resetFlight);
  $('#resultRetry').addEventListener('click', () => { $('#resultOverlay').classList.add('is-hidden'); startFlight(); });
  $('#resultClose').addEventListener('click', () => $('#resultOverlay').classList.add('is-hidden'));

  $$('.warp-btn').forEach((b) => b.addEventListener('click', () => {
    state.warp = Number(b.dataset.warp);
    $$('.warp-btn').forEach((x) => x.classList.toggle('active', x === b));
  }));
  $$('.hud-cam button').forEach((b) => b.addEventListener('click', () => {
    flightView?.setCameraMode(b.dataset.cam);
    $$('.hud-cam button').forEach((x) => x.classList.toggle('active', x === b));
  }));

  $$('.drawer-toggle').forEach((b) => b.addEventListener('click', () => {
    const target = document.getElementById(b.dataset.drawer);
    if (!target) return;
    target.classList.add('open');
    $('#drawerBackdrop').classList.add('show');
  }));
  $('#drawerBackdrop').addEventListener('click', closeDrawers);

  // Drop a catalog part (or move an installed part) anywhere in the 3D bay.
  const vabViewport = $('#vabViewport');
  vabViewport.addEventListener('dragover', (e) => {
    if (!isPartDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragPayload?.kind === 'move' ? 'move' : 'copy';
    setVabDropActive(true);
  });
  vabViewport.addEventListener('dragleave', (e) => {
    if (e.relatedTarget && vabViewport.contains(e.relatedTarget)) return;
    setVabDropActive(false);
  });
  vabViewport.addEventListener('drop', (e) => {
    if (!isPartDrag(e)) return;
    e.preventDefault();
    const payload = readPartDrag(e);
    let part = null;
    if (payload?.kind === 'new') {
      if (PART_DEFS[payload.type]) part = createPart(payload.type);
    } else if (payload?.kind === 'move') {
      const from = state.parts.findIndex((p) => p.id === payload.id);
      if (from >= 0) [part] = state.parts.splice(from, 1);
    }
    endPartDrag();
    if (part) {
      state.parts.push(part); // install at the top of the stack
      onChangeDesign({ immediate: true });
    }
  });

  // A long-press touch drag also emits a click; swallow that one click.
  document.addEventListener('click', (e) => {
    if (!touchSuppressClick) return;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  window.addEventListener('resize', () => {
    vabView?.resize();
    flightView?.resize();
    if (state.mode === 'blocks') resizeWorkspace(state.ws);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDrawers();
  });

  window.addEventListener('load', refreshIcons);
  setTimeout(refreshIcons, 400);
}

function init() {
  restoreDraft();
  renderCatalog();
  initEngineControls();
  renderStack();
  renderMissionUi();
  vabView = new VabView($('#vabCanvas'));

  bindEvents();
  initCountdown();
  updateStatsUi();
  vabView.setRocket(state.parts, state.engine, state.team);
  vabView.setTargetPlanet(state.mission.destination);

  if (window.location.hash === '#launch') setMode('launch');
  refreshIcons();

  onSyncState(handleSyncState);
  scheduleCheckin();

  if (draftRestored) setTimeout(() => toast('Draft restored automatically', ''), 600);
  // Warm the Blockly module without touching the hidden container.
  setTimeout(() => { updateStatsUi(); }, 60);
}

// Debug hook: inspect scene state from the console with #debug in the URL.
if (window.location.hash === '#debug') {
  window.__of = { state, flight: () => flightView, vab: () => vabView };
}

init();
