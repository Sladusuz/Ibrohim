import { useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, Modal, useToast } from "../../components/ui";
import { CHANNEL_META } from "../../lib/seed";
import { channelPrice, freeStock, useStore } from "../../lib/store";
import type { Product } from "../../lib/types";
import { formatNum, formatSum } from "../../lib/utils";
import { productThumb } from "./Products";

export function Inventory() {
  const { state, dispatch, can } = useStore();
  const toast = useToast();
  const [adjust, setAdjust] = useState<Product | null>(null);
  const [onlyLow, setOnlyLow] = useState(false);
  const [view, setView] = useState<"stock" | "price">("stock");
  const chans = state.channels.filter((c) => c.mode !== "planned" && c.connected);
  const edit = can("inventory.edit");
  const total = state.products.reduce((s, p) => s + p.stock, 0);
  const value = state.products.reduce((s, p) => s + p.stock * p.cost, 0);
  const low = state.products.filter((p) => p.stock <= state.settings.lowStock);
  const list = onlyLow ? low : state.products;
  const perCh = chans.map((c) => ({ c, n: state.products.reduce((s, p) => s + (p.listings[c.id]?.allocated ?? 0), 0) }));
  const free = state.products.reduce((s, p) => s + freeStock(p), 0);

  return (
    <>
      <div className="page-head">
        <div><h1>Ombor</h1><p>Markaziy qoldiq, kanallar bo‘yicha taqsimlash va narx sinxronizatsiyasi</p></div>
        <div className="actions">
          <div className="seg"><button className={view === "stock" ? "on" : ""} onClick={() => setView("stock")}>Qoldiq</button><button className={view === "price" ? "on" : ""} onClick={() => setView("price")}>Narxlar</button></div>
          <button className="btn btn-primary" disabled={!edit} onClick={() => { chans.forEach((c) => dispatch({ type: "channel/sync", id: c.id })); toast(`${chans.length} ta kanal sinxronlandi (demo)`); }}><Icon name="refresh" size={16} /> Hammasini sinxronlash</button>
        </div>
      </div>

      <div className="split">
        <div className="card card-pad">
          <div className="inv-hero">
            <div style={{ borderRadius: 18, padding: 20, background: "linear-gradient(135deg,#080F1F,#13244a)", color: "#fff" }}>
              <Icon name="warehouse" size={28} />
              <p style={{ marginTop: 10, color: "#a9b6cc", fontSize: 13 }}>Markaziy ombor</p>
              <p style={{ fontFamily: "var(--display)", fontSize: 30, fontWeight: 800 }}>{formatNum(total)}</p>
              <p style={{ color: "#a9b6cc", fontSize: 13 }}>dona · {formatSum(value)} tannarxda</p>
              <p style={{ color: "#6ee7b7", fontSize: 13, marginTop: 6 }}>{formatNum(free)} dona taqsimlanmagan</p>
            </div>
            <div className="col" style={{ gap: 10 }}>
              {perCh.map(({ c, n }) => (
                <div key={c.id} className="row" style={{ flexWrap: "nowrap" }}>
                  <ChannelDot ch={c} size={30} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row small" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><b>{c.name}</b><span>{formatNum(n)} dona</span></div>
                    <div className="mini-bar" style={{ marginTop: 4 }}><div style={{ width: `${(n / Math.max(1, total)) * 100}%`, background: CHANNEL_META[c.id].color }} /></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>Kam qoldiq bildirishnomalari</h3>
            <label className="row small">Chegara <input className="input" type="number" style={{ width: 70, height: 32 }} value={state.settings.lowStock} disabled={!can("settings.manage")} onChange={(e) => dispatch({ type: "settings/update", patch: { lowStock: Math.max(0, Number(e.target.value)) } })} aria-label="Kam qoldiq chegarasi" /></label>
          </div>
          <div className="list" style={{ maxHeight: 260, overflowY: "auto" }}>
            {!low.length && <div className="li muted">Hammasi yetarli</div>}
            {low.map((p) => (
              <div className="li" key={p.id}>
                <span style={{ color: p.stock ? "var(--amber)" : "var(--red)" }}><Icon name="bell" /></span>
                <div className="grow"><b className="small">{p.name}</b><small>{p.stock ? `${p.stock} dona qoldi` : "Tugagan — kanallarda “mavjud emas” deb ko‘rsatiladi"}</small></div>
                <button className="btn btn-ghost btn-sm" disabled={!edit} onClick={() => setAdjust(p)}>Kirim</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-h">
          <h3>{view === "stock" ? "Kanallar bo‘yicha taqsimlash" : "Narx sinxronizatsiyasi"}</h3>
          <label className="checkbox"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Faqat kam qoldiq</label>
        </div>
        <div className="iv-cards only-sm">
          {list.length === 0 && <div className="db-empty">Mos mahsulot yo‘q</div>}
          {view === "stock" ? list.map((p) => (
            <div className="iv-card" key={p.id}>
              <div className="iv-h">
                <img className="thumb" src={productThumb(p)} alt="" />
                <div className="grow"><b>{p.name}</b><small>{p.sku}</small></div>
                <div className="iv-st"><b className={p.stock === 0 ? "red" : p.stock <= state.settings.lowStock ? "amber" : ""}>{p.stock}</b><small>omborda</small></div>
              </div>
              <div className="iv-alloc">
                {chans.filter((c) => p.listings[c.id]).map((c) => (
                  <label key={c.id} className="iv-a">
                    <ChannelDot ch={c} size={24} />
                    <input className="input" type="number" inputMode="numeric" min={0} value={p.listings[c.id]!.allocated} disabled={!edit} onChange={(e) => dispatch({ type: "stock/allocate", id: p.id, channel: c.id, qty: Math.floor(Number(e.target.value)) })} aria-label={`${c.name} ajratma`} />
                  </label>
                ))}
              </div>
              <div className="iv-f">
                <span>Bo‘sh: <b>{freeStock(p)}</b> dona</span>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" disabled={!edit} onClick={() => { dispatch({ type: "stock/autoAllocate", id: p.id }); toast("Teng taqsimlandi"); }}>Avto taqsim</button>
                  <button className="btn btn-primary btn-sm" disabled={!edit} onClick={() => setAdjust(p)}>± Qoldiq</button>
                </div>
              </div>
            </div>
          )) : list.map((p) => {
            const margin = p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
            return (
              <div className="iv-card" key={p.id}>
                <div className="iv-h">
                  <img className="thumb" src={productThumb(p)} alt="" />
                  <div className="grow"><b>{p.name}</b><small>Tannarx {formatNum(p.cost)} so‘m</small></div>
                  <span className={`db-pill ${margin < 20 ? "red" : "green"}`}>{margin}% marja</span>
                </div>
                <label className="iv-price"><span>Asosiy narx, so‘m</span><PriceInput p={p} disabled={!edit} /></label>
                <div className="iv-chp">
                  {state.channels.filter((c) => c.mode !== "planned" && p.listings[c.id]).map((c) => (
                    <div key={c.id}><ChannelDot ch={c} size={22} /><b>{formatNum(channelPrice(p, c))}</b>{c.markup ? <small>+{c.markup}%</small> : null}</div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="table-wrap hide-sm">
          {view === "stock" ? (
            <table className="table tight">
              <thead><tr><th>Mahsulot</th><th className="num">Ombor</th>{chans.map((c) => <th key={c.id} className="num" title={c.name}><span style={{ display: "inline-flex" }}><ChannelDot ch={c} size={22} /></span></th>)}<th className="num">Bo‘sh</th><th /></tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td><div className="pcell"><img className="thumb" src={productThumb(p)} alt="" /><div><b>{p.name}</b><small>{p.sku}</small></div></div></td>
                    <td className="num"><b>{p.stock}</b> {p.stock <= state.settings.lowStock && <Badge cls={p.stock ? "b-amber" : "b-red"} plain>{p.stock ? "kam" : "yo‘q"}</Badge>}</td>
                    {chans.map((c) => (
                      <td key={c.id} className="num">
                        {p.listings[c.id] ? (
                          <input className="input stock-input" type="number" min={0} value={p.listings[c.id]!.allocated} disabled={!edit} onChange={(e) => dispatch({ type: "stock/allocate", id: p.id, channel: c.id, qty: Math.floor(Number(e.target.value)) })} aria-label={`${c.name} ajratma`} />
                        ) : <span className="muted">—</span>}
                      </td>
                    ))}
                    <td className="num">{freeStock(p)}</td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                        <button className="btn btn-ghost btn-sm" disabled={!edit} onClick={() => setAdjust(p)}aria-label="Qoldiqni o‘zgartirish">±</button>
                        <button className="btn btn-ghost btn-sm" disabled={!edit} title="Qoldiqni ulangan kanallarga teng taqsimlash" onClick={() => { dispatch({ type: "stock/autoAllocate", id: p.id }); toast("Teng taqsimlandi"); }}>Avto</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="table tight">
              <thead><tr><th>Mahsulot</th><th className="num">Tannarx</th><th className="num">Asosiy narx</th>{state.channels.filter((c) => c.mode !== "planned").map((c) => <th key={c.id} className="num" title={c.name}><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><ChannelDot ch={c} size={22} />{c.markup ? `+${c.markup}%` : ""}</span></th>)}<th className="num">Marja</th></tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td><div className="pcell"><img className="thumb" src={productThumb(p)} alt="" /><div><b>{p.name}</b><small>{p.sku}</small></div></div></td>
                    <td className="num muted">{formatNum(p.cost)}</td>
                    <td className="num"><PriceInput p={p} disabled={!edit} /></td>
                    {state.channels.filter((c) => c.mode !== "planned").map((c) => <td key={c.id} className="num">{p.listings[c.id] ? formatNum(channelPrice(p, c)) : <span className="muted">—</span>}</td>)}
                    <td className="num">{p.price ? `${Math.round(((p.price - p.cost) / p.price) * 100)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {adjust && <AdjustDialog p={adjust} onClose={() => setAdjust(null)} />}
    </>
  );
}

function PriceInput({ p, disabled }: { p: Product; disabled: boolean }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [v, setV] = useState(String(p.price));
  const commit = () => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return setV(String(p.price));
    if (n !== p.price) {
      dispatch({ type: "price/set", id: p.id, price: n });
      toast(`Narx yangilandi — barcha kanallarda qayta hisoblandi`);
    }
  };
  return <input className="input" style={{ width: 110, height: 32, textAlign: "right" }} type="number" value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} aria-label="Asosiy narx" />;
}

function AdjustDialog({ p, onClose }: { p: Product; onClose: () => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [delta, setDelta] = useState(10);
  const [type, setType] = useState<"in" | "out">("in");
  const [reason, setReason] = useState("Yetkazib beruvchidan kirim");
  const save = () => {
    const d = type === "in" ? Math.abs(delta) : -Math.abs(delta);
    dispatch({ type: "stock/adjust", id: p.id, delta: d, reason });
    toast(`Qoldiq yangilandi: ${p.stock + d < 0 ? 0 : p.stock + d} dona — barcha kanallarga sinxronlanadi`);
    onClose();
  };
  return (
    <Modal title={`Qoldiqni o‘zgartirish: ${p.name}`} size="sm" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" onClick={save}>Saqlash</button></>}>
      <div className="col">
        <div className="seg"><button className={type === "in" ? "on" : ""} onClick={() => { setType("in"); setReason("Yetkazib beruvchidan kirim"); }}>Kirim (+)</button><button className={type === "out" ? "on" : ""} onClick={() => { setType("out"); setReason("Inventarizatsiya tuzatishi"); }}>Chiqim (−)</button></div>
        <label className="field"><span>Miqdor</span><input className="input" type="number" min={1} value={delta} onChange={(e) => setDelta(Math.max(1, Math.floor(Number(e.target.value))))} /></label>
        <label className="field"><span>Sabab</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <p className="muted small">Hozir: {p.stock} dona → keyin: {Math.max(0, p.stock + (type === "in" ? delta : -delta))} dona</p>
      </div>
    </Modal>
  );
}
