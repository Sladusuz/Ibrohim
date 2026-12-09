import { useEffect, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, ChannelDot, LISTING_LABEL, Modal, useToast } from "../../components/ui";
import { MARKETPLACE, REAL_API, makeRandomOrder, useIsConnected, useMarketplace, usePublish } from "../../lib/actions";
import { api } from "../../lib/api";
import { generate } from "../../lib/ai";
import { toCsv } from "../../lib/importer";
import { channelPrice, useStore } from "../../lib/store";
import type { Channel, ChannelId } from "../../lib/types";
import { formatSum, timeAgo } from "../../lib/utils";
import { download } from "../../lib/download";
import { productThumb } from "./Products";

export function Channels() {
  const { state, dispatch, can, mode, cloud, base } = useStore();
  const toast = useToast();
  const publish = usePublish();
  const isConnected = useIsConnected();
  const mp = useMarketplace();
  const [busy, setBusy] = useState(false);
  const focus = state.settings.focusChannels ?? [];
  const [active, setActive] = useState<ChannelId>(focus[0] ?? "telegram");
  const isOn = (c: Channel) => c.mode !== "planned" && isConnected(c);
  const rank = (c: Channel) => (isOn(c) ? 0 : c.mode === "planned" ? 3 : focus.includes(c.id) ? 1 : 2);
  const ordered = [...state.channels].sort((a, b) => rank(a) - rank(b));
  const [connecting, setConnecting] = useState<Channel | null>(null);
  const ch = state.channels.find((c) => c.id === active)!;
  const items = state.products.filter((p) => p.listings[active]);
  const manage = can("channels.manage");
  const isMp = MARKETPLACE.includes(active);
  const real = mode === "cloud" && REAL_API.includes(ch.id);
  const conn = real ? cloud?.connections.find((c) => c.channel === ch.id) : undefined;
  const connected = isConnected(ch);
  const pending = items.filter((p) => ["draft", "error", "ready"].includes(p.listings[active]!.status));
  const available = state.channels.filter((c) => c.mode !== "planned");
  const connectedCount = available.filter((c) => isConnected(c)).length;

  // Return from the OLX consent page: #/app/channels?olx=ok | olx=err&msg=…
  useEffect(() => {
    const q = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const r = q.get("olx");
    if (!r) return;
    setActive("olx");
    if (r === "ok") {
      cloud?.refreshConnections();
      dispatch({ type: "log", text: "OLX hisobi ulandi", kind: "success" });
      toast("OLX ulandi. Buyurtmalar (xaridor xabarlari) har 15 daqiqada avtomatik olinadi.");
    } else toast(`OLX ulanmadi: ${q.get("msg") ?? "noma’lum xato"}`, "warning");
    window.history.replaceState(null, "", "#/app/channels");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disconnect = async () => {
    if (!real) return dispatch({ type: "channel/update", id: ch.id, patch: { connected: false } });
    if (!confirm(`${ch.name} ulanishini o‘chirasizmi? Saqlangan kalit o‘chiriladi.`)) return;
    try {
      await api(`/api/channels/${ch.id}/disconnect`, { body: {} });
      await cloud?.refreshConnections();
      toast(`${ch.name} uzildi, kalit o‘chirildi`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Xato", "warning");
    }
  };

  const importOrders = async () => {
    if (mode !== "cloud") {
      const o = makeRandomOrder(state, active);
      if (o) dispatch({ type: "order/create", order: o });
      return toast(`${ch.name}: demo buyurtma qo‘shildi (haqiqiy hisobda buyurtmalar API orqali olinadi)`, "info");
    }
    setBusy(true);
    await mp.importOrders(active);
    setBusy(false);
  };

  const sync = async () => {
    if (real && isMp) {
      setBusy(true);
      await mp.sync(active);
      setBusy(false);
    } else if (real && ch.id === "website") {
      const live = items.filter((p) => p.listings[active]!.status === "published");
      if (!live.length) return toast("Sinxronlash uchun joylangan mahsulot yo‘q", "info");
      setBusy(true);
      await publish(live, active);
      setBusy(false);
    } else {
      dispatch({ type: "channel/sync", id: ch.id });
      toast(`${ch.name}: kanal narxlari va ajratilgan qoldiq qayta hisoblandi`);
    }
  };

  const publishAll = async () => {
    setBusy(true);
    await publish(pending, active);
    setBusy(false);
  };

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
          <p>Barcha savdo platformalari — bitta joyda. Ulang va mahsulotni bir bosishda hammasiga joylang.</p>
        </div>
        <div className="hub-progress" aria-label={`${connectedCount} ta kanal ulangan`}>
          <b>{connectedCount}</b><span>/ {available.length} ulangan</span>
          <i style={{ width: `${available.length ? (connectedCount / available.length) * 100 : 0}%` }} />
        </div>
      </div>

      {mode === "demo" && (
        <div className="notice light"><Icon name="alert" /><span>Demo: ulanish va joylash simulyatsiya. Haqiqiy kanallar uchun <a href="#/signup" style={{ fontWeight: 600, textDecoration: "underline" }}>bepul hisob yarating</a>.</span></div>
      )}

      <div className="hub-grid">
        {ordered.map((c) => {
          const n = state.products.filter((p) => p.listings[c.id]?.status === "published").length;
          const on = c.mode !== "planned" && isConnected(c);
          const k = mode === "cloud" ? cloud?.connections.find((x) => x.channel === c.id) : undefined;
          return (
            <div key={c.id} role="button" tabIndex={0} className={`hub-tile ${active === c.id ? "sel" : ""} ${on ? "on" : ""}`} onClick={() => setActive(c.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActive(c.id); } }}>
              <ChannelDot ch={c} size={40} />
              <div className="hub-txt">
                <b>{c.name}</b>
                <small className={on ? "ok" : ""}>{on ? `${k?.account || "Ulangan"}${n ? ` · ${n} e’lon` : ""}` : c.mode === "planned" ? "Tez orada" : HUB_HINT[c.id] ?? "Ulanmagan"}</small>
              </div>
              {on ? (
                <span className="hub-ok" title="Ulangan"><Icon name="check" size={13} /></span>
              ) : c.mode === "planned" ? (
                <span className="hub-pill">Rejada</span>
              ) : (
                <button className="btn btn-primary btn-sm hub-btn" disabled={!manage} onClick={(e) => { e.stopPropagation(); setActive(c.id); if (mode === "cloud" && !REAL_API.includes(c.id)) dispatch({ type: "channel/update", id: c.id, patch: { connected: true } }); else setConnecting(c); }}>Ulash</button>
              )}
            </div>
          );
        })}
      </div>

      <div className="hub-all">
        <span className="hub-all-ic"><Icon name="send" size={18} /></span>
        <div className="grow">
          <b>Bitta mahsulot — barcha kanallarga</b>
          <small>{connectedCount ? `Mahsulotni tanlang → “Kanallarga joylash” → “Barcha ulangan kanallar” (${connectedCount} ta). Narx, matn va rasm har bir kanalga moslanadi.` : "Avval kamida bitta kanalni ulang — keyin mahsulotni bir bosishda hammasiga joylaysiz."}</small>
        </div>
        <a className="btn btn-primary btn-sm" href={`#${base}/products`}>Mahsulotlarga o‘tish</a>
      </div>

      <div className="card">
        <div className="card-h" style={{ flexWrap: "wrap" }}>
          <div className="row" style={{ flexWrap: "nowrap" }}><ChannelDot ch={ch} /><div><h3>{ch.name}</h3><small>{ch.note}</small>{conn && <small style={{ display: "block", color: "var(--green-d, #059669)" }}>Ulangan: {conn.account}{conn.target ? ` → ${conn.target}` : ""}</small>}</div></div>
          <div className="actions">
            {ch.mode !== "planned" && (connected ? (
              <>
                <button className="btn btn-ghost btn-sm" disabled={!manage || busy} onClick={sync}><Icon name="refresh" size={14} /> {isMp ? "Narx va qoldiqni sinxronlash" : "Sinxronlash"}</button>
                {isMp && <button className="btn btn-ghost btn-sm" disabled={!manage || busy} onClick={importOrders}><Icon name="cart" size={14} /> Buyurtmalarni olish</button>}
                {real && <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => setConnecting(ch)}>Kalitni yangilash</button>}
                <button className="btn btn-danger btn-sm" disabled={!manage} onClick={disconnect}>Uzish</button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" disabled={!manage} onClick={() => (mode === "cloud" && !real ? dispatch({ type: "channel/update", id: ch.id, patch: { connected: true } }) : setConnecting(ch))}><Icon name="link" size={14} /> {mode === "cloud" && !real ? "Yoqish" : "Ulash"}</button>
            ))}
            {ch.mode === "planned" && <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => { dispatch({ type: "log", text: `${ch.name}: API kirish so‘rovi qayd etildi`, kind: "info" }); toast("So‘rov faoliyat jurnaliga yozildi. Partner API uchun kanal bilan bevosita bog‘laning.", "info"); }}><Icon name="send" size={14} /> API kirishini so‘rash</button>}
            {(ch.mode !== "api" || !connected) && <button className="btn btn-ghost btn-sm" disabled={!items.length} onClick={exportPackage}><Icon name="download" size={14} /> Eksport paketi</button>}
            {ch.mode !== "planned" && connected && <button className="btn btn-primary btn-sm" disabled={!manage || busy || !pending.length} onClick={publishAll}><Icon name="send" size={14} /> {busy ? "Yuborilmoqda…" : `Barcha qoralamalarni joylash${pending.length ? ` (${pending.length})` : ""}`}</button>}
          </div>
        </div>
        {ch.id === "telegram" && conn?.bot && (
          <div className="notice light" style={{ margin: "14px 20px 0" }}>
            <Icon name="cart" />
            <span>
              <b>{conn.bot}</b>. Mijozlar botda katalogni ko‘radi, savatga qo‘shadi, telefon va manzil yuboradi — buyurtma shu yerga avtomatik tushadi.
              Kanal postlari ostida “🛒 Buyurtma berish” tugmasi chiqadi. Yangi buyurtma xabarini olish uchun botga guruhda yoki shaxsiy chatda <code>/id</code> yozing va chat ID ni “Kalitni yangilash” orqali kiriting.
            </span>
          </div>
        )}
        {ch.id === "olx" && conn && (
          <div className="notice light" style={{ margin: "14px 20px 0" }}>
            <Icon name="cart" />
            <span>OLX’da sotuvchilar uchun “buyurtma” API’si yo‘q: har bir yangi <b>xaridor xabari (chat)</b> e’lon mahsuloti bilan yangi buyurtma sifatida tushadi. Javob berish — <a href="https://www.olx.uz/myaccount/answers/" target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>OLX xabarlar</a>.</span>
          </div>
        )}
        <div className="row mk-row" style={{ padding: "14px 20px", borderBottom: "1px solid var(--line)", gap: 24 }}>
          <label className="row small" style={{ flexWrap: "nowrap" }}>Narx ustamasi:
            <input className="input" type="number" style={{ width: 90 }} value={ch.markup} disabled={!manage} onChange={(e) => dispatch({ type: "channel/update", id: ch.id, patch: { markup: Number(e.target.value) } })} aria-label="Narx ustamasi" /> %
          </label>
          <span className="small muted">Kanal narxi = asosiy narx × (1 + ustama). Asosiy narx o‘zgarsa, barcha kanallar narxi avtomatik qayta hisoblanadi.</span>
        </div>
        <div className="iv-cards only-sm">
          {items.map((p) => {
            const l = p.listings[active]!;
            return (
              <div className="iv-card" key={p.id}>
                <div className="iv-h">
                  <img className="thumb" src={productThumb(p)} alt="" />
                  <div className="grow"><b>{p.name}</b><small>{l.allocated} dona ajratilgan</small></div>
                  <div className="iv-st"><b style={{ fontSize: 16 }}>{formatSum(channelPrice(p, ch))}</b>{ch.markup ? <small>asosiy {formatSum(p.price)}</small> : null}</div>
                </div>
                <div className="iv-f">
                  <span><Badge cls={LISTING_LABEL[l.status].cls}>{LISTING_LABEL[l.status].text}</Badge>{l.status === "published" && l.updatedAt ? <small className="muted"> · {timeAgo(l.updatedAt)}</small> : null}</span>
                  <div className="row" style={{ gap: 6 }}>
                    {l.status === "ready" && <button className="btn btn-green btn-sm" disabled={!manage} onClick={() => publish([p], active)}>Tasdiqlash</button>}
                    {(l.status === "draft" || l.status === "error") && ch.mode !== "planned" && <button className="btn btn-primary btn-sm" disabled={!manage || !connected || busy} onClick={() => publish([p], active)}>{l.status === "error" ? "Qayta urinish" : ch.mode === "assisted" ? "Paket" : "Joylash"}</button>}
                    {l.status === "manual" && <button className="btn btn-ghost btn-sm" disabled={!manage} onClick={() => { dispatch({ type: "listing/set", id: p.id, channel: active, patch: { status: "published" } }); toast("Qo‘lda joylangan deb belgilandi"); }}>Joylandi</button>}
                  </div>
                </div>
                {l.detail && <small className={l.status === "error" ? "field-err" : "muted"} style={{ display: "block", marginTop: 6 }}>{l.detail}</small>}
              </div>
            );
          })}
        </div>
        <div className="table-wrap hide-sm">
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
                    <td><Badge cls={LISTING_LABEL[l.status].cls}>{LISTING_LABEL[l.status].text}</Badge>{l.detail && <small className={l.status === "error" ? "field-err" : "muted"} style={{ display: "block", maxWidth: 260, whiteSpace: "normal" }}>{l.detail}</small>}</td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: "nowrap", justifyContent: "flex-end" }}>
                        {l.status === "ready" && <button className="btn btn-green btn-sm" disabled={!manage} onClick={() => publish([p], active)}>Tasdiqlash</button>}
                        {(l.status === "draft" || l.status === "error") && ch.mode !== "planned" && <button className="btn btn-ghost btn-sm" disabled={!manage || !connected || busy} onClick={() => publish([p], active)}>{l.status === "error" ? "Qayta urinish" : ch.mode === "assisted" ? "Paket" : "Joylash"}</button>}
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

const HUB_HINT: Partial<Record<ChannelId, string>> = {
  telegram: "Kanal + buyurtma boti",
  website: "Webhook orqali",
  uzum: "Narx, qoldiq, buyurtmalar",
  wildberries: "Kartochka, narx, qoldiq",
  yandex: "Katalog va buyurtmalar",
  olx: "E’lonlar va xabarlar",
};

const FIELDS: Record<string, { key: string; label: string; hint?: string; secret?: boolean; placeholder?: string }[]> = {
  uzum: [
    { key: "token", label: "API kalit", secret: true, hint: "seller.uzum.uz → Sozlamalar → API kalitlar. Kalit Authorization sarlavhasida yuboriladi." },
    { key: "shopId", label: "Do‘kon ID (ixtiyoriy)", placeholder: "bo‘sh qoldirilsa — birinchi do‘kon", hint: "Bir nechta do‘koningiz bo‘lsa, kerakli do‘kon ID sini kiriting." },
  ],
  wildberries: [
    { key: "token", label: "API token", secret: true, hint: "seller.wildberries.ru → Profil → Integratsiya API. Kontent, Narxlar, Marketplace va Statistika kategoriyalarini belgilang." },
    { key: "warehouseId", label: "FBS ombor ID (ixtiyoriy)", placeholder: "bo‘sh qoldirilsa — birinchi ombor", hint: "Qoldiq shu omborga yuboriladi." },
  ],
  yandex: [
    { key: "token", label: "API-Key", secret: true, hint: "partner.market.yandex.ru → Sozlamalar → API va modullar → API-Key. “Katalog”, “Narxlar”, “Qoldiqlar”, “Buyurtmalar” ruxsatlari." },
    { key: "campaignId", label: "Kampaniya (do‘kon) ID (ixtiyoriy)", placeholder: "bo‘sh qoldirilsa — birinchi do‘kon" },
    { key: "currency", label: "Valyuta", placeholder: "UZS yoki RUR", hint: "Kabinetingizdagi narx valyutasi (standart: UZS)." },
  ],
  telegram: [
    { key: "botToken", label: "Bot token", secret: true, placeholder: "123456789:AA…", hint: "@BotFather → /newbot orqali oling. Botni kanalingizga administrator qilib qo‘shing." },
    { key: "chatId", label: "Kanal yoki chat", placeholder: "@kanal_nomi yoki -100…", hint: "Ochiq kanal uchun @username, yopiq kanal uchun -100 bilan boshlanuvchi ID." },
    { key: "adminChatId", label: "Admin chat ID (ixtiyoriy)", placeholder: "masalan 123456789", hint: "Yangi buyurtma xabari shu chatga keladi. ID ni bilish uchun botga /id yozing." },
  ],
  olx: [
    { key: "clientId", label: "Client ID", hint: "developer.olx.uz → “Ilova qo‘shish”. OLX ilovani tekshiradi va Client ID / Secret beradi. Qaytish manzili (redirect): {CALLBACK}" },
    { key: "clientSecret", label: "Client Secret", secret: true },
    { key: "cityId", label: "Shahar ID (OLX)", placeholder: "masalan 4", hint: "E’lonlar shu shaharda joylanadi (OLX shaharlar ro‘yxatidagi raqam)." },
    { key: "contactName", label: "Aloqa uchun ism", placeholder: "Do‘kon nomi yoki ism" },
    { key: "phone", label: "Telefon (ixtiyoriy)", placeholder: "+998 90 123 45 67" },
  ],
  website: [
    { key: "url", label: "Webhook URL (HTTPS)", placeholder: "https://do‘koningiz.uz/api/impro", hint: "Saytingiz shu manzilga JSON (product.upsert) qabul qiladi." },
    { key: "secret", label: "Imzo kaliti (secret)", secret: true, placeholder: "kamida 16 belgi", hint: "Har bir so‘rov x-impro-signature: sha256=HMAC sarlavhasi bilan imzolanadi." },
  ],
};

function ConnectDialog({ ch, onClose }: { ch: Channel; onClose: () => void }) {
  const { dispatch, mode, cloud } = useStore();
  const toast = useToast();
  const real = mode === "cloud" && REAL_API.includes(ch.id);
  const fields = FIELDS[ch.id] ?? [{ key: "token", label: "Kirish kaliti", secret: true }];
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [checking, setChecking] = useState(false);

  const connect = async () => {
    setErr("");
    for (const f of fields) if (!/ixtiyoriy|Valyuta/.test(f.label) && !(vals[f.key] ?? "").trim()) return setErr(`“${f.label}” maydonini to‘ldiring`);
    setChecking(true);
    if (!real) {
      setTimeout(() => {
        dispatch({ type: "channel/update", id: ch.id, patch: { connected: true } });
        toast(`${ch.name} ulandi (demo). Kalit hech qayerga yuborilmadi.`);
        onClose();
      }, 900);
      return;
    }
    try {
      const credentials = Object.fromEntries(fields.map((f) => [f.key, (vals[f.key] ?? "").trim()]).filter(([, v]) => v));
      if (ch.id === "olx") {
        const r = await api<{ url: string }>("/api/olx/start", { body: { credentials } });
        window.location.href = r.url; // OLX ruxsat sahifasi → /api/olx/callback → shu sahifaga qaytadi
        return;
      }
      const r = await api<{ account?: string; target?: string }>(`/api/channels/${ch.id}`, { body: { credentials } });
      await cloud?.refreshConnections();
      dispatch({ type: "log", text: `${ch.name} ulandi: ${r.account ?? ""}`, kind: "success" });
      toast(`${ch.name} ulandi va tekshirildi${r.account ? `: ${r.account}` : ""}`);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ulanib bo‘lmadi");
      setChecking(false);
    }
  };

  return (
    <Modal title={`${ch.name} ulash`} size="sm" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button><button className="btn btn-primary" onClick={connect} disabled={checking}>{checking ? "Tekshirilmoqda…" : real && ch.id === "olx" ? "OLX orqali ruxsat berish" : "Tekshirish va ulash"}</button></>}>
      <form className="col" onSubmit={(e) => { e.preventDefault(); connect(); }}>
        <p className="muted small">{ch.note}</p>
        {err && <div className="err-box" role="alert">{err}</div>}
        {fields.map((f) => (
          <label className="field" key={f.key}>
            <span>{f.label}</span>
            <input className="input" type={f.secret ? "password" : "text"} value={vals[f.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} placeholder={f.placeholder} autoComplete="off" spellCheck={false} />
            {f.hint && <small>{f.hint.replace("{CALLBACK}", `${window.location.origin}/api/olx/callback`)}</small>}
          </label>
        ))}
        {real ? (
          <div className="notice info"><Icon name="lock" /><span>Kalit avval platformada tekshiriladi, so‘ng serverda <b>AES-GCM bilan shifrlab</b> saqlanadi va brauzerga qaytarilmaydi.</span></div>
        ) : (
          <div className="notice info"><Icon name="lock" /><span><b>Demo rejim:</b> kalit hech qayerga yuborilmaydi va saqlanmaydi — haqiqiy kalit kiritmang. Haqiqiy ulanish uchun ro‘yxatdan o‘ting.</span></div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
