import { useEffect, useRef } from "react";

/**
 * Animated hero background: one catalog hub (behind the product card) linked to the sales channels.
 * Light pulses travel out (publishing) and back (orders) in each channel's brand colour.
 * Canvas only; pauses off-screen and in hidden tabs; a still frame for prefers-reduced-motion.
 */
const CHANNELS = ["#7000FF", "#CB11AB", "#FFCC00", "#2AABEE", "#E1306C", "#1877F2", "#3B82F6", "#23E5DB"];

interface Node { x: number; y: number; c: string; cx: number; cy: number; phase: number }
interface Pulse { line: number; t: number; speed: number; back: boolean }

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export function HeroBackdrop({ anchor = ".x-hv-main" }: { anchor?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const hero = cv.parentElement!;
    const ctx = cv.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, hub = { x: 0, y: 0 };
    let nodes: Node[] = [];
    let pulses: Pulse[] = [];
    let grid: HTMLCanvasElement | null = null;
    let raf = 0, visible = true, last = performance.now(), spawn = 0;

    const layout = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = hero.clientWidth;
      h = hero.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      const card = hero.querySelector(anchor)?.getBoundingClientRect();
      const box = hero.getBoundingClientRect();
      hub = card ? { x: card.left - box.left + card.width / 2, y: card.top - box.top + card.height / 2 } : { x: w * 0.7, y: h * 0.5 };
      const mobile = w < 760;
      const rx = mobile ? w * 0.48 : Math.min(w * 0.5, Math.max(w * 0.36, 420));
      const ry = mobile ? h * 0.34 : h * 0.46;
      nodes = CHANNELS.map((c, i) => {
        const a = (i / CHANNELS.length) * Math.PI * 2 + 0.35;
        const clampX = (v: number) => Math.min(w * 0.96, Math.max(w * 0.04, v));
        const clampY = (v: number) => Math.min(h * 0.94, Math.max(h * 0.08, v));
        const x = clampX(hub.x + Math.cos(a) * rx * (0.85 + ((i * 37) % 10) / 40));
        const y = clampY(hub.y + Math.sin(a) * ry * (0.85 + ((i * 53) % 10) / 40));
        // control point bends each link a little, so the lines read as flows rather than spokes
        const mx = (hub.x + x) / 2, my = (hub.y + y) / 2;
        const bend = (i % 2 ? 1 : -1) * 0.18;
        return { x, y, c, cx: mx - (y - hub.y) * bend, cy: my + (x - hub.x) * bend, phase: i * 0.8 };
      });
      // faint dot grid, faded around the hub — drawn once
      grid = document.createElement("canvas");
      grid.width = cv.width;
      grid.height = cv.height;
      const g = grid.getContext("2d")!;
      g.scale(dpr, dpr);
      const step = mobile ? 22 : 28;
      for (let y = step / 2; y < h; y += step)
        for (let x = step / 2; x < w; x += step) {
          const d = Math.hypot(x - hub.x, y - hub.y) / Math.max(w, h);
          const a = 0.14 * Math.max(0, 1 - d * 1.4);
          if (a < 0.008) continue;
          g.fillStyle = `rgba(148,170,210,${a})`;
          g.fillRect(x, y, 1.2, 1.2);
        }
    };

    const point = (n: Node, t: number) => {
      const u = 1 - t;
      return { x: u * u * hub.x + 2 * u * t * n.cx + t * t * n.x, y: u * u * hub.y + 2 * u * t * n.cy + t * t * n.y };
    };

    const draw = (time: number, dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (grid) ctx.drawImage(grid, 0, 0, w, h);

      // links
      ctx.lineWidth = 1.2;
      for (const n of nodes) {
        const grad = ctx.createLinearGradient(hub.x, hub.y, n.x, n.y);
        grad.addColorStop(0, "rgba(130,160,230,0.32)");
        grad.addColorStop(1, rgba(n.c, 0.3));
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.quadraticCurveTo(n.cx, n.cy, n.x, n.y);
        ctx.stroke();
      }

      // channel nodes: soft glow + breathing ring
      for (const n of nodes) {
        const s = (Math.sin(time / 1400 + n.phase) + 1) / 2;
        const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 34);
        glow.addColorStop(0, rgba(n.c, 0.5));
        glow.addColorStop(1, rgba(n.c, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(n.c, 0.45 * (1 - s));
        ctx.beginPath();
        ctx.arc(n.x, n.y, 6 + s * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgba(n.c, 0.9);
        ctx.beginPath();
        ctx.arc(n.x, n.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // hub halo
      const hs = (Math.sin(time / 1800) + 1) / 2;
      const halo = ctx.createRadialGradient(hub.x, hub.y, 0, hub.x, hub.y, 220 + hs * 40);
      halo.addColorStop(0, "rgba(52,120,246,0.22)");
      halo.addColorStop(0.5, "rgba(45,212,191,0.06)");
      halo.addColorStop(1, "rgba(52,120,246,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 260, 0, Math.PI * 2);
      ctx.fill();

      // pulses with a short fading trail
      if (!still) {
        spawn -= dt;
        if (spawn <= 0 && pulses.length < 22) {
          pulses.push({ line: Math.floor(Math.random() * nodes.length), t: 0, speed: 0.00022 + Math.random() * 0.00018, back: Math.random() < 0.38 });
          spawn = 160 + Math.random() * 260;
        }
        pulses = pulses.filter((p) => (p.t += p.speed * dt) < 1);
      }
      for (const p of pulses) {
        const n = nodes[p.line];
        for (let k = 0; k < 7; k++) {
          const tt = p.t - k * 0.018;
          if (tt < 0) break;
          const pt = point(n, p.back ? 1 - tt : tt);
          const a = (1 - k / 7) * Math.min(1, p.t * 6, (1 - p.t) * 6);
          ctx.fillStyle = k === 0 ? `rgba(255,255,255,${0.9 * a})` : rgba(n.c, 0.8 * a);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, k === 0 ? 2.6 : 3 - k * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const loop = (time: number) => {
      const dt = Math.min(48, time - last);
      last = time;
      draw(time, dt);
      if (visible && !document.hidden && !still) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };

    layout();
    if (still) {
      // a few pulses frozen mid-flight for the static frame
      pulses = nodes.map((_, i) => ({ line: i, t: 0.3 + (i % 3) * 0.2, speed: 0, back: i % 3 === 0 }));
      draw(0, 0);
    } else start();

    const ro = new ResizeObserver(() => {
      layout();
      if (still) draw(0, 0);
    });
    ro.observe(hero);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !still) start();
    });
    io.observe(hero);
    const vis = () => !document.hidden && visible && !still && start();
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, [anchor]);

  return <canvas ref={ref} className="x-backdrop" aria-hidden="true" />;
}
