import * as THREE from 'three';
import {
  starVertex,
  starFragment,
  flowVertex,
  flowFragment,
  dustVertex,
  dustFragment,
  ribbonVertex,
  ribbonFragment,
} from '../shaders/particles.js';
import {
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_BASE_RADIUS,
  TAU,
  makeRng,
  range,
  pickWeighted,
  treeRadiusAt,
  buildRibbonGeometry,
} from './utils.js';

const COLOR_TARGETS = [0.035, 0.31, 0.575, 0.84];

function chooseColorTarget(rng, tierIndex = 2, flow = false) {
  const h = tierIndex / 6;
  const weights = flow
    ? [0.24, 0.29, 0.29, 0.18]
    : [0.37 - h * 0.14, 0.20 + h * 0.018, 0.27 + h * 0.06, 0.17 + h * 0.062];
  const idx = pickWeighted(rng, weights);
  return THREE.MathUtils.clamp(COLOR_TARGETS[idx] + (rng() - 0.5) * 0.13, 0, 1);
}

export function createTreeParticles(count, sharedUniforms) {
  const rng = makeRng(12252026);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const glows = new Float32Array(count);

  const tiers = 7;
  const tierY = Array.from({ length: tiers }, (_, i) => TREE_BASE_Y + 0.07 + i * 1.48);
  const tierRadius = Array.from({ length: tiers }, (_, i) => TREE_BASE_RADIUS * (1 - i / 8.35));
  const branchCounts = [98, 91, 82, 72, 61, 49, 37];
  const tierWeights = branchCounts.map((n, i) => n * (0.58 + tierRadius[i] * 0.23));
  let totalWeight = tierWeights.reduce((a, b) => a + b, 0);

  for (let p = 0; p < count; p++) {
    let x, y, z, tier;
    let branchIndex = -1;

    // A slender crystalline spire ties all seven skirts into the crown.
    if (rng() < 0.073) {
      tier = 6;
      y = 10.03 + rng() * 2.42;
      const spireR = Math.max(0.025, 0.26 * (1 - (y - 10.03) / 2.42));
      const a = rng() * TAU;
      const r = spireR * (0.18 + 0.82 * Math.pow(rng(), 0.62));
      x = Math.cos(a) * r + (rng() - 0.5) * 0.055;
      z = Math.sin(a) * r + (rng() - 0.5) * 0.055;
    } else {
      tier = pickWeighted(rng, tierWeights);
      const branches = branchCounts[tier];
      const stride = (p * 2.173 + tier * 0.37) % 1;
      branchIndex = Math.floor((rng() * 0.42 + stride * 0.58) * branches) % branches;
      const branchHash = 0.5 + 0.5 * Math.sin(branchIndex * 12.9898 + tier * 78.233 + 0.7);
      const branchHashB = 0.5 + 0.5 * Math.sin(branchIndex * 4.1414 + tier * 21.71);
      const branchAngle = (branchIndex / branches) * TAU + tier * 0.43 + 0.08 * Math.sin(branchIndex * 2.7 + tier);
      const length = tierRadius[tier] * (0.86 + branchHash * 0.16);
      const startRadius = 0.07 + branchHashB * 0.11;
      const tipRoll = rng();
      const t = tipRoll < 0.36 ? 0.78 + rng() * 0.24 : Math.pow(rng(), 0.72);
      const curveT = Math.pow(t, 0.88);
      const tipDrop = 0.56 + branchHashB * 0.44;
      const branchCurve = Math.sin(Math.PI * t) * (0.10 + branchHash * 0.10);
      const startY = tierY[tier] + 0.67 + branchHashB * 0.17;
      const tipY = tierY[tier] - 0.18 - tipDrop * 0.56;
      const radius = startRadius + (length - startRadius) * curveT;
      const sweptAngle = branchAngle + t * (0.11 + branchHash * 0.08) + Math.sin(t * 5.2 + branchHashB * 6.0) * 0.045;

      // Short lateral twigs break the branches out of a flat fan.
      const twigMask = rng() < 0.52 ? (rng() - 0.5) * (0.14 + t * 0.52) : 0;
      const twigAngle = sweptAngle + Math.PI * 0.5;
      const twigY = (rng() - 0.32) * (0.04 + t * 0.25);
      x = Math.cos(sweptAngle) * radius + Math.cos(twigAngle) * twigMask + (rng() - 0.5) * 0.078;
      z = Math.sin(sweptAngle) * radius + Math.sin(twigAngle) * twigMask + (rng() - 0.5) * 0.078;
      y = startY + (tipY - startY) * curveT + branchCurve + twigY + (rng() - 0.5) * 0.075;
    }

    const i3 = p * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    const branchSeedRaw = Math.sin((branchIndex + 2.0) * 17.17 + (tier + 1.0) * 41.3) * 43758.5453;
    const branchSeed = branchSeedRaw - Math.floor(branchSeedRaw);
    const localSeedRaw = Math.sin((p + 1.0) * 12.9898) * 43758.5453;
    const localSeed = localSeedRaw - Math.floor(localSeedRaw);
    const colorRoll = THREE.MathUtils.clamp(branchSeed * 0.79 + localSeed * 0.21, 0, 0.9999);
    colors[p] = chooseColorTarget(() => colorRoll, tier, false);
    const edge = THREE.MathUtils.clamp(Math.hypot(x, z) / 3.7, 0, 1);
    let size = 1.36 + Math.pow(rng(), 2.2) * 2.85 + edge * 0.42;
    if (rng() < 0.055) size += 1.6 + rng() * 1.25;
    if (p % 7 === 0) size += 1.12;
    sizes[p] = size;
    phases[p] = rng();
    glows[p] = rng() < 0.14 || p % 7 === 0 ? 0.70 + rng() * 0.30 : rng() * 0.53;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(glows, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6.5, 0), 12.0);

  const baseUniforms = {
    uTime: sharedUniforms.time,
    uPixelRatio: sharedUniforms.pixelRatio,
    uWind: { value: 1.0 },
  };

  // Dense, normal-blended color body preserves emerald/gold/rose hues; additive sparks ride on top.
  const colorBodyMaterial = new THREE.ShaderMaterial({
    name: 'StardustPineColorBodyMaterial',
    uniforms: {
      ...baseUniforms,
      uSizeScale: { value: 1.86 },
      uAlphaScale: { value: 0.92 },
    },
    vertexShader: starVertex,
    fragmentShader: starFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const sparkMaterial = new THREE.ShaderMaterial({
    name: 'StardustPineAdditiveSparksMaterial',
    uniforms: {
      ...baseUniforms,
      uSizeScale: { value: 0.96 },
      uAlphaScale: { value: 0.94 },
    },
    vertexShader: starVertex,
    fragmentShader: starFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const group = new THREE.Group();
  group.name = 'SevenTierStardustTree';

  const colorBody = new THREE.Points(geometry, colorBodyMaterial);
  colorBody.name = 'SevenTierColorBody';
  colorBody.frustumCulled = false;
  colorBody.renderOrder = 10;
  group.add(colorBody);

  const sparks = new THREE.Points(geometry, sparkMaterial);
  sparks.name = 'SevenTierAdditiveSparks';
  sparks.frustumCulled = false;
  sparks.renderOrder = 12;
  group.add(sparks);

  return group;
}

export function createFlowParticles(count, sharedUniforms) {
  const rng = makeRng(25122026);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const heights = new Float32Array(count);
  const angles = new Float32Array(count);
  const sides = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count);
  const orbits = new Float32Array(count);
  const glows = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const startY = range(rng, 1.72, 10.05);
    const maxRise = Math.max(0.8, 12.35 - startY);
    const angle = rng() * TAU;
    const radius = treeRadiusAt(startY) + 0.08;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = startY;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    phases[i] = rng();
    speeds[i] = range(rng, 0.023, 0.064);
    heights[i] = maxRise * range(rng, 0.48, 0.96);
    angles[i] = angle;
    sides[i] = rng() < 0.5 ? -1 : 1;
    sizes[i] = range(rng, 1.0, 3.05) + (rng() < 0.075 ? 1.35 : 0);
    colors[i] = chooseColorTarget(rng, Math.floor(range(rng, 0, 7)), true);
    orbits[i] = range(rng, 3.2, 9.2);
    glows[i] = rng() < 0.15 ? 0.72 + rng() * 0.28 : rng() * 0.5;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
  geometry.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
  geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 1));
  geometry.setAttribute('aOrbit', new THREE.BufferAttribute(orbits, 1));
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(glows, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6.8, 0), 12.5);

  const material = new THREE.ShaderMaterial({
    name: 'SpiralingStardustFlowMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uPixelRatio: sharedUniforms.pixelRatio,
    },
    vertexShader: flowVertex,
    fragmentShader: flowFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'SpiralingStardustFlow';
  points.frustumCulled = false;
  points.renderOrder = 11;
  return points;
}

export function createDustLayer(count, sharedUniforms, options = {}) {
  const {
    seed = 8881,
    rMin = 3.5,
    rMax = 13.0,
    yMin = 0.06,
    yMax = 1.15,
    yPower = 2.0,
    sizeMin = 8,
    sizeMax = 26,
    speedMin = 0.025,
    speedMax = 0.17,
    opacity = 1.0,
  } = options;
  const rng = makeRng(seed);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const r = rMin + Math.pow(rng(), 0.63) * (rMax - rMin);
    const a = rng() * TAU;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = yMin + Math.pow(rng(), yPower) * (yMax - yMin);
    positions[i * 3 + 2] = Math.sin(a) * r;
    phases[i] = rng();
    sizes[i] = range(rng, sizeMin, sizeMax) * (0.58 + 0.42 * Math.pow(rng(), 0.55));
    const idx = pickWeighted(rng, [0.19, 0.34, 0.32, 0.15]);
    colors[i] = THREE.MathUtils.clamp([0.03, 0.29, 0.56, 0.83][idx] + (rng() - 0.5) * 0.17, 0, 1);
    speeds[i] = range(rng, speedMin, speedMax) * (rng() < 0.5 ? -1 : 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.0, 0), 34.0);

  const material = new THREE.ShaderMaterial({
    name: 'IceDustCloudMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uPixelRatio: sharedUniforms.pixelRatio,
      uSpread: { value: 1.0 },
      uOpacity: { value: opacity },
    },
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    opacity,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 8;
  return points;
}

function createRibbonMaterial(sharedUniforms, colorA, colorB, phase, opacity) {
  return new THREE.ShaderMaterial({
    name: 'HelicalEnergyRibbonMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uPhase: { value: phase },
      uOpacity: { value: opacity },
      uTwist: { value: phase * 3.1 },
      uColorA: { value: new THREE.Color().setRGB(...colorA) },
      uColorB: { value: new THREE.Color().setRGB(...colorB) },
    },
    vertexShader: ribbonVertex,
    fragmentShader: ribbonFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

export function createRibbons(sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'DoubleHelixEnergyRibbons';

  const strands = [
    {
      phase: 0.0,
      colorA: [0.0, 0.92, 0.48],
      colorB: [1.16, 0.58, 0.14],
      phaseU: 0.11,
    },
    {
      phase: Math.PI,
      colorA: [0.0, 0.56, 1.20],
      colorB: [1.14, 0.34, 0.48],
      phaseU: 0.61,
    },
  ];

  for (const strand of strands) {
    const mainGeometry = buildRibbonGeometry(strand.phase, 0.185, 0, 0);
    const mainMaterial = createRibbonMaterial(sharedUniforms, strand.colorA, strand.colorB, strand.phaseU, 0.95);
    const main = new THREE.Mesh(mainGeometry, mainMaterial);
    main.renderOrder = 10;
    group.add(main);

    const filamentGeometry = buildRibbonGeometry(strand.phase, 0.052, Math.PI * 0.5, 0.064);
    const filamentA = [strand.colorA[1] * 0.45 + strand.colorA[0] * 0.55, 1.42, 1.12];
    const filamentB = [1.25, strand.colorB[1] * 0.72 + 0.24, strand.colorB[2] * 0.52 + 0.35];
    const filamentMaterial = createRibbonMaterial(sharedUniforms, filamentA, filamentB, strand.phaseU + 0.37, 0.68);
    const filament = new THREE.Mesh(filamentGeometry, filamentMaterial);
    filament.renderOrder = 10;
    group.add(filament);
  }

  return group;
}







