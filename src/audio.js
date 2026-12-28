export class CelestialAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.compressor = null;
    this.analyser = null;
    this.timeData = new Float32Array(256);
    this.enabled = false;
    this.targetGain = 0.82;
    this.level = 0;
    this.nextChime = 0;
    this.melodyIndex = 0;
    this.oscillators = [];
    this.lfos = [];
    this.notes = [
      587.33, 739.99, 880.0, 987.77, 1174.66, 880.0,
      739.99, 659.25, 987.77, 1318.51, 880.0, 739.99,
    ];
  }

  createPanner(ctx, pan = 0) {
    if (typeof ctx.createStereoPanner !== 'function') return null;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    return panner;
  }

  connectWithPan(ctx, source, target, pan = 0) {
    const panner = this.createPanner(ctx, pan);
    if (panner) {
      source.connect(panner);
      panner.connect(target);
    } else {
      source.connect(target);
    }
  }

  buildGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    this.context = ctx;

    // Master chain: generous musical level, then a soft compressor and analyser for live meters.
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 20;
    compressor.ratio.value = 3.6;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.28;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    master.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);
    this.master = master;
    this.compressor = compressor;
    this.analyser = analyser;

    // A synthetic stereo hall tail turns every crystal note into a wide polar reverb.
    const impulseLength = Math.floor(ctx.sampleRate * 3.8);
    const impulse = ctx.createBuffer(2, impulseLength, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < impulseLength; i++) {
        const t = i / impulseLength;
        const noise = Math.random() * 2 - 1;
        last = last * 0.86 + noise * 0.14;
        data[i] = last * Math.pow(1 - t, 2.65) * (channel === 0 ? 1.0 : 0.94);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.42;
    convolver.connect(reverbGain);
    reverbGain.connect(master);
    this.reverb = convolver;

    // Warm open Dadd9 pad with detuned stereo pairs so the bed is audible on laptop speakers.
    const padBus = ctx.createGain();
    padBus.gain.value = 0.76;
    padBus.connect(master);
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 1120;
    padFilter.Q.value = 0.42;
    padFilter.connect(padBus);
    this.droneFilter = padFilter;

    const padSpecs = [
      { freq: 73.42, type: 'sine', gain: 0.16, detune: 5, pan: 0.0, lfo: 0.047, depth: 0.035 },
      { freq: 110.0, type: 'sine', gain: 0.12, detune: 4, pan: -0.32, lfo: 0.061, depth: 0.026 },
      { freq: 146.83, type: 'triangle', gain: 0.09, detune: 6, pan: 0.3, lfo: 0.073, depth: 0.022 },
      { freq: 185.0, type: 'sine', gain: 0.078, detune: 5, pan: -0.16, lfo: 0.054, depth: 0.019 },
      { freq: 220.0, type: 'triangle', gain: 0.058, detune: 7, pan: 0.38, lfo: 0.086, depth: 0.016 },
      { freq: 329.63, type: 'sine', gain: 0.045, detune: 4, pan: -0.08, lfo: 0.095, depth: 0.013 },
    ];

    for (const spec of padSpecs) {
      for (const side of [-1, 1]) {
        const osc = ctx.createOscillator();
        osc.type = spec.type;
        osc.frequency.value = spec.freq;
        osc.detune.value = spec.detune * side;

        const gain = ctx.createGain();
        gain.gain.value = spec.gain * 0.54;
        const voiceLfo = ctx.createOscillator();
        voiceLfo.type = 'sine';
        voiceLfo.frequency.value = spec.lfo + (side > 0 ? 0.008 : 0);
        const voiceLfoGain = ctx.createGain();
        voiceLfoGain.gain.value = spec.depth * 0.42;
        voiceLfo.connect(voiceLfoGain);
        voiceLfoGain.connect(gain.gain);
        voiceLfo.start();
        this.lfos.push(voiceLfo);

        osc.connect(gain);
        this.connectWithPan(ctx, gain, padFilter, clampPan(spec.pan + side * 0.2, -0.85, 0.85));
        osc.start();
        this.oscillators.push(osc);
      }
    }

    // Low sub pulse gives the piece a cinema-trailer weight without muddying the chimes.
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 55.0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.085;
    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start();
    this.oscillators.push(subOsc);

    const subLfo = ctx.createOscillator();
    subLfo.type = 'sine';
    subLfo.frequency.value = 0.085;
    const subLfoGain = ctx.createGain();
    subLfoGain.gain.value = 0.035;
    subLfo.connect(subLfoGain);
    subLfoGain.connect(subGain.gain);
    subLfo.start();
    this.lfos.push(subLfo);

    // High crystalline shimmer floats above the pad and keeps the top end alive.
    const shimmerBus = ctx.createGain();
    shimmerBus.gain.value = 0.42;
    shimmerBus.connect(convolver);
    const shimmerSpecs = [
      { freq: 587.33, pan: -0.42, rate: 0.13 },
      { freq: 880.0, pan: 0.44, rate: 0.17 },
      { freq: 1174.66, pan: 0.12, rate: 0.11 },
    ];
    for (const spec of shimmerSpecs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = spec.freq;
      const gain = ctx.createGain();
      gain.gain.value = 0.014;
      const tremolo = ctx.createOscillator();
      tremolo.type = 'sine';
      tremolo.frequency.value = spec.rate;
      const tremoloGain = ctx.createGain();
      tremoloGain.gain.value = 0.011;
      tremolo.connect(tremoloGain);
      tremoloGain.connect(gain.gain);
      tremolo.start();
      osc.connect(gain);
      this.connectWithPan(ctx, gain, shimmerBus, spec.pan);
      osc.start();
      this.oscillators.push(osc);
      this.lfos.push(tremolo);
    }

    // Polar wind: looping brown noise with slow gust modulation.
    const noiseLength = ctx.sampleRate * 5;
    const noiseBuffer = ctx.createBuffer(2, noiseLength, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const noiseData = noiseBuffer.getChannelData(channel);
      let brown = 0;
      for (let i = 0; i < noiseData.length; i++) {
        const white = Math.random() * 2 - 1;
        brown = brown * 0.988 + white * 0.012;
        noiseData[i] = brown * 3.4;
      }
    }
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 760;
    windFilter.Q.value = 0.44;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.31;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    wind.start();
    this.wind = wind;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.082;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.11;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windGain.gain);
    windLfo.start();
    this.lfos.push(windLfo);

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 1900;
    airFilter.Q.value = 0.52;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.038;
    wind.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(master);

    // Dry/wet bell bus: close enough to feel present, wet enough to fill the frozen valley.
    const chimeBus = ctx.createGain();
    chimeBus.gain.value = 0.94;
    chimeBus.connect(convolver);
    const chimeDry = ctx.createGain();
    chimeDry.gain.value = 0.62;
    chimeBus.connect(chimeDry);
    chimeDry.connect(master);
    this.chimeBus = chimeBus;

    return true;
  }

  playChime(frequency, delay = 0, strength = 1) {
    if (!this.context || !this.chimeBus) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    const peak = 0.2 * strength;

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(peak * 0.48, start + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 3.7);
    gain.connect(this.chimeBus);

    const partials = [
      { type: 'sine', ratio: 1.0, gain: 1.0, decay: 3.7 },
      { type: 'triangle', ratio: 2.004, gain: 0.3, decay: 1.15 },
      { type: 'sine', ratio: 3.99, gain: 0.13, decay: 0.64 },
    ];

    for (const partial of partials) {
      const osc = ctx.createOscillator();
      const partialGain = ctx.createGain();
      osc.type = partial.type;
      osc.frequency.setValueAtTime(frequency * partial.ratio, start);
      partialGain.gain.setValueAtTime(0.0001, start);
      partialGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * partial.gain), start + 0.012);
      partialGain.gain.exponentialRampToValueAtTime(0.0001, start + partial.decay);
      osc.connect(partialGain);
      partialGain.connect(gain);
      osc.start(start);
      osc.stop(start + partial.decay + 0.08);
    }
  }

  scheduleChime(now) {
    const index = this.melodyIndex++ % this.notes.length;
    const note = this.notes[index];
    this.playChime(note, 0, 0.78);

    if (index % 3 === 0) {
      this.playChime(note * 0.5, 0.16, 0.38);
    }
    if (index % 4 === 1) {
      this.playChime(notesAtFifth(note), 0.24, 0.32);
    }
    if (index % 6 === 2) {
      this.playChime(293.66, 0.06, 0.44);
    }

    this.nextChime = now + 1.35 + Math.random() * 1.25;
  }

  async toggle() {
    if (!this.context) {
      if (!this.buildGraph()) return false;
    }
    const ctx = this.context;
    const now = ctx.currentTime;

    if (!this.enabled) {
      if (ctx.state === 'suspended') await ctx.resume();
      this.enabled = true;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.setTargetAtTime(this.targetGain, now, 0.32);
      this.nextChime = 0;
    } else {
      this.enabled = false;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    return this.enabled;
  }

  update(time) {
    if (this.enabled && time >= this.nextChime) this.scheduleChime(time);

    if (this.analyser && this.enabled && this.context?.state === 'running') {
      this.analyser.getFloatTimeDomainData(this.timeData);
      let sum = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const sample = this.timeData[i];
        sum += sample * sample;
      }
      this.level = Math.sqrt(sum / this.timeData.length);
    } else {
      this.level *= 0.82;
    }
  }

  setVisible(visible) {
    if (!this.context || !this.master) return;
    const target = visible && this.enabled ? this.targetGain : 0.0001;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, 0.22);
  }
}

function clampPan(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function notesAtFifth(frequency) {
  return frequency * 1.4983;
}

