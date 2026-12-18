import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import { ChannelDot, Modal, ORDER_LABEL, useToast } from "../../components/ui";
import { makeRandomOrder } from "../../lib/actions";
import { toCsv } from "../../lib/importer";
import { orderTotal, useStore } from "../../lib/store";
import type { Channel, ChannelId, Order, OrderItem, OrderStatus, Product } from "../../lib/types";
import { formatDate, formatNum, formatShort, formatSum, nowIso, timeAgo, uid } from "../../lib/utils";
import { download } from "../../lib/download";
import { productThumb } from "./Products";

const STEP = 20;
const DAY = 864e5;
type Period = "today" | "7" | "30" | "all";
type View = "orders" | "products" | "channels";
const PERIOD: Record<Period, string> = { today: "Bugun", "7": "7 kun", "30": "30 kun", all: "Hammasi" };
const ST_ORDER: OrderStatus[] = ["new", "confirmed", "shipped", "delivered", "cancelled"];
const ST: Record<OrderStatus, { text: string; tone: string; ic: string }> = {
  new: { text: "Yangi", tone: "blue", ic: "bell" },
  confirmed: { text: "Tasdiqlangan", tone: "violet", ic: "check" },
  shipped: { text: "Yo‘lda", tone: "amber", ic: "truck" },
  delivered: { text: "Yetkazildi", tone: "green", ic: "check" },
  cancelled: { text: "Bekor qilingan", tone: "red", ic: "x" },
};
/** The one obvious next step for each status. */
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; ic: string }>> = {
  new: { to: "confirmed", label: "Tasdiqlash", ic: "check" },
  confirmed: { to: "shipped", label: "Jo‘natildi", ic: "truck" },
  shipped: { to: "delivered", label: "Yetkazildi", ic: "check" },
};

const since = (p: Period) => {
  if (p === "all") return 0;
  if (p === "today") {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  return Date.now() - Number(p) * DAY;
};
const qtyOf = (o: Order) => o.items.reduce((t, i) => t + i.qty, 0);
const tel = (p?: string) => (p && p !== "—" ? p.replace(/[^\d+]/g, "") : "");

export function Orders({ query }: { query?: URLSearchParams }) {
  const { state, dispatch, can, mode } = useStore();
  const toast = useToast();
  const manage = can("orders.manage");
  const newCount = state.orders.filter((o) => o.status === "new").length;
  const [view, setView] = useState<View>("orders");
  const [period, setPeriod] = useState<Period>("30");
  const [st, setSt] = useState<"" | OrderStatus>(newCount ? "new" : "");
  const [ch, setCh] = useState<"" | ChannelId>("");
  const [pid, setPid] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(STEP);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const qs = query?.toString() ?? "";
  useEffect(() => {
    if (new URLSearchParams(qs).get("new") && manage && state.products.length) setCreating(true);
  }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(state.products.map((p) => [p.id, p])), [state.products]);
  const chOf = (id: ChannelId) => state.channels.find((c) => c.id === id);
  const iname = (i: { productId: string; title?: string }) => i.title ?? byId.get(i.productId)?.name ?? "O‘chirilgan mahsulot";

  // Period + channel + product scope (status and text search apply on top, for the list only).
  const scoped = useMemo(() => {
    const from = since(period);
    return state.orders.filter((o) => Date.parse(o.date) >= from && (!ch || o.channel === ch) && (!pid || o.items.some((i) => i.productId === pid)));
  }, [state.orders, period, ch, pid]);
  const live = scoped.filter((o) => o.status !== "cancelled");
  const revenue = live.reduce((t, o) => t + orderTotal(o), 0);
  const stCount = (s: OrderStatus) => scoped.filter((o) => o.status === s).length;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return scoped
      .filter((o) => (!st || o.status === st) && (!s || String(o.number).includes(s) || o.customer.toLowerCase().includes(s) || (o.phone || "").includes(s) || o.items.some((i) => iname(i).toLowerCase().includes(s))))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [scoped, st, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = list.slice(0, shown);

  const products = useMemo(() => {
    const m = new Map<string, { id: string; name: string; p?: Product; qty: number; orders: number; revenue: number; by: Partial<Record<ChannelId, number>> }>();
    for (const o of live) {
      for (const i of o.items) {
        const key = i.productId || `t:${i.title}`;
        const r = m.get(key) ?? { id: i.productId, name: iname(i), p: byId.get(i.productId), qty: 0, orders: 0, revenue: 0, by: {} };
        r.qty += i.qty;
        r.orders += 1;
        r.revenue += i.qty * i.price;
        r.by[o.channel] = (r.by[o.channel] ?? 0) + i.qty;
        m.set(key, r);
      }
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  const channels = useMemo(() => {
    const m = new Map<ChannelId, { orders: number; qty: number; revenue: number; fresh: number }>();
    for (const o of scoped) {
      const r = m.get(o.channel) ?? { orders: 0, qty: 0, revenue: 0, fresh: 0 };
      if (o.status === "new") r.fresh++;
      if (o.status !== "cancelled") {
        r.orders++;
        r.qty += qtyOf(o);
        r.revenue += orderTotal(o);
      }
      m.set(o.channel, r);
    }
    return [...m.entries()].map(([id, r]) => ({ id, c: chOf(id), ...r })).sort((a, b) => b.revenue - a.revenue);
  }, [scoped]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxRev = Math.max(1, ...channels.map((c) => c.revenue));

  const setStatus = (ids: string[], status: OrderStatus) => {
    ids.forEach((id) => dispatch({ type: "order/status", id, status }));
    setSel(new Set());
    const n = ids.length;
    toast(n === 1 ? `Buyurtma: ${ST[status].text.toLowerCase()}` : `${n} ta buyurtma: ${ST[status].text.toLowerCase()}`, status === "cancelled" ? "warning" : "success");
  };
  const reset = () => setShown(STEP);
  const exportCsv = () => {
    download("impro-buyurtmalar.csv", toCsv(["Raqam", "Sana", "Kanal", "Mijoz", "Telefon", "Manzil", "Mahsulotlar", "Soni", "Summa", "Holat"], list.map((o) => [o.number, formatDate(o.date, true), chOf(o.channel)?.name ?? o.channel, o.customer, o.phone, o.address ?? "", o.items.map((i) => `${iname(i)} ×${i.qty}`).join(", "), qtyOf(o), orderTotal(o), ORDER_LABEL[o.status].text])));
    toast(`${list.length} ta buyurtma eksport qilindi`);
  };
  const newSel = [...sel].filter((id) => state.orders.find((o) => o.id === id)?.status === "new");
  const pickedProduct = pid ? byId.get(pid) : undefined;
  const current = open ? state.orders.find((o) => o.id === open) : undefined;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Buyurtmalar</h1>
          <p>Barcha kanallardan — bitta joyda. Tasdiqlang, jo‘nating, kuzating.</p>
        </div>
        <div className="actions">
          <button className="btn btn-ghost" onClick={exportCsv}><Icon name="download" size={16} /> Eksport</button>
          {mode === "demo" && <button className="btn btn-ghost" disabled={!manage} onClick={() => { const o = makeRandomOrder(state); if (o) { dispatch({ type: "order/create", order: o }); toast(`Buyurtma #${o.number} keldi`); } }}><Icon name="zap" size={16} /> Simulyatsiya</button>}
          <button className="btn btn-primary" disabled={!manage} onClick={() => setCreating(true)}><Icon name="plus" size={16} /> Buyurtma</button>
        </div>
      </div>

      <div className="os-kpis">
        <button className={`os-kpi accent ${st === "new" ? "on" : ""}`} onClick={() => { setView("orders"); setSt(st === "new" ? "" : "new"); reset(); }}>
          <span className="os-kpi-ic"><Icon name="bell" size={18} /></span>
          <small>Tasdiq kutmoqda</small>
          <b>{formatNum(stCount("new"))}</b>
          <em>{stCount("new") ? "Bosing va tasdiqlang" : "Hammasi ko‘rib chiqilgan"}</em>
        </button>
        <div className="os-kpi">
          <span className="os-kpi-ic"><Icon name="cart" size={18} /></span>
          <small>Buyurtmalar · {PERIOD[period].toLowerCase()}</small>
          <b>{formatNum(live.length)}</b>
          <em>{formatNum(live.reduce((t, o) => t + qtyOf(o), 0))} dona mahsulot</em>
        </div>
        <div className="os-kpi">
          <span className="os-kpi-ic"><Icon name="chart" size={18} /></span>
          <small>Savdo · {PERIOD[period].toLowerCase()}</small>
          <b>{formatShort(revenue)}<i> so‘m</i></b>
          <em>O‘rtacha chek: {formatShort(live.length ? revenue / live.length : 0)} so‘m</em>
        </div>
        <div className="os-kpi">
          <span className="os-kpi-ic"><Icon name="truck" size={18} /></span>
          <small>Yo‘lda / yetkazildi</small>
          <b>{formatNum(stCount("shipped"))}<i> / {formatNum(stCount("delivered"))}</i></b>
          <em>Bekor: {scoped.length ? Math.round((stCount("cancelled") / scoped.length) * 100) : 0}%</em>
        </div>
      </div>

      <div className="os-bar">
        <div className="os-seg" role="tablist" aria-label="Ko‘rinish">
          {([["orders", "Ro‘yxat", "cart"], ["products", "Mahsulotlar", "box"], ["channels", "Kanallar", "share"]] as const).map(([k, l, ic]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}><Icon name={ic} size={15} /><span>{l}</span></button>
          ))}
        </div>
        <div className="os-seg small" role="tablist" aria-label="Davr">
          {(["today", "7", "30", "all"] as Period[]).map((k) => (
            <button key={k} className={period === k ? "on" : ""} onClick={() => { setPeriod(k); reset(); }}>{PERIOD[k]}</button>
          ))}
        </div>
      </div>

      <div className="os-filters">
        <div className="os-search">
          <Icon name="search" size={17} />
          <input placeholder="Raqam, mijoz, telefon yoki mahsulot" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} aria-label="Qidirish" />
          {q && <button onClick={() => setQ("")} aria-label="Tozalash"><Icon name="x" size={15} /></button>}
        </div>
        <select className="select" value={ch} onChange={(e) => { setCh(e.target.value as ChannelId); reset(); }} aria-label="Kanal">
          <option value="">Barcha kanallar</option>
          {state.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="select" value={pid} onChange={(e) => { setPid(e.target.value); reset(); }} aria-label="Mahsulot">
          <option value="">Barcha mahsulotlar</option>
          {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      {(pickedProduct || ch) && (
        <div className="os-active">
          {ch && <span className="os-tag"><ChannelDot ch={chOf(ch)!} size={18} />{chOf(ch)?.name}<button onClick={() => setCh("")} aria-label="Olib tashlash"><Icon name="x" size={13} /></button></span>}
          {pickedProduct && <span className="os-tag"><img src={productThumb(pickedProduct)} alt="" />{pickedProduct.name}<button onClick={() => setPid("")} aria-label="Olib tashlash"><Icon name="x" size={13} /></button></span>}
        </div>
      )}

      {view === "orders" && (
        <>
          <div className="os-status" role="tablist" aria-label="Holat">
            <button className={!st ? "on" : ""} onClick={() => { setSt(""); reset(); }}>Hammasi <em>{scoped.length}</em></button>
            {ST_ORDER.map((s) => (
              <button key={s} className={`t-${ST[s].tone} ${st === s ? "on" : ""}`} onClick={() => { setSt(s); reset(); }}>
                <i />{ST[s].text} <em>{stCount(s)}</em>
              </button>
            ))}
          </div>

          {manage && st === "new" && list.length > 0 && (
            <div className="os-bulk">
              <label className="os-check"><input type="checkbox" checked={rows.length > 0 && rows.every((o) => sel.has(o.id))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((o) => o.id)) : new Set())} /> Barchasini tanlash</label>
              <div className="grow" />
              {newSel.length > 0 ? (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => setStatus(newSel, "cancelled")}>Bekor qilish</button>
                  <button className="btn btn-green btn-sm" onClick={() => setStatus(newSel, "confirmed")}><Icon name="check" size={14} /> {newSel.length} tasini tasdiqlash</button>
                </>
              ) : <small className="muted">Bir nechtasini birdan tasdiqlash uchun belgilang</small>}
            </div>
          )}

          <div className="os-list">
            {rows.map((o) => (
              <OrderCard
                key={o.id}
                o={o}
                c={chOf(o.channel)}
                byId={byId}
                iname={iname}
                manage={manage}
                selectable={manage && st === "new" && o.status === "new"}
                selected={sel.has(o.id)}
                onSelect={(v) => setSel((x) => { const n = new Set(x); if (v) n.add(o.id); else n.delete(o.id); return n; })}
                onOpen={() => setOpen(o.id)}
                onStatus={(s) => setStatus([o.id], s)}
              />
            ))}
            {!rows.length && (
              <div className="os-empty">
                <span><Icon name="cart" size={24} /></span>
                <b>{state.orders.length ? "Bu filtr bo‘yicha buyurtma yo‘q" : "Hali buyurtma yo‘q"}</b>
                <small>{state.orders.length ? "Davr, holat yoki kanal filtrini o‘zgartirib ko‘ring." : "Telegram bot, OLX va marketpleyslardagi buyurtmalar shu yerga avtomatik tushadi."}</small>
                {state.orders.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => { setSt(""); setCh(""); setPid(""); setQ(""); setPeriod("all"); }}>Filtrlarni tozalash</button>}
              </div>
            )}
          </div>
          {list.length > shown && <button className="btn btn-ghost os-more" onClick={() => setShown(shown + STEP)}>Yana ko‘rsatish · {list.length - shown} ta qoldi</button>}
        </>
      )}

      {view === "products" && (
        <div className="os-rank">
          {products.map((r, i) => (
            <button key={r.id || r.name} className="os-prow" onClick={() => { if (r.id) { setPid(r.id); setView("orders"); setSt(""); reset(); } }}>
              <span className="os-pos">{i + 1}</span>
              {r.p ? <img src={productThumb(r.p)} alt="" /> : <span className="os-noimg"><Icon name="box" size={18} /></span>}
              <div className="grow">
                <b>{r.name}</b>
                <div className="os-chs">
                  {(Object.entries(r.by) as [ChannelId, number][]).sort((a, b) => b[1] - a[1]).map(([cid, n]) => (
                    <span key={cid} title={chOf(cid)?.name}><ChannelDot ch={chOf(cid) ?? ({ id: cid } as Channel)} size={16} />{n}</span>
                  ))}
                </div>
              </div>
              <div className="os-pnum">
                <b>{formatNum(r.qty)} <i>dona</i></b>
                <small>{formatNum(r.orders)} buyurtma · {formatShort(r.revenue)} so‘m</small>
              </div>
            </button>
          ))}
          {!products.length && <div className="os-empty"><span><Icon name="box" size={24} /></span><b>Bu davrda sotuv yo‘q</b><small>Davrni “Hammasi” ga o‘zgartirib ko‘ring.</small></div>}
        </div>
      )}

      {view === "channels" && (
        <div className="os-rank">
          {channels.map((r) => (
            <button key={r.id} className="os-crow" onClick={() => { setCh(r.id); setView("orders"); setSt(""); reset(); }}>
              <ChannelDot ch={r.c ?? ({ id: r.id } as Channel)} size={40} />
              <div className="grow">
                <div className="os-crow-h"><b>{r.c?.name ?? r.id}</b>{r.fresh > 0 && <span className="os-new">{r.fresh} yangi</span>}</div>
                <div className="os-meter"><i style={{ width: `${(r.revenue / maxRev) * 100}%` }} /></div>
                <small>{formatNum(r.orders)} buyurtma · {formatNum(r.qty)} dona · {revenue ? Math.round((r.revenue / revenue) * 100) : 0}% savdo</small>
              </div>
              <div className="os-pnum"><b>{formatShort(r.revenue)}</b><small>so‘m</small></div>
            </button>
          ))}
          {!channels.length && <div className="os-empty"><span><Icon name="share" size={24} /></span><b>Bu davrda buyurtma yo‘q</b><small>Davrni o‘zgartirib ko‘ring.</small></div>}
        </div>
      )}

      {current && <OrderSheet o={current} c={chOf(current.channel)} byId={byId} iname={iname} manage={manage} onClose={() => setOpen(null)} onStatus={(s) => setStatus([current.id], s)} />}
      {creating && <CreateOrder onClose={() => setCreating(false)} />}
    </>
  );
}

function StatusPill({ s }: { s: OrderStatus }) {
  return <span className={`os-pill t-${ST[s].tone}`}><i />{ST[s].text}</span>;
}

function OrderCard({ o, c, byId, iname, manage, selectable, selected, onSelect, onOpen, onStatus }: {
  o: Order; c?: Channel; byId: Map<string, Product>; iname: (i: OrderItem) => string; manage: boolean;
  selectable: boolean; selected: boolean; onSelect: (v: boolean) => void; onOpen: () => void; onStatus: (s: OrderStatus) => void;
}) {
  const next = NEXT[o.status];
  const phone = tel(o.phone);
  const first = o.items[0];
  const fp = first ? byId.get(first.productId) : undefined;
  const active = manage && o.status !== "delivered" && o.status !== "cancelled";
  return (
    <article className={`os-card ${o.status === "new" ? "is-new" : ""} ${selected ? "sel" : ""}`}>
      <header className="os-card-h">
        {selectable && <input className="os-cb" type="checkbox" checked={selected} onChange={(e) => onSelect(e.target.checked)} aria-label={`#${o.number} ni tanlash`} />}
        <ChannelDot ch={c ?? ({ id: o.channel } as Channel)} size={30} />
        <div className="grow">
          <b>{c?.name ?? o.channel} <span className="os-num">#{o.number}</span></b>
          <small>{timeAgo(o.date)}</small>
        </div>
        <StatusPill s={o.status} />
      </header>

      <button className="os-card-b" onClick={onOpen} aria-label={`Buyurtma #${o.number} tafsilotlari`}>
        <div className="os-items">
          {fp ? <img src={productThumb(fp)} alt="" /> : <span className="os-noimg"><Icon name="box" size={18} /></span>}
          <div className="grow">
            {o.items.slice(0, 2).map((i, k) => (
              <div key={k} className="os-item"><span>{iname(i)}</span><em>×{i.qty}</em></div>
            ))}
            {o.items.length > 2 && <small className="muted">+ yana {o.items.length - 2} ta mahsulot</small>}
          </div>
          <Icon name="arrow" size={16} className="os-chev" />
        </div>
        <div className="os-cust">
          <span className="os-ava">{o.customer.slice(0, 1).toUpperCase()}</span>
          <div className="grow"><b>{o.customer}</b><small>{o.address || (phone ? o.phone : "Manzil ko‘rsatilmagan")}</small></div>
          <div className="os-total"><b>{formatSum(orderTotal(o))}</b><small>{qtyOf(o)} dona</small></div>
        </div>
      </button>

      {(active || phone) && (
        <footer className="os-card-f">
          {phone && <a className="os-call" href={`tel:${phone}`} aria-label={`Qo‘ng‘iroq: ${o.phone}`}><Icon name="phone" size={17} /></a>}
          {active && o.status === "new" && <button className="btn btn-ghost os-x" onClick={() => onStatus("cancelled")}>Bekor</button>}
          {active && next && <button className={`btn ${o.status === "new" ? "btn-green" : "btn-primary"} os-go`} onClick={() => onStatus(next.to)}><Icon name={next.ic} size={16} /> {next.label}</button>}
        </footer>
      )}
    </article>
  );
}

function OrderSheet({ o, c, byId, iname, manage, onClose, onStatus }: { o: Order; c?: Channel; byId: Map<string, Product>; iname: (i: OrderItem) => string; manage: boolean; onClose: () => void; onStatus: (s: OrderStatus) => void }) {
  const next = NEXT[o.status];
  const phone = tel(o.phone);
  const history = o.history ?? [{ status: o.status, at: o.date }];
  const idx = ST_ORDER.indexOf(o.status);
  const toast = useToast();
  return (
    <Modal
      title={`Buyurtma #${o.number}`}
      size="sm"
      onClose={onClose}
      footer={manage && o.status !== "delivered" && o.status !== "cancelled" ? (
        <>
          <button className="btn btn-ghost" onClick={() => { onStatus("cancelled"); onClose(); }}>Bekor qilish</button>
          {next && <button className={`btn ${o.status === "new" ? "btn-green" : "btn-primary"}`} onClick={() => onStatus(next.to)}><Icon name={next.ic} size={16} /> {next.label}</button>}
        </>
      ) : undefined}
    >
      <div className="os-sheet">
        <div className="os-sh-top">
          <ChannelDot ch={c ?? ({ id: o.channel } as Channel)} size={42} />
          <div className="grow"><b>{c?.name ?? o.channel}</b><small>{formatDate(o.date, true)}{o.externalId ? ` · ID ${o.externalId}` : ""}</small></div>
          <StatusPill s={o.status} />
        </div>

        {o.status !== "cancelled" ? (
          <ol className="os-steps">
            {(["new", "confirmed", "shipped", "delivered"] as OrderStatus[]).map((s, i) => {
              const h = history.filter((x) => x.status === s).pop();
              return (
                <li key={s} className={i <= idx ? "done" : ""}>
                  <i><Icon name={i <= idx ? "check" : ST[s].ic} size={13} /></i>
                  <span>{s === "new" ? "Qabul qilindi" : ST[s].text}</span>
                  <small>{h ? timeAgo(h.at) : ""}</small>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="notice light" style={{ margin: 0 }}><Icon name="alert" /><span>Buyurtma bekor qilingan — mahsulotlar omborga qaytarilgan.</span></div>
        )}

        <div className="os-sh-card">
          <div className="os-cust">
            <span className="os-ava">{o.customer.slice(0, 1).toUpperCase()}</span>
            <div className="grow"><b>{o.customer}</b><small>{phone ? o.phone : "Telefon yo‘q"}</small></div>
            {phone && <button className="os-call ghost" onClick={() => { navigator.clipboard?.writeText(o.phone).then(() => toast("Raqam nusxalandi")); }} aria-label="Nusxalash"><Icon name="copy" size={16} /></button>}
            {phone && <a className="os-call" href={`tel:${phone}`} aria-label="Qo‘ng‘iroq"><Icon name="phone" size={17} /></a>}
          </div>
          {o.address && <div className="os-addr"><Icon name="truck" size={15} /><span>{o.address}</span></div>}
          {o.note && <div className="os-addr"><Icon name="file" size={15} /><span>{o.note}</span></div>}
        </div>

        <div className="os-sh-card">
          {o.items.map((i, k) => {
            const p = byId.get(i.productId);
            return (
              <div key={k} className="os-line">
                {p ? <img src={productThumb(p)} alt="" /> : <span className="os-noimg"><Icon name="box" size={16} /></span>}
                <div className="grow"><b>{iname(i)}</b><small>{formatSum(i.price)} × {i.qty}{p ? ` · omborda ${p.stock}` : ""}</small></div>
                <b>{formatSum(i.qty * i.price)}</b>
              </div>
            );
          })}
          <div className="os-sum"><span>Jami · {qtyOf(o)} dona</span><b>{formatSum(orderTotal(o))}</b></div>
        </div>
      </div>
    </Modal>
  );
}

function CreateOrder({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const chans = state.channels.filter((c) => c.mode !== "planned");
  const [ch, setCh] = useState<ChannelId>(chans[0].id);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const firstInStock = state.products.find((x) => x.stock > 0) ?? state.products[0];
  const [items, setItems] = useState<OrderItem[]>([{ productId: firstInStock?.id ?? "", qty: 1, price: firstInStock?.price ?? 0 }]);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const problems = items.map((i) => {
    const p = state.products.find((x) => x.id === i.productId);
    return !p ? "Mahsulot tanlanmagan" : i.qty > p.stock ? `Omborda faqat ${p.stock} dona` : "";
  });

  const save = () => {
    if (!customer.trim()) return toast("Mijoz ismini kiriting", "warning");
    if (problems.some(Boolean)) return toast("Qoldiq yetarli emas", "warning");
    const number = Math.max(1000, ...state.orders.map((o) => o.number)) + 1;
    const at = nowIso();
    dispatch({ type: "order/create", order: { id: uid("o"), number, date: at, channel: ch, customer: customer.trim(), phone, address: address.trim() || undefined, items, status: "new", history: [{ status: "new", at }] } });
    toast(`Buyurtma #${number} yaratildi — qoldiq barcha kanallarda yangilandi`);
    onClose();
  };

  return (
    <Modal title="Yangi buyurtma" onClose={onClose} footer={<><b className="mf-total">Jami: {formatSum(total)}</b><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" onClick={save}>Yaratish</button></>}>
      <div className="form-grid">
        <label className="field"><span>Kanal</span><select className="select" value={ch} onChange={(e) => setCh(e.target.value as ChannelId)}>{chans.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field"><span>Mijoz</span><input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
        <label className="field"><span>Telefon</span><input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998" /></label>
        <label className="field span-3"><span>Manzil (ixtiyoriy)</span><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Shahar, ko‘cha, uy" /></label>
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
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} disabled={!firstInStock} onClick={() => firstInStock && setItems([...items, { productId: firstInStock.id, qty: 1, price: firstInStock.price }])}><Icon name="plus" size={14} /> Mahsulot qo‘shish</button>
        </div>
      </div>
    </Modal>
  );
}
