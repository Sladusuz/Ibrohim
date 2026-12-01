// Cloudflare Workers kirish nuqtasi: butun ilova bitta Durable Object (SQLite) ichida ishlaydi.
import { DurableObject } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { initDb } from './db.js';
import { makeDriver } from '#db-driver';
import { createApp } from './app.js';
import { runScheduler } from './booking.js';
import { serveStatic } from './static.js';

const PORT = 8080;
let handler = null;

export class NavbatDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      initDb(makeDriver(ctx));
      if (!handler) { const app = await createApp(); app.listen(PORT); handler = httpServerHandler({ port: PORT }); }
      if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + 60_000);
    });
  }
  fetch(request) { return handler.fetch(request, this.env, this.ctx); }
  /** Har daqiqada: eslatmalar, "bordingizmi?", muddati o'tgan bronlar, takroriy eslatma */
  async alarm() {
    try { runScheduler(); } catch (e) { console.error('[scheduler]', e); }
    await this.ctx.storage.setAlarm(Date.now() + 60_000);
  }
}

export default {
  fetch(request, env) {
    const st = serveStatic(request);
    if (st) return st;
    return env.NAVBAT.get(env.NAVBAT.idFromName('main')).fetch(request);
  },
};
