import * as THREE from 'three';
import {
  FRAME_W,
  FRAME_H,
  FRAME_CENTER_Y,
  TOP_Y,
  BOTTOM_Y,
  LEFT_X,
  RIGHT_X,
  TUBE_R
} from '../config.js';

/**
 * Generates a crisp high-DPI canvas sprite pill for 3D architectural dimension callouts
 */
function createLabelSprite(text, accentColor = '#215f5c') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Rounded white pill, accent border, anthracite text (legible on the light studio)
  const padX = 24;
  const padY = 20;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;
  const r = 18;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.moveTo(padX + r, padY);
  ctx.lineTo(padX + w - r, padY);
  ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
  ctx.lineTo(padX + w, padY + h - r);
  ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
  ctx.lineTo(padX + r, padY + h);
  ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
  ctx.lineTo(padX, padY + r);
  ctx.quadraticCurveTo(padX, padY, padX + r, padY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1f262e';
  ctx.font = '600 40px "JetBrains Mono", "Inter", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    toneMapped: false, // pill keeps its exact white / anthracite / brand colours
    fog: false
  });
  const sprite = new THREE.Sprite(mat);
  return sprite;
}

function createArrowHead(material, dirVec) {
  const coneGeo = new THREE.ConeGeometry(0.009, 0.028, 12);
  const cone = new THREE.Mesh(coneGeo, material);
  const up = new THREE.Vector3(0, 1, 0);
  cone.quaternion.setFromUnitVectors(up, dirVec.clone().normalize());
  return cone;
}

/**
 * Animated 3D dimension callouts:
 * - Paso 1: Ancho (1,50 m) above top rail + Alto (1,00 m) beside left rail
 * - Paso 2: ½ Diamante uniform perimeter spacing callout near top-left corner
 */
export function createDimensionCallouts(materials) {
  const group = new THREE.Group();
  group.name = 'DimensionCallouts';

  // --- 1. Width dimension (1,50 m ANCHO) above top tube ---
  const widthGroup = new THREE.Group();
  const dimY = TOP_Y + TUBE_R + 0.11;
  const lineRad = 0.0022;

  const wBarGeo = new THREE.CylinderGeometry(lineRad, lineRad, FRAME_W, 8);
  const wBar = new THREE.Mesh(wBarGeo, materials.dimensionLine);
  wBar.rotation.z = Math.PI / 2;
  wBar.position.set(0, dimY, 0);
  widthGroup.add(wBar);

  // Witness ticks
  const tickGeo = new THREE.CylinderGeometry(lineRad * 0.75, lineRad * 0.75, 0.085, 8);
  const tickL = new THREE.Mesh(tickGeo, materials.dimensionLine);
  tickL.position.set(LEFT_X, dimY - 0.032, 0);
  const tickR = new THREE.Mesh(tickGeo, materials.dimensionLine);
  tickR.position.set(RIGHT_X, dimY - 0.032, 0);
  widthGroup.add(tickL, tickR);

  // Arrowheads
  const arrowWL = createArrowHead(materials.dimensionLine, new THREE.Vector3(-1, 0, 0));
  arrowWL.position.set(LEFT_X + 0.014, dimY, 0);
  const arrowWR = createArrowHead(materials.dimensionLine, new THREE.Vector3(1, 0, 0));
  arrowWR.position.set(RIGHT_X - 0.014, dimY, 0);
  widthGroup.add(arrowWL, arrowWR);

  const widthLabel = createLabelSprite('ANCHO · 1,50 m', '#215f5c');
  widthLabel.position.set(0, dimY + 0.068, 0.01);
  widthLabel.scale.set(0.38, 0.095, 1);
  widthGroup.add(widthLabel);
  group.add(widthGroup);

  // --- 2. Height dimension (1,00 m ALTO) beside left tube ---
  const heightGroup = new THREE.Group();
  const dimX = LEFT_X - TUBE_R - 0.12;

  const hBarGeo = new THREE.CylinderGeometry(lineRad, lineRad, FRAME_H, 8);
  const hBar = new THREE.Mesh(hBarGeo, materials.dimensionLine);
  hBar.position.set(dimX, FRAME_CENTER_Y, 0);
  heightGroup.add(hBar);

  const hTickT = new THREE.Mesh(tickGeo, materials.dimensionLine);
  hTickT.rotation.z = Math.PI / 2;
  hTickT.position.set(dimX + 0.032, TOP_Y, 0);
  const hTickB = new THREE.Mesh(tickGeo, materials.dimensionLine);
  hTickB.rotation.z = Math.PI / 2;
  hTickB.position.set(dimX + 0.032, BOTTOM_Y, 0);
  heightGroup.add(hTickT, hTickB);

  const arrowHT = createArrowHead(materials.dimensionLine, new THREE.Vector3(0, 1, 0));
  arrowHT.position.set(dimX, TOP_Y - 0.014, 0);
  const arrowHB = createArrowHead(materials.dimensionLine, new THREE.Vector3(0, -1, 0));
  arrowHB.position.set(dimX, BOTTOM_Y + 0.014, 0);
  heightGroup.add(arrowHT, arrowHB);

  const heightLabel = createLabelSprite('ALTO · 1,00 m', '#215f5c');
  heightLabel.position.set(dimX - 0.145, FRAME_CENTER_Y, 0.01);
  heightLabel.scale.set(0.35, 0.088, 1);
  heightGroup.add(heightLabel);
  group.add(heightGroup);

  const state = {
    frameDimProgress: 0, // 0..1 (Paso 1)
    gapCalloutProgress: 0 // kept only so the existing timeline tween stays valid (callout removed)
  };

  function update() {
    const fp = Math.max(0, Math.min(1, state.frameDimProgress));
    widthGroup.visible = fp > 0.01;
    heightGroup.visible = fp > 0.01;
    if (fp > 0.01) {
      wBar.scale.set(1, fp, 1);
      hBar.scale.set(1, fp, 1);
      materials.dimensionLine.opacity = fp * 0.92;
      widthLabel.material.opacity = fp;
      heightLabel.material.opacity = fp;
    }
  }

  update();

  return {
    group,
    state,
    update
  };
}
