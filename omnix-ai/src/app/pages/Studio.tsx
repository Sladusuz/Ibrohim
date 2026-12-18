import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, go, useToast } from "../../components/ui";
import { KIND_LABEL, generate, translateCategory, translateName, type ContentKind, type Tone } from "../../lib/ai";
import { FORMATS, fileToDataUrl, renderFormat, type FormatKey } from "../../lib/image";
import { api, persistImage } from "../../lib/api";
import { useStore } from "../../lib/store";
import type { Lang } from "../../lib/types";
import { productThumb } from "./Products";

const KINDS: ContentKind[] = ["marketplace", "telegram", "seo"];
const LANGS: [Lang, string][] = [["uz", "O‘zbekcha"], ["ru", "Русский"], ["en", "English"]];

export function Studio({ query }: { query: URLSearchParams }) {
  const { state, dispatch, can, base, mode: storeMode } = useStore();
  const toast = useToast();
  const [pid, setPid] = useState(query.get("id") ?? state.products[0]?.id ?? "");
  const [mode, setMode] = useState<"text" | "translate" | "image">("text");
  const [lang, setLang] = useState<Lang>("uz");
  const [tone, setTone] = useState<Tone>("neutral");
  const [includePrice, setIncludePrice] = useState(true);
  const [shop, setShop] = useState("@demo_shop");
  const [drafts, setDrafts] = useState<Partial<Record<ContentKind, string>>>({});
  const [warn, setWarn] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const p = state.products.find((x) => x.id === pid);

  const qid = query.get("id");
  useEffect(() => {
    if (qid) setPid(qid);
  }, [qid]);

  useEffect(() => {
    if (!p) return;
    const saved: Partial<Record<ContentKind, string>> = {};
    for (const k of KINDS) if (p.content[`${k}_${lang}`]) saved[k] = p.content[`${k}_${lang}`];
    setDrafts(saved);
    setWarn([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid, lang]);

  const [model, setModel] = useState("");

  const run = async () => {
    if (!p) return;
    setBusy(true);
    const out: Partial<Record<ContentKind, string>> = {};
    const w = new Set<string>();
    const local = (k: ContentKind) => {
      const r = generate(k, p, { tone, lang, includePrice, shopHandle: shop });
      r.warnings.forEach((x) => w.add(x));
      return r.text;
    };
    let used = "";
    if (storeMode === "cloud") {
      const { images: _omit, content: _c, ...facts } = p;
      void _omit; void _c;
      const res = await Promise.allSettled(KINDS.map((k) => api<{ text: string; model: string }>("/api/ai/generate", { body: { kind: k, lang, tone, includePrice, shop, product: facts } })));
      let failed = 0;
      res.forEach((r, i) => {
        const k = KINDS[i];
        if (r.status === "fulfilled") { out[k] = r.value.text; used = r.value.model; }
        else { out[k] = local(k); failed++; }
      });
      if (failed) w.add(`${failed} ta matn uchun AI javob bermadi — shablon matni qo‘yildi.`);
    } else {
      await new Promise((r) => setTimeout(r, 500));
      for (const k of KINDS) out[k] = local(k);
    }
    setModel(used ? used.split("/").pop()! : "shablon generator");
    setDrafts(out);
    setWarn([...w]);
    setBusy(false);
    toast("Kontent tayyorlandi — ko‘rib chiqing va saqlang");
  };

  const save = (k: ContentKind) => {
    if (!p || !drafts[k]) return;
    dispatch({ type: "product/content", id: p.id, key: `${k}_${lang}`, text: drafts[k]! });
    toast(`${KIND_LABEL[k]} saqlandi`);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Nusxa olindi", "info");
    } catch {
      toast("Nusxa olib bo‘lmadi", "warning");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>AI Studio</h1>
          <p>Bitta mahsulotdan — turli formatdagi kontent</p>
        </div>
        <div className="seg">
          <button className={mode === "text" ? "on" : ""} onClick={() => setMode("text")}>Matnlar</button>
          <button className={mode === "translate" ? "on" : ""} onClick={() => setMode("translate")}>Tarjimalar</button>
          <button className={mode === "image" ? "on" : ""} onClick={() => setMode("image")}>Rasm vositalari</button>
        </div>
      </div>

      <div className="notice info">
        <Icon name="shield" />
        <span><b>Ma’lumotlar yaxlitligi:</b> kontent faqat mahsulot kartasidagi tasdiqlangan maydonlardan tuziladi; asl qadoq va rasm o‘zgartirilmaydi. {storeMode === "cloud" ? "Matnlar Cloudflare Workers AI (Llama 3.3) orqali yaratiladi; har bir matnni saqlashdan oldin tekshiring." : "Demo rejimida brauzerdagi shablon generator ishlaydi; ro‘yxatdan o‘tgach haqiqiy AI ishlaydi."}</span>
      </div>

      <div className="studio">
        <div className="card">
          <div className="card-h"><h3>Manba mahsulot</h3></div>
          <div className="card-pad col">
            <select className="select" value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Mahsulot">
              {state.products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            {p && (
              <>
                <img className="st-src-img" src={productThumb(p)} alt={p.name} style={{ width: "100%", aspectRatio: "1", objectFit: "contain", borderRadius: 14, background: "#f8fafc", border: "1px solid var(--line)" }} />
                <div className="small col" style={{ gap: 6 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">SKU</span><b>{p.sku}</b></div>
                  <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Brend</span><b>{p.brand}</b></div>
                  <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Kategoriya</span><b>{p.category}</b></div>
                  {Object.entries(p.attributes).map(([k, v]) => <div key={k} className="row" style={{ justifyContent: "space-between" }}><span className="muted">{k}</span><b>{v}</b></div>)}
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => go(`${base}/products?edit=${p.id}`)}><Icon name="edit" size={14} /> Kartani tahrirlash</button>
              </>
            )}
          </div>
        </div>

        {p && mode === "text" && (
          <div className="col" style={{ gap: 16 }}>
            <div className="card card-pad row st-ctrl" style={{ gap: 16 }}>
              <label className="field" style={{ width: 160 }}><span>Til</span>
                <select className="select" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
              <label className="field" style={{ width: 160 }}><span>Ohang</span>
                <select className="select" value={tone} onChange={(e) => setTone(e.target.value as Tone)}><option value="neutral">Neytral</option><option value="friendly">Do‘stona</option><option value="premium">Premium</option></select>
              </label>
              <label className="field" style={{ width: 180 }}><span>Telegram / do‘kon</span>
                <input className="input" value={shop} onChange={(e) => setShop(e.target.value)} />
              </label>
              <label className="checkbox" style={{ marginTop: 22 }}><input type="checkbox" checked={includePrice} onChange={(e) => setIncludePrice(e.target.checked)} /> Narxni qo‘shish</label>
              <span style={{ flex: 1 }} />
              <button className="btn btn-primary" onClick={run} disabled={busy} style={{ marginTop: 22 }}><Icon name="sparkles" size={16} /> {busy ? "Tayyorlanmoqda…" : "Kontent yaratish"}</button>
            </div>
            {model && <p className="muted small">Model: {model}</p>}
            {warn.length > 0 && <div className="notice light"><Icon name="alert" /><div>{warn.map((w) => <div key={w}>{w}</div>)}</div></div>}
            <div className="split-eq">
              {KINDS.map((k) => (
                <div className="card" key={k}>
                  <div className="card-h">
                    <h3>{KIND_LABEL[k]}</h3>
                    <div className="row" style={{ gap: 6 }}>
                      {p.content[`${k}_${lang}`] && <Badge cls="b-green">Saqlangan</Badge>}
                      <small>{(drafts[k] ?? "").length} belgi</small>
                    </div>
                  </div>
                  <div className="card-pad col">
                    <textarea className="textarea" style={{ minHeight: 200 }} value={drafts[k] ?? ""} placeholder="“Kontent yaratish” tugmasini bosing" onChange={(e) => setDrafts((d) => ({ ...d, [k]: e.target.value }))} aria-label={KIND_LABEL[k]} />
                    <div className="row">
                      <button className="btn btn-ghost btn-sm" disabled={!drafts[k]} onClick={() => copy(drafts[k]!)}><Icon name="copy" size={14} /> Nusxa</button>
                      <button className="btn btn-green btn-sm" disabled={!drafts[k] || !can("content.edit")} onClick={() => save(k)}><Icon name="check" size={14} /> Tasdiqlash va saqlash</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {p && mode === "translate" && <Translations pid={p.id} />}
        {p && mode === "image" && <ImageTools pid={p.id} />}
      </div>
    </>
  );
}

function Translations({ pid }: { pid: string }) {
  const { state } = useStore();
  const p = state.products.find((x) => x.id === pid)!;
  const rows = LANGS.map(([l, label]) => {
    const n = translateName(p.name, l);
    const g = generate("marketplace", p, { tone: "neutral", lang: l, includePrice: true, shopHandle: "" });
    return { l, label, name: n.text, unknown: n.unknown, cat: translateCategory(p.category, l), text: g.text };
  });
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="grid-3-tr">
        {rows.map((r) => (
          <div className="card" key={r.l}>
            <div className="card-h"><h3>{r.label}</h3>{r.unknown.length ? <Badge cls="b-amber">Tekshirish kerak</Badge> : <Badge cls="b-green">Tayyor</Badge>}</div>
            <div className="card-pad col">
              <div><small className="muted">Nomi</small><b style={{ display: "block" }}>{r.name}</b></div>
              <div><small className="muted">Kategoriya</small><div>{r.cat}</div></div>
              <div className="out small" style={{ background: "#f8fafc", padding: 12, borderRadius: 10, maxHeight: 260, overflow: "auto" }}>{r.text}</div>
              {r.unknown.length > 0 && <small className="field-err">Lug‘atda yo‘q: {r.unknown.join(", ")}</small>}
            </div>
          </div>
        ))}
      </div>
      <p className="muted small">Bu sahifa kosmetika lug‘ati asosida tezkor tarjima ko‘rsatadi; brend nomlari tarjima qilinmaydi. To‘liq AI tarjima uchun “Matnlar” bo‘limida tilni tanlab kontent yarating.</p>
    </div>
  );
}

function ImageTools({ pid }: { pid: string }) {
  const { state, dispatch, can, mode } = useStore();
  const toast = useToast();
  const p = state.products.find((x) => x.id === pid)!;
  const [src, setSrc] = useState<string>(p.images[0] ?? "");
  const [clean, setClean] = useState(true);
  const [padding, setPadding] = useState(0.08);
  const [out, setOut] = useState<Partial<Record<FormatKey, string>>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const keys = useMemo(() => Object.keys(FORMATS) as FormatKey[], []);

  useEffect(() => { setSrc(p.images[0] ?? ""); setOut({}); }, [pid, p.images]);

  const render = async () => {
    if (!src) return toast("Avval rasm tanlang yoki yuklang", "warning");
    setBusy(true);
    try {
      const res: Partial<Record<FormatKey, string>> = {};
      let cleaned = 0;
      for (const k of keys) {
        const r = await renderFormat(src, k, { clean, padding });
        res[k] = r.url;
        cleaned = r.cleaned;
      }
      setOut(res);
      toast(clean ? `Tayyor. Fon tozalandi: ~${Math.round(cleaned * 100)}% maydon` : "Formatlar tayyor");
    } catch {
      toast("Rasmni qayta ishlab bo‘lmadi", "warning");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card card-pad col">
        <div className="row">
          <div className="img-row">
            {p.images.map((im, i) => (
              <button key={i} className="img-tile" style={{ outline: src === im ? "3px solid var(--blue)" : undefined, cursor: "pointer", padding: 0 }} onClick={() => setSrc(im)} aria-label={`Rasm ${i + 1}`}>
                <img src={im} alt="" />
              </button>
            ))}
            <button className="img-tile" style={{ display: "grid", placeItems: "center", cursor: "pointer" }} onClick={() => fileRef.current?.click()} aria-label="Rasm yuklash"><Icon name="upload" /></button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = "";
              try {
                const url = await persistImage(await fileToDataUrl(f, 1600), mode);
                setSrc(url);
                if (can("products.edit")) dispatch({ type: "product/upsert", product: { ...p, images: [...p.images, url] } });
              } catch (err) {
                toast(err instanceof Error ? err.message : "Rasmni yuklab bo‘lmadi", "warning");
              }
            }} />
          </div>
          {!p.images.length && <p className="muted small">Bu mahsulotda rasm yo‘q — mahsulot suratini yuklang (oq yoki bir xil fonli studiya surati eng yaxshi natija beradi).</p>}
        </div>
        <div className="row" style={{ gap: 20 }}>
          <label className="checkbox"><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} /> Fonni tozalash (oq fon)</label>
          <label className="row small">Chekka bo‘shliq
            <input type="range" min={0} max={0.2} step={0.01} value={padding} onChange={(e) => setPadding(Number(e.target.value))} aria-label="Chekka bo‘shliq" />
            {Math.round(padding * 100)}%
          </label>
          <span style={{ flex: 1 }} />
          <button className="btn btn-primary" onClick={render} disabled={busy || !src}><Icon name="image" size={16} /> {busy ? "Qayta ishlanmoqda…" : "Barcha formatlarni yaratish"}</button>
        </div>
        <p className="muted small">Rasm “contain” rejimida joylanadi: mahsulot va qadoq kesilmaydi, cho‘zilmaydi va qayta chizilmaydi. Fon tozalash faqat burchaklardan bog‘langan bir xil rangli fonni oqlaydi.</p>
      </div>
      <div className="grid-4-img">
        {keys.map((k) => (
          <div className="card" key={k}>
            <div className="card-h"><h3>{k}</h3><small>{FORMATS[k].w}×{FORMATS[k].h}</small></div>
            <div className="card-pad col">
              <div style={{ aspectRatio: `${FORMATS[k].w}/${FORMATS[k].h}`, background: "repeating-conic-gradient(#f1f5f9 0 25%, #fff 0 50%) 0 0/16px 16px", borderRadius: 10, overflow: "hidden", border: "1px solid var(--line)", display: "grid", placeItems: "center" }}>
                {out[k] ? <img src={out[k]} alt={`${p.name} ${k}`} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span className="muted small">—</span>}
              </div>
              <small className="muted">{FORMATS[k].label}</small>
              <div className="row" style={{ gap: 6 }}>
                <a className={`btn btn-ghost btn-sm ${out[k] ? "" : "disabled"}`} href={out[k]} download={`${p.sku}-${k.replace(":", "x")}.jpg`} style={{ pointerEvents: out[k] ? undefined : "none", opacity: out[k] ? 1 : 0.5 }}><Icon name="download" size={14} /> Yuklab olish</a>
                <button className="btn btn-ghost btn-sm" disabled={!out[k] || !can("products.edit")} onClick={async () => {
                  try {
                    const url = await persistImage(out[k]!, mode);
                    dispatch({ type: "product/upsert", product: { ...p, images: [...p.images, url] } });
                    toast("Rasm mahsulot kartasiga qo‘shildi");
                  } catch (err) {
                    toast(err instanceof Error ? err.message : "Rasmni saqlab bo‘lmadi", "warning");
                  }
                }}>Saqlash</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
