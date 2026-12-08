import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { ChannelDot, Logo, go } from "../components/ui";
import { HeroBackdrop } from "../landing/HeroBackdrop";
import { api, tgRegister } from "../lib/api";
import { tgApp } from "../lib/telegram";
import { SAMPLE_PHOTOS } from "../lib/seed";
import type { ChannelId } from "../lib/types";

const PERKS: [string, string, string][] = [
  ["share", "8 ta kanal — bitta katalog", "Uzum, Wildberries, Yandex, OLX, Telegram, Instagram va boshqalar"],
  ["sparkles", "AI kontent 3 tilda", "Tavsif, post va SEO matni — UZ · RU · EN"],
  ["cart", "Buyurtmalar avtomatik", "Bot, OLX va marketpleys buyurtmalari bitta panelda"],
];
const CHANS: ChannelId[] = ["uzum", "wildberries", "yandex", "olx", "telegram", "instagram"];

function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(4, s);
}
const STRENGTH = ["Juda zaif", "Zaif", "O‘rtacha", "Yaxshi", "Kuchli"];

function Field({ icon, label, hint, children, extra }: { icon: string; label: string; hint?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <label className="af">
      <span className="af-l">{label}</span>
      <span className="af-box">
        <Icon name={icon} size={18} />
        {children}
        {extra}
      </span>
      {hint}
    </label>
  );
}

export function Auth({ kind }: { kind: "login" | "signup" }) {
  const [f, setF] = useState({ name: "", company: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const signup = kind === "signup";
  const st = strength(f.password);
  const tg = tgApp();
  const [tgCompany, setTgCompany] = useState("");

  const tgStart = async () => {
    if (!tg) return;
    setErr("");
    setBusy(true);
    try {
      await tgRegister(tg.initData, tgCompany.trim());
      go("/app/dashboard");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Xato yuz berdi");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (signup && f.name.trim().length < 2) return setErr("Ismingizni kiriting");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return setErr("E-pochta manzili noto‘g‘ri");
    if (signup && f.password.length < 8) return setErr("Parol kamida 8 belgidan iborat bo‘lsin");
    setBusy(true);
    try {
      if (signup) await api("/api/auth/signup", { body: { name: f.name, company: f.company, email: f.email.trim(), password: f.password } });
      else await api("/api/auth/login", { body: { email: f.email.trim(), password: f.password } });
      go("/app/dashboard");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Xato yuz berdi");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="au">
      <HeroBackdrop anchor=".au-card" />
      <header className="au-top">
        <a href="#/" aria-label="Bosh sahifa"><Logo /></a>
        <a className="au-back" href="#/">← Bosh sahifa</a>
      </header>

      <div className="au-grid">
        <aside className="au-side">
          <p className="x-pill"><span className="x-live" /> Bepul beta · karta talab qilinmaydi</p>
          <h1>Savdoni bitta joydan <span className="grad-text">boshqaring.</span></h1>
          <div className="au-perks">
            {PERKS.map(([ic, t, d]) => (
              <div key={t} className="au-perk">
                <span className="au-ic"><Icon name={ic} size={18} /></span>
                <div><b>{t}</b><small>{d}</small></div>
              </div>
            ))}
          </div>
          <div className="au-proof">
            <img src={SAMPLE_PHOTOS[3]} alt="" />
            <div className="grow">
              <b>Yangi buyurtma · Telegram bot</b>
              <small>Tonik niacinamid × 2 · 144 000 so‘m</small>
            </div>
            <span className="au-badge">Yangi</span>
          </div>
          <div className="au-chans">{CHANS.map((c) => <ChannelDot key={c} ch={{ id: c }} size={30} />)}<span>va boshqalar</span></div>
        </aside>

        <main className="au-main">
          <form className="au-card" onSubmit={submit} noValidate>
            <div className="au-tabs" role="tablist">
              <a role="tab" aria-selected={!signup} className={!signup ? "on" : ""} href="#/login">Kirish</a>
              <a role="tab" aria-selected={signup} className={signup ? "on" : ""} href="#/signup">Ro‘yxatdan o‘tish</a>
            </div>
            <div>
              <h2>{signup ? "Hisob yarating" : "Xush kelibsiz"}</h2>
              <p className="au-sub">{signup ? "Shaxsiy ish maydoningiz bo‘sh holda ochiladi — keyin biznesingizga moslab sozlaysiz." : "Ish maydoningizga kiring."}</p>
            </div>
            {err && <div className="au-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
            {tg && (
              <div className="au-tgbox">
                <b><Icon name="send" size={16} /> Telegram orqali — bir bosishda</b>
                <small>Parol va e-pochta shart emas: hisobingiz Telegram profilingizga bog‘lanadi.</small>
                <Field icon="building" label="Do‘kon / kompaniya nomi"><input autoComplete="organization" placeholder="Masalan: Ziyo Textile" value={tgCompany} onChange={(e) => setTgCompany(e.target.value)} /></Field>
                <button type="button" className="au-btn" disabled={busy} onClick={tgStart}>
                  {busy ? <span className="au-spin" /> : <>Davom etish <Icon name="arrow" size={16} /></>}
                </button>
                <div className="au-or">yoki e-pochta bilan</div>
              </div>
            )}
            {signup && (
              <div className="au-row">
                <Field icon="user" label="Ismingiz"><input autoComplete="name" placeholder="Ism Familiya" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
                <Field icon="building" label="Kompaniya"><input autoComplete="organization" placeholder="Do‘kon nomi" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></Field>
              </div>
            )}
            <Field icon="mail" label="E-pochta"><input type="email" inputMode="email" autoComplete="email" placeholder="siz@kompaniya.uz" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field
              icon="lock"
              label="Parol"
              extra={<button type="button" className="au-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "Parolni yashirish" : "Parolni ko‘rsatish"}><Icon name={show ? "eyeoff" : "eye"} size={18} /></button>}
              hint={signup && (
                <span className="au-meter" data-s={f.password ? st : -1}>
                  <i /><i /><i /><i />
                  <em>{f.password ? STRENGTH[st] : "Kamida 8 belgi"}</em>
                </span>
              )}
            >
              <input type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} placeholder="••••••••" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </Field>
            <button className="au-btn" disabled={busy} type="submit">
              {busy ? <span className="au-spin" /> : <>{signup ? "Hisob yaratish" : "Kirish"} <Icon name="arrow" size={16} /></>}
            </button>
            <div className="au-or">yoki</div>
            <a className="au-demo" href="#/demo/dashboard"><Icon name="play" size={14} /> Ro‘yxatdan o‘tmasdan demoni ko‘rish</a>
            <p className="au-fine"><Icon name="shield" size={14} /> Parol shifrlangan holda saqlanadi · kanal kalitlari AES-GCM bilan himoyalangan{signup ? " · Jamoaga taklif qilingan bo‘lsangiz, o‘sha e-pochtadan foydalaning" : ""}</p>
          </form>
        </main>
      </div>
    </div>
  );
}
