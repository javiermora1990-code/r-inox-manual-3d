import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

/**
 * Soft "contact" shadow for the elevated frame (replaces the hard, offset key-light shadow on the floor).
 *
 * An orthographic camera on the floor looks straight up and renders the assembly as black with
 * alpha = closeness to the floor (so the bottom tube, 0.28 m up, is darkest and the top tube fades out).
 * The result is blurred twice into two layers laid on the floor:
 *  - core: tight and darker, right under the frame (it "sits" the frame on its shadow),
 *  - halo: very wide and faint, nudged slightly away from the key light so the light still has a direction.
 * Nothing has hard edges, so it never reads as a separate grey plate.
 */
export function createContactShadow(renderer, opts = {}) {
  const {
    width = 3.4,
    depth = 2.2,
    height = 1.45, // camera far: everything up to just above the top tube (1.28 m) contributes
    resolution = 512,
    darkness = 6.5, // high: the 4 cm bottom tube is only a few texels wide before the blur spreads it
    coreBlur = 2.6,
    haloBlur = 7.5,
    coreOpacity = 0.8,
    haloOpacity = 0.7,
    haloOffset = new THREE.Vector2(0.07, -0.1)
  } = opts;

  const group = new THREE.Group();
  group.position.y = 0.0015; // just above the floor plane (no z-fighting)

  const makeRT = (res, depthBuffer = false) => {
    const rt = new THREE.WebGLRenderTarget(res, res, { depthBuffer });
    rt.texture.generateMipmaps = false;
    return rt;
  };
  const rtDepth = makeRT(resolution, true);
  const rtTemp = makeRT(resolution);
  const rtCore = makeRT(resolution);
  // The halo is so blurred that a quarter-resolution target is indistinguishable (and ~16× cheaper)
  const haloRes = Math.max(64, resolution >> 2);
  const rtHaloTemp = makeRT(haloRes);
  const rtHalo = makeRT(haloRes);

  // Floor layers (geometry faces up after rotateX + scale.y = -1, as in three's contact-shadow example)
  const planeGeo = new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2);
  const makeLayer = (rt, opacity) => {
    const mat = new THREE.MeshBasicMaterial({
      map: rt.texture,
      opacity,
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.scale.y = -1;
    mesh.renderOrder = 0; // after the floor (-1)
    return mesh;
  };
  const halo = makeLayer(rtHalo, haloOpacity);
  halo.scale.set(1.08, -1, 1.12);
  halo.position.set(haloOffset.x, 0, haloOffset.y);
  const core = makeLayer(rtCore, coreOpacity);
  core.position.y = 0.0005;
  group.add(halo, core);

  // Upward-looking depth camera
  const shadowCamera = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, height);
  shadowCamera.rotation.x = Math.PI / 2;
  group.add(shadowCamera);

  const depthMaterial = new THREE.MeshDepthMaterial();
  depthMaterial.userData.darkness = { value: darkness };
  depthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = depthMaterial.userData.darkness;
    shader.fragmentShader = /* glsl */ `
      uniform float darkness;
      ${shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        // squared falloff: the low tube and the closing ferrule dominate, the upper half barely counts
        'float k = 1.0 - fragCoordZ; gl_FragColor = vec4( vec3( 0.0 ), k * k * darkness );'
      )}
    `;
  };
  depthMaterial.depthTest = false;
  depthMaterial.depthWrite = false;
  depthMaterial.side = THREE.DoubleSide;

  const hBlur = new THREE.ShaderMaterial(HorizontalBlurShader);
  hBlur.depthTest = false;
  const vBlur = new THREE.ShaderMaterial(VerticalBlurShader);
  vBlur.depthTest = false;
  const quad = new FullScreenQuad();

  function blurInto(src, dst, amount, temp) {
    quad.material = hBlur;
    hBlur.uniforms.tDiffuse.value = src.texture;
    hBlur.uniforms.h.value = amount / 256;
    renderer.setRenderTarget(temp);
    quad.render(renderer);

    quad.material = vBlur;
    vBlur.uniforms.tDiffuse.value = temp.texture;
    vBlur.uniforms.v.value = amount / 256;
    renderer.setRenderTarget(dst);
    quad.render(renderer);
  }

  // Separable 9-tap blur, iterated with a growing radius → close to a gaussian, no banding
  function blurChain(dst, temp, radii) {
    let src = rtDepth;
    for (const r of radii) {
      blurInto(src, dst, r, temp);
      src = dst;
    }
  }

  const clearColor = new THREE.Color();

  /** Re-render the shadow. `hidden`: objects that must not cast it (floor, callouts...). */
  function update(scene, hidden = []) {
    const vis = hidden.map((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    group.visible = false;

    const prevTarget = renderer.getRenderTarget();
    const prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    const prevOverride = scene.overrideMaterial;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;

    scene.overrideMaterial = depthMaterial;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rtDepth);
    renderer.clear();
    renderer.render(scene, shadowCamera);

    blurChain(rtCore, rtTemp, [coreBlur * 0.6, coreBlur]);
    blurChain(rtHalo, rtHaloTemp, [haloBlur * 0.35, haloBlur * 0.7, haloBlur]);

    scene.overrideMaterial = prevOverride;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(clearColor, prevAlpha);

    group.visible = true;
    hidden.forEach((o, i) => (o.visible = vis[i]));
  }

  // Skip the update in shots that never see the floor under the frame (most close-ups)
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const bounds = new THREE.Box3(
    new THREE.Vector3(-width * 0.6, 0, -depth * 0.6),
    new THREE.Vector3(width * 0.6 + 0.1, 0.01, depth * 0.6)
  );
  function isVisibleFrom(camera) {
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    return frustum.intersectsBox(bounds);
  }

  return { group, update, isVisibleFrom, core, halo, depthMaterial };
}
