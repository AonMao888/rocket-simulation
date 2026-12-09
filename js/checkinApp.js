/* =========================================================================
   checkinApp.js - validates team submissions at the check-in desk
   ========================================================================= */
import { PART_DEFS, normalizeMission } from './physics.js';

const $ = (sel, root = document) => root.querySelector(sel);
const STORAGE_KEY = 'of.checkin';
const TEAM_PLACEHOLDERS = ['', 'team', 'team alpha', 'unnamed team', 'student team', 'team vulcan'];

let room = null;
let receipts = [];

/* ------------------------------------------------------------------ utils */
function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function stored() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}

function save(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* storage may be full */ }
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ----------------------------------------------------------- validation */
function validate(raw, fileName, text) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object') errors.push('invalid JSON object');

  const team = String(raw?.team || '').trim();
  if (!team) errors.push('missing team name');
  else if (TEAM_PLACEHOLDERS.includes(team.toLowerCase())) errors.push(`placeholder team name "${team}"`);

  const school = String(raw?.school || '').trim();
  if (!school) warnings.push('no school name');

  const rawParts = raw?.rocket?.parts || raw?.parts;
  if (!Array.isArray(rawParts) || !rawParts.length) {
    errors.push('missing rocket parts');
  } else {
    const unknown = rawParts.filter((p) => !p || !PART_DEFS[p.type]);
    if (unknown.length) errors.push(`${unknown.length} unknown part type(s)`);
  }

  if (!raw?.program && !raw?.programXml) warnings.push('no Blockly program (the judge will use the starter program)');

  if (raw?.mission) {
    const src = raw.mission;
    if (room) {
      if (raw.missionId && room.id && raw.missionId !== room.id) warnings.push(`mission id "${raw.missionId}" ≠ room "${room.id}"`);
      if (src.destination && src.destination !== room.destination) warnings.push(`destination "${src.destination}" ≠ room "${room.destination}"`);
      if (src.missionType && room.missionType && src.missionType !== room.missionType) warnings.push(`mission type "${src.missionType}" ≠ room "${room.missionType}"`);
      const so = Number(src.orbitAltitudeKm);
      const ro = Number(room.orbitAltitudeKm);
      if (Number.isFinite(so) && Number.isFinite(ro) && so !== ro) warnings.push(`orbit ${so} km ≠ room ${ro} km`);
    }
  } else if (room) {
    warnings.push('submission carries no mission copy');
  }

  const status = errors.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS';
  return {
    team: team || '(unnamed)',
    school,
    fileName,
    status,
    errors,
    warnings,
    hash: fnv1a(text),
    at: new Date().toISOString()
  };
}

/* --------------------------------------------------------------- render */
function renderReceipts() {
  const list = $('#receiptList');
  if (!receipts.length) {
    list.innerHTML = '<div class="empty-note">No files checked in yet.</div>';
    return;
  }
  list.innerHTML = receipts.map((r) => `
    <article class="receipt ${r.status.toLowerCase()}">
      <header class="receipt-head">
        <b>${escapeHtml(r.team)}</b>
        <span class="receipt-status">${r.status}</span>
      </header>
      <div class="receipt-meta">
        ${r.school ? escapeHtml(r.school) + ' · ' : ''}${escapeHtml(r.fileName)} · ${new Date(r.at).toLocaleString()} · <span class="mono">#${r.hash}</span>
      </div>
      ${(r.errors.length || r.warnings.length) ? `<ul class="receipt-issues">
        ${r.errors.map((e) => `<li class="err">✖ ${escapeHtml(e)}</li>`).join('')}
        ${r.warnings.map((w) => `<li class="warn">⚠ ${escapeHtml(w)}</li>`).join('')}
      </ul>` : '<div class="receipt-ok">✔ Ready for the judges.</div>'}
    </article>`).join('');
}

function renderCheckinList() {
  const list = stored();
  $('#checkinCount').textContent = `${list.filter((r) => r.status !== 'FAIL').length} teams checked in`;
  const body = $('#checkinBody');
  if (!list.length) {
    body.innerHTML = '<tr><td colspan="6">No teams checked in.</td></tr>';
    return;
  }
  body.innerHTML = list.map((r) => `
    <tr>
      <td><b>${escapeHtml(r.team)}</b></td>
      <td>${escapeHtml(r.school || '—')}</td>
      <td class="mono">${escapeHtml(r.fileName)}</td>
      <td class="checkin-status ${r.status.toLowerCase()}">${r.status}</td>
      <td class="mono">#${r.hash}</td>
      <td>${new Date(r.at).toLocaleTimeString()}</td>
    </tr>`).join('');
}

/* ---------------------------------------------------------------- files */
async function handleSubmissionFiles(fileList) {
  const files = [...fileList];
  for (const file of files) {
    if (!/\.json$/i.test(file.name)) {
      receipts.unshift({ team: file.name, school: '', fileName: file.name, status: 'FAIL', errors: ['not a JSON file'], warnings: [], hash: '—', at: new Date().toISOString() });
      continue;
    }
    const text = await file.text();
    let raw = null;
    let receipt;
    try {
      raw = JSON.parse(text);
      receipt = validate(raw, file.name, text);
    } catch (err) {
      receipt = { team: file.name, school: '', fileName: file.name, status: 'FAIL', errors: [`JSON parse error: ${err.message}`], warnings: [], hash: fnv1a(text), at: new Date().toISOString() };
    }
    receipts.unshift(receipt);
    if (receipt.status !== 'FAIL') {
      const list = stored().filter((r) => r.team !== receipt.team);
      list.push(receipt);
      save(list);
    }
  }
  renderReceipts();
  renderCheckinList();
  if (window.lucide) window.lucide.createIcons();
}

async function handleRoomFile(file) {
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (!raw || typeof raw !== 'object' || (!raw.constraints && !raw.destination)) throw new Error('not a mission room file');
    room = normalizeMission(raw);
    $('#roomInfo').textContent = `${room.name} · ${room.destination} · orbit ${room.orbitAltitudeKm} km · ${room.missionType}`;
    $('#roomInfo').classList.add('ok');
  } catch (err) {
    room = null;
    $('#roomInfo').textContent = `Mission room rejected: ${err.message}`;
    $('#roomInfo').classList.add('bad');
  }
}

/* ----------------------------------------------------------------- boot */
function init() {
  $('#roomBtn').addEventListener('click', () => $('#roomFile').click());
  $('#roomFile').addEventListener('change', async (e) => {
    await handleRoomFile(e.target.files?.[0]);
    e.target.value = '';
  });

  const input = $('#checkinInput');
  const dz = $('#checkinDropzone');
  dz.addEventListener('click', () => input.click());
  dz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
  });
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', (e) => handleSubmissionFiles(e.dataTransfer?.files || []));
  input.addEventListener('change', async (e) => {
    await handleSubmissionFiles(e.target.files || []);
    e.target.value = '';
  });

  $('#clearCheckinBtn').addEventListener('click', () => {
    if (!window.confirm('Clear the checked-in team list?')) return;
    save([]);
    receipts = [];
    renderReceipts();
    renderCheckinList();
  });
  $('#printBtn').addEventListener('click', () => window.print());

  renderReceipts();
  renderCheckinList();
}

init();
