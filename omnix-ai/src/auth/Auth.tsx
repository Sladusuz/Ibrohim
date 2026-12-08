import { useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { Logo, go } from "../components/ui";
import { api } from "../lib/api";

export function Auth({ kind }: { kind: "login" | "signup" }) {
  const [f, setF] = useState({ name: "", company: "", email: "", password: "", demo: true });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const signup = kind === "signup";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (signup && f.password.length < 8) return setErr("Parol kamida 8 belgidan iborat bo‘lsin");
    setBusy(true);
    try {
      if (signup) await api("/api/auth/signup", { body: { name: f.name, company: f.company, email: f.email, password: f.password, demo: f.demo } });
      else await api("/api/auth/login", { body: { email: f.email, password: f.password } });
      go("/app/dashboard");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Xato yuz berdi");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-side">
        <a href="#/"><Logo /></a>
        <div>
          <p className="eyebrow">One Upload. Every Marketplace.</p>
          <h2 style={{ marginTop: 14 }}>Bir marta yuklang — barcha savdo kanallarini boshqaring.</h2>
          <div className="col" style={{ marginTop: 28, color: "#dbe5f5" }}>
            {["Markaziy mahsulot katalogi va Excel/CSV import", "AI kontent: UZ · RU · EN", "Telegram, veb-sayt, Facebook va Instagram’ga joylash", "Ombor, buyurtmalar va tahlil — bitta joyda"].map((t) => (
              <div key={t} className="row" style={{ flexWrap: "nowrap" }}><span style={{ color: "#34d399" }}><Icon name="check" /></span>{t}</div>
            ))}
          </div>
        </div>
        <p style={{ color: "#7f8da8", fontSize: 13 }}>Ma’lumotlaringiz Cloudflare’da saqlanadi · kanal kalitlari shifrlanadi</p>
      </div>
      <div className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <div className="only-sm"><Logo /></div>
          <div>
            <h1>{signup ? "Hisob yaratish" : "Tizimga kirish"}</h1>
            <p className="muted small" style={{ marginTop: 4 }}>{signup ? "Bepul, 1 daqiqada. Karta talab qilinmaydi." : "OMNIX AI ish maydoningizga kiring."}</p>
          </div>
          {err && <div className="err-box" role="alert">{err}</div>}
          {signup && (
            <>
              <label className="field"><span>Ismingiz</span><input className="input" autoComplete="name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
              <label className="field"><span>Kompaniya</span><input className="input" autoComplete="organization" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
            </>
          )}
          <label className="field"><span>E-pochta</span><input className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="field"><span>Parol</span><input className="input" type="password" autoComplete={signup ? "new-password" : "current-password"} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />{signup && <small>Kamida 8 belgi</small>}</label>
          {signup && (
            <label className="checkbox"><input type="checkbox" checked={f.demo} onChange={(e) => setF({ ...f, demo: e.target.checked })} /> Namuna ma’lumotlar bilan boshlash (keyin o‘chirish mumkin)</label>
          )}
          <button className="btn btn-primary btn-lg" disabled={busy} type="submit">{busy ? "Kuting…" : signup ? "Hisob yaratish" : "Kirish"}</button>
          <p className="small muted" style={{ textAlign: "center" }}>
            {signup ? <>Hisobingiz bormi? <a href="#/login" style={{ color: "var(--blue-d)", fontWeight: 600 }}>Kirish</a></> : <>Hisobingiz yo‘qmi? <a href="#/signup" style={{ color: "var(--blue-d)", fontWeight: 600 }}>Ro‘yxatdan o‘tish</a></>}
          </p>
          <p className="small muted" style={{ textAlign: "center" }}>yoki <a href="#/demo/dashboard" style={{ color: "var(--blue-d)", fontWeight: 600 }}>ro‘yxatdan o‘tmasdan demoni ko‘ring</a></p>
          {signup && <p className="small muted" style={{ textAlign: "center" }}>Jamoaga taklif qilingan bo‘lsangiz, taklif kelgan e-pochta bilan ro‘yxatdan o‘ting.</p>}
        </form>
      </div>
    </div>
  );
}
