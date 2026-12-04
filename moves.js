// Exercise library (PT2 lab guide): region tiles, then a list on the left and one exercise on the right.
"use strict";
const MOVE_CATS = [
  { id: "neck", name: "Neck", color: "#4DA3FF", weeks: ["Cervical"] },
  { id: "midback", name: "Mid back", color: "#7C8CFF", weeks: ["Thoracic"] },
  { id: "shoulder", name: "Shoulder", color: "#FF6A63", weeks: ["Shoulder"] },
  { id: "hand", name: "Elbow, wrist & hand", color: "#FF7EB6", weeks: ["Elbow, wrist, hand"] },
  { id: "core", name: "Low back & core", color: "#22C3E6", weeks: ["Lumbar"], ids: ["pallof", "pushupplank"] },
  { id: "hip", name: "Hip", color: "#3DDC84", weeks: ["Hip"], ids: ["cookhip"] },
  { id: "knee", name: "Knee, ankle & foot", color: "#FFD60A", weeks: ["Knee, ankle, foot", "Hip / Knee"] },
  { id: "lift", name: "Squat & deadlift", color: "#FF7A2E", weeks: ["Deadlift"] },
];
function moveCat(e) {
  return MOVE_CATS.find((c) => (c.ids || []).includes(e.id)) || MOVE_CATS.find((c) => c.weeks.includes(e.week))
    || MOVE_CATS.find((c) => c.id === (/hip|glute/i.test(e.tissue) ? "hip" : "core"));
}
const TYPE_ORDER = ["Mobility", "Core and stability", "Strength"];
function moveType(e) {
  const t = (e.name + " " + e.goal).toLowerCase();
  if (/core|plank|bird dog|\bbug\b|curl-up|bridge|buttress|pallof|wall drill|hold|carry|wall slide|lifter's wedge/.test(t)) return "Core and stability";
  if (/mobil|mobe|stretch|\bcars\b|floss|cat-camel|rotation|halo|press-up|retraction|toe sit|threading|centration|assisted|foam roller|rib depression|graded exposure/.test(t)) return "Mobility";
  return "Strength";
}

function renderExercises() {
  setRegion(null);
  const all = D.move.exercises;
  const sel = all.find((e) => e.id === S.exId) || null;
  const cat = sel ? moveCat(sel) : MOVE_CATS.find((c) => c.id === S.exCat) || null;
  const head = (sub) => `<section class="libhero xhero wrap"><h1 class="disp">Exercise library</h1><p>${sub}</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(D.move.sources.pt2)}</div>`;
  if (!cat) {
    let h = head("Every exercise from your PT lab guide. Pick a region.") + `</section>`;
    h += `<section class="sect wrap" style="padding-top:28px;padding-bottom:96px"><div class="tilegrid">${MOVE_CATS.map((c) =>
      `<button class="rtile" style="background:${c.color}" data-excat="${c.id}" type="button"><span class="n"></span><span class="t">${esc(c.name)}</span></button>`).join("")}</div></section>`;
    $("#view").innerHTML = h; return;
  }
  const list = all.filter((e) => moveCat(e) === cat);
  const ex = sel || list[0];
  let h = head("Pick an exercise on the left.") + `<div class="chips" role="group" aria-label="Choose a region"><button class="chip" data-excat="" type="button">‹ All regions</button>${MOVE_CATS.map((c) =>
    `<button class="chip" data-excat="${c.id}" aria-pressed="${c === cat}" type="button"><span class="cdot" style="background:${c.color}"></span>${esc(c.name)}</button>`).join("")}</div></section>`;
  h += `<div class="wrap xwork"><aside class="xside">`;
  const types = [...new Set(list.map((e) => moveType(e)))].sort((a, b) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b));
  for (const t of types) {
    h += `<div class="xg">${esc(t)}</div>` + list.filter((e) => moveType(e) === t).map((e) =>
      `<button class="xlink" data-ex="${e.id}" aria-current="${e.id === ex.id}" type="button"><span>${esc(e.name)}</span>${e.video ? `<span class="vdot" title="Has a class video">▶</span>` : ""}</button>`).join("");
  }
  h += `</aside><article class="xmain">${moveHTML(ex, cat)}</article></div>`;
  $("#view").innerHTML = h;
}

function moveHTML(e, cat) {
  const from = D.move.assessments.filter((a) => a.exercises.includes(e.id));
  let h = `<div class="eyebrow"><span class="cdot" style="background:${cat.color}"></span>${esc(cat.name)} · ${esc(moveType(e))}</div><h2 class="disp xtitle">${esc(e.name)}</h2>`;
  h += `<div class="mvdose"><div><span class="k">Dose</span><b>${esc(e.dose || "Not given in the guide")}</b></div>${e.dose ? copyBtn(exCopy(e.name, e.dose), e.name).replace(">Copy<", ">Copy exercise<") : ""}${e.video ? `<a class="vid big" href="${esc(e.video)}" target="_blank" rel="noopener">▶ Watch class video</a>` : ""}</div>`;
  const facts = [["Goal", e.goal], ["Primary tissue", e.tissue], ["Use when", e.indication]].filter(([, v]) => v);
  if (facts.length) h += `<div class="mvfacts">${facts.map(([k, v]) => `<div><span class="k">${k}</span><p>${esc(v)}</p></div>`).join("")}</div>`;
  h += `<div class="mvcols"><div class="xblock"><h4>How to cue it</h4>${e.cues.length ? ol(e.cues) : `<p class="muted">The guide gives no cues for this one.</p>`}</div>`;
  h += `<div class="xblock lookfor"><h4>Watch for</h4>${e.faults.length ? ul(e.faults) : `<p class="muted">The guide lists no faults for this one.</p>`}</div></div>`;
  if (from.length) h += `<div class="xblock"><h4>Prescribed for a failed screening</h4>${from.map((a) => `<button class="xrow" data-goscreen="${a.id}" type="button"><span class="mini N">FAP</span><span><b>${esc(a.name)}</b><small>${esc(regionOf(a.region)[1])}</small></span>${chev}</button>`).join("")}</div>`;
  h += scaleHTML(placeOfPT(e.id));
  return h;
}
