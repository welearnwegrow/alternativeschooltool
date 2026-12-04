// Talks to the Worker. The preview swaps this file for an in-browser register.
import { WORKER_URL } from "./config.js";
// On GitHub Pages the data comes from the Worker; when the Worker serves the site itself, same address.
const BASE = location.hostname.endsWith("github.io") ? WORKER_URL.replace(/\/$/, "") : "";
const KEY = "ast-admin-key";
const key = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };

async function call(method, path, body, admin) {
  const headers = { "content-type": "application/json" };
  if (admin) headers["x-admin-key"] = key();
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    return { ok: false, error: "Couldn't reach the server. Check your connection and try again." };
  }
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) return { ok: false, error: data.error || `Something went wrong (error ${res.status}).` };
  return { ok: true, ...data };
}

export const api = {
  state: () => call("GET", "/api/state"),
  act: (msg) => call("POST", "/api/action", msg, true),
  adminState: () => call("GET", "/api/admin", null, true),
  setKey: (k) => { try { sessionStorage.setItem(KEY, k); } catch {} },
  hasKey: () => !!key(),
  clearKey: () => { try { sessionStorage.removeItem(KEY); } catch {} },
  editLink: (id, token) => `${location.origin}${location.pathname}#edit-rating-${id}-${token}`,
};
