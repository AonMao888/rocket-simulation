import { Link } from 'react-router-dom';

const RESOURCES = [
  { to: '/rules', title: 'Competition Rules', text: 'Categories, submission format and scoring.' },
  { to: '/train', title: 'Practice Sandbox', text: 'Free training lab with a guided tour.' },
  { to: '/tutorial', title: 'Flight School', text: 'The full field manual in English and Myanmar.' },
  { to: '/display', title: 'Display Screen', text: 'Projector-ready live standings.' },
  { to: '/checkin', title: 'Submission Check-In', text: 'Validate team files and print receipts.' },
  { to: '/certificates', title: 'Certificates', text: 'Participation and award certificates.' },
  { to: '/debrief', title: 'Team Debrief', text: 'Per-team score breakdown and notes.' }
];

export default function Home() {
  return (
    <div className="landing">
      <section className="hero react-hero">
        <div>
          <div className="eyebrow">Competition portal · React console</div>
          <h1>Design it.<br />Code it.<br /><span className="accent">Fly it.</span></h1>
          <p className="lead">
            Build a launch vehicle in the 3D assembly bay, write its flight computer with
            drag-and-drop blocks, then fly the mission against real orbital mechanics.
            Engineers compete. Judges command the mission rooms.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/studio">
              Student Engineering Studio <span aria-hidden="true">→</span>
            </Link>
            <Link className="btn btn-ghost" to="/judge">Judge Console</Link>
          </div>
          <div className="hero-stats">
            <div className="hero-stat"><b>4</b><span>Propellant chemistries</span></div>
            <div className="hero-stat"><b>10</b><span>3D parts</span></div>
            <div className="hero-stat"><b>100×</b><span>Time warp</span></div>
            <div className="hero-stat"><b>4</b><span>Mission types</span></div>
          </div>
        </div>
        <div className="react-orbit" aria-hidden="true">
          <span className="react-orbit-planet" />
          <span className="react-orbit-ring r1" />
          <span className="react-orbit-ring r2" />
          <span className="react-orbit-ring r3" />
          <span className="react-orbit-ship">🚀</span>
        </div>
      </section>

      <section className="role-grid" aria-label="Choose your role">
        <article className="role-card">
          <div className="role-head">
            <div>
              <div className="kicker">Role 01 · Engineering</div>
              <h2>Student Studio</h2>
            </div>
            <div className="role-icon">🚀</div>
          </div>
          <p>Assemble a stack in the VAB, tune the engine, and write a flight program that survives launch, transfer and touchdown.</p>
          <ul className="role-list">
            <li>3D vehicle assembly with live mass, cost, TWR &amp; Δv</li>
            <li>Blockly flight computer with aerospace sensors</li>
            <li>Time-warped flight sim with telemetry HUD</li>
            <li>One-click <code className="role-code">[Team]_submission.json</code></li>
          </ul>
          <Link className="btn btn-primary" to="/studio">Enter Engineering Studio</Link>
          <div className="role-footnote">Auto-loads the default Earth → Moon room</div>
        </article>

        <article className="role-card judge">
          <div className="role-head">
            <div>
              <div className="kicker">Role 02 · Mission control</div>
              <h2>Judge Console</h2>
            </div>
            <div className="role-icon">⚖️</div>
          </div>
          <p>Author planetary mission rooms, import the whole field's submissions, and run automated scoring with a live leaderboard.</p>
          <ul className="role-list">
            <li>Moon, Mars, Saturn or fully custom physics rooms</li>
            <li>Budget, mass and mission-goal constraints</li>
            <li>Multi-file import + automated flight evaluation</li>
            <li>Ranked by completion, fuel, time and touchdown</li>
          </ul>
          <Link className="btn btn-ghost" to="/judge">Open Judge Console</Link>
          <div className="role-footnote">Mission rooms export as <span className="mono">mission_room.json</span></div>
        </article>
      </section>

      <section className="resource-strip" aria-label="Competition resources">
        {RESOURCES.map((r) => (
          <Link className="resource-card" key={r.to} to={r.to}>
            <b>{r.title}</b>
            <span>{r.text}</span>
          </Link>
        ))}
      </section>
    </div>
  );
}
