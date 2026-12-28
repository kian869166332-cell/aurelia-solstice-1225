import * as THREE from 'three';
import { holoVertex, holoFragment, nebulaVertex, nebulaFragment, beamVertex, beamFragment } from '../shaders/surfaces.js';
import {
  STAR_Y,
  TAU,
  makeRng,
  range,
  pickWeighted,
  treeRadiusAt,
  buildStarGeometry,
} from './utils.js';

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

export function createOrnaments(sharedUniforms, glowTexture, lowQuality = false) {
  const group = new THREE.Group();
  group.name = 'PbrGlassNebulaOrnaments';
  const rng = makeRng(412025);
  const count = lowQuality ? 24 : 30;

  const palettes = [
    {
      name: 'emerald',
      tint: 0xd9fff5,
      attenuation: 0x0a9f83,
      glow: hdrColor(0.26, 1.8, 1.28),
      nebA: hdrColor(0.012, 0.15, 0.13),
      nebB: hdrColor(0.05, 0.92, 0.60),
      nebC: hdrColor(1.15, 0.86, 0.36),
    },
    {
      name: 'glacier',
      tint: 0xe4f5ff,
      attenuation: 0x197eb4,
      glow: hdrColor(0.26, 1.22, 1.9),
      nebA: hdrColor(0.01, 0.08, 0.22),
      nebB: hdrColor(0.12, 0.72, 1.0),
      nebC: hdrColor(1.2, 1.18, 0.72),
    },
    {
      name: 'champagne',
      tint: 0xfff1d6,
      attenuation: 0xb27326,
      glow: hdrColor(1.65, 1.02, 0.44),
      nebA: hdrColor(0.18, 0.065, 0.012),
      nebB: hdrColor(1.0, 0.60, 0.20),
      nebC: hdrColor(0.95, 1.12, 0.70),
    },
    {
      name: 'rose',
      tint: 0xffe3e5,
      attenuation: 0xa94b66,
      glow: hdrColor(1.6, 0.62, 0.70),
      nebA: hdrColor(0.2, 0.02, 0.07),
      nebB: hdrColor(1.0, 0.37, 0.48),
      nebC: hdrColor(1.2, 0.82, 0.62),
    },
    {
      name: 'violet',
      tint: 0xebe8ff,
      attenuation: 0x5842a8,
      glow: hdrColor(0.78, 0.56, 1.9),
      nebA: hdrColor(0.06, 0.025, 0.2),
      nebB: hdrColor(0.48, 0.34, 1.0),
      nebC: hdrColor(0.42, 1.08, 1.12),
    },
  ];

  const glassGeometry = new THREE.SphereGeometry(1, 44, 30);
  const nebulaGeometry = new THREE.IcosahedronGeometry(0.39, 3);
  const capNeckGeometry = new THREE.CylinderGeometry(0.13, 0.18, 0.13, 18, 1);
  const capLoopGeometry = new THREE.TorusGeometry(0.17, 0.036, 8, 24);
  const capMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd8b06b,
    metalness: 0.9,
    roughness: 0.17,
    clearcoat: 0.8,
    envMapIntensity: 2.4,
  });

  const variants = palettes.map((palette, index) => {
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      name: `NebulaGlass_${palette.name}`,
      color: palette.tint,
      metalness: 0.0,
      roughness: 0.015,
      transmission: 0.90,
      thickness: 0.72,
      ior: 1.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.012,
      iridescence: 0.68,
      iridescenceIOR: 1.34,
      iridescenceThicknessRange: [120, 560],
      attenuationColor: palette.attenuation,
      attenuationDistance: 3.2,
      envMapIntensity: 4.15,
      specularIntensity: 1.0,
      side: THREE.FrontSide,
    });

    const nebulaMaterial = new THREE.ShaderMaterial({
      name: `NebulaCore_${palette.name}`,
      uniforms: {
        uTime: sharedUniforms.time,
        uPhase: { value: index * 1.37 },
        uColorA: { value: palette.nebA },
        uColorB: { value: palette.nebB },
        uColorC: { value: palette.nebC },
      },
      vertexShader: nebulaVertex,
      fragmentShader: nebulaFragment,
      side: THREE.FrontSide,
      toneMapped: false,
    });

    const spriteMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: palette.glow,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });

    return { glassMaterial, nebulaMaterial, spriteMaterial };
  });

  const selectedVariants = [];
  const placementWeights = [0.28, 0.23, 0.23, 0.16, 0.10];

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    const y = THREE.MathUtils.clamp(2.05 + t * 8.95 + (rng() - 0.5) * 0.48, 1.95, 11.35);
    const angle = i * 2.39996323 + 0.62 + (rng() - 0.5) * 0.28;
    const baseRadius = treeRadiusAt(y);
    const radius = baseRadius * (0.80 + rng() * 0.18) + 0.18;
    const scale = range(rng, 0.185, 0.292) * (1.07 - t * 0.20) + (rng() < 0.16 ? 0.042 : 0);
    const variantIndex = pickWeighted(rng, placementWeights);
    const variant = variants[variantIndex];
    selectedVariants.push(variant);

    const ornament = new THREE.Group();
    ornament.name = `NebulaOrnament_${i + 1}`;
    ornament.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    ornament.scale.setScalar(scale);

    const core = new THREE.Mesh(nebulaGeometry, variant.nebulaMaterial);
    core.renderOrder = 2;
    ornament.add(core);

    const glass = new THREE.Mesh(glassGeometry, variant.glassMaterial);
    glass.renderOrder = 4;
    ornament.add(glass);

    const neck = new THREE.Mesh(capNeckGeometry, capMaterial);
    neck.position.y = 1.01;
    ornament.add(neck);
    const loop = new THREE.Mesh(capLoopGeometry, capMaterial);
    loop.position.y = 1.15;
    ornament.add(loop);

    const halo = new THREE.Sprite(variant.spriteMaterial);
    halo.scale.set(2.15, 2.15, 1);
    halo.renderOrder = 9;
    ornament.add(halo);

    ornament.userData.baseY = y;
    ornament.userData.phase = rng() * TAU;
    ornament.userData.bob = range(rng, 0.035, 0.075);
    ornament.userData.spin = range(rng, -0.16, 0.16);
    ornament.userData.baseRotation = rng() * TAU;
    ornament.userData.ornament = true;
    group.add(ornament);
  }

  group.userData.variants = selectedVariants;
  return group;
}

export function createHoloCrystals(sharedUniforms, lowQuality = false) {
  const group = new THREE.Group();
  group.name = 'HolographicPolyhedralPrisms';
  const rng = makeRng(612025);
  const count = lowQuality ? 24 : 32;

  const geometries = [
    new THREE.OctahedronGeometry(1, 0),
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.TetrahedronGeometry(1, 0),
  ];
  const edgeGeometries = geometries.map((g) => new THREE.EdgesGeometry(g, 8));

  const holoMaterials = [0.0, 0.18, 0.43, 0.72].map((hue, i) => new THREE.ShaderMaterial({
    name: `HoloPrismMaterial_${i}`,
    uniforms: {
      uTime: sharedUniforms.time,
      uOpacity: { value: 0.94 },
      uHue: { value: hue },
    },
    vertexShader: holoVertex,
    fragmentShader: holoFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  }));

  const edgeMaterials = [
    { rgb: [1.2, 0.86, 0.46], opacity: 0.62 },
    { rgb: [0.28, 1.15, 1.2], opacity: 0.58 },
    { rgb: [1.15, 0.56, 0.68], opacity: 0.56 },
    { rgb: [0.74, 0.64, 1.25], opacity: 0.56 },
  ].map((spec, i) => new THREE.LineBasicMaterial({
    name: `HoloEdge_${i}`,
    color: hdrColor(...spec.rgb),
    transparent: true,
    opacity: spec.opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    const y = THREE.MathUtils.clamp(2.0 + t * 9.2 + (rng() - 0.5) * 0.4, 1.9, 11.48);
    const angle = i * 2.39996323 + 2.05 + (rng() - 0.5) * 0.24;
    const radius = treeRadiusAt(y) * range(rng, 0.91, 1.10) + range(rng, 0.17, 0.34);
    const geoIndex = i % geometries.length;
    const materialIndex = (i * 3 + Math.floor(rng() * 2)) % holoMaterials.length;

    const crystal = new THREE.Group();
    crystal.name = `HoloCrystal_${i + 1}`;
    crystal.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    crystal.scale.set(range(rng, 0.17, 0.31), range(rng, 0.38, 0.68), range(rng, 0.17, 0.31));

    const mesh = new THREE.Mesh(geometries[geoIndex], holoMaterials[materialIndex]);
    mesh.renderOrder = 7;
    crystal.add(mesh);
    const edges = new THREE.LineSegments(edgeGeometries[geoIndex], edgeMaterials[(materialIndex + i) % edgeMaterials.length]);
    edges.renderOrder = 8;
    crystal.add(edges);

    crystal.userData.baseY = y;
    crystal.userData.phase = rng() * TAU;
    crystal.userData.bob = range(rng, 0.04, 0.095);
    crystal.userData.spin = range(rng, 0.16, 0.42) * (rng() < 0.5 ? -1 : 1);
    crystal.userData.tilt = range(rng, 0.08, 0.25);
    crystal.userData.initialRotation = rng() * TAU;
    crystal.userData.holoCrystal = true;
    group.add(crystal);
  }

  return group;
}

export function createCrystalStar(sharedUniforms, glowTexture) {
  const root = new THREE.Group();
  root.name = 'CrystalStarAndGyroscopeBeacons';
  root.position.set(0, STAR_Y, 0);

  const starSpinner = new THREE.Group();
  root.add(starSpinner);

  const starGeometry = buildStarGeometry();
  const starMaterial = new THREE.MeshPhysicalMaterial({
    name: 'CutCrystalStarMaterial',
    color: 0xdafbff,
    metalness: 0.06,
    roughness: 0.025,
    transmission: 0.80,
    thickness: 0.82,
    ior: 1.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    iridescence: 1.0,
    iridescenceIOR: 1.4,
    iridescenceThicknessRange: [160, 640],
    attenuationColor: 0x66e8dd,
    attenuationDistance: 1.2,
    emissive: 0x175157,
    emissiveIntensity: 0.42,
    envMapIntensity: 2.35,
    flatShading: true,
  });

  const innerStar = new THREE.Mesh(
    starGeometry,
    new THREE.MeshBasicMaterial({
      color: hdrColor(0.55, 2.2, 1.95),
      transparent: true,
      opacity: 0.10,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  innerStar.scale.setScalar(0.72);
  innerStar.renderOrder = 14;
  starSpinner.add(innerStar);

  const star = new THREE.Mesh(starGeometry, starMaterial);
  star.scale.setScalar(0.9);
  star.renderOrder = 5;
  starSpinner.add(star);

  const edgeGeometry = new THREE.EdgesGeometry(starGeometry, 1);
  const starEdges = new THREE.LineSegments(
    edgeGeometry,
    new THREE.LineBasicMaterial({
      color: hdrColor(2.15, 1.42, 0.56),
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  starEdges.scale.setScalar(0.922);
  starEdges.renderOrder = 16;
  starSpinner.add(starEdges);

  const haloGold = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: hdrColor(2.1, 1.45, 0.66),
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  }));
  haloGold.scale.set(4.25, 4.25, 1);
  haloGold.renderOrder = 28;
  root.add(haloGold);

  const haloCyan = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: hdrColor(0.28, 1.25, 1.65),
    transparent: true,
    opacity: 0.19,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  }));
  haloCyan.scale.set(2.9, 2.9, 1);
  haloCyan.renderOrder = 27;
  root.add(haloCyan);

  const ringConfigs = [
    { radius: 1.44, tube: 0.019, rgb: [0.20, 2.35, 2.08], base: [1.16, 0.18, 0.12], speed: [0.14, 0.24, 0.05], dots: 3 },
    { radius: 1.70, tube: 0.014, rgb: [2.75, 1.56, 0.56], base: [0.56, 0.93, 0.26], speed: [-0.17, 0.11, 0.13], dots: 4 },
    { radius: 1.96, tube: 0.011, rgb: [0.95, 0.72, 2.65], base: [1.31, 0.52, 0.94], speed: [0.09, -0.19, -0.075], dots: 3 },
  ];

  const rings = [];
  const satelliteGeometry = new THREE.OctahedronGeometry(0.072, 0);
  for (let r = 0; r < ringConfigs.length; r++) {
    const cfg = ringConfigs[r];
    const ringGroup = new THREE.Group();
    const ringMaterial = additiveMaterial(cfg.rgb, 0.94);
    const torusGeometry = new THREE.TorusGeometry(cfg.radius, cfg.tube, 10, 200);
    const torus = new THREE.Mesh(torusGeometry, ringMaterial);
    torus.renderOrder = 17;
    ringGroup.add(torus);

    const dotMaterial = additiveMaterial(cfg.rgb.map((v) => v * 0.74), 0.98);
    for (let d = 0; d < cfg.dots; d++) {
      const a = (d / cfg.dots) * TAU + r * 0.74;
      const dot = new THREE.Mesh(satelliteGeometry, dotMaterial);
      dot.position.set(Math.cos(a) * cfg.radius, Math.sin(a) * cfg.radius, 0);
      dot.scale.setScalar(d === 0 ? 1.35 : 0.8 + (d % 2) * 0.25);
      dot.renderOrder = 18;
      ringGroup.add(dot);
    }

    ringGroup.rotation.set(...cfg.base);
    ringGroup.userData.base = cfg.base;
    ringGroup.userData.speed = cfg.speed;
    rings.push(ringGroup);
    root.add(ringGroup);
  }

  const light = new THREE.PointLight(0xffe1ad, 46, 16, 2);
  light.position.set(0, 0.2, 0);
  root.add(light);

  root.userData.update = (time) => {
    starSpinner.rotation.y = Math.sin(time * 0.43) * 0.24 + Math.sin(time * 1.13) * 0.025;
    starSpinner.rotation.x = Math.sin(time * 0.36) * 0.045;
    starSpinner.rotation.z = Math.sin(time * 0.31) * 0.07;
    starSpinner.position.y = Math.sin(time * 0.9) * 0.045;

    for (const ring of rings) {
      const b = ring.userData.base;
      const s = ring.userData.speed;
      ring.rotation.x = b[0] + time * s[0];
      ring.rotation.y = b[1] + time * s[1];
      ring.rotation.z = b[2] + time * s[2];
    }

    const pulse = 0.88 + 0.12 * Math.sin(time * 1.35);
    haloGold.scale.setScalar(4.15 * pulse);
    haloCyan.scale.setScalar(2.85 * (1.76 - pulse));
    starEdges.material.opacity = 0.76 + 0.14 * Math.sin(time * 1.8);
  };

  return root;
}

export function createLightBeam(sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'StarBeaconVolumetricBeam';

  const outerGeometry = new THREE.CylinderGeometry(6.6, 0.22, 43, 64, 18, true);
  const outerMaterial = new THREE.ShaderMaterial({
    name: 'BeaconBeamOuterMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uOpacity: { value: 0.24 },
      uColorA: { value: hdrColor(0.92, 0.63, 0.25) },
      uColorB: { value: hdrColor(0.13, 0.72, 0.94) },
    },
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const outer = new THREE.Mesh(outerGeometry, outerMaterial);
  outer.position.y = STAR_Y + 20.8;
  outer.renderOrder = 5;
  group.add(outer);

  const coreGeometry = new THREE.CylinderGeometry(1.55, 0.065, 41.5, 48, 14, true);
  const coreMaterial = new THREE.ShaderMaterial({
    name: 'BeaconBeamCoreMaterial',
    uniforms: {
      uTime: sharedUniforms.time,
      uOpacity: { value: 0.58 },
      uColorA: { value: hdrColor(1.6, 1.15, 0.56) },
      uColorB: { value: hdrColor(0.44, 1.34, 1.58) },
    },
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  core.position.y = STAR_Y + 20.0;
  core.renderOrder = 6;
  group.add(core);

  return group;
}





