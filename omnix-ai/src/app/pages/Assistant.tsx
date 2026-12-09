import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { ChannelDot, go, useToast } from "../../components/ui";
import { aiAssistant, aiTranslate, persistImage, type AiCard, type AiResult } from "../../lib/api";
import { fileToDataUrl } from "../../lib/image";
import { BACKDROPS, PLATFORM_SIZES, studioRender, type Backdrop, type PlatformKey } from "../../lib/render";
import { useStore } from "../../lib/store";
import type { ChannelId, Product } from "../../lib/types";
import { formatSum, uid } from "../../lib/utils";
import { emptyProduct } from "./ProductEditor";

const LANGS: [string, string][] = [
  ["en", "English"], ["uzc", "Ўзбекча (кирилл)"], ["kk", "Қазақша"], ["ky", "Кыргызча"], ["tg", "Тоҷикӣ"],
  ["tr", "Türkçe"], ["zh", "中文"], ["ar", "العربية"], ["de", "Deutsch"], ["ko", "한국어"],
];
const LANG_NAME: Record<string, string> = { uz: "O‘zbekcha", ru: "Русский", ...Object.fromEntries(LANGS) };

type Tab = "uzum" | "wildberries" | "yandex" | "olx" | "telegram" | "website" | "langs";
const TABS: { id: Tab; label: string; ch?: ChannelId }[] = [
  { id: "uzum", label: "Uzum", ch: "uzum" },
  { id: "wildberries", label: "Wildberries", ch: "wildberries" },
  { id: "yandex", label: "Yandex", ch: "yandex" },
  { id: "olx", label: "OLX", ch: "olx" },
  { id: "telegram", label: "Telegram", ch: "telegram" },
  { id: "website", label: "Sayt", ch: "website" },
  { id: "langs", label: "Tillar" },
];

const EXAMPLES = [
  "Lumina Skin namlantiruvchi yuz kremi 50 ml, gialuron kislotali, quruq teri uchun. Narxi 89 000 so‘m",
  "Erkaklar uchun klassik ko‘ylak, 100% paxta, oq rang, o‘lchamlar S–XXL, 185 000 so‘m",
  "Simsiz quloqchin, Bluetooth 5.3, 30 soat ishlaydi, qora rang, 249 000 so‘m",
];

/** Demo mode (no server): a simple, honest local draft from the seller's text. */
function localDraft(text: string): AiResult {
  const t = text.trim().replace(/\s+/g, " ");
  const price = Number((t.match(/(\d[\d\s.]{2,})\s*(so‘m|so'm|сум|sum|uzs)/i)?.[1] || "").replace(/\D/g, "")) || 0;
  const vol = t.match(/\d+[.,]?\d*\s?(ml|l|g|kg|gr|мл|г|кг|sm|cm)\b/i)?.[0] || "";
  const name = t.split(/[,.]/)[0].slice(0, 80);
  const desc = t.replace(/(\d[\d\s.]{2,})\s*(so‘m|so'm|сум|sum|uzs)/i, "").replace(/\s*,\s*$/, "").trim();
  const attrs: Record<string, string> = vol ? { "Hajm": vol } : {};
  const card: AiCard = {
    name, brand: "", category: "", price, attributes: attrs,
    uzum: { title_uz: name, title_ru: "", short_uz: desc.slice(0, 200), short_ru: "", desc_uz: desc, desc_ru: "" },
    wildberries: { title: name.slice(0, 60), desc: "" },
    yandex: { title: name, desc: "" },
    olx: { title: name.slice(0, 70), desc: `${desc}${price ? `\n\nNarxi: ${formatSum(price)}` : ""}` },
    telegram: { post: `🆕 ${name}\n\n${desc}${price ? `\n\n💰 ${formatSum(price)}` : ""}\n\n🛒 Buyurtma uchun yozing!` },
    website: { seo_title: name.slice(0, 60), meta: desc.slice(0, 155), desc },
    missing: ["Demo rejimida haqiqiy AI ishlamaydi — ruscha matnlar va tarjimalar ro‘yxatdan o‘tgach to‘liq tayyorlanadi."],
  };
  return { card, translations: {}, model: "demo" };
}

function Field({ label, value, onChange, limit, rows = 3 }: { label: string; value: string; onChange: (v: string) => void; limit?: number; rows?: number }) {
  const toast = useToast();
  const over = limit && value.length > limit;
  return (
    <div className="as-field">
      <div className="as-field-h">
        <span>{label}</span>
        <em className={over ? "over" : ""}>{value.length}{limit ? ` / ${limit}` : ""}</em>
        <button type="button" className="as-copy" disabled={!value} onClick={() => navigator.clipboard?.writeText(value).then(() => toast("Nusxa olindi"), () => toast("Nusxa olib bo‘lmadi", "warning"))}><Icon name="copy" size={14} /> Nusxa</button>
      </div>
      {rows === 1 ? <input className="input" value={value} onChange={(e) => onChange(e.target.value)} /> : <textarea className="input" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

export function Assistant({ query }: { query: URLSearchParams }) {
  const { state, dispatch, mode, base, can } = useStore();
  const toast = useToast();
  const source = useMemo(() => state.products.find((p) => p.id === query.get("id")), [state.products, query]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [langs, setLangs] = useState<string[]>(["en"]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<AiResult | null>(null);
  const [tab, setTab] = useState<Tab>("uzum");
  const [backdrop, setBackdrop] = useState<Backdrop>("white");
  const [renders, setRenders] = useState<Partial<Record<PlatformKey, string>>>({});
  const [rendering, setRendering] = useState(false);
  const [saved, setSaved] = useState<string>("");
  const [uzumDone, setUzumDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const resRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!source) return;
    const facts = [source.name, source.brand, source.category, source.description, ...Object.entries(source.attributes).map(([k, v]) => `${k}: ${v}`), source.price ? `${source.price} so‘m` : ""].filter(Boolean).join(". ");
    setText(facts);
    setPhotos(source.images.slice(0, 6));
  }, [source]);

  const card = res?.card;
  const setCard = (fn: (c: AiCard) => AiCard) => setRes((r) => (r ? { ...r, card: fn(r.card) } : r));

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).slice(0, 6 - photos.length);
    const urls: string[] = [];
    for (const f of list) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast("Faqat JPG, PNG yoki WEBP", "warning"); continue; }
      urls.push(await fileToDataUrl(f, 1600));
    }
    setPhotos((p) => [...p, ...urls].slice(0, 6));
  };

  const run = async () => {
    if (text.trim().length < 3) return setErr("Mahsulot haqida bir-ikki gap yozing: nomi, hajmi yoki o‘lchami, narxi.");
    setErr(""); setBusy(true); setSaved(""); setRenders({}); setUzumDone(false);
    try {
      const r = mode === "cloud" ? await aiAssistant(text, ["uz", "ru", ...langs], source ? { sku: source.sku, barcode: source.barcode } : undefined, state.settings.company) : localDraft(text);
      setRes(r);
      setTab("uzum");
      setTimeout(() => resRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "AI javob bermadi");
    } finally {
      setBusy(false);
    }
  };

  const renderAll = async (bd = backdrop) => {
    if (!photos[0]) return;
    setRendering(true);
    try {
      const out: Partial<Record<PlatformKey, string>> = {};
      for (const k of Object.keys(PLATFORM_SIZES) as PlatformKey[]) out[k] = (await studioRender(photos[0], PLATFORM_SIZES[k], bd)).url;
      setRenders(out);
    } catch {
      toast("Rasmni qayta ishlab bo‘lmadi", "warning");
    } finally {
      setRendering(false);
    }
  };
  useEffect(() => { if (res && photos[0]) void renderAll(); }, [res, photos[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const downloadImg = (k: PlatformKey) => {
    const url = renders[k];
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(card?.name || "mahsulot").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40)}-${k}.jpg`;
    a.click();
  };

  const translateTo = async (lang: string) => {
    if (!card || mode !== "cloud") return toast("Tarjima ro‘yxatdan o‘tgach ishlaydi", "info");
    try {
      const [n, d] = await Promise.all([aiTranslate(card.uzum.title_uz || card.name, lang), aiTranslate(card.uzum.desc_uz || card.website.desc, lang)]);
      setRes((r) => (r ? { ...r, translations: { ...r.translations, [lang]: { name: n.text, desc: d.text } } } : r));
      toast(`${LANG_NAME[lang]} tarjimasi tayyor`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Tarjima bo‘lmadi", "warning");
    }
  };

  const save = async () => {
    if (!card) return;
    if (!can("products.edit")) return toast("Mahsulot qo‘shishga ruxsatingiz yo‘q", "warning");
    try {
      const imgs: string[] = [];
      const main = renders.website || photos[0];
      if (main) imgs.push(await persistImage(main, mode));
      for (const ph of photos.slice(1)) imgs.push(await persistImage(ph, mode));
      const base0: Product = source ?? emptyProduct(state.settings.defaultLang);
      const content = { ...base0.content } as Record<string, string>;
      const put = (k: string, v: string) => { if (v) content[k] = v; };
      put("marketplace_uz", card.uzum.desc_uz); put("marketplace_ru", card.uzum.desc_ru || card.wildberries.desc);
      put("telegram_uz", card.telegram.post); put("seo_uz", card.website.desc);
      for (const [pk, obj] of Object.entries({ uzum: card.uzum, wildberries: card.wildberries, yandex: card.yandex, olx: card.olx, telegram: card.telegram, website: card.website }))
        for (const [fk, v] of Object.entries(obj)) put(`as_${pk}_${fk}`, String(v));
      for (const [l, v] of Object.entries(res?.translations ?? {})) { put(`as_name_${l}`, v.name); put(`as_desc_${l}`, v.desc); }
      const p: Product = {
        ...base0,
        id: base0.id || uid("p"),
        name: card.uzum.title_uz || card.name || base0.name,
        brand: card.brand || base0.brand,
        category: card.category || base0.category,
        price: card.price || base0.price,
        description: card.uzum.desc_uz || card.website.desc || base0.description,
        attributes: { ...base0.attributes, ...card.attributes },
        images: imgs.length ? imgs : base0.images,
        sku: base0.sku || `IMP-${Date.now().toString(36).slice(-5).toUpperCase()}`,
        content,
        listings: uzumDone ? { ...base0.listings, uzum: { status: "manual", allocated: base0.listings.uzum?.allocated ?? 0, detail: "Uzum kabinetida yaratildi — shtrix-kod orqali sinxronlanadi" } } : base0.listings,
      };
      dispatch({ type: "product/upsert", product: p });
      setSaved(p.id);
      toast(source ? "Mahsulot yangilandi" : "Mahsulot katalogga qo‘shildi");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Saqlab bo‘lmadi", "warning");
    }
  };

  return (
    <>
      <section className="as-hero">
        <div className="as-hero-ic"><Icon name="sparkles" size={22} /></div>
        <div>
          <h1>AI yordamchi</h1>
          <p>Mahsulot haqida o‘z so‘zingiz bilan yozing — AI har bir platformaga mos nom, tavsif, xususiyatlar, tarjimalar va professional rasmlarni tayyorlaydi.</p>
        </div>
      </section>

      <div className="card as-input">
        {source && <div className="as-src"><Icon name="box" size={15} /> Mavjud mahsulot asosida: <b>{source.name}</b></div>}
        <label className="as-lbl" htmlFor="as-text">Mahsulot haqida yozing</label>
        <textarea id="as-text" className="input as-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Masalan: Lumina Skin yuz kremi 50 ml, gialuron kislotali, quruq teri uchun, 89 000 so‘m. Istalgan tilda yozishingiz mumkin." maxLength={4000} />
        {!text && (
          <div className="as-ex">{EXAMPLES.map((x) => <button type="button" key={x} onClick={() => setText(x)}>{x.split(",")[0]}</button>)}</div>
        )}

        <div className="as-row">
          <div className="as-photos">
            {photos.map((ph, i) => (
              <div className="as-ph" key={i}>
                <img src={ph} alt="" />
                <button type="button" aria-label="Rasmni olib tashlash" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}><Icon name="x" size={12} /></button>
                {i === 0 && <em>Asosiy</em>}
              </div>
            ))}
            {photos.length < 6 && (
              <button type="button" className="as-add" onClick={() => fileRef.current?.click()}><Icon name="image" size={18} /><span>Rasm</span></button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
          </div>
        </div>

        <div className="as-langs">
          <span className="as-lbl">Tillar</span>
          <div className="as-chips">
            <span className="as-chip on fixed">O‘zbekcha</span>
            <span className="as-chip on fixed">Русский</span>
            {LANGS.map(([k, l]) => (
              <button type="button" key={k} className={`as-chip ${langs.includes(k) ? "on" : ""}`} onClick={() => setLangs((x) => (x.includes(k) ? x.filter((y) => y !== k) : x.length >= 6 ? x : [...x, k]))}>{langs.includes(k) && <Icon name="check" size={12} />}{l}</button>
            ))}
          </div>
        </div>

        {err && <div className="as-err"><Icon name="alert" size={15} /> {err}</div>}
        <button type="button" className="btn btn-primary as-go" onClick={run} disabled={busy}>
          {busy ? <><span className="spinner sm" /> AI tayyorlamoqda… (10–30 soniya)</> : <><Icon name="sparkles" size={17} /> AI bilan tayyorlash</>}
        </button>
        {mode === "demo" && <p className="as-note">Demo rejimida oddiy shablon ishlaydi. Haqiqiy AI (ruscha matn, tarjimalar, platforma qoidalari) ro‘yxatdan o‘tgach ishlaydi.</p>}
      </div>

      {busy && (
        <div className="card as-skel" aria-hidden>
          {[80, 60, 95, 70].map((w, i) => <i key={i} style={{ width: `${w}%`, animationDelay: `${i * 0.12}s` }} />)}
        </div>
      )}

      {card && !busy && (
        <div ref={resRef} className="as-res">
          <div className="card as-sum">
            <div className="as-sum-img">{renders.website || photos[0] ? <img src={renders.website || photos[0]} alt="" /> : <Icon name="image" size={28} />}</div>
            <div className="as-sum-b">
              <small>{[card.brand, card.category].filter(Boolean).join(" · ") || "Mahsulot"}</small>
              <textarea className="as-name" rows={2} value={card.name} onChange={(e) => setCard((c) => ({ ...c, name: e.target.value }))} aria-label="Mahsulot nomi" />
              <div className="as-price">
                <input type="number" inputMode="numeric" value={card.price || ""} placeholder="Narx" onChange={(e) => setCard((c) => ({ ...c, price: Math.max(0, Number(e.target.value)) }))} aria-label="Narx" /> <span>so‘m</span>
              </div>
              {Object.keys(card.attributes).length > 0 && (
                <div className="as-attrs">{Object.entries(card.attributes).map(([k, v]) => <span key={k}><em>{k}</em> {v}</span>)}</div>
              )}
            </div>
          </div>

          {card.missing.length > 0 && (
            <div className="as-miss">
              <b><Icon name="alert" size={15} /> Aniqroq bo‘lishi uchun qo‘shing:</b>
              <ul>{card.missing.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}

          <div className="card">
            <div className="as-tabs" role="tablist">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
                  {t.ch ? <ChannelDot ch={{ id: t.ch }} size={20} /> : <Icon name="globe" size={16} />}{t.label}
                </button>
              ))}
            </div>
            <div className="as-body">
              {tab === "uzum" && (
                <>
                  <div className="as-uz">
                    <b>Uzum Market'ga joylash — 4 qadam</b>
                    <ol>
                      <li><a href="https://seller.uzum.uz" target="_blank" rel="noopener noreferrer">Uzum sotuvchi kabinetini oching</a> → “Mahsulot qo‘shish”.</li>
                      <li>Pastdagi nom, qisqa va to‘liq tavsifni <b>Nusxa</b> tugmasi bilan ko‘chiring (UZ va RU).</li>
                      <li>Rasmlar bo‘limidan <b>Uzum 3:4</b> rasmini yuklab olib, kabinetga qo‘ying.</li>
                      <li>Shtrix-kodni bir xil kiriting — keyin narx, qoldiq va buyurtmalar avtomatik sinxronlanadi.</li>
                    </ol>
                    <label className="checkbox"><input type="checkbox" checked={uzumDone} onChange={(e) => setUzumDone(e.target.checked)} /> Uzum kabinetida kartochka yaratdim</label>
                  </div>
                  <Field label="Nomi (UZ)" rows={1} limit={90} value={card.uzum.title_uz} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, title_uz: v } }))} />
                  <Field label="Название (RU)" rows={1} limit={90} value={card.uzum.title_ru} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, title_ru: v } }))} />
                  <Field label="Qisqa tavsif (UZ)" limit={350} value={card.uzum.short_uz} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, short_uz: v } }))} />
                  <Field label="Краткое описание (RU)" limit={350} value={card.uzum.short_ru} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, short_ru: v } }))} />
                  <Field label="To‘liq tavsif (UZ)" rows={7} value={card.uzum.desc_uz} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, desc_uz: v } }))} />
                  <Field label="Полное описание (RU)" rows={7} value={card.uzum.desc_ru} onChange={(v) => setCard((c) => ({ ...c, uzum: { ...c.uzum, desc_ru: v } }))} />
                  {Object.keys(card.attributes).length > 0 && <Field label="Xususiyatlar" rows={4} value={Object.entries(card.attributes).map(([k, v]) => `${k}: ${v}`).join("\n")} onChange={() => {}} />}
                </>
              )}
              {tab === "wildberries" && (
                <>
                  <Field label="Наименование" rows={1} limit={60} value={card.wildberries.title} onChange={(v) => setCard((c) => ({ ...c, wildberries: { ...c.wildberries, title: v } }))} />
                  <Field label="Описание" rows={8} limit={1500} value={card.wildberries.desc} onChange={(v) => setCard((c) => ({ ...c, wildberries: { ...c.wildberries, desc: v } }))} />
                </>
              )}
              {tab === "yandex" && (
                <>
                  <Field label="Название" rows={1} limit={120} value={card.yandex.title} onChange={(v) => setCard((c) => ({ ...c, yandex: { ...c.yandex, title: v } }))} />
                  <Field label="Описание" rows={8} value={card.yandex.desc} onChange={(v) => setCard((c) => ({ ...c, yandex: { ...c.yandex, desc: v } }))} />
                </>
              )}
              {tab === "olx" && (
                <>
                  <Field label="E’lon sarlavhasi" rows={1} limit={70} value={card.olx.title} onChange={(v) => setCard((c) => ({ ...c, olx: { ...c.olx, title: v } }))} />
                  <Field label="E’lon matni" rows={8} value={card.olx.desc} onChange={(v) => setCard((c) => ({ ...c, olx: { ...c.olx, desc: v } }))} />
                </>
              )}
              {tab === "telegram" && (
                <>
                  <Field label="Kanal posti" rows={9} limit={1024} value={card.telegram.post} onChange={(v) => setCard((c) => ({ ...c, telegram: { post: v } }))} />
                  <div className="as-tgprev"><div className="as-tgb">{renders.telegram && <img src={renders.telegram} alt="" />}<p>{card.telegram.post}</p><span>🛒 Buyurtma berish</span></div></div>
                </>
              )}
              {tab === "website" && (
                <>
                  <Field label="SEO sarlavha" rows={1} limit={60} value={card.website.seo_title} onChange={(v) => setCard((c) => ({ ...c, website: { ...c.website, seo_title: v } }))} />
                  <Field label="Meta tavsif" limit={155} value={card.website.meta} onChange={(v) => setCard((c) => ({ ...c, website: { ...c.website, meta: v } }))} />
                  <Field label="Sahifa tavsifi" rows={7} value={card.website.desc} onChange={(v) => setCard((c) => ({ ...c, website: { ...c.website, desc: v } }))} />
                </>
              )}
              {tab === "langs" && (
                <>
                  {Object.keys(res!.translations).length === 0 && <p className="as-note">Qo‘shimcha til tanlanmagan. Pastdan istalgan tilni bosing — nom va tavsif tarjima qilinadi.</p>}
                  {Object.entries(res!.translations).map(([l, v]) => (
                    <div key={l} className="as-tr">
                      <h4>{LANG_NAME[l] ?? l}</h4>
                      <Field label="Nomi" rows={1} value={v.name} onChange={(x) => setRes((r) => (r ? { ...r, translations: { ...r.translations, [l]: { ...v, name: x } } } : r))} />
                      <Field label="Tavsif" rows={5} value={v.desc} onChange={(x) => setRes((r) => (r ? { ...r, translations: { ...r.translations, [l]: { ...v, desc: x } } } : r))} />
                    </div>
                  ))}
                  <div className="as-more">
                    <span className="as-lbl">Yana tarjima qilish:</span>
                    <div className="as-chips">{LANGS.filter(([k]) => !res!.translations[k]).map(([k, l]) => <TrButton key={k} label={l} onClick={() => translateTo(k)} />)}</div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="card as-imgs">
            <div className="card-h">
              <div><h3>Professional rasmlar</h3><small>Har bir platforma o‘lchamida · mahsulotning o‘zi o‘zgartirilmaydi</small></div>
            </div>
            {!photos[0] ? (
              <div className="as-noimg">
                <Icon name="image" size={22} />
                <p>Mahsulot rasmini qo‘shing — AI uni oq yoki studiya fonida, markazda, soya bilan har bir platforma o‘lchamida tayyorlaydi.</p>
                <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} /> Rasm yuklash</button>
              </div>
            ) : (
              <>
                <div className="as-bd">
                  {(Object.keys(BACKDROPS) as Backdrop[]).map((k) => (
                    <button type="button" key={k} className={backdrop === k ? "on" : ""} onClick={() => { setBackdrop(k); void renderAll(k); }}>
                      <i style={{ background: `radial-gradient(circle, ${BACKDROPS[k].from}, ${BACKDROPS[k].to})` }} />{BACKDROPS[k].label}
                    </button>
                  ))}
                </div>
                <div className={`as-grid ${rendering ? "busy" : ""}`}>
                  {(Object.keys(PLATFORM_SIZES) as PlatformKey[]).map((k) => (
                    <div key={k} className="as-gi">
                      <div className="as-gi-img" style={{ aspectRatio: `${PLATFORM_SIZES[k].w}/${PLATFORM_SIZES[k].h}` }}>{renders[k] ? <img src={renders[k]} alt="" /> : <span className="spinner sm" />}</div>
                      <div className="as-gi-f"><div><b>{PLATFORM_SIZES[k].label}</b><small>{PLATFORM_SIZES[k].note}</small></div><button type="button" className="as-copy" disabled={!renders[k]} onClick={() => downloadImg(k)} aria-label="Yuklab olish"><Icon name="download" size={14} /></button></div>
                    </div>
                  ))}
                </div>
                <p className="as-note">Bir xil (oq yoki kulrang) fonda olingan rasmlarda fon to‘liq almashtiriladi. Murakkab fonli rasmlarda mahsulot kesilmasdan markazga joylanadi.</p>
              </>
            )}
          </div>

          <div className="as-save">
            {saved ? (
              <>
                <div className="as-ok"><Icon name="check" size={16} /> Katalogda saqlandi</div>
                <button type="button" className="btn btn-ghost" onClick={() => go(`${base}/products?edit=${saved}`)}><Icon name="edit" size={16} /> Kartani ochish</button>
                <button type="button" className="btn btn-primary" onClick={() => go(`${base}/products`)}><Icon name="send" size={16} /> Kanallarga joylash</button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" onClick={run}><Icon name="refresh" size={16} /> Qayta yaratish</button>
                <button type="button" className="btn btn-primary" onClick={save}><Icon name="check" size={16} /> {source ? "Mahsulotni yangilash" : "Katalogga saqlash"}</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function TrButton({ label, onClick }: { label: string; onClick: () => Promise<void> }) {
  const [b, setB] = useState(false);
  return <button type="button" className="as-chip" disabled={b} onClick={async () => { setB(true); await onClick(); setB(false); }}>{b ? <span className="spinner sm" /> : <Icon name="plus" size={12} />}{label}</button>;
}
