// Xona tovushlari (sintez, fayl yo'q): suv, tishlash, yutish, unitaz, eshik, buyum tushishi.
export function createRoomAudio(muted) {
  let ctx = null, out = null, noise = null;
  const loops = new Map();
  function ready() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
        ctx = new AC(); out = ctx.createGain(); out.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume();
      out.gain.value = muted() ? 0 : .6;
      return true;
    } catch (e) { console.warn('tovush ochilmadi', e); return false; }
  }
  function burst(dur, freq, { peak = .2, q = 1, to, type = 'bandpass', delay = 0, attack = .01 } = {}) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  }
  function tone(f0, f1, dur, peak, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + .05);
  }
  const FX = {
    switch: () => { burst(.035, 3200, { peak: .5, q: 3 }); tone(1500, 700, .04, .08); },
    thud: () => { burst(.1, 260, { peak: .4, type: 'lowpass' }); tone(120, 60, .12, .18); },
    bite: () => { for (let i = 0; i < 3; i++) burst(.07, 1800 + i * 500, { peak: .3, q: 1.5, delay: i * .08 }); },
    gulp: () => { tone(420, 140, .14, .22); tone(380, 130, .14, .18, .32); },
    flush: () => { burst(2.6, 900, { peak: .5, to: 180, q: .6, attack: .25 }); burst(1.8, 3000, { peak: .12, to: 900, delay: .1, attack: .3 }); tone(160, 60, .9, .12, 1.6); },
    open: () => { tone(180, 320, .28, .05); burst(.06, 1400, { peak: .25, q: 2 }); },
    close: () => { burst(.12, 320, { peak: .5, type: 'lowpass' }); tone(100, 60, .14, .2); burst(.03, 2400, { peak: .2, delay: .05 }); },
    slide: () => burst(.5, 700, { peak: .18, to: 1100, q: .8, attack: .1 }),
    rustle: () => { burst(.25, 2600, { peak: .12, q: .5, attack: .08 }); burst(.2, 1800, { peak: .1, q: .5, delay: .18, attack: .05 }); },
  };
  return {
    play(name) { if (!muted() && ready()) FX[name]?.(); },
    /** uzluksiz suv: id - jo'mrak, on - yoqish/o'chirish */
    water(id, on, strong = false) {
      const cur = loops.get(id);
      if (!on) { if (cur) { cur.g.gain.setTargetAtTime(.0001, ctx.currentTime, .1); cur.s.stop(ctx.currentTime + .6); loops.delete(id); } return; }
      if (cur || !ready()) return;
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = true; hp.type = 'highpass'; hp.frequency.value = strong ? 700 : 1300; lp.type = 'lowpass'; lp.frequency.value = strong ? 5200 : 6500;
      g.gain.value = .0001; g.gain.setTargetAtTime(strong ? .22 : .11, ctx.currentTime, .15);
      s.connect(hp).connect(lp).connect(g).connect(out); s.start(); loops.set(id, { s, g });
    },
    sync() { if (out) out.gain.value = muted() ? 0 : .6; },
    stop() { for (const id of [...loops.keys()]) this.water(id, false); },
    dispose() { this.stop(); ctx?.close?.().catch(() => {}); ctx = out = noise = null; },
  };
}
