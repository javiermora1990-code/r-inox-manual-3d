import * as THREE from 'three';
import {
  FRAME_W,
  FRAME_H,
  FRAME_CENTER_Y,
  TOP_Y,
  BOTTOM_Y,
  LEFT_X,
  RIGHT_X,
  TUBE_R,
  SPIRAL_CABLE_R,
  FERRULE_LEN,
  FERRULE_RX,
  FERRULE_RZ
} from '../config.js';

// The 4 mitre-cut frame tubes. Each tube owns the half-space on its side of the 45° mitre plane:
// |along − mid| ≤ half + radial·out  (radial = in-plane offset from the axis, out = exterior sign).
const BARS = [
  { horizontal: true, c: TOP_Y, out: 1, mid: 0, half: FRAME_W / 2 },
  { horizontal: true, c: BOTTOM_Y, out: -1, mid: 0, half: FRAME_W / 2 },
  { horizontal: false, c: LEFT_X, out: -1, mid: FRAME_CENTER_Y, half: FRAME_H / 2 },
  { horizontal: false, c: RIGHT_X, out: 1, mid: FRAME_CENTER_Y, half: FRAME_H / 2 }
];

// Cable centre-line radius when it rests on a tube (cable touching the steel, 0.2 mm air gap)
const CONTACT_R = TUBE_R + SPIRAL_CABLE_R + 0.0002;

// Eyelet-end terminal: Ø 4.9 mm punched hole in a ~3.1 mm thick plate (see meshNet.js)
const EYELET_HOLE_R = 0.00245;
const HOLE_BEAR = EYELET_HOLE_R - SPIRAL_CABLE_R - 0.0001; // cable bears on the mesh-side edge of the hole
const PIN_HALF_DEPTH = 0.0013; // half the straight run of cable inside the hole / vertex (≈ plate half-thickness)

// Side vertices sit ~68 mm from the tube axis: there the straight legs keep this share of the geodesic
// axial slope (friction steel-on-steel holds the steeper spiral), so each wrap reads clearly on the tube.
const SIDE_LEG_SHARE = 0.5;

// Paso 4 sync: the timeline's linear macro stage ends at progress 0.24 with the tip on the left tube at
// y ≈ 0.73 m; the next tween starts from rest there. The rings are spread at constant arc spacing on
// each side of that knot, so the tip speed is constant within each stage and lands on the validated spots.
const SYNC_KNOT_PROGRESS = 0.24;
const SYNC_KNOT_Y = 0.73;

/** Catmull-Rom whose "At" methods use the point index (the rings were already placed at the right arcs). */
class RingIndexedCurve extends THREE.CatmullRomCurve3 {
  constructor(points) {
    super(points, false, 'centripetal', 0.5);
  }
  getUtoTmapping(u) {
    return u;
  }
}

/** Pushes one point radially out of the mitred tubes onto radius `minR`. Returns the displacement. */
function projectOutOfFrame(p, minR) {
  let moved = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of BARS) {
      const along = b.horizontal ? p.x : p.y;
      const radial = b.horizontal ? p.y - b.c : p.x - b.c;
      if (Math.abs(along - b.mid) > b.half + radial * b.out) continue; // beyond this tube's mitre plane
      const d = Math.hypot(radial, p.z);
      if (d >= minR) continue;
      const k = d > 1e-9 ? minR / d : 1;
      const newRadial = d > 1e-9 ? radial * k : minR * b.out;
      const newZ = d > 1e-9 ? p.z * k : 0;
      moved += Math.hypot(newRadial - radial, newZ - p.z);
      if (b.horizontal) p.y = b.c + newRadial;
      else p.x = b.c + newRadial;
      p.z = newZ;
    }
  }
  return moved;
}

function polylineLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]);
  return L;
}

/** Uniform arc-length resampling of a polyline (endpoints kept exactly). */
function resamplePolyline(pts, spacing) {
  const L = polylineLength(pts);
  const n = Math.max(4, Math.round(L / spacing));
  const out = [pts[0].clone()];
  let seg = 1;
  let segStart = 0;
  let segLen = pts[1].distanceTo(pts[0]);
  for (let k = 1; k < n; k++) {
    const target = (k / n) * L;
    while (segStart + segLen < target && seg < pts.length - 1) {
      segStart += segLen;
      seg++;
      segLen = pts[seg].distanceTo(pts[seg - 1]);
    }
    const f = segLen > 1e-12 ? (target - segStart) / segLen : 0;
    out.push(pts[seg - 1].clone().lerp(pts[seg], f));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

/**
 * Taut-string relaxation: both ends pinned, interior points minimise Σ|segment|² (Gauss-Seidel + SOR)
 * while never entering the mitred tubes. Converges to the physical tensioned cable: straight legs in the
 * air, geodesic helices lying on the tubes, crisp bends over the mitre edges, uniform point spacing.
 */
function relaxTaut(pts, maxIters, omega) {
  const n = pts.length - 1;
  const tmp = new THREE.Vector3();
  for (let it = 0; it < maxIters; it++) {
    let maxMove = 0;
    for (let i = 1; i < n; i++) {
      const p = pts[i];
      tmp.copy(pts[i - 1]).add(pts[i + 1]).multiplyScalar(0.5).sub(p).multiplyScalar(omega);
      p.add(tmp);
      const pushed = projectOutOfFrame(p, CONTACT_R);
      const mv = tmp.length() + pushed;
      if (mv > maxMove) maxMove = mv;
    }
    if (maxMove < 2e-8) break;
  }
  return pts;
}

/** Coarse-to-fine taut relaxation of one free span of cable between two pinned points. */
function tautSpan(guess) {
  for (const p of guess) projectOutOfFrame(p, CONTACT_R);
  let pts = resamplePolyline(guess, 0.006);
  relaxTaut(pts, 2500, 1.75);
  pts = resamplePolyline(pts, 0.002);
  relaxTaut(pts, 1500, 1.8);
  return pts;
}

/**
 * Builds the continuous unidirectional spiral perimeter cable around all 4 tubes:
 * - Starts inside the closing ferrule (bottom-centre), laces every perimeter eyelet back-to-front,
 *   always wrapping with the same chirality, and finishes back in the same ferrule.
 * - Physically taut: exact geodesic (unrolled-cylinder) initial route + taut-string relaxation with
 *   collision against the 45° mitred tubes → straight legs, spirals lying on the tube, sharp bends on edges.
 * - Uniform arc-length resampling so the lacing tip advances at constant speed.
 */
export function createSpiralPerimeterCable(materials, meshNet) {
  const group = new THREE.Group();
  group.name = 'SpiralPerimeterCable';

  // Ensure mesh is in tensioned 60° state when sampling final perimeter anchor positions
  const savedState = { ...meshNet.state };
  meshNet.state.spread = 1;
  meshNet.state.pinch = 0;
  meshNet.state.sagZ = 0;
  meshNet.update(true);

  const anchors = meshNet.getPerimeterAnchors();

  // Clockwise sequence of all perimeter mesh loops starting & ending at bottom-center (x = 0)
  const midIdx = Math.floor(anchors.bottom.length / 2); // 8
  const orderedLoops = [];
  const addLoop = (a, tubeCenter, T, Nin, isEyelet) =>
    orderedLoops.push({ pos: a.getPos(), tubeCenter, T, Nin, isEyelet });

  // 1. Bottom-left half: indices 7 down to 0 (moving LEFT)
  for (let i = midIdx - 1; i >= 0; i--) {
    const a = anchors.bottom[i];
    addLoop(a, new THREE.Vector3(a.node.baseX, BOTTOM_Y, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), true);
  }
  // 2. Left bar: indices 0 up to 5 (moving UP)
  for (let i = 0; i < anchors.left.length; i++) {
    const a = anchors.left[i];
    addLoop(a, new THREE.Vector3(LEFT_X, a.node.baseY, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), false);
  }
  // 3. Top bar: indices 0 up to 15 (moving RIGHT)
  for (let i = 0; i < anchors.top.length; i++) {
    const a = anchors.top[i];
    addLoop(a, new THREE.Vector3(a.node.baseX, TOP_Y, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0), true);
  }
  // 4. Right bar: indices 5 down to 0 (moving DOWN)
  for (let i = anchors.right.length - 1; i >= 0; i--) {
    const a = anchors.right[i];
    addLoop(a, new THREE.Vector3(RIGHT_X, a.node.baseY, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), false);
  }
  // 5. Bottom-right half: indices 15 down to 8 (moving LEFT back to bottom center)
  for (let i = anchors.bottom.length - 1; i >= midIdx; i--) {
    const a = anchors.bottom[i];
    addLoop(a, new THREE.Vector3(a.node.baseX, BOTTOM_Y, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), true);
  }

  // Restore mesh state
  meshNet.state.spread = savedState.spread;
  meshNet.state.pinch = savedState.pinch;
  meshNet.state.sagZ = savedState.sagZ;
  meshNet.update(true);

  const Bfront = new THREE.Vector3(0, 0, 1);

  // --- Pass-through points ---------------------------------------------------------------
  // The cable goes THROUGH each eyelet hole from back (−Z) to front (+Z). Under tension it bears on the
  // edge of the hole furthest from the tube (mesh side, +Nin), so the run inside the hole is offset there.
  // Side vertices: the cable sits in the apex of the two strands, already offset in getPerimeterAnchors().
  for (const loop of orderedLoops) {
    const c = loop.pos.clone();
    if (loop.isEyelet) c.addScaledVector(loop.Nin, HOLE_BEAR);
    loop.pinBack = c.clone().addScaledVector(Bfront, -PIN_HALF_DEPTH);
    loop.pinFront = c.clone().addScaledVector(Bfront, PIN_HALF_DEPTH);
  }

  // --- Closing ferrule ----------------------------------------------------------------------
  // Sits on the lower-front underside of the bottom-centre rail; both cable ends run straight through it
  // side by side (crimped) and exit at the bottom face as the two excess tails.
  const closingFerrulePos = new THREE.Vector3(0, BOTTOM_Y - (TUBE_R + SPIRAL_CABLE_R + 0.0005) - 0.004, 0.010);
  const closingLen = FERRULE_LEN * 1.38;
  const ferruleTopY = closingFerrulePos.y + closingLen / 2;
  const ferruleBottomY = closingFerrulePos.y - closingLen / 2;
  const LANE_X = 0.0022; // the two cables lie side by side inside the oval ferrule
  const LANE_Z = closingFerrulePos.z + 0.0006; // slightly towards the front of the oval → clears the tube at the mouth
  const ferruleLane = (sx) => ({
    bottom: new THREE.Vector3(sx * LANE_X, ferruleBottomY + 0.0004, LANE_Z),
    mouth: new THREE.Vector3(sx * LANE_X, ferruleTopY - 0.0006, LANE_Z)
  });
  const startLane = ferruleLane(-1);
  const endLane = ferruleLane(1);

  // --- Initial guesses ------------------------------------------------------------------------
  // Angle convention around each tube: cos(θ) along +Nin (towards the mesh), sin(θ) along +Bfront.
  // 0° = inner, 90° = front, 180° = outer, 270° = back  → always the same chirality.
  const ringPoint = (axisPoint, nin, rad, R = CONTACT_R) =>
    axisPoint.clone().addScaledVector(nin, Math.cos(rad) * R).addScaledVector(Bfront, Math.sin(rad) * R);

  /**
   * Exact taut route between two points around ONE straight tube (axis through c0, direction T):
   * straight tangent leg → helix → straight tangent leg, G1-continuous. On the unrolled cylinder this is a
   * single straight line, so the axial advance per unit length is the same on legs and helix.
   * `legShare` < 1 models friction on the tube: the straight legs keep a fraction of the geodesic axial
   * slope and the spiral absorbs the rest with a smoothly varying pitch (still G1: no kinks anywhere).
   */
  function geodesicAroundTube(S, E, c0, T, nin, legShare = 1) {
    const loc = (P) => {
      const r = P.clone().sub(c0);
      return { a: r.dot(T), n: r.dot(nin), b: r.dot(Bfront) };
    };
    const s = loc(S);
    const e = loc(E);
    const R = CONTACT_R;
    const dS = Math.max(R * 1.0001, Math.hypot(s.n, s.b));
    const dE = Math.max(R * 1.0001, Math.hypot(e.n, e.b));
    const th1 = Math.atan2(s.b, s.n) + Math.acos(R / dS);
    let th2 = Math.atan2(e.b, e.n) - Math.acos(R / dE);
    while (th2 <= th1) th2 += Math.PI * 2;
    const LS = Math.sqrt(dS * dS - R * R);
    const LE = Math.sqrt(dE * dE - R * R);
    const H = R * (th2 - th1);
    const U = LS + H + LE;
    const kL = legShare * ((e.a - s.a) / U); // axial slope of the straight legs
    const kH = (e.a - s.a - kL * (LS + LE)) / H; // mean axial slope on the tube
    // slope on the tube: k(σ) = kL + 2(kH − kL)·sin²(πσ) → equals kL at both tangent points (G1)
    const helixAxial = (sg) => kL * H * sg + 2 * (kH - kL) * H * (sg / 2 - Math.sin(2 * Math.PI * sg) / (4 * Math.PI));
    const axis = (a) => c0.clone().addScaledVector(T, a);
    const T1 = ringPoint(axis(s.a + kL * LS), nin, th1);
    const T2 = ringPoint(axis(e.a - kL * LE), nin, th2);
    const pts = [];
    const legSteps = 24;
    for (let i = 0; i < legSteps; i++) pts.push(S.clone().lerp(T1, i / legSteps));
    const hSteps = Math.max(24, Math.ceil((th2 - th1) / THREE.MathUtils.degToRad(2)));
    for (let i = 0; i <= hSteps; i++) {
      const sg = i / hSteps;
      pts.push(ringPoint(axis(s.a + kL * LS + helixAxial(sg)), nin, THREE.MathUtils.lerp(th1, th2, sg)));
    }
    for (let i = 1; i <= legSteps; i++) pts.push(T2.clone().lerp(E, i / legSteps));
    return pts;
  }

  /**
   * Outer apex of a mitred corner, on the cable's contact surface: the point where the 45° weld ridge is
   * furthest out. Going round the corner with the same chirality (front → outer → back) the cable rides
   * over this edge and bends sharply there, like a real tensioned cable on a welded mitre.
   */
  function cornerApex(curr, next) {
    const cx = Math.abs(curr.T.x) > 0.5 ? next.tubeCenter.x : curr.tubeCenter.x;
    const cy = Math.abs(curr.T.y) > 0.5 ? next.tubeCenter.y : curr.tubeCenter.y;
    const sx = Math.sign(cx);
    const sy = Math.sign(cy - FRAME_CENTER_Y);
    const r = CONTACT_R + 0.0002;
    return new THREE.Vector3(cx + sx * r, cy + sy * r, 0);
  }

  // --- Assemble the full route -------------------------------------------------------------------
  const route = [];
  const append = (pts) => {
    for (const p of pts) {
      const last = route[route.length - 1];
      if (!last || last.distanceToSquared(p) > 1e-12) route.push(p);
    }
  };

  // Start: straight up inside the ferrule, out of its mouth, under the rail (front → outer → back) to eyelet 0
  const first = orderedLoops[0];
  append([startLane.bottom, startLane.mouth]);
  append(tautSpan(geodesicAroundTube(startLane.mouth, first.pinBack, first.tubeCenter, first.T, first.Nin)));

  for (let i = 0; i < orderedLoops.length; i++) {
    const curr = orderedLoops[i];
    // Through the eyelet / vertex, back → front
    append([curr.pinBack, curr.pinFront]);
    if (i === orderedLoops.length - 1) break;

    const next = orderedLoops[i + 1];
    const sameSide = curr.T.dot(next.T) > 0.5;
    if (sameSide) {
      // Straight run: exact analytic taut route (already the equilibrium shape, no relaxation needed)
      const share = curr.isEyelet ? 1 : SIDE_LEG_SHARE;
      append(geodesicAroundTube(curr.pinFront, next.pinBack, curr.tubeCenter, curr.T, curr.Nin, share));
    } else {
      // Mitred corner: taut wrap on the incoming tube up to the weld apex, sharp bend over the edge,
      // taut wrap on the outgoing tube to the next loop (relaxed against the real mitred geometry)
      const apex = cornerApex(curr, next);
      append(tautSpan(geodesicAroundTube(curr.pinFront, apex, curr.tubeCenter, curr.T, curr.Nin)));
      append(tautSpan(geodesicAroundTube(apex, next.pinBack, next.tubeCenter, next.T, next.Nin)));
    }
  }

  // Finish: from the last eyelet, down the front of the rail into the ferrule mouth, straight through it
  {
    const last = orderedLoops[orderedLoops.length - 1];
    append(tautSpan(geodesicAroundTube(last.pinFront, endLane.mouth, last.tubeCenter, last.T, last.Nin)));
    append([endLane.bottom]);
  }

  // Build a spline through the relaxed route, resample it at uniform arc length and clear the tubes.
  const tubularSegs = 3000;
  const radialSegs = 12;
  const fineSegs = 6000;
  // (CatmullRomCurve3 only uses 200 arc-length divisions by default: far too coarse for a true
  //  constant-speed resampling of an 8 m cable, so the tables are made dense here.)
  const arcCR = (pts) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    c.arcLengthDivisions = Math.max(2000, pts.length * 6);
    return c;
  };
  let fine = arcCR(route).getSpacedPoints(fineSegs);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 2; i < fine.length - 2; i++) projectOutOfFrame(fine[i], CONTACT_R);
    fine = arcCR(fine).getSpacedPoints(fineSegs);
  }
  const arcCurve = arcCR(fine);
  const cableLength = arcCurve.getLength();

  // Sync knot: arc length where the cable passes closest to (LEFT_X, SYNC_KNOT_Y) on the left tube
  let knotU = 0.25;
  {
    let best = Infinity;
    for (let i = 0; i <= fineSegs; i++) {
      const p = fine[i];
      if (i > fineSegs * 0.5 || Math.abs(p.x - LEFT_X) > 0.03) continue;
      const d = Math.hypot(p.x - LEFT_X, p.y - SYNC_KNOT_Y);
      if (d < best) {
        best = d;
        knotU = i / fineSegs;
      }
    }
  }

  // Ring k of the TubeGeometry ↔ progress k/tubularSegs. Constant arc spacing before and after the knot.
  const knotRing = Math.round(SYNC_KNOT_PROGRESS * tubularSegs);
  const ringPoints = [];
  for (let k = 0; k <= tubularSegs; k++) {
    const u = k <= knotRing
      ? (k / knotRing) * knotU
      : knotU + ((k - knotRing) / (tubularSegs - knotRing)) * (1 - knotU);
    ringPoints.push(arcCurve.getPointAt(Math.min(1, u)));
  }
  // Index parametrisation: TubeGeometry ring k and the tip at progress k/tubularSegs are the same point
  const spiralCurve = new RingIndexedCurve(ringPoints);

  // --- 7×7 strand look (texture only: cable diameter unchanged) ------------------------------------
  const strandTex = createStrandTextures();
  const LAY_LENGTH = 0.021; // ≈ 7 × cable diameter
  const spiralMat = makeStrandMaterial(materials.spiralCable, strandTex, cableLength / LAY_LENGTH);

  const spiralGeo = new THREE.TubeGeometry(spiralCurve, tubularSegs, SPIRAL_CABLE_R, radialSegs, false);
  const indicesPerRing = radialSegs * 6;
  const totalIndices = spiralGeo.index.count;

  const spiralMesh = new THREE.Mesh(spiralGeo, spiralMat);
  spiralMesh.castShadow = true;
  spiralMesh.receiveShadow = true;
  spiralMesh.frustumCulled = false;
  group.add(spiralMesh);

  // Smooth rounded metallic tip cap riding on the leading end during Paso 4
  const tipGeo = new THREE.SphereGeometry(SPIRAL_CABLE_R * 1.08, 16, 12);
  const tipCap = new THREE.Mesh(tipGeo, materials.spiralCable);
  group.add(tipCap);

  // --- Bottom-Center Closing Ferrule (Casquillo de cierre) ---
  const closingFerruleGeo = new THREE.CylinderGeometry(1, 1, closingLen, 24, 2);
  closingFerruleGeo.scale(FERRULE_RX * 1.32, 1, FERRULE_RZ * 1.35);
  const closingFerruleMesh = new THREE.Mesh(closingFerruleGeo, materials.closingFerrule);
  closingFerruleMesh.position.copy(closingFerrulePos);
  closingFerruleMesh.castShadow = true;
  group.add(closingFerruleMesh);

  // Exact cut plane right at the bottom face of the closing ferrule ("al ras del casquillo")
  const cutPoint = new THREE.Vector3(closingFerrulePos.x, ferruleBottomY, closingFerrulePos.z);

  // --- Excess Cable Tails: continue the two ferrule lanes and hang down (clear of the tube) ---
  const excessGroup = new THREE.Group();
  excessGroup.position.copy(cutPoint);
  const dz = LANE_Z - cutPoint.z;

  const tailCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-LANE_X, 0.0015, dz),
    new THREE.Vector3(-LANE_X, -0.006, dz),
    new THREE.Vector3(-0.0042, -0.026, dz + 0.003),
    new THREE.Vector3(-0.011, -0.058, dz + 0.007),
    new THREE.Vector3(-0.022, -0.092, dz + 0.009)
  ]);
  const tailCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(LANE_X, 0.0015, dz),
    new THREE.Vector3(LANE_X, -0.006, dz),
    new THREE.Vector3(0.0046, -0.024, dz + 0.004),
    new THREE.Vector3(0.013, -0.054, dz + 0.009),
    new THREE.Vector3(0.026, -0.088, dz + 0.011)
  ]);

  const tailGeo1 = new THREE.TubeGeometry(tailCurve1, 32, SPIRAL_CABLE_R, radialSegs, false);
  const tailGeo2 = new THREE.TubeGeometry(tailCurve2, 32, SPIRAL_CABLE_R, radialSegs, false);
  const tailMat = makeStrandMaterial(materials.spiralCable, strandTex, tailCurve1.getLength() / LAY_LENGTH);

  const tailMesh1 = new THREE.Mesh(tailGeo1, tailMat);
  const tailMesh2 = new THREE.Mesh(tailGeo2, tailMat);
  tailMesh1.castShadow = true;
  tailMesh2.castShadow = true;
  excessGroup.add(tailMesh1, tailMesh2);
  group.add(excessGroup);

  const state = {
    progress: 1.0,
    ferruleScale: 1.0,
    tailsVisible: false,
    tailsFall: 0.0
  };

  function update() {
    const p = Math.max(0, Math.min(1, state.progress));
    if (p <= 0.0005) {
      spiralMesh.visible = false;
      tipCap.visible = false;
    } else {
      spiralMesh.visible = true;
      // Advance by FULL tubular rings (zero radial triangle unzipping / shimmer at the tip!)
      const ringIndex = Math.min(tubularSegs, Math.floor(p * tubularSegs));
      const count = Math.min(totalIndices, ringIndex * indicesPerRing);
      spiralGeo.setDrawRange(0, count);

      if (ringIndex < tubularSegs) {
        tipCap.visible = true;
        // Exact same parameter u as TubeGeometry ring -> tipCap stays 100% locked with zero lag/jitter!
        const u = ringIndex / tubularSegs;
        tipCap.position.copy(spiralCurve.getPoint(u));
      } else {
        tipCap.visible = false;
      }
    }

    const fs = Math.max(0, Math.min(1, state.ferruleScale));
    closingFerruleMesh.visible = fs > 0.01;
    closingFerruleMesh.scale.setScalar(Math.max(0.001, fs));

    if (!state.tailsVisible || state.tailsFall >= 0.999) {
      excessGroup.visible = false;
    } else {
      excessGroup.visible = true;
      const f = Math.max(0, state.tailsFall);
      const dropY = -0.28 * f * f;
      const driftZ = 0.03 * f;
      excessGroup.position.set(cutPoint.x, cutPoint.y + dropY, cutPoint.z + driftZ);
      excessGroup.rotation.set(f * 1.4, f * 0.55, f * 0.8);
      const s = f > 0.8 ? 1 - (f - 0.8) / 0.2 : 1;
      excessGroup.scale.setScalar(Math.max(0.001, s));
    }
  }

  function sampleAt(t) {
    const clamped = Math.max(0.001, Math.min(0.999, t));
    // Same parameter as the growing tip (progress), not raw arc length
    return {
      point: spiralCurve.getPoint(clamped),
      tangent: spiralCurve.getTangent(clamped)
    };
  }

  update();

  return {
    group,
    state,
    closingFerrulePos,
    cutPoint,
    sampleAt,
    update
  };
}

/**
 * Procedural 7×7 wire-rope maps for a TubeGeometry (u along the cable, v around it).
 * One tile = one lay length × full circumference: 6 outer strands laid as a right-hand helix,
 * each strand showing its own outer wires laid the opposite way (regular lay), with dark valleys.
 */
export function createStrandTextures() {
  const W = 128; // along the cable (one lay)
  const H = 128; // around the cable
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const bumpC = make();
  const roughC = make();
  const colorC = make();
  const bCtx = bumpC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const cCtx = colorC.getContext('2d');
  const bImg = bCtx.createImageData(W, H);
  const rImg = rCtx.createImageData(W, H);
  const cImg = cCtx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      // 6 strands: helix u − v = k/6 (one full turn per lay length)
      const sd = (((6 * (u - v)) % 1) + 1) % 1; // 0..1 across one strand
      const across = 2 * sd - 1;
      const strand = Math.sqrt(Math.max(0, 1 - across * across)); // round strand crown
      // Outer wires of each strand, opposite lay, finer pitch
      const wd = (((14 * u + 4 * v) % 1) + 1) % 1;
      const wa = 2 * wd - 1;
      const wire = Math.sqrt(Math.max(0, 1 - wa * wa));
      const h = strand * (0.78 + 0.22 * wire);
      const valley = Math.pow(1 - strand, 3);

      const i = (y * W + x) * 4;
      const hb = Math.round(h * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = hb;
      bImg.data[i + 3] = 255;

      const rough = Math.round((0.16 + 0.34 * valley + 0.06 * (1 - wire)) * 255);
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;

      const col = Math.round((0.98 - 0.5 * valley - 0.06 * (1 - wire)) * 255);
      cImg.data[i] = cImg.data[i + 1] = cImg.data[i + 2] = col;
      cImg.data[i + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  const tex = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { bump: tex(bumpC, false), rough: tex(roughC, false), color: tex(colorC, true) };
}

/** Clone of the cable material with the 7×7 maps tiled `lays` times along the cable. */
export function makeStrandMaterial(base, strandTex, lays) {
  const m = base.clone();
  const rep = (t) => {
    const c = t.clone();
    c.needsUpdate = true;
    c.repeat.set(lays, 1);
    return c;
  };
  m.bumpMap = rep(strandTex.bump);
  m.bumpScale = 1.4; // readable braid relief without specular shimmer when the camera glides fast
  m.roughnessMap = rep(strandTex.rough);
  m.roughness = 1.0;
  m.map = rep(strandTex.color);
  return m;
}
