/**
 * Telegram webhook proxy. Telegram's DNS fails to resolve the main site's host name,
 * so bots call this worker instead; it forwards only webhook requests to the main
 * worker over a service binding (same code, same database, no secrets here).
 */
interface Env {
  MAIN: Fetcher;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (req.method !== "POST" || !/^\/api\/hook\/(platform|telegram\/[\w-]{3,40})$/.test(pathname)) return new Response("Not found", { status: 404 });
    return env.MAIN.fetch(req);
  },
};
