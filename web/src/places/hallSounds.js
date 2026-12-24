// The hosting hall's sounds, made in code with Web Audio. Written by Gemini; each create…(context) returns { output, start, stop, set }.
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

    // Seamless crossfade at loop seam (first/last 200ms)
    const fade = Math.min(Math.floor(ctx.sampleRate * 0.2), Math.floor(len / 4));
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

  // Helper to build a one-shot sound wrapper with safe repeated start/stop
  function makeOneShot(ctx, baseGain, playFn) {
    const output = ctx.createGain();
    output.gain.value = baseGain;
    let activeDisposables = [];

    function cleanup() {
      const items = activeDisposables;
      activeDisposables = [];
      for (const n of items) safeDisconnect(n);
    }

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
        output.gain.setValueAtTime(baseGain, ctx.currentTime);
      }, fade * 1000 + 30);
      activeDisposables = [];
    }

    function start() {
      const now = ctx.currentTime;
      output.gain.cancelScheduledValues(now);
      output.gain.setValueAtTime(baseGain, now);
      const nodes = [];
      const duration = playFn(output, now, nodes) || 1.0;
      activeDisposables.push(...nodes);
      setTimeout(() => {
        for (const n of nodes) safeDisconnect(n);
        activeDisposables = activeDisposables.filter(x => !nodes.includes(x));
      }, (duration + 0.15) * 1000);
    }

    return {
      output,
      start,
      stop,
      set() {}
    };
  }

  // ===========================================================================
  // LOOPS (Each <= 12 AudioNodes, seamless, safe repeated start/stop)
  // ===========================================================================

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
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(now, rand(0, 0.5), decay + 0.02);
    nodes.push(src, f, g);
  }

  function addTone(ctx, dest, now, nodes, { fStart = 200, fEnd = 100, type = "sine", gain = 0.3, attack = 0.005, decay = 0.15 }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, now);
    if (fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), now + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    osc.connect(g); g.connect(dest);
    osc.start(now);
    osc.stop(now + attack + decay + 0.02);
    nodes.push(osc, g);
  }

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

  const HallSounds = {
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
    createFootstepConcrete
  };
export default HallSounds;
