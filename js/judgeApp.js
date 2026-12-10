/* =========================================================================
   judgeApp.js — Mission room builder, submission import, evaluation arena
   ========================================================================= */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  DESTINATIONS, GOALS, MISSION_TYPES, DEFAULT_ENGINE, PART_DEFS, defaultMission, normalizeMission,
  buildRocketStats, FlightSim, computeScore, clamp
} from './physics.js';
import {
  createRocket, createCelestialBody, createStars, createLaunchPad, disposeObject,
  updateRocketFX, updateTeamDecal, createSatellite, updateSatelliteDeploy,
  triggerExplosion, updateExplosions, clearExplosions, triggerLaunchFX
} from './modelLoader.js';
import { playExplosion, toggleMuted, isMuted } from './sfx.js';
import { Countdown } from './countdown.js';
import { publishMission, publishLeaderboard, publishBroadcast, onSyncState } from './syncClient.js';
import { createHeadlessWorkspace, makeRunner, starterProgram } from './blocklySetup.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ------------------------------------------------------------------ state */
const state = {
  mission: defaultMission(),
  destination: 'moon',
  goal: 'orbit',
  missionType: 'orbit',
  teams: [],
  selectedId: null,
  warp: 20,
  sim: null,
  runner: null,
  runTeam: null,
  runStats: null,
  runAnimated: false,
  evaluating: false,
  runFinalized: false
};

let arenaView = null;
let idCounter = 0;
let judgeCountdown = null;
let pendingJudgeRun = null;

/* ------------------------------------------------------------- draft save */
const DRAFT_KEY = 'of.draft.judge';
const DRAFT_VERSION = 1;
let draftTimer = null;
let judgeDraftRestored = false;

function collectJudgeDraft() {
  return {
    v: DRAFT_VERSION,
    savedAt: Date.now(),
    mission: state.mission,
    teams: state.teams.map((t) => ({
      team: t.team, school: t.school, fileName: t.fileName, missionId: t.missionId, missionName: t.missionName,
      sourceMission: t.sourceMission, parts: t.parts, engine: t.engine,
      program: t.program, result: t.result, notes: t.notes || ''
    }))
  };
}

function saveJudgeDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collectJudgeDraft())); } catch { /* storage full or blocked */ }
}

function scheduleJudgeDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveJudgeDraft, 1200);
}

function loadJudgeDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    return draft && draft.v === DRAFT_VERSION ? draft : null;
  } catch { return null; }
}

function clearJudgeDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

/** Load a serialized competition state (draft or backup file). */
function applyJudgeDraft(draft) {
  if (!draft) return false;
  if (draft.mission) state.mission = normalizeMission(draft.mission);
  let added = 0;
  for (const saved of draft.teams || []) {
    const parts = (saved.parts || []).filter((p) => p && PART_DEFS[p.type]);
    if (!parts.length) continue;
    const engine = { ...DEFAULT_ENGINE, ...(saved.engine || {}) };
    state.teams.push({
      id: `team-${++idCounter}-${Date.now().toString(36)}`,
      team: saved.team || 'Team',
      school: saved.school || '',
      fileName: saved.fileName || '',
      missionId: saved.missionId || '',
      missionName: saved.missionName || 'Submission',
      sourceMission: saved.sourceMission || null,
      parts,
      engine,
      program: saved.program || starterProgram(),
      stats: buildRocketStats(parts, engine, state.mission),
      result: saved.result || null,
      notes: saved.notes || '',
      lastSim: null,
      running: false
    });
    added++;
  }
  return added > 0;
}

function restoreJudgeDraft() {
  const draft = loadJudgeDraft();
  if (!draft) return;
  if (applyJudgeDraft(draft)) judgeDraftRestored = true;
}

/* ---------------------------------------------------------------- helpers */
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const fmtMoney = (n) => n >= 1e6 ? `$${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`;
const nextFrame = () => new Promise((r) => setTimeout(r, 16));
const refreshIcons = () => { try { window.lucide?.createIcons?.(); } catch { /* icons are optional */ } };

function toast(message, type = '') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast'; }, 3800);
}

function downloadJSON(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadText(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ------------------------------------------------------- results export */
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function resultsPayload() {
  const sorted = sortTeams();
  return {
    schema: 'orbital-forge/results/v1',
    mission: { id: state.mission.id, name: state.mission.name, destination: state.mission.destination, missionType: state.mission.missionType },
    exportedAt: new Date().toISOString(),
    standings: sorted.map((t, i) => ({
      rank: t.result ? i + 1 : null,
      team: t.team,
      school: t.school || '',
      score: t.result?.score ?? null,
      completed: t.result?.completed ?? false,
      fuelPct: t.result?.fuelPct ?? null,
      flightTime: t.result?.flightTime ?? null,
      touchdownSpeed: t.result?.touchdownSpeed ?? null,
      failureKind: t.result?.failureKind ?? null,
      failureLabel: t.result?.failureLabel ?? '',
      breakdown: t.result?.breakdown ?? null,
      notes: t.notes || '',
      cost: t.result?.cost ?? Math.round(t.stats.totalCost),
      massT: t.result?.massT ?? t.stats.wetMassT,
      deltaV: t.result?.deltaV ?? Math.round(t.stats.totalDeltaV)
    }))
  };
}

function exportResultsJSON() {
  downloadJSON(`orbital-forge-results-${Date.now()}.json`, resultsPayload());
  toast('Results exported as JSON.', 'ok');
}

function exportResultsCSV() {
  const rows = resultsPayload().standings;
  const head = ['rank', 'team', 'school', 'score', 'completed', 'fuelPct', 'flightTime', 'touchdownSpeed', 'failure', 'notes'];
  const lines = [head.join(',')].concat(rows.map((r) => [
    r.rank ?? '', r.team, r.school, r.score ?? '', r.completed ? 'yes' : 'no',
    r.fuelPct ?? '', r.flightTime ?? '', r.touchdownSpeed ?? '', r.failureLabel, r.notes
  ].map(csvCell).join(',')));
  downloadText(`orbital-forge-results-${Date.now()}.csv`, lines.join('\r\n'), 'text/csv');
  toast('Results exported as CSV.', 'ok');
}

function printResults() {
  const data = resultsPayload();
  const win = window.open('', '_blank');
  if (!win) { toast('Allow pop-ups to print the standings.', 'bad'); return; }
  const rows = data.standings.map((r) => `
    <tr>
      <td>${r.rank ?? '—'}</td>
      <td><b>${escapeHtml(r.team)}</b><br><small>${escapeHtml(r.school)}</small></td>
      <td>${r.score ?? '—'}</td>
      <td>${r.completed ? 'SUCCESS' : escapeHtml(r.failureLabel || 'FAILED')}</td>
      <td>${r.fuelPct ?? '—'}%</td>
      <td>${r.notes ? escapeHtml(r.notes) : ''}</td>
    </tr>`).join('');
  win.document.write(`<!DOCTYPE html><html><head><title>Orbital Forge Standings</title><style>
    body{font-family:Segoe UI,Arial,sans-serif;color:#111;padding:28px}
    h1{font-size:22px;margin:0} h2{font-size:13px;font-weight:400;color:#555;margin:4px 0 18px}
    table{width:100%;border-collapse:collapse;font-size:12px}
    th{text-align:left;border-bottom:2px solid #111;padding:7px 6px;font-size:10px;text-transform:uppercase;letter-spacing:.08em}
    td{border-bottom:1px solid #ddd;padding:7px 6px;vertical-align:top}
    small{color:#666}
  </style></head><body>
    <h1>Orbital Forge · Official Standings</h1>
    <h2>${escapeHtml(data.mission.name)} · ${escapeHtml(data.mission.destination)} · ${new Date(data.exportedAt).toLocaleString()}</h2>
    <table><thead><tr><th>#</th><th>Team / School</th><th>Score</th><th>Result</th><th>Fuel</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table>
  </body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

/* ================================================================ arena 3D */
const ARENA_RADIUS = 30;

class ArenaView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02060c);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 3000);
    this.camera.position.set(17, 38, 32);

    this.scene.add(new THREE.HemisphereLight(0xa9e8ff, 0x071018, 0.95));
    const sun = new THREE.DirectionalLight(0xfff4e0, 3.1);
    sun.position.set(90, 140, 70);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x4d9cff, 0.5);
    fill.position.set(-80, -30, -60);
    this.scene.add(fill);

    this.scene.add(createStars({ count: 2200, minRadius: 420, maxRadius: 1100 }));

    this.anchor = new THREE.Group();
    this.scene.add(this.anchor);
    this.rocket = null;
    this.bodyGroup = null;
    this.padGroup = null;
    this.bodyKind = null;
    this.secondaryGroup = null;
    this.secondaryKind = null;
    this.trajectory = null;
    this.travelMarker = null;
    this.pathCurve = null;
    this.satelliteProp = null;
    this.satelliteDeploy = 0;
    this.time = 0;
    this.team = null;
    this.missionDest = 'moon';
    this.cameraMode = 'follow';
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
    this.controls.maxDistance = 2400;
    this.controls.target.set(0, ARENA_RADIUS, 0);
    this.controls.update();
    this.cameraTween = null;
    this.lastFocus = new THREE.Vector3(0, ARENA_RADIUS, 0);
    this.controls.addEventListener('start', () => {
      this.cameraTween = null;
      this.lastFocus.copy(this.followPoint());
    });
    this.controls.addEventListener('end', () => {
      this.cameraTween = null;
      this.lastFocus.copy(this.followPoint());
    });

    this.setWorld('earth');
    this.setSecondary('moon');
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
    const k = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
    if (this.bodyGroup) disposeObject(this.bodyGroup);
    if (this.padGroup) disposeObject(this.padGroup);
    this.bodyKind = k;
    this.bodyGroup = createCelestialBody(k, { radius: ARENA_RADIUS, external: true, clouds: true });
    this.scene.add(this.bodyGroup);
    this.padGroup = createLaunchPad({ size: 0.55 });
    this.padGroup.position.set(0, ARENA_RADIUS, 0);
    this.scene.add(this.padGroup);
    this.anchor.position.set(0, ARENA_RADIUS + 0.4, 0);
    this.anchor.rotation.set(0, 0, 0);
  }

  setTeam(team) {
    this.team = team;
    if (this.rocket) { disposeObject(this.rocket); this.rocket = null; }
    if (!team) return;
    const rocket = createRocket(team.parts, team.engine, { withFlames: true, external: true, teamName: team.team });
    rocket.rotation.y = Math.PI * 0.12;
    this.anchor.add(rocket);
    this.rocket = rocket;
    this.setWorld('earth');
    this.snapCamera(this.cameraMode);
  }

  setDestination(kind) {
    this.missionDest = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
  }

  /* -------------------------------------------------- dual-planet scene */
  setSecondary(kind) {
    const normalized = (kind === 'earth' || DESTINATIONS[kind]) ? kind : 'custom';
    if (this.secondaryGroup) disposeObject(this.secondaryGroup);
    this.secondaryKind = normalized;
    const group = new THREE.Group();
    group.add(createCelestialBody(normalized, { radius: 18, external: true, clouds: false }));
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x35e6ff, transparent: true, opacity: 0.25 });
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(25 + i * 9, 0.06, 6, 110), ringMat);
      ring.rotation.x = Math.PI / 2 - 0.3 - i * 0.22;
      group.add(ring);
    }
    const zone = new THREE.Mesh(
      new THREE.TorusGeometry(31, 0.12, 8, 100),
      new THREE.MeshBasicMaterial({ color: 0x2ee6b8, transparent: true, opacity: 0.7 })
    );
    zone.rotation.x = Math.PI / 2;
    group.add(zone);
    group.position.set(-260, 0, 0);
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
    const from = new THREE.Vector3(0, ARENA_RADIUS + 2, 0);
    const to = (this.secondaryGroup ? this.secondaryGroup.position.clone() : new THREE.Vector3(-260, 0, 0))
      .add(new THREE.Vector3(0, 18, 0));
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 110, 0));
    this.pathCurve = new THREE.QuadraticBezierCurve3(from, mid, to);
    this.trajectory = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(this.pathCurve.getPoints(90)),
      new THREE.LineBasicMaterial({ color: 0x35e6ff, transparent: true, opacity: 0.4 })
    );
    this.scene.add(this.trajectory);
    this.travelMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 12, 8),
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
      this.satelliteProp.position.copy(this.anchor.position);
      this.scene.add(this.satelliteProp);
      this.satelliteDeploy = 0;
    }
    this.satelliteDeploy = Math.min(1, this.satelliteDeploy + dt * 0.55);
    updateSatelliteDeploy(this.satelliteProp, this.satelliteDeploy);
    const t = this.satelliteDeploy;
    const a = this.anchor.position;
    this.satelliteProp.position.set(
      THREE.MathUtils.lerp(a.x, -260, t * 0.8),
      THREE.MathUtils.lerp(a.y, 24, t * 0.8),
      0
    );
    this.satelliteProp.rotation.y += dt * 0.5;
  }

  /* ------------------------------------------------------------ camera */
  followPoint(out = new THREE.Vector3()) {
    const h = this.rocket?.userData?.height || 16;
    if (this.rocket) return this.rocket.localToWorld(out.set(0, h * 0.5, 0));
    const a = this.anchor.position;
    return out.set(a.x, a.y + h * 0.5, a.z);
  }

  _preset(mode, focus = this.followPoint()) {
    const h = this.rocket?.userData?.height || 16;
    const sec = this.secondaryGroup ? this.secondaryGroup.position : new THREE.Vector3(-260, 0, 0);
    if (mode === 'system' || mode === 'overview') {
      const mid = sec.clone().multiplyScalar(0.5);
      return {
        target: new THREE.Vector3(mid.x, ARENA_RADIUS * 0.7, mid.z),
        position: new THREE.Vector3(mid.x + 160, 270, 470)
      };
    }
    if (mode === 'target') {
      return {
        target: new THREE.Vector3(sec.x, 20, sec.z),
        position: new THREE.Vector3(sec.x + 62, 52, 96)
      };
    }
    if (mode === 'earth') {
      return {
        target: new THREE.Vector3(0, ARENA_RADIUS + 4, 0),
        position: new THREE.Vector3(0, ARENA_RADIUS * 2.0, ARENA_RADIUS * 3.2)
      };
    }
    if (mode === 'pad') {
      return {
        target: new THREE.Vector3(0, ARENA_RADIUS + 4, 0),
        position: new THREE.Vector3(7, ARENA_RADIUS + 4, 11)
      };
    }
    const dist = 9 + h * 0.8;
    return {
      target: focus.clone(),
      position: focus.clone().add(new THREE.Vector3(dist * 0.55, dist * 0.3, dist * 1.05))
    };
  }

  snapCamera(mode = this.cameraMode) {
    this.cameraMode = mode;
    this.cameraTween = null;
    const focus = this.followPoint();
    const preset = this._preset(mode, focus);
    this.controls.target.copy(preset.target);
    this.camera.position.copy(preset.position);
    this.lastFocus.copy(focus);
    this.controls.update();
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    const focus = this.followPoint();
    const preset = this._preset(mode, focus);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) { this.snapCamera(mode); return; }
    this.cameraTween = {
      elapsed: 0, duration: 0.75,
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

  update(sim, dt = 0.016) {
    this.time += dt;
    const targetKind = sim && sim.phase === 'descent' ? this.missionDest : 'earth';
    if (targetKind !== this.bodyKind) {
      this.setWorld(targetKind);
      this.snapCamera(this.cameraMode);
    }
    const secondary = targetKind === 'earth' ? this.missionDest : 'earth';
    if (secondary !== this.secondaryKind) this.setSecondary(secondary);

    const h = this.rocket?.userData?.height || 16;
    let vis = 0.2;
    if (sim) {
      if (sim.phase === 'descent') vis = 0.3 + clamp(sim.altitude / Math.max(1, sim.descentStartAltitude), 0, 1) * 42;
      else if (sim.phase === 'return') {
        const corridor = Math.max(1, sim.mission.milestones.returnCorridorKm) * 1000;
        vis = 0.3 + clamp(sim.altitude / corridor, 0, 1) * 42;
      } else if (sim.phase === 'transfer') vis = 58;
      else if (sim.phase === 'complete' && sim.status === 'success' && sim.touchdownSpeed > 0) vis = 0.3;
      else vis = clamp(sim.altitude / Math.max(1000, sim.orbitAltitude), 0, 1.05) * 58;
    }
    this.anchor.position.y = ARENA_RADIUS + 0.4 + vis;
    if (this.rocket) {
      this.rocket.rotation.z = -THREE.MathUtils.degToRad(sim ? sim.pitch : 0) * 0.9;
      this.rocket.rotation.y = Math.PI * 0.12 + (sim ? sim.t * 0.01 : 0);
    }
    if (this.bodyGroup) this.bodyGroup.rotation.y += dt * 0.01;
    if (this.padGroup) this.padGroup.visible = !sim || sim.phase !== 'descent';
    updateRocketFX(this.rocket, this.time, sim ? sim.throttle : 0, !!sim && sim.isFlying);
    this._updateTrajectory(sim);
    this._updateSatellite(sim, dt);

    if (sim && sim.isFinished && sim.status === 'failed' && this.lastExplosionSim !== sim) {
      this.lastExplosionSim = sim;
      this._explode(sim);
    } else if (!sim || !sim.isFinished) {
      this.lastExplosionSim = null;
    }
    updateExplosions(this.scene, dt);

    if (this.cameraTween) this._stepCameraTween(Math.min(dt, 0.12));
    else if (this.cameraMode === 'follow' && this.team) {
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
    this.controls.update();
    if (this.shake > 0) {
      const mag = this.shake * 1.8;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.camera.position.z += (Math.random() - 0.5) * mag;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    this.renderer.render(this.scene, this.camera);
  }

  _explode(sim) {
    const pos = this.rocket
      ? this.rocket.localToWorld(new THREE.Vector3(0, 1.5, 0))
      : this.anchor.position.clone();
    const ground = sim.altitude < 5;
    if (ground) pos.y = ARENA_RADIUS + 0.4;
    triggerExplosion(this.scene, pos, sim.outcome || '', { ground, gravity: 5 });
    if (this.rocket) this.rocket.visible = false;
    this.shake = 1;
    playExplosion();
  }
}

/* =============================================================== room form */
function readRoom() {
  const goal = MISSION_TYPES[state.missionType]?.goal || (GOALS[state.goal] ? state.goal : 'orbit');
  return normalizeMission({
    ...state.mission,
    name: $('#judgeName').value.trim() || 'Untitled Mission Room',
    author: $('#judgeAuthor').value.trim() || 'Judge',
    destination: state.destination,
    gravity: $('#jGravity').value,
    pressure: $('#jPressure').value,
    distanceKm: $('#jDistance').value,
    targetRadiusKm: $('#jTarget').value,
    orbitAltitudeKm: $('#judgeOrbit').value,
    transferDeltaV: $('#jTransfer').value,
    missionType: state.missionType,
    returnToEarth: state.missionType === 'return',
    milestones: {
      stageSeparationKm: $('#jStageKm').value,
      satelliteMinKm: $('#jSatMin').value,
      satelliteMaxKm: $('#jSatMax').value,
      returnCorridorKm: $('#jCorridor').value
    },
    constraints: {
      maxBudget: $('#jBudget').value,
      maxMass: $('#jMass').value,
      goal,
      maxTouchdownSpeed: $('#jTouchdown').value
    }
  });
}

function fillRoomForm(mission) {
  const m = normalizeMission(mission);
  state.mission = m;
  state.destination = m.destination;
  state.goal = m.constraints.goal;
  state.missionType = m.missionType;
  $('#judgeName').value = m.name;
  $('#judgeAuthor').value = m.author;
  $('#judgeOrbit').value = m.orbitAltitudeKm;
  $('#jGravity').value = m.gravity;
  $('#jPressure').value = m.pressure;
  $('#jDistance').value = m.distanceKm;
  $('#jTarget').value = m.targetRadiusKm;
  $('#jTransfer').value = m.transferDeltaV;
  $('#jBudget').value = m.constraints.maxBudget;
  $('#jMass').value = m.constraints.maxMass;
  $('#jTouchdown').value = m.constraints.maxTouchdownSpeed;
  $('#jStageKm').value = m.milestones.stageSeparationKm;
  $('#jSatMin').value = m.milestones.satelliteMinKm;
  $('#jSatMax').value = m.milestones.satelliteMaxKm;
  $('#jCorridor').value = m.milestones.returnCorridorKm;
  $$('[data-dest]').forEach((b) => b.classList.toggle('active', b.dataset.dest === state.destination));
  $$('[data-mtype]').forEach((b) => b.classList.toggle('active', b.dataset.mtype === state.missionType));
  $$('[data-goal]').forEach((b) => b.classList.toggle('active', b.dataset.goal === state.goal));
  updateRoomBadge();
}

function updateRoomBadge() {
  const badge = $('#roomBadge');
  const dest = DESTINATIONS[state.destination]?.label || 'Custom';
  const type = MISSION_TYPES[state.missionType]?.short || GOALS[state.goal]?.short || 'Orbit';
  const g = Number($('#jGravity').value) || 0;
  const p = Number($('#jPressure').value) || 0;
  const orbit = Number($('#judgeOrbit').value) || 0;
  badge.textContent = `${dest} · ${type}`;
  $('#roomHint').textContent = `${dest} room · g ${g.toFixed(2)} m/s² · ${p.toFixed(2)} kPa · target ${orbit} km · mission ${type}.`;
}

function applyPreset(key) {
  if (!DESTINATIONS[key]) return;
  state.destination = key;
  const p = DESTINATIONS[key];
  $('#jGravity').value = p.gravity;
  $('#jPressure').value = p.pressure;
  $('#jDistance').value = p.distanceKm;
  $('#jTarget').value = p.radiusKm;
  $('#judgeOrbit').value = p.orbitKm;
  $('#jTransfer').value = p.transferDeltaV;
  $$('[data-dest]').forEach((b) => b.classList.toggle('active', b.dataset.dest === key));
  onRoomChanged(true);
}

function onRoomChanged(invalidate = true) {
  state.mission = readRoom();
  updateRoomBadge();
  arenaView?.setDestination(state.mission.destination);
  if (invalidate) invalidateResults();
  scheduleJudgeDraftSave();
}

function invalidateResults() {
  if (state.evaluating) return;
  state.sim = null;
  state.runner = null;
  state.runTeam = null;
  state.runStats = null;
  state.runFinalized = false;
  state.runAnimated = false;
  for (const team of state.teams) {
    team.result = null;
    team.lastSim = null;
  }
  renderLeaderboard();
  renderTeams();
  updateArenaHud();
  arenaView?.snapCamera();
  setEvalStatus('Room changed · re-evaluate field');
}

function setGoal(goal) {
  if (!GOALS[goal]) return;
  state.goal = goal;
  const type = goal === 'roundtrip' ? 'return' : goal === 'landing' ? 'landing' : 'orbit';
  state.missionType = type;
  $$('[data-mtype]').forEach((b) => b.classList.toggle('active', b.dataset.mtype === type));
  $$('[data-goal]').forEach((b) => b.classList.toggle('active', b.dataset.goal === goal));
  onRoomChanged(true);
}

function setMissionType(type) {
  if (!MISSION_TYPES[type]) return;
  state.missionType = type;
  state.goal = MISSION_TYPES[type].goal;
  $$('[data-mtype]').forEach((b) => b.classList.toggle('active', b.dataset.mtype === type));
  $$('[data-goal]').forEach((b) => b.classList.toggle('active', b.dataset.goal === state.goal));
  onRoomChanged(true);
}

/* ============================================================== submissions */
function parseSubmission(raw, fileName) {
  if (!raw || typeof raw !== 'object') throw new Error('invalid JSON');
  const rawParts = raw.rocket?.parts || raw.parts;
  if (!Array.isArray(rawParts) || rawParts.length === 0) throw new Error('missing rocket parts');
  const parts = rawParts.filter((p) => p && PART_DEFS[p.type]);
  if (!parts.length) throw new Error('no recognisable rocket parts');
  const engine = { ...DEFAULT_ENGINE, ...(raw.rocket?.engine || raw.engine || {}) };
  const program = raw.program || raw.programXml || starterProgram();
  const fallbackName = String(fileName || 'Team').replace(/_submission\.json$/i, '').replace(/_/g, ' ') || 'Team';
  const team = String(raw.team || fallbackName).slice(0, 32);
  return {
    id: `team-${++idCounter}-${Date.now().toString(36)}`,
    team,
    school: String(raw.school || '').slice(0, 40),
    fileName,
    missionId: raw.missionId || '',
    missionName: raw.missionName || 'Submission',
    sourceMission: raw.mission || null,
    parts,
    engine,
    program,
    stats: buildRocketStats(parts, engine, state.mission),
    result: null,
    lastSim: null,
    running: false
  };
}

async function handleSubmissionFiles(files) {
  let added = 0;
  for (const file of files) {
    if (!/\.json$/i.test(file.name)) { toast(`${file.name}: expected JSON`, 'bad'); continue; }
    try {
      const raw = JSON.parse(await file.text());
      const team = parseSubmission(raw, file.name);
      state.teams.push(team);
      added++;
    } catch (err) {
      toast(`${file.name}: ${err.message}`, 'bad');
    }
  }
  if (added) {
    renderTeams();
    renderLeaderboard();
    updateTeamCounts();
    if (!state.selectedId) selectTeam(state.teams[0].id);
    scheduleJudgeDraftSave();
    toast(`${added} submission${added === 1 ? '' : 's'} imported.`, 'ok');
  }
}

function updateTeamCounts() {
  const n = state.teams.length;
  $('#judgeTeamCount').textContent = `${n} team${n === 1 ? '' : 's'}`;
  $('#teamCountBadge').textContent = `${n} imported`;
  $('#rosterCount').textContent = `${n} team${n === 1 ? '' : 's'}`;
  $('#evalAllBtn').disabled = n === 0 || state.evaluating;
  $('#clearTeamsBtn').disabled = n === 0 || state.evaluating;
}

function getSelectedTeam() {
  return state.teams.find((t) => t.id === state.selectedId) || null;
}

/** True when a submission was authored against a materially different room. */
function roomMismatch(team) {
  if (!team) return false;
  const src = team.sourceMission || {};
  const room = state.mission;
  if (team.missionId && team.missionId !== room.id) return true;
  if (src.destination && src.destination !== room.destination) return true;
  if (src.constraints?.goal && src.constraints.goal !== room.constraints.goal) return true;
  if (src.missionType && room.missionType && src.missionType !== room.missionType) return true;
  const srcOrbit = Number(src.orbitAltitudeKm);
  if (Number.isFinite(srcOrbit) && srcOrbit > 0 && srcOrbit !== Number(room.orbitAltitudeKm)) return true;
  return false;
}

function renderTeams() {
  const list = $('#teamList');
  if (!state.teams.length) {
    list.innerHTML = '<div class="empty-note">No submissions imported yet</div>';
    updateTeamCounts();
    return;
  }
  list.innerHTML = state.teams.map((team) => {
    const r = team.result;
    const initials = team.team.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    return `
      <button class="team-row ${team.id === state.selectedId ? 'active' : ''}" data-team="${team.id}">
        <span class="avatar">${escapeHtml(initials)}</span>
        <span class="info">
          <b>${escapeHtml(team.team)}</b>
          <span>${team.school ? escapeHtml(team.school) + ' · ' : ''}${roomMismatch(team) ? '⚠ other room · ' : ''}${escapeHtml(team.missionName)} · ${team.stats.stages.length} stages</span>
        </span>
        <span class="score-chip ${r ? '' : 'pending'}">${r ? r.score : (team.running ? '···' : '—')}</span>
      </button>`;
  }).join('');
  list.onclick = (e) => {
    const row = e.target.closest('[data-team]');
    if (row) selectTeam(row.dataset.team);
  };
  updateTeamCounts();
}

function selectTeam(id) {
  if (state.evaluating) { toast('Evaluation in progress — hold selection.', 'bad'); return; }
  state.selectedId = id;
  state.sim = null;
  state.runner = null;
  state.runTeam = null;
  state.runStats = null;
  state.runFinalized = false;
  state.runAnimated = false;
  clearExplosions(arenaView?.scene);
  $('#judgeFailureBanner')?.classList.add('is-hidden');
  const team = getSelectedTeam();
  if (arenaView) arenaView.setTeam(team);
  $('#arenaPlaceholder').classList.toggle('is-hidden', !!team);
  $('#runSelectedBtn').disabled = !team;
  $('#previewTeamBtn').disabled = !team;
  if ($('#teamNotesBtn')) $('#teamNotesBtn').disabled = !team;
  $('#arenaTeam').innerHTML = team
    ? `${escapeHtml(team.team)}<small id="arenaMission">${escapeHtml(team.missionName)}${roomMismatch(team) ? ' · room mismatch' : ''}</small>`
    : 'No team loaded<small id="arenaMission">Import a submission to begin</small>';
  renderTeams();
  renderLeaderboard();
  updateArenaHud();
  refreshIcons();
}

/* =============================================================== evaluation */
function sortTeams() {
  return [...state.teams].sort((a, b) => {
    const ar = a.result;
    const br = b.result;
    if (!ar && !br) return a.team.localeCompare(b.team);
    if (!ar) return 1;
    if (!br) return -1;
    if (ar.completed !== br.completed) return ar.completed ? -1 : 1;
    if (br.score !== ar.score) return br.score - ar.score;
    if (br.fuelPct !== ar.fuelPct) return br.fuelPct - ar.fuelPct;
    if (ar.flightTime !== br.flightTime) return ar.flightTime - br.flightTime;
    return ar.touchdownSpeed - br.touchdownSpeed;
  });
}

const FAILURE_ICONS = { pad: '💥', crash: '💥', reentry: '🔥', engine: '🔥', staging: '⚙️', maxq: '🌪️', stranded: '🛰️' };

function failureTag(r) {
  if (!r || r.completed || !r.failureKind) return '';
  const icon = FAILURE_ICONS[r.failureKind] || '⚠️';
  const speed = r.touchdownSpeed > 0 ? ` (${r.touchdownSpeed} m/s)` : '';
  return `<small class="fail-tag">${icon} ${escapeHtml(r.failureLabel || 'Failure')}${speed}</small>`;
}

function renderLeaderboard() {
  const body = $('#leaderboardBody');
  if (!state.teams.length) {
    body.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:26px;color:var(--faint);font-family:var(--font-mono);font-size:10px;letter-spacing:0.1em;">NO FLIGHTS EVALUATED</td></tr>`;
    $('#leaderboardStatus').textContent = 'Awaiting runs';
    return;
  }
  const sorted = sortTeams();
  let rank = 0;
  body.innerHTML = sorted.map((team) => {
    const r = team.result;
    const has = !!r;
    if (has) rank++;
    const status = team.running ? ['RUNNING', 'status-run'] : r ? (r.completed ? ['SUCCESS', 'status-ok'] : ['FAILED', 'status-fail']) : ['PENDING', 'muted'];
    return `
      <tr data-team="${team.id}" class="${team.id === state.selectedId ? 'active' : ''}" style="cursor:pointer">
        <td class="rank ${has && rank <= 3 ? 'top' + rank : ''}">${has ? String(rank).padStart(2, '0') : '—'}</td>
        <td class="team-name">${escapeHtml(team.team)}<small>${escapeHtml(team.school ? team.school + ' · ' : '')}${escapeHtml(team.missionName || 'submission')}</small></td>
        <td class="col-status ${status[1]}" title="${escapeHtml(r?.outcome || '')}">${status[0]}${failureTag(r)}</td>
        <td class="points" title="${escapeHtml(r?.breakdown ? `Objectives ${r.breakdown.objectives} · Milestones ${r.breakdown.milestones} · Fuel ${r.breakdown.fuel} · Safe ${r.breakdown.safe} · Budget −${r.breakdown.budgetPenalty} · Burn-up −${r.breakdown.burnPenalty}` : '')}">${has ? r.score : '—'}<small>/1000</small></td>
        <td class="num">${has ? `${r.fuelPct.toFixed(1)}%` : '—'}</td>
        <td class="num col-time">${has ? fmtClock(r.flightTime) : '—'}</td>
        <td class="num col-touch">${has && r.touchdownSpeed > 0 ? `${r.touchdownSpeed.toFixed(1)} m/s` : '—'}</td>
        <td class="num col-cost">${fmtMoney(team.stats.totalCost)}</td>
      </tr>`;
  }).join('');
  const evaluated = state.teams.filter((t) => t.result).length;
  $('#leaderboardStatus').textContent = `${evaluated}/${state.teams.length} evaluated`;
  body.onclick = (e) => {
    const row = e.target.closest('[data-team]');
    if (row) selectTeam(row.dataset.team);
  };
}

function setEvalStatus(text, running = false) {
  $('#evalStatus').textContent = text;
  $('#evalDot').className = `dot ${running ? 'run' : ''}`;
}

function setBusy(busy) {
  state.evaluating = busy;
  $('#runSelectedBtn').disabled = busy || !getSelectedTeam();
  $('#evalAllBtn').disabled = busy || state.teams.length === 0;
  $('#clearTeamsBtn').disabled = busy || state.teams.length === 0;
  $('#submissionInput').disabled = busy;
}

function initCountdown() {
  const root = $('#countdownOverlay');
  if (!root) return;
  judgeCountdown = new Countdown(root, {
    onLiftoff: () => {
      if (arenaView) triggerLaunchFX(arenaView.scene, arenaView.anchor.position.clone(), { reason: 'liftoff' });
    },
    onComplete: () => beginJudgeRun(),
    onAbort: (silent) => {
      pendingJudgeRun = null;
      setBusy(false);
      setEvalStatus('Idle · select a team');
      arenaView?.setCameraMode('follow');
      if (!silent) toast('Countdown aborted.', '');
    }
  });
}

function startSelectedRun() {
  const team = getSelectedTeam();
  if (!team || state.evaluating || judgeCountdown?.isActive) return;
  if (state.sim?.isFlying) { toast('A flight is already running.', 'bad'); return; }

  const stats = buildRocketStats(team.parts, team.engine, state.mission);
  team.stats = stats;
  $('#arenaPlaceholder').classList.add('is-hidden');
  arenaView.setTeam(team);
  setBusy(true);
  setEvalStatus(`Countdown · ${team.team}`, true);
  arenaView.setCameraMode('pad');
  pendingJudgeRun = { team, stats };
  judgeCountdown.start();
}

/** Runs at T-0, after the judge countdown finishes. */
function beginJudgeRun() {
  const run = pendingJudgeRun;
  pendingJudgeRun = null;
  if (!run || !state.evaluating) return;
  const { team, stats } = run;
  state.runStats = stats;
  state.runTeam = team;
  state.runFinalized = false;
  state.runAnimated = true;
  state.sim = new FlightSim(state.mission, stats);
  state.runner = makeRunner(createHeadlessWorkspace(team.program), state.sim);
  setEvalStatus(`Running ${team.team}…`, true);
  arenaView.setCameraMode('follow');
  publishBroadcast({ teamName: team.team, status: 'running', startedAt: new Date().toISOString() });
  state.sim.launch();
  state.runner.start();
  updateArenaHud();
}

function finalizeAnimatedRun() {
  if (state.runFinalized || !state.sim) return;
  state.runFinalized = true;
  state.runAnimated = false;
  const sim = state.sim;
  const team = state.runTeam;
  if (state.runner) state.runner.abort();
  const result = {
    ...computeScore(sim, state.runStats, state.mission),
    cost: Math.round(state.runStats.totalCost),
    massT: state.runStats.wetMassT,
    deltaV: Math.round(state.runStats.totalDeltaV)
  };
  if (team) {
    team.result = result;
    team.lastSim = sim;
    team.running = false;
  }
  const banner = $('#judgeFailureBanner');
  if (banner) {
    banner.classList.toggle('is-hidden', result.completed);
    if (!result.completed) $('#judgeFailureReason').textContent = result.outcome || 'Unknown anomaly.';
  }
  setBusy(false);
  setEvalStatus(`${team?.team || 'Team'} · ${result.completed ? 'success' : 'failed'} · ${result.score} pts`, false);
  renderLeaderboard();
  renderTeams();
  scheduleJudgeDraftSave();
  publishScores();
  publishBroadcast(null);
  toast(`${team?.team || 'Team'}: ${result.completed ? 'mission complete' : 'mission failed'} — ${result.score}/1000`, result.completed ? 'ok' : 'bad');
}

async function evaluateHeadless(team) {
  const stats = buildRocketStats(team.parts, team.engine, state.mission);
  team.stats = stats;
  const sim = new FlightSim(state.mission, stats);
  const ws = createHeadlessWorkspace(team.program);
  const runner = makeRunner(ws, sim);
  sim.launch();
  runner.start();
  let i = 0;
  const maxSteps = 16000; // 1600 simulated seconds, aligned with MISSION_TIMEOUT
  while (!sim.isFinished && i < maxSteps) {
    sim.step(0.1);
    runner.tick(0.1);
    i++;
    if (i % 400 === 0) await new Promise((r) => setTimeout(r, 0));
    else await Promise.resolve();
  }
  if (!sim.isFinished) sim.fail('Evaluation time limit exceeded (1500 s).');
  runner.abort();
  try { ws.dispose(); } catch { /* noop */ }
  team.lastSim = sim;
  team.result = {
    ...computeScore(sim, stats, state.mission),
    cost: Math.round(stats.totalCost),
    massT: stats.wetMassT,
    deltaV: Math.round(stats.totalDeltaV)
  };
}

async function evaluateAll() {
  if (!state.teams.length) return;
  if (state.evaluating) { toast('Evaluation already running.', 'bad'); return; }
  if (state.sim?.isFlying) { toast('Wait for the live run to finish.', 'bad'); return; }
  // Discard any previous animated run so headless scores cannot collide with it.
  state.sim = null;
  state.runner = null;
  state.runTeam = null;
  state.runStats = null;
  state.runFinalized = false;
  state.runAnimated = false;
  clearExplosions(arenaView?.scene);
  $('#judgeFailureBanner')?.classList.add('is-hidden');
  setBusy(true);
  setEvalStatus('Evaluating field…', true);
  const teams = [...state.teams];
  for (const team of teams) {
    team.running = true;
    renderTeams();
    renderLeaderboard();
    setEvalStatus(`Evaluating ${team.team}…`, true);
    await nextFrame();
    await evaluateHeadless(team);
    team.running = false;
    renderTeams();
    renderLeaderboard();
    await nextFrame();
  }
  setBusy(false);
  setEvalStatus(`Field evaluated · ${teams.length} flights`, false);
  toast(`Field evaluation complete: ${teams.length} flights scored.`, 'ok');
  updateArenaHud();
  scheduleJudgeDraftSave();
  publishScores();
  // Headless runs do not drive the 3D anchor; return the camera to the pad.
  arenaView?.snapCamera();
}

/* =============================================================== LAN sync */
const importedSyncSubmissions = new Set();

/** Import rockets that teams submitted over Wi-Fi. */
function handleSyncState(s) {
  if (!s?.teams) return;
  for (const t of s.teams) {
    if (!t.submissionData) continue;
    const key = `${t.teamName}|${t.submittedAt || ''}`;
    if (importedSyncSubmissions.has(key)) continue;
    importedSyncSubmissions.add(key);
    try {
      const team = parseSubmission(t.submissionData, `${t.teamName}_submission.json`);
      if (t.school) team.school = t.school;
      const existing = state.teams.findIndex((x) => x.team.toLowerCase() === team.team.toLowerCase());
      if (existing >= 0) state.teams.splice(existing, 1, team);
      else state.teams.push(team);
      renderTeams();
      renderLeaderboard();
      updateTeamCounts();
      if (!state.selectedId) selectTeam(team.id);
      scheduleJudgeDraftSave();
      toast(`Wi-Fi submission received: ${team.team}`, 'ok');
    } catch (err) {
      toast(`Could not import ${t.teamName}: ${err.message}`, 'bad');
    }
  }
}

/** Push the current standings to every connected screen. */
function publishScores() {
  const entries = state.teams
    .filter((t) => t.result)
    .map((t) => ({
      teamName: t.team,
      missionSuccess: t.result.completed,
      milestonesCompleted: Math.round((t.lastSim?.milestoneRatio || 0) * 100),
      fuelRemaining: t.result.fuelPct,
      flightTime: t.result.flightTime,
      landingSpeed: t.result.touchdownSpeed,
      totalScore: t.result.score,
      failureReason: t.result.failureLabel || t.result.outcome || ''
    }));
  if (entries.length) publishLeaderboard(entries);
}

/* ==================================================================== HUD */
function updateArenaHud() {
  const team = getSelectedTeam();
  const sim = state.sim;
  const showSim = sim && (state.evaluating || state.runFinalized);
  renderJudgeChecklist(showSim ? sim : null);
  if (!team) {
    $('#arenaAlt').textContent = '0 m';
    $('#arenaVel').textContent = '0 m/s';
    $('#arenaFuel').textContent = '—';
    $('#arenaStatus').textContent = 'STANDBY';
    $('#arenaStatusPill').className = 'pill';
    $('#arenaClock').textContent = 'T+00:00';
    return;
  }
  const s = showSim ? sim : null;
  const alt = s ? s.altitude : 0;
  const vel = s ? s.vel : 0;
  const fuel = s ? s.fuelPct : (team.stats.propellantMass ? 100 : 0);
  $('#arenaAlt').textContent = alt >= 1000 ? `${(alt / 1000).toFixed(1)} km` : `${Math.round(alt)} m`;
  $('#arenaVel').textContent = `${vel >= 0 ? '+' : ''}${Math.round(vel)} m/s`;
  $('#arenaFuel').textContent = `${fuel.toFixed(fuel < 10 ? 1 : 0)}%`;
  $('#arenaClock').textContent = `T+${fmtClock(s ? s.t : 0)}`;
  if (team.running || (sim && sim.isFlying)) {
    $('#arenaStatus').textContent = 'RUNNING';
    $('#arenaStatusPill').className = 'pill warn';
  } else if (team.result) {
    $('#arenaStatus').textContent = team.result.completed ? 'SUCCESS' : 'FAILED';
    $('#arenaStatusPill').className = `pill ${team.result.completed ? 'ok' : 'bad'}`;
  } else {
    $('#arenaStatus').textContent = 'READY';
    $('#arenaStatusPill').className = 'pill';
  }
}

/** Live milestone checklist in the evaluation arena. */
function renderJudgeChecklist(sim) {
  const el = $('#judgeChecklist');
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

/* ==================================================================== boot */
function bindForm() {
  ['jGravity', 'jPressure', 'jDistance', 'judgeOrbit', 'jTarget', 'jTransfer', 'jBudget', 'jMass', 'jTouchdown',
    'jStageKm', 'jSatMin', 'jSatMax', 'jCorridor']
    .forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => onRoomChanged(true));
    });
  $('#judgeName').addEventListener('input', () => onRoomChanged(false));
  $('#judgeAuthor').addEventListener('input', () => onRoomChanged(false));
  $('#destinationPresets').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dest]');
    if (btn) applyPreset(btn.dataset.dest);
  });
  $('#missionTypeOptions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mtype]');
    if (btn) setMissionType(btn.dataset.mtype);
  });
  $$('[data-jwarp]').forEach((b) => b.addEventListener('click', () => {
    state.warp = Number(b.dataset.jwarp);
    $$('[data-jwarp]').forEach((x) => x.classList.toggle('active', x === b));
  }));
  $$('#judgeCam [data-jcam]').forEach((b) => b.addEventListener('click', () => {
    arenaView?.setCameraMode(b.dataset.jcam);
    $$('#judgeCam [data-jcam]').forEach((x) => x.classList.toggle('active', x === b));
  }));
  const muteBtn = $('#judgeMuteBtn');
  if (muteBtn) {
    const paintMute = () => {
      muteBtn.innerHTML = `<i data-lucide="${isMuted() ? 'volume-x' : 'volume-2'}"></i>`;
      muteBtn.classList.toggle('muted', isMuted());
      refreshIcons();
    };
    muteBtn.addEventListener('click', () => { toggleMuted(); paintMute(); });
    paintMute();
  }
  $('#judgeFailureClose')?.addEventListener('click', () => $('#judgeFailureBanner').classList.add('is-hidden'));

  window.addEventListener('beforeunload', saveJudgeDraft);
  window.addEventListener('load', refreshIcons);
  setTimeout(refreshIcons, 400);
}

function bindMissionActions() {
  $('#clearJudgeDraftBtn')?.addEventListener('click', () => {
    if (!window.confirm('Clear the saved judge draft (room + submissions + scores)?')) return;
    clearJudgeDraft();
    location.reload();
  });
  const exportRoom = () => {
    const room = readRoom();
    room.createdAt = new Date().toISOString();
    state.mission = room;
    downloadJSON('mission_room.json', room);
    toast('Mission room exported: mission_room.json', 'ok');
  };
  $('#exportMissionBtn').addEventListener('click', exportRoom);
  $('#exportMissionBtn2').addEventListener('click', exportRoom);
  $('#publishMissionBtn')?.addEventListener('click', async () => {
    state.mission = readRoom();
    await publishMission(state.mission);
    toast('Mission room published to the LAN.', 'ok');
  });
  $('#resetRoomBtn').addEventListener('click', () => {
    state.mission = defaultMission();
    fillRoomForm(state.mission);
    state.destination = state.mission.destination;
    state.goal = state.mission.constraints.goal;
    state.missionType = state.mission.missionType;
    arenaView?.setDestination(state.destination);
    state.evaluating = false;
    invalidateResults();
    toast('Mission room reset to defaults.', '');
  });
}

function bindTeams() {
  const input = $('#submissionInput');
  const dz = $('#judgeDropzone');
  dz.addEventListener('click', () => { if (!state.evaluating) input.click(); });
  dz.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !state.evaluating) { e.preventDefault(); input.click(); }
  });
  input.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    if (files.length) await handleSubmissionFiles(files);
    e.target.value = '';
  });
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => {
    e.preventDefault(); dz.classList.add('drag');
  }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => {
    e.preventDefault(); dz.classList.remove('drag');
  }));
  dz.addEventListener('drop', async (e) => {
    if (state.evaluating) return;
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) await handleSubmissionFiles(files);
  });

  $('#clearTeamsBtn').addEventListener('click', () => {
    if (state.evaluating) return;
    state.teams = [];
    state.selectedId = null;
    state.sim = null;
    state.runner = null;
    state.runTeam = null;
    state.runStats = null;
    state.runFinalized = false;
    state.runAnimated = false;
    arenaView.setTeam(null);
    $('#arenaPlaceholder').classList.remove('is-hidden');
    $('#arenaTeam').innerHTML = 'No team loaded<small id="arenaMission">Import a submission to begin</small>';
    $('#runSelectedBtn').disabled = true;
    $('#previewTeamBtn').disabled = true;
    renderTeams();
    renderLeaderboard();
    updateArenaHud();
    setEvalStatus('Idle · select a team');
    scheduleJudgeDraftSave();
    refreshIcons();
  });

  $('#runSelectedBtn').addEventListener('click', startSelectedRun);
  $('#previewTeamBtn').addEventListener('click', () => {
    const team = getSelectedTeam();
    if (!team) return;
    state.sim = null;
    state.runner = null;
    arenaView.setTeam(team);
    updateArenaHud();
    setEvalStatus(`${team.team} loaded · ready`);
  });
  $('#evalAllBtn').addEventListener('click', evaluateAll);
}

/* -------------------------------------------- exports, notes, backup, fullscreen */
function openNotesModal() {
  const team = getSelectedTeam();
  if (!team) return;
  $('#notesTeam').textContent = team.school ? `${team.team} · ${team.school}` : team.team;
  $('#notesInput').value = team.notes || '';
  $('#notesModal').classList.remove('is-hidden');
  setTimeout(() => $('#notesInput').focus(), 40);
  refreshIcons();
}

function bindJudgeTools() {
  $('#exportResultsBtn')?.addEventListener('click', exportResultsJSON);
  $('#exportCsvBtn')?.addEventListener('click', exportResultsCSV);
  $('#printResultsBtn')?.addEventListener('click', printResults);

  $('#backupJudgeBtn')?.addEventListener('click', () => {
    const data = collectJudgeDraft();
    data.schema = 'orbital-forge/judge-backup/v1';
    downloadJSON(`orbital-forge-backup-${Date.now()}.json`, data);
    toast('Competition backup exported.', 'ok');
  });
  $('#restoreJudgeBtn')?.addEventListener('click', () => $('#restoreJudgeFile').click());
  $('#restoreJudgeFile')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || data.v !== DRAFT_VERSION) throw new Error('unsupported backup format');
      state.teams = [];
      state.selectedId = null;
      applyJudgeDraft(data);
      fillRoomForm(state.mission);
      renderTeams();
      renderLeaderboard();
      updateTeamCounts();
      if (state.teams.length) selectTeam(state.teams[0].id);
      scheduleJudgeDraftSave();
      toast(`Backup restored · ${state.teams.length} team(s).`, 'ok');
    } catch (err) {
      toast(`Restore failed: ${err.message}`, 'bad');
    }
  });

  $('#judgeFullscreenBtn')?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.();
  });

  $('#teamNotesBtn')?.addEventListener('click', openNotesModal);
  $('#notesCancel')?.addEventListener('click', () => $('#notesModal').classList.add('is-hidden'));
  $('#notesModal')?.addEventListener('click', (e) => { if (e.target === $('#notesModal')) $('#notesModal').classList.add('is-hidden'); });
  $('#notesSave')?.addEventListener('click', () => {
    const team = getSelectedTeam();
    if (team) {
      team.notes = $('#notesInput').value.trim();
      scheduleJudgeDraftSave();
      toast('Judge notes saved.', 'ok');
    }
    $('#notesModal').classList.add('is-hidden');
  });
}

/* ================================================================== render */
let last = performance.now();
async function loop(now) {
  const dt = Math.min(Math.max((now - last) / 1000, 0), 0.08);
  last = now;
  if (state.runAnimated && state.sim?.isFlying) {
    const simDt = clamp(dt * state.warp, 0, 2.4);
    const steps = Math.max(1, Math.ceil(simDt / 0.05));
    const sub = simDt / steps;
    for (let i = 0; i < steps; i++) {
      state.sim.step(sub);
      if (state.sim.isFinished) break;
    }
    if (state.runner) state.runner.tick(simDt);
    await Promise.resolve();
    await Promise.resolve();
    if (state.sim.isFinished) finalizeAnimatedRun();
  }
  if (arenaView) arenaView.update(state.sim, dt);
  updateArenaHud();
  requestAnimationFrame(loop);
}

function init() {
  restoreJudgeDraft();
  fillRoomForm(state.mission);
  bindForm();
  bindMissionActions();
  arenaView = new ArenaView($('#judgeCanvas'));
  arenaView.setDestination(state.mission.destination);
  initCountdown();
  bindTeams();
  bindJudgeTools();
  renderTeams();
  renderLeaderboard();
  updateTeamCounts();
  if (state.teams.length) selectTeam(state.teams[0].id);
  setEvalStatus('Idle · select a team');
  refreshIcons();
  onSyncState(handleSyncState);
  if (judgeDraftRestored) setTimeout(() => toast('Draft restored automatically', ''), 500);
  requestAnimationFrame(loop);
}

// Debug hook: inspect the arena from the console with #debug in the URL.
if (window.location.hash === '#debug') {
  window.__jf = { state, arena: () => arenaView };
}

init();
