// Sintez qilingan tovushlar (fayl yuklanmaydi). iOS: AudioContext faqat foydalanuvchi harakatida ochiladi (unlock).
export function createSound({ muted = false } = {}) {
  let ctx = null, out = null, noise = null, eng = null;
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
    /** motor: rpm 0..1; null - o'chirish */
    engine(rpm) {
      if (!ctx) return;
      if (rpm === null) { if (eng) { eng.g.gain.setTargetAtTime(.0001, ctx.currentTime, .08); eng.o.stop(ctx.currentTime + .4); eng = null; } return; }
      if (!eng) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .0001; o.connect(f).connect(g).connect(out); o.start(); eng = { o, f, g }; }
      const t = ctx.currentTime; eng.o.frequency.setTargetAtTime(42 + rpm * 120, t, .08); eng.f.frequency.setTargetAtTime(260 + rpm * 900, t, .1); eng.g.gain.setTargetAtTime(.07 + rpm * .07, t, .1);
    },
    suspend() { ctx?.suspend(); },
    get muted() { return muted; },
    set muted(v) { muted = v; if (out) out.gain.value = v ? 0 : .6; },
  };
}
