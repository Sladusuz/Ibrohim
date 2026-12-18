import { useMemo, useState } from "react";
import { AreaChart } from "../../components/Charts";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, ORDER_LABEL, go, useToast } from "../../components/ui";
import { makeRandomOrder, useIsConnected } from "../../lib/actions";
import { byChannel, dailySeries, ordersInRange, pctChange, profit, revenue, topProducts } from "../../lib/metrics";
import { orderTotal, useStore } from "../../lib/store";
import { GettingStarted } from "../Onboarding";
import { Delta, Spark } from "../../components/Kpi";
import { formatNum, formatShort, formatSum, timeAgo } from "../../lib/utils";

type Period = 7 | 30 | 90;
const WEEK = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const PERIODS: [Period, string][] = [[7, "7 kun"], [30, "30 kun"], [90, "90 kun"]];

function greet() {
  const h = new Date().getHours();
  return h < 5 ? "Xayrli tun" : h < 12 ? "Xayrli tong" : h < 18 ? "Xayrli kun" : "Xayrli kech";
}

export function Dashboard() {
  const { state, dispatch, can, base, mode } = useStore();
  const isConnected = useIsConnected();
  const toast = useToast();
  const [period, setPeriod] = useState<Period>(30);

  const m = useMemo(() => {
    const cur = ordersInRange(state.orders, period);
    const prev = ordersInRange(state.orders, period * 2, period);
    const series = dailySeries(state.orders, period);
    const today = ordersInRange(state.orders, (Date.now() - new Date().setHours(0, 0, 0, 0)) / 864e5);
    const rev = revenue(cur), revPrev = revenue(prev);
    const pr = profit(cur, state.products), prPrev = profit(prev, state.products);
    const aov = cur.length ? rev / cur.length : 0, aovPrev = prev.length ? revPrev / prev.length : 0;
    const chans = byChannel(cur, state);
    const chanCnt = new Map<string, number>();
    for (const o of cur) chanCnt.set(o.channel, (chanCnt.get(o.channel) ?? 0) + 1);
    let ready = 0, errors = 0;
    for (const p of state.products) for (const l of Object.values(p.listings)) { if (l?.status === "ready") ready++; if (l?.status === "error") errors++; }
    // weekly-ish sparks: split series into 12 buckets
    const bucket = (arr: number[]) => { const n = Math.min(12, arr.length); const size = arr.length / n; return Array.from({ length: n }, (_, i) => arr.slice(Math.floor(i * size), Math.floor((i + 1) * size)).reduce((a, b) => a + b, 0)); };
    return {
      cur, rev, revPrev, pr, prPrev, aov, aovPrev, series, chans, chanCnt, ready, errors,
      todayRev: revenue(today), todayCnt: today.length,
      sRev: bucket(series.rev), sCnt: bucket(series.cnt),
      top: topProducts(cur, state.products, 5).filter((x) => x.qty > 0),
    };
  }, [state, period]);

  const low = state.products.filter((p) => p.stock <= state.settings.lowStock).sort((a, b) => a.stock - b.stock);
  const newOrders = state.orders.filter((o) => o.status === "new").length;
  const connected = state.channels.filter((c) => c.mode !== "planned" && isConnected(c));
  const chMax = Math.max(1, ...m.chans.map((c) => c.value));
  const topMax = Math.max(1, ...m.top.map((t) => t.rev));
  const now = new Date();
  const dateStr = `${WEEK[now.getDay()]}, ${now.getDate()}-${MONTHS[now.getMonth()]}`;

  const simulate = () => {
    const o = makeRandomOrder(state);
    if (!o) return toast("Buyurtma yaratib bo‘lmadi: qoldiq yoki ulangan kanal yo‘q", "warning");
    dispatch({ type: "order/create", order: o });
    const p = state.products.find((x) => x.id === o.items[0].productId);
    toast(`Yangi buyurtma #${o.number}: ${p?.name} × ${o.items[0].qty} — qoldiq barcha kanallarda yangilandi`);
  };

  const todos = [
    { n: newOrders, ic: "cart", tone: "blue", t: "Yangi buyurtma", s: "tasdiqlashni kutmoqda", to: `${base}/orders` },
    { n: low.length, ic: "warehouse", tone: "amber", t: "Kam qoldiq", s: `${state.settings.lowStock} donadan kam`, to: `${base}/inventory` },
    { n: m.ready, ic: "send", tone: "violet", t: "Joylashga tayyor", s: "e’lon tasdiq kutmoqda", to: `${base}/products` },
    { n: m.errors, ic: "alert", tone: "red", t: "Joylash xatosi", s: "e’londa muammo bor", to: `${base}/products` },
  ].filter((x) => x.n > 0);

  return (
    <>
      {mode === "cloud" && <GettingStarted />}

      <section className="db-hero">
        <div className="db-hero-l">
          <span className="db-date">{dateStr}</span>
          <h1>{greet()}, <span>{state.settings.company}</span></h1>
          <div className="db-today">
            <div><small>Bugun savdo</small><b>{formatShort(m.todayRev)} <i>so‘m</i></b></div>
            <div><small>Buyurtma</small><b>{formatNum(m.todayCnt)}</b></div>
            <div><small>Kanallar</small><b>{connected.length}<i> / {state.channels.length}</i></b></div>
          </div>
          <div className="db-hero-act">
            <button className="btn db-btn-w" onClick={() => go(`${base}/products?new=1`)} disabled={!can("products.edit")}><Icon name="plus" size={16} /> Mahsulot qo‘shish</button>
            <button className="btn db-btn-g" onClick={() => go(`${base}/orders`)}><Icon name="cart" size={16} /> Buyurtmalar{newOrders > 0 && <em>{newOrders}</em>}</button>
            {mode === "demo" && <button className="btn db-btn-g" onClick={simulate} disabled={!can("orders.manage")}><Icon name="zap" size={16} /> Simulyatsiya</button>}
          </div>
        </div>
        <div className="db-hero-r" aria-hidden>
          <div className="db-hero-chart">
            <small>{period} kunlik daromad</small>
            <b>{formatShort(m.rev)} so‘m</b>
            <Delta v={pctChange(m.rev, m.revPrev)} />
            <Spark values={m.sRev} color="#7fb0ff" h={70} />
          </div>
        </div>
      </section>

      <div className="db-todo">
        {todos.length === 0 ? (
          <div className="db-allok"><span><Icon name="check" size={16} /></span><div><b>Hammasi joyida</b><small>Tasdiq kutayotgan buyurtma ham, kam qoldiq ham yo‘q.</small></div></div>
        ) : todos.map((x) => (
          <a key={x.t} className={`db-task t-${x.tone}`} href={`#${x.to}`}>
            <span className="db-task-ic"><Icon name={x.ic as never} size={18} /></span>
            <div><b>{x.n} <i>{x.t}</i></b><small>{x.s}</small></div>
            <Icon name="arrow" size={16} />
          </a>
        ))}
      </div>

      <div className="db-sec">
        <h2>Ko‘rsatkichlar</h2>
        <div className="os-seg small">{PERIODS.map(([p, l]) => <button key={p} className={period === p ? "on" : ""} onClick={() => setPeriod(p)}>{l}</button>)}</div>
      </div>

      <div className="db-kpis">
        {[
          { l: "Daromad", v: formatShort(m.rev), u: "so‘m", d: pctChange(m.rev, m.revPrev), s: m.sRev, c: "#3478f6", ic: "chart" },
          { l: "Buyurtmalar", v: formatNum(m.cur.length), u: "ta", d: pctChange(m.cur.length, ordersInRange(state.orders, period * 2, period).length), s: m.sCnt, c: "#8b5cf6", ic: "cart" },
          { l: "O‘rtacha chek", v: formatShort(m.aov), u: "so‘m", d: pctChange(m.aov, m.aovPrev), s: m.sRev.map((v, i) => (m.sCnt[i] ? v / m.sCnt[i] : 0)), c: "#0ea5a4", ic: "layers" },
          { l: "Taxminiy foyda", v: formatShort(m.pr), u: "so‘m", d: pctChange(m.pr, m.prPrev), s: m.sRev, c: "#10b981", ic: "zap" },
        ].map((k) => (
          <div key={k.l} className="db-kpi" style={{ ["--c" as never]: k.c }}>
            <div className="db-kpi-h"><span className="db-kpi-ic"><Icon name={k.ic as never} size={16} /></span><small>{k.l}</small><Delta v={k.d} /></div>
            <b>{k.v} <i>{k.u}</i></b>
            <Spark values={k.s} color={k.c} />
          </div>
        ))}
      </div>

      <div className="db-grid">
        <div className="card db-chart">
          <div className="card-h"><div><h3>Savdo dinamikasi</h3><small>kunlik daromad · {period} kun</small></div><b className="db-sum">{formatSum(m.rev)}</b></div>
          <div className="card-pad" style={{ position: "relative" }}>
            {state.orders.length === 0 && <div className="chart-empty">Buyurtmalar kelgach savdo grafigi shu yerda ko‘rinadi</div>}
            <AreaChart labels={m.series.labels} series={[{ name: "Daromad", color: "#3478F6", values: m.series.rev }]} />
          </div>
        </div>

        <div className="card">
          <div className="card-h"><div><h3>Kanallar bo‘yicha</h3><small>{period} kunlik daromad ulushi</small></div><a className="db-link" href={`#${base}/channels`}>Boshqarish</a></div>
          <div className="db-chans">
            {m.chans.length === 0 && <div className="db-empty">Hali savdo yo‘q. Kanallarni ulang — buyurtmalar shu yerda taqsimlanadi.</div>}
            {m.chans.map((c) => (
              <div key={c.id} className="db-ch">
                <ChannelDot ch={{ id: c.id }} size={32} />
                <div className="grow">
                  <div className="db-ch-t"><b>{c.name}</b><span>{formatShort(c.value)} so‘m</span></div>
                  <div className="db-meter"><i style={{ width: `${(c.value / chMax) * 100}%` }} /></div>
                  <small>{m.chanCnt.get(c.id) ?? 0} ta buyurtma · {((c.value / Math.max(1, m.rev)) * 100).toFixed(0)}%</small>
                </div>
              </div>
            ))}
            {state.channels.filter((c) => !connected.includes(c)).length > 0 && (
              <a className="db-ch-more" href={`#${base}/channels`}>
                <span className="db-ch-dots">{state.channels.filter((c) => !connected.includes(c)).slice(0, 4).map((c) => <ChannelDot key={c.id} ch={c} size={22} />)}</span>
                {state.channels.filter((c) => !connected.includes(c)).length} ta kanal ulanmagan — ulash
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="db-grid db-grid-b">
        <div className="card">
          <div className="card-h"><div><h3>Eng ko‘p sotilganlar</h3><small>{period} kun · daromad bo‘yicha</small></div><a className="db-link" href={`#${base}/analytics`}>Tahlil</a></div>
          <div className="db-top">
            {m.top.length === 0 && <div className="db-empty">Sotuvlar paydo bo‘lgach eng yaxshi mahsulotlar shu yerda chiqadi.</div>}
            {m.top.map((t, i) => (
              <a key={t.p.id} className="db-tp" href={`#${base}/products?edit=${t.p.id}`}>
                <span className="db-rank">{i + 1}</span>
                {t.p.images[0] ? <img src={t.p.images[0]} alt="" loading="lazy" /> : <span className="db-noimg"><Icon name="image" size={16} /></span>}
                <div className="grow">
                  <b>{t.p.name}</b>
                  <div className="db-meter sm"><i style={{ width: `${(t.rev / topMax) * 100}%` }} /></div>
                </div>
                <div className="db-tp-n"><b>{formatShort(t.rev)}</b><small>{formatNum(t.qty)} dona</small></div>
              </a>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><div><h3>So‘nggi buyurtmalar</h3><small>barcha kanallardan</small></div><a className="db-link" href={`#${base}/orders`}>Barchasi</a></div>
          <div className="db-orders">
            {state.orders.length === 0 && <div className="db-empty">Hali buyurtma yo‘q — bot, OLX va marketpleyslardan avtomatik keladi.</div>}
            {state.orders.slice(0, 6).map((o) => {
              const ch = state.channels.find((c) => c.id === o.channel) ?? { id: o.channel };
              return (
                <a className="db-or" key={o.id} href={`#${base}/orders`}>
                  <ChannelDot ch={ch} size={30} />
                  <div className="grow"><b>{o.customer}</b><small>#{o.number} · {timeAgo(o.date)}</small></div>
                  <div className="db-or-r"><b>{formatSum(orderTotal(o))}</b><Badge cls={ORDER_LABEL[o.status].cls}>{ORDER_LABEL[o.status].text}</Badge></div>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      <div className="db-grid db-grid-c">
        <div className="card">
          <div className="card-h"><div><h3>Qoldiq ogohlantirishi</h3><small>{low.length} ta mahsulot</small></div><a className="db-link" href={`#${base}/inventory`}>Ombor</a></div>
          <div className="db-low">
            {low.length === 0 && <div className="db-empty ok"><Icon name="check" size={16} /> Barcha mahsulotlar yetarli</div>}
            {low.slice(0, 5).map((p) => {
              const pct = Math.min(100, (p.stock / Math.max(1, state.settings.lowStock)) * 100);
              return (
                <div className="db-lw" key={p.id}>
                  <div className="grow"><b>{p.name}</b><div className={`db-meter sm ${p.stock === 0 ? "red" : "amber"}`}><i style={{ width: `${Math.max(4, pct)}%` }} /></div></div>
                  <span className={`db-pill ${p.stock === 0 ? "red" : "amber"}`}>{p.stock === 0 ? "Tugagan" : `${p.stock} dona`}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><div><h3>Faollik</h3><small>so‘nggi hodisalar</small></div></div>
          <div className="db-feed">
            {state.activity.length === 0 && <div className="db-empty">Hali hodisa yo‘q</div>}
            {state.activity.slice(0, 6).map((a) => (
              <div className={`db-ev k-${a.kind ?? "info"}`} key={a.id}>
                <i />
                <div className="grow"><p>{a.text}</p><small>{timeAgo(a.at)}</small></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
