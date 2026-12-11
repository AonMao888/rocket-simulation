/* =========================================================================
   server.js - Orbital Forge LAN competition server
   Static simulator files + REST API + WebSocket live sync, with automatic
   JSON persistence so a server restart never loses competition data.

   Start:  npm start   (or: node server.js)
   ========================================================================= */
import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promises as fs } from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'competition_state.json');

/* ------------------------------------------------------------- state */
const emptyState = () => ({
  activeMission: null,
  teams: [],          // { teamName, school, members, status, lastSeen, submissionData, submittedAt }
  leaderboard: [],    // { teamName, missionSuccess, milestonesCompleted, fuelRemaining, flightTime, landingSpeed, totalScore, failureReason }
  liveBroadcast: null,
  revision: 0,
  updatedAt: null
});

let state = emptyState();
let saveTimer = null;

async function loadState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    const data = JSON.parse(raw);
    state = { ...emptyState(), ...data };
    if (!Array.isArray(state.teams)) state.teams = [];
    if (!Array.isArray(state.leaderboard)) state.leaderboard = [];
    console.log(`Loaded competition state (${state.teams.length} teams, ${state.leaderboard.length} scores) from data/competition_state.json`);
  } catch {
    console.log('No saved competition state yet - starting a fresh competition.');
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveState, 250);
}

async function saveState() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tmp, STATE_FILE);
  } catch (err) {
    console.error('Could not persist competition state:', err.message);
  }
}

function touch() {
  state.revision = (state.revision || 0) + 1;
  state.updatedAt = new Date().toISOString();
  scheduleSave();
  broadcast();
}

/* ------------------------------------------------------------- helpers */
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

function upsertTeam(patch = {}) {
  const name = clean(patch.teamName, 40);
  if (!name) return null;
  let team = state.teams.find((t) => t.teamName.toLowerCase() === name.toLowerCase());
  if (!team) {
    team = { teamName: name, school: '', members: '', status: 'Online', lastSeen: null, submissionData: null, submittedAt: null };
    state.teams.push(team);
  }
  if (patch.school != null) team.school = clean(patch.school, 60);
  if (patch.members != null) team.members = clean(patch.members, 160);
  if (patch.status) team.status = clean(patch.status, 20);
  team.lastSeen = new Date().toISOString();
  return team;
}

function mergeLeaderboard(entries) {
  if (!Array.isArray(entries)) return;
  for (const e of entries) {
    const name = clean(e.teamName || e.team, 40);
    if (!name) continue;
    const entry = {
      teamName: name,
      missionSuccess: !!e.missionSuccess,
      milestonesCompleted: Number(e.milestonesCompleted) || 0,
      fuelRemaining: Number(e.fuelRemaining) || 0,
      flightTime: Number(e.flightTime) || 0,
      landingSpeed: Number(e.landingSpeed) || 0,
      totalScore: Number(e.totalScore) || 0,
      failureReason: clean(e.failureReason, 160)
    };
    const i = state.leaderboard.findIndex((x) => x.teamName.toLowerCase() === name.toLowerCase());
    if (i >= 0) state.leaderboard[i] = entry;
    else state.leaderboard.push(entry);
  }
  state.leaderboard.sort((a, b) => b.totalScore - a.totalScore);
}

/* ------------------------------------------------------------- server */
const app = express();
app.use(express.json({ limit: '12mb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
// Built React console (npm run build -> react-dist, served at /app)
app.use('/app', express.static(path.join(__dirname, 'react-dist')));
app.use(express.static(__dirname, { extensions: ['html'] }));

app.get('/api/state', (req, res) => res.json({ ok: true, state }));
app.get('/api/health', (req, res) => res.json({ ok: true, revision: state.revision, updatedAt: state.updatedAt }));

app.post('/api/mission', (req, res) => {
  const mission = req.body?.mission;
  if (!mission || typeof mission !== 'object') return res.status(400).json({ ok: false, error: 'mission object required' });
  state.activeMission = { ...mission, publishedAt: new Date().toISOString() };
  touch();
  res.json({ ok: true, state });
});

app.post('/api/checkin', (req, res) => {
  const team = upsertTeam({ ...req.body, status: req.body?.status || 'Online' });
  if (!team) return res.status(400).json({ ok: false, error: 'teamName required' });
  touch();
  res.json({ ok: true, team, state });
});

app.post('/api/team-status', (req, res) => {
  const team = upsertTeam({ teamName: req.body?.teamName, status: req.body?.status || 'Online' });
  if (!team) return res.status(400).json({ ok: false, error: 'teamName required' });
  touch();
  res.json({ ok: true, team, state });
});

app.post('/api/submit', (req, res) => {
  const name = clean(req.body?.teamName, 40);
  const submission = req.body?.submission;
  if (!name || !submission || typeof submission !== 'object') {
    return res.status(400).json({ ok: false, error: 'teamName and submission required' });
  }
  const team = upsertTeam({ teamName: name, status: 'Submitted' });
  team.submissionData = submission;
  team.submittedAt = new Date().toISOString();
  touch();
  res.json({ ok: true, team: { ...team, submissionData: undefined }, state });
});

app.post('/api/leaderboard', (req, res) => {
  mergeLeaderboard(req.body?.entries || req.body?.leaderboard);
  touch();
  res.json({ ok: true, state });
});

app.post('/api/broadcast', (req, res) => {
  state.liveBroadcast = req.body?.liveBroadcast || null;
  touch();
  res.json({ ok: true, state });
});

app.post('/api/reset', (req, res) => {
  const scope = req.body?.scope || 'all';
  const name = clean(req.body?.teamName, 40).toLowerCase();
  if (scope === 'team' && name) {
    state.teams = state.teams.filter((t) => t.teamName.toLowerCase() !== name);
    state.leaderboard = state.leaderboard.filter((t) => t.teamName.toLowerCase() !== name);
  } else if (scope === 'leaderboard') {
    state.leaderboard = [];
  } else {
    const rev = state.revision;
    state = emptyState();
    state.revision = rev;
  }
  touch();
  res.json({ ok: true, state });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast() {
  const message = JSON.stringify({ type: 'STATE_SYNC', state });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'STATE_SYNC', state }));
  ws.on('message', (buf) => {
    try {
      const msg = JSON.parse(buf.toString());
      if (msg.type === 'PING') ws.send(JSON.stringify({ type: 'PONG', t: Date.now() }));
    } catch { /* ignore malformed frames */ }
  });
});

/* ------------------------------------------------------------- startup */
function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) out.push({ name, address: net.address });
    }
  }
  return out;
}

await loadState();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('');
    console.error(`  Port ${PORT} is already in use.`);
    console.error('  Stop the other server, or start this one on another port:');
    console.error('    PowerShell:  $env:PORT=3001; npm start');
    console.error('    Command prompt:  set PORT=3001 && npm start');
    console.error('');
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ORBITAL FORGE - LAN competition server');
  console.log(`  Local:   http://localhost:${PORT}/`);
  console.log(`  React console: http://localhost:${PORT}/app/`);
  for (const { name, address } of lanAddresses()) {
    console.log(`  Wi-Fi:   http://${address}:${PORT}/   (${name})`);
  }
  console.log('  Share the Wi-Fi address with the teams on the same network.');
  console.log('  Press Ctrl+C to stop.');
  console.log('');
});
