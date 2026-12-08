import { useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, Modal, useToast } from "../../components/ui";
import { PERM_LABEL, ROLE_LABEL, ROLE_PERMS, useStore, type Permission } from "../../lib/store";
import type { Lang, Role } from "../../lib/types";
import { download, uid } from "../../lib/utils";

export function Settings() {
  const { state, dispatch, can, me } = useStore();
  const toast = useToast();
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
            <label className="field"><span>Valyuta</span><input className="input" value="UZS — so‘m" disabled /></label>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><h3>ERP ulanishi</h3><Badge cls="b-gray">Enterprise · rejada</Badge></div>
          <div className="card-pad col">
            <p className="muted small">ERP yoki buxgalteriya tizimi (masalan, 1C) bilan qoldiq va narxlarni almashish uchun webhook manzili. Demo rejimida so‘rov yuborilmaydi.</p>
            <label className="field"><span>Webhook URL</span><input className="input" placeholder="https://erp.example.uz/omnix/webhook" value={state.settings.erpWebhook} disabled={!manage} onChange={(e) => dispatch({ type: "settings/update", patch: { erpWebhook: e.target.value } })} /></label>
            <button className="btn btn-ghost" style={{ alignSelf: "flex-start" }} disabled={!manage || !/^https:\/\//.test(state.settings.erpWebhook)} onClick={() => toast("Test hodisasi tayyorlandi (demo — tarmoqqa yuborilmadi)", "info")}><Icon name="send" size={16} /> Test hodisasi</button>
            <hr className="hr" />
            <div className="notice info"><Icon name="lock" /><span>Kanal va ERP kalitlari serverda shifrlangan holda saqlanadi; foydalanuvchilar ularni qayta ko‘ra olmaydi.</span></div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-h"><h3>Jamoa va rollar (RBAC)</h3><small>Faol foydalanuvchi: <b>{me.name}</b> — rolni sinab ko‘rish uchun “Kirish” tugmasini bosing</small></div>
        <div className="table-wrap">
          <table className="table">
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
        <div className="row" style={{ padding: 20, borderTop: "1px solid var(--line)" }}>
          <input className="input" style={{ maxWidth: 220 }} placeholder="Ism" value={name} onChange={(e) => setName(e.target.value)} disabled={!team} aria-label="Ism" />
          <input className="input" style={{ maxWidth: 260 }} placeholder="email@kompaniya.uz" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!team} aria-label="E-pochta" />
          <select className="select" style={{ maxWidth: 220 }} value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={!team} aria-label="Rol">
            {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <button className="btn btn-primary" onClick={addMember} disabled={!team}><Icon name="plus" size={16} /> Taklif qilish</button>
          {!team && <small className="muted">Faqat “Egasi” jamoani boshqara oladi</small>}
        </div>
      </div>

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

      <div className="card card-pad row" style={{ justifyContent: "space-between" }}>
        <div><b>Demo ma’lumotlar</b><p className="muted small">Barcha o‘zgarishlar faqat shu brauzerda (localStorage) saqlanadi.</p></div>
        <div className="row">
          <button className="btn btn-ghost" onClick={() => download("omnix-demo-zaxira.json", JSON.stringify(state, null, 2), "application/json")}><Icon name="download" size={16} /> JSON zaxira</button>
          <button className="btn btn-danger" onClick={() => setReset(true)}><Icon name="refresh" size={16} /> Demoni qayta tiklash</button>
        </div>
      </div>

      {reset && (
        <Modal title="Demoni qayta tiklash" size="sm" onClose={() => setReset(false)} footer={<><button className="btn btn-ghost" onClick={() => setReset(false)}>Bekor qilish</button><button className="btn btn-danger" onClick={() => { dispatch({ type: "reset" }); setReset(false); toast("Demo boshlang‘ich holatga qaytarildi", "info"); }}>Qayta tiklash</button></>}>
          <p>Siz qo‘shgan mahsulotlar, buyurtmalar va sozlamalar o‘chiriladi va namuna ma’lumotlar qayta yuklanadi.</p>
        </Modal>
      )}
    </>
  );
}
