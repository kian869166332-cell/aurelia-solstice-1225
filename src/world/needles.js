import * as THREE from 'three';
import { needleVertex, needleFragment } from '../shaders/needles.js';
import {
  TREE_BASE_Y,
  TREE_BASE_RADIUS,
  TAU,
  makeRng,
  range,
  clampNumber,
} from './utils.js';

const TIER_Y = Array.from({ length: 7 }, (_, i) => TREE_BASE_Y + 0.07 + i * 1.48);
const TIER_RADIUS = Array.from({ length: 7 }, (_, i) => TREE_BASE_RADIUS * (1 - i / 8.35));
const BRANCH_COUNTS = [98, 91, 82, 72, 61, 49, 37];
const COLOR_TARGETS = [0.035, 0.31, 0.575, 0.84];
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

function fractal(value) {
  return value - Math.floor(value);
}

function branchPoint(branch, s, target) {
  const t = clampNumber(s, 0, 1);
  const curveT = Math.pow(t, 0.88);
  const radius = branch.startRadius + (branch.length - branch.startRadius) * curveT;
  const sweptAngle = branch.angle
    + t * (0.11 + branch.hash * 0.08)
    + Math.sin(t * 5.2 + branch.hashB * 6.0) * 0.045;
  const y = branch.startY
    + (branch.tipY - branch.startY) * curveT
    + Math.sin(Math.PI * t) * (0.10 + branch.hash * 0.10);
  return target.set(Math.cos(sweptAngle) * radius, y, Math.sin(sweptAngle) * radius);
}

function buildBranchCatalog() {
  const branches = [];
  let totalWeight = 0;

  for (let tier = 0; tier < 7; tier++) {
    const count = BRANCH_COUNTS[tier];
    for (let index = 0; index < count; index++) {
      const hash = 0.5 + 0.5 * Math.sin(index * 12.9898 + tier * 78.233 + 0.7);
      const hashB = 0.5 + 0.5 * Math.sin(index * 4.1414 + tier * 21.71);
      const length = TIER_RADIUS[tier] * (0.86 + hash * 0.16);
      const branch = {
        tier,
        index,
        hash,
        hashB,
        angle: (index / count) * TAU + tier * 0.43 + 0.08 * Math.sin(index * 2.7 + tier),
        length,
        startRadius: 0.07 + hashB * 0.11,
        startY: TIER_Y[tier] + 0.67 + hashB * 0.17,
        tipY: TIER_Y[tier] - 0.18 - (0.56 + hashB * 0.44) * 0.56,
        weight: length + 0.42,
        cumulative: 0,
      };
      totalWeight += branch.weight;
      branch.cumulative = totalWeight;
      branches.push(branch);
    }
  }

  return { branches, totalWeight };
}

function pickBranch(branches, totalWeight, target) {
  let low = 0;
  let high = branches.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (branches[mid].cumulative < target) low = mid + 1;
    else high = mid;
  }
  return branches[low];
}

function chooseNeedleColor(tier, roll) {
  const h = tier / 6;
  // Ice-blue and emerald strands dominate; champagne and rose remain as warm holiday accents.
  const weights = [0.34 - h * 0.10, 0.34 + h * 0.03, 0.20 + h * 0.035, 0.12 + h * 0.035];
  let cursor = roll;
  let index = 0;
  for (let i = 0; i < weights.length; i++) {
    if (cursor < weights[i]) {
      index = i;
      break;
    }
    cursor -= weights[i];
    index = i;
  }
  return clampNumber(COLOR_TARGETS[index] + (roll - 0.5) * 0.10, 0, 1);
}

function setVec3(array, index, vector) {
  const offset = index * 3;
  array[offset] = vector.x;
  array[offset + 1] = vector.y;
  array[offset + 2] = vector.z;
}

export function createPineNeedles(count, sharedUniforms) {
  const rng = makeRng(122526);
  const { branches, totalWeight } = buildBranchCatalog();

  const roots = new Float32Array(count * 3);
  const directions = new Float32Array(count * 3);
  const axesX = new Float32Array(count * 3);
  const axesZ = new Float32Array(count * 3);
  const lengths = new Float32Array(count);
  const widths = new Float32Array(count);
  const curves = new Float32Array(count);
  const colors = new Float32Array(count);
  const phases = new Float32Array(count);
  const glows = new Float32Array(count);

  const center = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const next = new THREE.Vector3();
  const root = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const axisX = new THREE.Vector3();
  const axisZ = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    let tier = 6;
    let length;
    let width;
    let colorRoll;

    if (rng() < 0.052) {
      // The crown is a cascade of fine icy filaments around the top star.
      const y = 10.04 + Math.pow(rng(), 0.90) * 2.48;
      const spireRadius = Math.max(0.018, 0.265 * (1 - (y - 10.04) / 2.48));
      const angle = rng() * TAU;
      const r = spireRadius * (0.18 + 0.82 * Math.pow(rng(), 0.62));
      radial.set(Math.cos(angle), 0, Math.sin(angle));
      side.set(-Math.sin(angle), 0, Math.cos(angle));
      root.set(radial.x * r, y, radial.z * r);
      direction.copy(radial).multiplyScalar(range(rng, 0.58, 0.86));
      direction.addScaledVector(UP, range(rng, 0.04, 0.36)).addScaledVector(side, range(rng, -0.42, 0.42));
      direction.addScaledVector(DOWN, range(rng, 0.18, 0.46)).normalize();

      axisX.crossVectors(direction, radial);
      if (axisX.lengthSq() < 0.01) axisX.crossVectors(direction, UP);
      axisX.normalize();
      axisZ.crossVectors(axisX, direction).normalize();

      const spireScale = 0.72 + ((y - 10.04) / 2.48) * 0.25;
      length = range(rng, 0.28, 0.52) * spireScale;
      width = length * range(rng, 0.020, 0.032);
      tier = 6;
      colorRoll = fractal(Math.sin((i + 3) * 18.13) * 43758.5453);
    } else {
      const branch = pickBranch(branches, totalWeight, rng() * totalWeight);
      tier = branch.tier;
      const s = 0.10 + 0.90 * Math.pow(rng(), 0.68);
      branchPoint(branch, s, center);
      branchPoint(branch, Math.max(0, s - 0.022), previous);
      branchPoint(branch, Math.min(1, s + 0.022), next);
      tangent.subVectors(next, previous);
      radial.set(center.x, 0, center.z);
      if (radial.lengthSq() < 0.0001) radial.set(1, 0, 0);
      else radial.normalize();
      if (tangent.lengthSq() < 0.0001) tangent.copy(radial);
      else tangent.normalize();
      side.crossVectors(tangent, UP);
      if (side.lengthSq() < 0.001) side.set(-radial.z, 0, radial.x);
      else side.normalize();

      const sideSign = rng() < 0.5 ? -1 : 1;
      const isFanNeedle = rng() < 0.72;
      direction.copy(tangent).multiplyScalar(isFanNeedle ? range(rng, 0.54, 0.82) : range(rng, 0.82, 0.97));
      direction.addScaledVector(side, sideSign * (isFanNeedle ? range(rng, 0.34, 0.76) : range(rng, 0.12, 0.30)));
      direction.addScaledVector(radial, range(rng, 0.12, 0.32));
      direction.addScaledVector(DOWN, isFanNeedle ? range(rng, 0.22, 0.66) : range(rng, 0.10, 0.28));
      direction.normalize();

      root.copy(center)
        .addScaledVector(side, sideSign * range(rng, 0.010, 0.034))
        .addScaledVector(tangent, range(rng, -0.042, 0.042))
        .addScaledVector(direction, 0.008);

      axisX.crossVectors(direction, radial);
      if (axisX.lengthSq() < 0.006) axisX.crossVectors(direction, UP);
      axisX.normalize();
      axisZ.crossVectors(axisX, direction).normalize();

      const tierScale = 1.07 - (tier / 6) * 0.28;
      const tipBoost = 0.88 + s * 0.17;
      length = range(rng, 0.42, 0.78) * tierScale * tipBoost;
      width = length * range(rng, 0.018, 0.032);

      const branchSeed = fractal(Math.sin((branch.index + 2.0) * 17.17 + (tier + 1.0) * 41.3) * 43758.5453);
      const localSeed = fractal(Math.sin((i + 1.0) * 12.9898) * 43758.5453);
      colorRoll = clampNumber(branchSeed * 0.86 + localSeed * 0.14, 0, 0.9999);
    }

    setVec3(roots, i, root);
    setVec3(directions, i, direction);
    setVec3(axesX, i, axisX);
    setVec3(axesZ, i, axisZ);
    lengths[i] = length;
    widths[i] = width;
    curves[i] = range(rng, -1, 1) * (rng() < 0.24 ? 1.0 : 0.58);
    colors[i] = chooseNeedleColor(tier, colorRoll);
    phases[i] = rng();
    glows[i] = rng() < 0.15 ? 0.72 + rng() * 0.28 : rng() * 0.46;
  }

  // Three stations per plane allow each filament to arc smoothly in the vertex shader.
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.name = 'CurvedCrossedFilamentInstances';
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.22, 0.0, 0.0, 0.22, 0.0, 0.0, -1.0, 0.46, 0.0,
    1.0, 0.46, 0.0, -0.05, 1.0, 0.0, 0.05, 1.0, 0.0,
    0.0, 0.0, -0.22, 0.0, 0.0, 0.22, 0.0, 0.46, -1.0,
    0.0, 0.46, 1.0, 0.0, 1.0, -0.05, 0.0, 1.0, 0.05,
  ], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    -1, 0, 1, 0, -1, 0.46, 1, 0.46, -1, 1, 1, 1,
    -1, 0, 1, 0, -1, 0.46, 1, 0.46, -1, 1, 1, 1,
  ], 2));
  geometry.setIndex([
    0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5,
    6, 8, 7, 7, 8, 9, 8, 10, 9, 9, 10, 11,
  ]);
  geometry.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 3));
  geometry.setAttribute('aDir', new THREE.InstancedBufferAttribute(directions, 3));
  geometry.setAttribute('aAxisX', new THREE.InstancedBufferAttribute(axesX, 3));
  geometry.setAttribute('aAxisZ', new THREE.InstancedBufferAttribute(axesZ, 3));
  geometry.setAttribute('aLength', new THREE.InstancedBufferAttribute(lengths, 1));
  geometry.setAttribute('aWidth', new THREE.InstancedBufferAttribute(widths, 1));
  geometry.setAttribute('aCurve', new THREE.InstancedBufferAttribute(curves, 1));
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 1));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  geometry.setAttribute('aGlow', new THREE.InstancedBufferAttribute(glows, 1));
  geometry.instanceCount = count;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6.6, 0), 13.0);

  const material = new THREE.ShaderMaterial({
    name: 'GpuCurvedPineNeedleMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uWind: { value: 1.0 },
    },
    vertexShader: needleVertex,
    fragmentShader: needleFragment,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'GpuInstancedPineNeedles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}
