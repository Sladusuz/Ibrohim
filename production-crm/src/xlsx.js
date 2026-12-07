// Kutubxonasiz minimal XLSX generator (ZIP "store" + SpreadsheetML)

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true); // UTF-8
    lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of all) { out.set(p, pos); pos += p.length; }
  return out;
}

const x = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);

function colName(i) {
  let s = '';
  i++;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}

// Uslublar: 0 oddiy, 1 sarlavha (qalin+fon+chegara), 2 son (chegara), 3 matn (chegara), 4 jami (qalin son), 5 katta sarlavha, 6 jami matn, 7 qizil son
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
<fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FFFF0000"/><name val="Arial"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="8">
<xf/>
<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf borderId="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf fontId="2" applyFont="1"/>
<xf fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** rows: [[{v, s}...]], widths: [..] */
function sheetXml(rows, widths, merges = []) {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const body = rows
    .map((row, r) => {
      const cells = row
        .map((c, ci) => {
          if (c === null || c === undefined) return '';
          const cell = typeof c === 'object' ? c : { v: c };
          const ref = colName(ci) + (r + 1);
          const s = cell.s ? ` s="${cell.s}"` : '';
          if (typeof cell.v === 'number') return `<c r="${ref}"${s}><v>${cell.v}</v></c>`;
          return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${x(cell.v)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const mg = merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${body}</sheetData>${mg}</worksheet>`;
}

export function buildXlsx(sheets) {
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows, s.widths, s.merges) })),
  ];
  return zip(files);
}

const ddmmyyyy = (d) => d.split('-').reverse().join('.');

/** PDF shabloni ("СКЛАД СЫРЬЯ") ko'rinishidagi hisobot */
export function reportXlsx(rep) {
  return buildXlsx([reportSheet(rep)]);
}

export function reportSheet(rep) {
  const period = rep.from === rep.to ? ddmmyyyy(rep.from) : `${ddmmyyyy(rep.from)} – ${ddmmyyyy(rep.to)}`;
  const head = (title) => [
    { v: '№', s: 1 }, { v: title, s: 1 }, { v: 'Ед. изм.', s: 1 }, { v: 'ОСТАТОК НА НАЧ. ДНЯ (кг/шт)', s: 1 },
    { v: 'ЦЕНА (сум/$)', s: 1 }, { v: 'ПРИХОД (кг/шт)', s: 1 }, { v: 'РАСХОД (кг/шт)', s: 1 }, { v: 'ВОЗВРАТ (кг/шт)', s: 1 },
    { v: 'ОСТАТОК НА КОНЕЦ ДНЯ (кг/шт)', s: 1 }, { v: 'СУММА (сум)', s: 1 }, { v: 'СУММА ($)', s: 1 },
  ];
  const unit = (u) => ({ kg: 'кг', sht: 'шт', l: 'л', m: 'м', qop: 'мешок', t: 'т' })[u] || u;
  const line = (r) => [
    { v: r.n, s: 3 }, { v: r.name, s: 3 }, { v: unit(r.unit), s: 3 }, { v: r.opening, s: 2 },
    { v: `${r.price} ${r.currency === 'USD' ? '$' : 'сум'}`, s: 3 }, { v: r.income, s: 2 }, { v: r.expense, s: 2 },
    { v: r.ret, s: 2 }, { v: r.closing, s: r.low || r.closing < 0 ? 7 : 2 }, { v: Math.round(r.sum * 100) / 100, s: 2 },
    { v: Math.round(r.sum_usd * 100) / 100, s: 2 },
  ];
  const tot = (t) => [
    { v: '', s: 6 }, { v: 'ИТОГО', s: 6 }, { v: '', s: 6 }, { v: t.opening, s: 4 }, { v: '', s: 6 }, { v: t.income, s: 4 },
    { v: t.expense, s: 4 }, { v: t.ret, s: 4 }, { v: t.closing, s: 4 }, { v: t.sum, s: 4 }, { v: t.sum_usd, s: 4 },
  ];
  const rows = [
    [{ v: `${rep.company || ''} — СКЛАД СЫРЬЯ`, s: 5 }, null, null, null, { v: `курс: ${rep.rate}`, s: 5 }, null, null, null, { v: `ДАТА: ${period}`, s: 5 }],
    [],
    head('НАИМЕНОВАНИЕ СЫРЬЯ'),
    ...rep.raw.rows.map(line),
    tot(rep.raw.total),
    [],
    head('НАИМЕНОВАНИЕ ГОТОВОГО ПРОДУКТА'),
    ...rep.product.rows.map(line),
    tot(rep.product.total),
    [],
    [null, { v: 'ОБЩАЯ СУММА (сум)', s: 6 }, null, null, null, null, null, null, null, { v: rep.raw.total.sum + rep.product.total.sum, s: 4 }, { v: rep.raw.total.sum_usd + rep.product.total.sum_usd, s: 4 }],
  ];
  return { name: 'Отчет', rows, widths: [5, 34, 8, 14, 14, 12, 12, 12, 16, 18, 14] };
}

export function tableXlsx(name, header, data, widths) {
  const rows = [header.map((h) => ({ v: h, s: 1 })), ...data.map((r) => r.map((v) => ({ v, s: typeof v === 'number' ? 2 : 3 })))];
  return buildXlsx([{ name, rows, widths: widths || header.map(() => 16) }]);
}

/** Kunlik hisobot + tahlil: 3 varaq (Отчет, Ishlab chiqarish, Nazorat) */
export function analysisXlsx(an, rep) {
  const h = (a) => a.map((v) => ({ v, s: 1 }));
  const c = (v) => ({ v, s: typeof v === 'number' ? 2 : 3 });
  const r2 = (x) => (x === null || x === undefined ? '' : Math.round(x * 100) / 100);
  const prod = [
    h(['Mahsulot', 'Bugun', 'Kecha', "7 kun o'rtacha", "O'zgarish, %", "Qiymati, so'm"]),
    ...an.production.map((p) => [c(p.name), c(p.qty), c(p.yesterday), c(r2(p.avg7)), c(r2(p.change)), c(r2(p.value))]),
    [],
    h(['Xomashyo', 'Bugun sarf', "7 kun o'rtacha", "O'zgarish, %", 'Qoldiq', 'Kuniga (14 kun)', 'Necha kunga yetadi']),
    ...an.consumption.map((x) => [c(x.name), c(x.qty), c(r2(x.avg7)), c(r2(x.change)), c(x.balance), c(r2(x.per_day)), c(x.days_left ?? '')]),
  ];
  const lvl = { danger: 'JIDDIY', warn: 'DIQQAT', info: 'MA\'LUMOT' };
  const ctrl = [h(['Daraja', 'Turi', 'Tafsilot'])];
  for (const i of an.issues) for (const t of i.items) ctrl.push([{ v: lvl[i.level], s: i.level === 'danger' ? 7 : 3 }, c(i.title), c(t)]);
  if (ctrl.length === 1) ctrl.push([c('OK'), c("Noaniqlik topilmadi"), c('')]);
  return buildXlsx([
    reportSheet(rep),
    { name: 'Ishlab chiqarish', rows: prod, widths: [30, 14, 14, 16, 14, 18, 18] },
    { name: 'Nazorat', rows: ctrl, widths: [12, 40, 90] },
  ]);
}
