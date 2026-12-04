// Reads and writes the two Notion databases (Schools and Ratings).
// Column names must match the databases in Notion exactly.
import { ITEMS, ROLES, MGMT, ORIGINS } from "../public/framework.js";

const VERSION = "2025-09-03";
const plain = (arr) => (arr || []).map((t) => t.plain_text ?? t.text?.content ?? "").join("");
const chunks = (s) => {
  const out = [];
  for (let i = 0; i < s.length; i += 1900) out.push({ type: "text", text: { content: s.slice(i, i + 1900) } });
  return out;
};
const rt = (s) => ({ rich_text: chunks(String(s || "")) });
const sel = (v, allowed) => ({ select: allowed.includes(v) ? { name: v } : null });
const time = (iso) => (iso ? Date.parse(iso) : 0);
const roleLabel = (r) => (r.role === "Other" ? r.roleOther || "Other" : r.role || "Rating");

export class NotionStore {
  constructor(env) {
    this.env = env;
    this.base = (env.NOTION_API_BASE || "https://api.notion.com").replace(/\/$/, "");
    this.ds = {};
    this.page = { school: {}, rating: {} }; // our id -> Notion page id
  }

  configured() {
    return !!(this.env.NOTION_TOKEN && this.env.NOTION_SCHOOLS_DB && this.env.NOTION_RATINGS_DB);
  }

  async req(method, path, body) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(this.base + path, {
        method,
        headers: { Authorization: `Bearer ${this.env.NOTION_TOKEN}`, "Notion-Version": VERSION, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 429 && attempt < 3) {
        await new Promise((r) => setTimeout(r, (Number(res.headers.get("retry-after")) || 1) * 1000));
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const hint = res.status === 401 ? " Check NOTION_TOKEN." : res.status === 404 ? " Check the database IDs, and that the alternativeschooltool connection is added to both databases." : "";
        throw new Error(`Notion error ${res.status}: ${data.message || res.statusText}.${hint}`);
      }
      return data;
    }
  }

  async dsId(kind) {
    if (!this.ds[kind]) {
      const db = (kind === "school" ? this.env.NOTION_SCHOOLS_DB : this.env.NOTION_RATINGS_DB).replace(/-/g, "");
      const r = await this.req("GET", `/v1/databases/${db}`);
      this.ds[kind] = r.data_sources?.[0]?.id;
      if (!this.ds[kind]) throw new Error("That Notion database has no data source.");
    }
    return this.ds[kind];
  }

  async queryAll(kind) {
    const id = await this.dsId(kind), out = [];
    let cursor;
    do {
      const r = await this.req("POST", `/v1/data_sources/${id}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
      out.push(...r.results);
      cursor = r.has_more ? r.next_cursor : null;
    } while (cursor);
    return out;
  }

  // Build { schools, ratings } from Notion. Rows typed straight into Notion get an id from their page id.
  async load() {
    const [sp, rp] = await Promise.all([this.queryAll("school"), this.queryAll("rating")]);
    const schools = {}, ratings = {}, byPage = {};
    this.page = { school: {}, rating: {} };
    for (const pg of sp) {
      if (pg.in_trash || pg.archived) continue;
      const p = pg.properties || {};
      const id = plain(p.ID?.rich_text) || "n" + pg.id.replace(/-/g, "");
      const name = plain(p.Name?.title);
      if (!name) continue;
      this.page.school[id] = pg.id;
      byPage[pg.id.replace(/-/g, "")] = id;
      schools[id] = {
        name,
        place: plain(p.Place?.rich_text),
        founded: p["Year founded"]?.number ? String(p["Year founded"].number) : "",
        board: plain(p.Board?.rich_text),
        origin: p["Founding philosophy"]?.select?.name || "",
        email: (p["Added by email"]?.email || "").toLowerCase(),
        hidden: !!p.Hidden?.checkbox,
        created: time(pg.created_time),
        updated: time(pg.last_edited_time),
      };
    }
    for (const pg of rp) {
      if (pg.in_trash || pg.archived) continue;
      const p = pg.properties || {};
      const id = plain(p.ID?.rich_text) || "n" + pg.id.replace(/-/g, "");
      this.page.rating[id] = pg.id;
      const rel = p.School?.relation?.[0]?.id?.replace(/-/g, "");
      const r = {}, notes = {};
      for (const it of ITEMS) {
        const v = p[it.n]?.number;
        if (Number.isInteger(v) && v >= 1 && v <= 4) r[it.k] = v;
      }
      for (const line of plain(p.Examples?.rich_text).split("\n")) {
        const it = ITEMS.find((i) => line.startsWith(i.n + ": "));
        if (it) notes[it.k] = line.slice(it.n.length + 2).trim();
      }
      const role = p.Role?.select?.name || "";
      ratings[id] = {
        schoolId: (rel && byPage[rel]) || "",
        role: ROLES.includes(role) ? role : "Other",
        roleOther: plain(p["Other role"]?.rich_text),
        person: plain(p["Name or initials"]?.rich_text),
        r, notes,
        mgmt: p["Management model"]?.select?.name || "",
        token: plain(p["Edit key"]?.rich_text),
        hidden: !!p.Hidden?.checkbox,
        created: time(pg.created_time),
        updated: time(pg.last_edited_time),
      };
    }
    return { schools, ratings };
  }

  schoolProps(s, id) {
    return {
      Name: { title: chunks(s.name) },
      ID: rt(id),
      Place: rt(s.place),
      "Year founded": { number: s.founded ? Number(s.founded) : null },
      Board: rt(s.board),
      "Founding philosophy": sel(s.origin, ORIGINS),
      "Added by email": { email: s.email || null },
      Hidden: { checkbox: !!s.hidden },
    };
  }

  ratingProps(r, id, st) {
    const props = {
      Rating: { title: chunks(`${roleLabel(r)} · ${st.schools[r.schoolId]?.name || "school"}`) },
      ID: rt(id),
      School: { relation: this.page.school[r.schoolId] ? [{ id: this.page.school[r.schoolId] }] : [] },
      Role: sel(r.role, ROLES),
      "Other role": rt(r.roleOther),
      "Name or initials": rt(r.person),
      "Management model": sel(r.mgmt, MGMT.map((m) => m[0])),
      Examples: rt(ITEMS.filter((it) => r.notes?.[it.k]).map((it) => `${it.n}: ${String(r.notes[it.k]).replace(/\s*\n\s*/g, " ")}`).join("\n")),
      "Edit key": rt(r.token),
      Hidden: { checkbox: !!r.hidden },
    };
    for (const it of ITEMS) props[it.n] = { number: r.r?.[it.k] ?? null };
    return props;
  }

  // Save one change from logic.handle: ["school"|"rating", id, record-or-null].
  async save([kind, id, rec], st) {
    const pageId = this.page[kind][id];
    if (!rec) {
      if (pageId) await this.req("PATCH", `/v1/pages/${pageId}`, { in_trash: true });
      delete this.page[kind][id];
      return;
    }
    const properties = kind === "school" ? this.schoolProps(rec, id) : this.ratingProps(rec, id, st);
    if (pageId) {
      await this.req("PATCH", `/v1/pages/${pageId}`, { properties });
    } else {
      const pg = await this.req("POST", "/v1/pages", { parent: { type: "data_source_id", data_source_id: await this.dsId(kind) }, properties });
      this.page[kind][id] = pg.id;
    }
  }
}
