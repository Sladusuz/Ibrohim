/**
 * Database on a SQLite-backed Durable Object, exposed through a D1-compatible shim.
 * Used when the account has no D1 access: the rest of the worker keeps calling
 * env.DB.prepare(...).bind(...).first/all/run and env.DB.batch([...]) unchanged.
 */
import { DurableObject } from "cloudflare:workers";
import SCHEMA from "./schema.sql";

type Val = string | number | null | ArrayBuffer;
interface Stmt {
  sql: string;
  params: Val[];
}
interface Res {
  rows: Record<string, unknown>[];
  changes: number;
}

export class Store extends DurableObject {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      for (const part of SCHEMA.replace(/--[^\n]*/g, "").split(";").map((x) => x.trim()).filter(Boolean)) this.sql.exec(part);
    });
  }

  private one(s: Stmt): Res {
    const cur = this.sql.exec(s.sql, ...s.params);
    const rows = cur.toArray() as Record<string, unknown>[];
    return { rows, changes: cur.rowsWritten };
  }

  query(s: Stmt): Res {
    return this.one(s);
  }

  /** All statements in one transaction, like D1 batch. */
  batch(list: Stmt[]): Res[] {
    return this.ctx.storage.transactionSync(() => list.map((s) => this.one(s)));
  }
}

const norm = (v: unknown): Val => {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return v;
  if (ArrayBuffer.isView(v)) return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer;
  if (typeof v === "number" || typeof v === "string") return v;
  return String(v);
};

type Stub = { query(s: Stmt): Promise<Res>; batch(l: Stmt[]): Promise<Res[]> };

class ShimStatement {
  constructor(private stub: Stub, public sql: string, public params: Val[] = []) {}
  bind(...values: unknown[]) {
    return new ShimStatement(this.stub, this.sql, values.map(norm));
  }
  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const r = await this.stub.query({ sql: this.sql, params: this.params });
    const row = r.rows[0];
    if (!row) return null;
    return (col ? row[col] : row) as T;
  }
  async all<T = Record<string, unknown>>() {
    const r = await this.stub.query({ sql: this.sql, params: this.params });
    return { results: r.rows as T[], success: true, meta: { changes: r.changes } };
  }
  async run() {
    const r = await this.stub.query({ sql: this.sql, params: this.params });
    return { results: [], success: true, meta: { changes: r.changes } };
  }
}

export function storeDb(ns: DurableObjectNamespace): D1Database {
  const stub = ns.get(ns.idFromName("main")) as unknown as Stub;
  const db = {
    prepare: (sql: string) => new ShimStatement(stub, sql),
    batch: async (list: ShimStatement[]) => {
      const r = await stub.batch(list.map((s) => ({ sql: s.sql, params: s.params })));
      return r.map((x) => ({ results: x.rows, success: true, meta: { changes: x.changes } }));
    },
  };
  return db as unknown as D1Database;
}
