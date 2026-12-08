import { useMemo } from "react";
import { AreaChart } from "../../components/Charts";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, LISTING_LABEL, ORDER_LABEL, go, useToast } from "../../components/ui";
import { makeRandomOrder, useIsConnected } from "../../lib/actions";
import { dailySeries, ordersInRange, pctChange, revenue } from "../../lib/metrics";
import { orderTotal, useStore } from "../../lib/store";
import { GettingStarted } from "../Onboarding";
import type { ListingStatus } from "../../lib/types";
import { formatNum, formatShort, formatSum, timeAgo } from "../../lib/utils";

export function Dashboard() {
  const { state, dispatch, can, base, mode } = useStore();
  const isConnected = useIsConnected();
  const toast = useToast();
  const m = useMemo(() => {
    const cur = ordersInRange(state.orders, 30);
    const prev = ordersInRange(state.orders, 60, 30);
    const series = dailySeries(state.orders, 30);
    const statusCount: Partial<Record<ListingStatus, number>> = {};
    let listings = 0;
    for (const p of state.products)
      for (const l of Object.values(p.listings)) {
        if (!l) continue;
        listings++;
        statusCount[l.status] = (statusCount[l.status] ?? 0) + 1;
      }
    return {
      rev: revenue(cur),
      revPrev: revenue(prev),
      cnt: cur.length,
      cntPrev: prev.length,
      series,
      statusCount,
      listings,
    };
  }, [state.orders, state.products]);

  const low = state.products.filter((p) => p.stock <= state.settings.lowStock).sort((a, b) => a.stock - b.stock);
  const chg = pctChange(m.rev, m.revPrev);
  const chgCnt = pctChange(m.cnt, m.cntPrev);

  const simulate = () => {
    const o = makeRandomOrder(state);
    if (!o) return toast("Buyurtma yaratib bo‘lmadi: qoldiq yoki ulangan kanal yo‘q", "warning");
    dispatch({ type: "order/create", order: o });
    const p = state.products.find((x) => x.id === o.items[0].productId);
    toast(`Yangi buyurtma #${o.number}: ${p?.name} × ${o.items[0].qty} — qoldiq barcha kanallarda yangilandi`);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Bosh sahifa</h1>
          <p>{state.settings.company} · so‘nggi 30 kun</p>
        </div>
        <div className="actions">
          {mode === "demo" && <button className="btn btn-ghost" onClick={simulate} disabled={!can("orders.manage")}><Icon name="zap" size={16} /> Buyurtmani simulyatsiya qilish</button>}
          <button className="btn btn-primary" onClick={() => go(`${base}/products?new=1`)} disabled={!can("products.edit")}><Icon name="plus" size={16} /> Mahsulot qo‘shish</button>
        </div>
      </div>

      {mode === "cloud" && <GettingStarted />}

      <div className="kpis">
        <div className="card kpi">
          <div className="l">Daromad (30 kun)</div>
          <div className="v">{formatShort(m.rev)} so‘m</div>
          <div className="d"><span className={chg >= 0 ? "up" : "down"}>{chg >= 0 ? "▲" : "▼"} {Math.abs(chg).toFixed(1)}%</span> oldingi 30 kunga nisbatan</div>
        </div>
        <div className="card kpi">
          <div className="l">Buyurtmalar</div>
          <div className="v">{formatNum(m.cnt)}</div>
          <div className="d"><span className={chgCnt >= 0 ? "up" : "down"}>{chgCnt >= 0 ? "▲" : "▼"} {Math.abs(chgCnt).toFixed(1)}%</span> oldingi davrga</div>
        </div>
        <div className="card kpi">
          <div className="l">Mahsulotlar</div>
          <div className="v">{formatNum(state.products.length)}</div>
          <div className="d">{m.statusCount.published ?? 0} ta e’lon joylangan · {m.statusCount.ready ?? 0} ta tasdiq kutmoqda</div>
        </div>
        <div className="card kpi">
          <div className="l">Kam qoldiq</div>
          <div className="v" style={{ color: low.length ? "var(--amber)" : undefined }}>{low.length} SKU</div>
          <div className="d">Chegara: {state.settings.lowStock} dona va undan kam</div>
        </div>
      </div>

      <div className="split">
        <div className="card">
          <div className="card-h"><h3>Savdo dinamikasi</h3><small>kunlik daromad, so‘m</small></div>
          <div className="card-pad" style={{ position: "relative" }}>{state.orders.length === 0 && <div className="chart-empty">Buyurtmalar kelgach savdo grafigi shu yerda ko‘rinadi</div>}<AreaChart labels={m.series.labels} series={[{ name: "Daromad", color: "#3478F6", values: m.series.rev }]} /></div>
        </div>
        <div className="card">
          <div className="card-h"><h3>Ulangan kanallar</h3><a className="small" style={{ color: "var(--blue-d)", fontWeight: 600 }} href={`#${base}/channels`}>Boshqarish →</a></div>
          <div className="ch-grid">
            {state.channels.map((c) => {
              const on = c.mode !== "planned" && isConnected(c);
              const n = state.products.filter((p) => p.listings[c.id]?.status === "published").length;
              return (
                <a className="ch-tile" key={c.id} href={`#${base}/channels`}>
                  <ChannelDot ch={c} size={30} />
                  <div className="grow"><b>{c.name}</b><small>{n} ta e’lon</small></div>
                  <span className={`dot-st ${on ? "on" : ""}`} title={on ? "Ulangan" : "Ulanmagan"} />
                </a>
              );
            })}
          </div>
        </div>
      </div>

      <div className="split-3">
        <div className="card">
          <div className="card-h"><h3>So‘nggi buyurtmalar</h3><a className="small" style={{ color: "var(--blue-d)", fontWeight: 600 }} href={`#${base}/orders`}>Barchasi →</a></div>
          <div className="list">
            {state.orders.length === 0 && <div className="li muted">Hali buyurtma yo‘q — bot, OLX va marketpleyslardan avtomatik keladi</div>}
            {state.orders.slice(0, 5).map((o) => {
              const ch = state.channels.find((c) => c.id === o.channel)!;
              return (
                <div className="li" key={o.id}>
                  <ChannelDot ch={ch} size={28} />
                  <div className="grow"><b>#{o.number} · {o.customer}</b><small>{timeAgo(o.date)}</small></div>
                  <div style={{ textAlign: "right" }}>
                    <b className="small">{formatSum(orderTotal(o))}</b>
                    <div><Badge cls={ORDER_LABEL[o.status].cls}>{ORDER_LABEL[o.status].text}</Badge></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>Joylashtirish holati</h3><small>{m.listings} ta e’lon</small></div>
          <div className="card-pad col">
            {m.listings === 0 && <span className="muted small">Hali e’lon joylanmagan. Mahsulot qo‘shing va kanallarga joylang.</span>}
            {(Object.keys(LISTING_LABEL) as ListingStatus[]).filter((s) => m.statusCount[s]).map((s) => (
              <div key={s}>
                <div className="row" style={{ justifyContent: "space-between" }}><Badge cls={LISTING_LABEL[s].cls}>{LISTING_LABEL[s].text}</Badge><b>{m.statusCount[s]}</b></div>
                <div className="mini-bar" style={{ marginTop: 6 }}><div style={{ width: `${((m.statusCount[s] ?? 0) / Math.max(1, m.listings)) * 100}%`, background: s === "published" ? "var(--green)" : s === "error" ? "var(--red)" : "var(--blue)" }} /></div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>Ogohlantirishlar</h3><a className="small" style={{ color: "var(--blue-d)", fontWeight: 600 }} href={`#${base}/inventory`}>Ombor →</a></div>
          <div className="list">
            {low.length === 0 && <div className="li muted">Kam qoldiqli mahsulot yo‘q</div>}
            {low.slice(0, 5).map((p) => (
              <div className="li" key={p.id}>
                <span style={{ color: "var(--amber)" }}><Icon name="alert" /></span>
                <div className="grow"><b className="small">{p.name}</b><small>{p.sku}</small></div>
                <Badge cls={p.stock === 0 ? "b-red" : "b-amber"}>{p.stock === 0 ? "Tugagan" : `${p.stock} dona`}</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-h"><h3>Faollik jurnali</h3><small>so‘nggi hodisalar</small></div>
        <div className="list">
          {state.activity.length === 0 && <div className="li muted">Hali hodisa yo‘q</div>}
          {state.activity.slice(0, 5).map((a) => (
            <div className="li" key={a.id}>
              <span style={{ color: a.kind === "warning" ? "var(--amber)" : a.kind === "success" ? "var(--green-d)" : "var(--blue-d)" }}><Icon name={a.kind === "warning" ? "alert" : a.kind === "success" ? "check" : "bell"} /></span>
              <div className="grow">{a.text}</div>
              <small className="muted">{timeAgo(a.at)}</small>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
