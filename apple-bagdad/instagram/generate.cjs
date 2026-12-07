const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = '/home/user/Ibrohim/apple-bagdad/instagram';
fs.mkdirSync(OUT, { recursive: true });
const logo = 'data:image/png;base64,' + fs.readFileSync('/home/user/Ibrohim/apple-bagdad/public/brand/logo-white.png').toString('base64');

const NAVY = '#010E33', ACC = '#3D7BFF';
const base = `*{margin:0;box-sizing:border-box}body{font-family:Inter,sans-serif;color:#fff;
background:radial-gradient(120% 80% at 80% 0%,#0b2a7a 0%,${NAVY} 55%,#00071d 100%);overflow:hidden}`;
const st = 'fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"';
const icons = {
  narx: `<svg viewBox="0 0 64 64" ${st}><path d="M34 6H54v20L28 52 8 32z"/><circle cx="44" cy="16" r="4"/></svg>`,
  muddat: `<svg viewBox="0 0 64 64" ${st}><rect x="8" y="12" width="48" height="44" rx="6"/><path d="M8 24h48M20 6v12M44 6v12"/><path d="M22 40l7 7 13-14"/></svg>`,
  manzil: `<svg viewBox="0 0 64 64" ${st}><path d="M32 58S12 38 12 25a20 20 0 0 1 40 0c0 13-20 33-20 33z"/><circle cx="32" cy="25" r="7"/></svg>`,
  mijoz: `<svg viewBox="0 0 64 64" ${st}><path d="M32 54s-22-12-22-28a11 11 0 0 1 22-5 11 11 0 0 1 22 5c0 16-22 28-22 28z"/></svg>`,
  yangi: `<svg viewBox="0 0 64 64" ${st}><rect x="18" y="6" width="28" height="52" rx="6"/><path d="M28 50h8"/></svg>`,
  hujjat: `<svg viewBox="0 0 64 64" ${st}><path d="M16 6h22l12 12v40H16z"/><path d="M38 6v12h12M24 32h18M24 42h18"/></svg>`,
  aloqa: `<svg viewBox="0 0 64 64" ${st}><path d="M14 8h10l5 13-7 4a30 30 0 0 0 17 17l4-7 13 5v10a6 6 0 0 1-6 6C26 56 8 38 8 14a6 6 0 0 1 6-6z"/></svg>`,
};
const covers = [['narx','Narxlar'],['muddat','Muddatli'],['yangi','Yangi'],['manzil','Manzil'],['mijoz','Mijozlar'],['aloqa','Aloqa']];

function cover(ic) {
  return `<html><head><style>${base}
  .c{width:1080px;height:1920px;display:flex;align-items:center;justify-content:center}
  .r{width:640px;height:640px;border-radius:50%;border:4px solid rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;
  background:rgba(255,255,255,.04)}svg{width:300px;height:300px}</style></head><body><div class="c"><div class="r">${icons[ic]}</div></div></body></html>`;
}

const post = (inner) => `<html><head><style>${base}
.p{width:1080px;height:1350px;padding:90px 84px;display:flex;flex-direction:column}
.logo{height:62px;align-self:flex-start}
h1{font:800 92px/1.04 'Inter Display',Inter;letter-spacing:-2px;margin-top:70px}
h1 em{font-style:normal;color:${ACC}}
.sub{font:500 38px/1.35 Inter;color:rgba(255,255,255,.72);margin-top:26px}
.list{margin-top:40px;display:flex;flex-direction:column;gap:22px}
.it{display:flex;gap:26px;align-items:center;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:28px;padding:28px 32px}
.it svg{width:58px;height:58px;flex:none}.it b{font:700 38px Inter;display:block}.it span{font:400 30px Inter;color:rgba(255,255,255,.7)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:56px}
.m{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:28px;padding:24px 36px}
.m b{font:800 90px/1 'Inter Display',Inter;letter-spacing:-3px}.m span{display:block;font:500 34px Inter;color:rgba(255,255,255,.7);margin-top:8px}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;font:600 32px Inter;color:rgba(255,255,255,.8)}
.cta{background:#fff;color:${NAVY};font:700 34px Inter;padding:22px 36px;border-radius:999px}
</style></head><body><div class="p"><img class="logo" src="${logo}">${inner}</div></body></html>`;
const it = (ic, b, s) => `<div class="it">${icons[ic]}<div><b>${b}</b><span>${s}</span></div></div>`;

const posts = {
  '1-salom': post(`<h1>Siz ishonch bilan<br>tanlaydigan <em>manzil</em></h1>
    <div class="sub">Bag‘doddagi iPhone do‘koni — yangi va ishlatilgan telefonlar.</div>
    <div class="list">
      ${it('yangi','iPhone — yangi va ishlatilgan','Batareya holati va sikli ochiq ko‘rsatiladi')}
      ${it('muddat','Muddatli to‘lov','3, 6, 9, 12 oyga · boshlang‘ich to‘lovsiz ham')}
      ${it('narx','Narxlar doim yangilanadi','Telegram katalogda — bir bosishda')}
    </div>
    <div class="foot"><span>@apple_bagdad</span><span class="cta">Katalog — profildagi havola</span></div>`),
  '2-muddatli': post(`<h1>Muddatli<br><em>to‘lov</em></h1>
    <div class="sub">Boshlang‘ich to‘lovsiz ham xarid qilish mumkin.</div>
    <div class="grid">
      <div class="m"><b>3</b><span>oy</span></div><div class="m"><b>6</b><span>oy</span></div>
      <div class="m"><b>9</b><span>oy</span></div><div class="m"><b>12</b><span>oy</span></div>
    </div>
    <div class="list">${it('hujjat','Kerakli hujjatlar','18 yoshdan · Pasport va plastik karta')}</div>
    <div class="foot"><span>Oylik to‘lovni hisoblang</span><span class="cta">Profildagi havola</span></div>`),
  '3-manzil': post(`<h1>Bizni<br><em>topish oson</em></h1>
    <div class="sub">Do‘konga keling — telefonni qo‘lda ko‘rib tanlang.</div>
    <div class="list">
      ${it('manzil','Bag‘dod','Mini Cafe orqa tarafi, eski Yandex Market o‘rnida')}
      ${it('aloqa','+998 99 023 20 03','Qo‘ng‘iroq qiling yoki yozing')}
      ${it('narx','Telegram: @apple_bagdad','Barcha telefonlar va narxlar')}
    </div>
    <div class="foot"><span>APPLE BAGDAD</span><span class="cta">Yo‘nalish — profilda</span></div>`),
};

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ deviceScaleFactor: 1 });
  for (const [ic, name] of covers) {
    await pg.setViewportSize({ width: 1080, height: 1920 });
    await pg.setContent(cover(ic)); await pg.waitForTimeout(100);
    await pg.screenshot({ path: path.join(OUT, `highlight-${name.toLowerCase()}.png`) });
  }
  for (const [n, html] of Object.entries(posts)) {
    await pg.setViewportSize({ width: 1080, height: 1350 });
    await pg.setContent(html); await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(OUT, `post-${n}.png`) });
  }
  await b.close();
})();
