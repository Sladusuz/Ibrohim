import { useCallback, useEffect, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, Modal, useToast } from "../../components/ui";
import { PERM_LABEL, ROLE_LABEL, ROLE_PERMS, useStore, type Permission } from "../../lib/store";
import type { Lang, Role } from "../../lib/types";
import { formatDate, uid } from "../../lib/utils";
import { api, type TeamData } from "../../lib/api";
import { download } from "../../lib/download";
import { inTelegram, openTelegramLink } from "../../lib/telegram";

export function Settings() {
  const { state, dispatch, can, me, mode } = useStore();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("content");
  const [reset, setReset] = useState(false);
  const manage = can("settings.manage");
  const team = can("team.manage");

  const addMember = () => {
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email)) return toast("Ism va to‘g‘ri e-pochta kiriting", "warning");
    dispatch({ type: "member/add", member: { id: uid("u"), name: name.trim(), email: email.trim(), role } });
    setName(""); setEmail("");
    toast("Taklif yuborildi (demo — xat jo‘natilmaydi)");
  };

  return (
    <>
      <div className="page-head"><div><h1>Sozlamalar</h1><p>Kompaniya, jamoa, rollar va integratsiya sozlamalari</p></div></div>

      <div className="split-eq">
        <div className="card">
          <div className="card-h"><h3>Kompaniya</h3></div>
          <div className="card-pad col">
            <label className="field"><span>Kompaniya nomi</span><input className="input" value={state.settings.company} disabled={!manage} onChange={(e) => dispatch({ type: "settings/update", patch: { company: e.target.value } })} /></label>
            <label className="field"><span>Standart kontent tili</span>
              <select className="select" value={state.settings.defaultLang} disabled={!manage} onChange={(e) => dispatch({ type: "settings/update", patch: { defaultLang: e.target.value as Lang } })}>
                <option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option>
              </select>
            </label>
            <label className="field"><span>Kam qoldiq chegarasi (dona)</span><input className="input" type="number" min={0} value={state.settings.lowStock} disabled={!manage} onChange={(e) => dispatch({ type: "settings/update", patch: { lowStock: Math.max(0, Number(e.target.value)) } })} /></label>
            {mode === "cloud" && (
              <>
                <div className="ob-two">
                  <label className="field"><span>Shahar</span><input className="input" value={state.settings.city ?? ""} disabled={!manage} placeholder="Toshkent" onChange={(e) => dispatch({ type: "settings/update", patch: { city: e.target.value } })} /></label>
                  <label className="field"><span>Telefon</span><input className="input" type="tel" value={state.settings.phone ?? ""} disabled={!manage} placeholder="+998 90 123 45 67" onChange={(e) => dispatch({ type: "settings/update", patch: { phone: e.target.value } })} /></label>
                </div>
                <label className="field"><span>Faoliyat turi</span><input className="input" value={state.settings.businessType ?? "—"} disabled /></label>
              </>
            )}
            <label className="field"><span>Valyuta</span><input className="input" value="UZS — so‘m" disabled /></label>
            {mode === "cloud" && manage && <button className="btn btn-ghost" style={{ alignSelf: "flex-start" }} onClick={() => dispatch({ type: "settings/update", patch: { onboarded: false } })}><Icon name="refresh" size={16} /> Profilni qayta sozlash</button>}
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>ERP ulanishi</h3><Badge cls={mode === "cloud" ? "b-blue" : "b-gray"}>{mode === "cloud" ? "Webhook" : "Demo"}</Badge></div>
          <div className="card-pad col">
            <p className="muted small">ERP yoki buxgalteriya tizimi (masalan, 1C) bilan qoldiq va narxlarni almashish uchun webhook manzili. {mode === "cloud" ? "“Test hodisasi” shu manzilga haqiqiy POST so‘rov yuboradi." : "Demo rejimida so‘rov yuborilmaydi."}</p>
            <label className="field"><span>Webhook URL</span><input className="input" placeholder="https://erp.example.uz/impro/webhook" value={state.settings.erpWebhook} disabled={!manage} onChange={(e) => dispatch({ type: "settings/update", patch: { erpWebhook: e.target.value } })} /></label>
            <button className="btn btn-ghost" style={{ alignSelf: "flex-start" }} disabled={!manage || testing || !/^https:\/\/.+\..+/.test(state.settings.erpWebhook)} onClick={async () => {
              if (mode !== "cloud") return toast("Test hodisasi tayyorlandi (demo — tarmoqqa yuborilmadi)", "info");
              setTesting(true);
              try {
                const r = await api<{ ok: boolean; status: number }>("/api/erp/test", { body: { url: state.settings.erpWebhook } });
                toast(r.ok ? `Manzil javob berdi: HTTP ${r.status}` : `Manzil xato qaytardi: HTTP ${r.status}`, r.ok ? "success" : "warning");
              } catch (e) {
                toast(e instanceof Error ? e.message : "Xato", "warning");
              } finally {
                setTesting(false);
              }
            }}><Icon name="send" size={16} /> {testing ? "Yuborilmoqda…" : "Test hodisasi"}</button>
            <hr className="hr" />
            <div className="notice info"><Icon name="lock" /><span>Kanal va ERP kalitlari serverda shifrlangan holda saqlanadi; foydalanuvchilar ularni qayta ko‘ra olmaydi.</span></div>
          </div>
        </div>
      </div>

      {mode === "cloud" && <TelegramBotCard />}

      {mode === "cloud" ? <CloudTeam /> : (
      <div className="card">
        <div className="card-h"><h3>Jamoa va rollar (RBAC)</h3><small>Faol foydalanuvchi: <b>{me.name}</b> — rolni sinab ko‘rish uchun “Kirish” tugmasini bosing</small></div>
        <div className="table-wrap">
          <table className="table team">
            <thead><tr><th>A’zo</th><th>E-pochta</th><th>Rol</th><th /></tr></thead>
            <tbody>
              {state.members.map((m) => (
                <tr key={m.id}>
                  <td><div className="row" style={{ flexWrap: "nowrap" }}><span className="avatar">{m.name.slice(0, 1)}</span><b>{m.name}</b>{m.id === me.id && <Badge cls="b-blue" plain>Siz</Badge>}</div></td>
                  <td className="muted">{m.email}</td>
                  <td>
                    <select className="select" style={{ width: 220, height: 34 }} value={m.role} disabled={!team || m.role === "owner"} onChange={(e) => dispatch({ type: "member/role", id: m.id, role: e.target.value as Role })} aria-label="Rol">
                      {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner" || m.role === "owner").map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: "nowrap", justifyContent: "flex-end" }}>
                      {m.id !== me.id && <button className="btn btn-ghost btn-sm" onClick={() => { dispatch({ type: "member/switch", id: m.id }); toast(`Endi siz: ${m.name} (${ROLE_LABEL[m.role]})`, "info"); }}>Kirish</button>}
                      {m.role !== "owner" && <button className="btn btn-danger btn-sm" disabled={!team} onClick={() => dispatch({ type: "member/remove", id: m.id })} aria-label="O‘chirish"><Icon name="trash" size={14} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row st-invite" style={{ padding: 20, borderTop: "1px solid var(--line)" }}>
          <input className="input" style={{ maxWidth: 220 }} placeholder="Ism" value={name} onChange={(e) => setName(e.target.value)} disabled={!team} aria-label="Ism" />
          <input className="input" style={{ maxWidth: 260 }} placeholder="email@kompaniya.uz" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!team} aria-label="E-pochta" />
          <select className="select" style={{ maxWidth: 220 }} value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={!team} aria-label="Rol">
            {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <button className="btn btn-primary" onClick={addMember} disabled={!team}><Icon name="plus" size={16} /> Taklif qilish</button>
          {!team && <small className="muted">Faqat “Egasi” jamoani boshqara oladi</small>}
        </div>
      </div>
      )}

      <div className="card">
        <div className="card-h"><h3>Ruxsatlar matritsasi</h3></div>
        <div className="table-wrap">
          <table className="table perm">
            <thead><tr><th>Ruxsat</th>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <th key={r} style={{ textAlign: "center" }}>{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody>
              {(Object.keys(PERM_LABEL) as Permission[]).map((p) => (
                <tr key={p}><td>{PERM_LABEL[p]}</td>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <td key={r}>{ROLE_PERMS[r].includes(p) ? <span className="up">✓ Ha</span> : <span className="muted">— Yo‘q</span>}</td>)}</tr>
              ))}
              <tr><td>Ko‘rish (barcha bo‘limlar)</td>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <td key={r}><span className="up">✓ Ha</span></td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>

      {mode === "cloud" ? (
        <div className="card card-pad row" style={{ justifyContent: "space-between" }}>
          <div><b>Ma’lumotlar zaxirasi</b><p className="muted small">Ish maydoni Cloudflare D1 bazasida saqlanadi. Istalgan vaqtda to‘liq JSON nusxasini yuklab olishingiz mumkin.</p></div>
          <div className="row">
            <button className="btn btn-ghost" onClick={() => download("impro-zaxira.json", JSON.stringify(state, null, 2), "application/json")}><Icon name="download" size={16} /> JSON zaxira</button>
            {me.role === "owner" && <button className="btn btn-danger" onClick={() => setReset(true)}><Icon name="trash" size={16} /> Barcha mahsulot va buyurtmalarni o‘chirish</button>}
          </div>
        </div>
      ) : (
      <div className="card card-pad row" style={{ justifyContent: "space-between" }}>
        <div><b>Demo ma’lumotlar</b><p className="muted small">Barcha o‘zgarishlar faqat shu brauzerda (localStorage) saqlanadi.</p></div>
        <div className="row">
          <button className="btn btn-ghost" onClick={() => download("impro-demo-zaxira.json", JSON.stringify(state, null, 2), "application/json")}><Icon name="download" size={16} /> JSON zaxira</button>
          <button className="btn btn-danger" onClick={() => setReset(true)}><Icon name="refresh" size={16} /> Demoni qayta tiklash</button>
        </div>
      </div>
      )}

      {reset && mode === "cloud" && (
        <Modal title="Ma’lumotlarni tozalash" size="sm" onClose={() => setReset(false)} footer={<><button className="btn btn-ghost" onClick={() => setReset(false)}>Bekor qilish</button><button className="btn btn-danger" onClick={() => { dispatch({ type: "replace", state: { ...state, products: [], orders: [], activity: [{ id: uid("a"), at: new Date().toISOString(), text: "Barcha mahsulot va buyurtmalar o‘chirildi", kind: "warning" }] } }); setReset(false); toast("Ish maydoni tozalandi", "info"); }}>O‘chirish</button></>}>
          <p>Barcha mahsulotlar va buyurtmalar o‘chiriladi. Kanal ulanishlari, jamoa va sozlamalar saqlanib qoladi. Avval JSON zaxira olishni tavsiya qilamiz.</p>
        </Modal>
      )}
      {reset && mode === "demo" && (
        <Modal title="Demoni qayta tiklash" size="sm" onClose={() => setReset(false)} footer={<><button className="btn btn-ghost" onClick={() => setReset(false)}>Bekor qilish</button><button className="btn btn-danger" onClick={() => { dispatch({ type: "reset" }); setReset(false); toast("Demo boshlang‘ich holatga qaytarildi", "info"); }}>Qayta tiklash</button></>}>
          <p>Siz qo‘shgan mahsulotlar, buyurtmalar va sozlamalar o‘chiriladi va namuna ma’lumotlar qayta yuklanadi.</p>
        </Modal>
      )}
    </>
  );
}

function CloudTeam() {
  const { me, can, cloud } = useStore();
  const toast = useToast();
  const team = can("team.manage");
  const [data, setData] = useState<TeamData | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("content");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<TeamData>("/api/members").then(setData).catch((e) => toast(e instanceof Error ? e.message : "Jamoani yuklab bo‘lmadi", "warning"));
  }, [toast]);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Xato", "warning");
    } finally {
      setBusy(false);
    }
  };

  const invite = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast("To‘g‘ri e-pochta kiriting", "warning");
    run(async () => {
      const r = await api<{ joined: boolean }>("/api/members/invite", { body: { email: email.trim(), role } });
      setEmail("");
      if (!r.joined) toast("Taklif saqlandi: shu e-pochta bilan ro‘yxatdan o‘tganda jamoaga avtomatik qo‘shiladi", "info");
    }, "Jamoa yangilandi");
  };

  return (
    <div className="card">
      <div className="card-h"><h3>Jamoa va rollar (RBAC)</h3><small>Siz: <b>{cloud?.user.email}</b> · {ROLE_LABEL[me.role]}</small></div>
      <div className="table-wrap">
        <table className="table team">
          <thead><tr><th>A’zo</th><th>E-pochta</th><th>Rol</th><th /></tr></thead>
          <tbody>
            {data?.members.map((m) => (
              <tr key={m.id}>
                <td><div className="row" style={{ flexWrap: "nowrap" }}><span className="avatar">{m.name.slice(0, 1).toUpperCase()}</span><b>{m.name}</b>{m.id === me.id && <Badge cls="b-blue" plain>Siz</Badge>}</div></td>
                <td className="muted">{m.email}</td>
                <td>
                  <select className="select" style={{ width: 220, height: 34 }} value={m.role} disabled={!team || busy || m.role === "owner" || m.id === me.id} onChange={(e) => run(() => api(`/api/members/${m.id}`, { method: "PATCH", body: { role: e.target.value } }), "Rol o‘zgartirildi")} aria-label="Rol">
                    {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner" || m.role === "owner").map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </td>
                <td>
                  {m.role !== "owner" && m.id !== me.id && (
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <button className="btn btn-danger btn-sm" disabled={!team || busy} onClick={() => confirm(`${m.name} jamoadan chiqarilsinmi?`) && run(() => api(`/api/members/${m.id}`, { method: "DELETE", body: {} }), "A’zo chiqarildi")} aria-label="O‘chirish"><Icon name="trash" size={14} /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {data?.invites.map((i) => (
              <tr key={i.email}>
                <td><div className="row" style={{ flexWrap: "nowrap" }}><span className="avatar" style={{ background: "#e2e8f0", color: "#475569" }}>?</span><span className="muted">Taklif kutilmoqda</span></div></td>
                <td className="muted">{i.email}</td>
                <td><Badge cls="b-amber">{ROLE_LABEL[i.role]}</Badge> <small className="muted">{formatDate(i.created_at)}</small></td>
                <td><div className="row" style={{ justifyContent: "flex-end" }}><button className="btn btn-ghost btn-sm" disabled={!team || busy} onClick={() => run(() => api(`/api/members/${encodeURIComponent(i.email)}`, { method: "DELETE", body: {} }), "Taklif bekor qilindi")}>Bekor qilish</button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data && <div className="empty">Yuklanmoqda…</div>}
      </div>
      <div className="row st-invite" style={{ padding: 20, borderTop: "1px solid var(--line)" }}>
        <input className="input" style={{ maxWidth: 280 }} type="email" placeholder="email@kompaniya.uz" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!team} aria-label="E-pochta" />
        <select className="select" style={{ maxWidth: 220 }} value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={!team} aria-label="Rol">
          {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <button className="btn btn-primary" onClick={invite} disabled={!team || busy}><Icon name="plus" size={16} /> Taklif qilish</button>
        <small className="muted">{team ? "Taklif qilingan odam shu e-pochta bilan ro‘yxatdan o‘tganda jamoaga qo‘shiladi." : "Faqat “Egasi” jamoani boshqara oladi"}</small>
      </div>
    </div>
  );
}

/** Impro AI Telegram bot: link the account so the whole workspace works from the bot too. */
function TelegramBotCard() {
  const toast = useToast();
  const [st, setSt] = useState<{ bot: string; linked: boolean } | null>(null);
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api<{ bot: string; linked: boolean }>("/api/tg/status").then(setSt).catch(() => setOff(true));
  }, []);
  useEffect(load, [load]);
  if (off) return null;
  const link = async () => {
    setBusy(true);
    try {
      const r = await api<{ url: string }>("/api/tg/link-code", { body: {} });
      openTelegramLink(r.url);
      toast("Telegram’da “Start” ni bosing — hisob ulanadi", "info");
      setTimeout(load, 8000);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Xato", "warning");
    } finally {
      setBusy(false);
    }
  };
  const unlink = async () => {
    setBusy(true);
    try {
      await api("/api/tg/unlink", { body: {} });
      toast("Telegram hisobi uzildi", "info");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Xato", "warning");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <div className="card-h"><h3>Telegram bot</h3>{st && <Badge cls={st.linked ? "b-green" : "b-gray"}>{st.linked ? "Ulangan" : "Ulanmagan"}</Badge>}</div>
      <div className="card-pad col">
        <p className="muted small">
          {st?.bot ? <>@{st.bot}</> : "Bot"} — Impro AI ning Telegram’dagi to‘liq versiyasi: hisobot, buyurtmalarni qabul qilish va holatini o‘zgartirish, mahsulot qo‘shish (rasm bilan), narx va qoldiq, kam qolganlar, AI kontent, Telegram kanalga joylash. Yangi buyurtmalar haqida darhol xabar keladi. Menyu tugmasi butun platformani Mini App sifatida ochadi.
        </p>
        <div className="row">
          {st?.linked ? (
            <>
              {st.bot && <button className="btn btn-primary" onClick={() => openTelegramLink(`https://t.me/${st.bot}`)}>Botni ochish</button>}
              <button className="btn btn-ghost" disabled={busy} onClick={unlink}>Uzish</button>
            </>
          ) : (
            <button className="btn btn-primary" disabled={busy || !st} onClick={link}>{inTelegram() ? "Botga ulash" : "Telegram botga ulash"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
