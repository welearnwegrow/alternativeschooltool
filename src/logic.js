// All rules for the register: who may add, edit, hide and merge what.
// Pure functions over { schools, ratings }, shared by the Worker and the preview so they can't drift.
import { ITEMS, ROLES, MGMT, ORIGINS, LIMITS } from "../public/framework.js";

export const fresh = () => ({ schools: {}, ratings: {} });

const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const text = (v, n) => String(v ?? "").trim().slice(0, n);
export const normEmail = (e) => str(e, LIMITS.email).toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const MGMT_NAMES = MGMT.map((m) => m[0]);
const ok = (body = {}, changes = []) => ({ status: 200, body: { ok: true, ...body }, changes });
const fail = (status, error) => ({ status, body: { ok: false, error }, changes: [] });

function schoolFields(m, old = {}) {
  const founded = str(m.founded, LIMITS.founded);
  return {
    name: str(m.name, LIMITS.name),
    place: str(m.place, LIMITS.place),
    founded: /^\d{4}$/.test(founded) ? founded : "",
    board: str(m.board, LIMITS.board),
    origin: ORIGINS.includes(m.origin) ? m.origin : "",
    email: old.email || "",
  };
}

function ratingFields(m) {
  const role = ROLES.includes(m.role) ? m.role : "";
  const r = {}, notes = {};
  for (const it of ITEMS) {
    const v = Number(m.r?.[it.k]);
    if (Number.isInteger(v) && v >= 1 && v <= 4) r[it.k] = v;
    const t = text(m.notes?.[it.k], LIMITS.note);
    if (t) notes[it.k] = t;
  }
  return {
    role,
    roleOther: role === "Other" ? str(m.roleOther, LIMITS.roleOther) : "",
    person: str(m.person, LIMITS.person),
    r, notes,
    mgmt: MGMT_NAMES.includes(m.mgmt) ? m.mgmt : "",
  };
}
function ratingProblem(f) {
  if (!f.role) return "Choose your role.";
  if (f.role === "Other" && !f.roleOther) return "Describe your role.";
  if (!Object.keys(f.r).length) return "Rate at least one practice.";
  return "";
}

const tooMany = (st, id, now) => {
  const a = (st.attempts ||= {})[id];
  return a && a.n >= 8 && now - a.t < 3600_000;
};
const countMiss = (st, id, now) => {
  const a = (st.attempts ||= {})[id];
  st.attempts[id] = a && now - a.t < 3600_000 ? { n: a.n + 1, t: a.t } : { n: 1, t: now };
};

// What anyone with the link sees: no emails, no edit tokens, nothing hidden.
export function publicView(st) {
  const schools = {}, ratings = {};
  for (const [id, s] of Object.entries(st.schools)) {
    if (s.hidden) continue;
    const { email, hidden, ...rest } = s;
    schools[id] = rest;
  }
  for (const [id, r] of Object.entries(st.ratings)) {
    if (r.hidden || !schools[r.schoolId]) continue;
    const { token, hidden, ...rest } = r;
    ratings[id] = rest;
  }
  return { schools, ratings };
}

// What the admin sees: everything except edit tokens.
export function adminView(st) {
  const ratings = {};
  for (const [id, r] of Object.entries(st.ratings)) {
    const { token, ...rest } = r;
    ratings[id] = rest;
  }
  return { schools: st.schools, ratings };
}

// changes: list of ["school"|"rating", id, record-or-null] for the caller to save.
// ctx.hash scrambles edit tokens before they are stored or compared (the Worker uses SHA-256).
export async function handle(st, m, ctx) {
  const { admin = false, now = Date.now(), newId, newToken, hash = async (t) => t } = ctx;
  const tokenOk = async (r) => typeof m.token === "string" && m.token.length > 0 && r.token === (await hash(m.token));
  if (!m || typeof m.action !== "string") return fail(400, "Bad request.");
  const school = (id) => (typeof id === "string" ? st.schools[id] : undefined);
  const rating = (id) => (typeof id === "string" ? st.ratings[id] : undefined);

  switch (m.action) {
    case "addSchool": {
      if (Object.keys(st.schools).length >= LIMITS.schools) return fail(429, "The register is full.");
      const f = schoolFields(m);
      if (!f.name) return fail(400, "Give the school a name.");
      const email = normEmail(m.email);
      if (!validEmail(email)) return fail(400, "Give a valid email. It stays private and lets you edit the details later.");
      const id = newId("s");
      st.schools[id] = { ...f, email, created: now, updated: now };
      return ok({ id }, [["school", id, st.schools[id]]]);
    }
    case "checkSchoolEmail": {
      const s = school(m.id);
      if (!s || (s.hidden && !admin)) return fail(404, "That school is not in the register.");
      if (tooMany(st, m.id, now)) return fail(429, "Too many tries. Try again in an hour, or ask the admin.");
      if (admin || normEmail(m.email) === s.email) return ok();
      countMiss(st, m.id, now);
      return fail(403, "That email doesn't match the one given when this school was added.");
    }
    case "editSchool": {
      const s = school(m.id);
      if (!s || (s.hidden && !admin)) return fail(404, "That school is not in the register.");
      if (!admin) {
        if (tooMany(st, m.id, now)) return fail(429, "Too many tries. Try again in an hour, or ask the admin.");
        if (normEmail(m.email) !== s.email) { countMiss(st, m.id, now); return fail(403, "That email doesn't match."); }
      }
      const f = schoolFields(m, s);
      if (!f.name) return fail(400, "Give the school a name.");
      if (admin && m.newEmail !== undefined) {
        const e = normEmail(m.newEmail);
        if (!validEmail(e)) return fail(400, "That email isn't valid.");
        f.email = e;
      }
      st.schools[m.id] = { ...s, ...f, updated: now };
      return ok({}, [["school", m.id, st.schools[m.id]]]);
    }
    case "addRating": {
      const s = school(m.schoolId);
      if (!s || s.hidden) return fail(404, "That school is not in the register.");
      if (Object.keys(st.ratings).length >= LIMITS.ratings) return fail(429, "The register is full.");
      const f = ratingFields(m);
      const p = ratingProblem(f);
      if (p) return fail(400, p);
      const id = newId("r"), token = newToken();
      st.ratings[id] = { schoolId: m.schoolId, ...f, token: await hash(token), created: now, updated: now };
      return ok({ id, token }, [["rating", id, st.ratings[id]]]);
    }
    case "getRating": {
      const r = rating(m.id);
      if (!r || !(await tokenOk(r))) return fail(404, "That edit link doesn't work. It may have been mistyped, or the rating was removed.");
      const { token, ...rest } = r;
      return ok({ rating: { id: m.id, ...rest } });
    }
    case "editRating": {
      const r = rating(m.id);
      if (!r || !(await tokenOk(r))) return fail(403, "That edit link doesn't work.");
      const f = ratingFields(m);
      const p = ratingProblem(f);
      if (p) return fail(400, p);
      st.ratings[m.id] = { ...r, ...f, updated: now };
      return ok({}, [["rating", m.id, st.ratings[m.id]]]);
    }
    case "deleteRating": {
      const r = rating(m.id);
      if (!r || (!admin && !(await tokenOk(r)))) return fail(403, "That edit link doesn't work.");
      delete st.ratings[m.id];
      return ok({}, [["rating", m.id, null]]);
    }
    // Admin only from here.
    case "hideSchool":
    case "hideRating": {
      if (!admin) return fail(403, "Admin only.");
      const rec = m.action === "hideSchool" ? school(m.id) : rating(m.id);
      if (!rec) return fail(404, "Not found.");
      rec.hidden = !!m.hidden;
      return ok({}, [[m.action === "hideSchool" ? "school" : "rating", m.id, rec]]);
    }
    case "mergeSchools": {
      if (!admin) return fail(403, "Admin only.");
      if (m.from === m.into || !school(m.from) || !school(m.into)) return fail(400, "Pick two different schools.");
      const changes = [];
      for (const [id, r] of Object.entries(st.ratings)) {
        if (r.schoolId === m.from) { r.schoolId = m.into; r.updated = now; changes.push(["rating", id, r]); }
      }
      delete st.schools[m.from];
      changes.push(["school", m.from, null]);
      return ok({ moved: changes.length - 1 }, changes);
    }
    default:
      return fail(400, "Unknown action.");
  }
}
