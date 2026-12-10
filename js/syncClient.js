/* =========================================================================
   syncClient.js - LAN real-time sync client (WebSocket + REST polling)
   Imported by the Studio, Practice Lab and Judge Console. Degrades silently
   to localStorage + JSON file exchange when server.js is not running.
   ========================================================================= */

const API_STATE = '/api/state';
const MIRROR_KEY = 'of.sync.mirror';
const POLL_MS = 5000;

const emptyState = () => ({
  activeMission: null, teams: [], leaderboard: [], liveBroadcast: null,
  revision: 0, updatedAt: null
});

let syncState = emptyState();
let status = 'offline'; // 'online' | 'offline'
let socket = null;
let reconnectTimer = null;
let pollTimer = null;
let reconnectDelay = 1000;
let panelOpen = false;
const listeners = new Set();

/* ------------------------------------------------------------- helpers */
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function readMirror() {
  try {
    const raw = localStorage.getItem(MIRROR_KEY);
    return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
  } catch { return emptyState(); }
}

function writeMirror(s) {
  try { localStorage.setItem(MIRROR_KEY, JSON.stringify(s)); } catch { /* storage may be full */ }
}

function localUpsertTeam(s, patch = {}) {
  const name = String(patch.teamName || '').trim().slice(0, 40);
  if (!name) return null;
  let team = s.teams.find((t) => t.teamName.toLowerCase() === name.toLowerCase());
  if (!team) {
    team = { teamName: name, school: '', members: '', status: 'Online', lastSeen: null, submissionData: null, submittedAt: null };
    s.teams.push(team);
  }
  if (patch.school != null) team.school = String(patch.school).slice(0, 60);
  if (patch.members != null) team.members = String(patch.members).slice(0, 160);
  if (patch.status) team.status = String(patch.status).slice(0, 20);
  team.lastSeen = new Date().toISOString();
  return team;
}

function localMergeLeaderboard(s, entries) {
  if (!Array.isArray(entries)) return;
  for (const e of entries) {
    const name = String(e.teamName || e.team || '').trim();
    if (!name) continue;
    const entry = {
      teamName: name,
      missionSuccess: !!e.missionSuccess,
      milestonesCompleted: Number(e.milestonesCompleted) || 0,
      fuelRemaining: Number(e.fuelRemaining) || 0,
      flightTime: Number(e.flightTime) || 0,
      landingSpeed: Number(e.landingSpeed) || 0,
      totalScore: Number(e.totalScore) || 0,
      failureReason: String(e.failureReason || '')
    };
    const i = s.leaderboard.findIndex((x) => x.teamName.toLowerCase() === name.toLowerCase());
    if (i >= 0) s.leaderboard[i] = entry; else s.leaderboard.push(entry);
  }
  s.leaderboard.sort((a, b) => b.totalScore - a.totalScore);
}

/* --------------------------------------------------------- state apply */
function applyState(next) {
  if (!next) return;
  syncState = { ...emptyState(), ...next };
  writeMirror(syncState);
  updateBadge();
  for (const fn of listeners) {
    try { fn(syncState); } catch (err) { console.warn('sync listener failed', err); }
  }
  if (panelOpen) renderPanel();
}

function setStatus(next) {
  status = next;
  updateBadge();
  const sub = document.getElementById('lanPanelSub');
  if (sub) sub.textContent = status === 'online' ? 'LAN synced · live from server.js' : 'Offline · local data (start server.js for LAN sync)';
}

/* ------------------------------------------------------------- network */
async function fetchState(timeout = 1500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(API_STATE, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.state || null;
  } finally {
    clearTimeout(timer);
  }
}

function connectSocket() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  try {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${proto}://${location.host}`);
  } catch { scheduleReconnect(); return; }

  socket.addEventListener('open', () => {
    reconnectDelay = 1000;
    setStatus('online');
  });
  socket.addEventListener('message', (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'STATE_SYNC') applyState(msg.state);
    } catch { /* ignore malformed frames */ }
  });
  socket.addEventListener('close', () => {
    socket = null;
    scheduleReconnect();
  });
  socket.addEventListener('error', () => { try { socket?.close(); } catch { /* ignore */ } });
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(async () => {
    try {
      const state = await fetchState(1200);
      if (state) { applyState(state); setStatus('online'); connectSocket(); }
      else { setStatus('offline'); scheduleReconnect(); }
    } catch { setStatus('offline'); scheduleReconnect(); }
    reconnectDelay = Math.min(reconnectDelay * 1.8, 15000);
  }, reconnectDelay);
}

async function poll() {
  try {
    const state = await fetchState();
    if (state) { applyState(state); setStatus('online'); if (!socket) connectSocket(); }
  } catch { /* offline - keep local mirror */ }
}

async function probe() {
  try {
    const state = await fetchState();
    if (!state) throw new Error('no state');
    applyState(state);
    setStatus('online');
    connectSocket();
    pollTimer = setInterval(poll, POLL_MS);
  } catch {
    // No sync server: stay offline quietly. The badge retries on demand.
    applyState(readMirror());
    setStatus('offline');
  }
}

/* ------------------------------------------------------------- API use */
async function postApi(path, body) {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.state) applyState(data.state);
    setStatus('online');
    return data;
  } catch {
    // Offline fallback: mutate the local mirror exactly like the server would.
    const s = JSON.parse(JSON.stringify(syncState));
    const now = new Date().toISOString();
    if (path === '/api/mission' && body?.mission) s.activeMission = { ...body.mission, publishedAt: now };
    else if (path === '/api/checkin') localUpsertTeam(s, { ...body, status: body?.status || 'Online' });
    else if (path === '/api/team-status') localUpsertTeam(s, body);
    else if (path === '/api/submit') {
      const t = localUpsertTeam(s, { teamName: body?.teamName, status: 'Submitted' });
      if (t) { t.submissionData = body?.submission || null; t.submittedAt = now; }
    } else if (path === '/api/leaderboard') localMergeLeaderboard(s, body?.entries);
    else if (path === '/api/broadcast') s.liveBroadcast = body?.liveBroadcast || null;
    else if (path === '/api/reset') {
      if (body?.scope === 'team' && body?.teamName) {
        const n = String(body.teamName).toLowerCase();
        s.teams = s.teams.filter((t) => t.teamName.toLowerCase() !== n);
        s.leaderboard = s.leaderboard.filter((t) => t.teamName.toLowerCase() !== n);
      } else if (body?.scope === 'leaderboard') {
        s.leaderboard = [];
      } else {
        Object.assign(s, emptyState());
      }
    }
    s.revision = (s.revision || 0) + 1;
    s.updatedAt = now;
    applyState(s);
    return { ok: true, offline: true, state: s };
  }
}

export const publishMission = (mission) => postApi('/api/mission', { mission });
export const checkInTeam = (team) => postApi('/api/checkin', team);
export const setTeamStatus = (teamName, status) => postApi('/api/team-status', { teamName, status });
export const submitRocket = (teamName, submission) => postApi('/api/submit', { teamName, submission });
export const publishLeaderboard = (entries) => postApi('/api/leaderboard', { entries });
export const publishBroadcast = (liveBroadcast) => postApi('/api/broadcast', { liveBroadcast });
export const resetCompetition = (scope = 'all', teamName) => postApi('/api/reset', { scope, teamName });

/* ------------------------------------------------------------- public */
export function onSyncState(fn) {
  listeners.add(fn);
  try { fn(syncState); } catch { /* ignore */ }
  return () => listeners.delete(fn);
}

export const getSyncState = () => syncState;
export const getSyncStatus = () => status;

/* ------------------------------------------------------------- badge UI */
function updateBadge() {
  const btn = document.getElementById('lanBadge');
  if (!btn) return;
  const online = status === 'online';
  btn.classList.toggle('online', online);
  btn.classList.toggle('offline', !online);
  const text = btn.querySelector('.lan-text');
  if (text) text.textContent = online ? 'LAN Synced' : 'Offline Mode';
  btn.title = online
    ? `LAN synced · ${syncState.teams.length} team(s) · rev ${syncState.revision} - click for live standings`
    : 'Offline mode - local storage only. Run "npm start" for LAN sync.';
}

function injectBadge() {
  if (document.getElementById('lanBadge')) return;
  const bar = document.querySelector('.topbar');
  if (!bar) return;
  const btn = document.createElement('button');
  btn.id = 'lanBadge';
  btn.type = 'button';
  btn.className = 'lan-badge offline';
  btn.innerHTML = '<span class="lan-dot"></span><span class="lan-text">Offline Mode</span>';
  btn.addEventListener('click', () => {
    if (status === 'offline') probe(); // manual retry when the server comes up later
    togglePanel();
  });
  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) bar.insertBefore(btn, themeBtn);
  else bar.appendChild(btn);
}

/* --------------------------------------------------- standings panel UI */
function togglePanel(force) {
  const panel = document.getElementById('lanPanel');
  if (!panel) return;
  panelOpen = force != null ? force : !panelOpen;
  panel.classList.toggle('is-hidden', !panelOpen);
  if (panelOpen) renderPanel();
}

function renderPanel() {
  const teamList = document.getElementById('lanTeamList');
  const lb = document.getElementById('lanLeaderboard');
  if (!teamList || !lb) return;
  document.getElementById('lanTeamCount').textContent = String(syncState.teams.length);

  teamList.innerHTML = syncState.teams.length
    ? syncState.teams.map((t) => `
      <div class="lan-team">
        <span class="lan-team-dot ${String(t.status || '').toLowerCase()}"></span>
        <div class="lan-team-info"><b>${escapeHtml(t.teamName)}</b><small>${escapeHtml(t.school || 'No school')}${t.members ? ' · ' + escapeHtml(t.members) : ''}</small></div>
        <span class="lan-team-status">${escapeHtml(t.status || 'Online')}</span>
      </div>`).join('')
    : '<div class="empty-note">No teams checked in yet.</div>';

  lb.innerHTML = syncState.leaderboard.length
    ? syncState.leaderboard.map((e, i) => `
      <div class="lan-lb-row">
        <span class="lan-lb-rank">${String(i + 1).padStart(2, '0')}</span>
        <div class="lan-lb-info"><b>${escapeHtml(e.teamName)}</b><small>${e.missionSuccess ? 'Success' : escapeHtml(e.failureReason || 'Failed')} · ${e.fuelRemaining}% fuel · ${e.flightTime}s</small></div>
        <span class="lan-lb-score">${e.totalScore}</span>
      </div>`).join('')
    : '<div class="empty-note">No scores yet.</div>';

  const mission = syncState.activeMission;
  const sub = document.getElementById('lanPanelSub');
  if (sub) {
    sub.textContent = status === 'online'
      ? `LAN synced · ${mission ? mission.name : 'no mission'} · rev ${syncState.revision}`
      : 'Offline · local data (start server.js for LAN sync)';
  }
  if (window.lucide) window.lucide.createIcons();
}

function injectPanel() {
  if (document.getElementById('lanPanel')) return;
  const wrap = document.createElement('div');
  wrap.id = 'lanPanel';
  wrap.className = 'lan-panel-backdrop is-hidden';
  wrap.innerHTML = `
    <div class="lan-panel" role="dialog" aria-modal="true" aria-label="Live standings and teams">
      <header class="lan-panel-head">
        <div>
          <b>Live Standings &amp; Teams</b>
          <span id="lanPanelSub">Offline · local data</span>
        </div>
        <button class="icon-btn" id="lanPanelClose" aria-label="Close"><i data-lucide="x"></i></button>
      </header>
      <div class="lan-panel-body">
        <section>
          <h4>Teams <span id="lanTeamCount">0</span></h4>
          <div class="lan-team-list" id="lanTeamList"></div>
        </section>
        <section>
          <h4>Leaderboard</h4>
          <div class="lan-lb" id="lanLeaderboard"></div>
        </section>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) togglePanel(false); });
  wrap.querySelector('#lanPanelClose').addEventListener('click', () => togglePanel(false));
}

/* ------------------------------------------------------------- boot */
function boot() {
  injectBadge();
  injectPanel();
  updateBadge();
  probe();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
