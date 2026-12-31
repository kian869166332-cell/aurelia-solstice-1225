import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld } from './world/index.js';
import { createCameraRig } from './camera.js';
import { CelestialAudio } from './audio.js';
import { initGuestbook } from './guestbook/ui.js';

const app = document.querySelector('#app');
const canvas = document.querySelector('#scene');
const loader = document.querySelector('#loader');
const loaderBar = document.querySelector('#loaderBar');
const loaderPercent = document.querySelector('#loaderPercent');
const fallback = document.querySelector('#webglFallback');
const hint = document.querySelector('#hint');
const phaseName = document.querySelector('#phaseName');
const timecode = document.querySelector('#timecode');
const timelineFill = document.querySelector('#timelineFill');
const timelineHandle = document.querySelector('#timelineHandle');
const timelineTrack = document.querySelector('#timelineTrack');
const chapterItems = [...document.querySelectorAll('.chapter-rail__item')];
const tourButton = document.querySelector('#tourButton');
const freeButton = document.querySelector('#freeButton');
const replayButton = document.querySelector('#replayButton');
const soundToggle = document.querySelector('#soundToggle');
const soundPrompt = document.querySelector('#soundPrompt');

const FILM_SHADER = {
  name: 'CinematicFilmGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.028 },
    uAberration: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uAberration;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radius2 = dot(centered, centered);
      vec2 caOffset = centered * radius2 * 0.0095 * uAberration;

      // Restrained radial prism dispersion: only edges of the lens separate.
      float red = texture2D(tDiffuse, vUv + caOffset).r;
      float green = texture2D(tDiffuse, vUv).g;
      float blue = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(red, green, blue);

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.42, luma);
      float highlightMask = smoothstep(0.42, 1.45, luma);
      col *= mix(vec3(1.0), vec3(0.91, 1.015, 1.065), shadowMask * 0.46);
      col *= mix(vec3(1.0), vec3(1.055, 1.012, 0.94), highlightMask * 0.34);

      // Gentle halation of hot highlights before ACES tone mapping.
      vec3 warmLift = col * vec3(1.0, 0.72, 0.48) * highlightMask * 0.032;
      col += warmLift;

      float vignette = 1.0 - smoothstep(0.28, 0.82, length(centered * vec2(1.18, 1.0)));
      col *= mix(0.69, 1.0, vignette);

      // Fine temporal grain, stronger in shadow, nearly invisible on the aurora.
      vec2 grainCoord = gl_FragCoord.xy + fract(uTime * 7.31) * vec2(173.0, 289.0);
      float grain = hash12(grainCoord) - 0.5;
      col += grain * uGrain * mix(1.0, 0.22, clamp(luma, 0.0, 1.0));

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function setLoader(value, text) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  loaderBar.style.width = `${safe}%`;
  loaderPercent.textContent = String(safe).padStart(2, '0');
  if (text) loader.querySelector('.loader__meta span').textContent = text;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function detectLowQuality(width) {
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  return width < 780 || mobileUA || cores <= 4 || memory <= 4;
}

async function boot() {
  setLoader(8, '唤醒极光引擎');
  await nextFrame();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
  } catch (error) {
    console.error(error);
    fallback.hidden = false;
    loader.classList.add('is-hidden');
    return;
  }

  if (!renderer.capabilities.isWebGL2) {
    fallback.hidden = false;
    loader.classList.add('is-hidden');
    return;
  }

  const width = app.clientWidth || window.innerWidth;
  const height = app.clientHeight || window.innerHeight;
  const lowQuality = detectLowQuality(width);
  let pixelRatio = Math.min(window.devicePixelRatio || 1, lowQuality ? 1.18 : 1.62);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.045;
  renderer.setClearColor(0x020711, 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);

  const sceneCamera = new THREE.PerspectiveCamera(43, width / height, 0.1, 900);
  const audio = new CelestialAudio();

  setLoader(24, '雕琢七层松枝');
  await nextFrame();

  const world = createWorld(renderer, { width, height, pixelRatio, lowQuality });
  sceneCamera.aspect = width / height;
  sceneCamera.updateProjectionMatrix();

  setLoader(58, '点亮极光与镜湖');
  await nextFrame();

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(world.scene, sceneCamera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.35,
    0.42,
    0.92
  );
  const filmPass = new ShaderPass(FILM_SHADER);
  filmPass.uniforms.uTime.value = 0;
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(filmPass);
  composer.addPass(outputPass);

  const rig = createCameraRig(sceneCamera, canvas, {
    onModeChange(mode) {
      tourButton.classList.toggle('is-active', mode === 'tour');
      freeButton.classList.toggle('is-active', mode === 'free');
      hint.classList.remove('is-visible');
    },
  });

  function updateInterface(snapshot) {
    const progress = THREE.MathUtils.clamp(snapshot.tourProgress, 0, 1);
    const pct = progress * 100;
    timelineFill.style.width = `${pct}%`;
    timelineHandle.style.left = `${pct}%`;
    timecode.textContent = `${formatTime(snapshot.elapsed)} / ${formatTime(snapshot.duration)}`;
    phaseName.textContent = snapshot.mode === 'free' ? `${snapshot.phaseName} · 自由视界` : snapshot.phaseName;
    app.dataset.phase = String(snapshot.phaseIndex);
    app.style.setProperty('--rail-progress', `${snapshot.phaseIndex * 25}%`);

    timelineTrack.setAttribute('aria-valuenow', snapshot.elapsed.toFixed(1));
    timelineTrack.setAttribute('aria-valuetext', `${phaseName.textContent}，${formatTime(snapshot.elapsed)}`);

    for (let i = 0; i < chapterItems.length; i++) {
      const active = i === snapshot.phaseIndex;
      chapterItems[i].classList.toggle('is-active', active);
      if (active) chapterItems[i].setAttribute('aria-current', 'step');
      else chapterItems[i].removeAttribute('aria-current');
    }
  }

  function showTemporaryHint(message, duration = 3200) {
    hint.querySelector('span:last-child').textContent = message;
    hint.classList.add('is-visible');
    window.setTimeout(() => {
      hint.classList.remove('is-visible');
      window.setTimeout(() => {
        hint.querySelector('span:last-child').textContent = '拖动探索星穹 · 滚轮调整景距';
      }, 500);
    }, duration);
  }

  function seekTo(seconds, message) {
    const target = THREE.MathUtils.clamp(Number(seconds) || 0, 0, rig.duration - 0.01);
    rig.setTime(target);
    hint.classList.remove('is-visible');
    if (message) showTemporaryHint(message, 1800);
  }
  const guestbook = initGuestbook({
    notify: (message) => showTemporaryHint(message, 2600),
  });

  soundToggle.addEventListener('click', async () => {
    let enabled = false;
    try {
      enabled = await audio.toggle();
    } catch (error) {
      console.warn('Ambience start failed:', error);
    }
    soundToggle.classList.toggle('is-sound-on', enabled);
    app.classList.toggle('is-sound-active', enabled);
    app.dataset.audioOn = enabled ? '1' : '0';
    soundPrompt.classList.remove('is-visible');
    soundToggle.setAttribute('aria-label', enabled ? '关闭环境声场' : '开启环境声场');
    soundToggle.title = enabled ? '关闭环境声场' : '开启或关闭环境声场';
    const label = soundToggle.querySelector('.icon-button__label');
    label.innerHTML = enabled ? 'AMBIENCE ON <small>声场开启</small>' : 'AMBIENCE <small>声场</small>';
  });

  chapterItems.forEach((item) => {
    item.addEventListener('click', () => {
      const targetTime = Number(item.dataset.time) || 0;
      seekTo(targetTime, `已跳转到 ${item.textContent.trim().replace(/^\d+\s*/, '')}`);
    });
  });

  let timelineDragging = false;
  function seekFromTimeline(event) {
    const rect = timelineTrack.getBoundingClientRect();
    const ratio = THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width, 0, 1);
    seekTo(ratio * rig.duration);
  }
  timelineTrack.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    timelineDragging = true;
    timelineTrack.setPointerCapture?.(event.pointerId);
    seekFromTimeline(event);
  });
  timelineTrack.addEventListener('pointermove', (event) => {
    if (timelineDragging) seekFromTimeline(event);
  });
  const stopTimelineDrag = (event) => {
    if (!timelineDragging) return;
    timelineDragging = false;
    timelineTrack.releasePointerCapture?.(event.pointerId);
  };
  timelineTrack.addEventListener('pointerup', stopTimelineDrag);
  timelineTrack.addEventListener('pointercancel', stopTimelineDrag);
  timelineTrack.addEventListener('keydown', (event) => {
    const current = rig.getSnapshot().elapsed;
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      seekTo(current + (event.code === 'ArrowRight' ? 2 : -2));
    } else if (event.code === 'Home') {
      event.preventDefault();
      seekTo(0);
    } else if (event.code === 'End') {
      event.preventDefault();
      seekTo(rig.duration - 0.05);
    }
  });

  tourButton.addEventListener('click', () => rig.setMode('tour'));
  freeButton.addEventListener('click', () => rig.setMode('free'));
  replayButton.addEventListener('click', () => {
    rig.replay();
    showTemporaryHint('已从序章重新播放', 2800);
  });

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement || event.target === timelineTrack) return;
    if (event.code === 'Space') {
      event.preventDefault();
      rig.replay();
    } else if (event.code === 'KeyF') {
      rig.setMode(rig.getSnapshot().mode === 'free' ? 'tour' : 'free');
    } else if (event.code === 'KeyR') {
      rig.replay();
    }
  });

  let resizeTimer = 0;
  function resize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const w = app.clientWidth || window.innerWidth;
      const h = app.clientHeight || window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, lowQuality ? 1.18 : 1.62);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      sceneCamera.aspect = w / h;
      sceneCamera.updateProjectionMatrix();
      world.resize(w, h, pixelRatio);
    }, 70);
  }
  window.addEventListener('resize', resize);

  document.addEventListener('visibilitychange', () => audio.setVisible(!document.hidden));
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback.hidden = false;
  });

  // Warm all shaders while the loading veil is still opaque.
  setLoader(78, '校准水晶折射');
  await nextFrame();
  rig.update(0, 0);
  world.update(0, 0, sceneCamera);
  updateInterface(rig.getSnapshot());
  try {
    renderer.compile(world.scene, sceneCamera);
  } catch (error) {
    console.warn('Shader precompile warning:', error);
  }
  composer.render(0.016);

  setLoader(94, '银河即将启幕');
  await nextFrame();
  await delay(320);
  setLoader(100, '极光圣夜已就绪');

  app.classList.add('is-ready');
  loader.classList.add('is-hidden');
  window.setTimeout(() => {
    hint.classList.add('is-visible');
    window.setTimeout(() => hint.classList.remove('is-visible'), 5200);
    if (!audio.enabled) {
      soundPrompt.classList.add('is-visible');
      window.setTimeout(() => {
        if (!audio.enabled) soundPrompt.classList.remove('is-visible');
      }, 9000);
    }
  }, 900);

  const clock = new THREE.Clock();
  const requestedTime = Number(new URLSearchParams(window.location.search).get('t'));
  let elapsed = Number.isFinite(requestedTime) && requestedTime > 0 ? THREE.MathUtils.clamp(requestedTime, 0, rig.duration - 0.01) : 0;
  if (elapsed > 0) rig.setTime(elapsed);
  let fpsFrames = 0;
  let fpsElapsed = 0;

  function animate() {
    requestAnimationFrame(animate);
    const rawDelta = clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    elapsed += dt;
    fpsFrames++;
    fpsElapsed += rawDelta;
    if (fpsElapsed >= 0.8) {
      app.dataset.fps = (fpsFrames / fpsElapsed).toFixed(1);
      fpsFrames = 0;
      fpsElapsed = 0;
    }

    rig.update(dt, elapsed);
    world.update(elapsed, dt, sceneCamera);
    audio.update(elapsed);
    app.dataset.audioOn = audio.enabled ? '1' : '0';
    app.dataset.audioLevel = audio.level.toFixed(4);
    filmPass.uniforms.uTime.value = elapsed;
    updateInterface(rig.getSnapshot());
    composer.render(dt);
  }

  animate();

  // Lightweight runtime handle for inspection and QA; it has no visible UI.
  window.__AURELIA__ = {
    renderer,
    composer,
    world,
    rig,
    audio,
    guestbook,
    snapshot: () => rig.getSnapshot(),
    setTime: (seconds) => {
      elapsed = THREE.MathUtils.clamp(Number(seconds) || 0, 0, rig.duration - 0.01);
      rig.setTime(elapsed);
    },
    stats: world.stats,
  };
}

boot().catch((error) => {
  console.error('AURELIA boot failure:', error);
  fallback.hidden = false;
  loader.classList.add('is-hidden');
});







