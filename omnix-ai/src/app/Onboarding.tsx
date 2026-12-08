import { useState } from "react";
import { Icon } from "../components/Icon";
import { ChannelDot, go } from "../components/ui";
import { useStore } from "../lib/store";
import type { ChannelId, Lang } from "../lib/types";

const TYPES: [string, string][] = [
  ["store", "Marketpleys sotuvchisi"],
  ["megaphone", "Instagram / Telegram do‘kon"],
  ["truck", "Distribyutor / ulgurji"],
  ["factory", "Ishlab chiqaruvchi"],
  ["home", "Chakana do‘kon"],
  ["layers", "Boshqa"],
];
const CH_HINT: Partial<Record<ChannelId, string>> = {
  uzum: "Narx, qoldiq, buyurtmalar",
  wildberries: "Karta, narx, qoldiq",
  yandex: "Katalog, narx, qoldiq",
  olx: "E’lon va xaridor xabarlari",
  telegram: "Kanal post + buyurtma boti",
  instagram: "Rasmli postlar",
  facebook: "Sahifa postlari",
  website: "Webhook orqali sayt",
};
const STEPS = ["Biznes", "Kanallar", "Sozlamalar", "Tayyor"];

/** First-run setup of a real account: tailors the workspace to the business. */
export function Onboarding({ onClose }: { onClose: () => void }) {
  const { state, dispatch, base, cloud } = useStore();
  const s = state.settings;
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    company: s.company || "",
    businessType: s.businessType || "",
    city: s.city || "",
    phone: s.phone || "",
    focus: s.focusChannels ?? ([] as ChannelId[]),
    lang: s.defaultLang as Lang,
    lowStock: s.lowStock || 10,
  });
  const [err, setErr] = useState("");

  const next = () => {
    setErr("");
    if (step === 0) {
      if (f.company.trim().length < 2) return setErr("Kompaniya yoki do‘kon nomini kiriting");
      if (!f.businessType) return setErr("Faoliyat turini tanlang");
    }
    if (step === 1 && !f.focus.length) return setErr("Kamida bitta kanalni tanlang");
    if (step === 2) {
      dispatch({
        type: "settings/update",
        patch: { company: f.company.trim(), businessType: f.businessType, city: f.city.trim(), phone: f.phone.trim(), focusChannels: f.focus, defaultLang: f.lang, lowStock: Math.max(0, Math.floor(f.lowStock)), onboarded: true },
      });
      dispatch({ type: "log", text: `Ish maydoni sozlandi: ${f.company.trim()} · ${f.focus.length} ta kanal`, kind: "success" });
    }
    setStep((x) => x + 1);
  };
  const finish = (to: string) => {
    onClose();
    go(`${base}/${to}`);
  };
  const toggle = (c: ChannelId) => setF((v) => ({ ...v, focus: v.focus.includes(c) ? v.focus.filter((x) => x !== c) : [...v.focus, c] }));

  return (
    <div className="ob-wrap" role="dialog" aria-modal="true" aria-label="Ish maydonini sozlash">
      <div className="ob">
        <div className="ob-head">
          <div className="ob-steps">
            {STEPS.map((t, i) => (
              <div key={t} className={`ob-st ${i < step ? "done" : i === step ? "on" : ""}`}>
                <span>{i < step ? <Icon name="check" size={13} /> : i + 1}</span>
                <em>{t}</em>
              </div>
            ))}
          </div>
          <div className="ob-bar"><i style={{ width: `${(step / (STEPS.length - 1)) * 100}%` }} /></div>
        </div>

        <div className="ob-body">
          {step === 0 && (
            <>
              <h2>Xush kelibsiz, {cloud?.user.name.split(" ")[0]}! 👋</h2>
              <p className="ob-sub">Ish maydoningizni biznesingizga moslaymiz. Bu 1 daqiqa oladi — hammasini keyin Sozlamalarda o‘zgartirish mumkin.</p>
              <label className="field"><span>Kompaniya / do‘kon nomi</span><input className="input" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} placeholder="Masalan: Lumina Kosmetika" autoFocus /></label>
              <div className="field"><span>Faoliyat turi</span>
                <div className="ob-types">
                  {TYPES.map(([ic, t]) => (
                    <button key={t} type="button" className={`ob-type ${f.businessType === t ? "on" : ""}`} onClick={() => setF({ ...f, businessType: t })}>
                      <Icon name={ic} size={20} /><span>{t}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="ob-two">
                <label className="field"><span>Shahar <small className="muted">(ixtiyoriy)</small></span><input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Toshkent" /></label>
                <label className="field"><span>Telefon <small className="muted">(ixtiyoriy)</small></span><input className="input" type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+998 90 123 45 67" /></label>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h2>Qayerda sotasiz?</h2>
              <p className="ob-sub">Tanlangan kanallar ro‘yxatda birinchi chiqadi va sizga ulash bo‘yicha yo‘l-yo‘riq beramiz.</p>
              <div className="ob-chans">
                {state.channels.map((c) => {
                  const on = f.focus.includes(c.id);
                  return (
                    <button key={c.id} type="button" className={`ob-ch ${on ? "on" : ""}`} onClick={() => toggle(c.id)} aria-pressed={on}>
                      <ChannelDot ch={c} size={36} />
                      <span className="grow"><b>{c.name}</b><small>{CH_HINT[c.id]}</small></span>
                      <span className="ob-chk">{on && <Icon name="check" size={14} />}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2>Asosiy sozlamalar</h2>
              <p className="ob-sub">AI kontent va ombor ogohlantirishlari shu qiymatlar bilan ishlaydi.</p>
              <div className="field"><span>Kontent tili (AI shu tilda yozadi)</span>
                <div className="ob-seg">
                  {([["uz", "O‘zbekcha"], ["ru", "Русский"], ["en", "English"]] as [Lang, string][]).map(([v, t]) => (
                    <button key={v} type="button" className={f.lang === v ? "on" : ""} onClick={() => setF({ ...f, lang: v })}>{t}</button>
                  ))}
                </div>
              </div>
              <label className="field"><span>Kam qoldiq ogohlantirishi</span>
                <div className="ob-num">
                  <button type="button" onClick={() => setF({ ...f, lowStock: Math.max(0, f.lowStock - 1) })} aria-label="Kamaytirish">−</button>
                  <input className="input" type="number" min={0} value={f.lowStock} onChange={(e) => setF({ ...f, lowStock: Number(e.target.value) || 0 })} />
                  <button type="button" onClick={() => setF({ ...f, lowStock: f.lowStock + 1 })} aria-label="Oshirish">+</button>
                  <span className="muted small">dona va undan kam qolsa ogohlantiramiz</span>
                </div>
              </label>
              <div className="ob-note"><Icon name="lock" size={16} /> Valyuta: so‘m (UZS). Ma’lumotlaringiz faqat sizning ish maydoningizda saqlanadi.</div>
            </>
          )}

          {step === 3 && (
            <div className="ob-done">
              <span className="ob-ok"><Icon name="check" size={30} /></span>
              <h2>{f.company} tayyor!</h2>
              <p className="ob-sub">Endi birinchi mahsulotlaringizni qo‘shing va {f.focus.length ? state.channels.filter((c) => f.focus.includes(c.id)).map((c) => c.name).slice(0, 3).join(", ") : "kanallaringizni"} ulang.</p>
              <div className="ob-next">
                <button type="button" onClick={() => finish("products?new=1")}><Icon name="plus" size={20} /><b>Mahsulot qo‘shish</b><small>Nomi, narxi, rasmi</small></button>
                <button type="button" onClick={() => finish("products")}><Icon name="upload" size={20} /><b>Excel’dan import</b><small>Ko‘p mahsulot bir yo‘la</small></button>
                <button type="button" onClick={() => finish("channels")}><Icon name="link" size={20} /><b>Kanal ulash</b><small>Uzum, WB, Telegram…</small></button>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => finish("dashboard")}>Bosh sahifaga o‘tish</button>
            </div>
          )}
          {err && <div className="err-box" role="alert">{err}</div>}
        </div>

        {step < 3 && (
          <div className="ob-foot">
            {step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => { setErr(""); setStep(step - 1); }}>← Orqaga</button> : <span />}
            <button type="button" className="btn btn-primary btn-lg" onClick={next}>{step === 2 ? "Saqlash va boshlash" : "Davom etish"} <Icon name="arrow" size={16} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Dashboard checklist for a new real account. */
export function GettingStarted() {
  const { state, dispatch, base, cloud } = useStore();
  const items: [boolean, string, string, string][] = [
    [!!state.settings.onboarded, "Ish maydonini sozlash", "settings", "Biznes turi, kanallar, til"],
    [state.products.length > 0, "Birinchi mahsulotni qo‘shish", "products?new=1", "Yoki Excel/CSV’dan import"],
    [(cloud?.connections.length ?? 0) > 0, "Kanal ulash", "channels", "Uzum, WB, Yandex, OLX, Telegram…"],
    [state.products.some((p) => Object.values(p.listings).some((l) => l?.status === "published")), "Birinchi e’lonni joylash", "channels", "Bir tugma bilan barcha kanallarga"],
    [state.orders.length > 0, "Birinchi buyurtma", "orders", "Bot, OLX va marketpleyslardan avtomatik"],
  ];
  const done = items.filter((x) => x[0]).length;
  if (state.settings.checklistHidden || done === items.length) return null;
  return (
    <div className="card gs">
      <div className="gs-h">
        <div>
          <h3>Boshlash uchun qadamlar</h3>
          <small>{done} / {items.length} bajarildi</small>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: "settings/update", patch: { checklistHidden: true } })}>Yashirish</button>
      </div>
      <div className="gs-bar"><i style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <div className="gs-list">
        {items.map(([ok, t, to, d]) => (
          <a key={t} href={`#${base}/${to}`} className={`gs-i ${ok ? "ok" : ""}`}>
            <span className="gs-c">{ok ? <Icon name="check" size={14} /> : null}</span>
            <span className="grow"><b>{t}</b><small>{d}</small></span>
            {!ok && <Icon name="arrow" size={16} />}
          </a>
        ))}
      </div>
    </div>
  );
}
