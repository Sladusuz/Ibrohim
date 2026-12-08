import { useMemo, useState } from "react";
import { AreaChart, ColumnChart, Donut } from "../../components/Charts";
import { Icon } from "../../components/Icon";
import { CHANNEL_META } from "../../lib/seed";
import { byChannel, cogs, dailySeries, ordersInRange, pctChange, profit, revenue, topProducts, weeklyCounts } from "../../lib/metrics";
import { toCsv } from "../../lib/importer";
import { useStore } from "../../lib/store";
import {formatNum, formatShort, formatSum } from "../../lib/utils";
import { download } from "../../lib/download";
import { productThumb } from "./Products";
import { ChannelDot } from "../../components/ui";
import { KpiCard, buckets } from "../../components/Kpi";

export function Analytics() {
  const { state, mode } = useStore();
  const [days, setDays] = useState(30);
  const d = useMemo(() => {
    const cur = ordersInRange(state.orders, days);
    const prev = ordersInRange(state.orders, days * 2, days);
    const rev = revenue(cur);
    const prof = profit(cur, state.products);
    const inv = state.products.reduce((s, p) => s + p.stock * p.cost, 0);
    const turnover = inv ? (cogs(cur, state.products) * (365 / days)) / inv : 0;
    return {
      rev, prevRev: revenue(prev), cnt: cur.length, prevCnt: prev.length, prof,
      aov: cur.length ? rev / cur.length : 0,
      turnover,
      series: dailySeries(state.orders, days),
      weeks: weeklyCounts(state.orders, 8),
      ch: byChannel(cur, state),
      top: topProducts(cur, state.products, 6),
    };
  }, [state, days]);
  const chMax = Math.max(1, ...d.ch.map((x) => x.value));

  const exportReport = () => {
    download(`impro-hisobot-${days}kun.csv`, toCsv(["Ko‘rsatkich", "Qiymat"], [
      ["Davr (kun)", days], ["Daromad, so‘m", Math.round(d.rev)], ["Buyurtmalar", d.cnt], ["O‘rtacha chek", Math.round(d.aov)], ["Taxminiy foyda", Math.round(d.prof)], ["Zaxira aylanmasi (yillik)", d.turnover.toFixed(2)],
      ...d.ch.map((c) => [`Daromad: ${c.name}`, Math.round(c.value)]),
      ...d.top.map((t) => [`Top: ${t.p.name}`, `${t.qty} dona / ${Math.round(t.rev)} so‘m`]),
    ]));
  };


  return (
    <>
      <div className="page-head">
        <div><h1>Biznes tahlili</h1><p>Barcha kanallar bo‘yicha yagona hisobot{mode === "demo" ? " · namuna ma’lumotlar" : ""}</p></div>
        <div className="actions">
          <div className="os-seg small an-seg">{[7, 30, 90].map((n) => <button key={n} className={days === n ? "on" : ""} onClick={() => setDays(n)}>{n} kun</button>)}</div>
          <button className="btn btn-ghost" onClick={exportReport}><Icon name="download" size={16} /> Hisobot (CSV)</button>
        </div>
      </div>

      <div className="db-kpis">
        <KpiCard label="Daromad" value={formatShort(d.rev)} unit="so‘m" delta={pctChange(d.rev, d.prevRev)} spark={buckets(d.series.rev)} color="#3478f6" icon="chart" />
        <KpiCard label="Buyurtmalar" value={formatNum(d.cnt)} unit="ta" delta={pctChange(d.cnt, d.prevCnt)} spark={buckets(d.series.cnt)} color="#8b5cf6" icon="cart" />
        <KpiCard label="Taxminiy foyda" value={formatShort(d.prof)} unit="so‘m" color="#10b981" icon="zap" foot={<>Marja <b>{d.rev ? Math.round((d.prof / d.rev) * 100) : 0}%</b> · chek {formatShort(d.aov)} so‘m</>} />
        <KpiCard label="Zaxira aylanmasi" value={`${d.turnover.toFixed(1)}×`} unit="yillik" color="#0ea5a4" icon="refresh" foot="COGS / ombor qiymati" />
      </div>

      <div className="card">
        <div className="card-h"><h3>Daromad dinamikasi</h3><small>kunlik, so‘m</small></div>
        <div className="card-pad"><AreaChart labels={d.series.labels} series={[{ name: "Daromad", color: "#3478F6", values: d.series.rev }]} height={220} /></div>
      </div>

      <div className="split-eq">
        <div className="card">
          <div className="card-h"><h3>Kanal bo‘yicha daromad</h3><small>{days} kun</small></div>
          <div className="card-pad an-donut">
            <Donut parts={d.ch.map((c) => ({ label: c.name, value: c.value, color: CHANNEL_META[c.id].color }))} />
            <div className="an-legend">
              {d.ch.map((c) => (
                <div className="db-ch" key={c.id}>
                  <ChannelDot ch={{ id: c.id }} size={28} />
                  <div className="grow">
                    <div className="db-ch-t"><b>{c.name}</b><span>{formatShort(c.value)}</span></div>
                    <div className="db-meter sm"><i style={{ width: `${(c.value / chMax) * 100}%`, background: CHANNEL_META[c.id].color }} /></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>Buyurtmalar hajmi</h3><small>haftalik, dona</small></div>
          <div className="card-pad"><ColumnChart labels={d.weeks.labels} values={d.weeks.values} format={(n) => String(Math.round(n))} /></div>
        </div>
      </div>

      <div className="card">
        <div className="card-h"><h3>Mahsulot samaradorligi</h3><small>eng ko‘p sotilganlar · {days} kun</small></div>
        <div className="an-cards only-sm">
          {d.top.map((t, i) => {
            const perDay = t.qty / days;
            const left = perDay ? Math.floor(t.p.stock / perDay) : Infinity;
            return (
              <div className="an-card" key={t.p.id}>
                <div className="an-card-h"><span className="db-rank">{i + 1}</span><img className="thumb" src={productThumb(t.p)} alt="" /><div className="grow"><b>{t.p.name}</b><small>{t.p.brand}</small></div></div>
                <div className="an-card-s">
                  <div><small>Sotildi</small><b>{formatNum(t.qty)}</b></div>
                  <div><small>Daromad</small><b>{formatShort(t.rev)}</b></div>
                  <div><small>Foyda</small><b className="up">{formatShort(t.profit)}</b></div>
                  <div><small>Yetadi</small><b className={left < 14 ? "warn" : ""}>{left === Infinity ? "—" : `~${left} kun`}</b></div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="table-wrap hide-sm">
          <table className="table">
            <thead><tr><th>#</th><th>Mahsulot</th><th className="num">Sotildi</th><th className="num">Daromad</th><th className="num">Taxminiy foyda</th><th className="num">Qoldiq</th><th>Qoldiq yetadi</th></tr></thead>
            <tbody>
              {d.top.map((t, i) => {
                const perDay = t.qty / days;
                const left = perDay ? Math.floor(t.p.stock / perDay) : Infinity;
                return (
                  <tr key={t.p.id}>
                    <td className="muted">{i + 1}</td>
                    <td><div className="pcell"><img className="thumb" src={productThumb(t.p)} alt="" /><div><b>{t.p.name}</b><small>{t.p.brand}</small></div></div></td>
                    <td className="num">{formatNum(t.qty)}</td>
                    <td className="num">{formatSum(t.rev)}</td>
                    <td className="num up">{formatSum(t.profit)}</td>
                    <td className="num">{t.p.stock}</td>
                    <td>{left === Infinity ? "—" : left < 14 ? <span className="badge b-amber">~{left} kun</span> : <span className="muted">~{left} kun</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="muted small">{mode === "demo" ? "Barcha ko‘rsatkichlar demo namuna ma’lumotlari asosida hisoblangan (illustrativ). " : "Ko‘rsatkichlar ish maydoningizdagi buyurtmalar asosida hisoblanadi. "}Foyda taxmini = (sotuv narxi − tannarx) × soni; reklama va yetkazib berish xarajatlari hisobga olinmagan.</p>
    </>
  );
}
