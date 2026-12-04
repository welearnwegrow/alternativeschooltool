import { boot } from "../public/app.js";
import { api } from "./mock-api.js";

const pub = boot(api, "public", document.getElementById("pv-public"));
const adm = boot(api, "admin", document.getElementById("pv-admin"));
const show = async (which) => {
  document.getElementById("pv-public").hidden = which !== "public";
  document.getElementById("pv-admin").hidden = which !== "admin";
  document.querySelectorAll("[data-pv]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pv === which)));
  await (which === "public" ? pub : adm).refresh();
  window.scrollTo(0, 0);
};
document.querySelectorAll("[data-pv]").forEach((b) => b.addEventListener("click", () => show(b.dataset.pv)));

// In-page links: handle them here so they also work when the preview sits in a sandboxed frame.
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.dataset.pv) return;
  e.preventDefault();
  location.hash = a.getAttribute("href");
});
