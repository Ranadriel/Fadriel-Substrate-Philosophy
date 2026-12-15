'use strict';
(() => {
  const q = (sel) => document.querySelector(sel),
    all = (sel) => Array.from(document.querySelectorAll(sel));
  const audio = makeAudioTools(),
    scores = createScores(),
    synth = makeRenderer(makeVoices(), scores);
  const rate = synth.rate,
    sourceFiles = window.privateListening || {};
  const notes = ['#79dfc9', '#ffc57c', '#b2baf5', '#f99e94', '#7ec8e6', '#ddacef', '#d2d983'];
  const dataFiles = {},
    controls = {},
    bandOn = [true, true, true, true];
  const validKeys = Object.keys(scores.library);
  let config = scores.defaults('c01'),
    result,
    mix,
    offset = 0,
    onset = 0,
    mode = 'score';
  let ctx,
    speaker,
    active = null,
    lastCursor = '',
    rebuilding = false,
    startAfter = false;
  let worker = null,
    loop = false,
    timers = {},
    rmsBands = null,
    selectedSolo = -1,
    taps = [];
  const muted = new Set(),
    status = (s, warn = false) => {
      q('#status').textContent = s;
      q('#status').classList.toggle('error', warn);
    };
  const pressed = (node, v) => node.setAttribute('aria-pressed', String(v));
  function fmt(sec) {
    const ticks = Math.max(0, Math.round(sec * 100));
    return (
      Math.floor(ticks / 6000) +
      ':' +
      String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
      '.' +
      String(ticks % 100).padStart(2, '0')
    );
  }
  function meta() {
    return scores.library[config.key];
  }
  const duration = () => (mix ? mix.channels[0].length / rate : 0);
  const levels = () =>
    config.levels.map((v, i) =>
      selectedSolo >= 0 ? (selectedSolo === i ? v || 1 : 0) : muted.has(i) ? 0 : v,
    );
  const referenceScore = scores.compose(scores.defaults('c01'));
  const currentScore = () => (mode === 'score' ? result.score : referenceScore);
  const getHolds = () => currentScore().sections.filter((s) => s.name.startsWith('Hold'));
  const loopBounds = () => {
    const beat = currentScore().beat,
      holds = getHolds();
    return [
      Math.max(0, holds[0].start - 4 * beat),
      Math.min(duration(), holds.at(-1).end + 4 * beat),
    ];
  };
  function position() {
    if (!active) return offset;
    const t = offset + Math.max(0, ctx.currentTime - onset);
    if (loop) {
      const [a, b] = loopBounds();
      return t >= b ? a + ((t - a) % (b - a)) : t;
    }
    return Math.min(t, duration());
  }
  function syncPlay() {
    q('#playIcon').setAttribute('d', active ? 'M5 4H10V20H5ZM14 4H19V20H14Z' : 'M6 3 L21 12 L6 21Z');
    q('#play').setAttribute('aria-label', active ? 'Pause' : 'Play');
  }
  function setLoop(v) {
    loop = v;
    pressed(q('#loop'), loop);
    draw();
  }
  function stop(reset = false) {
    startAfter = false;
    offset = reset ? 0 : position();
    if (active) {
      const old = active,
        now = ctx.currentTime;
      old.src.onended = null;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + 0.012);
      old.src.stop(now + 0.014);
      active = null;
    }
    syncPlay();
    update();
  }
  function engine() {
    if (!ctx) {
      ctx = new AudioContext({ sampleRate: rate });
      speaker = ctx.createGain();
      speaker.gain.value = Number(q('#volume').value) / 100;
      speaker.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch((e) => status(e.message, true));
  }
  function start() {
    engine();
    if (rebuilding || !mix) {
      startAfter = true;
      return;
    }
    if (active) stop();
    if (offset >= duration() - 0.01) offset = 0;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    const b = ctx.createBuffer(2, mix.channels[0].length, rate);
    mix.channels.forEach((y, i) => b.copyToChannel(y, i));
    src.buffer = b;
    if (loop) {
      const [a, z] = loopBounds();
      src.loop = true;
      src.loopStart = a;
      src.loopEnd = z;
      if (offset < a || offset >= z) offset = a;
    }
    src.connect(gain);
    gain.connect(speaker);
    onset = ctx.currentTime;
    gain.gain.setValueAtTime(0, onset);
    gain.gain.linearRampToValueAtTime(1, onset + 0.008);
    active = { src, gain };
    src.onended = () => {
      if (active?.src === src) {
        active = null;
        offset = 0;
        syncPlay();
        update();
      }
    };
    src.start(onset, offset);
    syncPlay();
  }
  function toggle() {
    if (active) stop();
    else start();
  }
  function seek(t) {
    if (!mix || rebuilding) return;
    const resume = !!active;
    if (resume) stop();
    if (loop) {
      const [a, b] = loopBounds();
      if (t < a || t >= b) setLoop(false);
    }
    offset = Math.max(0, Math.min(t, duration()));
    update();
    if (resume) start();
  }
  function update() {
    if (!mix) return;
    const t = position(),
      str = fmt(t);
    if (lastCursor === str) return;
    lastCursor = str;
    q('#clock').textContent = str;
    q('#seek').value = t;
    q('#cursor').style.left = (100 * t) / duration() + '%';
    const section = currentScore().sections.find((s) => s.end > t) || currentScore().sections.at(-1);
    q('#current').textContent = section.name;
    q('#seek').setAttribute('aria-valuetext', section.name + ' at ' + str);
  }
  function animate() {
    if (active) update();
    requestAnimationFrame(animate);
  }
  function shape(canvas, h) {
    const w = Math.floor(canvas.getBoundingClientRect().width);
    if (!w) return null;
    const factor = Math.min(2, devicePixelRatio || 1);
    canvas.width = w * factor;
    canvas.height = h * factor;
    const c = canvas.getContext('2d');
    c.scale(factor, factor);
    return { w, c };
  }
  // Draw min/max pairs, never a single periodic sample per screen column.
  function trace(c, y, w, center, height, color, gain = 1) {
    c.fillStyle = color;
    const per = y.length / w;
    for (let j = 0; j < w; j++) {
      let min = 0,
        max = 0;
      for (let k = Math.floor(per * j), end = Math.floor(per * (j + 1)); k < end; k++) {
        const a = y[k];
        if (a > max) max = a;
        if (a < min) min = a;
      }
      const hi = Math.min(1, max * gain) * height,
        lo = Math.min(1, -min * gain) * height;
      c.fillRect(j, center - hi, 1, Math.max(0.45, hi + lo));
    }
  }
  function draw() {
    if (!mix) return;
    const canvas = q('#wave'),
      h = canvas.clientHeight,
      obj = shape(canvas, h);
    if (!obj) return;
    const { w, c } = obj,
      at = (t) => (w * t) / duration();
    c.font = '12px Ubuntu, sans-serif';
    c.textBaseline = 'middle';
    const holds = getHolds(),
      first = holds[0],
      last = holds.at(-1);
    const sections = currentScore().sections.filter((s) => !s.name.startsWith('Hold'));
    sections.push({ name: 'Hold', start: first.start, end: last.end });
    const x = at(first.start),
      span = at(last.end) - x;
    c.fillStyle = '#ffbf6822';
    c.fillRect(x, 0, span, h - 19);
    for (const t of holds) {
      c.fillStyle = '#ffc57c60';
      c.fillRect(at(t.start), 0, 1, h - 19);
    }
    c.fillStyle = '#6f819532';
    for (let t = currentScore().sections[0].start; t < duration(); t += currentScore().beat)
      c.fillRect(at(t), 25, 0.8, h - 49);
    for (const s of sections) {
      const xx = at(s.start),
        ww = at(s.end) - xx;
      c.fillStyle = '#cdddef40';
      c.fillRect(xx, 0, 1, h - 19);
      c.fillStyle = s.name === 'Hold' ? notes[1] : '#bdcbd7';
      if (ww > c.measureText(s.name).width + 9) c.fillText(s.name, xx + 5, 14);
      else if (s.name === 'Hold') {
        c.fillStyle = notes[1];
        c.fillRect(xx, 3, Math.max(ww, 3), 13);
      }
    }
    c.fillStyle = '#53627466';
    c.fillRect(0, h * 0.62, w, 1);
    trace(c, rmsBands.full, w, h * 0.37, h * 0.24, notes[0], 1.32);
    trace(c, rmsBands.low, w, h * 0.755, h * 0.116, notes[2], 1.68);
    const step = duration() / w > 0.09 ? 10 : 5;
    c.fillStyle = '#9baebb';
    for (let t = 0; t < duration(); t += step)
      if (at(t) < w - 24) c.fillText(t + 's', at(t) + 4, h - 9);
    if (loop) {
      const [s, e] = loopBounds();
      c.fillStyle = '#0a121f81';
      c.fillRect(0, 0, at(s), h - 20);
      c.fillRect(at(e), 0, w - at(e), h - 20);
      c.fillStyle = notes[1];
      c.fillRect(at(s), h - 22, at(e - s), 2);
    }
  }
  function trackWaves() {
    if (!result || rebuilding) return;
    all('.player canvas').forEach((canvas, i) => {
      const o = shape(canvas, 34);
      if (o) trace(o.c, result.stems[i], o.w, 17, 16, notes[i], 1.48);
    });
  }
  function preview(i) {
    if (!result || rebuilding) return;
    engine();
    const track = result.stems[i];
    const first = result.score.events.find((e) => e.track === i);
    if (!first) {
      status('This pattern contains no notes on that track.');
      return;
    }
    const p = Math.max(0, Math.floor((first.actual - 0.005) * rate)),
      len = Math.min(rate * 1.9, track.length - p);
    const b = ctx.createBuffer(1, len, rate),
      y = b.getChannelData(0);
    y.set(track.subarray(p, p + len));
    const max = audio.summary(y).peak;
    for (let k = 0; k < len; k++)
      y[k] *= (0.47 / Math.max(max, 0.1)) * Math.min(1, (len - 1 - k) / 2600);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(speaker);
    src.start();
  }
  function normalizeMode() {
    const enabled = config.key === 'c01' && !!sourceFiles.source;
    q('#compare').hidden = !enabled;
    if (!enabled) mode = 'score';
    all('[data-mode]').forEach((b) => pressed(b, b.dataset.mode === mode));
    q('.bands').hidden = mode === 'score';
    q('#export').disabled = rebuilding || mode !== 'score';
    all('[data-band]').forEach((b, i) => pressed(b, bandOn[i]));
    q('#details').textContent =
      mode === 'score'
        ? '48 kHz  /  stereo'
        : (mode === 'guided'
            ? 'Default score shaped by the local source'
            : 'Local source at matched loudness') + ' · Fixed 119 BPM';
  }
  function reference(name) {
    if (!dataFiles[name]) {
      const s = atob(sourceFiles[name]),
        bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      const pcm = new Int16Array(bytes.buffer, 44);
      const channels = [new Float32Array(pcm.length / 2), new Float32Array(pcm.length / 2)];
      for (let i = 0; i < pcm.length; i++) channels[i % 2][i >> 1] = pcm[i] / 32768;
      dataFiles[name] = { channels, bands: channels.map((y) => audio.splitBands(y)) };
    }
    const v = dataFiles[name];
    if (bandOn.every(Boolean)) return v;
    return {
      channels: v.bands.map((bands) => {
        const y = new Float32Array(bands[0].length);
        bands.forEach((band, i) => {
          if (bandOn[i]) for (let k = 0; k < y.length; k++) y[k] += band[k];
        });
        return y;
      }),
    };
  }
  function remix() {
    if (!result || rebuilding) return;
    const resume = !!active;
    if (resume) stop();
    normalizeMode();
    mix = mode === 'score' ? synth.mix(result, levels()) : reference(mode);
    const [l, r] = mix.channels,
      y = new Float32Array(l.length);
    for (let i = 0; i < y.length; i++) y[i] = (l[i] + r[i]) * 0.5;
    rmsBands = { full: y, low: audio.lowpass(y, 130) };
    offset = Math.max(0, Math.min(offset, duration()));
    q('#seek').max = duration();
    q('#total').textContent = '/ ' + fmt(duration());
    lastCursor = '';
    draw();
    update();
    syncPlayers();
    const msg =
      mode === 'score'
        ? 'Generated locally · ' + meta().title
        : mode === 'guided'
          ? 'Contour · fixed local comparison'
          : 'C01 · private reference';
    status(y.some((x) => Math.abs(x) > 0.0002) ? msg : 'Silent mix · Enable a player or band');
    if (resume) start();
  }
  function setMode(name) {
    if (rebuilding || !result) return;
    if (name !== 'score' && config.key !== 'c01') return;
    if (name !== 'score' && JSON.stringify(config) !== JSON.stringify(scores.defaults('c01'))) {
      // Source and contour are fixed in time. Show original section markers.
      if (mode === 'score') setLoop(false);
    }
    mode = name;
    remix();
  }
  function syncPlayers() {
    const f = levels();
    all('.player').forEach((p, i) => {
      pressed(p.querySelector('.solo'), selectedSolo === i);
      pressed(p.querySelector('.mute'), muted.has(i));
      p.querySelector('input').value = Math.round(config.levels[i] * 100);
      p.querySelector('output').textContent = Math.round(f[i] * 100) + '%';
      p.classList.toggle('off', !f[i]);
    });
  }
  function buildPlayers() {
    q('#players').replaceChildren();
    meta().parts.forEach((v, i) => {
      const el = document.createElement('div');
      el.className = 'player';
      el.style.setProperty('--voice', notes[i]);
      el.innerHTML =
        '<button class="audition" title="Hear a short sample"><i aria-hidden="true">▷</i><span><strong></strong><small></small></span></button><canvas aria-hidden="true"></canvas><button class="mute">M</button><button class="solo">S</button><input type="range" min="0" max="120"><output></output>';
      el.querySelector('strong').textContent = v.name;
      el.querySelector('small').textContent = v.tech;
      const [pad, mute, solo] = el.querySelectorAll('button'),
        input = el.querySelector('input');
      for (const [btn, label] of [
        [pad, 'Preview'],
        [mute, 'Mute'],
        [solo, 'Solo'],
        [input, 'Volume'],
      ]) {
        btn.setAttribute('aria-label', label + ' ' + v.name);
        btn.title = label + ' ' + v.name;
      }
      pad.onclick = () => preview(i);
      mute.onclick = () => {
        if (selectedSolo === i) selectedSolo = -1;
        if (muted.has(i)) muted.delete(i);
        else muted.add(i);
        setMode('score');
      };
      solo.onclick = () => {
        selectedSolo = selectedSolo === i ? -1 : i;
        setMode('score');
      };
      input.oninput = () => {
        config.levels[i] = input.valueAsNumber / 100;
        muted.delete(i);
        syncPlayers();
      };
      input.onchange = () => setMode('score');
      q('#players').append(el);
    });
    syncPlayers();
  }
  function grid() {
    const box = q('#grid');
    box.replaceChildren();
    box.style.setProperty('--cells', meta().slots);
    box.classList.toggle('twelve', meta().slots === 12);
    q('#meter').textContent = meta().slots + ' slots / ' + meta().span + ' beats';
    config.steps.forEach((v, i) => {
      const b = document.createElement('button');
      b.textContent = i + 1;
      if (i % (meta().slots / meta().span) === 0) b.classList.add('division');
      function paint() {
        const a = config.steps[i];
        b.style.setProperty('--height', Math.max(2, a * 21) + 'px');
        b.style.setProperty(
          '--bar',
          a === 0 ? '#667889' : a > 1 ? notes[1] : a < 1 ? notes[2] : notes[0],
        );
        b.title = 'Slot ' + (i + 1) + ' · ' + Math.round(a * 100) + '%';
        b.setAttribute('aria-label', b.title);
      }
      b.onclick = () => {
        const values = [1, 1.5, 0, 0.5];
        config.steps[i] = values[(1 + values.indexOf(config.steps[i])) % 4];
        paint();
        queue();
      };
      paint();
      box.append(b);
    });
  }
  function controlsFor(key, label, min, max, step, fmt, advanced = false) {
    const box = document.createElement('label');
    box.className = 'slide';
    box.innerHTML = '<span></span><output></output><input type="range">';
    box.querySelector('span').textContent = label;
    const input = box.querySelector('input'),
      out = box.querySelector('output');
    Object.assign(input, { min, max, step, id: key });
    input.setAttribute('aria-label', label);
    controls[key] = () => {
      input.value = config[key];
      out.textContent = fmt(config[key]);
      input.setAttribute('aria-valuetext', out.textContent);
    };
    input.oninput = () => {
      config[key] = input.valueAsNumber;
      syncControls();
    };
    input.onchange = () => queue();
    q(advanced ? '#extras' : '#sliders').append(box);
  }
  function syncControls() {
    Object.values(controls).forEach((f) => f());
    const secs = ((config.gap * 60) / config.bpm).toFixed(2);
    q('#measure').textContent = secs + ' s × ' + config.repeats;
    all('[data-hold]').forEach((b) => pressed(b, b.dataset.hold === config.hold));
    const c01 = config.key === 'c01';
    q('#holdHint').textContent =
      config.hold === 'air'
        ? c01
          ? 'One hit rings for 320 ms. The rest of each interval is silent.'
          : 'Every player falls silent, including room tails.'
        : config.hold === 'drive'
          ? 'The pulse continues through the break.'
          : c01
            ? 'A low strike opens each interval. The reed carries the phrase between strikes.'
            : 'A smaller part of the ensemble carries the interval.';
    q('#cycles').parentElement.querySelector('span').textContent = c01
      ? 'Cycles per round'
      : 'Build cycles';
    q('#skin').parentElement.hidden = !meta().parts.some((p) =>
      ['daf', 'tonbak', 'darbuka', 'dholak', 'hand', 'dohol', 'kick'].includes(p.id),
    );
    q('#transpose').parentElement.hidden = !meta().parts.some((p) =>
      ['sorna', 'mbira', 'oud', 'sitar', 'synth', 'tabla'].includes(p.id),
    );
  }
  const signed = (x) => (x > 0 ? '+' : '') + x + ' st';
  controlsFor('gap', 'Beats per interval', 1, 12, 1, (x) => x);
  controlsFor('repeats', 'Intervals', 1, 4, 1, (x) => x);
  controlsFor('bpm', 'Tempo', 76, 156, 1, (x) => x + ' BPM');
  controlsFor('cycles', 'Build cycles', 2, 6, 1, (x) => x);
  controlsFor('split', 'First pulse share', 50, 62.5, 0.5, (x) => x + '%', true);
  controlsFor('transpose', 'Melodic pitch', -7, 7, 1, signed, true);
  controlsFor('skin', 'Drum tuning', -5, 5, 1, signed, true);
  controlsFor('human', 'Timing variation', 0, 100, 1, (x) => x + '%', true);
  controlsFor('space', 'Room return', 0, 90, 1, (x) => x + '%', true);
  function loadStudy(cfg) {
    stop(true);
    config = scores.clean(cfg);
    muted.clear();
    selectedSolo = -1;
    loop = false;
    mode = 'score';
    pressed(q('#loop'), false);
    bandOn.fill(true);
    q('#piece').value = config.key;
    q('#tagline').textContent = meta().detail;
    q('#info').textContent =
      meta().tag +
      ' · ' +
      meta().title +
      '. An original listening exercise. Sources ' +
      meta().refs +
      ' in the project notes.';
    buildPlayers();
    grid();
    syncControls();
    queue();
  }
  function queue() {
    const keep = !!active || startAfter;
    if (active) stop();
    startAfter = keep;
    mode = 'score';
    rebuilding = true;
    normalizeMode();
    status('Rendering ' + meta().title + '…');
    q('#play').disabled = true;
    q('#seek').disabled = true;
    if (worker) {
      worker.terminate();
      worker = null;
    }
    clearTimeout(timers.build);
    timers.build = setTimeout(() => {
      const functions = [makeVoices, createScores, makeRenderer].map((f) => f.toString()).join(';');
      const code =
        functions +
        ';onmessage=({data})=>{const e=makeRenderer(makeVoices(),createScores());const r=e.render(data);postMessage(r,r.stems.map(x=>x.buffer))}';
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      function finish(r) {
        result = r;
        rebuilding = false;
        q('#play').disabled = false;
        q('#seek').disabled = false;
        remix();
        trackWaves();
        if (startAfter) {
          startAfter = false;
          start();
        }
      }
      function fallback() {
        try {
          finish(makeRenderer(makeVoices(), scores).render(config));
        } catch (e) {
          status('Render failed. ' + e.message, true);
        }
      }
      try {
        worker = new Worker(url);
        worker.onmessage = ({ data }) => {
          worker.terminate();
          worker = null;
          finish(data);
        };
        worker.onerror = (e) => {
          e.preventDefault();
          worker.terminate();
          worker = null;
          fallback();
        };
        worker.postMessage(config);
      } catch {
        fallback();
      } finally {
        URL.revokeObjectURL(url);
      }
    }, 50);
  }
  function save(name, blob) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
  }
  function tap() {
    if (!active) {
      status('Start playback before tapping.', true);
      return;
    }
    const t = position(),
      s = currentScore(),
      section = s.sections.find((m) => m.end > t) || s.sections.at(-1);
    const d = (t - section.start) / s.beat,
      ratio = section.name.startsWith('Hold') ? 0.5 : s.cfg.split / 100;
    const b = 2 * Math.floor(d / 2),
      choices = [b, b + 2 * ratio, b + 2];
    const near = choices.reduce((a, c) => (Math.abs(d - a) < Math.abs(d - c) ? a : c));
    const ms = Math.round((d - near) * s.beat * 1000);
    const id = taps.length + 1;
    taps.push([
      id,
      s.cfg.key,
      mode,
      s.cfg.bpm,
      s.cfg.gap,
      s.cfg.hold,
      s.cfg.repeats,
      s.cfg.split,
      section.name,
      t.toFixed(5),
      ms,
      Number(loop),
    ]);
    q('#tapValue').textContent =
      'Tap ' + id + ' · ' + Math.abs(ms) + ' ms ' + (ms < 0 ? 'early' : ms > 0 ? 'late' : 'on grid');
    q('#tapDetail').textContent =
      section.name + ' · Nearest score pulse, including omitted pulses. Device delay is included.';
    q('#saveTaps').disabled = false;
  }
  q('#play').onclick = toggle;
  q('#back').onclick = () => seek(0);
  q('#volume').oninput = (e) => {
    if (speaker) speaker.gain.setTargetAtTime(e.target.valueAsNumber / 100, ctx.currentTime, 0.008);
  };
  q('#seek').oninput = (e) => seek(e.target.valueAsNumber);
  q('#jump').onclick = () => {
    if (!result || rebuilding) return;
    seek(loopBounds()[0]);
    if (!active) start();
  };
  q('#loop').onclick = () => {
    if (!result || rebuilding) return;
    const resume = !!active;
    if (resume) stop();
    setLoop(!loop);
    if (loop) seek(loopBounds()[0]);
    if (resume) start();
  };
  q('#unmute').onclick = () => {
    config.levels = scores.defaults(config.key).levels;
    muted.clear();
    selectedSolo = -1;
    setMode('score');
  };
  q('#piece').onchange = (e) => loadStudy(scores.defaults(e.target.value));
  q('#reset').onclick = () => loadStudy(scores.defaults(config.key));
  q('#tap').onpointerdown = (e) => {
    if (e.button === 0) tap();
  };
  q('#tap').onclick = (e) => {
    if (e.detail === 0) tap();
  };
  q('#clearTaps').onclick = () => {
    taps = [];
    q('#tapValue').textContent = 'No taps yet';
    q('#tapDetail').textContent = 'Play the study and tap on the beat.';
    q('#saveTaps').disabled = true;
  };
  q('#saveTaps').onclick = () =>
    save(
      'held-beat-taps.csv',
      new Blob(
        [
          [
            'tap,study,version,bpm,gap_beats,condition,intervals,first_share,section,time_s,offset_ms,loop',
            ...taps.map((r) => r.join(',')),
          ].join('\n') + '\n',
        ],
        { type: 'text/csv' },
      ),
    );
  q('#save').onclick = () =>
    save(
      config.key + '-settings.json',
      new Blob([JSON.stringify({ ...config, levels: levels() }, null, 2)], {
        type: 'application/json',
      }),
    );
  q('#restore').onclick = () => q('#settingsFile').click();
  q('#settingsFile').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 4e6) throw new Error('Too large');
      const data = JSON.parse(await file.text());
      loadStudy(scores.clean(data.cfg || data));
    } catch {
      status('Choose a settings or score JSON from this instrument room.', true);
    }
    e.target.value = '';
  };
  q('#export').onclick = () => {
    if (!mix || mode !== 'score' || rebuilding) return;
    save(
      config.key + '-' + config.hold + '-' + config.gap + 'beats.wav',
      new Blob([audio.wav(mix.channels, rate)], { type: 'audio/wav' }),
    );
  };
  all('[data-hold]').forEach(
    (b) =>
      (b.onclick = () => {
        config.hold = b.dataset.hold;
        syncControls();
        queue();
      }),
  );
  all('[data-mode]').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
  all('[data-band]').forEach(
    (b, i) =>
      (b.onclick = () => {
        bandOn[i] = !bandOn[i];
        remix();
      }),
  );
  q('#bandAll').onclick = () => {
    bandOn.fill(true);
    remix();
  };
  for (const key of validKeys) {
    const item = scores.library[key];
    q('#piece').add(new Option(item.tag, key));
  }
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select,input,textarea'))
      return;
    if (e.code === 'Space' && !e.target.matches('button,summary')) {
      e.preventDefault();
      toggle();
    }
    if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      tap();
    }
  });
  new ResizeObserver(() => {
    draw();
    trackWaves();
  }).observe(q('#waveWrap'));
  loadStudy(config);
  animate();
})();
