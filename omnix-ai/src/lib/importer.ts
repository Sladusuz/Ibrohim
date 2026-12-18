import type { Lang, Product } from "./types";
import { nowIso, uid, isValidEan13 } from "./utils";

export type Field = "name" | "sku" | "barcode" | "brand" | "category" | "price" | "cost" | "stock" | "description" | "language" | "skip";

export const FIELD_LABEL: Record<Field, string> = {
  name: "Mahsulot nomi",
  sku: "SKU",
  barcode: "Shtrix-kod",
  brand: "Brend",
  category: "Kategoriya",
  price: "Narx",
  cost: "Tannarx",
  stock: "Qoldiq",
  description: "Tavsif",
  language: "Til",
  skip: "— o‘tkazib yuborish —",
};

const SYNONYMS: Record<Exclude<Field, "skip">, string[]> = {
  name: ["nomi", "name", "mahsulot", "mahsulot nomi", "название", "наименование", "товар", "title"],
  sku: ["sku", "artikul", "артикул", "kod", "code", "model"],
  barcode: ["barcode", "shtrix", "shtrix-kod", "shtrixkod", "штрихкод", "штрих-код", "ean", "gtin"],
  brand: ["brand", "brend", "бренд", "марка", "ishlab chiqaruvchi"],
  category: ["category", "kategoriya", "категория", "toifa", "turkum"],
  price: ["price", "narx", "narxi", "цена", "sotuv narxi"],
  cost: ["cost", "tannarx", "себестоимость", "закупка", "kirim narxi"],
  stock: ["stock", "qoldiq", "ombor", "soni", "остаток", "количество", "qty", "quantity"],
  description: ["description", "tavsif", "описание", "izoh"],
  language: ["language", "til", "язык", "lang"],
};

const norm = (h: string) => h.trim().toLowerCase().replace(/[ʻ'`’]/g, "‘").replace(/\s+/g, " ");

/**
 * Best field for one header. Exact synonym beats "starts with", which beats "contains";
 * among "contains" matches the longest synonym wins, so "Shtrix-kod" is a barcode (not "kod")
 * and "Tannarx" is cost (not "narx").
 */
export function guessField(header: string): Field {
  const h = norm(header);
  let best: Field = "skip";
  let score = 0;
  for (const [f, list] of Object.entries(SYNONYMS) as [Field, string[]][]) {
    for (const s of list) {
      const sc = h === s ? 3000 : h.startsWith(s + " ") ? 2000 + s.length : h.includes(s) ? 1000 + s.length : 0;
      if (sc > score) { score = sc; best = f; }
    }
  }
  return best;
}

/** Map every column; a field is used once (first column wins), later duplicates are skipped. */
export function guessMapping(headers: string[]): Field[] {
  const used = new Set<Field>();
  return headers.map((h) => {
    const f = guessField(h);
    if (f === "skip" || used.has(f)) return "skip";
    used.add(f);
    return f;
  });
}

/** RFC 4180 ga mos CSV o‘quvchi; ; va , ajratgichlarini avtomatik aniqlaydi */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import("read-excel-file");
    const rows = await readXlsxFile(file);
    return rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))));
  }
  if (/\.xls$/i.test(file.name)) throw new Error("Eski .xls formati qo‘llab-quvvatlanmaydi — faylni .xlsx yoki .csv sifatida saqlang.");
  return parseCsv(await file.text());
}

function num(v: string) {
  const n = Number(String(v).replace(/\s/g, "").replace(/so‘m|сум|uzs/gi, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export interface RowResult {
  index: number;
  product?: Product;
  errors: string[];
  warnings: string[];
}

export function buildProducts(rows: string[][], mapping: Field[], existingSkus: Set<string>): RowResult[] {
  const seen = new Set<string>();
  return rows.map((r, index) => {
    const v: Partial<Record<Field, string>> = {};
    mapping.forEach((f, i) => { if (f !== "skip") v[f] = (r[i] ?? "").trim(); });
    const errors: string[] = [];
    const warnings: string[] = [];
    if (!v.name) errors.push("Nomi bo‘sh");
    const price = v.price ? num(v.price) : NaN;
    if (!v.price || Number.isNaN(price) || price < 0) errors.push("Narx noto‘g‘ri");
    const stock = v.stock ? num(v.stock) : 0;
    if (Number.isNaN(stock) || stock < 0) errors.push("Qoldiq noto‘g‘ri");
    const cost = v.cost ? num(v.cost) : NaN;
    if (v.barcode && !isValidEan13(v.barcode)) warnings.push("Shtrix-kod EAN-13 nazorat raqamidan o‘tmadi");
    const sku = v.sku || `SKU-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    if (!v.sku) warnings.push("SKU yo‘q — avtomatik yaratildi");
    if (seen.has(sku)) errors.push("Faylda SKU takrorlangan");
    seen.add(sku);
    if (existingSkus.has(sku)) warnings.push("Mavjud SKU — yangilanadi");
    if (errors.length) return { index, errors, warnings };
    const lang = (["uz", "ru", "en"].includes((v.language ?? "").toLowerCase()) ? v.language!.toLowerCase() : "uz") as Lang;
    const t = nowIso();
    return {
      index,
      errors,
      warnings,
      product: {
        id: uid("p"),
        name: v.name!,
        sku,
        barcode: v.barcode ?? "",
        brand: v.brand ?? "",
        category: v.category ?? "Boshqa",
        price,
        cost: Number.isNaN(cost) ? Math.round(price * 0.6) : cost,
        stock: Math.floor(stock),
        description: v.description ?? "",
        language: lang,
        images: [],
        attributes: {},
        channelAttributes: {},
        listings: {},
        content: {},
        createdAt: t,
        updatedAt: t,
      },
    };
  });
}

const esc = (s: string | number) => {
  const v = String(s ?? "");
  return /[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

export function toCsv(header: string[], rows: (string | number)[][]) {
  return [header, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}

export const TEMPLATE_CSV = toCsv(
  ["Nomi", "SKU", "Shtrix-kod", "Brend", "Kategoriya", "Narx", "Tannarx", "Qoldiq", "Tavsif", "Til"],
  [
    ["Namuna yuz kremi 50 ml", "DEMO-001", "4780000000014", "Demo Brand", "Yuz parvarishi", 89000, 52000, 40, "Qisqa tavsif", "uz"],
    ["Namuna shampun 400 ml", "DEMO-002", "", "Demo Brand", "Soch parvarishi", 69000, 38000, 25, "", "uz"],
  ],
);
