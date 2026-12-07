import * as THREE from 'three';
import {
  FRAME_CENTER_Y,
  N_EVEN_COLS,
  N_ODD_COLS,
  N_ROWS,
  TOTAL_FERRULE_ROWS,
  DIAMOND_W,
  DIAMOND_H,
  HALF_DH,
  CABLE_R,
  FERRULE_LEN,
  FERRULE_RX,
  FERRULE_RZ
} from '../config.js';
import { createStrandTextures, makeStrandMaterial } from './spiralCable.js';

// Exact center of the circular through-hole on the real stamped eyelet-end terminal
// (distance from node origin along outward +Y axis)
export const EYELET_HOLE_OFFSET = 0.0155; // 15.5 mm

/**
 * Utility: merges an array of non-indexed BufferGeometries (position + normal) into one geometry.
 */
function mergeSimpleGeometries(geometries) {
  const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of nonIndexed) {
    g.computeVertexNormals();
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    posArr.set(p, offset * 3);
    normArr.set(n, offset * 3);
    offset += g.attributes.position.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return merged;
}

/**
 * Creates a realistic oval/stadium-section stainless steel ferrule geometry
 * for interior mesh crossings (matches close-up reference photos).
 */
function createOvalFerruleGeometry() {
  const radialSegs = 20;
  const heightSegs = 4;
  const geo = new THREE.CylinderGeometry(1, 1, FERRULE_LEN, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const ny = Math.abs(y) / (FERRULE_LEN * 0.5);
    const rimScale = ny > 0.85 ? 1.0 - (ny - 0.85) * 0.45 : 1.0;

    const ox = x * FERRULE_RX * rimScale;
    const oz = z * FERRULE_RZ * rimScale;
    pos.setXYZ(i, ox, y, oz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the real Systema Safety stamped/swaged stainless steel "eyelet-end" terminal
 * (terminación ojales acero):
 * - Flat-sided swaged rectangular-oval lower barrel clamping both incoming mesh cables
 * - Tapered shoulder neck transitioning smoothly into a thinner flat eye paddle
 * - Semicircular rounded top head with a REAL punched circular through-hole centered at y = +0.0155
 */
function createEyeletEndGeometry() {
  const holeY = EYELET_HOLE_OFFSET; // 0.0155 m
  const headR = 0.0049; // 9.8 mm head outer diameter
  const holeR = 0.00245; // 4.9 mm circular through-hole (spiral cable + ties pass cleanly inside)
  const baseY = -0.0055; // cable entry base
  const barrelW = 0.0044; // 8.8 mm wide crimped barrel
  const neckW = 0.0037; // subtle waist below circular head

  // 1. Full stamped paddle silhouette with real circular through-hole
  const paddleShape = new THREE.Shape();
  paddleShape.moveTo(-barrelW, baseY);
  paddleShape.lineTo(barrelW, baseY);
  paddleShape.lineTo(barrelW, 0.0058);
  // Smooth shoulder taper into neck
  paddleShape.quadraticCurveTo(barrelW, 0.0085, neckW, 0.0108);
  // Blend into rounded head right side
  paddleShape.lineTo(headR * 0.96, holeY - 0.0014);
  // Semicircular top head around (0, holeY)
  paddleShape.absarc(0, holeY, headR, -0.28, Math.PI + 0.28, false);
  // Symmetrical left waist back to barrel
  paddleShape.lineTo(-neckW, 0.0108);
  paddleShape.quadraticCurveTo(-barrelW, 0.0085, -barrelW, 0.0058);
  paddleShape.closePath();

  // Real circular punched hole!
  const holePath = new THREE.Path();
  holePath.absarc(0, holeY, holeR, 0, Math.PI * 2, true);
  paddleShape.holes.push(holePath);

  const paddleDepth = 0.0022;
  const paddleBevel = 0.00045;
  const paddleGeo = new THREE.ExtrudeGeometry(paddleShape, {
    depth: paddleDepth,
    bevelEnabled: true,
    bevelThickness: paddleBevel,
    bevelSize: 0.0004,
    bevelSegments: 3,
    curveSegments: 20
  });
  // Center symmetrically on Z = 0
  paddleGeo.translate(0, 0, -paddleDepth / 2);

  // 2. Thicker swaged/crimped rectangular-oval barrel on the lower body (clamps twin cables)
  const barrelShape = new THREE.Shape();
  const bw = barrelW * 0.96;
  const br = 0.0012;
  const bTop = 0.0064;
  barrelShape.moveTo(-bw + br, baseY + 0.0002);
  barrelShape.lineTo(bw - br, baseY + 0.0002);
  barrelShape.quadraticCurveTo(bw, baseY + 0.0002, bw, baseY + br + 0.0002);
  barrelShape.lineTo(bw, bTop - br);
  barrelShape.quadraticCurveTo(bw, bTop, bw - br, bTop);
  barrelShape.lineTo(-bw + br, bTop);
  barrelShape.quadraticCurveTo(-bw, bTop, -bw, bTop - br);
  barrelShape.lineTo(-bw, baseY + br + 0.0002);
  barrelShape.quadraticCurveTo(-bw, baseY + 0.0002, -bw + br, baseY + 0.0002);

  const barrelDepth = 0.0038;
  const barrelBevel = 0.0008;
  const barrelGeo = new THREE.ExtrudeGeometry(barrelShape, {
    depth: barrelDepth,
    bevelEnabled: true,
    bevelThickness: barrelBevel,
    bevelSize: 0.00055,
    bevelSegments: 3,
    curveSegments: 12
  });
  barrelGeo.translate(0, 0, -barrelDepth / 2);

  return mergeSimpleGeometries([paddleGeo, barrelGeo]);
}

/**
 * Physically faithful flexible 60° pantograph stainless steel mesh (Ref. R-INOX):
 * - Closed topology with zero dangling wire ends
 * - Exact cubic Bezier S-curves exiting vertical oval ferrules tangentially
 * - Real stamped stainless steel eyelet-end terminals (terminación ojales acero) on top & bottom edges
 * - Constant-length pantograph kinematics (pinched/gathered when relaxed -> 60° when tensioned)
 */
export function createFlexibleMeshNet(materials) {
  const group = new THREE.Group();
  group.name = 'FlexibleMeshNet';

  // --- 1. Build node grid metadata ---
  const rows = [];
  const interiorFerruleNodes = [];
  const eyeletEndNodes = [];

  for (let r = 0; r < TOTAL_FERRULE_ROWS; r++) {
    const isEven = r % 2 === 0;
    const isTopRow = r === TOTAL_FERRULE_ROWS - 1;
    const isBottomRow = r === 0;
    const isEyeletRow = isTopRow || isBottomRow;
    const count = isEven ? N_EVEN_COLS : N_ODD_COLS;
    const rowArr = [];
    const baseY = FRAME_CENTER_Y + (r - N_ROWS) * HALF_DH;

    for (let c = 0; c < count; c++) {
      const baseX = isEven
        ? (c - (N_EVEN_COLS - 1) / 2) * DIAMOND_W
        : (c - (N_ODD_COLS - 1) / 2) * DIAMOND_W;

      const isSideVertex = !isEven && (c === 0 || c === N_ODD_COLS - 1);
      const node = {
        r,
        c,
        isEven,
        isSideVertex,
        isEyeletEnd: isEyeletRow,
        eyeletDir: isTopRow ? +1 : isBottomRow ? -1 : 0,
        hasFerrule: !isSideVertex, // both oval ferrules and eyelet-ends clamp twin vertical cables
        baseX,
        baseY,
        x: baseX,
        y: baseY,
        z: 0,
        rotZ: 0,
        // Exact center of the punched circular hole on top (r=12) and bottom (r=0) eyelet-end terminals
        eyeletX: baseX,
        eyeletY: isTopRow
          ? baseY + EYELET_HOLE_OFFSET
          : isBottomRow
            ? baseY - EYELET_HOLE_OFFSET
            : baseY,
        eyeletZ: 0
      };
      rowArr.push(node);

      if (isEyeletRow) {
        eyeletEndNodes.push(node);
      } else if (!isSideVertex) {
        interiorFerruleNodes.push(node);
      }
    }
    rows.push(rowArr);
  }

  // --- 2. Build 384 diagonal strand connections ---
  const strands = [];

  for (let r = 0; r < TOTAL_FERRULE_ROWS - 1; r++) {
    const lowerRow = rows[r];
    const upperRow = rows[r + 1];
    const lowerIsEven = r % 2 === 0;

    if (lowerIsEven) {
      for (let c = 0; c < N_EVEN_COLS; c++) {
        const a = lowerRow[c];
        const bLeft = upperRow[c];
        const bRight = upperRow[c + 1];

        strands.push({
          a,
          b: bLeft,
          sideA: -1,
          sideB: bLeft.isSideVertex ? 0 : +1
        });
        strands.push({
          a,
          b: bRight,
          sideA: +1,
          sideB: bRight.isSideVertex ? 0 : -1
        });
      }
    } else {
      for (let c = 0; c < N_ODD_COLS; c++) {
        const a = lowerRow[c];
        if (c > 0) {
          strands.push({
            a,
            b: upperRow[c - 1],
            sideA: a.isSideVertex ? 0 : -1,
            sideB: +1
          });
        }
        if (c < N_EVEN_COLS) {
          strands.push({
            a,
            b: upperRow[c],
            sideA: a.isSideVertex ? 0 : +1,
            sideB: -1
          });
        }
      }
    }
  }

  // --- 3. Pre-allocate ONE merged dynamic BufferGeometry for all 384 diagonal strands ---
  const STRAND_SEGS = 9;
  const RADIAL_SEGS = 6;
  const RING_VERTS = RADIAL_SEGS + 1;

  const totalVerts = strands.length * (STRAND_SEGS + 1) * RING_VERTS;
  const totalIndices = strands.length * STRAND_SEGS * RADIAL_SEGS * 6;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;
  for (let t = 0; t < strands.length; t++) {
    const baseVertex = vCursor;
    for (let s = 0; s <= STRAND_SEGS; s++) {
      const vCoord = s / STRAND_SEGS;
      for (let k = 0; k <= RADIAL_SEGS; k++) {
        const uCoord = k / RADIAL_SEGS;
        // u along the strand, v around it (same convention as the 7×7 strand maps of the perimeter cable)
        const uvIdx = vCursor * 2;
        uvs[uvIdx] = vCoord;
        uvs[uvIdx + 1] = uCoord;
        vCursor++;
      }
    }
    for (let s = 0; s < STRAND_SEGS; s++) {
      for (let k = 0; k < RADIAL_SEGS; k++) {
        const a = baseVertex + s * RING_VERTS + k;
        const b = baseVertex + (s + 1) * RING_VERTS + k;
        const c = baseVertex + (s + 1) * RING_VERTS + (k + 1);
        const d = baseVertex + s * RING_VERTS + (k + 1);
        indices[iCursor++] = a;
        indices[iCursor++] = b;
        indices[iCursor++] = d;
        indices[iCursor++] = b;
        indices[iCursor++] = c;
        indices[iCursor++] = d;
      }
    }
  }

  const wireGeometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);

  wireGeometry.setAttribute('position', posAttr);
  wireGeometry.setAttribute('normal', normAttr);
  wireGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  wireGeometry.setIndex(new THREE.BufferAttribute(indices, 1));

  // 7×7 braided look (texture only): one tile = one lay ≈ 7 × cable Ø, tiled along each diagonal strand
  const STRAND_LEN = Math.hypot(DIAMOND_W / 2, HALF_DH);
  const LAY_LENGTH = 7 * 2 * CABLE_R;
  const wireMat = makeStrandMaterial(materials.meshCable, createStrandTextures(), STRAND_LEN / LAY_LENGTH);
  const wireMesh = new THREE.Mesh(wireGeometry, wireMat);
  wireMesh.castShadow = true;
  wireMesh.receiveShadow = true;
  wireMesh.frustumCulled = false;
  group.add(wireMesh);

  // --- 4. InstancedMesh for all 170 interior oval ferrules ---
  const ferruleGeo = createOvalFerruleGeometry();
  const ferruleInstanced = new THREE.InstancedMesh(
    ferruleGeo,
    materials.ferruleSteel,
    interiorFerruleNodes.length
  );
  ferruleInstanced.castShadow = true;
  ferruleInstanced.receiveShadow = true;
  ferruleInstanced.frustumCulled = false;
  group.add(ferruleInstanced);

  // --- 5. InstancedMesh for all 32 stamped stainless steel eyelet-end terminals (16 top + 16 bottom) ---
  const eyeletEndGeo = createEyeletEndGeometry();
  const eyeletEndInstanced = new THREE.InstancedMesh(
    eyeletEndGeo,
    materials.eyeletEndSteel,
    eyeletEndNodes.length
  );
  eyeletEndInstanced.castShadow = true;
  eyeletEndInstanced.receiveShadow = true;
  eyeletEndInstanced.frustumCulled = false;
  group.add(eyeletEndInstanced);

  // Pre-compute unit circle cos/sin for zero-allocation tube extrusion
  const ringCos = new Float32Array(RING_VERTS);
  const ringSin = new Float32Array(RING_VERTS);
  for (let k = 0; k <= RADIAL_SEGS; k++) {
    const ang = (k / RADIAL_SEGS) * Math.PI * 2;
    ringCos[k] = Math.cos(ang);
    ringSin[k] = Math.sin(ang);
  }

  const dummyMatrix = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3(1, 1, 1);
  const zAxis = new THREE.Vector3(0, 0, 1);

  const state = {
    spread: 1.0,
    pinch: 0.0,
    sagZ: 0.0,
    dirty: true
  };

  let lastSpread = -1;
  let lastPinch = -1;
  let lastSagZ = -1;

  function updateNodes(spread, pinch, sagZ) {
    for (let r = 0; r < TOTAL_FERRULE_ROWS; r++) {
      const v = (r / (TOTAL_FERRULE_ROWS - 1)) * 2 - 1;
      const centerBell = Math.cos(v * Math.PI * 0.5);

      const isCornerRow = r <= 1 || r >= TOTAL_FERRULE_ROWS - 2;
      const pinchFalloff = isCornerRow ? 0.0 : Math.pow(Math.max(0, centerBell), 2.1);
      const cornerAlpha = (16 + 14 * spread) * (Math.PI / 180);
      const centerAlpha = (6.5 + 23.5 * (1 - pinch) * spread) * (Math.PI / 180);
      const localAlpha = cornerAlpha - (cornerAlpha - centerAlpha) * pinchFalloff;

      const scaleX = 2.0 * Math.sin(localAlpha);
      const vertScale = 0.89 + 0.11 * spread;

      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const node = row[c];
        const uNorm = node.baseX / ((N_EVEN_COLS * DIAMOND_W) / 2);
        const unanchoredEdgePull = (1 - spread) * 0.032 * (uNorm * uNorm);

        node.x = node.baseX * scaleX;
        node.y =
          FRAME_CENTER_Y +
          (node.baseY - FRAME_CENTER_Y) * vertScale -
          Math.sign(v) * unanchoredEdgePull;

        const drape =
          sagZ *
          (0.032 * pinchFalloff * (1.0 - 0.35 * uNorm * uNorm) +
            0.010 * Math.sin(uNorm * Math.PI * 2.5) * pinchFalloff);
        node.z = drape;
      }
    }

    for (let r = 0; r < TOTAL_FERRULE_ROWS; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const node = row[c];

        let dx = 0;
        let dy = 1;
        if (r > 0 && r < TOTAL_FERRULE_ROWS - 1) {
          const prevRow = rows[r - 1];
          const nextRow = rows[r + 1];
          const idxPrev = Math.min(c, prevRow.length - 1);
          const idxNext = Math.min(c, nextRow.length - 1);
          dx = nextRow[idxNext].x - prevRow[idxPrev].x;
          dy = nextRow[idxNext].y - prevRow[idxPrev].y;
        } else if (r === TOTAL_FERRULE_ROWS - 1) {
          const prevRow = rows[r - 1];
          const midX = 0.5 * (prevRow[c].x + prevRow[c + 1].x);
          const midY = 0.5 * (prevRow[c].y + prevRow[c + 1].y);
          dx = node.x - midX;
          dy = node.y - midY;
        } else {
          const nextRow = rows[r + 1];
          const midX = 0.5 * (nextRow[c].x + nextRow[c + 1].x);
          const midY = 0.5 * (nextRow[c].y + nextRow[c + 1].y);
          dx = midX - node.x;
          dy = midY - node.y;
        }

        node.rotZ = Math.atan2(-dx, Math.max(0.0001, dy));

        // Exact world coordinates of the punched circular hole center
        if (node.isEyeletEnd) {
          const tx = -Math.sin(node.rotZ);
          const ty = Math.cos(node.rotZ);
          node.eyeletX = node.x + tx * EYELET_HOLE_OFFSET * node.eyeletDir;
          node.eyeletY = node.y + ty * EYELET_HOLE_OFFSET * node.eyeletDir;
          node.eyeletZ = node.z;
        }
      }
    }
  }

  function writeCubicTube(
    vStart,
    segs,
    p0x, p0y, p0z,
    p1x, p1y, p1z,
    p2x, p2y, p2z,
    p3x, p3y, p3z,
    radius
  ) {
    let vIdx = vStart;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;

      const b0 = omt2 * omt;
      const b1 = 3 * omt2 * t;
      const b2 = 3 * omt * t2;
      const b3 = t2 * t;

      const cx = b0 * p0x + b1 * p1x + b2 * p2x + b3 * p3x;
      const cy = b0 * p0y + b1 * p1y + b2 * p2y + b3 * p3y;
      const cz = b0 * p0z + b1 * p1z + b2 * p2z + b3 * p3z;

      const d0 = 3 * omt2;
      const d1 = 6 * omt * t;
      const d2 = 3 * t2;

      let tx = d0 * (p1x - p0x) + d1 * (p2x - p1x) + d2 * (p3x - p2x);
      let ty = d0 * (p1y - p0y) + d1 * (p2y - p1y) + d2 * (p3y - p2y);
      let tz = d0 * (p1z - p0z) + d1 * (p2z - p1z) + d2 * (p3z - p2z);

      const tLen = Math.hypot(tx, ty, tz) || 1e-6;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      let nx = ty;
      let ny = -tx;
      let nz = 0;
      const nLen = Math.hypot(nx, ny);
      if (nLen > 1e-5) {
        nx /= nLen;
        ny /= nLen;
      } else {
        nx = 1;
        ny = 0;
        nz = 0;
      }

      const bx = ty * nz - tz * ny;
      const by = tz * nx - tx * nz;
      const bz = tx * ny - ty * nx;

      for (let k = 0; k <= RADIAL_SEGS; k++) {
        const cs = ringCos[k];
        const sn = ringSin[k];

        const radNx = nx * cs + bx * sn;
        const radNy = ny * cs + by * sn;
        const radNz = nz * cs + bz * sn;

        const pOffset = vIdx * 3;
        positions[pOffset] = cx + radNx * radius;
        positions[pOffset + 1] = cy + radNy * radius;
        positions[pOffset + 2] = cz + radNz * radius;

        normals[pOffset] = radNx;
        normals[pOffset + 1] = radNy;
        normals[pOffset + 2] = radNz;
        vIdx++;
      }
    }
    return vIdx;
  }

  function update(force = false) {
    if (
      !force &&
      !state.dirty &&
      Math.abs(state.spread - lastSpread) < 1e-5 &&
      Math.abs(state.pinch - lastPinch) < 1e-5 &&
      Math.abs(state.sagZ - lastSagZ) < 1e-5
    ) {
      return;
    }

    lastSpread = state.spread;
    lastPinch = state.pinch;
    lastSagZ = state.sagZ;
    state.dirty = false;

    updateNodes(state.spread, state.pinch, state.sagZ);

    // 1. Update all 170 interior oval ferrules
    for (let i = 0; i < interiorFerruleNodes.length; i++) {
      const n = interiorFerruleNodes[i];
      dummyPos.set(n.x, n.y, n.z);
      dummyQuat.setFromAxisAngle(zAxis, n.rotZ);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      ferruleInstanced.setMatrixAt(i, dummyMatrix);
    }
    ferruleInstanced.instanceMatrix.needsUpdate = true;

    // 2. Update all 32 stamped eyelet-end terminals (top pointing +Y, bottom rotated PI pointing -Y)
    for (let i = 0; i < eyeletEndNodes.length; i++) {
      const n = eyeletEndNodes[i];
      dummyPos.set(n.x, n.y, n.z);
      const orientAngle = n.eyeletDir > 0 ? n.rotZ : n.rotZ + Math.PI;
      dummyQuat.setFromAxisAngle(zAxis, orientAngle);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      eyeletEndInstanced.setMatrixAt(i, dummyMatrix);
    }
    eyeletEndInstanced.instanceMatrix.needsUpdate = true;

    // 3. Update all 384 diagonal S-curve strands entering cleanly into ferrules & eyelet-end barrels
    const wireHalfOffset = 0.0016;
    const ferruleHalfLen = FERRULE_LEN * 0.44;
    let vIdx = 0;

    for (let s = 0; s < strands.length; s++) {
      const st = strands[s];
      const a = st.a;
      const b = st.b;

      const cosA = Math.cos(a.rotZ);
      const sinA = Math.sin(a.rotZ);
      const cosB = Math.cos(b.rotZ);
      const sinB = Math.sin(b.rotZ);

      const offA = st.sideA * wireHalfOffset;
      const extA = a.hasFerrule ? ferruleHalfLen : 0;
      const p0x = a.x + cosA * offA - sinA * extA;
      const p0y = a.y + sinA * offA + cosA * extA;
      const p0z = a.z;

      const offB = st.sideB * wireHalfOffset;
      const extB = b.hasFerrule ? ferruleHalfLen : 0;
      const p3x = b.x + cosB * offB + sinB * extB;
      const p3y = b.y + sinB * offB - cosB * extB;
      const p3z = b.z;

      const chord = Math.hypot(p3x - p0x, p3y - p0y, p3z - p0z);
      const hA = a.hasFerrule ? chord * 0.24 : chord * 0.14;
      const hB = b.hasFerrule ? chord * 0.24 : chord * 0.14;

      const p1x = p0x - sinA * hA;
      const p1y = p0y + cosA * hA;
      const p1z = p0z + (p3z - p0z) * 0.25;

      const p2x = p3x + sinB * hB;
      const p2y = p3y - cosB * hB;
      const p2z = p3z - (p3z - p0z) * 0.25;

      vIdx = writeCubicTube(
        vIdx,
        STRAND_SEGS,
        p0x, p0y, p0z,
        p1x, p1y, p1z,
        p2x, p2y, p2z,
        p3x, p3y, p3z,
        CABLE_R
      );
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
  }

  /**
   * Exposes exact anchor points along all 4 perimeter sides:
   * - Top & bottom: EXACT center of the punched circular through-hole on each eyelet-end terminal!
   * - Left & right: side diamond vertices
   */
  function getPerimeterAnchors() {
    const top = rows[TOTAL_FERRULE_ROWS - 1].map((n) => ({
      node: n,
      getPos: () => new THREE.Vector3(n.eyeletX, n.eyeletY, n.eyeletZ)
    }));
    const bottom = rows[0].map((n) => ({
      node: n,
      getPos: () => new THREE.Vector3(n.eyeletX, n.eyeletY, n.eyeletZ)
    }));
    const left = [];
    const right = [];
    for (let r = 1; r < TOTAL_FERRULE_ROWS; r += 2) {
      const nl = rows[r][0];
      const nr = rows[r][N_ODD_COLS - 1];
      left.push({
        node: nl,
        getPos: () => new THREE.Vector3(nl.x + 0.004, nl.y, nl.z)
      });
      right.push({
        node: nr,
        getPos: () => new THREE.Vector3(nr.x - 0.004, nr.y, nr.z)
      });
    }
    return { top, bottom, left, right };
  }

  update(true);

  return {
    group,
    state,
    rows,
    update,
    getPerimeterAnchors
  };
}
