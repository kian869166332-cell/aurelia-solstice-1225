import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { skyVertex, skyFragment } from '../shaders/sky.js';
import {
  iceVertex,
  iceFragment,
  mountainVertex,
  mountainFragment,
} from '../shaders/surfaces.js';
import { TAU, buildMountainRing, makeRng, range } from './utils.js';

export function createSky(sharedUniforms) {
  const material = new THREE.ShaderMaterial({
    name: 'FbmAuroraStarDomeMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uMoonDir: { value: new THREE.Vector3(-0.32, 0.25, -0.91).normalize() },
      uGiantDir: { value: new THREE.Vector3(0.27, 0.23, -0.935).normalize() },
      uSkyCompact: { value: 0 },
      uCameraYaw: { value: 0 },
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 72, 48), material);
  sky.name = 'AuroraStarDome';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  return sky;
}

export function createMountains(sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'LayeredSnowMountainRanges';

  const specs = [
    { radius: 59, height: 11.8, phase: 0.85, layer: 0.06, segments: 168 },
    { radius: 81, height: 15.6, phase: 2.70, layer: 0.29, segments: 152 },
    { radius: 108, height: 20.4, phase: 5.05, layer: 0.58, segments: 136 },
    { radius: 142, height: 27.5, phase: 1.65, layer: 0.88, segments: 120 },
  ];

  for (const spec of specs) {
    const { geometry, layer } = buildMountainRing(spec);
    const material = new THREE.ShaderMaterial({
      name: 'FacetedSnowMountainMaterial',
      uniforms: {
        uTime: sharedUniforms.time,
        uLayer: { value: layer },
      },
      vertexShader: mountainVertex,
      fragmentShader: mountainFragment,
      side: THREE.DoubleSide,
      depthWrite: true,
      fog: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `SnowRange_${Math.round(spec.radius)}`;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return group;
}

export function createIceLake(sharedUniforms, width, height, pixelRatio, lowQuality = false) {
  const targetWidth = Math.min(lowQuality ? 1280 : 2048, Math.max(512, Math.floor(width * pixelRatio * 0.74)));
  const targetHeight = Math.min(lowQuality ? 720 : 1152, Math.max(320, Math.floor(height * pixelRatio * 0.74)));

  const iceShader = {
    name: 'PolarIcePlanarReflectionShader',
    uniforms: {
      color: { value: new THREE.Color() },
      tDiffuse: { value: null },
      textureMatrix: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
    },
    vertexShader: iceVertex,
    fragmentShader: iceFragment,
  };

  const geometry = new THREE.PlaneGeometry(214, 214, 1, 1);
  const mirror = new Reflector(geometry, {
    clipBias: 0.003,
    textureWidth: targetWidth,
    textureHeight: targetHeight,
    shader: iceShader,
    multisample: lowQuality ? 0 : 4,
    color: new THREE.Color(0x13262e),
  });

  mirror.name = 'PlanarReflectionBlackIceLake';
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0;
  mirror.renderOrder = -5;
  mirror.forceUpdate = true;
  return mirror;
}

export function resizeIceLake(reflector, width, height, pixelRatio, lowQuality = false) {
  const targetWidth = Math.min(lowQuality ? 1280 : 2048, Math.max(512, Math.floor(width * pixelRatio * 0.74)));
  const targetHeight = Math.min(lowQuality ? 720 : 1152, Math.max(320, Math.floor(height * pixelRatio * 0.74)));
  reflector.getRenderTarget().setSize(targetWidth, targetHeight);
  reflector.forceUpdate = true;
}

export function createIceShards(lowQuality = false) {
  const group = new THREE.Group();
  group.name = 'IceLakeCrystalOutcrops';
  const rng = makeRng(73102);

  const materials = [
    new THREE.MeshPhysicalMaterial({
      color: 0x082532,
      roughness: 0.075,
      metalness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.045,
      iridescence: 0.9,
      iridescenceIOR: 1.36,
      iridescenceThicknessRange: [140, 520],
      envMapIntensity: 2.65,
      transparent: true,
      opacity: 0.86,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0x102b3e,
      roughness: 0.10,
      metalness: 0.46,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      iridescence: 0.78,
      iridescenceIOR: 1.3,
      envMapIntensity: 2.45,
      transparent: true,
      opacity: 0.8,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0x12231f,
      roughness: 0.085,
      metalness: 0.55,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      iridescence: 1,
      iridescenceIOR: 1.42,
      envMapIntensity: 2.8,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  ];

  const geometries = [
    new THREE.OctahedronGeometry(1, 0),
    new THREE.ConeGeometry(0.64, 1.9, 5, 1),
    new THREE.IcosahedronGeometry(1, 0),
  ];

  const clusters = lowQuality ? 4 : 6;
  const perCluster = lowQuality ? 2 : 3;
  let index = 0;

  for (let c = 0; c < clusters; c++) {
    const baseAngle = (c / clusters) * TAU + 0.48 + (rng() - 0.5) * 0.25;
    const baseRadius = range(rng, 8.2, 15.5);
    const centerX = Math.cos(baseAngle) * baseRadius;
    const centerZ = Math.sin(baseAngle) * baseRadius;

    for (let j = 0; j < perCluster; j++) {
      const geometry = geometries[index % geometries.length];
      const mesh = new THREE.Mesh(geometry, materials[(index + c) % materials.length]);
      const sx = range(rng, 0.28, 0.74);
      const sy = range(rng, 0.9, 2.65) * (j === 0 ? 1.25 : 0.8);
      const sz = range(rng, 0.28, 0.72);
      mesh.scale.set(sx, sy, sz);
      const spread = j === 0 ? 0 : 0.8 + rng() * 0.8;
      const localAngle = baseAngle + Math.PI + (rng() - 0.5) * 1.1;
      mesh.position.set(
        centerX + Math.cos(localAngle) * spread,
        sy * (geometry.type === 'ConeGeometry' ? 0.58 : 0.48),
        centerZ + Math.sin(localAngle) * spread
      );
      mesh.rotation.set(range(rng, -0.22, 0.22), rng() * TAU, range(rng, -0.4, 0.4));
      mesh.name = `IceShard_${index}`;
      group.add(mesh);
      index++;
    }
  }

  return group;
}



