/* =========================================================================
   physics.js — Rocket engineering + flight simulation core
   Pure ES module. No DOM dependencies (safe to import from Node for tests).
   ========================================================================= */

export const G0 = 9.80665;                 // standard gravity (m/s²)
export const SEA_LEVEL_PRESSURE = 101.325; // kPa
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/* ------------------------------------------------------------------ fuels */
export const FUEL_TYPES = {
  hydrolox: {
    label: 'Hydrolox', short: 'LH2/LOX', ispSl: 366, ispVac: 452,
    thrustMul: 1.0, slMul: 0.82, costPerKg: 12, density: 71, color: '#9fe9ff',
    note: 'Highest specific impulse. Expensive, low density.'
  },
  kerolox: {
    label: 'Kerolox', short: 'RP-1/LOX', ispSl: 289, ispVac: 311,
    thrustMul: 1.16, slMul: 0.90, costPerKg: 4, density: 1020, color: '#ffb066',
    note: 'Dense and cheap. Great sea-level thrust.'
  },
  methalox: {
    label: 'Methalox', short: 'CH4/LOX', ispSl: 330, ispVac: 363,
    thrustMul: 1.05, slMul: 0.86, costPerKg: 7, density: 830, color: '#a7d8ff',
    note: 'Balanced performance and reusability.'
  },
  solid: {
    label: 'Solid', short: 'APCP', ispSl: 235, ispVac: 250,
    thrustMul: 1.38, slMul: 0.95, costPerKg: 3, density: 1800, color: '#ffd479',
    note: 'Simple, punchy, inefficient. Cannot throttle deeply.'
  }
};

/* ----------------------------------------------------------------- nozzles */
export const NOZZLE_TYPES = {
  bell:     { label: 'Bell',     ispMul: 1.00, thrustMul: 1.00, slMul: 1.00, cost: 0,      note: 'Efficient at one altitude.' },
  delta:    { label: 'Delta',    ispMul: 0.97, thrustMul: 1.07, slMul: 0.98, cost: 12000,  note: 'Compact, high thrust.' },
  aerospike:{ label: 'Aerospike',ispMul: 1.02, thrustMul: 0.93, slMul: 1.03, cost: 26000,  note: 'Compensates across altitudes.' }
};

/* ------------------------------------------------------------- part specs */
export const PART_DEFS = {
  nose: {
    label: 'Nose Cone', short: 'Aero', mass: 180, cost: 1200, height: 3.2,
    radius: 0.9, dragArea: 0.4, icon: 'triangle', description: 'Cuts drag through the lower atmosphere.'
  },
  pod: {
    label: 'Command Pod', short: 'Crew', mass: 1350, cost: 14000, height: 2.2,
    radius: 1.15, dragArea: 0.8, icon: 'user', description: 'Required for crewed certification and mission control.'
  },
  tank: {
    label: 'Cryo Tank', short: 'Prop', mass: 980, cost: 3400, height: 5.4,
    radius: 1.0, dragArea: 0.5, propellant: 9000, icon: 'database',
    description: 'Stores 9 t of propellant for the stage it sits in.'
  },
  decoupler: {
    label: 'Interstage', short: 'Stage', mass: 160, cost: 1400, height: 0.7,
    radius: 1.0, dragArea: 0.4, icon: 'minus', description: 'Splits the stack into jettisonable stages.'
  },
  engine: {
    label: 'Rocket Engine', short: 'Thrust', mass: 850, cost: 11000, height: 2.6,
    radius: 0.95, dragArea: 0.6, icon: 'flame', baseThrustKn: 900,
    description: 'Thrust scales with nozzle area and chamber pressure.'
  },
  legs: {
    label: 'Landing Legs', short: 'Land', mass: 210, cost: 2800, height: 1.0,
    radius: 1.5, dragArea: 0.9, icon: 'move', description: 'Safe touchdowns up to 5 m/s instead of 2.5 m/s.'
  }
};

export const DEFAULT_ENGINE = { fuel: 'hydrolox', nozzle: 'bell', scale: 1, pressure: 7 };

/* ----------------------------------------------------------- destinations */
export const DESTINATIONS = {
  moon:   { label: 'Moon',          gravity: 1.62,  pressure: 0,    distanceKm: 384400,    radiusKm: 1737,  orbitKm: 100,  transferDeltaV: 1200, body: 'moon',  color: '#b9c2cf' },
  mars:   { label: 'Mars',          gravity: 3.71,  pressure: 0.61, distanceKm: 225000000, radiusKm: 3390,  orbitKm: 250,  transferDeltaV: 2400, body: 'mars',  color: '#d97941' },
  saturn: { label: 'Saturn',        gravity: 10.44, pressure: 140,  distanceKm: 1400000000,radiusKm: 58232, orbitKm: 1000, transferDeltaV: 5200, body: 'saturn',color: '#e6cf9a' },
  custom: { label: 'Custom Planet', gravity: 3.7,   pressure: 10,   distanceKm: 100000,    radiusKm: 2000,  orbitKm: 200,  transferDeltaV: 1600, body: 'custom',color: '#7fe0c8' }
};

export const GOALS = {
  orbit:    { label: 'Orbit Insertion',        short: 'Orbit' },
  landing:  { label: 'Safe Landing (< 5 m/s)', short: 'Landing' },
  roundtrip:{ label: 'Round-Trip to Earth',    short: 'Round Trip' }
};

/* -------------------------------------------------------------- defaults */
export const DEFAULT_MISSION = {
  schema: 'orbital-forge/mission/v1',
  id: 'mission-artemis-cargo',
  name: 'Artemis Cargo Insertion',
  destination: 'moon',
  gravity: 1.62,
  pressure: 0,
  distanceKm: 384400,
  targetRadiusKm: 1737,
  orbitAltitudeKm: 100,
  transferDeltaV: 1200,
  launchGravity: 9.81,
  launchPressure: 101.325,
  constraints: {
    maxBudget: 2500000,
    maxMass: 60,
    goal: 'orbit',
    maxTouchdownSpeed: 5
  },
  author: 'Mission Control',
  createdAt: null
};

/* --------------------------------------------------------------- helpers */
let _id = 0;
export const uid = (p = 'p') => `${p}-${Date.now().toString(36)}-${(_id++).toString(36)}`;

export function defaultMission() {
  return JSON.parse(JSON.stringify(DEFAULT_MISSION));
}

export function createPart(type) {
  if (!PART_DEFS[type]) throw new Error(`Unknown part: ${type}`);
  return { id: uid(type), type };
}

/** Default stack, listed bottom → top. */
export function defaultRocketParts() {
  return ['engine', 'tank', 'tank', 'decoupler', 'pod', 'nose'].map(createPart);
}

/** Merge partial/imported missions with defaults + sanitise numbers. */
export function normalizeMission(raw = {}) {
  const base = defaultMission();
  const dest = DESTINATIONS[raw.destination] || DESTINATIONS.custom;
  const m = {
    ...base,
    ...raw,
    constraints: { ...base.constraints, ...(raw.constraints || {}) }
  };
  m.destination = DESTINATIONS[raw.destination] ? raw.destination : 'custom';
  m.gravity = finite(raw.gravity, dest.gravity, 0.05, 100);
  m.pressure = finite(raw.pressure, dest.pressure, 0, 5000);
  m.distanceKm = finite(raw.distanceKm, dest.distanceKm, 500, 2.4e9);
  m.targetRadiusKm = finite(raw.targetRadiusKm, dest.radiusKm, 50, 200000);
  m.orbitAltitudeKm = finite(raw.orbitAltitudeKm, dest.orbitKm, 10, 5000);
  m.transferDeltaV = finite(raw.transferDeltaV, dest.transferDeltaV, 100, 8000);
  m.launchGravity = finite(raw.launchGravity, 9.81, 0.1, 50);
  m.launchPressure = finite(raw.launchPressure, 101.325, 0, 5000);
  m.constraints.maxBudget = finite(m.constraints.maxBudget, 2500000, 1000, 1e9);
  m.constraints.maxMass = finite(m.constraints.maxMass, 60, 0.5, 100000);
  m.constraints.maxTouchdownSpeed = finite(m.constraints.maxTouchdownSpeed, 5, 0.2, 50);
  m.constraints.goal = GOALS[m.constraints.goal] ? m.constraints.goal : 'orbit';
  m.name = String(m.name || 'Untitled Mission').slice(0, 60);
  m.author = String(m.author || 'Mission Control').slice(0, 40);
  m.id = String(m.id || `mission-${Date.now().toString(36)}`).slice(0, 80);
  return m;
}

function finite(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, min, max);
}

/* ================================================================ ENGINE */
/** Performance of a single engine at a given configuration. */
export function enginePerformance(cfg = DEFAULT_ENGINE) {
  const fuel = FUEL_TYPES[cfg.fuel] || FUEL_TYPES.hydrolox;
  const nozzle = NOZZLE_TYPES[cfg.nozzle] || NOZZLE_TYPES.bell;
  const scale = clamp(Number(cfg.scale) || 1, 0.5, 1.5);
  const pressure = clamp(Number(cfg.pressure) || 7, 1, 25);

  const chamberIsp = 1 + 0.04 * Math.log2(pressure / 7);
  const chamberThrust = Math.pow(pressure / 7, 0.55);

  const thrustVac = PART_DEFS.engine.baseThrustKn * scale * scale *
    chamberThrust * nozzle.thrustMul * fuel.thrustMul;
  const thrustSl = thrustVac * fuel.slMul * nozzle.slMul;

  const ispVac = fuel.ispVac * nozzle.ispMul * chamberIsp;
  const ispSl = fuel.ispSl * nozzle.ispMul * chamberIsp;

  const dryMass = PART_DEFS.engine.mass * Math.pow(scale, 2.1) * (0.85 + 0.15 * pressure / 7);
  const cost = (PART_DEFS.engine.cost + nozzle.cost) * scale * scale + pressure * 850;

  return {
    fuel, nozzle, scale, pressure,
    thrustVac, thrustSl, ispVac, ispSl,
    dryMass, cost,
    flowVac: (thrustVac * 1000) / (ispVac * G0),
    thrustPerMass: thrustVac / dryMass,
    label: `${fuel.label} / ${nozzle.label}`,
    code: `${fuel.short}-${nozzle.label.toUpperCase()}-${Math.round(scale * 100)}`
  };
}

/* ========================================================= ROCKET DESIGN */
/**
 * Splits a bottom→top part list into stages at decouplers and computes
 * mass, cost, thrust, Isp, burn time, TWR and ideal Δv.
 */
export function buildRocketStats(parts, engineCfg, mission = DEFAULT_MISSION) {
  const perf = enginePerformance(engineCfg);
  const groups = [];
  let current = [];
  for (const part of parts) {
    current.push(part);
    if (part.type === 'decoupler') { groups.push(current); current = []; }
  }
  if (current.length) groups.push(current);
  if (!groups.length) groups.push([]);

  let totalCost = 0;
  let totalDry = 0;
  let totalProp = 0;
  let height = 0;
  let maxRadius = 0.4;
  let legCount = 0;
  let podCount = 0;

  const stages = groups.map((group, index) => {
    let dryMass = 0;
    let cost = 0;
    let engines = 0;
    let tanks = 0;
    let legs = 0;
    let pods = 0;
    let stageHeight = 0;
    let radius = 0.4;

    for (const part of group) {
      const def = PART_DEFS[part.type];
      if (!def) continue;
      stageHeight += def.height;
      radius = Math.max(radius, def.radius);
      if (part.type === 'engine') {
        engines += 1;
        dryMass += perf.dryMass;
        cost += perf.cost;
      } else {
        dryMass += def.mass;
        cost += def.cost;
        if (part.type === 'tank') tanks += 1;
        if (part.type === 'legs') legs += 1;
        if (part.type === 'pod') pods += 1;
      }
    }

    const propellant = tanks * PART_DEFS.tank.propellant;
    cost += propellant * perf.fuel.costPerKg;

    const thrustSl = perf.thrustSl * engines;
    const thrustVac = perf.thrustVac * engines;
    const flow = engines > 0 ? (thrustVac * 1000) / (perf.ispVac * G0) : 0;

    totalCost += cost;
    totalDry += dryMass;
    totalProp += propellant;
    height += stageHeight;
    maxRadius = Math.max(maxRadius, radius);
    legCount += legs;
    podCount += pods;

    return {
      index, group, engines, tanks, legs,
      dryMass, cost, propellant, thrustSl, thrustVac,
      ispSl: perf.ispSl, ispVac: perf.ispVac, flow,
      height: stageHeight, radius
    };
  });

  // Ideal stage-by-stage Δv (upper stages ride on top of lower ones).
  let totalDeltaV = 0;
  stages.forEach((stage, i) => {
    const upper = stages.slice(i);
    const m0 = upper.reduce((a, s) => a + s.dryMass + s.propellant, 0);
    stage.m0 = m0;
    stage.mf = Math.max(m0 - stage.propellant, 0.001);
    stage.burnTime = stage.flow > 0 ? stage.propellant / stage.flow : 0;
    stage.deltaV = stage.flow > 0 && stage.propellant > 0 && m0 > stage.mf
      ? stage.ispVac * G0 * Math.log(m0 / stage.mf)
      : 0;
    totalDeltaV += stage.deltaV;
  });

  const totalMass = totalDry + totalProp;
  const wetMassT = totalMass / 1000;
  const liftoffThrustSl = stages[0]?.thrustSl || 0;
  const liftoffThrustVac = stages[0]?.thrustVac || 0;
  const twr = totalMass > 0 ? (liftoffThrustSl * 1000) / (totalMass * G0) : 0;
  const twrVac = totalMass > 0 ? (liftoffThrustVac * 1000) / (totalMass * G0) : 0;

  const poweredStages = stages.filter(s => s.flow > 0 && s.propellant > 0);
  const burnTime = poweredStages.reduce((a, s) => a + s.burnTime, 0);
  const ispSl = poweredStages.length
    ? poweredStages.reduce((a, s) => a + s.ispSl * s.propellant, 0) / Math.max(1, poweredStages.reduce((a, s) => a + s.propellant, 0))
    : perf.ispSl;
  const ispVac = poweredStages.length
    ? poweredStages.reduce((a, s) => a + s.ispVac * s.propellant, 0) / Math.max(1, poweredStages.reduce((a, s) => a + s.propellant, 0))
    : perf.ispVac;

  const totalEngines = stages.reduce((a, s) => a + s.engines, 0);
  const deltaVkm = totalDeltaV / 1000;
  const requiredDeltaV = estimateMissionDeltaV(mission);

  // Wet/dry centre of mass, measured from the base of the stack in metres.
  // Tanks carry their propellant at the tank's geometric centre.
  let comCursor = 0;
  let wetMoment = 0;
  let dryMoment = 0;
  let wetComMass = 0;
  let dryComMass = 0;
  for (const part of parts) {
    const def = PART_DEFS[part.type];
    if (!def) continue;
    const partMass = part.type === 'engine' ? perf.dryMass : def.mass;
    const propellant = part.type === 'tank' ? def.propellant : 0;
    const y = comCursor + def.height / 2;
    dryMoment += partMass * y;
    dryComMass += partMass;
    wetMoment += (partMass + propellant) * y;
    wetComMass += partMass + propellant;
    comCursor += def.height;
  }
  const centerOfMass = wetComMass > 0 ? wetMoment / wetComMass : 0;
  const centerOfMassDry = dryComMass > 0 ? dryMoment / dryComMass : 0;
  const centerOfMassPct = height > 0 ? (centerOfMass / height) * 100 : 0;

  const warnings = [];
  if (!parts.length) warnings.push('No parts on the stack.');
  if (!totalEngines) warnings.push('No engine installed — the vehicle cannot lift off.');
  if (!totalProp) warnings.push('No propellant tank installed.');
  if (!podCount) warnings.push('No command pod — mission control cannot certify flight.');
  if (twr > 0 && twr < 1.0) warnings.push('TWR below 1.0 — the rocket will not clear the pad.');
  else if (twr > 4.5) warnings.push('Very high TWR — structural loads are extreme.');
  if (totalCost > mission.constraints.maxBudget) warnings.push(`Budget exceeded by $${Math.round((totalCost - mission.constraints.maxBudget) / 1000)}k.`);
  if (wetMassT > mission.constraints.maxMass) warnings.push(`Over mass limit by ${(wetMassT - mission.constraints.maxMass).toFixed(1)} t.`);
  if (totalDeltaV < requiredDeltaV && totalDeltaV > 0) warnings.push(`Δv ${deltaVkm.toFixed(2)} km/s is below the ~${(requiredDeltaV / 1000).toFixed(1)} km/s mission requirement.`);
  if (!stages.some(s => s.engines > 0)) warnings.push('No powered stage detected.');

  return {
    stages, perf,
    totalMass, wetMassT, dryMass: totalDry, propellantMass: totalProp,
    centerOfMass, centerOfMassDry, centerOfMassPct,
    totalCost, height, radius: maxRadius,
    crossArea: Math.PI * maxRadius * maxRadius * 1.15,
    totalEngines, legCount, podCount,
    thrustSl: liftoffThrustSl, thrustVac: liftoffThrustVac,
    twr, twrVac, ispSl, ispVac, burnTime, totalDeltaV, deltaVkm,
    requiredDeltaV, flightReady: warnings.length === 0,
    warnings
  };
}

export function estimateMissionDeltaV(mission = DEFAULT_MISSION) {
  const goal = mission.constraints?.goal || 'orbit';
  const ascent = 3200;
  if (goal === 'orbit') return ascent + 400;
  const transfer = Number(mission.transferDeltaV) || 1200;
  if (goal === 'landing') return ascent + transfer + 150 + 1800;
  return ascent + transfer * 2 + 3600;
}

/* ============================================================ FLIGHT SIM */
const MISSION_TIMEOUT = 1500; // sim seconds

export class FlightSim {
  constructor(missionLike, stats) {
    this.mission = normalizeMission(missionLike);
    this.stats = stats;
    this.launchBody = {
      key: 'earth', label: 'Earth',
      gravity: this.mission.launchGravity,
      pressure: this.mission.launchPressure,
      radiusKm: 6371, scaleHeight: 8500
    };
    this.targetBody = {
      key: this.mission.destination,
      label: DESTINATIONS[this.mission.destination]?.label || 'Target',
      gravity: this.mission.gravity,
      pressure: this.mission.pressure,
      radiusKm: this.mission.targetRadiusKm,
      scaleHeight: this.mission.destination === 'mars' ? 11100 : 12000
    };

    this.stageFuel = stats.stages.map(s => s.propellant);
    this.initialFuel = this.stageFuel.reduce((a, b) => a + b, 0);
    this.currentStage = 0;
    this.legsDeployed = false;

    this.status = 'ready';      // ready | flying | success | failed
    this.phase = 'prelaunch';   // prelaunch | ascent | transfer | descent | complete
    this.t = 0;
    this.altitude = 0;
    this.vel = 0;
    this.hvel = 0;
    this.downrange = 0;
    this.throttle = 0;
    this.pitch = 0;
    this.fuelUsed = 0;
    this.maxAltitude = 0;
    this.maxSpeed = 0;
    this.maxQ = 0;
    this.touchdownSpeed = 0;
    this.transferTimer = 0;
    this.descentStartAltitude = 12000;
    this.events = [];
    this.outcome = null;
    this.progress = 0;
    this.orbitReached = false;
    this.log('Flight computer online. Vehicle is go for launch.', 'info');
  }

  /* ----------------------------------------------------------- accessors */
  get stage() { return this.stats.stages[this.currentStage] || null; }
  get remainingFuel() { return this.stageFuel.reduce((a, b) => a + b, 0); }
  get fuelPct() { return this.initialFuel > 0 ? (this.remainingFuel / this.initialFuel) * 100 : 0; }
  get mass() {
    let m = 0;
    for (let i = this.currentStage; i < this.stats.stages.length; i++) {
      m += this.stats.stages[i].dryMass + this.stageFuel[i];
    }
    return m;
  }
  get activeBody() { return this.phase === 'descent' ? this.targetBody : this.launchBody; }
  get ambientPressure() {
    const b = this.activeBody;
    if (!b.pressure) return 0;
    return b.pressure * Math.exp(-Math.max(0, this.altitude) / b.scaleHeight);
  }
  get gravity() {
    const b = this.activeBody;
    const R = b.radiusKm * 1000;
    const r = R + Math.max(0, this.altitude);
    return b.gravity * (R / r) * (R / r);
  }
  get speed() { return Math.hypot(this.vel, this.hvel); }
  get isFlying() { return this.status === 'flying'; }
  get isFinished() { return this.status === 'success' || this.status === 'failed'; }
  get orbitAltitude() { return this.mission.orbitAltitudeKm * 1000; }
  get requiredTouchdown() { return this.mission.constraints.maxTouchdownSpeed; }
  get distanceToTargetKm() {
    if (this.phase === 'ascent' || this.phase === 'prelaunch') {
      return Math.max(0, (this.orbitAltitude - this.altitude) / 1000);
    }
    if (this.phase === 'transfer') return this.mission.distanceKm;
    if (this.phase === 'descent') return Math.max(0, this.altitude / 1000);
    return 0;
  }

  get sensorValues() {
    return {
      altitude: this.altitude,
      vspeed: this.vel,
      fuel: this.fuelPct,
      distance: this.distanceToTargetKm,
      gravity: this.gravity,
      pressure: this.ambientPressure,
      phase: { prelaunch: 0, ascent: 1, transfer: 2, descent: 3, complete: 4 }[this.phase] ?? 0,
      speed: this.speed
    };
  }

  log(msg, type = 'info') {
    this.events.unshift({ t: this.t, msg, type });
    if (this.events.length > 60) this.events.length = 60;
  }

  launch() {
    if (this.status !== 'ready') return;
    this.status = 'flying';
    this.phase = 'ascent';
    this.t = 0;
    this.log('Ignition sequence start. All engines nominal.', 'ok');
  }

  /* --------------------------------------------------------------- step */
  step(rawDt) {
    if (this.status !== 'flying') return;
    const dt = clamp(Number(rawDt) || 0, 0, 0.4);
    if (dt <= 0) return;
    this.t += dt;

    if (this.t > MISSION_TIMEOUT) {
      this.fail('Mission clock expired before the objective was met.');
      return;
    }

    /* ---------- transfer coast ---------- */
    if (this.phase === 'transfer') {
      this.transferTimer -= dt;
      if (this.transferTimer <= 0) this.beginDescent();
      return;
    }

    /* ---------- propulsion ---------- */
    const stage = this.stage;
    const hasFuel = this.stageFuel[this.currentStage] > 0.5;
    const pRatio = clamp(this.ambientPressure / SEA_LEVEL_PRESSURE, 0, 1.05);
    let thrust = 0;

    if (stage && stage.engines > 0 && stage.thrustVac > 0 && hasFuel && this.throttle > 0) {
      const ispNow = stage.ispVac - (stage.ispVac - stage.ispSl) * pRatio;
      const thrustVacNow = stage.thrustVac - (stage.thrustVac - stage.thrustSl) * pRatio;
      const commanded = thrustVacNow * (this.throttle / 100);
      const mdot = (commanded * 1000) / (ispNow * G0);
      const want = mdot * dt;
      const used = Math.min(want, this.stageFuel[this.currentStage]);
      if (used > 0) {
        this.stageFuel[this.currentStage] -= used;
        this.fuelUsed += used;
        thrust = commanded * (used / Math.max(want, 1e-9));
        if (used < want - 1e-6) {
          this.log(`Stage ${this.currentStage + 1} propellant depleted.`, 'warn');
          this.autoStage();
        }
      }
    } else if (stage && stage.engines > 0 && !hasFuel) {
      this.autoStage();
    }

    /* ---------- environment ---------- */
    const g = this.gravity;
    const pressure = this.ambientPressure;
    const rho = pressure * 0.01209; // ~kg/m³ (sea level air = 1.225)
    const speed = this.speed;
    const area = this.stats.crossArea;
    const cd = 0.44 + (this.legsDeployed ? 0.12 : 0);
    const dragN = 0.5 * rho * speed * speed * cd * area;
    const dragAcc = dragN / Math.max(this.mass, 1);
    const vHatY = speed > 0.001 ? this.vel / speed : 0;
    const vHatX = speed > 0.001 ? this.hvel / speed : 0;
    const q = 0.5 * rho * speed * speed;
    this.maxQ = Math.max(this.maxQ, q);

    /* ---------- integrate ---------- */
    const pitchRad = clamp(this.pitch, -20, 90) * Math.PI / 180;
    const mass = Math.max(this.mass, 1);
    const ay = (thrust * 1000 * Math.cos(pitchRad)) / mass - g - dragAcc * vHatY;
    const ax = (thrust * 1000 * Math.sin(pitchRad)) / mass - dragAcc * vHatX;

    this.vel += ay * dt;
    this.hvel += ax * dt;
    this.altitude += this.vel * dt;
    this.downrange += this.hvel * dt;

    this.maxAltitude = Math.max(this.maxAltitude, this.altitude);
    this.maxSpeed = Math.max(this.maxSpeed, this.speed);

    /* ---------- ground contact ---------- */
    if (this.altitude <= 0) {
      this.altitude = 0;
      if (this.phase === 'ascent') {
        if (this.t < 2.5 && this.vel <= 0) {
          this.fail('Vehicle settled on the pad — TWR is too low to lift off.');
        } else if (this.vel < -1) {
          this.fail(`Vehicle fell back to the launch site at ${Math.abs(this.vel).toFixed(1)} m/s.`);
        }
      } else if (this.phase === 'descent') {
        this.handleTouchdown(Math.abs(this.vel), Math.abs(this.hvel));
      }
    }

    /* ---------- orbit insertion ---------- */
    if (this.phase === 'ascent' && this.altitude >= this.orbitAltitude) {
      this.orbitReached = true;
      this.progress = 0.55;
      const goal = this.mission.constraints.goal;
      if (goal === 'orbit') {
        this.succeed(`Target orbit reached at ${this.mission.orbitAltitudeKm} km. Payload is on station.`);
      } else {
        this.beginTransfer();
      }
    }

    if (!this.isFinished) {
      this.updateProgress();
    }
  }

  autoStage() {
    if (this.currentStage >= this.stats.stages.length - 1) {
      if (!this.outcome) this.log('All stages spent — coasting on residual velocity.', 'warn');
      return false;
    }
    const stage = this.stats.stages[this.currentStage];
    this.stageFuel[this.currentStage] = 0;
    this.currentStage += 1;
    this.throttle = clamp(this.throttle, 0, 100);
    this.log(`Stage separation confirmed. Stage ${this.currentStage + 1} is active.`, 'ok');
    this.progress = Math.max(this.progress, 0.3);
    return true;
  }

  activateNextStage() {
    if (this.currentStage >= this.stats.stages.length - 1) {
      this.log('No further stages available.', 'warn');
      return false;
    }
    return this.autoStage();
  }

  consumeFuel(amount) {
    let left = Math.max(0, amount);
    for (let i = this.currentStage; i < this.stageFuel.length && left > 0; i++) {
      const take = Math.min(this.stageFuel[i], left);
      this.stageFuel[i] -= take;
      left -= take;
    }
    this.fuelUsed += amount - left;
  }

  beginTransfer() {
    const dv = this.mission.transferDeltaV;
    const isp = this.stage?.ispVac || this.stats.ispVac || 320;
    const m0 = this.mass;
    const fuelNeeded = m0 * (1 - Math.exp(-dv / (isp * G0)));
    if (this.remainingFuel < fuelNeeded) {
      this.fail(`Insufficient propellant for the ${dv} m/s transfer injection burn.`);
      return;
    }
    this.consumeFuel(fuelNeeded);
    this.phase = 'transfer';
    this.transferTimer = 2.6;
    this.progress = 0.62;
    this.log(`Trans-${this.targetBody.label.toLowerCase()} injection burn complete (−${dv} m/s Δv).`, 'ok');
    this.log('Coasting to target approach interface.', 'info');
  }

  beginDescent() {
    this.phase = 'descent';
    this.altitude = this.descentStartAltitude;
    this.vel = -32;
    this.hvel = 0;
    this.downrange = 0;
    this.pitch = 0;
    this.progress = 0.72;
    this.log(`Approach interface reached. Descent over ${this.targetBody.label}.`, 'ok');
    this.log('Terminal descent is under flight-computer control.', 'info');
  }

  handleTouchdown(vSpeed, hSpeed) {
    this.touchdownSpeed = vSpeed;
    const limit = this.mission.constraints.maxTouchdownSpeed;
    const safe = vSpeed <= (this.legsDeployed ? limit : Math.min(2.5, limit)) && hSpeed < 6;
    if (!safe) {
      this.fail(`Lithobraking at ${vSpeed.toFixed(1)} m/s (limit ${limit} m/s).`);
      this.log('Touchdown crush core triggered — payload lost.', 'bad');
      return;
    }
    this.log(`Touchdown at ${vSpeed.toFixed(1)} m/s. Gear nominal.`, 'ok');
    const goal = this.mission.constraints.goal;
    if (goal === 'roundtrip') {
      const isp = this.stage?.ispVac || this.stats.ispVac || 320;
      const returnDv = this.mission.transferDeltaV + 900;
      const reserve = this.mass * (1 - Math.exp(-returnDv / (isp * G0)));
      if (this.remainingFuel >= reserve) {
        this.consumeFuel(reserve);
        this.succeed(`Landed and returned to Earth. Return leg Δv ${Math.round(returnDv)} m/s reserved and flown.`);
      } else {
        this.fail('Safe landing, but not enough propellant reserved for the return to Earth.');
      }
      return;
    }
    this.succeed(`Safe touchdown on ${this.targetBody.label} at ${vSpeed.toFixed(1)} m/s.`);
  }

  succeed(msg) {
    if (this.isFinished) return;
    this.status = 'success';
    this.phase = 'complete';
    this.progress = 1;
    this.throttle = 0;
    this.outcome = msg;
    this.log(msg, 'ok');
  }

  fail(msg) {
    if (this.isFinished) return;
    this.status = 'failed';
    this.phase = 'complete';
    this.throttle = 0;
    this.outcome = msg;
    this.log(msg, 'bad');
  }

  updateProgress() {
    if (this.phase === 'prelaunch') this.progress = 0;
    else if (this.phase === 'ascent') this.progress = clamp(this.altitude / this.orbitAltitude, 0, 1) * 0.55;
    else if (this.phase === 'transfer') this.progress = 0.62;
    else if (this.phase === 'descent') {
      const done = 1 - clamp(this.altitude / this.descentStartAltitude, 0, 1);
      this.progress = 0.72 + done * 0.27;
    }
  }
}

/* ================================================================ SCORE */
export function computeScore(sim, stats, missionLike) {
  const mission = normalizeMission(missionLike);
  const success = sim.status === 'success';
  const progress = clamp(sim.progress || 0, 0, 1);
  const completion = success ? 100 : progress * 65;
  const fuel = sim.fuelPct;
  const budget = mission.constraints.maxBudget;
  const massLimit = mission.constraints.maxMass;
  const maxTd = mission.constraints.maxTouchdownSpeed;
  const landed = sim.phase === 'complete' && sim.touchdownSpeed > 0 && sim.status !== 'failed';
  const touchdownScore = landed ? clamp(1 - sim.touchdownSpeed / (maxTd * 2), 0, 1) * 120 : 0;
  const budgetScore = clamp(1 - stats.totalCost / budget, 0, 1) * 80;
  const massScore = clamp(1 - stats.wetMassT / massLimit, 0, 1) * 50;
  const timeScore = sim.t > 0 ? clamp(1 - sim.t / 600, 0, 1) * 30 : 0;

  // completion dominates (max 500), then fuel (max 220).
  const total = completion * 5 + fuel * 2.2 + touchdownScore + budgetScore + massScore + timeScore;
  return {
    completed: success,
    completion: Math.round(completion),
    score: Math.round(clamp(total, 0, 1000)),
    fuelPct: Math.round(fuel * 10) / 10,
    flightTime: Math.round(sim.t),
    touchdownSpeed: Math.round(sim.touchdownSpeed * 10) / 10,
    maxAltitudeKm: Math.round(sim.maxAltitude / 100) / 10,
    maxSpeed: Math.round(sim.maxSpeed),
    status: sim.status,
    outcome: sim.outcome || ''
  };
}

/* --------------------------------------------------------------- summary */
export function summarizeRocket(stats) {
  return {
    massT: Math.round(stats.wetMassT * 100) / 100,
    cost: Math.round(stats.totalCost),
    deltaV: Math.round(stats.totalDeltaV),
    twr: Math.round(stats.twr * 100) / 100,
    thrustKn: Math.round(stats.thrustVac),
    burnTime: Math.round(stats.burnTime),
    stages: stats.stages.length
  };
}
