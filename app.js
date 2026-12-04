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
const S = { xgroup: "", book: "ortho", topic: "", therapy: "", xq: "", view: "home", region: null, id: null, side: "", level: 0, open: new Set(), result: new Map(), filter: "", jump: "" };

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
  const map = { home: "home", region: "home", plan: "home", screening: "screening", exercises: "exercises", training: "training", codes: "codes", flags: "flags", exam: S.book };
  document.querySelectorAll(".gn-links button").forEach((b) => b.setAttribute("aria-current", b.dataset.go === map[S.view] ? "page" : "false"));
}

function render() {
  navState();
  $("#subnav").innerHTML = "";
  COPIES.length = 0;
  const f = { home: renderHome, region: renderRegion, plan: renderPlan, screening: renderScreening, exercises: renderExercises, training: renderTraining, codes: renderCodes, exam: renderExam, flags: renderFlags }[S.view] || renderHome;
  f();
}

// ---------- home ----------
function renderHome() {
  setRegion(null);
  let h = `<section class="hero wrap"><h1 class="disp">Active<br>Treatment Plan</h1><div class="eyebrow">Backed by Parker University's evidence</div>
  <p>You have the diagnosis. See what Parker University's evidence supports, with the exact exercises and doses.</p>
  <button class="bigsearch" data-search type="button"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Search injury, e.g. rolled ankle<kbd>Ctrl K</kbd></button></section>`;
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
  let h = `<section class="rhero"><div class="wrap"><h1 class="disp">${esc(short)}</h1></div></section><div class="wrap" style="padding-bottom:90px"><div class="clist">`;
  h += list.map((p) => { const icd = D.icd[p.id]; return `<button class="crow" data-id="${p.id}" type="button"><span><div class="nm">${esc(p.name)}${p.kind === "refer" ? `<span class="refer">Refer out</span>` : ""}</div>${p.aliases.length ? `<div class="sub">${esc(p.aliases.slice(0, 3).join(" · "))}</div>` : ""}</span>${icd ? `<span class="icdchip">${esc(icd.code)}</span>` : "<span></span>"}${chev}</button>`; }).join("");
  $("#view").innerHTML = h + `</div></div>`;
}

// ---------- condition ----------
function renderPlan() {
  const p = current();
  if (!p) { S.view = "home"; return render(); }
  setRegion(p.region);
  const icd = D.icd[p.id];
  const [, short] = regionOf(p.region);
  $("#subnav").innerHTML = `<div class="subnav"><div class="wrap"><span class="sn-title">${esc(p.name)}</span><span class="sn-links"><a href="#plan">Plan</a><a href="#about">Exam</a><a href="#evidence">Evidence</a></span></div></div>`;

  const t = timelineStat(p);
  let h = `<section class="chero"><div class="wrap"><div class="eyebrow">${esc(short)}${p.kind === "refer" ? " · Refer out" : ""}</div><h1 class="disp">${esc(p.name)}</h1>`;
  if (icd) h += `<div class="icdline"><span class="k">ICD-10</span><span class="code disp">${esc(icdCode(icd))}</span><span class="nm">${esc(icd.name)}</span>${icd.school ? `<span class="schooltag">Parker University</span>` : ""}</div>`;
  else h += `<div class="icdline"><span class="k">ICD-10</span><span class="nocode">No confirmed code. Look it up in VO.</span></div>`;
  h += `<div class="stats">`;
  if (p.kind !== "refer") h += `<div><span>Levels</span><b>${p.phases.length}</b></div><div><span>${t[0]}</span><b>${esc(t[1])}</b></div><div><span>Sources</span><b>${p.sources.length}</b></div>`;
  if (icd && icd.right) h += `<div class="seg" role="group" aria-label="Side">${[["left", "Left"], ["right", "Right"]].map(([v, l]) => `<button data-side="${v}" aria-pressed="${S.side === v}" type="button">${l}</button>`).join("")}</div>`;
  h += `</div></div></section>`;

  h += `<div class="wrap work"><div><div class="planhead" id="plan">`;
  if (p.kind === "refer" && p.refer) {
    const r = p.refer;
    h += `<h2 class="disp">Refer out</h2><p>${esc(r.urgency)} referral: ${esc(r.to)}</p></div><div class="group" style="margin-top:24px;padding:24px 28px">${r.action.length ? `<div class="eyebrow">What to do</div><ul>${r.action.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}${r.avoid.length ? `<div class="eyebrow" style="margin-top:14px">Do not</div><ul>${r.avoid.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}</div>`;
  } else {
    h += `<h2 class="disp">Treatment plan</h2><p>Click any option to see exactly what it is.</p></div>`;
    const opts = options(p);
    const tiers = [["S", "Recommended by Parker University", (o) => o.v.code === "S"], ["M", "Mixed evidence", (o) => o.v.code === "M"], ["N", "Not rated by Parker University", (o) => !o.v.code], ["X", "Not recommended", (o) => o.v.code === "X"]];
    for (const [k, title, f] of tiers) {
      const list = opts.filter(f);
      if (!list.length) continue;
      h += `<section class="tier"><div class="eyebrow"><span class="lamp ${k}"></span>${title}</div><div class="group">${list.map((o) => optHTML(p, o)).join("")}</div></section>`;
    }
  }
  h += infosHTML(p) + `</div></div>`;
  $("#view").innerHTML = h;
}

function optHTML(p, o) {
  const open = S.open.has(o.key);
  const cpt = billing(o.col).replace("*", "");
  const [k, st] = statusOf(o);
  let h = `<div class="opt ${open ? "open" : ""}"><div class="opt-main" data-open="${o.key}"><span><div class="t">${esc(o.title)}</div><div class="s">${cpt ? `<span class="cpt">${esc(cpt)}</span>` : ""}<span>${esc(o.detail)}</span>${o.v.plain ? `<span>${esc(o.v.plain)}</span>` : ""}${billing(o.col).endsWith("*") ? "<span>Billable Items</span>" : ""}</div></span><span class="status ${k}">${st}</span><button class="caret" type="button" aria-label="${open ? "Hide" : "Show"} details" aria-expanded="${open}">›</button></div>`;
  if (!open) return h + `</div>`;
  h += `<div class="detail">` + beforeHTML(o.key);
  if (o.key === "exercise") {
    const ph = p.phases[S.level];
    h += `<div class="levels" role="group" aria-label="Level">${p.phases.map((_, i) => `<button data-level="${i}" aria-pressed="${S.level === i}" type="button">Level ${i + 1}</button>`).join("")}</div><div class="lvl-title">${esc(ph.title.replace(/^Phase \d+: /, ""))}</div><div class="lvl-goal">${esc(ph.goal)}</div><div class="lvl-copy">${copyBtn((ph.exercises.some((e) => e.pt) ? ph.exercises.filter((e) => e.pt) : ph.exercises).map((e) => exCopy(e.name, e.dose)).join("\n"), `level ${S.level + 1}`).replace(">Copy<", `>Copy level ${S.level + 1}<`)}</div>`;
    const exRow = (ex) => `<div class="item ex"><span><div class="kind">${esc(kindOf(ex.name))}</div><div class="nm">${esc(ex.name)}</div>${ex.pt ? `<button class="ptlink" data-jump="${ex.pt}" type="button"><span class="schooltag">Parker University</span>PT lab guide ›</button>` : ""}${ex.pt && exById(ex.pt)?.video ? `<a class="vid sm" href="${esc(exById(ex.pt).video)}" target="_blank" rel="noopener">▶ Video</a>` : ""}<div class="cue">${esc(ex.cue)}</div>${scaleHTML(placeOf(ex.name))}</span>${doseHTML(ex.dose)}${copyBtn(exCopy(ex.name, ex.dose), ex.name)}</div>`;
    const parker = ph.exercises.filter((e) => e.pt), others = ph.exercises.filter((e) => !e.pt);
    h += parker.length ? parker.map(exRow).join("") : `<div class="note" style="margin:10px 0">No Parker University exercise for this level yet.</div>`;
    if (others.length) h += `<details class="more-ex"><summary>More exercises (not from the PT lab guide)</summary>${others.map(exRow).join("")}</details>`;
    h += `<div class="note"><b>Move up when:</b> ${esc(ph.progressWhen)}</div>`;
  } else if (o.key === "education") {
    h += `<div class="note" style="margin-top:0;font-size:15px">${esc(p.edu)}</div>`;
  } else if (o.items.length) {
    if (o.key === "adjust") h += `<div class="warn">${p.region === "Neck and upper back" ? "Before cervical manipulation: screen for cervical arterial dysfunction and instability, and get informed consent." : "Before manipulation: rule out fracture, instability, bone weakening disease and anticoagulant use. Get informed consent."}</div>`;
    o.items.forEach((it) => {
      const code = itemCode(p, it);
      h += `<div class="item ${code === "X" ? "x" : ""}"><span><div class="nm">${esc(it.name)}</div><div class="cue">${esc(it.detail)}</div>${it.ref && p.sources[it.ref - 1] ? `<div class="isrc">${p.sources[it.ref - 1].url ? `<a href="${esc(p.sources[it.ref - 1].url)}" target="_blank" rel="noopener">${esc(p.sources[it.ref - 1].cite)} ↗</a>` : esc(p.sources[it.ref - 1].cite)}</div>` : ""}</span><span class="mini ${code}">${TAGTEXT[code] || code}</span></div>`;
    });
  } else h += `<div class="note" style="margin-top:0">No specific technique listed for this condition. See Parker University's guidance below.</div>`;
  const refs = o.col ? schoolRows(p.id).filter((r) => r.marks[o.col]) : [];
  if (refs.length) h += `<div class="refs">${refs.map((r) => { const m = r.marks[o.col]; return `<div class="ref"><span class="schooltag">Parker University</span><span class="mini ${m === "rec" ? "S" : m === "not" ? "X" : "M"}">${m === "rec" ? "Recommended" : m === "not" ? "Not recommended" : "Unclear"}</span>${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.reference)} ↗</a>` : `<span>${esc(r.reference)}</span>`}${copyBtn(cite(r.reference, r.link), "reference")}</div>`; }).join("")}</div>`;
  return h + `</div></div>`;
}

function doseHTML(dose) {
  const f = setsReps(dose);
  if (f === dose && !/^\d+\s*x/i.test(dose)) return `<span class="dose"><small>${esc(dose)}</small></span>`;
  const m = f.match(/^(\d+ sets \/ [^,]+?)(?:,\s*(.*))?$/);
  if (!m) return `<span class="dose"><small>${esc(f)}</small></span>`;
  return `<span class="dose">${esc(m[1])}${m[2] ? `<small>${esc(m[2])}</small>` : ""}</span>`;
}

function infosHTML(p) {
  let h = `<div class="infos" id="about">`;
  h += examLinksHTML(p);
  if (p.recognize) h += `<details class="info"><summary>Recognize</summary><div class="body"><div><b>Who:</b> ${esc(p.recognize.who)}</div><div><b>Presents with:</b> ${esc(p.recognize.signs)}</div><div><b>Exam:</b> ${esc(p.recognize.exam)}</div></div></details>`;
  if (p.flags && p.flags.length && p.kind !== "refer") h += `<details class="info"><summary><span class="lamp X"></span>Red flags: refer out if</summary><div class="body"><ul>${p.flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div></details>`;
  const rows = schoolRows(p.id);
  h += `<span id="evidence"></span>`;
  if (rows.length) h += `<details class="info" open><summary><span class="schooltag">Parker University</span>From Parker University's sheet</summary><div class="body">${rows.map((r) => `<div class="src"><div class="src-h">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener"><b>${esc(r.reference)}</b> ↗</a>` : `<b>${esc(r.reference)}</b>`}${copyBtn(cite(r.reference, r.link), "reference")}</div>${r.notes.map((n) => `<div class="n">${esc(n)}</div>`).join("")}</div>`).join("")}</div></details>`;
  const schoolLinks = new Set(D.school.map((r) => r.link).filter(Boolean));
  h += `<details class="info"><summary>Other sources</summary><div class="body">${p.sources.map((s, i) => `<div class="src"><div class="src-h"><span>${schoolLinks.has(s.url) ? `<span class="schooltag">Parker University</span> ` : ""}${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${i + 1}. ${esc(s.cite)} ↗</a>` : `${i + 1}. ${esc(s.cite)}`}</span>${copyBtn(cite(s.cite, s.url), "reference")}</div></div>`).join("")}</div></details>`;
  return h + `</div>`;
}

// "3 x 12" -> "3 sets / 12 reps", "3 x 30 sec each" -> "3 sets / 30 sec each". Anything else is left as written.
function setsReps(dose) {
  return dose.split(/ or /).map((part) => {
    const m = part.match(/^(\d+)\s*x\s*(\d+(?:\s*to\s*\d+)?)(?:\s*(breaths|steps|rolls|reps|secs?|min|m|s)\b)?(.*)$/i);
    if (!m) return part;
    const unit = !m[3] ? "reps" : /^s/i.test(m[3]) && !/^steps$/i.test(m[3]) ? "sec" : m[3].toLowerCase();
    return `${m[1]} sets / ${m[2]} ${unit}${m[4]}`;
  }).join(" or ");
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

// ---------- exercise library (PT2) ----------
function renderExercises() {
  setRegion(null);
  const weeks = [...new Set(D.move.exercises.map((e) => e.week))];
  const list = D.move.exercises.filter((e) => !S.filter || e.week === S.filter);
  let h = `<section class="libhero wrap"><h1 class="disp">Exercise library</h1><p>Every exercise from your PT lab guide: what it's for, who it's for, the dose, how to cue it and what to watch for. Copy any exercise with its dose.</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(D.move.sources.pt2)}</div>
  <div class="chips" role="group" aria-label="Filter by section"><button class="chip" data-filter="" aria-pressed="${!S.filter}" type="button">All</button>${weeks.map((w) => `<button class="chip" data-filter="${esc(w)}" aria-pressed="${S.filter === w}" type="button">${esc(w)}</button>`).join("")}</div></section>`;
  h += `<div class="wrap libwork"><div class="cards">${list.map(exHTML).join("")}</div></div>`;
  $("#view").innerHTML = h;
}
function exHTML(e) {
  const from = D.move.assessments.filter((a) => a.exercises.includes(e.id));
  let h = `<article class="excard" id="ex-${e.id}"><div class="top"><div><div class="kind">${esc(kindOf(e.name))}</div><div class="disp">${esc(e.name)}</div><div class="wk">${esc(e.week)}${from.length ? ` · For a failed ${from.map((a) => esc(a.name)).join(", ")}` : ""}</div></div><div class="dose"><b>${esc(e.dose)}</b>${copyBtn(exCopy(e.name, e.dose), e.name)}</div></div>${e.video ? `<a class="vid" href="${esc(e.video)}" target="_blank" rel="noopener">▶ PT2 class video ↗</a>` : ""}`;
  const facts = [["Goal", e.goal], ["Primary tissue", e.tissue], ["Use when", e.indication]].filter(([, v]) => v);
  if (facts.length || e.cues.length || e.faults.length) {
    h += `<div class="exgrid">`;
    if (facts.length) h += `<div>${facts.map(([k, v]) => `<h4>${k}</h4><p style="margin-bottom:12px">${esc(v)}</p>`).join("")}</div>`;
    h += `<div class="lookfor"><h4>Look for</h4>${e.faults.length ? `<ul>${e.faults.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : `<span style="color:var(--muted)">The guide lists no faults for this one.</span>`}</div>`;
    if (e.cues.length) h += `<div><h4>Cues</h4><ul>${e.cues.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>`;
    h += `</div>`;
  }
  return h + scaleHTML(placeOfPT(e.id)) + `</article>`;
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
function search(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return D.protocols.filter((p) => {
    const icd = D.icd[p.id];
    const hay = [p.name, ...p.aliases, icd ? `${icd.code} ${icd.right} ${icd.left}` : ""].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  }).slice(0, 40);
}
function renderResults() {
  const q = $("#q").value.trim();
  hits = search(q); sel = Math.min(sel, Math.max(hits.length - 1, 0));
  $("#results").innerHTML = !q ? `<div class="hint">Type a diagnosis like "sciatica" or "runner's knee", or a code like "M54".</div>`
    : hits.length ? hits.map((p, i) => { const icd = D.icd[p.id]; const [, short, fill] = regionOf(p.region); return `<button class="res" role="option" aria-selected="${i === sel}" data-id="${p.id}" type="button"><span class="dot" style="background:${fill}"></span><span><div class="nm">${esc(p.name)}</div><div class="sub">${esc(short)}${p.kind === "refer" ? " · Refer out" : ""}</div></span>${icd ? `<span class="code">${esc(icd.code)}</span>` : "<span></span>"}</button>`; }).join("")
    : "";
  const xh = q ? examSearch(q) : [];
  if (xh.length) $("#results").innerHTML += `<div class="hint" style="padding-top:10px">Exam from your lab manuals</div>` + xh.map(({ t, b, test }) => `<button class="res" data-topic="${t.id}" data-book="${b.id}" type="button"><span class="dot" style="background:var(--muted)"></span><span><div class="nm">${esc(test || t.title)}</div><div class="sub">${esc(test ? t.title : b.title)}</div></span><span class="code">${b.id === "ortho" ? "Ortho" : "Neuro"}</span></button>`).join("");
  else if (q && !hits.length) $("#results").innerHTML = `<div class="hint">No match. Try plain words, part of a code, or a test name.</div>`;
}
function openPalette() { $("#palette").hidden = false; $("#q").value = ""; sel = 0; renderResults(); setTimeout(() => $("#q").focus(), 0); }
function closePalette() { $("#palette").hidden = true; }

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
  else if (kind === "screening" || kind === "exercises") { if (S.view !== kind) S.filter = ""; S.view = kind; }
  else if (kind === "codes") S.view = "codes";
  else if (kind === "ortho" || kind === "neuro") { S.view = "exam"; if (S.book !== kind) { S.xq = ""; S.xgroup = ""; } S.book = kind; S.topic = X.topic.has(a) ? a : ""; if (!S.topic) S.xgroup = ""; }
  else if (kind === "flags") { S.view = "flags"; S.therapy = a; }
  else S.view = "home";
  const depth = { home: 0, screening: 0, exercises: 0, codes: 0, exam: 0, flags: S.therapy ? 1 : 0, region: 1, plan: 2 }[S.view] ?? 0;
  const back = depth < lastDepth;
  lastDepth = depth;
  const swap = () => {
    render(); window.scrollTo(0, 0);
    const view = $("#view");
    view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter");
    if (morphFrom) { const hero = view.querySelector(".rhero, .chero, .libhero"); if (hero) hero.style.viewTransitionName = "morph"; }
    if (S.jump) { const el = document.getElementById(S.jump.startsWith("ld-") ? S.jump : "ex-" + S.jump); S.jump = ""; if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); } }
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
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-xgroup],[data-topic],[data-therapy],[data-ladder],[data-id],[data-go],[data-side],[data-open],[data-level],[data-copy],[data-jump],[data-region],[data-search],[data-result],[data-filter],#theme,.palette");
  if (!t) return;
  if (t.matches(".rtile, .fcard, .crow, .ccard")) morphFrom = t;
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
  if (t.dataset.jump) { S.filter = ""; S.jump = t.dataset.jump; return go("#/exercises"); }
  if (t.dataset.result) { const [id, r] = t.dataset.result.split("|"); S.result.get(id) === r ? S.result.delete(id) : S.result.set(id, r); return update(); }
  if (t.dataset.filter !== undefined) { S.filter = t.dataset.filter; return update(); }
  if (t.dataset.search !== undefined) return openPalette();
  if (t.id === "theme") { setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); return update(); }
  if (t === e.target && t.classList.contains("palette")) return closePalette();
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return openPalette(); }
  if (e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); return openPalette(); }
  if (e.key === "Escape") return closePalette();
  if (!$("#palette").hidden) {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, hits.length - 1); renderResults(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); renderResults(); }
    else if (e.key === "Enter" && hits[sel]) { e.preventDefault(); go(`#/c/${hits[sel].id}`); }
    return;
  }
  if ((e.key === " " || e.key === "Enter") && e.target.matches('[role="checkbox"]')) { e.preventDefault(); e.target.click(); }
});
$("#q").addEventListener("input", () => { sel = 0; renderResults(); });
document.addEventListener("input", (e) => { if (e.target.id === "xq") { S.xq = e.target.value; S.xfocus = true; const y = window.scrollY; render(); window.scrollTo(0, y); } });
window.addEventListener("hashchange", route);

function setTheme(t) { document.documentElement.dataset.theme = t; $("#theme").setAttribute("aria-label", `Switch to ${t === "dark" ? "light" : "dark"} mode`); try { localStorage.setItem("atp-theme", t); } catch {} }

(async function init() {
  let saved = null; try { saved = localStorage.getItem("atp-theme"); } catch {}
  setTheme(saved || "dark");
  const [protocols, school, icd, codes, move, training, exam, safety] = await Promise.all(["protocols", "school", "icd", "codes", "school_movement", "training", "exam", "safety"].map((n) => fetch(`data/${n}.json`).then((r) => r.json())));
  D.protocols = protocols; D.school = school.rows; D.icd = icd; D.codes = codes; D.move = move; D.training = training; indexTraining(); examLoad(exam, safety);
  route();
})();
