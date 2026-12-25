// "Mualliflar" oynasi: CC-BY modellar mualliflari ko'rsatilishi shart.
// Manbalar: public/models/credits.<guruh>.json (guruh = tools/models/*.json nomi) va public/rooms/<id>/credits.json
const GROUPS = [...new Set([...Object.keys(import.meta.glob('../../tools/models/*.json')).map((p) => p.split('/').pop().replace('.json', '')), 'characters', 'map'])]; // characters: o'yin qahramonlari, map: xarita ma'lumotlari
const LIC = { 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/', 'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/' };

export function initCredits(base, roomIds) {
  const dlg = document.querySelector('#credits'), list = dlg.querySelector('.list');
  let loaded = null;
  const get = (url) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  async function fill() {
    const all = (await Promise.all([...GROUPS.filter((g) => !roomIds.includes(g)).map((g) => get(`${base}models/credits.${g}.json`)), ...roomIds.map((r) => get(`${base}rooms/${r}/credits.json`))])).flat().filter((c) => c && c.title);
    const seen = new Map(); for (const c of all) seen.set(`${c.url}|${c.title}`, c);
    list.textContent = '';
    const link = (href, text) => { const a = document.createElement('a'); a.href = /^https:\/\//.test(href || '') ? href : '#'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = text; return a; };
    for (const c of [...seen.values()].sort((a, b) => String(a.title).localeCompare(String(b.title)))) {
      const li = document.createElement('li'), t = document.createElement('b'), who = document.createElement('span');
      t.textContent = c.title; who.textContent = ` — ${c.author || "noma'lum"} · `;
      li.append(t, who, link(LIC[c.license], c.license || ''), ' · ', link(c.url, 'manba')); list.append(li);
    }
    if (!seen.size) list.textContent = "Ro'yxat bo'sh.";
    return seen.size;
  }
  const open = () => dlg.open, close = () => dlg.close();
  document.querySelector('#credbtn').onclick = () => { loaded ||= fill(); dlg.showModal(); };
  dlg.querySelector('.x').onclick = close;
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  return { open, close };
}
