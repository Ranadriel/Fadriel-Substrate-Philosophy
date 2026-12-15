'use strict';
// PCM utilities shared between the browser and command-line renderers.
function makeAudioTools() {
  function wav(channels, rate = 48000, start = 0, end = channels[0].length) {
    const c = channels.length,
      bytes = (end - start) * c * 2;
    if (!c || c > 2 || channels.some((x) => x.length < end) || end <= start || start < 0)
      throw new Error('Invalid channel count or export range');
    const buffer = new ArrayBuffer(44 + bytes),
      view = new DataView(buffer);
    function four(pos, s) {
      for (let i = 0; i < 4; i++) view.setUint8(pos + i, s.charCodeAt(i));
    }
    const u16 = (p, v) => view.setUint16(p, v, true),
      u32 = (p, v) => view.setUint32(p, v, true);
    four(0, 'RIFF');
    u32(4, bytes + 36);
    four(8, 'WAVE');
    four(12, 'fmt ');
    u32(16, 16);
    u16(20, 1);
    u16(22, c);
    u32(24, rate);
    u32(28, rate * c * 2);
    u16(32, c * 2);
    u16(34, 16);
    four(36, 'data');
    u32(40, bytes);
    let offset = 44;
    for (let i = start; i < end; i++)
      for (let j = 0; j < c; j++) {
        const v = channels[j][i];
        if (!Number.isFinite(v)) throw new Error('Nonfinite sample');
        view.setInt16(offset, Math.round(32767 * Math.max(-1, Math.min(1, v))), true);
        offset += 2;
      }
    return buffer;
  }
  function summary(y) {
    let peak = 0,
      sum = 0;
    for (let i = 0; i < y.length; i++) {
      peak = Math.max(peak, Math.abs(y[i]));
      sum += y[i] * y[i];
    }
    return { peak, rms: Math.sqrt(sum / y.length) };
  }
  // Smooth crossover approximations for listening. The next band is the
  // difference between adjacent lowpasses, so unity summation restores
  // the input. Apply forward and backward to avoid a causal time shift.
  function lowpass(samples, hz, rate = 48000) {
    const a = Math.tan((Math.PI * hz) / rate),
      b = 1 / (1 + Math.SQRT2 * a + a * a);
    const b0 = a * a * b,
      a1 = 2 * (a * a - 1) * b,
      a2 = (1 - Math.SQRT2 * a + a * a) * b;
    const y = samples.slice();
    for (const forward of [true, false]) {
      let z1 = 0,
        z2 = 0;
      for (let i = 0; i < y.length; i++) {
        const j = forward ? i : y.length - i - 1,
          x = y[j],
          v = x * b0 + z1;
        z1 = 2 * b0 * x - a1 * v + z2;
        z2 = b0 * x - a2 * v;
        y[j] = v;
      }
    }
    return y;
  }
  function splitBands(samples, rate = 48000) {
    const bands = [130, 480, 2400].map((f) => lowpass(samples, f, rate));
    bands.push(samples.slice());
    for (let i = bands.length - 1; i > 0; i--)
      for (let j = 0; j < samples.length; j++) bands[i][j] -= bands[i - 1][j];
    return bands;
  }
  return { wav, summary, lowpass, splitBands };
}
if (typeof module !== 'undefined') module.exports = makeAudioTools;
