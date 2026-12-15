'use strict';
// The same renderer runs in a local browser worker and in Node.
function makeRenderer(bank, scores) {
  const rate = 48000;
  // A short diffuse tail per player. Each track has different echo lengths.
  // Broad, low-Q body resonances. A second-order peaking filter retains
  // the phase history of each attack while redistributing spectral weight.
  function shape(y, hz, q, db) {
    const a = Math.pow(10, db / 40),
      u = (2 * Math.PI * hz) / rate,
      t = Math.sin(u) / (2 * q);
    const r = 1 / (1 + t / a),
      b0 = (1 + t * a) * r,
      b1 = -2 * Math.cos(u) * r,
      b2 = (1 - t * a) * r,
      a2 = (1 - t / a) * r;
    let s = 0,
      z = 0;
    for (let i = 0; i < y.length; i++) {
      const x = y[i],
        out = b0 * x + s;
      s = b1 * (x - out) + z;
      z = b2 * x - a2 * out;
      y[i] = out;
    }
  }
  function room(y, track, amount) {
    if (!amount) return;
    const wet = amount * 0.01,
      shift = [0, 61, 23, 103, 31, 89, 71][track];
    const delays = [1277, 1657, 1931, 2333].map((n, i) => new Float32Array(n + shift + 13 * i));
    const [a, b, c, d] = delays;
    let a0 = 0,
      b0 = 0,
      c0 = 0,
      d0 = 0,
      fa = 0,
      fb = 0,
      fc = 0,
      fd = 0;
    const gain = 0.54 + 0.32 * wet;
    for (let i = 0; i < y.length; i++) {
      const u = y[i],
        x = a[a0],
        v = b[b0],
        r = c[c0],
        s = d[d0];
      const diff = (x + v + r + s) * 0.5;
      fa += 0.72 * (diff - x - fa);
      fb += 0.67 * (diff - v - fb);
      fc += 0.64 * (diff - r - fc);
      fd += 0.62 * (diff - s - fd);
      a[a0] = u + gain * fa;
      b[b0] = u + gain * fb;
      c[c0] = u + gain * fc;
      d[d0] = u + gain * fd;
      y[i] = u + wet * (0.47 * x + 0.38 * v + 0.29 * r - 0.29 * s);
      if (++a0 === a.length) a0 = 0;
      if (++b0 === b.length) b0 = 0;
      if (++c0 === c.length) c0 = 0;
      if (++d0 === d.length) d0 = 0;
    }
  }
  function render(input) {
    const score = scores.compose(input),
      { cfg } = score,
      parts = scores.library[cfg.key].parts;
    const frames = Math.ceil(score.duration * rate);
    const stems = parts.map(() => new Float32Array(frames));
    const spread = cfg.human / 100;
    for (const e of score.events) {
      // Seed tied to the event, so deleting a note does not randomize
      // everything after it. The return keeps its playing across gap lengths.
      const offset = e.at - score.sections[e.section].start;
      const rng = bank.random(
        (Math.round(offset * rate) + 7919 * e.track + 81913 * e.section + cfg.seed * 3571) >>> 0,
      );
      const late = e.locked ? 0 : (rng() - 0.5) * 0.021 * spread;
      const vol = (1 + (rng() - 0.5) * 0.3 * spread) * e.strength;
      const variation = spread === 0 ? 0 : Math.floor(rng() * 4);
      const y = bank.voice(parts[e.track].id, e.kind, e.pitch, e.duration, variation);
      e.actual = Math.max(0, e.at + late);
      e.gain = vol;
      e.variant = variation;
      bank.add(stems[e.track], y, e.actual, vol);
    }
    for (const [idx, y] of stems.entries()) {
      const instrument = parts[idx].id;
      if (cfg.key === 'c01') {
        if (['dohol', 'tonbak', 'daf', 'call'].includes(instrument)) {
          shape(y, 1520, 0.92, 5.4);
          shape(y, 4620, 1.15, 2.3);
        } else {
          shape(y, 6400, 1.3, 4);
          shape(y, 840, 1.4, -2.2);
        }
      }
      if (instrument === 'noise' && cfg.key === 'hands') shape(y, 785, 1, 3.3);
      room(y, idx, cfg.space);
      for (const [start, end] of score.stops) {
        const a = Math.round(start * rate),
          b = Math.round(end * rate);
        const len = Math.round(0.012 * rate);
        for (let j = 0; j < len; j++) y[a - 1 - j] *= j / len;
        y.fill(0, a, b);
      }
      // A short master fade allows the arrangement to end at the source cut.
      const end = Math.round(0.068 * rate);
      for (let j = 0; j < end; j++) y[y.length - j - 1] *= j / end;
    }
    return { score, stems, rate };
  }
  function mix(result, levels = result.score.cfg.levels) {
    const { score, stems } = result,
      parts = scores.library[score.cfg.key].parts;
    const len = stems[0].length;
    const left = new Float32Array(len),
      right = new Float32Array(len);
    const trim = {
      c01: 0.97,
      reng: 1.15,
      filmi: 1.01,
      maqsum: 1.02,
      ewe: 1.48,
      shona: 0.71,
      hands: 2.59,
      electronic: 0.77,
    }[score.cfg.key];
    for (let j = 0; j < stems.length; j++) {
      if (!levels[j]) continue;
      const y = stems[j],
        a = (parts[j].pan + 1) * Math.PI * 0.25;
      const l = trim * levels[j] * Math.cos(a),
        r = trim * levels[j] * Math.sin(a);
      for (let i = 0; i < len; i++) {
        left[i] += y[i] * l;
        right[i] += y[i] * r;
      }
    }
    // Linked, memoryless soft knee. No normalization that might change
    // pre-gap loudness depending on the length of the following silence.
    let max = 0,
      limited = 0,
      sum = 0;
    for (let i = 0; i < len; i++) {
      const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (v > 0.72) {
        const scale = (0.72 + 0.16 * Math.tanh((v - 0.72) / 0.16)) / v;
        left[i] *= scale;
        right[i] *= scale;
        limited++;
      }
      max = Math.max(max, Math.abs(left[i]), Math.abs(right[i]));
      sum += left[i] * left[i] + right[i] * right[i];
    }
    return {
      channels: [left, right],
      rate,
      peak: max,
      rms: Math.sqrt(sum / (len * 2)),
      limited: limited / len,
    };
  }
  return { rate, render, mix };
}
if (typeof module !== 'undefined') module.exports = makeRenderer;
