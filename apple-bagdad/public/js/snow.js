// Qor yog‘ishi effekti — yengil canvas, bosishlarga xalaqit bermaydi.
(() => {
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50";
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0;

  const make = (anywhere) => {
    const z = Math.random(); // 0 = uzoq, 1 = yaqin
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : -10,
      r: 1.2 + z * 2.6,
      vy: 22 + z * 48,
      sw: 8 + Math.random() * 18,
      ph: Math.random() * 6.28,
      sp: 0.5 + Math.random() * 0.9,
      a: 0.45 + z * 0.5,
    };
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(90, Math.max(40, (W * H) / 9000)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    ctx.clearRect(0, 0, W, H);
    ctx.shadowColor = "rgba(90,130,220,.55)";
    ctx.shadowBlur = 3;
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.ph += f.sp * dt;
      const x = f.x + Math.sin(f.ph) * f.sw;
      if (f.y > H + 10) Object.assign(f, make(false), { x: Math.random() * W });
      ctx.globalAlpha = f.a;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
  }

  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  resize(); start();
})();
