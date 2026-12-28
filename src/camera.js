import * as THREE from 'three';

const TOUR_DURATION = 44;

const PHASES = [
  { start: 0.00, end: 0.13, name: '序章 · 冬夜' },
  { start: 0.13, end: 0.25, name: '星树 · 苏醒' },
  { start: 0.25, end: 0.41, name: '星河 · 回旋' },
  { start: 0.41, end: 0.60, name: '穹顶 · 加冕' },
  { start: 0.60, end: 1.00, name: '极光 · 回声' },
];

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function createCameraRig(camera, domElement, { onModeChange } = {}) {
  camera.near = 0.1;
  camera.far = 900;
  camera.fov = 43;
  camera.updateProjectionMatrix();

  const positionCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(3.0, 7.8, 29.5),
      new THREE.Vector3(8.5, 4.25, 24.0),
      new THREE.Vector3(13.2, 9.0, 15.0),
      new THREE.Vector3(6.3, 13.8, 11.8),
      new THREE.Vector3(0.0, 14.4, 13.0),
      new THREE.Vector3(-10.6, 10.3, 13.4),
      new THREE.Vector3(-18.4, 5.6, 21.6),
      new THREE.Vector3(-5.2, 3.3, 28.6),
      new THREE.Vector3(4.1, 6.5, 28.7),
    ],
    true,
    'catmullrom',
    0.48
  );

  const targetCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 6.2, 0.0),
      new THREE.Vector3(0.0, 6.0, 0.0),
      new THREE.Vector3(0.0, 7.0, 0.0),
      new THREE.Vector3(0.0, 9.9, 0.0),
      new THREE.Vector3(0.0, 12.15, 0.0),
      new THREE.Vector3(0.0, 8.25, 0.0),
      new THREE.Vector3(0.0, 5.8, 0.0),
      new THREE.Vector3(0.0, 6.35, 0.0),
      new THREE.Vector3(0.0, 6.65, 0.0),
    ],
    true,
    'catmullrom',
    0.5
  );

  const lensCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(43, -0.012, 0),
      new THREE.Vector3(49, 0.014, 0),
      new THREE.Vector3(39.5, -0.011, 0),
      new THREE.Vector3(33, 0.018, 0),
      new THREE.Vector3(29, 0.008, 0),
      new THREE.Vector3(36, -0.015, 0),
      new THREE.Vector3(45, 0.009, 0),
      new THREE.Vector3(51, -0.012, 0),
      new THREE.Vector3(42, 0.019, 0),
    ],
    true,
    'catmullrom',
    0.5
  );

  const state = {
    mode: 'tour',
    tourTargetY: 6.2,
    elapsed: 0,
    lastModeElapsed: 0,
    dragging: false,
    pointerId: null,
    lastPointerX: 0,
    lastPointerY: 0,
    mouseX: 0,
    mouseY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0,
  };

  const free = {
    theta: 0.58,
    phi: 1.26,
    radius: 28,
    targetY: 6.25,
    targetTheta: 0.58,
    targetPhi: 1.26,
    targetRadius: 28,
    targetTargetY: 6.25,
  };

  const tempPos = new THREE.Vector3();
  const tempTarget = new THREE.Vector3();
  const tempForward = new THREE.Vector3();
  const tempRight = new THREE.Vector3();
  const tempUp = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  function notifyMode() {
    onModeChange?.(state.mode);
  }

  function captureFreeFromCamera() {
    // Reconstruct orbit parameters from the exact live camera so the hand-off never jumps.
    const currentTarget = new THREE.Vector3(0, state.tourTargetY, 0);
    const offset = camera.position.clone().sub(currentTarget);
    free.theta = Math.atan2(offset.x, offset.z);
    free.phi = Math.acos(THREE.MathUtils.clamp(offset.y / Math.max(offset.length(), 0.001), -0.25, 1));
    free.radius = THREE.MathUtils.clamp(offset.length(), 6.6, 44.0);
    free.targetY = currentTarget.y;
    free.targetTheta = free.theta;
    free.targetPhi = free.phi;
    free.targetRadius = free.radius;
    free.targetTargetY = free.targetY;
  }

  function setMode(mode) {
    if (mode !== 'tour' && mode !== 'free') return;
    if (mode === state.mode) {
      notifyMode();
      return;
    }
    if (mode === 'free') captureFreeFromCamera();
    else state.lastModeElapsed = state.elapsed;
    state.mode = mode;
    notifyMode();
  }

  function replay() {
    state.elapsed = 0;
    state.lastModeElapsed = 0;
    state.mode = 'tour';
    state.smoothMouseX = 0;
    state.smoothMouseY = 0;
    notifyMode();
  }

  function setTime(seconds) {
    state.elapsed = THREE.MathUtils.clamp(Number(seconds) || 0, 0, TOUR_DURATION - 0.001);
    state.lastModeElapsed = state.elapsed;
    state.mode = 'tour';
    notifyMode();
  }

  function orbitFromTour() {
    if (state.mode !== 'free') setMode('free');
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (state.mode === 'tour') {
      state.lastModeElapsed = state.elapsed;
      setMode('free');
    }
    state.dragging = true;
    state.pointerId = event.pointerId;
    state.lastPointerX = event.clientX;
    state.lastPointerY = event.clientY;
    try {
      domElement.setPointerCapture(event.pointerId);
    } catch (_) {
      // Pointer capture is optional on older browsers.
    }
  }

  function onPointerMove(event) {
    const rect = domElement.getBoundingClientRect();
    state.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    state.mouseY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);

    if (state.dragging && state.pointerId === event.pointerId) {
      const dx = event.clientX - state.lastPointerX;
      const dy = event.clientY - state.lastPointerY;
      state.lastPointerX = event.clientX;
      state.lastPointerY = event.clientY;
      free.targetTheta -= dx * 0.0052;
      free.targetPhi = THREE.MathUtils.clamp(free.targetPhi - dy * 0.0042, 0.24, 1.53);
    }
  }

  function onPointerUp(event) {
    if (state.pointerId !== event.pointerId) return;
    state.dragging = false;
    state.pointerId = null;
    try {
      domElement.releasePointerCapture(event.pointerId);
    } catch (_) {
      // Already released.
    }
  }

  function onWheel(event) {
    event.preventDefault();
    if (state.mode !== 'free') setMode('free');
    free.targetRadius = THREE.MathUtils.clamp(free.targetRadius * Math.exp(event.deltaY * 0.0011), 6.6, 44);
  }

  function onLeave() {
    if (!state.dragging) {
      state.mouseX = 0;
      state.mouseY = 0;
    }
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerUp);
  domElement.addEventListener('pointerleave', onLeave);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  domElement.addEventListener('contextmenu', (event) => event.preventDefault());

  function update(dt, time) {
    state.smoothMouseX = damp(state.smoothMouseX, state.mouseX, 3.8, dt);
    state.smoothMouseY = damp(state.smoothMouseY, state.mouseY, 3.8, dt);

    let fov = 43;
    let roll = 0;
    let parallaxX = 0;
    let parallaxY = 0;

    if (state.mode === 'tour') {
      state.elapsed += dt;
      if (state.elapsed >= TOUR_DURATION) state.elapsed %= TOUR_DURATION;
      state.lastModeElapsed = state.elapsed;
      const u = state.elapsed / TOUR_DURATION;

      // Nine closed keys follow one another at 44 / 9 seconds each.
      positionCurve.getPoint(u, tempPos);
      targetCurve.getPoint(u, tempTarget);
      state.tourTargetY = tempTarget.y;
      const lens = lensCurve.getPoint(u);
      fov = lens.x;
      roll = lens.y;

      tempForward.copy(tempTarget).sub(tempPos).normalize();
      tempRight.crossVectors(tempForward, worldUp).normalize();
      tempUp.crossVectors(tempRight, tempForward).normalize();

      // Low-frequency handheld float plus optical parallax keeps even locked shots alive.
      const shakeX = Math.sin(time * 0.71) * 0.055 + Math.sin(time * 1.43 + 0.8) * 0.019;
      const shakeY = Math.sin(time * 0.83 + 2.0) * 0.038 + Math.sin(time * 1.71) * 0.014;
      parallaxX = state.smoothMouseX * 1.15 + shakeX;
      parallaxY = state.smoothMouseY * 0.68 + shakeY;

      tempPos.addScaledVector(tempRight, parallaxX).addScaledVector(tempUp, parallaxY);
      tempTarget.addScaledVector(tempRight, state.smoothMouseX * 0.17).addScaledVector(tempUp, state.smoothMouseY * 0.12);
      camera.position.copy(tempPos);
      camera.lookAt(tempTarget);
      camera.rotateZ(roll + Math.sin(time * 0.52) * 0.006);
    } else {
      free.theta = damp(free.theta, free.targetTheta, 7.0, dt);
      free.phi = damp(free.phi, free.targetPhi, 7.0, dt);
      free.radius = damp(free.radius, free.targetRadius, 6.0, dt);
      free.targetY = damp(free.targetY, free.targetTargetY, 5.5, dt);

      const sinPhi = Math.sin(free.phi);
      tempTarget.set(0, free.targetY, 0);
      tempPos.set(
        Math.sin(free.theta) * sinPhi * free.radius,
        tempTarget.y + Math.cos(free.phi) * free.radius,
        Math.cos(free.theta) * sinPhi * free.radius
      );

      tempForward.copy(tempTarget).sub(tempPos).normalize();
      tempRight.crossVectors(tempForward, worldUp).normalize();
      tempUp.crossVectors(tempRight, tempForward).normalize();
      const idleParallax = state.dragging ? 0.0 : 1.0;
      tempPos.addScaledVector(tempRight, state.smoothMouseX * 0.42 * idleParallax);
      tempPos.addScaledVector(tempUp, state.smoothMouseY * 0.25 * idleParallax);

      camera.position.copy(tempPos);
      camera.lookAt(tempTarget);
      fov = 41.5;
      roll = -0.008 + Math.sin(time * 0.4) * 0.002;
      camera.rotateZ(roll);
    }

    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function getSnapshot() {
    const total = state.mode === 'tour' ? state.elapsed : state.lastModeElapsed;
    const progress = total / TOUR_DURATION;
    const activeTourProgress = state.elapsed / TOUR_DURATION;
    let phaseIndex = 0;
    for (let i = 0; i < PHASES.length; i++) {
      if (activeTourProgress >= PHASES[i].start && activeTourProgress < PHASES[i].end) {
        phaseIndex = i;
        break;
      }
      if (i === PHASES.length - 1) phaseIndex = i;
    }
    return {
      mode: state.mode,
      elapsed: total,
      duration: TOUR_DURATION,
      progress,
      tourProgress: activeTourProgress,
      phaseIndex,
      phaseName: PHASES[phaseIndex].name,
    };
  }

  function dispose() {
    domElement.removeEventListener('pointerdown', onPointerDown);
    domElement.removeEventListener('pointermove', onPointerMove);
    domElement.removeEventListener('pointerup', onPointerUp);
    domElement.removeEventListener('pointercancel', onPointerUp);
    domElement.removeEventListener('pointerleave', onLeave);
    domElement.removeEventListener('wheel', onWheel);
  }

  // Establish a valid hero shot before any pointer event can hand control to free orbit.
  update(0, 0);
  notifyMode();

  return { update, setMode, replay, setTime, getSnapshot, dispose, duration: TOUR_DURATION };
}







