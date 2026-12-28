export const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    // Direction-only dome: it behaves as an infinitely distant sky for both the main and mirrored cameras.
    mat4 rotationOnlyView = mat4(mat3(viewMatrix));
    gl_Position = projectionMatrix * rotationOnlyView * vec4(position, 1.0);
  }
`;

export const skyFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform vec3 uGiantDir;
  uniform float uSkyCompact;
  uniform float uCameraYaw;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = rot * p * 2.04 + 13.7;
      amp *= 0.5;
    }
    return value;
  }

  float starLayer(vec2 uv, float threshold, float time, float seed) {
    vec2 id = floor(uv);
    vec2 f = fract(uv) - 0.5;
    float h = hash21(id + seed);
    float h2 = hash21(id + seed + 17.3);
    vec2 offset = (vec2(h, h2) - 0.5) * 0.62;
    float d = length(f - offset);
    float core = smoothstep(0.115, 0.01, d);
    float twinkle = 0.52 + 0.48 * sin(time * (1.1 + h * 4.8) + h * 39.0);
    return step(threshold, h) * core * twinkle;
  }

  float auroraBand(float az, float el, float base, float phase, float frequency, float thickness) {
    float path = base
      + 0.075 * sin(az * 2.35 + uTime * 0.055 + phase)
      + 0.032 * sin(az * 6.20 - uTime * 0.040 + phase * 1.7);
    float h = (el - path) / thickness;
    float body = smoothstep(-0.025, 0.085, h) * (1.0 - smoothstep(0.34, 1.0, h));
    body = pow(body, 1.38);
    float column = fbm(vec2(az * frequency + uTime * 0.028 + phase, h * 2.5 - uTime * 0.060 + phase));
    float curtainContrast = pow(smoothstep(0.34, 0.76, column), 1.55);
    float fine = pow(0.5 + 0.5 * sin(
      az * frequency * 10.4
      + noise(vec2(az * frequency * 0.85, h * 3.6 + uTime * 0.075 + phase)) * 8.4
      - uTime * 0.22
      + phase * 3.0
    ), 1.7);
    float envelope = 0.72 + 0.42 * cos(az * 0.72 + phase * 0.7);
    return body * (0.035 + curtainContrast * (0.42 + 0.95 * fine)) * envelope;
  }

  vec2 rotate2d(vec2 p, float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c) * p;
  }

  void main() {
    vec3 worldDir = normalize(vDir);
    // Rotate the infinite sky into the curated camera-azimuth frame; moon and gas giant stay art-directed.
    float cy = cos(uCameraYaw);
    float sy = sin(uCameraYaw);
    vec3 d = vec3(cy * worldDir.x + sy * worldDir.z, worldDir.y, -sy * worldDir.x + cy * worldDir.z);
    float az = atan(d.x, -d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));

    // Deep-space ground tone: cold violet zenith and a teal atmospheric rim.
    vec3 col = mix(vec3(0.0015, 0.0045, 0.016), vec3(0.003, 0.013, 0.038), smoothstep(-0.25, 0.65, el));
    col += vec3(0.006, 0.028, 0.046) * exp(-max(el, 0.0) * 6.2);
    col = mix(col, vec3(0.002, 0.010, 0.022), smoothstep(0.02, -0.35, el));

    // Slow nebulaic dust and a diagonal galactic veil.
    float galactic = exp(-pow((el - 0.20 + 0.11 * sin(az * 1.35)) / 0.20, 2.0));
    float neb = fbm(vec2(az * 1.45 + 0.8, el * 2.7 - 0.5) + vec2(uTime * 0.008, 0.0));
    col += mix(vec3(0.045, 0.035, 0.16), vec3(0.015, 0.10, 0.14), neb)
      * smoothstep(0.43, 0.82, neb) * (0.42 + galactic * 0.58) * 0.19;

    // Two independent star strata for depth and non-repeating parallax.
    vec2 starUvA = vec2(az * 104.0, el * 146.0);
    vec2 starUvB = vec2((az + 0.21) * 212.0, (el - 0.08) * 272.0);
    float starsA = starLayer(starUvA, 0.885, uTime, 1.7);
    float starsB = starLayer(starUvB, 0.925, uTime, 7.1);
    float starTintA = hash21(floor(starUvA) + 27.4);
    float starTintB = hash21(floor(starUvB) + 9.8);
    col += mix(vec3(0.62, 0.86, 1.0), vec3(1.0, 0.78, 0.52), step(0.74, starTintA)) * starsA * 2.35;
    col += mix(vec3(0.56, 0.92, 1.0), vec3(0.80, 0.68, 1.0), step(0.68, starTintB)) * starsB * 1.55;
    col += vec3(0.30, 0.54, 0.78) * pow(galactic, 2.0) * pow(noise(vec2(az * 24.0, el * 36.0)), 3.0) * 0.19;

    // Three FBM-driven aurora curtains: emerald, electric cyan and violet.
    float a0 = auroraBand(az, el, 0.085, 0.2, 5.4, 0.235);
    float a1 = auroraBand(az, el, 0.145, 2.7, 7.1, 0.275);
    float a2 = auroraBand(az, el, 0.225, 5.0, 4.6, 0.315);
    col += vec3(0.004, 1.02, 0.42) * a0 * 0.89;
    col += vec3(0.008, 0.49, 1.24) * a1 * 0.94;
    col += vec3(0.38, 0.09, 1.12) * a2 * 0.76;
    col += vec3(0.015, 0.38, 0.32) * (a0 * a1) * 0.68;

    // Soft moon, upper-left: cratered disc with layered atmospheric bloom.
    vec3 mDir = normalize(uMoonDir);
    float mAng = acos(clamp(dot(d, mDir), -1.0, 1.0));
    float mR = mix(0.052, 0.043, uSkyCompact);
    float mDisc = 1.0 - smoothstep(mR * 0.94, mR, mAng);
    vec3 mX = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
    vec3 mY = cross(mDir, mX);
    vec2 mp = vec2(dot(d, mX), dot(d, mY)) / sin(mR);
    float mRho = length(mp);
    float crater = fbm(mp * 4.7 + 2.3) * 0.65 + fbm(mp * 9.2 - 4.1) * 0.35;
    float mare = smoothstep(0.38, 0.66, crater);
    vec3 moonSurface = mix(vec3(0.70, 0.86, 0.94), vec3(0.31, 0.48, 0.61), mare);
    moonSurface *= 0.82 + 0.25 * sqrt(max(0.0, 1.0 - mRho * mRho));
    moonSurface += vec3(0.6, 0.9, 1.0) * pow(max(0.0, mp.x * -0.55 + mp.y * 0.5 + 0.45), 4.0) * 0.25;
    col = mix(col, moonSurface * 1.32, mDisc);
    float moonHalo = exp(-max(mAng - mR, 0.0) * 18.0) * (1.0 - mDisc);
    float moonVeil = exp(-mAng * 5.8) * 0.10;
    col += vec3(0.26, 0.62, 0.88) * (moonHalo * 0.24 + moonVeil * 0.82);

    // Ringed gas giant, upper-right: latitudinal turbulence, storm eye and fine rings.
    vec3 gDir = normalize(uGiantDir);
    float gAng = acos(clamp(dot(d, gDir), -1.0, 1.0));
    float gR = mix(0.115, 0.091, uSkyCompact);
    vec3 gX = normalize(cross(vec3(0.0, 1.0, 0.0), gDir));
    vec3 gY = cross(gDir, gX);
    vec2 gp = vec2(dot(d, gX), dot(d, gY)) / sin(gR);
    float gRho = length(gp);
    vec2 rp = rotate2d(gp, 0.25);
    float ringCoord = length(vec2(rp.x / 1.68, rp.y / 0.37));
    float ringLine = 1.0 - smoothstep(0.018, 0.070, abs(ringCoord - 1.0));
    float ringFine = 0.58 + 0.42 * sin(ringCoord * 71.0 + rp.x * 4.0);
    float ringLineB = (1.0 - smoothstep(0.012, 0.045, abs(ringCoord - 0.78))) * 0.48;
    float ringMask = (ringLine * ringFine + ringLineB) * smoothstep(0.54, 0.68, ringCoord) * (1.0 - smoothstep(1.21, 1.30, ringCoord));
    vec3 ringColor = mix(vec3(0.34, 0.60, 0.74), vec3(0.95, 0.73, 0.48), smoothstep(0.78, 1.04, ringCoord));
    col += ringColor * ringMask * 0.70;

    float gDisc = 1.0 - smoothstep(0.92, 1.0, gRho);
    if (gDisc > 0.001) {
      float lat = gp.y;
      float warp = fbm(vec2(gp.x * 2.8 + uTime * 0.008, gp.y * 4.2 + 1.8));
      float bands = 0.5 + 0.5 * sin(lat * 28.0 + warp * 6.8 + sin(gp.x * 3.6 + lat * 4.0) * 0.72);
      float bandsFine = 0.5 + 0.5 * sin(lat * 67.0 - warp * 5.2 + gp.x * 6.0);
      vec3 pCol = mix(vec3(0.022, 0.075, 0.17), vec3(0.085, 0.27, 0.42), bands);
      pCol = mix(pCol, vec3(0.44, 0.70, 0.76), smoothstep(0.67, 0.92, bands) * 0.48);
      pCol *= 0.78 + 0.26 * bandsFine;
      float polar = smoothstep(0.62, 0.95, abs(gp.y));
      pCol = mix(pCol, vec3(0.08, 0.20, 0.34), polar * 0.55);
      vec2 stormPos = gp - vec2(0.27, 0.20);
      float storm = exp(-dot(stormPos * vec2(1.0, 2.1), stormPos * vec2(1.0, 2.1)) * 22.0);
      float stormBands = 0.55 + 0.45 * sin(stormPos.y * 70.0 + stormPos.x * 12.0);
      pCol = mix(pCol, vec3(0.72, 0.50, 0.35) * (0.7 + 0.35 * stormBands), storm * 0.82);
      float sphereShade = sqrt(max(0.0, 1.0 - gRho * gRho));
      pCol *= 0.24 + 0.96 * sphereShade;
      float rim = smoothstep(0.72, 0.99, gRho) * (1.0 - smoothstep(0.97, 1.0, gRho));
      pCol += vec3(0.14, 0.48, 0.66) * rim * 0.90;
      col = mix(col, pCol * 1.38, gDisc);
      col = mix(col, ringColor * 1.25, ringMask * gDisc * smoothstep(0.25, 0.95, 0.5 + rp.y) * 0.72);
    }
    col += vec3(0.18, 0.50, 0.68) * exp(-max(gAng - gR, 0.0) * 21.0) * 0.13;

    // Atmospheric haze right at the horizon so mountains sit inside the air layer.
    float horizonHaze = exp(-abs(el) * 12.0);
    float hazeNoise = fbm(vec2(az * 4.6 + uTime * 0.015, el * 7.0));
    col = mix(col, vec3(0.010, 0.036, 0.060) + vec3(0.008, 0.022, 0.030) * hazeNoise, horizonHaze * 0.20);

    // Filmic shoulder already lives in OutputPass; keep this in linear HDR.
    gl_FragColor = vec4(col, 1.0);
  }
`;






