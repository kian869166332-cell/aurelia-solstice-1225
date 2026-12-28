export const iceVertex = /* glsl */ `
  precision highp float;
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    vUv = textureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const iceFragment = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform vec3 color;
  uniform float uTime;
  varying vec4 vUv;
  varying vec3 vWorldPosition;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = rot * p * 2.03 + 8.1;
      amp *= 0.5;
    }
    return value;
  }

  // Returns nearest feature-point distance and distance-to-Voronoi-cell-edge.
  vec2 voronoiEdge(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    vec2 mg = vec2(0.0);
    vec2 mr = vec2(0.0);
    float md = 8.0;

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md) {
          md = d;
          mr = r;
          mg = g;
        }
      }
    }

    float edge = 8.0;
    for (int j = -2; j <= 2; j++) {
      for (int i = -2; i <= 2; i++) {
        vec2 g = mg + vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        vec2 r = g + o - f;
        vec2 diff = r - mr;
        if (dot(diff, diff) > 0.0001) {
          edge = min(edge, dot(0.5 * (mr + r), normalize(diff)));
        }
      }
    }
    return vec2(sqrt(md), edge);
  }

  float hexDistance(vec2 p) {
    p = abs(p);
    return max(p.x * 0.8660254 + p.y * 0.5, p.y);
  }

  void main() {
    vec2 wx = vWorldPosition.xz;
    float radius = length(wx);

    // Fine, non-repeating freezing distortion of the planar mirror image.
    float n1 = fbm(wx * 0.74 + vec2(uTime * 0.015, 0.0));
    float n2 = fbm(wx * 0.74 + vec2(4.2, -uTime * 0.013));
    vec2 distortion = (vec2(n1, n2) - 0.5) * vec2(0.0065, 0.0048);
    float wake = sin(radius * 1.55 - uTime * 0.9) * exp(-radius * 0.07);
    distortion += normalize(wx + 0.0001) * wake * 0.0014;
    vec4 projected = vUv;
    projected.xy += distortion * projected.w;

    vec3 reflection = texture2DProj(tDiffuse, projected).rgb;
    vec3 viewVector = normalize(cameraPosition - vWorldPosition);
    float cosTheta = clamp(viewVector.y, 0.0, 1.0);
    float fresnel = pow(1.0 - cosTheta, 3.15);

    // Obsidian polar water under a clear, black-blue ice sheet.
    float frostNoise = fbm(wx * 0.28 + vec2(3.7, uTime * 0.006));
    vec3 deep = mix(vec3(0.0025, 0.010, 0.024), vec3(0.012, 0.040, 0.058), frostNoise * 0.56);
    vec3 sheen = vec3(0.014, 0.064, 0.080) * pow(max(0.0, 1.0 - cosTheta), 2.5) * (0.18 + 0.28 * frostNoise);
    vec3 col = deep + sheen;

    // Real mirrored tree, gifts and sky, protected in the shadows while glassy at grazing angles.
    vec3 mirrorTint = mix(vec3(0.45, 0.69, 0.82), vec3(0.72, 0.91, 0.96), fresnel);
    col += reflection * mirrorTint * (0.39 + 0.49 * fresnel);

    // Multi-scale ice fracture network; only a sparse subset of cells catches light.
    vec2 macroV = voronoiEdge(wx * 0.43 + vec2(3.1, 7.4));
    vec2 microV = voronoiEdge(wx * 1.16 + vec2(-8.0, 2.6));
    float sparseCell = smoothstep(0.52, 0.9, hash21(floor(wx * 0.43 + vec2(3.1, 7.4)) + 13.0));
    float macroCrack = (1.0 - smoothstep(0.0, 0.050, macroV.y)) * (0.26 + sparseCell * 0.68);
    float microCrack = (1.0 - smoothstep(0.0, 0.028, microV.y)) * smoothstep(0.42, 0.82, hash21(floor(wx * 1.16) + 2.4)) * 0.48;
    float veinCore = (1.0 - smoothstep(0.0, 0.017, macroV.y)) * sparseCell;
    vec3 crackColor = mix(vec3(0.08, 0.34, 0.44), vec3(0.56, 0.88, 0.94), veinCore);
    col += crackColor * (macroCrack * 0.42 + microCrack * 0.25 + veinCore * 0.38);

    // Pale cyan hexagonal star diagram etched into the lake around the plinth.
    float hd = hexDistance(wx);
    float hexA = 1.0 - smoothstep(0.0, 0.075, abs(hd - 7.4));
    float hexB = 1.0 - smoothstep(0.0, 0.060, abs(hd - 10.6));
    float hexC = 1.0 - smoothstep(0.0, 0.050, abs(hd - 14.4));
    float angle = atan(wx.y, wx.x);
    float sector = 1.04719755;
    float localAngle = abs(mod(angle + sector * 0.5, sector) - sector * 0.5);
    float spokeDistance = abs(sin(localAngle)) * radius;
    float spokes = (1.0 - smoothstep(0.0, 0.045, spokeDistance)) * smoothstep(7.2, 7.9, radius) * (1.0 - smoothstep(13.7, 14.5, radius));
    float starPoints = exp(-pow((sin(angle * 6.0)) * radius * 0.19, 2.0)) * (1.0 - smoothstep(0.0, 0.075, abs(hd - 10.6)));
    float diagram = hexA * 0.95 + hexB * 0.62 + hexC * 0.30 + spokes * 0.46 + starPoints * 0.78;
    float hexPulse = 0.62 + 0.38 * sin(uTime * 0.66 - hd * 0.58);
    float diagramFade = smoothstep(4.05, 4.9, radius) * (1.0 - smoothstep(18.0, 25.0, radius));
    col += vec3(0.040, 0.54, 0.66) * diagram * hexPulse * diagramFade * 0.29;

    // Soft concentric shockwaves radiating from the trunk across the ice.
    float waveCoord = fract(radius * 0.068 - uTime * 0.088);
    float waveA = exp(-pow((waveCoord - 0.48) * 10.5, 2.0));
    float waveCoordB = fract(radius * 0.068 - uTime * 0.088 + 0.5);
    float waveB = exp(-pow((waveCoordB - 0.48) * 13.0, 2.0));
    float waveMask = smoothstep(4.1, 5.3, radius) * (1.0 - smoothstep(25.0, 44.0, radius));
    float waves = (waveA * 0.72 + waveB * 0.40) * waveMask;
    col += vec3(0.10, 0.72, 0.76) * waves * (0.10 + 0.08 * frostNoise);

    // Subtle cyan-white frost bloom near the horizon, then fade the finite plane into night.
    float horizonFrost = smoothstep(34.0, 84.0, radius) * 0.28;
    col += vec3(0.035, 0.105, 0.135) * horizonFrost * (0.42 + 0.58 * frostNoise);
    float farFade = smoothstep(55.0, 96.0, radius);
    col = mix(col, vec3(0.006, 0.020, 0.038), farFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const beamVertex = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPosition = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const beamFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float facing = abs(dot(normalize(vWorldNormal), viewDir));
    float softBody = pow(facing, 1.45);

    float vertical = smoothstep(0.0, 0.055, vUv.y) * (1.0 - smoothstep(0.44, 1.0, vUv.y));
    float rays = noise(vec2(vUv.x * 27.0 + uTime * 0.085, vUv.y * 3.6 - uTime * 0.10));
    float fine = 0.62 + 0.38 * sin(vUv.x * 165.0 + sin(vUv.y * 14.0 - uTime) * 2.4 + uTime * 0.28);
    float strands = pow(max(0.0, noise(vec2(vUv.x * 82.0, vUv.y * 2.1 - uTime * 0.20))), 2.2);
    float energy = softBody * vertical * (0.18 + rays * 0.36 + fine * 0.10 + strands * 0.52);
    float alpha = clamp(energy * uOpacity, 0.0, 1.0);

    vec3 tint = mix(uColorA, uColorB, smoothstep(0.05, 0.58, vUv.y + (rays - 0.5) * 0.22));
    vec3 col = tint * (1.0 + rays * 1.3 + strands * 2.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const holoVertex = /* glsl */ `
  precision highp float;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPosition;

  void main() {
    vLocalPosition = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPosition = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const holoFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uHue;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPosition;

  void main() {
    vec3 normal = normalize(vNormalWorld) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float ndv = abs(dot(normal, viewDir));
    float fresnel = pow(1.0 - ndv, 2.15);

    vec3 rainbow = 0.5 + 0.5 * cos(6.2831853 * (
      vec3(0.0, 0.33, 0.67)
      + uHue
      + fresnel * 0.72
      + vLocalPosition.y * 0.34
      + uTime * 0.035
    ));
    float scan = 0.72 + 0.28 * sin(vLocalPosition.y * 44.0 - uTime * 2.7 + vLocalPosition.x * 7.0);
    float facet = 0.55 + 0.45 * smoothstep(-0.2, 0.8, dot(normal, normalize(vec3(-0.4, 0.76, 0.52))));
    vec3 col = (rainbow * 0.74 + vec3(0.07, 0.28, 0.37)) * (0.82 + fresnel * 1.55 + facet * 0.25);
    float alpha = clamp((0.075 + fresnel * 0.70) * scan, 0.0, 1.0) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const nebulaVertex = /* glsl */ `
  precision highp float;
  varying vec3 vLocal;
  varying vec3 vNormalLocal;

  void main() {
    vLocal = position;
    vNormalLocal = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const nebulaFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uPhase;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec3 vLocal;
  varying vec3 vNormalLocal;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float value = 0.0;
    float amp = 0.55;
    for (int i = 0; i < 3; i++) {
      value += amp * noise3(p);
      p = p * 2.07 + vec3(3.1, 5.7, 1.9);
      amp *= 0.48;
    }
    return value;
  }

  void main() {
    vec3 p = normalize(vLocal);
    float t = uTime * 0.12 + uPhase;
    float swirl = sin(p.y * 6.0 + p.x * 3.2 + t * 1.8) * 0.5 + 0.5;
    vec3 cloudCoord = vec3(p.x * 2.6 + sin(p.y * 3.7 + t), p.y * 3.2 + cos(p.z * 2.6 - t * 0.7), p.z * 2.6 + t * 0.18);
    float cloud = fbm3(cloudCoord);
    float density = smoothstep(0.24, 0.82, cloud * 0.74 + swirl * 0.36);
    float veins = pow(max(0.0, sin(cloud * 18.0 + p.y * 7.0 - t * 2.3)), 10.0);
    float pulse = 0.84 + 0.16 * sin(t * 3.2 + p.x * 4.0);
    vec3 col = mix(uColorA, uColorB, density);
    col = mix(col, uColorC, veins * 0.72 + pow(density, 3.0) * 0.28);
    col *= (0.68 + density * 1.10 + veins * 1.08) * pulse * 0.88;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const mountainVertex = /* glsl */ `
  precision highp float;

  varying vec3 vWorldPosition;
  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPosition = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const mountainFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uLayer;
  varying vec3 vWorldPosition;
  varying vec2 vUv;
  varying vec3 vNormalWorld;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = mat2(0.82, -0.57, 0.57, 0.82) * p * 2.05 + 4.7;
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    float terrainNoise = fbm(vWorldPosition.xz * 0.18 + vec2(vWorldPosition.y * 0.11, uTime * 0.004));
    float fineNoise = fbm(vWorldPosition.xz * 0.54 - vWorldPosition.y * 0.31);
    float elevation = clamp(vUv.y + (terrainNoise - 0.5) * 0.19, 0.0, 1.0);

    vec3 normal = normalize(vNormalWorld) * (gl_FrontFacing ? 1.0 : -1.0);
    float directional = clamp(dot(normal, normalize(vec3(-0.52, 0.72, 0.46))) * 0.5 + 0.5, 0.0, 1.0);
    float facet = 0.76 + 0.24 * step(0.48, fineNoise);

    vec3 lowRock = vec3(0.004, 0.015, 0.038);
    vec3 highRock = vec3(0.022, 0.068, 0.125);
    vec3 rock = mix(lowRock, highRock, smoothstep(0.04, 0.88, elevation)) * (0.46 + directional * 0.74) * facet;

    float snowBank = 0.735 + (terrainNoise - 0.5) * 0.30 + (fineNoise - 0.5) * 0.12;
    float snowMask = smoothstep(snowBank - 0.09, snowBank + 0.10, elevation + directional * 0.085);
    vec3 snowShadow = vec3(0.042, 0.105, 0.205);
    vec3 snowLit = vec3(0.235, 0.43, 0.60);
    vec3 snow = mix(snowShadow, snowLit, clamp(0.12 + directional * 0.82 + fineNoise * 0.12, 0.0, 1.0));
    snow *= 0.66 + 0.25 * smoothstep(0.26, 0.9, elevation);

    vec3 col = mix(rock, snow, snowMask);
    col += vec3(0.032, 0.105, 0.17) * pow(max(elevation, 0.0), 5.0) * 0.34;

    // Atmospheric perspective pushes each successive ridge into cold blue depth.
    float air = mix(0.14, 0.86, uLayer);
    vec3 distantAir = mix(vec3(0.009, 0.030, 0.058), vec3(0.025, 0.072, 0.108), smoothstep(0.0, 0.8, vUv.y));
    col = mix(col, distantAir, air);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const auraVertex = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const auraFragment = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float halo = exp(-r * r * 7.5) * 0.52;
    float core = exp(-r * r * 54.0) * 1.35;
    float rays = pow(max(0.0, 1.0 - abs(p.x) * 32.0), 2.0) * exp(-abs(p.y) * 9.0);
    float raysB = pow(max(0.0, 1.0 - abs(p.y) * 32.0), 2.0) * exp(-abs(p.x) * 9.0);
    float pulse = 0.82 + 0.18 * sin(uTime * 1.4);
    float alpha = (halo + core + (rays + raysB) * 0.48) * uOpacity * pulse;
    gl_FragColor = vec4(uColor * (0.75 + core * 1.4), clamp(alpha, 0.0, 1.0));
  }
`;






