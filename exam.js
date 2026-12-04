// Lab manuals (ortho, neuro) and red flags / contraindications. Same data as the iPhone app (exam.json, safety.json).
"use strict";
const X = { books: [], safety: null, topic: new Map() };
function examLoad(exam, safety) {
  X.books = exam.books; X.safety = safety;
  for (const b of X.books) for (const g of b.groups) for (const t of g.topics) X.topic.set(t.id, { t, b, g });
}
// lab manual sections shown with the matching body region colour
const XREGION = { "o-cervical": "Neck and upper back", "o-thoracic": "Neck and upper back", "o-plexus": "Neck and upper back",
  "o-lumbar": "Low back", "o-shoulder": "Shoulder", "o-elbow": "Elbow, wrist and hand", "o-wrist": "Elbow, wrist and hand",
  "o-hip": "Hip and thigh", "o-knee": "Knee", "o-ankle": "Lower leg, ankle and foot" };
const LV_COLOR = { A: "X", B: "M", C: "B", D: "N" };
function examTopicsFor(pid) { const out = []; for (const { t, b } of X.topic.values()) if (t.protocols.includes(pid)) out.push({ t, b }); return out; }
function therapyFor(key) {
  if (!X.safety) return null;
  if (X.safety.manipulation.keys.includes(key)) return "manip";
  const t = X.safety.therapies.find((x) => x.keys.includes(key)); return t ? t.id : null;
}
function examSearch(q) {
  const s = q.trim().toLowerCase(); if (s.length < 3) return [];
  const out = [];
  for (const { t, b } of X.topic.values()) {
    if (t.title.toLowerCase().includes(s)) { out.push({ t, b, test: null }); continue; }
    for (const x of t.tests) if (x.name.toLowerCase().includes(s) || (x.aka || "").toLowerCase().includes(s)) out.push({ t, b, test: x.name });
  }
  return out.slice(0, 12);
}
const ul = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
const ol = (a) => `<ol>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;

function blockHTML(bk) {
  let h = `<div class="xblock">`;
  if (bk.heading) h += `<h4>${esc(bk.heading)}</h4>`;
  if (bk.text) h += `<p>${esc(bk.text)}</p>`;
  if (bk.bullets) h += ul(bk.bullets);
  if (bk.steps) h += ol(bk.steps);
  if (bk.table) h += `<table class="xtable"><thead><tr>${bk.table.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${bk.table.rows.map((r) => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join("")}</tr>`).join("")}</tbody></table>`;
  return h + `</div>`;
}
function testHTML(x) {
  let h = `<div class="xtest"><div class="xt-h"><b>${esc(x.name)}</b>${x.aka ? `<span class="aka">Also called ${esc(x.aka)}</span>` : ""}${x.video ? `<a class="vid sm" href="${esc(x.video)}" target="_blank" rel="noopener">▶ Video</a>` : ""}</div>`;
  if (x.steps) h += x.steps.length > 1 ? ol(x.steps) : `<p>${esc(x.steps[0])}</p>`;
  const row = (k, v, c) => `<div class="xf"><span class="mini ${c}">${k}</span><span>${esc(v)}</span></div>`;
  if (x.positive) h += row("Positive", x.positive, "X");
  if (x.normal) h += row("Normal", x.normal, "S");
  if (x.abnormal) h += row("Abnormal", x.abnormal, "X");
  if (x.also) h += `<div class="xnote">${esc(x.also)}</div>`;
  if (x.note) h += `<div class="xnote">${esc(x.note)}</div>`;
  return h + `</div>`;
}
function testsCopy(t) {
  return [`${t.title}: special tests`, ...t.tests.map((x) => { const p = x.positive || x.abnormal || ""; return `- ${x.name}: ___${p ? ` (positive: ${p})` : ""}`; })].join("\n");
}

// ---------- lab manual page: topic list on the left, the topic on the right ----------
function renderExam() {
  setRegion(null);
  const b = X.books.find((x) => x.id === S.book) || X.books[0];
  const picked = X.topic.get(S.topic)?.b === b ? X.topic.get(S.topic) : null;
  if (picked) S.xgroup = picked.g.id;
  const grp = b.groups.find((g) => g.id === S.xgroup) || null;
  if (!picked && !grp && !(S.xq || "").trim()) return renderExamTiles(b);
  const sel = picked ? picked.t : (grp || b.groups[0]).topics[0];
  const f = (S.xq || "").trim().toLowerCase();
  const match = (t) => !f || t.title.toLowerCase().includes(f) || t.tests.some((x) => x.name.toLowerCase().includes(f) || (x.aka || "").toLowerCase().includes(f));
  let h = `<section class="libhero xhero wrap"><h1 class="disp">${esc(b.title)}</h1><p>${b.id === "ortho" ? "Every condition and special test from your orthopedics lab: what it is, how it presents and what a positive test looks like." : "Every exam from your neurology lab: nerve roots, cord syndromes, entrapments, cranial nerves and coordination, with how to do each test."}</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(b.source)}</div>
  <div class="chips" role="group" aria-label="Choose a region"><button class="chip" data-xgroup="" type="button">‹ All regions</button>${b.groups.map((g) => { const c = XREGION[g.id] ? regionOf(XREGION[g.id])[2] : ""; return `<button class="chip" data-xgroup="${g.id}" aria-pressed="${grp && grp.id === g.id}" type="button">${c ? `<span class="cdot" style="background:${c}"></span>` : ""}${esc(g.title)}</button>`; }).join("")}</div></section>`;
  h += `<div class="wrap xwork"><aside class="xside"><input class="xfilter" id="xq" type="search" placeholder="Filter, e.g. Spurling" value="${esc(S.xq || "")}" aria-label="Filter topics and tests">`;
  for (const g of b.groups) {
    if (grp && g.id !== grp.id && !f) continue;
    const list = g.topics.filter(match); if (!list.length) continue;
    h += `<div class="xg">${esc(g.title)}</div>${list.map((t) => `<button class="xlink" data-topic="${t.id}" aria-current="${t.id === sel.id}" type="button">${esc(t.title)}${t.refer ? `<span class="refer">Refer</span>` : ""}${t.tests.some((x) => x.video) ? `<span class="vdot" title="Has class videos">▶</span>` : ""}</button>`).join("")}`;
  }
  h += `</aside><article class="xmain">${topicHTML(sel, b)}</article></div>`;
  $("#view").innerHTML = h;
  if (S.xfocus) { const q = $("#xq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); S.xfocus = false; }
}
// landing: one tile per region, like the home page
const TILE_SHADE = { "o-thoracic": "#7C8CFF", "o-plexus": "#8FD3FF", "o-wrist": "#FFA8CE" };
const NEURO_TILE = ["#4DA3FF", "#22C3E6", "#B98CFF", "#FF7EB6", "#3DDC84", "#FFD60A", "#FF7A2E"];
function renderExamTiles(b) {
  let h = `<section class="libhero xhero wrap"><h1 class="disp">${esc(b.title)}</h1><p>${b.id === "ortho" ? "Pick a region to see its conditions and special tests." : "Pick a section to see its exams."}</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(b.source)}</div></section>`;
  h += `<section class="sect wrap" style="padding-top:28px;padding-bottom:96px"><div class="tilegrid">${b.groups.map((g, i) => {
    const c = TILE_SHADE[g.id] || (XREGION[g.id] ? regionOf(XREGION[g.id])[2] : NEURO_TILE[i % NEURO_TILE.length]);
    return `<button class="rtile" style="background:${c}" data-xgroup="${g.id}" type="button"><span class="n"></span><span class="t">${esc(g.title)}</span></button>`;
  }).join("")}</div></section>`;
  $("#view").innerHTML = h;
}
function topicHTML(t, b) {
  const g = X.topic.get(t.id).g;
  let h = `<div class="eyebrow">${esc(g.title)}</div><h2 class="disp xtitle">${esc(t.title)}</h2>${t.aka ? `<p class="xaka">Also called ${esc(t.aka)}</p>` : ""}`;
  if (g.intro && g.topics[0].id === t.id) h += `<p class="xintro">${esc(g.intro)}</p>`;
  if (t.refer) h += `<div class="xrefer"><b>Refer</b>${esc(t.refer)}</div>`;
  h += t.blocks.map(blockHTML).join("");
  if (t.source) h += `<div class="srcline note"><span class="schooltag">Parker University</span> ${esc(t.source)}</div>`;
  if (t.tests.length) h += `<div class="xtests-h"><div class="eyebrow">${b.id === "ortho" ? "Special tests" : "Exam"}</div>${copyBtn(testsCopy(t), "tests").replace(">Copy<", ">Copy tests<")}</div>${t.tests.map(testHTML).join("")}`;
  const plans = t.protocols.map((id) => D.protocols.find((p) => p.id === id)).filter(Boolean);
  if (plans.length) h += `<div class="eyebrow" style="margin-top:28px">Treatment plans</div><div class="group">${plans.map((p) => `<button class="crow" data-id="${p.id}" type="button"><span><div class="nm">${esc(p.name)}</div><div class="sub">${esc(regionOf(p.region)[1])}</div></span><span></span>${chev}</button>`).join("")}</div>`;
  return h;
}

// ---------- red flags ----------
function renderFlags() {
  setRegion(null);
  const s = X.safety;
  if (S.therapy) return renderTherapy();
  let h = `<section class="libhero xhero wrap"><h1 class="disp">Red flags</h1><p>Red flags, yellow flags and the contraindications for each therapy, from your Patient Management lecture and the evidence-informed handouts.</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(s.lecture)}</div></section><div class="wrap" style="padding-bottom:90px">`;
  h += `<section class="sect" style="padding-top:30px"><div class="eyebrow">Before you treat</div><div class="tgrid"><button class="tcard" data-therapy="manip" type="button"><b>Spinal manipulation</b><span>WHO contraindications</span></button>${s.therapies.map((t) => `<button class="tcard" data-therapy="${t.id}" type="button"><b>${esc(t.name)}</b><span>${esc(t.aka || "Absolute, relative, graded A to D")}</span></button>`).join("")}</div></section>`;
  h += `<section class="sect"><div class="eyebrow">Definitions</div><div class="defs">${s.definitions.map((d) => `<div class="def ${d.term === "Red flags" ? "red" : d.term === "Yellow flags" ? "yellow" : ""}"><h3>${esc(d.term)}</h3><p>${esc(d.text)}</p>${ul(d.bullets)}</div>`).join("")}</div><p class="xintro" style="margin-top:18px"><i>${esc(s.takeaway)}</i></p></section>`;
  const refer = [...X.topic.values()].filter(({ t }) => t.refer);
  h += `<section class="sect"><div class="eyebrow">Refer: from your lab manuals</div><div class="group">${refer.map(({ t, b }) => `<button class="crow" data-topic="${t.id}" data-book="${b.id}" type="button"><span><div class="nm">${esc(t.title)}</div><div class="sub">${esc(t.refer)}</div></span><span></span>${chev}</button>`).join("")}</div></section>`;
  h += `<section class="sect"><div class="eyebrow">How the revision grades contraindications</div><div class="levels-key">${s.levels.map((l) => `<div><span class="lv ${l.code}">${l.code}</span><b>${esc(l.title)}</b><span>${esc(l.text)}</span></div>`).join("")}</div><p class="note">${esc(s.caveat)}</p></section></div>`;
  $("#view").innerHTML = h;
}
function renderTherapy() {
  const s = X.safety;
  let h = `<div class="wrap" style="padding:40px 0 90px"><button class="back" data-therapy="" type="button">‹ Red flags</button>`;
  if (S.therapy === "manip") {
    const m = s.manipulation;
    h += `<h1 class="disp xh1">Spinal manipulation</h1><p class="xintro">The WHO list your lecture uses for contraindications to chiropractic adjustments.</p><div class="xblock"><h4 style="color:var(--red)">${esc(m.title)}</h4>${ul(m.items)}</div><p class="note"><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.source)} ↗</a></p>`;
    $("#view").innerHTML = h + `</div>`; return;
  }
  const t = s.therapies.find((x) => x.id === S.therapy);
  if (!t) { S.therapy = ""; return renderFlags(); }
  h += `<h1 class="disp xh1">${esc(t.name)}</h1>${t.aka ? `<p class="xaka">${esc(t.aka)}</p>` : ""}`;
  h += `<div class="eyebrow" style="margin-top:28px">Your lecture</div><div class="lect"><div class="xblock"><h4 style="color:var(--red)">Absolute: never safe</h4>${ul(t.classAbsolute)}</div><div class="xblock"><h4 style="color:var(--amber)">Relative: use with caution</h4>${ul(t.classRelative)}</div></div>`;
  h += `<div class="eyebrow" style="margin-top:28px">Evidence-informed revision</div><div class="xrefer take">${esc(t.takeaway)}</div>`;
  for (const l of s.levels) {
    const items = t[l.code]; if (!items.length) continue;
    h += `<div class="xblock"><h4 class="lvh"><span class="lv ${l.code}">${l.code}</span>${esc(l.title)}</h4>${items.map((it) => `<div class="sitem"><b>${esc(it.name)}</b><span>${esc(it.detail)}</span><small>Ref ${it.refs.join(", ")}</small></div>`).join("")}</div>`;
  }
  const used = new Set(["A", "B", "C", "D"].flatMap((k) => t[k].flatMap((i) => i.refs)));
  h += `<div class="eyebrow" style="margin-top:28px">References</div><div class="xblock">${s.refs.filter((r) => used.has(r.n)).map((r) => `<div class="lref">${r.n}. <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.cite)} ↗</a>${copyBtn(cite(r.cite, r.url), "reference")}</div>`).join("")}</div><p class="note">${esc(s.caveat)}</p><div class="srcline note"><span class="schooltag">Parker University</span> ${esc(s.revision)}</div>`;
  $("#view").innerHTML = h + `</div>`;
}

// ---------- pieces on the condition page ----------
function beforeHTML(key) {
  const id = therapyFor(key); if (!id) return "";
  const s = X.safety;
  const txt = id === "manip" ? "Do not adjust with: " + s.manipulation.items.slice(0, 4).join("; ").toLowerCase() + " and more."
    : "Absolute: " + s.therapies.find((t) => t.id === id).classAbsolute.join("; ").toLowerCase() + ".";
  return `<button class="before" data-therapy="${id}" type="button"><b>Before you use it</b><span>${esc(txt)}</span><small>${id === "manip" ? "WHO contraindications from your lecture" : "Absolute and relative from your lecture, graded A to D"} ›</small></button>`;
}
function examLinksHTML(p) {
  const list = examTopicsFor(p.id); if (!list.length) return "";
  return `<details class="info" open><summary><span class="schooltag">Parker University</span>Exam from your lab manuals</summary><div class="body">${list.map(({ t, b }) => `<button class="xrow" data-topic="${t.id}" data-book="${b.id}" type="button"><span class="mini N">${b.id === "ortho" ? "Ortho" : "Neuro"}</span><span><b>${esc(t.title)}</b><small>${esc(t.tests.slice(0, 5).map((x) => x.name).join(", "))}</small></span>${chev}</button>`).join("")}</div></details>`;
}
