import * as THREE from 'three';
import gsap from 'gsap';
import {
  FRAME_CENTER_Y,
  TOP_Y,
  BOTTOM_Y,
  CHAPTERS,
  TOTAL_DURATION
} from './config.js';

/**
 * Builds the exact 58-second scrubbable GSAP master timeline synchronizing:
 * - Camera choreography (including smooth macro tracking along the spiral tip in Paso 4)
 * - Flexible 60° mesh deformation (relaxed hourglass -> tensioned 60° diamonds)
 * - Temporary plastic cable ties (8 corner ties in Paso 2, 20 perimeter ties in Paso 3, removal in Paso 5)
 * - Unidirectional spiral lacing cable + closing ferrule + flush-cut excess tails
 * - 3D architectural dimension callouts & stylized red-handled cable cutter
 * - Minimalist HUD labels & Systema Safety end card
 */
export function createMasterTimeline({
  camera,
  controls,
  meshNet,
  cableTies,
  spiralCable,
  dimensions,
  cutter,
  ui
}) {
  // Animated camera rig (when not in manual Free 3D Orbit mode)
  const camRig = {
    px: -0.44,
    py: TOP_Y - 0.045,
    pz: 0.34,
    tx: -0.34,
    ty: TOP_Y - 0.032,
    tz: 0.0,
    fov: 35,
    spiralTrackBlend: 0 // 0 = use camRig, 1 = macro follow spiral tip
  };

  // Mesh entrance transform (for Paso 1)
  const meshRig = {
    scale: 1.0,
    zOffset: 0.0,
    visible: 1.0
  };

  // Cutter transform (in Paso 6)
  const cutPt = spiralCable.cutPoint;
  const cutterRig = {
    x: cutPt.x + 0.14,
    y: cutPt.y - 0.22,
    z: cutPt.z + 0.12,
    rx: 0.22,
    ry: -0.35,
    rz: 0.32
  };

  // Overlay states
  const overlayRig = {
    fadeOpacity: 0,
    hudOpacity: 1,
    topBadgeOpacity: 1,
    endCardOpacity: 0
  };

  let isFreeCamera = false;
  let lastChapterId = '';

  const tmpVec = new THREE.Vector3();
  const trackPos = new THREE.Vector3();
  const trackTarget = new THREE.Vector3();

  /**
   * Computes smoothed macro camera position & target following the advancing spiral tip
   */
  function computeSpiralTrackPose(progress, outPos, outTarget) {
    // Average 3 nearby curve samples so the camera glides smoothly along the bar without helical wobble
    const s0 = spiralCable.sampleAt(Math.max(0.002, progress - 0.012)).point;
    const s1 = spiralCable.sampleAt(Math.max(0.002, progress)).point;
    const s2 = spiralCable.sampleAt(Math.min(0.998, progress + 0.012)).point;

    outTarget.set(
      (s0.x + s1.x + s2.x) / 3,
      (s0.y + s1.y + s2.y) / 3,
      0.0
    );

    // Slight leading offset + vertical lift so bottom rail stays cleanly above bottom-left HUD
    const leadX = progress < 0.16 ? -0.02 : 0.01;
    const leadY = progress < 0.16 ? -0.028 : 0.01;
    outTarget.x += leadX;
    outTarget.y += leadY;

    // 38 cm crisp macro distance slightly angled from front-right-above
    outPos.set(
      outTarget.x + 0.10,
      outTarget.y + 0.075,
      0.38
    );
  }

  /**
   * Updates all scene geometry, HUD, and camera every frame (100% deterministic for scrubbing)
   */
  function applySceneState(time) {
    // 1. Mesh visibility, entrance offset & flexible deformation
    meshNet.group.visible = meshRig.visible > 0.5;
    meshNet.group.position.set(0, 0, meshRig.zOffset);
    meshNet.group.scale.setScalar(Math.max(0.001, meshRig.scale));
    meshNet.update();

    // 2. Ties, spiral cable, dimensions, cutter
    cableTies.update();
    spiralCable.update();
    dimensions.update();

    cutter.group.position.set(cutterRig.x, cutterRig.y, cutterRig.z);
    cutter.group.rotation.set(cutterRig.rx, cutterRig.ry, cutterRig.rz);
    cutter.update();

    // 3. Camera update (unless user enabled Free 3D Orbit)
    if (!isFreeCamera) {
      let cx = camRig.px;
      let cy = camRig.py;
      let cz = camRig.pz;
      let tx = camRig.tx;
      let ty = camRig.ty;
      let tz = camRig.tz;

      if (camRig.spiralTrackBlend > 0.001) {
        computeSpiralTrackPose(spiralCable.state.progress, trackPos, trackTarget);
        const b = camRig.spiralTrackBlend;
        cx = THREE.MathUtils.lerp(cx, trackPos.x, b);
        cy = THREE.MathUtils.lerp(cy, trackPos.y, b);
        cz = THREE.MathUtils.lerp(cz, trackPos.z, b);
        tx = THREE.MathUtils.lerp(tx, trackTarget.x, b);
        ty = THREE.MathUtils.lerp(ty, trackTarget.y, b);
        tz = THREE.MathUtils.lerp(tz, trackTarget.z, b);
      }

      camera.position.set(cx, cy, cz);
      if (Math.abs(camera.fov - camRig.fov) > 0.01) {
        camera.fov = camRig.fov;
        camera.updateProjectionMatrix();
      }
      tmpVec.set(tx, ty, tz);
      camera.lookAt(tmpVec);
      controls.target.copy(tmpVec);
    }

    // 4. Overlays & HUD sync
    ui.fadeOverlay.style.opacity = overlayRig.fadeOpacity.toFixed(3);
    ui.stepHud.style.opacity = overlayRig.hudOpacity.toFixed(3);
    ui.topBadge.style.opacity = overlayRig.topBadgeOpacity.toFixed(3);
    ui.endCard.style.opacity = overlayRig.endCardOpacity.toFixed(3);

    // Sync active chapter HUD text & buttons
    let currentChap = CHAPTERS[CHAPTERS.length - 1];
    for (let i = 0; i < CHAPTERS.length; i++) {
      if (time >= CHAPTERS[i].start && time < CHAPTERS[i].end) {
        currentChap = CHAPTERS[i];
        break;
      }
    }

    if (currentChap.id !== lastChapterId) {
      lastChapterId = currentChap.id;
      ui.hudKicker.textContent = currentChap.kicker;
      ui.hudTitle.textContent = currentChap.title;
      ui.hudSubtitle.textContent = currentChap.subtitle;

      // Replay the label's entrance animation (CSS .hud-swap) on every step change
      ui.stepHud.classList.remove('hud-swap');
      void ui.stepHud.offsetWidth;
      ui.stepHud.classList.add('hud-swap');

      ui.chapterBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.chapter === currentChap.id);
      });
    }

    // Scrubber & timecode
    ui.scrubber.value = time.toFixed(2);
    ui.timecode.textContent = `${time.toFixed(1).padStart(4, '0')} / ${TOTAL_DURATION.toFixed(1)} s`;
  }

  // =========================================================================
  // BUILD MASTER GSAP TIMELINE (EXACT 58.0 SECONDS)
  // =========================================================================
  const tl = gsap.timeline({
    paused: false,
    repeat: 0,
    onUpdate: () => applySceneState(tl.time())
  });

  // -------------------------------------------------------------------------
  // INTRO (0.0 – 5.0 s): Slow macro glide along finished top rail (cover photo)
  // -------------------------------------------------------------------------
  tl.set(meshNet.state, { spread: 1, pinch: 0, sagZ: 0 }, 0);
  tl.set(meshRig, { scale: 1, zOffset: 0, visible: 1 }, 0);
  tl.set(spiralCable.state, { progress: 1, ferruleScale: 1, tailsVisible: false, tailsFall: 0 }, 0);
  tl.set(dimensions.state, { frameDimProgress: 0 }, 0);
  tl.set(cutter.state, { visible: false, openAmount: 0.55 }, 0);
  tl.set(overlayRig, { fadeOpacity: 0, hudOpacity: 1, topBadgeOpacity: 1, endCardOpacity: 0 }, 0);
  tl.set(cableTies.allTies, { progress: 0, removeProgress: 0 }, 0);
  tl.set(
    camRig,
    {
      px: -0.26,
      py: TOP_Y - 0.055,
      pz: 0.34,
      tx: -0.19,
      ty: TOP_Y - 0.032,
      tz: 0,
      fov: 35,
      spiralTrackBlend: 0
    },
    0
  );

  // Smooth horizontal macro glide across top tube & 60° vertical diamonds.
  // Travel halved (≈0.44 m instead of 0.86 m, same 4.85 s): at macro distance the old glide swept the tube
  // across ~0.8 screen-widths/s at mid-move, which made the 7×7 braid shimmer and smear on the light studio.
  tl.to(
    camRig,
    {
      px: 0.18,
      py: TOP_Y - 0.052,
      pz: 0.36,
      tx: 0.12,
      ty: TOP_Y - 0.036,
      tz: 0,
      duration: 4.85,
      ease: 'sine.inOut'
    },
    0
  );

  // Clean dip-to-dark editorial cut separating finished teaser from Step 1
  tl.to(overlayRig, { fadeOpacity: 1, duration: 0.32, ease: 'power2.in' }, 4.68);
  tl.to(overlayRig, { fadeOpacity: 0, duration: 0.38, ease: 'power2.out' }, 5.02);

  // -------------------------------------------------------------------------
  // PASO 1 (5.0 – 11.0 s): Medición y replanteo (Ancho/Alto + relaxed mesh)
  // -------------------------------------------------------------------------
  // At cut point t = 5.00 s: reset to bare frame + hidden mesh ready to enter
  tl.set(spiralCable.state, { progress: 0, ferruleScale: 0, tailsVisible: false, tailsFall: 0 }, 5.0);
  tl.set(meshNet.state, { spread: 0.54, pinch: 1.0, sagZ: 1.0 }, 5.0);
  tl.set(meshRig, { scale: 0.92, zOffset: -0.24, visible: 0 }, 5.0);
  tl.set(
    camRig,
    {
      px: -0.08,
      py: FRAME_CENTER_Y + 0.04,
      pz: 3.42,
      tx: -0.09,
      ty: FRAME_CENTER_Y - 0.06,
      tz: 0,
      fov: 35,
      spiralTrackBlend: 0
    },
    5.0
  );

  // Subtle frontal push-in during Paso 1 keeping entire frame + ANCHO/ALTO callouts cleanly inside safe area
  tl.to(
    camRig,
    {
      px: -0.05,
      py: FRAME_CENTER_Y + 0.02,
      pz: 3.24,
      tx: -0.06,
      ty: FRAME_CENTER_Y - 0.07,
      duration: 5.8,
      ease: 'sine.inOut'
    },
    5.1
  );

  // Animated 3D dimension lines (1,50 m Ancho & 1,00 m Alto)
  tl.to(dimensions.state, { frameDimProgress: 1, duration: 1.5, ease: 'power2.out' }, 5.4);

  // Flexible mesh glides forward into the frame in its relaxed hourglass state
  tl.set(meshRig, { visible: 1 }, 7.2);
  tl.to(
    meshRig,
    {
      scale: 1.0,
      zOffset: 0.0,
      duration: 2.2,
      ease: 'power3.out'
    },
    7.2
  );

  // Gently fade dimension lines out before Paso 2
  tl.to(dimensions.state, { frameDimProgress: 0, duration: 0.75, ease: 'power2.inOut' }, 10.2);

  // -------------------------------------------------------------------------
  // PASO 2 (11.0 – 18.0 s): Fijación inicial (8 bridas en las 4 esquinas)
  // -------------------------------------------------------------------------
  // Zoom toward top-left corner first so viewer sees exact half-diamond spacing & corner ties
  tl.to(
    camRig,
    {
      px: -0.50,
      py: 1.08,
      pz: 0.90,
      tx: -0.55,
      ty: 1.04,
      tz: 0,
      duration: 2.2,
      ease: 'power2.inOut'
    },
    11.0
  );

  // Pull mesh corners out toward the 4 frame corners (keeping middle pinched like manual Paso 2!)
  tl.to(
    meshNet.state,
    {
      spread: 1.0,
      pinch: 0.92,
      sagZ: 0.85,
      duration: 2.6,
      ease: 'power2.inOut'
    },
    11.5
  );

  // Snap the 8 corner plastic ties sequentially (2 per corner)
  tl.to(
    cableTies.cornerTies,
    {
      progress: 1,
      duration: 0.45,
      stagger: 0.24,
      ease: 'back.out(1.4)'
    },
    12.0
  );

  // Smoothly widen to show all 4 corners secured with the central pinch above HUD safe zone
  tl.to(
    camRig,
    {
      px: -0.16,
      py: 0.80,
      pz: 2.52,
      tx: -0.02,
      ty: FRAME_CENTER_Y - 0.13,
      tz: 0,
      duration: 2.6,
      ease: 'power2.inOut'
    },
    15.0
  );

  // -------------------------------------------------------------------------
  // PASO 3 (18.0 – 25.0 s): Fijación de los 4 lados + apertura homogénea 60°
  // -------------------------------------------------------------------------
  tl.to(
    camRig,
    {
      px: 0.14,
      py: FRAME_CENTER_Y - 0.01,
      pz: 2.68,
      tx: 0.0,
      ty: FRAME_CENTER_Y - 0.14,
      tz: 0,
      duration: 6.6,
      ease: 'sine.inOut'
    },
    18.0
  );

  // Remaining 20 perimeter ties enter sequentially along all 4 sides
  tl.to(
    cableTies.sideTies,
    {
      progress: 1,
      duration: 0.35,
      stagger: 0.18,
      ease: 'back.out(1.3)'
    },
    18.4
  );

  // Simultaneously unfold the flexible pantograph mesh cleanly to exact 60° diamonds!
  tl.to(
    meshNet.state,
    {
      spread: 1.0,
      pinch: 0.0,
      sagZ: 0.0,
      duration: 4.8,
      ease: 'power2.inOut'
    },
    18.8
  );

  // -------------------------------------------------------------------------
  // PASO 4 (25.0 – 39.0 s): Enhebrado en espiral (tensión unidireccional)
  // -------------------------------------------------------------------------
  // Pure rock-steady cinema slider/dolly camera (ZERO helical wobble!)
  // Stage A (25.0 – 26.2 s): Smooth glide into macro start position at bottom-center
  tl.to(
    camRig,
    {
      px: 0.06,
      py: BOTTOM_Y + 0.052,
      pz: 0.37,
      tx: -0.04,
      ty: BOTTOM_Y - 0.018,
      tz: 0,
      fov: 35,
      spiralTrackBlend: 0,
      duration: 1.25,
      ease: 'power2.inOut'
    },
    25.0
  );

  // Stage B (26.2 – 31.4 s): Linear, rock-steady horizontal dolly gliding left along the bottom rail
  // right alongside the constant-speed unidirectional lacing through each eyelet-end hole!
  tl.to(
    camRig,
    {
      px: -0.64,
      py: BOTTOM_Y + 0.052,
      pz: 0.37,
      tx: -0.71,
      ty: BOTTOM_Y - 0.018,
      tz: 0,
      duration: 5.2,
      ease: 'none'
    },
    26.25
  );

  // Stage C (31.45 – 33.0 s): Smooth vertical tilt-up following the bottom-left corner turn (proves no direction flip!)
  tl.to(
    camRig,
    {
      px: -0.60,
      py: BOTTOM_Y + 0.22,
      pz: 0.44,
      tx: -0.70,
      ty: BOTTOM_Y + 0.14,
      tz: 0,
      duration: 1.55,
      ease: 'sine.inOut'
    },
    31.45
  );

  // Steady legible lacing speed during macro dolly (bottom-left half + bottom-left corner + start of left bar)
  tl.to(
    spiralCable.state,
    {
      progress: 0.24,
      duration: 7.4,
      ease: 'none'
    },
    25.4
  );

  // Stage D (33.0 – 39.0 s): Silky pull-back to 3/4 wide shot while lacing accelerates around remaining 3 sides
  tl.to(
    camRig,
    {
      px: 0.65,
      py: 0.84,
      pz: 2.58,
      tx: 0.0,
      ty: FRAME_CENTER_Y - 0.13,
      tz: 0,
      duration: 2.4,
      ease: 'power2.inOut'
    },
    33.0
  );

  tl.to(
    spiralCable.state,
    {
      progress: 1.0,
      duration: 5.7,
      ease: 'power1.inOut'
    },
    32.8
  );

  // Closing ferrule crimps cleanly onto bottom-center meeting ends, revealing excess cable tails
  tl.to(
    spiralCable.state,
    {
      ferruleScale: 1,
      duration: 0.5,
      ease: 'back.out(1.6)'
    },
    38.35
  );
  tl.set(spiralCable.state, { tailsVisible: true, tailsFall: 0 }, 38.5);

  // -------------------------------------------------------------------------
  // PASO 5 (39.0 – 45.0 s): Retirada secuencial de todas las bridas temporales
  // -------------------------------------------------------------------------
  tl.to(
    camRig,
    {
      px: -0.52,
      py: 0.78,
      pz: 2.52,
      tx: 0.0,
      ty: FRAME_CENTER_Y - 0.14,
      tz: 0,
      duration: 5.8,
      ease: 'sine.inOut'
    },
    39.0
  );

  tl.to(
    cableTies.allTies,
    {
      removeProgress: 1,
      duration: 0.45,
      stagger: 0.13,
      ease: 'power2.in'
    },
    39.6
  );

  // -------------------------------------------------------------------------
  // PASO 6 (45.0 – 53.0 s): Corte al ras del casquillo con cizalla (mangos rojos)
  // -------------------------------------------------------------------------
  // Macro framing shifted slightly up-right so closing ferrule, excess tails AND red handles
  // sit 100% clear of the bottom-left HUD card and bottom control bar!
  tl.to(
    camRig,
    {
      px: 0.06,
      py: cutPt.y - 0.06,
      pz: 0.54,
      tx: -0.05,
      ty: cutPt.y - 0.105,
      tz: cutPt.z,
      fov: 35,
      duration: 1.8,
      ease: 'power2.inOut'
    },
    45.0
  );

  // Cutter enters cleanly from front-lower-right (zero contact with tube!) with jaws open around both tails
  tl.set(cutter.state, { visible: true, openAmount: 0.65 }, 46.6);
  tl.set(
    cutterRig,
    {
      x: cutPt.x + 0.18,
      y: cutPt.y - 0.16,
      z: cutPt.z + 0.09,
      rx: 0.10,
      ry: -0.26,
      rz: 0.48
    },
    46.6
  );

  tl.to(
    cutterRig,
    {
      x: cutPt.x,
      y: cutPt.y - 0.001, // EXACTLY flush against bottom rim of closing ferrule!
      z: cutPt.z + 0.001,
      rx: 0.04,
      ry: -0.14,
      rz: 0.28,
      duration: 2.0,
      ease: 'power2.out'
    },
    46.7
  );

  // Decisive crisp shear cut!
  tl.to(
    cutter.state,
    {
      openAmount: 0.02,
      duration: 0.34,
      ease: 'power3.in'
    },
    49.0
  );

  // Severed excess tails drop cleanly under gravity right as blades close
  tl.to(
    spiralCable.state,
    {
      tailsFall: 1.0,
      duration: 1.35,
      ease: 'power1.in'
    },
    49.30
  );

  // Cutter slightly opens and retreats cleanly out of frame
  tl.to(cutter.state, { openAmount: 0.28, duration: 0.4, ease: 'power1.out' }, 50.2);
  tl.to(
    cutterRig,
    {
      x: cutPt.x + 0.20,
      y: cutPt.y - 0.20,
      z: cutPt.z + 0.12,
      rz: 0.54,
      duration: 1.5,
      ease: 'power2.in'
    },
    50.5
  );
  tl.set(cutter.state, { visible: false }, 52.1);

  // Subtle admiration push-back on spotless flush ferrule
  tl.to(
    camRig,
    {
      px: 0.11,
      py: cutPt.y - 0.01,
      pz: 0.58,
      tx: -0.02,
      ty: cutPt.y - 0.03,
      duration: 1.3,
      ease: 'sine.inOut'
    },
    51.6
  );

  // -------------------------------------------------------------------------
  // CIERRE (53.0 – 58.0 s): Plano general en retroceso lento + cierre de marca
  // -------------------------------------------------------------------------
  // Brand composition: the camera aims OUTRO_SHIFT to the right of the frame, so the finished net sits
  // in the left half of the screen and the brand lockup owns the right half (nothing overlaps).
  const OUTRO_SHIFT = 0.62;
  // Quick smooth pull-back to full hero view by 55.0s, then slow majestic drift through 58.0s
  tl.to(
    camRig,
    {
      px: 0.30 + OUTRO_SHIFT,
      py: FRAME_CENTER_Y + 0.04,
      pz: 3.15,
      tx: OUTRO_SHIFT,
      ty: FRAME_CENTER_Y - 0.14,
      tz: 0,
      fov: 35,
      duration: 2.1,
      ease: 'power2.out'
    },
    53.0
  );

  tl.to(
    camRig,
    {
      px: 0.16 + OUTRO_SHIFT,
      py: FRAME_CENTER_Y + 0.02,
      pz: 3.45,
      tx: OUTRO_SHIFT,
      ty: FRAME_CENTER_Y - 0.16,
      tz: 0,
      duration: 2.9,
      ease: 'sine.inOut'
    },
    55.1
  );

  // Step label & top badge leave just before the cut, so the close starts clean
  tl.to(overlayRig, { hudOpacity: 0, topBadgeOpacity: 0, duration: 0.45, ease: 'power2.inOut' }, 52.55);

  // Brand lockup (right half): logo wipes in left→right, rule draws, texts rise in with a stagger.
  // Built from fromTo tweens on the DOM so scrubbing backwards/forwards stays exact.
  const endLogo = ui.endCard.querySelector('.end-logo-wrap');
  const endRule = ui.endCard.querySelector('.end-rule');
  const endLines = ui.endCard.querySelectorAll('.end-line');
  tl.to(overlayRig, { endCardOpacity: 1, duration: 0.3, ease: 'none' }, 53.9);
  tl.fromTo(
    endLogo,
    { clipPath: 'inset(0% 100% 0% 0%)', x: -14 },
    { clipPath: 'inset(0% 0% 0% 0%)', x: 0, duration: 1.15, ease: 'power3.inOut' },
    53.95
  );
  tl.fromTo(endRule, { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: 'power3.out' }, 54.75);
  tl.fromTo(
    endLines,
    { autoAlpha: 0, y: 12 },
    { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.16, ease: 'power2.out' },
    54.95
  );

  // Guarantee exact 58.0 s total duration
  tl.to({}, { duration: 0.001 }, TOTAL_DURATION);

  // Apply initial frame
  applySceneState(0);

  return {
    timeline: tl,
    applySceneState,
    setFreeCamera(enabled) {
      isFreeCamera = enabled;
      controls.enabled = enabled;
      if (enabled) {
        tl.pause();
      }
    },
    isFreeCamera() {
      return isFreeCamera;
    }
  };
}
