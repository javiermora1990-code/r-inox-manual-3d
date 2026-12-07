import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { CHAPTERS, TOTAL_DURATION, FRAME_CENTER_Y } from './config.js';
import { createMaterials, createStudioEnvironment, applyDistanceContrast, productContrast } from './materials.js';
import { createContactShadow } from './contactShadow.js';
import { createTubularFrame } from './geometry/frame.js';
import { createFlexibleMeshNet } from './geometry/meshNet.js';
import { createCableTies } from './geometry/cableTies.js';
import { createSpiralPerimeterCable } from './geometry/spiralCable.js';
import { createDimensionCallouts } from './geometry/dimensions.js';
import { createCableCutter } from './geometry/cutter.js';
import { createMasterTimeline } from './timeline.js';

// Self-hosted fonts (no Google Fonts dependency: works offline, e.g. at trade fairs)
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';

// The 3D dimension labels are drawn on canvas once: make sure their font is ready first
await Promise.all([
  document.fonts.load('600 40px "JetBrains Mono"'),
  document.fonts.load('500 16px "Inter"')
]).catch(() => {});

// --- 1. DOM References ---
const stageEl = document.getElementById('stage');
const canvasEl = document.getElementById('webgl');

const ui = {
  fadeOverlay: document.getElementById('fade-overlay'),
  topBadge: document.getElementById('top-badge'),
  stepHud: document.getElementById('step-hud'),
  hudKicker: document.getElementById('hud-kicker'),
  hudTitle: document.getElementById('hud-title'),
  hudSubtitle: document.getElementById('hud-subtitle'),
  endCard: document.getElementById('end-card'),
  scrubber: document.getElementById('timeline-scrubber'),
  timecode: document.getElementById('timecode'),
  btnPlay: document.getElementById('btn-play'),
  btnRestart: document.getElementById('btn-restart'),
  btnFreeCam: document.getElementById('btn-free-cam'),
  btnHideUi: document.getElementById('btn-hide-ui'),
  chapterTicks: document.getElementById('chapter-ticks'),
  chapterBtns: Array.from(document.querySelectorAll('.chap-btn'))
};

// Populate chapter tick marks on scrubber
CHAPTERS.forEach((chap) => {
  if (chap.start > 0) {
    const tick = document.createElement('div');
    tick.className = 'chapter-tick';
    tick.style.left = `${(chap.start / TOTAL_DURATION) * 100}%`;
    ui.chapterTicks.appendChild(tick);
  }
});

// --- 2. Renderer (WebGL2, ACESFilmicToneMapping, PCFSoftShadowMap) ---
const renderer = new THREE.WebGLRenderer({
  canvas: canvasEl,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// --- 3. Studio Scene, HDRI Environment & 3-Point Cinematographic Lighting ---
const scene = new THREE.Scene();

// High-key white studio: soft depth fog in the backdrop's pearl grey, so floor and background melt together
scene.fog = new THREE.FogExp2('#cfd3d8', 0.085);

// Seamless studio softbox environment (eliminates hard horizon reflection line on horizontal tubes)
scene.environment = createStudioEnvironment(renderer);

// Key light (cool crisp studio softbox from front-upper-left)
const keyLight = new THREE.DirectionalLight('#ffffff', 3.3);
keyLight.position.set(-2.2, 3.2, 2.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 9.0;
keyLight.shadow.camera.left = -1.6;
keyLight.shadow.camera.right = 1.6;
keyLight.shadow.camera.top = 1.8;
keyLight.shadow.camera.bottom = -0.6;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.radius = 4;
scene.add(keyLight);

// Strong Rim / Backlight to edge-outline the Ø 2 mm stainless steel wires dramatically
const rimLight = new THREE.DirectionalLight('#f4f8ff', 1.6);
rimLight.position.set(1.6, 2.4, -2.6);
scene.add(rimLight);

// Secondary warm-neutral rim from lower-left-back for braided wire specular sparkle
const rimLow = new THREE.DirectionalLight('#eef2f6', 0.7);
rimLow.position.set(-1.8, 0.4, -1.8);
scene.add(rimLow);

// Soft studio fill light from front-right
const fillLight = new THREE.DirectionalLight('#f2f5f8', 0.6);
fillLight.position.set(2.4, 1.1, 2.2);
scene.add(fillLight);

// Subtle hemisphere ambient lift
const hemiLight = new THREE.HemisphereLight('#ffffff', '#c9ced4', 0.35);
scene.add(hemiLight);

// --- 4. Camera & OrbitControls ---
const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.02, 25);
const controls = new OrbitControls(camera, canvasEl);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 0.22;
controls.maxDistance = 4.8;
controls.target.set(0, FRAME_CENTER_Y, 0);
controls.enabled = false;

// --- 5. Materials & Studio Floor ---
const materials = createMaterials();

// Large floor plane: its edge is never seen because the material fades radially to transparent
const floorGeo = new THREE.PlaneGeometry(14, 14, 1, 1);
const floorMesh = new THREE.Mesh(floorGeo, materials.studioFloor);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.position.y = 0;
// The floor no longer takes the hard key-light shadow (it read as a separate offset plate):
// the frame is grounded by the soft contact shadow below instead. The key light still self-shadows the product.
floorMesh.receiveShadow = false;
floorMesh.renderOrder = -1;
scene.add(floorMesh);

// Subtle radial spotlight glow on studio floor beneath frame
// (soft pool of light that grounds the frame and fades into the backdrop)
const floorGlowLight = new THREE.SpotLight('#ffffff', 5.0, 7.0, Math.PI / 4.2, 1.0, 1.6);
floorGlowLight.position.set(0, 3.2, 0.4);
floorGlowLight.target.position.set(0, 0, 0);
scene.add(floorGlowLight, floorGlowLight.target);

// --- 6. Build All R-INOX Assembly Geometry ---
const assemblyRoot = new THREE.Group();
scene.add(assemblyRoot);

const frame = createTubularFrame(materials);
const meshNet = createFlexibleMeshNet(materials);
const cableTies = createCableTies(materials, meshNet);
const spiralCable = createSpiralPerimeterCable(materials, meshNet);
const dimensions = createDimensionCallouts(materials);
const cutter = createCableCutter(materials);

assemblyRoot.add(
  frame,
  meshNet.group,
  cableTies.group,
  spiralCable.group,
  dimensions.group,
  cutter.group
);

// Wide-shot contrast for the steel (frame a little less than the mesh: its satin highlights must stay bright)
assemblyRoot.traverse((obj) => {
  if (!obj.isMesh || obj.material.metalness < 0.8) return;
  let skip = false; // cutter and callouts keep their own look
  obj.traverseAncestors((a) => (skip ||= a === cutter.group || a === dimensions.group));
  if (skip) return;
  const isFrame = obj.material === materials.frameSteel || obj.material.bumpMap === materials.frameSteel.bumpMap;
  applyDistanceContrast(obj.material, isFrame ? 0.8 : 1.0);
});

// Soft contact shadow under the elevated frame (re-rendered in animate(): the mesh and ties move)
const contactShadow = createContactShadow(renderer);
scene.add(contactShadow.group);
const contactShadowHidden = [floorMesh, dimensions.group];

// --- 7. Master 58s GSAP Timeline ---
const director = createMasterTimeline({
  camera,
  controls,
  meshNet,
  cableTies,
  spiralCable,
  dimensions,
  cutter,
  ui
});

const tl = director.timeline;
// Hold at 0 s until the loading screen is gone (avoids stutter while shaders compile)
tl.pause(0);

// Expose handle on window for easy debugging / inspection
window.__RINOX__ = { tl, director, scene, camera };
window.__RINOX_LOOK__ = { renderer, productContrast, contactShadow, keyLight };

// --- 8. Playback Controls & Cinema Mode (H) ---
function syncPlayButton() {
  const paused = tl.paused();
  ui.btnPlay.classList.toggle('is-paused', paused);
  ui.btnPlay.setAttribute('aria-label', paused ? 'Reproducir' : 'Pausar');
}

// Seek + play, refreshing scene/HUD immediately (GSAP's play(from) suppresses onUpdate on the seek itself)
function playFrom(t) {
  if (director.isFreeCamera()) {
    director.setFreeCamera(false);
    ui.btnFreeCam.classList.remove('active');
  }
  tl.play(t);
  director.applySceneState(t);
  syncPlayButton();
}

function togglePlay() {
  if (director.isFreeCamera()) {
    director.setFreeCamera(false);
    ui.btnFreeCam.classList.remove('active');
  }
  if (tl.time() >= TOTAL_DURATION - 0.05) {
    playFrom(0);
    return;
  } else {
    tl.paused(!tl.paused());
  }
  syncPlayButton();
}

ui.btnPlay.addEventListener('click', togglePlay);

ui.btnRestart.addEventListener('click', () => playFrom(0));

ui.btnFreeCam.addEventListener('click', () => {
  const next = !director.isFreeCamera();
  director.setFreeCamera(next);
  ui.btnFreeCam.classList.toggle('active', next);
  syncPlayButton();
});

// "Ocultar" / H: hides the controls until the user clicks or taps the stage (mouse movement alone does not
// bring them back, so it stays clean for presenting or screen recording)
function toggleCinemaMode() {
  document.body.classList.toggle('cinema-mode');
}

ui.btnHideUi.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleCinemaMode();
});

stageEl.addEventListener('pointerdown', (e) => {
  if (document.body.classList.contains('cinema-mode') && !controlsBarEl.contains(e.target)) {
    document.body.classList.remove('cinema-mode');
  }
});

// Auto-hiding controls: while playing, the bar fades out after a few seconds without activity and comes
// back on any mouse movement, touch or key press. Never hides while paused or while the pointer is on the bar.
const controlsBarEl = document.getElementById('controls-bar');
const CONTROLS_IDLE_MS = 2500;
let controlsIdleTimer = 0;
let pointerOnControls = false;

function scheduleControlsIdle() {
  clearTimeout(controlsIdleTimer);
  controlsIdleTimer = setTimeout(() => {
    const keyboardFocusInBar =
      controlsBarEl.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (tl.paused() || pointerOnControls || keyboardFocusInBar) {
      scheduleControlsIdle();
    } else {
      document.body.classList.add('controls-idle');
    }
  }, CONTROLS_IDLE_MS);
}

function wakeControls() {
  document.body.classList.remove('controls-idle');
  scheduleControlsIdle();
}

['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) =>
  window.addEventListener(type, wakeControls, { passive: true })
);
controlsBarEl.addEventListener('pointerenter', () => (pointerOnControls = true));
controlsBarEl.addEventListener('pointerleave', () => (pointerOnControls = false));
scheduleControlsIdle();

// Timeline scrubbing
let wasPlayingBeforeScrub = false;
ui.scrubber.addEventListener('pointerdown', () => {
  wasPlayingBeforeScrub = !tl.paused();
  tl.pause();
  syncPlayButton();
});
ui.scrubber.addEventListener('input', () => {
  const t = parseFloat(ui.scrubber.value);
  tl.time(t, false);
  director.applySceneState(t);
});
ui.scrubber.addEventListener('pointerup', () => {
  ui.scrubber.blur();
  if (wasPlayingBeforeScrub && !director.isFreeCamera()) {
    tl.play();
    syncPlayButton();
  }
});

// Direct chapter buttons
ui.chapterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const chap = CHAPTERS.find((c) => c.id === btn.dataset.chapter);
    if (!chap) return;
    // Jump cleanly just past cut point for Step 1
    playFrom(chap.id === 'step1' ? 5.05 : chap.start);
  });
});

// Keyboard shortcuts: H (Cinema mode), Space (Play/Pause), R (Restart), 0-7 (Chapters)
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) {
    return;
  }
  const key = e.key.toLowerCase();

  if (key === 'h') {
    if (e.shiftKey) {
      document.body.classList.toggle('ultra-clean');
    } else {
      document.body.classList.remove('ultra-clean');
      toggleCinemaMode();
    }
  } else if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  } else if (key === 'r') {
    playFrom(0);
  } else if (key >= '1' && key <= '6') {
    const idx = parseInt(key, 10);
    const chap = CHAPTERS[idx];
    if (chap) {
      playFrom(chap.id === 'step1' ? 5.05 : chap.start);
    }
  } else if (key === '0') {
    playFrom(0);
  }
});

// Allow mouse drag on canvas to automatically pause & switch to Free 3D inspection if user holds Shift
canvasEl.addEventListener('dblclick', () => {
  const next = !director.isFreeCamera();
  director.setFreeCamera(next);
  ui.btnFreeCam.classList.toggle('active', next);
  syncPlayButton();
});

// --- 9. Responsive 16:9 Stage Sizing ---
function resize() {
  const rect = stageEl.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();

// --- 10. Render Loop (60 fps) ---
let shadowTick = 0;
let shadowWasInView = false;
function animate() {
  requestAnimationFrame(animate);
  if (director.isFreeCamera()) {
    controls.update();
  }
  // Contact shadow: every other frame (the mesh moves slowly; a 1-frame lag is invisible) and only when
  // the floor under the frame is in view (the frame's world matrices are current from the last render)
  // (on a cut from a close-up it updates at once, so a stale shadow is never shown)
  camera.updateMatrixWorld();
  const shadowInView = contactShadow.isVisibleFrom(camera);
  if (shadowInView && (!shadowWasInView || (shadowTick & 1) === 0)) {
    contactShadow.update(scene, contactShadowHidden);
  }
  shadowWasInView = shadowInView;
  shadowTick++;
  renderer.render(scene, camera);
}

// --- 11. Startup: compile shaders behind the loading screen, then start at 0 s ---
syncPlayButton();
try {
  await renderer.compileAsync(scene, camera);
} catch (err) {
  console.warn('Shader pre-compilation skipped:', err);
}
animate();
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    document.body.classList.add('is-ready');
    setTimeout(() => playFrom(0), 500);
  })
);
