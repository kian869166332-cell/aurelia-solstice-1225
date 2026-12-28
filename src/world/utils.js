import * as THREE from 'three';

export const TREE_BASE_Y = 1.55;
export const TREE_HEIGHT = 10.85;
export const TREE_BASE_RADIUS = 3.66;
export const STAR_Y = 12.72;
export const TAU = Math.PI * 2;

export function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function makeRng(seed = 1337) {
  let state = seed >>> 0;
  return function rng() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, min, max) {
  return min + (max - min) * rng();
}

export function pickWeighted(rng, weights) {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let target = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    target -= weights[i];
    if (target <= 0) return i;
  }
  return weights.length - 1;
}

export function treeRadiusAt(y) {
  const t = THREE.MathUtils.clamp((y - TREE_BASE_Y) / TREE_HEIGHT, 0, 1);
  return Math.max(0.045, TREE_BASE_RADIUS * (1 - t));
}

export function createGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.08, 'rgba(255,255,255,0.94)');
  g.addColorStop(0.18, 'rgba(210,248,255,0.55)');
  g.addColorStop(0.36, 'rgba(120,225,240,0.2)');
  g.addColorStop(0.68, 'rgba(60,130,180,0.045)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Deliberate optical cross-flare in the glow kernel.
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2);
    const lg = ctx.createLinearGradient(-size * 0.48, 0, size * 0.48, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.44, 'rgba(220,250,255,0.20)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    lg.addColorStop(0.56, 'rgba(220,250,255,0.20)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-size * 0.48, -1.1, size * 0.96, 2.2);
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createBrushedMetalTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  const cctx = colorCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const rng = makeRng(9071);

  cctx.fillStyle = '#081019';
  cctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#6c6c6c';
  rctx.fillRect(0, 0, size, size);

  // Concentric micro-brushing: thin, wavering rings over a black-obsidian ground.
  for (let i = 0; i < 2600; i++) {
    const y = rng() * size;
    const amp = 0.4 + rng() * 2.2;
    const freq = 0.6 + rng() * 2.8;
    const phase = rng() * TAU;
    const bright = rng() > 0.91;
    cctx.beginPath();
    rctx.beginPath();
    for (let x = -8; x <= size + 8; x += 12) {
      const wy = y + Math.sin(x * 0.02 * freq + phase) * amp;
      if (x === -8) {
        cctx.moveTo(x, wy);
        rctx.moveTo(x, wy);
      } else {
        cctx.lineTo(x, wy);
        rctx.lineTo(x, wy);
      }
    }
    cctx.strokeStyle = bright
      ? `rgba(${70 + Math.floor(rng() * 45)}, ${102 + Math.floor(rng() * 45)}, ${118 + Math.floor(rng() * 50)}, ${0.035 + rng() * 0.11})`
      : `rgba(${12 + Math.floor(rng() * 24)}, ${24 + Math.floor(rng() * 34)}, ${34 + Math.floor(rng() * 42)}, ${0.035 + rng() * 0.12})`;
    cctx.lineWidth = 0.4 + rng() * 1.1;
    cctx.stroke();

    const rv = 70 + Math.floor(rng() * 95);
    rctx.strokeStyle = `rgba(${rv},${rv},${rv},${0.06 + rng() * 0.2})`;
    rctx.lineWidth = 0.5 + rng() * 1.8;
    rctx.stroke();
  }

  // Sparse high-key metallic fibers give the plinth a hand-finished sheen.
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 18 + rng() * 88;
    cctx.strokeStyle = `rgba(120,170,188,${0.025 + rng() * 0.09})`;
    cctx.lineWidth = 0.5;
    cctx.beginPath();
    cctx.moveTo(x, y);
    cctx.lineTo(x + len, y + (rng() - 0.5) * 3);
    cctx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

export function createEnvironmentMap(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x01040a);

  const domeMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vec3 d = normalize(vP);
        float h = smoothstep(-0.55, 0.8, d.y);
        vec3 col = mix(vec3(0.006, 0.02, 0.06), vec3(0.03, 0.12, 0.18), h);
        float bandA = pow(max(0.0, sin(d.x * 5.0 + d.z * 2.4 + 0.6)), 6.0) * exp(-abs(d.y - 0.15) * 4.2);
        float bandB = pow(max(0.0, sin(d.x * 3.4 - d.z * 4.2 + 2.0)), 8.0) * exp(-abs(d.y + 0.12) * 4.8);
        col += vec3(0.12, 1.15, 0.72) * bandA * 1.2;
        col += vec3(0.18, 0.42, 1.45) * bandB * 1.05;
        col += vec3(0.72, 0.48, 0.20) * exp(-abs(d.y - 0.02) * 7.0) * 0.5;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(38, 48, 32), domeMaterial));

  const panelGeometry = new THREE.PlaneGeometry(1, 1);
  const panelSpecs = [
    { rgb: [0.18, 4.8, 3.2], pos: [-9, 7, 4], scale: [8, 14, 1] },
    { rgb: [0.20, 2.6, 5.6], pos: [10, 8, 5], scale: [7, 15, 1] },
    { rgb: [5.4, 2.8, 0.75], pos: [8, 10, -7], scale: [10, 7, 1] },
    { rgb: [3.6, 0.7, 1.0], pos: [-10, 8, -5], scale: [7, 9, 1] },
    { rgb: [1.3, 1.0, 5.6], pos: [0, 12, -10], scale: [12, 8, 1] },
    { rgb: [1.2, 3.8, 4.1], pos: [0, -1, 11], scale: [16, 7, 1] },
    { rgb: [4.2, 2.2, 0.6], pos: [-12, -2, -2], scale: [5, 8, 1] },
  ];

  for (const spec of panelSpecs) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(spec.rgb[0], spec.rgb[1], spec.rgb[2]),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(panelGeometry, material);
    mesh.position.set(...spec.pos);
    mesh.scale.set(...spec.scale);
    mesh.lookAt(0, 4, 0);
    envScene.add(mesh);
  }

  const orbGeometry = new THREE.SphereGeometry(1, 24, 16);
  const orbSpecs = [
    { rgb: [0.18, 4.4, 2.5], pos: [-7, 5, 7], scale: 1.2 },
    { rgb: [0.3, 2.8, 5.2], pos: [7, 3, 7], scale: 1.0 },
    { rgb: [5.6, 3.0, 0.7], pos: [4, 10, -5], scale: 1.35 },
    { rgb: [4.5, 0.9, 1.4], pos: [-5, 9, -5], scale: 1.1 },
    { rgb: [1.2, 0.8, 5.8], pos: [0, 11, 2], scale: 1.25 },
    { rgb: [0.4, 3.8, 4.8], pos: [-8, 1, -7], scale: 0.85 },
  ];
  for (const spec of orbSpecs) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(...spec.rgb),
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(orbGeometry, material);
    mesh.position.set(...spec.pos);
    mesh.scale.setScalar(spec.scale);
    envScene.add(mesh);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const renderTarget = pmrem.fromScene(envScene, 0.028, 0.1, 100);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose();
    }
  });

  return renderTarget;
}

export function buildMountainRing({ radius, height, phase, layer, segments = 144 }) {
  const rows = 5;
  const radialOffsets = [-0.145, -0.058, 0.0, 0.062, 0.155];
  const rowUv = [0.0, 0.31, 1.0, 0.43, 0.0];
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let col = 0; col <= segments; col++) {
    const u = col / segments;
    const theta = u * TAU;
    const alpinePeaks = 0.34 * Math.pow(Math.abs(Math.sin(theta * 7.0 + phase * 1.35)), 0.58)
      + 0.18 * Math.pow(Math.abs(Math.sin(theta * 13.0 - phase * 0.82)), 0.72)
      + 0.08 * Math.pow(Math.abs(Math.sin(theta * 23.0 + phase * 2.3)), 0.9);
    const ridge = height * (
      0.25
      + 0.17 * Math.sin(3 * theta + phase)
      + 0.11 * Math.sin(5 * theta + phase * 0.71 + 1.4)
      + 0.065 * Math.sin(9 * theta + phase * 1.87)
      + alpinePeaks
    ) * (0.84 + 0.25 * Math.pow(Math.abs(Math.sin(theta * 4.0 + phase * 0.6)), 2.2));

    const rowAltitudes = [-1.8, ridge * 0.26, ridge, ridge * 0.39, -1.8];
    for (let row = 0; row < rows; row++) {
      const r = radius + radius * radialOffsets[row] + Math.sin(theta * 7 + row * 1.3 + phase) * radius * 0.006;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      positions.push(x, rowAltitudes[row], z);
      uvs.push(u, rowUv[row]);
    }
  }

  for (let col = 0; col < segments; col++) {
    for (let row = 0; row < rows - 1; row++) {
      const a = col * rows + row;
      const b = (col + 1) * rows + row;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return { geometry, layer };
}

export function buildStarGeometry() {
  const vertices = [];
  const outline = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? 1.0 : 0.43;
    outline.push(new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, 0));
  }
  const front = new THREE.Vector3(0, 0, 0.34);
  const back = new THREE.Vector3(0, 0, -0.34);

  for (let i = 0; i < 10; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % 10];
    vertices.push(front.x, front.y, front.z, a.x, a.y, a.z, b.x, b.y, b.z);
    vertices.push(back.x, back.y, back.z, b.x, b.y, b.z, a.x, a.y, a.z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildRibbonGeometry(phase, width, twistOffset = 0, radialOffset = 0) {
  const samples = 460;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const centerAt = (t) => {
    const y = 1.70 + t * 10.00;
    const angle = phase + t * Math.PI * 2 * 2.12 + Math.sin(t * Math.PI * 2.0 + phase * 0.8) * 0.13;
    const radius = treeRadiusAt(y) + 0.245 + Math.sin(t * Math.PI * 7.0 + phase) * 0.034;
    return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  };

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const center = centerAt(t);
    const before = centerAt(Math.max(0, t - 0.0015));
    const after = centerAt(Math.min(1, t + 0.0015));
    const tangent = after.sub(before).normalize();
    const radial = new THREE.Vector3(center.x, 0, center.z).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, radial).normalize();
    const twist = t * TAU * 3.0 + phase * 0.4 + twistOffset;
    const ribbonSide = side.clone().multiplyScalar(Math.cos(twist)).addScaledVector(radial, Math.sin(twist)).normalize();
    const halfWidth = width * (0.78 + 0.22 * Math.sin(Math.PI * t)) * 0.5;
    const offsetCenter = center.clone().addScaledVector(radial, radialOffset);

    const pA = offsetCenter.clone().addScaledVector(ribbonSide, -halfWidth);
    const pB = offsetCenter.clone().addScaledVector(ribbonSide, halfWidth);
    positions.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
    normals.push(radial.x, radial.y, radial.z, radial.x, radial.y, radial.z);
    uvs.push(t, 0, t, 1);

    if (i < samples) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, c, d, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}


