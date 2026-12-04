// Site-wide search: conditions, exam tests, exercises, screening, red flags, codes and training ladders.
"use strict";
let SIDX = null;
function buildSearch() {
  const out = [];
  const add = (group, title, sub, attrs, primary, deep, color) => out.push({ group, title, sub, attrs, color,
    p: (primary || []).join(" ").toLowerCase(), d: (deep || []).join(" ").toLowerCase() });
  for (const p of D.protocols) {
    const icd = D.icd[p.id], ex = p.phases.flatMap((ph) => ph.exercises);
    add("Conditions", p.name, regionOf(p.region)[1] + (icd ? " · " + icd.code : ""), `data-id="${p.id}"`,
      [p.name, ...p.aliases, icd ? `${icd.code} ${icd.right || ""} ${icd.left || ""} ${icd.name}` : ""],
      [p.edu, ...(p.flags || []), p.recognize ? Object.values(p.recognize).join(" ") : "", ...ex.map((e) => e.name),
       ...(p.clinic ? [...p.clinic.adjustments, ...p.clinic.softTissue, ...p.clinic.modalities].map((i) => i.name) : [])], regionOf(p.region)[2]);
  }
  for (const { t, b } of X.topic.values()) {
    add(b.id === "ortho" ? "Ortho exam" : "Neuro exam", t.title, b.title, `data-topic="${t.id}" data-book="${b.id}"`, [t.title, t.aka || ""],
      t.blocks.flatMap((k) => [k.heading, k.text, ...(k.bullets || []), ...(k.steps || []), ...(k.table ? k.table.rows.flat() : [])]), "var(--muted)");
    for (const x of t.tests) add(b.id === "ortho" ? "Ortho exam" : "Neuro exam", x.name, t.title, `data-topic="${t.id}" data-book="${b.id}"`,
      [x.name, x.aka || ""], [x.positive, x.normal, x.abnormal, x.note, x.also, ...(x.steps || [])], "var(--muted)");
  }
  for (const e of D.move.exercises) add("Exercises (PT lab guide)", e.name, moveCat(e).name, `data-ex="${e.id}"`, [e.name],
    [e.week, e.goal, e.tissue, e.indication, ...e.cues, ...e.faults], moveCat(e).color);
  for (const a of D.move.assessments) add("Screening (FAP)", a.name, regionOf(a.region)[1], `data-goscreen="${a.id}"`, [a.name],
    [...a.how, ...a.pass, ...(a.lookFor || []), a.ifFail], regionOf(a.region)[2]);
  if (X.safety) {
    const s = X.safety;
    add("Red flags", "Spinal manipulation: WHO contraindications", "Red flags", `data-therapy="manip"`, ["spinal manipulation adjustment WHO contraindications"], s.manipulation.items, "var(--red)");
    for (const t of s.therapies) add("Red flags", t.name + ": contraindications", t.aka || "Red flags", `data-therapy="${t.id}"`, [t.name, t.aka || "", "contraindication"],
      [...t.classAbsolute, ...t.classRelative, ...["A", "B", "C", "D"].flatMap((k) => t[k].flatMap((i) => [i.name, i.detail]))], "var(--red)");
    for (const d of s.definitions) add("Red flags", d.term, "Definitions", `data-go="flags"`, [d.term], [d.text, ...d.bullets], "var(--red)");
  }
  if (D.codes) {
    for (const c of D.codes.expected || []) add("Codes", `${c.code} ${c.name}`, "Expected to know", `data-go="codes"`, [c.code, c.name], [], "var(--muted)");
    for (const c of D.codes.cpt) add("Codes", `${c.code} ${c.name}`, "CPT", `data-go="codes"`, [c.code, c.name], [], "var(--muted)");
    for (const g of D.codes.icd) for (const c of g.codes) add("Codes", `${c.code} ${c.name}`, "ICD-10 · " + g.group, `data-go="codes"`, [c.code, c.name], [], "var(--muted)");
  }
  for (const p of D.training.patterns) for (const l of p.ladders)
    add("Training ladders", l.name + " ladder", p.name, `data-ladder="${l.id}"`, [l.name, p.name], [...l.steps.map((s) => s.name), l.why], "var(--muted)");
  SIDX = out;
}
const GROUP_ORDER = ["Conditions", "Ortho exam", "Neuro exam", "Exercises (PT lab guide)", "Screening (FAP)", "Red flags", "Training ladders", "Codes"];
function siteSearch(q) {
  if (!SIDX) buildSearch();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const it of SIDX) {
    if (!words.every((w) => it.p.includes(w) || it.d.includes(w))) continue;
    const title = it.title.toLowerCase();
    const score = (title.startsWith(words[0]) ? 0 : words.every((w) => title.includes(w)) ? 1 : words.every((w) => it.p.includes(w)) ? 2 : 3);
    scored.push({ it, score });
  }
  scored.sort((a, b) => a.score - b.score);
  const groups = new Map();
  for (const { it, score } of scored) {
    if (!groups.has(it.group)) groups.set(it.group, []);
    const g = groups.get(it.group);
    if (g.length < 8 && !g.some((x) => x.title === it.title && x.attrs === it.attrs)) g.push({ ...it, deep: score === 3 });
  }
  return GROUP_ORDER.filter((g) => groups.has(g)).map((g) => [g, groups.get(g)]);
}
function renderResults() {
  const q = $("#q").value.trim();
  if (!q) { hits = []; $("#results").innerHTML = `<div class="hint">Search anything: a condition, test, exercise, code, contraindication or symptom.</div>`; return; }
  const groups = siteSearch(q);
  hits = groups.flatMap(([, list]) => list);
  sel = Math.min(sel, Math.max(hits.length - 1, 0));
  let i = 0;
  $("#results").innerHTML = groups.length ? groups.map(([g, list]) => `<div class="hint rgroup">${esc(g)}</div>` + list.map((it) => {
    const n = i++;
    return `<button class="res" role="option" aria-selected="${n === sel}" ${it.attrs} type="button"><span class="dot" style="background:${it.color}"></span><span><div class="nm">${esc(it.title)}</div><div class="sub">${esc(it.sub)}${it.deep ? " · mentions it" : ""}</div></span><span></span></button>`;
  }).join("")).join("") : `<div class="hint">No match for "${esc(q)}".</div>`;
  const cur = $("#results").querySelector('[aria-selected="true"]'); if (cur) cur.scrollIntoView({ block: "nearest" });
}
