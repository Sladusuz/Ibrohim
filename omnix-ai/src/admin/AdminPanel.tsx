import { tgApp } from "../lib/telegram";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AreaChart } from "../components/Charts";
import { Icon } from "../components/Icon";
import { Badge, ChannelDot, Logo, Modal, ORDER_LABEL } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { download } from "../lib/download";
import type { ChannelId, OrderStatus } from "../lib/types";
import { formatDate, formatNum, formatShort, formatSum, timeAgo } from "../lib/utils";

const CH_NAME: Record<string, string> = { telegram: "Telegram", website: "Veb-sayt", instagram: "Instagram", facebook: "Facebook", uzum: "Uzum", wildberries: "Wildberries", yandex: "Yandex", olx: "OLX" };

interface UserRow { id: string; email: string; name: string; createdAt: string; lastLogin: string | null; workspaceId: string | null; workspace: string; role: string }
interface WsRow {
  id: string; name: string; updatedAt: string; team: number; businessType: string; city: string; phone: string; onboarded: boolean; focus: string[];
  products: number; listed: number; orders: number; revenue: number; lastOrder: string | null; connections: string[]; inbox: number; publish: { ok: number; n: number };
}
interface Overview {
  totals: Record<"users" | "workspaces" | "today" | "week" | "month" | "active7" | "onboarded" | "withProducts" | "withChannel" | "products" | "orders" | "revenue" | "orders30" | "revenue30" | "waitlist", number>;
  signups: { day: string; n: number }[];
  channels: Record<string, number>;
  byChannel: Record<string, { orders: number; revenue: number }>;
  users: UserRow[];
  workspaces: WsRow[];
  waitlist: { id: string; name: string; company: string; phone: string; segment: string; created_at: string }[];
}
interface WsDetail {
  id: string; name: string; updatedAt: string; settings: Record<string, unknown>;
  team: { email: string; name: string; role: string; created_at: string }[];
  connections: { channel: string; account: string; updatedAt: string }[];
  products: { id: string; name: string; sku: string; brand: string; category: string; price: number; stock: number; channels: string[] }[];
  orders: { id: string; number: number; date: string; channel: string; customer: string; phone: string; status: OrderStatus; total: number; items: number }[];
  publishLog: { channel: string; product_id: string; ok: number; detail: string; created_at: string }[];
}

const csv = (rows: (string | number | null | undefined)[][]) => "﻿" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
const ROLE: Record<string, string> = { owner: "Egasi", admin: "Admin", manager: "Menejer", content: "Kontent", viewer: "Kuzatuvchi" };

export function AdminPanel() {
  const [data, setData] = useState<Overview | null>(null);
  const [need, setNeed] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"overview" | "users" | "shops" | "leads">("overview");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setData(await api<Overview>("/api/admin/overview"));
      setNeed(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setNeed(true);
      else setErr(e instanceof Error ? e.message : "Xato");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    document.title = "Admin panel · Impro AI";
    load();
  }, [load]);

  if (need) return <AdminLogin onOk={load} />;
  if (!data)
    return (
      <div className="center-screen ad-load">
        {err ? <div style={{ textAlign: "center" }}><p>{err}</p><button className="btn btn-primary" style={{ marginTop: 12 }} onClick={load}>Qayta urinish</button></div> : <><div className="spinner" />Yuklanmoqda…</>}
      </div>
    );

  const t = data.totals;
  const s = q.trim().toLowerCase();
  const users = data.users.filter((u) => !s || [u.email, u.name, u.workspace].some((x) => x.toLowerCase().includes(s)));
  const shops = data.workspaces.filter((w) => !s || [w.name, w.city, w.phone, w.businessType].some((x) => x.toLowerCase().includes(s))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const leads = data.waitlist.filter((l) => !s || [l.name, l.company, l.phone].some((x) => x.toLowerCase().includes(s)));
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const TABS = [
    { k: "overview", l: "Umumiy", ic: "chart", n: undefined },
    { k: "users", l: "Foydalanuvchilar", ic: "users", n: t.users },
    { k: "shops", l: "Do‘konlar", ic: "store", n: t.workspaces },
    { k: "leads", l: "Arizalar", ic: "mail", n: t.waitlist },
  ] as const;
  const pick = (k: typeof tab) => { setTab(k); setQ(""); window.scrollTo({ top: 0 }); };
  const exportCsv = () => {
    if (tab === "users") download("impro-foydalanuvchilar.csv", csv([["Ism", "E-pochta", "Do‘kon", "Rol", "Ro‘yxatdan o‘tgan", "So‘nggi kirish"], ...users.map((u) => [u.name, u.email, u.workspace, ROLE[u.role] ?? u.role, u.createdAt, u.lastLogin])]));
    if (tab === "shops") download("impro-dokonlar.csv", csv([["Do‘kon", "Faoliyat", "Shahar", "Telefon", "Jamoa", "Mahsulot", "Buyurtma", "Savdo (so‘m)", "Kanallar", "Oxirgi o‘zgarish"], ...shops.map((w) => [w.name, w.businessType, w.city, w.phone, w.team, w.products, w.orders, w.revenue, w.connections.map((c) => CH_NAME[c] ?? c).join(" "), w.updatedAt])]));
    if (tab === "leads") download("impro-arizalar.csv", csv([["Ism", "Kompaniya", "Telefon", "Yo‘nalish", "Sana"], ...leads.map((l) => [l.name, l.company, l.phone, l.segment, l.created_at])]));
  };
  const logout = async () => { await api("/api/admin/logout", { body: {} }).catch(() => {}); setNeed(true); setData(null); };
  const tgEmail = (e: string) => (e.endsWith("@telegram.impro") ? "Telegram orqali" : e);

  return (
    <div className="ad">
      <header className="ad-top">
        <a href="#/" className="ad-brand" aria-label="Bosh sahifa"><Logo /></a>
        <span className="ad-tag"><Icon name="shield" size={13} /> Admin</span>
        <div className="spacer" />
        <button className="ad-ib" onClick={load} disabled={loading} aria-label="Yangilash" title="Yangilash"><Icon name="refresh" size={18} className={loading ? "spin" : ""} /><span>Yangilash</span></button>
        <button className="ad-ib" onClick={logout} aria-label="Chiqish" title="Chiqish"><Icon name="logout" size={18} /><span>Chiqish</span></button>
      </header>

      <main className="ad-main">
        <div className="ad-head">
          <h1>{tab === "overview" ? "Admin panel" : TABS.find((x) => x.k === tab)!.l}</h1>
          <p>Yangilangan: {formatDate(new Date().toISOString(), true)}</p>
        </div>

        <nav className="ad-tabs" role="tablist">
          {TABS.map((x) => (
            <button key={x.k} role="tab" aria-selected={tab === x.k} className={tab === x.k ? "on" : ""} onClick={() => pick(x.k)}>
              <Icon name={x.ic} size={16} /> {x.l}{x.n !== undefined && <em>{formatNum(x.n)}</em>}
            </button>
          ))}
        </nav>

        {tab === "overview" && (
          <>
            <div className="ad-kpis">
              <Kpi l="Foydalanuvchilar" v={formatNum(t.users)} d={`Bugun +${t.today} · 7 kun +${t.week}`} ic="users" onClick={() => pick("users")} />
              <Kpi l="Do‘konlar" v={formatNum(t.workspaces)} d={`${t.withChannel} tasida kanal ulangan`} ic="store" onClick={() => pick("shops")} />
              <Kpi l="Buyurtmalar" v={formatNum(t.orders)} d={`30 kunda ${formatNum(t.orders30)} ta`} ic="cart" />
              <Kpi l="Savdo hajmi" v={formatShort(t.revenue)} d="so‘m, barcha do‘konlar" ic="chart" />
            </div>
            <div className="ad-chips">
              <span><b>{formatNum(t.active7)}</b> faol (7 kun) · {pct(t.active7, t.users)}%</span>
              <span><b>{formatNum(t.products)}</b> mahsulot</span>
              <span><b>{formatNum(t.withProducts)}</b> do‘konda mahsulot bor</span>
              <span className="click" onClick={() => pick("leads")}><b>{formatNum(t.waitlist)}</b> ariza</span>
            </div>
            <div className="split">
              <div className="card">
                <div className="card-h"><h3>Ro‘yxatdan o‘tish</h3><small>so‘nggi 30 kun</small></div>
                <div className="card-pad"><AreaChart labels={data.signups.map((d) => d.day.slice(5).split("-").reverse().join("."))} series={[{ name: "Yangi hisob", color: "#10B981", values: data.signups.map((d) => d.n) }]} format={(n) => String(Math.round(n))} /></div>
              </div>
              <div className="card">
                <div className="card-h"><h3>Kanallar</h3><small>ulagan do‘konlar · buyurtmalar</small></div>
                <div className="list">
                  {Object.keys(CH_NAME).map((c) => (
                    <div className="li" key={c}>
                      <ChannelDot ch={{ id: c as ChannelId }} size={28} />
                      <div className="grow"><b className="small">{CH_NAME[c]}</b><small>{data.channels[c] ?? 0} ta do‘kon</small></div>
                      <div style={{ textAlign: "right" }}><b className="small">{formatNum(data.byChannel[c]?.orders ?? 0)} ta</b><small className="muted" style={{ display: "block" }}>{formatShort(data.byChannel[c]?.revenue ?? 0)} so‘m</small></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="card">
              <div className="card-h"><h3>So‘nggi ro‘yxatdan o‘tganlar</h3>{data.users.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => pick("users")}>Barchasi</button>}</div>
              <div className="list">
                {data.users.length === 0 && <Empty ic="users" t="Hali hech kim ro‘yxatdan o‘tmagan" d="Bot yoki sayt orqali ro‘yxatdan o‘tganlar shu yerda chiqadi." />}
                {data.users.slice(0, 6).map((u) => (
                  <button className="li ad-li" key={u.id} onClick={() => u.workspaceId && setOpen(u.workspaceId)}>
                    <span className="avatar">{u.name.slice(0, 1)}</span>
                    <div className="grow"><b className="small">{u.name}</b><small>{u.workspace || "—"} · {tgEmail(u.email)}</small></div>
                    <small className="muted">{timeAgo(u.createdAt)}</small>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab !== "overview" && (
          <>
            <div className="ad-bar">
              <div className="ad-search">
                <Icon name="search" size={17} />
                <input placeholder={tab === "users" ? "Ism, e-pochta, do‘kon" : tab === "shops" ? "Do‘kon, shahar, telefon" : "Ism, kompaniya, telefon"} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" />
              </div>
              <button className="ad-ib light" onClick={exportCsv} aria-label="CSV yuklab olish" title="CSV yuklab olish"><Icon name="download" size={18} /><span>CSV</span></button>
            </div>

            {tab === "users" && (users.length ? (
              <>
                <div className="ad-cards">
                  {users.map((u) => (
                    <button key={u.id} className="ad-card" onClick={() => u.workspaceId && setOpen(u.workspaceId)}>
                      <span className="avatar">{u.name.slice(0, 1)}</span>
                      <div className="grow">
                        <b>{u.name}</b>
                        <small>{u.workspace || "—"}</small>
                        <small className="muted">{tgEmail(u.email)}</small>
                      </div>
                      <div className="ad-card-r"><Badge cls={u.role === "owner" ? "b-blue" : "b-gray"}>{ROLE[u.role] ?? "—"}</Badge><small>{timeAgo(u.createdAt)}</small></div>
                    </button>
                  ))}
                </div>
                <div className="card table-wrap ad-desk">
                  <table className="table ad-t">
                    <thead><tr><th>Foydalanuvchi</th><th>Do‘kon</th><th>Rol</th><th>Ro‘yxatdan o‘tgan</th><th>So‘nggi kirish</th></tr></thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id} className={u.workspaceId ? "click" : ""} onClick={() => u.workspaceId && setOpen(u.workspaceId)}>
                          <td><div className="pcell"><span className="avatar">{u.name.slice(0, 1)}</span><div><b>{u.name}</b><small>{tgEmail(u.email)}</small></div></div></td>
                          <td>{u.workspace || "—"}</td>
                          <td><Badge cls={u.role === "owner" ? "b-blue" : "b-gray"}>{ROLE[u.role] ?? "—"}</Badge></td>
                          <td>{formatDate(u.createdAt, true)}</td>
                          <td className="muted">{u.lastLogin ? timeAgo(u.lastLogin) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <Empty ic="users" t={s ? "Hech narsa topilmadi" : "Hali foydalanuvchi yo‘q"} d={s ? "Boshqa so‘z bilan qidirib ko‘ring." : "Bot yoki sayt orqali ro‘yxatdan o‘tganlar shu yerda chiqadi."} />)}

            {tab === "shops" && (shops.length ? (
              <>
                <div className="ad-cards">
                  {shops.map((w) => (
                    <button key={w.id} className="ad-card col-card" onClick={() => setOpen(w.id)}>
                      <div className="ad-card-h">
                        <span className="ad-shop-ic"><Icon name="store" size={18} /></span>
                        <div className="grow"><b>{w.name}</b><small>{[w.businessType, w.city].filter(Boolean).join(" · ") || (w.onboarded ? "—" : "Sozlanmagan")}</small></div>
                        <small className="muted">{timeAgo(w.updatedAt)}</small>
                      </div>
                      <div className="ad-stats">
                        <div><b>{formatNum(w.products)}</b><small>mahsulot</small></div>
                        <div><b>{formatNum(w.orders)}</b><small>buyurtma</small></div>
                        <div><b>{formatShort(w.revenue)}</b><small>savdo</small></div>
                      </div>
                      <div className="ad-card-f">
                        {w.connections.length ? <span className="row" style={{ gap: 4 }}>{w.connections.map((c) => <ChannelDot key={c} ch={{ id: c as ChannelId }} size={22} />)}</span> : <small className="muted">Kanal ulanmagan</small>}
                        {w.phone && <small className="muted">{w.phone}</small>}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="card table-wrap ad-desk">
                  <table className="table ad-t">
                    <thead><tr><th>Do‘kon</th><th>Aloqa</th><th className="num">Mahsulot</th><th className="num">Buyurtma</th><th className="num">Savdo</th><th>Kanallar</th><th>Faollik</th></tr></thead>
                    <tbody>
                      {shops.map((w) => (
                        <tr key={w.id} className="click" onClick={() => setOpen(w.id)}>
                          <td><b>{w.name}</b><small className="muted" style={{ display: "block" }}>{w.businessType || (w.onboarded ? "—" : "Sozlanmagan")} · {w.team} kishi</small></td>
                          <td>{w.city || "—"}<small className="muted" style={{ display: "block" }}>{w.phone || "—"}</small></td>
                          <td className="num">{formatNum(w.products)}<small className="muted" style={{ display: "block" }}>{w.listed} joylangan</small></td>
                          <td className="num">{formatNum(w.orders)}</td>
                          <td className="num"><b>{formatShort(w.revenue)}</b></td>
                          <td><div className="row" style={{ gap: 4 }}>{w.connections.length ? w.connections.map((c) => <span key={c} title={CH_NAME[c]}><ChannelDot ch={{ id: c as ChannelId }} size={22} /></span>) : <span className="muted small">ulanmagan</span>}</div></td>
                          <td className="muted">{timeAgo(w.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <Empty ic="store" t={s ? "Hech narsa topilmadi" : "Hali do‘kon yo‘q"} d={s ? "Boshqa so‘z bilan qidirib ko‘ring." : "Har bir ro‘yxatdan o‘tgan foydalanuvchi uchun do‘kon ochiladi."} />)}

            {tab === "leads" && (leads.length ? (
              <>
                <div className="ad-cards">
                  {leads.map((l) => (
                    <div key={l.id} className="ad-card">
                      <span className="avatar">{l.name.slice(0, 1)}</span>
                      <div className="grow"><b>{l.name}</b><small>{[l.company, l.segment].filter(Boolean).join(" · ") || "—"}</small><small className="muted">{formatDate(l.created_at, true)}</small></div>
                      <a className="ad-call" href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} aria-label={`Qo‘ng‘iroq: ${l.phone}`}><Icon name="phone" size={18} /></a>
                    </div>
                  ))}
                </div>
                <div className="card table-wrap ad-desk">
                  <table className="table ad-t">
                    <thead><tr><th>Ism</th><th>Kompaniya</th><th>Telefon</th><th>Yo‘nalish</th><th>Sana</th></tr></thead>
                    <tbody>
                      {leads.map((l) => (
                        <tr key={l.id}>
                          <td><b>{l.name}</b></td>
                          <td>{l.company || "—"}</td>
                          <td><a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} style={{ color: "var(--blue-d)", fontWeight: 600 }}>{l.phone}</a></td>
                          <td>{l.segment || "—"}</td>
                          <td className="muted">{formatDate(l.created_at, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <Empty ic="mail" t={s ? "Hech narsa topilmadi" : "Hali ariza yo‘q"} d={s ? "Boshqa so‘z bilan qidirib ko‘ring." : "Saytdagi “Yordam so‘rash” formasi orqali kelgan arizalar shu yerda chiqadi."} />)}
          </>
        )}
        <p className="ad-fine"><Icon name="lock" size={13} /> Kanal kalitlari va parollar bu yerda ko‘rsatilmaydi — ular shifrlangan.</p>
      </main>

      <nav className="ad-bnav" aria-label="Admin bo‘limlari">
        {TABS.map((x) => (
          <button key={x.k} className={tab === x.k ? "on" : ""} onClick={() => pick(x.k)} aria-current={tab === x.k ? "page" : undefined}>
            <span className="ad-bn-ic"><Icon name={x.ic} size={21} />{x.n ? <i>{x.n > 99 ? "99+" : x.n}</i> : null}</span>
            <span>{x.k === "users" ? "Odamlar" : x.l}</span>
          </button>
        ))}
      </nav>
      {open && <ShopModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Empty({ ic, t, d }: { ic: string; t: string; d: string }) {
  return (
    <div className="ad-empty">
      <span><Icon name={ic} size={22} /></span>
      <b>{t}</b>
      <small>{d}</small>
    </div>
  );
}

function Kpi({ l, v, d, ic, onClick }: { l: string; v: string; d: string; ic: string; onClick?: () => void }) {
  return (
    <div className={`card kpi ad-kpi${onClick ? " click" : ""}`} onClick={onClick} role={onClick ? "button" : undefined}>
      <span className="ad-kpi-ic"><Icon name={ic} size={18} /></span>
      <div className="l">{l}</div>
      <div className="v">{v}</div>
      <div className="d">{d}</div>
    </div>
  );
}

function ShopModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<WsDetail | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"orders" | "products" | "team" | "log">("orders");
  useEffect(() => {
    api<WsDetail>(`/api/admin/workspace/${id}`).then(setD).catch((e) => setErr(e instanceof Error ? e.message : "Xato"));
  }, [id]);
  const st = useMemo(() => (d?.settings ?? {}) as { businessType?: string; city?: string; phone?: string; company?: string }, [d]);
  return (
    <Modal title={d?.name ?? "Do‘kon"} onClose={onClose}>
      {err && <div className="err-box">{err}</div>}
      {!d && !err && <div className="center-screen" style={{ minHeight: 200 }}><div className="spinner" /></div>}
      {d && (
        <div className="col" style={{ gap: 14 }}>
          <div className="ad-facts">
            <div><small>Faoliyat</small><b>{st.businessType || "—"}</b></div>
            <div><small>Shahar</small><b>{st.city || "—"}</b></div>
            <div><small>Telefon</small><b>{st.phone || "—"}</b></div>
            <div><small>Oxirgi o‘zgarish</small><b>{timeAgo(d.updatedAt)}</b></div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {d.connections.length ? d.connections.map((c) => (
              <span key={c.channel} className="ad-conn"><ChannelDot ch={{ id: c.channel as ChannelId }} size={20} />{CH_NAME[c.channel] ?? c.channel}{c.account ? ` · ${c.account}` : ""}</span>
            )) : <span className="muted small">Hech qanday kanal ulanmagan</span>}
          </div>
          <div className="ad-tabs small-tabs">
            {([["orders", `Buyurtmalar · ${d.orders.length}`], ["products", `Mahsulotlar · ${d.products.length}`], ["team", `Jamoa · ${d.team.length}`], ["log", "Joylash jurnali"]] as const).map(([k, l]) => (
              <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          <div className="table-wrap ad-scroll">
            {tab === "orders" && (
              <table className="table tight">
                <thead><tr><th>#</th><th>Sana</th><th>Kanal</th><th>Mijoz</th><th className="num">Summa</th><th>Holat</th></tr></thead>
                <tbody>{d.orders.map((o) => (
                  <tr key={o.id}><td>{o.number}</td><td className="muted">{formatDate(o.date, true)}</td><td>{CH_NAME[o.channel] ?? o.channel}</td><td>{o.customer}<small className="muted" style={{ display: "block" }}>{o.phone}</small></td><td className="num"><b>{formatSum(o.total)}</b></td><td><Badge cls={ORDER_LABEL[o.status]?.cls ?? "b-gray"}>{ORDER_LABEL[o.status]?.text ?? o.status}</Badge></td></tr>
                ))}</tbody>
              </table>
            )}
            {tab === "products" && (
              <table className="table tight">
                <thead><tr><th>Mahsulot</th><th>Kategoriya</th><th className="num">Narx</th><th className="num">Qoldiq</th><th>Joylangan</th></tr></thead>
                <tbody>{d.products.map((p) => (
                  <tr key={p.id}><td><b>{p.name}</b><small className="muted" style={{ display: "block" }}>{p.sku} · {p.brand}</small></td><td className="muted">{p.category}</td><td className="num">{formatSum(p.price)}</td><td className="num">{p.stock}</td><td>{p.channels.map((c) => CH_NAME[c] ?? c).join(", ") || "—"}</td></tr>
                ))}</tbody>
              </table>
            )}
            {tab === "team" && (
              <table className="table tight">
                <thead><tr><th>Ism</th><th>E-pochta</th><th>Rol</th><th>Qo‘shilgan</th></tr></thead>
                <tbody>{d.team.map((m) => <tr key={m.email}><td><b>{m.name}</b></td><td>{m.email}</td><td>{ROLE[m.role] ?? m.role}</td><td className="muted">{formatDate(m.created_at)}</td></tr>)}</tbody>
              </table>
            )}
            {tab === "log" && (
              <table className="table tight">
                <thead><tr><th>Vaqt</th><th>Kanal</th><th>Natija</th><th>Tafsilot</th></tr></thead>
                <tbody>{d.publishLog.map((l, i) => <tr key={i}><td className="muted">{formatDate(l.created_at, true)}</td><td>{CH_NAME[l.channel] ?? l.channel}</td><td><Badge cls={l.ok ? "b-green" : "b-red"}>{l.ok ? "OK" : "Xato"}</Badge></td><td className="small">{l.detail}</td></tr>)}</tbody>
              </table>
            )}
            {((tab === "orders" && !d.orders.length) || (tab === "products" && !d.products.length) || (tab === "log" && !d.publishLog.length)) && <div className="empty"><p>Ma’lumot yo‘q</p></div>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function AdminLogin({ onOk }: { onOk: () => void }) {
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const tg = tgApp();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      // In Telegram both the admin's Telegram account and the password are checked.
      if (tg) await api("/api/admin/tg-login", { body: { initData: tg.initData, key: key.trim() } });
      else await api("/api/admin/login", { body: { key: key.trim() } });
      onOk();
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Xato");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ad-login">
      <form className="ad-lcard" onSubmit={submit}>
        <span className="ad-lock"><Icon name="shield" size={26} /></span>
        <h1>Admin panel</h1>
        <p>Faqat platforma egasi uchun. Davom etish uchun admin parolini kiriting.</p>
        {tg && <div className="ad-lok"><Icon name="check" size={15} /> Telegram hisobi tekshiriladi + parol</div>}
        <label className="ad-lfield">
          <Icon name="lock" size={18} />
          <input type={show ? "text" : "password"} autoComplete="current-password" placeholder="Admin paroli" value={key} onChange={(e) => setKey(e.target.value)} autoFocus required aria-label="Admin paroli" />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Yashirish" : "Ko‘rsatish"}><Icon name={show ? "eyeoff" : "eye"} size={18} /></button>
        </label>
        {err && <div className="ad-lerr" role="alert"><Icon name="alert" size={15} /> {err}</div>}
        <button className="btn btn-primary btn-lg ad-lbtn" disabled={busy || key.trim().length < 8}>{busy ? "Tekshirilmoqda…" : "Kirish"}</button>
        <small className="ad-lfine">{tg ? "Sessiya 30 daqiqadan so‘ng tugaydi — parol qayta so‘raladi." : "Sessiya 12 soatdan so‘ng tugaydi."}</small>
      </form>
    </div>
  );
}
