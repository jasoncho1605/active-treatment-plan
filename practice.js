// Practice mode: quiz and flashcards built from the lab manual special tests (exam.json).
// Every question and answer comes straight from the manuals; nothing is made up here.
"use strict";
const P = { book: "ortho", groups: new Set(), mode: "quiz", round: null, i: 0, picked: null, shown: false, onlyMissed: false };
const P_LEN = 10;
const pnorm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function missedKeys() { try { return new Set(JSON.parse(localStorage.getItem("atp-missed") || "[]")); } catch { return new Set(); } }
function saveMissed(set) { try { localStorage.setItem("atp-missed", JSON.stringify([...set])); } catch {} }

// every test once per region, with the topics (conditions) the manual lists it under
function practicePool(bookId, groupIds) {
  const b = X.books.find((x) => x.id === bookId);
  const items = new Map();
  for (const g of b.groups) {
    if (groupIds && groupIds.size && !groupIds.has(g.id)) continue;
    for (const t of g.topics) for (const x of t.tests) {
      if (!x.positive && !x.abnormal && !x.steps) continue;
      const key = `${b.id}|${g.id}|${x.name}`;
      let it = items.get(key);
      if (!it) { it = { key, x, b, g, home: t, topics: [], pos: x.positive || x.abnormal || "", posLabel: x.positive ? "Positive" : "Abnormal" }; items.set(key, it); }
      if (!t.id.endsWith("-videos") && !it.topics.includes(t)) it.topics.push(t);
    }
  }
  return [...items.values()];
}

// three wrong answers, closest first (same region, then the whole book), never one that would also be right
function distractors(it, pool, all, ok, label) {
  const near = shuffle(pool.filter((o) => o.g === it.g)), far = shuffle(all.filter((o) => o.g !== it.g));
  const out = [], seen = new Set([pnorm(label(it))]);
  for (const o of [...near, ...far]) {
    if (out.length === 3) break;
    const l = label(o); if (!l || seen.has(pnorm(l)) || !ok(o)) continue;
    seen.add(pnorm(l)); out.push(l);
  }
  return out;
}

// words that say nothing about which test it is ("pain", "localized"...): a finding needs 3 others to be a question
const GENERIC = new Set("pain painful localized localised recreation reproduction reproduced intense area cannot tell difference weakness dull achy sharp deep apprehension symptom symptoms stiffness with without and/or that this from side sides affected test sign positive increased decreased".split(" "));
function distinct(s) { return new Set((s.toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !GENERIC.has(w))).size; }
function similar(a, b) {
  const w = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) || []);
  const A = w(a), B = w(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
}
function makeQuestion(it, pool, all) {
  const types = [];
  // only ask "which test is positive when…" if that finding belongs to this test alone and says enough to pick it
  if (it.pos && distinct(it.pos) >= 3 && (it.topics.length || it.pos.length >= 45)
      && all.filter((o) => pnorm(o.pos) === pnorm(it.pos)).length === 1) types.push("pos");
  if (it.topics.length) types.push("topic");
  const first = pnorm(it.x.name.split(/[ '’(]/)[0]);
  if (it.x.steps && it.x.steps.length >= 2 && !it.x.steps.some((s) => pnorm(s).includes(first))) types.push("steps");
  for (const type of shuffle(types)) {
    let q, right, wrong;
    if (type === "pos") {
      q = { lead: `Which test is ${it.posLabel.toLowerCase()} when:`, body: it.pos };
      right = it.x.name;
      // a wrong answer must not also fit: skip tests from the same condition, near-identical findings,
      // and, for the video-page tests (no condition listed), anything in the same region
      const mine = new Set(it.topics.map((t) => t.id));
      wrong = distractors(it, pool, all, (o) => o.pos && pnorm(o.pos) !== pnorm(it.pos) && similar(o.pos, it.pos) < 0.5
        && similar(o.x.also || "", it.pos) < 0.5 && similar(o.pos, it.x.also || "") < 0.5
        && !o.topics.some((t) => mine.has(t.id)) && (it.topics.length && o.topics.length || o.g !== it.g), (o) => o.x.name);
    } else if (type === "steps") {
      q = { lead: "Which test is this?", steps: it.x.steps };
      right = it.x.name;
      wrong = distractors(it, pool, all, (o) => o.x.steps, (o) => o.x.name);
    } else {
      const t = it.topics[Math.floor(Math.random() * it.topics.length)];
      const holds = new Set(all.filter((o) => pnorm(o.x.name) === pnorm(it.x.name)).flatMap((o) => o.topics.map((x) => x.id)));
      const topics = [];
      for (const b of X.books) if (b === it.b) for (const g of b.groups) for (const tp of g.topics) if (!tp.id.endsWith("-videos")) topics.push({ g, t: tp });
      const near = shuffle(topics.filter((o) => o.g === it.g)), far = shuffle(topics.filter((o) => o.g !== it.g));
      wrong = []; const seen = new Set([pnorm(t.title)]);
      for (const o of [...near, ...far]) { if (wrong.length === 3) break; if (holds.has(o.t.id) || seen.has(pnorm(o.t.title))) continue; seen.add(pnorm(o.t.title)); wrong.push(o.t.title); }
      q = { lead: `Your ${it.b.id === "ortho" ? "orthopedics" : "neurology"} lab manual lists this test under which ${it.b.id === "ortho" ? "condition" : "section"}?`, body: it.x.name, big: true };
      right = t.title;
    }
    if (wrong.length < 3) continue;
    return { it, type, ...q, right, options: shuffle([right, ...wrong]) };
  }
  return null;
}

function startRound(onlyMissed) {
  const all = practicePool(P.book, null);
  let pool = practicePool(P.book, P.groups);
  if (onlyMissed) { const m = missedKeys(); pool = practicePool(P.book, null).filter((o) => m.has(o.key)); }
  const qs = [];
  for (const it of shuffle(pool)) {
    if (qs.length === P_LEN) break;
    const q = P.mode === "cards" ? { it, card: true } : makeQuestion(it, pool.length >= 4 ? pool : all, all);
    if (q) qs.push(q);
  }
  P.round = { qs, score: 0, missed: [] }; P.i = 0; P.picked = null; P.shown = false; P.onlyMissed = !!onlyMissed;
}

function answerHTML(it) {
  const x = it.x;
  let h = `<div class="pq-ans"><div class="pq-ans-h"><b>${esc(x.name)}</b>${x.aka ? `<span class="aka">Also called ${esc(x.aka)}</span>` : ""}</div>`;
  if (x.steps) h += x.steps.length > 1 ? ol(x.steps) : `<p>${esc(x.steps[0])}</p>`;
  const row = (k, v, c) => `<div class="xf"><span class="mini ${c}">${k}</span><span>${esc(v)}</span></div>`;
  if (x.positive) h += row("Positive", x.positive, "X");
  if (x.normal) h += row("Normal", x.normal, "S");
  if (x.abnormal) h += row("Abnormal", x.abnormal, "X");
  if (x.also) h += `<div class="xnote">${esc(x.also)}</div>`;
  if (it.topics.length) h += `<div class="xnote">Listed under: ${esc(it.topics.map((t) => t.title).join(", "))}</div>`;
  h += `<div class="pq-links">${x.video ? `<a class="vid" href="${esc(x.video)}" target="_blank" rel="noopener">▶ Watch video</a>` : ""}<button class="vid" data-topic="${it.home.id}" data-book="${it.b.id}" type="button">Open in lab manual ›</button></div></div>`;
  return h;
}

function renderPractice() {
  setRegion(null);
  if (!P.round) return renderPracticeSetup();
  const R = P.round;
  if (P.i >= R.qs.length) return renderPracticeDone();
  const q = R.qs[P.i];
  let h = `<div class="wrap prac"><div class="pq-top"><button class="back" data-pq="quit" type="button">‹ Practice</button><span class="pq-count">${P.i + 1} / ${R.qs.length}</span></div>
  <div class="pq-bar"><i style="width:${(P.i / R.qs.length) * 100}%"></i></div>
  <div class="eyebrow">${esc(q.it.g.title)}</div>`;
  if (q.card) {
    h += `<div class="pq-card"><h2 class="disp pq-name">${esc(q.it.x.name)}</h2><p class="muted">How do you do it, and what does a ${q.it.posLabel.toLowerCase()} result look like?</p></div>`;
    if (!P.shown) h += `<div class="pq-next"><button class="pillbtn" data-pq="show" type="button">Show answer</button><span class="pq-hint">Space</span></div>`;
    else h += answerHTML(q.it) + `<div class="pq-next"><button class="pillbtn ghost" data-pq="miss" type="button">Missed it</button><button class="pillbtn" data-pq="got" type="button">Got it</button><span class="pq-hint">1 missed · 2 got it</span></div>`;
  } else {
    h += `<div class="pq-card"><p class="pq-lead">${esc(q.lead)}</p>${q.steps ? ol(q.steps) : q.big ? `<h2 class="disp pq-name">${esc(q.body)}</h2>` : `<p class="pq-body">${esc(q.body)}</p>`}</div>
    <div class="pq-opts" role="group" aria-label="Answers">${q.options.map((o, k) => {
      let st = ""; if (P.picked !== null) st = o === q.right ? "right" : o === P.picked ? "wrong" : "dim";
      return `<button class="qopt ${st}" data-pqopt="${k}" type="button" ${P.picked !== null ? "disabled" : ""}><span class="k">${k + 1}</span><span>${esc(o)}</span></button>`;
    }).join("")}</div>`;
    if (P.picked !== null) {
      const ok = P.picked === q.right;
      h += `<div class="pq-verdict ${ok ? "ok" : "no"}">${ok ? "Correct" : `Not quite. It's ${esc(q.right)}.`}</div>${answerHTML(q.it)}
      <div class="pq-next"><button class="pillbtn" data-pq="next" type="button">${P.i + 1 < R.qs.length ? "Next question" : "See results"}</button><span class="pq-hint">Enter</span></div>`;
    } else h += `<p class="pq-hint" style="margin-top:14px">Press 1 to 4 to answer</p>`;
  }
  $("#view").innerHTML = h + `</div>`;
}

function renderPracticeSetup() {
  const b = X.books.find((x) => x.id === P.book);
  const miss = [...missedKeys()].filter((k) => k.startsWith(P.book + "|")).length;
  const n = practicePool(P.book, P.groups).length;
  let h = `<section class="libhero xhero wrap"><h1 class="disp">Practice</h1><p>Quiz yourself on the special tests before your lab practical. Every question comes from your lab manuals.</p><div class="srcline"><span class="schooltag">Parker University</span>${esc(b.source)}</div></section>
  <div class="wrap pq-setup">
    <div class="eyebrow">Exam</div><div class="chips" role="group" aria-label="Exam">${X.books.map((x) => `<button class="chip" data-pqbook="${x.id}" aria-pressed="${x.id === P.book}" type="button">${esc(x.title)}</button>`).join("")}</div>
    <div class="eyebrow">Regions</div><div class="chips" role="group" aria-label="Regions"><button class="chip" data-pqgroup="" aria-pressed="${!P.groups.size}" type="button">All</button>${b.groups.map((g) => {
      const c = XREGION[g.id] ? regionOf(XREGION[g.id])[2] : "";
      return `<button class="chip" data-pqgroup="${g.id}" aria-pressed="${P.groups.has(g.id)}" type="button">${c ? `<span class="cdot" style="background:${c}"></span>` : ""}${esc(g.title)}</button>`;
    }).join("")}</div>
    <div class="eyebrow">How</div><div class="chips" role="group" aria-label="Practice type">
      <button class="chip" data-pqmode="quiz" aria-pressed="${P.mode === "quiz"}" type="button">Quiz: pick the answer</button>
      <button class="chip" data-pqmode="cards" aria-pressed="${P.mode === "cards"}" type="button">Flashcards: say it, then check</button></div>
    <div class="pq-go"><button class="pillbtn" data-pq="start" type="button" ${n ? "" : "disabled"}>Start ${Math.min(P_LEN, n)} questions</button>${miss ? `<button class="pillbtn ghost" data-pq="missed" type="button">Practice my misses (${miss})</button>` : ""}</div>
  </div>`;
  $("#view").innerHTML = h;
}

function renderPracticeDone() {
  const R = P.round, n = R.qs.length;
  const pct = n ? Math.round((R.score / n) * 100) : 0;
  let h = `<div class="wrap prac"><div class="pq-top"><button class="back" data-pq="quit" type="button">‹ Practice</button></div>
  <div class="pq-score"><div class="disp">${R.score} / ${n}</div><p>${pct === 100 ? "Perfect round." : pct >= 80 ? "Nearly there." : pct >= 50 ? "Getting there. Run your misses again." : "Keep going. Run your misses again."}</p></div>`;
  if (R.missed.length) h += `<div class="eyebrow" style="margin:28px 0 12px">Review these</div>${R.missed.map(answerHTML).join("")}`;
  const miss = [...missedKeys()].filter((k) => k.startsWith(P.book + "|")).length;
  h += `<div class="pq-next"><button class="pillbtn" data-pq="again" type="button">Next round</button>${miss ? `<button class="pillbtn ghost" data-pq="missed" type="button">Practice my misses (${miss})</button>` : ""}<button class="pillbtn ghost" data-pq="quit" type="button">Change regions</button></div></div>`;
  $("#view").innerHTML = h;
}

function pqRecord(ok) {
  const R = P.round, it = R.qs[P.i].it, m = missedKeys();
  if (ok) { R.score++; m.delete(it.key); } else { R.missed.push(it); m.add(it.key); }
  saveMissed(m);
}
function pqAnswer(k) {
  const q = P.round.qs[P.i]; if (q.card || P.picked !== null || !q.options[k]) return;
  P.picked = q.options[k]; pqRecord(P.picked === q.right); update();
}
function pqNext() { P.i++; P.picked = null; P.shown = false; render(); window.scrollTo(0, 0); }

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-pq],[data-pqopt],[data-pqbook],[data-pqgroup],[data-pqmode]");
  if (!t) return;
  if (t.dataset.pqbook) { P.book = t.dataset.pqbook; P.groups.clear(); return update(); }
  if (t.dataset.pqgroup !== undefined) { const g = t.dataset.pqgroup; if (!g) P.groups.clear(); else toggleSet(P.groups, g); return update(); }
  if (t.dataset.pqmode) { P.mode = t.dataset.pqmode; return update(); }
  if (t.dataset.pqopt !== undefined) return pqAnswer(+t.dataset.pqopt);
  const a = t.dataset.pq;
  if (a === "start" || a === "again") { startRound(a === "again" && P.onlyMissed); if (P.onlyMissed && !P.round.qs.length) startRound(false); render(); return window.scrollTo(0, 0); }
  if (a === "missed") { startRound(true); render(); return window.scrollTo(0, 0); }
  if (a === "quit") { P.round = null; render(); return window.scrollTo(0, 0); }
  if (a === "show") { P.shown = true; return update(); }
  if (a === "got" || a === "miss") { pqRecord(a === "got"); return pqNext(); }
  if (a === "next") return pqNext();
});
document.addEventListener("keydown", (e) => {
  if (S.view !== "practice" || !P.round || P.i >= P.round.qs.length) return;
  if (/input|textarea/i.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  const q = P.round.qs[P.i];
  if (q.card) {
    if (!P.shown && (e.key === " " || e.key === "Enter")) { e.preventDefault(); P.shown = true; return update(); }
    if (P.shown && (e.key === "1" || e.key === "2")) { e.preventDefault(); pqRecord(e.key === "2"); return pqNext(); }
    return;
  }
  if (P.picked === null && /^[1-4]$/.test(e.key)) { e.preventDefault(); return pqAnswer(+e.key - 1); }
  if (P.picked !== null && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return pqNext(); }
});
