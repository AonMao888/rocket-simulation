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
  },
  satellite: {
    label: 'Satellite Payload', short: 'Sat', mass: 420, cost: 18000, height: 1.4,
    radius: 0.7, dragArea: 0.5, icon: 'satellite',
    description: 'Deployable satellite with folding solar panels. Deploy it inside the target orbit zone.'
  },
  fairing: {
    label: 'Payload Fairing', short: 'Aero', mass: 260, cost: 2200, height: 2.6,
    radius: 1.05, dragArea: 0.5, icon: 'shield',
    description: 'Protective shell around the payload during ascent.'
  },
  heatshield: {
    label: 'Heat Shield', short: 'Thermal', mass: 320, cost: 3600, height: 0.5,
    radius: 1.2, dragArea: 0.8, icon: 'shield-check',
    description: 'Required to survive an Earth re-entry on return missions.'
  },
  parachute: {
    label: 'Parachute', short: 'Recovery', mass: 140, cost: 2400, height: 0.8,
    radius: 0.8, dragArea: 0.6, icon: 'parachute',
    description: 'Slows the capsule for a safe Earth touchdown.'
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

/* Advanced mission profiles. Each one maps onto a legacy goal so older
   submissions and rooms keep working. */
export const MISSION_TYPES = {
  orbit:     { label: 'Orbit Insertion',            short: 'Orbit',     goal: 'orbit' },
  satellite: { label: 'Satellite Deployment',       short: 'Satellite', goal: 'orbit' },
  landing:   { label: 'Planetary Landing',          short: 'Landing',   goal: 'landing' },
  return:    { label: 'Round-Trip Return to Earth', short: 'Return',    goal: 'roundtrip' }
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
  missionType: 'orbit',
  returnToEarth: false,
  milestones: {
    stageSeparationKm: 0,
    satelliteMinKm: 75,
    satelliteMaxKm: 125,
    returnCorridorKm: 120
  },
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

  // Advanced mission profile. An explicit legacy goal wins over a stale type
  // (except that an orbit goal never downgrades a satellite room).
  let missionType = MISSION_TYPES[raw.missionType] ? raw.missionType : null;
  const rawGoal = raw.constraints?.goal;
  if (rawGoal && GOALS[rawGoal]) {
    const mapped = rawGoal === 'roundtrip' ? 'return' : rawGoal === 'landing' ? 'landing' : 'orbit';
    if (mapped !== 'orbit' && missionType !== mapped) missionType = mapped;
    if (mapped === 'orbit' && (!missionType || missionType === 'orbit')) missionType = 'orbit';
  }
  if (!missionType) missionType = 'orbit';
  m.missionType = missionType;
  m.constraints.goal = MISSION_TYPES[missionType].goal;
  m.returnToEarth = raw.returnToEarth != null ? !!raw.returnToEarth : missionType === 'return';

  const ms = raw.milestones || {};
  m.milestones = {
    stageSeparationKm: finite(ms.stageSeparationKm, 0, 0, 5000),
    satelliteMinKm: finite(ms.satelliteMinKm, Math.max(10, m.orbitAltitudeKm - 25), 0, 5000),
    satelliteMaxKm: finite(ms.satelliteMaxKm, m.orbitAltitudeKm + 25, 0, 5000),
    returnCorridorKm: finite(ms.returnCorridorKm, 120, 10, 5000)
  };
  if (m.milestones.satelliteMaxKm < m.milestones.satelliteMinKm) {
    const lo = m.milestones.satelliteMaxKm;
    m.milestones.satelliteMaxKm = m.milestones.satelliteMinKm;
    m.milestones.satelliteMinKm = lo;
  }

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
  let satelliteCount = 0;
  let heatShieldCount = 0;
  let parachuteCount = 0;

  const stages = groups.map((group, index) => {
    let dryMass = 0;
    let cost = 0;
    let engines = 0;
    let tanks = 0;
    let legs = 0;
    let pods = 0;
    let satellites = 0;
    let heatShields = 0;
    let parachutes = 0;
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
        if (part.type === 'satellite') satellites += 1;
        if (part.type === 'heatshield') heatShields += 1;
        if (part.type === 'parachute') parachutes += 1;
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
    satelliteCount += satellites;
    heatShieldCount += heatShields;
    parachuteCount += parachutes;

    return {
      index, group, engines, tanks, legs, pods, satellites, heatShields, parachutes,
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

  const missionType = mission?.missionType || DEFAULT_MISSION.missionType;
  if (missionType === 'satellite' && !satelliteCount) warnings.push('Satellite mission requires a Satellite Payload part.');
  if ((missionType === 'return' || mission?.returnToEarth) && !heatShieldCount) warnings.push('Return mission needs a Heat Shield for Earth re-entry.');
  if ((missionType === 'return' || mission?.returnToEarth) && !parachuteCount) warnings.push('Return mission needs a Parachute for a safe splashdown.');

  return {
    stages, perf,
    satelliteCount, heatShieldCount, parachuteCount,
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
const MISSION_TIMEOUT = 2400; // sim seconds (return missions re-enter after the landing)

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

    /* ------------------------- advanced mission state ------------------- */
    this.missionType = this.mission.missionType;
    this.satelliteDeployed = false;
    this.satelliteInZone = false;
    this.heatShieldDeployed = false;
    this.chuteDeployed = false;
    this.headingMode = 'target';
    this.stageSeparated = false;
    this.stageSeparationKm = null;
    this.orbitHandled = false;
    this.burnedUp = false;
    this.returned = false;

    /* ------------------------- failure physics state ------------------- */
    this.failureKind = null;      // pad | maxq | engine | staging | reentry | crash | stranded
    this.failureReason = '';
    this.padBurnTime = 0;
    this.engineHeat = 0;          // 0…1, sustained-throttle thermal load
    this.hullTemp = 0;            // 0…1, re-entry thermal load
    this.lastPitch = 0;
    this.fuelEmptyTime = 0;
    this.qLimit = 110000;         // Pa structural limit at Max-Q
    this.ignited = false;
    this.heatShieldAtPod = this._podHeatShield();

    this.status = 'ready';      // ready | flying | success | failed
    this.phase = 'prelaunch';   // prelaunch | ascent | transfer | descent | return | complete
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
    this.checklist = this._buildChecklist();
    this.log('Flight computer online. Vehicle is go for launch.', 'info');
  }

  /* ------------------------------------------------------- milestones */
  _buildChecklist() {
    const m = this.mission;
    const ms = m.milestones;
    const items = [];
    items.push({ id: 'liftoff', label: 'Liftoff', done: false });
    if (ms.stageSeparationKm > 0 && this.stats.stages.length > 1) {
      items.push({ id: 'staging', label: `Stage separation ≥ ${ms.stageSeparationKm} km`, done: false });
    }
    items.push({
      id: 'orbit',
      label: m.missionType === 'satellite' ? 'Entered deployment orbit' : 'Entered target orbit',
      done: false
    });
    if (m.missionType === 'satellite' || this.stats.satelliteCount > 0) {
      items.push({ id: 'satellite', label: `Satellite deployed (${ms.satelliteMinKm}–${ms.satelliteMaxKm} km)`, done: false });
    }
    if (m.constraints.goal !== 'orbit') items.push({ id: 'landing', label: 'Safe landing', done: false });
    if (m.returnToEarth) {
      items.push({ id: 'corridor', label: `Earth re-entry corridor ≤ ${ms.returnCorridorKm} km`, done: false });
      items.push({ id: 'returned', label: 'Returned to Earth', done: false });
    }
    return items;
  }

  markMilestone(id, detail = '') {
    const item = this.checklist.find((x) => x.id === id);
    if (!item || item.done) return false;
    item.done = true;
    item.t = this.t;
    if (detail) item.detail = detail;
    this.log(`Milestone: ${item.label}${detail ? ` (${detail})` : ''}`, 'ok');
    return true;
  }

  get milestoneRatio() {
    if (!this.checklist.length) return 0;
    return this.checklist.filter((x) => x.done).length / this.checklist.length;
  }

  isInSatelliteZone() {
    const ms = this.mission.milestones;
    const km = this.altitude / 1000;
    return km >= ms.satelliteMinKm && km <= ms.satelliteMaxKm;
  }

  get inTargetOrbit() { return this.isInSatelliteZone(); }

  /* ------------------------------------------------ failure helpers */
  _allParts() {
    return this.stats.stages.flatMap((s) => s.group || []);
  }

  /** True when a heat shield sits directly under the command pod. */
  _podHeatShield() {
    const all = this._allParts();
    const pod = all.findIndex((p) => p.type === 'pod');
    return pod > 0 && all[pod - 1]?.type === 'heatshield';
  }

  /** True when an engine of the current stack is mounted above a fairing. */
  _engineEnclosedByFairing() {
    const all = this.stats.stages.slice(this.currentStage).flatMap((s) => s.group || []);
    const fairing = all.findIndex((p) => p.type === 'fairing');
    if (fairing < 0) return false;
    return all.some((p, i) => p.type === 'engine' && i > fairing);
  }

  _igniteCheck() {
    if (this.ignited) return false;
    this.ignited = true;
    if (this._engineEnclosedByFairing()) {
      this.fail('Staging ignition explosion: an engine ignited while enclosed by an un-jettisoned fairing.', 'staging');
      return true;
    }
    return false;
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

  get distanceToEarthKm() {
    const d = this.mission.distanceKm;
    if (this.phase === 'prelaunch' || this.phase === 'ascent') return 0;
    if (this.phase === 'transfer') return d * 0.5;
    if (this.phase === 'descent') return d;
    if (this.phase === 'return') {
      const corridor = Math.max(1, this.mission.milestones.returnCorridorKm * 1000);
      return d * clamp(this.altitude / corridor, 0, 1) * 0.2;
    }
    return this.returned ? 0 : d;
  }

  get sensorValues() {
    return {
      altitude: this.altitude,
      vspeed: this.vel,
      fuel: this.fuelPct,
      distance: this.distanceToTargetKm,
      gravity: this.gravity,
      pressure: this.ambientPressure,
      phase: { prelaunch: 0, ascent: 1, transfer: 2, descent: 3, return: 4, complete: 5 }[this.phase] ?? 0,
      speed: this.speed,
      distEarth: this.distanceToEarthKm,
      distTarget: this.distanceToTargetKm,
      orbitalAlt: this.altitude / 1000,
      inTargetOrbit: this.inTargetOrbit ? 1 : 0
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
    this._igniteCheck();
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
      if (this.remainingFuel <= 0.01) {
        this.fuelEmptyTime += dt;
        if (this.fuelEmptyTime > 2) {
          this.fail('Mission Failed: Stranded in orbit — no propellant for the return or descent burn.', 'stranded');
          return;
        }
      } else {
        this.fuelEmptyTime = 0;
      }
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

    /* ---------- engine thermal load ---------- */
    if (stage && stage.engines > 0 && hasFuel && this.throttle >= 99) {
      this.engineHeat = Math.min(1, this.engineHeat + dt / 110);
      if (this.engineHeat >= 1) {
        this.fail('Engine overheating: sustained 100% throttle melted the chamber. Throttle down or stage before the thermal limit.', 'engine');
        return;
      }
    } else {
      this.engineHeat = Math.max(0, this.engineHeat - dt * 0.02);
    }

    /* ---------- environment ---------- */
    const g = this.gravity;
    const pressure = this.ambientPressure;
    const rho = pressure * 0.01209; // ~kg/m³ (sea level air = 1.225)
    const speed = this.speed;
    const area = this.stats.crossArea;
    const cd = 0.44 + (this.legsDeployed ? 0.12 : 0);
    // The recovery canopy only bites in the thick lower atmosphere; above
    // that the heat shield handles the ballistic re-entry.
    const chuteDragN = this.chuteDeployed && this.altitude < 4000
      ? 0.5 * rho * speed * speed * 1.45 * 1400 : 0;
    const dragN = 0.5 * rho * speed * speed * cd * area + chuteDragN;
    const dragAcc = dragN / Math.max(this.mass, 1);
    const vHatY = speed > 0.001 ? this.vel / speed : 0;
    const vHatX = speed > 0.001 ? this.hvel / speed : 0;
    const q = 0.5 * rho * speed * speed;
    this.maxQ = Math.max(this.maxQ, q);

    /* ---------- Max-Q structural limits ---------- */
    if (this.phase === 'ascent') {
      if (q > this.qLimit) {
        this.fail(`Aerodynamic structural failure: dynamic pressure ${(q / 1000).toFixed(0)} kPa exceeded the ${(this.qLimit / 1000).toFixed(0)} kPa limit at ${(this.altitude / 1000).toFixed(0)} km.`, 'maxq');
        return;
      }
      const pitchDelta = Math.abs(this.pitch - this.lastPitch);
      if (pitchDelta > 35 && speed > 340 && q > 2000) {
        this.fail(`Structural breakup: a sudden ${pitchDelta.toFixed(0)}° pitch change at ${Math.round(speed)} m/s tore the vehicle apart at Max-Q.`, 'maxq');
        return;
      }
    }
    this.lastPitch = this.pitch;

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
    if (this.altitude > 10) this.markMilestone('liftoff');

    /* ---------- ground contact ---------- */
    if (this.altitude <= 0) {
      this.altitude = 0;
      if (this.phase === 'ascent') {
        if (this.stats.twr < 1 && this.throttle > 0 && this.vel <= 1) {
          this.padBurnTime += dt;
          if (this.padBurnTime > 3) {
            this.fail('Launchpad tip-over: TWR below 1.0. The vehicle toppled over and exploded on the pad.', 'pad');
          }
        } else if (this.t < 2.5 && this.vel <= 0) {
          this.fail('Vehicle settled on the pad — TWR is too low to lift off.', 'pad');
        } else if (this.vel < -1) {
          this.fail(`Vehicle impacted the launch site at ${Math.abs(this.vel).toFixed(1)} m/s.`, 'crash');
        }
      } else if (this.phase === 'descent') {
        this.handleTouchdown(Math.abs(this.vel), Math.abs(this.hvel));
      } else if (this.phase === 'return') {
        this.handleEarthReturn(Math.abs(this.vel), Math.abs(this.hvel));
      }
    }

    /* ---------- orbit insertion ---------- */
    if (this.phase === 'ascent' && this.altitude >= this.orbitAltitude && !this.orbitHandled) {
      this.orbitHandled = true;
      this.orbitReached = true;
      this.progress = Math.max(this.progress, 0.55);
      this.markMilestone('orbit', `${(this.altitude / 1000).toFixed(0)} km`);
      if (this.missionType === 'satellite') {
        this.log('Deployment orbit reached. Deploy the satellite payload.', 'info');
      } else if (this.mission.constraints.goal === 'orbit') {
        this.succeed(`Target orbit reached at ${this.mission.orbitAltitudeKm} km. Payload is on station.`);
      } else {
        this.beginTransfer();
      }
    }

    /* ---------- re-entry heating ---------- */
    if (this.phase === 'return' && !this.isFinished) {
      const shielded = this.heatShieldDeployed || this.heatShieldAtPod;
      if (pressure > 0.02 && this.speed > 1500) {
        this.hullTemp = Math.min(1, this.hullTemp + dt * (shielded ? 0.008 : 0.4));
        if (this.hullTemp >= 1) {
          this.burnedUp = true;
          this.fail(shielded
            ? 'Thermal burn-up: the heat shield could not shed the re-entry load.'
            : 'Thermal burn-up during Earth re-entry at high velocity — install a Heat Shield under the pod and deploy it.', 'reentry');
        }
      } else if (this.speed < 800) {
        this.hullTemp = Math.max(0, this.hullTemp - dt * 0.05);
      }
    }

    /* ---------- stranded in space ---------- */
    if (!this.isFinished && this.remainingFuel <= 0.01) {
      this.fuelEmptyTime += dt;
      if (this.phase === 'transfer' && this.fuelEmptyTime > 2) {
        this.fail('Mission Failed: Stranded in orbit — no propellant for the return or descent burn.', 'stranded');
      }
    } else {
      this.fuelEmptyTime = 0;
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
    this.engineHeat = 0;
    if (this._engineEnclosedByFairing()) {
      this.fail('Staging ignition explosion: the upper-stage engine ignited inside the interstage/fairing before decoupling.', 'staging');
      return false;
    }
    this.log(`Stage separation confirmed. Stage ${this.currentStage + 1} is active.`, 'ok');
    this.progress = Math.max(this.progress, 0.3);

    const altKm = this.altitude / 1000;
    this.stageSeparated = true;
    this.stageSeparationKm = altKm;
    const required = this.mission.milestones.stageSeparationKm;
    if (required > 0 && altKm < required) {
      this.log(`Stage separated at ${altKm.toFixed(1)} km — below the ${required} km milestone.`, 'warn');
    } else {
      this.markMilestone('staging', `${altKm.toFixed(1)} km`);
    }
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

  /* ------------------------------------------------ payload & recovery */
  deploySatellite() {
    if (this.satelliteDeployed) { this.log('Satellite already deployed.', 'warn'); return; }
    if (!this.stats.satelliteCount) { this.log('No satellite payload installed on this vehicle.', 'warn'); return; }
    this.satelliteDeployed = true;
    this.satelliteInZone = this.isInSatelliteZone();
    if (this.satelliteInZone) {
      this.markMilestone('satellite', `${(this.altitude / 1000).toFixed(0)} km`);
      this.succeed(`Satellite deployed in the target orbit at ${(this.altitude / 1000).toFixed(0)} km.`);
    } else {
      const ms = this.mission.milestones;
      this.log(`Satellite deployed at ${(this.altitude / 1000).toFixed(0)} km — outside the ${ms.satelliteMinKm}–${ms.satelliteMaxKm} km deployment zone.`, 'warn');
    }
  }

  deployRecovery() {
    this.heatShieldDeployed = this.stats.heatShieldCount > 0;
    this.chuteDeployed = this.stats.parachuteCount > 0;
    if (!this.heatShieldDeployed) this.log('No heat shield installed — the capsule cannot survive re-entry.', 'warn');
    if (!this.chuteDeployed) this.log('No parachute installed.', 'warn');
    this.log(`Recovery: heat shield ${this.heatShieldDeployed ? 'armed' : 'unavailable'}, parachute ${this.chuteDeployed ? 'deployed' : 'unavailable'}.`, 'ok');
  }

  setHeading(mode) {
    this.headingMode = mode === 'earth' ? 'earth' : 'target';
    const label = this.headingMode === 'earth' ? 'Earth' : this.targetBody.label;
    this.log(`Guidance heading set toward ${label}.`, 'info');
  }

  /* ------------------------------------------------ return to Earth */
  beginReturn() {
    const dv = this.mission.transferDeltaV + 900;
    const isp = this.stage?.ispVac || this.stats.ispVac || 320;
    const m0 = this.mass;
    const fuelNeeded = m0 * (1 - Math.exp(-dv / (isp * G0)));
    if (this.remainingFuel < fuelNeeded) {
      this.fail(`Landed safely, but not enough propellant for the ${Math.round(dv)} m/s return burn.`, 'stranded');
      return;
    }
    this.consumeFuel(fuelNeeded);
    this.phase = 'return';
    this.altitude = this.mission.milestones.returnCorridorKm * 1000;
    this.vel = -1200;
    if (this.heatShieldAtPod) this.heatShieldDeployed = true;
    this.hvel = 0;
    this.downrange = 0;
    this.pitch = 0;
    this.progress = 0.88;
    this.markMilestone('corridor');
    this.log(`Earth return burn complete (−${Math.round(dv)} m/s Δv). Re-entry corridor entered.`, 'ok');
    this.log('Deploy the heat shield / parachute before touchdown!', 'warn');
  }

  handleEarthReturn(vSpeed, hSpeed) {
    this.touchdownSpeed = vSpeed;
    if (!this.heatShieldDeployed && !this.heatShieldAtPod) {
      this.burnedUp = true;
      this.fail(`Vehicle burned up during Earth re-entry at ${vSpeed.toFixed(0)} m/s (no heat shield deployed).`, 'reentry');
      return;
    }
    if (!this.chuteDeployed) {
      this.fail(`Crash landing: impact at ${vSpeed.toFixed(1)} m/s — the parachute was not deployed.`, 'crash');
      return;
    }
    const limit = Math.max(this.mission.constraints.maxTouchdownSpeed, 8);
    if (vSpeed > limit || hSpeed > 8) {
      this.fail(`Crash landing: hard splashdown at ${vSpeed.toFixed(1)} m/s (limit ${limit} m/s).`, 'crash');
      return;
    }
    this.returned = true;
    this.markMilestone('returned', `${vSpeed.toFixed(1)} m/s`);
    this.succeed(`Returned to Earth and splashed down safely at ${vSpeed.toFixed(1)} m/s.`);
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
      this.fail(`Crash landing: hard impact at ${vSpeed.toFixed(1)} m/s (limit ${limit} m/s). Deploy landing legs or increase retro-thrust.`, 'crash');
      this.log('Touchdown crush core triggered — payload lost.', 'bad');
      return;
    }
    this.log(`Touchdown at ${vSpeed.toFixed(1)} m/s. Gear nominal.`, 'ok');
    this.markMilestone('landing', `${vSpeed.toFixed(1)} m/s`);
    if (this.mission.returnToEarth || this.mission.constraints.goal === 'roundtrip') {
      this.beginReturn();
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

  fail(msg, kind = null) {
    if (this.isFinished) return;
    this.status = 'failed';
    this.phase = 'complete';
    this.throttle = 0;
    this.outcome = msg;
    this.failureKind = kind;
    this.failureReason = msg;
    this.log(msg, 'bad');
  }

  updateProgress() {
    if (this.phase === 'prelaunch') this.progress = 0;
    else if (this.phase === 'ascent') this.progress = clamp(this.altitude / this.orbitAltitude, 0, 1) * 0.55;
    else if (this.phase === 'transfer') this.progress = 0.62;
    else if (this.phase === 'descent') {
      const done = 1 - clamp(this.altitude / this.descentStartAltitude, 0, 1);
      this.progress = 0.72 + done * 0.16;
    } else if (this.phase === 'return') {
      const corridor = Math.max(1, this.mission.milestones.returnCorridorKm * 1000);
      this.progress = 0.88 + clamp(1 - this.altitude / corridor, 0, 1) * 0.11;
    }
  }
}

/* ================================================================ SCORE */
export const FAILURE_LABELS = {
  pad: 'Pad Tip-Over',
  maxq: 'Structural Breakup',
  engine: 'Engine Overheat',
  staging: 'Staging Ignition',
  reentry: 'Re-Entry Burn-Up',
  crash: 'Crash Landing',
  stranded: 'Stranded in Orbit'
};

export function computeScore(sim, stats, missionLike) {
  const mission = normalizeMission(missionLike);
  const success = sim.status === 'success';
  const progress = clamp(sim.progress || 0, 0, 1);
  const maxTd = mission.constraints.maxTouchdownSpeed;
  const budget = mission.constraints.maxBudget;

  // 500 objectives + 200 milestone accuracy + 100 fuel + 200 safe finish.
  const objectives = success ? 500 : progress * 65 * 5;
  const milestones = clamp(sim.milestoneRatio || 0, 0, 1) * 200;
  const fuel = clamp(sim.fuelPct, 0, 100);

  const landed = sim.phase === 'complete' && sim.touchdownSpeed > 0 && sim.status !== 'failed';
  const safeFactor = landed ? clamp(1 - sim.touchdownSpeed / (maxTd * 2), 0, 1) : (success ? 1 : 0);
  const safe = success ? safeFactor * 200 : 0;

  const budgetPenalty = clamp((Math.max(0, stats.totalCost - budget) / Math.max(budget, 1)) * 200, 0, 200);
  const burnPenalty = sim.burnedUp ? 150 : 0;

  const total = objectives + milestones + fuel + safe - budgetPenalty - burnPenalty;
  return {
    completed: success,
    completion: Math.round(objectives / 5),
    score: Math.round(clamp(total, 0, 1000)),
    breakdown: {
      objectives: Math.round(objectives),
      milestones: Math.round(milestones),
      fuel: Math.round(fuel),
      safe: Math.round(safe),
      budgetPenalty: Math.round(budgetPenalty),
      burnPenalty
    },
    fuelPct: Math.round(fuel * 10) / 10,
    flightTime: Math.round(sim.t),
    touchdownSpeed: Math.round(sim.touchdownSpeed * 10) / 10,
    maxAltitudeKm: Math.round(sim.maxAltitude / 100) / 10,
    maxSpeed: Math.round(sim.maxSpeed),
    status: sim.status,
    failureKind: sim.failureKind || null,
    failureLabel: FAILURE_LABELS[sim.failureKind] || '',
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
