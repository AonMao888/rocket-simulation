/* =========================================================================
   blocklySetup.js — Google Blockly (zelos) aerospace blocks + interpreter
   Loads the global UMD build from unpkg, so no bundler is required.
   ========================================================================= */

const Blockly = window.Blockly;

if (!Blockly) {
  throw new Error('Blockly failed to load. Check the unpkg CDN script in the HTML head.');
}

export { Blockly };

const C = {
  flight: '#1f7fa6',
  sensor: '#0e7490',
  logic: '#5b6ee1',
  math: '#2f6fed'
};

let registered = false;

/* ------------------------------------------------------------ block defs */
export function registerAerospaceBlocks() {
  if (registered) return;
  registered = true;

  const define = Blockly.common?.defineBlocksWithJsonArray || Blockly.defineBlocksWithJsonArray;

  define([
    {
      type: 'flight_set_throttle',
      message0: 'set throttle to %1 %%',
      args0: [{ type: 'field_number', name: 'VAL', value: 100, min: 0, max: 100, precision: 1 }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Throttle command for the active engines (0–100%).',
      helpUrl: ''
    },
    {
      type: 'flight_set_pitch',
      message0: 'set pitch angle to %1 °',
      args0: [{ type: 'field_number', name: 'VAL', value: 0, min: -20, max: 90, precision: 1 }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: '0° points straight up, 90° points horizontal.',
      helpUrl: ''
    },
    {
      type: 'flight_next_stage',
      message0: 'activate next stage',
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Fire the decoupler and ignite the next stage.',
      helpUrl: ''
    },
    {
      type: 'flight_legs',
      message0: 'landing legs %1',
      args0: [{
        type: 'field_dropdown', name: 'STATE',
        options: [['deploy', 'DEPLOY'], ['stow', 'STOW']]
      }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Deploying legs raises the safe touchdown limit to 5 m/s.',
      helpUrl: ''
    },
    {
      type: 'flight_wait',
      message0: 'wait %1 seconds',
      args0: [{ type: 'field_number', name: 'SEC', value: 1, min: 0, max: 600, precision: 0.1 }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Pause the flight program for a fixed time.',
      helpUrl: ''
    },
    {
      type: 'flight_wait_until',
      message0: 'wait until %1 %2 %3',
      args0: [
        {
          type: 'field_dropdown', name: 'SENSOR',
          options: [
            ['altitude (m)', 'altitude'],
            ['vertical speed (m/s)', 'vspeed'],
            ['fuel (%)', 'fuel'],
            ['distance to target (km)', 'distance'],
            ['local gravity (m/s²)', 'gravity'],
            ['pressure (kPa)', 'pressure'],
            ['phase (1=ascent,3=descent)', 'phase']
          ]
        },
        {
          type: 'field_dropdown', name: 'OP',
          options: [['>', '>'], ['≥', '>='], ['<', '<'], ['≤', '<=']]
        },
        { type: 'field_number', name: 'VAL', value: 1000, precision: 1 }
      ],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Block until the selected sensor satisfies the comparison.',
      helpUrl: ''
    },
    {
      type: 'flight_log',
      message0: 'log %1',
      args0: [{ type: 'field_input', name: 'MSG', text: 'checkpoint' }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Write a line to the mission telemetry log.',
      helpUrl: ''
    },
    {
      type: 'flight_deploy_satellite',
      message0: 'deploy satellite payload',
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Release the satellite. It only counts inside the deployment zone.',
      helpUrl: ''
    },
    {
      type: 'flight_recovery',
      message0: 'deploy heat shield / parachute',
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Arm the heat shield and open the parachute for Earth return.',
      helpUrl: ''
    },
    {
      type: 'flight_heading',
      message0: 'set heading towards %1',
      args0: [{
        type: 'field_dropdown', name: 'TARGET',
        options: [['target planet', 'TARGET'], ['Earth', 'EARTH']]
      }],
      previousStatement: null, nextStatement: null, colour: C.flight,
      tooltip: 'Orient guidance toward the target planet (outbound) or Earth (return).',
      helpUrl: ''
    },

    /* ---------------------------------------------------------- sensors */
    { type: 'sensor_altitude', message0: 'altitude (m)', output: 'Number', colour: C.sensor, tooltip: 'Altitude above the active body surface.' },
    { type: 'sensor_vspeed', message0: 'vertical speed (m/s)', output: 'Number', colour: C.sensor, tooltip: 'Positive is climbing, negative is falling.' },
    { type: 'sensor_fuel', message0: 'fuel (%)', output: 'Number', colour: C.sensor, tooltip: 'Propellant remaining across all stages.' },
    { type: 'sensor_distance', message0: 'distance to target (km)', output: 'Number', colour: C.sensor, tooltip: 'Remaining distance to the mission waypoint.' },
    { type: 'sensor_gravity', message0: 'local gravity (m/s²)', output: 'Number', colour: C.sensor, tooltip: 'Gravity at the current altitude.' },
    { type: 'sensor_pressure', message0: 'atmospheric pressure (kPa)', output: 'Number', colour: C.sensor, tooltip: 'Ambient pressure at the current altitude.' },
    { type: 'sensor_phase', message0: 'mission phase', output: 'Number', colour: C.sensor, tooltip: '0 pad, 1 ascent, 2 transfer, 3 descent, 4 return, 5 complete.' },
    { type: 'sensor_dist_earth', message0: 'distance to Earth (km)', output: 'Number', colour: C.sensor, tooltip: 'Remaining distance back to Earth.' },
    { type: 'sensor_dist_target', message0: 'distance to target planet (km)', output: 'Number', colour: C.sensor, tooltip: 'Remaining distance to the target planet.' },
    { type: 'sensor_orbital_alt', message0: 'orbital altitude (km)', output: 'Number', colour: C.sensor, tooltip: 'Current altitude above the active body, in kilometres.' },
    { type: 'sensor_in_orbit', message0: 'is in target orbit?', output: 'Boolean', colour: C.sensor, tooltip: 'True while inside the satellite deployment zone.' }
  ]);
}

/* --------------------------------------------------------------- toolbox */
const TOOLBOX = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <category name="Flight" colour="${C.flight}">
    <block type="flight_set_throttle"><field name="VAL">100</field></block>
    <block type="flight_set_pitch"><field name="VAL">0</field></block>
    <block type="flight_next_stage"></block>
    <block type="flight_legs"><field name="STATE">DEPLOY</field></block>
    <block type="flight_wait"><field name="SEC">1</field></block>
    <block type="flight_wait_until">
      <field name="SENSOR">altitude</field><field name="OP">&gt;</field><field name="VAL">10000</field>
    </block>
    <block type="flight_log"></block>
    <block type="flight_deploy_satellite"></block>
    <block type="flight_recovery"></block>
    <block type="flight_heading"><field name="TARGET">TARGET</field></block>
  </category>
  <category name="Sensors" colour="${C.sensor}">
    <block type="sensor_altitude"></block>
    <block type="sensor_vspeed"></block>
    <block type="sensor_fuel"></block>
    <block type="sensor_distance"></block>
    <block type="sensor_gravity"></block>
    <block type="sensor_pressure"></block>
    <block type="sensor_phase"></block>
    <block type="sensor_dist_earth"></block>
    <block type="sensor_dist_target"></block>
    <block type="sensor_orbital_alt"></block>
    <block type="sensor_in_orbit"></block>
  </category>
  <category name="Logic" colour="${C.logic}">
    <block type="controls_if"></block>
    <block type="logic_compare">
      <value name="A"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
      <value name="B"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
    </block>
    <block type="logic_operation"></block>
    <block type="logic_negate"></block>
    <block type="logic_boolean"></block>
  </category>
  <category name="Math" colour="${C.math}">
    <block type="math_number"><field name="NUM">1</field></block>
    <block type="math_arithmetic">
      <value name="A"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
      <value name="B"><shadow type="math_number"><field name="NUM">1</field></shadow></value>
    </block>
  </category>
</xml>`;

/* ---------------------------------------------------------------- theme */
let themeBase = null;
try {
  themeBase = Blockly.Themes?.Zelos || Blockly.Themes?.Classic || null;
} catch { /* some builds omit the bundled themes */ }

function buildAerospaceTheme() {
  const config = {
    componentStyles: {
      workspaceBackgroundColour: '#070d16',
      toolboxBackgroundColour: '#0a1422',
      toolboxForegroundColour: '#8fd8ec',
      flyoutBackgroundColour: '#0c1828',
      flyoutForegroundColour: '#b9e6f3',
      flyoutOpacity: 1,
      scrollbarColour: '#1d4e63',
      scrollbarOpacity: 0.6,
      insertionMarkerColour: '#38e8ff',
      insertionMarkerOpacity: 0.55,
      cursorColour: '#38e8ff',
      selectedGlowColour: '#38e8ff',
      selectedGlowOpacity: 0.6
    },
    fontStyle: {
      family: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      size: 12
    },
    startHats: true
  };
  if (themeBase) config.base = themeBase;
  return Blockly.Theme.defineTheme('orbitalForge', config);
}

export let aerospaceTheme = null;
try {
  aerospaceTheme = buildAerospaceTheme();
} catch (e) {
  console.warn('Custom Blockly theme unavailable, using the renderer default.', e);
}

/* ------------------------------------------------------------- workspace */
export function createWorkspace(container, { loadStarter = true } = {}) {
  registerAerospaceBlocks();
  const options = {
    toolbox: TOOLBOX,
    grid: { spacing: 26, length: 3, colour: '#102232', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.82, minScale: 0.35, maxScale: 2.2 },
    move: { scrollbars: true, drag: true, wheel: true },
    trashcan: true,
    sounds: false,
    media: 'https://unpkg.com/blockly@10.4.3/media/'
  };
  let ws;
  try {
    ws = Blockly.inject(container, { ...options, renderer: 'zelos', theme: aerospaceTheme || undefined });
  } catch (e) {
    console.warn('Zelos renderer/theme unavailable, falling back to classic.', e);
    ws = Blockly.inject(container, { ...options, renderer: 'classic' });
  }
  if (loadStarter && ws.getTopBlocks(true).length === 0) {
    try { Blockly.serialization.workspaces.load(starterProgram(), ws); } catch (e) { console.warn('Starter program failed', e); }
  }
  return ws;
}

export function createHeadlessWorkspace(program) {
  registerAerospaceBlocks();
  const ws = new Blockly.Workspace();
  loadProgram(ws, program);
  return ws;
}

export function loadProgram(ws, program) {
  if (!ws) return false;
  try {
    if (program && typeof program === 'object' && (program.blocks || program.schema)) {
      Blockly.serialization.workspaces.load(program, ws);
      return true;
    }
    if (typeof program === 'string' && program.trim().startsWith('<')) {
      const dom = Blockly.utils.xml.textToDom(program);
      Blockly.Xml.domToWorkspace(dom, ws);
      return true;
    }
  } catch (e) {
    console.warn('Could not load Blockly program:', e);
  }
  return false;
}

export function serializeWorkspace(ws) {
  if (!ws) return { blocks: { languageVersion: 0, blocks: [] } };
  return Blockly.serialization.workspaces.save(ws);
}

export function workspaceXml(ws) {
  if (!ws) return '';
  try { return Blockly.Xml.domToPrettyText(Blockly.Xml.workspaceToDom(ws)); } catch { return ''; }
}

export function resizeWorkspace(ws) {
  if (!ws) return;
  try { Blockly.svgResize(ws); } catch { /* workspace may be hidden */ }
}

/* -------------------------------------------------------- starter program */
function chain(blocks) {
  let next = null;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = { type: blocks[i].type, fields: { ...blocks[i].fields } };
    if (next) b.next = { block: next };
    next = b;
  }
  if (next) { next.x = 50; next.y = 50; }
  return { blocks: { languageVersion: 0, blocks: next ? [next] : [] } };
}

export function starterProgram() {
  return chain([
    { type: 'flight_set_throttle', fields: { VAL: 100 } },
    { type: 'flight_set_pitch', fields: { VAL: 0 } },
    { type: 'flight_wait_until', fields: { SENSOR: 'altitude', OP: '>', VAL: 40000 } },
    { type: 'flight_set_pitch', fields: { VAL: 35 } },
    { type: 'flight_wait_until', fields: { SENSOR: 'altitude', OP: '>', VAL: 80000 } },
    { type: 'flight_set_pitch', fields: { VAL: 60 } },
    { type: 'flight_wait_until', fields: { SENSOR: 'altitude', OP: '>', VAL: 95000 } },
    { type: 'flight_set_throttle', fields: { VAL: 55 } },
    { type: 'flight_wait', fields: { SEC: 3 } },
    { type: 'flight_set_throttle', fields: { VAL: 0 } }
  ]);
}

/* --------------------------------------------------------------- compiler */
/**
 * Compiles a workspace into an async function body that receives `api`.
 * Supported: our flight/sensor blocks, controls_if, logic, and math blocks.
 */
export function workspaceToSource(ws) {
  const tops = ws ? ws.getTopBlocks(true) : [];
  let body = '';
  for (const top of tops) body += compileStatement(top);
  if (!body.trim()) body = '  // Program is empty — drag flight blocks onto the canvas.\n';
  return `"use strict";\nreturn (async function (api) {\n${body}})(api);`;
}

function numField(block, name, fallback = 0) {
  const v = Number(block.getFieldValue(name));
  return Number.isFinite(v) ? v : fallback;
}

function compileStatement(block, indent = '  ') {
  if (!block) return '';
  let out = '';
  switch (block.type) {
    case 'flight_set_throttle':
      out += `${indent}api.throttle(${numField(block, 'VAL', 100)});\n`;
      break;
    case 'flight_set_pitch':
      out += `${indent}api.pitch(${numField(block, 'VAL', 0)});\n`;
      break;
    case 'flight_next_stage':
      out += `${indent}api.nextStage();\n`;
      break;
    case 'flight_legs':
      out += `${indent}api.legs(${block.getFieldValue('STATE') === 'DEPLOY'});\n`;
      break;
    case 'flight_wait':
      out += `${indent}await api.wait(${numField(block, 'SEC', 1)});\n`;
      break;
    case 'flight_wait_until': {
      const sensor = JSON.stringify(block.getFieldValue('SENSOR') || 'altitude');
      const op = ['>', '>=', '<', '<='].includes(block.getFieldValue('OP')) ? block.getFieldValue('OP') : '>';
      const val = numField(block, 'VAL', 0);
      out += `${indent}await api.waitUntil(() => api.sensorValue(${sensor}) ${op} ${val});\n`;
      break;
    }
    case 'flight_log': {
      const msg = JSON.stringify(String(block.getFieldValue('MSG') || ''));
      out += `${indent}api.log(${msg});\n`;
      break;
    }
    case 'flight_deploy_satellite':
      out += `${indent}api.deploySatellite();\n`;
      break;
    case 'flight_recovery':
      out += `${indent}api.recovery();\n`;
      break;
    case 'flight_heading':
      out += `${indent}api.heading(${JSON.stringify(block.getFieldValue('TARGET') === 'EARTH' ? 'EARTH' : 'TARGET')});\n`;
      break;
    case 'controls_if': {
      let first = true;
      for (let i = 0; i < 12; i++) {
        const cond = block.getInputTargetBlock('IF' + i);
        const body = block.getInputTargetBlock('DO' + i);
        if (!cond && !body) break;
        out += `${indent}${first ? 'if' : 'else if'} (${cond ? compileExpr(cond) : 'false'}) {\n`;
        out += compileStatement(body, indent + '  ');
        out += `${indent}}\n`;
        first = false;
      }
      const elseBody = block.getInputTargetBlock('ELSE');
      if (elseBody) {
        out += `${indent}else {\n${compileStatement(elseBody, indent + '  ')}${indent}}\n`;
      }
      break;
    }
    default:
      out += `${indent}// unsupported block: ${block.type}\n`;
  }
  const next = block.getNextBlock();
  if (next) out += compileStatement(next, indent);
  return out;
}

const SENSOR_KEYS = {
  sensor_altitude: 'altitude',
  sensor_vspeed: 'vspeed',
  sensor_fuel: 'fuel',
  sensor_distance: 'distance',
  sensor_gravity: 'gravity',
  sensor_pressure: 'pressure',
  sensor_phase: 'phase',
  sensor_dist_earth: 'distEarth',
  sensor_dist_target: 'distTarget',
  sensor_orbital_alt: 'orbitalAlt',
  sensor_in_orbit: 'inTargetOrbit'
};

const ARITH = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**' };
const COMPARE = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };

function compileExpr(block) {
  if (!block) return '0';
  switch (block.type) {
    case 'math_number':
      return String(numField(block, 'NUM', 0));
    case 'math_arithmetic': {
      const op = ARITH[block.getFieldValue('OP')] || '+';
      return `(${compileExpr(block.getInputTargetBlock('A'))} ${op} ${compileExpr(block.getInputTargetBlock('B'))})`;
    }
    case 'logic_compare': {
      const op = COMPARE[block.getFieldValue('OP')] || '==';
      return `(${compileExpr(block.getInputTargetBlock('A'))} ${op} ${compileExpr(block.getInputTargetBlock('B'))})`;
    }
    case 'logic_operation': {
      const op = block.getFieldValue('OP') === 'AND' ? '&&' : '||';
      return `(${compileExpr(block.getInputTargetBlock('A'))} ${op} ${compileExpr(block.getInputTargetBlock('B'))})`;
    }
    case 'logic_negate':
      return `(!${compileExpr(block.getInputTargetBlock('BOOL'))})`;
    case 'logic_boolean':
      return block.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false';
    default:
      if (SENSOR_KEYS[block.type]) return `api.sensorValue(${JSON.stringify(SENSOR_KEYS[block.type])})`;
      return '0';
  }
}

/* ------------------------------------------------------------ async runner */
/**
 * Executes a compiled workspace against live sensors. `tick(dt)` advances
 * virtual waits, so time-warped physics and the program share one clock.
 */
export class ProgramRunner {
  constructor(workspace, handlers = {}, sensors = {}) {
    this.workspace = workspace;
    this.handlers = handlers;
    this.sensors = sensors;
    this.waiters = [];
    this.conditions = [];
    this.started = false;
    this.finished = false;
    this.aborted = false;
    this.error = null;
    this.logs = [];
    this.completion = Promise.resolve();
    this.api = {
      throttle: (v) => this._call('setThrottle', Number(v)),
      pitch: (v) => this._call('setPitch', Number(v)),
      nextStage: () => this._call('nextStage'),
      legs: (v) => this._call('setLegs', !!v),
      deploySatellite: () => this._call('deploySatellite'),
      recovery: () => this._call('recovery'),
      heading: (t) => this._call('heading', t),
      log: (msg) => this._log(String(msg)),
      sensorValue: (key) => this._sensor(key),
      wait: (sec) => this._wait(sec),
      waitUntil: (fn) => this._waitUntil(fn)
    };
  }

  get isDone() { return this.finished || this.aborted; }
  get pending() { return this.waiters.length + this.conditions.length; }

  start() {
    if (this.started) return this.completion;
    this.started = true;
    let fn;
    try {
      fn = new Function('api', workspaceToSource(this.workspace)); // eslint-disable-line no-new-func
    } catch (e) {
      this.error = e;
      this.finished = true;
      this._log(`Flight program failed to compile: ${e.message}`);
      return this.completion;
    }
    try {
      const p = fn(this.api);
      this.completion = Promise.resolve(p)
        .then(() => {
          this.finished = true;
          this._log('Flight program completed.');
        })
        .catch((e) => {
          this.error = e;
          this.finished = true;
          this._log(`Flight program error: ${e.message}`);
        });
    } catch (e) {
      this.error = e;
      this.finished = true;
      this._log(`Flight program error: ${e.message}`);
    }
    return this.completion;
  }

  abort() {
    if (this.aborted) return;
    this.aborted = true;
    for (const w of this.waiters) { try { w.resolve(); } catch { /* noop */ } }
    for (const c of this.conditions) { try { c.resolve(); } catch { /* noop */ } }
    this.waiters.length = 0;
    this.conditions.length = 0;
    this._log('Flight program halted.');
  }

  tick(dt) {
    if (!this.started) return;
    const step = Math.max(0, Number(dt) || 0);
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const w = this.waiters[i];
      w.left -= step;
      if (this.aborted || w.left <= 1e-6) {
        this.waiters.splice(i, 1);
        w.resolve();
      }
    }
    for (let i = this.conditions.length - 1; i >= 0; i--) {
      const c = this.conditions[i];
      let ok = false;
      if (!this.aborted) {
        try { ok = !!c.fn(); } catch { ok = false; }
      }
      if (this.aborted || ok) {
        this.conditions.splice(i, 1);
        c.resolve();
      }
    }
  }

  _call(name, ...args) {
    if (this.aborted || this.finished) return;
    const fn = this.handlers[name];
    if (typeof fn === 'function') {
      try { fn(...args); } catch (e) { console.warn(`Handler ${name} failed`, e); }
    }
  }

  _log(msg) {
    this.logs.push(msg);
    if (this.logs.length > 40) this.logs.shift();
    const fn = this.handlers.log;
    if (typeof fn === 'function') { try { fn(msg); } catch { /* noop */ } }
  }

  _sensor(key) {
    const fn = this.sensors[key];
    if (typeof fn !== 'function') return 0;
    try {
      const v = Number(fn());
      return Number.isFinite(v) ? v : 0;
    } catch { return 0; }
  }

  _wait(sec) {
    if (this.aborted || this.finished) return Promise.resolve();
    const s = Math.max(0, Number(sec) || 0);
    if (s === 0) return Promise.resolve();
    return new Promise((resolve) => this.waiters.push({ left: s, resolve }));
  }

  _waitUntil(fn) {
    if (this.aborted || this.finished) return Promise.resolve();
    if (typeof fn !== 'function') return Promise.resolve();
    return new Promise((resolve) => this.conditions.push({ fn, resolve }));
  }
}

/* ---------------------------------------------------------------- helper */
export function makeRunner(workspace, sim, handlers = {}) {
  const sensors = {
    altitude: () => sim.altitude,
    vspeed: () => sim.vel,
    fuel: () => sim.fuelPct,
    distance: () => sim.distanceToTargetKm,
    gravity: () => sim.gravity,
    pressure: () => sim.ambientPressure,
    phase: () => sim.sensorValues.phase,
    speed: () => sim.speed,
    distEarth: () => sim.distanceToEarthKm,
    distTarget: () => sim.distanceToTargetKm,
    orbitalAlt: () => sim.altitude / 1000,
    inTargetOrbit: () => (sim.inTargetOrbit ? 1 : 0)
  };
  return new ProgramRunner(workspace, {
    setThrottle: (v) => { sim.throttle = Math.max(0, Math.min(100, v)); },
    setPitch: (v) => { sim.pitch = Math.max(-20, Math.min(90, v)); },
    nextStage: () => sim.activateNextStage(),
    setLegs: (on) => {
      sim.legsDeployed = on;
      sim.log(`Landing gear ${on ? 'deployed' : 'stowed'}.`, 'info');
    },
    deploySatellite: () => sim.deploySatellite(),
    recovery: () => sim.deployRecovery(),
    heading: (target) => sim.setHeading(target === 'EARTH' ? 'earth' : 'target'),
    log: (msg) => sim.log(msg, 'info'),
    ...handlers
  }, sensors);
}

export function countBlocks(program) {
  let n = 0;
  const walk = (block) => {
    if (!block) return;
    n++;
    const inputs = block.inputs || {};
    for (const key of Object.keys(inputs)) walk(inputs[key]?.block);
    if (block.next?.block) walk(block.next.block);
  };
  const list = program?.blocks?.blocks || [];
  for (const b of list) walk(b);
  return n;
}
