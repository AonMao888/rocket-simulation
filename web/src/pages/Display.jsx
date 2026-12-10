import { useEffect, useState } from 'react';

const KEY = 'of.draft.judge';

const readDraft = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
};

const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const sortTeams = (teams) => [...teams].sort((a, b) => {
  const ar = a.result;
  const br = b.result;
  if (!ar && !br) return (a.team || '').localeCompare(b.team || '');
  if (!ar) return 1;
  if (!br) return -1;
  if (ar.completed !== br.completed) return ar.completed ? -1 : 1;
  if (br.score !== ar.score) return br.score - ar.score;
  if (br.fuelPct !== ar.fuelPct) return br.fuelPct - ar.fuelPct;
  if (ar.flightTime !== br.flightTime) return ar.flightTime - br.flightTime;
  return (ar.touchdownSpeed || 0) - (br.touchdownSpeed || 0);
});

/** Projector view of the judge standings, read from the shared judge draft. */
export default function Display() {
  const [draft, setDraft] = useState(readDraft);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setDraft(readDraft());
    const timer = setInterval(() => { refresh(); setClock(new Date()); }, 2000);
    window.addEventListener('storage', refresh);
    return () => { clearInterval(timer); window.removeEventListener('storage', refresh); };
  }, []);

  const teams = sortTeams(draft?.teams || []);
  const evaluated = teams.filter((t) => t.result).length;
  let rank = 0;

  return (
    <div className="display-main react-display">
      <div className="display-head">
        <div>
          <div className="eyebrow">Live standings · Inter-school competition</div>
          <h1>{draft?.mission?.name || 'No mission loaded'}</h1>
          <p>{draft?.mission ? `${draft.mission.destination || 'custom'} · ${draft.mission.missionType || 'orbit'} · ${teams.length} team(s)` : 'Open the Judge Console and import submissions.'}</p>
        </div>
        <div className="display-clock">
          <b>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>
          <span>Local time</span>
        </div>
      </div>

      <div className="display-board">
        <table className="display-table">
          <thead>
            <tr><th>#</th><th>Team / School</th><th>Score</th><th>Fuel</th><th>Time</th><th>Status</th></tr>
          </thead>
          <tbody>
            {teams.length ? teams.map((t) => {
              const r = t.result;
              const has = !!r;
              if (has) rank += 1;
              const status = t.running ? 'RUNNING' : r ? (r.completed ? 'SUCCESS' : (r.failureLabel || 'FAILED')) : 'PENDING';
              const cls = r ? (r.completed ? 'ok' : 'bad') : 'pending';
              return (
                <tr key={t.id || t.team} className={r?.completed ? 'is-success' : ''}>
                  <td className={`d-rank ${has && rank <= 3 ? `top${rank}` : ''}`}>{has ? String(rank).padStart(2, '0') : '—'}</td>
                  <td className="d-team"><b>{t.team || 'Team'}</b><small>{t.school || ''}</small></td>
                  <td className="d-score">{has ? r.score : '—'}<small>/1000</small></td>
                  <td className="d-num">{has ? `${(r.fuelPct ?? 0).toFixed(1)}%` : '—'}</td>
                  <td className="d-num">{has ? fmtClock(r.flightTime) : '—'}</td>
                  <td className={`d-status ${cls}`}>{status}</td>
                </tr>
              );
            }) : <tr><td colSpan="6" className="display-empty">No teams evaluated yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <footer className="display-foot">
        <span>Updated {new Date().toLocaleTimeString()} · {evaluated}/{teams.length} evaluated</span>
        <span>Auto-refreshes every 2 s · reads the judge draft on this machine</span>
      </footer>
    </div>
  );
}
