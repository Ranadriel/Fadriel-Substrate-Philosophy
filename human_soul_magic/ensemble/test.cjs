'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const scores = require('./score.js')(),
  { compose, defaults, library } = scores;
const create = () => require('./render.js')(require('./voices.js')(), scores);
const { wav, summary } = require('./audio.js')();

test('Reference timings land within recorded feature resolution', () => {
  const s = compose(defaults('c01'));
  const refs = [0.022, 4.56, 8.605, 12.63, 16.665, 20.695, 22.71, 24.73, 26.745, 28.745, 36.82];
  s.sections.forEach((v, i) => assert(Math.abs(v.start - refs[i]) < 0.025, v.name));
  assert(Math.abs(s.duration - 38.47548) < 0.002);
});
test('Every composition renders a finite, audible stereo mix with headroom', () => {
  for (const key of Object.keys(library)) {
    const engine = create(),
      result = engine.render(defaults(key));
    const { score, stems } = result;
    const mix = engine.mix(result);
    assert.equal(mix.channels.length, 2);
    assert.equal(stems.length, library[key].parts.length);
    assert(mix.peak <= 0.881 && mix.rms > 0.025, key);
    assert(mix.limited < 0.002, key);
    for (const y of stems) assert(summary(y).rms > 0.0005, key);
    const bytes = Buffer.from(wav(mix.channels, result.rate));
    assert.equal(bytes.readUInt32LE(40), bytes.length - 44);
    assert.equal(bytes.readUInt32LE(24), 48000);
    assert.equal(bytes.readUInt16LE(22), 2);
    assert.equal(bytes.length, 44 + 4 * Math.ceil(score.duration * result.rate));
    assert.equal(
      score.events.length,
      score.events.filter((e) => e.actual >= 0 && e.actual < score.duration).length,
    );
  }
});
test('Matched holds agree before the suspension, have different contents and rejoin on the same beat', () => {
  for (const key of ['electronic', 'c01']) {
    const engine = create();
    const studies = ['line', 'air', 'drive'].map((hold) => {
      const a = engine.render({ ...defaults(key), hold, repeats: 1 });
      const mix = engine.mix(a).channels[0];
      const s = a.score.sections.find((h) => h.name === 'Hold 1');
      return { mix, start: Math.round(s.start * a.rate), end: Math.round(s.end * a.rate) };
    });
    const { start, end } = studies[0];
    for (const s of studies) {
      assert.equal(s.end, end);
      assert.deepEqual(s.mix.subarray(0, start - 2400), studies[0].mix.subarray(0, start - 2400));
    }
    const rms = studies.map((v) => summary(v.mix.subarray(start + 19200, end - 2400)).rms);
    assert(rms[0] > 0.001);
    assert.equal(rms[1], 0);
    assert(rms[2] > rms[0]);
    assert(studies.every((s) => summary(s.mix.subarray(end, end + 24000)).rms > 0.01));
  }
});
test('Changing gap duration or tempo preserves the count and changes only expected timing', () => {
  for (const key of Object.keys(library))
    for (const bpm of [76, 119, 156])
      for (const cycles of [2, 3, 4, 6])
        for (const gap of [1, 4, 12]) {
          const s = compose({ ...defaults(key), bpm, cycles, gap, repeats: 2 });
          const holds = s.sections.filter((m) => m.name.startsWith('Hold'));
          assert.equal(holds.length, 2);
          assert(Math.abs(holds[0].end - holds[0].start - (60 * gap) / bpm) < 1e-9);
          assert(s.events.every((e) => e.at >= 0 && e.at < s.duration && Number.isFinite(e.pitch)));
        }
});
test('The Ewe study bell sounds on seven specific subdivision positions', () => {
  const s = compose(defaults('ewe'));
  assert.deepEqual(
    s.events
      .filter((e) => !e.track && e.section === 0 && e.at < s.sections[0].start + 4 * s.beat)
      .map((e) => e.slot),
    [0, 2, 4, 5, 7, 9, 11],
  );
});
test('Reng pair stretching moves the inner accent, fixes the next pair', () => {
  for (const split of [50, 57, 62.5]) {
    const s = compose({ ...defaults('reng'), split });
    const times = s.events.filter((e) => !e.track).map((e) => (e.at - s.sections[0].start) / s.beat);
    assert(Math.abs(times[2] - (2 * split) / 100) < 1e-8);
    assert(Math.abs(times[4] - 2) < 1e-8);
  }
});
test('Config validation, isolation, mute and deterministic rebuild', () => {
  assert.throws(() => compose({ key: '__proto__' }));
  const cfg = scores.clean({ key: 'hands', gap: -4, bpm: 1e6, hold: '<script>', space: NaN });
  assert.equal(cfg.gap, 1);
  assert.equal(cfg.bpm, 156);
  assert.equal(cfg.hold, 'line');
  const e = create(),
    a = e.render(cfg);
  assert.equal(e.mix(a, [0, 0, 0]).peak, 0);
  const muted = compose({ ...cfg, steps: Array(8).fill(0) });
  assert(muted.events.every((v) => muted.sections[v.section].name.startsWith('Hold')));
  assert.deepEqual(a.stems[1], e.render(cfg).stems[1]);
  assert.notDeepEqual(
    a.stems[0].slice(0, 20000),
    e.render({ ...cfg, seed: 42 }).stems[0].slice(0, 20000),
  );
});
test('Four complementary audition bands reconstruct the input at unity', () => {
  const y = require('./voices.js')().voice('daf', 'low');
  const { splitBands } = require('./audio.js')();
  const bands = splitBands(y);
  assert(bands.every((a) => summary(a).rms > 0.001));
  let error = 0;
  for (let i = 0; i < y.length; i++)
    error = Math.max(error, Math.abs(bands.reduce((s, v) => s + v[i], 0) - y[i]));
  assert(error < 1e-6);
});
