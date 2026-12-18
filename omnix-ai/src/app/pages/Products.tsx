import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, Empty, LISTING_LABEL, Modal, go, useToast } from "../../components/ui";
import { usePublish, usePublishAll, usePublishTargets } from "../../lib/actions";
import { placeholderSvg } from "../../lib/image";
import { toCsv } from "../../lib/importer";
import { CHANNEL_META } from "../../lib/seed";
import { useStore } from "../../lib/store";
import type { ChannelId, Product } from "../../lib/types";
import { formatShort, formatSum } from "../../lib/utils";
import { download } from "../../lib/download";
import { ImportWizard } from "./ImportWizard";
import { ProductEditor, emptyProduct } from "./ProductEditor";

export function productThumb(p: Product) {
  return p.images[0] ?? placeholderSvg(p.brand || p.name, (p.name.length * 37) % 360);
}

export function Products({ query }: { query: URLSearchParams }) {
  const { state, dispatch, can, base } = useStore();
  const toast = useToast();
  const publish = usePublish();
  const publishAll = usePublishAll();
  const [q, setQ] = useState(query.get("q") ?? "");
  const [cat, setCat] = useState("");
  const [brand, setBrand] = useState("");
  const [stockF, setStockF] = useState<"" | "low" | "out">("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Product | null>(null);
  const [importing, setImporting] = useState(false);
  const [pubOpen, setPubOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [sort, setSort] = useState<"updated" | "name" | "price" | "stock">("updated");

  useEffect(() => {
    setQ(query.get("q") ?? "");
    if (query.get("new") && can("products.edit")) setEditing(emptyProduct(state.settings.defaultLang));
    if (query.get("import") && can("products.edit")) setImporting(true);
    const e = query.get("edit");
    if (e) setEditing(state.products.find((p) => p.id === e) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.toString()]);

  const cats = Array.from(new Set(state.products.map((p) => p.category))).sort();
  const brands = Array.from(new Set(state.products.map((p) => p.brand))).sort();

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return state.products
      .filter((p) => !s || [p.name, p.sku, p.barcode, p.brand].some((x) => x.toLowerCase().includes(s)))
      .filter((p) => !cat || p.category === cat)
      .filter((p) => !brand || p.brand === brand)
      .filter((p) => (stockF === "low" ? p.stock > 0 && p.stock <= state.settings.lowStock : stockF === "out" ? p.stock === 0 : true))
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "price" ? b.price - a.price : sort === "stock" ? a.stock - b.stock : b.updatedAt.localeCompare(a.updatedAt)));
  }, [state.products, q, cat, brand, stockF, sort, state.settings.lowStock]);

  const stats = useMemo(() => {
    let listings = 0, live = 0, value = 0;
    for (const p of state.products) {
      const n = Object.values(p.listings).filter((l) => l?.status === "published").length;
      listings += n; if (n) live++;
      value += p.stock * (p.cost || 0);
    }
    return {
      total: state.products.length, brands: brands.length, listings, live, value,
      low: state.products.filter((p) => p.stock > 0 && p.stock <= state.settings.lowStock).length,
      out: state.products.filter((p) => p.stock === 0).length,
    };
  }, [state.products, state.settings.lowStock, brands.length]);

  const PAGE = 10;
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [q, cat, brand, stockF, sort]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const rows = list.slice(cur * PAGE, cur * PAGE + PAGE);

  const selected = state.products.filter((p) => sel.has(p.id));
  const allOn = list.length > 0 && list.every((p) => sel.has(p.id));

  const exportCsv = (items: Product[]) => {
    const csv = toCsv(
      ["Nomi", "SKU", "Shtrix-kod", "Brend", "Kategoriya", "Narx", "Tannarx", "Qoldiq", "Tavsif", "Til", ...state.channels.map((c) => `${c.name} holati`)],
      items.map((p) => [p.name, p.sku, p.barcode, p.brand, p.category, p.price, p.cost, p.stock, p.description, p.language, ...state.channels.map((c) => (p.listings[c.id] ? LISTING_LABEL[p.listings[c.id]!.status].text : "—"))]),
    );
    download(`impro-mahsulotlar-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    toast(`${items.length} ta mahsulot eksport qilindi`);
  };

  const closeEditor = () => {
    setEditing(null);
    if (query.get("new") || query.get("edit")) go(`${base}/products`);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Mahsulotlar</h1>
          <p>Markaziy katalog — {state.products.length} ta mahsulot, barcha kanallar uchun yagona manba</p>
        </div>
        <div className="actions">
          <button className="btn btn-ghost" onClick={() => exportCsv(list)}><Icon name="download" size={16} /> Eksport</button>
          <button className="btn btn-ghost" onClick={() => setImporting(true)} disabled={!can("products.edit")}><Icon name="upload" size={16} /> <span className="hide-sm">Excel / CSV</span> Import</button>
          <button className="btn btn-primary" onClick={() => setEditing(emptyProduct(state.settings.defaultLang))} disabled={!can("products.edit")}><Icon name="plus" size={16} /> Mahsulot qo‘shish</button>
        </div>
      </div>

      <div className="os-kpis pr-kpis">
        <button className={`os-kpi ${!stockF ? "" : ""}`} onClick={() => setStockF("")}>
          <small>Jami mahsulot</small><b>{stats.total}</b><em>{stats.brands} ta brend · {cats.length} ta kategoriya</em>
          <span className="os-kpi-ic"><Icon name="box" size={17} /></span>
        </button>
        <button className="os-kpi" onClick={() => setStockF("")}>
          <small>Kanallarda sotuvda</small><b>{stats.live} <i>/ {stats.total}</i></b><em>{stats.listings} ta faol e’lon</em>
          <span className="os-kpi-ic"><Icon name="share" size={17} /></span>
        </button>
        <button className={`os-kpi ${stockF === "low" ? "on-f" : ""}`} onClick={() => setStockF(stockF === "low" ? "" : "low")}>
          <small>Kam qoldiq</small><b style={{ color: stats.low ? "#b45309" : undefined }}>{stats.low}</b><em>{stats.out ? `${stats.out} tasi tugagan` : "bosib filtrlang"}</em>
          <span className="os-kpi-ic"><Icon name="alert" size={17} /></span>
        </button>
        <div className="os-kpi accent">
          <small>Ombor qiymati</small><b>{formatShort(stats.value)} <i>so‘m</i></b><em>tannarx bo‘yicha</em>
          <span className="os-kpi-ic"><Icon name="warehouse" size={17} /></span>
        </div>
      </div>

      <div className="card">
        <div className="card-h" style={{ flexWrap: "wrap" }}>
          <div className="row m-filters" style={{ flex: 1 }}>
            <div style={{ position: "relative", minWidth: 240, flex: 1, maxWidth: 360 }}>
              <span style={{ position: "absolute", left: 12, top: 11, color: "#94a3b8" }}><Icon name="search" size={18} /></span>
              <input className="input" style={{ paddingLeft: 38 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nomi, SKU, shtrix-kod, brend" aria-label="Mahsulot qidirish" />
            </div>
            <select className="select" style={{ width: 180 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategoriya"><option value="">Kategoriya</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
            <select className="select" style={{ width: 160 }} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brend"><option value="">Brend</option>{brands.map((c) => <option key={c}>{c}</option>)}</select>
            <select className="select" style={{ width: 150 }} value={stockF} onChange={(e) => setStockF(e.target.value as typeof stockF)} aria-label="Qoldiq"><option value="">Qoldiq: hammasi</option><option value="low">Kam qoldiq</option><option value="out">Tugagan</option></select>
            <select className="select" style={{ width: 170 }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Saralash"><option value="updated">Yangi o‘zgargan</option><option value="name">Nomi (A–Z)</option><option value="price">Narx (qimmat)</option><option value="stock">Qoldiq (kam)</option></select>
          </div>
        </div>

        {sel.size > 0 && (
          <div className="row" style={{ padding: "12px 20px", background: "#eef4ff", borderBottom: "1px solid var(--line)" }}>
            <b>{sel.size} ta tanlandi</b>
            <button className="btn btn-primary btn-sm" onClick={() => setPubOpen(true)}><Icon name="send" size={14} /> Kanallarga joylash</button>
            <button className="btn btn-ghost btn-sm" onClick={() => go(`${base}/studio?id=${selected[0]?.id}`)}><Icon name="sparkles" size={14} /> AI kontent</button>
            <button className="btn btn-ghost btn-sm" onClick={() => exportCsv(selected)}><Icon name="download" size={14} /> Eksport</button>
            <button className="btn btn-danger btn-sm" onClick={() => setConfirmDel(true)} disabled={!can("products.edit")}><Icon name="trash" size={14} /> O‘chirish</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set())}>Bekor qilish</button>
          </div>
        )}

        <div className="table-wrap">
          <table className="table m-prods">
            <thead>
              <tr>
                <th style={{ width: 40 }}><input type="checkbox" aria-label="Hammasini tanlash" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(list.map((p) => p.id)))} /></th>
                <th>Mahsulot</th>
                <th>Kategoriya</th>
                <th className="num">Narx</th>
                <th className="num">Qoldiq</th>
                <th>Kanallar</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><input type="checkbox" aria-label={`${p.name} tanlash`} checked={sel.has(p.id)} onChange={() => setSel((s) => { const n = new Set(s); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })} /></td>
                  <td>
                    <div className="pcell" style={{ cursor: "pointer" }} onClick={() => setEditing(p)}>
                      <img className="thumb" src={productThumb(p)} alt="" />
                      <div><b>{p.name}</b><small>{p.sku} · {p.brand}{p.barcode ? ` · ${p.barcode}` : ""}</small></div>
                    </div>
                  </td>
                  <td className="muted">{p.category}</td>
                  <td className="num">{formatSum(p.price)}</td>
                  <td className="num">
                    {p.stock === 0 ? <Badge cls="b-red">Tugagan</Badge> : p.stock <= state.settings.lowStock ? <Badge cls="b-amber">{p.stock}</Badge> : p.stock}
                  </td>
                  <td>
                    <div className="chips">
                      {state.channels.map((c) => {
                        const l = p.listings[c.id];
                        const cls = !l ? "off" : l.status === "published" ? "" : "wait";
                        return <span key={c.id} className={`chip ${cls}`} style={{ background: CHANNEL_META[c.id].color }} title={`${c.name}: ${l ? LISTING_LABEL[l.status].text : "sotilmaydi"}`}>{CHANNEL_META[c.id].short}</span>;
                      })}
                    </div>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)} aria-label="Tahrirlash"><Icon name="edit" size={14} /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => go(`${base}/studio?id=${p.id}`)} aria-label="AI kontent"><Icon name="sparkles" size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!state.products.length && <Empty text="Hali mahsulot yo‘q. Birinchi mahsulotni qo‘shing yoki Excel/CSV’dan import qiling." action={can("products.edit") ? <div className="row" style={{ justifyContent: "center" }}><button className="btn btn-primary" onClick={() => setEditing(emptyProduct(state.settings.defaultLang))}><Icon name="plus" size={16} /> Mahsulot qo‘shish</button><button className="btn btn-ghost" onClick={() => setImporting(true)}><Icon name="upload" size={16} /> Import</button></div> : undefined} />}
          {!!state.products.length && !list.length && <Empty text="Mos mahsulot topilmadi" action={<button className="btn btn-ghost" onClick={() => { setQ(""); setCat(""); setBrand(""); setStockF(""); }}>Filtrlarni tozalash</button>} />}
        </div>
        {list.length > PAGE && (
          <div className="row small" style={{ padding: "10px 20px", borderTop: "1px solid var(--line)", justifyContent: "space-between" }}>
            <span className="muted">{cur * PAGE + 1}–{Math.min(list.length, cur * PAGE + PAGE)} / {list.length}</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-ghost btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>← Oldingi</button>
              <span className="muted">{cur + 1} / {pages}</span>
              <button className="btn btn-ghost btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Keyingi →</button>
            </div>
          </div>
        )}
        <div className="row small muted hide-sm" style={{ padding: "12px 20px", borderTop: "1px solid var(--line)", gap: 16 }}>
          <span>Kanal belgilari:</span>
          <span><span className="chip" style={{ background: "#3478F6" }}>WEB</span> joylangan</span>
          <span><span className="chip wait" style={{ background: "#3478F6" }}>WEB</span> jarayonda / tasdiq kutmoqda</span>
          <span><span className="chip off">WEB</span> sotilmaydi</span>
        </div>
      </div>

      {editing && <ProductEditor initial={editing} onClose={closeEditor} />}
      {importing && <ImportWizard onClose={() => setImporting(false)} />}
      {pubOpen && <PublishDialog products={selected} onClose={() => setPubOpen(false)} onDone={(ch, approve) => { if (ch === "all") publishAll(selected, { approve }); else publish(selected, ch, { approve }); setPubOpen(false); setSel(new Set()); }} />}
      {confirmDel && (
        <Modal title="Mahsulotlarni o‘chirish" size="sm" onClose={() => setConfirmDel(false)} footer={<><button className="btn btn-ghost" onClick={() => setConfirmDel(false)}>Bekor qilish</button><button className="btn btn-danger" onClick={() => { dispatch({ type: "product/delete", ids: [...sel] }); setSel(new Set()); setConfirmDel(false); toast(`${sel.size} ta mahsulot o‘chirildi`, "warning"); }}>O‘chirish</button></>}>
          <p>{sel.size} ta mahsulot katalogdan o‘chiriladi. Bu amalni qaytarib bo‘lmaydi.</p>
        </Modal>
      )}
    </>
  );
}

function PublishDialog({ products, onClose, onDone }: { products: Product[]; onClose: () => void; onDone: (ch: ChannelId | "all", approve: boolean) => void }) {
  const { state, can } = useStore();
  const targets = usePublishTargets();
  const [ch, setCh] = useState<ChannelId | "all">(targets.length ? "all" : "telegram");
  const [approve, setApprove] = useState(false);
  const all = ch === "all";
  const c = all ? null : state.channels.find((x) => x.id === ch)!;
  const ready = all ? targets.length > 0 : !!c && c.mode !== "planned" && targets.some((t) => t.id === c.id);
  const anyApi = all ? targets.some((t) => t.mode === "api") : c?.mode === "api";
  return (
    <Modal title={`${products.length} ta mahsulotni joylash`} size="sm" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" disabled={!ready || !can("channels.manage")} onClick={() => onDone(ch, approve)}><Icon name="send" size={16} /> {all ? `${targets.length} ta kanalga joylash` : c?.mode === "assisted" ? "Paket tayyorlash" : approve ? "Tasdiqlashga yuborish" : "Joylash"}</button></>}>
      <div className="col">
        <label className="field"><span>Qayerga</span>
          <select className="select" value={ch} onChange={(e) => setCh(e.target.value as ChannelId | "all")}>
            <option value="all">🚀 Barcha ulangan kanallar ({targets.length})</option>
            {state.channels.map((x) => <option key={x.id} value={x.id}>{x.name}{x.mode === "planned" ? " — rejada" : !targets.some((t) => t.id === x.id) ? " — ulanmagan" : ""}</option>)}
          </select>
        </label>
        {all ? (
          targets.length ? (
            <div className="pub-targets">{targets.map((t) => <span key={t.id} className="pub-target"><ChannelDot ch={t} size={18} />{t.name}</span>)}</div>
          ) : (
            <div className="notice light"><Icon name="alert" /><span>Hali birorta kanal ulanmagan. <a href="#/app/channels" onClick={onClose}>Kanallar</a> bo‘limida Telegram, Uzum, Wildberries, Yandex Market, OLX va boshqalarni bir joyda ulang.</span></div>
          )
        ) : (
          <>
            <div className="notice info"><Icon name="link" /><span>{c!.note}</span></div>
            {!ready && c!.mode !== "planned" && <div className="notice light"><Icon name="alert" /><span>Kanal ulanmagan — <a href="#/app/channels" onClick={onClose}>Kanallar</a> bo‘limida ulang.</span></div>}
          </>
        )}
        {anyApi && <label className="checkbox"><input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} /> Avval tasdiqlash uchun tayyorlash (avtomatik yubormaslik)</label>}
        {!can("channels.manage") && <div className="notice light"><Icon name="lock" /><span>Rolingizda joylashtirish ruxsati yo‘q.</span></div>}
      </div>
    </Modal>
  );
}
