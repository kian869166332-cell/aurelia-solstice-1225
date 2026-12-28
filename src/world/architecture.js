import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, makeRng, range, createBrushedMetalTextures } from './utils.js';

function hdrColor(r, g, b) {
  return new THREE.Color().setRGB(r, g, b);
}

function additiveMaterial(rgb, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color: hdrColor(...rgb),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

export function createPlinth(sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'ObsidianBrushedMetalPlinth';
  const textures = createBrushedMetalTextures();

  const profile = [
    new THREE.Vector2(0.015, 0.07),
    new THREE.Vector2(3.95, 0.07),
    new THREE.Vector2(4.12, 0.16),
    new THREE.Vector2(4.25, 0.35),
    new THREE.Vector2(4.20, 0.55),
    new THREE.Vector2(4.03, 0.70),
    new THREE.Vector2(3.87, 0.76),
    new THREE.Vector2(3.68, 0.68),
    new THREE.Vector2(3.38, 0.68),
    new THREE.Vector2(3.14, 0.78),
    new THREE.Vector2(0.015, 0.78),
  ];
  const latheGeometry = new THREE.LatheGeometry(profile, 112);
  latheGeometry.computeVertexNormals();

  const plinthMaterial = new THREE.MeshPhysicalMaterial({
    name: 'BrushedObsidianMaterial',
    map: textures.map,
    roughnessMap: textures.roughnessMap,
    color: 0xffffff,
    metalness: 0.92,
    roughness: 0.42,
    clearcoat: 0.74,
    clearcoatRoughness: 0.15,
    envMapIntensity: 2.05,
    side: THREE.DoubleSide,
  });

  const plinth = new THREE.Mesh(latheGeometry, plinthMaterial);
  plinth.name = 'LathedObsidianPlinth';
  group.add(plinth);

  const chromeMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x10232a,
    metalness: 0.98,
    roughness: 0.115,
    clearcoat: 0.85,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.65,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(4.205, 0.052, 12, 200), chromeMaterial);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.37;
  group.add(rim);

  const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(4.105, 0.028, 10, 200), chromeMaterial);
  lowerRim.rotation.x = Math.PI / 2;
  lowerRim.position.y = 0.17;
  group.add(lowerRim);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.94, 0.31, 56, 2), chromeMaterial);
  collar.position.y = 0.93;
  group.add(collar);

  const trunkMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x11191d,
    metalness: 0.93,
    roughness: 0.22,
    clearcoat: 0.56,
    clearcoatRoughness: 0.16,
    envMapIntensity: 2.2,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.36, 2.24, 28, 4), trunkMaterial);
  trunk.position.y = 1.77;
  group.add(trunk);

  const cyanRingMat = additiveMaterial([0.12, 1.82, 1.78], 0.92);
  const goldRingMat = additiveMaterial([2.15, 1.22, 0.43], 0.88);
  const whiteRingMat = additiveMaterial([0.54, 1.26, 1.46], 0.7);

  const ringSpecs = [
    { radius: 3.77, tube: 0.018, y: 0.795, material: cyanRingMat },
    { radius: 3.49, tube: 0.012, y: 0.804, material: goldRingMat },
    { radius: 3.23, tube: 0.025, y: 0.791, material: whiteRingMat },
  ];
  for (const spec of ringSpecs) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, 8, 200), spec.material);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = spec.y;
    ring.renderOrder = 8;
    group.add(ring);
  }

  const waistRing = new THREE.Mesh(new THREE.TorusGeometry(4.24, 0.014, 8, 200), cyanRingMat);
  waistRing.rotation.x = Math.PI / 2;
  waistRing.position.y = 0.55;
  waistRing.renderOrder = 8;
  group.add(waistRing);

  const arcSpan = (TAU / 12) * 0.46;
  const arcMid = arcSpan * 0.5;
  const diamondGeometry = new THREE.OctahedronGeometry(0.075, 0);
  for (let i = 0; i < 12; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 12) * TAU;
    const assembly = new THREE.Group();
    assembly.position.y = 0.84;
    assembly.rotation.x = -Math.PI / 2;

    const isGold = i % 3 === 1;
    const mat = isGold ? goldRingMat : cyanRingMat;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(4.04, isGold ? 0.025 : 0.021, 8, 20, arcSpan), mat);
    arc.renderOrder = 9;
    assembly.add(arc);

    const dot = new THREE.Mesh(diamondGeometry, mat);
    dot.position.set(Math.cos(arcMid) * 4.04, Math.sin(arcMid) * 4.04, 0.025);
    dot.rotation.z = arcMid;
    dot.scale.set(0.9, 1.4, 0.8);
    dot.renderOrder = 9;
    assembly.add(dot);

    pivot.add(assembly);
    group.add(pivot);
  }

  const pulseMaterials = [
    { material: cyanRingMat, base: 0.88, amount: 0.14, speed: 1.4, phase: 0.0 },
    { material: goldRingMat, base: 0.82, amount: 0.16, speed: 1.1, phase: 1.8 },
    { material: whiteRingMat, base: 0.64, amount: 0.12, speed: 1.7, phase: 3.1 },
  ];

  group.userData.update = (time) => {
    for (const item of pulseMaterials) {
      item.material.opacity = item.base + Math.sin(time * item.speed + item.phase) * item.amount;
    }
  };

  return group;
}

function createBow(radius, material, knotMaterial) {
  const group = new THREE.Group();
  const loopGeometry = new THREE.TorusGeometry(radius, radius * 0.32, 8, 28);
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeometry, material);
    loop.position.set(side * radius * 0.74, radius * 0.42, 0);
    loop.rotation.x = 0.72;
    loop.rotation.z = side * 0.64;
    group.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.43, 1), knotMaterial);
  knot.position.y = radius * 0.48;
  knot.scale.set(1.05, 0.92, 0.82);
  group.add(knot);
  return group;
}

export function createGifts(lowQuality = false) {
  const group = new THREE.Group();
  group.name = 'DarkChromeLuxuryGifts';
  const rng = makeRng(12251981);

  const bodyMaterials = [
    new THREE.MeshPhysicalMaterial({
      name: 'GiftObsidianVelvet',
      color: 0x06090f,
      metalness: 0.46,
      roughness: 0.27,
      clearcoat: 0.78,
      clearcoatRoughness: 0.13,
      envMapIntensity: 1.9,
    }),
    new THREE.MeshPhysicalMaterial({
      name: 'GiftDeepEmeraldLacquer',
      color: 0x073c33,
      metalness: 0.56,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 2.45,
      iridescence: 0.22,
      iridescenceIOR: 1.28,
    }),
    new THREE.MeshPhysicalMaterial({
      name: 'GiftMidnightChrome',
      color: 0x0a1422,
      metalness: 1.0,
      roughness: 0.105,
      clearcoat: 0.86,
      clearcoatRoughness: 0.055,
      envMapIntensity: 2.95,
    }),
    new THREE.MeshPhysicalMaterial({
      name: 'GiftSmokedBurgundy',
      color: 0x2a0b17,
      metalness: 0.55,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.075,
      envMapIntensity: 2.1,
    }),
    new THREE.MeshPhysicalMaterial({
      name: 'GiftBlackPearl',
      color: 0x0c1118,
      metalness: 0.8,
      roughness: 0.19,
      clearcoat: 0.94,
      clearcoatRoughness: 0.085,
      envMapIntensity: 2.5,
      iridescence: 0.46,
      iridescenceIOR: 1.36,
    }),
  ];

  const ribbonMaterials = [
    new THREE.MeshPhysicalMaterial({
      name: 'ChampagneGoldLuminousRibbon',
      color: 0xd7ae64,
      metalness: 0.76,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.065,
      emissive: hdrColor(1.08, 0.55, 0.14),
      emissiveIntensity: 1.38,
      envMapIntensity: 2.8,
    }),
    new THREE.MeshPhysicalMaterial({
      name: 'ElectricCyanLuminousRibbon',
      color: 0x55ded8,
      metalness: 0.58,
      roughness: 0.17,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: hdrColor(0.04, 0.72, 0.68),
      emissiveIntensity: 1.62,
      envMapIntensity: 2.7,
    }),
  ];

  const specs = [
    { a: -0.43, r: 4.72, w: 1.26, h: 0.74, d: 1.00, body: 0, ribbon: 0, scale: 0.98, stack: { w: 0.72, h: 0.50, d: 0.66, body: 1, ribbon: 1 } },
    { a: 0.17, r: 4.81, w: 0.84, h: 1.19, d: 0.82, body: 1, ribbon: 0, scale: 0.95 },
    { a: 0.71, r: 4.70, w: 1.27, h: 0.64, d: 0.92, body: 2, ribbon: 0, scale: 0.98, stack: { w: 0.64, h: 0.43, d: 0.60, body: 3, ribbon: 0 } },
    { a: -1.10, r: 4.70, w: 0.92, h: 0.73, d: 1.08, body: 3, ribbon: 1, scale: 0.96 },
    { a: 1.22, r: 4.64, w: 0.73, h: 0.67, d: 0.74, body: 0, ribbon: 1, scale: 0.93 },
    { a: -1.84, r: 4.72, w: 1.00, h: 0.80, d: 0.82, body: 1, ribbon: 1, scale: 0.96 },
    { a: 1.89, r: 4.68, w: 1.13, h: 0.69, d: 0.96, body: 2, ribbon: 0, scale: 0.96 },
    { a: 2.76, r: 4.75, w: 0.96, h: 0.76, d: 0.90, body: 3, ribbon: 0, scale: 0.94 },
    { a: -2.59, r: 4.72, w: 0.87, h: 0.62, d: 0.86, body: 4, ribbon: 1, scale: 0.95 },
  ];

  const activeSpecs = lowQuality ? specs.slice(0, 7) : specs;

  function makeGift(spec) {
    const gift = new THREE.Group();
    const bodyMat = bodyMaterials[spec.body % bodyMaterials.length];
    const ribbonMat = ribbonMaterials[spec.ribbon % ribbonMaterials.length];
    const { w, h, d } = spec;
    const bevel = Math.min(0.095, Math.min(w, h, d) * 0.09);

    const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, bevel), bodyMat);
    body.position.y = h * 0.5;
    gift.add(body);

    const ribbonA = new THREE.Mesh(
      new RoundedBoxGeometry(w * 0.145, h + 0.048, d + 0.052, 3, 0.016),
      ribbonMat
    );
    ribbonA.position.y = h * 0.5;
    gift.add(ribbonA);

    const ribbonB = new THREE.Mesh(
      new RoundedBoxGeometry(w + 0.052, h + 0.048, d * 0.145, 3, 0.016),
      ribbonMat
    );
    ribbonB.position.y = h * 0.5;
    gift.add(ribbonB);

    const bowRadius = THREE.MathUtils.clamp(Math.min(w, d) * 0.14, 0.105, 0.18);
    const bow = createBow(bowRadius, ribbonMat, ribbonMat);
    bow.position.y = h + 0.03;
    gift.add(bow);

    return gift;
  }

  let giftIndex = 0;
  for (const spec of activeSpecs) {
    const cluster = makeGift(spec);
    cluster.name = `LuxuryGift_${giftIndex + 1}`;
    cluster.position.set(Math.sin(spec.a) * spec.r, 0, Math.cos(spec.a) * spec.r);
    cluster.rotation.y = spec.a + range(rng, -0.10, 0.10);
    cluster.scale.setScalar(spec.scale);

    if (spec.stack) {
      const upper = makeGift(spec.stack);
      upper.name = `LuxuryGift_${giftIndex + 1}_Stack`;
      upper.position.set(
        range(rng, -0.08, 0.08),
        spec.h * 0.985,
        range(rng, -0.04, 0.04)
      );
      upper.rotation.y = range(rng, -0.28, 0.28);
      cluster.add(upper);
    }

    group.add(cluster);
    giftIndex++;
  }

  return group;
}
