import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { ChannelDot, Logo, LogoFull, go, useToast } from "../components/ui";
import { api, tgWebAppAuth } from "../lib/api";
import { tgApp } from "../lib/telegram";
import { SAMPLE_PHOTOS } from "../lib/seed";
import { HeroBackdrop } from "./HeroBackdrop";
import type { ChannelId } from "../lib/types";

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

const scrollTo = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

const CHANNELS: { id: ChannelId; name: string; how: string }[] = [
  { id: "uzum", name: "Uzum Market", how: "Narx · qoldiq · buyurtmalar" },
  { id: "wildberries", name: "Wildberries", how: "Karta · narx · qoldiq · statistika" },
  { id: "yandex", name: "Yandex Market", how: "Katalog · narx · qoldiq · buyurtmalar" },
  { id: "telegram", name: "Telegram", how: "Kanalga post" },
  { id: "website", name: "Veb-sayt", how: "Imzolangan webhook" },
  { id: "olx", name: "OLX", how: "Tayyor e’lon paketi" },
];

const STEPS = [
  ["upload", "Yuklang", "Excel/CSV yoki qo‘lda — nom, SKU, shtrix-kod, narx, qoldiq va rasmlar bitta kartada."],
  ["sparkles", "AI tayyorlaydi", "Bir marta o‘z so‘zingiz bilan yozing — AI har platformaga mos nom, tavsif, post va 12 tilgacha tarjima tayyorlaydi; rasmlar kerakli o‘lchamda."],
  ["send", "Hammasiga joylang", "Bir tugma — barcha marketpleys va Telegramga. Sotuv bo‘lsa, qoldiq hamma joyda yangilanadi."],
] as const;

/** Pain → solution. Every "after" line describes what the product really does today. */
const PAINS: { ic: string; pain: string; fix: string; d: string }[] = [
  { ic: "layers", pain: "5 ta kabinet, 5 ta parol, 5 xil qoida", fix: "Hammasi bitta oynada",
    d: "Uzum, Wildberries, Yandex Market, OLX va Telegram — bitta katalog, bitta tugma. Har platformaga alohida kirib, bir xil ishni qayta-qayta qilmaysiz." },
  { ic: "sparkles", pain: "Har platformaga matnni qaytadan yozish", fix: "AI yordamchi bir zumda moslaydi",
    d: "Mahsulot haqida o‘z so‘zingiz bilan bir marta yozasiz — AI har platforma qoidasiga mos nom, qisqa va to‘liq tavsif, xususiyatlar va Telegram postini tayyorlaydi." },
  { ic: "globe", pain: "Ruscha tavsif uchun tarjimon izlash", fix: "12 tilga professional tarjima",
    d: "O‘zbekcha va ruscha matn avtomatik. Kerak bo‘lsa ingliz, qozoq, qirg‘iz, tojik, turk, xitoy, arab, nemis, koreys va kirill yozuviga ham bir bosishda." },
  { ic: "warehouse", pain: "Bir joyda sotilib, boshqa joyda “bor” turib qolishi", fix: "Qoldiq hamma joyda bir xil",
    d: "Markaziy ombor: bitta kanalda sotilsa, qoldiq qolgan barcha kanallarda avtomatik kamayadi. Yo‘q tovarni sotib, mijozdan uzr so‘rash — o‘tmishda qoladi." },
  { ic: "image", pain: "Rasm o‘lchami mos kelmay, kartochka rad etiladi", fix: "Har platforma o‘lchamida rasm",
    d: "Bitta suratdan Uzum 3:4, Wildberries, Yandex, OLX va Telegram uchun kerakli o‘lchamdagi toza, oq fonli, markazlangan rasmlar — yuklab olishga tayyor." },
  { ic: "alert", pain: "Belgi limitidan oshib, moderatsiyadan o‘tmaslik", fix: "Limitlar oldindan nazoratda",
    d: "Har maydon yonida belgilar hisoblagichi: nom, qisqa tavsif va SEO limitlari ko‘rinib turadi. Xato joylashdan oldin ko‘rinadi, keyin emas." },
  { ic: "cart", pain: "Buyurtmalar telefon, Telegram va kabinetlarda sochilib yotadi", fix: "Barcha buyurtmalar bitta ro‘yxatda",
    d: "Marketpleys, sayt, Telegram va qo‘ng‘iroq orqali kelgan buyurtmalar bir joyda — holati, mijozi va summasi bilan. Hech biri esdan chiqmaydi." },
  { ic: "chart", pain: "Qaysi kanal foyda keltirayotganini bilmaslik", fix: "Aniq raqamlar, taxmin emas",
    d: "Kanal bo‘yicha daromad, eng ko‘p sotilgan mahsulotlar, marja va kam qolgan tovarlar — qaror qabul qilish uchun hammasi bitta sahifada." },
];

/** Illustrative time comparison for one product on five platforms (typical manual workflow). */
const TIME_ROWS: [string, string, string][] = [
  ["Har platformaga tavsif yozish", "40 daq", "30 soniya"],
  ["Ruschaga tarjima qilish", "20 daq", "Avtomatik"],
  ["Rasmlarni o‘lchamga keltirish", "20 daq", "Avtomatik"],
  ["Kabinetlarga kiritib chiqish", "30 daq", "~5 daq"],
  ["Qoldiq va narxni har kuni tekshirish", "30 daq / kun", "Avtomatik"],
];

const WHY: [string, string, string][] = [
  ["6", "kanal", "bitta katalogdan boshqariladi"],
  ["12", "til", "AI tarjima va moslashtirish"],
  ["15", "daqiqa", "oralig‘ida buyurtma va qoldiq o‘zi yangilanadi"],
  ["0", "o‘ylab topilgan fakt", "AI faqat siz bergan ma’lumotdan yozadi"],
];

const PLANS = [
  { name: "Start", price: 19, desc: "Kichik sotuvchilar", items: ["300 tagacha mahsulot", "3 ta kanal", "AI kontent", "Excel/CSV import"] },
  { name: "Business", price: 49, desc: "O‘sayotgan bizneslar", items: ["3 000 tagacha mahsulot", "Barcha kanallar", "UZ · RU · EN tarjimalar", "Narx va qoldiq sinxronizatsiyasi"], hl: true },
  { name: "Enterprise", price: 149, desc: "Distribyutorlar", items: ["Katta katalog", "ERP webhook", "Jamoa va rollar", "Ustuvor yordam"] },
];

const FAQ = [
  ["Uzum, Wildberries va Yandex Market’ga qanday ulanadi?", "Sotuvchi kabinetingizdan API kalitni olib, “Kanallar” bo‘limiga kiritasiz. Kalit tekshiriladi va serverda shifrlangan holda saqlanadi. Wildberries va Yandex Market’da kartani Impro’dan yaratish mumkin; Uzum Open API karta yaratmaydi — kartani Uzum kabinetida yaratasiz, Impro uni shtrix-kod orqali topib, narx, qoldiq va buyurtmalarni boshqaradi."],
  ["Analitika qayerdan olinadi?", "Marketpleyslardagi buyurtmalar ularning rasmiy API’si orqali import qilinadi va katalogdagi mahsulotlarga SKU yoki shtrix-kod bo‘yicha bog‘lanadi. Har bir sotuv markaziy qoldiqni kamaytiradi va boshqa kanallarga sinxronlanadi."],
  ["Uzum uchun kartochkani kim yaratadi?", "Uzum’ning rasmiy API’si kartochka yaratishga ruxsat bermaydi, shuning uchun Impro sizga tayyor “Uzum paketi”ni beradi: UZ va RU nom, qisqa va to‘liq tavsif, xususiyatlar va 3:4 rasm. Har birini bir bosishda nusxalab, kabinetga qo‘yasiz — 5 daqiqalik ish. Shundan keyin narx, qoldiq va buyurtmalar shtrix-kod orqali avtomatik boshqariladi."],
  ["Qancha vaqt tejayman?", "Odatda bitta mahsulotni 5 ta platformaga qo‘lda joylash 1,5–2 soat oladi: matn yozish, tarjima, rasm o‘lchami, har kabinetga kiritish. Impro bilan bu 10 daqiqa atrofida. Har kungi qoldiq va narx tekshiruvi esa umuman kerak bo‘lmaydi."],
  ["AI mahsulot ma’lumotini o‘zgartirib yubormaydimi?", "Yo‘q. AI faqat kartadagi tasdiqlangan faktlardan foydalanadi, yangi xususiyat o‘ylab topmaydi. Har bir matnni joylashdan oldin ko‘rib chiqasiz."],
  ["Narxlar yakuniymi?", "Yo‘q — bular taklif etilayotgan beta narxlari. Hozir ro‘yxatdan o‘tish bepul."],
];

export function Landing() {
  useReveal();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState({ name: "", company: "", phone: "", segment: "Marketpleys sotuvchisi" });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2 || form.phone.replace(/\D/g, "").length < 7) {
      toast("Ism va to‘g‘ri telefon raqamini kiriting", "warning");
      return;
    }
    setSending(true);
    try {
      await api("/api/waitlist", { body: form });
      setSent(true);
      toast("Ariza qabul qilindi. Rahmat!");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Yuborib bo‘lmadi", "warning");
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menu]);

  // Telegram Mini App: a user who already has a workspace goes straight in; new users see the site first.
  useEffect(() => {
    const tg = tgApp();
    if (!tg) return;
    tgWebAppAuth(tg.initData).then((r) => { if (r.loggedIn) go("/app"); }).catch(() => {});
  }, []);

  // The sticky mobile CTA appears only after the hero's own buttons scroll away.
  const [barOn, setBarOn] = useState(false);
  useEffect(() => {
    const on = () => setBarOn(window.scrollY > 560);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <div className="lp x-lp">
      <nav className="lp-nav">
        <div className="container">
          <a href="#/"><Logo /></a>
          <div className="lp-links">
            <a href="#/" onClick={scrollTo("why")}>Afzalliklar</a>
            <a href="#/" onClick={scrollTo("how")}>Qanday ishlaydi</a>
            <a href="#/" onClick={scrollTo("features")}>Imkoniyatlar</a>
            <a href="#/" onClick={scrollTo("pricing")}>Narxlar</a>
            <a href="#/" onClick={scrollTo("faq")}>Savollar</a>
          </div>
          <div className="spacer" />
          <a className="btn btn-dark-ghost hide-sm" href="#/login">Kirish</a>
          <a className="btn btn-primary hide-sm" href="#/signup">Bepul boshlash</a>
          <a className="lp-nav-in only-sm" href="#/login">Kirish</a>
          <button className={`menu-btn ${menu ? "on" : ""}`} onClick={() => setMenu((m) => !m)} aria-label={menu ? "Menyuni yopish" : "Menyu"} aria-expanded={menu}><Icon name={menu ? "x" : "menu"} size={22} /></button>
        </div>
      </nav>

      {menu && (
        <div className="lp-sheet" onClick={() => setMenu(false)}>
          <div className="lp-sheet-p" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Menyu">
            <div className="lp-sheet-grid">
              {([
                ["why", "zap", "Afzalliklar", "Vaqt va pul tejash"],
                ["features", "sparkles", "Imkoniyatlar", "AI, ombor, tahlil"],
                ["pricing", "chart", "Narxlar", "$19 dan"],
                ["faq", "bell", "Savollar", "Ko‘p so‘raladi"],
              ] as const).map(([id, ic, t, d]) => (
                <a key={id} href="#/" className="lp-sheet-i" onClick={(e) => { setMenu(false); scrollTo(id)(e); }}>
                  <span><Icon name={ic} size={18} /></span>
                  <b>{t}</b><small>{d}</small>
                </a>
              ))}
            </div>
            <a className="lp-sheet-demo" href="#/demo/dashboard" onClick={() => setMenu(false)}>
              <span><Icon name="play" size={18} /></span>
              <div><b>Demoni ko‘rish</b><small>Ro‘yxatdan o‘tmasdan, namuna ma’lumotlar bilan</small></div>
              <Icon name="arrow" size={16} />
            </a>
            <div className="lp-sheet-ch">{CHANNELS.map((c) => <ChannelDot key={c.id} ch={c} size={28} />)}<small>6 ta kanal · bitta katalog</small></div>
            <div className="lp-sheet-cta">
              <a className="btn btn-dark-ghost" href="#/login" onClick={() => setMenu(false)}>Kirish</a>
              <a className="btn btn-primary" href="#/signup" onClick={() => setMenu(false)}>Bepul boshlash <Icon name="arrow" size={16} /></a>
            </div>
          </div>
        </div>
      )}

      {/* 1 · HERO */}
      <header className="hero x-hero">
        <HeroBackdrop />
        <div className="container">
          <div>
            <p className="x-pill"><span className="x-live" /> Uzum · WB · Yandex · OLX · Telegram</p>
            <h1>
              Bir marta yuklang.<br />
              <span className="grad-text">Hamma joyda soting.</span>
            </h1>
            <p className="lead">Mahsulot haqida bir marta yozing — Impro AI uni Uzum, Wildberries, Yandex, OLX va Telegramga har birining qoidasiga moslab tayyorlaydi, tarjima qiladi, rasmlarni o‘lchamga keltiradi, qoldiq va buyurtmalarni bitta joyda boshqaradi.</p>
            <div className="hero-cta">
              <a className="btn btn-primary btn-lg" href="#/signup">Bepul boshlash <Icon name="arrow" size={16} /></a>
              <a className="btn btn-dark-ghost btn-lg" href="#/demo/dashboard"><Icon name="play" size={16} /> Demoni ko‘rish</a>
            </div>
            <p className="hero-note"><Icon name="check" size={14} /> Karta talab qilinmaydi <span>·</span> <Icon name="check" size={14} /> 2 daqiqada ishga tushadi</p>
          </div>
          <HeroVisual />
        </div>
      </header>

      {/* 2 · CHANNEL STRIP */}
      <section className="x-strip">
        <div className="container">
          <p>Rasmiy API’lar orqali ishlaydi</p>
          <div className="x-logos">
            {CHANNELS.map((c) => (
              <div key={c.id} className="x-logo" title={c.how}>
                <ChannelDot ch={c} size={36} />
                <span>{c.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2b · PROBLEMS → SOLUTIONS */}
      <section className="x-sec lp-white" id="why">
        <div className="container">
          <div className="x-head reveal">
            <span className="x-eyebrow">Tanish muammolar?</span>
            <h2>Sotuvchining kundalik bosh og‘rig‘i — <span className="grad-text">endi Impro’ning ishi</span></h2>
            <p>Ko‘p kanalda sotish — ko‘p imkoniyat. Lekin har biriga alohida vaqt, alohida qoida va alohida xato. Impro shu tartibsizlikni bitta tizimga aylantiradi.</p>
          </div>
          <div className="x-pains">
            {PAINS.map((p, i) => (
              <div key={p.fix} className="x-pain reveal" style={{ transitionDelay: `${(i % 4) * 60}ms` }}>
                <div className="x-pain-top"><span className="x-pain-x"><Icon name="x" size={12} /></span><s>{p.pain}</s></div>
                <div className="x-pain-fix"><span className="x-pain-ic"><Icon name={p.ic} size={18} /></span><h3>{p.fix}</h3></div>
                <p>{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3 · HOW */}
      <section className="x-sec lp-light" id="how">
        <div className="container">
          <div className="x-head reveal">
            <h2>Uch qadam — va mahsulot hamma joyda</h2>
            <p>Har bir platformaga alohida kirib, bir xil ishni qayta-qayta qilish shart emas.</p>
          </div>
          <div className="x-steps">
            {STEPS.map(([ic, t, d], i) => (
              <div key={t} className="x-step reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                <div className="x-step-n">{i + 1}</div>
                <div className="x-step-ic"><Icon name={ic} /></div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 · FEATURES (bento) */}
      <section className="x-sec lp-white" id="features">
        <div className="container">
          <div className="x-head reveal">
            <h2>Savdo uchun kerakli hamma narsa — bitta oynada</h2>
          </div>
          <div className="x-bento">
            <a className="x-card x-span2 reveal" href="#/demo/channels">
              <div>
                <h3>Marketpleyslar bilan haqiqiy integratsiya</h3>
                <p>Wildberries va Yandex Market’da karta yaratish, Uzum’da narx va FBS qoldiqni boshqarish, buyurtmalarni analitikaga olish.</p>
              </div>
              <div className="x-chan-list">
                {CHANNELS.slice(0, 3).map((c) => (
                  <div key={c.id} className="x-chan-row"><ChannelDot ch={c} size={30} /><b>{c.name}</b><span>{c.how}</span></div>
                ))}
              </div>
            </a>
            <a className="x-card reveal" href="#/demo/assistant">
              <h3>AI yordamchi</h3>
              <p>Bir marta yozing — har platformaga mos matn, 12 tilga tarjima va professional rasmlar.</p>
              <div className="x-ai">
                <img src={SAMPLE_PHOTOS[3]} alt="" loading="lazy" />
                <div><b>Tonik niacinamid bilan</b><span>Teri rangini tekislashga yordam beruvchi yengil tonik…</span></div>
              </div>
            </a>
            <a className="x-card reveal" href="#/demo/products">
              <h3>Yagona katalog</h3>
              <p>SKU, EAN-13 tekshiruvi, rasmlar, kanal atributlari, Excel import.</p>
              <div className="x-thumbs">{SAMPLE_PHOTOS.slice(4, 8).map((u) => <img key={u} src={u} alt="" loading="lazy" />)}</div>
            </a>
            <a className="x-card reveal" href="#/demo/inventory">
              <h3>Aqlli ombor</h3>
              <p>Bitta joyda sotilsa — qoldiq hamma kanalda kamayadi.</p>
              <div className="x-bars">{[82, 64, 40, 18].map((v, i) => <div key={i}><span style={{ width: `${v}%`, background: i === 3 ? "#f59e0b" : undefined }} /></div>)}</div>
            </a>
            <a className="x-card reveal" href="#/demo/analytics">
              <h3>Analitika</h3>
              <p>Kanal bo‘yicha daromad, top mahsulotlar va foyda.</p>
              <svg className="x-spark" viewBox="0 0 200 60" preserveAspectRatio="none"><path d="M0 48 L25 40 L50 44 L75 28 L100 32 L125 18 L150 22 L175 8 L200 12" fill="none" stroke="#3478f6" strokeWidth="3" strokeLinejoin="round" /></svg>
            </a>
          </div>
        </div>
      </section>

      {/* 4b · TIME SAVED */}
      <section className="x-sec lp-light" id="time">
        <div className="container x-time-grid">
          <div className="x-head reveal">
            <span className="x-eyebrow">Vaqt — eng qimmat resurs</span>
            <h2>Bir mahsulot, 5 ta platforma: <span className="grad-text">2 soat o‘rniga 10 daqiqa</span></h2>
            <p>Bo‘shagan vaqtni yangi mahsulot topishga, mijozlar bilan ishlashga yoki dam olishga sarflang. 50 ta mahsulotli katalogni joylashda bu — 90 soatdan ortiq tejalgan vaqt, ustiga har kungi yarim soatlik tekshiruv ham yo‘qoladi.</p>
            <div className="x-why">
              {WHY.map(([n, u, d]) => (
                <div key={u}><b>{n}<small> {u}</small></b><span>{d}</span></div>
              ))}
            </div>
          </div>
          <div className="x-time reveal">
            <div className="x-time-h"><span>Vazifa</span><span>Qo‘lda</span><span>Impro bilan</span></div>
            {TIME_ROWS.map(([t, a, b]) => (
              <div key={t} className="x-time-r"><span>{t}</span><s>{a}</s><b><Icon name="check" size={14} />{b}</b></div>
            ))}
            <div className="x-time-t"><span>Jami bir mahsulotga</span><s>~2 soat</s><b>~10 daqiqa</b></div>
            <small>Taxminiy hisob: odatiy sotuvchining qo‘lda bajaradigan ishlari asosida. Natija katalog va platformalarga qarab farq qiladi.</small>
          </div>
        </div>
      </section>

      {/* 5 · PRICING */}
      <section className="x-sec" id="pricing">
        <div className="container">
          <div className="x-head reveal">
            <h2>Oddiy narxlar</h2>
            <p>Beta davrida ro‘yxatdan o‘tish bepul. Quyidagilar — taklif etilayotgan narxlar.</p>
          </div>
          <div className="x-plans">
            {PLANS.map((p) => (
              <div key={p.name} className={`price-card reveal ${p.hl ? "hl" : ""}`}>
                <div className="row" style={{ justifyContent: "space-between" }}><b style={{ fontSize: 18 }}>{p.name}</b>{p.hl && <span className="badge b-blue plain">Tavsiya</span>}</div>
                <p style={{ color: "#a9b6cc", fontSize: 14 }}>{p.desc}</p>
                <div className="amt">${p.price}<small> / oy</small></div>
                <ul>{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
                <a className={`btn ${p.hl ? "btn-primary" : "btn-dark-ghost"}`} style={{ marginTop: "auto" }} href="#/signup">Boshlash</a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6 · FAQ + CONTACT */}
      <section className="x-sec x-last" id="faq">
        <div className="container x-faq-grid">
          <div className="reveal">
            <h2 className="x-h2">Ko‘p beriladigan savollar</h2>
            <div className="faq">
              {FAQ.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
          <form className="xc reveal" onSubmit={submit} id="contact">
            {sent ? (
              <div className="xc-done">
                <span className="xc-ok"><Icon name="check" size={28} /></span>
                <b>Ariza qabul qilindi</b>
                <p>Tez orada siz bilan bog‘lanamiz. Shu vaqtgacha <a href="#/signup">bepul hisob yarating</a> — 1 daqiqa.</p>
              </div>
            ) : (
              <>
                <span className="xc-tag"><Icon name="zap" size={14} /> Bepul ulash yordami</span>
                <h3>Kanallarni birga ulaymiz</h3>
                <p className="xc-sub">Raqamingizni qoldiring — Uzum, Wildberries, Yandex, OLX va Telegram botni sozlashda yordam beramiz.</p>
                <div className="xc-row">
                  <label className="xc-f"><Icon name="user" size={17} /><input placeholder="Ismingiz" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Ism" autoComplete="name" /></label>
                  <label className="xc-f"><Icon name="building" size={17} /><input placeholder="Kompaniya" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} aria-label="Kompaniya" autoComplete="organization" /></label>
                </div>
                <label className="xc-f"><Icon name="phone" size={17} /><input type="tel" inputMode="tel" placeholder="+998 90 123 45 67" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-label="Telefon" autoComplete="tel" /></label>
                <div className="xc-seg" role="radiogroup" aria-label="Faoliyat">
                  {["Marketpleys sotuvchisi", "Telegram do‘kon", "Distribyutor", "Ishlab chiqaruvchi", "Boshqa"].map((x) => (
                    <button key={x} type="button" role="radio" aria-checked={form.segment === x} className={form.segment === x ? "on" : ""} onClick={() => setForm({ ...form, segment: x })}>{x}</button>
                  ))}
                </div>
                <button className="xc-btn" type="submit" disabled={sending}>{sending ? "Yuborilmoqda…" : <>Yordam so‘rash <Icon name="arrow" size={16} /></>}</button>
                <div className="xc-trust">
                  <span><Icon name="clock" size={14} /> Tez orada javob beramiz</span>
                  <span><Icon name="lock" size={14} /> Raqamingiz uchinchi shaxsga berilmaydi</span>
                </div>
              </>
            )}
          </form>
        </div>
      </section>

      <footer className="xf">
        <div className="container">
          <div className="xf-top">
            <div className="xf-brand">
              <LogoFull className="xf-logo" />
              <p>Bir marta yuklang — hamma joyda soting. O‘zbekiston sotuvchilari uchun omnichannel savdo platformasi.</p>
              <div className="xf-chans">{CHANNELS.map((c) => <ChannelDot key={c.id} ch={c} size={26} />)}</div>
            </div>
            <div className="xf-col">
              <b>Mahsulot</b>
              <a href="#features" onClick={scrollTo("features")}>Imkoniyatlar</a>
              <a href="#pricing" onClick={scrollTo("pricing")}>Narxlar</a>
              <a href="#/demo/dashboard">Demo</a>
            </div>
            <div className="xf-col">
              <b>Hisob</b>
              <a href="#/signup">Ro‘yxatdan o‘tish</a>
              <a href="#/login">Kirish</a>
            </div>
            <div className="xf-col">
              <b>Yordam</b>
              <a href="#faq" onClick={scrollTo("faq")}>Savollar</a>
              <a href="#contact" onClick={scrollTo("contact")}>Ulash yordami</a>
            </div>
          </div>
          <div className="xf-bot">
            <span>© 2026 Impro AI</span>
            <span>Namuna mahsulot suratlari: Unsplash · Marketpleys nomlari va belgilari tegishli egalariga tegishli</span>
          </div>
        </div>
      </footer>
      <div className={`lp-mbar ${barOn ? "on" : ""}`} role="navigation" aria-label="Tezkor tugmalar" aria-hidden={!barOn}>
        <div className="lp-mbar-t"><b>Impro AI</b><small>Bepul · karta shart emas</small></div>
        <a className="btn btn-primary" href="#/signup" tabIndex={barOn ? 0 : -1}>Boshlash <Icon name="arrow" size={16} /></a>
      </div>
    </div>
  );
}

function HeroVisual() {
  const chans: ChannelId[] = ["uzum", "wildberries", "yandex", "olx", "telegram"];
  return (
    <div className="x-hv">
      <div className="x-hv-card x-hv-main">
        <img src={SAMPLE_PHOTOS[0]} alt="Namlantiruvchi yuz kremi" />
        <div className="x-hv-body">
          <small>LUM-1001 · 4780010000004</small>
          <b>Namlantiruvchi yuz kremi 50 ml</b>
          <div className="x-hv-price">89 000 so‘m <span>· 120 dona</span></div>
          <div className="x-hv-chans">
            {chans.map((c, i) => (
              <div key={c} className="x-hv-chan">
                <ChannelDot ch={{ id: c }} size={26} />
                <span className={i < 4 ? "ok" : "wait"}>{i < 4 ? "Joylandi" : "Navbatda"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="x-hv-card x-hv-float x-hv-a">
        <Icon name="sparkles" size={16} />
        <div><b>AI matn tayyor</b><small>UZ · RU · EN</small></div>
      </div>
      <div className="x-hv-card x-hv-float x-hv-b">
        <Icon name="cart" size={16} />
        <div><b>Yangi buyurtma · Uzum</b><small>Qoldiq hamma kanalda yangilandi</small></div>
      </div>
    </div>
  );
}
