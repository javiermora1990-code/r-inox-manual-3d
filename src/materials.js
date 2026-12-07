import * as THREE from 'three';

/**
 * Procedural 7x7 helical braided stainless steel wire bump + roughness maps
 * Gives crisp macro realism without external image dependencies.
 */
function createBraidedWireTextures() {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // 7-strand helical lay pattern
      const phase = (u * 7.0 + v * 14.0) * Math.PI * 2;
      const strand = 0.5 + 0.5 * Math.sin(phase);
      const ridge = Math.pow(strand, 0.65);

      // Fine secondary micro-wires inside each strand
      const subPhase = (u * 21.0 - v * 28.0) * Math.PI * 2;
      const sub = 0.5 + 0.5 * Math.sin(subPhase);

      const h = Math.min(255, Math.max(0, Math.round((ridge * 0.8 + sub * 0.2) * 255)));
      // Grooves slightly rougher, crowns shinier
      const rough = Math.min(255, Math.max(0, Math.round((0.18 + (1 - ridge) * 0.24) * 255)));

      const idx = (y * size + x) * 4;
      bImg.data[idx] = h;
      bImg.data[idx + 1] = h;
      bImg.data[idx + 2] = h;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 18);
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 18);
  roughnessMap.anisotropy = 8;

  return { bumpMap, roughnessMap };
}

/**
 * Procedural satin brushed stainless steel texture (100% seamlessly tiled across X and Y
 * so cylindrical tubes NEVER show a longitudinal seam line).
 */
function createBrushedMetalTextures() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4c4c4c';
  ctx.fillRect(0, 0, w, h);

  // Fine continuous directional grain wrapped seamlessly across both edges
  for (let i = 0; i < 3600; i++) {
    const y = Math.random() * h;
    const len = 60 + Math.random() * 220;
    const x = Math.random() * w;
    const lum = 58 + Math.floor(Math.random() * 54);
    ctx.strokeStyle = `rgba(${lum}, ${lum}, ${lum}, 0.22)`;
    ctx.lineWidth = 0.7 + Math.random() * 1.0;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();

    // Seamless horizontal wrap-around so x=0 and x=w match pixel-for-pixel
    if (x + len > w) {
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x + len - w, y);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2);
  map.anisotropy = 8;
  return map;
}

/**
 * High-key product-photography studio for PMREMGenerator (white cyclorama look).
 * Bright, seamless white dome + large white softboxes, plus matte BLACK flags so polished/brushed
 * AISI 316 gets crisp dark edges and clean highlights instead of reading as flat grey plastic:
 *  - horizontal tubes/wires (normals sweep the vertical plane) pick up the horizontal black bands,
 *  - vertical tubes/wires (normals sweep the horizontal plane) pick up the vertical side flags.
 * The dome gradient is continuous (no hard horizon), so horizontal tubes show no seam line.
 */
export function createStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();

  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 64;
  domeCanvas.height = 512;
  const dCtx = domeCanvas.getContext('2d');
  const grad = dCtx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#ffffff'); // ceiling
  grad.addColorStop(0.3, '#f1f3f5');
  grad.addColorStop(0.5, '#dfe3e7'); // soft, continuous horizon
  grad.addColorStop(0.7, '#b9c0c8'); // light-grey studio floor bounce
  grad.addColorStop(1.0, '#9aa2ab');
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, 64, 512);

  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  const domeGeo = new THREE.SphereGeometry(20, 32, 32);
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Feathered panel: radial falloff for softboxes (additive light), soft-edged rectangle for flags
  function panelTexture(fill, feather) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (feather === 'radial') {
      const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
      g.addColorStop(0.0, fill);
      g.addColorStop(0.55, fill);
      g.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    } else {
      // Rectangle with feathered edges: the reflected flag edge stays defined but never collapses to a
      // 1-px razor line on thin tubes (which shimmers / crawls with camera motion)
      ctx.filter = 'blur(22px)';
      ctx.fillStyle = fill;
      ctx.fillRect(40, 40, 176, 176);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function addPanel(w, h, fill, pos, lookAtPos, isFlag) {
    const mat = isFlag
      ? new THREE.MeshBasicMaterial({
          map: panelTexture(fill, 'rect'),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide
        })
      : new THREE.MeshBasicMaterial({
          map: panelTexture(fill, 'radial'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
    // Flags: the feathered texture only fills ~70 % of the quad, so the quad is enlarged to keep the dark area
    const k = isFlag ? 1.4 : 1;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), mat);
    panel.position.copy(pos);
    panel.lookAt(lookAtPos);
    panel.renderOrder = isFlag ? 2 : 1; // flags drawn over the softboxes
    envScene.add(panel);
  }

  const o = new THREE.Vector3(0, 0, 0);
  // --- White softboxes ---
  addPanel(18, 6, 'rgba(255,255,255,1.0)', new THREE.Vector3(0, 9.5, 4.0), o, false); // overhead strip
  addPanel(10, 9, 'rgba(255,255,255,0.85)', new THREE.Vector3(-8.5, 4.0, 8.0), o, false); // key, front-left
  addPanel(9, 8, 'rgba(250,252,255,0.6)', new THREE.Vector3(9.0, 2.5, 7.5), o, false); // fill, front-right
  addPanel(16, 6, 'rgba(255,255,255,0.9)', new THREE.Vector3(1.0, 6.5, -9.0), o, false); // back rim

  // --- Black flags (negative fill) ---
  // Low front band: dark lower edge on every horizontal tube and on the near-horizontal wires
  addPanel(30, 4.5, 'rgba(10,11,13,1.0)', new THREE.Vector3(0, -2.8, 12.5), o, true);
  // Tall side flags just off-axis: dark flanks on the vertical tubes and on the diagonal mesh wires
  addPanel(5.5, 18, 'rgba(10,11,13,1.0)', new THREE.Vector3(-12.0, 1.0, 5.0), o, true);
  addPanel(5.5, 18, 'rgba(10,11,13,1.0)', new THREE.Vector3(12.0, 1.0, 3.5), o, true);
  // Thin upper-back band between ceiling strip and rim box: a dark line on top of horizontal tubes
  addPanel(26, 2.2, 'rgba(14,15,18,0.95)', new THREE.Vector3(0, 11.0, -4.5), o, true);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Acero al carbono negro desgastado (cizalla). UV en metros (formas extruidas) → repeat alto.
 */
function createWornBlackSteelTextures() {
  const size = 512;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const colC = mk();
  const rouC = mk();
  const bmpC = mk();
  const col = colC.getContext('2d');
  const rou = rouC.getContext('2d');
  const bmp = bmpC.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // base
  col.fillStyle = '#26292d';
  col.fillRect(0, 0, size, size);
  rou.fillStyle = 'rgb(150,150,150)';
  rou.fillRect(0, 0, size, size);
  bmp.fillStyle = 'rgb(128,128,128)';
  bmp.fillRect(0, 0, size, size);

  // moteado de forja / pavonado irregular
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 6 + rnd() * 40;
    const d = rnd() < 0.5;
    const g = col.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, d ? 'rgba(8,9,11,0.22)' : 'rgba(70,74,80,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.fillRect(x - r, y - r, 2 * r, 2 * r);
    const gr = rou.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, d ? 'rgba(200,200,200,0.25)' : 'rgba(90,90,90,0.2)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    rou.fillStyle = gr;
    rou.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // grano fino
  const img = col.getImageData(0, 0, size, size);
  const bimg = bmp.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 14;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
    const bn = (rnd() - 0.5) * 40;
    bimg.data[i] += bn;
    bimg.data[i + 1] += bn;
    bimg.data[i + 2] += bn;
  }
  col.putImageData(img, 0, 0);
  bmp.putImageData(bimg, 0, 0);

  // rayado fino de lijado (casi paralelo)
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 30 + rnd() * 160;
    const a = 0.15 + (rnd() - 0.5) * 0.25;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    col.strokeStyle = `rgba(120,126,134,${0.05 + rnd() * 0.08})`;
    col.lineWidth = 0.6;
    col.beginPath();
    col.moveTo(x, y);
    col.lineTo(x2, y2);
    col.stroke();
  }
  // arañazos y roces de uso: acero desnudo más claro y más pulido
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 8 + rnd() * 60;
    const a = rnd() * Math.PI * 2;
    const cx = x + Math.cos(a + 0.6) * len * 0.4;
    const cy = y + Math.sin(a + 0.6) * len * 0.4;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    const w = 0.6 + rnd() * 1.4;
    const al = 0.18 + rnd() * 0.35;
    col.strokeStyle = `rgba(150,156,163,${al})`;
    col.lineWidth = w;
    col.beginPath();
    col.moveTo(x, y);
    col.quadraticCurveTo(cx, cy, x2, y2);
    col.stroke();
    rou.strokeStyle = `rgba(60,60,60,${al})`;
    rou.lineWidth = w;
    rou.beginPath();
    rou.moveTo(x, y);
    rou.quadraticCurveTo(cx, cy, x2, y2);
    rou.stroke();
    bmp.strokeStyle = 'rgba(70,70,70,0.6)';
    bmp.lineWidth = w;
    bmp.beginPath();
    bmp.moveTo(x, y);
    bmp.quadraticCurveTo(cx, cy, x2, y2);
    bmp.stroke();
  }
  // pequeñas zonas de pavonado gastado (roce)
  for (let i = 0; i < 18; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 10 + rnd() * 26;
    const g = col.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(105,110,116,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  const toTex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(14, 14); // UV de las formas en metros: 1 baldosa ≈ 7 cm
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: toTex(colC, true), roughnessMap: toTex(rouC, false), bumpMap: toTex(bmpC, false) };
}

export function createMaterials() {
  const wireTex = createBraidedWireTextures();
  const brushedMap = createBrushedMetalTextures();

  // Spiral cable gets higher longitudinal repeat because it's ~6 m long
  const spiralBump = wireTex.bumpMap.clone();
  spiralBump.needsUpdate = true;
  spiralBump.repeat.set(2, 260);

  const spiralRough = wireTex.roughnessMap.clone();
  spiralRough.needsUpdate = true;
  spiralRough.repeat.set(2, 260);

  // Marco tubular: Acero inoxidable cepillado satinado (metalness 0.9, roughness 0.28)
  const frameSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dfe4e9'),
    metalness: 0.95,
    // Uniform roughness (no roughnessMap): the random brushed-grain rows varied the roughness along the
    // tube and made the reflected edge of the black flags wobble while the camera moves.
    roughness: 0.2,
    bumpMap: brushedMap,
    bumpScale: 0.00035,
    envMapIntensity: 1.1
  });

  // Malla: Acero inoxidable AISI 316 (metalness 0.95, roughness 0.22)
  // (algo más claro que el cable perimetral, pero sin quemarse a blanco: el trenzado 7×7 tiene que leerse)
  const meshCable = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b8c2cc'),
    metalness: 0.88,
    roughness: 0.28,
    bumpMap: wireTex.bumpMap,
    bumpScale: 0.0009,
    roughnessMap: wireTex.roughnessMap,
    envMapIntensity: 1.15
  });

  // Cable perimetral: AISI 316. Tono base más oscuro y menos reflexión que la malla para que no se
  // queme a blanco con ACES y se lea (con su trenzado 7×7) sobre fondo blanco.
  const spiralCable = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#aab4bf'),
    metalness: 0.88,
    roughness: 0.3,
    bumpMap: spiralBump,
    bumpScale: 0.001,
    roughnessMap: spiralRough,
    envMapIntensity: 1.1
  });

  // Casquillos/férulas: ligeramente más mate (metalness 0.85, roughness 0.35)
  const ferruleSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#aeb7c2'),
    metalness: 0.85,
    roughness: 0.35,
    envMapIntensity: 1.15
  });

  // Terminaciones ojal acero (eyelet-end): acero inoxidable satinado estampado AISI 316
  const eyeletEndSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2dbe4'),
    metalness: 0.9,
    roughness: 0.25,
    envMapIntensity: 1.3
  });

  // Casquillo de cierre inferior (destaca limpiamente en Paso 5 y Paso 6)
  const closingFerrule = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bcc6d1'),
    metalness: 0.87,
    roughness: 0.3,
    envMapIntensity: 1.25
  });

  // Bridas temporales: nylon negro opaco, satinado (un leve clearcoat marca el volumen sobre fondos oscuros)
  const cableTie = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1a1b1d'),
    metalness: 0.0,
    roughness: 0.5,
    clearcoat: 0.3,
    clearcoatRoughness: 0.45,
    envMapIntensity: 1.0
  });

  // Cizalla (Paso 6): cabeza y ejes en acero al carbono negro (pavonado) con desgaste:
  // moteado de forja, rayado fino, arañazos y roces que dejan ver el acero; cantos más gastados
  const worn = createWornBlackSteelTextures();
  const cutterSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: worn.map,
    roughnessMap: worn.roughnessMap,
    bumpMap: worn.bumpMap,
    bumpScale: 0.6,
    metalness: 0.82,
    roughness: 1.0,
    envMapIntensity: 1.1
  });

  // Cantos y filo: acero desnudo por el uso
  const cutterBladeEdge = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6c7279'),
    metalness: 0.9,
    roughness: 0.36,
    envMapIntensity: 1.0
  });

  // Cuchilla trasera y ejes: el mismo acero negro, algo más oscuro
  const cutterBlackSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b9bcc0'),
    map: worn.map,
    roughnessMap: worn.roughnessMap,
    bumpMap: worn.bumpMap,
    bumpScale: 0.6,
    metalness: 0.78,
    roughness: 1.0,
    envMapIntensity: 1.0
  });

  const cutterHandleRed = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e3381c'),
    metalness: 0.0,
    roughness: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5
  });

  const cutterGripDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2a2d31'),
    metalness: 0.0,
    roughness: 0.78
  });

  // Estudio "infinito" blanco: piso gris muy claro que se funde radialmente con el fondo
  // (sin borde ni línea de horizonte visible). Sigue recibiendo sombras.
  // Lambert (purely diffuse): no grazing-angle specular glare from the rim lights in macro shots
  const studioFloor = new THREE.MeshLambertMaterial({
    color: new THREE.Color('#bfc4ca'),
    transparent: true,
    depthWrite: false
  });
  studioFloor.userData.fade = {
    center: { value: new THREE.Vector2(0, 0.15) },
    inner: { value: 1.1 },
    outer: { value: 4.2 }
  };
  studioFloor.onBeforeCompile = (shader) => {
    const fade = studioFloor.userData.fade;
    shader.uniforms.uFadeCenter = fade.center;
    shader.uniforms.uFadeInner = fade.inner;
    shader.uniforms.uFadeOuter = fade.outer;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorld;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFloorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFloorWorld;\nuniform vec2 uFadeCenter;\nuniform float uFadeInner;\nuniform float uFadeOuter;'
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float floorDist = length(vFloorWorld.xz - uFadeCenter);
        float floorFade = 1.0 - smoothstep(uFadeInner, uFadeOuter, floorDist);
        gl_FragColor.a *= floorFade * floorFade;`
      );
  };

  // Cotas técnicas: verde Systema Safety oscurecido para contraste sobre el estudio claro
  // (toneMapped: false → el color de marca sale exacto, sin el lavado del ACES)
  const dimensionLine = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#215f5c'),
    transparent: true,
    opacity: 0.95,
    depthTest: true,
    toneMapped: false
  });

  return {
    frameSteel,
    meshCable,
    spiralCable,
    ferruleSteel,
    eyeletEndSteel,
    closingFerrule,
    cableTie,
    cutterSteel,
    cutterBladeEdge,
    cutterBlackSteel,
    cutterHandleRed,
    cutterGripDark,
    studioFloor,
    dimensionLine
  };
}

/**
 * Distance-dependent "product contrast" for the steel (shared uniforms, tweakable live).
 * In the wide shots (camera 2–3.5 m away) the polished steel mostly mirrors the white studio and
 * melts into the light-grey backdrop. Past `near` metres the shaded colour is pushed through a contrast
 * curve (deeper mid-tones, highlights kept) so tubes and the 2 mm mesh read as a darker, crisp
 * graphic over the background. Under `near` (all close-ups) the material is untouched, so the 7×7 braid
 * and the satin highlights look exactly as before. The steel also ignores the depth fog, which
 * otherwise washes the far end of the Cierre shot.
 */
export const productContrast = {
  near: { value: 0.75 },
  far: { value: 2.3 },
  gamma: { value: 1.55 },
  gain: { value: 0.86 }
};

export function applyDistanceContrast(material, strength = 1) {
  if (material.userData.distanceContrast) return;
  material.userData.distanceContrast = { value: strength };
  material.fog = false;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (prev) prev(shader, renderer);
    shader.uniforms.uDcNear = productContrast.near;
    shader.uniforms.uDcFar = productContrast.far;
    shader.uniforms.uDcGamma = productContrast.gamma;
    shader.uniforms.uDcGain = productContrast.gain;
    shader.uniforms.uDcStrength = material.userData.distanceContrast;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uDcNear;\nuniform float uDcFar;\nuniform float uDcGamma;\nuniform float uDcGain;\nuniform float uDcStrength;'
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float dcMix = smoothstep( uDcNear, uDcFar, length( vViewPosition ) ) * uDcStrength;
          vec3 dcCurve = pow( max( outgoingLight, vec3( 0.0 ) ), vec3( uDcGamma ) ) * uDcGain;
          outgoingLight = mix( outgoingLight, dcCurve, dcMix );
        }
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => 'distanceContrast';
  material.needsUpdate = true;
}
