// Do'kon oynasi: mahsulotlar, narxlari va xarid. Pul va narxlar o'yin uchun (haqiqiy savdo emas).
import './shop.css';

const G = {
  'KIYIM': ['👗 Ko\'ylak|390000', '👔 Erkaklar ko\'ylagi|260000', '🧥 Kurtka|890000', '👖 Jinsi shim|320000', '🧣 Sharf|90000', '🧢 Kepka|75000'],
  'POYABZAL': ['👟 Krossovka|690000', '👠 Tufli|540000', '👢 Etik|780000', '🥿 Mokasin|420000', '👜 Sumka|480000', '🧦 Paypoq (3 juft)|45000'],
  'ZARGARLIK': ['💍 Uzuk|2400000', '📿 Marjon|1800000', '⌚ Soat|1500000', '💎 Sirg\'a|1200000', '🪙 Tanga|900000', '🎁 Sovg\'a qutisi|60000'],
  'PARFYUMERIYA': ['🧴 Atir 50 ml|650000', '💄 Lab bo\'yog\'i|120000', '🧖 Krem|180000', '🌸 Atir suvi|420000', '🪞 Ko\'zgucha|40000', '🎁 To\'plam|990000'],
  'ELEKTRONIKA': ['📱 Smartfon|2900000', '🎧 Quloqchin|390000', '🔌 Quvvatlagich|110000', '⌚ Aqlli soat|850000', '🔋 Powerbank|230000', '🖱️ Sichqoncha|140000'],
  'SPORT': ['⚽ Futbol to\'pi|190000', '🏀 Basketbol to\'pi|230000', '🎾 Raketka|480000', '🧘 Gilamcha|130000', '🥤 Suv idishi|60000', '👕 Sport futbolka|170000'],
  'FAST FOOD': ['🍔 Burger|35000', '🍟 Fri|18000', '🍕 Pitsa bo\'lagi|22000', '🌭 Hot-dog|20000', '🍣 Sushi to\'plami|85000', '🥤 Ichimlik|12000'],
  'KINO': ['🎟️ Chipta (2D)|50000', '🎟️ Chipta (IMAX)|90000', '🍿 Popkorn|35000', '🥤 Kola|15000', '👓 3D ko\'zoynak|10000', '👨‍👩‍👧 Oilaviy chipta|150000'],
  'NONVOYXONA': ['🫓 Obi non|4000', '🥖 Baget|7000', '🥐 Kruassan|12000', '🍞 Buxanka|6000', '🥯 Patir non|9000', '🧁 Keks|10000'],
  'NON VA SUT': ['🥛 Sut 1 l|13000', '🫓 Non|4000', '🧀 Pishloq 300 g|32000', '🥣 Qatiq|9000', '🧈 Sariyog\'|24000', '🍦 Muzqaymoq|8000'],
  'DORIXONA': ['💊 Vitamin C|28000', '🩹 Plastir|6000', '🧴 Antiseptik|15000', '😷 Niqob (10 ta)|12000', '🌡️ Termometr|45000', '🌿 Damlama o\'t|18000'],
  'QAHVAXONA': ['☕ Espresso|18000', '🥛 Latte|28000', '🍵 Ko\'k choy|10000', '🍰 Cheesecake|35000', '🍪 Pechenye|9000', '🧃 Sharbat|16000'],
  'KITOBLAR': ['📕 O\'tkan kunlar|55000', '📗 Sariq devni minib|48000', '📘 Ingliz tili lug\'ati|70000', '📓 Daftar|8000', '🖊️ Ruchka to\'plami|15000', '🗺️ Toshkent xaritasi|20000'],
  'GULLAR': ['🌹 Atirgul|20000', '🌷 Lola guldasta|90000', '💐 Katta guldasta|220000', '🌻 Kungaboqar|25000', '🪴 Tuvakdagi gul|65000', '🎄 Kichik archa|130000'],
  'MARKET': ['💧 Suv 1,5 l|5000', '🍫 Shokolad|17000', '🍚 Guruch 1 kg|24000', '🥚 Tuxum (10 ta)|16000', '🧼 Sovun|7000', '🍝 Makaron|11000'],
  'SARTAROSH': ['✂️ Soch olish|60000', '🪒 Soqol olish|35000', '💈 Soch + soqol|85000', '🧴 Soch geli|40000', '🪮 Taroq|12000', '🧖 Yuz parvarishi|90000'],
  'CHOYXONA': ['🍚 Osh (1 porsiya)|38000', '🍲 Sho\'rva|30000', '🍢 Shashlik (1 six)|18000', '🥗 Achichuk|12000', '🫖 Choynak choy|8000', '🍜 Lag\'mon|32000'],
  'SHIRINLIKLAR': ['🍬 Navvot 500 g|22000', '🍯 Asal 1 kg|95000', '🥜 Holva|30000', '🍭 Obakidandon|5000', '🎂 Tort|180000', '🍫 Konfet qutisi|75000'],
  'OPTIKA': ['👓 Ko\'zoynak|350000', '🕶️ Quyosh ko\'zoynagi|240000', '🧽 Artgich|8000', '💧 Linza suyuqligi|55000', '📦 G\'ilof|25000', '🔍 Ko\'z tekshiruvi|50000'],
  'BOLALAR OLAMI': ['🧸 Ayiqcha|120000', '🚗 O\'yinchoq mashina|65000', '🧩 Pazl|45000', '⚽ To\'p|90000', '🎨 Bo\'yoqlar|35000', '🪁 Varrak|28000'],
  'SOMSAXONA': ['🥟 Go\'shtli somsa|12000', '🎃 Qovoqli somsa|8000', '🥔 Kartoshkali somsa|7000', '🥬 Ko\'k somsa|7000', '🫖 Choy|5000', '🍅 Sous|3000'],
  'MEVALAR': ['🍎 Olma 1 kg|16000', '🍇 Uzum 1 kg|28000', '🍈 Qovun|25000', '🍉 Tarvuz|30000', '🍊 Mandarin 1 kg|24000', '🌰 Yong\'oq 1 kg|80000'],
  'ATELYE': ['🧥 Palto tikish|900000', '👔 Ko\'ylak|220000', '🧵 Ta\'mirlash|40000', '👖 Shim qisqartirish|30000', '🎩 Do\'ppi|60000', '🧣 Atlas sharf|150000'],
  'BANK': ['💳 Karta ochish|0', '📱 Ilovaga ulanish|0', '🧾 Ko\'chirma|5000', '🔒 Seyf (1 oy)|100000', '🪙 Esdalik tangasi|250000', '📄 Ma\'lumotnoma|15000'],
};
const sum = (v) => v.toLocaleString('ru-RU') + " so'm";

export function createShop(game) {
  const { el } = game.ui;
  const box = el('dialog', 'shop', document.body);
  const head = el('div', 'shop-head', box), title = el('h2', '', head), money = el('b', '', head), x = el('button', 'shop-x', head, '✕');
  const list = el('div', 'shop-list', box), foot = el('div', 'shop-foot', box), info = el('span', '', foot), buy = el('button', 'shop-buy', foot, 'Sotib olish');
  x.type = buy.type = 'button'; x.setAttribute('aria-label', 'Yopish'); x.onclick = () => box.close();
  let pick = null;
  const wallet = () => game.state.flags.money ?? 3000000;
  const show = () => {
    money.textContent = 'Hamyon: ' + sum(wallet());
    info.textContent = pick ? `${pick.name} — ${sum(pick.price)}` : "Mahsulotni tanlang (o'yin narxlari)";
    buy.disabled = !pick || pick.price > wallet();
    if (pick && pick.price > wallet()) info.textContent += ' · pul yetmaydi';
  };
  buy.onclick = () => {
    if (!pick || pick.price > wallet()) return;
    game.setState({ flags: { ...game.state.flags, money: wallet() - pick.price, bought: (game.state.flags.bought || 0) + 1 } });
    game.sound.play('pickup'); game.host.toast(`${pick.name} olindi · xaridlar: ${game.state.flags.bought}`); show();
  };
  return {
    open(name) {
      title.textContent = name; list.textContent = ''; pick = null;
      for (const row of G[name] || G.MARKET) {
        const [label, price] = row.split('|'), at = label.indexOf(' '), item = { name: label.slice(at + 1), price: +price };
        const b = el('button', 'shop-item', list); b.type = 'button'; el('i', '', b, label.slice(0, at)); el('span', '', b, item.name); el('b', '', b, sum(item.price));
        b.onclick = () => { pick = item; for (const o of list.children) o.classList.toggle('on', o === b); show(); };
      }
      show(); box.showModal();
    },
    dispose() { box.remove(); },
  };
}
