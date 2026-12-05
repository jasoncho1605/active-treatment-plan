// Active Treatment Plan (web). Same content as the iPhone app plus the school FAP and PT2 guides; nothing is saved or sent anywhere.
"use strict";

const REGIONS = [
  ["Head and jaw", "Head & Jaw", "#B98CFF", "#6B3FD1"],
  ["Neck and upper back", "Neck & Upper Back", "#4DA3FF", "#0F5FC2"],
  ["Low back", "Low Back", "#22C3E6", "#007A92"],
  ["Shoulder", "Shoulder", "#FF6A63", "#C22A22"],
  ["Elbow, wrist and hand", "Elbow & Hand", "#FF7EB6", "#B0306E"],
  ["Hip and thigh", "Hip & Thigh", "#3DDC84", "#0E7F40"],
  ["Knee", "Knee", "#FFD60A", "#7A6000"],
  ["Lower leg, ankle and foot", "Ankle & Foot", "#FF7A2E", "#B34A0A"],
];
const regionOf = (name) => REGIONS.find((r) => r[0] === name) || [name, name, "#C9CDD4", "#585E68"];

const ORDER = ["97110", "97140", "9894_", "E-Stim", "Shockwave", "Decompression", "Traction", "Laser", "Heat", "Ice",
  "Taping", "US", "Needling", "BAFAA", "Education", "Nutrition", "Orthotics", "Orthosis", "Brace", "Mobility assist",
  "Walking aid", "NSAID", "b(PS)"];
const LABEL = { "97110": "Therapeutic exercise", "97140": "Manual therapy", "9894_": "Chiropractic manipulation",
  "E-Stim": "E-stim", "US": "Ultrasound", "BAFAA": "Vibratory massage", "b(PS)": "Biopsychosocial model" };
const label = (c) => LABEL[c] || c;
const MODALITY_COLS = ["E-Stim", "Shockwave", "Decompression", "Traction", "Laser", "Heat", "Ice", "Taping", "US",
  "Needling", "BAFAA", "Brace", "Orthotics", "Orthosis", "Walking aid", "Mobility assist"];
const INFO_COLS = ["Nutrition", "NSAID", "b(PS)"];
const RULES = [
  ["E-Stim", /\btens\b|interferential|\bnmes\b|e-?stim|electrical stim/],
  ["Shockwave", /shockwave|\beswt\b/],
  ["Traction", /(?:^|[^s])traction/],
  ["Laser", /laser|\blllt\b/],
  ["Heat", /\bheat\b|diathermy/],
  ["Ice", /\bice\b|cryo/],
  ["Taping", /\btap(?:e|ing)\b/],
  ["US", /ultrasound/],
  ["Needling", /needling|acupuncture/],
  ["9894_", /hvla|adjustment|manipulation/],
  ["97140", /mobili[sz]ation|soft tissue|massage|release|friction|instrument assisted|neural|neurodynamic|distraction/],
  ["Brace", /brace|splint|sling|strap|boot/],
];
function columnsFor(name) {
  const n = name.toLowerCase();
  if (/surgery|referral|injection/.test(n)) return [];
  return RULES.filter(([, rx]) => rx.test(n)).map(([c]) => c);
}

const D = { protocols: [], school: [], icd: {}, codes: null, move: { assessments: [], exercises: [] } };
const S = { exId: "", exCat: "", xgroup: "", book: "ortho", topic: "", therapy: "", xq: "", view: "home", region: null, id: null, side: "", level: 0, open: new Set(), result: new Map(), filter: "", jump: "" };

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- school sheet ----------
function schoolRows(pid) { return D.school.filter((r) => r.protocols.includes(pid)); }
function verdict(cols, pid) {
  const v = { for: [], against: [], unclear: [] };
  for (const r of schoolRows(pid)) {
    const m = cols.map((c) => r.marks[c]).filter(Boolean);
    if (m.includes("rec")) v.for.push(r); else if (m.includes("not")) v.against.push(r); else if (m.includes("unclear")) v.unclear.push(r);
  }
  v.empty = !v.for.length && !v.against.length && !v.unclear.length;
  v.code = v.empty ? null : (v.for.length && !v.against.length && !v.unclear.length) ? "S" : (v.against.length && !v.for.length) ? "X" : "M";
  v.summary = [v.for.length && `${v.for.length} for`, v.against.length && `${v.against.length} against`, v.unclear.length && `${v.unclear.length} unclear`].filter(Boolean).join(", ");
  const refs = (n) => n === 1 ? "1 Parker reference" : `${n} Parker references`;
  v.plain = v.empty ? "" : v.code === "S" ? `${refs(v.for.length)} ${v.for.length === 1 ? "recommends" : "recommend"} it`
    : (v.against.length && !v.for.length && !v.unclear.length) ? `${refs(v.against.length)} ${v.against.length === 1 ? "advises" : "advise"} against it`
    : "Parker references: " + [v.for.length && `${v.for.length} recommend it`, v.against.length && `${v.against.length} advise against`, v.unclear.length && `${v.unclear.length} unclear`].filter(Boolean).join(", ");
  return v;
}
const TAGTEXT = { S: "Supported", M: "Mixed", X: "Not recommended", C: "Clinical practice" };

function billing(col) {
  if (!col || !D.codes) return "";
  const c = D.codes.cpt.find((x) => x.column === col);
  if (c) return c.code + (c.billable ? "*" : "");
  const e = D.codes.expected.find((x) => x.column === col);
  return e ? e.code.replace(" to ", "–") : "";
}

// ---------- treatment options (same logic as the iPhone app) ----------
const names = (items) => items.map((it) => it.name).join(", ");
function options(p) {
  const c = p.clinic || { adjustments: [], softTissue: [], modalities: [] };
  const all = [...c.adjustments, ...c.softTissue, ...c.modalities];
  const out = [];
  const exCount = p.phases.reduce((n, ph) => n + ph.exercises.length, 0);
  if (exCount) out.push({ key: "exercise", title: "Exercise", col: "97110", v: verdict(["97110"], p.id), items: [], detail: "Home program, level by level" });
  if (c.adjustments.length) {
    const adj = verdict(["9894_"], p.id);
    const v = adj.empty ? verdict(["97140"], p.id) : adj;
    out.push({ key: "adjust", title: "Adjustments", col: adj.empty && !v.empty ? "97140" : "9894_", v, items: c.adjustments, detail: names(c.adjustments) });
  }
  if (c.softTissue.length) out.push({ key: "manual", title: "Manual therapy and soft tissue", col: "97140", v: verdict(["97140"], p.id), items: c.softTissue, detail: names(c.softTissue) });
  for (const col of MODALITY_COLS) {
    const items = all.filter((it) => columnsFor(it.name).includes(col) && (c.modalities.includes(it) || col === "Needling"));
    const v = verdict([col], p.id);
    if (v.empty && !items.length) continue;
    out.push({ key: "mod-" + col, title: label(col), col, v, items, detail: items.length ? names(items) : "" });
  }
  const other = c.modalities.filter((it) => !columnsFor(it.name).length);
  if (other.length) out.push({ key: "other", title: "Referral and other options", col: null, v: verdict([], p.id), items: other, detail: names(other) });
  out.push({ key: "education", title: "Patient education", col: "Education", v: verdict(["Education"], p.id), items: [], detail: "What to tell the patient" });
  for (const col of INFO_COLS) { const v = verdict([col], p.id); if (!v.empty) out.push({ key: "info-" + col, title: label(col), col, v, items: [], detail: "" }); }
  return out;
}
function itemCode(p, it) { const v = verdict(columnsFor(it.name), p.id); return v.empty ? it.evidence : v.code; }

function kindOf(name) {
  const w = " " + name.toLowerCase().replace(/[^a-z0-9]/g, " ") + " ";
  const s = (...a) => a.some((x) => w.includes(" " + x));
  if (s("breath", "diaphragm")) return "Breathing";
  if (s("stretch", "slump")) return "Stretch";
  if (s("balance", "stance", "tandem", "proprio", "wobble", "star excursion", "y balance")) return "Balance";
  if (s("gaze", "eye", "vestibular", "saccade", "head turn")) return "Eye and head";
  if (s("bridge", "plank", "dead bug", "bird dog", "curl up", "crunch", "core", "brac", "hollow", "pallof", "abdominal")) return "Core";
  if (s("press", "push up", "row", "curl", "squat", "lunge", "deadlift", "raise", "band", "step", "isometric", "hinge", "pull", "carry", "wall sit", "sit to stand", "nordic", "eccentric", "heel raise", "weight", "roller", "dumbbell", "kettlebell", "strength", "resist")) return "Strength";
  if (s("splint", "avoid", "activity", "relative rest", "rest ", "ice", "modif", "reduce", "normal", "brace", "sleep", "education", "pacing", "load management", "ergonomic", "taping")) return "Advice";
  if (s("grip", "finger", "thumb", "putty", "tendon glide", "fist", "pinch")) return "Hand and grip";
  if (s("walk", "gait", "march", "run", "jog", "sprint", "hop", "jump", "plyo", "bound", "agility", "cutting", "skip", "bike", "cycl", "swim", "pool", "return to", "sport", "drill", "acceleration", "ladder", "stationary")) return "Cardio and sport";
  if (s("mobil", "alphabet", "range", "rom", "glide", "floss", "nerve", "pendulum", "cat", "camel", "tilt", "circle", "tuck", "roll", "open book", "thread the needle", "child", "flexion", "extension", "rotation", "elevation", "active", "self correction", "side bend", "neural")) return "Mobility";
  return "Strength";
}

function timelineStat(p) {
  const t = p.timeline.toLowerCase();
  for (const [unit, lab] of [["month", "Months"], ["week", "Weeks"], ["day", "Days"]]) {
    let m = t.match(/(\d+)\s*(?:to|-|–)\s*(\d+)\s*([a-z]+)/);
    if (m && m[3].startsWith(unit)) return [lab, `${m[1]}–${m[2]}`];
    m = t.match(/(\d+)\s*([a-z]+)/);
    if (m && m[2].startsWith(unit)) return [lab, m[1]];
  }
  return ["Weeks", String(Math.round(p.phases.length ? p.phases[p.phases.length - 1].days[1] / 7 : 0))];
}


// ---------- helpers ----------
function icdCode(icd) { return S.side === "right" && icd.right ? icd.right : S.side === "left" && icd.left ? icd.left : icd.code; }
const exById = (id) => D.move.exercises.find((e) => e.id === id);
const asById = (id) => D.move.assessments.find((a) => a.id === id);

// ---------- shared bits ----------
function setRegion(name) {
  const [, , fill, ink] = regionOf(name || "Lower leg, ankle and foot");
  document.documentElement.style.setProperty("--region", document.documentElement.dataset.theme === "dark" || name ? fill : ink);
}
const current = () => D.protocols.find((x) => x.id === S.id) || null;
const chev = `<span class="chev" aria-hidden="true">›</span>`;
function statusOf(o) { const k = o.v.code || "N"; return [k, { S: "Supported", M: "Mixed", X: "Avoid", N: "Not rated" }[k]]; }

function navState() {
  const map = { home: "home", region: "home", plan: "home", screening: "screening", exercises: "exercises", training: "training", codes: "codes", flags: "flags", exam: S.book, practice: "practice" };
  document.querySelectorAll(".gn-links button").forEach((b) => b.setAttribute("aria-current", b.dataset.go === map[S.view] ? "page" : "false"));
}

function render() {
  navState();
  $("#subnav").innerHTML = "";
  COPIES.length = 0;
  const f = { home: renderHome, region: renderRegion, plan: renderPlan, screening: renderScreening, exercises: renderExercises, training: renderTraining, codes: renderCodes, exam: renderExam, flags: renderFlags, practice: renderPractice }[S.view] || renderHome;
  f();
}

// ---------- home ----------
function renderHome() {
  setRegion(null);
  let h = `<section class="hero wrap"><h1 class="disp">Active<br>Treatment Plan</h1><div class="eyebrow">Backed by Parker University's evidence</div>
  <p>You have the diagnosis. See what Parker University's evidence supports, with the exact exercises and doses.</p>
  <div class="sbox bigsearch"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input class="sinput" type="search" placeholder="Search anything: condition, test, exercise, code" autocomplete="off" aria-label="Search anything" aria-controls="hres"><kbd>Ctrl K</kbd><div class="results drop" id="hres" role="listbox" hidden></div></div></section>`;
  h += `<section class="sect wrap"><div class="eyebrow">Regions</div><div class="tilegrid">${REGIONS.map(([name, short, fill]) => `<button class="rtile" style="background:${fill}" data-region="${esc(name)}" type="button"><span class="n"></span><span class="t">${esc(short)}</span></button>`).join("")}</div></section>`;
  h += `<section class="sect wrap"><div class="eyebrow">From your classes</div><div class="feature">
    <button class="fcard" data-go="screening" type="button"><span><span class="disp">Screening</span><p>Every functional assessment from FAP. See how to test, what counts as a pass, and the corrective exercise the guide gives.</p></span><span class="more">Open screening ›</span></button>
    <button class="fcard" data-go="exercises" type="button"><span><span class="disp">Exercise library</span><p>Every exercise from the PT lab guide, with goal, tissue, indication, dose, cues and faults.</p></span><span class="more">Open library ›</span></button>
    <button class="fcard" data-go="ortho" type="button"><span><span class="disp">Ortho exam</span><p>Every condition and special test from the orthopedics lab manual, with what a positive test looks like.</p></span><span class="more">Open ortho exam ›</span></button>
    <button class="fcard" data-go="neuro" type="button"><span><span class="disp">Neuro exam</span><p>Nerve roots, reflexes, cord syndromes, entrapments, cranial nerves and coordination from the neurology lab manual.</p></span><span class="more">Open neuro exam ›</span></button>
    <button class="fcard" data-go="flags" type="button"><span><span class="disp">Red flags</span><p>Red and yellow flags, and the absolute and relative contraindications for every therapy, graded by evidence.</p></span><span class="more">Open red flags ›</span></button>
  </div></section>`;
  h += `<section class="sect wrap" style="padding-bottom:96px"><div class="eyebrow">How it works</div><div class="steps">
    <div class="step"><b>1</b><h3>Find the diagnosis</h3><p>Search by name, alias or ICD-10. Set left or right and the full code fills in.</p></div>
    <div class="step"><b>2</b><h3>Open a treatment</h3><p>Options are sorted by Parker University's guideline sheet. Click any one to see the specifics.</p></div>
    <div class="step"><b>3</b><h3>Copy what you need</h3><p>Copy an exercise with its sets and reps, or copy an article citation.</p></div>
  </div></section>`;
  $("#view").innerHTML = h;
}

// ---------- region ----------
function renderRegion() {
  setRegion(S.region);
  const [, short] = regionOf(S.region);
  const list = D.protocols.filter((p) => p.region === S.region);
  let h = `<div class="wrap chead"><button class="crumb" data-go="home" type="button"><span aria-hidden="true">‹</span> All regions</button><section class="ctile rtile-h"><h1 class="disp">${esc(short)}</h1><div class="cfacts">Pick a condition to see its plan.</div></section></div><div class="wrap" style="padding-bottom:90px"><div class="clist">`;
  h += list.map((p) => { const icd = D.icd[p.id]; return `<button class="crow" data-id="${p.id}" type="button"><span><div class="nm">${esc(p.name)}${p.kind === "refer" ? `<span class="refer">Refer out</span>` : ""}</div>${p.aliases.length ? `<div class="sub">${esc(p.aliases.slice(0, 3).join(" · "))}</div>` : ""}</span>${icd ? `<span class="icdchip">${esc(icd.code)}</span>` : "<span></span>"}${chev}</button>`; }).join("");
  $("#view").innerHTML = h + `</div></div>`;
}

// ---------- condition ----------
// One open page: compact region-colored header, a sticky "On this page" list, every section open.
function renderPlan() {
  const p = current();
  if (!p) { S.view = "home"; return render(); }
  setRegion(p.region);
  const icd = D.icd[p.id];
  const [, short] = regionOf(p.region);
  const opts = p.kind === "refer" ? [] : options(p);
  const ex = opts.find((o) => o.key === "exercise");
  const rest = opts.filter((o) => o.key !== "exercise");
  const exams = examTopicsFor(p.id), rows = schoolRows(p.id);
  const secs = [ex ? ["plan", "Exercise plan"] : p.kind === "refer" ? ["plan", "Refer out"] : null, rest.length ? ["treat", "Other treatments"] : null,
    exams.length ? ["exam", "Exam"] : null, p.recognize ? ["recognize", "Recognize"] : null,
    p.flags && p.flags.length && p.kind !== "refer" ? ["flags", "Red flags"] : null, ["evidence", "Sources"]].filter(Boolean);
  $("#subnav").innerHTML = `<div class="subnav narrow-only"><div class="wrap"><span class="sn-title">${esc(p.name)}</span><span class="sn-links">${secs.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</span></div></div>`;

  const t = timelineStat(p);
  let h = `<div class="wrap chead"><button class="crumb" data-region="${esc(p.region)}" type="button"><span aria-hidden="true">‹</span> ${esc(short)}</button>
  <section class="ctile"><h1 class="disp">${esc(p.name)}</h1><div class="cmeta">`;
  if (icd) h += `<span class="code disp">${esc(icdCode(icd))}</span><span class="nm">${esc(icd.name)}</span>${icd.school ? `<span class="schooltag">Parker University</span>` : ""}`;
  else h += `<span class="nm">No confirmed ICD-10 code. Look it up in VO.</span>`;
  if (icd && icd.right) h += `<span class="seg" role="group" aria-label="Side">${[["left", "Left"], ["right", "Right"]].map(([v, l]) => `<button data-side="${v}" aria-pressed="${S.side === v}" type="button">${l}</button>`).join("")}</span>`;
  h += `</div>${p.kind !== "refer" ? `<div class="cfacts">${p.phases.length} levels · ${esc(t[1])} ${esc(t[0].toLowerCase())} · ${p.sources.length} sources${p.kind === "refer" ? "" : ""}</div>` : `<div class="cfacts">Refer out</div>`}</section></div>`;

  h += `<div class="wrap cgrid"><nav class="toc" aria-label="On this page"><div class="toc-h">On this page</div>${secs.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</nav><div class="cmain">`;
  if (p.kind === "refer" && p.refer) {
    const r = p.refer;
    h += `<section class="csec" id="plan"><h2 class="disp">Refer out</h2><p class="lead">${esc(r.urgency)} referral: ${esc(r.to)}</p>${r.action.length ? `<h3>What to do</h3><ul class="plain">${r.action.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}${r.avoid.length ? `<h3>Do not</h3><ul class="plain">${r.avoid.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}</section>`;
  }
  if (ex) {
    const [k, st] = statusOf(ex);
    h += `<section class="csec" id="plan"><div class="csec-h"><h2 class="disp">Exercise plan</h2><span class="cpt">97110</span><span class="status ${k}">${st}</span></div>${exerciseHTML(p, ex)}</section>`;
  }
  if (rest.length) {
    const tiers = [["S", "Recommended by Parker University", (o) => o.v.code === "S"], ["M", "Mixed evidence", (o) => o.v.code === "M"], ["N", "Not rated by Parker University", (o) => !o.v.code], ["X", "Not recommended", (o) => o.v.code === "X"]];
    h += `<section class="csec" id="treat"><h2 class="disp">Other treatments</h2>`;
    for (const [k, title, f] of tiers) {
      const list = rest.filter(f);
      if (list.length) h += `<h3 class="tier-h"><span class="lamp ${k}"></span>${title}</h3><div class="tlist">${list.map((o) => optHTML(p, o)).join("")}</div>`;
    }
    h += `</section>`;
  }
  h += infosHTML(p) + `</div></div>`;
  $("#view").innerHTML = h;
  spyToc();
}
// highlight the section you are reading in "On this page"
let tocSpy = null;
function spyToc() {
  if (tocSpy) tocSpy.disconnect();
  const links = [...document.querySelectorAll(".toc a")]; if (!links.length || !("IntersectionObserver" in window)) return;
  const mark = (id) => links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + id));
  tocSpy = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) mark(v.target.id); }, { rootMargin: "-80px 0px -60% 0px" });
  document.querySelectorAll(".csec[id]").forEach((s) => tocSpy.observe(s));
  mark(links[0].getAttribute("href").slice(1));
}

function refsHTML(p, o) {
  const refs = o.col ? schoolRows(p.id).filter((r) => r.marks[o.col]) : [];
  return refs.length ? `<div class="refs">${refs.map((r) => { const m = r.marks[o.col]; return `<div class="ref"><span class="mini ${m === "rec" ? "S" : m === "not" ? "X" : "M"}">${m === "rec" ? "Parker: recommended" : m === "not" ? "Parker: not recommended" : "Parker: unclear"}</span>${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener" title="${esc(r.reference)}">${esc(r.reference)} ↗</a>` : `<span title="${esc(r.reference)}">${esc(r.reference)}</span>`}${copyBtn(cite(r.reference, r.link), "reference")}</div>`; }).join("")}</div>` : "";
}

function exerciseHTML(p, o) {
  const ph = p.phases[S.level];
  let h = beforeHTML(o.key);
  h += `<div class="lvlbar"><div class="levels" role="group" aria-label="Level">${p.phases.map((_, i) => `<button data-level="${i}" aria-pressed="${S.level === i}" type="button">Level ${i + 1}</button>`).join("")}</div>${copyBtn([...ph.exercises.filter((e) => e.pt), ...ph.exercises.filter((e) => !e.pt)].map((e) => exCopy(e.name, e.dose)).join("\n"), `level ${S.level + 1}`).replace(">Copy<", `>Copy level ${S.level + 1}<`)}</div>`;
  h += `<div class="lvl-title">${esc(ph.title.replace(/^Phase \d+: /, ""))}</div><div class="lvl-goal">${esc(ph.goal)}</div>`;
  const exRow = (ex) => `<div class="item ex"><span><div class="nm">${esc(ex.name)}<span class="kind">${esc(kindOf(ex.name))}</span></div><div class="cue">${esc(ex.cue)}</div>${ex.pt ? `<div class="exlinks"><button class="ptlink" data-jump="${ex.pt}" type="button">PT lab guide ›</button>${exById(ex.pt)?.video ? `<a class="vid sm" href="${esc(exById(ex.pt).video)}" target="_blank" rel="noopener">▶ Video</a>` : ""}</div>` : ""}${scaleHTML(placeOf(ex.name))}</span>${doseHTML(ex.dose)}${copyBtn(exCopy(ex.name, ex.dose), ex.name)}</div>`;
  const parker = ph.exercises.filter((e) => e.pt), others = ph.exercises.filter((e) => !e.pt);
  if (parker.length) h += `<h3 class="exsec"><span class="schooltag">Parker University</span>From your PT lab guide</h3><div class="exlist">${parker.map(exRow).join("")}</div>`;
  if (others.length) h += `<h3 class="exsec">General plan${parker.length ? `<small>More exercises to round out the level</small>` : ""}</h3><div class="exlist">${others.map(exRow).join("")}</div>`;
  h += `<div class="note"><b>Move up when:</b> ${esc(ph.progressWhen)}</div>`;
  return h + refsHTML(p, o);
}

function optHTML(p, o) {
  const cpt = billing(o.col).replace("*", "");
  const [k, st] = statusOf(o);
  let h = `<article class="tblock"><div class="tb-h"><h4>${esc(o.title)}</h4>${cpt ? `<span class="cpt">${esc(cpt)}</span>` : ""}${billing(o.col).endsWith("*") ? `<span class="bill">Billable item</span>` : ""}<span class="status ${k}">${st}</span></div>`;
  if (o.detail && o.key !== "education" && !o.items.length) h += `<p class="tb-d">${esc(o.detail)}</p>`;
  h += beforeHTML(o.key);
  if (o.key === "education") {
    h += `<p class="tb-body">${esc(p.edu)}</p>`;
  } else if (o.items.length) {
    if (o.key === "adjust") h += `<div class="warn">${p.region === "Neck and upper back" ? "Before cervical manipulation: screen for cervical arterial dysfunction and instability, and get informed consent." : "Before manipulation: rule out fracture, instability, bone weakening disease and anticoagulant use. Get informed consent."}</div>`;
    h += `<ul class="tb-items">${o.items.map((it) => {
      const code = itemCode(p, it), src = it.ref && p.sources[it.ref - 1];
      return `<li class="${code === "X" ? "x" : ""}"><div><b>${esc(it.name)}</b>${it.detail ? ` <span>${esc(it.detail)}</span>` : ""}${src ? `<div class="isrc">${src.url ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.cite)} ↗</a>` : esc(src.cite)}</div>` : ""}</div>${code && code !== o.v.code ? `<span class="mini ${code}">${esc(TAGTEXT[code] || code)}</span>` : ""}</li>`;
    }).join("")}</ul>`;
  }
  return h + refsHTML(p, o) + `</article>`;
}

function doseHTML(dose) {
  const f = setsReps(dose);
  if (f === dose && !/^\d+\s*x/i.test(dose)) return `<span class="dose"><small>${esc(dose)}</small></span>`;
  const m = f.match(/^(\d+ sets \/ [^,]+?)(?:,\s*(.*))?$/);
  if (!m) return `<span class="dose"><small>${esc(f)}</small></span>`;
  return `<span class="dose">${esc(m[1])}${m[2] ? `<small>${esc(m[2])}</small>` : ""}</span>`;
}

function infosHTML(p) {
  let h = "";
  const exams = examTopicsFor(p.id);
  if (exams.length) h += `<section class="csec" id="exam"><div class="csec-h"><h2 class="disp">Exam</h2><span class="schooltag">Parker University</span></div><p class="lead">From your lab manuals.</p><div class="xlist">${exams.map(({ t, b }) => `<button class="xrow" data-topic="${t.id}" data-book="${b.id}" type="button"><span class="mini N">${b.id === "ortho" ? "Ortho" : "Neuro"}</span><span><b>${esc(t.title)}</b><small>${esc(t.tests.slice(0, 5).map((x) => x.name).join(", "))}</small></span>${chev}</button>`).join("")}</div></section>`;
  if (p.recognize) h += `<section class="csec" id="recognize"><h2 class="disp">Recognize</h2><dl class="facts"><dt>Who</dt><dd>${esc(p.recognize.who)}</dd><dt>Presents with</dt><dd>${esc(p.recognize.signs)}</dd><dt>Exam</dt><dd>${esc(p.recognize.exam)}</dd></dl></section>`;
  if (p.flags && p.flags.length && p.kind !== "refer") h += `<section class="csec" id="flags"><div class="csec-h"><h2 class="disp">Red flags</h2></div><p class="lead">Refer out if:</p><ul class="flaglist">${p.flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></section>`;
  const rows = schoolRows(p.id);
  h += `<section class="csec" id="evidence"><h2 class="disp">Sources</h2>`;
  if (rows.length) h += `<h3 class="tier-h"><span class="schooltag">Parker University</span>From Parker University's sheet</h3><div class="srclist">${rows.map((r) => `<div class="src"><div class="src-h">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.reference)} ↗</a>` : `<span>${esc(r.reference)}</span>`}${copyBtn(cite(r.reference, r.link), "reference")}</div>${r.notes.map((n) => `<div class="n">${esc(n)}</div>`).join("")}</div>`).join("")}</div>`;
  const schoolLinks = new Set(D.school.map((r) => r.link).filter(Boolean));
  h += `<h3 class="tier-h">Other sources</h3><ol class="srclist">${p.sources.map((s) => `<li class="src"><div class="src-h"><span>${schoolLinks.has(s.url) ? `<span class="schooltag">Parker University</span> ` : ""}${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.cite)} ↗</a>` : esc(s.cite)}</span>${copyBtn(cite(s.cite, s.url), "reference")}</div></li>`).join("")}</ol></section>`;
  return h;
}

// "3 x 12" -> "3 sets / 12 reps", "3 x 30 sec each" -> "3 sets / 30 sec each". Anything else is left as written.
function setsReps(dose) {
  // every "N x M" in the dose, e.g. "2 x 6, building to 3 x 10" -> "2 sets / 6 reps, building to 3 sets / 10 reps"
  return dose.replace(/\b(\d+)\s*x\s*(\d+(?:\s*to\s*\d+)?)(?:\s*(breaths|steps|rolls|reps|secs?|min|m|s)\b)?/gi, (_, sets, n, u) => {
    const unit = !u ? "reps" : /^s/i.test(u) && !/^steps$/i.test(u) ? "sec" : u.toLowerCase();
    return `${sets} sets / ${n} ${unit}`;
  });
}
const exCopy = (name, dose) => dose ? `${name}: ${setsReps(dose)}` : name;
// copy buttons: only exercises (name + sets/reps) and article citations
const COPIES = [];
function copyBtn(text, what) { COPIES.push(text); return `<button class="copy" data-copy="${COPIES.length - 1}" type="button" aria-label="Copy ${esc(what)}">Copy</button>`; }
const cite = (ref, link) => ref + (link ? ` ${link}` : "");

// ---------- screening (FAP) ----------
const MOVE_REGIONS = ["Low back", "Hip and thigh", "Knee", "Lower leg, ankle and foot", "Neck and upper back", "Shoulder"];
function renderScreening() {
  setRegion(null);
  const list = D.move.assessments.filter((a) => !S.filter || a.region === S.filter);
  const regs = MOVE_REGIONS.filter((r) => D.move.assessments.some((a) => a.region === r));
  let h = `<section class="libhero wrap"><h1 class="disp">Screening</h1><p>Every functional assessment from your FAP class. Mark pass or fail. Each one shows what a fail means and the exercises the guide points to.</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(D.move.sources.fap)}</div>
  <div class="chips" role="group" aria-label="Filter by region"><button class="chip" data-filter="" aria-pressed="${!S.filter}" type="button">All</button>${regs.map((r) => `<button class="chip" data-filter="${esc(r)}" aria-pressed="${S.filter === r}" type="button">${esc(regionOf(r)[1])}</button>`).join("")}</div></section>`;
  h += `<div class="wrap libwork"><div class="cards">${list.map(assessHTML).join("")}</div></div>`;
  $("#view").innerHTML = h;
}
function assessHTML(a) {
  const r = S.result.get(a.id);
  let h = `<article class="acard ${r === "fail" ? "failed" : ""}" id="as-${a.id}"><div class="acard-h"><div class="disp">${esc(a.name)}<div class="rg">${esc(regionOf(a.region)[1])}</div></div><div class="pf" role="group" aria-label="Result for ${esc(a.name)}"><button class="pass" data-result="${a.id}|pass" aria-pressed="${r === "pass"}" type="button">Pass</button><button class="fail" data-result="${a.id}|fail" aria-pressed="${r === "fail"}" type="button">Fail</button></div></div>`;
  h += `<div class="acols"><div><h4>How to test</h4><ul>${a.how.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div><div class="lookfor"><h4>Look for</h4>${(a.lookFor || []).length ? `<ul>${a.lookFor.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<span style="color:var(--muted)">The guide gives no notes for this one.</span>`}</div><div><h4>To pass</h4>${a.pass.length ? `<ul>${a.pass.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<span style="color:var(--muted)">The guide gives no pass standard for this one.</span>`}</div></div>`;
  if (a.ifFail || a.exercises.length) {
    h += `<div class="iffail"><div class="k">If it fails</div>${a.ifFail ? `<div>${esc(a.ifFail)}</div>` : ""}`;
    if (a.exercises.length) h += `<div class="exlinks">${a.exercises.map((id) => { const e = exById(id); return `<span class="exlink"><button data-jump="${id}" type="button">${esc(e.name)} ›</button>${e.video ? `<a class="vid sm" href="${esc(e.video)}" target="_blank" rel="noopener">▶ Video</a>` : ""}${copyBtn(exCopy(e.name, e.dose), e.name)}</span>`; }).join("")}</div>`;
    h += `</div>`;
  }
  if (a.video) h += `<a class="vid" href="${esc(a.video)}" target="_blank" rel="noopener">Class video ↗</a>`;
  return h + `</article>`;
}

// ---------- codes ----------
function renderCodes() {
  setRegion(null);
  const c = D.codes;
  let h = `<section class="libhero wrap"><h1 class="disp">Codes</h1><p>ICD-10 and CPT codes from the Parker University handout. Not an exhaustive list.</p><div class="srcline"><span class="schooltag">Parker University</span>Common spinal ICD-10 and CPT codes handout</div></section><div class="wrap codes" style="padding-bottom:90px">`;
  h += `<section class="sect" style="padding-top:30px"><div class="eyebrow">Rules</div><div class="group">${c.rules.map((r) => `<div class="rule">${esc(r)}</div>`).join("")}</div></section>`;
  h += `<section class="sect"><div class="eyebrow">Therapy codes (CPT) · * goes in Billable Items, not Procedure</div><div class="group">${c.cpt.map((x) => `<div class="coderow"><b>${esc(x.code + (x.billable ? "*" : ""))}</b><span>${esc(x.name)}</span></div>`).join("")}</div></section>`;
  for (const g of c.icd) h += `<section class="sect"><div class="eyebrow">ICD-10 · ${esc(g.group)}${g.note ? " · " + esc(g.note) : ""}</div><div class="group">${g.codes.map((x) => `<div class="coderow"><b>${esc(x.code)}</b><span>${esc(x.name)}</span></div>`).join("")}</div></section>`;
  h += `<section class="sect"><div class="eyebrow">Expected to know · standard codes, confirm with your clinic</div><div class="group">${c.expected.map((x) => `<div class="coderow"><b>${esc(x.code)}</b><span>${esc(x.name)}</span></div>`).join("")}</div></section></div>`;
  $("#view").innerHTML = h;
}

// ---------- search ----------
let hits = [], sel = 0;
// inline search: type in the box, results drop down under it
let activeBox = null;
function openPalette() { const i = document.querySelector(".gsearch .sinput"); i.focus(); i.select(); }
function closePalette() { document.querySelectorAll(".sbox .drop").forEach((d) => (d.hidden = true)); activeBox = null; }
function showResults(input) {
  const box = input.closest(".sbox"); activeBox = box;
  const drop = box.querySelector(".drop");
  if (!input.value.trim()) { drop.hidden = true; hits = []; return; }
  drop.hidden = false; renderResults(input.value, drop);
}

// ---------- training library (movement patterns, ladders easiest first) ----------
const TIDX = { name: new Map(), pt: new Map() };
function indexTraining() {
  for (const p of D.training.patterns) for (const l of p.ladders) l.steps.forEach((s, i) => {
    for (const n of [s.name, ...(s.also || [])]) if (!TIDX.name.has(n.toLowerCase())) TIDX.name.set(n.toLowerCase(), { p, l, i });
    if (s.pt && !TIDX.pt.has(s.pt)) TIDX.pt.set(s.pt, { p, l, i });
  });
}
const placeOf = (name) => TIDX.name.get(name.toLowerCase());
const placeOfPT = (id) => TIDX.pt.get(id);
function scaleHTML(pl) {
  if (!pl) return "";
  const e = pl.l.steps[pl.i - 1], h = pl.l.steps[pl.i + 1];
  if (!e && !h) return "";
  return `<div class="scale"><span><b>Easier</b> ${e ? esc(e.name) : "<i>easiest step</i>"}</span><span><b>Harder</b> ${h ? esc(h.name) : "<i>hardest step</i>"}</span><button data-ladder="${pl.l.id}" type="button">${esc(pl.l.name)} ladder ›</button></div>`;
}
function renderTraining() {
  setRegion(null);
  const R = D.training.refs;
  let h = `<section class="libhero wrap"><h1 class="disp">Training library</h1><p>Exercises sorted by movement pattern, each ladder from easiest to hardest. Use it to build a training plan for an athlete or to scale an exercise up or down.</p>
  <div class="chips">${D.training.patterns.map((p) => `<button class="chip" data-ladder="${p.ladders[0].id}" type="button">${esc(p.name)}</button>`).join("")}</div></section><div class="wrap" style="padding-bottom:90px">`;
  for (const p of D.training.patterns) {
    h += `<section class="sect" id="pt-${p.id}" style="padding-top:36px"><div class="eyebrow">${esc(p.name)}</div><p class="pat-about">${esc(p.about)}</p><div class="ladders">`;
    for (const l of p.ladders) {
      h += `<article class="ladder" id="ld-${l.id}"><h3 class="disp">${esc(l.name)}</h3><ol>${l.steps.map((s) => `<li><span>${esc(s.name)}</span>${s.pt ? `<button class="ptlink" data-jump="${s.pt}" type="button"><span class="schooltag">Parker University</span>PT lab guide ›</button>` : ""}</li>`).join("")}</ol>
      <div class="why"><h4>Why this order</h4><p>${esc(l.why)}</p>${l.refs.map((k) => R[k]).filter(Boolean).map((r) => `<div class="lref">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.cite)} ↗</a>` : esc(r.cite)}${copyBtn(cite(r.cite, r.url), "reference")}</div>`).join("")}</div></article>`;
    }
    h += `</div></section>`;
  }
  $("#view").innerHTML = h + `</div>`;
}

// ---------- routing (hash, so Back works) ----------
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function route() {
  const [, kind, arg] = location.hash.match(/^#\/?([a-z]*)\/?(.*)$/) || [];
  const a = decodeURIComponent(arg || "");
  closePalette();
  if (kind === "c" && D.protocols.some((p) => p.id === a)) {
    if (S.id !== a) Object.assign(S, { id: a, side: "", level: 0, open: new Set() });
    S.view = "plan";
  } else if (kind === "r" && REGIONS.some((r) => r[0] === a)) { S.view = "region"; S.region = a; }
  else if (kind === "training") S.view = "training";
  else if (kind === "screening") { if (S.view !== kind) S.filter = ""; S.view = kind; }
  else if (kind === "exercises") { S.view = "exercises"; S.exId = D.move.exercises.some((e) => e.id === a) ? a : ""; if (!S.exId && !a) S.exCat = ""; else if (!S.exId) S.exCat = a; }
  else if (kind === "codes") S.view = "codes";
  else if (kind === "ortho" || kind === "neuro") { S.view = "exam"; if (S.book !== kind) { S.xq = ""; S.xgroup = ""; } S.book = kind; S.topic = X.topic.has(a) ? a : ""; if (!S.topic) S.xgroup = ""; }
  else if (kind === "flags") { S.view = "flags"; S.therapy = a; }
  else if (kind === "practice") S.view = "practice";
  else S.view = "home";
  const depth = { home: 0, screening: 0, exercises: 0, codes: 0, exam: 0, practice: 0, flags: S.therapy ? 1 : 0, region: 1, plan: 2 }[S.view] ?? 0;
  const back = depth < lastDepth;
  lastDepth = depth;
  const swap = () => {
    render(); window.scrollTo(0, 0);
    const view = $("#view");
    view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter");
    if (morphFrom) { const hero = view.querySelector(".ctile, .rhero, .chero, .libhero"); if (hero) hero.style.viewTransitionName = "morph"; }
    if (S.jump) { const el = document.getElementById(S.jump); S.jump = ""; if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); } }
  };
  const from = morphFrom; morphFrom = null;
  if (!firstRoute && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.dataset.dir = back ? "back" : "fwd";
    if (from) from.style.viewTransitionName = "morph";
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {});
    vt.finished.catch(() => {}).finally(() => { document.querySelectorAll("[style*='view-transition-name']").forEach((el) => (el.style.viewTransitionName = "")); });
  } else swap();
  firstRoute = false;
}
// page-change animation state: the tile or card that was clicked grows into the next page's header
let morphFrom = null, lastDepth = 0, firstRoute = true;

// ---------- copy ----------
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast("Copied");
  if (btn && btn.classList.contains("copy")) { const was = btn.dataset.label || (btn.dataset.label = btn.textContent); btn.textContent = "Copied"; btn.classList.add("done"); setTimeout(() => { btn.textContent = was; btn.classList.remove("done"); }, 1400); }
}
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 1600); }

// re-render without losing the scroll position
function update() { const y = window.scrollY; $("#view").classList.remove("enter"); render(); window.scrollTo(0, y); }

// ---------- events ----------
function toggleSet(set, k) { set.has(k) ? set.delete(k) : set.add(k); }
// in-page section links (#plan, #treat...) scroll instead of changing the route
document.addEventListener("click", (e) => {
  const a = e.target.closest('.toc a, .sn-links a'); if (!a) return;
  const el = document.getElementById(a.getAttribute("href").slice(1)); if (!el) return;
  e.preventDefault(); el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-ex],[data-excat],[data-goscreen],[data-xgroup],[data-topic],[data-therapy],[data-ladder],[data-id],[data-go],[data-side],[data-open],[data-level],[data-copy],[data-jump],[data-region],[data-result],[data-filter],#theme");
  if (!t) return;
  if (t.matches(".rtile, .fcard, .crow, .ccard")) morphFrom = t;
  if (t.dataset.ex) return go(`#/exercises/${t.dataset.ex}`);
  if (t.dataset.excat !== undefined) { const c = MOVE_CATS.find((c) => c.id === t.dataset.excat); const first = c && D.move.exercises.find((e) => moveCat(e) === c); return go(first ? `#/exercises/${first.id}` : "#/exercises"); }
  if (t.dataset.goscreen) { S.filter = ""; S.jump = "as-" + t.dataset.goscreen; return go("#/screening"); }
  if (t.dataset.xgroup !== undefined) { S.xgroup = t.dataset.xgroup; S.xq = ""; const g = X.books.find((b) => b.id === S.book).groups.find((g) => g.id === S.xgroup); return go(`#/${S.book}${g ? "/" + g.topics[0].id : ""}`); }
  if (t.dataset.topic) { const bk = t.dataset.book || S.book; return go(`#/${bk}/${t.dataset.topic}`); }
  if (t.dataset.therapy !== undefined) return go(t.dataset.therapy ? `#/flags/${t.dataset.therapy}` : "#/flags");
  if (t.dataset.ladder) { S.jump = "ld-" + t.dataset.ladder; return go("#/training"); }
  if (t.dataset.id) return go(`#/c/${t.dataset.id}`);
  if (t.dataset.go) return go(t.dataset.go === "home" ? "#/" : `#/${t.dataset.go}`);
  if (t.dataset.region) return go(`#/r/${encodeURIComponent(t.dataset.region)}`);
  if (t.dataset.side) { S.side = S.side === t.dataset.side ? "" : t.dataset.side; return update(); }
  if (t.dataset.open) { toggleSet(S.open, t.dataset.open); return update(); }
  if (t.dataset.level) { S.level = +t.dataset.level; return update(); }
  if (t.dataset.copy) { e.stopPropagation(); return copyText(COPIES[+t.dataset.copy], t); }
  if (t.dataset.jump) return go(`#/exercises/${t.dataset.jump}`);
  if (t.dataset.result) { const [id, r] = t.dataset.result.split("|"); S.result.get(id) === r ? S.result.delete(id) : S.result.set(id, r); return update(); }
  if (t.dataset.filter !== undefined) { S.filter = t.dataset.filter; return update(); }
  if (t.id === "theme") { setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); return update(); }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return openPalette(); }
  if (e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); return openPalette(); }
  if (e.target.classList && e.target.classList.contains("sinput")) {
    const drop = e.target.closest(".sbox").querySelector(".drop");
    if (e.key === "Escape") { closePalette(); return e.target.blur(); }
    if (drop.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, hits.length - 1); renderResults(e.target.value, drop); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); renderResults(e.target.value, drop); }
    else if (e.key === "Enter" && hits[sel]) { e.preventDefault(); const b = drop.querySelector('[aria-selected="true"]'); e.target.value = ""; if (b) b.click(); }
    return;
  }
  if (e.key === "Escape") return closePalette();
  if ((e.key === " " || e.key === "Enter") && e.target.matches('[role="checkbox"]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener("input", (e) => { if (e.target.classList.contains("sinput")) { sel = 0; showResults(e.target); } });
document.addEventListener("focusin", (e) => { if (e.target.classList.contains("sinput") && e.target.value.trim()) showResults(e.target); });
document.addEventListener("pointerdown", (e) => { if (activeBox && !activeBox.contains(e.target)) closePalette(); });
document.addEventListener("input", (e) => { if (e.target.id === "xq") { S.xq = e.target.value; S.xfocus = true; const y = window.scrollY; render(); window.scrollTo(0, y); } });
window.addEventListener("hashchange", route);

function setTheme(t) { document.documentElement.dataset.theme = t; $("#theme").setAttribute("aria-label", `Switch to ${t === "dark" ? "light" : "dark"} mode`); try { localStorage.setItem("atp-theme", t); } catch {} }

const DATA_V = 32; // bump with the ?v= in index.html so browsers fetch new data
(async function init() {
  let saved = null; try { saved = localStorage.getItem("atp-theme"); } catch {}
  setTheme(saved || "dark");
  const [protocols, school, icd, codes, move, training, exam, safety] = await Promise.all(["protocols", "school", "icd", "codes", "school_movement", "training", "exam", "safety"].map((n) => fetch(`data/${n}.json?v=${DATA_V}`).then((r) => r.json())));
  D.protocols = protocols; D.school = school.rows; D.icd = icd; D.codes = codes; D.move = move; D.training = training; indexTraining(); examLoad(exam, safety);
  route();
})();
