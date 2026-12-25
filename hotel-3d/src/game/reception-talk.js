// Foyedagi suhbatlar: qabulxona xodimi (tarmoqlanuvchi) va mehmonlar. Javoblar o'yin holatiga bog'liq.
// ctx: { game, say(matn, tanlovlar?) -> Promise<value>, askName(boshlang'ich) -> Promise<string|null>,
//        pickFloor(joriy) -> Promise<number|null> }. say suhbat yopilsa istisno tashlaydi (reception.js ushlaydi).
import { BRAND } from '../config.js';

export const roomNo = (floor) => `${floor}01`;
const hour = () => { const d = new Date(Date.now() + 5 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60; }; // Toshkent vaqti
export const daytime = () => { const h = hour(); return h >= 5 && h < 11 ? 'Xayrli tong' : h >= 11 && h < 18 ? 'Xayrli kun' : 'Xayrli kech'; };
const wifi = (floor) => ({ net: `${BRAND.name}-Mehmon`, pass: `xona${roomNo(floor)}` });
const c = (label, value) => ({ label, value });
const ORDERS = { tea: "Ko'k choy", coffee: 'Qahva', plov: 'Osh', fruit: 'Mevalar' };
export const ORDER_TIME = 9; // s

export async function clerkTalk(ctx) {
  const { game } = ctx, state = () => game.state, name = () => state().flags.name;
  if (!state().checkedIn) await guestMenu(ctx);
  else await residentMenu(ctx, `${daytime()}${name() ? `, ${name()}` : ''}! Xonangiz ${roomNo(state().floor)}. Qanday yordam bera olaman?`);
}

async function guestMenu(ctx) {
  const { game, say } = ctx;
  let text = `${daytime()}! ${BRAND.name} mehmonxonasiga xush kelibsiz. Men Sardorman. Sizga qanday yordam bera olaman?`;
  for (;;) {
    const a = await say(text, [c("Ro'yxatdan o'tmoqchiman", 'reg'), c('Assalomu alaykum!', 'hi'), c('Mehmonxona haqida ayting', 'about'), c("Xayr, keyinroq kelaman", 'bye')]);
    if (a === 'reg') { if (await register(ctx)) return; text = "Bemalol o'ylab ko'ring. Yana nima xizmat?"; }
    else if (a === 'hi') {
      const b = await say("Va alaykum assalom! Yaxshimisiz? Yo'lda charchamadingizmi?", [c('Rahmat, yaxshiman', 'ok'), c('Biroz charchadim', 'tired')]);
      text = b === 'ok' ? "Ajoyib! Xohlasangiz, hoziroq ro'yxatdan o'tkazib qo'yaman." : "Unda tezroq xonaga joylashing. Ro'yxatdan o'tish bir daqiqa oladi. Chap tomondagi stolda issiq choy ham bor.";
    } else if (a === 'about') {
      await say(["Mehmonxonamiz 22 qavatli. Xonalarda yotoqxona, mehmonxona, oshxona va hammom bor.", "Kirish oldida ko'l, bog' va favvora. Nonushta 07:00 dan 10:30 gacha. Wi-Fi ro'yxatdan o'tgan mehmonlarga beriladi."]);
      text = "Xona olishni xohlaysizmi?";
    } else { await say("Mayli, sizni kutib qolaman. Xayr!"); game.host.toast("Tayyor bo'lsangiz, qabulxonaga qayting"); return; }
  }
}

async function register(ctx) {
  const { game, say } = ctx;
  let name = game.state.flags.name;
  if (name) {
    const a = await say(`Sizni eslab qoldim: ${name}, to'g'rimi?`, [c('Ha, o\'zim', 'yes'), c('Boshqa ism yozaman', 'new')]);
    if (a === 'new') name = null;
  }
  if (!name) {
    await say("Albatta! Avval ismingizni yozib bering, iltimos.");
    name = await ctx.askName('');
    if (!name) return false;
    game.state.flags.name = name; game.save();
  }
  let floor = null;
  await say(`Rahmat, ${name}. Qaysi qavatdan xona xohlaysiz? Tashqaridan ${game.host.floor()}-qavatni ko'zlagan edingiz.`);
  for (;;) {
    floor = await ctx.pickFloor(game.host.floor());
    if (floor === null) return false;
    const a = await say(`${floor}-qavat, ${roomNo(floor)}-xona. Deraza shaharga qaraydi. Tasdiqlaysizmi?`, [c('Ha, tasdiqlayman', 'yes'), c('Boshqa qavat tanlayman', 'again'), c('Bekor qilish', 'no')]);
    if (a === 'yes') break;
    if (a === 'no') return false;
  }
  game.setState({ checkedIn: true, hasKey: true, floor, objective: 'lift' });
  game.hold('keycard');
  game.sound.play('ding');
  await say([`Tayyor! ${name}, mana ${roomNo(floor)}-xonaning kaliti.`, "Lift o'ng tomonda, orqa devor yonida. Kalit bilan liftga chiqib, xonangizga ko'tariling. Yaxshi dam oling!"]);
  return true;
}

async function residentMenu(ctx, text) {
  const { say } = ctx;
  for (;;) {
    const a = await say(text, [c("Ma'lumot olmoqchiman", 'info'), c('Xona xizmati', 'service'), c('Kalit yoki qavat', 'key'), c("Ro'yxatdan chiqish (check-out)", 'out'), c('Rahmat, xayr!', 'bye')]);
    if (a === 'info') await info(ctx);
    else if (a === 'service') await service(ctx);
    else if (a === 'key') await keys(ctx);
    else if (a === 'out') { if (await checkout(ctx)) return; }
    else { await say("Arzimaydi! Yaxshi dam oling."); return; }
    text = "Yana biror narsada yordam beraymi?";
  }
}

async function info(ctx) {
  const { game, say } = ctx, s = game.state;
  let text = 'Nima haqida bilmoqchisiz?';
  for (;;) {
    const a = await say(text, [c('Nonushta', 'food'), c('Wi-Fi paroli', 'wifi'), c('Mashina va avtoturargoh', 'car'), c('Shaharda nima bor?', 'city'), c('Orqaga', 'back')]);
    if (a === 'back') return;
    if (a === 'food') {
      const h = hour();
      await say(h >= 7 && h < 10.5 ? "Nonushta hozir davom etyapti, 10:30 gacha. Xohlasangiz, xona xizmati orqali ham buyurtma bering."
        : `Nonushta ${h < 7 ? 'bugun' : 'ertaga'} 07:00 dan 10:30 gacha. Qorningiz ochgan bo'lsa, xona xizmati kecha-kunduz ishlaydi: osh ham bor!`);
    } else if (a === 'wifi') {
      const w = wifi(s.floor); s.flags.wifi = true; game.save();
      await say(`Tarmoq: ${w.net}. Parol: ${w.pass}. Xona raqamingizni eslab qolsangiz, parol ham esda qoladi.`);
    } else if (a === 'car') {
      await say(["Kumushrang sedan kirish oldida turibdi: eshikdan chiqsangiz, chap tomonda.", "Yoniga borib «Mashinaga o'tirish» tugmasini bosing. Sekin haydang, piyodalarga yo'l bering!"]);
    } else {
      const b = await say("Kirish qarshisida ko'l va sohil yo'lagi, yaqinda bog', favvora va do'konlar bor. Shahar xaritasini beraymi?", [c('Ha, xarita bering', 'yes'), c("Yo'q, rahmat", 'no')]);
      if (b === 'yes') { game.hold('map'); await say("Marhamat. Xaritani qo'lingizga oldingiz. Sayringiz maroqli bo'lsin!"); }
    }
    text = 'Yana nimani bilmoqchisiz?';
  }
}

async function service(ctx) {
  const { game, say } = ctx, order = game.state.flags.order;
  if (order) { await say(order.ready ? `Buyurtmangiz (${ORDERS[order.id]}) tayyor: stol ustidagi patnisda. Bemalol oling.` : `Buyurtmangiz (${ORDERS[order.id]}) tayyorlanyapti. Bir oz kuting.`); return; }
  const a = await say('Nima buyurtma qilasiz?', [c("Ko'k choy", 'tea'), c('Qahva', 'coffee'), c('Osh', 'plov'), c('Mevalar', 'fruit'), c('Orqaga', 'back')]);
  if (a === 'back') return;
  game.state.flags.order = { id: a, left: ORDER_TIME, ready: false }; game.save();
  await say(`${ORDERS[a]} qabul qilindi. Bir necha soniyada shu stolga keltiramiz.`);
}

async function keys(ctx) {
  const { game, say } = ctx, s = game.state, holding = s.held?.id === 'keycard';
  const a = await say(holding ? `Kalitingiz qo'lingizda. ${roomNo(s.floor)}-xona.` : `${roomNo(s.floor)}-xona kaliti kerakmi?`,
    [...(holding ? [] : [c("Kalitni qo'lga olaman", 'take')]), c("Boshqa qavatga ko'chmoqchiman", 'move'), c('Orqaga', 'back')]);
  if (a === 'take') { game.setState({ hasKey: true }); game.hold('keycard'); await say('Marhamat, kalitingiz.'); }
  else if (a === 'move') {
    const floor = await ctx.pickFloor(s.floor);
    if (floor === null || floor === s.floor) return;
    game.setState({ floor, objective: 'lift' }); game.hold('keycard'); game.sound.play('ding');
    await say(`Bajarildi: endi xonangiz ${roomNo(floor)}. Kalit yangilandi.`);
  }
}

async function checkout(ctx) {
  const { game, say } = ctx, s = game.state, name = s.flags.name;
  const a = await say(`${roomNo(s.floor)}-xonani topshirasizmi? Kalit qaytarib olinadi.`, [c('Ha, chiqaman', 'yes'), c("Yo'q, yana qolaman", 'no')]);
  if (a !== 'yes') return false;
  if (s.held?.id === 'keycard') game.release();
  delete s.flags.order; delete s.flags.wifi; s.flags.checkouts = (s.flags.checkouts || 0) + 1;
  game.setState({ checkedIn: false, hasKey: false, objective: "Xayrli yo'l! Shaharni sayr qiling yoki qayta ro'yxatdan o'ting" });
  await say([`Hisob yopildi. Bizni tanlaganingiz uchun rahmat${name ? `, ${name}` : ''}!`, "Yana albatta keling. Xayrli yo'l!"]);
  return true;
}

// ---------- mehmonlar ----------
export const GUESTS = {
  dilnoza: {
    name: 'Mehmon: Dilnoza', hail: 'Assalomu alaykum!',
    async talk({ game, say }) {
      const s = game.state;
      const a = await say('Assalomu alaykum! Siz ham shu mehmonxonada turasizmi?', [c(s.checkedIn ? 'Ha, joylashdim' : "Endi ro'yxatdan o'taman", 'me'), c('Siz qayerdan keldingiz?', 'from')]);
      if (a === 'from') await say("Samarqanddan. Ertaga anjumanim bor, bugun esa ko'l bo'yida sayr qilmoqchiman.");
      else await say(s.checkedIn ? `${s.floor}-qavatdami? Zo'r! Yuqoridan shahar chiroqlari juda chiroyli ko'rinadi.` : "Qabulxonadagi Sardor juda xushmuomala. Yozuv tez bitadi, bemalol boring.");
    },
  },
  anvar: {
    name: 'Mehmon: Anvar', hail: 'Salom, birodar!',
    async talk({ game, say }) {
      const a = await say("Salom! Bu divan juda yumshoq ekan, turgim kelmayapti.", [c("Yoningizga o'tirsam bo'ladimi?", 'sit'), c('Qayerga borsam yaxshi?', 'go')]);
      if (a === 'sit') await say("Albatta! Yonimdagi joy bo'sh. «O'tirish» tugmasini bosing.");
      else await say(game.state.held?.id === 'map' ? "Qo'lingizda xarita bor ekan-ku! Ko'ldan boshlang, kechki payt juda go'zal." : "Ko'l bo'yiga boring. Qabulxonadan xarita ham olsangiz bo'ladi, eshik yonidagi javonda ham bor.");
    },
  },
  rustam: {
    name: 'Mehmon: Rustam', hail: 'Assalomu alaykum.',
    async talk({ game, say }) {
      const a = await say('Vaalaykum assalom. Taksi kutyapman, aeroportga ketyapman.', [c("Oq yo'l!", 'bye'), c('Mehmonxona yoqdimi?', 'how')]);
      if (a === 'bye') await say("Rahmat! Sizga ham yaxshi dam olish.");
      else await say(game.state.checkedIn ? "Juda! Ayniqsa oshi. Xona xizmatidan bir buyurtma qilib ko'ring." : "Juda yoqdi. Ro'yxatdan o'tsangiz, choy va osh buyurtma qilib ko'ring.");
    },
  },
  madina: {
    name: 'Mehmon: Madina', hail: 'Salom!',
    async talk({ game, say }) {
      const s = game.state;
      const a = await say("Kechirasiz, Wi-Fi parolini bilmaysizmi?", [...(s.flags.wifi && s.checkedIn ? [c(`Parol: ${wifi(s.floor).pass}`, 'tell')] : []), c("Qabulxonadan so'rang", 'ask'), c('Bilmayman', 'no')]);
      await say(a === 'tell' ? "Voy, katta rahmat! Ulandi. Siz juda yordamchi ekansiz." : a === 'ask' ? "To'g'ri aytasiz, hozir boraman. Rahmat!" : "Hechqisi yo'q. Siz ham bilib oling: Sardor aytib beradi.");
    },
  },
};
