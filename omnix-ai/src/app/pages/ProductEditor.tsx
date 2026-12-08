import { useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { ChannelDot, Modal, useToast } from "../../components/ui";
import { fileToDataUrl } from "../../lib/image";
import { api, persistImage } from "../../lib/api";
import { useStore } from "../../lib/store";
import { usePublishAll, usePublishTargets } from "../../lib/actions";
import type { ChannelId, Lang, Product } from "../../lib/types";
import { isValidEan13, nowIso, uid } from "../../lib/utils";

const CHANNEL_ATTR_HINTS: Partial<Record<ChannelId, string[]>> = {
  uzum: ["Kafolat"],
  wildberries: ["subjectID"],
  instagram: ["Hashteglar", "Mahsulot tegi"],
  telegram: ["Kanal", "Tugma matni"],
  website: ["URL slug", "Meta sarlavha"],
  olx: ["category_id", "state"],
  yandex: ["category", "marketCategoryId"],
  facebook: ["Katalog ID"],
};

export function emptyProduct(lang: Lang): Product {
  const t = nowIso();
  return {
    id: uid("p"), name: "", sku: "", barcode: "", brand: "", category: "", price: 0, cost: 0, stock: 0,
    description: "", language: lang, images: [], attributes: {}, channelAttributes: {}, listings: {}, content: {}, createdAt: t, updatedAt: t,
  };
}

export function ProductEditor({ initial, onClose }: { initial: Product; onClose: () => void }) {
  const { state, dispatch, can, mode } = useStore();
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const [p, setP] = useState<Product>(initial);
  const [tab, setTab] = useState<"main" | "media" | "attrs" | "channels">("main");
  const [attrCh, setAttrCh] = useState<ChannelId>("uzum");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const isNew = !state.products.some((x) => x.id === initial.id);
  const categories = Array.from(new Set(state.products.map((x) => x.category).filter(Boolean)));
  const brands = Array.from(new Set(state.products.map((x) => x.brand).filter(Boolean)));

  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!p.name.trim()) e.name = "Mahsulot nomini kiriting";
    if (!p.sku.trim()) e.sku = "SKU majburiy";
    else if (state.products.some((x) => x.sku === p.sku.trim() && x.id !== p.id)) e.sku = "Bu SKU boshqa mahsulotda bor";
    if (p.barcode && !isValidEan13(p.barcode)) e.barcode = "EAN-13 nazorat raqami noto‘g‘ri";
    if (!(p.price > 0)) e.price = "Narx 0 dan katta bo‘lsin";
    if (p.stock < 0) e.stock = "Manfiy bo‘lishi mumkin emas";
    setErrors(e);
    if (Object.keys(e).length) setTab("main");
    return !Object.keys(e).length;
  };

  const targets = usePublishTargets();
  const publishAll = usePublishAll();
  const save = (everywhere = false) => {
    if (!validate()) return toast("Formadagi xatolarni tuzating", "warning");
    const product = { ...p, name: p.name.trim(), sku: p.sku.trim() };
    dispatch({ type: "product/upsert", product });
    toast(isNew ? "Mahsulot qo‘shildi" : "O‘zgarishlar saqlandi");
    onClose();
    if (everywhere) void publishAll([product]);
  };

  const addImages = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, 8 - p.images.length);
    setUploading(true);
    try {
      const urls = await Promise.all(list.map(async (f) => persistImage(await fileToDataUrl(f), mode)));
      setP((x) => ({ ...x, images: [...x.images, ...urls] }));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Rasmni o‘qib bo‘lmadi", "warning");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const kv = (obj: Record<string, string>, onChange: (o: Record<string, string>) => void, hints: string[] = []) => {
    const entries = Object.entries(obj);
    return (
      <div className="col">
        {entries.map(([k, v], i) => (
          <div className="row" key={i} style={{ flexWrap: "nowrap" }}>
            <input className="input" value={k} placeholder="Atribut" aria-label="Atribut nomi" onChange={(e) => {
              const next = [...entries];
              next[i] = [e.target.value, v];
              onChange(Object.fromEntries(next));
            }} />
            <input className="input" value={v} placeholder="Qiymat" aria-label="Atribut qiymati" onChange={(e) => onChange({ ...obj, [k]: e.target.value })} />
            <button className="btn btn-ghost btn-sm" aria-label="O‘chirish" onClick={() => onChange(Object.fromEntries(entries.filter((_, j) => j !== i)))}><Icon name="trash" size={14} /></button>
          </div>
        ))}
        <div className="row">
          <button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...obj, [`Atribut ${entries.length + 1}`]: "" })}><Icon name="plus" size={14} /> Atribut qo‘shish</button>
          {hints.filter((h) => !(h in obj)).map((h) => (
            <button key={h} className="btn btn-ghost btn-sm" onClick={() => onChange({ ...obj, [h]: "" })}>+ {h}</button>
          ))}
        </div>
      </div>
    );
  };

  const field = (label: string, key: string, node: React.ReactNode, cls = "", hint?: string) => (
    <label className={`field ${cls}`}>
      <span>{label}</span>
      {node}
      {errors[key] ? <small className="field-err">{errors[key]}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );

  return (
    <Modal
      title={isNew ? "Yangi mahsulot" : `Tahrirlash: ${initial.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button>
          {targets.length > 0 && can("channels.manage") && (
            <button className="btn btn-ghost mf-wide" onClick={() => save(true)} disabled={!can("products.edit")} title={targets.map((t) => t.name).join(", ")}><Icon name="send" size={16} /> Saqlash va {targets.length} ta kanalga joylash</button>
          )}
          <button className="btn btn-primary" onClick={() => save()} disabled={!can("products.edit")}><Icon name="check" size={16} /> Saqlash</button>
        </>
      }
    >
      <div className="tabs" style={{ marginBottom: 20 }}>
        {[["main", "Asosiy ma’lumotlar"], ["media", `Rasmlar (${p.images.length})`], ["attrs", "Atributlar"], ["channels", "Kanallar"]].map(([k, l]) => (
          <button key={k} className={`tab ${tab === k ? "on" : ""}`} onClick={() => setTab(k as typeof tab)}>{l}</button>
        ))}
      </div>

      {tab === "main" && (
        <div className="form-grid">
          {field("Mahsulot nomi *", "name", <input className="input" value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="Masalan: Namlantiruvchi yuz kremi 50 ml" />, "span-2")}
          {field("SKU *", "sku", <input className="input" value={p.sku} onChange={(e) => set("sku", e.target.value.toUpperCase())} placeholder="LUM-1001" />)}
          {field("Shtrix-kod (EAN-13)", "barcode", <input className="input" value={p.barcode} inputMode="numeric" onChange={(e) => set("barcode", e.target.value.replace(/\D/g, "").slice(0, 13))} placeholder="4780000000000" />, "", "Uzum Market uchun majburiy")}
          {field("Brend", "brand", <><input className="input" list="brands" value={p.brand} onChange={(e) => set("brand", e.target.value)} /><datalist id="brands">{brands.map((b) => <option key={b} value={b} />)}</datalist></>)}
          {field("Kategoriya", "category", <><input className="input" list="cats" value={p.category} onChange={(e) => set("category", e.target.value)} /><datalist id="cats">{categories.map((b) => <option key={b} value={b} />)}</datalist></>)}
          {field("Sotuv narxi, so‘m *", "price", <input className="input" type="number" min={0} step={100} value={p.price || ""} onChange={(e) => set("price", Number(e.target.value))} />)}
          {field("Tannarx, so‘m", "cost", <input className="input" type="number" min={0} step={100} value={p.cost || ""} onChange={(e) => set("cost", Number(e.target.value))} />, "", p.price && p.cost ? `Marja: ${Math.round(((p.price - p.cost) / p.price) * 100)}%` : "Foyda taxmini uchun")}
          {field("Ombordagi qoldiq", "stock", <input className="input" type="number" min={0} value={p.stock} onChange={(e) => set("stock", Math.floor(Number(e.target.value)))} />)}
          {field("Kontent tili", "language", (
            <select className="select" value={p.language} onChange={(e) => set("language", e.target.value as Lang)}>
              <option value="uz">O‘zbekcha</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          ))}
          {field("Tavsif (tasdiqlangan ma’lumotlar)", "description", <textarea className="textarea" value={p.description} onChange={(e) => set("description", e.target.value)} placeholder="Faqat tasdiqlangan faktlar: tarkib, hajm, qo‘llash usuli…" />, "span-3", "AI studiya faqat shu ma’lumotlardan foydalanadi")}
        </div>
      )}

      {tab === "media" && (
        <div className="col">
          <div
            className="drop"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("over"); }}
            onDragLeave={(e) => e.currentTarget.classList.remove("over")}
            onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove("over"); addImages(e.dataTransfer.files); }}
          >
            <Icon name="image" size={28} />
            <p style={{ marginTop: 8 }}>{uploading ? <b>Yuklanmoqda…</b> : <><b>Rasmlarni bu yerga tashlang</b> yoki bosing</>}</p>
            <p className="muted small">JPG, PNG, WEBP · 8 tagacha · asl qadoq ko‘rinishi saqlanadi</p>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addImages(e.target.files)} />
          </div>
          <div className="img-row">
            {p.images.map((src, i) => (
              <div className="img-tile" key={i}>
                <img src={src} alt={`${p.name} — rasm ${i + 1}`} />
                <button onClick={() => set("images", p.images.filter((_, j) => j !== i))} aria-label="Rasmni o‘chirish">×</button>
              </div>
            ))}
          </div>
          <p className="muted small">Kanallar uchun o‘lcham moslash va fon tozalash — “AI Studio → Rasm vositalari” bo‘limida.</p>
        </div>
      )}

      {tab === "attrs" && (
        <div className="col" style={{ gap: 24 }}>
          <div>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Umumiy atributlar</h3>
            {kv(p.attributes, (o) => set("attributes", o), ["Hajm", "Rang", "Ishlab chiqaruvchi mamlakat"])}
          </div>
          <div>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Kanalga xos atributlar</h3>
            <div className="seg" style={{ marginBottom: 12, flexWrap: "wrap" }}>
              {state.channels.map((c) => <button key={c.id} className={attrCh === c.id ? "on" : ""} onClick={() => setAttrCh(c.id)}>{c.name}</button>)}
            </div>
            {attrCh === "wildberries" && <WbSubjectPicker value={p.channelAttributes.wildberries?.subjectID ?? ""} onPick={(id) => set("channelAttributes", { ...p.channelAttributes, wildberries: { ...(p.channelAttributes.wildberries ?? {}), subjectID: id } })} />}
            {attrCh === "yandex" && <p className="muted small" style={{ marginBottom: 10 }}><b>category</b> — kategoriya nomi (masalan, “Кремы для лица”); Yandex uni o‘zi aniqlaydi. Aniq ID ma’lum bo‘lsa — <b>marketCategoryId</b>.</p>}
            {attrCh === "olx" && <p className="muted small" style={{ marginBottom: 10 }}><b>category_id</b> — OLX rubrikasining raqami (majburiy). Qolgan maydonlar OLX atribut kodi bo‘yicha yuboriladi (masalan <b>state</b> = new). OLX talabi: sarlavha 16+, tavsif 80+ belgi.</p>}
            {attrCh === "uzum" && <p className="muted small" style={{ marginBottom: 10 }}>Uzum’da karta kabinetda yaratiladi; Impro uni <b>shtrix-kod</b> orqali topadi va narx/qoldiqni boshqaradi.</p>}
            {kv(p.channelAttributes[attrCh] ?? {}, (o) => set("channelAttributes", { ...p.channelAttributes, [attrCh]: o }), CHANNEL_ATTR_HINTS[attrCh])}
          </div>
        </div>
      )}

      {tab === "channels" && (
        <div className="col">
          <p className="muted small">Mahsulot qaysi kanallarda sotilishini tanlang. Bir bosishda hammasiga joylash uchun pastdagi <b>“Saqlash va … ta kanalga joylash”</b> tugmasini bosing.</p>
          {state.channels.map((c) => {
            const on = !!p.listings[c.id];
            return (
              <label key={c.id} className="li" style={{ border: "1px solid var(--line)", borderRadius: 12, cursor: c.mode === "planned" ? "not-allowed" : "pointer" }}>
                <input type="checkbox" checked={on} disabled={c.mode === "planned"} onChange={(e) => {
                  const listings = { ...p.listings };
                  if (e.target.checked) listings[c.id] = { status: "draft", allocated: 0 };
                  else delete listings[c.id];
                  set("listings", listings);
                }} />
                <ChannelDot ch={c} />
                <div className="grow"><b>{c.name}</b><small>{c.note}</small></div>
              </label>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function WbSubjectPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const { mode, cloud } = useStore();
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ id: number; name: string; parent: string }[]>([]);
  const [msg, setMsg] = useState("");
  const connected = mode === "cloud" && cloud?.connections.some((c) => c.channel === "wildberries");
  const search = async () => {
    if (q.trim().length < 2) return;
    setMsg("Qidirilmoqda…");
    try {
      const r = await api<{ subjects: { id: number; name: string; parent: string }[] }>(`/api/mp/wildberries/subjects?q=${encodeURIComponent(q.trim())}`);
      setList(r.subjects);
      setMsg(r.subjects.length ? "" : "Topilmadi — boshqa so‘z bilan (ruscha) qidiring");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Xato");
    }
  };
  return (
    <div className="col" style={{ marginBottom: 12, gap: 8 }}>
      <p className="muted small">Wildberries kartasi uchun <b>predmet (subjectID)</b> majburiy.{value ? <> Tanlangan: <b>{value}</b></> : null}</p>
      {connected ? (
        <>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input className="input" placeholder="Masalan: Крем для лица" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), search())} aria-label="WB predmet qidirish" />
            <button className="btn btn-ghost btn-sm" type="button" onClick={search}>Qidirish</button>
          </div>
          {msg && <small className="muted">{msg}</small>}
          {list.length > 0 && (
            <div className="row" style={{ gap: 6 }}>
              {list.slice(0, 12).map((x) => <button key={x.id} type="button" className={`btn btn-sm ${String(x.id) === value ? "btn-primary" : "btn-ghost"}`} onClick={() => onPick(String(x.id))}>{x.name} <small className="muted">· {x.parent}</small></button>)}
            </div>
          )}
        </>
      ) : (
        <small className="muted">Wildberries ulanganidan so‘ng bu yerda WB kategoriyalarini qidirib tanlash mumkin. Hozircha ID ni qo‘lda kiriting.</small>
      )}
    </div>
  );
}
