'use strict';
/* The Held Beat • original listening studies.
   Indices in the score are beats, not audio samples. Notes are independent
   of the YouTube media. Bibliographic keys refer to documentary/sources.tsv. */
function createScores() {
  const part = (id, name, tech, pan, level = 1) => ({ id, name, tech, pan, level });
  const library = {
    c01: {
      title: 'Four rounds',
      tag: 'C01 · Iranian instrument study',
      tempo: 119,
      refs: 'IR1–6',
      detail:
        'Layer the drums, then leave the high line exposed. Three reed models play the same part. Only the sorna starts in the mix.',
      slots: 8,
      span: 2,
      repeats: 4,
      parts: [
        part('dohol', 'Dohol', 'Stick and low skin', -0.04),
        part('tonbak', 'Tonbak', 'Open and rim strokes', -0.31),
        part('daf', 'Daf', 'Frame and metal rings', 0.27),
        part('sorna', 'Sorna', 'Double reed', 0.08),
        part('neyanban', 'Neyanban', 'Bag and paired pipes', -0.23, 0),
        part('dozaleh', 'Dozaleh', 'Parallel pipes', 0.27, 0),
        part('call', 'Vowel', 'Synthesized response', -0.08),
      ],
    },
    reng: {
      title: 'Elastic pair',
      tag: 'Iran · Reng timing study',
      tempo: 112,
      refs: 'IR1–2, literature 6–8',
      detail:
        'Two pulse groups share one span. Stretch the first group while the second gives up the same amount of time.',
      slots: 6,
      span: 2,
      parts: [
        part('tonbak', 'Tonbak', 'Open stroke and roll', -0.2),
        part('daf', 'Daf', 'Alternate accent', 0.25),
        part('sorna', 'Sorna', 'Ornamented response', 0.1),
      ],
    },
    maqsum: {
      title: 'Room for the rim',
      tag: 'Egypt · Maqsum study',
      tempo: 102,
      refs: 'EG1–2',
      detail:
        'Listen to the low and high strokes of the darbuka. The riqq colors the gaps before the plucked line returns.',
      slots: 8,
      span: 4,
      parts: [
        part('darbuka', 'Darbuka', 'Dum and tak', -0.14),
        part('riqq', 'Riqq', 'Jingles and head', 0.34),
        part('oud', 'Oud', 'Plucked phrase', -0.31),
      ],
    },
    filmi: {
      title: 'Answer in strings',
      tag: 'Hindi cinema · Instrumental study',
      tempo: 108,
      refs: 'HI1',
      detail:
        'A dholak and tabla trade accents beneath an original plucked melody. A string response takes over in the hold.',
      slots: 8,
      span: 4,
      parts: [
        part('dholak', 'Dholak', 'Two heads', -0.25),
        part('tabla', 'Tabla', 'Bass bend and ring', 0.23),
        part('sitar', 'Sitar', 'Bright pluck', 0.14),
        part('strings', 'Strings', 'Sustained reply', -0.17),
      ],
    },
    ewe: {
      title: 'Seven on twelve',
      tag: 'Ewe · Agbadza bell study',
      tempo: 106,
      refs: 'EW1',
      detail:
        'Follow seven bell attacks through twelve subdivisions. The supporting drum, claps and shaker are an original exercise.',
      slots: 12,
      span: 4,
      parts: [
        part('bell', 'Gankogui', 'Double bell', 0.22),
        part('hand', 'Drum', 'Supporting figure', -0.13),
        part('noise', 'Claps', 'Four pulses', -0.38),
        part('noise', 'Rattle', 'Moving accents', 0.38),
      ],
    },
    shona: {
      title: 'Between two notes',
      tag: 'Shona · Mbira interlock',
      tempo: 114,
      refs: 'SH1',
      detail:
        'Separate two original mbira parts. The second starts in the spaces of the first. A hosho rattle joins later.',
      slots: 12,
      span: 4,
      parts: [
        part('mbira', 'Mbira I', 'Leading line', -0.36),
        part('mbira', 'Mbira II', 'Intertwining line', 0.36),
        part('noise', 'Hosho', 'Gourd rattle', 0.1),
      ],
    },
    hands: {
      title: 'Hands in a circle',
      tag: 'Ju/’hoansi · Clapping study',
      tempo: 104,
      refs: 'JU1, literature 16–17',
      detail:
        'A new clapping exercise asks how a group can keep time while an individual pauses. No sacred song or field recording is reproduced.',
      slots: 8,
      span: 4,
      parts: [
        part('noise', 'Near hands', 'Close pair', -0.48),
        part('noise', 'Far hands', 'Answering pair', 0.48),
        part('noise', 'Group', 'Spread claps', 0.04),
      ],
    },
    electronic: {
      title: 'After the drop',
      tag: 'Electronica · Omission study',
      tempo: 119,
      refs: 'EL1, PA1',
      detail:
        'Compare a continuing synth, an empty interval and an uninterrupted beat. The build and return stay in place at a fixed gap length.',
      slots: 8,
      span: 4,
      parts: [
        part('kick', 'Kick', 'Pitch sweep', 0),
        part('noise', 'Hats', 'Offbeat', 0.28),
        part('noise', 'Clap', 'Backbeat', -0.21),
        part('sub', 'Sub bass', 'Pulsed bass', 0),
        part('synth', 'Lead', 'Filtered detune', 0.13),
      ],
    },
  };
  function defaults(key) {
    const p = library[key];
    return {
      key,
      bpm: p.tempo,
      cycles: 4,
      gap: 4,
      repeats: p.repeats || 1,
      hold: 'line',
      split: 50,
      transpose: 0,
      skin: 0,
      space: 56,
      human: 35,
      seed: 701,
      steps: Array(p.slots).fill(1),
      levels: p.parts.map((v) => v.level),
    };
  }
  function clean(input) {
    if (!input || !Object.hasOwn(library, input.key)) throw new Error('Unknown listening study');
    const a = defaults(input.key);
    const limits = {
      bpm: [76, 156],
      cycles: [2, 6],
      gap: [1, 12],
      repeats: [1, 4],
      split: [50, 63],
      transpose: [-7, 7],
      skin: [-5, 5],
      space: [0, 90],
      human: [0, 100],
      seed: [1, 65535],
    };
    for (const [k, [lo, hi]] of Object.entries(limits)) {
      if (Number.isFinite(input[k]))
        a[k] = Math.min(
          hi,
          Math.max(lo, k === 'split' ? Math.round(2 * input[k]) / 2 : Math.round(input[k])),
        );
    }
    if (['line', 'air', 'drive'].includes(input.hold)) a.hold = input.hold;
    for (const k of ['steps', 'levels'])
      if (Array.isArray(input[k]))
        a[k] = a[k].map((v, i) => {
          const x = input[k][i];
          return Number.isFinite(x) ? Math.min(k === 'steps' ? 1.5 : 1.2, Math.max(0, x)) : v;
        });
    return a;
  }
  function compose(input) {
    const cfg = clean(input),
      { key, bpm, cycles, gap, repeats, hold, split, steps } = cfg;
    const meta = library[key],
      beat = 60 / bpm,
      events = [],
      sections = [],
      stops = [];
    const row = (i) => meta.parts[i].id;
    const base = key === 'c01' ? 0.022 : 0.018;
    const factor = 2 ** (cfg.transpose / 12),
      skin = 2 ** (cfg.skin / 12);
    // A pair retains a fixed duration. Group origins are local to a section.
    const warp = (b) => {
      const pair = Math.floor(b / 2),
        pos = b - 2 * pair;
      return pair * 2 + (pos <= 1 ? (pos * split) / 50 : split / 50 + (pos - 1) * (2 - split / 50));
    };
    let origin = 0,
      finish = 0,
      modulate = false,
      section = -1;
    function sectionAt(name, start, len, change = true) {
      if (len <= 0) throw new Error('Section length');
      section = sections.length;
      origin = start;
      finish = start + len;
      modulate = change;
      sections.push({ name, start: base + start * beat, end: base + finish * beat });
    }
    function time(b) {
      return base + beat * (origin + (modulate ? warp(b) : b));
    }
    function hit(i, b, kind, gain, pitch = 1, len = 0, late = 0) {
      if (b < 0 || origin + b >= finish - 1e-6) return;
      const pos = Math.floor(((b + 1e-6) * meta.slots) / meta.span) % meta.slots;
      const strength = gain * (modulate ? steps[pos] : 1);
      if (strength === 0) return;
      const tuned = [
        'sorna',
        'neyanban',
        'dozaleh',
        'mbira',
        'sitar',
        'oud',
        'tabla',
        'strings',
        'synth',
        'sub',
      ].includes(row(i));
      const percussion = [
        'daf',
        'tonbak',
        'darbuka',
        'dholak',
        'dohol',
        'hand',
        'riqq',
        'kick',
      ].includes(row(i));
      const duration = len
        ? Math.max(0.035, time(Math.min(b + len, finish - origin)) - time(b))
        : 0.5;
      events.push({
        track: i,
        at: time(b) + late,
        kind,
        strength,
        pitch: pitch * (tuned ? factor : percussion ? skin : 1),
        duration,
        section,
        slot: pos,
        locked: Math.abs(b) < 0.000001 && late === 0,
      });
    }
    function group(i, b, kind, amp, count, spread = 0.011) {
      for (let v = 0; v < count; v++)
        hit(
          i,
          b,
          kind,
          (amp * (v === 0 ? 1 : 0.68)) / Math.sqrt(count),
          1 + (v === 0 ? 0 : (v % 2 ? 1 : -1) * 0.017 * v),
          0,
          spread * v,
        );
    }
    function note(i, b, hz, len, amp, kind = 'sing') {
      hit(i, b, kind, amp, hz, len);
    }
    function reeds(b, len, amp) {
      // Tempered approximation to the exposed bands with an original turn.
      const motif = [
        [0.21, 363, 0.58],
        [0.74, 399, 0.15],
        [0.85, 364, 0.44],
        [1.25, 398, 0.17],
        [1.37, 365, 0.29],
        [1.59, 336, 0.19],
        [1.74, 364, 0.35],
        [2.01, 391, 0.16],
        [2.11, 364, 0.22],
        [2.26, 400, 0.16],
        [2.36, 364, 0.46],
        [2.75, 397, 0.18],
        [2.89, 365, 0.3],
        [3.14, 335, 0.2],
        [3.29, 247, 0.3],
        [3.74, 394, 0.17],
      ];
      for (let o = 0; o < len; o += 4)
        for (const [d, h, l] of motif)
          if (d + o < len) {
            const ampTurn = d === 0.21 ? 1.13 : d > 3 ? 0.83 : d === 2.36 ? 1 : 0.87;
            for (const i of [3, 4, 5]) {
              note(
                i,
                b + o + d,
                h,
                Math.min(l, len - o - d),
                amp * ampTurn,
                d === 0.21 ? 'slide' : 'sing',
              );
              if (d === 0.21)
                note(i, b + o + 0.18, 363, Math.min(3.48, len - o - 0.18), amp * 0.31, 'hold');
            }
          }
    }
    function c01Groove(len, stage) {
      for (let k = 0; k < len; k++) {
        const strong = k % 2 === 0;
        const rolling = stage === 4,
          end = stage === 5;
        const low = [0.78, 0.63, 0.6, 0.58, 0.44, 0.44][stage] * (strong ? 1 : 0.87);
        hit(0, k, end ? 'short' : 'bloom', low * (rolling ? 1 - (0.3 * k) / len : 1));
        hit(1, k, 'low', stage === 0 ? 0.55 : 0.42);
        hit(1, k + 0.5, strong ? 'rim' : 'slap', strong ? 0.48 : 0.54);
        if ((k % 2 === 0) !== (stage === 0)) hit(1, k + 0.75, 'rim', 0.31);
        if (stage === 0 && k > 6) hit(1, k + 0.25, 'tip', 0.26);
        if (stage < 5 && stage !== 4)
          hit(
            6,
            k + 0.405,
            'ah',
            stage === 0 ? 0.205 : stage === 1 ? 0.5 : 0.285,
            strong ? 1 : 0.948,
          );
        if (stage === 2 && k < 4) {
          for (let r = 0; r < 4; r++) group(2, k + r * 0.25, 'low', 0.13 + 0.02 * r, 3, 0.008);
        }
        if (stage === 3 || rolling || end) {
          // Accents alternate between groups. A swept ring sound bridges
          // the buildup into the next downstroke.
          hit(1, k + 0.5, 'low', 0.39);
          if (strong) {
            group(2, k + 0.25, 'low', 0.36, 3, 0.007);
            hit(0, k + 0.75, 'rim', 0.32);
          } else group(2, k + 0.74, 'shake', 0.26, 3, 0.012);
        }
        if (stage >= 1) {
          group(2, k, strong ? 'low' : 'slap', strong ? 0.73 : 0.61, stage > 1 ? 4 : 2, 0.0065);
          hit(2, k + 0.5, 'tip', 0.15);
          if (k % 4 === 3 && stage < 4) {
            for (const i of [3, 4, 5]) {
              note(i, k + 0.44, 365, 0.23, 0.14, 'slide');
              note(i, k + 0.69, 399, 0.29, 0.14);
            }
          }
        }
        if (stage > 1) {
          hit(0, k + 0.5, 'rim', 0.41);
          group(2, k + 0.5, strong ? 'slap' : 'low', 0.42, 3, 0.008);
          if (stage === 3 || end) hit(1, k + 0.25, 'tip', 0.21);
          if (stage === 2 && k % 4 === 0) group(2, k + 0.03, 'shake', 0.32, 4, 0.021);
        }
        if (rolling) {
          const push = 1.1 - (0.2 * k) / len;
          for (let r = 0; r < 8; r++) {
            hit(1, k + r / 8, r % 2 ? 'tip' : 'rim', push * (r % 2 ? 0.15 : 0.23));
            group(2, k + r / 8, r % 3 ? 'tip' : 'low', r % 2 ? 0.18 : 0.21, 3, 0.008);
          }
          hit(2, k + 0.22, 'shake', 0.21);
          if (k % 4 === 3) for (const i of [3, 4, 5]) note(i, k + 0.6, 388, 0.31, 0.17, 'slide');
        }
        if (end) {
          group(2, k + 0.75, 'rim', 0.26, 2);
          if (strong) hit(1, k + 0.25, 'low', 0.33);
        }
      }
    }
    function sparse(i) {
      const v = i === 0 ? 1 : 0.91;
      hit(0, 0, 'low', 0.9 * v);
      group(2, 0, 'slap', 0.6 * v, 4, 0.009);
      hit(1, 0, 'low', 0.51 * v);
    }
    function c01() {
      sectionAt('Opening', 0, 9);
      c01Groove(9, 0);
      let b = 9;
      for (const [i, title] of ['Frame drums', 'Layers', 'Accents', 'Roll'].entries()) {
        sectionAt(title, b, cycles * 2);
        c01Groove(cycles * 2, i + 1);
        b += cycles * 2;
      }
      for (let i = 0; i < repeats; i++) {
        sectionAt('Hold ' + (i + 1), b, gap, false);
        if (hold === 'drive') c01Groove(gap, 3);
        else sparse(i);
        if (hold !== 'air') reeds(0, gap, 0.134);
        b += gap;
      }
      sectionAt('Return', b, 16);
      c01Groove(16, 5);
      reeds(0, 16, 0.195);
      b += 16;
      sectionAt('Ending', b, 3.265, false);
      sparse(0);
      reeds(0, 1.7, 0.15);
      for (let j = 0; j < 12; j++) {
        hit(1, 1.64 + j / 8, j % 2 ? 'tip' : 'rim', 0.2 + 0.016 * j);
        hit(2, 1.64 + j / 8, j % 3 ? 'rim' : 'low', 0.22);
      }
    }
    const hz = (semi = 0) => 293.665 * 2 ** (semi / 12);
    function cycle(b, c, stage) {
      const more = stage >= 1,
        rich = stage >= 2,
        roll = stage === 3,
        phrase = stage === 4;
      const lineOnly = stage === -1;
      if (key === 'reng') {
        for (let p = 0; p < 2; p++) {
          const at = b + p * 2;
          if (!lineOnly) {
            hit(0, at, p ? 'rim' : 'low', p ? 0.39 : 0.76);
            hit(0, at + 2 / 3, 'tip', 0.4);
            hit(0, at + 1, 'low', 0.64);
            hit(0, at + 4 / 3, 'rim', 0.55);
            if (more) group(1, at, 'low', 0.5, 3);
            if (rich) {
              hit(1, at + 1, 'slap', 0.37);
              hit(1, at + 5 / 3, 'shake', 0.24);
            }
            if (roll) for (let k = 0; k < 6; k++) hit(0, at + 1 + k / 6, 'tip', 0.21 + 0.015 * k);
          }
          if (more || lineOnly) {
            const pitches = p ? [5, 3, 2, 0] : [0, 2, 5, 7];
            for (let i = 0; i < 4; i++)
              note(
                2,
                at + [0, 2 / 3, 1, 4 / 3][i],
                hz(pitches[i]),
                [0.66, 0.34, 0.33, 0.63][i],
                0.23,
                i === 0 ? 'slide' : 'sing',
              );
          }
        }
      } else if (key === 'maqsum') {
        if (!lineOnly) {
          // D T . T D . T . with elaboration on other instruments.
          for (const i of [0, 1, 3, 4, 6])
            hit(
              0,
              b + i / 2,
              [0, 4].includes(i) ? 'low' : 'rim',
              i === 0 ? 0.84 : i === 4 ? 0.72 : 0.46,
            );
          if (more)
            for (const i of [1, 2, 3, 5, 6, 7])
              hit(1, b + i / 2, i % 2 ? 'shake' : 'tip', i % 2 ? 0.23 : 0.37);
          if (roll) for (let j = 0; j < 8; j++) hit(1, b + 3 + j / 8, 'rim', 0.19 + 0.02 * j);
        }
        if (rich || lineOnly) {
          const tune = c % 2 ? [7, 5, 3, 1, 0, -5, 0] : [0, 1, 4, 5, 7, 5, 4];
          for (let j = 0; j < tune.length; j++)
            note(2, b + [0, 0.75, 1, 1.5, 2, 3, 3.5][j], hz(tune[j] - 12), 1.14, 0.5);
        }
      } else if (key === 'filmi') {
        if (!lineOnly) {
          for (const i of [0, 1, 2, 3, 4, 5, 7])
            hit(
              0,
              b + i / 2,
              i === 0 || i === 5 ? 'low' : i === 2 ? 'slap' : 'rim',
              [0.76, 0.23, 0.52, 0.36, 0.6, 0.6, 0, 0.42][i],
            );
          if (more)
            for (let i = 0; i < 8; i++)
              hit(
                1,
                b + i / 2,
                i === 0 || i === 3 ? 'low' : i % 2 ? 'tip' : 'ring',
                i % 3 === 0 ? 0.51 : 0.32,
                294,
              );
          if (roll) for (let j = 0; j < 8; j++) hit(0, b + 2 + j / 4, j % 2 ? 'tip' : 'rim', 0.31);
        }
        if (rich || lineOnly) {
          const motif = c % 2 ? [14, 12, 11, 7, 9, 4, 2, 0] : [4, 7, 9, 7, 4, 7, 12, 11];
          motif.forEach((v, i) =>
            note(
              2,
              b + [0, 0.65, 0.75, 1, 1.8, 2, 2.5, 3.25][i],
              hz(v),
              i === 1 ? 0.19 : 0.8,
              i === 1 ? 0.2 : i % 2 ? 0.33 : 0.43,
            ),
          );
          if (phrase || roll || lineOnly)
            for (const d of [0, 7, 12]) note(3, b, hz(d + (c % 2 ? -5 : 0) - 12), 3.97, 0.114);
        }
      } else if (key === 'ewe') {
        for (const i of [0, 2, 4, 5, 7, 9, 11])
          hit(0, b + i / 3, i === 0 ? 'low' : 'high', i === 0 ? 0.52 : 0.37);
        if (!lineOnly) {
          if (more)
            for (const i of [0, 3, 5, 6, 8, 10, 11])
              hit(1, b + i / 3, [0, 5, 8].includes(i) ? 'low' : 'slap', i % 2 ? 0.39 : 0.62);
          if (rich) for (let i = 0; i < 4; i++) group(2, b + i, 'clap', 0.37, 3, 0.013);
          if (more) for (let j = 0; j < 12; j++) hit(3, b + j / 3, 'seed', j % 3 === 2 ? 0.26 : 0.16);
          if (roll) for (let j = 0; j < 6; j++) hit(1, b + 3 + j / 6, 'tip', 0.31);
        }
      } else if (key === 'shona') {
        const shift = [0, 5, -2, 0][c % 4];
        const a = [-12, 7, 0, 4, -5, 9, 0, 7],
          d = [12, 4, 7, 14, 12, 9, 7, 4];
        const clock = [0, 2, 3, 5, 6, 8, 9, 11];
        for (let j = 0; j < 8; j++) {
          const noteA = hz(a[j] + shift - 3);
          note(0, b + clock[j] / 3, noteA, 1.7, j % 2 ? 0.38 : 0.53);
          if (more && !lineOnly)
            note(1, b + ((clock[j] + 1) % 12) / 3, hz(d[j] + shift - 3), 1.57, j % 3 ? 0.33 : 0.42);
        }
        if (rich && !lineOnly)
          for (let j = 0; j < 4; j++) {
            hit(2, b + j, 'seed', 0.29);
            hit(2, b + j + 2 / 3, 'seed', 0.21);
          }
      } else if (key === 'hands') {
        for (let k = 0; k < 4; k++) {
          if (!lineOnly) group(0, b + k, 'clap', 0.54, 3, 0.013);
          if (more || lineOnly) group(1, b + k + 0.5, 'soft', 0.39, 3, 0.016);
          if (rich) group(2, b + k + (k % 2 ? 0.25 : 0.75), 'clap', 0.32, 5, 0.011);
          if (roll) group(2, b + k + 0.125, 'soft', 0.23, 2, 0.014);
        }
      } else if (key === 'electronic') {
        const chord = [0, 3, -2, 5][c % 4];
        for (let k = 0; k < 4; k++) {
          if (!lineOnly) {
            hit(0, b + k, 'low', 0.73);
            if (more) hit(1, b + k + 0.5, k === 3 ? 'open' : 'hat', 0.24);
            if (more && k % 2 === 1) hit(2, b + k, 'clap', 0.38);
            if (roll)
              for (let j = 0; j < (k < 2 ? 2 : 4); j++)
                hit(2, b + k + j / (k < 2 ? 2 : 4), 'soft', 0.11 + 0.035 * k);
            if (rich) note(3, b + k + 0.32, hz(chord - 30), 0.59, 0.48);
          }
          if (rich || lineOnly)
            for (let j = 0; j < 2; j++) {
              const pitch = [0, 7, 12, 3, 7, 14, 10, 7][k * 2 + j];
              note(4, b + k + j / 2, hz(pitch + chord - 5), 0.44, j ? 0.16 : 0.24);
            }
        }
      }
    }
    function study() {
      let b = 0,
        c = 0;
      for (const [s, name] of ['Call', 'Reply', 'Together', 'Build'].entries()) {
        const count = s === 3 ? cycles : 2;
        sectionAt(name, b, 4 * count);
        for (let j = 0; j < count; j++) cycle(j * 4, c++, s);
        b += count * 4;
      }
      for (let j = 0; j < repeats; j++) {
        sectionAt('Hold ' + (j + 1), b, gap, false);
        if (hold !== 'air')
          for (let i = 0; i < gap; i += 4) cycle(i, c + Math.floor(i / 4), hold === 'drive' ? 2 : -1);
        b += gap;
      }
      sectionAt('Return', b, 16);
      for (let j = 0; j < 4; j++) cycle(4 * j, c++, 4);
    }
    if (key === 'c01') c01();
    else study();
    const holds = sections.filter((s) => s.name.startsWith('Hold'));
    const last = sections.at(-1);
    // In the air condition, mute tails too. C01 retains the boundary hit
    // for the first 0.32 s, so the remaining interval is genuinely empty.
    if (hold === 'air')
      for (const h of holds) stops.push([h.start + (key === 'c01' ? 0.32 : 0), h.end]);
    events.sort((a, b) => a.at - b.at);
    return { cfg, events, sections, stops, beat, duration: last.end + (key === 'c01' ? 0 : 0.7) };
  }
  return { library, defaults, clean, compose };
}
if (typeof module !== 'undefined') module.exports = createScores;
