import * as THREE from 'three';
import {
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_BASE_RADIUS,
  STAR_Y,
  createEnvironmentMap,
  createGlowTexture,
} from './utils.js';
import {
  createTreeParticles,
  createFlowParticles,
  createDustLayer,
  createRibbons,
} from './particles.js';
import {
  createSky,
  createMountains,
  createIceLake,
  resizeIceLake,
  createIceShards,
} from './environmentObjects.js';
import {
  createOrnaments,
  createHoloCrystals,
  createCrystalStar,
  createLightBeam,
} from './decorations.js';
import { createPlinth, createGifts } from './architecture.js';
import { createPineNeedles } from './needles.js';

export function createWorld(renderer, { width, height, pixelRatio, lowQuality = false }) {
  const scene = new THREE.Scene();
  scene.name = 'AureliaCelestialSolstice';
  scene.background = new THREE.Color(0x020711);
  scene.fog = new THREE.FogExp2(0x05111d, 0.0058);

  const sharedUniforms = {
    time: { value: 0 },
    pixelRatio: { value: pixelRatio },
  };

  const environmentTarget = createEnvironmentMap(renderer);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 1.12;

  const glowTexture = createGlowTexture();

  // Atmospheric and key lights give PBR glass, chrome and satin gift wraps real parallax.
  const hemi = new THREE.HemisphereLight(0x71b6d1, 0x020408, 0.86);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xa6dff2, 1.64);
  key.position.set(-7.5, 13.5, 9.5);
  key.target.position.set(0, 6.0, 0);
  scene.add(key, key.target);

  const warmRim = new THREE.DirectionalLight(0xffc578, 2.12);
  warmRim.position.set(8.5, 9.0, -8.0);
  warmRim.target.position.set(0, 6.0, 0);
  scene.add(warmRim, warmRim.target);

  const fill = new THREE.DirectionalLight(0x777dff, 0.74);
  fill.position.set(-2.0, 5.5, 11.0);
  fill.target.position.set(0, 6.5, 0);
  scene.add(fill, fill.target);

  const cyanLight = new THREE.PointLight(0x4ee0d7, 42, 15, 2);
  cyanLight.position.set(-3.8, 4.6, 3.5);
  scene.add(cyanLight);

  const goldLight = new THREE.PointLight(0xffbd72, 34, 14, 2);
  goldLight.position.set(4.0, 7.2, 3.0);
  scene.add(goldLight);

  const violetLight = new THREE.PointLight(0x7b72ff, 30, 14, 2);
  violetLight.position.set(0.6, 9.5, -3.2);
  scene.add(violetLight);

  const sky = createSky(sharedUniforms);
  const skyUniforms = sky.material.uniforms;
  const skyMoonBase = new THREE.Vector3(-0.23, 0.255, -0.94);
  const skyGiantBase = new THREE.Vector3(0.27, 0.23, -0.935);

  function updateSkyAspect(aspect) {
    const compact = THREE.MathUtils.clamp((1.02 - aspect) / 0.52, 0, 1);
    skyUniforms.uSkyCompact.value = compact;
    skyUniforms.uMoonDir.value.set(
      THREE.MathUtils.lerp(skyMoonBase.x, -0.085, compact),
      THREE.MathUtils.lerp(skyMoonBase.y, 0.36, compact),
      THREE.MathUtils.lerp(skyMoonBase.z, -0.97, compact)
    ).normalize();
    skyUniforms.uGiantDir.value.set(
      THREE.MathUtils.lerp(skyGiantBase.x, 0.06, compact),
      THREE.MathUtils.lerp(skyGiantBase.y, 0.36, compact),
      THREE.MathUtils.lerp(skyGiantBase.z, -0.97, compact)
    ).normalize();
  }
  updateSkyAspect(width / height);
  scene.add(sky);

  const mountains = createMountains(sharedUniforms);
  scene.add(mountains);

  const lake = createIceLake(sharedUniforms, width, height, pixelRatio, lowQuality);
  scene.add(lake);

  const shards = createIceShards(lowQuality);
  scene.add(shards);

  const treeParticleCount = lowQuality ? 55000 : 68000;
  const needleCount = lowQuality ? 22000 : 32000;
  const flowParticleCount = lowQuality ? 11000 : 13500;
  const baseDustCount = lowQuality ? 3000 : 4200;
  const airDustCount = lowQuality ? 800 : 1300;

  const needles = createPineNeedles(needleCount, sharedUniforms);
  scene.add(needles);

  const tree = createTreeParticles(treeParticleCount, sharedUniforms);
  scene.add(tree);

  const flow = createFlowParticles(flowParticleCount, sharedUniforms);
  scene.add(flow);

  const groundDust = createDustLayer(baseDustCount, sharedUniforms, {
    seed: 8801,
    rMin: 3.45,
    rMax: 13.8,
    yMin: 0.055,
    yMax: 1.18,
    yPower: 2.25,
    sizeMin: 6,
    sizeMax: 18,
    speedMin: 0.025,
    speedMax: 0.17,
    opacity: 0.86,
  });
  groundDust.name = 'GroundHuggingStardustMist';
  scene.add(groundDust);

  const airDust = createDustLayer(airDustCount, sharedUniforms, {
    seed: 19077,
    rMin: 4.5,
    rMax: 29.0,
    yMin: 0.45,
    yMax: 17.5,
    yPower: 1.15,
    sizeMin: 1.8,
    sizeMax: 6.0,
    speedMin: 0.012,
    speedMax: 0.052,
    opacity: 0.52,
  });
  airDust.name = 'AtmosphericIceBokehMotes';
  scene.add(airDust);

  const ribbons = createRibbons(sharedUniforms);
  scene.add(ribbons);

  const ornaments = createOrnaments(sharedUniforms, glowTexture, lowQuality);
  scene.add(ornaments);

  const crystals = createHoloCrystals(sharedUniforms, lowQuality);
  scene.add(crystals);

  const star = createCrystalStar(sharedUniforms, glowTexture);
  scene.add(star);

  const beam = createLightBeam(sharedUniforms);
  scene.add(beam);

  const plinth = createPlinth(sharedUniforms);
  scene.add(plinth);

  const gifts = createGifts(lowQuality);
  scene.add(gifts);

  const ornamentPositions = ornaments.children.map((item) => ({
    object: item,
    baseY: item.userData.baseY,
    phase: item.userData.phase,
    bob: item.userData.bob,
    spin: item.userData.spin,
    baseRotation: item.userData.baseRotation,
  }));

  const crystalPositions = crystals.children.map((item) => ({
    object: item,
    baseY: item.userData.baseY,
    phase: item.userData.phase,
    bob: item.userData.bob,
    spin: item.userData.spin,
    tilt: item.userData.tilt,
    initialRotation: item.userData.initialRotation,
  }));

  const cameraForward = new THREE.Vector3();

  function update(time, delta, camera) {
    sharedUniforms.time.value = time;
    lake.material.uniforms.uTime.value = time;

    if (camera) {
      // Anchor the curated moon/planet composition to the camera azimuth while retaining true sky depth.
      camera.getWorldDirection(cameraForward);
      skyUniforms.uCameraYaw.value = Math.atan2(cameraForward.x, -cameraForward.z);
    }

    for (const item of ornamentPositions) {
      item.object.position.y = item.baseY + Math.sin(time * 0.82 + item.phase) * item.bob;
      item.object.rotation.y = item.baseRotation + time * item.spin;
    }

    for (const item of crystalPositions) {
      item.object.position.y = item.baseY + Math.sin(time * 0.9 + item.phase) * item.bob;
      item.object.rotation.y = item.initialRotation + time * item.spin;
      item.object.rotation.x = Math.sin(time * 0.67 + item.phase) * item.tilt;
      item.object.rotation.z = Math.cos(time * 0.58 + item.phase * 1.3) * item.tilt * 0.72;
    }

    star.userData.update(time);
    plinth.userData.update(time);
  }

  function resize(nextWidth, nextHeight, nextPixelRatio) {
    sharedUniforms.pixelRatio.value = nextPixelRatio;
    updateSkyAspect(nextWidth / nextHeight);
    resizeIceLake(lake, nextWidth, nextHeight, nextPixelRatio, lowQuality);
  }

  return {
    scene,
    update,
    resize,
    environmentTarget,
    stats: {
      treeParticles: treeParticleCount,
      needles: needleCount,
      flowParticles: flowParticleCount,
      ambientParticles: baseDustCount + airDustCount,
      ornaments: ornaments.children.length,
      crystals: crystals.children.length,
      pineTiers: 7,
      orbitRings: 3,
    },
    constants: {
      TREE_BASE_Y,
      TREE_HEIGHT,
      TREE_BASE_RADIUS,
      STAR_Y,
    },
  };
}











