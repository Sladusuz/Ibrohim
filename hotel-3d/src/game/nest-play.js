// Nest One ichidagi faoliyatlar: hovuzda suzish, trenajyorlar, kino va ofisda ishlash.
import * as THREE from 'three';
import { createBody, POSES } from './nest-pose.js';

// "Uyda yolg'iz" (1990): Prime Video rasmiy kanalidagi lavha YouTube pleyerida ochiladi (fayl o'yinga ko'chirilmagan)
export const FILM = { id: '_31slSaUU24', seconds: 60, title: 'Uyda yolg‘iz (Home Alone)' };
const YOGA = ['Daraxt holati', 'Qanotlar holati', 'Oldinga egilish'];

const money = (v) => `${v.toLocaleString('ru-RU')} so‘m`;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
/** q(savol, to'g'ri javob, noto'g'ri javoblar...) */
const q = (text, right, ...wrong) => ({ text, right, options: shuffle([right, ...wrong]) });

export const JOBS = {
  dev: { label: 'Dasturchi', pay: 250000, tasks: () => [
    q('for (let i = 0; i < 3; i++) console.log(i)  nima chiqaradi?', '0 1 2', '1 2 3', '0 1 2 3'),
    q("JavaScript'da '2' + 2 nimaga teng?", "'22'", '4', 'Xato beradi'),
    q('if (x = 5) { … }  — xato qayerda?', '= o‘rniga === kerak', 'Qavs ortiqcha', 'x so‘zi taqiqlangan'),
    q('[7, 8, 9].length nechaga teng?', '3', '2', '9'),
    q('Saytda 404 xatosi nimani bildiradi?', 'Sahifa topilmadi', 'Internet uzildi', 'Parol noto‘g‘ri'),
    q('Parollarni bazada qanday saqlash kerak?', 'Xeshlab', 'Ochiq matnda', 'Fayl nomida'),
  ] },
  acc: { label: 'Buxgalter', pay: 180000, tasks: () => Array.from({ length: 6 }, (_, i) => {
    if (i % 3 === 0) { const n = rnd(12, 60), s = rnd(15, 45) * 10000; return q(`${n} ta xonadon, har biri oyiga ${money(s)} to‘laydi. Jami?`, money(n * s), money(n * s + s), money(n * s - 10 * s)); }
    if (i % 3 === 1) { const s = rnd(2, 40) * 500000; return q(`${money(s)} summadan 12% QQS qancha?`, money(s * .12), money(s * .15), money(s * .012)); }
    const a = rnd(30, 90) * 100000, b = rnd(10, 25) * 100000; return q(`Kirim ${money(a)}, chiqim ${money(b)}. Sof qoldiq?`, money(a - b), money(a + b), money(a - b + 500000));
  }) },
  design: { label: 'Dizayner', pay: 200000, tasks: () => [
    q('Ko‘k va sariq bo‘yoq aralashsa qaysi rang chiqadi?', 'Yashil', 'Qizil', 'Binafsha'),
    q('Qaysi juftlik eng oson o‘qiladi?', 'Oq fonda qora yozuv', 'Sariq fonda oq yozuv', 'Qizil fonda yashil yozuv'),
    q('Logotipni kattalashtirganda xiralashmasligi uchun format?', 'SVG (vektor)', 'JPG', 'GIF'),
    q('Qizil va ko‘k aralashsa?', 'Binafsha', 'Yashil', 'To‘q sariq'),
    q('Mehmonxona xonasi uchun tinchlantiruvchi ranglar?', 'Och bej va oq', 'Yorqin qizil va sariq', 'Neon yashil'),
    q('Mobil tugma uchun qulay eng kichik o‘lcham?', 'Taxminan 44×44 px', '10×10 px', '4×4 px'),
  ] },
  admin: { label: 'Qabulxona administratori', pay: 130000, tasks: () => [
    q('Mehmon: «Liftda qolib ketdim!»', 'Ustani chaqiraman va u bilan gaplashib turaman', 'Keyinroq qo‘ng‘iroq qiling', 'O‘zingiz eshikni oching'),
    q('Aholi: «Qo‘shnim xonadonidan suv oqyapti».', 'Darhol santexnikni yuboraman', 'Ertaga yozib qo‘yaman', 'Bu bizning ish emas'),
    q('Kuryer begona odamga posilka bermoqchi.', 'Egasiga qo‘ng‘iroq qilib tasdiqlataman', 'Kim so‘rasa beraveraman', 'Tashlab yuboraman'),
    q('Mehmon mashina qo‘yadigan joy so‘radi.', 'Valet xizmatini taklif qilaman', 'Yo‘l o‘rtasiga qo‘ying deyman', 'Javob bermayman'),
    q('Kimdir boshqa odamning kalitini so‘rayapti.', 'Hujjatsiz va egasining ruxsatisiz bermayman', 'Darrov beraman', 'Nusxa qilib beraman'),
  ] },
  sales: { label: 'Sotuv menejeri', pay: 220000, tasks: () => [
    q('Mijoz: «Narxi qimmat ekan».', 'Afzalliklarini tushuntirib, bo‘lib to‘lashni taklif qilaman', 'Unda boshqa joyga boring', 'Jim turaman'),
    q('Mijoz 2 bolali oila. Qaysi xonadon?', 'Nest+3', 'Nest+1', 'Faqat kvartira yo‘q deyman'),
    q('Mijoz hali o‘ylab ko‘rmoqchi.', 'Qulay kunda qayta bog‘lanishni kelishaman', 'Har soatda qo‘ng‘iroq qilaman', 'Raqamini o‘chiraman'),
    q('Ko‘rgazma xonadonida mijozga birinchi nima?', 'Ehtiyojini so‘rayman', 'Darrov shartnoma beraman', 'Telefonimga qarayman'),
    q('Bilmagan savolga duch keldingiz.', '«Aniqlab, aytaman» deyman va aytaman', 'O‘ylab topib aytaman', 'Javobdan qochaman'),
  ] },
  boss: { label: 'Direktor', pay: 320000, tasks: () => [
    q('Hisob: printer qog‘ozi, 200 000 so‘m.', 'Tasdiqlayman', 'Rad etaman', 'Bir yil kutaman'),
    q('Noma’lum firma shartnomasiz 500 mln so‘m oldindan so‘rayapti.', 'Rad etaman', 'Tasdiqlayman', 'Yarmini beraman'),
    q('Xodim kasal bo‘lib ta’til so‘radi.', 'Ruxsat beraman va ishini taqsimlayman', 'Ishdan bo‘shataman', 'E’tibor bermayman'),
    q('Lift texnik ko‘rigi muddati keldi.', 'Zudlik bilan o‘tkazishni buyuraman', 'Keyingi yilga suraman', 'Ko‘rik shart emas'),
    q('Jamoa loyihani vaqtida topshirdi.', 'Rahmat aytib, mukofot belgilayman', 'Sezmaganday o‘taman', 'Yana ish qo‘shaman'),
  ] },
};

/** ctx: { game, area, view: () => joriy qavat } */
export function createPlay(ctx) {
  const { game } = ctx;
  let body = null, cur = null, panel = null, video = null, prop = null, eye = null;
  const P = game.player.position;

  const show = (text, sub = '') => {
    if (!panel) { panel = document.createElement('div'); panel.style.cssText = 'position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top));transform:translateX(-50%);background:rgba(10,12,28,.82);color:#fff;border-radius:14px;padding:8px 18px;font:600 15px/1.35 system-ui,sans-serif;text-align:center;z-index:30;pointer-events:none;max-width:70vw'; document.body.append(panel); }
    const key = `${text}|${sub}`; if (panel.dataset.k === key) return; panel.dataset.k = key; panel.textContent = text;
    if (sub) { const s = document.createElement('div'); s.style.cssText = 'font-weight:400;font-size:12px;opacity:.75'; s.textContent = sub; panel.append(s); }
  };
  const hidePanel = () => { panel?.remove(); panel = null; };

  function closeVideo() { video?.remove(); video = null; }
  /** kino oynasi: rasmiy YouTube pleyeri, birinchi 60 soniya */
  function openFilm() {
    closeVideo();
    const el = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = css; parent?.append(e); return e; };
    video = el('div', 'position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:8px;font:14px system-ui,sans-serif;color:#fff');
    el('div', 'font-weight:700', video).textContent = `🎬 ${FILM.title} — 1 daqiqa`;
    const frame = el('iframe', 'width:min(94vw,calc(70vh * 16 / 9));aspect-ratio:16/9;border:0;background:#000', video);
    frame.title = FILM.title; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `https://www.youtube-nocookie.com/embed/${FILM.id}?autoplay=1&playsinline=1&rel=0&start=0&end=${FILM.seconds}`;
    el('div', 'font-size:12px;opacity:.7', video).textContent = 'Boshlanmasa ▶ tugmasini bosing. Internet kerak. Video: Prime Video (YouTube).';
    const row = el('div', 'display:flex;gap:10px', video);
    const link = el('a', 'color:#ffd76a;padding:10px 14px', row); link.href = `https://www.youtube.com/watch?v=${FILM.id}`; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'YouTube’da ochish';
    const close = el('button', 'background:#ffd9a0;color:#1b120a;border:0;border-radius:12px;padding:10px 22px;font:700 15px system-ui,sans-serif', row); close.type = 'button'; close.textContent = 'Yopish'; close.onclick = closeVideo;
    document.body.append(video);
  }

  function control(owns) { ctx.area.ownsPlayer = owns; game.ui.walking(!owns); game.ui.stick.hidden = owns; game.input.clear(); }
  const emoteButton = (hidden) => { const e = game.ui.root.querySelector('.g-emote'); if (e) e.hidden = hidden; };
  function ensureBody() { body ||= createBody(game.player.character); return body; }
  function clearProp() { if (!prop) return; prop.group.removeFromParent(); prop.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); prop = null; }

  function stop(restorePlace = true) {
    if (!cur) return;
    const c = cur; cur = null; c.exit?.(); body?.stop(); clearProp(); hidePanel(); closeVideo(); control(false); emoteButton(false);
    game.player.anim = null; game.player._name = '';
    if (restorePlace && c.back) game.player.place(c.back[0], 0, c.back[1], c.back[2]);
  }

  /** joyida bajariladigan faoliyat: spot [x,z,yaw], clip, pose, kamera [masofa, balandlik, yon burchak] */
  function start(spec) {
    stop(false); ensureBody();
    const { spot, clip = 'idle', pose = null, speed = 0, cam = [2.6, .9, 2.3], back } = spec;
    cur = { ...spec, back: back || [spot[0], spot[1], spot[2]], speed, cam };
    game.player.place(spot[0], 0, spot[1], spot[2]); control(true); emoteButton(true);
    game.player.anim = clip; game.player._name = clip; game.player.character.play(clip);
    if (pose) body.set(pose);
    game.rig.yaw = spot[2] + cam[2]; game.rig.pitch = .18; eye = null;
    spec.enter?.();
  }

  const dumbbells = () => {
    const group = new THREE.Group(), mat = () => new THREE.MeshStandardMaterial({ color: 0x141416, roughness: .4, metalness: .6 });
    const items = [1, -1].map(() => { const g = new THREE.Group(); const bar = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .24, 8).rotateZ(Math.PI / 2), mat()); g.add(bar); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .05, 14).rotateZ(Math.PI / 2), mat()); w.position.x = s * .11; g.add(w); } group.add(g); return g; });
    return { group, items };
  };
  const barbell = () => {
    const group = new THREE.Group(), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .35, metalness: .7 });
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.7, 10).rotateZ(Math.PI / 2), mat(0xc8ccd2)));
    for (const s of [-1, 1]) for (const [r, x] of [[.2, .68], [.15, .76]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .06, 24).rotateZ(Math.PI / 2), mat(0x17171a)); w.position.x = s * x; group.add(w); }
    return { group };
  };

  const counter = (title, unit = 'takror') => { let last = -1; return (n) => { const k = Math.floor(n); if (k !== last) { last = k; show(`${title}: ${k} ${unit}`); if (k && k % 5 === 0) game.sound.play('ding'); } }; };

  const acts = {
    treadmill(spot, back) { let dist = 0; start({ spot, back, clip: 'run', speed: 4.2, lift: .22, cam: [2.6, 1.1, -2.3], tick: (dt) => { dist += 4.2 * dt; show(`Yugurish yo‘lakchasi: ${Math.round(dist)} m`, `tezlik 15 km/soat · ${Math.round(dist * .075)} kkal`); } }); },
    bench(spot, back) {
      const n = counter('Shtanga'); prop = null;
      start({ spot, back, pose: POSES.bench(.5, n), cam: [2.3, 1.7, 2.45], focus: .75 });
      prop = barbell(); ctx.view().group.add(prop.group);
      const a = new THREE.Vector3(), b = new THREE.Vector3(), R = game.player.character.group.getObjectByName('RightHand'), L = game.player.character.group.getObjectByName('LeftHand');
      cur.tick = () => { R.getWorldPosition(a); L.getWorldPosition(b); prop.group.position.copy(a).add(b).multiplyScalar(.5); };
    },
    curl(spot, back) {
      start({ spot, back, pose: POSES.curl(counter('Gantel')), cam: [2.4, 1.2, 2.9] });
      prop = dumbbells(); ctx.view().group.add(prop.group);
      const hands = ['RightHand', 'LeftHand'].map((n) => game.player.character.group.getObjectByName(n));
      cur.tick = () => hands.forEach((h, i) => { h.getWorldPosition(prop.items[i].position); prop.items[i].position.y -= .05; prop.items[i].rotation.y = game.player.yaw; });
    },
    cycle(spot, back) { start({ spot, back, pose: POSES.cycle(.86, counter('Velotrenajyor', 'aylanish')), cam: [2.6, 1.1, 1.7] }); },
    yoga(spot, back) { let last = -1; start({ spot, back, pose: POSES.yoga((n) => { if (n !== last) { last = n; show(`Yoga: ${YOGA[n]}`, 'Chuqur va sokin nafas oling'); } }), cam: [3, 1, 3.14] }); },
    /** kinoda o'rindiqqa o'tirish */
    watch(spot, back) { start({ spot, back, clip: 'sit', cam: [1.9, 1.5, 0], focus: 1.2, lift: .18 * (spot[3] || 0) }); openFilm(); show('Kino: ' + FILM.title); },
    film: openFilm,
    swim(spot, pool) {
      stop(false); ensureBody();
      const area = ctx.area, view = ctx.view(), old = { speed: area.speed, ground: area.ground, pivot: area.camera.pivot, dist: area.camera.dist };
      view.world.remove(view.poolSolid); emoteButton(true);
      const m = .42;
      cur = { kind: 'swim', pool, exit: () => { area.speed = old.speed; area.ground = old.ground; Object.assign(area.camera, { pivot: old.pivot, dist: old.dist }); view.poolSolid = view.world.box(pool[0] - .3, pool[1] - .3, pool[2] + .3, pool[3] + .3, { h: .3, cam: false }); }, back: spot, clamp: [pool[0] + m, pool[1] + m, pool[2] - m, pool[3] - m] };
      area.speed = { walk: .9, run: 1.7 }; area.ground = () => -.9; Object.assign(area.camera, { pivot: 1.5, dist: 3.6 });
      game.player.place((pool[0] + pool[2]) / 2 + 2, -.9, (pool[1] + pool[3]) / 2 + 2, Math.PI); game.player.anim = 'idle'; game.rig.pitch = .42;
      body.set(POSES.swim(-.14)); game.sound.play('door'); show('Hovuzda suzyapsiz', 'joystik - suzish · «Yugur» - tezroq');
    },
    /** stol ortida ishlash: job - JOBS kaliti */
    async work(job, spot, back) {
      const j = JOBS[job];
      start({ spot, back, clip: 'sit', pose: POSES.typing(.76), cam: [1.9, 1.35, 2.5], focus: 1, job });
      const mine = cur, tasks = shuffle(j.tasks()).slice(0, 5); let earned = 0, ok = 0;
      for (let i = 0; i < tasks.length; i++) {
        if (cur !== mine) return;
        show(`${j.label} · ${i + 1}/${tasks.length}-vazifa`, `Ishlab topildi: ${money(earned)}`);
        await new Promise((r) => setTimeout(r, 900));
        if (cur !== mine) return;
        const t = tasks[i], v = await game.ui.choose(t.text, t.options.map((o) => ({ label: o, value: o })));
        if (cur !== mine) return;
        if (v === null) break;
        if (v === t.right) { ok++; earned += j.pay; game.sound.play('ding'); game.host.toast(`To‘g‘ri! +${money(j.pay)}`); } else { game.sound.play('bump'); game.host.toast(`Xato. To‘g‘ri javob: ${t.right}`); }
      }
      if (cur !== mine) return;
      const total = (game.state.flags?.maosh || 0) + earned; game.setState({ flags: { ...game.state.flags, maosh: total } });
      show(`Ish tugadi: ${ok}/${tasks.length} to‘g‘ri · ${money(earned)}`, `Jami hisobingizda: ${money(total)} (o‘yin puli)`);
    },
  };

  return {
    ...acts,
    stop,
    get busy() { return !!cur; },
    get kind() { return cur?.kind || cur?.job || null; },
    actions() {
      if (!cur) return null;
      if (cur.kind === 'swim') return [{ id: 'stop', label: 'Suvdan chiqish', run: () => stop() }];
      return [{ id: 'stop', label: cur.job ? 'Ishni tugatish' : 'O‘rnidan turish', run: () => stop() }, ...(cur.clip === 'sit' && !cur.job ? [{ id: 'film', label: 'Filmni ko‘rish', run: openFilm }] : [])];
    },
    update(dt) {
      if (!cur) return;
      if (cur.kind === 'swim') { const [x0, z0, x1, z1] = cur.clamp; P.x = Math.max(x0, Math.min(x1, P.x)); P.z = Math.max(z0, Math.min(z1, P.z)); return; }
      game.player.speed = cur.speed; P.y = cur.lift || 0;
      const [dist, height] = cur.cam, focus = cur.focus ?? 1, yaw = game.rig.yaw, pitch = game.rig.pitch;
      const cam = game.host.camera, target = new THREE.Vector3(P.x, focus + P.y, P.z), want = new THREE.Vector3(P.x - Math.sin(yaw) * dist * Math.cos(pitch), height + Math.sin(pitch) * dist + P.y, P.z - Math.cos(yaw) * dist * Math.cos(pitch));
      const box = ctx.view().info.box; if (box) { want.x = Math.max(box[0], Math.min(box[2], want.x)); want.z = Math.max(box[1], Math.min(box[3], want.z)); }
      eye ||= want.clone(); eye.lerp(want, 1 - Math.exp(-dt * 6)); cam.up.set(0, 1, 0); cam.position.copy(eye); cam.lookAt(target);
      game.player.character.group.visible = true;
      cur.tick?.(dt);
    },
    dispose() { stop(false); body?.dispose(); body = null; },
  };
}
