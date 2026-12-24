// The sounds of the 3D places, made in code with Web Audio: the hosting hall's, then everyone's.
// Written by Gemini; each create…(context) returns { output, start, stop, set }.

// ---------------------------------------------------------------------------
// Shared buffer cache per AudioContext (saves CPU & RAM, zero audible seams)
// ---------------------------------------------------------------------------
const bufferCache = new WeakMap();

function getCache(ctx) {
  let c = bufferCache.get(ctx);
  if (!c) {
    c = {};
    bufferCache.set(ctx, c);
  }
  return c;
}

function getNoiseBuffer(ctx, type = "white", seconds = 5.0) {
  const cache = getCache(ctx);
  const key = `${type}_${seconds}`;
  if (cache[key]) return cache[key];

  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);

  if (type === "white") {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  } else if (type === "pink") {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
  } else if (type === "brown") {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.0;
    }
  }

  // Seamless crossfade at loop seam (first/last 250ms)
  const fade = Math.min(Math.floor(ctx.sampleRate * 0.25), Math.floor(len / 4));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const tailIdx = len - fade + i;
    const blended = data[i] * t + data[tailIdx] * (1 - t);
    data[i] = blended;
    data[tailIdx] = blended;
  }

  cache[key] = buf;
  return buf;
}

// Long procedural texture buffer for irregular ambient events (drips, drops, distant pulses)
function getTextureBuffer(ctx, kind, seconds = 11.0) {
  const cache = getCache(ctx);
  const key = `tex_${kind}_${seconds}`;
  if (cache[key]) return cache[key];

  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);

  if (kind === "drips") {
    // Sparse organic water drips in a basement pipe cavity
    let pos = Math.floor(sr * rand(0.4, 1.3));
    while (pos < len - Math.floor(sr * 0.4)) {
      const f0 = rand(1050, 1750);
      const dropLen = Math.floor(sr * rand(0.055, 0.095));
      for (let i = 0; i < dropLen && pos + i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 48) * (1 - Math.exp(-t * 600));
        const freq = f0 * (1 + 1.15 * (t / (dropLen / sr)));
        data[pos + i] += Math.sin(2 * Math.PI * freq * t) * env * rand(0.55, 0.9);
      }
      // Subtle echo bounce 110-160ms later
      const echoDelay = Math.floor(sr * rand(0.11, 0.16));
      for (let i = 0; i < dropLen && pos + echoDelay + i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 52) * 0.22;
        data[pos + echoDelay + i] += Math.sin(2 * Math.PI * f0 * 0.96 * t) * env;
      }
      pos += Math.floor(sr * rand(1.1, 2.9));
    }
  } else if (kind === "rainDrops") {
    // Fine raindrops tapping softly on window glass
    let pos = Math.floor(sr * rand(0.02, 0.1));
    while (pos < len - Math.floor(sr * 0.15)) {
      const f0 = rand(1900, 4200);
      const dropLen = Math.floor(sr * rand(0.015, 0.038));
      const amp = rand(0.08, 0.42);
      for (let i = 0; i < dropLen && pos + i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 140) * (1 - Math.exp(-t * 900));
        data[pos + i] += (Math.sin(2 * Math.PI * f0 * t) * 0.55 + (Math.random() * 2 - 1) * 0.45) * env * amp;
      }
      pos += Math.floor(sr * rand(0.035, 0.19));
    }
  } else if (kind === "warehouseEvents") {
    // Occasional far-off forklift hum & gentle loading-door thump across 13s
    const events = [1.2, 5.8, 9.4];
    for (const evSec of events) {
      const start = Math.floor(evSec * sr);
      const dur = Math.floor(sr * rand(1.6, 2.4));
      const f = rand(92, 118);
      for (let i = 0; i < dur && start + i < len; i++) {
        const t = i / sr;
        const env = Math.sin(Math.PI * (i / dur));
        data[start + i] += Math.sin(2 * Math.PI * f * t) * env * 0.18 + Math.sin(2 * Math.PI * f * 2 * t) * env * 0.07;
      }
    }
  }

  const fade = Math.min(Math.floor(sr * 0.25), Math.floor(len / 4));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const tailIdx = len - fade + i;
    const blended = data[i] * t + data[tailIdx] * (1 - t);
    data[i] = blended;
    data[tailIdx] = blended;
  }

  cache[key] = buf;
  return buf;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function safeStopNode(node, when) {
  try { node.stop(when); } catch (_) {}
}

function safeDisconnect(node) {
  try { node.disconnect(); } catch (_) {}
}

function rampTo(param, value, time, duration = 0.05) {
  try {
    param.cancelScheduledValues(time);
    param.setValueAtTime(param.value, time);
    param.linearRampToValueAtTime(value, time + Math.max(0.005, duration));
  } catch (_) {}
}

// Output gains measured once, so that every sound sits at its level. See docs/sounds.md.
const calibratedGain = {
  createClinicWaitingRoom: 0.276,
  createWarehouseAmbience: 0.222,
  createBasementAmbience: 0.344,
  createSecurityRoomNight: 0.392,
  createOldOfficeComputer: 0.568,
  createRefrigeratorHum: 0.039,
  createRainOnWindow: 0.44,
  createStreetOutsideWindow: 0.22,
  createConveyorBelt: 0.339,
  createForkliftDriving: 0.077,
  createReceptionBell: 0.616,
  createMouseClick: 5.219,
  createTypingBurst: 4.512,
  createPaperPickup: 11.205,
  createPaperTurn: 5.308,
  createPaperPutDown: 2.63,
  createPenWriting: 6.386,
  createDrawerOpen: 5.07,
  createDrawerClose: 1.506,
  createWoodDoorOpen: 6.401,
  createWoodDoorClose: 1.19,
  createGlassDoorOpen: 2.517,
  createGlassDoorClose: 2.23,
  createMetalDoorOpen: 5.044,
  createMetalDoorClose: 0.94,
  createSlidingGlassDoor: 2.743,
  createLabelPrinter: 3.635,
  createOfficePrinterPage: 1.243,
  createBarcodeAccepted: 2.699,
  createBarcodeRefused: 2.241,
  createNetworkPlugIn: 2.402,
  createNetworkPlugOut: 2.415,
  createScrewdriverTurn: 5.153,
  createBatterySlideOut: 2.381,
  createBatterySlideIn: 2.317,
  createUpsAlarm: 2.443,
  createServerStarting: 0.664,
  createLightSwitch: 3.413,
  createChairRolling: 3.597,
  createCoffeeMachine: 1.959,
  createBoxSetDown: 1.036,
  createRollerDoorOpen: 1.71,
  createRollerDoorClose: 0.976,
  createCueSuccess: 1.245,
  createCueWarning: 1.808,
  createCueFailure: 1.15,
  createLorryArrive: 0.451,
  createLorryLeave: 0.483,
  createLorryIdle: 0.083,
};

function applyCal(key, fallback) {
  return calibratedGain[key] !== undefined ? calibratedGain[key] : fallback;
}

// Helper to build a one-shot sound wrapper with safe repeated start/stop
function makeOneShot(ctx, baseGain, playFn, calKey = null) {
  const output = ctx.createGain();
  const getGain = () => (calKey ? applyCal(calKey, baseGain) : baseGain);
  output.gain.value = getGain();
  let activeDisposables = [];

  function stop(fadeSeconds = 0.05) {
    const now = ctx.currentTime;
    const fade = Math.max(0.005, fadeSeconds);
    const items = activeDisposables;
    if (!items.length) return;
    rampTo(output.gain, 0.0001, now, fade);
    setTimeout(() => {
      for (const n of items) {
        if (typeof n.stop === "function") safeStopNode(n, ctx.currentTime);
        safeDisconnect(n);
      }
      output.gain.setValueAtTime(getGain(), ctx.currentTime);
    }, fade * 1000 + 30);
    activeDisposables = [];
  }

  function start() {
    const now = ctx.currentTime;
    const g = getGain();
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(g, now);
    const nodes = [];
    const rawDur = playFn(output, now, nodes) || 0.25;
    const duration = Math.max(0.15, rawDur);
    activeDisposables.push(...nodes);
    setTimeout(() => {
      for (const n of nodes) safeDisconnect(n);
      activeDisposables = activeDisposables.filter(x => !nodes.includes(x));
    }, (duration + 0.2) * 1000);
  }

  return {
    output,
    start,
    stop,
    set() {}
  };
}

// Standard building blocks for the 3-layer one-shot design:
// 1) short attack (addImpulse), 2) body (addTone / filtered noise), 3) quiet room tail (addRoomTail)
function addImpulse(ctx, dest, now, nodes, { freq = 180, q = 1.5, gain = 0.6, decay = 0.12, type = "bandpass" }) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx, "white", 1.0);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.012, decay));
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(now, rand(0, 0.4), Math.max(0.03, decay + 0.02));
  nodes.push(src, f, g);
}

function addTone(ctx, dest, now, nodes, { fStart = 200, fEnd = 100, type = "sine", gain = 0.3, attack = 0.005, decay = 0.15 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(fStart, now);
  if (fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), now + attack + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.max(0.002, attack));
  g.gain.exponentialRampToValueAtTime(0.0001, now + attack + Math.max(0.02, decay));
  osc.connect(g); g.connect(dest);
  osc.start(now);
  osc.stop(now + attack + decay + 0.03);
  nodes.push(osc, g);
}

function addRoomTail(ctx, dest, now, nodes, { freq = 520, q = 0.8, gain = 0.045, delay = 0.025, decay = 0.18 }) {
  const t = now + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx, "pink", 1.5);
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.11, decay));
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, rand(0, 0.7), Math.max(0.14, decay + 0.04));
  nodes.push(src, f, g);
}

// Helper to construct a seamless loop with <= 12 AudioNodes
function makeLoop(ctx, key, defaultGain, buildFn, applyParamFn, onStopFn) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function getTargetGain() {
    return applyCal(key, defaultGain);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = buildFn(output, now);
      running = true;
    }
    if (applyParamFn) applyParamFn(nodes, now, 0.25);
    rampTo(output.gain, getTargetGain(), now, 0.45);
  }

  function stop(fadeSeconds = 0.45) {
    if (!running) return;
    const now = ctx.currentTime;
    const fade = Math.max(0.02, fadeSeconds);
    if (onStopFn && nodes) onStopFn(nodes, now, fade);
    rampTo(output.gain, 0.0001, now, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        for (const n of Object.values(old)) {
          if (n && typeof n.stop === "function") safeStopNode(n, ctx.currentTime);
          safeDisconnect(n);
        }
      }
      stopTimer = null;
    }, fade * 1000 + 50);
  }

  return {
    output,
    start,
    stop,
    set(name, value) {
      if (applyParamFn) applyParamFn(nodes, ctx.currentTime, 0.2, name, value);
    },
    _getNodes: () => nodes,
    _isRunning: () => running
  };
}

// ===========================================================================
// LOOPS (Each <= 12 AudioNodes, seamless, no audible repeat)
// ===========================================================================

function createClinicWaitingRoom(ctx, options = {}) {
  let air = clamp(options.air ?? 0.55, 0, 1);
  return makeLoop(
    ctx,
    "createClinicWaitingRoom",
    0.24,
    (out, now) => {
      const n = {};
      n.airNoise = ctx.createBufferSource();
      n.airNoise.buffer = getNoiseBuffer(ctx, "pink", 7.5);
      n.airNoise.loop = true;

      n.airLp = ctx.createBiquadFilter();
      n.airLp.type = "lowpass";
      n.airLp.frequency.value = 460 + air * 220;

      n.streetNoise = ctx.createBufferSource();
      n.streetNoise.buffer = getNoiseBuffer(ctx, "brown", 8.5);
      n.streetNoise.loop = true;

      n.streetLp = ctx.createBiquadFilter();
      n.streetLp.type = "lowpass";
      n.streetLp.frequency.value = 175;

      n.streetGain = ctx.createGain();
      n.streetGain.gain.value = 0.22;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 0.11;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 45;

      n.airNoise.connect(n.airLp);
      n.airLp.connect(out);
      n.lfo.connect(n.lfoGain);
      n.lfoGain.connect(n.airLp.frequency);

      n.streetNoise.connect(n.streetLp);
      n.streetLp.connect(n.streetGain);
      n.streetGain.connect(out);

      n.airNoise.start(now, rand(0, 6.5));
      n.streetNoise.start(now, rand(0, 7.5));
      n.lfo.start(now);
      return n; // 7 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "air") air = clamp(Number(value), 0, 1);
      if (nodes) rampTo(nodes.airLp.frequency, 360 + air * 380, now, fade);
    }
  );
}

function createWarehouseAmbience(ctx, options = {}) {
  let wind = clamp(options.wind ?? 0.5, 0, 1);
  return makeLoop(
    ctx,
    "createWarehouseAmbience",
    0.34,
    (out, now) => {
      const n = {};
      n.space = ctx.createBufferSource();
      n.space.buffer = getNoiseBuffer(ctx, "brown", 9.0);
      n.space.loop = true;

      n.spaceLp = ctx.createBiquadFilter();
      n.spaceLp.type = "lowpass";
      n.spaceLp.frequency.value = 210;

      n.wind = ctx.createBufferSource();
      n.wind.buffer = getNoiseBuffer(ctx, "pink", 7.0);
      n.wind.loop = true;

      n.windBp = ctx.createBiquadFilter();
      n.windBp.type = "bandpass";
      n.windBp.frequency.value = 280 + wind * 200;
      n.windBp.Q.value = 2.1;

      n.windGain = ctx.createGain();
      n.windGain.gain.value = 0.25 + wind * 0.25;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 0.085;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 95;

      n.far = ctx.createBufferSource();
      n.far.buffer = getTextureBuffer(ctx, "warehouseEvents", 13.0);
      n.far.loop = true;

      n.farLp = ctx.createBiquadFilter();
      n.farLp.type = "lowpass";
      n.farLp.frequency.value = 340;

      n.farGain = ctx.createGain();
      n.farGain.gain.value = 0.45;

      n.space.connect(n.spaceLp); n.spaceLp.connect(out);
      n.wind.connect(n.windBp); n.windBp.connect(n.windGain); n.windGain.connect(out);
      n.lfo.connect(n.lfoGain); n.lfoGain.connect(n.windBp.frequency);
      n.far.connect(n.farLp); n.farLp.connect(n.farGain); n.farGain.connect(out);

      n.space.start(now, rand(0, 7.5));
      n.wind.start(now, rand(0, 6.0));
      n.far.start(now, rand(0, 11.0));
      n.lfo.start(now);
      return n; // 10 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "wind") wind = clamp(Number(value), 0, 1);
      if (nodes) {
        rampTo(nodes.windBp.frequency, 240 + wind * 280, now, fade);
        rampTo(nodes.windGain.gain, 0.16 + wind * 0.34, now, fade);
      }
    }
  );
}

function createBasementAmbience(ctx, options = {}) {
  let drips = clamp(options.drips ?? 0.6, 0, 1);
  return makeLoop(
    ctx,
    "createBasementAmbience",
    0.32,
    (out, now) => {
      const n = {};
      n.pipe = ctx.createBufferSource();
      n.pipe.buffer = getNoiseBuffer(ctx, "brown", 8.0);
      n.pipe.loop = true;

      n.pipeBp = ctx.createBiquadFilter();
      n.pipeBp.type = "bandpass";
      n.pipeBp.frequency.value = 145;
      n.pipeBp.Q.value = 1.6;

      n.xfmr = ctx.createOscillator();
      n.xfmr.type = "triangle";
      n.xfmr.frequency.value = 60 + rand(-0.3, 0.3);

      n.xfmrSub = ctx.createOscillator();
      n.xfmrSub.type = "sawtooth";
      n.xfmrSub.frequency.value = 120 + rand(-0.4, 0.4);

      n.xfmrLp = ctx.createBiquadFilter();
      n.xfmrLp.type = "lowpass";
      n.xfmrLp.frequency.value = 210;

      n.xfmrGain = ctx.createGain();
      n.xfmrGain.gain.value = 0.08;

      n.dripSrc = ctx.createBufferSource();
      n.dripSrc.buffer = getTextureBuffer(ctx, "drips", 11.0);
      n.dripSrc.loop = true;

      n.dripGain = ctx.createGain();
      n.dripGain.gain.value = 0.18 + drips * 0.25;

      n.pipe.connect(n.pipeBp); n.pipeBp.connect(out);
      n.xfmr.connect(n.xfmrLp); n.xfmrSub.connect(n.xfmrLp);
      n.xfmrLp.connect(n.xfmrGain); n.xfmrGain.connect(out);
      n.dripSrc.connect(n.dripGain); n.dripGain.connect(out);

      n.pipe.start(now, rand(0, 6.5));
      n.xfmr.start(now);
      n.xfmrSub.start(now);
      n.dripSrc.start(now, rand(0, 9.0));
      return n; // 8 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "drips") drips = clamp(Number(value), 0, 1);
      if (nodes) rampTo(nodes.dripGain.gain, 0.05 + drips * 0.35, now, fade);
    }
  );
}

function createSecurityRoomNight(ctx, options = {}) {
  let tone = clamp(options.tone ?? 0.5, 0, 1);
  return makeLoop(
    ctx,
    "createSecurityRoomNight",
    0.24,
    (out, now) => {
      const n = {};
      n.noise = ctx.createBufferSource();
      n.noise.buffer = getNoiseBuffer(ctx, "pink", 8.0);
      n.noise.loop = true;

      n.lp = ctx.createBiquadFilter();
      n.lp.type = "lowpass";
      n.lp.frequency.value = 340 + tone * 260;

      n.hp = ctx.createBiquadFilter();
      n.hp.type = "highpass";
      n.hp.frequency.value = 90;

      n.crt = ctx.createOscillator();
      n.crt.type = "sine";
      n.crt.frequency.value = 118 + rand(-0.5, 0.5);

      n.crtGain = ctx.createGain();
      n.crtGain.gain.value = 0.03;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 0.07;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 32;

      n.noise.connect(n.hp); n.hp.connect(n.lp); n.lp.connect(out);
      n.crt.connect(n.crtGain); n.crtGain.connect(out);
      n.lfo.connect(n.lfoGain); n.lfoGain.connect(n.lp.frequency);

      n.noise.start(now, rand(0, 6.5));
      n.crt.start(now);
      n.lfo.start(now);
      return n; // 7 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "tone") tone = clamp(Number(value), 0, 1);
      if (nodes) rampTo(nodes.lp.frequency, 280 + tone * 340, now, fade);
    }
  );
}

function createOldOfficeComputer(ctx, options = {}) {
  let fan = clamp(options.fan ?? 0.6, 0, 1);
  return makeLoop(
    ctx,
    "createOldOfficeComputer",
    0.26,
    (out, now) => {
      const n = {};
      n.noise = ctx.createBufferSource();
      n.noise.buffer = getNoiseBuffer(ctx, "pink", 6.5);
      n.noise.loop = true;

      n.bp = ctx.createBiquadFilter();
      n.bp.type = "bandpass";
      n.bp.frequency.value = 420 + fan * 280;
      n.bp.Q.value = 1.25;

      n.fanOsc = ctx.createOscillator();
      n.fanOsc.type = "triangle";
      n.fanOsc.frequency.value = 152 + fan * 38;

      n.fanGain = ctx.createGain();
      n.fanGain.gain.value = 0.045;

      n.hdd = ctx.createOscillator();
      n.hdd.type = "sine";
      n.hdd.frequency.value = 92;

      n.hddGain = ctx.createGain();
      n.hddGain.gain.value = 0.06;

      n.noise.connect(n.bp); n.bp.connect(out);
      n.fanOsc.connect(n.fanGain); n.fanGain.connect(out);
      n.hdd.connect(n.hddGain); n.hddGain.connect(out);

      n.noise.start(now, rand(0, 5.5));
      n.fanOsc.start(now);
      n.hdd.start(now);
      return n; // 6 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "fan") fan = clamp(Number(value), 0, 1);
      if (nodes) {
        rampTo(nodes.bp.frequency, 360 + fan * 380, now, fade);
        rampTo(nodes.fanOsc.frequency, 130 + fan * 65, now, fade);
      }
    }
  );
}

function createRefrigeratorHum(ctx, options = {}) {
  let compressor = clamp(options.compressor ?? 0.65, 0, 1);
  return makeLoop(
    ctx,
    "createRefrigeratorHum",
    0.28,
    (out, now) => {
      const n = {};
      n.o1 = ctx.createOscillator();
      n.o1.type = "sine";
      n.o1.frequency.value = 58 + rand(-0.3, 0.3);

      n.o2 = ctx.createOscillator();
      n.o2.type = "triangle";
      n.o2.frequency.value = 116 + rand(-0.4, 0.4);

      n.lp = ctx.createBiquadFilter();
      n.lp.type = "lowpass";
      n.lp.frequency.value = 190 + compressor * 110;

      n.noise = ctx.createBufferSource();
      n.noise.buffer = getNoiseBuffer(ctx, "brown", 7.0);
      n.noise.loop = true;

      n.nGain = ctx.createGain();
      n.nGain.gain.value = 0.25;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 0.21;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 0.015;

      n.o1.connect(n.lp); n.o2.connect(n.lp);
      n.noise.connect(n.nGain); n.nGain.connect(n.lp);
      n.lp.connect(out);
      n.lfo.connect(n.lfoGain); n.lfoGain.connect(out.gain);

      n.o1.start(now);
      n.o2.start(now);
      n.noise.start(now, rand(0, 6.0));
      n.lfo.start(now);
      return n; // 7 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "compressor") compressor = clamp(Number(value), 0, 1);
      if (nodes) rampTo(nodes.lp.frequency, 150 + compressor * 160, now, fade);
    }
  );
}

function createRainOnWindow(ctx, options = {}) {
  let intensity = clamp(options.intensity ?? 0.55, 0, 1);
  return makeLoop(
    ctx,
    "createRainOnWindow",
    0.32,
    (out, now) => {
      const n = {};
      n.wash = ctx.createBufferSource();
      n.wash.buffer = getNoiseBuffer(ctx, "pink", 8.0);
      n.wash.loop = true;

      n.hp = ctx.createBiquadFilter();
      n.hp.type = "highpass";
      n.hp.frequency.value = 320;

      n.lp = ctx.createBiquadFilter();
      n.lp.type = "lowpass";
      n.lp.frequency.value = 1250 + intensity * 1200;

      n.drops = ctx.createBufferSource();
      n.drops.buffer = getTextureBuffer(ctx, "rainDrops", 11.0);
      n.drops.loop = true;

      n.dBp = ctx.createBiquadFilter();
      n.dBp.type = "bandpass";
      n.dBp.frequency.value = 2400;
      n.dBp.Q.value = 0.9;

      n.dGain = ctx.createGain();
      n.dGain.gain.value = 0.25 + intensity * 0.45;

      n.wash.connect(n.hp); n.hp.connect(n.lp); n.lp.connect(out);
      n.drops.connect(n.dBp); n.dBp.connect(n.dGain); n.dGain.connect(out);

      n.wash.start(now, rand(0, 6.5));
      n.drops.start(now, rand(0, 9.5));
      return n; // 6 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "intensity") intensity = clamp(Number(value), 0, 1);
      if (nodes) {
        rampTo(nodes.lp.frequency, 1000 + intensity * 1500, now, fade);
        rampTo(nodes.dGain.gain, 0.12 + intensity * 0.55, now, fade);
      }
    }
  );
}

function createStreetOutsideWindow(ctx, options = {}) {
  let traffic = clamp(options.traffic ?? 0.55, 0, 1);
  return makeLoop(
    ctx,
    "createStreetOutsideWindow",
    0.30,
    (out, now) => {
      const n = {};
      n.noise = ctx.createBufferSource();
      n.noise.buffer = getNoiseBuffer(ctx, "brown", 9.0);
      n.noise.loop = true;

      n.lp = ctx.createBiquadFilter();
      n.lp.type = "lowpass";
      n.lp.frequency.value = 220 + traffic * 180;

      n.tire = ctx.createBufferSource();
      n.tire.buffer = getNoiseBuffer(ctx, "pink", 7.5);
      n.tire.loop = true;

      n.bp = ctx.createBiquadFilter();
      n.bp.type = "bandpass";
      n.bp.frequency.value = 540;
      n.bp.Q.value = 1.1;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 0.095;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 0.12 + traffic * 0.12;

      n.tireGain = ctx.createGain();
      n.tireGain.gain.value = 0.16 + traffic * 0.16;

      n.noise.connect(n.lp); n.lp.connect(out);
      n.tire.connect(n.bp); n.bp.connect(n.tireGain); n.tireGain.connect(out);
      n.lfo.connect(n.lfoGain); n.lfoGain.connect(n.tireGain.gain);

      n.noise.start(now, rand(0, 7.5));
      n.tire.start(now, rand(0, 6.0));
      n.lfo.start(now);
      return n; // 7 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "traffic") traffic = clamp(Number(value), 0, 1);
      if (nodes) {
        rampTo(nodes.lp.frequency, 190 + traffic * 230, now, fade);
        rampTo(nodes.tireGain.gain, 0.10 + traffic * 0.22, now, fade);
      }
    }
  );
}

function createConveyorBelt(ctx, options = {}) {
  let speed = clamp(options.speed ?? 0.55, 0, 1);
  return makeLoop(
    ctx,
    "createConveyorBelt",
    0.28,
    (out, now) => {
      const n = {};
      n.belt = ctx.createBufferSource();
      n.belt.buffer = getNoiseBuffer(ctx, "brown", 6.5);
      n.belt.loop = true;

      n.bp = ctx.createBiquadFilter();
      n.bp.type = "bandpass";
      n.bp.frequency.value = 130 + speed * 240;
      n.bp.Q.value = 1.2;

      n.motor = ctx.createOscillator();
      n.motor.type = "triangle";
      n.motor.frequency.value = 54 + speed * 78;

      n.motorGain = ctx.createGain();
      n.motorGain.gain.value = 0.08 + speed * 0.1;

      n.rollerLfo = ctx.createOscillator();
      n.rollerLfo.type = "sine";
      n.rollerLfo.frequency.value = 1.2 + speed * 4.5;

      n.rollerGain = ctx.createGain();
      n.rollerGain.gain.value = 0.08;

      n.belt.connect(n.bp); n.bp.connect(out);
      n.motor.connect(n.motorGain); n.motorGain.connect(out);
      n.rollerLfo.connect(n.rollerGain); n.rollerGain.connect(out.gain);

      n.belt.start(now, rand(0, 5.5));
      n.motor.start(now);
      n.rollerLfo.start(now);
      return n; // 6 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "speed") speed = clamp(Number(value), 0, 1);
      if (!nodes) return;
      const s = speed;
      rampTo(nodes.bp.frequency, 80 + s * 290, now, fade);
      rampTo(nodes.motor.frequency, 36 + s * 98, now, fade);
      rampTo(nodes.rollerLfo.frequency, 0.3 + s * 5.2, now, fade);
      rampTo(nodes.motorGain.gain, s < 0.02 ? 0.0001 : 0.06 + s * 0.12, now, fade);
    },
    (nodes, now, fade) => {
      rampTo(nodes.motor.frequency, 28, now, fade);
      rampTo(nodes.bp.frequency, 75, now, fade);
    }
  );
}

function createForkliftDriving(ctx, options = {}) {
  let speed = clamp(options.speed ?? 0.55, 0, 1);
  return makeLoop(
    ctx,
    "createForkliftDriving",
    0.30,
    (out, now) => {
      const n = {};
      n.eng = ctx.createOscillator();
      n.eng.type = "sawtooth";
      n.eng.frequency.value = 52 + speed * 74;

      n.whine = ctx.createOscillator();
      n.whine.type = "triangle";
      n.whine.frequency.value = 180 + speed * 320;

      n.whineGain = ctx.createGain();
      n.whineGain.gain.value = 0.035;

      n.tires = ctx.createBufferSource();
      n.tires.buffer = getNoiseBuffer(ctx, "brown", 7.0);
      n.tires.loop = true;

      n.lp = ctx.createBiquadFilter();
      n.lp.type = "lowpass";
      n.lp.frequency.value = 210 + speed * 290;

      n.lfo = ctx.createOscillator();
      n.lfo.type = "sine";
      n.lfo.frequency.value = 5 + speed * 9;

      n.lfoGain = ctx.createGain();
      n.lfoGain.gain.value = 0.06;

      n.eng.connect(n.lp);
      n.tires.connect(n.lp);
      n.lp.connect(out);
      n.whine.connect(n.whineGain); n.whineGain.connect(out);
      n.lfo.connect(n.lfoGain); n.lfoGain.connect(n.lp.frequency);

      n.eng.start(now);
      n.whine.start(now);
      n.tires.start(now, rand(0, 5.5));
      n.lfo.start(now);
      return n; // 7 nodes
    },
    (nodes, now, fade, name, value) => {
      if (name === "speed") speed = clamp(Number(value), 0, 1);
      if (!nodes) return;
      const s = speed;
      rampTo(nodes.eng.frequency, 42 + s * 86, now, fade);
      rampTo(nodes.whine.frequency, 120 + s * 390, now, fade);
      rampTo(nodes.lp.frequency, 150 + s * 340, now, fade);
      rampTo(nodes.lfo.frequency, 3.5 + s * 10.5, now, fade);
      rampTo(nodes.whineGain.gain, s < 0.03 ? 0.0001 : 0.018 + s * 0.04, now, fade);
    },
    (nodes, now, fade) => {
      rampTo(nodes.eng.frequency, 34, now, fade);
      rampTo(nodes.whine.frequency, 90, now, fade);
    }
  );
}

// ===========================================================================
// ONE-SHOTS (3 layers: short attack, body, quiet room tail; >= 0.15 s)
// ===========================================================================

function createReceptionBell(ctx) {
  return makeOneShot(ctx, 0.25, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 3800 + rand(-200, 200), q: 4, gain: 0.35, decay: 0.02 });
    addTone(ctx, out, now, nodes, { fStart: 2093 + rand(-12, 12), fEnd: 2090, type: "sine", gain: 0.32, attack: 0.002, decay: 1.15 });
    addTone(ctx, out, now, nodes, { fStart: 4180 + rand(-25, 25), fEnd: 4170, type: "sine", gain: 0.12, attack: 0.002, decay: 0.65 });
    addRoomTail(ctx, out, now, nodes, { freq: 1100, gain: 0.035, delay: 0.04, decay: 0.32 });
    return 1.25;
  }, "createReceptionBell");
}

function createMouseClick(ctx) {
  return makeOneShot(ctx, 0.45, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 3100 + rand(-250, 250), q: 3.5, gain: 0.48, decay: 0.018 });
    addImpulse(ctx, out, now + 0.055 + rand(-0.008, 0.012), nodes, { freq: 2450 + rand(-200, 200), q: 3.2, gain: 0.3, decay: 0.016 });
    addRoomTail(ctx, out, now, nodes, { freq: 720, gain: 0.05, delay: 0.02, decay: 0.14 });
    return 0.19;
  }, "createMouseClick");
}

function createTypingBurst(ctx, options = {}) {
  const variant = Number.isInteger(options.variant) ? clamp(options.variant, 0, 2) : Math.floor(Math.random() * 3);
  const profiles = [
    { keys: 6, step: [0.065, 0.115], freq: 1650 },
    { keys: 9, step: [0.05, 0.095], freq: 2150 },
    { keys: 5, step: [0.08, 0.14], freq: 1350 }
  ];
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    const p = profiles[variant];
    let t = now;
    for (let i = 0; i < p.keys; i++) {
      addImpulse(ctx, out, t, nodes, { freq: p.freq + rand(-350, 350), q: 2.2, gain: rand(0.28, 0.52), decay: 0.022 });
      addTone(ctx, out, t, nodes, { fStart: 190 + rand(-30, 30), fEnd: 95, type: "triangle", gain: 0.12, attack: 0.001, decay: 0.03 });
      t += rand(p.step[0], p.step[1]);
    }
    addRoomTail(ctx, out, t - 0.05, nodes, { freq: 680, gain: 0.045, delay: 0.02, decay: 0.16 });
    return (t - now) + 0.18;
  }, `createTypingBurst_${variant}`);
}

function createPaperPickup(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2400 + rand(-200, 200), q: 1.5, gain: 0.22, decay: 0.06 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(1600, now); bp.frequency.linearRampToValueAtTime(2900, now + 0.24); bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.32, now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.28); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now, nodes, { freq: 880, gain: 0.04, delay: 0.12, decay: 0.16 });
    return 0.34;
  }, "createPaperPickup");
}

function createPaperTurn(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2900 + rand(-200, 200), q: 1.8, gain: 0.26, decay: 0.05 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "white", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(3200, now); bp.frequency.linearRampToValueAtTime(1800, now + 0.22); bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.24, now + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.3); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now, nodes, { freq: 950, gain: 0.035, delay: 0.14, decay: 0.16 });
    return 0.36;
  }, "createPaperTurn");
}

function createPaperPutDown(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1400 + rand(-150, 150), q: 1.2, gain: 0.24, decay: 0.08 });
    addTone(ctx, out, now + 0.04, nodes, { fStart: 150, fEnd: 75, type: "sine", gain: 0.24, attack: 0.004, decay: 0.09 });
    addRoomTail(ctx, out, now, nodes, { freq: 600, gain: 0.04, delay: 0.06, decay: 0.16 });
    addRoomTail(ctx, out, now + 0.03, nodes, { freq: 1400, gain: 0.06, delay: 0.03, decay: 0.45 });
    return 0.6;
  }, "createPaperPutDown");
}

function createPenWriting(ctx) {
  return makeOneShot(ctx, 0.44, (out, now, nodes) => {
    let t = now;
    for (let i = 0; i < 4; i++) {
      const d = rand(0.09, 0.16);
      addImpulse(ctx, out, t, nodes, { freq: 3400 + rand(-500, 500), q: 2.2, gain: rand(0.2, 0.32), decay: d });
      t += d + rand(0.03, 0.07);
    }
    addRoomTail(ctx, out, t - 0.08, nodes, { freq: 900, gain: 0.035, delay: 0.02, decay: 0.16 });
    return (t - now) + 0.16;
  }, "createPenWriting");
}

function createDrawerOpen(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1550, q: 2.5, gain: 0.32, decay: 0.035 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 1.2);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(340, now); bp.frequency.linearRampToValueAtTime(520, now + 0.45); bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.55, now + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.52); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now, nodes, { freq: 420, gain: 0.05, delay: 0.3, decay: 0.22 });
    return 0.6;
  }, "createDrawerOpen");
}

function createDrawerClose(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(480, now); bp.frequency.linearRampToValueAtTime(310, now + 0.32); bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.5, now + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.38); nodes.push(src, bp, g);
    addTone(ctx, out, now + 0.33, nodes, { fStart: 120, fEnd: 52, type: "triangle", gain: 0.52, attack: 0.002, decay: 0.12 });
    addImpulse(ctx, out, now + 0.33, nodes, { freq: 920, q: 1.5, gain: 0.35, decay: 0.05 });
    addRoomTail(ctx, out, now + 0.34, nodes, { freq: 380, gain: 0.05, delay: 0.02, decay: 0.22 });
    return 0.64;
  }, "createDrawerClose");
}

function createWoodDoorOpen(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1450, q: 2.6, gain: 0.38, decay: 0.03 });
    addTone(ctx, out, now + 0.05, nodes, { fStart: 260 + rand(-20, 20), fEnd: 215, type: "sawtooth", gain: 0.04, attack: 0.08, decay: 0.38 });
    addImpulse(ctx, out, now + 0.06, nodes, { freq: 420, q: 1.2, gain: 0.28, decay: 0.3 });
    addRoomTail(ctx, out, now + 0.2, nodes, { freq: 360, gain: 0.045, delay: 0.04, decay: 0.26 });
    return 0.62;
  }, "createWoodDoorOpen");
}

function createWoodDoorClose(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 420, q: 1.0, gain: 0.48, decay: 0.1 });
    addTone(ctx, out, now, nodes, { fStart: 125 + rand(-8, 8), fEnd: 48, type: "triangle", gain: 0.58, attack: 0.002, decay: 0.16 });
    addImpulse(ctx, out, now + 0.06, nodes, { freq: 1650, q: 2.8, gain: 0.25, decay: 0.035 });
    addRoomTail(ctx, out, now + 0.04, nodes, { freq: 340, gain: 0.05, delay: 0.04, decay: 0.28 });
    addRoomTail(ctx, out, now + 0.03, nodes, { freq: 300, gain: 0.06, delay: 0.03, decay: 0.45 });
    return 0.6;
  }, "createWoodDoorClose");
}

function createGlassDoorOpen(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2600, q: 4.0, gain: 0.32, decay: 0.03 });
    addTone(ctx, out, now + 0.02, nodes, { fStart: 620, fEnd: 510, type: "sine", gain: 0.16, attack: 0.01, decay: 0.22 });
    addRoomTail(ctx, out, now + 0.08, nodes, { freq: 1200, gain: 0.045, delay: 0.04, decay: 0.26 });
    return 0.44;
  }, "createGlassDoorOpen");
}

function createGlassDoorClose(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2200, q: 3.8, gain: 0.36, decay: 0.04 });
    addTone(ctx, out, now, nodes, { fStart: 420, fEnd: 290, type: "sine", gain: 0.24, attack: 0.002, decay: 0.14 });
    addTone(ctx, out, now, nodes, { fStart: 1050 + rand(-40, 40), fEnd: 1020, type: "sine", gain: 0.09, attack: 0.002, decay: 0.18 });
    addRoomTail(ctx, out, now + 0.05, nodes, { freq: 1050, gain: 0.045, delay: 0.04, decay: 0.28 });
    return 0.42;
  }, "createGlassDoorClose");
}

function createMetalDoorOpen(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1850, q: 3.0, gain: 0.42, decay: 0.04 });
    addTone(ctx, out, now + 0.03, nodes, { fStart: 220, fEnd: 140, type: "sawtooth", gain: 0.055, attack: 0.06, decay: 0.45 });
    addImpulse(ctx, out, now + 0.05, nodes, { freq: 520, q: 1.5, gain: 0.28, decay: 0.35 });
    addRoomTail(ctx, out, now + 0.18, nodes, { freq: 440, gain: 0.055, delay: 0.06, decay: 0.42 });
    return 0.72;
  }, "createMetalDoorOpen");
}

function createMetalDoorClose(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 620, q: 1.2, gain: 0.56, decay: 0.12 });
    addTone(ctx, out, now, nodes, { fStart: 112, fEnd: 42, type: "triangle", gain: 0.65, attack: 0.002, decay: 0.22 });
    addTone(ctx, out, now, nodes, { fStart: 390, fEnd: 365, type: "sine", gain: 0.14, attack: 0.002, decay: 0.28 });
    addRoomTail(ctx, out, now + 0.05, nodes, { freq: 410, gain: 0.06, delay: 0.05, decay: 0.48 });
    addRoomTail(ctx, out, now + 0.03, nodes, { freq: 420, gain: 0.06, delay: 0.03, decay: 0.45 });
    return 0.6;
  }, "createMetalDoorClose");
}

function createSlidingGlassDoor(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1850, q: 2.2, gain: 0.25, decay: 0.04 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.8);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(680, now); bp.frequency.linearRampToValueAtTime(480, now + 1.15); bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.36, now + 0.15); g.gain.linearRampToValueAtTime(0.28, now + 0.95); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.22);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.25); nodes.push(src, bp, g);
    addTone(ctx, out, now + 1.12, nodes, { fStart: 180, fEnd: 95, type: "sine", gain: 0.2, attack: 0.004, decay: 0.12 });
    addRoomTail(ctx, out, now + 1.0, nodes, { freq: 720, gain: 0.045, delay: 0.04, decay: 0.26 });
    return 1.38;
  }, "createSlidingGlassDoor");
}

function createLabelPrinter(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 280, fEnd: 295, type: "sawtooth", gain: 0.08, attack: 0.03, decay: 0.65 });
    addImpulse(ctx, out, now + 0.02, nodes, { freq: 1450, q: 2.0, gain: 0.25, decay: 0.55 });
    addImpulse(ctx, out, now + 0.64, nodes, { freq: 2600, q: 2.8, gain: 0.34, decay: 0.05 });
    addRoomTail(ctx, out, now + 0.55, nodes, { freq: 920, gain: 0.04, delay: 0.06, decay: 0.22 });
    return 0.88;
  }, "createLabelPrinter");
}

function createOfficePrinterPage(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 175, fEnd: 188, type: "triangle", gain: 0.16, attack: 0.08, decay: 1.35 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 2.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(1100, now); bp.frequency.linearRampToValueAtTime(1650, now + 1.25); bp.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.28, now + 0.16); g.gain.linearRampToValueAtTime(0.22, now + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.48);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.52); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now + 1.25, nodes, { freq: 720, gain: 0.04, delay: 0.05, decay: 0.26 });
    return 1.62;
  }, "createOfficePrinterPage");
}

function createBarcodeAccepted(ctx) {
  return makeOneShot(ctx, 0.36, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 3400, q: 4.0, gain: 0.12, decay: 0.015 });
    addTone(ctx, out, now, nodes, { fStart: 1920 + rand(-15, 15), fEnd: 1920, type: "sine", gain: 0.22, attack: 0.004, decay: 0.11 });
    addRoomTail(ctx, out, now, nodes, { freq: 1100, gain: 0.035, delay: 0.05, decay: 0.16 });
    addRoomTail(ctx, out, now + 0.03, nodes, { freq: 1500, gain: 0.06, delay: 0.03, decay: 0.45 });
    return 0.6;
  }, "createBarcodeAccepted");
}

function createBarcodeRefused(ctx) {
  return makeOneShot(ctx, 0.36, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1800, q: 3.0, gain: 0.1, decay: 0.015 });
    addTone(ctx, out, now, nodes, { fStart: 390, fEnd: 375, type: "triangle", gain: 0.24, attack: 0.005, decay: 0.1 });
    addTone(ctx, out, now + 0.13, nodes, { fStart: 330, fEnd: 310, type: "triangle", gain: 0.24, attack: 0.005, decay: 0.12 });
    addRoomTail(ctx, out, now + 0.15, nodes, { freq: 650, gain: 0.035, delay: 0.05, decay: 0.18 });
    return 0.42;
  }, "createBarcodeRefused");
}

function createNetworkPlugIn(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1850, q: 2.2, gain: 0.32, decay: 0.035 });
    addImpulse(ctx, out, now + 0.045, nodes, { freq: 3150 + rand(-150, 150), q: 4.5, gain: 0.42, decay: 0.022 });
    addRoomTail(ctx, out, now, nodes, { freq: 720, gain: 0.04, delay: 0.04, decay: 0.15 });
    addTone(ctx, out, now + 0.02, nodes, { fStart: 240, fEnd: 120, type: 'triangle', gain: 0.22, attack: 0.008, decay: 0.2 });
    return 0.22;
  }, "createNetworkPlugIn");
}

function createNetworkPlugOut(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2900, q: 4.0, gain: 0.35, decay: 0.02 });
    addImpulse(ctx, out, now + 0.05, nodes, { freq: 1550, q: 2.0, gain: 0.26, decay: 0.04 });
    addRoomTail(ctx, out, now, nodes, { freq: 680, gain: 0.04, delay: 0.04, decay: 0.15 });
    addTone(ctx, out, now + 0.02, nodes, { fStart: 240, fEnd: 120, type: 'triangle', gain: 0.22, attack: 0.008, decay: 0.2 });
    return 0.22;
  }, "createNetworkPlugOut");
}

function createScrewdriverTurn(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    let t = now;
    for (let i = 0; i < 4; i++) {
      addImpulse(ctx, out, t, nodes, { freq: 2650 + rand(-250, 250), q: 4.2, gain: rand(0.28, 0.4), decay: 0.025 });
      addTone(ctx, out, t, nodes, { fStart: 540 + rand(-40, 40), fEnd: 460, type: "sine", gain: 0.08, attack: 0.002, decay: 0.03 });
      t += rand(0.11, 0.16);
    }
    addRoomTail(ctx, out, t - 0.05, nodes, { freq: 880, gain: 0.04, delay: 0.02, decay: 0.16 });
    return (t - now) + 0.16;
  }, "createScrewdriverTurn");
}

function createBatterySlideOut(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1900, q: 3.0, gain: 0.3, decay: 0.03 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(920, now); bp.frequency.linearRampToValueAtTime(560, now + 0.55); bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.36, now + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.62); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now + 0.35, nodes, { freq: 480, gain: 0.045, delay: 0.04, decay: 0.2 });
    addTone(ctx, out, now + 0.02, nodes, { fStart: 240, fEnd: 120, type: 'triangle', gain: 0.22, attack: 0.008, decay: 0.2 });
    return 0.68;
  }, "createBatterySlideOut");
}

function createBatterySlideIn(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(580, now); bp.frequency.linearRampToValueAtTime(980, now + 0.42); bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.34, now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.48); nodes.push(src, bp, g);
    addImpulse(ctx, out, now + 0.44, nodes, { freq: 1450, q: 3.0, gain: 0.42, decay: 0.035 });
    addTone(ctx, out, now + 0.44, nodes, { fStart: 165, fEnd: 78, type: "triangle", gain: 0.36, attack: 0.002, decay: 0.08 });
    addRoomTail(ctx, out, now + 0.44, nodes, { freq: 480, gain: 0.045, delay: 0.03, decay: 0.22 });
    return 0.72;
  }, "createBatterySlideIn");
}

function createUpsAlarm(ctx) {
  // ALARM tier: calibrated to -20..-16 dB RMS over loudest 0.3s
  return makeOneShot(ctx, 0.65, (out, now, nodes) => {
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.48;
      addImpulse(ctx, out, t, nodes, { freq: 2200, q: 3.0, gain: 0.08, decay: 0.012 });
      addTone(ctx, out, t, nodes, { fStart: 1640, fEnd: 1640, type: "sine", gain: 0.28, attack: 0.008, decay: 0.28 });
    }
    addRoomTail(ctx, out, now + 1.0, nodes, { freq: 1200, gain: 0.04, delay: 0.05, decay: 0.25 });
    return 1.5;
  }, "createUpsAlarm");
}

function createServerStarting(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1950, q: 3.0, gain: 0.28, decay: 0.03 });
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 1.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.18, now + 0.45); g.gain.linearRampToValueAtTime(0.14, now + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
    osc.connect(g); g.connect(out);
    osc.start(now); osc.stop(now + 2.55); nodes.push(osc, g);

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 2.8);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.setValueAtTime(220, now); lp.frequency.exponentialRampToValueAtTime(1600, now + 1.85);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now); ng.gain.linearRampToValueAtTime(0.32, now + 0.6); ng.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
    src.connect(lp); lp.connect(ng); ng.connect(out);
    src.start(now); src.stop(now + 2.55); nodes.push(src, lp, ng);

    addRoomTail(ctx, out, now + 2.1, nodes, { freq: 640, gain: 0.04, delay: 0.05, decay: 0.28 });
    return 2.6;
  }, "createServerStarting");
}

function createLightSwitch(ctx) {
  return makeOneShot(ctx, 0.44, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2950 + rand(-200, 200), q: 3.8, gain: 0.45, decay: 0.018 });
    addTone(ctx, out, now, nodes, { fStart: 240, fEnd: 110, type: "triangle", gain: 0.24, attack: 0.001, decay: 0.032 });
    addRoomTail(ctx, out, now, nodes, { freq: 720, gain: 0.05, delay: 0.02, decay: 0.14 });
    return 0.18;
  }, "createLightSwitch");
}

function createChairRolling(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 620, q: 1.5, gain: 0.22, decay: 0.08 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 1.5);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(210, now); bp.frequency.linearRampToValueAtTime(145, now + 0.9); bp.Q.value = 1.3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.55, now + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.98); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now + 0.72, nodes, { freq: 380, gain: 0.045, delay: 0.04, decay: 0.22 });
    return 1.08;
  }, "createChairRolling");
}

function createCoffeeMachine(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 120, fEnd: 125, type: "sawtooth", gain: 0.11, attack: 0.08, decay: 1.5 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 2.2);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(1600, now); bp.frequency.linearRampToValueAtTime(980, now + 1.5); bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.32, now + 0.18); g.gain.linearRampToValueAtTime(0.26, now + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.8); nodes.push(src, bp, g);
    addRoomTail(ctx, out, now + 1.45, nodes, { freq: 680, gain: 0.04, delay: 0.04, decay: 0.24 });
    return 1.9;
  }, "createCoffeeMachine");
}

function createBoxSetDown(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 520 + rand(-40, 40), q: 1.0, gain: 0.48, decay: 0.09 });
    addTone(ctx, out, now, nodes, { fStart: 108 + rand(-6, 6), fEnd: 46, type: "sine", gain: 0.58, attack: 0.003, decay: 0.14 });
    addRoomTail(ctx, out, now + 0.04, nodes, { freq: 340, gain: 0.055, delay: 0.03, decay: 0.22 });
    addRoomTail(ctx, out, now + 0.03, nodes, { freq: 260, gain: 0.06, delay: 0.03, decay: 0.45 });
    return 0.6;
  }, "createBoxSetDown");
}

function createRollerDoorOpen(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 920, q: 1.5, gain: 0.32, decay: 0.08 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 2.4);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(260, now); bp.frequency.linearRampToValueAtTime(420, now + 1.9); bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.45, now + 0.2); g.gain.linearRampToValueAtTime(0.4, now + 1.7); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 2.1); nodes.push(src, bp, g);
    addTone(ctx, out, now, nodes, { fStart: 88, fEnd: 108, type: "sawtooth", gain: 0.08, attack: 0.15, decay: 1.85 });
    addRoomTail(ctx, out, now + 1.75, nodes, { freq: 340, gain: 0.055, delay: 0.05, decay: 0.38 });
    return 2.25;
  }, "createRollerDoorOpen");
}

function createRollerDoorClose(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 2.2);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.setValueAtTime(380, now); bp.frequency.linearRampToValueAtTime(220, now + 1.7); bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.45, now + 0.15); g.gain.linearRampToValueAtTime(0.42, now + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.85); nodes.push(src, bp, g);
    addTone(ctx, out, now + 1.68, nodes, { fStart: 98, fEnd: 38, type: "triangle", gain: 0.58, attack: 0.004, decay: 0.22 });
    addImpulse(ctx, out, now + 1.68, nodes, { freq: 520, q: 1.2, gain: 0.45, decay: 0.14 });
    addRoomTail(ctx, out, now + 1.7, nodes, { freq: 300, gain: 0.06, delay: 0.05, decay: 0.42 });
    return 2.25;
  }, "createRollerDoorClose");
}

function createCueSuccess(ctx) {
  // Calm two-note interval (not like a game show)
  return makeOneShot(ctx, 0.36, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2400, q: 3.0, gain: 0.06, decay: 0.015 });
    addTone(ctx, out, now, nodes, { fStart: 523.25, fEnd: 523.25, type: "sine", gain: 0.22, attack: 0.012, decay: 0.22 });
    addTone(ctx, out, now + 0.11, nodes, { fStart: 659.25, fEnd: 659.25, type: "sine", gain: 0.2, attack: 0.012, decay: 0.34 });
    addRoomTail(ctx, out, now + 0.12, nodes, { freq: 880, gain: 0.03, delay: 0.06, decay: 0.24 });
    return 0.52;
  }, "createCueSuccess");
}

function createCueWarning(ctx) {
  // Calm soft warning pulse (two warm muted tones)
  return makeOneShot(ctx, 0.38, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1400, q: 2.5, gain: 0.05, decay: 0.015 });
    addTone(ctx, out, now, nodes, { fStart: 440, fEnd: 438, type: "triangle", gain: 0.2, attack: 0.015, decay: 0.2 });
    addTone(ctx, out, now + 0.22, nodes, { fStart: 392, fEnd: 390, type: "triangle", gain: 0.2, attack: 0.015, decay: 0.24 });
    addRoomTail(ctx, out, now + 0.22, nodes, { freq: 720, gain: 0.03, delay: 0.05, decay: 0.22 });
    return 0.54;
  }, "createCueWarning");
}

function createCueFailure(ctx) {
  // Calm low falling third
  return makeOneShot(ctx, 0.38, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1200, q: 2.2, gain: 0.05, decay: 0.015 });
    addTone(ctx, out, now, nodes, { fStart: 349.23, fEnd: 349.23, type: "sine", gain: 0.22, attack: 0.014, decay: 0.22 });
    addTone(ctx, out, now + 0.14, nodes, { fStart: 293.66, fEnd: 290, type: "sine", gain: 0.22, attack: 0.014, decay: 0.36 });
    addRoomTail(ctx, out, now + 0.14, nodes, { freq: 560, gain: 0.03, delay: 0.05, decay: 0.24 });
    return 0.58;
  }, "createCueFailure");
}


function lorryRun(ctx, out, now, nodes, seconds, from, to, loud) {
  const eng = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  eng.type = "sawtooth";
  eng.frequency.setValueAtTime(from, now);
  eng.frequency.linearRampToValueAtTime(to, now + seconds);
  lp.type = "lowpass";
  lp.frequency.value = 220;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(loud[0], now + 0.5);
  g.gain.linearRampToValueAtTime(loud[1], now + seconds - 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  eng.connect(lp); lp.connect(g); g.connect(out);
  eng.start(now); eng.stop(now + seconds + 0.05); nodes.push(eng, lp, g);
}

function createLorryArrive(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    lorryRun(ctx, out, now, nodes, 3.2, 66, 38, [0.34, 0.2]);
    addImpulse(ctx, out, now + 2.5, nodes, { freq: 2400, q: 1.5, gain: 0.26, decay: 0.45 });
    return 3.3;
  }, "createLorryArrive");
}

function createLorryLeave(ctx) {
  return makeOneShot(ctx, 0.42, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2100, q: 1.5, gain: 0.22, decay: 0.3 });
    lorryRun(ctx, out, now + 0.3, nodes, 3.6, 38, 84, [0.32, 0.12]);
    addRoomTail(ctx, out, now + 3.2, nodes, { freq: 280, gain: 0.05, delay: 0.05, decay: 0.5 });
    return 4;
  }, "createLorryLeave");
}

function createLorryIdle(ctx) {
  return makeLoop(ctx, "createLorryIdle", 0.3, (out, now) => {
    const n = {};
    n.eng = ctx.createOscillator(); n.eng.type = "sawtooth"; n.eng.frequency.value = 38;
    n.lp = ctx.createBiquadFilter(); n.lp.type = "lowpass"; n.lp.frequency.value = 170;
    n.lfo = ctx.createOscillator(); n.lfo.frequency.value = 9;
    n.depth = ctx.createGain(); n.depth.gain.value = 45;
    n.eng.connect(n.lp); n.lp.connect(out); n.lfo.connect(n.depth); n.depth.connect(n.lp.frequency);
    n.eng.start(now); n.lfo.start(now);
    return n;
  }, () => {});
}

// The hosting hall.
function createServerRoomHum(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let load = clamp(options.load ?? 0.5, 0, 1);
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "brown", 6.0);
    n.noise.loop = true;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 260 + load * 420;
    n.lp.Q.value = 0.7;

    n.bp = ctx.createBiquadFilter();
    n.bp.type = "bandpass";
    n.bp.frequency.value = 180 + load * 160;
    n.bp.Q.value = 1.2;

    n.noiseGain = ctx.createGain();
    n.noiseGain.gain.value = 0.24 + load * 0.28;

    n.osc1 = ctx.createOscillator();
    n.osc1.type = "sine";
    n.osc1.frequency.value = 60 + rand(-0.4, 0.4);

    n.osc2 = ctx.createOscillator();
    n.osc2.type = "triangle";
    n.osc2.frequency.value = 120 + rand(-0.8, 0.8);

    n.humGain = ctx.createGain();
    n.humGain.gain.value = 0.05 + load * 0.06;

    n.noise.connect(n.lp);
    n.lp.connect(n.bp);
    n.lp.connect(n.noiseGain);
    n.bp.connect(n.noiseGain);
    n.noiseGain.connect(output);

    n.osc1.connect(n.humGain);
    n.osc2.connect(n.humGain);
    n.humGain.connect(output);
    return n; // 8 nodes total
  }

  function applyLoad(fade = 0.25) {
    if (!nodes) return;
    const now = ctx.currentTime;
    rampTo(nodes.lp.frequency, 260 + load * 440, now, fade);
    rampTo(nodes.bp.frequency, 180 + load * 180, now, fade);
    rampTo(nodes.noiseGain.gain, 0.24 + load * 0.30, now, fade);
    rampTo(nodes.humGain.gain, 0.045 + load * 0.065, now, fade);
    rampTo(nodes.osc2.frequency, 120 + load * 3, now, fade);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.noise.start(now, rand(0, 5));
      nodes.osc1.start(now);
      nodes.osc2.start(now);
      running = true;
    }
    applyLoad(0.2);
    rampTo(output.gain, 0.62, now, 0.45);
  }

  function stop(fadeSeconds = 0.4) {
    if (!running) return;
    const now = ctx.currentTime;
    const fade = Math.max(0.02, fadeSeconds);
    rampTo(output.gain, 0.0001, now, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.noise, ctx.currentTime);
        safeStopNode(old.osc1, ctx.currentTime);
        safeStopNode(old.osc2, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 40);
  }

  function set(name, value) {
    if (name === "load") {
      load = clamp(Number(value), 0, 1);
      applyLoad(0.2);
    }
  }

  return { output, start, stop, set };
}

function createRackFans(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let speed = clamp(options.speed ?? 0.75, 0, 1);
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "pink", 5.5);
    n.noise.loop = true;

    n.bp = ctx.createBiquadFilter();
    n.bp.type = "bandpass";
    n.bp.frequency.value = 260 + speed * 900;
    n.bp.Q.value = 0.9;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 600 + speed * 2100;

    n.whine = ctx.createOscillator();
    n.whine.type = "triangle";
    n.whine.frequency.value = 110 + speed * 210;

    n.whineGain = ctx.createGain();
    n.whineGain.gain.value = 0.015 + speed * 0.04;

    n.noise.connect(n.bp);
    n.bp.connect(n.lp);
    n.lp.connect(output);
    n.whine.connect(n.whineGain);
    n.whineGain.connect(output);
    return n; // 6 nodes total
  }

  function applySpeed(fade = 0.8) {
    if (!nodes) return;
    const now = ctx.currentTime;
    const s = speed;
    rampTo(nodes.bp.frequency, 140 + s * 980, now, fade);
    rampTo(nodes.lp.frequency, 220 + s * 2200, now, fade);
    rampTo(nodes.whine.frequency, 42 + s * 240, now, fade);
    rampTo(nodes.whineGain.gain, s < 0.02 ? 0.0001 : 0.012 + s * 0.038, now, fade);
    rampTo(output.gain, s < 0.01 ? 0.0001 : 0.10 + s * 0.45, now, fade);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.noise.start(now, rand(0, 4.5));
      nodes.whine.start(now);
      running = true;
    }
    if (speed < 0.05) speed = 0.75;
    applySpeed(0.6);
  }

  function stop(fadeSeconds = 4.0) {
    if (!running) return;
    const now = ctx.currentTime;
    const fade = Math.max(0.05, fadeSeconds);
    // Realistic wind-down: pitch and filter drop to silence over fadeSeconds
    rampTo(nodes.bp.frequency, 90, now, fade);
    rampTo(nodes.lp.frequency, 140, now, fade);
    rampTo(nodes.whine.frequency, 28, now, fade);
    rampTo(nodes.whineGain.gain, 0.0001, now, fade * 0.85);
    rampTo(output.gain, 0.0001, now, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.noise, ctx.currentTime);
        safeStopNode(old.whine, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 50);
  }

  function set(name, value) {
    if (name === "speed") {
      speed = clamp(Number(value), 0, 1);
      applySpeed(0.35);
    }
  }

  return { output, start, stop, set };
}

function createAirConditioning(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let level = clamp(options.level ?? 0.65, 0, 1);
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "pink", 7.0);
    n.noise.loop = true;

    n.hp = ctx.createBiquadFilter();
    n.hp.type = "highpass";
    n.hp.frequency.value = 75;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 620;
    n.lp.Q.value = 0.6;

    n.lfo = ctx.createOscillator();
    n.lfo.type = "sine";
    n.lfo.frequency.value = 0.17;

    n.lfoGain = ctx.createGain();
    n.lfoGain.gain.value = 70;

    n.noise.connect(n.hp);
    n.hp.connect(n.lp);
    n.lp.connect(output);
    n.lfo.connect(n.lfoGain);
    n.lfoGain.connect(n.lp.frequency);
    return n; // 6 nodes total
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.noise.start(now, rand(0, 6));
      nodes.lfo.start(now);
      running = true;
    }
    rampTo(output.gain, 0.25 + level * 0.4, now, 0.5);
  }

  function stop(fadeSeconds = 0.5) {
    if (!running) return;
    const fade = Math.max(0.02, fadeSeconds);
    rampTo(output.gain, 0.0001, ctx.currentTime, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.noise, ctx.currentTime);
        safeStopNode(old.lfo, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 40);
  }

  function set(name, value) {
    if (name === "level") {
      level = clamp(Number(value), 0, 1);
      if (running) rampTo(output.gain, 0.25 + level * 0.4, ctx.currentTime, 0.2);
    }
  }

  return { output, start, stop, set };
}

function createUpsBattery(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let beepInterval = clamp(options.interval ?? 3.5, 1.5, 8);
  let running = false;
  let beepTimer = null;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "brown", 4.5);
    n.noise.loop = true;

    n.bp = ctx.createBiquadFilter();
    n.bp.type = "bandpass";
    n.bp.frequency.value = 240;
    n.bp.Q.value = 1.4;

    n.inv = ctx.createOscillator();
    n.inv.type = "sawtooth";
    n.inv.frequency.value = 120;

    n.invGain = ctx.createGain();
    n.invGain.gain.value = 0.025;

    n.beepOsc = ctx.createOscillator();
    n.beepOsc.type = "sine";
    n.beepOsc.frequency.value = 2120;

    n.beepGain = ctx.createGain();
    n.beepGain.gain.value = 0.0001;

    n.noise.connect(n.bp);
    n.bp.connect(output);
    n.inv.connect(n.bp);
    n.inv.connect(n.invGain);
    n.invGain.connect(output);
    n.beepOsc.connect(n.beepGain);
    n.beepGain.connect(output);
    return n; // 7 nodes total
  }

  function scheduleBeep() {
    if (!running || !nodes) return;
    const now = ctx.currentTime;
    nodes.beepGain.gain.cancelScheduledValues(now);
    nodes.beepGain.gain.setValueAtTime(0.0001, now);
    nodes.beepGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    nodes.beepGain.gain.setValueAtTime(0.14, now + 0.14);
    nodes.beepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    beepTimer = setTimeout(scheduleBeep, (beepInterval + rand(-0.25, 0.25)) * 1000);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.noise.start(now, rand(0, 3.5));
      nodes.inv.start(now);
      nodes.beepOsc.start(now);
      running = true;
      scheduleBeep();
    }
    rampTo(output.gain, 0.55, now, 0.25);
  }

  function stop(fadeSeconds = 0.3) {
    if (!running) return;
    if (beepTimer) { clearTimeout(beepTimer); beepTimer = null; }
    const fade = Math.max(0.02, fadeSeconds);
    rampTo(output.gain, 0.0001, ctx.currentTime, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.noise, ctx.currentTime);
        safeStopNode(old.inv, ctx.currentTime);
        safeStopNode(old.beepOsc, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 40);
  }

  function set(name, value) {
    if (name === "interval") beepInterval = clamp(Number(value), 1.5, 8);
  }

  return { output, start, stop, set };
}

function createDieselGenerator(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let load = clamp(options.load ?? 0.3, 0, 1);
  let running = false;
  let stopTimer = null;
  let phaseTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.main = ctx.createOscillator();
    n.main.type = "sawtooth";
    n.main.frequency.value = 18;

    n.sub = ctx.createOscillator();
    n.sub.type = "triangle";
    n.sub.frequency.value = 36;

    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "brown", 5.0);
    n.noise.loop = true;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 160;
    n.lp.Q.value = 1.4;

    n.lfo = ctx.createOscillator();
    n.lfo.type = "sine";
    n.lfo.frequency.value = 7.5;

    n.lfoGain = ctx.createGain();
    n.lfoGain.gain.value = 0.14;

    n.body = ctx.createGain();
    n.body.gain.value = 0.35;

    n.main.connect(n.lp);
    n.sub.connect(n.lp);
    n.noise.connect(n.lp);
    n.lp.connect(n.body);
    n.body.connect(output);
    n.lfo.connect(n.lfoGain);
    n.lfoGain.connect(n.body.gain);
    return n; // 8 nodes total
  }

  function applyLoad(fade = 0.4) {
    if (!nodes) return;
    const now = ctx.currentTime;
    rampTo(nodes.main.frequency, 28 + load * 12, now, fade);
    rampTo(nodes.sub.frequency, 56 + load * 24, now, fade);
    rampTo(nodes.lfo.frequency, 14 + load * 6, now, fade);
    rampTo(nodes.lp.frequency, 210 + load * 260, now, fade);
    rampTo(output.gain, 0.36 + load * 0.28, now, fade);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    if (phaseTimer) { clearTimeout(phaseTimer); phaseTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.main.start(now);
      nodes.sub.start(now);
      nodes.noise.start(now, rand(0, 4));
      nodes.lfo.start(now);
      running = true;

      // Realistic crank -> catch -> idle -> load ramp
      rampTo(output.gain, 0.34, now, 0.1);
      nodes.main.frequency.setValueAtTime(11, now);
      nodes.main.frequency.linearRampToValueAtTime(16, now + 0.45);
      nodes.main.frequency.linearRampToValueAtTime(12, now + 0.72);
      nodes.main.frequency.linearRampToValueAtTime(19, now + 1.15);
      nodes.main.frequency.exponentialRampToValueAtTime(42, now + 1.65);
      nodes.main.frequency.linearRampToValueAtTime(28 + load * 12, now + 2.4);

      nodes.lfo.frequency.setValueAtTime(4.5, now);
      nodes.lfo.frequency.linearRampToValueAtTime(14 + load * 6, now + 2.2);
      nodes.lp.frequency.setValueAtTime(120, now);
      nodes.lp.frequency.linearRampToValueAtTime(210 + load * 260, now + 2.2);

      phaseTimer = setTimeout(() => applyLoad(0.5), 2450);
    } else {
      applyLoad(0.4);
    }
  }

  function stop(fadeSeconds = 1.6) {
    if (!running) return;
    if (phaseTimer) { clearTimeout(phaseTimer); phaseTimer = null; }
    const now = ctx.currentTime;
    const fade = Math.max(0.1, fadeSeconds);
    rampTo(nodes.main.frequency, 9, now, fade);
    rampTo(nodes.sub.frequency, 18, now, fade);
    rampTo(nodes.lfo.frequency, 3, now, fade);
    rampTo(nodes.lp.frequency, 95, now, fade);
    rampTo(output.gain, 0.0001, now, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.main, ctx.currentTime);
        safeStopNode(old.sub, ctx.currentTime);
        safeStopNode(old.noise, ctx.currentTime);
        safeStopNode(old.lfo, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 50);
  }

  function set(name, value) {
    if (name === "load") {
      load = clamp(Number(value), 0, 1);
      applyLoad(0.45);
    }
  }

  return { output, start, stop, set };
}

function createRainMetalRoof(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let intensity = clamp(options.intensity ?? 0.6, 0, 1);
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    n.noise = ctx.createBufferSource();
    n.noise.buffer = getNoiseBuffer(ctx, "pink", 6.5);
    n.noise.loop = true;

    n.hp = ctx.createBiquadFilter();
    n.hp.type = "highpass";
    n.hp.frequency.value = 600;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 2600 + intensity * 2600;

    n.metal = ctx.createBiquadFilter();
    n.metal.type = "bandpass";
    n.metal.frequency.value = 1850;
    n.metal.Q.value = 1.6;

    n.noise.connect(n.hp);
    n.hp.connect(n.lp);
    n.hp.connect(n.metal);
    n.lp.connect(output);
    n.metal.connect(output);
    return n; // 5 nodes total
  }

  function applyIntensity(fade = 0.3) {
    if (!nodes) return;
    const now = ctx.currentTime;
    rampTo(nodes.lp.frequency, 2200 + intensity * 3000, now, fade);
    rampTo(output.gain, 0.14 + intensity * 0.44, now, fade);
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.noise.start(now, rand(0, 5.5));
      running = true;
    }
    applyIntensity(0.45);
  }

  function stop(fadeSeconds = 0.6) {
    if (!running) return;
    const fade = Math.max(0.02, fadeSeconds);
    rampTo(output.gain, 0.0001, ctx.currentTime, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.noise, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 40);
  }

  function set(name, value) {
    if (name === "intensity") {
      intensity = clamp(Number(value), 0, 1);
      applyIntensity(0.25);
    }
  }

  return { output, start, stop, set };
}

function createTransformerHum(ctx, options = {}) {
  const output = ctx.createGain();
  output.gain.value = 0.0001;
  let load = clamp(options.load ?? 0.5, 0, 1);
  let running = false;
  let stopTimer = null;
  let nodes = null;

  function build() {
    const n = {};
    const base = 60 + rand(-0.2, 0.2);
    n.o1 = ctx.createOscillator();
    n.o1.type = "sine";
    n.o1.frequency.value = base;

    n.o2 = ctx.createOscillator();
    n.o2.type = "triangle";
    n.o2.frequency.value = base * 2;

    n.o3 = ctx.createOscillator();
    n.o3.type = "sawtooth";
    n.o3.frequency.value = base * 3;

    n.lp = ctx.createBiquadFilter();
    n.lp.type = "lowpass";
    n.lp.frequency.value = 240 + load * 190;
    n.lp.Q.value = 1.0;

    n.lfo = ctx.createOscillator();
    n.lfo.type = "sine";
    n.lfo.frequency.value = 0.25;

    n.lfoGain = ctx.createGain();
    n.lfoGain.gain.value = 0.015;

    n.o1.connect(n.lp);
    n.o2.connect(n.lp);
    n.o3.connect(n.lp);
    n.lp.connect(output);
    n.lfo.connect(n.lfoGain);
    n.lfoGain.connect(output.gain);
    return n; // 7 nodes total
  }

  function start() {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const now = ctx.currentTime;
    if (!running) {
      nodes = build();
      nodes.o1.start(now);
      nodes.o2.start(now);
      nodes.o3.start(now);
      nodes.lfo.start(now);
      running = true;
    }
    rampTo(output.gain, 0.14 + load * 0.16, now, 0.35);
  }

  function stop(fadeSeconds = 0.4) {
    if (!running) return;
    const fade = Math.max(0.02, fadeSeconds);
    rampTo(output.gain, 0.0001, ctx.currentTime, fade);
    const old = nodes;
    nodes = null;
    running = false;
    stopTimer = setTimeout(() => {
      if (old) {
        safeStopNode(old.o1, ctx.currentTime);
        safeStopNode(old.o2, ctx.currentTime);
        safeStopNode(old.o3, ctx.currentTime);
        safeStopNode(old.lfo, ctx.currentTime);
        Object.values(old).forEach(safeDisconnect);
      }
      stopTimer = null;
    }, fade * 1000 + 40);
  }

  function set(name, value) {
    if (name === "load") {
      load = clamp(Number(value), 0, 1);
      if (nodes) {
        rampTo(nodes.lp.frequency, 240 + load * 190, ctx.currentTime, 0.25);
        rampTo(output.gain, 0.14 + load * 0.16, ctx.currentTime, 0.25);
      }
    }
  }

  return { output, start, stop, set };
}

// ===========================================================================
// ONE-SHOTS (Self-cleaning, slight random variation every call)
// ===========================================================================

function createBreakerTrip(ctx) {
  return makeOneShot(ctx, 0.9, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 950 + rand(-80, 80), q: 1.4, gain: 0.75, decay: 0.07 });
    addTone(ctx, out, now, nodes, { fStart: 140, fEnd: 46, type: "triangle", gain: 0.75, attack: 0.002, decay: 0.16 });
    addImpulse(ctx, out, now + 0.025, nodes, { freq: 2100 + rand(-150, 150), q: 2.0, gain: 0.32, decay: 0.09 });
    return 0.35;
  });
}

function createBreakerSwitchOn(ctx) {
  return makeOneShot(ctx, 0.85, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1100 + rand(-100, 100), q: 1.8, gain: 0.6, decay: 0.045 });
    addTone(ctx, out, now + 0.015, nodes, { fStart: 170, fEnd: 78, type: "sine", gain: 0.55, attack: 0.003, decay: 0.09 });
    return 0.25;
  });
}

function createBreakerRefuseTrip(ctx) {
  return makeOneShot(ctx, 0.9, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1150, q: 1.8, gain: 0.55, decay: 0.04 });
    addTone(ctx, out, now + 0.01, nodes, { fStart: 165, fEnd: 85, type: "sine", gain: 0.45, attack: 0.003, decay: 0.08 });
    // Brief arc snap and immediate re-trip
    const t = now + rand(0.11, 0.16);
    addImpulse(ctx, out, t, nodes, { freq: 2600 + rand(-250, 250), q: 1.2, gain: 0.65, decay: 0.05 });
    addImpulse(ctx, out, t + 0.01, nodes, { freq: 720, q: 1.4, gain: 0.8, decay: 0.1 });
    addTone(ctx, out, t + 0.01, nodes, { fStart: 135, fEnd: 42, type: "triangle", gain: 0.72, attack: 0.002, decay: 0.18 });
    return 0.5;
  });
}

function createContactorClunk(ctx) {
  return makeOneShot(ctx, 0.85, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 115 + rand(-10, 10), fEnd: 48, type: "triangle", gain: 0.8, attack: 0.003, decay: 0.14 });
    addImpulse(ctx, out, now, nodes, { freq: 480 + rand(-40, 40), q: 1.1, gain: 0.5, decay: 0.08 });
    addImpulse(ctx, out, now + 0.045, nodes, { freq: 1600, q: 2.2, gain: 0.18, decay: 0.03 });
    return 0.3;
  });
}

function createCagePowerLoss(ctx) {
  return makeOneShot(ctx, 0.85, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 150, fEnd: 38, type: "triangle", gain: 0.7, attack: 0.002, decay: 0.22 });
    addImpulse(ctx, out, now, nodes, { freq: 820, q: 1.2, gain: 0.55, decay: 0.09 });
    // Descending power-down sigh
    addTone(ctx, out, now + 0.04, nodes, { fStart: 420, fEnd: 65, type: "sine", gain: 0.22, attack: 0.02, decay: 1.35 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "brown", 2.0);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1100, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 1.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
    src.connect(lp); lp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.6);
    nodes.push(src, lp, g);
    return 1.7;
  });
}

function createEmergencyLightRelay(ctx) {
  return makeOneShot(ctx, 0.8, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2400 + rand(-180, 180), q: 3.0, gain: 0.48, decay: 0.022 });
    addImpulse(ctx, out, now + 0.075 + rand(-0.01, 0.01), nodes, { freq: 1950 + rand(-150, 150), q: 2.8, gain: 0.42, decay: 0.028 });
    addTone(ctx, out, now, nodes, { fStart: 320, fEnd: 160, type: "sine", gain: 0.2, attack: 0.002, decay: 0.05 });
    return 0.25;
  });
}

function createHardDriveSpinUp(ctx) {
  return makeOneShot(ctx, 0.65, (out, now, nodes) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(620 + rand(-30, 30), now + 2.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.35);
    g.gain.linearRampToValueAtTime(0.12, now + 2.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
    osc.connect(g); g.connect(out);
    osc.start(now); osc.stop(now + 3.05);
    nodes.push(osc, g);

    addImpulse(ctx, out, now + 0.05, nodes, { freq: 1800, q: 2.5, gain: 0.14, decay: 0.04 });
    addImpulse(ctx, out, now + 2.45, nodes, { freq: 2100, q: 3.0, gain: 0.12, decay: 0.03 });
    addImpulse(ctx, out, now + 2.62, nodes, { freq: 1650, q: 2.6, gain: 0.1, decay: 0.03 });
    return 3.15;
  });
}

function createFailingDriveClick(ctx) {
  return makeOneShot(ctx, 0.78, (out, now, nodes) => {
    const clicks = Math.floor(rand(4, 7));
    let t = now;
    for (let i = 0; i < clicks; i++) {
      addImpulse(ctx, out, t, nodes, { freq: 2300 + rand(-300, 350), q: 4.5, gain: rand(0.32, 0.55), decay: 0.018 });
      addImpulse(ctx, out, t + 0.008, nodes, { freq: 950 + rand(-120, 120), q: 2.2, gain: rand(0.16, 0.28), decay: 0.02 });
      t += rand(0.14, 0.42);
    }
    return (t - now) + 0.15;
  });
}

function createDriveTraySlideOut(ctx) {
  return makeOneShot(ctx, 0.7, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 2200, q: 3.5, gain: 0.35, decay: 0.025 });
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.2);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1150, now + 0.04);
    bp.frequency.linearRampToValueAtTime(760, now + 0.55);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.35, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now + 0.03); src.stop(now + 0.65);
    nodes.push(src, bp, g);
    return 0.75;
  });
}

function createDriveTraySlideInLatch(ctx) {
  return makeOneShot(ctx, 0.75, (out, now, nodes) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, "pink", 1.0);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(780, now);
    bp.frequency.linearRampToValueAtTime(1250, now + 0.42);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.48);
    nodes.push(src, bp, g);

    addImpulse(ctx, out, now + 0.44, nodes, { freq: 1450, q: 3.0, gain: 0.48, decay: 0.03 });
    addTone(ctx, out, now + 0.44, nodes, { fStart: 220, fEnd: 105, type: "triangle", gain: 0.25, attack: 0.002, decay: 0.06 });
    return 0.65;
  });
}

function createPowerCordPull(ctx) {
  return makeOneShot(ctx, 0.72, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 620 + rand(-60, 60), q: 1.5, gain: 0.35, decay: 0.1 });
    addImpulse(ctx, out, now + 0.06, nodes, { freq: 1800, q: 2.0, gain: 0.22, decay: 0.05 });
    return 0.25;
  });
}

function createPowerCordPlug(ctx) {
  return makeOneShot(ctx, 0.75, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 720 + rand(-60, 60), q: 1.6, gain: 0.42, decay: 0.08 });
    addTone(ctx, out, now + 0.03, nodes, { fStart: 190, fEnd: 80, type: "sine", gain: 0.3, attack: 0.003, decay: 0.07 });
    return 0.25;
  });
}

function createCageDoorOpen(ctx) {
  return makeOneShot(ctx, 0.75, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 1900, q: 3.2, gain: 0.42, decay: 0.035 });
    addTone(ctx, out, now + 0.06, nodes, { fStart: 420 + rand(-25, 25), fEnd: 340, type: "sawtooth", gain: 0.04, attack: 0.06, decay: 0.45 });
    addImpulse(ctx, out, now + 0.05, nodes, { freq: 520, q: 1.3, gain: 0.25, decay: 0.3 });
    return 0.65;
  });
}

function createCageDoorClose(ctx) {
  return makeOneShot(ctx, 0.85, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 420, q: 1.1, gain: 0.65, decay: 0.14 });
    addTone(ctx, out, now, nodes, { fStart: 135, fEnd: 52, type: "triangle", gain: 0.52, attack: 0.002, decay: 0.18 });
    addImpulse(ctx, out, now + 0.07, nodes, { freq: 1650, q: 2.8, gain: 0.3, decay: 0.04 });
    return 0.35;
  });
}

function createKeyInLock(ctx) {
  return makeOneShot(ctx, 0.72, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 3100 + rand(-250, 250), q: 5.0, gain: 0.28, decay: 0.025 });
    addImpulse(ctx, out, now + 0.08, nodes, { freq: 2600, q: 4.5, gain: 0.3, decay: 0.03 });
    addImpulse(ctx, out, now + 0.22, nodes, { freq: 1550, q: 3.0, gain: 0.42, decay: 0.05 });
    return 0.4;
  });
}

function createBadgeAccepted(ctx) {
  return makeOneShot(ctx, 0.6, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 880, fEnd: 880, type: "sine", gain: 0.2, attack: 0.005, decay: 0.09 });
    addTone(ctx, out, now + 0.095, nodes, { fStart: 1320, fEnd: 1320, type: "sine", gain: 0.22, attack: 0.005, decay: 0.14 });
    addImpulse(ctx, out, now + 0.14, nodes, { freq: 1850, q: 3.0, gain: 0.18, decay: 0.04 });
    return 0.35;
  });
}

function createBadgeDenied(ctx) {
  return makeOneShot(ctx, 0.62, (out, now, nodes) => {
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.13;
      addTone(ctx, out, t, nodes, { fStart: 280, fEnd: 265, type: "triangle", gain: 0.24, attack: 0.004, decay: 0.09 });
    }
    return 0.5;
  });
}

function createDeskPhoneRing(ctx) {
  return makeOneShot(ctx, 0.68, (out, now, nodes) => {
    // Classic calm dual-tone office ring (440 + 480 Hz modulated softly)
    for (let r = 0; r < 2; r++) {
      const t0 = now + r * 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.24, t0 + 0.03);
      g.gain.setValueAtTime(0.24, t0 + 1.0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.08);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.frequency.value = 440;
      o2.frequency.value = 480;
      o1.connect(g); o2.connect(g); g.connect(out);
      o1.start(t0); o2.start(t0);
      o1.stop(t0 + 1.1); o2.stop(t0 + 1.1);
      nodes.push(o1, o2, g);
    }
    return 3.2;
  });
}

function createPhonePickup(ctx) {
  return makeOneShot(ctx, 0.72, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 980, q: 2.0, gain: 0.35, decay: 0.05 });
    addImpulse(ctx, out, now + 0.045, nodes, { freq: 1850, q: 3.0, gain: 0.22, decay: 0.03 });
    return 0.2;
  });
}

function createPhoneHangup(ctx) {
  return makeOneShot(ctx, 0.75, (out, now, nodes) => {
    addImpulse(ctx, out, now, nodes, { freq: 520, q: 1.5, gain: 0.45, decay: 0.08 });
    addImpulse(ctx, out, now + 0.05, nodes, { freq: 1300, q: 2.5, gain: 0.25, decay: 0.04 });
    return 0.22;
  });
}

function createWorkPhoneMessage(ctx) {
  return makeOneShot(ctx, 0.55, (out, now, nodes) => {
    addTone(ctx, out, now, nodes, { fStart: 660, fEnd: 660, type: "sine", gain: 0.18, attack: 0.008, decay: 0.14 });
    addTone(ctx, out, now + 0.1, nodes, { fStart: 990, fEnd: 990, type: "sine", gain: 0.16, attack: 0.008, decay: 0.22 });
    return 0.45;
  });
}

function createQuietAlarm(ctx) {
  return makeOneShot(ctx, 0.5, (out, now, nodes) => {
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.65;
      addTone(ctx, out, t, nodes, { fStart: 740, fEnd: 740, type: "sine", gain: 0.14, attack: 0.02, decay: 0.24 });
    }
    return 1.2;
  });
}

function createUrgentAlarm(ctx) {
  return makeOneShot(ctx, 0.62, (out, now, nodes) => {
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.28;
      addTone(ctx, out, t, nodes, { fStart: 980, fEnd: 820, type: "triangle", gain: 0.22, attack: 0.01, decay: 0.16 });
    }
    return 1.3;
  });
}

function createFootstepTile(ctx, options = {}) {
  const variant = Number.isInteger(options.variant) ? clamp(options.variant, 0, 3) : Math.floor(Math.random() * 4);
  const profiles = [
    { thud: 118, hollow: 310, click: 1400, decay: 0.09 },
    { thud: 108, hollow: 280, click: 1260, decay: 0.10 },
    { thud: 126, hollow: 340, click: 1520, decay: 0.08 },
    { thud: 112, hollow: 295, click: 1320, decay: 0.095 }
  ];
  return makeOneShot(ctx, 0.72, (out, now, nodes) => {
    const p = profiles[variant];
    addTone(ctx, out, now, nodes, { fStart: p.thud + rand(-5, 5), fEnd: 54, type: "sine", gain: 0.42, attack: 0.002, decay: p.decay });
    addImpulse(ctx, out, now, nodes, { freq: p.hollow + rand(-18, 18), q: 2.2, gain: 0.34, decay: p.decay });
    addImpulse(ctx, out, now + 0.012, nodes, { freq: p.click + rand(-100, 100), q: 2.6, gain: 0.16, decay: 0.035 });
    return 0.22;
  });
}

function createFootstepConcrete(ctx, options = {}) {
  const variant = Number.isInteger(options.variant) ? clamp(options.variant, 0, 3) : Math.floor(Math.random() * 4);
  const profiles = [
    { thud: 88, grit: 780, scuff: 2100, decay: 0.075 },
    { thud: 82, grit: 690, scuff: 1900, decay: 0.08 },
    { thud: 94, grit: 860, scuff: 2250, decay: 0.07 },
    { thud: 85, grit: 740, scuff: 2020, decay: 0.078 }
  ];
  return makeOneShot(ctx, 0.72, (out, now, nodes) => {
    const p = profiles[variant];
    addTone(ctx, out, now, nodes, { fStart: p.thud + rand(-4, 4), fEnd: 42, type: "sine", gain: 0.4, attack: 0.002, decay: p.decay });
    addImpulse(ctx, out, now, nodes, { freq: p.grit + rand(-60, 60), q: 1.0, gain: 0.36, decay: p.decay });
    addImpulse(ctx, out, now + 0.01, nodes, { freq: p.scuff + rand(-140, 140), q: 1.8, gain: 0.14, decay: 0.045 });
    return 0.2;
  });
}


export default {
  createClinicWaitingRoom,
  createWarehouseAmbience,
  createBasementAmbience,
  createSecurityRoomNight,
  createOldOfficeComputer,
  createRefrigeratorHum,
  createRainOnWindow,
  createStreetOutsideWindow,
  createConveyorBelt,
  createForkliftDriving,
  createReceptionBell,
  createMouseClick,
  createTypingBurst,
  createPaperPickup,
  createPaperTurn,
  createPaperPutDown,
  createPenWriting,
  createDrawerOpen,
  createDrawerClose,
  createWoodDoorOpen,
  createWoodDoorClose,
  createGlassDoorOpen,
  createGlassDoorClose,
  createMetalDoorOpen,
  createMetalDoorClose,
  createSlidingGlassDoor,
  createLabelPrinter,
  createOfficePrinterPage,
  createBarcodeAccepted,
  createBarcodeRefused,
  createNetworkPlugIn,
  createNetworkPlugOut,
  createScrewdriverTurn,
  createBatterySlideOut,
  createBatterySlideIn,
  createUpsAlarm,
  createServerStarting,
  createLightSwitch,
  createChairRolling,
  createCoffeeMachine,
  createBoxSetDown,
  createRollerDoorOpen,
  createRollerDoorClose,
  createCueSuccess,
  createCueWarning,
  createCueFailure,
  createLorryArrive,
  createLorryLeave,
  createLorryIdle,
  createServerRoomHum,
  createRackFans,
  createAirConditioning,
  createUpsBattery,
  createDieselGenerator,
  createRainMetalRoof,
  createTransformerHum,
  createBreakerTrip,
  createBreakerSwitchOn,
  createBreakerRefuseTrip,
  createContactorClunk,
  createCagePowerLoss,
  createEmergencyLightRelay,
  createHardDriveSpinUp,
  createFailingDriveClick,
  createDriveTraySlideOut,
  createDriveTraySlideInLatch,
  createPowerCordPull,
  createPowerCordPlug,
  createCageDoorOpen,
  createCageDoorClose,
  createKeyInLock,
  createBadgeAccepted,
  createBadgeDenied,
  createDeskPhoneRing,
  createPhonePickup,
  createPhoneHangup,
  createWorkPhoneMessage,
  createQuietAlarm,
  createUrgentAlarm,
  createFootstepTile,
  createFootstepConcrete,
}
