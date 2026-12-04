// An in-browser register for the review preview. Uses the same rules as the live server.
import { fresh, handle, publicView, adminView } from "../src/logic.js";

const st = fresh();
let n = 0, key = "";
const newId = (p) => p + "pv" + (++n).toString(36) + Math.random().toString(36).slice(2, 7);
const newToken = () => Array.from({ length: 24 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");
const clone = (o) => JSON.parse(JSON.stringify(o));
const run = async (m, admin) => (await handle(st, m, { admin, now: Date.now(), newId, newToken })).body;

// Sample schools and ratings, invented for the preview only.
const day = 86400000, now = Date.now();
const samples = [
  ["Neem Tree School", "Bengaluru, Karnataka", "1998", "ICSE", 1, [
    ["Founder or administrator", "", "", [4, 4, 3, 4, 3, 4, 4, 3, 4], "Collegial", { pedagogy: "Most of the week is projects; textbooks are a reference." }],
    ["Parent", "", "M.S.", [3, 4, 3, 3, 2, 3, 4, 3, 3], "Collegial", {}],
    ["Student", "", "A.R.", [3, 3, 2, 2, 2, 3, 4, 3, 2], "", { governance: "We vote in the weekly meeting but teachers decide big things." }]]],
  ["Riverbend Learning Community", "Auroville, Tamil Nadu", "2009", "NIOS", 0, [
    ["Facilitator or teacher", "", "", [4, 4, 4, 4, 4, 4, 4, 4, 4], "Collegial", { community: "Students cook and clean together every day." }],
    ["Other", "Alumnus", "", [4, 4, 4, 3, 4, 4, 4, 4, 3], "Cultural", {}]]],
  ["Sunrise Public School", "Kochi, Kerala", "1985", "CBSE", 3, [
    ["Founder or administrator", "", "", [2, 2, 1, 2, 1, 1, 3, 1, 2], "Formal", {}],
    ["Parent", "", "", [1, 2, 1, 1, 1, 1, 2, 1, 1], "Formal", { relation: "Children are scared of exams." }],
    ["Facilitator or teacher", "", "P.K.", [2, 3, 2, 2, 2, 2, 3, 2, 2], "Political", {}]]],
  ["Kalpavriksha Open School", "Wardha, Maharashtra", "1972", "", 0, [
    ["Founder or administrator", "", "", [3, 4, 3, 3, 3, 3, 4, 4, 3], "Cultural", {}],
    ["Student", "", "", [2, 3, 2, 3, 2, 2, 4, 4, 4], "", {}],
    ["Parent", "", "", [3, 3, 2, 3, 2, 3, 3, 4, 2], "Subjective", {}]]],
  ["Little Steps Montessori", "Jaipur, Rajasthan", "2016", "", 1, []],
];
const ORIG = ["Founded by the original philosopher", "Founded by followers of one philosophy", "Inspired by several philosophies", "Other or none"];
const KEYS = ["content", "pedagogy", "schedule", "amethod", "evaluators", "aschedule", "relation", "community", "governance"];
const ready = (async () => { for (const [i, [name, place, founded, board, o, ratings]] of samples.entries()) {
  const { id } = await run({ action: "addSchool", name, place, founded, board, origin: ORIG[o], email: `added-by-${i + 1}@example.org` }, false);
  st.schools[id].updated = st.schools[id].created = now - (10 - i) * day;
  for (const [j, [role, roleOther, person, vals, mgmt, notes]] of ratings.entries()) {
    const r = Object.fromEntries(KEYS.map((k, x) => [k, vals[x]]));
    const res = await run({ action: "addRating", schoolId: id, role, roleOther, person, r, notes, mgmt }, false);
    st.ratings[res.id].updated = st.ratings[res.id].created = now - (9 - i) * day + j * 3600000;
  }
} })();

export const api = {
  state: async () => (await ready, { ok: true, ...clone(publicView(st)) }),
  act: async (m) => { await ready; const b = await run(clone(m), key === "preview"); return b.ok ? clone(b) : { ok: false, error: b.error }; },
  adminState: async () => (await ready, key === "preview" ? { ok: true, ...clone(adminView(st)) } : { ok: false, error: "Wrong admin password. (In this preview it is: preview)" }),
  setKey: (k) => { key = k; },
  hasKey: () => !!key,
  clearKey: () => { key = ""; },
  editLink: (id, t) => `https://alternativeschooltool.example.workers.dev/#edit-rating-${id}-${t}`,
};
