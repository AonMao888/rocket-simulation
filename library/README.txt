Orbital Forge - local JavaScript libraries
==========================================

This folder makes the simulator 100% offline. No CDN or internet connection is
needed when these files are present.

Required files (already included in this project):

  library/
  |-- three/
  |   |-- three.module.js          Three.js r161 (core)
  |   |-- OrbitControls.js         Three.js addon: controls/OrbitControls.js
  |   |-- GLTFLoader.js            Three.js addon: loaders/GLTFLoader.js
  |   `-- BufferGeometryUtils.js   Three.js addon: utils/BufferGeometryUtils.js
  |-- blockly/
  |   |-- blockly.min.js           Blockly 10.4.3
  |   `-- media/sprites.png       Blockly UI sprite sheet
  `-- lucide/
      `-- lucide.min.js           Lucide icons (UMD build)

Notes
-----
* GLTFLoader.js imports BufferGeometryUtils through the specifier
  "three/addons/utils/BufferGeometryUtils.js"; the import map in
  student.html / judge.html / train.html resolves it to the local file.
* Blockly's UI sprites live in library/blockly/media/sprites.png. Sounds are
  disabled in this app, so no audio files are needed.
* Optional: install the Rajdhani / Share Tech Mono fonts locally for the
  original typography. The UI falls back to Segoe UI / monospace otherwise.
* To refresh a library, replace the file with the same version used by the
  project (Three.js 0.161.0, Blockly 10.4.3) and keep the file names above.
