export const starVertex = /* glsl */ `
  precision highp float;

  attribute float aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aGlow;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWind;
  uniform float uSizeScale;
  uniform float uAlphaScale;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  vec3 palette(float t) {
    t = clamp(t, 0.0, 1.0);
    if (t < 0.17) return mix(vec3(0.0, 0.42, 0.25), vec3(0.01, 0.90, 0.53), t / 0.17);
    if (t < 0.44) return mix(vec3(0.14, 0.58, 0.94), vec3(0.52, 0.88, 1.0), (t - 0.17) / 0.27);
    if (t < 0.70) return mix(vec3(0.94, 0.38, 0.07), vec3(1.0, 0.72, 0.27), (t - 0.44) / 0.26);
    return mix(vec3(0.92, 0.24, 0.37), vec3(1.0, 0.52, 0.55), (t - 0.70) / 0.30);
  }

  void main() {
    vec3 pos = position;
    float heightFactor = smoothstep(1.4, 12.6, pos.y);
    float phase = aPhase * 6.2831853;

    float sway = sin(uTime * 0.66 + phase + pos.y * 0.31);
    float secondary = sin(uTime * 1.07 + phase * 2.4 + pos.z * 0.42);
    pos.x += (sway * 0.036 + secondary * 0.009) * (0.35 + heightFactor) * uWind;
    pos.z += (cos(uTime * 0.57 + phase * 1.3 + pos.y * 0.27) * 0.030) * (0.35 + heightFactor) * uWind;
    pos.y += sin(uTime * 0.83 + phase * 1.8) * 0.013 * (0.4 + heightFactor) * uWind;

    // A barely perceptible breathing volume keeps the silhouette alive.
    float breath = 1.0 + sin(uTime * 0.46 + pos.y * 0.36 + aPhase * 2.1) * 0.0065 * heightFactor;
    pos.xz *= breath;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float distanceScale = 18.0 / max(3.2, -mvPosition.z);
    gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * distanceScale, 1.0, 38.0 * uPixelRatio);

    float slowFlicker = 0.68 + 0.32 * sin(uTime * (1.25 + aPhase * 3.8) + phase * 4.0);
    float spark = pow(max(0.0, sin(uTime * (0.9 + aPhase) + phase * 9.0)), 18.0);
    float farBlend = smoothstep(12.0, 34.0, -mvPosition.z);
    float proximity = mix(1.56, 1.05, farBlend);
    vAlpha = mix(0.26, 0.70, aGlow) * (slowFlicker * 0.72 + spark * 0.52) * proximity * uAlphaScale;
    vColor = palette(aColor) * (0.88 + aGlow * 0.58 + spark * 1.35) * mix(1.0, 0.9, farBlend);
    vSize = aSize;
  }
`;

export const starFragment = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float core = exp(-r * r * 14.0);
    float halo = exp(-r * r * 3.6) * 0.44;
    float horizontal = exp(-abs(p.x) * 58.0) * exp(-abs(p.y) * 8.0) * 0.62;
    float vertical = exp(-abs(p.y) * 58.0) * exp(-abs(p.x) * 8.0) * 0.45;
    float glint = (horizontal + vertical) * smoothstep(0.38, 0.95, vSize / 5.5);

    float intensity = core * 1.34 + halo * 0.34 + glint * 0.48;
    float alpha = clamp(core * 0.96 + halo * 0.74 + glint * 0.62, 0.0, 1.0) * clamp(vAlpha, 0.0, 0.96);
    gl_FragColor = vec4(vColor * intensity, alpha);
  }
`;

export const flowVertex = /* glsl */ `
  precision highp float;

  attribute float aPhase;
  attribute float aSpeed;
  attribute float aHeight;
  attribute float aAngle;
  attribute float aSide;
  attribute float aSize;
  attribute float aColor;
  attribute float aOrbit;
  attribute float aGlow;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  vec3 palette(float t) {
    t = clamp(t, 0.0, 1.0);
    if (t < 0.17) return mix(vec3(0.0, 0.50, 0.29), vec3(0.02, 1.05, 0.61), t / 0.17);
    if (t < 0.44) return mix(vec3(0.16, 0.68, 1.05), vec3(0.64, 0.95, 1.0), (t - 0.17) / 0.27);
    if (t < 0.70) return mix(vec3(1.05, 0.43, 0.08), vec3(1.0, 0.76, 0.30), (t - 0.44) / 0.26);
    return mix(vec3(1.0, 0.27, 0.42), vec3(1.0, 0.55, 0.59), (t - 0.70) / 0.30);
  }

  float treeRadius(float y) {
    return max(0.045, 3.66 * (1.0 - clamp((y - 1.55) / 10.85, 0.0, 1.0)));
  }

  void main() {
    float life = fract(aPhase + uTime * aSpeed);
    float y = position.y + life * aHeight;
    float phase = life * 6.2831853 + aPhase * 18.0;

    // Each mote leaves a branch tip, rides the spiral envelope upward and fades as dust.
    float envelope = treeRadius(y);
    float bloom = sin(life * 3.1415926);
    float radius = envelope * (1.025 + 0.055 * aSide) + bloom * (0.13 + 0.17 * aGlow);
    radius += sin(life * 9.0 + aPhase * 22.0) * 0.045;
    float angle = aAngle + life * aOrbit * aSide + uTime * 0.035 * aSide;

    vec3 pos = vec3(cos(angle) * radius, y, sin(angle) * radius);
    pos.x += sin(uTime * 0.95 + phase) * 0.026 * bloom;
    pos.z += cos(uTime * 0.82 + phase * 1.2) * 0.026 * bloom;
    pos.y += sin(uTime * 1.3 + phase) * 0.035 * bloom;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float distanceScale = 18.5 / max(3.2, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * distanceScale, 1.0, 36.0 * uPixelRatio);

    float edgeFade = smoothstep(0.0, 0.07, life) * (1.0 - smoothstep(0.82, 1.0, life));
    float fade = pow(bloom, 0.55) * edgeFade;
    float shimmer = 0.68 + 0.32 * sin(uTime * (1.7 + aPhase * 2.5) + phase * 6.0);
    float proximity = mix(1.55, 0.84, smoothstep(12.0, 34.0, -mvPosition.z));
    vAlpha = fade * shimmer * (0.34 + aGlow * 0.48) * proximity;
    vColor = palette(aColor) * (0.88 + aGlow * 0.76);
    vSize = aSize;
  }
`;

export const flowFragment = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float core = exp(-r * r * 20.0);
    float halo = exp(-r * r * 4.8) * 0.28;
    float trail = exp(-abs(p.x) * 50.0) * exp(-abs(p.y) * 9.0) * 0.42;
    float intensity = core * 1.55 + halo * 0.2 + trail * 0.38;
    float alpha = clamp(core * 0.9 + halo * 0.34 + trail * 0.55, 0.0, 1.0) * vAlpha;
    gl_FragColor = vec4(vColor * intensity, alpha);
  }
`;

export const dustVertex = /* glsl */ `
  precision highp float;

  attribute float aPhase;
  attribute float aSize;
  attribute float aColor;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSpread;

  varying vec3 vColor;
  varying float vAlpha;

  vec3 palette(float t) {
    t = clamp(t, 0.0, 1.0);
    if (t < 0.17) return vec3(0.02, 0.72, 0.50);
    if (t < 0.44) return mix(vec3(0.22, 0.62, 0.92), vec3(0.66, 0.90, 1.0), (t - 0.17) / 0.27);
    if (t < 0.70) return mix(vec3(0.98, 0.45, 0.12), vec3(1.0, 0.74, 0.34), (t - 0.44) / 0.26);
    return mix(vec3(0.96, 0.30, 0.43), vec3(1.0, 0.55, 0.57), (t - 0.70) / 0.30);
  }

  void main() {
    vec3 pos = position;
    float r = max(0.35, length(pos.xz));
    float angle = uTime * aSpeed * (0.25 + 1.4 / (r + 1.0));
    float c = cos(angle), s = sin(angle);
    pos.xz = mat2(c, -s, s, c) * pos.xz;
    r = length(pos.xz);
    pos.xz *= 1.0 + 0.045 * sin(uTime * 0.36 + aPhase * 12.0 + r * 0.5);
    pos.y += sin(uTime * 0.52 + aPhase * 23.0 + r * 0.4) * 0.14;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uPixelRatio * (21.0 / max(3.0, -mvPosition.z)), 1.5, 34.0 * uPixelRatio);

    float twinkle = 0.54 + 0.46 * sin(uTime * (0.55 + aPhase) + aPhase * 31.0);
    vColor = palette(aColor);
    vAlpha = (0.045 + 0.115 * aPhase) * (0.55 + 0.45 * twinkle);
  }
`;

export const dustFragment = /* glsl */ `
  precision highp float;

  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;
    float cloud = exp(-r * r * 4.8) * (0.36 + 0.20 * exp(-r * r * 30.0));
    float grain = exp(-r * r * 23.0) * 0.46;
    float alpha = (cloud + grain) * vAlpha * uOpacity;
    gl_FragColor = vec4(vColor * (0.42 + grain * 1.45), alpha);
  }
`;

export const ribbonVertex = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uTwist;
  varying vec2 vUv;
  varying float vViewDepth;

  void main() {
    vUv = uv;
    vec3 transformed = position;
    transformed += normal * sin(uv.x * 18.0 - uTime * 0.7 + uTwist) * 0.014;
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vViewDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const ribbonFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uPhase;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  varying float vViewDepth;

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
    float across = vUv.y * 2.0 - 1.0;
    float edge = pow(max(0.0, 1.0 - abs(across)), 0.62);
    float fibers = noise(vec2(vUv.x * 74.0, across * 5.0 + uTime * 0.12));
    float longWave = 0.5 + 0.5 * sin((vUv.x * 7.0 - uTime * 0.17 + uPhase) * 6.2831853);
    float pulse = pow(max(0.0, sin((vUv.x * 5.0 - uTime * 0.34 + uPhase) * 6.2831853)), 12.0);
    float pulseB = pow(max(0.0, sin((vUv.x * 11.0 + uTime * 0.21 - uPhase * 1.4) * 6.2831853)), 20.0);
    float hotEdge = exp(-abs(abs(across) - 0.76) * 14.0) * 0.34;
    float energy = 0.24 + longWave * 0.38 + pulse * 2.65 + pulseB * 1.7 + hotEdge;
    float ends = smoothstep(0.0, 0.035, vUv.x) * (1.0 - smoothstep(0.955, 1.0, vUv.x));
    float depthFade = smoothstep(2.0, 6.0, vViewDepth);
    float alpha = clamp(edge * energy * (0.60 + 0.40 * fibers) * ends * depthFade * uOpacity, 0.0, 1.0);

    vec3 tint = mix(uColorA, uColorB, clamp(longWave * 0.74 + pulse * 0.32, 0.0, 1.0));
    vec3 color = tint * (0.86 + energy * 0.34) + vec3(1.0, 0.88, 0.68) * (pulse + pulseB) * 0.19;
    gl_FragColor = vec4(color, alpha);
  }
`;







