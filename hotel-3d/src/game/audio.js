// Sintez qilingan tovushlar (fayl yuklanmaydi). iOS: AudioContext faqat foydalanuvchi harakatida ochiladi (unlock).
export function createSound({ muted = false } = {}) {
  let ctx = null, out = null, noise = null, eng = null, squeal = null;
  const unlock = () => {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : .6; out.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume();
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
  const FX = {
    click: () => tone(660, .07, { type: 'triangle', peak: .18 }),
    ding: () => { tone(1318, .9, { peak: .22 }); tone(1047, 1.1, { peak: .18, delay: .22 }); },
    door: () => { hiss(.6, 300, { peak: .16, to: 900 }); tone(90, .25, { peak: .2, delay: .5 }); },
    pickup: () => { tone(523, .1, { type: 'triangle' }); tone(784, .16, { type: 'triangle', delay: .08 }); },
    error: () => tone(180, .25, { type: 'square', peak: .09 }),
    talk: () => tone(300 + Math.random() * 180, .045, { type: 'triangle', peak: .05 }),
    horn: () => { tone(370, .45, { type: 'square', peak: .09 }); tone(466, .45, { type: 'square', peak: .07 }); },
    bump: () => { hiss(.18, 180, { peak: .35, type: 'lowpass' }); tone(70, .2, { peak: .3 }); },
  };
  const STEP = { stone: [1500, .13], tile: [2200, .12], wood: [700, .2], carpet: [350, .16], grass: [3200, .07] };
  return {
    unlock,
    play(name) { if (ctx && !muted) FX[name]?.(); },
    step(surface = 'stone', k = 1) { if (!ctx || muted) return; const [f, p] = STEP[surface] || STEP.stone; hiss(.09, f * (.85 + Math.random() * .3), { peak: p * k, q: .8 }); },
    /** motor: rpm 0..1, load = gaz 0..1, speed m/s; rpm null - o'chirish */
    engine(rpm, load = 0, speed = 0) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (rpm === null) {
        if (eng) { eng.g.gain.setTargetAtTime(.0001, t, .08); eng.wg.gain.setTargetAtTime(.0001, t, .08); for (const n of eng.src) n.stop(t + .4); eng = null; }
        return;
      }
      if (!eng) {
        const g = ctx.createGain(), f = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), mix = ctx.createGain();
        const curve = new Float32Array(256); for (let i = 0; i < 256; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.2);
        sh.curve = curve; f.type = 'lowpass'; f.Q.value = 1.2; g.gain.value = .0001; mix.connect(sh).connect(f).connect(g).connect(out);
        // 4 silindrli motor: asosiy portlash chastotasi, yarim tartib (notekislik) va yuqori garmonika
        const osc = [['sawtooth', 1, .5], ['square', .5, .3], ['sawtooth', 2.01, .16], ['triangle', .25, .35]].map(([type, k, v]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; a.gain.value = v; o.connect(a).connect(mix); o.start(); return { o, k }; });
        // yo'l va shamol shovqini
        const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), wg = ctx.createGain();
        n.buffer = noise; n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 500; wg.gain.value = .0001; n.connect(nf).connect(wg).connect(out); n.start();
        eng = { osc, f, g, nf, wg, src: [...osc.map((x) => x.o), n] };
      }
      const hz = 28 + rpm * 150;
      for (const { o, k } of eng.osc) o.frequency.setTargetAtTime(hz * k, t, .05);
      eng.f.frequency.setTargetAtTime(220 + rpm * 900 + load * 900, t, .08);
      eng.g.gain.setTargetAtTime(.055 + rpm * .05 + load * .05, t, .08);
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
