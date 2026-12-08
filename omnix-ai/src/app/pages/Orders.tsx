import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, Empty, Modal, ORDER_LABEL, useToast } from "../../components/ui";
import { makeRandomOrder } from "../../lib/actions";
import { toCsv } from "../../lib/importer";
import { orderTotal, useStore } from "../../lib/store";
import type { ChannelId, Order, OrderItem, OrderStatus } from "../../lib/types";
import {formatDate, formatSum, nowIso, uid } from "../../lib/utils";
import { download } from "../../lib/download";

const PAGE = 12;

export function Orders({ query }: { query?: URLSearchParams }) {
  const { state, dispatch, can, mode } = useStore();
  const toast = useToast();
  const [ch, setCh] = useState<"" | ChannelId>("");
  const [st, setSt] = useState<"" | OrderStatus>("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [view, setView] = useState<Order | null>(null);
  const [creating, setCreating] = useState(false);
  const qs = query?.toString() ?? "";
  useEffect(() => {
    if (new URLSearchParams(qs).get("new") && can("orders.manage") && state.products.length) setCreating(true);
  }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return state.orders.filter((o) => (!ch || o.channel === ch) && (!st || o.status === st) && (!s || String(o.number).includes(s) || o.customer.toLowerCase().includes(s)));
  }, [state.orders, ch, st, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const rows = list.slice(page * PAGE, page * PAGE + PAGE);
  const pname = (id: string) => state.products.find((p) => p.id === id)?.name ?? "O‘chirilgan mahsulot";
  const iname = (i: { productId: string; title?: string }) => i.title ?? pname(i.productId);

  const exportCsv = () => {
    download("impro-buyurtmalar.csv", toCsv(["Raqam", "Sana", "Kanal", "Mijoz", "Mahsulotlar", "Summa", "Holat"], list.map((o) => [o.number, formatDate(o.date, true), state.channels.find((c) => c.id === o.channel)?.name ?? o.channel, o.customer, o.items.map((i) => `${iname(i)} ×${i.qty}`).join(", "), orderTotal(o), ORDER_LABEL[o.status].text])));
    toast(`${list.length} ta buyurtma eksport qilindi`);
  };

  const counts = (Object.keys(ORDER_LABEL) as OrderStatus[]).map((s) => [s, state.orders.filter((o) => o.status === s).length] as const);

  return (
    <>
      <div className="page-head">
        <div><h1>Buyurtmalar</h1><p>Barcha kanallardan kelgan buyurtmalar — yagona ro‘yxatda</p></div>
        <div className="actions">
          <button className="btn btn-ghost" onClick={exportCsv}><Icon name="download" size={16} /> Eksport</button>
          {mode === "demo" && <button className="btn btn-ghost" disabled={!can("orders.manage")} onClick={() => { const o = makeRandomOrder(state); if (o) { dispatch({ type: "order/create", order: o }); toast(`Buyurtma #${o.number} keldi — qoldiq yangilandi`); } }}><Icon name="zap" size={16} /> Simulyatsiya</button>}
          <button className="btn btn-primary" disabled={!can("orders.manage")} onClick={() => setCreating(true)}><Icon name="plus" size={16} /> Buyurtma qo‘shish</button>
        </div>
      </div>

      <div className="row">
        {counts.map(([s, n]) => (
          <button key={s} className={`btn btn-sm ${st === s ? "btn-primary" : "btn-ghost"}`} onClick={() => { setSt(st === s ? "" : s); setPage(0); }}>{ORDER_LABEL[s].text} · {n}</button>
        ))}
      </div>

      <div className="card">
        <div className="card-h" style={{ flexWrap: "wrap" }}>
          <div className="row m-filters" style={{ flex: 1 }}>
            <input className="input" style={{ maxWidth: 300 }} placeholder="Buyurtma raqami yoki mijoz" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Qidirish" />
            <select className="select" style={{ width: 200 }} value={ch} onChange={(e) => { setCh(e.target.value as ChannelId); setPage(0); }} aria-label="Kanal"><option value="">Barcha kanallar</option>{state.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </div>
          <small>{list.length} ta buyurtma</small>
        </div>
        <div className="table-wrap">
          <table className="table m-orders">
            <thead><tr><th>Raqam</th><th>Sana</th><th>Kanal</th><th>Mijoz</th><th>Mahsulotlar</th><th className="num">Summa</th><th>Holat</th></tr></thead>
            <tbody>
              {rows.map((o) => {
                const c = state.channels.find((x) => x.id === o.channel)!;
                return (
                  <tr key={o.id}>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => setView(o)}>#{o.number}</button></td>
                    <td className="muted">{formatDate(o.date, true)}</td>
                    <td><div className="row" style={{ gap: 8, flexWrap: "nowrap" }}><ChannelDot ch={c} size={26} />{c.name}</div></td>
                    <td><div>{o.customer}</div>{o.phone && o.phone !== "—" && <small className="muted">{o.phone}</small>}</td>
                    <td className="small" style={{ maxWidth: 280 }}>{o.items.map((i) => `${iname(i)} ×${i.qty}`).join(", ")}</td>
                    <td className="num"><b>{formatSum(orderTotal(o))}</b></td>
                    <td>
                      <select className="select" style={{ height: 32, width: 150, fontSize: 13 }} value={o.status} disabled={!can("orders.manage") || o.status === "cancelled"} onChange={(e) => dispatch({ type: "order/status", id: o.id, status: e.target.value as OrderStatus })} aria-label="Holat">
                        {(Object.keys(ORDER_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{ORDER_LABEL[s].text}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <Empty text={state.orders.length ? "Buyurtma topilmadi" : "Hali buyurtma yo‘q. Telegram bot, OLX va marketpleyslardagi buyurtmalar shu yerga avtomatik tushadi."} />}
        </div>
        <div className="row" style={{ padding: "12px 20px", borderTop: "1px solid var(--line)", justifyContent: "space-between" }}>
          <small className="muted">Sahifa {page + 1} / {pages}</small>
          <div className="row">
            <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>← Oldingi</button>
            <button className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Keyingi →</button>
          </div>
        </div>
      </div>

      {view && (
        <Modal title={`Buyurtma #${view.number}`} size="sm" onClose={() => setView(null)}>
          <div className="col">
            <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Sana</span><b>{formatDate(view.date, true)}</b></div>
            <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Kanal</span><b>{state.channels.find((c) => c.id === view.channel)?.name}</b></div>
            <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Mijoz</span><b>{view.customer} · {view.phone}</b></div>
            {view.address && <div className="row" style={{ justifyContent: "space-between", gap: 12 }}><span className="muted">Manzil</span><b style={{ textAlign: "right" }}>{view.address}</b></div>}
            {view.note && <div className="notice light" style={{ margin: 0 }}><span>{view.note}</span></div>}
            {view.phone && view.phone !== "—" && <a className="btn btn-ghost btn-sm" href={`tel:${view.phone.replace(/[^\d+]/g, "")}`}>📞 Qo‘ng‘iroq qilish</a>}
            <div className="row" style={{ justifyContent: "space-between" }}><span className="muted">Holat</span><Badge cls={ORDER_LABEL[view.status].cls}>{ORDER_LABEL[view.status].text}</Badge></div>
            <hr className="hr" />
            {view.items.map((i, k) => <div key={k} className="row" style={{ justifyContent: "space-between" }}><span>{iname(i)} × {i.qty}</span><b>{formatSum(i.qty * i.price)}</b></div>)}
            <hr className="hr" />
            <div className="row" style={{ justifyContent: "space-between" }}><b>Jami</b><b style={{ fontSize: 18 }}>{formatSum(orderTotal(view))}</b></div>
          </div>
        </Modal>
      )}
      {creating && <CreateOrder onClose={() => setCreating(false)} />}
    </>
  );
}

function CreateOrder({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const chans = state.channels.filter((c) => c.mode !== "planned");
  const [ch, setCh] = useState<ChannelId>(chans[0].id);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [items, setItems] = useState<OrderItem[]>([{ productId: state.products[0]?.id ?? "", qty: 1, price: state.products[0]?.price ?? 0 }]);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const problems = items.map((i) => {
    const p = state.products.find((x) => x.id === i.productId);
    return !p ? "Mahsulot tanlanmagan" : i.qty > p.stock ? `Omborda faqat ${p.stock} dona` : "";
  });

  const save = () => {
    if (!customer.trim()) return toast("Mijoz ismini kiriting", "warning");
    if (problems.some(Boolean)) return toast("Qoldiq yetarli emas", "warning");
    const number = Math.max(1000, ...state.orders.map((o) => o.number)) + 1;
    dispatch({ type: "order/create", order: { id: uid("o"), number, date: nowIso(), channel: ch, customer: customer.trim(), phone, items, status: "new" } });
    toast(`Buyurtma #${number} yaratildi — qoldiq barcha kanallarda yangilandi`);
    onClose();
  };

  return (
    <Modal title="Yangi buyurtma" onClose={onClose} footer={<><b className="mf-total">Jami: {formatSum(total)}</b><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" onClick={save}>Yaratish</button></>}>
      <div className="form-grid">
        <label className="field"><span>Kanal</span><select className="select" value={ch} onChange={(e) => setCh(e.target.value as ChannelId)}>{chans.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field"><span>Mijoz</span><input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
        <label className="field"><span>Telefon</span><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998" /></label>
        <div className="span-3 col">
          {items.map((it, i) => (
            <div key={i} className="row oi-row" style={{ flexWrap: "nowrap" }}>
              <select className="select" value={it.productId} onChange={(e) => { const p = state.products.find((x) => x.id === e.target.value)!; setItems(items.map((x, j) => (j === i ? { ...x, productId: p.id, price: p.price } : x))); }} aria-label="Mahsulot">
                {state.products.map((p) => <option key={p.id} value={p.id} disabled={p.stock === 0}>{p.name} — {p.stock} dona</option>)}
              </select>
              <input className="input" type="number" min={1} style={{ width: 90 }} value={it.qty} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Number(e.target.value)) } : x)))} aria-label="Soni" />
              <span className="oi-sum">{formatSum(it.qty * it.price)}</span>
              <button className="btn btn-ghost btn-sm" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="O‘chirish"><Icon name="trash" size={14} /></button>
              {problems[i] && <small className="field-err">{problems[i]}</small>}
            </div>
          ))}
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setItems([...items, { productId: state.products[0].id, qty: 1, price: state.products[0].price }])}><Icon name="plus" size={14} /> Mahsulot qo‘shish</button>
        </div>
      </div>
    </Modal>
  );
}
