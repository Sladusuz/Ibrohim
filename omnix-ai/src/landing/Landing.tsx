import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { Logo, useToast } from "../components/ui";
import { api } from "../lib/api";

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

const NODES = [
  { label: "Telegram", a: -90 },
  { label: "Instagram", a: -30 },
  { label: "Uzum Market", a: 30 },
  { label: "Veb-sayt", a: 90 },
  { label: "Yandex Market", a: 150, planned: true },
  { label: "OLX", a: 210, planned: true },
];

function Hub({ nodes = NODES, core = "OMNIX", sub = "AI HUB" }: { nodes?: { label: string; a: number; planned?: boolean }[]; core?: string; sub?: string }) {
  const R = 40;
  return (
    <div className="hub" aria-label="OMNIX AI markaziy hub savdo kanallariga ulangan">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} fill="none" stroke="#3478F6" strokeOpacity=".3" strokeWidth=".3" strokeDasharray="1 1.6" />
        <circle cx="50" cy="50" r="27" fill="none" stroke="#10B981" strokeOpacity=".28" strokeWidth=".3" />
        {nodes.map((n, i) => {
          const x = 50 + R * Math.cos((n.a * Math.PI) / 180);
          const y = 50 + R * Math.sin((n.a * Math.PI) / 180);
          return (
            <g key={i}>
              <line x1="50" y1="50" x2={x} y2={y} stroke="#6EA1FF" strokeOpacity=".5" strokeWidth=".35" strokeDasharray={n.planned ? "1 1" : undefined} />
              {!n.planned && (
                <circle r=".9" fill="#34D399">
                  <animateMotion dur={`${2.6 + i * 0.3}s`} repeatCount="indefinite" path={`M50,50 L${x},${y}`} />
                </circle>
              )}
            </g>
          );
        })}
      </svg>
      <div className="hub-core">
        <div>
          <b>{core}</b>
          <small>{sub}</small>
        </div>
      </div>
      {nodes.map((n, i) => (
        <div key={i} className={`hub-node ${n.planned ? "planned" : ""}`} style={{ left: `${50 + R * Math.cos((n.a * Math.PI) / 180)}%`, top: `${50 + R * Math.sin((n.a * Math.PI) / 180)}%`, animationDelay: `${i * 0.6}s` }}>
          <i />
          {n.label}
        </div>
      ))}
    </div>
  );
}

const PROBLEMS = [
  ["upload", "Qo‘lda yuklash", "Har bir platformaga mahsulot alohida kiritiladi."],
  ["edit", "Takroriy tavsiflar", "Bir xil matn har kanal uchun qayta yoziladi."],
  ["image", "Turli rasm talablari", "O‘lcham, format va fon har platformada boshqacha."],
  ["refresh", "Narxlarni qo‘lda yangilash", "Bitta o‘zgarish — har kanalda alohida ish."],
  ["alert", "Qoldiqdagi tafovutlar", "Sotilgan mahsulot boshqa kanalda hali ko‘rinib turadi."],
  ["chart", "Tarqoq tahlil", "Savdo natijalari bitta joyda ko‘rinmaydi."],
];

const STEPS = [
  ["Mahsulot ma’lumotlarini yuklash", "Excel/CSV, qo‘lda yoki ERP orqali."],
  ["AI yordamida kontent tayyorlash", "Tavsif, post, tarjima va rasm moslash."],
  ["Savdo kanallarini tanlash", "Har kanal uchun narx, qoldiq va atributlar."],
  ["API orqali joylashtirish yoki tasdiqlash uchun tayyorlash", "Rasmiy API yoki tayyor paket orqali."],
  ["Natijalarni kuzatish va boshqarish", "Holat, buyurtma va savdo bitta panelda."],
];

const FEATURES = [
  ["box", "Aqlli mahsulot katalogi", "Nomi, SKU, shtrix-kod, brend, kategoriya, narx, qoldiq, rasmlar va kanalga xos atributlar — yagona kartada. Excel/CSV ommaviy import.", "/demo/products"],
  ["sparkles", "AI kontent studiyasi", "Marketpleys tavsifi, Instagram caption, Telegram post, SEO va UZ · RU · EN tarjimalar. Rasm o‘lchamini moslash va fon tozalash.", "/demo/studio"],
  ["share", "Omnikanal tarqatish", "Rasmiy API mavjud kanallarga avtomatik joylash, qolganlari uchun tayyor paket — integratsiya darajasi ochiq ko‘rsatiladi.", "/demo/channels"],
  ["warehouse", "Aqlli ombor", "Markaziy qoldiq, kanal bo‘yicha taqsimlash, narx sinxronizatsiyasi va kam qoldiq bildirishnomalari.", "/demo/inventory"],
  ["cart", "Buyurtmalar", "Barcha kanallardan buyurtmalar bitta ro‘yxatda; har sotuv qoldiqni hamma joyda yangilaydi.", "/demo/orders"],
  ["chart", "Biznes tahlili", "Kanal bo‘yicha daromad, eng ko‘p sotilganlar, buyurtmalar hajmi, foyda taxmini va zaxira aylanmasi.", "/demo/analytics"],
];

const AUDIENCE = [
  ["store", "Marketpleys sotuvchilari", "Bir nechta marketpleysda katalog va narxlarni boshqarish."],
  ["truck", "Ulgurji savdogarlar", "Katta assortimentni tez yuklash va yangilash."],
  ["cart", "Chakana do‘konlar", "Do‘kon, sayt va ijtimoiy tarmoqlarni birlashtirish."],
  ["layers", "Distribyutorlar", "Brendlar katalogi va qoldiqni kanallar bo‘yicha taqsimlash."],
  ["factory", "Mahalliy ishlab chiqaruvchilar", "To‘g‘ridan-to‘g‘ri onlayn savdoga chiqish."],
  ["megaphone", "SMM agentliklar", "Bir nechta mijoz uchun kontentni tezkor tayyorlash."],
];

const CMP_COLS = ["Qo‘lda ish", "PIM dasturlari", "SMM vositalari", "Marketpleys dasturlari", "OMNIX AI"];
const CMP_ROWS: [string, string[]][] = [
  ["Mahalliy marketpleys integratsiyalari", ["Yo‘q", "Odatda yo‘q", "Yo‘q", "Qisman", "Rejada"]],
  ["Ko‘p tilli AI (UZ · RU · EN)", ["Yo‘q", "Qisman", "Qisman", "Odatda yo‘q", "Rejada"]],
  ["Markaziy katalog", ["Yo‘q", "Bor", "Yo‘q", "Qisman", "Rejada"]],
  ["Kontent avtomatlashtirish", ["Yo‘q", "Qisman", "Bor", "Odatda yo‘q", "Rejada"]],
  ["ERP bilan ulanish", ["Yo‘q", "Bor", "Yo‘q", "Qisman", "Rejada"]],
  ["Yagona savdo boshqaruvi", ["Yo‘q", "Qisman", "Yo‘q", "Qisman", "Rejada"]],
];

const PLANS = [
  { name: "START", price: 19, desc: "Kichik sotuvchilar uchun", items: ["300 tagacha mahsulot", "3 ta savdo kanali", "Bazaviy AI kontent", "Excel/CSV import"] },
  { name: "BUSINESS", price: 49, desc: "O‘sib borayotgan bizneslar uchun", items: ["3 000 tagacha mahsulot", "Barcha mavjud kanallar", "AI studiya va UZ · RU · EN tarjimalar", "Qoldiq va narx sinxronizatsiyasi"], hl: true },
  { name: "ENTERPRISE", price: 149, desc: "Distribyutor va yirik sotuvchilar uchun", items: ["Kengaytirilgan katalog hajmi", "ERP ulanishi", "Rollar va ruxsatlar (RBAC)", "Ustuvor qo‘llab-quvvatlash"] },
];

const SCEN = [
  { c: 100, v: 4900 },
  { c: 500, v: 24500 },
  { c: 1000, v: 49000 },
  { c: 5000, v: 245000 },
];

const PHASES = [
  ["API validatsiyasi va mahsulot dizayni", "Kanal API’larini tekshirish, UX"],
  ["Markaziy katalog va dashboard", "PIM yadrosi, import"],
  ["Veb-sayt va Telegram integratsiyasi", "Birinchi avtomatik kanallar"],
  ["Instagram va AI kontent studiyasi", "Meta Graph API, Workers AI"],
  ["Uzum Market sinxronizatsiyasi", "Sotuvchi API ruxsatidan so‘ng"],
  ["Pilot: kosmetika distribyutori", "Hamkor aniqlanadi"],
];

const FAQ = [
  ["OMNIX AI hozir ishlaydimi?", "Ha, beta bosqichida. Ro‘yxatdan o‘tib, o‘z katalogingizni yuritishingiz, AI bilan kontent yaratishingiz va Telegram, veb-sayt (webhook), Facebook hamda Instagram’ga o‘z kalitlaringiz bilan haqiqiy joylashingiz mumkin. Demo bo‘limi esa ro‘yxatdan o‘tmasdan namuna ma’lumotlarda ishlaydi."],
  ["Qaysi kanallar to‘liq avtomatik?", "Hozir: Telegram (Bot API), veb-sayt (imzolangan webhook), Facebook sahifa va Instagram Business (Meta Graph API). Uzum Market va OLX uchun yordamchi joylashtirish — tayyor eksport paketi; Yandex Market — eksport fayli. Ularning to‘g‘ridan-to‘g‘ri API’si rasmiy ruxsatdan so‘ng qo‘shiladi."],
  ["AI mahsulot ma’lumotlarini o‘zgartirib yubormaydimi?", "AI faqat mahsulot kartasidagi tasdiqlangan ma’lumotlardan foydalanadi, asl qadoq va rasmni o‘zgartirmaydi. Har bir matn joylashdan oldin ko‘rib chiqilishi va tasdiqlanishi mumkin."],
  ["Ma’lumotlar xavfsizligi qanday ta’minlanadi?", "Kanal kirish kalitlari shifrlangan holda saqlanadi, jamoa a’zolari uchun rollar asosida ruxsatlar (RBAC) qo‘llanadi, barcha ulanishlar HTTPS orqali."],
  ["Narxlar yakuniymi?", "Yo‘q. START $19, BUSINESS $49 va ENTERPRISE $149 — taklif etilayotgan narxlar bo‘lib, bozor validatsiyasidan so‘ng o‘zgarishi mumkin."],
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

  const maxScen = SCEN[SCEN.length - 1].v;

  return (
    <div className="lp">
      <nav className="lp-nav">
        <div className="container">
          <a href="#/"><Logo /></a>
          <div className={`lp-links ${menu ? "open" : ""}`} onClick={() => setMenu(false)}>
            <a href="#/#features" onClick={(e) => { e.preventDefault(); document.getElementById("features")?.scrollIntoView(); }}>Imkoniyatlar</a>
            <a href="#/#channels" onClick={(e) => { e.preventDefault(); document.getElementById("channels")?.scrollIntoView(); }}>Kanallar</a>
            <a href="#/#pricing" onClick={(e) => { e.preventDefault(); document.getElementById("pricing")?.scrollIntoView(); }}>Narxlar</a>
            <a href="#/#roadmap" onClick={(e) => { e.preventDefault(); document.getElementById("roadmap")?.scrollIntoView(); }}>Yo‘l xaritasi</a>
            <a href="#/#faq" onClick={(e) => { e.preventDefault(); document.getElementById("faq")?.scrollIntoView(); }}>Savollar</a>
            <a className="only-sm" href="#/demo/dashboard">Demo</a>
            <a className="only-sm" href="#/login">Kirish</a>
            <a className="only-sm" href="#/signup">Ro‘yxatdan o‘tish</a>
          </div>
          <div className="spacer" />
          <a className="btn btn-dark-ghost hide-sm" href="#/login">Kirish</a>
          <a className="btn btn-primary hide-sm" href="#/signup">Bepul boshlash</a>
          <button className="menu-btn" onClick={() => setMenu((m) => !m)} aria-label="Menyu"><Icon name="menu" size={24} /></button>
        </div>
      </nav>

      {/* HERO */}
      <header className="hero">
        <div className="container">
          <div>
            <p className="eyebrow">AI-Powered Omnichannel Commerce Platform</p>
            <h1>
              One Upload.<br />
              <span className="grad-text">Every Marketplace.</span>
            </h1>
            <p className="sub">Bir marta yuklang — barcha savdo kanallarini boshqaring.</p>
            <p className="lead">OMNIX AI — O‘zbekiston bizneslari uchun markaziy mahsulot katalogi, AI kontent va multikanal savdo avtomatlashtirish platformasi.</p>
            <div className="hero-cta">
              <a className="btn btn-primary btn-lg" href="#/signup"><Icon name="zap" size={16} /> Bepul boshlash</a>
              <a className="btn btn-dark-ghost btn-lg" href="#/demo/dashboard"><Icon name="play" size={16} /> Demoni ko‘rish</a>
            </div>
            <p className="hero-note">Beta · Telegram, veb-sayt, Facebook va Instagram’ga haqiqiy joylash · AI kontent · Demo uchun ro‘yxatdan o‘tish shart emas</p>
          </div>
          <Hub />
        </div>
      </header>

      {/* PROBLEM */}
      <section className="lp-section lp-light">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Muammo</p>
            <h2>Bitta mahsulot. Bir nechta platforma. Takroriy ish.</h2>
            <p>Zamonaviy sotuvchi bir mahsulotni Telegram, Instagram, marketpleyslar va o‘z saytiga alohida-alohida joylaydi — har safar qo‘lda.</p>
          </div>
          <div className="grid-3">
            {PROBLEMS.map(([ic, t, d], i) => (
              <div key={t} className="lcard reveal" style={{ transitionDelay: `${i * 60}ms` }}>
                <div className="ic" style={{ background: "#fef3c7", color: "#b45309" }}><Icon name={ic} /></div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SOLUTION */}
      <section className="lp-section">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Yechim</p>
            <h2>Barcha savdo kanallari — yagona tizimda.</h2>
            <p>OMNIX AI markaziy mahsulot ma’lumotlarini boshqarish (PIM), AI kontent yaratish va multikanal savdoni avtomatlashtirishni bitta platformada birlashtiradi.</p>
          </div>
          <div className="mock reveal">
            <div className="mock-bar"><i /><i /><i /><span>OMNIX AI · Dashboard — interfeys konsepti</span></div>
            <DashPreview />
          </div>
          <div className="grid-3" style={{ marginTop: 24 }}>
            {[
              ["database", "Markaziy katalog (PIM)", "Barcha mahsulot ma’lumotlari bitta manbada."],
              ["sparkles", "AI kontent", "Kanalga mos tavsif, post va tarjimalar."],
              ["zap", "Multikanal avtomatlashtirish", "Joylash, narx va qoldiq sinxronizatsiyasi."],
            ].map(([ic, t, d]) => (
              <div key={t} className="lcard dark-card reveal">
                <div className="ic g"><Icon name={ic} /></div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW */}
      <section className="lp-section lp-white">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Qanday ishlaydi</p>
            <h2>Besh qadam — yuklashdan natijagacha.</h2>
          </div>
          <div className="steps">
            {STEPS.map(([t, d], i) => (
              <div key={t} className="lcard reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                <span className="step-n">0{i + 1}</span>
                <h3 style={{ fontSize: 17 }}>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
          <div className="notice info reveal" style={{ marginTop: 20 }}>
            <Icon name="shield" /> <span><b>Inson nazorati:</b> har bir joylashtirishni avtomatik yuborish yoki avval tasdiqlash uchun tayyorlash mumkin.</span>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="lp-section lp-light" id="features">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Imkoniyatlar</p>
            <h2>Savdoning har bir bosqichi uchun modul.</h2>
            <p>Har bir modul demo-ilovada ishlaydi — bosib ko‘ring.</p>
          </div>
          <div className="grid-3">
            {FEATURES.map(([ic, t, d, href], i) => (
              <a key={t} href={`#${href}`} className="lcard reveal" style={{ transitionDelay: `${i * 60}ms`, display: "flex", flexDirection: "column" }}>
                <div className="ic"><Icon name={ic} /></div>
                <h3>{t}</h3>
                <p style={{ flex: 1 }}>{d}</p>
                <span style={{ color: "var(--blue-d)", fontWeight: 600, fontSize: 14, marginTop: 16, display: "inline-flex", gap: 6, alignItems: "center" }}>Demoda ochish <Icon name="arrow" size={16} /></span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* CHANNELS */}
      <section className="lp-section" id="channels">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Omnikanal tarqatish</p>
            <h2>Har bir kanalga — mos integratsiya darajasi.</h2>
            <p>Biz qaysi integratsiya qaysi bosqichda ekanini ochiq ko‘rsatamiz.</p>
          </div>
          <div className="grid-3">
            {[
              { t: "API orqali to‘liq avtomatlashtirish", d: "O‘z kalitlaringiz bilan ulanadi va bir tugma bilan joylanadi.", ch: ["Veb-sayt (imzolangan webhook)", "Telegram (Bot API)", "Facebook sahifa (Meta Graph API)", "Instagram Business (Meta Graph API)"], c: "#10B981", tag: "Ishlaydi" },
              { t: "Yordamchi joylashtirish", d: "Kanalga mos matn, narx, shtrix-kod va rasm paketi tayyorlanadi — sotuvchi kabinetiga yuklanadi.", ch: ["Uzum Market", "OLX", "Yandex Market (eksport fayli)"], c: "#3478F6", tag: "Ishlaydi" },
              { t: "Hamkor ruxsatini talab qiladi", d: "Rasmiy API kirishi va hamkor tasdig‘idan keyin to‘liq avtomatlashtirish.", ch: ["Uzum Seller API", "OLX API", "Yandex Market Partner API"], c: "#94A3B8", tag: "Kelajakda" },
            ].map((g) => (
              <div key={g.t} className="lcard dark-card reveal">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ width: 14, height: 14, borderRadius: 4, background: g.c, display: "inline-block" }} />
                  <span className="badge plain" style={{ background: "rgba(255,255,255,0.08)", color: "#dbe5f5" }}>{g.tag}</span>
                </div>
                <h3>{g.t}</h3>
                <p>{g.d}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
                  {g.ch.map((c) => (
                    <div key={c} style={{ padding: "10px 12px", borderRadius: 10, border: `1px ${g.c === "#94A3B8" ? "dashed" : "solid"} rgba(255,255,255,0.14)`, fontSize: 14, color: "#fff" }}>{c}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="notice dark reveal" style={{ marginTop: 20 }}>
            <Icon name="alert" /> <span>Hozircha hech bir integratsiya ishga tushirilgan deb ko‘rsatilmaydi: barchasi ishlab chiqish yoki tasdiqlash bosqichida.</span>
          </div>
        </div>
      </section>

      {/* AUDIENCE */}
      <section className="lp-section lp-white">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Kim uchun</p>
            <h2>Bir nechta kanalda sotadigan har qanday biznes.</h2>
          </div>
          <div className="grid-3">
            {AUDIENCE.map(([ic, t, d], i) => (
              <div key={t} className="lcard reveal" style={{ transitionDelay: `${i * 60}ms` }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div className="ic g"><Icon name={ic} /></div>
                  {t === "Distribyutorlar" && <span className="badge b-blue plain">Pilot uchun ustuvor</span>}
                </div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MARKET */}
      <section className="lp-section lp-light">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Bozor imkoniyati</p>
            <h2>O‘zbekistondan boshlab — Markaziy Osiyoga.</h2>
            <p>Savdo marketpleyslar, Telegram, Instagram va saytlar o‘rtasida bo‘linib bormoqda — markazlashgan avtomatlashtirishga ehtiyoj ortmoqda.</p>
          </div>
          <div className="grid-2" style={{ alignItems: "center" }}>
            <div className="col reveal">
              {[
                ["share", "Savdo bir nechta kanalga bo‘linmoqda", "Marketpleyslar, messenjerlar va ijtimoiy tarmoqlar parallel ishlaydi."],
                ["globe", "Ko‘p tilli kontent talabi", "O‘zbek, rus va ingliz tillarida bir vaqtda kontent kerak."],
                ["refresh", "Takroriy qo‘l mehnati", "Qo‘lda yangilash vaqt oladi va xatolarga olib keladi."],
                ["layers", "Mintaqaviy kengayish", "Markaziy Osiyo bozorlariga chiqish uchun yagona infratuzilma."],
              ].map(([ic, t, d]) => (
                <div key={t} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                  <div className="ic"><Icon name={ic} /></div>
                  <div><b style={{ fontSize: 17 }}>{t}</b><p className="muted">{d}</p></div>
                </div>
              ))}
            </div>
            <div className="lcard reveal">
              <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 24, alignItems: "center" }}>
                <svg viewBox="0 0 220 220" aria-label="TAM, SAM, SOM konsentrik doiralari">
                  <circle cx="110" cy="110" r="108" fill="#E6EEFE" />
                  <circle cx="110" cy="142" r="76" fill="#BFD4FC" />
                  <circle cx="110" cy="174" r="44" fill="#3478F6" />
                  <text x="110" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#1D5FD8">TAM</text>
                  <text x="110" y="100" textAnchor="middle" fontSize="16" fontWeight="800" fill="#1D5FD8">SAM</text>
                  <text x="110" y="180" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">SOM</text>
                </svg>
                <div className="col">
                  {[
                    ["TAM · Umumiy bozor", "O‘zbekiston va Markaziy Osiyodagi onlayn sotuvchilar"],
                    ["SAM · Xizmat ko‘rsatiladigan", "O‘zbekistonda 2+ kanalda sotuvchi KO‘B va distribyutorlar"],
                    ["SOM · Erishiladigan ulush", "Dastlabki 3 yilda real jalb qilinadigan mijozlar"],
                  ].map(([t, d]) => (
                    <div key={t}>
                      <b>{t}</b>
                      <p className="muted small">{d}</p>
                      <span className="badge b-amber plain" style={{ marginTop: 6 }}>Bozor tadqiqoti talab qilinadi</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="muted small" style={{ marginTop: 16 }}>Hisoblash usuli: maqsadli bizneslar soni × yillik obuna qiymati. Bozor hajmi ko‘rsatkichlari mustaqil tadqiqot bilan tasdiqlanishi kerak.</p>
            </div>
          </div>
        </div>
      </section>

      {/* COMPARE */}
      <section className="lp-section lp-white">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Raqobat ustunligi</p>
            <h2>Yagona platformada — mahalliy bozor uchun.</h2>
            <p>Taklif etilayotgan farqlanish: mahalliy marketpleys integratsiyalari, ko‘p tilli AI, markaziy katalog, kontent avtomatlashtirish, ERP ulanishi va yagona savdo boshqaruvi.</p>
          </div>
          <div className="table-wrap reveal">
            <table className="compare">
              <thead>
                <tr><th>Imkoniyat</th>{CMP_COLS.map((c) => <th key={c} className={c === "OMNIX AI" ? "om" : ""}>{c === "OMNIX AI" ? "OMNIX AI (taklif)" : c}</th>)}</tr>
              </thead>
              <tbody>
                {CMP_ROWS.map(([r, vals]) => (
                  <tr key={r}><td>{r}</td>{vals.map((v, i) => <td key={i} className={i === 4 ? "om" : ""}>{v}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>Umumlashtirilgan toifalar taqqoslashi; aniq mahsulotlar bo‘yicha farq qilishi mumkin. “Rejada” — MVP yo‘l xaritasidagi maqsadli imkoniyat.</p>
        </div>
      </section>

      {/* PRICING */}
      <section className="lp-section" id="pricing">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Biznes modeli</p>
            <h2>Oddiy SaaS obuna.</h2>
          </div>
          <div className="notice dark reveal" style={{ marginBottom: 20 }}>
            <Icon name="alert" /> <span>Taklif etilayotgan narxlar — bozor validatsiyasidan so‘ng o‘zgarishi mumkin.</span>
          </div>
          <div className="grid-3">
            {PLANS.map((p) => (
              <div key={p.name} className={`price-card reveal ${p.hl ? "hl" : ""}`}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <b style={{ letterSpacing: "0.12em", fontSize: 14 }}>{p.name}</b>
                  {p.hl && <span className="badge plain" style={{ background: "rgba(16,185,129,0.18)", color: "#6ee7b7" }}>Asosiy reja</span>}
                </div>
                <div className="amt">${p.price}<small> / oy</small></div>
                <p style={{ color: "#a9b6cc" }}>{p.desc}</p>
                <ul>{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
                <a className={`btn ${p.hl ? "btn-primary" : "btn-dark-ghost"}`} style={{ marginTop: "auto" }} href="#/signup">Bepul boshlash</a>
              </div>
            ))}
          </div>
          <div className="grid-4" style={{ marginTop: 20 }}>
            {[["zap", "AI kreditlar"], ["link", "Premium integratsiyalar"], ["settings", "Korporativ moslashtirish"], ["users", "Onboarding xizmatlari"]].map(([ic, t]) => (
              <div key={t} className="lcard dark-card reveal row" style={{ padding: 18 }}>
                <div className="ic g" style={{ width: 36, height: 36 }}><Icon name={ic} size={16} /></div>
                <b>{t}</b>
              </div>
            ))}
          </div>
          <p style={{ color: "#7f8da8", fontSize: 13, marginTop: 12 }}>Qo‘shimcha daromad manbalari.</p>
        </div>
      </section>

      {/* REVENUE */}
      <section className="lp-section lp-white">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Daromad ssenariylari</p>
            <h2>Gipotetik MRR — $49 o‘rtacha obuna bilan.</h2>
          </div>
          <div className="grid-2" style={{ alignItems: "center" }}>
            <div className="reveal">
              <div className="bars" aria-label="Gipotetik oylik daromad ustunli diagrammasi">
                {SCEN.map((s, i) => (
                  <div className="bar-col" key={s.c}>
                    <span className="bar-val">${s.v.toLocaleString("en-US")}</span>
                    <div className={`bar ${i === SCEN.length - 1 ? "top" : ""}`} style={{ height: `${Math.max(2, (s.v / maxScen) * 88)}%` }} />
                  </div>
                ))}
              </div>
              <div className="bar-x">{SCEN.map((s) => <span key={s.c}>{s.c.toLocaleString("en-US")} mijoz</span>)}</div>
            </div>
            <div className="col reveal">
              <table className="compare">
                <thead><tr><th>Mijozlar</th><th>Oylik yalpi daromad (MRR)</th></tr></thead>
                <tbody>{SCEN.map((s) => <tr key={s.c}><td>{s.c.toLocaleString("en-US")}</td><td>${s.v.toLocaleString("en-US")} / oy</td></tr>)}</tbody>
              </table>
              <div className="notice light">
                <Icon name="alert" /> <span>Bu gipotetik yalpi daromad ssenariylari — haqiqiy natija (traction) yoki prognoz emas.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TECH */}
      <section className="lp-section">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">Texnologiya va xavfsizlik</p>
            <h2>Kengaytiriladigan, xavfsiz arxitektura.</h2>
          </div>
          <div className="grid-2" style={{ gridTemplateColumns: "1.5fr 1fr" }}>
            <div className="col reveal">
              {[
                ["Mijoz qatlami", [["React / Next.js", "Veb-ilova, mobilga moslashuvchan"]]],
                ["API qatlami", [["Django REST Framework", "Biznes logika, autentifikatsiya"]]],
                ["Fon vazifalari", [["Celery", "Joylash, sinxronlash, AI navbati"], ["Redis", "Navbat va kesh"]]],
                ["Ma’lumotlar", [["PostgreSQL", "Katalog, buyurtmalar, ombor"], ["Bulutli obyekt saqlash", "Rasmlar va fayllar"]]],
              ].map(([layer, boxes]) => (
                <div key={layer as string} style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 12, alignItems: "stretch" }}>
                  <div style={{ color: "#7f8da8", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", display: "flex", alignItems: "center" }}>{layer as string}</div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${(boxes as string[][]).length}, 1fr)`, gap: 12 }}>
                    {(boxes as string[][]).map(([t, d]) => (
                      <div key={t} className="lcard dark-card" style={{ padding: 16 }}>
                        <b>{t}</b>
                        <p style={{ fontSize: 13 }}>{d}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="col reveal">
              <div className="lcard dark-card" style={{ padding: 20 }}>
                <p className="eyebrow" style={{ fontSize: 11 }}>Tashqi xizmatlar</p>
                <div className="col" style={{ marginTop: 12 }}>
                  <div className="row"><div className="ic"><Icon name="cpu" /></div><div><b>Cloudflare Workers AI</b><p style={{ fontSize: 13 }}>Llama 3.3 — kontent va tarjima generatsiyasi</p></div></div>
                  <div className="row"><div className="ic"><Icon name="link" /></div><div><b>API integratsiya modullari</b><p style={{ fontSize: 13 }}>Telegram, Meta, veb-sayt webhook, ERP</p></div></div>
                </div>
              </div>
              <div className="lcard dark-card" style={{ padding: 20, borderColor: "rgba(16,185,129,0.4)" }}>
                <p className="eyebrow" style={{ fontSize: 11 }}>Xavfsizlik</p>
                <div className="col" style={{ marginTop: 12 }}>
                  <div className="row"><div className="ic g"><Icon name="lock" /></div><b>Shifrlangan kirish ma’lumotlari</b></div>
                  <div className="row"><div className="ic g"><Icon name="users" /></div><b>Rollar asosida ruxsatlar (RBAC)</b></div>
                  <div className="row"><div className="ic g"><Icon name="shield" /></div><b>HTTPS / TLS ulanishlar</b></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROADMAP */}
      <section className="lp-section lp-light" id="roadmap">
        <div className="container">
          <div className="sec-head reveal">
            <p className="eyebrow">MVP yo‘l xaritasi</p>
            <h2>Taklif etilayotgan 12 haftalik reja.</h2>
          </div>
          <div className="table-wrap reveal">
            <div className="gantt" style={{ minWidth: 760 }}>
              <div className="gh" style={{ textAlign: "left", paddingLeft: 16 }}>Bosqich</div>
              {Array.from({ length: 12 }, (_, i) => <div key={i} className="gh">H{i + 1}</div>)}
              {PHASES.map(([t, d], i) => (
                <div key={t} style={{ display: "contents" }}>
                  <div className="gl"><b>{i + 1}. {t}</b><small>{d}</small></div>
                  <div className="gc" style={{ gridColumn: `${2 + i * 2} / span 2` }}><div className="gbar">{i * 2 + 1}–{i * 2 + 2}-h</div></div>
                  {Array.from({ length: 10 }, (_, k) => <div key={k} className="gc" />)}
                </div>
              ))}
            </div>
          </div>
          <div className="lcard reveal" style={{ marginTop: 20, borderStyle: "dashed", display: "flex", gap: 16, alignItems: "center" }}>
            <div className="ic"><Icon name="globe" /></div>
            <div><b>Kelajakdagi kengayish</b><p>OLX, Yandex Market va boshqa marketpleyslar bilan to‘liq integratsiya — rasmiy API kirishiga bog‘liq. Keyin Markaziy Osiyo bozorlari.</p></div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="lp-section" id="faq">
        <div className="container" style={{ maxWidth: 860 }}>
          <div className="sec-head reveal">
            <p className="eyebrow">Savollar</p>
            <h2>Ko‘p beriladigan savollar.</h2>
          </div>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* VISION + CTA */}
      <section className="lp-section" id="contact" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-box reveal">
            <div>
              <p className="eyebrow" style={{ color: "#d1fae5" }}>Vizyon</p>
              <h2 style={{ marginTop: 12 }}>Savdoni emas, takroriy ishlarni avtomatlashtiramiz.</h2>
              <p style={{ marginTop: 16, color: "#e6f0ff", fontSize: 17 }}>Maqsadimiz — O‘zbekiston va Markaziy Osiyo bizneslari uchun yagona raqamli savdo infratuzilmasini yaratish.</p>
            </div>
            <form className="cta-form" onSubmit={submit}>
              {sent ? (
                <div style={{ padding: 24, textAlign: "center" }}>
                  <div className="ic g" style={{ margin: "0 auto 12px" }}><Icon name="check" /></div>
                  <b style={{ fontSize: 18 }}>Rahmat, {form.name}!</b>
                  <p style={{ color: "#dbe5f5", marginTop: 8 }}>Arizangiz qabul qilindi — tez orada bog‘lanamiz. Hozirdan <a href="#/signup" style={{ color: "#34d399", fontWeight: 600 }}>bepul hisob yaratishingiz</a> mumkin.</p>
                  <a className="btn btn-dark-ghost" style={{ marginTop: 16 }} href="#/demo/dashboard">Demoni ochish</a>
                </div>
              ) : (
                <>
                  <b style={{ fontSize: 18 }}>Pilot dasturga ariza</b>
                  <input className="input" placeholder="Ismingiz" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Ismingiz" />
                  <input className="input" placeholder="Kompaniya" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} aria-label="Kompaniya" />
                  <input className="input" placeholder="+998 __ ___ __ __" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-label="Telefon" inputMode="tel" />
                  <select className="select" value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value })} aria-label="Biznes turi">
                    {AUDIENCE.map(([, t]) => <option key={t}>{t}</option>)}
                  </select>
                  <button className="btn btn-green btn-lg" type="submit" disabled={sending}>{sending ? "Yuborilmoqda…" : "Ariza yuborish"}</button>
                </>
              )}
            </form>
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="container">
          <div className="col" style={{ gap: 8 }}>
            <Logo />
            <span>© {new Date().getFullYear()} OMNIX AI · Toshkent, O‘zbekiston · MVP bosqichi</span>
          </div>
          <div className="big-tag">
            ONE PLATFORM.<br /><span className="grad-text">EVERY CHANNEL.</span><br />SMARTER COMMERCE.
          </div>
        </div>
      </footer>
    </div>
  );
}

function DashPreview() {
  const vals = [32, 38, 35, 44, 41, 52, 49, 61, 58, 70, 66, 78];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", minHeight: 360 }}>
      <div style={{ background: "#080F1F", padding: 16, display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "#a9b6cc" }}>
        {["Dashboard", "Products", "AI Studio", "Channels", "Orders", "Inventory", "Analytics", "Settings"].map((n, i) => (
          <div key={n} style={{ padding: "8px 10px", borderRadius: 8, background: i === 0 ? "rgba(52,120,246,0.18)" : "none", color: i === 0 ? "#fff" : undefined }}>{n}</div>
        ))}
      </div>
      <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
          {[["Mahsulotlar", "1 248"], ["Buyurtmalar (oy)", "864"], ["Joylangan", "1 206"], ["Kam qoldiq", "14 SKU"]].map(([l, v]) => (
            <div key={l} style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 12, color: "#a9b6cc" }}>{l}</div>
              <div style={{ fontFamily: "var(--display)", fontWeight: 800, fontSize: 22 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 12, flex: 1 }}>
          <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: 14, display: "flex", alignItems: "flex-end", gap: 8 }}>
            {vals.map((v, i) => <div key={i} style={{ flex: 1, height: `${v * 2}px`, borderRadius: "6px 6px 0 0", background: i === vals.length - 1 ? "#10B981" : "linear-gradient(180deg,#3478F6,#1d4fb8)" }} />)}
          </div>
          <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
            {[["Telegram", "Faol"], ["Instagram", "Faol"], ["Veb-sayt", "Faol"], ["Uzum Market", "Sinxron"], ["OLX", "Qo‘lda"]].map(([n, s]) => (
              <div key={n} style={{ display: "flex", justifyContent: "space-between" }}><span>{n}</span><span style={{ color: s === "Qo‘lda" ? "#93c5fd" : "#6ee7b7" }}>{s}</span></div>
            ))}
          </div>
        </div>
        <p style={{ fontSize: 12, color: "#7f8da8" }}>Barcha raqamlar namuna (illustrativ demo ma’lumotlar).</p>
      </div>
    </div>
  );
}
