'use strict';
/* Human Soul Magic Esoterica • original instrumental models, 48 kHz.
   No samples. The coefficients are design choices, not measurements of
   specific instruments. Each returned sound starts at time zero. */
function makeVoices(rate = 48000) {
  const pi2 = 2 * Math.PI,
    sin = Math.sin,
    exp = Math.exp;
  const cache = new Map(),
    tables = new Map();
  function random(seed) {
    let s = seed >>> 0 || 23;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }
  const buffer = (seconds) => new Float32Array(Math.ceil(seconds * rate));
  const n = (t) => Math.round(t * rate);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // Modes are [frequency, starting weight, decay constant in seconds,
  // fractional pitch bend, bend time, rise time, phase].
  function mode(out, freq, weight, decay, bend = 0, tau = 0.018, rise = 0.00065, phase = 0) {
    if (freq * (1 + Math.abs(bend)) > rate * 0.455) return;
    const len = Math.min(out.length, n(7 * decay));
    const attack = exp(-1 / (rate * rise)),
      fall = exp(-1 / (rate * decay));
    const sweep = exp(-1 / (rate * tau)),
      step = (pi2 * freq) / rate;
    let a = 1,
      b = weight,
      delta = step * bend;
    for (let i = 0; i < len; i++) {
      out[i] += (1 - a) * b * sin(phase);
      phase += step + delta;
      delta *= sweep;
      a *= attack;
      b *= fall;
    }
  }
  function bank(y, a, scale = 1, gain = 1) {
    for (const [f, w, ...spec] of a) mode(y, scale * f, w * gain, ...spec);
  }
  // Bandpass-filtered bursts with independent onset and fall constants.
  function spray(y, rng, t, f, q, amp, decay, rise = 0.00045) {
    const w = (pi2 * Math.min(f, rate * 0.445)) / rate,
      alpha = sin(w) / (2 * q);
    const k = alpha / (1 + alpha),
      a = (2 * Math.cos(w)) / (1 + alpha),
      b = (alpha - 1) / (1 + alpha);
    let y1 = 0,
      y2 = 0,
      x1 = 0,
      x2 = 0,
      level = amp,
      p = 1;
    const step = exp(-1 / (decay * rate)),
      inc = exp(-1 / (rise * rate));
    const start = n(t),
      end = Math.min(y.length, start + n(decay * 6));
    for (let i = start; i < end; i++) {
      const x = rng() * 2 - 1,
        v = (x - x2) * k + a * y1 + b * y2;
      y[i] += v * level * (1 - p);
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = v;
      level *= step;
      p *= inc;
    }
  }
  function add(dst, src, start, g = 1) {
    const b = n(start);
    for (let i = Math.max(0, -b), l = Math.min(src.length, dst.length - b); i < l; i++)
      dst[b + i] += g * src[i];
  }
  function chain(y, rng, amt, delay = 0.009, long = false) {
    // Discrete clusters of small ring contacts, with a brighter second wave.
    const length = long ? 0.23 : 0.112;
    for (let j = 0; j < (long ? 46 : 27); j++) {
      const t = delay + length * rng() ** 1.7;
      const a = amt * (0.25 + rng()) * exp(-6 * (t - delay));
      spray(y, rng, t, 4100 + rng() * 5900, 1.2 + rng() * 4, a, 0.009 + rng() * 0.026);
    }
    for (const f of [2611, 4113, 5530, 7136, 9237, 11842])
      mode(y, f * (0.97 + rng() * 0.06), 0.017 * amt, 0.036 + rng() * 0.057, 0, 0.01, 0.004);
  }
  const skins = {
    // low / high body modes and woody rim. Separate tuning for each skin.
    tonbak: [[94, 202, 342, 486, 721], [205, 392, 534, 1023, 1493], 0.084],
    daf: [[111, 177, 241, 338, 490], [177, 292, 470, 730, 1226], 0.113],
    darbuka: [[117, 212, 370, 567, 884], [333, 606, 811, 1672, 2877], 0.11],
    dholak: [[84, 154, 221, 342, 700], [191, 372, 566, 861, 1193], 0.108],
    hand: [[104, 166, 215, 346, 534], [161, 337, 492, 785, 1207], 0.089],
    riqq: [[178, 293, 478, 813, 989], [235, 418, 789, 1218, 2277], 0.065],
  };
  function skin(id, kind, tune, rng) {
    const [low, high, decay] = skins[id],
      y = buffer(0.72);
    const bass = kind === 'low',
      slap = kind === 'slap',
      closed = kind === 'tip';
    const ringy = id === 'daf' || id === 'riqq';
    if (kind === 'shake') {
      chain(y, rng, 1.3, 0, true);
      return y;
    }
    const f = bass ? low : high;
    const amps = bass ? [0.77, 0.43, 0.26, 0.16, 0.078] : [0.28, 0.51, 0.53, 0.26, 0.16];
    const pitch = tune * (0.983 + rng() * 0.034);
    const scale = closed ? 0.44 : slap ? 0.55 : 1;
    for (let j = 0; j < f.length; j++) {
      let tau = decay * scale * [1, 0.78, 0.63, 0.37, 0.25][j];
      const w = amps[j] * (0.9 + 0.2 * rng());
      mode(y, f[j] * pitch, w, tau, bass ? 0.14 / (j + 1) : 0.047, 0.008, 0.0007, j * 0.71);
    }
    spray(y, rng, 0, bass ? 707 : 1750, 1.3, bass ? 1.4 : 2.15, 0.013);
    spray(y, rng, 0.0004, slap ? 5330 : 3710, 0.86, slap ? 2.1 : bass ? 0.54 : 1.23, 0.009);
    spray(y, rng, 0.003, bass ? 343 : 970, 1.6, 0.8, decay * 0.69);
    if (ringy) chain(y, rng, (id === 'riqq' ? 1.15 : 0.405) * (closed ? 0.5 : 1));
    if (id === 'tonbak' && !bass) mode(y, 534 * pitch, 0.41, 0.068, 0.014);
    if (id === 'daf') {
      spray(y, rng, 0.006, 1450, 1.95, 1.63, 0.043, 0.009);
      spray(y, rng, 0.009, 448, 2.6, 1.3, 0.08, 0.015);
      spray(y, rng, 0, 270, 3, 1.2, 0.065, 0.008);
    }
    if (slap) {
      spray(y, rng, 0.003, 1870, 1, 1.25, 0.025);
      spray(y, rng, 0.007, 2850, 0.7, 1.5, 0.017);
    }
    return y;
  }
  function dohol(kind, tune, rng) {
    const y = buffer(1.2);
    if (kind === 'rim' || kind === 'tip') {
      bank(
        y,
        [
          [182, 0.62, 0.069, 0.15],
          [298, 0.48, 0.055],
          [613, 0.46, 0.041],
          [1180, 0.25, 0.024],
          [2860, 0.13, 0.017],
        ],
        tune,
      );
      spray(y, rng, 0, 2750, 1.1, 1.65, 0.018);
      return y;
    }
    // Large head and offset lower after-ring. The lower mode is allowed
    // to bloom behind the stick, rather than peaking with the attack.
    const tail = kind === 'short' ? 0.55 : 1;
    // The recurring C01 low end lags the rim transients. This stagger
    // represents a second sound in the mix, not acoustic propagation.
    if (kind === 'bloom') {
      const bass = buffer(0.77);
      mode(bass, 57.9 * tune, 2.15, 0.127, 0.05, 0.018, 0.053);
      add(y, bass, 0.088);
    }
    bank(
      y,
      [
        [57.9, kind === 'bloom' ? 0 : 2.4, 0.127 * tail, 0.059, 0.022, 0.071],
        [92, 0.79, 0.09 * tail, 0.2, 0.016, 0.003],
        [132, 0.5, 0.054, 0.13],
        [201, 0.38, 0.061, 0.055],
        [296, 0.28, 0.04],
        [489, 0.15, 0.021],
      ],
      tune,
    );
    spray(y, rng, 0, 112, 2.6, 3.8, 0.062, 0.006);
    spray(y, rng, 0, 530, 1.3, 1.65, 0.044);
    spray(y, rng, 0, 2510, 0.72, 1.58, 0.016);
    return y;
  }
  function tabla(kind, hz, rng) {
    const y = buffer(0.88),
      bass = kind === 'low';
    if (bass)
      bank(
        y,
        [
          [82, 1.1, 0.145, 0.51, 0.053],
          [166, 0.44, 0.109, 0.36, 0.067],
          [253, 0.22, 0.108, 0.33, 0.07],
          [342, 0.18, 0.053],
        ],
        hz / 294,
      );
    else
      for (let k = 1; k <= 7; k++)
        mode(
          y,
          hz * k * (1 + 0.00056 * k * k),
          [0.8, 0.71, 0.48, 0.23, 0.28, 0.13, 0.09][k - 1],
          (kind === 'tip' ? 0.04 : 0.166) / Math.sqrt(k),
          0.01 / k,
          0.01,
        );
    spray(y, rng, 0, bass ? 620 : 1820, 1.04, 1.35, 0.015);
    spray(y, rng, 0, 3670, 0.65, 0.81, 0.008);
    return y;
  }
  function brush(kind, rng) {
    const y = buffer(0.42);
    if (kind === 'clap' || kind === 'soft') {
      const wide = kind === 'soft';
      for (const delay of [0, 0.002, 0.006, 0.011]) {
        const t = delay * (0.75 + rng() * 0.5);
        spray(y, rng, t, 790 + 350 * rng(), 1.7, 1.65, 0.012 + rng() * 0.015);
        spray(y, rng, t, wide ? 1820 : 2700, 1.1, 1.4, 0.018);
        spray(y, rng, t, 5800, 0.84, wide ? 0.31 : 0.71, 0.009);
      }
      spray(y, rng, 0.016, 1200, 0.7, 1.2, 0.048, 0.008);
      const cavity = (wide ? 505 : 795) + 110 * rng();
      mode(y, cavity, 0.51, 0.013, 0.08, 0.003);
      mode(y, cavity * 1.7, 0.33, 0.009, 0.06, 0.003);
      spray(y, rng, 0.003, wide ? 530 : 821, 2.2, 3.1, 0.022);
    } else if (kind === 'seed') {
      for (let j = 0; j < 48; j++) {
        const t = 0.117 * (0.3 * rng() + 0.7 * rng() ** 2);
        spray(y, rng, t, 2500 + 5400 * rng(), 1.25 + rng(), rng() * 0.87, 0.003 + 0.011 * rng());
      }
      spray(y, rng, 0.014, 880, 1.9, 0.64, 0.056, 0.019);
    } else {
      spray(y, rng, 0, 9150, 0.85, 2, kind === 'open' ? 0.075 : 0.023);
      spray(y, rng, 0, 5840, 1.5, 1.45, 0.017);
      for (let i = 0; i < 5; i++) mode(y, 6900 + 2300 * rng(), 0.042, 0.035);
    }
    return y;
  }
  function bell(kind, tune, rng) {
    const y = buffer(0.75),
      hz = (kind === 'low' ? 477 : 707) * tune;
    for (const [ratio, amp, time] of [
      [1, 0.79, 0.166],
      [1.482, 0.29, 0.091],
      [2.35, 0.49, 0.097],
      [3.17, 0.22, 0.066],
      [4.77, 0.19, 0.038],
      [7.51, 0.11, 0.035],
    ])
      mode(y, hz * ratio, amp, time, 0.012, 0.008);
    spray(y, rng, 0, 1410, 1.5, 1.4, 0.012);
    spray(y, rng, 0, 4905, 0.75, 1.57, 0.02);
    return y;
  }
  function pluck(id, hz, duration, rng) {
    const y = buffer(Math.min(2.6, duration + 0.18)),
      tine = id === 'mbira',
      wire = id === 'sitar';
    if (tine) {
      const beat = hz > 350 ? 3.9 : 2.4;
      bank(y, [
        [hz, 0.84, 0.28, 0.002],
        [hz + beat, 0.22, 0.216],
        [2 * hz, 0.14, 0.085],
        [2.91 * hz, 0.1, 0.099],
        [5.27 * hz, 0.25, 0.034],
        [6.45 * hz, 0.12, 0.063],
        [11.2 * hz, 0.044, 0.026],
      ]);
      for (let j = 0; j < 8; j++)
        spray(y, rng, 0.02 + 0.17 * rng(), 3000 + rng() * 4500, 3, 0.145, 0.009);
      spray(y, rng, 0, 980, 1.8, 0.64, 0.011);
    } else {
      const position = wire ? 0.095 : 0.165;
      for (let k = 1; k <= Math.min(30, Math.floor(18000 / hz)); k++) {
        const h = hz * k * Math.sqrt(1 + (wire ? 0.000029 : 0.000012) * k * k);
        const w = (sin(Math.PI * k * position) * 1.2) / k ** (wire ? 0.78 : 1.18);
        const tau = (wire ? 0.65 : 0.31) / (1 + 0.23 * k);
        mode(y, h, w, tau, wire ? 0.028 : 0.009, 0.045, 0.00085, 0.47 * k);
        if (k < 7) mode(y, h * 1.0028, w * 0.5, tau * 0.92, 0.008, 0.079, 0.002, 0.12 * k);
      }
      spray(y, rng, 0, 3100, 1.45, 1, 0.012);
      spray(y, rng, 0, 315, 1.4, 0.95, 0.025);
      if (wire) {
        // A buzzing bridge adds a short, pitch-following rasp.
        for (let i = 0; i < y.length; i++) y[i] += 0.12 * Math.tanh((y[i] - 0.13) * 12) * y[i];
        spray(y, rng, 0.013, 2600, 1.7, 0.21, 0.14);
      }
    }
    return y;
  }
  function wavetable(id, bright, maxH) {
    const k = id + ':' + bright + ':' + maxH;
    if (tables.has(k)) return tables.get(k);
    const y = new Float32Array(2049);
    const spectra = {
      sorna: [
        0.44, 0.93, 0.57, 0.35, 0.44, 0.66, 0.35, 0.89, 0.34, 0.32, 0.21, 0.3, 0.17, 0.13, 0.12, 0.24,
        0.35, 0.14, 0.23, 0.23, 0.1,
      ],
      neyanban: [
        0.73, 0.73, 0.61, 0.25, 0.34, 0.34, 0.19, 0.37, 0.28, 0.19, 0.1, 0.11, 0.09, 0.13, 0.07,
      ],
      dozaleh: [0.88, 0.37, 0.79, 0.19, 0.46, 0.28, 0.27, 0.16, 0.14, 0.12, 0.15, 0.07, 0.12, 0.09],
      strings: [0.72, 0.36, 0.28, 0.25, 0.16, 0.14, 0.16, 0.13, 0.1, 0.05, 0.06, 0.05, 0.03],
      synth: [0.8, 0.42, 0.28, 0.29, 0.2, 0.13, 0.12, 0.096, 0.084, 0.07, 0.06, 0.045],
    };
    const w = spectra[id];
    for (let i = 0; i < 2048; i++)
      for (let h = 1; h <= Math.min(maxH, w.length); h++)
        y[i] +=
          w[h - 1] * sin((pi2 * h * i) / 2048 + 0.7 * h * h) * (bright ? 1 : exp(-0.27 * (h - 1)));
    y[2048] = y[0];
    tables.set(k, y);
    return y;
  }
  function reed(id, kind, hz, dur, rng) {
    const strings = id === 'strings',
      synth = id === 'synth';
    const y = buffer(dur + 0.04),
      nmax = Math.floor((0.425 * rate) / (hz * 1.15));
    const open = wavetable(id, true, nmax),
      dark = wavetable(id, false, nmax);
    const pipes =
      id === 'sorna'
        ? [-0.003, 0.003]
        : id === 'neyanban'
          ? [-0.0023, 0.0028]
          : id === 'dozaleh'
            ? [-0.004, 0.0052]
            : strings
              ? [-0.006, -0.002, 0, 0.004, 0.007]
              : [0, 0.002];
    const speed = strings ? 4.47 : 5.05 + rng() * 0.98;
    const pitchScoop =
      kind === 'slide' ? -0.117 : kind === 'fall' ? 0.045 : strings ? -0.018 : -0.034;
    for (let j = 0; j < pipes.length; j++) {
      let p = rng() * 2048,
        wander = 0,
        hiss = 0;
      const base = (2048 * hz * (1 + pipes[j])) / rate;
      const start = rng() * 0.005,
        phase = rng() * pi2;
      const attack = Math.min(
        dur * 0.32,
        strings ? 0.117 : id === 'neyanban' ? 0.038 : synth ? 0.004 : 0.016,
      );
      const release = Math.min(dur * 0.43, strings ? 0.109 : id === 'dozaleh' ? 0.047 : 0.035);
      const vibrato = synth ? 0 : strings ? 0.005 : id === 'sorna' ? 0.012 : 0.006;
      const grace = (id === 'sorna' || id === 'dozaleh') && dur > 0.24;
      const offset = 0.31 + rng() * 0.15;
      for (let i = n(start); i < y.length; i++) {
        const t = i / rate - start;
        if (t > dur) break;
        wander = 0.997 * wander + 0.00011 * (rng() - 0.5);
        hiss = 0.61 * hiss + (rng() - 0.5);
        const lift = Math.min(1, t / attack, (dur - t) / release);
        const env = lift * lift * (3 - 2 * lift);
        const wobble = sin(pi2 * speed * t + phase);
        const turn = grace ? 0.056 * exp(-(((t - dur * offset) / 0.018) ** 2)) : 0;
        const f =
          1 + turn + pitchScoop * exp(-t / 0.022) + wander + vibrato * (1 - exp(-t / 0.038)) * wobble;
        const ix = p | 0,
          mix = p - ix;
        const a = dark[ix] + (dark[ix + 1] - dark[ix]) * mix;
        const b = open[ix] + (open[ix + 1] - open[ix]) * mix;
        const focus = synth
          ? 0.85 * exp(-9 * t)
          : strings
            ? 0.43
            : clamp(0.66 + 0.16 * wobble + 0.1 * sin(16 * t) + 0.18 * exp(-t / 0.1), 0.1, 1);
        const breath = synth ? 0 : (0.048 + 0.12 * exp(-t / 0.02)) * hiss;
        y[i] += env * ((a + (b - a) * focus) * (1 + 0.065 * wobble) + breath);
        p += base * f;
        if (p >= 2048) p -= 2048;
      }
    }
    if (id === 'sorna') {
      // A resonating upper partial drifts through the melodic turns.
      spray(y, rng, 0, 2970, 4.2, 0.28, dur * 0.62, 0.026);
    }
    return y;
  }
  // Nonverbal offbeat response. Excite a small set of broad vocal-tract
  // resonances with breath and mildly jittered pulses from several pitches.
  // This color is an arrangement choice, not evidence of people shouting.
  function call(tune, rng) {
    const y = buffer(0.305);
    for (let v = 0; v < 6; v++) {
      const start = n(0.046 * rng()),
        length = n(0.144 + 0.039 * rng()),
        f0 = tune * (137 + 92 * rng());
      let phase = rng(),
        dc = 0;
      const source = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const rateHz = f0 * (1 + 0.134 * sin(4.2 * t) - 0.11 * t + 0.028 * (rng() - 0.5));
        phase += rateHz / rate;
        if (phase >= 1) phase -= 1;
        const ex = phase < 0.45 ? sin(phase * 6.98) * 0.82 : 0;
        dc += 0.078 * (ex - dc);
        const hiss = (rng() - 0.5) * (0.08 + 0.6 * exp(-9 * t));
        source[i] = (ex - dc + hiss) * Math.min(t * 8, 1, (1 - t) * 3.5);
      }
      for (const [f, q, vol] of [
        [548, 4, 1.25],
        [1501, 7, 1.43],
        [2470, 8, 0.84],
        [3520, 8, 0.43],
      ]) {
        const w = (pi2 * f * (0.95 + 0.1 * rng())) / rate,
          alpha = sin(w) / (2 * q);
        const k = alpha / (1 + alpha),
          a = (2 * Math.cos(w)) / (1 + alpha),
          b = (alpha - 1) / (1 + alpha);
        let y1 = 0,
          y2 = 0;
        for (let i = 2; i < length; i++) {
          const p = (source[i] - source[i - 2]) * k + a * y1 + b * y2;
          y[start + i] += vol * p;
          y2 = y1;
          y1 = p;
        }
      }
    }
    return y;
  }
  function electronic(id, hz, dur, rng) {
    if (id === 'kick') {
      const y = buffer(0.68);
      mode(y, 54 * hz, 0.95, 0.149, 2.9, 0.022, 0.00068);
      mode(y, 106 * hz, 0.24, 0.086, 1.36, 0.02);
      spray(y, rng, 0, 2560, 1.5, 1.46, 0.006);
      return y;
    }
    const y = buffer(dur + 0.04);
    mode(y, hz, 1, dur * 0.9, 0.022, 0.025, 0.004);
    mode(y, hz * 2, 0.33, dur * 0.54, 0.019);
    mode(y, hz * 3, 0.18, dur * 0.32, 0.019);
    return y;
  }
  function voice(id, kind = 'low', pitch = 1, duration = 0.5, variation = 0) {
    const dur = Math.round(duration * 1000) * 0.001;
    const key = [id, kind, pitch.toFixed(3), dur, variation].join('|');
    if (cache.has(key)) return cache.get(key);
    const rng = random(
      [...key].reduce((s, c) => Math.imul(s ^ c.charCodeAt(0), 16777619), 2166136261),
    );
    let y;
    if (skins[id]) y = skin(id, kind, pitch, rng);
    else if (id === 'dohol') y = dohol(kind, pitch, rng);
    else if (id === 'tabla') y = tabla(kind, pitch, rng);
    else if (id === 'bell') y = bell(kind, pitch, rng);
    else if (id === 'call') y = call(pitch, rng);
    else if (id === 'noise') y = brush(kind, rng);
    else if (['mbira', 'oud', 'sitar'].includes(id)) y = pluck(id, pitch, dur, rng);
    else if (['kick', 'sub'].includes(id)) y = electronic(id, pitch, dur, rng);
    else y = reed(id, kind, pitch, dur, rng);
    // Trim the end gently, suppress DC from noise and normalize the hit.
    if (['tonbak', 'daf', 'dohol', 'dholak', 'hand', 'darbuka', 'call'].includes(id)) {
      let low = 0,
        high = 0,
        body = 0;
      for (let i = 0; i < y.length; i++) {
        low += 0.49 * (y[i] - low);
        high += 0.62 * (low - high);
        body += 0.056 * (y[i] - body);
        y[i] = 0.9 * high + 0.2 * body;
      }
    }
    const tail = Math.min(n(0.022), y.length >> 2);
    let peak = 0,
      dc = 0;
    for (let i = 0; i < y.length; i++) {
      dc += 0.0018 * (y[i] - dc);
      y[i] -= dc;
      if (i >= y.length - tail) y[i] *= (y.length - 1 - i) / tail;
      peak = Math.max(peak, Math.abs(y[i]));
    }
    const gain = 0.94 / Math.max(peak, 1e-5);
    for (let i = 0; i < y.length; i++) y[i] *= gain;
    cache.set(key, y);
    return y;
  }
  return { voice, add, random };
}
if (typeof module !== 'undefined') module.exports = makeVoices;
