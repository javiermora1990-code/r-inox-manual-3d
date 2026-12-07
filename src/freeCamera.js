// On-screen controls for the free 3D camera ("3D Libre"): virtual joystick to orbit, zoom buttons,
// "Vista inicial" (home view), keyboard (arrows orbit, +/− zoom, 0 home) and a short gesture guide.
// Works on top of the existing OrbitControls (mouse drag / wheel / touch gestures keep working).
import * as THREE from 'three';
import { gsap } from 'gsap';

// General view of the whole frame, slightly from the right and above (fits 16:9; narrower
// screens are compensated by the camera zoom set in main.js → resize)
const HOME = {
  position: new THREE.Vector3(0.95, 1.22, 2.7),
  target: new THREE.Vector3(0, 0.72, 0),
  fov: 35
};

// Where the orbit pivot may be panned to (keeps the frame in reach) and the lowest camera height
const TARGET_MIN = new THREE.Vector3(-1.1, 0.25, -0.8);
const TARGET_MAX = new THREE.Vector3(1.1, 1.45, 0.8);
const CAMERA_MIN_Y = 0.06;

const STICK_ORBIT_SPEED = 1.7; // rad/s at full deflection
const KEY_ORBIT_SPEED = 1.1; // rad/s while an arrow key is held
const ZOOM_STEP = 0.8; // distance factor per "+" press
const HINT_MS = 5200;

export function createFreeCameraControls({ camera, controls, canvasEl }) {
  // Orbit limits: never under the floor, never straight overhead (gimbal flip)
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = Math.PI / 2 + 0.1;
  controls.screenSpacePanning = true;

  const joystick = document.getElementById('fc-joystick');
  const knob = joystick.querySelector('.fc-knob');
  const btnZoomIn = document.getElementById('fc-zoom-in');
  const btnZoomOut = document.getElementById('fc-zoom-out');
  const btnHome = document.getElementById('fc-home');
  const hint = document.getElementById('gesture-hint');

  let active = false;
  const stick = { x: 0, y: 0, pointerId: null };
  const smooth = { x: 0, y: 0 };
  const keys = new Set();
  let hintTimer = 0;

  const offset = new THREE.Vector3();
  const spherical = new THREE.Spherical();
  const tmp = new THREE.Vector3();

  // --- Camera moves ---------------------------------------------------------------------------
  function orbitBy(dTheta, dPhi) {
    offset.copy(camera.position).sub(controls.target);
    spherical.setFromVector3(offset);
    spherical.theta += dTheta;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + dPhi, controls.minPolarAngle, controls.maxPolarAngle);
    spherical.makeSafe();
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
  }

  const zoomProxy = { d: 1 };
  let zoomTween = null;
  let zoomGoal = 1;
  function zoomStep(direction) {
    // Repeated presses accumulate from the previous goal, not from the half-way distance
    const from = zoomTween ? zoomGoal : camera.position.distanceTo(controls.target);
    zoomGoal = THREE.MathUtils.clamp(
      from * (direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP),
      controls.minDistance,
      controls.maxDistance
    );
    zoomTween?.kill();
    zoomProxy.d = camera.position.distanceTo(controls.target);
    const done = () => (zoomTween = null);
    zoomTween = gsap.to(zoomProxy, {
      d: zoomGoal,
      duration: 0.32,
      ease: 'power2.out',
      onUpdate: () => {
        // keep the current direction (the user may orbit at the same time)
        offset.copy(camera.position).sub(controls.target).setLength(zoomProxy.d);
        camera.position.copy(controls.target).add(offset);
      },
      onComplete: done,
      onInterrupt: done
    });
  }

  let homeTween = null;
  function goHome() {
    homeTween?.kill();
    zoomTween?.kill();
    const from = { p: camera.position.clone(), t: controls.target.clone(), fov: camera.fov };
    const proxy = { k: 0 };
    homeTween = gsap.to(proxy, {
      k: 1,
      duration: 0.9,
      ease: 'power2.inOut',
      onUpdate: () => {
        camera.position.lerpVectors(from.p, HOME.position, proxy.k);
        controls.target.lerpVectors(from.t, HOME.target, proxy.k);
        camera.fov = THREE.MathUtils.lerp(from.fov, HOME.fov, proxy.k);
        camera.updateProjectionMatrix();
        camera.lookAt(controls.target);
      },
      onComplete: () => (homeTween = null),
      onInterrupt: () => (homeTween = null)
    });
  }

  // Keep the pivot near the frame and the camera above the floor (also after mouse/touch panning)
  function applyLimits() {
    tmp.copy(controls.target).clamp(TARGET_MIN, TARGET_MAX).sub(controls.target);
    if (tmp.lengthSq() > 0) {
      controls.target.add(tmp);
      camera.position.add(tmp);
    }
    if (camera.position.y < CAMERA_MIN_Y) {
      camera.position.y = CAMERA_MIN_Y;
      camera.lookAt(controls.target);
    }
  }

  // --- Virtual joystick -----------------------------------------------------------------------
  function moveStick(e) {
    const rect = joystick.getBoundingClientRect();
    const maxR = rect.width * 0.32;
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx *= maxR / len;
      dy *= maxR / len;
    }
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    stick.x = dx / maxR;
    stick.y = dy / maxR;
  }

  function releaseStick() {
    stick.pointerId = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
    joystick.classList.remove('dragging');
  }

  joystick.addEventListener('pointerdown', (e) => {
    if (!active) return;
    e.preventDefault();
    try {
      joystick.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic / already released pointer */
    }
    stick.pointerId = e.pointerId;
    joystick.classList.add('dragging');
    moveStick(e);
    hideHint();
  });
  joystick.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.pointerId) moveStick(e);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) =>
    joystick.addEventListener(type, (e) => {
      if (e.pointerId === stick.pointerId) releaseStick();
    })
  );

  // --- Zoom / home buttons (press and hold repeats the zoom) ----------------------------------
  function bindRepeat(btn, action) {
    let delay = 0;
    let repeat = 0;
    const stop = () => {
      clearTimeout(delay);
      clearInterval(repeat);
    };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      action();
      hideHint();
      stop();
      delay = setTimeout(() => (repeat = setInterval(action, 170)), 420);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => btn.addEventListener(type, stop));
    // Keyboard activation (Enter / Space on the focused button) arrives as a click with detail 0
    btn.addEventListener('click', (e) => {
      if (e.detail === 0) action();
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindRepeat(btnZoomIn, () => zoomStep(1));
  bindRepeat(btnZoomOut, () => zoomStep(-1));
  btnHome.addEventListener('click', () => {
    goHome();
    hideHint();
  });

  // --- Gesture guide --------------------------------------------------------------------------
  function showHint() {
    clearTimeout(hintTimer);
    hint.classList.add('show');
    hintTimer = setTimeout(hideHint, HINT_MS);
  }
  function hideHint() {
    clearTimeout(hintTimer);
    hint.classList.remove('show');
  }
  // The first real interaction with the scene hides it (after a short grace period)
  let shownAt = 0;
  const dismissOnUse = () => {
    if (active && performance.now() - shownAt > 900) hideHint();
  };
  canvasEl.addEventListener('pointerdown', dismissOnUse);
  canvasEl.addEventListener('wheel', dismissOnUse, { passive: true });

  window.addEventListener('blur', () => keys.clear());

  return {
    enter() {
      active = true;
      releaseStick();
      keys.clear();
      shownAt = performance.now();
      showHint();
    },
    exit() {
      active = false;
      releaseStick();
      keys.clear();
      homeTween?.kill();
      zoomTween?.kill();
      hideHint();
    },
    goHome,

    // Keyboard while in "3D Libre". Returns true when the key was used here.
    onKeyDown(e) {
      if (!active) return false;
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        keys.add(e.key);
        hideHint();
        return true;
      }
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        zoomStep(1);
        return true;
      }
      if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        zoomStep(-1);
        return true;
      }
      if (e.key === '0' || e.key === 'Home') {
        e.preventDefault();
        goHome();
        return true;
      }
      return false;
    },
    onKeyUp(e) {
      keys.delete(e.key);
    },

    // Called every frame while "3D Libre" is on. Returns true if the camera moved (→ render).
    tick(dt) {
      if (!active) return false;
      // Joystick: dead zone + soft response curve for precise small moves, light smoothing
      const shape = (v) => {
        const a = Math.max(0, Math.abs(v) - 0.08) / 0.92;
        return Math.sign(v) * a * Math.sqrt(a);
      };
      const k = 1 - Math.exp(-dt * 14);
      smooth.x += (shape(stick.x) - smooth.x) * k;
      smooth.y += (shape(stick.y) - smooth.y) * k;

      let dTheta = smooth.x * STICK_ORBIT_SPEED * dt;
      let dPhi = smooth.y * STICK_ORBIT_SPEED * 0.7 * dt;
      if (keys.has('ArrowLeft')) dTheta -= KEY_ORBIT_SPEED * dt;
      if (keys.has('ArrowRight')) dTheta += KEY_ORBIT_SPEED * dt;
      if (keys.has('ArrowUp')) dPhi -= KEY_ORBIT_SPEED * 0.7 * dt;
      if (keys.has('ArrowDown')) dPhi += KEY_ORBIT_SPEED * 0.7 * dt;

      const orbiting = Math.abs(dTheta) + Math.abs(dPhi) > 1e-6;
      if (orbiting) orbitBy(dTheta, dPhi);

      const changed = controls.update();
      applyLimits();
      // running tweens move the camera outside OrbitControls
      const tweening = !!(zoomTween?.isActive() || homeTween?.isActive());
      return changed || orbiting || tweening;
    }
  };
}
