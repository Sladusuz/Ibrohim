// Qor yog‘ishi effekti — yengil canvas, bosishlarga xalaqit bermaydi.
(() => {
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50";
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0;

  // Tayyor sprite'lar: yumshoq dumaloq (uzoq, xira) va olti shoxli kristall (yaqin)
  const mkSprite = (size, draw) => {
    const c = document.createElement("canvas");
    c.width = c.height = size * 2;
    const g = c.getContext("2d");
    g.translate(size, size); g.scale(2, 2);
    draw(g, size / 2);
    return c;
  };
  const soft = mkSprite(32, (g, r) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(255,255,255,.75)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.fill();
  });
  const crystals = [0, 1, 2].map((v) => mkSprite(48, (g, r) => {
    g.shadowColor = "rgba(70,120,230,.9)"; g.shadowBlur = 3;
    g.strokeStyle = "#fff"; g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3);
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -(r - 3)); g.stroke();
      const bs = [0.55, 0.3][v % 2 === 0 ? 0 : 1], bl = v === 2 ? 0.3 : 0.38;
      g.lineWidth = 1.4;
      for (const k of v === 1 ? [0.5] : [0.4, 0.68]) {
        g.beginPath();
        g.moveTo(0, -(r - 3) * k); g.lineTo(-(r - 3) * bl * (1.1 - k * 0.6), -(r - 3) * (k + 0.16));
        g.moveTo(0, -(r - 3) * k); g.lineTo((r - 3) * bl * (1.1 - k * 0.6), -(r - 3) * (k + 0.16));
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 2.2, 0, 6.283); g.fill();
  }));

  const make = (anywhere) => {
    const z = Math.random();
    const crystal = z > 0.72;
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : -30,
      s: crystal ? 7 + (z - 0.72) * 42 : 5 + z * 16, // px
      spr: crystal ? crystals[(Math.random() * 3) | 0] : soft,
      vy: 28 + z * 55,
      sw: 10 + Math.random() * 22,
      ph: Math.random() * 6.28,
      sp: 0.5 + Math.random() * 0.8,
      rot: Math.random() * 6.28,
      rs: (Math.random() - 0.5) * (crystal ? 1.2 : 0),
      a: crystal ? 0.85 : 0.3 + z * 0.5,
    };
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(110, Math.max(50, (W * H) / 6500)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.ph += f.sp * dt;
      f.rot += f.rs * dt;
      const x = f.x + Math.sin(f.ph) * f.sw;
      if (f.y > H + 30) Object.assign(f, make(false));
      ctx.globalAlpha = f.a;
      ctx.save();
      ctx.translate(x, f.y);
      ctx.rotate(f.rot);
      ctx.drawImage(f.spr, -f.s, -f.s, f.s * 2, f.s * 2);
      ctx.restore();
    }
  }

  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  resize(); start();
})();
