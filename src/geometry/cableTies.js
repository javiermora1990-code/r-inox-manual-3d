import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TOP_Y, BOTTOM_Y, LEFT_X, RIGHT_X, TUBE_R } from '../config.js';

// -----------------------------------------------------------------------------------------------
// Brida de nylon (tirraje) de 3,6 × 1,3 mm, dibujada en el plano YZ local de su soporte:
//   origen = eje del tubo · +Y local = hacia la malla · −Y local = exterior del marco · +Z = frente
//   X local = eje del tubo (ancho de la tira).
// La tira es UNA sola cinta continua: nace en el costado de la cabeza, abraza la cara exterior del
// tubo, baja tensa por delante, rodea el cruce de la malla (entre los dos hilos, bajo el casquillo o
// dentro del vértice lateral), sube por detrás, vuelve a rodear el tubo, entra en la ranura de la
// cabeza desde abajo y sale por arriba como cola dentada, que se curva hacia delante (como la tira
// sobrante de una brida real) en lugar de sobresalir recta del marco.
// -----------------------------------------------------------------------------------------------
const STRAP_W = 0.0036; // ancho de la tira
const STRAP_T = 0.0013; // grosor de la tira
const EDGE_R = 0.00042; // radio de los cantos redondeados de la tira
const STRAP_GAP = 0.00015; // aire entre la tira y el acero
const R_STRAP = TUBE_R + STRAP_T / 2 + STRAP_GAP; // radio del eje de la tira apoyada en el tubo
const HEAD_BASE = TUBE_R + STRAP_GAP; // distancia del eje del tubo a la base plana de la cabeza

// Cabeza (cierre de trinquete): bloque redondeado con ranura pasante y lengüeta interior
const HEAD_U = 0.0034; // semilongitud tangencial (a lo largo de la tira)
const HEAD_V = 0.0030; // semiancho axial
const HEAD_H = 0.0054; // altura radial
const HEAD_BEVEL = 0.00045;
const SLOT_U0 = -0.0016; // ranura: −1,6 … +1,0 mm (tira a un lado, lengüeta al otro)
const SLOT_U1 = 0.0010;
const SLOT_V = 0.0021;
const STRAP_IN_SLOT_U = -0.0009; // eje de la tira dentro de la ranura

// Posición de la cabeza en el tubo: ángulo φ desde el exterior (φ = 0) hacia el frente (φ = 90°).
const HEAD_PHI = THREE.MathUtils.degToRad(50);

// Cola sobrante: sale recta de la ranura y se arquea suavemente (curvatura natural del nylon) hacia el
// frente y afuera; corta y semicurva, para que no forme un «erizo» de pinchos rectos en los planos generales.
const TAIL_STRAIGHT = 0.0015;
const TAIL_CURL_R = 0.045; // radio de la curvatura natural de la cola
const TAIL_CURL_ANGLE = THREE.MathUtils.degToRad(38); // giro total de la cola hacia el frente
const TOOTH_PITCH = 0.0012;
const TOOTH_DEPTH = 0.00016; // profundidad de las ranuras transversales
const TOOTH_HALF_W = 0.0011; // los dientes quedan entre dos cantos laterales lisos

// Direcciones en el plano YZ local
const dirRad = (phi) => new THREE.Vector2(-Math.cos(phi), Math.sin(phi)); // radial (y, z)
const dirTan = (phi) => new THREE.Vector2(Math.sin(phi), Math.cos(phi)); // tangente (φ creciente)

/** Perfil de la tira: rectángulo de cantos redondeados en (ancho x, grosor n), sentido antihorario. */
function strapProfile() {
  const hw = STRAP_W / 2 - EDGE_R;
  const ht = STRAP_T / 2 - EDGE_R;
  const corners = [
    [hw, ht, 0],
    [-hw, ht, Math.PI / 2],
    [-hw, -ht, Math.PI],
    [hw, -ht, (3 * Math.PI) / 2]
  ];
  const pts = [];
  for (const [cx, cn, a0] of corners) {
    if (a0 === (3 * Math.PI) / 2) {
      // Cara dentada (−n): dos puntos interiores delimitan la ranura de los dientes entre los cantos
      pts.push([-TOOTH_HALF_W, -STRAP_T / 2, true], [TOOTH_HALF_W, -STRAP_T / 2, true]);
    }
    for (let k = 0; k <= 2; k++) {
      const a = a0 + (k / 2) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * EDGE_R, cn + Math.sin(a) * EDGE_R, false]);
    }
  }
  return pts; // 14 puntos
}
const PROFILE = strapProfile();

/**
 * Barre el perfil a lo largo de una polilínea plana (y, z) con atributos por anillo:
 *   widthScale (afilado de la punta) y tooth (hundimiento de la ranura dentada en la cara −n).
 */
function sweepStrap(rings) {
  const nP = PROFILE.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  let acc = 0;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const prev = rings[Math.max(0, i - 1)].p;
    const next = rings[Math.min(rings.length - 1, i + 1)].p;
    const t = new THREE.Vector2().subVectors(next, prev).normalize();
    const n = new THREE.Vector2(-t.y, t.x); // n = X × t (en el plano YZ)
    if (i > 0) acc += r.p.distanceTo(rings[i - 1].p);
    for (let k = 0; k <= nP; k++) {
      const [px, pn0, grooved] = PROFILE[k % nP];
      const pn = grooved ? pn0 + r.tooth : pn0;
      positions.push(px * r.widthScale, r.p.x + n.x * pn, r.p.y + n.y * pn);
      uvs.push(acc / 0.05, k / nP);
    }
  }
  const stride = nP + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < nP; k++) {
      const a = i * stride + k;
      const b = (i + 1) * stride + k;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // Tapa del extremo de la cola (corte en punta)
  const last = rings.length - 1;
  const capCenter = positions.length / 3;
  let cx = 0, cy = 0, cz = 0;
  for (let k = 0; k < nP; k++) {
    const j = (last * stride + k) * 3;
    cx += positions[j]; cy += positions[j + 1]; cz += positions[j + 2];
  }
  positions.push(cx / nP, cy / nP, cz / nP);
  uvs.push(0, 0);
  for (let k = 0; k < nP; k++) indices.push(last * stride + k + 1, last * stride + k, capCenter);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Puntos de un arco del tubo (radio R_STRAP) entre φa y φb, con paso máximo de 4°. */
function tubeArc(out, phiA, phiB) {
  const steps = Math.max(2, Math.ceil(Math.abs(phiB - phiA) / THREE.MathUtils.degToRad(4)));
  for (let i = 0; i <= steps; i++) {
    const phi = phiA + ((phiB - phiA) * i) / steps;
    out.push(dirRad(phi).multiplyScalar(R_STRAP));
  }
}

/** Recta con subdivisiones cada ~4 mm (sombras y deformación de escala limpias). */
function line(out, a, b, skipFirst = true) {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.004));
  for (let i = skipFirst ? 1 : 0; i <= n; i++) out.push(a.clone().lerp(b, i / n));
}

/**
 * Trayectoria completa de la tira (polilínea plana) para un cruce a `crotchY` del eje del tubo,
 * rodeado con un radio `crotchR`. Devuelve los anillos con afilado y dientes.
 */
function buildStrapRings(crotchY, crotchR) {
  const radial = dirRad(HEAD_PHI);
  const tangent = dirTan(HEAD_PHI);
  const headPt = (u, w) =>
    radial.clone().multiplyScalar(HEAD_BASE + w).addScaledVector(tangent, u);

  // Tangentes exteriores (correa entre dos poleas): tubo (R_STRAP) y cruce (crotchR a crotchY)
  const ny = (R_STRAP - crotchR) / crotchY;
  const nz = Math.sqrt(1 - ny * ny);
  const phiT = Math.acos(-ny); // punto de tangencia sobre el tubo (frente: +φT, detrás: −φT)
  const gamma0 = Math.atan2(nz, ny);

  const loop = [];
  // 1. Tramo unido a la cabeza (empieza oculto dentro de ella) → arco frontal del tubo
  loop.push(headPt(1.6 * 0.001, STRAP_T / 2), headPt(HEAD_U * 0.85, STRAP_T / 2));
  tubeArc(loop, HEAD_PHI + (HEAD_U + 0.0007) / R_STRAP, phiT);
  // 2. Pata delantera tensa hasta el cruce
  const frontLegEnd = new THREE.Vector2(crotchY + crotchR * ny, crotchR * nz);
  line(loop, loop[loop.length - 1].clone(), frontLegEnd);
  // 3. Vuelta alrededor del cruce (de delante a detrás por el lado de la malla)
  const uSteps = 14;
  for (let i = 1; i <= uSteps; i++) {
    const g = gamma0 - (2 * gamma0 * i) / uSteps;
    loop.push(new THREE.Vector2(crotchY + crotchR * Math.cos(g), crotchR * Math.sin(g)));
  }
  // 4. Pata trasera hasta el tubo y arco por la cara exterior hasta la cabeza
  const backTangent = dirRad(-phiT).multiplyScalar(R_STRAP);
  line(loop, loop[loop.length - 1].clone(), backTangent);
  loop.pop();
  const phiEntry = HEAD_PHI - (HEAD_U + 0.0012) / R_STRAP;
  tubeArc(loop, -phiT, phiEntry);
  // 5. Doblez de 90° hacia la ranura (Bézier cuadrática) y paso por la cabeza
  const p0 = loop[loop.length - 1].clone();
  const pc = headPt(STRAP_IN_SLOT_U, STRAP_T / 2);
  const p2 = headPt(STRAP_IN_SLOT_U, 0.0024);
  for (let i = 1; i <= 8; i++) {
    const s = i / 8;
    const a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
    loop.push(new THREE.Vector2(
      p0.x * a + pc.x * b + p2.x * c,
      p0.y * a + pc.y * b + p2.y * c
    ));
  }
  const headTop = headPt(STRAP_IN_SLOT_U, HEAD_H);
  line(loop, p2, headTop);

  const rings = loop.map((p) => ({ p, widthScale: 1, tooth: 0 }));

  // 6. Cola dentada: tramo recto a la salida de la ranura y arco suave de curvatura constante hacia
  //    el frente (+φ); termina en punta afilada.
  const raw = [headTop.clone()];
  const exitPt = headPt(STRAP_IN_SLOT_U, HEAD_H + TAIL_STRAIGHT);
  raw.push(exitPt.clone());
  const curlCenter = exitPt.clone().addScaledVector(tangent, TAIL_CURL_R);
  for (let i = 1; i <= 40; i++) {
    const th = HEAD_PHI + (TAIL_CURL_ANGLE * i) / 40;
    raw.push(curlCenter.clone().addScaledVector(dirTan(th), -TAIL_CURL_R));
  }
  // Remuestreo uniforme (paso de los dientes constante)
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + raw[i].distanceTo(raw[i - 1]));
  const total = cum[cum.length - 1];
  const tail = [];
  const TAIL_DS = 0.0003;
  const nTail = Math.ceil(total / TAIL_DS);
  let seg = 1;
  for (let i = 1; i <= nTail; i++) {
    const s = (i / nTail) * total;
    while (seg < raw.length - 1 && cum[seg] < s) seg++;
    const f = (s - cum[seg - 1]) / Math.max(1e-9, cum[seg] - cum[seg - 1]);
    const p = raw[seg - 1].clone().lerp(raw[seg], f);
    const fromEnd = total - s;
    const widthScale = fromEnd < 0.005 ? 0.55 + 0.45 * (fromEnd / 0.005) : 1;
    const toothOn = s > 0.0008 && fromEnd > 0.0035 && (s / TOOTH_PITCH) % 1 < 0.5;
    tail.push({ p, widthScale, tooth: toothOn ? TOOTH_DEPTH : 0 });
  }
  return rings.concat(tail);
}

/** Cabeza con ranura (extrusión biselada) + lengüeta del trinquete dentro de la ranura. */
function buildHeadGeometry() {
  const shape = new THREE.Shape();
  const hu = HEAD_U - HEAD_BEVEL;
  const hv = HEAD_V - HEAD_BEVEL;
  const rc = 0.0009;
  // Shape: x = axial (v), y = tangencial (u)
  shape.moveTo(-hv + rc, -hu);
  shape.lineTo(hv - rc, -hu);
  shape.quadraticCurveTo(hv, -hu, hv, -hu + rc);
  shape.lineTo(hv, hu - rc);
  shape.quadraticCurveTo(hv, hu, hv - rc, hu);
  shape.lineTo(-hv + rc, hu);
  shape.quadraticCurveTo(-hv, hu, -hv, hu - rc);
  shape.lineTo(-hv, -hu + rc);
  shape.quadraticCurveTo(-hv, -hu, -hv + rc, -hu);
  const hole = new THREE.Path();
  // El bisel invade el hueco en HEAD_BEVEL: se agranda el contorno para que la ranura útil sea la nominal
  const sv = SLOT_V + HEAD_BEVEL;
  const s0 = SLOT_U0 - HEAD_BEVEL;
  const s1 = SLOT_U1 + HEAD_BEVEL;
  hole.moveTo(-sv, s0);
  hole.lineTo(-sv, s1);
  hole.lineTo(sv, s1);
  hole.lineTo(sv, s0);
  hole.lineTo(-sv, s0);
  shape.holes.push(hole);

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: HEAD_H - 2 * HEAD_BEVEL,
    bevelEnabled: true,
    bevelThickness: HEAD_BEVEL,
    bevelSize: HEAD_BEVEL,
    bevelSegments: 2,
    curveSegments: 3
  });
  body.translate(0, 0, HEAD_BEVEL); // base en w = 0, techo en w = HEAD_H

  // Lengüeta (trinquete) hundida 0,8 mm bajo el techo, al lado opuesto de la tira
  const pawl = new THREE.BoxGeometry(2 * SLOT_V * 0.9, SLOT_U1 - 0.00005 - (STRAP_IN_SLOT_U + STRAP_T / 2 + 0.00015), HEAD_H - 1.6 * 0.001);
  pawl.translate(0, (SLOT_U1 - 0.00005 + STRAP_IN_SLOT_U + STRAP_T / 2 + 0.00015) / 2, 0.0008 + (HEAD_H - 0.0016) / 2);

  const merged = mergeGeometries([body.index ? body.toNonIndexed() : body, pawl.toNonIndexed()]);
  body.dispose();
  pawl.dispose();

  // Ejes de la cabeza → espacio local de la brida: x→axial(X), y→tangente, z→radial
  const radial = dirRad(HEAD_PHI);
  const tangent = dirTan(HEAD_PHI);
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, tangent.x, tangent.y),
    new THREE.Vector3(0, radial.x, radial.y)
  );
  m.setPosition(0, radial.x * HEAD_BASE, radial.y * HEAD_BASE);
  merged.applyMatrix4(m);
  return merged;
}

const geometryCache = new Map();
/** Geometría compartida por todas las bridas con el mismo cruce (ojales arriba/abajo, vértices laterales). */
function getTieGeometry(crotchY, crotchR) {
  const key = `${crotchY.toFixed(5)}|${crotchR.toFixed(5)}`;
  if (!geometryCache.has(key)) {
    const strap = sweepStrap(buildStrapRings(crotchY, crotchR));
    const head = buildHeadGeometry();
    const g = mergeGeometries([strap, head]);
    strap.dispose();
    head.dispose();
    g.computeBoundingSphere();
    geometryCache.set(key, g);
  }
  return geometryCache.get(key);
}

function buildSingleTieMesh(materials, crotchY, crotchR) {
  const mesh = new THREE.Mesh(getTieGeometry(crotchY, crotchR), materials.cableTie);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Cruce de la malla rodeado por la brida (distancias medidas desde el nudo de la malla, hacia dentro):
// - Ojal (arriba/abajo): 11,5 mm bajo el nudo, donde los dos hilos que salen del casquillo ya se han
//   separado lo bastante para dejar pasar la tira entre ellos (sin tocar el casquillo ni los hilos).
// - Vértice lateral: 5,4 mm dentro de la «V», por detrás del punto por donde luego pasa el cable perimetral.
const EYELET_CROTCH = 0.0115;
const EYELET_CROTCH_R = 0.0028;
const SIDE_CROTCH = 0.0054;
const SIDE_CROTCH_R = 0.0035;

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
    let crotchY;
    let crotchR;

    if (side === 'top') {
      anchor = anchors.top[anchorIdx];
      tubePos = new THREE.Vector3(anchor.node.baseX, TOP_Y, 0);
      rotZ = Math.PI;
      crotchY = TOP_Y - anchor.node.baseY + EYELET_CROTCH;
      crotchR = EYELET_CROTCH_R;
    } else if (side === 'bottom') {
      anchor = anchors.bottom[anchorIdx];
      tubePos = new THREE.Vector3(anchor.node.baseX, BOTTOM_Y, 0);
      rotZ = 0;
      crotchY = anchor.node.baseY - BOTTOM_Y + EYELET_CROTCH;
      crotchR = EYELET_CROTCH_R;
    } else if (side === 'left') {
      anchor = anchors.left[anchorIdx];
      tubePos = new THREE.Vector3(LEFT_X, anchor.node.baseY, 0);
      rotZ = -Math.PI / 2;
      crotchY = anchor.node.baseX - LEFT_X + SIDE_CROTCH;
      crotchR = SIDE_CROTCH_R;
    } else {
      anchor = anchors.right[anchorIdx];
      tubePos = new THREE.Vector3(RIGHT_X, anchor.node.baseY, 0);
      rotZ = Math.PI / 2;
      crotchY = RIGHT_X - anchor.node.baseX + SIDE_CROTCH;
      crotchR = SIDE_CROTCH_R;
    }

    const holder = new THREE.Group();
    holder.position.copy(tubePos);
    holder.rotation.z = rotZ;

    const mesh = buildSingleTieMesh(materials, crotchY, crotchR);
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
