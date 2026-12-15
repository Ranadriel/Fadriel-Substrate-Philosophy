'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const scores = require('./score.js')(),
  voices = require('./voices.js');
const engine = require('./render.js'),
  { wav } = require('./audio.js')();
function writeWav(path, channels) {
  fs.writeFileSync(path, Buffer.from(wav(channels)));
}
function bounce(cfg, target, stems = false) {
  const e = engine(voices(), scores);
  const result = e.render(cfg),
    { score } = result,
    main = e.mix(result);
  fs.mkdirSync(target, { recursive: true });
  const name = path.join(target, score.cfg.key);
  writeWav(name + '.wav', main.channels);
  fs.writeFileSync(name + '.json', JSON.stringify(score, null, 2));
  if (stems) {
    const dir = name + '-stems';
    fs.mkdirSync(dir, { recursive: true });
    for (const [i, p] of scores.library[score.cfg.key].parts.entries()) {
      const level = score.cfg.levels.map((v, k) => (i === k ? 1 : 0));
      writeWav(path.join(dir, i + 1 + '-' + p.name + '.wav'), e.mix(result, level).channels);
    }
  }
  const db = (v) => (20 * Math.log10(v)).toFixed(2);
  console.log(
    name,
    score.duration.toFixed(3) + 's',
    score.events.length,
    'events, peak',
    db(main.peak),
    'dBFS, RMS',
    db(main.rms),
    'dBFS, knee',
    (main.limited * 100).toFixed(3) + '%',
  );
}
if (require.main === module) {
  const [which = 'all', directory = path.resolve(__dirname, '../.local/ensemble'), ...args] =
    process.argv.slice(2);
  if (which === 'all')
    for (const key of Object.keys(scores.library))
      bounce(scores.defaults(key), directory, args.includes('--stems'));
  else if (Object.hasOwn(scores.library, which))
    bounce(scores.defaults(which), directory, args.includes('--stems'));
  else {
    const p = JSON.parse(fs.readFileSync(which, 'utf8'));
    bounce(p.cfg || p, directory, args.includes('--stems'));
  }
}
module.exports = bounce;
