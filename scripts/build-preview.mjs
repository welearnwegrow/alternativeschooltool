// Builds preview/dist/index.html: one self-contained page running the real site code
// against an in-browser register with sample schools. Run: node scripts/build-preview.mjs
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const p = (...x) => path.join(root, ...x);
const js = (await build({ entryPoints: [p("preview/entry.js")], bundle: true, write: false, format: "iife", target: "es2020" })).outputFiles[0].text;
const css = await readFile(p("public/style.css"), "utf8");
const bodyOf = (html) => html.split(/<body[^>]*>/)[1].split("</body>")[0].replace(/<script[^>]*><\/script>/g, "");
const pub = bodyOf(await readFile(p("public/index.html"), "utf8"));
const adm = bodyOf(await readFile(p("public/admin.html"), "utf8")).replace('href="/"', 'href="#schools" data-pv="public"');

const out = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Alternative School Tool Preview</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css}
.pvbar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding:10px max(5vw,16px);background:#0e2520;color:#cfd6cc;font-size:14px}
.pvbar div{display:flex;gap:6px}.pvbar button{min-height:36px;padding:0 14px;border-radius:99px;border:1px solid #ffffff44;background:transparent;color:#f1efe6;cursor:pointer;font:600 14px Inter,sans-serif}
.pvbar button[aria-pressed=true]{background:#f0b84a;border-color:#f0b84a;color:#1d1606}</style></head><body>
<div class="pvbar"><span>Preview with invented sample schools. Changes here are not saved. Admin password: <b>preview</b></span><div><button data-pv="public" aria-pressed="true">Public site</button><button data-pv="admin" aria-pressed="false">Admin page</button></div></div>
<div id="pv-public">${pub}</div><div id="pv-admin" hidden>${adm}</div>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
await mkdir(p("preview/dist"), { recursive: true });
await writeFile(p("preview/dist/index.html"), out);
console.log("Wrote preview/dist/index.html", (out.length / 1024).toFixed(0) + " KB");
