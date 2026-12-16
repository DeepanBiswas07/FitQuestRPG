// ===== "SYLVAN SUITE" — a generative Web Audio score =====
// Two pieces, both synthesised live (no audio files):
//   grove — the main theme: slow harp arpeggios, warm string pad, a breathy
//           wooden flute melody, wind through leaves, distant birds and bells.
//           D major / Lydian colour, 66 bpm.
//   trial — the workout theme: frame drums, a low string ostinato and a
//           horn-like call over A minor, 96 bpm.
// Everything runs through a shared hall reverb and a soft echo.

const Music = (() => {
  let bus = null;
  let timer = null;
  let style = "none";
  let step = 0;
  let nextTime = 0;
  let wind = null;
  let switchTimeout = null;

  const LOOKAHEAD = 1.2;   // seconds of music scheduled in advance
  const TICK_MS = 150;

  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- Signal chain ----------
  function makeImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const pre = Math.floor(rate * 0.02);
      for (let i = pre; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function makeNoise(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // gently pinked noise
      last = 0.97 * last + 0.03 * (Math.random() * 2 - 1);
      d[i] = last * 6;
    }
    return buf;
  }

  function buildBus() {
    const ctx = audioCtx;
    const master = ctx.createGain();
    master.gain.value = 0;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    comp.attack.value = 0.03;
    comp.release.value = 0.5;
    master.connect(comp);
    comp.connect(ctx.destination);

    const dry = ctx.createGain();
    dry.gain.value = 0.75;
    dry.connect(master);

    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(ctx, 5, 2.8);
    const verbIn = ctx.createGain();
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.6;
    verbIn.connect(verb);
    verb.connect(verbOut);
    verbOut.connect(master);

    // dotted-eighth style echo, darkened on each repeat
    const echoIn = ctx.createGain();
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.68;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2400;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.33;
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.3;
    echoIn.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    tone.connect(echoOut);
    echoOut.connect(master);
    tone.connect(verbIn);

    return { ctx, master, dry, verbIn, echoIn, delay, noise: makeNoise(ctx, 4) };
  }

  // Connect an instrument's output to the dry path and the reverb/echo sends
  function route(node, { dry = 1, verb = 0.4, echo = 0 } = {}) {
    const ctx = bus.ctx;
    const d = ctx.createGain(); d.gain.value = dry; node.connect(d); d.connect(bus.dry);
    if (verb) { const v = ctx.createGain(); v.gain.value = verb; node.connect(v); v.connect(bus.verbIn); }
    if (echo) { const e = ctx.createGain(); e.gain.value = echo; node.connect(e); e.connect(bus.echoIn); }
  }

  // ---------- Instruments ----------
  function harp(note, t, vel = 1, len = 3) {
    const ctx = bus.ctx;
    const f = hz(note);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(600, f * 2.2), t + 0.5);

    const a = ctx.createOscillator(); a.type = "triangle"; a.frequency.value = f;
    const b = ctx.createOscillator(); b.type = "sine"; b.frequency.value = f * 2;
    const bg = ctx.createGain(); bg.gain.setValueAtTime(0.35, t); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    a.detune.value = rand(-4, 4);

    const decay = Math.max(1.2, len - (note - 60) * 0.04);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.11 * vel, t + 0.005);
    out.gain.exponentialRampToValueAtTime(0.0008, t + decay);

    a.connect(lp); b.connect(bg); bg.connect(lp); lp.connect(out);
    route(out, { dry: 0.9, verb: 0.55, echo: 0.22 });
    a.start(t); b.start(t); a.stop(t + decay + 0.1); b.stop(t + 0.7);
  }

  function pad(notes, t, dur, vel = 1, bright = 1) {
    const ctx = bus.ctx;
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(380 * bright, t);
    lp.frequency.linearRampToValueAtTime(1150 * bright, t + dur * 0.55);
    lp.frequency.linearRampToValueAtTime(500 * bright, t + dur + 2);

    const attack = Math.min(2.4, dur * 0.45);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.045 * vel, t + attack);
    out.gain.setValueAtTime(0.045 * vel, t + dur);
    out.gain.linearRampToValueAtTime(0, t + dur + 2.6);

    notes.forEach(n => {
      [-7, 6].forEach(cents => {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n);
        o.detune.value = cents + rand(-2, 2);
        const g = ctx.createGain(); g.gain.value = 0.22;
        o.connect(g); g.connect(lp);
        o.start(t); o.stop(t + dur + 2.8);
      });
    });
    lp.connect(out);
    route(out, { dry: 0.7, verb: 0.75 });
  }

  function bass(note, t, dur, vel = 1) {
    const ctx = bus.ctx;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = hz(note);
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = hz(note + 12);
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.06 * vel, t + 1.2);
    out.gain.setValueAtTime(0.06 * vel, t + dur);
    out.gain.linearRampToValueAtTime(0, t + dur + 1.8);
    o.connect(out); o2.connect(g2); g2.connect(out);
    route(out, { dry: 1, verb: 0.2 });
    o.start(t); o2.start(t); o.stop(t + dur + 2); o2.stop(t + dur + 2);
  }

  function flute(note, t, dur, vel = 1) {
    const ctx = bus.ctx;
    const f = hz(note);
    const out = ctx.createGain();
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = f;
    const g2 = ctx.createGain(); g2.gain.value = 0.12;

    // vibrato that blooms after the attack
    const lfo = ctx.createOscillator(); lfo.frequency.value = rand(4.8, 5.6);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.5, dur * 0.6));
    lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency);

    // breath
    const n = ctx.createBufferSource(); n.buffer = bus.noise; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.35;

    const end = t + dur;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.085 * vel, t + 0.11);
    out.gain.setValueAtTime(0.08 * vel, Math.max(t + 0.12, end - 0.15));
    out.gain.linearRampToValueAtTime(0, end + 0.25);

    o.connect(out); o2.connect(g2); g2.connect(out);
    n.connect(bp); bp.connect(ng); ng.connect(out);
    route(out, { dry: 0.85, verb: 0.7, echo: 0.25 });
    [o, o2, lfo, n].forEach(s => { s.start(t); s.stop(end + 0.3); });
  }

  function horn(note, t, dur, vel = 1) {
    const ctx = bus.ctx;
    const f = hz(note);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1700, t + 0.18);
    lp.frequency.linearRampToValueAtTime(1100, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
    const depth = ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.005, t + 0.4);
    lfo.connect(depth);
    const oscs = [-5, 5].map(c => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = c;
      depth.connect(o.frequency); o.connect(lp); return o;
    });
    const end = t + dur;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.05 * vel, t + 0.09);
    out.gain.setValueAtTime(0.045 * vel, Math.max(t + 0.1, end - 0.12));
    out.gain.linearRampToValueAtTime(0, end + 0.3);
    lp.connect(out);
    route(out, { dry: 0.8, verb: 0.6, echo: 0.15 });
    [...oscs, lfo].forEach(s => { s.start(t); s.stop(end + 0.35); });
  }

  function strings(note, t, vel = 1) {
    const ctx = bus.ctx;
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(note);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
    lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(300, t + 0.25);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.07 * vel, t + 0.01);
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(lp); lp.connect(out);
    route(out, { dry: 1, verb: 0.3 });
    o.start(t); o.stop(t + 0.32);
  }

  function drum(t, vel = 1, pitch = 1) {
    const ctx = bus.ctx;
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(120 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(48 * pitch, t + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g);
    route(g, { dry: 1, verb: 0.35 });
    o.start(t); o.stop(t + 0.45);

    // skin slap
    const n = ctx.createBufferSource(); n.buffer = bus.noise;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.05 * vel, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    n.connect(bp); bp.connect(ng);
    route(ng, { dry: 1, verb: 0.3 });
    n.start(t, rand(0, 3)); n.stop(t + 0.08);
  }

  function bell(note, t, vel = 1) {
    const ctx = bus.ctx;
    const f = hz(note);
    const car = ctx.createOscillator(); car.type = "sine"; car.frequency.value = f;
    const mod = ctx.createOscillator(); mod.type = "sine"; mod.frequency.value = f * 3.51;
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(f * 1.4, t);
    idx.gain.exponentialRampToValueAtTime(1, t + 2.5);
    mod.connect(idx); idx.connect(car.frequency);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.03 * vel, t + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0005, t + 4.5);
    car.connect(out);
    route(out, { dry: 0.6, verb: 0.9, echo: 0.35 });
    car.start(t); mod.start(t); car.stop(t + 4.6); mod.stop(t + 4.6);
  }

  function bird(t) {
    const ctx = bus.ctx;
    const o = ctx.createOscillator(); o.type = "sine";
    const g = ctx.createGain(); g.gain.value = 0;
    const base = rand(2600, 3600);
    const chirps = Math.floor(rand(2, 5));
    for (let i = 0; i < chirps; i++) {
      const s = t + i * rand(0.09, 0.14);
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * rand(1.25, 1.6), s + 0.06);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.012, s + 0.01);
      g.gain.linearRampToValueAtTime(0, s + 0.07);
    }
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    o.connect(g);
    if (pan) { pan.pan.value = rand(-0.8, 0.8); g.connect(pan); route(pan, { dry: 0.5, verb: 0.9 }); }
    else route(g, { dry: 0.5, verb: 0.9 });
    o.start(t); o.stop(t + chirps * 0.15 + 0.1);
  }

  function startWind() {
    if (wind) return;
    const ctx = bus.ctx;
    const src = ctx.createBufferSource(); src.buffer = bus.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt); lfoAmt.connect(bp.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 4);
    src.connect(bp); bp.connect(g);
    route(g, { dry: 1, verb: 0.5 });
    src.start(); lfo.start();
    wind = { src, lfo, g };
  }

  function stopWind() {
    if (!wind) return;
    const { src, lfo, g } = wind;
    const now = bus.ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + 2);
    src.stop(now + 2.1); lfo.stop(now + 2.1);
    wind = null;
  }

  // ---------- Scores ----------
  // Each chord: bass root, pad voicing, harp tones (low → high)
  const GROVE = {
    bpm: 66,
    level: 0.75,
    chords: [
      { root: 38, pad: [62, 66, 69, 73], harp: [50, 57, 62, 66, 69, 73, 76] },   // Dmaj7
      { root: 35, pad: [59, 62, 66, 69], harp: [47, 54, 59, 62, 66, 69, 74] },   // Bm7
      { root: 31, pad: [59, 62, 66, 73], harp: [43, 50, 59, 62, 66, 69, 73] },   // Gmaj7#11
      { root: 33, pad: [57, 61, 64, 71], harp: [45, 52, 57, 64, 69, 71, 76] },   // Aadd9
      { root: 30, pad: [62, 66, 69, 74], harp: [42, 50, 57, 62, 66, 69, 74] },   // D/F#
      { root: 28, pad: [55, 59, 62, 66], harp: [40, 47, 55, 59, 62, 66, 71] },   // Em9
      { root: 31, pad: [59, 62, 66, 71], harp: [43, 50, 59, 62, 66, 71, 74] },   // Gmaj7
      { root: 33, pad: [57, 62, 64, 69], harp: [45, 52, 57, 62, 64, 69, 76] }    // Asus4
    ],
    arps: [
      [0, 2, 3, 4, 5, 4, 3, 2],
      [0, 3, 4, 6, 5, 4, 2, 3],
      [1, 2, 4, 5, 6, 5, 4, 2]
    ],
    melodies: [
      [[74, 4], [76, 2], [78, 2], [81, 6], [78, 2], [79, 3], [78, 1], [76, 4], [76, 6], [0, 2],
       [74, 4], [76, 2], [78, 2], [83, 4], [81, 2], [79, 2], [78, 4], [76, 2], [73, 2], [76, 8]],
      [[0, 2], [69, 2], [74, 2], [76, 2], [78, 4], [74, 4], [71, 2], [74, 2], [79, 4], [78, 3], [76, 1], [73, 4],
       [74, 6], [0, 2], [71, 2], [74, 2], [78, 2], [76, 2], [74, 4], [71, 4], [76, 4], [73, 4]]
    ]
  };

  const TRIAL = {
    bpm: 96,
    level: 0.6,
    chords: [
      { root: 33, pad: [57, 60, 64, 69], harp: [57, 60, 64, 69, 72, 76] },   // Am
      { root: 29, pad: [57, 60, 65, 69], harp: [53, 57, 60, 65, 69, 72] },   // F
      { root: 36, pad: [55, 60, 64, 67], harp: [55, 60, 64, 67, 72, 76] },   // C
      { root: 31, pad: [55, 59, 62, 67], harp: [55, 59, 62, 67, 71, 74] },   // G
      { root: 33, pad: [57, 60, 64, 69], harp: [57, 60, 64, 69, 72, 76] },   // Am
      { root: 29, pad: [57, 60, 65, 69], harp: [53, 57, 60, 65, 69, 72] },   // F
      { root: 31, pad: [55, 59, 62, 67], harp: [55, 59, 62, 67, 71, 74] },   // G
      { root: 28, pad: [56, 59, 64, 68], harp: [52, 56, 59, 64, 68, 71] }    // E
    ],
    drums: [1, 0, 0, 0.6, 0.9, 0, 0.6, 0],
    melody: [[69, 3], [72, 1], [76, 4], [77, 4], [76, 2], [74, 2], [72, 4], [67, 4], [71, 4], [74, 4],
             [76, 3], [77, 1], [79, 4], [81, 4], [79, 2], [77, 2], [79, 3], [77, 1], [74, 4], [76, 8]]
  };

  // Expand [note, steps] phrases into a step → event map
  function phraseMap(phrase) {
    const map = {};
    let s = 0;
    phrase.forEach(([n, len]) => { if (n) map[s] = [n, len]; s += len; });
    return map;
  }
  const groveMelodies = GROVE.melodies.map(phraseMap);
  const trialMelody = phraseMap(TRIAL.melody);

  // ---------- Sequencer ----------
  function scheduleGrove(t, stepDur) {
    const bar = Math.floor(step / 8) % 8;
    const beat = step % 8;
    const section = Math.floor(step / 64) % 4;      // A: harp, B: flute I, C: harp + bells, D: flute II
    const chord = GROVE.chords[bar];
    const barDur = stepDur * 8;

    if (beat === 0) {
      pad(chord.pad, t, barDur, section === 0 && step < 64 ? 0.7 : 1);
      bass(chord.root, t, barDur);
      if (section === 2 && Math.random() < 0.6) bell(chord.pad[Math.floor(rand(1, 4))] + 12, t + stepDur * rand(1, 5), rand(0.6, 1));
    }

    // harp arpeggio (sparser while the flute sings)
    const arp = GROVE.arps[(Math.floor(step / 16)) % GROVE.arps.length];
    const flutePlaying = section === 1 || section === 3;
    if (!flutePlaying || beat % 2 === 0 || Math.random() < 0.35) {
      const idx = arp[beat];
      const swing = beat % 2 ? stepDur * 0.06 : 0;
      harp(chord.harp[idx], t + swing + rand(0, 0.012), (flutePlaying ? 0.6 : 0.9) * rand(0.75, 1));
    }
    if (section === 2 && beat === 7 && Math.random() < 0.5) {
      harp(chord.harp[6] + 12, t + stepDur * 0.5, 0.45);   // little upper grace note
    }

    if (flutePlaying) {
      const mel = groveMelodies[section === 1 ? 0 : 1];
      const ev = mel[step % 64];
      if (ev) flute(ev[0], t + rand(0, 0.02), ev[1] * stepDur * 0.96, rand(0.85, 1));
    }

    if (Math.random() < 0.04) bird(t + rand(0, stepDur));
  }

  function scheduleTrial(t, stepDur) {
    const bar = Math.floor(step / 8) % 8;
    const beat = step % 8;
    const section = Math.floor(step / 64) % 4;
    const chord = TRIAL.chords[bar];

    if (beat === 0) {
      pad(chord.pad, t, stepDur * 8, 0.8, 0.85);
      bass(chord.root, t, stepDur * 8, 1.1);
    }

    // drums — a rolling fill on the last bar of each phrase
    const hit = bar === 7 && beat >= 4 ? 0.7 + (beat - 4) * 0.1 : TRIAL.drums[beat];
    if (hit) drum(t, hit, beat === 0 ? 1 : 1.25);
    if (bar === 7 && beat >= 4) drum(t + stepDur / 2, 0.5, 1.4);

    // low string ostinato
    const r = chord.root + 12;
    strings([r, r + 12, r + 7, r + 12][beat % 4], t, beat % 4 === 0 ? 1 : 0.7);

    if (section >= 2) {
      const tones = chord.harp;
      harp(tones[[0, 2, 4, 5, 3, 4, 2, 1][beat]], t + rand(0, 0.01), 0.55, 1.6);
    }

    if (section === 1 || section === 3) {
      const ev = trialMelody[step % 64];
      if (ev) horn(ev[0], t, ev[1] * stepDur * 0.95, 0.95);
    }
  }

  function tick() {
    if (!bus || style === "none") return;
    const ctx = bus.ctx;
    const score = style === "trial" ? TRIAL : GROVE;
    const stepDur = 60 / score.bpm / 2;

    // after a throttled background tab, skip ahead instead of bunching notes
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;

    while (nextTime < ctx.currentTime + LOOKAHEAD) {
      if (style === "trial") scheduleTrial(nextTime, stepDur);
      else scheduleGrove(nextTime, stepDur);
      nextTime += stepDur;
      step++;
    }
  }

  function audible() {
    return style !== "none" && state.musicEnabled !== false && !state.muted;
  }

  function targetLevel() {
    const vol = state.volume !== undefined ? state.volume : 1;
    const score = style === "trial" ? TRIAL : GROVE;
    return audible() ? score.level * vol : 0;
  }

  // Apply volume / mute / enabled changes; start or stop the clock as needed
  function sync(fade = 1.5) {
    if (!audioCtx) return;
    if (!bus) bus = buildBus();
    const now = audioCtx.currentTime;
    const g = bus.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(targetLevel(), now + fade);

    if (audible()) {
      if (style === "grove") startWind(); else stopWind();
      if (!timer) {
        nextTime = audioCtx.currentTime + 0.1;
        timer = setInterval(tick, TICK_MS);
        tick();
      }
    } else {
      stopWind();
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }
  }

  function setStyle(next) {
    if (next === "tavern") next = "grove";
    if (next === "battle") next = "trial";
    if (next === style) { sync(); return; }
    if (!audioCtx) { style = next; return; }
    if (!bus) bus = buildBus();

    clearTimeout(switchTimeout);
    const wasPlaying = !!timer && style !== "none";
    const begin = () => {
      style = next;
      step = 0;
      nextTime = audioCtx.currentTime + 0.1;
      sync(next === "trial" ? 1.5 : 3.5);
    };

    if (wasPlaying) {
      // fade the current piece out, then bring the new one in
      const now = audioCtx.currentTime;
      const g = bus.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + 1.2);
      clearInterval(timer);
      timer = null;
      switchTimeout = setTimeout(begin, 1300);
    } else {
      begin();
    }
  }

  return { setStyle, sync, get style() { return style; } };
})();

// ===== Public API used by the rest of the app =====
function updateMusicStyle(style) {
  if (style !== "none") initAudio();
  Music.setStyle(style);
}

function startMusicLoop() {
  Music.sync();
}

function toggleMusic() {
  state.musicEnabled = !state.musicEnabled;
  playSound("click");
  saveState();

  if (state.musicEnabled) {
    initAudio();
    updateMusicStyle(activeWorkout && document.getElementById("session-overlay")?.classList.contains("open") ? "trial" : "grove");
  } else {
    Music.sync(0.8);
  }
  if (typeof updateProfile === "function") updateProfile();
}
