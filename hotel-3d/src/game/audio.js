// Haqiqiy yozuvlar (public/sfx, CC0); yuklanmaguncha yoki yuklanmasa sintez qilingan tovush. iOS: AudioContext faqat foydalanuvchi harakatida ochiladi (unlock).
export function createSound({ muted = false } = {}) {
  let ctx = null, out = null, noise = null, eng = null, squeal = null, amb = null, ambWant = 0;
  const buf = {};
  const NAMES = { 'engine-low': 'wav', 'engine-high': 'wav', horn: 'mp3', 'car-open': 'mp3', 'car-close': 'mp3', 'car-start': 'mp3', step1: 'mp3', step2: 'mp3', step3: 'mp3', step4: 'mp3', street: 'mp3', 'crash-hard': 'mp3', 'crash-soft': 'mp3' };
  const unlock = () => {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : .6; out.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume();
      if (!buf.asked) {
        buf.asked = true;
        for (const [n, ext] of Object.entries(NAMES)) {
          fetch(`${import.meta.env.BASE_URL}sfx/${n}.${ext}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
            .then((a) => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej))) // eski Safari faqat callback shaklini biladi
            .then((b) => { buf[n] = b; if (n === 'street') ambience(ambWant); }).catch((e) => console.warn('tovush yuklanmadi', n, e));
        }
      }
    } catch (e) { console.warn('tovush ochilmadi', e); }
  };
  const env = (g, t, peak, dur) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); };
  function tone(freq, dur, { type = 'sine', peak = .2, delay = 0, to } = {}) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    env(g, t, peak, dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .05);
  }
  function hiss(dur, freq, { peak = .2, q = 1, delay = 0, to, type = 'bandpass' } = {}) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    env(g, t, peak, dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .3); s.stop(t + dur + .05);
  }
  function sample(name, { gain = 1, rate = 1, dur, lowpass } = {}) {
    if (!buf[name]) return false;
    const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = gain;
    let node = s;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; node = node.connect(f); }
    node.connect(g).connect(out); s.start(t);
    if (dur) { g.gain.setValueAtTime(gain, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur); s.stop(t + dur + .02); }
    return true;
  }
  /** ko'cha shovqini: v = balandligi, 0 - o'chadi */
  function ambience(v) {
    ambWant = v;
    if (!ctx) return;
    if (!amb) {
      if (!v || !buf.street) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf.street; s.loop = true; s.loopStart = 1.5; s.loopEnd = buf.street.duration - 1.5;
      g.gain.value = 0; s.connect(g).connect(out); s.start(ctx.currentTime, 1.5); amb = { s, g };
    }
    amb.g.gain.setTargetAtTime(v, ctx.currentTime, .4);
  }
  const FX = {
    crash: () => sample('crash-hard', { gain: 1 }) || (hiss(.5, 900, { peak: .5, type: 'lowpass' }), tone(60, .35, { peak: .4 })),
    crashSoft: () => sample('crash-soft', { gain: .9 }) || hiss(.18, 180, { peak: .35, type: 'lowpass' }),
    repair: () => { for (let i = 0; i < 3; i++) hiss(.08, 2600 + i * 500, { peak: .22, q: 6, delay: i * .16 }); tone(880, .35, { type: 'triangle', peak: .14, delay: .52 }); },
    carOpen: () => sample('car-open', { gain: .8 }) || tone(120, .2, { peak: .2 }),
    carClose: () => sample('car-close', { gain: .9 }) || hiss(.18, 180, { peak: .35, type: 'lowpass' }),
    carStart: () => sample('car-start', { gain: .7 }),
    click: () => tone(660, .07, { type: 'triangle', peak: .18 }),
    ding: () => { tone(1318, .9, { peak: .22 }); tone(1047, 1.1, { peak: .18, delay: .22 }); },
    door: () => { hiss(.6, 300, { peak: .16, to: 900 }); tone(90, .25, { peak: .2, delay: .5 }); },
    pickup: () => { tone(523, .1, { type: 'triangle' }); tone(784, .16, { type: 'triangle', delay: .08 }); },
    error: () => tone(180, .25, { type: 'square', peak: .09 }),
    talk: () => tone(300 + Math.random() * 180, .045, { type: 'triangle', peak: .05 }),
    horn: () => { if (!sample('horn', { gain: .8, dur: .45 })) { tone(370, .45, { type: 'square', peak: .09 }); tone(466, .45, { type: 'square', peak: .07 }); } },
    bump: () => { hiss(.18, 180, { peak: .35, type: 'lowpass' }); tone(70, .2, { peak: .3 }); },
  };
  let stepN = 0;
  const STEP = { stone: [1500, .13], tile: [2200, .12], wood: [700, .2], carpet: [350, .16], grass: [3200, .07] };
  // qadam: yuza qanchalik yumshoq bo'lsa, shuncha bo'g'iq
  const SOFT = { stone: 9000, tile: 12000, wood: 2600, carpet: 700, grass: 3500 };
  return {
    unlock, ambience,
    play(name) { if (ctx && !muted) FX[name]?.(); },
    step(surface = 'stone', k = 1) { if (!ctx || muted) return; if (sample(`step${1 + (stepN++ % 4)}`, { gain: (surface === 'carpet' ? .35 : .5) * k, rate: .92 + Math.random() * .16, lowpass: SOFT[surface] || 9000 })) return; const [f, p] = STEP[surface] || STEP.stone; hiss(.09, f * (.85 + Math.random() * .3), { peak: p * k, q: .8 }); },
    /** motor: rpm 0..1, load = gaz 0..1, speed m/s; rpm null - o'chirish */
    engine(rpm, load = 0, speed = 0) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (rpm === null) {
        if (eng) { eng.g.gain.setTargetAtTime(.0001, t, .08); eng.wg.gain.setTargetAtTime(.0001, t, .08); for (const n of eng.src) n.stop(t + .4); eng = null; }
        return;
      }
      const rec = buf['engine-low'] && buf['engine-high'];
      if (eng && rec && !eng.rec) { for (const n of eng.src) n.stop(); eng = null; } // yozuv yetib kelgach sintez almashtiriladi
      if (!eng) {
        const g = ctx.createGain(), f = ctx.createBiquadFilter(), mix = ctx.createGain();
        f.type = 'lowpass'; f.Q.value = .8; g.gain.value = .0001; mix.connect(f).connect(g).connect(out);
        let parts;
        if (rec) {
          parts = [['engine-low', 60], ['engine-high', 76]].map(([name, f0]) => { const o = ctx.createBufferSource(), a = ctx.createGain(); o.buffer = buf[name]; o.loop = true; o.connect(a).connect(mix); o.start(); return { o, a, f0 }; });
        } else {
          parts = [['sawtooth', 1, .4], ['square', .5, .22]].map(([type, k, v]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; a.gain.value = v; o.connect(a).connect(mix); o.start(); return { o, a, k }; });
        }
        // yo'l va shamol shovqini
        const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), wg = ctx.createGain();
        n.buffer = noise; n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 500; wg.gain.value = .0001; n.connect(nf).connect(wg).connect(out); n.start();
        eng = { rec: !!rec, parts, f, g, nf, wg, src: [...parts.map((x) => x.o), n] };
      }
      const hz = 38 + rpm * 125, high = Math.max(0, Math.min(1, (rpm - .3) / .4));
      eng.parts.forEach(({ o, a, f0, k }, i) => {
        if (eng.rec) { o.playbackRate.setTargetAtTime(hz / f0, t, .05); a.gain.setTargetAtTime(i ? high : 1 - high, t, .08); }
        else o.frequency.setTargetAtTime(hz * k, t, .05);
      });
      eng.f.frequency.setTargetAtTime((eng.rec ? 700 : 220) + rpm * 2000 + load * 1500, t, .08);
      eng.g.gain.setTargetAtTime(eng.rec ? .16 + rpm * .12 + load * .12 : .055 + rpm * .05 + load * .05, t, .08);
      const v = Math.min(1, speed / 28);
      eng.nf.frequency.setTargetAtTime(300 + v * 1500, t, .2); eng.wg.gain.setTargetAtTime(.0001 + v * v * .22, t, .2);
    },
    /** shinalar chiyillashi: k 0..1 */
    tyres(k) {
      if (!ctx) return;
      if (!squeal) {
        if (!k) return;
        const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        n.buffer = noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 9; g.gain.value = .0001; n.connect(f).connect(g).connect(out); n.start(); squeal = { g };
      }
      squeal.g.gain.setTargetAtTime(.0001 + k * .28, ctx.currentTime, .06);
    },
    suspend() { ctx?.suspend(); },
    get muted() { return muted; },
    set muted(v) { muted = v; if (out) out.gain.value = v ? 0 : .6; },
  };
}
