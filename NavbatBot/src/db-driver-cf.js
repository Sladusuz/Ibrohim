// Cloudflare Durable Object (SQLite) drayveri — sinxron API, shuning uchun mavjud kod o'zgarishsiz ishlaydi.
export function makeDriver(ctx) {
  const sql = ctx.storage.sql;
  const split = (q) => q.split(';').map((x) => x.trim()).filter((x) => x && !/^PRAGMA\s+(journal_mode|foreign_keys|busy_timeout)/i.test(x));
  return {
    get(q, a) { const c = sql.exec(q, ...a); const n = c.next(); const v = n.done ? undefined : n.value; while (!c.next().done); return v; },
    all: (q, a) => sql.exec(q, ...a).toArray(),
    run(q, a) {
      const c = sql.exec(q, ...a); c.toArray();
      let id = 0;
      if (/^\s*(INSERT|REPLACE)/i.test(q)) id = sql.exec('SELECT last_insert_rowid() AS i').one().i;
      return { changes: c.rowsWritten, lastInsertRowid: id };
    },
    exec(q) { for (const st of split(q)) sql.exec(st); },
    tx: (fn) => ctx.storage.transactionSync(fn),
  };
}
