import * as THREE from 'three';

/**
 * Builds a stylized industrial cable cutter (cizalla) matching Manual Page 6:
 * - Forged dark steel shear head with parrot-beak cutting jaws
 * - Central stainless pivot bolt
 * - Ergonomic curved red handles with dark grip collars
 *
 * Local origin (0, 0, 0) = EXACT cutting blade contact point!
 * Handles extend toward -Y/+X so positioning the cutter at the ferrule bottom
 * brings the jaws cleanly up to cut flush against the closing ferrule.
 */
export function createCableCutter(materials) {
  const group = new THREE.Group();
  group.name = 'CableCutter';

  // Pivot sits 2.2 cm below the cutting contact point (0, 0, 0)
  const pivotY = -0.022;
  const pivotGroup = new THREE.Group();
  pivotGroup.position.set(0, pivotY, 0);
  group.add(pivotGroup);

  function buildHalfArm(sideSign) {
    // sideSign: -1 (left arm) or +1 (right arm)
    const arm = new THREE.Group();

    // 1. Curved parrot-beak steel jaw extending UP from pivot (0,0) to cutting point (0, +0.022)
    const jawShape = new THREE.Shape();
    jawShape.moveTo(0, -0.012);
    jawShape.lineTo(sideSign * 0.015, -0.008);
    jawShape.quadraticCurveTo(sideSign * 0.022, 0.014, sideSign * 0.005, 0.032);
    jawShape.lineTo(sideSign * -0.002, 0.026);
    // Concave parrot-beak cutting edge
    jawShape.quadraticCurveTo(sideSign * 0.006, 0.016, 0, 0.004);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.0055,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2
    });
    // Offset half-blades slightly in Z so they shear past each other like real bypass cable shears!
    jawGeo.translate(0, 0, sideSign > 0 ? 0.0003 : -0.0058);

    const jawMesh = new THREE.Mesh(jawGeo, materials.cutterSteel);
    jawMesh.castShadow = true;
    arm.add(jawMesh);

    // Bright ground cutting edge accent
    const edgeGeo = new THREE.BoxGeometry(0.0018, 0.015, 0.0015);
    const edgeMesh = new THREE.Mesh(edgeGeo, materials.cutterBladeEdge);
    edgeMesh.position.set(sideSign * 0.002, 0.018, sideSign * 0.0012);
    edgeMesh.rotation.z = sideSign * 0.18;
    arm.add(edgeMesh);

    // 2. Forged tang connecting pivot down into red handle
    const tangCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * 0.003, -0.006, sideSign * 0.0025),
      new THREE.Vector3(sideSign * 0.013, -0.038, sideSign * 0.002),
      new THREE.Vector3(sideSign * 0.022, -0.068, 0)
    ]);
    const tangGeo = new THREE.TubeGeometry(tangCurve, 12, 0.0048, 8, false);
    const tangMesh = new THREE.Mesh(tangGeo, materials.cutterSteel);
    tangMesh.castShadow = true;
    arm.add(tangMesh);

    // 3. Ergonomic red dipped handle (curves gracefully outward and back inward)
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * 0.021, -0.064, 0),
      new THREE.Vector3(sideSign * 0.036, -0.115, 0),
      new THREE.Vector3(sideSign * 0.039, -0.172, 0),
      new THREE.Vector3(sideSign * 0.030, -0.218, 0)
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 24, 0.0082, 12, false);
    const handleMesh = new THREE.Mesh(handleGeo, materials.cutterHandleRed);
    handleMesh.castShadow = true;
    arm.add(handleMesh);

    // Rounded red handle end cap
    const capGeo = new THREE.SphereGeometry(0.0082, 10, 10);
    const capMesh = new THREE.Mesh(capGeo, materials.cutterHandleRed);
    capMesh.position.set(sideSign * 0.030, -0.218, 0);
    arm.add(capMesh);

    // Anti-slip black rubber collar near jaw guard
    const guardGeo = new THREE.TorusGeometry(0.0095, 0.0028, 8, 16);
    const guardMesh = new THREE.Mesh(guardGeo, materials.cutterGripDark);
    guardMesh.position.set(sideSign * 0.022, -0.068, 0);
    guardMesh.rotation.x = Math.PI / 2;
    guardMesh.rotation.y = sideSign * 0.25;
    arm.add(guardMesh);

    return arm;
  }

  const leftArm = buildHalfArm(-1);
  const rightArm = buildHalfArm(+1);
  pivotGroup.add(leftArm, rightArm);

  // Central stainless pivot bolt + washer
  const boltGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.016, 18);
  boltGeo.rotateX(Math.PI / 2);
  const boltMesh = new THREE.Mesh(boltGeo, materials.ferruleSteel);
  pivotGroup.add(boltMesh);

  const state = {
    openAmount: 0.45, // 0 = completely closed (cut!), 1 = wide open
    visible: false
  };

  function update() {
    group.visible = state.visible;
    const angle = state.openAmount * 0.42; // radians per arm
    leftArm.rotation.z = angle;
    rightArm.rotation.z = -angle;
  }

  update();

  return {
    group,
    state,
    update
  };
}
