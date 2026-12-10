import { useState } from 'react';
import { useLanSync } from '../hooks/useLanSync.js';

/** Wi-Fi status chip + the shared Live Standings & Teams panel. */
export default function LanBadge() {
  const { state, status } = useLanSync();
  const [open, setOpen] = useState(false);
  const online = status === 'online';

  return (
    <>
      <button
        type="button"
        className={`lan-badge react-lan ${online ? 'online' : 'offline'}`}
        onClick={() => setOpen((o) => !o)}
        title={online ? 'LAN synced - click for live standings' : 'Offline mode - run "npm start" for LAN sync'}
      >
        <span className="lan-dot" />
        <span className="lan-text">{online ? 'LAN Synced' : 'Offline Mode'}</span>
      </button>

      {open && (
        <div
          className="lan-panel-backdrop"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="lan-panel" role="dialog" aria-modal="true" aria-label="Live standings and teams">
            <header className="lan-panel-head">
              <div>
                <b>Live Standings &amp; Teams</b>
                <span>
                  {online
                    ? `LAN synced · ${state.activeMission?.name || 'no mission'} · rev ${state.revision}`
                    : 'Offline · local data (start server.js for LAN sync)'}
                </span>
              </div>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </header>
            <div className="lan-panel-body">
              <section>
                <h4>Teams <span>{state.teams.length}</span></h4>
                <div className="lan-team-list">
                  {state.teams.length ? state.teams.map((t) => (
                    <div className="lan-team" key={t.teamName}>
                      <span className={`lan-team-dot ${String(t.status || '').toLowerCase()}`} />
                      <div className="lan-team-info">
                        <b>{t.teamName}</b>
                        <small>{t.school || 'No school'}</small>
                      </div>
                      <span className="lan-team-status">{t.status || 'Online'}</span>
                    </div>
                  )) : <div className="empty-note">No teams checked in yet.</div>}
                </div>
              </section>
              <section>
                <h4>Leaderboard</h4>
                <div className="lan-lb">
                  {state.leaderboard.length ? state.leaderboard.map((e, i) => (
                    <div className="lan-lb-row" key={e.teamName}>
                      <span className="lan-lb-rank">{String(i + 1).padStart(2, '0')}</span>
                      <div className="lan-lb-info">
                        <b>{e.teamName}</b>
                        <small>
                          {e.missionSuccess ? 'Success' : (e.failureReason || 'Failed')} · {e.fuelRemaining}% fuel · {e.flightTime}s
                        </small>
                      </div>
                      <span className="lan-lb-score">{e.totalScore}</span>
                    </div>
                  )) : <div className="empty-note">No scores yet.</div>}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
