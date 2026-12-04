import { DurableObject } from "cloudflare:workers";
import { handle, publicView, adminView } from "./logic.js";
import { NotionStore } from "./notion.js";

// Settings in Cloudflare (Settings → Variables and Secrets):
//   NOTION_TOKEN (secret), NOTION_SCHOOLS_DB, NOTION_RATINGS_DB, ADMIN_KEY (secret)
//   ALLOWED_ORIGINS (optional): sites allowed to use this API, comma-separated.
const DEFAULT_ORIGINS = "https://welearnwegrow.github.io";
// Re-read Notion at most once a minute (REFRESH_SECONDS to change), so edits made in Notion show up.

const isAdmin = (req, env) => !!env.ADMIN_KEY && req.headers.get("x-admin-key") === env.ADMIN_KEY;

function cors(req, env) {
  const origin = req.headers.get("origin");
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim());
  if (!origin || !(allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) return {};
  return { "access-control-allow-origin": origin, "access-control-allow-headers": "content-type, x-admin-key", "access-control-allow-methods": "GET, POST, OPTIONS", vary: "origin" };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      const h = cors(req, env);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
      const stub = env.REGISTER.get(env.REGISTER.idFromName("main"));
      const res = await stub.fetch(req);
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(h)) out.headers.set(k, v);
      return out;
    }
    return env.ASSETS.fetch(req);
  },
};

const rid = (n) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
};
const sha256 = async (t) => {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// One copy of the register, kept in memory and saved to Notion.
export class Register extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.store = new NotionStore(env);
    this.state = null;
    this.loadedAt = 0;
    this.loading = null;
    this.queue = Promise.resolve();
    this.writes = new Map();
  }

  async ensure(force = false) {
    if (!force && this.state && Date.now() - this.loadedAt < (Number(this.env.REFRESH_SECONDS) || 60) * 1000) return;
    if (!this.loading) {
      this.loading = this.store.load().then((st) => {
        st.attempts = this.state?.attempts || {};
        this.state = st;
        this.loadedAt = Date.now();
      }).finally(() => { this.loading = null; });
    }
    try { await this.loading; } catch (e) { if (!this.state) throw e; } // keep serving the last copy if Notion hiccups
  }

  limited(ip) {
    const now = Date.now(), w = this.writes.get(ip);
    if (!w || now - w.t > 600_000) { this.writes.set(ip, { n: 1, t: now }); return false; }
    return ++w.n > 80;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const admin = isAdmin(req, this.env);
    if (!this.store.configured()) return json({ ok: false, error: "The register isn't connected to Notion yet (missing NOTION_TOKEN or database IDs in Cloudflare)." }, 503);
    try {
      if (req.method === "GET" && url.pathname === "/api/state") { await this.ensure(); return json(publicView(this.state)); }
      if (req.method === "GET" && url.pathname === "/api/admin") {
        if (!this.env.ADMIN_KEY) return json({ ok: false, error: "The admin password (ADMIN_KEY) isn't set up yet in Cloudflare." }, 503);
        if (!admin) return json({ ok: false, error: "Wrong admin password." }, 403);
        await this.ensure(true);
        return json(adminView(this.state));
      }
      if (req.method === "POST" && url.pathname === "/api/action") {
        const raw = await req.text();
        if (raw.length > 32_000) return json({ ok: false, error: "That's too long." }, 413);
        let m;
        try { m = JSON.parse(raw); } catch { return json({ ok: false, error: "Bad request." }, 400); }
        if (!admin && this.limited(req.headers.get("cf-connecting-ip") || "?"))
          return json({ ok: false, error: "Too many changes from this connection. Wait ten minutes." }, 429);
        // One change at a time, so two people can't overwrite each other.
        const run = this.queue.then(() => this.act(m, admin));
        this.queue = run.catch(() => {});
        return await run;
      }
      return json({ ok: false, error: "Not found." }, 404);
    } catch (e) {
      return json({ ok: false, error: "Couldn't reach the Notion database. " + e.message }, 502);
    }
  }

  async act(m, admin) {
    await this.ensure();
    const r = await handle(this.state, m, { admin, now: Date.now(), newId: (p) => p + rid(10), newToken: () => rid(24), hash: sha256 });
    try {
      for (const c of r.changes) await this.store.save(c, this.state);
    } catch (e) {
      await this.ensure(true).catch(() => {}); // re-read so memory matches what Notion actually holds
      return json({ ok: false, error: "Couldn't save to Notion. Please try again. " + e.message }, 502);
    }
    return json(r.body, r.status);
  }
}
