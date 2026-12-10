# Orbital Forge — Rocket Engineering & Block-Coding Competition

A no-build, multi-page 3D rocket competition simulator for classrooms and clubs.
Students design a launch vehicle in a 3D Vehicle Assembly Building, program its
flight computer with drag-and-drop Blockly blocks, then fly the mission in a
live 3D simulation. Judges author planetary "mission rooms", import the whole
field's submissions, run automated evaluations, and rank teams on a live
leaderboard.

Built with vanilla **HTML5 + CSS3 + ES modules**, **Three.js** (import map),
**Blockly 10** (zelos), and **Lucide** icons. All styling is hand-written
Vanilla CSS in `css/styles.css` (no CSS framework). There is no
package manager, bundler, or build step.

---

## Quick start

Serve the folder over HTTP (ES modules and `fetch` will not work from
`file://`):

```bash
# Windows: double-click start.bat (uses Node or Python automatically)
# or manually:
node serve.mjs          # bundled zero-dependency server, port 8080

# Python 3
python -m http.server 8000

# or Node
npx serve .
```

Then open <http://localhost:8000/>.

- **`index.html`** — portal / role selection
- **`tutorial.html`** — Flight School: workflow, VAB, Blockly, HUD, cameras and judge guide
- **`student.html`** — Engineering Studio (VAB → flight computer → launch)
- **`judge.html`** — Mission Control (room builder → submissions → arena)

Every page links to the Flight School. Inside the Studio, the small **?** buttons
next to the VAB, live stats, flight computer and launch HUD jump straight to the
matching tutorial chapter (`tutorial.html#vab-guide`, `#vab-stats`,
`#blockly-guide`, `#launch-guide`).

The Flight School top bar has an **English ⇄ မြန်မာ** switch. The choice is saved
in `localStorage`; translations live in `js/tutorialI18n.js` (extend the dictionary
to cover more sections) and use the bundled
`fonts/GreatHorKham Yangon.ttf`.

An internet connection is required for the CDN libraries (Three.js,
Blockly, Lucide). The simulator degrades gracefully if optional `.glb` models
are absent; all meshes are procedural by default.

---

## Student workflow

1. **Vehicle Assembly** — add, reorder, and remove parts (nose cone, command
   pod, cryo tank, interstage/decoupler, engine, landing legs). Drag parts from
   the catalog onto the stack (or the 3D bay), and drag stack rows up/down to
   reorder; click-to-add and the arrow buttons remain for touch/keyboard. The
   3D stack, staging numbers, Δv, TWR and center of mass update on every drop.
   Configure propellant chemistry (hydrolox, kerolox, methalox, solid), nozzle
   type (bell, delta, aerospike), engine scale, and chamber pressure.
2. **Flight Computer** — snap aerospace blocks together: set throttle, set
   pitch, activate next stage, deploy/stow legs, timed waits, sensor waits,
   logging, plus standard logic and math blocks.
3. **Launch & Mission** — run the flight in 3D with stage separation, an
   exponential atmosphere, inverse-square gravity, transfer/descent phases, and
   touchdown checks. Use time warp (1×/5×/20×/100×) and camera modes
   (follow/planet/pad). OrbitControls stay live during flight: left-drag orbits
   360°, scroll/pinch zooms, right-drag pans. In Follow mode the controls target
   tracks the rocket while preserving your custom angle, pan and zoom.

Live engineering stats update as the stack changes: wet/dry mass, cost, thrust,
sea-level and vacuum Isp, burn time, liftoff TWR, ideal Δv, and warnings for
budget, mass, missing engines/pods, and low Δv.

**Export** downloads `<Team>_submission.json`. **Mission** imports a
`mission_room.json` from the judge so students work against the official room.

### Starter program

The default flight computer performs an unguided ascent to the default 100 km
orbit:

```
throttle 100 → pitch 0
wait altitude > 40 000 m → pitch 35
wait altitude > 80 000 m → pitch 60
wait altitude > 95 000 m → throttle 55
wait 3 s → throttle 0
```

For landing or round-trip rooms, extend the program with a descent burn and
`landing legs deploy` before touchdown.

---

## Judge workflow

1. **Mission room builder** — set the room name/author, destination preset
   (Moon, Mars, Saturn, Custom), gravity, surface pressure, distance, body
   radius, target orbit altitude, transfer Δv, goal (orbit / landing /
   round-trip), and competition constraints (budget, max wet mass, max safe
   touchdown speed). **Export mission_room.json** for the class.
2. **Team submissions** — drag in one or many `<Team>_submission.json` files.
   Submissions designed for a different room are flagged.
3. **Evaluation arena** — load a team's design in 3D, run a live warpable
   flight, or **Evaluate all** headlessly. Scores populate the leaderboard and
   are retained until the room changes.

### Scoring (max 1000)

| Component                     | Weight |
| ----------------------------- | ------ |
| Mission objectives completed  | 500    |
| Milestone accuracy            | 200    |
| Remaining fuel                | 100    |
| Safe landing / return         | 200    |

Penalties subtract from the total: up to 200 for exceeding the budget and 150
for burning up on Earth re-entry. Ties break on completion, then remaining
fuel, then shorter flight time, then lower touchdown speed.

### Advanced mission features

- **Team decal** — the team name is painted vertically on the tank and pod hull
  with an offscreen canvas texture; it repaints live as you type.
- **Mission types** — orbit insertion, satellite deployment, planetary landing
  and round-trip return to Earth.
- **Milestones** — required stage-separation altitude, satellite deployment
  zone and Earth return corridor are enforced and scored.
- **New parts** — Satellite Payload, Payload Fairing, Heat Shield, Parachute.
- **New blocks** — deploy satellite, deploy heat shield/parachute, set heading
  towards the target planet or Earth, plus distance-to-Earth, distance-to-target,
  orbital-altitude and in-target-orbit sensors.
- **Return to Earth** — after a safe landing the return burn is flown, then the
  capsule re-enters Earth's atmosphere; the heat shield and parachute decide
  whether it survives.
- **Dual-planet view** — Earth and the target planet are rendered together with
  a trajectory line; the judge arena has full OrbitControls with Follow / Earth /
  Target / System camera presets.
- **Checklist HUD** — live mission milestones in both the student HUD and the
  judge evaluation arena.
- **Failure physics** — pad tip-over below TWR 1, Max-Q structural breakup,
  engine overheat, staging ignition inside a fairing, re-entry burn-up, hard
  landing and deep-space stranding, each with a named cause.
- **3D explosions** — layered fireball, shockwave, tumbling debris, smoke,
  ground scorch, camera shake and a synthesized Web Audio boom (muteable).

---

## React console (migration in progress)

The UI is being migrated to **React 19 + Vite** using the strangler pattern:

- The React app lives in `web/` (`src/pages`, `src/components`, `src/hooks`) and
  builds into `react-dist/`, which `server.js` serves at **`/app`**.
- Fully converted to React: the portal, the competition handbook, the display
  screen and the shared shell (LAN badge + standings panel, theme toggle).
- The heavy Three.js/Blockly pages (Studio, Judge, Practice, Flight School,
  Check-in, Certificates, Debrief) are embedded through the `/studio`, `/judge`,
  `/train`, `/tutorial`, `/checkin`, `/certificates` and `/debrief` routes until
  their engines are refactored into React components.

```bash
npm run dev     # Vite dev server on :5173 (proxies /api to :3000)
npm run build   # production build into react-dist/
npm start       # LAN server -> http://localhost:3000/app
```

---

## LAN competition server (multi-device)

For an event with several laptops on one Wi-Fi network, run the bundled server:

```bash
npm install      # once
npm start        # or: node server.js
```

It serves the simulator and synchronizes state at `http://<your-wifi-ip>:3000/`
(the Wi-Fi address is printed on startup). Judge consoles, student laptops and
projector screens all see the same mission room, team check-ins, Wi-Fi
submissions and leaderboard. State is persisted to
`data/competition_state.json`, so a server restart never loses the competition.

- REST API: `GET /api/state`, `POST /api/mission`, `/api/checkin`,
  `/api/team-status`, `/api/submit`, `/api/leaderboard`, `/api/broadcast`,
  `/api/reset`; live updates are pushed over WebSocket (`STATE_SYNC`).
- Every page shows a **LAN Synced** badge when connected (click it for the shared
  Live Standings & Teams panel).
- Without the server every page still works offline with `localStorage` and
  JSON import/export - the badge then reads **Offline Mode**.

---

## Physics model

`js/physics.js` is a pure ES module (no DOM) and can be imported from Node for
testing.

- **Ideal Δv** per stage via Tsiolkovsky: `Δv = Isp · g₀ · ln(m₀ / m₁)`.
- **Ambient-pressure Isp/thrust interpolation** between sea-level and vacuum
  values, driven by an exponential atmosphere.
- **Drag**: `½ ρ v² C_d A` with `ρ ≈ 0.01209 · P(kPa)`.
- **Gravity**: inverse-square from the active body's surface gravity and radius.
- **Phase machine**: `prelaunch → ascent → (transfer) → descent → complete`.
- **Orbit goal** succeeds on reaching the target altitude.
- **Landing/round-trip** deduct the transfer burn, start terminal descent at
  12 000 m, and validate touchdown speed against the room limit (landing legs
  raise the limit to the room maximum; otherwise 2.5 m/s).
- **Round-trip** additionally reserves and burns a return leg before declaring
  success.

The default stack (engine, two tanks, interstage, pod, nose) produces about
**7.13 km/s** of ideal Δv, **TWR 3.34**, and an **~88.7 s** burn, comfortably
reaching the default 100 km orbit with roughly 13% propellant remaining.

---

## Project layout

```
/
├── index.html            Portal / role selection
├── rules.html            Competition handbook (categories, rules, scoring)
├── tutorial.html         Flight School: interactive field manual & help
├── student.html          VAB, Blockly, 3D launch studio
├── train.html            Practice Sandbox with guided spotlight tour
├── judge.html            Mission room, imports, arena, leaderboard
├── display.html          Projector / spectator live standings
├── checkin.html          Submission check-in desk (validation receipts)
├── certificates.html     Printable participation & award certificates
├── debrief.html          Per-team post-flight report
├── serve.mjs             Zero-dependency static server
├── start.bat             One-click launcher (Node or Python)
├── css/
│   └── styles.css        Theme, layout, HUD, responsive rules (all custom CSS)
├── assets/
│   └── flag.svg          Flag emblem decal (fallback chain in modelLoader.js)
├── fonts/
│   └── GreatHorKham Yangon.ttf   Myanmar font for the language switch
├── js/
│   ├── physics.js        Rocket math + FlightSim + scoring
│   ├── modelLoader.js    Procedural 3D meshes + optional GLB overrides
│   ├── blocklySetup.js   Custom blocks, toolbox, compiler, async runner
│   ├── sfx.js            Procedural Web Audio sound effects
│   ├── countdown.js      Reusable 10→0 launch countdown HUD
│   ├── studentApp.js     Student orchestration + flight loop
│   ├── judgeApp.js       Judge orchestration + evaluation
│   ├── checkinApp.js     Submission validation for the check-in desk
│   ├── trainTour.js      Guided spotlight tour for the practice lab
│   └── tutorialI18n.js   English ⇄ Myanmar dictionary for the tutorial
├── library/              Offline Three.js, Blockly and Lucide (see README.txt)
└── models/
    ├── manifest.json     Optional GLB override list (empty by default)
    └── README.md         Optional GLB asset naming/conventions
```

All module imports are relative (`./physics.js`, `./modelLoader.js`, …), so the
project can be served from any subdirectory.

---

## JSON formats

### `mission_room.json`

```json
{
  "schema": "orbital-forge/mission/v1",
  "id": "mission-artemis-cargo",
  "name": "Artemis Cargo Insertion",
  "author": "Mission Control",
  "destination": "moon",
  "gravity": 1.62,
  "pressure": 0,
  "distanceKm": 384400,
  "targetRadiusKm": 1737,
  "orbitAltitudeKm": 100,
  "transferDeltaV": 1200,
  "launchGravity": 9.81,
  "launchPressure": 101.325,
  "constraints": {
    "maxBudget": 2500000,
    "maxMass": 60,
    "goal": "orbit",
    "maxTouchdownSpeed": 5
  },
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

`destination` is one of `moon`, `mars`, `saturn`, `custom`. `goal` is one of
`orbit`, `landing`, `roundtrip`. Missing/invalid values are clamped to sane
defaults on import.

### `<Team>_submission.json`

```json
{
  "schema": "orbital-forge/submission/v1",
  "team": "Team Vulcan",
  "missionId": "mission-artemis-cargo",
  "missionName": "Artemis Cargo Insertion",
  "mission": { "...": "copy of the room the student worked against" },
  "rocket": {
    "parts": [
      { "id": "p-engine-…", "type": "engine" },
      { "id": "p-tank-…",   "type": "tank"   }
    ],
    "engine": { "fuel": "hydrolox", "nozzle": "bell", "scale": 1, "pressure": 7 },
    "height": 22.5,
    "stages": 2
  },
  "program": { "blocks": { "languageVersion": 0, "blocks": [] } },
  "programXml": "<xml …>",
  "stats": { "wetMassT": 22.5, "deltaV": 7134, "twr": 3.34, "": "…" },
  "exportedAt": "2026-01-01T00:00:00.000Z"
}
```

Part order is **bottom → top**. `program` is Blockly's serialized workspace;
`programXml` is included for older/other tools. The judge accepts a submission
whose `program` is either the serialization object or an XML string.

---

## Flight computer blocks

**Flight**

- `set throttle to %` (0–100)
- `set pitch angle to °` (0 = vertical, 90 = horizontal)
- `activate next stage`
- `landing legs deploy/stow`
- `wait N seconds`
- `wait until <sensor> <op> <value>`
- `log message`

**Sensors** — altitude (m), vertical speed (m/s), fuel (%), distance to target
(km), local gravity (m/s²), pressure (kPa), mission phase (0 pad, 1 ascent,
2 transfer, 3 descent, 4 complete).

Logic and math categories include `if/else`, comparisons, boolean operations,
numbers, and arithmetic. The compiler turns the workspace into an async program
driven by the same simulation clock as the physics, so time warp speeds both
together.

---

## Responsive behavior

- **≥1024 px** — multi-column VAB and judge layouts.
- **<1024 px** — parts/stats become drawers; judge columns stack.
- **≤720 px** — leaderboard hides time/cost, telemetry compacts, labels collapse.
- **≤420 px** — leaderboard hides status/touchdown; stats stack.

---

## Troubleshooting

- **Blank page / module errors** — make sure you are serving over HTTP, not
  opening `file://`.
- **Blockly/Three fail to load** — verify CDN access; the import map pins
  Three.js `0.161.0` and Blockly `10.4.3`.
- **No custom models** — add each `.glb` base name to `models/manifest.json`;
  files not listed there are not requested. Procedural meshes are always
  available, so this is cosmetic.
- **Mission always fails on fuel** — check Δv vs. the mission requirement in
  the live stats, then add tanks/stages or reduce dry mass.
