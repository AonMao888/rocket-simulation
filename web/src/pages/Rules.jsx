import { Link } from 'react-router-dom';

function Section({ n, id, title, children }) {
  return (
    <section className="tut-section" id={id}>
      <div className="tut-sec-head"><span className="tut-let">{n}</span><h2>{title}</h2></div>
      {children}
    </section>
  );
}

export default function Rules() {
  return (
    <div className="doc-page">
      <div className="tut-hero">
        <div className="tut-kicker">Orbital Forge · Inter-school competition</div>
        <h1>Competition <span>Handbook</span></h1>
        <p className="tut-lead">Everything a school team needs to know before launch day: eligibility, mission categories, submission format, scoring and fair play.</p>
        <div className="tut-hero-actions">
          <Link className="btn btn-primary btn-sm" to="/tutorial">Flight School</Link>
          <Link className="btn btn-ghost btn-sm" to="/train">Practice Sandbox</Link>
        </div>
      </div>

      <Section n="1" id="overview" title="Overview">
        <p className="tut-sec-sub">Orbital Forge is a team engineering competition. Each school enters one or more teams that design a launch vehicle, program its autonomous flight computer, and fly a mission defined by the organisers.</p>
        <div className="tut-callout"><div>All software runs locally and offline. Nothing is installed on the competition machines except this folder.</div></div>
      </Section>

      <Section n="2" id="teams" title="Eligibility & teams">
        <div className="tut-grid">
          <div className="tut-card"><h4>Team size</h4><p>2–4 students per team, all from the same school. Each team registers a unique team name and a school name.</p></div>
          <div className="tut-card"><h4>School identity</h4><p>The school name is printed in the submission and on the leaderboard, so results can be grouped per school.</p></div>
          <div className="tut-card"><h4>Supervision</h4><p>Teams compete under a teacher or mentor who is responsible for the equipment and fair play.</p></div>
        </div>
      </Section>

      <Section n="3" id="categories" title="Mission categories">
        <div className="tut-table-wrap">
          <table className="tut-table">
            <thead><tr><th>Category</th><th>Objective</th><th>Key skills</th></tr></thead>
            <tbody>
              <tr><td><b>Orbit Insertion</b></td><td>Reach the target orbit altitude around the assigned body.</td><td>Δv budget, TWR, staging</td></tr>
              <tr><td><b>Satellite Deployment</b></td><td>Reach orbit and deploy the satellite inside the target window.</td><td>Precision timing, sensors</td></tr>
              <tr><td><b>Planetary Landing</b></td><td>Land softly (&lt; 5 m/s) on the target body.</td><td>Descent guidance, legs</td></tr>
              <tr><td><b>Round-Trip Return</b></td><td>Travel to the target, land or orbit, burn back and splash down on Earth.</td><td>Full mission planning, recovery</td></tr>
            </tbody>
          </table>
        </div>
        <p className="tut-hint">The judge assigns one mission room per round. Rooms define gravity, pressure, distance and milestone thresholds.</p>
      </Section>

      <Section n="4" id="equipment" title="Equipment & software">
        <div className="tut-grid">
          <div className="tut-card"><h4>Machines</h4><p>Any laptop with a modern browser (Chrome, Edge, Firefox, Safari) and a mouse. Tablets work with touch.</p></div>
          <div className="tut-card"><h4>Offline</h4><p>The simulator is fully offline: no internet is needed during the event.</p></div>
          <div className="tut-card"><h4>Submission files</h4><p>Only JSON files are exchanged. Bring a USB drive or shared folder for the check-in desk.</p></div>
        </div>
      </Section>

      <Section n="5" id="submission" title="Submission rules">
        <p className="tut-sec-sub">Export from the Studio as <span className="mono">[TeamName]_submission.json</span>. The file must contain:</p>
        <ul className="tut-list">
          <li>The official team name and school name (no placeholders).</li>
          <li>The complete rocket parts stack and engine configuration.</li>
          <li>The Blockly flight program.</li>
          <li>The mission room the team worked against.</li>
        </ul>
        <div className="tut-callout warn"><div>Submissions are checked at the check-in desk. Files with a missing team name, invalid parts or a different mission room are returned for fixing before the deadline.</div></div>
      </Section>

      <Section n="6" id="scoring" title="Scoring">
        <div className="tut-table-wrap">
          <table className="tut-table">
            <thead><tr><th>Component</th><th>Max</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td><b>Mission objectives</b></td><td className="num">500</td><td>Full mission success.</td></tr>
              <tr><td><b>Milestone accuracy</b></td><td className="num">200</td><td>Staging altitude, satellite zone, return corridor.</td></tr>
              <tr><td><b>Remaining fuel</b></td><td className="num">100</td><td>Efficiency of the design and program.</td></tr>
              <tr><td><b>Safe landing / return</b></td><td className="num">200</td><td>Touchdown speed and survival.</td></tr>
            </tbody>
          </table>
        </div>
        <p className="tut-hint">Penalties apply for exceeding the budget or burning up on Earth re-entry. Ties break on completion, fuel, flight time and touchdown speed.</p>
      </Section>

      <Section n="7" id="fairplay" title="Fair play & integrity">
        <div className="tut-grid">
          <div className="tut-card"><h4>Own work</h4><p>Rockets and programs must be built by the team during the event or in supervised preparation sessions.</p></div>
          <div className="tut-card"><h4>No copying</h4><p>Sharing submission files between teams leads to disqualification of both teams.</p></div>
          <div className="tut-card"><h4>Deadlines</h4><p>Late submissions are not evaluated unless the judges grant an extension.</p></div>
        </div>
      </Section>

      <Section n="8" id="support" title="Support">
        <p className="tut-sec-sub">Questions before the event: contact your regional organiser. During the event: raise your hand at the mission control desk.</p>
        <div className="tut-hero-actions">
          <Link className="btn btn-ghost btn-sm" to="/tutorial">Read the Flight School</Link>
          <Link className="btn btn-ghost btn-sm" to="/train">Practice first</Link>
        </div>
      </Section>
    </div>
  );
}
