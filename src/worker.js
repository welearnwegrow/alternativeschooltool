import { DurableObject } from "cloudflare:workers";
import { fresh, handle, publicView, adminView } from "./logic.js";

// ADMIN_KEY is a secret set in Cloudflare (Settings → Variables and Secrets).
const isAdmin = (req, env) => !!env.ADMIN_KEY && req.headers.get("x-admin-key") === env.ADMIN_KEY;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      const stub = env.REGISTER.get(env.REGISTER.idFromName("main"));
      return stub.fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

const rid = (n) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
};

export class Register extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.state = fresh();
    this.writes = new Map(); // per-IP write counts, kept in memory only
    ctx.blockConcurrencyWhile(async () => {
      for (const [k, v] of await ctx.storage.list({ prefix: "school:" })) this.state.schools[k.slice(7)] = v;
      for (const [k, v] of await ctx.storage.list({ prefix: "rating:" })) this.state.ratings[k.slice(7)] = v;
    });
  }

  limited(ip) {
    const now = Date.now(), w = this.writes.get(ip);
    if (!w || now - w.t > 600_000) { this.writes.set(ip, { n: 1, t: now }); return false; }
    w.n++;
    return w.n > 80;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const admin = isAdmin(req, this.env);

    if (req.method === "GET" && url.pathname === "/api/state") return json(publicView(this.state));
    if (req.method === "GET" && url.pathname === "/api/admin") {
      if (!this.env.ADMIN_KEY) return json({ ok: false, error: "The admin password isn't set up yet in Cloudflare." }, 503);
      return admin ? json(adminView(this.state)) : json({ ok: false, error: "Wrong admin password." }, 403);
    }
    if (req.method === "POST" && url.pathname === "/api/action") {
      const raw = await req.text();
      if (raw.length > 32_000) return json({ ok: false, error: "That's too long." }, 413);
      let m;
      try { m = JSON.parse(raw); } catch { return json({ ok: false, error: "Bad request." }, 400); }
      if (!admin && this.limited(req.headers.get("cf-connecting-ip") || "?"))
        return json({ ok: false, error: "Too many changes from this connection. Wait ten minutes." }, 429);
      const r = handle(this.state, m, { admin, now: Date.now(), newId: (p) => p + rid(10), newToken: () => rid(24) });
      for (const [kind, id, rec] of r.changes) {
        if (rec) await this.ctx.storage.put(`${kind}:${id}`, rec);
        else await this.ctx.storage.delete(`${kind}:${id}`);
      }
      return json(r.body, r.status);
    }
    return json({ ok: false, error: "Not found." }, 404);
  }
}
