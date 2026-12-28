export const needleVertex = /* glsl */ `
  precision highp float;

  attribute vec3 aRoot;
  attribute vec3 aDir;
  attribute vec3 aAxisX;
  attribute vec3 aAxisZ;
  attribute float aLength;
  attribute float aWidth;
  attribute float aCurve;
  attribute float aColor;
  attribute float aPhase;
  attribute float aGlow;

  uniform float uTime;
  uniform float uWind;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPosition;
  varying float vProgress;
  varying float vEdge;
  varying float vPhase;
  varying float vGlow;
  varying float vColorIndex;

  void main() {
    float tt = clamp(position.y, 0.0, 1.0);
    float heightFactor = smoothstep(1.4, 12.6, aRoot.y);
    float phase = aPhase * 6.2831853;
    vec3 root = aRoot;

    float sway = sin(uTime * 0.66 + phase + aRoot.y * 0.31);
    float secondary = sin(uTime * 1.07 + phase * 2.4 + aRoot.z * 0.42);
    root.x += (sway * 0.046 + secondary * 0.012) * (0.35 + heightFactor) * uWind;
    root.z += cos(uTime * 0.57 + phase * 1.3 + aRoot.y * 0.27) * 0.036 * (0.35 + heightFactor) * uWind;
    root.y += sin(uTime * 0.83 + phase * 1.8) * 0.016 * (0.4 + heightFactor) * uWind;

    float flutter = sin(uTime * 1.28 + phase * 1.7 + aRoot.y * 0.52);
    vec3 needleDir = normalize(aDir + aAxisX * (flutter * 0.022) + aAxisZ * (cos(uTime * 1.05 + phase * 2.1) * 0.028));
    vec3 axisX = normalize(aAxisX - needleDir * dot(aAxisX, needleDir));
    vec3 axisZ = normalize(cross(axisX, needleDir));

    // Three stations are bent in-shader into a long, drooping hair-fine conifer needle.
    float arc = tt * tt;
    vec3 p = root
      + axisX * position.x * aWidth
      + needleDir * tt * aLength
      + axisZ * position.z * aWidth;

    float droop = arc * aLength * (0.12 + abs(aCurve) * 0.43);
    p.y -= droop;
    p += axisZ * (arc * aCurve * aLength * 0.45);
    p += axisX * (sin(tt * 3.1415926) * (aCurve * 0.055 + flutter * 0.018) * aLength);

    vec3 localNormal = normal.x * axisX + normal.y * needleDir + normal.z * axisZ;
    vec4 worldPosition = modelMatrix * vec4(p, 1.0);
    vWorldPosition = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * localNormal);
    vProgress = tt;
    vEdge = abs(uv.x);
    vPhase = aPhase;
    vGlow = aGlow;
    vColorIndex = aColor;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const needleFragment = /* glsl */ `
  precision highp float;

  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPosition;
  varying float vProgress;
  varying float vEdge;
  varying float vPhase;
  varying float vGlow;
  varying float vColorIndex;

  vec3 palette(float t) {
    t = clamp(t, 0.0, 1.0);
    if (t < 0.17) return mix(vec3(0.0, 0.31, 0.20), vec3(0.01, 0.68, 0.43), t / 0.17);
    if (t < 0.44) return mix(vec3(0.10, 0.40, 0.82), vec3(0.48, 0.78, 1.0), (t - 0.17) / 0.27);
    if (t < 0.70) return mix(vec3(0.76, 0.33, 0.065), vec3(0.96, 0.66, 0.28), (t - 0.44) / 0.26);
    return mix(vec3(0.78, 0.20, 0.32), vec3(0.96, 0.46, 0.52), (t - 0.70) / 0.30);
  }

  void main() {
    vec3 normal = normalize(vNormalWorld);
    if (!gl_FrontFacing) normal = -normal;
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    vec3 keyDir = normalize(vec3(-0.46, 0.74, 0.50));
    float keyLight = abs(dot(normal, keyDir));
    float backLight = abs(dot(normal, -keyDir));
    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 1.5);

    vec3 base = palette(vColorIndex);
    vec3 col = base * (0.34 + keyLight * 0.72 + backLight * 0.20);
    col += mix(base, vec3(0.68, 0.91, 1.0), 0.72) * fresnel * 0.58;

    // A narrow pale ridge runs down the centre of each filament.
    float vein = pow(max(0.0, 1.0 - vEdge), 1.8);
    col += mix(base, vec3(0.66, 0.90, 1.0), 0.54) * vein * 0.21;

    float tip = smoothstep(0.56, 1.0, vProgress);
    col = mix(col, mix(base, vec3(0.78, 0.94, 1.0), 0.58) * 1.10, tip * 0.36);

    float glint = pow(max(0.0, sin(uTime * (1.25 + vPhase * 2.2) + vPhase * 29.0 + vProgress * 5.4)), 14.0);
    col *= 0.86 + vGlow * 0.38 + glint * (0.74 + vGlow * 0.56);

    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;
