import { useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { Badge, Modal, useToast } from "../../components/ui";
import { FIELD_LABEL, TEMPLATE_CSV, buildProducts, guessField, readSheet, type Field } from "../../lib/importer";
import { useStore } from "../../lib/store";
import {formatNum } from "../../lib/utils";
import { download } from "../../lib/download";

export function ImportWizard({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Field[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [mode, setMode] = useState<"upsert" | "add">("upsert");
  const [busy, setBusy] = useState(false);

  const header = hasHeader ? rows[0] ?? [] : (rows[0] ?? []).map((_, i) => `Ustun ${i + 1}`);
  const data = hasHeader ? rows.slice(1) : rows;
  const skus = useMemo(() => new Set(state.products.map((p) => p.sku)), [state.products]);
  const results = useMemo(() => (rows.length ? buildProducts(data, mapping, mode === "upsert" ? skus : new Set()) : []), [rows, data, mapping, skus, mode]);
  const ok = results.filter((r) => r.product);
  const bad = results.filter((r) => !r.product);

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await readSheet(f);
      if (r.length < 1) throw new Error("Fayl bo‘sh");
      setFileName(f.name);
      setRows(r);
      setMapping(r[0].map((h) => guessField(h)));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Faylni o‘qib bo‘lmadi", "warning");
    } finally {
      setBusy(false);
    }
  };

  const doImport = () => {
    if (!mapping.includes("name") || !mapping.includes("price")) return toast("Kamida “Mahsulot nomi” va “Narx” ustunlarini belgilang", "warning");
    dispatch({ type: "product/import", products: ok.map((r) => r.product!), mode });
    toast(`${ok.length} ta mahsulot import qilindi${bad.length ? `, ${bad.length} ta qator o‘tkazib yuborildi` : ""}`);
    onClose();
  };

  return (
    <Modal
      title="Excel / CSV ommaviy import"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={() => download("omnix-import-shablon.csv", TEMPLATE_CSV)}><Icon name="download" size={16} /> Shablonni yuklab olish</button>
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" onClick={onClose}>Bekor qilish</button>
          <button className="btn btn-primary" disabled={!ok.length} onClick={doImport}><Icon name="upload" size={16} /> {ok.length ? `${formatNum(ok.length)} ta mahsulotni import qilish` : "Import"}</button>
        </>
      }
    >
      {!rows.length ? (
        <div
          className="drop"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("over"); }}
          onDragLeave={(e) => e.currentTarget.classList.remove("over")}
          onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}
          style={{ padding: 56 }}
        >
          <Icon name="file" size={36} />
          <p style={{ marginTop: 12, fontSize: 17 }}><b>{busy ? "O‘qilmoqda…" : "Excel (.xlsx) yoki CSV faylni tashlang"}</b></p>
          <p className="muted small">Ustunlar avtomatik aniqlanadi: Nomi, SKU, Shtrix-kod, Brend, Kategoriya, Narx, Tannarx, Qoldiq, Tavsif, Til (o‘zbek, rus yoki ingliz sarlavhalari)</p>
          <input ref={fileRef} type="file" hidden accept=".csv,.xlsx,.txt" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      ) : (
        <div className="col" style={{ gap: 20 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="row">
              <Icon name="file" />
              <b>{fileName}</b>
              <span className="muted small">{formatNum(data.length)} qator</span>
              <button className="btn btn-ghost btn-sm" onClick={() => { setRows([]); setMapping([]); }}>Boshqa fayl</button>
            </div>
            <div className="row">
              <label className="checkbox"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} /> 1-qator — sarlavha</label>
              <div className="seg">
                <button className={mode === "upsert" ? "on" : ""} onClick={() => setMode("upsert")}>SKU bo‘yicha yangilash</button>
                <button className={mode === "add" ? "on" : ""} onClick={() => setMode("add")}>Faqat qo‘shish</button>
              </div>
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>1. Ustunlarni moslashtirish</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
              {header.map((h, i) => (
                <label key={i} className="field">
                  <span>{h || `Ustun ${i + 1}`}</span>
                  <select className="select" value={mapping[i] ?? "skip"} onChange={(e) => setMapping((m) => m.map((x, j) => (j === i ? (e.target.value as Field) : x)))}>
                    {(Object.keys(FIELD_LABEL) as Field[]).map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
              <h3 style={{ fontSize: 15 }}>2. Tekshiruv va oldindan ko‘rish</h3>
              <div className="row"><Badge cls="b-green">{ok.length} tayyor</Badge>{bad.length > 0 && <Badge cls="b-red">{bad.length} xato</Badge>}</div>
            </div>
            <div className="card table-wrap" style={{ maxHeight: 320, overflowY: "auto" }}>
              <table className="table">
                <thead><tr><th>#</th><th>Nomi</th><th>SKU</th><th className="num">Narx</th><th className="num">Qoldiq</th><th>Holat</th></tr></thead>
                <tbody>
                  {results.slice(0, 200).map((r) => {
                    const row = data[r.index];
                    const get = (f: Field) => row[mapping.indexOf(f)] ?? "";
                    return (
                      <tr key={r.index}>
                        <td className="muted">{r.index + (hasHeader ? 2 : 1)}</td>
                        <td>{get("name") || <span className="muted">—</span>}</td>
                        <td>{r.product?.sku ?? get("sku")}</td>
                        <td className="num">{get("price")}</td>
                        <td className="num">{get("stock")}</td>
                        <td>
                          {r.errors.length ? <Badge cls="b-red">{r.errors.join("; ")}</Badge> : r.warnings.length ? <Badge cls="b-amber">{r.warnings.join("; ")}</Badge> : <Badge cls="b-green">OK</Badge>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
