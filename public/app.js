import { ITEMS, BANDS, MGMT, ROLES, ROLE_COLOURS, ROLE_INITIALS, ORIGINS, LIMITS, CITATION } from "./framework.js";

const BC = ["var(--b1)", "var(--b2)", "var(--b3)", "var(--b4)"];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const roleLabel = (r) => (r.role === "Other" ? r.roleOther || "Other" : r.role);
const whoLabel = (r) => (r.person ? `${r.person} (${roleLabel(r)})` : roleLabel(r));
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const linkBtn = (href, label, cls = "") => `<a class="btn ${cls}" href="${esc(href)}">${label}</a>`;

export function boot(api, mode = "public", root = document) {
  const $ = (id) => root.querySelector("#" + id);
  let data = { schools: {}, ratings: {} }, loaded = false, busy = false, hold = false;
  const view = $("view");
  const setStatus = (t) => { $("status").textContent = t || ""; };
  const mine = () => store.get("ast-mine", []);
  const remember = (rec) => store.set("ast-mine", [...mine().filter((m) => m.id !== rec.id), rec]);
  const forget = (id) => store.set("ast-mine", mine().filter((m) => m.id !== id));

  function stats(sid) {
    const rs = Object.entries(data.ratings).filter(([, r]) => r.schoolId === sid).map(([id, r]) => ({ id, ...r }));
    const per = ITEMS.map((it) => {
      const v = rs.map((r) => r.r?.[it.k]).filter((x) => x >= 1 && x <= 4);
      return { it, v, mean: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, spread: v.length > 1 ? Math.max(...v) - Math.min(...v) : 0 };
    });
    const all = per.flatMap((p) => p.v);
    const mean = all.length ? all.reduce((a, b) => a + b, 0) / all.length : null;
    const mg = {};
    rs.forEach((r) => { if (r.mgmt) mg[r.mgmt] = (mg[r.mgmt] || 0) + 1; });
    const upd = Math.max(0, ...rs.map((r) => r.updated || 0), data.schools[sid]?.updated || 0);
    return { rs, per, mean, band: mean == null ? null : Math.min(4, Math.max(1, Math.round(mean))), div: per.filter((p) => p.spread >= 2).length, mg, upd };
  }

  async function load() {
    const r = mode === "admin" ? await api.adminState() : await api.state();
    if (!r.ok) { setStatus(r.error); return false; }
    data = { schools: r.schools || {}, ratings: r.ratings || {} };
    loaded = true;
    setStatus("");
    drawSpec();
    return true;
  }

  // ---------- spectrum ----------
  const svg = $("spec");
  function drawSpec() {
    if (!svg) return;
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W) return;
    const L = 16, R = 16, T = 34, B = 46, iw = W - L - R, ih = H - T - B, x = (v) => L + ((v - 1) / 3) * iw;
    let s = "";
    BANDS.forEach((b, i) => {
      const x0 = L + (iw * i) / 4, x1 = L + (iw * (i + 1)) / 4;
      s += `<rect x="${x0}" y="${T}" width="${x1 - x0}" height="${ih}" fill="${BC[i]}" opacity=".22"/><line x1="${x0}" x2="${x0}" y1="${T}" y2="${T + ih}" stroke="#f1efe6" stroke-opacity=".25" stroke-dasharray="3 5"/>`;
      const lab = W < 560 ? ["Ext. conv.", "Mostly conv.", "Mostly alt.", "Ext. alt."][i] : b;
      s += `<text x="${(x0 + x1) / 2}" y="${T + ih + 24}" text-anchor="middle">${lab}</text>`;
    });
    s += `<text x="${L}" y="20">← Conventional practice</text><text x="${W - R}" y="20" text-anchor="end">Alternative practice →</text>`;
    const pts = Object.keys(data.schools).map((id) => ({ id, st: stats(id) })).filter((p) => p.st.mean != null).sort((a, b) => a.st.mean - b.st.mean);
    if (!pts.length) s += `<text x="${W / 2}" y="${T + ih / 2 + 5}" text-anchor="middle" opacity=".85">${loaded ? "No school has been rated yet." : "Loading…"}</text>`;
    const r = Math.max(7, Math.min(12, iw / 60)), cols = {}, rows = Math.max(1, Math.floor((ih - 8) / (r * 2.2)));
    pts.forEach((p) => {
      const cx = x(p.st.mean), key = Math.round(cx / (r * 2.2));
      const n = (cols[key] = (cols[key] || 0) + 1) - 1;
      const cy = T + ih - r - 4 - (n % rows) * r * 2.2, dx = Math.floor(n / rows) * r * 0.9;
      s += `<g class="pt" data-id="${esc(p.id)}" style="cursor:pointer" tabindex="0" role="link" aria-label="${esc(data.schools[p.id].name)}"><circle cx="${cx + dx}" cy="${cy}" r="${r}" fill="${BC[p.st.band - 1]}" stroke="#f1efe6" stroke-width="2"/><title>${esc(data.schools[p.id].name)}: ${p.st.mean.toFixed(2)} (${BANDS[p.st.band - 1]})</title></g>`;
    });
    svg.innerHTML = s;
  }
  if (svg) {
    const specObs = new ResizeObserver(drawSpec);
    specObs.observe(svg);
    svg.addEventListener("click", (e) => { const g = e.target.closest(".pt"); if (g) location.hash = "s-" + g.dataset.id; });
    svg.addEventListener("keydown", (e) => { const g = e.target.closest(".pt"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); location.hash = "s-" + g.dataset.id; } });
  }

  // ---------- all schools ----------
  const ui = { q: "", band: "", sort: "alt" };
  function renderList() {
    if (!Object.keys(data.schools).length) {
      view.innerHTML = `<div class="empty"><h2 style="font-size:28px">No schools yet</h2><p>Add a school, then invite its founder, facilitators, parents and students to rate it.</p>${linkBtn("#add", "Add a school", "pri")}</div>`;
      return;
    }
    view.innerHTML = `<h2 style="font-size:34px">All schools</h2>
     <div class="bar"><input id="q" type="search" placeholder="Search by name, place or philosophy" aria-label="Search schools" value="${esc(ui.q)}">
      <select id="fband" aria-label="Filter by band"><option value="">All bands</option>${BANDS.map((b, i) => `<option value="${i + 1}">${b}</option>`).join("")}<option value="0">Not yet rated</option></select>
      <select id="sort" aria-label="Sort"><option value="alt">Most alternative first</option><option value="conv">Most conventional first</option><option value="name">Name A–Z</option><option value="div">Most disagreement first</option><option value="new">Recently updated</option></select></div>
     <div class="grid" id="list"></div>`;
    $("fband").value = ui.band; $("sort").value = ui.sort;
    const draw = () => {
      ui.q = $("q").value; ui.band = $("fband").value; ui.sort = $("sort").value;
      const q = ui.q.trim().toLowerCase();
      let rows = Object.entries(data.schools).map(([id, s]) => ({ id, s, st: stats(id) }));
      if (q) rows = rows.filter((r) => [r.s.name, r.s.place, r.s.origin, r.s.board].join(" ").toLowerCase().includes(q));
      if (ui.band !== "") rows = rows.filter((r) => (ui.band === "0" ? r.st.band == null : String(r.st.band) === ui.band));
      const m = (r) => r.st.mean ?? -1;
      const sorts = { alt: (a, b) => m(b) - m(a), conv: (a, b) => (a.st.mean ?? 9) - (b.st.mean ?? 9), div: (a, b) => b.st.div - a.st.div, new: (a, b) => b.st.upd - a.st.upd, name: (a, b) => String(a.s.name).localeCompare(String(b.s.name)) };
      rows.sort(sorts[ui.sort]);
      $("list").innerHTML = rows.map(({ id, s, st }) => `<button class="card" data-id="${esc(id)}">
        <h3>${esc(s.name)}</h3><div class="meta">${esc([s.place, s.founded ? "est. " + s.founded : ""].filter(Boolean).join(" · "))}</div>
        <div class="mini" aria-hidden="true">${st.per.map((p) => `<span style="height:${p.mean ? (p.mean / 4) * 100 : 4}%;background:${p.mean ? BC[Math.round(p.mean) - 1] : "var(--line)"}"></span>`).join("")}</div>
        ${st.band ? `<span class="pill" style="background:${BC[st.band - 1]}">${BANDS[st.band - 1]} · ${st.mean.toFixed(2)}</span>` : '<span class="meta">Not yet rated</span>'}
        <div class="meta" style="margin-top:8px">${plural(st.rs.length, "rating")}${st.div ? ` · <span class="flag">${plural(st.div, "practice")} with split views</span>` : ""}</div></button>`).join("") || "<p>No schools match.</p>";
    };
    ["q", "fband", "sort"].forEach((i) => $(i).addEventListener("input", draw));
    $("list").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) location.hash = "s-" + c.dataset.id; });
    draw();
  }

  // ---------- pick a school to rate ----------
  function renderPick() {
    view.innerHTML = `<div class="form"><h2>Add a rating for a school</h2><p>Find the school, then rate it from where you stand: as a founder, facilitator, parent, student or someone else.</p>
     <div class="fld"><label for="pq">School name or place</label><input id="pq" type="search" autocomplete="off"></div>
     <div class="pick" id="plist"></div><p class="meta" style="margin-top:16px">Can't find it? <a href="#add">Add the school first</a>.</p></div>`;
    const draw = () => {
      const q = $("pq").value.trim().toLowerCase();
      const rows = Object.entries(data.schools).filter(([, s]) => !q || [s.name, s.place].join(" ").toLowerCase().includes(q)).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
      $("plist").innerHTML = rows.map(([id, s]) => `<button data-id="${esc(id)}"><span><b>${esc(s.name)}</b><br><span class="meta">${esc(s.place || "")}</span></span><span class="meta">${plural(stats(id).rs.length, "rating")}</span></button>`).join("") || `<p class="meta">${loaded ? "No school matches." : "Loading…"}</p>`;
    };
    $("pq").addEventListener("input", draw);
    $("plist").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) location.hash = "rate-" + b.dataset.id; });
    draw();
    $("pq").focus();
  }

  // ---------- one school ----------
  function renderSchool(sid) {
    const s = data.schools[sid];
    if (!s) { view.innerHTML = loaded ? '<p>That school is not in the register. <a href="#schools">See all schools</a>.</p>' : "<p>Loading…</p>"; return; }
    const st = stats(sid);
    const myHere = mine().filter((m) => m.sid === sid && data.ratings[m.id]);
    let rows = "", lastDim = "";
    st.per.forEach((p) => {
      if (p.it.dim !== lastDim) { lastDim = p.it.dim; rows += `<tr class="dim"><td colspan="3">${esc(p.it.dim)}</td></tr>`; }
      const raters = st.rs.filter((r) => r.r?.[p.it.k]);
      const dots = raters.map((r, i) => {
        const val = r.r[p.it.k], same = raters.filter((o) => o.r[p.it.k] === val), k = same.indexOf(r);
        return `<span class="dot" style="left:calc(${((val - 0.5) / 4) * 100}% + ${k * 12 - 6 * (same.length - 1)}px);background:${ROLE_COLOURS[r.role] || "#555"}" title="${esc(whoLabel(r))}: ${BANDS[val - 1]}">${ROLE_INITIALS[r.role] || "?"}</span>`;
      }).join("");
      const rng = p.v.length > 1 ? `<span class="rng" style="left:${((Math.min(...p.v) - 0.5) / 4) * 100}%;width:${((Math.max(...p.v) - Math.min(...p.v)) / 4) * 100}%"></span>` : "";
      rows += `<tr><td><b>${esc(p.it.n)}</b>${p.it.el ? `<div class="meta">${esc(p.it.el)}</div>` : ""}</td>
        <td style="width:55%"><div class="track">${BC.map((c) => `<span class="zone" style="background:${c}"></span>`).join("")}${rng}${dots}</div><div class="ends"><span>${esc(p.it.lo)}</span><span>${esc(p.it.hi)}</span></div></td>
        <td style="white-space:nowrap">${p.mean ? p.mean.toFixed(1) : "–"}${p.spread >= 2 ? ' <span class="flag" title="Ratings differ by 2 or more points">split</span>' : ""}</td></tr>`;
    });
    const mgTot = Object.values(st.mg).reduce((a, b) => a + b, 0);
    const notes = st.rs.flatMap((r) => Object.entries(r.notes || {}).map(([k, t]) => ({ r, k, t })));
    view.innerHTML = `<div class="dhead"><div><a href="#schools">← All schools</a><h2 style="margin-top:8px">${esc(s.name)}</h2><div class="meta">${esc([s.place, s.founded ? "est. " + s.founded : "", s.board, s.origin].filter(Boolean).join(" · "))}</div></div>
      <div class="acts">${myHere.map((m, i) => linkBtn(`#edit-rating-${m.id}-${m.token}`, myHere.length > 1 ? `Edit my rating ${i + 1}` : "Edit my rating")).join("")}${linkBtn("#rate-" + sid, myHere.length ? "Add another rating" : "Add a rating", "pri")}${linkBtn("#edit-" + sid, "Edit school details", "sm")}</div></div>
     <div class="facts"><div><span class="meta">Placement</span><b>${st.band ? BANDS[st.band - 1] : "Not rated yet"}</b></div><div><span class="meta">Average (1–4)</span><b>${st.mean ? st.mean.toFixed(2) : "–"}</b></div><div><span class="meta">Ratings</span><b>${st.rs.length}</b></div><div><span class="meta">Practices with split views</span><b>${st.div}</b></div></div>
     ${st.rs.length ? `<div class="legend">${ROLES.map((r) => `<span><i style="background:${ROLE_COLOURS[r]}">${ROLE_INITIALS[r]}</i>${r}</span>`).join("")}</div>
     <div class="scroll"><table class="m"><thead><tr><th>Practice</th><th>Where each rating places it</th><th>Avg</th></tr></thead><tbody>${rows}</tbody></table></div>
     <div class="two"><div><h3 style="font-size:24px;margin-bottom:10px">Who rated</h3><div class="who">${st.rs.map((r) => `<span style="background:${ROLE_COLOURS[r.role] || "#555"}">${esc(whoLabel(r))}</span>`).join("")}</div>
       <h3 style="font-size:24px;margin:28px 0 10px">Management model</h3>${mgTot ? MGMT.map(([m]) => `<div class="hbar"><span>${m}</span><div style="width:${st.mg[m] ? (st.mg[m] / mgTot) * 100 + "%" : "2px;background:var(--line)"}"></div><span>${st.mg[m] || 0}</span></div>`).join("") : '<p class="meta">No answers yet.</p>'}</div>
      <div><h3 style="font-size:24px;margin-bottom:10px">Examples given</h3>${notes.length ? notes.map((n) => `<div class="note"><div class="meta">${esc(whoLabel(n.r))} · ${esc(ITEMS.find((i) => i.k === n.k)?.n || n.k)}</div>${esc(n.t)}</div>`).join("") : '<p class="meta">No examples yet.</p>'}</div></div>`
      : `<div class="empty"><p>No one has rated this school yet.</p>${linkBtn("#rate-" + sid, "Add the first rating", "pri")}</div>`}`;
  }

  // ---------- add or edit a school ----------
  function schoolForm(sid) {
    const s = sid ? data.schools[sid] : {};
    return `<div class="fld"><label for="f-name">School name *</label><input id="f-name" required maxlength="${LIMITS.name}" value="${esc(s.name)}" autocomplete="off"></div>
     <div id="sugg"></div>
     <div class="fld"><label for="f-place">City and state</label><input id="f-place" maxlength="${LIMITS.place}" value="${esc(s.place)}"></div>
     <div class="fld"><label for="f-founded">Year founded</label><input id="f-founded" inputmode="numeric" maxlength="4" value="${esc(s.founded)}"></div>
     <div class="fld"><label for="f-board">Board affiliation</label><input id="f-board" maxlength="${LIMITS.board}" placeholder="e.g. CBSE, IGCSE, NIOS, none" value="${esc(s.board)}"></div>
     <div class="fld"><label for="f-origin">Founding philosophy</label><select id="f-origin"><option value=""></option>${ORIGINS.map((o) => `<option ${s.origin === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>`;
  }
  const readSchool = () => ({ name: $("f-name").value, place: $("f-place").value, founded: $("f-founded").value, board: $("f-board").value, origin: $("f-origin").value });
  function similar(name) {
    const n = norm(name);
    if (n.length < 3) return [];
    const words = n.split(" ").filter((w) => w.length >= 4 && !["school", "learning", "centre", "center", "academy", "public", "international"].includes(w));
    return Object.entries(data.schools).filter(([, s]) => {
      const t = norm(s.name);
      return t.includes(n) || n.includes(t) || words.some((w) => t.split(" ").includes(w));
    }).slice(0, 5);
  }

  function renderAdd() {
    view.innerHTML = `<form class="form" id="fs"><h2>Add a school</h2><p>Add the school once. After that, anyone connected to it can add their own rating.</p>${schoolForm(null)}
     <div class="fld"><label for="f-email">Your email *</label><input id="f-email" type="email" required maxlength="${LIMITS.email}" autocomplete="email"><span class="meta">Kept private: only the register's admin sees it. You'll type it again to edit the school's details later.</span></div>
     <p class="err" id="ferr"></p>
     <div class="actions"><button class="btn pri" type="submit">Add school and rate it</button>${linkBtn("#schools", "Cancel")}</div></form>`;
    $("f-name").addEventListener("input", () => {
      const m = similar($("f-name").value);
      $("sugg").innerHTML = m.length ? `<div class="sugg"><b>Already in the register?</b> ${m.map(([id, s]) => `<div style="margin-top:6px"><a href="#s-${esc(id)}">${esc(s.name)}</a>${s.place ? `, ${esc(s.place)}` : ""} · <a href="#rate-${esc(id)}">add a rating to it instead</a></div>`).join("")}</div>` : "";
    });
    $("fs").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      const r = await api.act({ action: "addSchool", ...readSchool(), email: $("f-email").value });
      busy = false;
      if (!r.ok) { $("ferr").textContent = r.error; return; }
      await load();
      location.hash = "rate-" + r.id;
    });
    $("f-name").focus();
  }

  function renderEditSchool(sid) {
    const s = data.schools[sid];
    if (!s) { view.innerHTML = loaded ? "<p>That school is not in the register.</p>" : "<p>Loading…</p>"; return; }
    view.innerHTML = `<form class="form" id="fg"><a href="#s-${esc(sid)}">← ${esc(s.name)}</a><h2 style="margin-top:8px">Edit school details</h2>
     <p>Only the person who added this school can change its details. Type the email they gave when adding it.</p>
     <div class="fld"><label for="g-email">Email used when adding the school</label><input id="g-email" type="email" required autocomplete="email"></div>
     <p class="err" id="gerr"></p><div class="actions"><button class="btn pri" type="submit">Continue</button>${linkBtn("#s-" + sid, "Cancel")}</div>
     <p class="meta">Don't have it? Ask the person who added the school, or the register's admin.</p></form>`;
    $("fg").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("g-email").value;
      const r = await api.act({ action: "checkSchoolEmail", id: sid, email });
      if (!r.ok) { $("gerr").textContent = r.error; return; }
      view.innerHTML = `<form class="form" id="fe"><a href="#s-${esc(sid)}">← ${esc(s.name)}</a><h2 style="margin-top:8px">Edit school details</h2>${schoolForm(sid)}
       <p class="err" id="ferr"></p><div class="actions"><button class="btn pri" type="submit">Save details</button>${linkBtn("#s-" + sid, "Cancel")}</div></form>`;
      $("fe").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const r2 = await api.act({ action: "editSchool", id: sid, email, ...readSchool() });
        if (!r2.ok) { $("ferr").textContent = r2.error; return; }
        await load();
        location.hash = "s-" + sid;
      });
    });
    $("g-email").focus();
  }

  // ---------- rate a school ----------
  function renderRate(sid, existing) {
    const s = data.schools[sid];
    if (!s) { view.innerHTML = loaded ? "<p>That school is not in the register.</p>" : "<p>Loading…</p>"; return; }
    const cur = existing || { r: {}, notes: {} };
    view.innerHTML = `<form class="form" id="fr"><a href="#s-${esc(sid)}">← ${esc(s.name)}</a><h2 style="margin-top:8px">${existing ? "Edit your rating of" : "Rate"} ${esc(s.name)}</h2>
     <p>For each practice, choose what actually happens at this school, not what it aims for. Ratings are public: anyone with the link can see them.</p>
     <fieldset class="fld"><legend>Your role at this school *</legend><div class="roles">${ROLES.map((r) => `<label class="chip"><input type="radio" name="role" value="${r}" ${cur.role === r ? "checked" : ""}>${r}</label>`).join("")}</div></fieldset>
     <div class="fld" id="oth" ${cur.role === "Other" ? "" : "hidden"}><label for="f-roleOther">Describe your role *</label><input id="f-roleOther" maxlength="${LIMITS.roleOther}" placeholder="e.g. alumnus, board member, visiting researcher" value="${esc(cur.roleOther)}"></div>
     <div class="fld"><label for="f-person">Name or initials (optional)</label><input id="f-person" maxlength="${LIMITS.person}" value="${esc(cur.person)}"><span class="meta" id="phint">Shown publicly next to your rating. Leave blank to show only your role.</span></div>
     ${ITEMS.map((it, i) => `${i === 0 || ITEMS[i - 1].dim !== it.dim ? `<h3 class="grp">${esc(it.dim)}</h3>` : ""}<fieldset class="item"><legend>${esc(it.n)}</legend>
      <div class="opts">${[it.lo, `In between, nearer “${it.lo}”`, `In between, nearer “${it.hi}”`, it.hi].map((t, i) => `<label class="opt${i === 1 || i === 2 ? " mid" : ""}" style="--c:${BC[i]}"><input type="radio" name="r-${it.k}" value="${i + 1}" ${cur.r?.[it.k] === i + 1 ? "checked" : ""}><b>${i + 1} · ${BANDS[i]}</b><span>${esc(t)}</span></label>`).join("")}</div>
      <textarea id="n-${it.k}" placeholder="Optional: an example from this school" aria-label="Example for ${esc(it.n)}" maxlength="${LIMITS.note}">${esc(cur.notes?.[it.k])}</textarea></fieldset>`).join("")}
     <h3 class="grp">How the school is run</h3><fieldset class="item"><legend>Management model</legend><div class="path">Which comes closest to how the school is run? (Bush &amp; Glover, 2002)</div>
      <div class="opts mg">${MGMT.map(([m, d]) => `<label class="opt" style="--c:var(--b3)"><input type="radio" name="mgmt" value="${m}" ${cur.mgmt === m ? "checked" : ""}><b>${m}</b><span>${d}</span></label>`).join("")}</div></fieldset>
     <p class="err" id="ferr"></p>
     <div class="actions"><button class="btn pri" type="submit">${existing ? "Save changes" : "Save my rating"}</button>${existing ? '<button class="btn danger" type="button" id="del">Remove my rating</button>' : ""}${linkBtn("#s-" + sid, "Cancel")}<span class="meta" id="cnt"></span></div></form>`;
    const f = $("fr");
    const sync = () => {
      const role = f.querySelector('input[name="role"]:checked')?.value;
      $("oth").hidden = role !== "Other";
      $("phint").textContent = role === "Student" ? "Students: please use initials only, not your full name. Shown publicly." : "Shown publicly next to your rating. Leave blank to show only your role.";
      $("cnt").textContent = `${ITEMS.filter((it) => f.querySelector(`input[name="r-${it.k}"]:checked`)).length} of 9 rated`;
    };
    f.addEventListener("change", sync);
    sync();
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const r = {}, notes = {};
      ITEMS.forEach((it) => { const c = f.querySelector(`input[name="r-${it.k}"]:checked`); if (c) r[it.k] = +c.value; const t = $("n-" + it.k).value.trim(); if (t) notes[it.k] = t; });
      const msg = { role: f.querySelector('input[name="role"]:checked')?.value || "", roleOther: $("f-roleOther").value, person: $("f-person").value, r, notes, mgmt: f.querySelector('input[name="mgmt"]:checked')?.value || "" };
      busy = true;
      const res = existing ? await api.act({ action: "editRating", id: existing.id, token: existing.token, ...msg }) : await api.act({ action: "addRating", schoolId: sid, ...msg });
      busy = false;
      if (!res.ok) { $("ferr").textContent = res.error; return; }
      const id = existing ? existing.id : res.id, token = existing ? existing.token : res.token;
      remember({ id, token, sid });
      await load();
      if (existing) location.hash = "s-" + sid;
      else renderDone(sid, id, token);
    });
    const del = $("del");
    if (del) del.addEventListener("click", async () => {
      if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Click again to remove"; return; }
      const res = await api.act({ action: "deleteRating", id: existing.id, token: existing.token });
      if (!res.ok) { $("ferr").textContent = res.error; return; }
      forget(existing.id);
      await load();
      location.hash = "s-" + sid;
    });
  }

  function renderDone(sid, id, token) {
    const link = api.editLink(id, token), s = data.schools[sid];
    try { history.replaceState(null, "", "#saved"); } catch {}
    hold = true;
    view.innerHTML = `<div class="form"><div class="done"><h2 style="font-size:30px">Rating saved</h2>
      <p>This browser will remember it, so you can edit it from the school's page. To edit from another phone or laptop, keep this private link. Anyone who has it can change or remove your rating.</p>
      <div class="linkbox"><input id="elink" readonly value="${esc(link)}" aria-label="Your private edit link"><button class="btn" id="copy" type="button">Copy link</button>
      <a class="btn" href="mailto:?subject=${encodeURIComponent("My rating of " + (s?.name || "a school"))}&body=${encodeURIComponent("Private link to edit my rating: " + link)}">Email it to myself</a></div><p class="okmsg" id="copied"></p></div>
      <div class="acts">${linkBtn("#s-" + sid, "See the school's results", "pri")}${linkBtn("#rate-" + sid, "Add another rating for this school")}</div></div>`;
    $("copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(link); $("copied").textContent = "Copied."; } catch { $("elink").select(); $("copied").textContent = "Select the link and copy it."; }
    });
  }

  async function openEditLink(id, token) {
    view.innerHTML = "<p>Opening your rating…</p>";
    const r = await api.act({ action: "getRating", id, token });
    if (!r.ok) { view.innerHTML = `<p class="err">${esc(r.error)}</p><p><a href="#schools">See all schools</a></p>`; return; }
    remember({ id, token, sid: r.rating.schoolId });
    renderRate(r.rating.schoolId, { ...r.rating, id, token });
  }

  // ---------- about ----------
  function renderAbout() {
    view.innerHTML = `<div class="about"><h2>About the scale</h2>
     <p>The framework comes from Elizabeth Jacob's doctoral study of 17 alternative schools in India (University of Kerala). She expanded Mary Anne Raywid's 1980 continuum, which runs from conventional to alternative practice. Jacob placed each school in one of four bands, using interviews with facilitators, students, parents, administrators and founders.</p>
     <h3>What is rated</h3>
     <div class="scroll"><table><thead><tr><th>Group</th><th>Practice</th><th>Extreme conventional</th><th>Extreme alternative</th></tr></thead><tbody>${ITEMS.map((it) => `<tr><td>${it.dim}</td><td>${it.n}</td><td>${it.lo}</td><td>${it.hi}</td></tr>`).join("")}</tbody></table></div>
     <p class="meta">The thesis groups Academics and Assessment as elements of Teaching-learning, and places "Assessment schedule" under Learning Experiences. Here Assessment is its own group, holding all three assessment practices. This is an editorial grouping, not the author's.</p>
     <h3>Management model</h3>
     <p>Jacob also looked at each school's management model, using Bush and Glover's (2002) typology of six models. She found that schools showing a collegial model were mostly in the "mostly alternative" band. The one exception served children from economically disadvantaged communities. Raters choose the model closest to how their school is run. The descriptions are short summaries, not the original authors' wording.</p>
     <h3>How placement is worked out here</h3>
     <p>Every practice is rated from 1 to 4. A school's position is the average across all its ratings and all their rated practices, rounded to the nearest band. Jacob did not use numeric cut-offs; she classified schools qualitatively. Treat the band here as a rough guide, not her method. Raywid noted that most alternative schools depart from convention in only a few areas, so the per-practice profile tells you more than the single average.</p>
     <h3>Limits of self-reporting</h3>
     <p>Jacob's study set out to test whether schools that call themselves "alternative" really are. A self-assessment cannot settle that question by itself, and this register does not check who is rating. Ratings from different roles at the same school are shown side by side. A spread of two or more points on any practice is flagged, because it means people experience the school differently.</p>
     <h3>Source</h3><p>${esc(CITATION).replace("Educational process, learning experiences and management model: A qualitative analysis of alternative schools in India", "<i>Educational process, learning experiences and management model: A qualitative analysis of alternative schools in India</i>")}</p>
     <p class="meta">Raywid (1980, 1990) and Bush and Glover (2002) as cited in Jacob (2020).</p></div>`;
  }

  // ---------- admin ----------
  let tab = "schools";
  async function renderAdmin() {
    if (!api.hasKey() || !loaded) {
      view.innerHTML = `<form class="form" id="fk"><h2>Admin sign-in</h2><div class="fld"><label for="k">Admin password</label><input id="k" type="password" autocomplete="current-password" required></div><p class="err" id="kerr"></p><div class="actions"><button class="btn pri" type="submit">Open admin</button></div></form>`;
      $("fk").addEventListener("submit", async (e) => {
        e.preventDefault();
        api.setKey($("k").value);
        if (await load()) renderAdmin();
        else { $("kerr").textContent = $("status").textContent; setStatus(""); api.clearKey(); }
      });
      return;
    }
    const S = Object.entries(data.schools).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
    const R = Object.entries(data.ratings).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0));
    const sname = (id) => data.schools[id]?.name || "(removed)";
    const date = (t) => (t ? new Date(t).toLocaleDateString() : "");
    const body = {
      schools: () => `<div class="scroll"><table class="adm"><thead><tr><th>School</th><th>Place</th><th>Added by (email)</th><th>Ratings</th><th>Updated</th><th></th></tr></thead><tbody>${S.map(([id, s]) => `<tr class="${s.hidden ? "hid" : ""}"><td><b>${esc(s.name)}</b>${s.hidden ? " <span class='meta'>(hidden)</span>" : ""}</td><td>${esc(s.place)}</td><td>${esc(s.email)}</td><td>${stats(id).rs.length}</td><td>${date(s.updated)}</td>
        <td><button class="btn sm" data-edit="${esc(id)}">Edit</button><button class="btn sm" data-hide-school="${esc(id)}" data-v="${s.hidden ? 0 : 1}">${s.hidden ? "Unhide" : "Hide"}</button></td></tr>`).join("") || '<tr><td colspan="6">No schools yet.</td></tr>'}</tbody></table></div><div id="editbox"></div>`,
      ratings: () => `<div class="scroll"><table class="adm"><thead><tr><th>School</th><th>Who</th><th>Ratings (1–4)</th><th>Model</th><th>Updated</th><th></th></tr></thead><tbody>${R.map(([id, r]) => `<tr class="${r.hidden ? "hid" : ""}"><td>${esc(sname(r.schoolId))}</td><td>${esc(whoLabel(r))}${r.hidden ? " <span class='meta'>(hidden)</span>" : ""}</td><td style="white-space:nowrap">${ITEMS.map((it) => r.r?.[it.k] || "–").join(" ")}</td><td>${esc(r.mgmt)}</td><td>${date(r.updated)}</td>
        <td><button class="btn sm" data-hide-rating="${esc(id)}" data-v="${r.hidden ? 0 : 1}">${r.hidden ? "Unhide" : "Hide"}</button><button class="btn sm danger" data-del="${esc(id)}">Delete</button></td></tr>`).join("") || '<tr><td colspan="6">No ratings yet.</td></tr>'}</tbody></table></div>`,
      merge: () => `<div class="box"><h3 style="font-size:22px">Merge duplicate schools</h3><p>All ratings of the first school move to the second, and the first school is removed. This can't be undone.</p>
        <div class="fld"><label for="m-from">Move ratings from (this one is removed)</label><select id="m-from">${S.map(([id, s]) => `<option value="${esc(id)}">${esc(s.name)} · ${esc(s.place)} · ${stats(id).rs.length}</option>`).join("")}</select></div>
        <div class="fld"><label for="m-into">Into</label><select id="m-into">${S.map(([id, s]) => `<option value="${esc(id)}">${esc(s.name)} · ${esc(s.place)} · ${stats(id).rs.length}</option>`).join("")}</select></div>
        <button class="btn pri" id="merge">Merge</button> <span id="merr" class="err"></span></div>`,
      export: () => `<div class="box"><h3 style="font-size:22px">Download everything</h3><p>Includes hidden entries (marked in a column) and the private emails of the people who added each school.</p>
        <div class="acts"><button class="btn pri" data-csv="schools">Schools CSV</button><button class="btn pri" data-csv="ratings">Ratings CSV</button><button class="btn" data-copy="schools">Copy schools CSV</button><button class="btn" data-copy="ratings">Copy ratings CSV</button></div><p class="okmsg" id="xmsg"></p></div>`,
    };
    view.innerHTML = `<p class="meta">${plural(S.length, "school")} · ${plural(R.length, "rating")} · Hidden entries stay here but disappear from the public site.</p>
     <div class="tabs">${["schools", "ratings", "merge", "export"].map((t) => `<button class="btn ${tab === t ? "on" : ""}" data-tab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}<button class="btn" id="out">Sign out</button></div>
     <div id="abody">${body[tab]()}</div><p class="err" id="aerr"></p>`;
  }

  function csv(kind) {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const iso = (t) => (t ? new Date(t).toISOString() : "");
    if (kind === "schools") {
      const head = ["school_id", "name", "place", "founded", "board", "founding_philosophy", "added_by_email", "hidden", "ratings", "average", "band", "created_utc", "updated_utc"];
      return [head, ...Object.entries(data.schools).map(([id, s]) => { const st = stats(id); return [id, s.name, s.place, s.founded, s.board, s.origin, s.email, s.hidden ? "yes" : "", st.rs.length, st.mean?.toFixed(2) ?? "", st.band ? BANDS[st.band - 1] : "", iso(s.created), iso(s.updated)]; })].map((r) => r.map(q).join(",")).join("\n");
    }
    const head = ["rating_id", "school_id", "school_name", "role", "role_other", "name_or_initials", ...ITEMS.map((i) => i.k), "average", "management_model", ...ITEMS.map((i) => "example_" + i.k), "hidden", "created_utc", "updated_utc"];
    return [head, ...Object.entries(data.ratings).map(([id, r]) => {
      const v = ITEMS.map((i) => r.r?.[i.k] ?? ""), n = v.filter((x) => x !== "");
      return [id, r.schoolId, data.schools[r.schoolId]?.name || "", r.role, r.roleOther, r.person, ...v, n.length ? (n.reduce((a, b) => a + b, 0) / n.length).toFixed(2) : "", r.mgmt, ...ITEMS.map((i) => r.notes?.[i.k] || ""), r.hidden ? "yes" : "", iso(r.created), iso(r.updated)];
    })].map((r) => r.map(q).join(",")).join("\n");
  }

  if (mode === "admin") {
    view.addEventListener("click", async (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      const act = async (msg) => { const r = await api.act(msg); if (!r.ok) { $("aerr").textContent = r.error; return false; } await load(); renderAdmin(); return true; };
      if (t.dataset.tab) { tab = t.dataset.tab; renderAdmin(); }
      else if (t.id === "out") { api.clearKey(); loaded = false; renderAdmin(); }
      else if (t.dataset.hideSchool) act({ action: "hideSchool", id: t.dataset.hideSchool, hidden: t.dataset.v === "1" });
      else if (t.dataset.hideRating) act({ action: "hideRating", id: t.dataset.hideRating, hidden: t.dataset.v === "1" });
      else if (t.dataset.del) {
        if (t.dataset.sure !== "1") { t.dataset.sure = "1"; t.textContent = "Click again"; return; }
        act({ action: "deleteRating", id: t.dataset.del });
      } else if (t.id === "merge") {
        if ($("m-from").value === $("m-into").value) { $("merr").textContent = "Pick two different schools."; return; }
        if (t.dataset.sure !== "1") { t.dataset.sure = "1"; t.textContent = "Click again to merge"; return; }
        act({ action: "mergeSchools", from: $("m-from").value, into: $("m-into").value });
      } else if (t.dataset.edit) {
        const id = t.dataset.edit, s = data.schools[id];
        $("editbox").innerHTML = `<form class="form box" id="fa"><h3 style="font-size:22px">Edit ${esc(s.name)}</h3>${schoolForm(id)}<div class="fld"><label for="f-email2">Email of the person who added it</label><input id="f-email2" type="email" value="${esc(s.email)}"></div><p class="err" id="ferr"></p><div class="actions"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" id="cx">Cancel</button></div></form>`;
        $("fa").scrollIntoView({ block: "start" });
        $("cx").onclick = () => { $("editbox").innerHTML = ""; };
        $("fa").onsubmit = async (ev) => { ev.preventDefault(); const r = await api.act({ action: "editSchool", id, ...readSchool(), newEmail: $("f-email2").value }); if (!r.ok) { $("ferr").textContent = r.error; return; } await load(); renderAdmin(); };
      } else if (t.dataset.csv) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["﻿" + csv(t.dataset.csv)], { type: "text/csv" }));
        a.download = `alternative-schools-${t.dataset.csv}-${new Date().toLocaleDateString("en-CA")}.csv`;
        document.body.append(a); a.click(); a.remove();
      } else if (t.dataset.copy) {
        try { await navigator.clipboard.writeText(csv(t.dataset.copy)); $("xmsg").textContent = "Copied. Paste into a spreadsheet."; } catch { $("xmsg").textContent = "Copying was blocked by the browser."; }
      }
    });
  }

  // ---------- routing ----------
  const formView = () => /^(add|rate-|edit-)/.test(location.hash.slice(1));
  function route() {
    if (mode === "admin") return renderAdmin();
    const h = location.hash.slice(1) || "schools";
    let nav = "schools", m;
    if ((m = h.match(/^edit-rating-([a-z0-9]+)-([a-z0-9]+)$/))) openEditLink(m[1], m[2]);
    else if (h.startsWith("edit-")) renderEditSchool(h.slice(5));
    else if (h.startsWith("rate-")) renderRate(h.slice(5));
    else if (h === "rate") renderPick();
    else if (h === "add") renderAdd();
    else if (h.startsWith("s-")) renderSchool(h.slice(2));
    else if (h === "about") { nav = "about"; renderAbout(); }
    else renderList();
    ["schools", "about"].forEach((n) => $("nav-" + n)?.classList.toggle("on", n === nav && (h === "schools" || h === "about" || h === "")));
  }
  window.addEventListener("hashchange", () => { hold = false; route(); if (location.hash.length > 1) $("status").scrollIntoView({ block: "start" }); });

  (async () => {
    if (mode === "admin" && !api.hasKey()) { route(); return; }
    route();
    await load();
    route();
    if (mode !== "admin") {
      const poll = setInterval(async () => { if (document.visibilityState === "visible" && !formView() && !busy && !hold && (await load())) route(); }, 30000);
      window.__astPoll = poll;
    }
  })();
  return { refresh: async () => { if (mode !== "admin" || api.hasKey()) await load(); route(); } };
}
