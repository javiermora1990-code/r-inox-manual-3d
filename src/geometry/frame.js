import * as THREE from 'three';
import {
  FRAME_W,
  FRAME_H,
  TUBE_R,
  FRAME_CENTER_Y,
  TOP_Y,
  BOTTOM_Y,
  LEFT_X,
  RIGHT_X
} from '../config.js';

const RADIAL_SEGS = 72;

/**
 * Straight Ø 42.4 mm tube whose two ends are cut at 45° (mitre / inglete).
 * Built along local +Y with length = centerline length; local +X is the side that
 * faces OUT of the frame, so the outer wall runs further into the corner than the inner wall.
 * End plane: y = ±(L/2 + x)  →  exact 45° cut through the centerline corner point.
 */
function createMiteredTubeGeometry(centerlineLength) {
  const half = centerlineLength / 2;
  const geo = new THREE.CylinderGeometry(TUBE_R, TUBE_R, centerlineLength, RADIAL_SEGS, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setY(i, y > 0 ? half + x : -(half + x));
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Very fine polished weld bead following the elliptical mitre seam.
 * The seam is an ellipse lying in the 45° bisector plane: semi-axis R·√2 along the
 * corner diagonal and R along Z.
 */
function createWeldSeam(material, cornerX, cornerY, signX, signY) {
  const bead = 0.0011;
  const geo = new THREE.TorusGeometry(TUBE_R, bead, 10, 128);
  geo.scale(Math.SQRT2, 1, 1);

  const diag = new THREE.Vector3(signX, signY, 0).normalize();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const normal = new THREE.Vector3().crossVectors(diag, zAxis);
  const basis = new THREE.Matrix4().makeBasis(diag, zAxis, normal);

  const mesh = new THREE.Mesh(geo, material);
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.position.set(cornerX, cornerY, 0);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the 1.50 m x 1.00 m stainless steel tubular railing frame (Ø 42.4 mm)
 * with four straight tubes mitre-cut at 45° and welded at the corners (as manufactured).
 */
export function createTubularFrame(materials) {
  const group = new THREE.Group();
  group.name = 'TubularFrame';

  const horizGeo = createMiteredTubeGeometry(FRAME_W);
  const vertGeo = createMiteredTubeGeometry(FRAME_H);

  // rotation.z maps local +X (outer side) to the outward direction of each bar
  const bars = [
    { geo: horizGeo, x: 0, y: TOP_Y, rz: Math.PI / 2 }, // top: outward +Y
    { geo: horizGeo, x: 0, y: BOTTOM_Y, rz: -Math.PI / 2 }, // bottom: outward -Y
    { geo: vertGeo, x: LEFT_X, y: FRAME_CENTER_Y, rz: Math.PI }, // left: outward -X
    { geo: vertGeo, x: RIGHT_X, y: FRAME_CENTER_Y, rz: 0 } // right: outward +X
  ];

  for (const b of bars) {
    const mesh = new THREE.Mesh(b.geo, materials.frameSteel);
    mesh.position.set(b.x, b.y, 0);
    mesh.rotation.z = b.rz;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Polished weld seams on the 4 mitred corners
  const weldMat = materials.frameSteel.clone();
  weldMat.roughness = 0.42;
  weldMat.color = new THREE.Color('#b9c1ca');
  weldMat.bumpMap = null;
  weldMat.roughnessMap = null;

  const corners = [
    { x: RIGHT_X, y: TOP_Y, sx: 1, sy: 1 },
    { x: LEFT_X, y: TOP_Y, sx: -1, sy: 1 },
    { x: LEFT_X, y: BOTTOM_Y, sx: -1, sy: -1 },
    { x: RIGHT_X, y: BOTTOM_Y, sx: 1, sy: -1 }
  ];
  for (const c of corners) {
    group.add(createWeldSeam(weldMat, c.x, c.y, c.sx, c.sy));
  }

  return group;
}
