import * as THREE from 'three';

/**
 * Cizalla corta-cables (Paso 6), modelada a partir de fotos de una cizalla real de 210 mm:
 * - Cabeza forjada de dos cuchillas "bypass" en capas, en acero al carbono negro algo desgastado (cantos y filo con el acero a la vista),
 *   ojo de corte redondo y punta en gancho (las cuchillas se cruzan al cerrar).
 * - Perno pivote de cabeza baja con ranura (arandela/tuerca en la cara opuesta).
 * - Ejes pavonados negros que entran en mangos bimateria: cuerpo rojo-naranja con guarda
 *   anti-deslizamiento acampanada hacia fuera, inserto gris antracita y remate redondeado.
 *
 * Contrato con el timeline:
 * - Origen local (0, 0, 0) = punto exacto donde se juntan las cuchillas al cerrar.
 * - Los mangos salen hacia -Y/+X (y algo hacia la cámara).
 * - state.openAmount: 0 = cerrada (corte), 1 = muy abierta.
 *
 * Sistema interno de la herramienta ("tool frame"):
 *   u = eje longitudinal (hacia los mangos), v = dirección de cierre, w = normal del plano de la cabeza.
 * Para cortar un cable vertical el plano de las cuchillas debe ser casi horizontal; se inclina 40°
 * hacia la cámara para que la cara de la cabeza se lea en el primer plano. La orientación se resuelve
 * para la pose de corte del timeline (rx 0.04, ry -0.14, rz 0.28): en ese instante el plano de corte
 * queda exactamente en esa inclinación en el mundo.
 */

// Pose del grupo en el instante del corte (src/timeline.js, Paso 6)
const CUT_POSE_EULER = new THREE.Euler(0.04, -0.14, 0.28);

const PLANE_TILT = THREE.MathUtils.degToRad(40); // plano de corte inclinado hacia la cámara
const HANDLE_YAW = THREE.MathUtils.degToRad(42); // mangos girados desde +X hacia la cámara/abajo

// Dimensiones (metros) de una cizalla de ~210 mm
const PIVOT_U = 0.029; // del punto de corte al perno
const PLATE_T = 0.0036; // espesor de cada cuchilla
const BEVEL = 0.0005;
// Las cuchillas quedan bajo el origen: la cara superior roza la base del casquillo (corte al ras)
const W_INTERFACE = -0.0058; // plano de cizallado entre las dos cuchillas
const W_CENTER = W_INTERFACE; // eje medio del paquete (ejes y mangos)

const EYE_R = 0.0085; // radio del ojo de corte
const BOSS_R = 0.0125; // disco de la articulación
const HANDLE_U0 = 0.05;
const HANDLE_U1 = 0.186;

const OPEN_ANGLE = 0.42; // rad por brazo con openAmount = 1

export function createCableCutter(materials) {
  const group = new THREE.Group();
  group.name = 'CableCutter';

  // --- Orientación interna resuelta para la pose de corte -------------------------------------
  const n = new THREE.Vector3(0, Math.cos(PLANE_TILT), Math.sin(PLANE_TILT)); // w (normal)
  const e1 = new THREE.Vector3(1, 0, 0);
  const e2 = new THREE.Vector3(0, -Math.sin(PLANE_TILT), Math.cos(PLANE_TILT)); // en el plano, hacia la cámara y abajo
  const u = e1.clone().multiplyScalar(Math.cos(HANDLE_YAW)).addScaledVector(e2, Math.sin(HANDLE_YAW)).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  const worldBasis = new THREE.Matrix4().makeBasis(u, v, n);
  const qWorld = new THREE.Quaternion().setFromRotationMatrix(worldBasis);
  const qCutPose = new THREE.Quaternion().setFromEuler(CUT_POSE_EULER);

  const toolRoot = new THREE.Group();
  toolRoot.quaternion.copy(qCutPose.invert().multiply(qWorld));
  group.add(toolRoot);

  const pivotGroup = new THREE.Group();
  pivotGroup.position.set(PIVOT_U, 0, 0);
  toolRoot.add(pivotGroup);

  const blackSteel = materials.cutterBlackSteel || materials.cutterGripDark;
  const plateMats = [materials.cutterSteel, materials.cutterBladeEdge];
  const backPlateMats = [blackSteel, materials.cutterBladeEdge];

  const leftArm = buildArm(+1); // cuchilla superior (cara visible), mandíbula hacia +v
  const rightArm = buildArm(-1); // cuchilla inferior, mandíbula hacia -v
  pivotGroup.add(leftArm, rightArm);

  // Perno pivote: cabeza baja con ranura sobre la cara superior, tuerca en la inferior
  const boltTopW = W_INTERFACE + PLATE_T;
  const boltHead = new THREE.Mesh(makeDisc(0.0068, 0.0011, 0.0004), materials.cutterBladeEdge);
  boltHead.position.z = boltTopW;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.0095, 0.0011, 0.0008), blackSteel);
  slot.position.z = boltTopW + 0.0011;
  slot.rotation.z = 0.6;
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.0016, 6), materials.cutterBladeEdge);
  nut.rotation.x = Math.PI / 2;
  nut.position.z = W_INTERFACE - PLATE_T - 0.0008;
  pivotGroup.add(boltHead, slot, nut);

  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  /**
   * Un brazo completo (cuchilla + disco + eje + mango). Coordenadas locales: perno en (0, 0),
   * punto de corte en (-PIVOT_U, 0). side = +1: mandíbula hacia +v, mango hacia -v (se cruzan en el perno).
   */
  function buildArm(side) {
    const arm = new THREE.Group();
    const s = side;
    const P = (x, y) => new THREE.Vector2(x, y * s);

    // 1. Cuchilla + disco de articulación (chapa en su capa)
    const ex = -PIVOT_U;
    const ey = -EYE_R; // centro del ojo bajo el punto de corte → la cuchilla envuelve el ojo por arriba
    const tipA = THREE.MathUtils.degToRad(162);
    const plate = new THREE.Shape();
    const eyePt = (a) => P(ex + EYE_R * Math.cos(a), ey + EYE_R * Math.sin(a));
    const p0 = eyePt(THREE.MathUtils.degToRad(-5));
    plate.moveTo(p0.x, p0.y);
    // filo cóncavo: arco del ojo hasta la punta en gancho
    const eyeSteps = 14;
    for (let i = 1; i <= eyeSteps; i++) {
      const a = THREE.MathUtils.degToRad(-5) + (tipA - THREE.MathUtils.degToRad(-5)) * (i / eyeSteps);
      const p = eyePt(a);
      plate.lineTo(p.x, p.y);
    }
    // lomo exterior redondeado de la mandíbula hasta el disco del perno
    const c1 = P(-0.0495, -0.0025);
    const c2 = P(-0.0475, 0.0175);
    const m1 = P(-0.0285, 0.0218);
    plate.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, m1.x, m1.y);
    const c3 = P(-0.0135, 0.0252);
    const c4 = P(-0.0035, 0.0168);
    const m2 = P(0.0045, BOSS_R * 0.93);
    plate.bezierCurveTo(c3.x, c3.y, c4.x, c4.y, m2.x, m2.y);
    // disco de la articulación (rodea el perno)
    const a0 = Math.atan2(BOSS_R * 0.93, 0.0045);
    const bossSteps = 14;
    for (let i = 1; i <= bossSteps; i++) {
      const a = a0 + (-Math.PI / 2 - a0) * (i / bossSteps);
      const p = P(BOSS_R * Math.cos(a), BOSS_R * Math.sin(a));
      plate.lineTo(p.x, p.y);
    }
    // contrafilo recto hasta el ojo
    const q1 = P(-0.0125, -0.0100);
    plate.quadraticCurveTo(q1.x, q1.y, p0.x, p0.y);

    const plateGeo = new THREE.ExtrudeGeometry(plate, {
      depth: PLATE_T - 2 * BEVEL,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 2,
      curveSegments: 10
    });
    const layerW = s > 0 ? W_INTERFACE + BEVEL : W_INTERFACE - PLATE_T + BEVEL;
    plateGeo.translate(0, 0, layerW);
    // Cuchilla delantera y trasera en acero negro (la trasera algo más oscura asoma por el ojo)
    arm.add(new THREE.Mesh(plateGeo, s > 0 ? plateMats : backPlateMats));

    // Filo rectificado brillante sobre la cara visible de la cuchilla superior
    if (s > 0) {
      const edge = new THREE.Shape();
      const ea0 = THREE.MathUtils.degToRad(10);
      const ea1 = THREE.MathUtils.degToRad(150);
      const ro = EYE_R + 0.0016;
      for (let i = 0; i <= 16; i++) {
        const a = ea0 + (ea1 - ea0) * (i / 16);
        const p = P(ex + ro * Math.cos(a), ey + ro * Math.sin(a));
        i === 0 ? edge.moveTo(p.x, p.y) : edge.lineTo(p.x, p.y);
      }
      for (let i = 16; i >= 0; i--) {
        const a = ea0 + (ea1 - ea0) * (i / 16);
        const p = P(ex + (EYE_R + 0.0002) * Math.cos(a), ey + (EYE_R + 0.0002) * Math.sin(a));
        edge.lineTo(p.x, p.y);
      }
      const edgeGeo = new THREE.ShapeGeometry(edge);
      edgeGeo.translate(0, 0, W_INTERFACE + PLATE_T + 0.00006);
      arm.add(new THREE.Mesh(edgeGeo, materials.cutterBladeEdge));
    }

    // 2. Eje pavonado (espesor completo) desde el disco hasta dentro del mango
    const shank = new THREE.Shape();
    const sp = [
      P(BOSS_R * 0.99, -0.0016),
      P(0.03, -0.0034),
      P(HANDLE_U0 + 0.012, -0.0062),
      P(HANDLE_U0 + 0.012, -0.0175),
      P(0.032, -0.0168),
      P(0.017, -0.0135),
      P(0.0035, -BOSS_R * 0.96)
    ];
    shank.moveTo(sp[0].x, sp[0].y);
    for (let i = 1; i < sp.length; i++) shank.lineTo(sp[i].x, sp[i].y);
    shank.closePath();
    const shankGeo = new THREE.ExtrudeGeometry(shank, {
      depth: 2 * PLATE_T - 2 * BEVEL,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL * 0.8,
      bevelSegments: 2
    });
    shankGeo.translate(0, 0, W_CENTER - PLATE_T + BEVEL);
    arm.add(new THREE.Mesh(shankGeo, blackSteel));

    // 3. Mango bimateria
    const handle = buildHandle(s);
    arm.add(new THREE.Mesh(handle.body, materials.cutterHandleRed));
    arm.add(new THREE.Mesh(handle.grip, materials.cutterGripDark));

    return arm;
  }

  /** Perfil del mango a lo largo de u (t = 0 guarda … 1 remate). Devuelve borde interior, ancho y grosor. */
  function handleProfile(t) {
    const len = HANDLE_U1 - HANDLE_U0;
    const uu = t * len;
    const inner = 0.0024 + 0.003 * t * t; // las puntas de los mangos se separan un poco
    const bow = 0.0028 * Math.sin(Math.PI * t); // ligera curva ergonómica
    // guarda acampanada hacia fuera (cara frontal casi recta, cae suave hacia la empuñadura)
    const guard = 0.0095 * (1 - THREE.MathUtils.smoothstep(t, 0.045, 0.17));
    // cintura en el centro y ligero ensanche en el remate
    const width = 0.0185 - 0.0022 * Math.sin(Math.PI * Math.min(1, t / 0.8)) + 0.0022 * THREE.MathUtils.smoothstep(t, 0.78, 0.95);
    let thick = 0.0071 + 0.0011 * (guard / 0.0095) + 0.0005 * THREE.MathUtils.smoothstep(t, 0.78, 0.95);
    let scale = 1;
    // remate redondeado (últimos 11 mm) y frente redondeado (primeros 4 mm)
    const endLen = 0.011;
    if (uu > len - endLen) {
      const x = (uu - (len - endLen)) / endLen;
      scale = Math.sqrt(Math.max(0, 1 - x * x));
    } else if (uu < 0.004) {
      const x = 1 - uu / 0.004;
      scale = 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - x * x));
    }
    return { inner: inner + bow, width: width + guard, thick, scale, guard };
  }

  function buildHandle(s) {
    const rings = 64;
    const seg = 28;
    const exp = 0.75; // superelipse: sección ovalada algo cuadrada, como el mango real
    const se = (c) => Math.sign(c) * Math.pow(Math.abs(c), exp);

    const bodyRings = [];
    const gripRings = [];
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const uPos = HANDLE_U0 + t * (HANDLE_U1 - HANDLE_U0);
      const p = handleProfile(t);
      const a = (p.width / 2) * p.scale;
      const b = p.thick * p.scale;
      const vc = -s * (p.inner + p.width / 2); // centro (lado opuesto a la mandíbula)
      const ring = [];
      for (let j = 0; j < seg; j++) {
        const phi = (j / seg) * Math.PI * 2;
        ring.push(new THREE.Vector3(uPos, vc + a * se(Math.cos(phi)), W_CENTER + b * se(Math.sin(phi))));
      }
      bodyRings.push(ring);

      // Inserto gris: cubre el lado exterior y gran parte de ambas caras; extremos redondeados
      const g0 = 0.2;
      const g1 = 0.84;
      if (t >= g0 - 1e-6 && t <= g1 + 1e-6) {
        const x = (t - g0) / (g1 - g0);
        const cover = THREE.MathUtils.degToRad(8 + 104 * Math.sqrt(Math.max(0, Math.sin(Math.PI * x))));
        const outDir = -s; // +cos(phi) apunta a +v; el exterior es -s
        const phiC = outDir > 0 ? 0 : Math.PI;
        const gr = [];
        const gs = 12;
        for (let k = 0; k <= gs; k++) {
          const phi = phiC - cover + (2 * cover * k) / gs;
          gr.push(new THREE.Vector3(uPos, vc + a * 1.045 * se(Math.cos(phi)), W_CENTER + b * 1.07 * se(Math.sin(phi))));
        }
        for (let k = gs; k >= 0; k--) {
          const phi = phiC - cover + (2 * cover * k) / gs;
          gr.push(new THREE.Vector3(uPos, vc + a * 0.97 * se(Math.cos(phi)), W_CENTER + b * 0.97 * se(Math.sin(phi))));
        }
        gripRings.push(gr);
      }
    }
    return { body: loft(bodyRings), grip: loft(gripRings) };
  }

  const state = {
    openAmount: 0.45, // 0 = cerrada (corte), 1 = muy abierta
    visible: false
  };

  function update() {
    group.visible = state.visible;
    const angle = THREE.MathUtils.clamp(state.openAmount, 0, 1) * OPEN_ANGLE;
    leftArm.rotation.z = -angle; // mandíbula superior sube (+v)
    rightArm.rotation.z = angle;
  }

  update();

  return {
    group,
    state,
    update
  };
}

/** Malla tubular cerrada a partir de anillos con el mismo número de puntos (tapas en abanico). */
function loft(rings) {
  const m = rings[0].length;
  const pos = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  const idx = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      const c = (i + 1) * m + j;
      const d = (i + 1) * m + ((j + 1) % m);
      idx.push(a, b, c, b, d, c); // normales hacia fuera
    }
  }
  // tapas
  const capCenter = (ring) => ring.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / ring.length);
  const c0 = capCenter(rings[0]);
  const c1 = capCenter(rings[rings.length - 1]);
  const i0 = pos.length / 3;
  pos.push(c0.x, c0.y, c0.z);
  const i1 = pos.length / 3;
  pos.push(c1.x, c1.y, c1.z);
  const last = (rings.length - 1) * m;
  for (let j = 0; j < m; j++) {
    const jn = (j + 1) % m;
    idx.push(i0, jn, j);
    idx.push(i1, last + j, last + jn);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Disco de cabeza baja con canto redondeado (perno). */
function makeDisc(r, h, round) {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(r, h - round),
    new THREE.Vector2(r - round * 0.6, h - round * 0.2),
    new THREE.Vector2(r - round * 1.6, h),
    new THREE.Vector2(0, h)
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateX(Math.PI / 2);
  return geo;
}
