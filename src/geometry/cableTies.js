import * as THREE from 'three';
import {
  TOP_Y,
  BOTTOM_Y,
  LEFT_X,
  RIGHT_X,
  TUBE_R,
  INNER_TOP_Y,
  INNER_BOTTOM_Y,
  INNER_LEFT_X,
  INNER_RIGHT_X
} from '../config.js';

/**
 * Creates a single realistic taut plastic cable tie (brida) looping straight around the Ø 42.4 mm
 * tube and anchoring cleanly onto the mesh in the pure YZ plane (x = 0, straight under tension):
 * - For top/bottom eyelet-end rows: both front (+Z) and back (-Z) legs run dead-straight up
 *   the front & back faces of the stamped eyelet-end barrel (clear of the metal) and seat
 *   squarely in the V-crotch directly atop the barrel shoulder.
 * - For left/right side vertices: same taut straight loop around the side diamond vertex.
 */
function buildSingleTieMesh(materials, loopDepth, isBarrelStraddle = false) {
  const tieGroup = new THREE.Group();

  // Origin (0,0,0) = tube center; local +Y = inward toward mesh; local -Y = outer side of tube
  const rTube = TUBE_R + 0.0022;
  const strapW = 0.0036; // 3.6 mm wide plastic cable tie
  const strapT = 0.0013; // 1.3 mm thick

  const pts = [];
  const arcSegs = 12;
  // Outer semicircle around tube (-Y side)
  for (let i = 0; i <= arcSegs; i++) {
    const ang = Math.PI + (i / arcSegs) * Math.PI;
    pts.push(new THREE.Vector3(0, Math.sin(ang) * rTube, Math.cos(ang) * rTube));
  }

  if (isBarrelStraddle) {
    // Taut dead-straight legs in the YZ plane (x = 0), straddling cleanly over front (+Z) & back (-Z)
    // faces of the eyelet-end barrel (±2.7 mm steel + clear gap) and converging in the V-crotch!
    pts.push(new THREE.Vector3(0, rTube * 0.55, rTube * 0.86));
    pts.push(new THREE.Vector3(0, loopDepth * 0.62, 0.0115));
    pts.push(new THREE.Vector3(0, loopDepth * 0.88, 0.0056));
    pts.push(new THREE.Vector3(0, loopDepth, 0.0034));
    pts.push(new THREE.Vector3(0, loopDepth + 0.0026, 0));
    pts.push(new THREE.Vector3(0, loopDepth, -0.0034));
    pts.push(new THREE.Vector3(0, loopDepth * 0.88, -0.0056));
    pts.push(new THREE.Vector3(0, loopDepth * 0.62, -0.0115));
    pts.push(new THREE.Vector3(0, rTube * 0.55, -rTube * 0.86));
  } else {
    // Standard straight symmetric loop for left/right side diamond vertices
    pts.push(new THREE.Vector3(0, rTube * 0.72, rTube * 0.68));
    pts.push(new THREE.Vector3(0, loopDepth * 0.78, 0.0055));
    pts.push(new THREE.Vector3(0, loopDepth, 0.0028));
    pts.push(new THREE.Vector3(0, loopDepth + 0.003, 0));
    pts.push(new THREE.Vector3(0, loopDepth, -0.0028));
    pts.push(new THREE.Vector3(0, loopDepth * 0.78, -0.0055));
    pts.push(new THREE.Vector3(0, rTube * 0.72, -rTube * 0.68));
  }

  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.35);
  const strapGeo = new THREE.TubeGeometry(curve, 36, strapT, 6, true);
  // Flatten slightly into a strap profile along X
  strapGeo.scale(strapW / (strapT * 2), 1, 1);

  const strapMesh = new THREE.Mesh(strapGeo, materials.cableTie);
  strapMesh.castShadow = true;
  tieGroup.add(strapMesh);

  // Ratchet locking head on outer side of tube (-Y)
  const headGeo = new THREE.BoxGeometry(0.0075, 0.007, 0.0075);
  const headMesh = new THREE.Mesh(headGeo, materials.cableTie);
  headMesh.position.set(0, -(rTube + 0.0025), 0);
  tieGroup.add(headMesh);

  // Protruding tail pointing outward (matches the white ticks in Manual Pages 4-5)
  const tailLen = 0.036;
  const tailGeo = new THREE.BoxGeometry(strapW * 0.85, tailLen, strapT * 1.1);
  const tailMesh = new THREE.Mesh(tailGeo, materials.cableTie);
  tailMesh.position.set(0, -(rTube + 0.004 + tailLen / 2), 0);
  tieGroup.add(tailMesh);

  return tieGroup;
}

/**
 * Manages all temporary plastic cable ties:
 * - 8 corner ties (Paso 2: 2 per corner)
 * - 20 perimeter ties (Paso 3: evenly distributed on all 4 sides)
 * - Animated appearance (tightening) and sequential removal (Paso 5)
 */
export function createCableTies(materials, meshNet) {
  const group = new THREE.Group();
  group.name = 'CableTies';

  const anchors = meshNet.getPerimeterAnchors();
  const cornerTies = [];
  const sideTies = [];
  const allTies = [];

  function addTie(side, anchorIdx, isCorner) {
    let anchor;
    let tubePos;
    let rotZ;
    let loopDepth;
    let isBarrelStraddle = false;

    if (side === 'top') {
      anchor = anchors.top[anchorIdx];
      // Dead-straight vertical tie straddling front/back of eyelet-end barrel, seated right in the V-crotch!
      tubePos = new THREE.Vector3(anchor.node.baseX, TOP_Y, 0);
      rotZ = Math.PI;
      loopDepth = TOP_Y - (anchor.node.baseY - 0.0068);
      isBarrelStraddle = true;
    } else if (side === 'bottom') {
      anchor = anchors.bottom[anchorIdx];
      // Dead-straight vertical tie straddling front/back of eyelet-end barrel, seated right in the V-crotch!
      tubePos = new THREE.Vector3(anchor.node.baseX, BOTTOM_Y, 0);
      rotZ = 0;
      loopDepth = anchor.node.baseY + 0.0068 - BOTTOM_Y;
      isBarrelStraddle = true;
    } else if (side === 'left') {
      anchor = anchors.left[anchorIdx];
      tubePos = new THREE.Vector3(LEFT_X, anchor.node.baseY, 0);
      rotZ = -Math.PI / 2;
      loopDepth = anchor.node.baseX + 0.011 - LEFT_X;
    } else {
      anchor = anchors.right[anchorIdx];
      tubePos = new THREE.Vector3(RIGHT_X, anchor.node.baseY, 0);
      rotZ = Math.PI / 2;
      loopDepth = RIGHT_X - (anchor.node.baseX - 0.011);
    }

    const holder = new THREE.Group();
    holder.position.copy(tubePos);
    holder.rotation.z = rotZ;

    const mesh = buildSingleTieMesh(materials, loopDepth, isBarrelStraddle);
    holder.add(mesh);
    group.add(holder);

    const tieObj = {
      holder,
      mesh,
      basePos: tubePos.clone(),
      outwardDir: new THREE.Vector3(Math.sin(rotZ), -Math.cos(rotZ), 0),
      side,
      isCorner,
      // Animation parameters driven by GSAP
      progress: 0, // 0 = hidden, 1 = locked on tube
      removeProgress: 0 // 0 = locked, 1 = detached & gone
    };

    allTies.push(tieObj);
    if (isCorner) cornerTies.push(tieObj);
    else sideTies.push(tieObj);
  }

  // --- Paso 2: 8 Corner Ties (2 per corner) ---
  // Top-Left corner
  addTie('top', 0, true);
  addTie('left', anchors.left.length - 1, true);
  // Top-Right corner
  addTie('top', anchors.top.length - 1, true);
  addTie('right', anchors.right.length - 1, true);
  // Bottom-Right corner
  addTie('bottom', anchors.bottom.length - 1, true);
  addTie('right', 0, true);
  // Bottom-Left corner
  addTie('bottom', 0, true);
  addTie('left', 0, true);

  // --- Paso 3: Perimeter Ties along all 4 sides ---
  // Symmetric indices along top & bottom (6 each, matching manual diagram)
  const horizIndices = [2, 4, 6, 9, 11, 13];
  for (const idx of horizIndices) {
    addTie('top', idx, false);
  }
  // Right side interior (top to bottom)
  for (let i = anchors.right.length - 2; i >= 1; i--) {
    addTie('right', i, false);
  }
  // Bottom side (right to left)
  for (let i = horizIndices.length - 1; i >= 0; i--) {
    addTie('bottom', horizIndices[i], false);
  }
  // Left side interior (bottom to top)
  for (let i = 1; i <= anchors.left.length - 2; i++) {
    addTie('left', i, false);
  }

  function update() {
    for (let i = 0; i < allTies.length; i++) {
      const t = allTies[i];
      const active = t.progress * (1 - t.removeProgress);

      if (active <= 0.001) {
        t.holder.visible = false;
        continue;
      }

      t.holder.visible = true;

      // Entry: slides inward slightly while scaling smoothly onto tube
      // Removal: pulls outward along outwardDir and shrinks away
      const entryOffset = (1 - t.progress) * 0.045;
      const exitOffset = t.removeProgress * 0.095;
      const totalOut = entryOffset + exitOffset;

      t.holder.position.set(
        t.basePos.x + t.outwardDir.x * totalOut,
        t.basePos.y + t.outwardDir.y * totalOut,
        t.basePos.z
      );

      const s = Math.max(0.001, Math.min(1, active));
      t.mesh.scale.set(s, s, s);
    }
  }

  function setAllVisibility(cornerVal, sideVal, removeVal = 0) {
    for (const t of cornerTies) {
      t.progress = cornerVal;
      t.removeProgress = removeVal;
    }
    for (const t of sideTies) {
      t.progress = sideVal;
      t.removeProgress = removeVal;
    }
    update();
  }

  update();

  return {
    group,
    cornerTies,
    sideTies,
    allTies,
    update,
    setAllVisibility
  };
}
