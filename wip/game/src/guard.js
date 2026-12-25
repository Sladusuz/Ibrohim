// Telefonlarda qora ekranga qarshi himoya: kadr haqiqatan chizilganini tekshiradi va kerak bo'lsa soddaroq rejimga o'tadi.
// ?debug=1 — qurilma ma'lumoti va xatolarni ekranda ko'rsatadi; ?lite=1 — yengil rejim.
export function createGuard(renderer, canvas, { lite = false, debug = false } = {}) {
  const lines = []; let box = null, frame = 0;
  const show = () => {
    if (!box) { box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:8px;right:8px;top:90px;z-index:99;max-height:45vh;overflow:auto;margin:0;padding:10px;background:#000c;color:#fd9;font:11px/1.4 monospace;white-space:pre-wrap;border-radius:8px;pointer-events:none'; document.body.appendChild(box); }
    box.textContent = lines.join('\n');
  };
  const note = (s, force = debug) => { if (lines.length < 40) lines.push(String(s).slice(0, 400)); if (force) show(); };
  addEventListener('error', (e) => note('xato: ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  addEventListener('unhandledrejection', (e) => note('xato: ' + (e.reason?.message || e.reason)));
  renderer.debug.onShaderError = (gl, program, vs, fs) => { const t = 'shader: ' + (gl.getProgramInfoLog(program) || '') + ' | ' + (gl.getShaderInfoLog(vs) || '') + ' | ' + (gl.getShaderInfoLog(fs) || ''); console.error(t); note(t); };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); note('WebGL konteksti yo\'qoldi (grafik xotira yetmadi)');
    if (!lite) { const u = new URL(location.href); u.searchParams.set('lite', '1'); location.replace(u); } else show();
  });
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const black = () => [[.5, .9], [.2, .75], [.8, .75], [.5, .55], [.3, .4]].every(([x, y]) => {
    gl.readPixels(gl.drawingBufferWidth * x | 0, gl.drawingBufferHeight * y | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px[0] + px[1] + px[2] === 0;
  });
  const info = () => { const d = gl.getExtension('WEBGL_debug_renderer_info'); return `GPU: ${d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'} | maxTex ${gl.getParameter(gl.MAX_TEXTURE_SIZE)} | birlik ${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)} | float ${!!gl.getExtension('EXT_color_buffer_float')} | ${gl.drawingBufferWidth}x${gl.drawingBufferHeight} | lite ${lite}`; };
  return {
    note,
    /** har kadr, chizilgandan so'ng chaqiriladi */
    check(pipe) {
      frame++;
      if (frame === 4 && debug) note(info() + ' | textures ' + renderer.info.memory.textures + ' geom ' + renderer.info.memory.geometries, true);
      if (frame !== 4 && frame !== 30 && frame !== 90) return;
      if (!black()) return;
      if (!pipe.direct) { pipe.direct = true; note('kadr qora chiqdi: effektlarsiz rejimga o\'tildi'); }
      else { note(info()); note('kadr effektlarsiz ham qora', true); }
    },
  };
}
