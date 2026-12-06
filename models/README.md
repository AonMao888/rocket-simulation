# Optional GLB model overrides

Every vehicle part and celestial body is generated procedurally with Three.js,
so the simulator runs with **no assets at all**. Drop a matching `.glb` file in
this folder and it will silently replace the procedural mesh at load time.

`manifest.json` is the authoritative list of available assets. Add each file's
base name (without `.glb`) to its `models` array, for example:

```json
{ "models": ["earth", "engine", "nose_cone"] }
```

Only files listed there are requested, so a normal run produces no 404 console
noise. If `manifest.json` is removed, the loader falls back to scanning a
directory listing (works with `python -m http.server` and similar dev servers).
If no assets are found, the procedural meshes are used and no errors are
raised.

## Part filenames

| File                | Replaces          | Target height |
| ------------------- | ----------------- | ------------- |
| `nose_cone.glb`     | Nose cone         | 3.2 m         |
| `command_pod.glb`   | Command pod       | 2.2 m         |
| `fuel_tank.glb`     | Cryo tank         | 5.4 m         |
| `decoupler.glb`     | Interstage        | 0.7 m         |
| `engine.glb`        | Rocket engine     | 2.6 m         |
| `landing_legs.glb`  | Landing legs      | 1.0 m         |

## Body filenames

| File          | Replaces        |
| ------------- | --------------- |
| `earth.glb`   | Earth           |
| `moon.glb`    | Moon            |
| `mars.glb`    | Mars            |
| `saturn.glb`  | Saturn          |
| `planet.glb`  | Custom planet   |

## Conventions

- Y is up. The loader re-centres the model on X/Z and parks its base at Y = 0.
- Parts are uniformly scaled so the model's bounding-box height matches the
  target height in the table above. Saturn is scaled to the body radius.
- Keep meshes under ~50k triangles; they are cloned for every placement.
- Textures must be embedded in the `.glb` (single-file glTF binary).
- `earth.glb` etc. are scaled to twice the scene radius, so author them at any
  convenient size.
