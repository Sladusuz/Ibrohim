import { useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, LISTING_LABEL, MODE_LABEL, Modal, useToast } from "../../components/ui";
import { usePublish } from "../../lib/actions";
import { generate } from "../../lib/ai";
import { toCsv } from "../../lib/importer";
import { channelPrice, useStore } from "../../lib/store";
import type { Channel, ChannelId } from "../../lib/types";
import { download, formatSum, timeAgo } from "../../lib/utils";
import { productThumb } from "./Products";

export function Channels() {
  const { state, dispatch, can } = useStore();
  const toast = useToast();
  const publish = usePublish();
  const [active, setActive] = useState<ChannelId>("telegram");
  const [connecting, setConnecting] = useState<Channel | null>(null);
  const ch = state.channels.find((c) => c.id === active)!;
  const items = state.products.filter((p) => p.listings[active]);
  const manage = can("channels.manage");

  const exportPackage = () => {
    const rows = items.map((p) => {
      const text = p.content[`marketplace_uz`] ?? generate("marketplace", p, { tone: "neutral", lang: "uz", includePrice: true, shopHandle: "" }).text;
      return [p.sku, p.name, p.barcode, p.brand, p.category, channelPrice(p, ch), p.listings[active]?.allocated ?? 0, text];
    });
    download(`${ch.id}-joylash-paketi.csv`, toCsv(["SKU", "Nomi", "Shtrix-kod", "Brend", "Kategoriya", "Narx", "Ajratilgan qoldiq", "Tavsif"], rows));
    toast(`${ch.name} uchun paket yuklab olindi (${items.length} ta mahsulot)`);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kanallar</h1>
          <p>Har bir kanal uchun integratsiya darajasi ochiq ko‘rsatiladi</p>
        </div>
        <div className="legend">
          {(["api", "assisted", "planned"] as const).map((m) => <Badge key={m} cls={MODE_LABEL[m].cls}>{MODE_LABEL[m].text}</Badge>)}
        </div>
      </div>

      <div className="notice light"><Icon name="alert" /><span>Demo rejim: ulanish va joylash simulyatsiya qilinadi, haqiqiy platformalarga hech narsa yuborilmaydi. Haqiqiy integratsiyalar MVP yo‘l xaritasi bo‘yicha ishlab chiqiladi.</span></div>

      <div className="grid-4" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 16 }}>
        {state.channels.map((c) => {
          const n = state.products.filter((p) => p.listings[c.id]?.status === "published").length;
          return (
            <button key={c.id} className="mode-card" style={{ textAlign: "left", cursor: "pointer", outline: active === c.id ? "2px solid var(--blue)" : undefined }} onClick={() => setActive(c.id)}>
              <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
                <div className="row"><ChannelDot ch={c} /><b>{c.name}</b></div>
                {c.mode === "planned" ? <Badge cls="b-gray">Rejada</Badge> : c.connected ? <Badge cls="b-green">Ulangan</Badge> : <Badge cls="b-gray">Ulanmagan</Badge>}
              </div>
              <Badge cls={MODE_LABEL[c.mode].cls} plain>{MODE_LABEL[c.mode].text}</Badge>
              <span className="small muted">{n} ta joylangan · {c.lastSync ? `sinxron: ${timeAgo(c.lastSync)}` : "sinxronlanmagan"}</span>
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="card-h" style={{ flexWrap: "wrap" }}>
          <div className="row"><ChannelDot ch={ch} /><div><h3>{ch.name}</h3><small>{ch.note}</small></div></div>
          <div className="actions">
            {ch.mode !== "planned" && (ch.connected ? (
              <>
                <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => { dispatch({ type: "channel/sync", id: ch.id }); toast(`${ch.name}: narx va qoldiq sinxronlandi`); }}><Icon name="refresh" size={14} /> Sinxronlash</button>
                <button className="btn btn-danger btn-sm" disabled={!manage} onClick={() => dispatch({ type: "channel/update", id: ch.id, patch: { connected: false } })}>Uzish</button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" disabled={!manage} onClick={() => setConnecting(ch)}><Icon name="link" size={14} /> Ulash</button>
            ))}
            {ch.mode === "planned" && <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => { dispatch({ type: "log", text: `${ch.name}: API kirish so‘rovi navbatga qo‘yildi (demo)`, kind: "info" }); toast("Hamkorlik so‘rovi qayd etildi (demo)", "info"); }}><Icon name="send" size={14} /> API kirishini so‘rash</button>}
            {(ch.mode !== "api" || !ch.connected) && <button className="btn btn-ghost btn-sm" disabled={!items.length} onClick={exportPackage}><Icon name="download" size={14} /> Eksport paketi</button>}
            {ch.mode !== "planned" && ch.connected && <button className="btn btn-primary btn-sm" disabled={!manage || !items.some((p) => ["draft", "error", "ready"].includes(p.listings[active]!.status))} onClick={() => publish(items.filter((p) => ["draft", "error", "ready"].includes(p.listings[active]!.status)), active)}><Icon name="send" size={14} /> Barcha qoralamalarni joylash</button>}
          </div>
        </div>
        <div className="row" style={{ padding: "14px 20px", borderBottom: "1px solid var(--line)", gap: 24 }}>
          <label className="row small">Narx ustamasi (komissiya uchun):
            <input className="input" type="number" style={{ width: 90 }} value={ch.markup} disabled={!manage} onChange={(e) => dispatch({ type: "channel/update", id: ch.id, patch: { markup: Number(e.target.value) } })} aria-label="Narx ustamasi" /> %
          </label>
          <span className="small muted">Kanal narxi = asosiy narx × (1 + ustama). Asosiy narx o‘zgarsa, barcha kanallar narxi avtomatik qayta hisoblanadi.</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Mahsulot</th><th className="num">Asosiy narx</th><th className="num">Kanal narxi</th><th className="num">Ajratilgan</th><th>Holat</th><th /></tr></thead>
            <tbody>
              {items.map((p) => {
                const l = p.listings[active]!;
                return (
                  <tr key={p.id}>
                    <td><div className="pcell"><img className="thumb" src={productThumb(p)} alt="" /><div><b>{p.name}</b><small>{p.sku}</small></div></div></td>
                    <td className="num">{formatSum(p.price)}</td>
                    <td className="num"><b>{formatSum(channelPrice(p, ch))}</b></td>
                    <td className="num">{l.allocated}</td>
                    <td><Badge cls={LISTING_LABEL[l.status].cls}>{LISTING_LABEL[l.status].text}</Badge></td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: "nowrap", justifyContent: "flex-end" }}>
                        {l.status === "ready" && <button className="btn btn-green btn-sm" disabled={!manage} onClick={() => publish([p], active)}>Tasdiqlash</button>}
                        {(l.status === "draft" || l.status === "error") && ch.mode !== "planned" && <button className="btn btn-ghost btn-sm" disabled={!manage || !ch.connected} onClick={() => publish([p], active)}>{l.status === "error" ? "Qayta urinish" : ch.mode === "assisted" ? "Paket" : "Joylash"}</button>}
                        {l.status === "manual" && <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => { dispatch({ type: "listing/set", id: p.id, channel: active, patch: { status: "published" } }); toast("Qo‘lda joylangan deb belgilandi"); }}>Joylandi deb belgilash</button>}
                        {l.status === "published" && <span className="small muted">{l.updatedAt ? timeAgo(l.updatedAt) : ""}</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!items.length && <div className="empty">Bu kanalga hali mahsulot biriktirilmagan. Mahsulot kartasidagi “Kanallar” bo‘limidan qo‘shing.</div>}
        </div>
      </div>

      {connecting && <ConnectDialog ch={connecting} onClose={() => setConnecting(null)} />}
    </>
  );
}

function ConnectDialog({ ch, onClose }: { ch: Channel; onClose: () => void }) {
  const { dispatch } = useStore();
  const toast = useToast();
  const [token, setToken] = useState("");
  const [step, setStep] = useState<"form" | "checking">("form");
  const label = ch.id === "telegram" ? "Bot token" : ch.id === "uzum" ? "Sotuvchi API kaliti" : ch.id === "website" ? "Sayt API URL yoki kalit" : "Kirish tokeni (Meta)";
  const connect = () => {
    if (token.trim().length < 6) return toast("Kalit juda qisqa", "warning");
    setStep("checking");
    setTimeout(() => {
      dispatch({ type: "channel/update", id: ch.id, patch: { connected: true } });
      toast(`${ch.name} ulandi (demo). Kalit saqlanmadi.`);
      onClose();
    }, 1100);
  };
  return (
    <Modal title={`${ch.name} ulash`} size="sm" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" onClick={connect} disabled={step === "checking"}>{step === "checking" ? "Tekshirilmoqda…" : "Ulash"}</button></>}>
      <div className="col">
        <p className="muted small">{ch.note}</p>
        <label className="field"><span>{label}</span><input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="••••••••••" autoComplete="off" /></label>
        <div className="notice info"><Icon name="lock" /><span>Ishlab chiqarishda kalitlar serverda shifrlangan holda saqlanadi va faqat ruxsatli rollarga ko‘rinadi. <b>Demo rejimida kalit hech qayerga yuborilmaydi va saqlanmaydi</b> — haqiqiy kalit kiritmang.</span></div>
      </div>
    </Modal>
  );
}
