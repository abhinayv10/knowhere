(function () {
  "use strict";

  // ---------------------------------------------------------------- helpers
  const LIST = window.COUNTRIES;
  const BY = Object.fromEntries(LIST.map((c) => [c.code, c]));
  const REGIONS = ["Europe", "Asia", "Africa", "Americas", "Oceania"];
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const flagSrc = (code) => `flags/${code.toLowerCase()}.svg`;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const pad = (n) => String(n).padStart(2, "0");
  const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dstr(new Date());
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return dstr(new Date(y, m - 1, d + n)); };
  const byName = (a, b) => a.name.localeCompare(b.name);
  const panel = $("#panel");

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  let V = {};
  function readTheme() {
    V = { hl: cssVar("--hl"), hlStroke: cssVar("--hl-stroke"), neighbor: cssVar("--neighbor"), bad: cssVar("--bad"), good: cssVar("--good"),
      cap: cssVar("--cap"), found: cssVar("--found"), land: cssVar("--land"),
      m: [cssVar("--m0"), cssVar("--m1"), cssVar("--m2"), cssVar("--m3")], muted: cssVar("--muted"),
      ink: { Europe: cssVar("--ink-eu"), Asia: cssVar("--ink-as"), Africa: cssVar("--ink-af"), Americas: cssVar("--ink-am"), Oceania: cssVar("--ink-oc") } };
    WASH = {};
  }
  // Each continent has its own ink, laid on brighter the better you know a country.
  let WASH = {};
  const WASH_STRENGTH = [0.52, 0.7, 0.86, 1];
  function wash(region, lvl) {
    const k = region + lvl;
    return WASH[k] || (WASH[k] = d3.interpolateRgb(V.land, V.ink[region] || V.hl)(WASH_STRENGTH[lvl]));
  }
  readTheme();

  // ---------------------------------------------------------------- map prep
  const topo = window.WORLD_TOPO;
  const geoms = topo.objects.countries;
  const features = topojson.feature(topo, geoms).features;
  const byId = {}, byMapName = {};
  LIST.forEach((c) => { if (c.id) byId[c.id] = c.code; c.mapNames.forEach((n) => (byMapName[n] = c.code)); });
  const featCode = features.map((f) => byMapName[f.properties.name] || byId[f.id] || null);
  const items = features.map((f, i) => ({ feature: f, code: featCode[i], bounds: d3.geoBounds(f) }));
  const NEI = {}, AREA = {};
  LIST.forEach((c) => { NEI[c.code] = new Set(); AREA[c.code] = 0; });
  const nIdx = topojson.neighbors(geoms.geometries);
  features.forEach((f, i) => {
    const c = featCode[i]; if (!c) return;
    AREA[c] += d3.geoArea(f);
    nIdx[i].forEach((j) => { const o = featCode[j]; if (o && o !== c) NEI[c].add(o); });
  });
  const FEATS = {};
  features.forEach((f, i) => { const c = featCode[i]; if (c) (FEATS[c] = FEATS[c] || []).push(f); });
  const CAP = window.CAPITALS || {};
  const groupMap = (groups) => { const m = {}; (groups || []).forEach((g) => g.forEach((k) => (m[k] = (m[k] || []).concat(g.filter((x) => x !== k))))); return m; };
  const LOOK = { flag: groupMap(window.FLAG_LOOKALIKES), name: groupMap(window.NAME_LOOKALIKES) };
  const DECOYS = window.CAPITAL_DECOYS || {};
  const isSmall = (code) => AREA[code] < 3e-4;      // under ~12,000 km²: show a marker
  const canFind = (code) => AREA[code] > 5e-4;      // big enough to click on
  const hasShape = (code) => !!FEATS[code] && !isSmall(code);
  const KM2 = 6371 * 6371;
  function zoomFor(code) {
    const a = Math.sqrt(AREA[code] / Math.PI);
    if (!a) return 5;
    return Math.max(1, Math.min(4.2, 0.2 / Math.sin(Math.min(a, 1.4))));
  }

  const globe = new WorldMap($("#globe"), { items, borders: topojson.mesh(topo, geoms, (a, b) => a !== b), land: topojson.merge(topo, geoms.geometries) });
  if (document.fonts) Promise.all(['800 16px Archivo', '600 13px Archivo'].map((f) => document.fonts.load(f))).then(() => globe.redraw()).catch(() => {});
  const Guide = window.Guide;
  Guide.mount($("#globe-wrap"), globe);
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readTheme(); render(); });

  // ---------------------------------------------------------------- state
  const KEY = "atlasDaily.v1";
  const INTERVALS = [1, 2, 4, 7, 14, 30, 60, 120]; // days until next review, by box
  const LEVELS = ["Just learned", "Learning", "Familiar", "Mastered"];
  const level = (box) => (box <= 1 ? 0 : box <= 3 ? 1 : box <= 5 ? 2 : 3);

  function buildCurriculum(order, keepLearned) {
    let codes;
    if (order === "mixed") {
      const lists = REGIONS.map((r) => LIST.filter((c) => c.region === r).map((c) => c.code));
      codes = [];
      for (let i = 0; codes.length < LIST.length; i++) lists.forEach((l) => { if (l[i]) codes.push(l[i]); });
    } else codes = LIST.map((c) => c.code);
    if (keepLearned) codes = codes.filter((c) => !keepLearned[c]);
    return codes;
  }
  function fresh() {
    return { v: 1, epoch: 0, settings: { goal: 5, order: "regional", typing: true, capMap: true, guide: true }, settingsT: 0, curriculum: buildCurriculum("regional"),
      learned: {}, days: {}, streak: { count: 0, last: null }, drill: {}, blitz: {}, mystery: {} };
  }
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
    if (!raw) return fresh();
    try {
      const s = JSON.parse(raw);
      if (s && s.v === 1) return repair(s);
    } catch (e) { /* fall through */ }
    // Unreadable save: keep a copy so it can be recovered, rather than overwriting it.
    try { localStorage.setItem(KEY + ".unreadable-" + today(), raw); } catch (e) { /* full */ }
    return fresh();
  }
  function repair(s) {
    const f = fresh();
    s.settings = Object.assign(f.settings, s.settings || {});
    s.learned = s.learned || {}; s.days = s.days || {}; s.streak = s.streak || f.streak;
    s.drill = s.drill || {}; s.blitz = s.blitz || {}; s.mystery = s.mystery || {}; s.epoch = s.epoch || 0; s.settingsT = s.settingsT || 0;
    for (const d of Object.values(s.days)) { d.learned = d.learned || []; d.answered = d.answered || 0; d.correct = d.correct || 0; }
    for (const k of Object.keys(s.learned)) if (!BY[k]) delete s.learned[k];
    const cur = (s.curriculum || []).filter((c) => BY[c]);
    LIST.forEach((c) => { if (!cur.includes(c.code)) cur.push(c.code); });
    s.curriculum = cur;
    return s;
  }
  let S = load();
  // Progress carried over from the desktop copy (file://) arrives in the URL hash. Anyone can make such a
  // link, so it may only ADD progress (never replace it, never touch settings) and only after the player agrees.
  let HANDOFF = null;
  if (location.hash.startsWith("#merge=")) {
    const rawHash = location.hash.slice(7);
    history.replaceState(null, "", location.pathname + location.search);
    try {
      const incoming = rawHash.length < 3e6 && JSON.parse(decodeURIComponent(rawHash));
      if (incoming && incoming.v === 1 && incoming.learned && typeof incoming.learned === "object" && !Array.isArray(incoming.learned)) {
        const inc = repair(incoming);
        inc.epoch = S.epoch || 0; inc.settingsT = 0;
        const added = Object.keys(inc.learned).filter((k) => !S.learned[k]).length;
        if (added || Object.keys(inc.days).some((d) => !S.days[d])) HANDOFF = { inc, n: Object.keys(inc.learned).length, added };
      }
    } catch (e) { /* ignore a malformed hand-off */ }
  }
  function offerHandoff() {
    if (!HANDOFF) return;
    const { inc, n, added } = HANDOFF; HANDOFF = null;
    setTimeout(() => {
      if (!confirm(`Bring over progress from your desktop copy of Mapdah?\n\nIt has ${n} learned ${n === 1 ? "country" : "countries"} (${added} new here). This only adds to your progress; nothing here is deleted.`)) return;
      S = repair(window.AtlasSync.merge(S, inc)); save(); render(); toast("Progress from the desktop copy added");
    }, 400);
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { toast("Couldn't save progress in this browser"); return false; } }
  function save() { if (persist()) window.AtlasSync.changed(S); }

  const dayRec = (d = today()) => (S.days[d] = S.days[d] || { learned: [], answered: 0, correct: 0 });
  const learnedCodes = () => Object.keys(S.learned);
  const dueCodes = () => learnedCodes().filter((c) => S.learned[c].due <= today()).sort((a, b) => S.learned[a].due.localeCompare(S.learned[b].due));
  const remainingNew = () => Math.max(0, S.settings.goal - dayRec().learned.length);
  const nextNew = (n) => S.curriculum.filter((c) => !S.learned[c]).slice(0, n);
  const isActive = (d) => { const r = S.days[d]; return !!r && (r.answered > 0 || r.learned.length > 0 || r.mystery > 0); };
  function streakNow() {
    let d = today(), n = 0;
    if (!isActive(d)) d = addDays(d, -1);
    while (isActive(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function bestStreak() {
    const ds = Object.keys(S.days).filter(isActive).sort();
    let best = 0, run = 0, prev = null;
    ds.forEach((d) => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    return best;
  }

  let persistTried = false;
  function keepStorage() {
    if (persistTried || !navigator.storage || !navigator.storage.persist) return;
    persistTried = true;
    navigator.storage.persisted().then((ok) => (ok ? true : navigator.storage.persist())).catch(() => {});
  }
  function markActive() {
    keepStorage();
    const t = today();
    if (S.streak.last !== t) {
      S.streak.count = S.streak.last === addDays(t, -1) ? S.streak.count + 1 : 1;
      S.streak.last = t;
    }
  }
  function learn(code) {
    if (S.learned[code]) return;
    S.learned[code] = { on: today(), box: 0, due: addDays(today(), 1), n: 0, ok: 0, lapses: 0, facets: {}, t: Date.now() };
    dayRec().learned.push(code);
    markActive(); save();
  }
  function record(code, type, correct, mode, retry) {
    const L = S.learned[code];
    if (!retry && mode === "drill") {
      const D = (S.drill[code] = S.drill[code] || {}), f = (D[type] = D[type] || { n: 0, ok: 0 });
      f.n++; if (correct) f.ok++; f.t = Date.now();
      const d = dayRec(); d.answered++; if (correct) d.correct++;
    } else if (!retry && L) {
      L.n++; if (correct) L.ok++; L.t = Date.now();
      const f = (L.facets[type] = L.facets[type] || { n: 0, ok: 0 });
      f.n++; if (correct) f.ok++; f.last = today();
      const d = dayRec(); d.answered++; if (correct) d.correct++;
      if (mode === "review") {
        if (correct) L.box = Math.min(L.box + 1, INTERVALS.length - 1);
        else { L.lapses++; L.box = Math.floor(L.box / 2); }
        L.due = addDays(today(), correct ? INTERVALS[L.box] : 1);
      } else if (mode === "practice" && !correct) {
        L.box = Math.max(0, L.box - 1);
        if (L.due > addDays(today(), 1)) L.due = addDays(today(), 1);
      }
    }
    markActive(); save();
  }

  // ---------------------------------------------------------------- globe modes
  const hint = $("#globe-hint");
  let hoverOn = true;
  function setHint(text, prompt) { hint.innerHTML = text || ""; hint.classList.toggle("prompt", !!prompt); }

  function smallMarkers(colorFor) {
    return LIST.filter((c) => isSmall(c.code)).map((c) => ({ ll: c.ll, code: c.code, r: S.learned[c.code] ? 3.5 : 2.2, color: colorFor(c.code) }));
  }
  function masteryFill(code) { const L = S.learned[code]; return L ? wash(BY[code].region, level(L.box)) : null; }
  // Capital city: a small dark-ringed dot with its name underneath.
  function addCapital(code, pulse) {
    const k = CAP[code]; if (!k || isSmall(code)) return;
    globe.markers.push({ ll: k.ll, r: 4, color: V.cap, pulse: !!pulse, square: true });
    globe.labels.push({ ll: k.ll, text: BY[code].capital, dy: 13, small: true });
  }

  function globeMastery(selected) {
    hoverOn = true;
    const n = learnedCodes().length;
    globe.title = selected ? "" : n ? `as charted by you · ${n} of ${LIST.length} countries` : "waiting to be charted";
    globe.styleFor = (code) => {
      if (!code) return null;
      if (code === selected) return { fill: V.hl, stroke: V.hlStroke };
      const f = masteryFill(code); return f ? { fill: f } : null;
    };
    globe.markers = smallMarkers((k) => masteryFill(k) || V.land);
    globe.labels = [];
    if (selected) {
      globe.markers = globe.markers.filter((m) => m.code !== selected);
      if (isSmall(selected)) globe.markers.push({ ll: BY[selected].ll, code: selected, pulse: true });
      globe.labels.push({ ll: BY[selected].ll, text: BY[selected].name, strong: true, dy: isSmall(selected) ? -18 : 0 });
      addCapital(selected);
    }
    globe.redraw();
  }
  function globeFocus(code, opts = {}) {
    const c = BY[code], nei = NEI[code];
    globe.title = "";
    hoverOn = opts.hover !== false;
    globe.styleFor = (k) => (k === code ? { fill: V.hl, stroke: V.hlStroke } : opts.wrong && k === opts.wrong ? { fill: V.bad } : opts.neighbors !== false && nei.has(k) ? { fill: V.neighbor } : null);
    globe.markers = isSmall(code) ? [{ ll: c.ll, code, pulse: true }] : [];
    globe.labels = [];
    if (opts.labels) {
      nei.forEach((k) => globe.labels.push({ ll: BY[k].ll, text: BY[k].name }));
      globe.labels.push({ ll: c.ll, text: c.name, strong: true, dy: isSmall(code) ? -18 : 0 });
    }
    if (opts.capital) addCapital(code, opts.capital === "pulse");
    if (opts.extra) opts.extra.forEach((m) => globe.markers.push(m));
    globe.redraw();
    globe.flyTo(c.ll, zoomFor(code) * (opts.zoomMul || 1));
  }
  function globePlain() {
    hoverOn = false; globe.title = "";
    globe.styleFor = () => null; globe.markers = []; globe.labels = []; globe.redraw();
  }
  function globeOverview() { globe.overview(1000); }
  function regionView(code) {
    const v = subView(BY[code].sub);
    return { ll: [v.ll[0] + (Math.random() - 0.5) * 4, v.ll[1] + (Math.random() - 0.5) * 6], z: v.z };
  }

  // hover tooltip
  const tip = $("#globe-tip");
  globe.onHover = (code, pt) => {
    if (!code || !hoverOn) { tip.hidden = true; return; }
    const c = BY[code];
    tip.innerHTML = `<img src="${flagSrc(code)}" alt="">${esc(c.name)}`;
    tip.style.left = pt[0] + "px"; tip.style.top = pt[1] + "px"; tip.hidden = false;
  };
  globe.onClick = (hit, pt) => {
    if (VIEW === "quiz" && SES && SES.q && SES.q.click && !SES.answered) return answerClick(hit, pt);
    if (!hit.code) return;
    if (VIEW === "mystery" && MY && !MY.done) {
      const inp = $("#my-input");
      if (inp) { inp.value = BY[hit.code].name; inp.dispatchEvent(new Event("input")); inp.focus(); }
      return;
    }
    if (["home", "intro", "expeditions", "explore", "settings", "stats", "flags", "capitals", "blitzpick"].includes(VIEW)) { EXP.selected = hit.code; route("explore"); }
  };
  $("#zoom-in").onclick = () => globe.zoomAt([globe.w / 2, globe.h / 2], 1.6);
  $("#zoom-out").onclick = () => globe.zoomAt([globe.w / 2, globe.h / 2], 1 / 1.6);
  $("#zoom-reset").onclick = () => globe.overview(800);

  // ---------------------------------------------------------------- questions
  const CORE = ["capital", "locate", "currency", "language"];
  const TYPEABLE = ["capital", "capitalOf", "locate", "flag", "shape"];
  const TYPE_NAME = {
    capital: "Country → capital", capitalOf: "Capital → country", capitalFind: "Capital on the map", currency: "Currency",
    language: "Language", locate: "Name the highlighted country", find: "Find on the globe", flag: "Name the flag",
    flagOf: "Pick the flag", fact: "Guess from a fact", shape: "Name the outline", neighbor: "Neighbours",
  };

  function norm(s) {
    return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[ʻ’'`]/g, "").replace(/\bsaint\b/g, "st").replace(/[^a-z0-9]+/g, " ").replace(/^the /, "").trim();
  }
  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function checkTyped(input, accept) {
    const n = norm(input); if (!n) return { ok: false };
    for (const a of accept) {
      const na = norm(a);
      if (n === na) return { ok: true };
      const tol = na.length >= 9 ? 2 : na.length >= 5 ? 1 : 0;
      if (lev(n, na) <= tol) return { ok: true, spelling: a };
    }
    return { ok: false };
  }

  function tiers(code) {
    const c = BY[code];
    const sub = LIST.filter((x) => x.code !== code && x.sub === c.sub);
    const reg = LIST.filter((x) => x.code !== code && x.region === c.region && x.sub !== c.sub);
    const rest = LIST.filter((x) => x.region !== c.region);
    return [...shuffle(sub), ...shuffle(reg), ...shuffle(rest)];
  }
  function valueChoices(code, get, correct, first = [], accept = []) {
    const seen = new Set([correct, ...accept].map(norm)), out = [{ label: correct, value: correct }];
    for (const v of first) {
      if (out.length === 4) break;
      if (!v || seen.has(norm(v))) continue;
      seen.add(norm(v)); out.push({ label: v, value: v });
    }
    for (const x of tiers(code)) {
      if (out.length === 4) break;
      const v = get(x); if (seen.has(norm(v))) continue;
      seen.add(norm(v)); out.push({ label: v, value: v });
      if (out.length === 4) break;
    }
    return shuffle(out);
  }
  // Harder distractors once a country is familiar: lookalike flags, easily-confused names, neighbours.
  function countryChoices(code, withFlags, hard, kind) {
    const pool = [];
    if (hard) {
      if (kind === "flag") pool.push(...shuffle(LOOK.flag[code] || []).slice(0, 3));
      pool.push(...shuffle(LOOK.name[code] || []));
    }
    pool.push(...shuffle([...NEI[code]]).slice(0, hard ? 3 : 2), ...tiers(code).map((x) => x.code));
    const chosen = [code];
    for (const k of pool) { if (!chosen.includes(k)) chosen.push(k); if (chosen.length === 4) break; }
    return shuffle(chosen).map((k) => ({ label: BY[k].name, value: BY[k].name, flag: withFlags ? k : null }));
  }
  function langChoices(c, lang) {
    const own = new Set(c.langs.map(norm)), seen = new Set(), out = [{ label: lang, value: lang }];
    for (const x of tiers(c.code)) for (const l of shuffle(x.langs)) {
      if (own.has(norm(l)) || seen.has(norm(l))) continue;
      seen.add(norm(l)); out.push({ label: l, value: l });
      if (out.length === 4) return shuffle(out);
    }
    return shuffle(out);
  }
  function maskFact(c, fact) {
    const names = [c.name, ...c.alt].filter((n) => n.length > 3).sort((a, b) => b.length - a.length);
    let f = fact;
    for (const n of names) f = f.replace(new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), "this country");
    return f;
  }

  function capitalDistractors(code, hard) {
    if (!hard) return [];
    const decoys = shuffle(DECOYS[code] || []).slice(0, 2);
    const near = shuffle([...(LOOK.name[code] || []), ...NEI[code]]).map((k) => BY[k].capital);
    return [...decoys, ...near];
  }
  function neighborQuestion(q, c, hard) {
    const nei = [...NEI[c.code]], nb = pick(nei), skip = new Set([c.code, ...nei]);
    const two = hard ? shuffle(nei.flatMap((k) => [...NEI[k]])).filter((k) => !skip.has(k)) : [];
    const chosen = [nb];
    for (const k of [...two, ...tiers(c.code).map((x) => x.code)]) {
      if (chosen.length === 4) break;
      if (!skip.has(k) && !chosen.includes(k)) chosen.push(k);
    }
    q.prompt = `Which of these countries borders <em>${esc(c.inName)}</em>?`;
    q.answer = BY[nb].name; q.globe = "locate";
    q.choices = shuffle(chosen).map((k) => ({ label: BY[k].name, value: BY[k].name, flag: k }));
  }

  // Country silhouette as SVG. Far-flung islands and territories are left out so the main shape fills the frame.
  const SHAPES = {};
  function shapeSVG(code) {
    if (SHAPES[code]) return SHAPES[code];
    const polys = [];
    (FEATS[code] || []).forEach((f) => {
      const g = f.geometry; if (!g) return;
      (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).forEach((co) => polys.push({ type: "Polygon", coordinates: co }));
    });
    if (!polys.length) return "";
    polys.forEach((p) => (p.a = d3.geoArea(p)));
    const max = Math.max(...polys.map((p) => p.a));
    const main = polys.find((p) => p.a === max);
    const whole = d3.geoCentroid({ type: "MultiPolygon", coordinates: polys.filter((p) => p.a > max * 0.05).map((p) => p.coordinates) });
    const keep = polys.filter((p) => p === main || (p.a >= max * 0.01 && d3.geoDistance(whole, d3.geoCentroid(p)) < 0.44));
    const geo = { type: "MultiPolygon", coordinates: keep.map((p) => p.coordinates) };
    const proj = d3.geoAzimuthalEqualArea().rotate([-whole[0], -whole[1]]).fitExtent([[10, 10], [230, 170]], geo);
    return (SHAPES[code] = `<svg viewBox="0 0 240 180" role="img" aria-label="Country outline"><path d="${d3.geoPath(proj)(geo)}"/></svg>`);
  }

  function makeQuestion(code, type, typed, hard) {
    const c = BY[code], accept = [c.name, ...c.alt];
    if (hard == null) hard = isHard(code);
    const q = { code, type, typed: false, globe: "plain", answer: c.name, accept, hard };
    switch (type) {
      case "capital":
        q.prompt = `What is the capital of <em>${esc(c.inName)}</em>?`;
        q.answer = c.capital; q.accept = [c.capital, ...c.capAlt]; q.globe = "focus";
        if (typed) q.typed = true; else q.choices = valueChoices(code, (x) => x.capital, c.capital, capitalDistractors(code, hard), c.capAlt);
        break;
      case "capitalOf":
        q.prompt = `<em>${esc(c.capital)}</em> is the capital of which country?`;
        if (typed) q.typed = true; else q.choices = countryChoices(code, true, hard, "name");
        break;
      case "capitalFind":
        q.prompt = `Where is <em>${esc(c.capital)}</em>, the capital of ${esc(c.inName)}?`; q.globe = "capfind"; q.click = true;
        q.answer = c.capital;
        break;
      case "flagOf":
        q.prompt = `Which is the flag of <em>${esc(c.inName)}</em>?`;
        q.choices = countryChoices(code, true, hard, "flag").map((ch) => Object.assign(ch, { flagOnly: true }));
        break;
      case "shape":
        q.prompt = "Which country has this shape?"; q.shape = code;
        if (typed) q.typed = true; else q.choices = countryChoices(code, false, hard, "name");
        break;
      case "neighbor":
        neighborQuestion(q, c, hard);
        break;
      case "currency":
        q.prompt = `Which currency is used in <em>${esc(c.inName)}</em>?`;
        q.answer = c.currency; q.globe = "focus";
        q.choices = valueChoices(code, (x) => x.currency, c.currency);
        break;
      case "language": {
        const lang = pick(c.langs);
        q.prompt = c.langs.length > 1
          ? `Which of these is an official language of <em>${esc(c.inName)}</em>?`
          : `What is the main language of <em>${esc(c.inName)}</em>?`;
        q.answer = lang; q.globe = "focus"; q.choices = langChoices(c, lang);
        break;
      }
      case "locate":
        q.prompt = "Which country is highlighted on the globe?"; q.globe = "locate";
        if (typed) q.typed = true; else q.choices = countryChoices(code, true, hard, "name");
        break;
      case "find":
        q.prompt = `Find <em>${esc(c.inName)}</em> on the globe`; q.globe = "find"; q.click = true;
        break;
      case "flag":
        q.prompt = "Which country does this flag belong to?"; q.flag = code;
        if (typed) q.typed = true; else q.choices = countryChoices(code, false, hard, "flag");
        break;
      case "fact":
        q.prompt = "Which country is this?"; q.fact = maskFact(c, pick(c.facts));
        q.choices = countryChoices(code, true, hard, "name");
        break;
    }
    return q;
  }
  function drillOk(code, types) { const D = S.drill[code] || {}; return types.reduce((a, t) => a + ((D[t] && D[t].ok) || 0), 0); }
  function isHard(code) {
    const L = S.learned[code];
    return !!(L && L.box >= 2) || drillOk(code, ["flag", "flagOf", "capital", "capitalOf", "capitalFind"]) >= 3;
  }
  const canNeighbor = (code) => NEI[code].size > 0;

  function chooseType(code, avoid) {
    const L = S.learned[code];
    const types = ["capital", "capitalOf", "currency", "language", "locate", "flag", "flagOf", "fact"];
    if (canFind(code)) types.push("find");
    if (canFind(code) && S.settings.capMap) types.push("capitalFind");
    if (hasShape(code)) types.push("shape");
    if (canNeighbor(code)) types.push("neighbor");
    const score = (t) => {
      const f = L && L.facets[t];
      const acc = f ? (f.ok + 1) / (f.n + 2) : 0.35;
      return acc + (f && f.last === today() ? 0.4 : 0) - (CORE.includes(t) ? 0.12 : 0) + (t === avoid ? 2 : 0) + Math.random() * 0.35;
    };
    return types.sort((a, b) => score(a) - score(b))[0];
  }
  function useTyping(code, type) {
    const L = S.learned[code];
    return S.settings.typing && L && L.box >= 2 && TYPEABLE.includes(type) && Math.random() < 0.7;
  }

  // ---------------------------------------------------------------- sessions
  let SES = null;
  const MODE_NAME = { check: "Quick check", review: "Review", practice: "Practice", flags: "Flag quiz", capitals: "Capital quiz" };
  const isDrill = (mode) => mode === "flags" || mode === "capitals";

  function startSession(mode, queue, title) {
    SES = { mode, queue, i: 0, results: [], answered: false, q: null, title: title || MODE_NAME[mode] };
    route("quiz");
  }
  function startReview() {
    const due = dueCodes();
    if (!due.length) return toast("Nothing due — nice!");
    startSession("review", shuffle(due).map((code) => { const type = chooseType(code); return { code, type, typed: useTyping(code, type) }; }));
  }
  function startPractice() {
    const L = learnedCodes();
    if (L.length < 1) return toast("Learn a few countries first");
    const weak = L.map((c) => ({ c, s: S.learned[c].box + (S.learned[c].ok + 1) / (S.learned[c].n + 2) * 2 + Math.random() * 2.5 }))
      .sort((a, b) => a.s - b.s).slice(0, 10).map((x) => x.c);
    startSession("practice", shuffle(weak).map((code) => { const type = chooseType(code); return { code, type, typed: useTyping(code, type) }; }));
  }
  function startCheck(codes) {
    const q = [];
    codes.forEach((code) => {
      q.push({ code, type: "capital" });
      q.push({ code, type: pick(["currency", "language", "locate", "flag"]) });
    });
    const firsts = shuffle(q.filter((_, i) => i % 2 === 0)), seconds = shuffle(q.filter((_, i) => i % 2 === 1));
    startSession("check", [...firsts, ...seconds]);
  }

  function renderQuiz() {
    const it = SES.queue[SES.i];
    if (!it) return route("summary");
    const q = (SES.q = makeQuestion(it.code, it.type, it.typed, it.hard));
    SES.answered = false;
    const total = SES.queue.length;
    let body = "";
    if (q.flag) body += `<img class="q-flag" src="${flagSrc(q.flag)}" alt="A country flag">`;
    if (q.fact) body += `<div class="q-fact">${esc(q.fact)}</div>`;
    if (q.shape) body += `<div class="q-shape">${shapeSVG(q.shape)}</div>`;
    if (q.choices && q.choices[0].flagOnly) {
      body += `<div class="choices flag-choices">${q.choices.map((ch, i) => `
        <button class="choice" data-act="choose" data-i="${i}" aria-label="Option ${i + 1}">
          <span class="key">${i + 1}</span><img src="${flagSrc(ch.flag)}" alt=""><span class="flag-name">${esc(ch.label)}</span>
        </button>`).join("")}</div>`;
    } else if (q.choices) {
      body += `<div class="choices">${q.choices.map((ch, i) => `
        <button class="choice" data-act="choose" data-i="${i}">
          <span class="key">${i + 1}</span>${ch.flag ? `<img src="${flagSrc(ch.flag)}" alt="">` : ""}<span>${esc(ch.label)}</span>
        </button>`).join("")}</div>`;
    } else if (q.typed) {
      body += `<input class="answer-input" id="answer" autocomplete="off" spellcheck="false" placeholder="Type your answer and press Enter">
        <div class="row"><button class="btn primary" data-act="submit">Check</button><button class="btn ghost" data-act="dontknow">I don't know</button></div>`;
    } else if (q.click) {
      body += `<p class="muted">${q.type === "capitalFind" ? "Click where you think the city is. The country is highlighted. Zoom in for a closer look." : "Click the country on the map. Drag to move and scroll or pinch to zoom if you need to."}</p>
        <div class="row"><button class="btn ghost" data-act="dontknow">Show me</button></div>`;
    }
    panel.innerHTML = `<div class="stack fade-in">
      <div class="q-top"><span>${esc(SES.title)}${it.retry ? " · second try" : ""} · ${Math.min(SES.i + 1, total)} of ${total}</span><button class="linkish" data-act="endSession">End session</button></div>
      <div class="progress-line"><span style="width:${(SES.i / total) * 100}%"></span></div>
      <div class="q-prompt">${q.prompt}</div>
      ${body}
      <div id="feedback"></div>
    </div>`;
    // globe for the question
    setHint("");
    if (q.globe === "focus") globeFocus(q.code, { labels: false, hover: false });
    else if (q.globe === "locate") globeFocus(q.code, { labels: false, neighbors: false, hover: false });
    else if (q.globe === "find") { globePlain(); const v = regionView(q.code); globe.flyTo(v.ll, v.z); setHint(`Click on <b>${esc(BY[q.code].inName)}</b>`, true); }
    else if (q.globe === "capfind") { globeFocus(q.code, { labels: false, neighbors: false, hover: false, zoomMul: 1.25 }); setHint(`Click where <b>${esc(BY[q.code].capital)}</b> is`, true); }
    else globePlain();
    const inp = $("#answer"); if (inp) setTimeout(() => inp.focus(), 30);
  }

  function finishAnswer(correct, info) {
    if (SES.answered) return;
    SES.answered = true;
    const it = SES.queue[SES.i], q = SES.q, c = BY[q.code];
    SES.results.push({ code: q.code, type: q.type, correct, retry: !!it.retry });
    record(q.code, q.type, correct, isDrill(SES.mode) ? "drill" : SES.mode, it.retry);
    if (!correct && SES.mode === "review" && !it.retry) {
      const at = Math.min(SES.queue.length, SES.i + 4);
      SES.queue.splice(at, 0, { code: q.code, type: chooseType(q.code, q.type) === "find" ? "capital" : q.type, retry: true });
    }
    const correctText = ["find", "locate", "flag", "flagOf", "fact", "capitalOf", "shape"].includes(q.type) ? c.name : q.answer;
    const hook = (q.type === "capital" || q.type === "capitalOf" || q.type === "capitalFind") && CAP[q.code] ? CAP[q.code].hook : "";
    const nextLabel = SES.i + 1 >= SES.queue.length ? "See results" : "Next";
    $("#feedback").innerHTML = `<div class="feedback ${correct ? "good" : "bad"} fade-in stack">
      <div class="verdict">${correct ? pick(["Correct!", "Nice!", "Exactly right.", "Spot on!"]) : "Not quite."}
        ${correct && info && info.spelling ? `<span class="muted" style="font-weight:500">Spelling: ${esc(info.spelling)}</span>` : ""}
        ${!correct ? `<span style="font-weight:500">The answer is <b>${esc(correctText)}</b>.</span>` : ""}</div>
      ${info && info.clicked ? `<div class="muted">You clicked ${esc(info.clicked)}.</div>` : ""}
      ${info && info.km != null ? `<div class="muted">You were ${info.km < 20 ? "right on it" : `about ${fmtKm(info.km)} away`}.</div>` : ""}
      ${miniCard(c)}
      ${hook ? `<div class="hook">${esc(hook)}</div>` : ""}
    </div>
    <div class="row" style="margin-top:14px"><button class="btn primary" data-act="next">${nextLabel}<span class="k">Enter</span></button></div>`;
    panel.querySelectorAll(".choice").forEach((b) => (b.disabled = true));
    panel.querySelectorAll(".flag-choices").forEach((b) => b.classList.add("revealed"));
    panel.querySelectorAll('[data-act="dontknow"]').forEach((b) => b.closest(".row").remove());
    const inp = $("#answer"); if (inp) inp.disabled = true;
    const extra = info && info.clickLL ? [{ ll: info.clickLL, r: 4, color: correct ? V.good : V.bad }] : null;
    globeFocus(q.code, { labels: true, wrong: info && info.wrongCode, hover: true, capital: q.type === "capitalFind" ? "pulse" : true, extra, zoomMul: q.type === "capitalFind" ? 1.25 : 1 });
    setHint("");
  }
  const fmtKm = (km) => (km >= 100 ? Math.round(km / 10) * 10 : Math.round(km)).toLocaleString() + " km";
  function miniCard(c) {
    return `<div class="mini"><img src="${flagSrc(c.code)}" alt="">
      <div class="meta"><b>${esc(c.name)}</b> · capital <b>${esc(c.capital)}</b><br>
      ${esc(c.currency)} · ${esc(c.langs.join(", "))}</div></div>`;
  }
  function answerChoice(i) {
    const q = SES.q, ch = q.choices[i]; if (!ch || SES.answered) return;
    const ok = norm(ch.value) === norm(q.answer);
    panel.querySelectorAll(".choice").forEach((b, j) => {
      if (norm(q.choices[j].value) === norm(q.answer)) b.classList.add("correct");
      else if (j === i) b.classList.add("wrong");
    });
    finishAnswer(ok);
  }
  function answerTyped() {
    const inp = $("#answer"); if (!inp || SES.answered) return;
    if (!inp.value.trim()) { inp.focus(); return; }
    const r = checkTyped(inp.value, SES.q.accept);
    finishAnswer(r.ok, r);
  }
  // Capital on the map: within a distance that scales with the country's size.
  function capTolerance(code) { return Math.max(60, Math.min(350, 0.2 * Math.sqrt(AREA[code] * KM2))); }
  function answerCapClick(hit, pt) {
    const code = SES.q.code, cap = CAP[code].ll;
    const inv = pt && globe.projection.invert(pt);
    const ll = inv ? [inv[1], inv[0]] : hit.ll;
    const km = d3.geoDistance([cap[1], cap[0]], [ll[1], ll[0]]) * 6371;
    finishAnswer(km <= capTolerance(code), { km, clickLL: ll });
  }
  function answerClick(hit, pt) {
    if (SES.q.type === "capitalFind") return answerCapClick(hit, pt);
    const target = SES.q.code;
    const near = hit.ll && d3.geoDistance([BY[target].ll[1], BY[target].ll[0]], [hit.ll[1], hit.ll[0]]) < 0.012;
    if (hit.code === target || near) return finishAnswer(true);
    finishAnswer(false, { clicked: hit.code ? BY[hit.code].name : "the ocean", wrongCode: hit.code });
  }
  function nextQuestion() { SES.i++; render(); panel.scrollTop = 0; }

  function renderSummary() {
    const firsts = SES.results.filter((r) => !r.retry);
    const right = firsts.filter((r) => r.correct).length, total = firsts.length;
    const pct = total ? Math.round((right / total) * 100) : 0;
    const missed = [...new Set(firsts.filter((r) => !r.correct).map((r) => r.code))];
    const drill = isDrill(SES.mode);
    const msg = pct === 100 ? "Flawless. Your mental map is sharp." : pct >= 80 ? "Great work — almost everything stuck." : drill ? (pct >= 50 ? "Solid round. The ones you missed will show up more often." : "Tough round. The ones you missed will keep coming up until they stick.") : pct >= 50 ? "Solid progress. The misses will come back soon for another go." : "Tough round — that's exactly how memory gets built. These will come back tomorrow.";
    let extra = "";
    if (SES.mode === "check") extra = `<p class="muted">These countries are now in your review deck. The first review is tomorrow, and the gaps grow as you keep getting them right.</p>`;
    if (SES.mode === "review") extra = `<p class="muted">Correct answers push a country further into the future (up to four months). Misses bring it back tomorrow.</p>`;
    const stamped = SES.mode === "check" ? [...new Set(SES.queue.map((x) => BY[x.code].sub))].filter((sub) => expDone(sub)) : [];
    panel.innerHTML = `<div class="stack fade-in">
      ${stamped.length ? `<div class="card stack" style="text-align:center"><div class="eyebrow">Expedition complete</div>
        <div class="stamps" style="justify-content:center">${stamped.map((sub, i) => stampHTML(sub, true, i)).join("")}</div>
        <p class="muted" style="margin:0">Every country in ${esc(stamped.join(" and "))} is on your map. The stamp is in your journal.</p></div>` : ""}
      <div class="eyebrow">${esc(SES.title)} complete</div>
      <div class="row" style="align-items:flex-end;gap:16px"><div class="score-big">${right}/${total}</div><div class="muted" style="padding-bottom:6px">${pct}% correct</div></div>
      <p>${msg}</p>${extra}
      ${missed.length ? `<div class="card stack"><h3>Worth another look</h3><div class="chips">${missed.map((k) => chip(k, true)).join("")}</div></div>` : ""}
      ${drill ? `<div class="row">
        <button class="btn primary" data-act="${SES.tricky ? "drillTricky" : "drill"}" data-kind="${SES.mode}">Another round</button>
        <button class="btn" data-act="go" data-v="${SES.mode}">Back to ${SES.mode === "flags" ? "Flags" : "Capitals"}</button>
      </div>` : `<div class="row">
        <button class="btn primary" data-act="home">Back to the atlas</button>
        ${remainingNew() > 0 && SES.mode !== "check" ? `<button class="btn" data-act="lesson">Learn today's new countries</button>` : ""}
        ${learnedCodes().length ? `<button class="btn ghost" data-act="practice">Practice more</button>` : ""}
      </div>`}</div>`;
    if (stamped.length) Guide.show({ text: `Expedition complete! That's ${stamped.join(" and ")} charted. I've stamped it in your journal.`, mood: "excited" });
    else if (SES.mode === "check") Guide.show({ text: pct === 100 ? "Flawless! Those countries are on your map for good now." : pct >= 70 ? "Splendid. They're lit up on your map. I'll bring them back for review tomorrow." : "A tough round, but that's how maps get drawn. They'll come round again tomorrow.", mood: pct >= 70 ? "happy" : "concern" });
    globeMastery(null); globeOverview(); setHint("");
  }

  // ---------------------------------------------------------------- views
  let VIEW = "home";
  let LES = null;
  const EXP = { selected: null, filter: "All", q: "" };

  // Which header tab a screen belongs to.
  function navFor(v) {
    if (["flags", "capitals", "blitzpick", "blitz"].includes(v)) return "drills";
    if ((v === "quiz" || v === "summary") && SES) return isDrill(SES.mode) || SES.mode === "practice" ? "drills" : SES.mode === "check" ? "expeditions" : "home";
    if (v === "lesson") return "expeditions";
    if (v === "explore") return "home";
    return v;
  }
  let DRILL_LAST = "flags";
  function route(v) {
    if (v === "drills") v = DRILL_LAST;
    if (VIEW === "blitz" && v !== "blitz") stopBlitz();
    if (VIEW === "intro" && v !== "intro") LOCAL.set("seenIntro", "1");
    VIEW = v;
    if (["flags", "capitals", "blitzpick"].includes(v)) DRILL_LAST = v;
    const nav = navFor(v);
    document.querySelectorAll("[data-nav]").forEach((b) => b.classList.toggle("active", b.dataset.nav === nav));
    tip.hidden = true;
    Guide.hide(); globe.route = null;
    render(); panel.scrollTop = 0; window.scrollTo({ top: 0 });
  }
  function render() {
    ({ intro: renderIntro, home: renderHome, expeditions: renderExpeditions, lesson: renderLesson, quiz: renderQuiz, summary: renderSummary,
      explore: renderExplore, settings: renderSettings, flags: () => renderDrill("flags"), capitals: () => renderDrill("capitals"),
      blitzpick: renderBlitzPick, stats: renderStats, blitz: renderBlitz, mystery: renderMystery })[VIEW]();
    const s = streakNow();
    $("#streak").innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1c1 3 4 4.5 4 8.5A4 4 0 014 9.5C4 7 5.5 6 6 4c1 1 1.5 2 1.5 3C8.5 5.5 8.5 3 8 1z"/></svg><b>${s}</b> <span class="lbl">day streak</span>`;
  }

  function chip(code, clickable) {
    const c = BY[code], L = S.learned[code];
    const dot = L ? `<span class="dot" style="background:${V.m[level(L.box)]}"></span>` : "";
    return clickable
      ? `<button class="chip${L ? "" : " dim"}" data-act="open" data-code="${code}"><img src="${flagSrc(code)}" alt="">${esc(c.name)}${dot}</button>`
      : `<span class="chip"><img src="${flagSrc(code)}" alt="">${esc(c.name)}</span>`;
  }
  function legend(region) {
    return `<div class="legend"><span><i style="background:${V.land}"></i>Not yet charted</span>${LEVELS.map((l, i) => `<span><i style="background:${wash(region || "Europe", i)}"></i>${l}</span>`).join("")}</div>`;
  }
  // Expeditions are the world's sub-regions: Western Europe, the Caribbean, and so on.
  const SUBS = [];
  LIST.forEach((c) => { if (!SUBS.some((s) => s.sub === c.sub)) SUBS.push({ sub: c.sub, region: c.region }); });
  const subCodes = (sub) => LIST.filter((c) => c.sub === sub).map((c) => c.code);
  const expDone = (sub) => subCodes(sub).every((k) => S.learned[k]);
  function stampHTML(sub, big, i) {
    const r = [-6, 4, -3, 7, -8, 2][(sub.length + (i || 0)) % 6];
    const last = subCodes(sub).map((k) => S.learned[k] && S.learned[k].on).filter(Boolean).sort().pop();
    return `<span class="stamp${big ? " big" : ""}" style="--r:${r}deg">${esc(sub)}<small>Charted${last ? " · " + esc(new Date(last + "T12:00").toLocaleDateString(undefined, { month: "short", year: "numeric" })) : ""}</small></span>`;
  }
  function greeting() { const h = new Date().getHours(); return h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }

  function renderHome() {
    const learned = learnedCodes(), due = dueCodes(), rem = remainingNew(), next = nextNew(rem || S.settings.goal);
    const mastered = learned.filter((c) => level(S.learned[c].box) === 3).length;
    const d = dayRec();
    const dateTxt = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const nextSub = next.length ? BY[next[0]].sub : "";
    const nextChips = (codes) => `<div class="next-up">${codes.map((k) => `<span><img src="${flagSrc(k)}" alt="">${esc(BY[k].name)}</span>`).join("")}</div>`;

    // One clear next step: reviews first, then the next expedition.
    let step;
    if (due.length) step = `<div class="card hero stack"><div class="eyebrow">Next step</div>
        <h2>Review ${due.length} ${due.length === 1 ? "country" : "countries"}</h2>
        <p>Recall beats re-reading. A few minutes now keeps them on your map.</p>
        <div class="row"><button class="btn primary" data-act="review">Start review</button></div>
        ${rem > 0 && next.length ? `<p class="then-line">Then: ${rem} new ${rem === 1 ? "country" : "countries"} on the ${esc(nextSub)} expedition.</p>` : ""}</div>`;
    else if (!next.length) step = `<div class="card hero stack"><div class="eyebrow">The whole world</div><h2>Every country is charted</h2>
        <p>Keep up your reviews to get every one of them to Mastered.</p>
        <div class="row"><button class="btn primary" data-act="practice">Practice 10 questions</button></div></div>`;
    else if (rem > 0) step = `<div class="card hero stack"><div class="eyebrow">Next step${learned.length ? "" : " · your first expedition"}</div>
        <h2>${learned.length ? "Continue" : "Start"} the ${esc(nextSub)} expedition</h2>
        <p>${rem} new ${rem === 1 ? "country" : "countries"}: where ${rem === 1 ? "it is" : "they are"}, capitals, languages, money and neighbours. A quick check follows.</p>
        ${nextChips(next)}
        <div class="row"><button class="btn primary" data-act="lesson">Start lesson</button><button class="btn" data-act="go" data-v="expeditions">Choose another</button></div></div>`;
    else step = `<div class="card stack"><div class="eyebrow">Today</div><h2>Done for today</h2>
        <p class="muted">You charted ${d.learned.length} new ${d.learned.length === 1 ? "country" : "countries"} today. Spacing them out helps them stick, but you can keep going.</p>
        <div class="chips">${d.learned.map((k) => chip(k, true)).join("")}</div>
        <div class="row"><button class="btn" data-act="lesson">Chart ${S.settings.goal} more</button>${learned.length ? `<button class="btn ghost" data-act="practice">Practice 10 questions</button>` : ""}</div></div>`;

    const regionRows = REGIONS.map((r) => {
      const all = LIST.filter((c) => c.region === r), counts = [0, 0, 0, 0];
      all.forEach((c) => { const L = S.learned[c.code]; if (L) counts[level(L.box)]++; });
      const n = counts.reduce((a, b) => a + b, 0);
      return `<div class="region-row"><span>${r}</span><div class="bar">${counts.map((k, i) => `<span style="width:${(k / all.length) * 100}%;background:${wash(r, i)}"></span>`).join("")}</div><span class="num">${n}/${all.length}</span></div>`;
    }).join("");
    const byRegion = REGIONS.map((r) => `<span style="width:${(LIST.filter((c) => c.region === r && S.learned[c.code]).length / LIST.length) * 100}%;background:${wash(r, 2)}"></span>`).join("");
    const recent = learned.slice().sort((a, b) => (S.learned[b].t || 0) - (S.learned[a].t || 0)).slice(0, 12);

    panel.innerHTML = `<div class="stack fade-in">
      <div class="page-head"><div class="eyebrow">${esc(dateTxt)}</div><h1>Your atlas</h1>
        <div class="charted"><b>${learned.length}</b><span class="muted">of ${LIST.length} countries charted${mastered ? ` · ${mastered} mastered` : ""}</span></div>
        <div class="atlas-bar">${byRegion}</div></div>
      ${safetyCard()}
      ${step}
      ${mysteryCard()}
      <div class="card stack"><h3>By continent</h3><div>${regionRows}</div>${legend()}
        <p class="muted" style="margin:0;font-size:13px">Each continent has its own colour. The better you know a country, the brighter it is on the map.</p></div>
      ${recent.length ? `<div class="card stack"><h3>Recently charted</h3><div class="chips">${recent.map((k) => chip(k, true)).join("")}</div></div>` : ""}
      <div class="row"><button class="btn" data-act="browse">Browse all ${LIST.length} countries</button>${LOCAL.get("seenIntro") ? "" : `<button class="btn ghost" data-act="go" data-v="intro">New here? Read the introduction</button>`}</div>
    </div>`;
    globeMastery(null); globeOverview();
    const dayLine = DAY_LINES[today().slice(5)];
    if (dayLine && LOCAL.get("dayLine") !== today()) { LOCAL.set("dayLine", today()); Guide.show({ text: dayLine[0], mood: dayLine[1] }); }
    else Guide.show({ mood: "idle" });
    setHint(learned.length ? "Coloured countries are the ones you've charted · click any country" : "Drag to move · scroll or pinch to zoom · click any country");
  }

  // ---------------------------------------------------------------- introduction (mirrors Tapdah's)
  function renderIntro() {
    const started = learnedCodes().length > 0;
    panel.innerHTML = `<div class="stack fade-in">
      <section class="intro-hero"><div class="eyebrow">Welcome to the map room</div>
        <h1>Learn every country on Earth, a few at a time</h1>
        <p>Mapdah teaches you all ${LIST.length} countries on a world map that lights up as you learn: where each one is, its capital, flag, languages, money and neighbours. Your map starts dark and lights up country by country.</p>
        <div class="row"><button class="btn primary" data-act="lesson">${started ? "Continue your expedition" : "Start your first expedition"}</button><button class="btn" data-act="mystery">Play today's mystery</button></div>
      </section>
      <section class="intro-sec"><h2>Your atlas lights up as you learn</h2>
        <p>Every country starts dark. When you learn one, it lights up on your map. Each continent has its own colour, and the better you know a country, the brighter it glows.</p>
        <div class="swatches"><div><i style="background:${V.land}"></i>Not yet charted</div>${LEVELS.map((l, i) => `<div><i style="background:${wash("Asia", i)}"></i>${l}</div>`).join("")}</div>
        <div class="legend" style="margin-top:12px">${REGIONS.map((r) => `<span><i style="background:${wash(r, 3)}"></i>${r === "Americas" ? "The Americas" : r}</span>`).join("")}</div>
      </section>
      <section class="intro-sec"><h2>How the learning works</h2>
        <ol class="num-steps">
          <li><b>Go on an expedition.</b> Each one covers a corner of the world, like Western Europe or the Caribbean. A lesson shows you ${S.settings.goal} of its countries on the map, one at a time.</li>
          <li><b>Take the quick check.</b> A few questions straight after the lesson help them stick.</li>
          <li><b>Review on a growing schedule.</b> Each country comes back after 1 day, then 2, 4, 7, 14, 30, 60 and 120. Get it right and the gap grows. Miss it and it comes back tomorrow.</li>
          <li><b>Drill whatever you like.</b> Flags, capitals and a timed region blitz, any time. Drills don't change your schedule.</li>
        </ol>
      </section>
      <section class="intro-sec"><h2>Meet Professor Barnaby</h2>
        <p>Forty years of expeditions, one pith helmet and a very long pointer. Barnaby points out each new country in your lessons and hosts the daily Mystery Country. He keeps quiet while you answer questions, and you can turn him off in Settings if you'd rather work alone.</p>
      </section>
      <section class="intro-sec"><h2>The daily Mystery Country</h2>
        <p>Every day Barnaby seals one country in an envelope, the same one for everyone. Five clues run from obscure to obvious, and each extra clue or wrong guess costs points. Share your score when you're done.</p>
      </section>
      <section class="intro-sec"><h2>Keyboard</h2>
        <table class="kb"><tbody>
          <tr><td><kbd>1</kbd>–<kbd>4</kbd></td><td>Pick an answer</td></tr>
          <tr><td><kbd>Enter</kbd></td><td>Check a typed answer, or go on to the next question</td></tr>
          <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Previous and next country in a lesson</td></tr>
        </tbody></table>
      </section>
      <a class="neighbour" href="https://abhinayv10.github.io/tapdah/" target="_blank" rel="noopener">
        <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2b1d15"/><circle cx="9" cy="16" r="3.5" fill="#d4a537"/><rect x="15" y="12.5" width="12" height="7" rx="3.5" fill="#f7e9a6"/></svg>
        <div><b>Next door: Tapdah, the telegraph office</b><span>Learn Morse code with a telegraph key, and chat with Dottie, an old railroad telegrapher.</span></div></a>
    </div>`;
    globeMastery(null); globeOverview();
    Guide.show({ text: "Welcome to the map room! I'm Professor Barnaby. Have a read, then we'll set off.", mood: "happy" });
    setHint("Drag to move · scroll or pinch to zoom · click any country");
  }

  // ---------------------------------------------------------------- expeditions
  function subView(sub) {
    const pts = LIST.filter((x) => x.sub === sub).map((x) => [x.ll[1], x.ll[0]]);
    const center = d3.geoCentroid({ type: "MultiPoint", coordinates: pts });
    let maxD = 0; pts.forEach((p) => (maxD = Math.max(maxD, d3.geoDistance(center, p))));
    return { ll: [center[1], center[0]], z: Math.max(1, Math.min(4, 0.75 / Math.sin(Math.min(1.4, maxD + 0.2)))) };
  }
  function renderExpeditions() {
    const next = nextNew(1)[0], curSub = next ? BY[next].sub : null, rem = remainingNew();
    const charted = SUBS.filter((s) => expDone(s.sub)).length;
    const groups = REGIONS.map((r) => `<div class="exp-group"><h3><i style="background:${wash(r, 3)}"></i>${r === "Americas" ? "The Americas" : r}</h3>
      ${SUBS.filter((s) => s.region === r).map((s) => {
        const codes = subCodes(s.sub), lv = [0, 0, 0, 0];
        codes.forEach((k) => { const L = S.learned[k]; if (L) lv[level(L.box)]++; });
        const n = lv.reduce((a, b) => a + b, 0), done = n === codes.length, cur = s.sub === curSub && !done;
        return `<div class="exp-row ${done ? "done" : ""}" data-sub="${esc(s.sub)}">
          <div class="nm">${esc(s.sub)}<small>${codes.length} ${codes.length === 1 ? "country" : "countries"}${cur ? " · next on your route" : ""}</small></div>
          <div class="exp-dots" aria-hidden="true">${codes.map((k) => { const L = S.learned[k]; return `<i${L ? ` style="background:${wash(r, level(L.box))}"` : ""}></i>`; }).join("")}</div>
          <span class="num">${n}/${codes.length}</span>
          ${done ? `<button class="btn" data-act="viewSub" data-sub="${esc(s.sub)}">Charted</button>` : `<button class="btn ${cur ? "primary" : ""}" data-act="lessonSub" data-sub="${esc(s.sub)}">${n ? "Continue" : "Begin"}</button>`}
        </div>`; }).join("")}</div>`).join("");
    panel.innerHTML = `<div class="stack fade-in">
      <div class="page-head"><h1>Expeditions</h1><p class="muted">Each expedition charts one corner of the world, ${S.settings.goal} countries at a time. Finish one and Barnaby stamps it in your journal. ${charted ? `You've completed ${charted} of ${SUBS.length}.` : ""}</p></div>
      ${curSub ? `<div class="card hero stack"><div class="eyebrow">Next on your route</div><h2>${esc(curSub)}</h2>
        <p>${rem > 0 ? `${rem} new ${rem === 1 ? "country" : "countries"} today, then a quick check.` : "You've reached today's goal. Spacing lessons out helps, but you can keep going."}</p>
        <div class="row"><button class="btn primary" data-act="lesson">${rem > 0 ? "Start lesson" : `Chart ${S.settings.goal} more`}</button></div></div>` : ""}
      <div>${groups}</div>
    </div>`;
    panel.querySelectorAll(".exp-row").forEach((row) => row.addEventListener("mouseenter", () => { const v = subView(row.dataset.sub); globe.flyTo(v.ll, v.z, 900); }));
    globeMastery(null); globeOverview();
    setHint("Point at an expedition to see where it goes");
  }

  // Progress lives in this browser. Nudge people with something to lose to install the app (Safari deletes
  // site data after 7 days without a visit, but not for Home Screen apps) or to keep a backup file.
  // The "globenaut." prefix is from the app's old name; it stays so these settings survive the rename.
  const LOCAL = { get: (k) => { try { return localStorage.getItem("globenaut." + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem("globenaut." + k, v); } catch (e) { /* ignore */ } } };
  const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = () => /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
  function safetyCard() {
    if (standalone() || window.AtlasSync.enabled()) return "";
    const worth = learnedCodes().length >= 3 || Object.values(S.mystery || {}).some((g) => g.done) || streakNow() >= 2;
    const snooze = Number(LOCAL.get("safetySnooze") || 0);
    if (!worth || Date.now() < snooze) return "";
    const lastBackup = LOCAL.get("lastBackup");
    let txt, act;
    if (isIOS() || isSafari()) {
      txt = `Your progress is stored in this browser, and Safari deletes website data after 7 days without a visit. Apps on your Home Screen are kept, so add Mapdah there: tap <b>Share</b> then <b>Add to Home Screen</b>.`;
      act = "";
    } else if (installPrompt) {
      txt = "Your progress is stored in this browser. Install Mapdah so it's kept safe and opens like an app.";
      act = `<button class="btn primary" data-act="install">Install Mapdah</button>`;
    } else {
      txt = `Your progress is stored in this browser, so clearing your browsing data would erase it. Keep a backup file${lastBackup ? ` (your last one is from ${esc(lastBackup)})` : ""}.`;
      act = "";
    }
    return `<div class="card safety-card stack"><div class="eyebrow">Keep your progress safe</div><p style="margin:0">${txt}</p>
      <div class="row">${act}<button class="btn" data-act="export">Download a backup</button><button class="btn ghost" data-act="safetySnooze">Not now</button></div></div>`;
  }
  function mysteryCard() {
    const g = (S.mystery || {})[today()], started = g && !g.done && (g.guesses.length || g.hints > 1);
    const txt = g && g.done
      ? (g.solved ? `Solved with ${g.hints}/5 hints and ${g.guesses.length} ${g.guesses.length === 1 ? "guess" : "guesses"}: <b>${g.score}</b> points.` : `Not solved today: it was ${esc(BY[g.code].name)}.`) + ` A new one arrives in ${untilTomorrow()}.`
      : started ? "You've started today's mystery. Finish it before midnight!"
      : "Professor Barnaby has a country sealed in an envelope. Five clues, from obscure to obvious: the fewer you need, the more points you score.";
    return `<div class="card mystery-card stack"><div class="my-title"><span class="mystery-seal" aria-hidden="true">?</span><div><div class="eyebrow">Daily game · #${mysteryNo()}</div><h2>Mystery country</h2></div></div>
      <p class="muted">${txt}</p>
      <div class="row"><button class="btn ${g && g.done ? "" : "primary"}" data-act="mystery">${g && g.done ? "See result" : started ? "Continue" : "Play today's mystery"}</button>
      ${g && g.done ? `<button class="btn ghost" data-act="myPractice">Practice round</button>` : ""}</div></div>`;
  }

  // ---------------------------------------------------------------- Professor Barnaby (js/guide.js)
  // He speaks when he has something to teach or a game to host, and is quiet otherwise.
  // Click him on the atlas and he'll tell you a tale (and, eventually, a secret).
  const TALES = [
    ["Mercator! Don't get me started. His map makes Greenland look as big as Africa. Africa is fourteen times larger.", "concern"],
    ["The Pacific is so vast you could fit every continent into it and still have room for my hat.", "happy"],
    ["Russia spans eleven time zones. I tried to keep my watch right on the Trans-Siberian railway. I gave up by Omsk.", "think"],
    ["Lake Baikal holds about a fifth of the world's unfrozen fresh water. I swam in it once. Once.", "surprise"],
    ["Canada has more coastline than any other country. I walked a bit of it. A very small bit.", "happy"],
    ["The secret of a good map is knowing what to leave off.", "think"],
    ["My old friend Dottie keeps the telegraph office next door. Every morning she wires me the weather. It always says WX FINE. I don't think she looks outside.", "happy"],
    ["Careful, the pointer telescopes. I've poked more than one cartographer with it.", "excited"],
    ["Alright, you've found me out. I can't read Morse. When Dottie sends a telegram I just nod and say 'quite right'. Don't tell her.", "surprise"],
  ];
  // Easter eggs. Nothing points to these: they're for people who poke around.
  const DAY_LINES = {
    "03-05": ["Gerardus Mercator was born on this day in 1512. I've forgiven him for Greenland. Mostly.", "think"],
    "04-27": ["Dottie wired me first thing: it's Samuel Morse's birthday. At least, I think that's what it said.", "happy"],
    "05-24": ["On this day in 1844, Morse sent the first message down the wire from Washington to Baltimore. Dottie has been insufferable all morning.", "excited"],
  };
  const MYTHS = {
    "atlantis": "Atlantis! I've been looking for it for forty years. Plato says it sank in a single day and night, which is very careless.",
    "el dorado": "El Dorado was a man before it was a place: a chief who was covered in gold dust. Lovely story. Not a country.",
    "eldorado": "El Dorado was a man before it was a place: a chief who was covered in gold dust. Lovely story. Not a country.",
    "utopia": "Thomas More made Utopia up in 1516. The name means 'no place'. He wasn't joking.",
    "shangri la": "Shangri-La comes from a 1933 novel. In 2001 a county in China renamed itself after it. Very good for tourism.",
    "shangrila": "Shangri-La comes from a 1933 novel. In 2001 a county in China renamed itself after it. Very good for tourism.",
    "null island": "Null Island sits at 0° latitude, 0° longitude, in the Gulf of Guinea. It's a weather buoy. Broken GPS data sends thousands of people there.",
    "dottie": "Dottie isn't a country. Although, the way she talks about that depot, you'd think it had its own flag.",
    "barnaby": "Flattering, but no. I'm not a country either. Not yet.",
  };
  const ROSE = ["North is up, usually. Medieval maps put east at the top. That's where we get the word 'orient' from.", "Steady on, you'll make the needle dizzy."];
  let roseSpins = 0;
  const rose = $(".rose");
  rose.addEventListener("click", () => {
    rose.classList.remove("spin"); void rose.getBoundingClientRect(); rose.classList.add("spin");
    if (++roseSpins % 3 === 0) Guide.say(ROSE[(roseSpins / 3 - 1) % ROSE.length], roseSpins % 2 ? "surprise" : "think");
  });
  Guide.onPoke = () => {
    if (!["home", "intro"].includes(VIEW)) return;
    const n = Number(LOCAL.get("tale") || 0);
    LOCAL.set("tale", String((n + 1) % TALES.length));
    Guide.show({ text: TALES[n % TALES.length][0], mood: TALES[n % TALES.length][1] });
  };
  function lessonLine(c, i, n) {
    const nei = [...NEI[c.code]].map((k) => BY[k]);
    const extras = [];
    if (!nei.length) extras.push("No land borders at all!");
    else if (nei.length === 1) extras.push(`It has just one neighbour: ${nei[0].name}.`);
    else if (nei.length >= 7) extras.push(`It borders ${nei.length} countries. Busy neighbourhood!`);
    else extras.push(`It shares borders with ${nei.length} countries.`);
    if (c.langs.length >= 3) extras.push(`They have ${c.langs.length} official languages there!`);
    const extra = extras[(i + c.code.charCodeAt(0)) % extras.length];
    if (i === 0) return `Welcome aboard, explorer! First stop: ${c.name}. ${extra}`;
    if (i === n - 1) return `Last stop today: ${c.name}. ${extra} Then a quick check, so look closely!`;
    return `${["Onward to", "Next stop:", "Now for", "Off we go to"][i % 4]} ${c.name}. ${extra}`;
  }
  // A lesson takes the next few uncharted countries: from the chosen expedition, or the next one in order.
  function startLesson(sub) {
    const k = remainingNew() || S.settings.goal;
    const codes = sub ? S.curriculum.filter((c) => !S.learned[c] && BY[c].sub === sub).slice(0, k) : nextNew(k);
    if (!codes.length) return toast(sub ? `${sub} is already charted` : "You've learned every country!");
    LES = { codes, i: 0 }; route("lesson");
  }

  function countryCard(c, inLesson) {
    const nei = [...NEI[c.code]].map((k) => BY[k]).sort(byName);
    const L = S.learned[c.code];
    const status = L ? `<span class="chip" style="margin-top:6px"><span class="dot" style="background:${V.m[level(L.box)]}"></span>${LEVELS[level(L.box)]} · next review ${L.due <= today() ? "today" : esc(L.due)}</span>` : "";
    const hook = CAP[c.code] && CAP[c.code].hook;
    const borders = nei.length
      ? `<div class="chips">${nei.map((n) => (inLesson ? chip(n.code, false) : chip(n.code, true))).join("")}</div>`
      : `<div class="v" style="font-size:15px;font-weight:500">No land borders</div>`;
    return `
      <div class="country-head">
        <img class="flag-lg" src="${flagSrc(c.code)}" alt="Flag of ${esc(c.name)}">
        <div><div class="eyebrow">${esc(c.sub)} · ${esc(c.region)}</div><h1 class="country-name">${esc(c.name)}</h1>${!inLesson ? status : ""}</div>
        ${canSpeak ? `<button class="speak" data-act="speak" data-code="${c.code}" title="Hear how to say it" aria-label="Pronounce ${esc(c.name)} and ${esc(c.capital)}">${SPEAKER}</button>` : ""}
      </div>
      <div class="facts-grid">
        <div class="fact-tile"><div class="l">Capital</div><div class="v">${esc(c.capital)}</div>${c.capNote ? `<div class="note">${esc(c.capNote)}</div>` : ""}${hook ? `<div class="hook">${esc(hook)}</div>` : ""}</div>
        <div class="fact-tile"><div class="l">Currency</div><div class="v">${esc(c.currency)}<span class="code">${esc(c.curCode)}</span></div>${c.curNote ? `<div class="note">${esc(c.curNote)}</div>` : ""}</div>
        <div class="fact-tile wide"><div class="l">${c.langs.length > 1 ? "Languages" : "Language"}</div><div class="v">${esc(c.langs.join(", "))}</div></div>
        <div class="fact-tile wide"><div class="l">Land borders</div>${borders}</div>
      </div>
      <div class="card"><h3>Did you know?</h3><ol class="trivia">${c.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ol></div>`;
  }

  function renderLesson() {
    if (!LES) return route("home");
    const code = LES.codes[LES.i], c = BY[code], n = LES.codes.length, last = LES.i === n - 1;
    learn(code);
    panel.innerHTML = `<div class="stack fade-in">
      <div class="q-top"><span>${esc(c.sub)} expedition · stop ${LES.i + 1} of ${n}</span><button class="linkish" data-act="home">Exit lesson</button></div>
      <div class="steps">${LES.codes.map((_, i) => `<span class="${i < LES.i ? "done" : i === LES.i ? "now" : ""}"></span>`).join("")}</div>
      ${countryCard(c, true)}
      <div class="row">
        <button class="btn ghost" data-act="lessonBack" ${LES.i === 0 ? "disabled" : ""}>Back</button>
        <span class="spacer"></span>
        <button class="btn primary" data-act="lessonNext">${last ? "Start quick check" : "Next country"}<span class="k">→</span></button>
      </div></div>`;
    globeFocus(code, { labels: true, capital: true });
    globe.route = LES.codes.slice(0, LES.i + 1).map((k) => BY[k].ll);
    Guide.show({ text: lessonLine(c, LES.i, n), mood: LES.i === 0 ? "excited" : "idle", aim: c.ll });
    setHint("Highlighted with its neighbours · ◆ marks the capital · drag to look around");
  }

  function renderExplore() {
    const sel = EXP.selected && BY[EXP.selected];
    if (sel) {
      const learned = !!S.learned[sel.code];
      panel.innerHTML = `<div class="stack fade-in">
        <div class="row"><button class="linkish" data-act="exploreBack">← All countries</button></div>
        ${countryCard(sel, false)}
        ${learned ? "" : `<div class="card stack"><p class="muted" style="margin:0">You haven't learned this one yet. Add it to your deck now and it counts toward today's lesson.</p><div class="row"><button class="btn primary" data-act="learnNow" data-code="${sel.code}">Add to my deck</button></div></div>`}
      </div>`;
      globeMastery(sel.code);
      globe.flyTo(sel.ll, zoomFor(sel.code));
      setHint("Drag to look around · click another country");
      return;
    }
    const filters = ["All", "Learned", "Not yet", ...REGIONS];
    panel.innerHTML = `<div class="stack fade-in">
      <div class="page-head"><button class="linkish" data-act="home">← Your atlas</button><h1>All countries</h1><p class="muted">Look up any country, or click one on the map. Faded ones are still waiting on an expedition.</p></div>
      <input class="search" id="search" placeholder="Search countries, capitals or currencies…" value="${esc(EXP.q)}">
      <div class="filter">${filters.map((f) => `<button class="${EXP.filter === f ? "on" : ""}" data-act="filter" data-f="${f}">${f}</button>`).join("")}</div>
      ${legend()}
      <div class="country-list" id="list"></div>
    </div>`;
    drawList();
    $("#search").addEventListener("input", (e) => { EXP.q = e.target.value; drawList(); });
    globeMastery(null);
    setHint("Drag to move · scroll to zoom · hover for names");
  }
  function drawList() {
    const q = norm(EXP.q);
    const rows = LIST.filter((c) => {
      const L = S.learned[c.code];
      if (EXP.filter === "Learned" && !L) return false;
      if (EXP.filter === "Not yet" && L) return false;
      if (REGIONS.includes(EXP.filter) && c.region !== EXP.filter) return false;
      if (q && ![c.name, ...c.alt, c.capital, c.currency].some((s) => norm(s).includes(q))) return false;
      return true;
    }).sort(byName);
    $("#list").innerHTML = rows.length ? rows.map((c) => {
      const L = S.learned[c.code];
      return `<button class="${L ? "" : "unlearned"}" data-act="open" data-code="${c.code}"><img src="${flagSrc(c.code)}" alt=""><span class="nm">${esc(c.name)}</span>${L ? `<span class="dot" style="background:${V.m[level(L.box)]}"></span>` : ""}</button>`;
    }).join("") : `<p class="muted">No matches.</p>`;
  }

  function renderSettings() {
    panel.innerHTML = `<div class="stack fade-in">
      <div class="page-head"><h1>Settings</h1><p class="muted">How Mapdah teaches, and where your progress is kept.</p></div>
      <div class="card">
        <div class="setting"><div><div>New countries per day</div><div class="d">How many to learn in each daily lesson.</div></div>
          <select data-set="goal">${[3, 5, 7, 10].map((n) => `<option ${S.settings.goal === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <div class="setting"><div><div>Lesson order</div><div class="d">Neighbours together builds a mental map. World mix adds variety.</div></div>
          <select data-set="order"><option value="regional" ${S.settings.order === "regional" ? "selected" : ""}>Neighbours together</option><option value="mixed" ${S.settings.order === "mixed" ? "selected" : ""}>World mix</option></select></div>
        <div class="setting"><div><div>Typed answers</div><div class="d">Once you know a country well, some questions ask you to type the answer instead of picking one.</div></div>
          <label class="switch"><input type="checkbox" data-set="typing" ${S.settings.typing ? "checked" : ""}><span></span></label></div>
        <div class="setting"><div><div>Pin capitals on the map</div><div class="d">Questions that ask you to click where a capital city is on the map. Turn off to skip them everywhere.</div></div>
          <label class="switch"><input type="checkbox" data-set="capMap" ${S.settings.capMap ? "checked" : ""}><span></span></label></div>
        <div class="setting"><div><div>Professor Barnaby</div><div class="d">He introduces each country in a lesson and hosts the Mystery Country. He is always quiet during quizzes.</div></div>
          <label class="switch"><input type="checkbox" data-set="guide" ${S.settings.guide !== false ? "checked" : ""}><span></span></label></div>
      </div>
      ${phoneCard()}
      ${backupCard()}
      <div class="card stack">
        <h3>Backup file</h3>
        <p class="muted" style="margin:0">Download your progress as a file, or load one back in.</p>
        <div class="row">
          <button class="btn" data-act="export">Export backup</button>
          <button class="btn" data-act="import">Import backup</button>
          <input type="file" id="importFile" accept="application/json" hidden>
          <span class="spacer"></span>
          <button class="btn danger" data-act="reset">Reset everything</button>
        </div>
      </div>
      <div class="card stack">
        <h3>How it works</h3>
        <p style="margin:0">Each day you meet a few new countries, then answer a short check. After that, every country you know comes back for review on a growing schedule: 1, 2, 4, 7, 14, 30, 60 and then 120 days. Get it right and the gap grows. Miss it and it comes back tomorrow. Questions rotate between capitals, currencies, languages, flags, facts and finding the country on the map, and lean toward whatever you find hardest.</p>
      </div>
      <div class="card stack about">
        <h3>About Mapdah</h3>
        <p style="margin:0"><b>Your data.</b> Your progress is stored only in this browser. Nothing is sent anywhere unless you turn on GitHub sync, which saves it to a private gist in your own GitHub account. No ads, no tracking, no cookies.</p>
        <p style="margin:0"><b>Which countries?</b> The 197 are the 193 UN member states, the two UN observer states (Vatican City and Palestine), Kosovo and Taiwan. Including a place, or how a border is drawn, isn't a statement about its status. Borders follow Natural Earth's de facto lines.</p>
        <p style="margin:0"><b>Facts.</b> Facts and hints were written carefully, but mistakes happen. Spotted one? <a href="https://github.com/abhinayv10/mapdah/issues/new?title=Fact%20check%3A%20" target="_blank" rel="noopener">Report it</a>.</p>
        <p class="muted" style="margin:0;font-size:12.5px">Map data: Natural Earth (public domain) via world-atlas. Flags: flag-icons (MIT). Libraries: d3 and topojson-client (ISC). Fonts: Archivo and EB Garamond (SIL Open Font License). <a href="https://github.com/abhinayv10/mapdah" target="_blank" rel="noopener">Source code</a>.</p>
      </div>
    </div>`;
    panel.querySelectorAll("[data-set]").forEach((el) => el.addEventListener("change", () => {
      const k = el.dataset.set;
      if (k === "goal") S.settings.goal = Number(el.value);
      if (k === "typing") S.settings.typing = el.checked;
      if (k === "capMap") S.settings.capMap = el.checked;
      if (k === "guide") { S.settings.guide = el.checked; Guide.enabled(el.checked); }
      if (k === "order") { S.settings.order = el.value; S.curriculum = buildCurriculum(el.value); }
      S.settingsT = Date.now();
      save(); toast("Saved");
    }));
    $("#importFile").addEventListener("change", (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => {
        const s = JSON.parse(t);
        if (!s || s.v !== 1 || !s.learned || typeof s.learned !== "object" || Array.isArray(s.learned)) throw new Error("bad");
        const next = repair(s), n = Object.keys(next.learned).length;
        if (!confirm(`Replace your progress here with this backup (${n} learned ${n === 1 ? "country" : "countries"})? A snapshot of your current progress is kept in Settings.`)) return;
        window.AtlasSync.snapshot(S, true);
        S = next; S.epoch = Date.now(); save(); toast("Progress imported"); route("home");
      }).catch(() => toast("That file doesn't look like a Mapdah backup"));
    });
    globeMastery(null); globeOverview(); setHint("");
    fillSnapshots();
  }

  // ---------------------------------------------------------------- phone + backup (settings)
  const APP_URL = "https://abhinayv10.github.io/mapdah/";
  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; if (VIEW === "settings") render(); });
  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  function phoneCard() {
    return `<div class="card stack">
      <h3>Use it on your phone</h3>
      ${standalone() ? `<p style="margin:0">You're using the installed app. It works offline too.</p>` : `
      <p style="margin:0">Open this link on your phone, then add it to your home screen. It installs like an app and works offline.</p>
      <div class="link-box"><code>${APP_URL}</code><button class="btn" data-act="copyLink">Copy link</button></div>
      <p class="muted" style="margin:0;font-size:13px"><b>Android (Chrome):</b> menu ⋮ → <i>Add to Home screen</i> or <i>Install app</i>. <b>iPhone (Safari):</b> Share → <i>Add to Home Screen</i>.</p>
      ${installPrompt ? `<div class="row"><button class="btn primary" data-act="install">Install on this computer</button></div>` : ""}`}
      <p class="muted" style="margin:0;font-size:13px">To keep your phone and computer in step, connect cloud sync below on both.</p>
    </div>`;
  }
  function ago(ms) {
    if (!ms) return "never";
    const s = Math.round((Date.now() - ms) / 1000);
    return s < 45 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(ms).toLocaleDateString();
  }
  function syncStatusText() {
    const st = window.AtlasSync.status();
    if (st.state === "syncing") return "Syncing…";
    if (st.state === "error") return `<span class="bad-text">${esc(st.error)}</span>`;
    return `Last synced ${ago(st.last)}`;
  }
  function updateSyncStatus() { const el = $("#sync-status"); if (el) el.innerHTML = syncStatusText(); }
  setInterval(updateSyncStatus, 30000);

  function backupCard() {
    const on = window.AtlasSync.enabled(), st = window.AtlasSync.status();
    const sync = on ? `
      <div class="sync-on"><span class="ok-dot"></span><div><b>Cloud sync is on</b> · GitHub account <b>${esc(window.AtlasSync.user())}</b><br><span class="muted" id="sync-status">${syncStatusText()}</span></div></div>
      <p class="muted" style="margin:0;font-size:13px">Every answer is saved to a private gist in your GitHub account a few seconds later, and pulled in whenever you open the app on another device.</p>
      <div class="row"><button class="btn" data-act="syncNow">Sync now</button><button class="btn ghost" data-act="syncOff">Turn off on this device</button></div>`
      : `
      ${st.state === "error" ? `<p class="bad-text" style="margin:0">${esc(st.error)}</p>` : ""}
      <p style="margin:0">Save progress to your GitHub account automatically, and share it between your phone and computer. It takes a minute to set up on each device:</p>
      <ol class="steps-list">
        <li><a href="https://github.com/settings/tokens/new?scopes=gist&description=Mapdah%20sync" target="_blank" rel="noopener">Create a GitHub token</a> with only the <b>gist</b> box ticked. Set the expiry to <b>No expiration</b>, then click <i>Generate token</i>.</li>
        <li>Paste it here. The same token works on all your devices.</li>
      </ol>
      <div class="row"><input class="search" id="gh-token" type="password" autocomplete="off" placeholder="Paste token (starts with ghp_)" style="flex:1;min-width:200px"><button class="btn primary" data-act="syncOn">Connect</button></div>`;
    return `<div class="card stack">
      <h3>Automatic backup</h3>
      ${on ? sync : `<details class="advanced"><summary>Advanced: sync between devices with GitHub</summary><div class="stack" style="margin-top:14px">${sync}</div></details>`}
      <div class="divider"></div>
      <div><b>Daily snapshots</b> <span class="muted">· on this device</span></div>
      <p class="muted" style="margin:0;font-size:13px">A copy of your progress is saved automatically every day in this browser, and the last 14 days are kept. You can roll back to any of them.</p>
      <div id="snapshots" class="snap-list"><span class="muted">Loading…</span></div>
    </div>`;
  }
  function fillSnapshots() {
    window.AtlasSync.listSnapshots().then((rows) => {
      const el = $("#snapshots"); if (!el) return;
      el.innerHTML = rows.length ? rows.map((r) => `<div class="snap"><span>${esc(new Date(r.at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }))} · ${new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span><span class="muted">${r.learned} countries</span><button class="linkish" data-act="snapRestore" data-d="${r.date}">Restore</button></div>`).join("")
        : `<span class="muted">No snapshots yet. The first one is saved after you learn a country.</span>`;
    });
  }

  // ---------------------------------------------------------------- speech
  const canSpeak = "speechSynthesis" in window;
  const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>';
  function speak(code) {
    if (!canSpeak) return;
    const c = BY[code];
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${c.name}. The capital is ${c.capital}.`);
    const v = speechSynthesis.getVoices().find((x) => /^en(-|_)(GB|US)/i.test(x.lang));
    if (v) u.voice = v;
    u.rate = 0.88;
    speechSynthesis.speak(u);
  }

  // ---------------------------------------------------------------- flags & capitals sections
  const DR = { flags: { scope: null, hide: false }, capitals: { scope: null, hide: false } };
  const DRILL_TYPES = { flags: ["flag", "flagOf"], capitals: ["capital", "capitalOf", "capitalFind"] };
  const defaultScope = () => (learnedCodes().length >= 8 ? "learned" : "all");
  function scopeCodes(scope) {
    if (scope === "learned") return learnedCodes();
    if (REGIONS.includes(scope)) return LIST.filter((c) => c.region === scope).map((c) => c.code);
    return LIST.map((c) => c.code);
  }
  function drillStat(code, kind) {
    const D = S.drill[code] || {}; let n = 0, ok = 0;
    DRILL_TYPES[kind].forEach((t) => { if (D[t]) { n += D[t].n; ok += D[t].ok; } });
    return { n, ok };
  }
  const nailed = (code, kind) => { const s = drillStat(code, kind); return s.ok >= 2 && s.ok / s.n >= 0.75; };
  function trickyPool(kind) { return (kind === "flags" ? Object.keys(LOOK.flag) : Object.keys(DECOYS)).filter((k) => BY[k]); }

  function startDrill(kind, tricky) {
    const scope = DR[kind].scope || defaultScope();
    let codes = scopeCodes(scope);
    if (tricky) {
      const pool = new Set(trickyPool(kind));
      codes = codes.filter((c) => pool.has(c));
      if (codes.length < 6) codes = [...pool];
    }
    if (!codes.length) return toast("Learn a few countries first, or pick another group");
    const chosen = codes.map((c) => { const st = drillStat(c, kind); return { c, s: (st.ok + 1) / (st.n + 2) + Math.random() * 0.6 - (st.n === 0 ? 0.15 : 0) }; })
      .sort((a, b) => a.s - b.s).slice(0, 15).map((x) => x.c);
    const queue = shuffle(chosen).map((code) => {
      const st = drillStat(code, kind);
      let type;
      if (kind === "flags") type = tricky ? pick(["flag", "flag", "flagOf"]) : pick(["flag", "flagOf"]);
      else type = tricky ? "capital" : pick(canFind(code) && CAP[code] && S.settings.capMap ? ["capital", "capital", "capitalOf", "capitalFind"] : ["capital", "capital", "capitalOf"]);
      const typed = !tricky && S.settings.typing && st.ok >= 2 && ["flag", "capital", "capitalOf"].includes(type) && Math.random() < 0.5;
      return { code, type, typed, hard: tricky ? true : undefined };
    });
    startSession(kind, queue, tricky ? (kind === "flags" ? "Lookalike flags" : "Tricky capitals") : undefined);
    SES.tricky = !!tricky;
  }

  function renderDrill(kind) {
    const D = DR[kind]; if (!D.scope) D.scope = defaultScope();
    const flags = kind === "flags";
    const codes = scopeCodes(D.scope).slice().sort((a, b) => BY[a].name.localeCompare(BY[b].name));
    const done = codes.filter((c) => nailed(c, kind)).length;
    const scopes = [["learned", `My countries (${learnedCodes().length})`], ["all", `All ${LIST.length}`], ...REGIONS.map((r) => [r, r])];
    const list = flags
      ? `<div class="flag-grid ${D.hide ? "hide-names" : ""}">${codes.map((k) => `<button class="flag-tile" data-act="tile" data-code="${k}"><img src="${flagSrc(k)}" alt="${D.hide ? "Flag" : "Flag of " + esc(BY[k].name)}" loading="lazy"><span class="nm">${esc(BY[k].name)}</span>${nailed(k, kind) ? `<span class="tick" title="Nailed it">✓</span>` : ""}</button>`).join("")}</div>`
      : `<div class="cap-list ${D.hide ? "hide-names" : ""}">${codes.map((k) => `<div class="cap-row" data-act="tile" data-code="${k}">
          <img src="${flagSrc(k)}" alt=""><span class="cn">${esc(BY[k].name)}</span><span class="cv"><b>${esc(BY[k].capital)}</b>${CAP[k] ? `<span class="hk">${esc(CAP[k].hook)}</span>` : ""}</span>
          ${nailed(k, kind) ? `<span class="tick" title="Nailed it">✓</span>` : `<span></span>`}
          ${canSpeak ? `<button class="speak sm" data-act="speak" data-code="${k}" aria-label="Pronounce">${SPEAKER}</button>` : ""}</div>`).join("")}</div>`;
    const groups = flags ? window.FLAG_LOOKALIKES : null;
    const tricky = flags
      ? `<details class="card"><summary><h3 style="display:inline">Flags people mix up</h3></summary><div class="look-groups">${groups.map((g) => `<div class="look-row">${g.map((k) => `<button class="look" data-act="open" data-code="${k}"><img src="${flagSrc(k)}" alt=""><span>${esc(BY[k].name)}</span></button>`).join("")}</div>`).join("")}</div></details>`
      : `<details class="card"><summary><h3 style="display:inline">Famous cities that aren't the capital</h3></summary><div class="decoy-list">${Object.keys(DECOYS).filter((k) => BY[k]).sort((a, b) => BY[a].name.localeCompare(BY[b].name)).map((k) => `<div><img src="${flagSrc(k)}" alt=""><b>${esc(BY[k].name)}</b>: ${esc(BY[k].capital)}, <span class="muted">not ${esc(DECOYS[k].join(" or "))}</span></div>`).join("")}</div></details>`;
    panel.innerHTML = `<div class="stack fade-in">
      ${drillHead(kind)}
      <div class="filter">${scopes.map(([s, l]) => `<button class="${D.scope === s ? "on" : ""}" data-act="scope" data-kind="${kind}" data-s="${s}">${esc(l)}</button>`).join("")}</div>
      <div class="card hero stack">
        <h2>${flags ? "Flag quiz" : "Capital quiz"}</h2>
        <p class="muted" style="margin:0">${flags ? "Name the flag, or pick it out of four." : `Country to capital and capital to country${S.settings.capMap ? ", plus finding the city on the map" : ""}.`} Up to 15 questions, focused on the ones you miss most.</p>
        <div class="row"><div class="bar" style="flex:1"><span style="width:${codes.length ? (done / codes.length) * 100 : 0}%;background:var(--good)"></span></div><span class="muted" style="font-size:13px">${done}/${codes.length} nailed</span></div>
        <div class="row">
          <button class="btn primary" data-act="drill" data-kind="${kind}">Start ${flags ? "flag" : "capital"} quiz</button>
          <button class="btn" data-act="drillTricky" data-kind="${kind}">${flags ? "Lookalike flags" : "Tricky capitals"}</button>
        </div>
        ${flags ? "" : `<label class="inline-switch">Pin capitals on the map <span class="switch"><input type="checkbox" id="capmap-toggle" ${S.settings.capMap ? "checked" : ""}><span></span></span></label>`}
      </div>
      ${tricky}
      <div class="card stack">
        <div class="row"><h3>${codes.length} ${flags ? "flags" : "capitals"}</h3><span class="spacer"></span>
          <label class="inline-switch">Hide ${flags ? "names" : "capitals"} <span class="switch"><input type="checkbox" id="hide-toggle" ${D.hide ? "checked" : ""}><span></span></span></label></div>
        ${D.hide ? `<p class="muted" style="margin:0;font-size:13px">Test yourself: say the answer, then tap to check.</p>` : ""}
        ${list}
      </div>
    </div>`;
    $("#hide-toggle").addEventListener("change", (e) => { D.hide = e.target.checked; render(); });
    const cm = $("#capmap-toggle");
    if (cm) cm.addEventListener("change", (e) => { S.settings.capMap = e.target.checked; S.settingsT = Date.now(); save(); render(); toast(e.target.checked ? "Map questions on" : "Map questions off"); });
    globeMastery(null);
    if (REGIONS.includes(D.scope)) { const v = BLITZ_VIEW[D.scope]; globe.flyTo(v.ll, v.z); } else globeOverview();
    setHint("Click any country to look it up");
  }
  function drillHead(active) {
    const tabs = [["flags", "Flags"], ["capitals", "Capitals"], ["blitzpick", "Region blitz"]];
    return `<div class="page-head"><h1>Drills</h1><p class="muted">Quick rounds on one kind of question. They don't change your review schedule.</p></div>
      <div class="seg">${tabs.map(([v, l]) => `<button class="${active === v ? "on" : ""}" aria-pressed="${active === v}" data-act="go" data-v="${v}">${l}</button>`).join("")}${learnedCodes().length ? `<button data-act="practice" title="Ten questions on the countries you find hardest">Weak spots</button>` : ""}</div>`;
  }
  function renderBlitzPick() {
    panel.innerHTML = `<div class="stack fade-in">
      ${drillHead("blitzpick")}
      <div class="card hero stack"><h2>Region blitz</h2>
        <p>How many countries can you name before the clock runs out? You get twelve seconds for each country in the continent.</p>
        <div class="blitz-picks">${REGIONS.map((r) => { const b = S.blitz[r]; const n = LIST.filter((c) => c.region === r).length;
          return `<button class="btn" data-act="blitz" data-r="${r}">${r}<span class="k">${b ? `best ${b.best}/${n}` : `${n} countries`}</span></button>`; }).join("")}</div></div>
    </div>`;
    globeMastery(null); globeOverview();
    setHint("Pick a continent to start the clock");
  }

  // ---------------------------------------------------------------- region blitz
  const BLITZ_VIEW = { Europe: { ll: [52, 15], z: 2.3 }, Asia: { ll: [30, 85], z: 1.25 }, Africa: { ll: [3, 18], z: 1.45 }, Americas: { ll: [12, -78], z: 1.0 }, Oceania: { ll: [-14, 162], z: 1.7 } };
  let BL = null;
  const regionLabel = (r) => (r === "Americas" ? "the Americas" : r);
  function startBlitz(region) {
    const codes = LIST.filter((c) => c.region === region).map((c) => c.code);
    BL = { region, codes, found: [], start: Date.now(), dur: codes.length * 12000, over: false, timer: null, wait: null };
    route("blitz");
  }
  function stopBlitz() { if (BL) { clearInterval(BL.timer); clearTimeout(BL.wait); } }
  function blitzPaint() {
    hoverOn = BL.over;
    const found = new Set(BL.found), inR = new Set(BL.codes);
    globe.title = "";
    globe.styleFor = (k) => (found.has(k) ? { fill: V.found } : BL.over && inR.has(k) ? { fill: V.bad } : null);
    globe.markers = LIST.filter((c) => isSmall(c.code) && inR.has(c.code) && (found.has(c.code) || BL.over))
      .map((c) => ({ ll: c.ll, code: c.code, r: 3.5, color: found.has(c.code) ? V.found : V.bad }));
    const missed = BL.codes.filter((k) => !found.has(k));
    globe.labels = BL.over && missed.length <= 30 ? missed.map((k) => ({ ll: BY[k].ll, text: BY[k].name })) : [];
    globe.redraw();
  }
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  function renderBlitz() {
    if (!BL) return route("home");
    if (BL.over) return renderBlitzResult();
    panel.innerHTML = `<div class="stack fade-in">
      <div class="q-top"><span>Region blitz · ${esc(BL.region)}</span><button class="linkish" data-act="blitzStop">Give up</button></div>
      <div class="blitz-head"><div class="blitz-time" id="bl-time">${mmss(BL.dur)}</div><div class="blitz-count"><b id="bl-n">${BL.found.length}</b> / ${BL.codes.length}</div></div>
      <div class="progress-line"><span id="bl-bar" style="width:${(BL.found.length / BL.codes.length) * 100}%"></span></div>
      <div class="q-prompt">Name every country in ${regionLabel(BL.region)}</div>
      <input class="answer-input" id="bl-input" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Type a country…">
      <div class="blitz-msg" id="bl-msg">Names are accepted as soon as they're spelled right.</div>
      <div class="chips" id="bl-found">${BL.found.map((k) => chip(k, false)).join("")}</div>
    </div>`;
    blitzPaint();
    const v = BLITZ_VIEW[BL.region]; globe.flyTo(v.ll, v.z);
    setHint("");
    const inp = $("#bl-input");
    setTimeout(() => inp.focus(), 30);
    inp.addEventListener("input", () => {
      clearTimeout(BL.wait);
      const r = blitzTry(inp.value, false);
      if (r === true) inp.value = "";
      else if (r === "wait") BL.wait = setTimeout(() => { if (blitzTry(inp.value, false, true) === true) inp.value = ""; }, 900);
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault(); clearTimeout(BL.wait);
      if (blitzTry(inp.value, true) === true) inp.value = "";
      else { inp.classList.remove("nope"); void inp.offsetWidth; inp.classList.add("nope"); }
    });
    clearInterval(BL.timer);
    BL.timer = setInterval(() => {
      const left = BL.dur - (Date.now() - BL.start);
      const t = $("#bl-time"); if (t) { t.textContent = mmss(left); t.classList.toggle("low", left < 30000); }
      if (left <= 0) endBlitz();
    }, 200);
  }
  function blitzTry(val, final, exactOnly) {
    const n = norm(val); if (!n) return false;
    const left = BL.codes.filter((c) => !BL.found.includes(c));
    const names = (c) => [BY[c].name, ...BY[c].alt].map(norm);
    let hit = left.find((c) => names(c).includes(n));
    if (hit && !final && !exactOnly && left.some((c) => c !== hit && names(c).some((x) => x !== n && x.startsWith(n)))) return "wait";
    if (!hit && final) hit = left.find((c) => checkTyped(val, [BY[c].name, ...BY[c].alt]).ok);
    const msg = $("#bl-msg");
    if (hit) {
      BL.found.push(hit);
      $("#bl-n").textContent = BL.found.length;
      $("#bl-bar").style.width = (BL.found.length / BL.codes.length) * 100 + "%";
      $("#bl-found").insertAdjacentHTML("afterbegin", chip(hit, false));
      msg.textContent = `✓ ${BY[hit].name}`; msg.className = "blitz-msg good-text";
      blitzPaint();
      if (BL.found.length === BL.codes.length) endBlitz();
      return true;
    }
    if (final) {
      const done = BL.codes.find((c) => BL.found.includes(c) && names(c).includes(n));
      const other = LIST.find((c) => !BL.codes.includes(c.code) && [c.name, ...c.alt].map(norm).includes(n));
      msg.textContent = done ? `Already got ${BY[done].name}` : other ? `${other.name} isn't in ${regionLabel(BL.region)}` : "Not a match. Check the spelling?";
      msg.className = "blitz-msg bad-text";
    }
    return false;
  }
  function endBlitz() {
    if (!BL || BL.over) return;
    stopBlitz();
    BL.over = true; BL.took = Math.min(BL.dur, Date.now() - BL.start);
    const prev = S.blitz[BL.region];
    BL.newBest = !prev || BL.found.length > prev.best;
    if (BL.newBest) S.blitz[BL.region] = { best: BL.found.length, total: BL.codes.length, at: today() };
    const d = dayRec(); d.blitz = (d.blitz || 0) + 1;
    save(); render();
  }
  function renderBlitzResult() {
    const missed = BL.codes.filter((k) => !BL.found.includes(k)).sort((a, b) => BY[a].name.localeCompare(BY[b].name));
    const n = BL.found.length, tot = BL.codes.length;
    panel.innerHTML = `<div class="stack fade-in">
      <div class="eyebrow">Region blitz · ${esc(BL.region)}</div>
      <div class="row" style="align-items:flex-end;gap:16px"><div class="score-big">${n}/${tot}</div><div class="muted" style="padding-bottom:6px">in ${mmss(BL.took)}${BL.newBest ? " · new best!" : ` · best ${S.blitz[BL.region].best}`}</div></div>
      <p>${n === tot ? `Every country in ${regionLabel(BL.region)}. Outstanding.` : missed.length <= 5 ? "So close. Here's what slipped through:" : "Here's what you missed. They're shown in red on the map."}</p>
      ${missed.length ? `<div class="card stack"><h3>Missed (${missed.length})</h3><div class="chips">${missed.map((k) => chip(k, true)).join("")}</div></div>` : ""}
      <div class="row"><button class="btn primary" data-act="blitz" data-r="${BL.region}">Try again</button><button class="btn" data-act="go" data-v="blitzpick">Back to drills</button></div>
    </div>`;
    blitzPaint();
    setHint("Green: named · red: missed");
  }

  // ---------------------------------------------------------------- mystery country (daily game)
  // One country a day, the same for everyone. Five hints, from obscure to obvious; each extra hint and
  // each wrong guess costs points. Missed countries go back into the review queue.
  const HINTS = window.HINTS || {};
  const MY_EPOCH = "2026-12-01";
  const MY_GUESSES = 6;
  const HINT_COST = [0, 100, 150, 200, 250];
  const WRONG_COST = 100;
  const HINT_LABEL = ["Deep cut", "Niche", "Trivia", "Basics", "Giveaway"];
  // Each 197-day round has its own fixed shuffle (round 0 is the original order). At the seam between
  // rounds, nothing from the last 30 days of one round appears in the first 30 days of the next.
  const MY_CODES = LIST.map((c) => c.code).filter((k) => HINTS[k]).sort();
  const MY_GAP = 30;
  const ROUNDS = {};
  function roundOrder(r) {
    if (ROUNDS[r]) return ROUNDS[r];
    let a = (0x9e3779b9 + Math.imul(r, 0x85ebca6b)) | 0;
    const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const codes = MY_CODES.slice();
    for (let i = codes.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [codes[i], codes[j]] = [codes[j], codes[i]]; }
    if (r > 0) {
      const tail = new Set(roundOrder(r - 1).slice(-MY_GAP));
      let j = MY_GAP;
      for (let i = 0; i < MY_GAP; i++) {
        if (!tail.has(codes[i])) continue;
        while (tail.has(codes[j])) j++;
        [codes[i], codes[j]] = [codes[j], codes[i]]; j++;
      }
    }
    return (ROUNDS[r] = codes);
  }
  const MY_ORDER = roundOrder(0);
  const dayNum = (d) => { const [y, m, dd] = d.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, dd) / 864e5); };
  const mysteryNo = (d = today()) => dayNum(d) - dayNum(MY_EPOCH) + 1;
  const mysteryRound = (d = today()) => Math.max(0, Math.floor((mysteryNo(d) - 1) / MY_CODES.length));
  const mysteryCode = (d = today()) => {
    const i = mysteryNo(d) - 1, n = MY_CODES.length;
    return i < 0 ? MY_ORDER[((i % n) + n) % n] : roundOrder(Math.floor(i / n))[i % n];
  };
  const wrongOf = (g) => g.guesses.filter((k) => k !== g.code).length;
  const pointsNow = (g) => Math.max(50, 1000 - HINT_COST.slice(1, g.hints).reduce((a, b) => a + b, 0) - WRONG_COST * wrongOf(g));
  const scoreOf = (g) => (g.solved ? pointsNow(g) : 0);
  const nextHintCost = (g) => HINT_COST[g.hints] || 0;

  // Hide words that give the answer away (e.g. "Brazilian real", "New Zealand dollar", "Kinyarwanda").
  const plain = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function maskGive(code, text) {
    const c = BY[code], h = HINTS[code] || { demonyms: [] };
    const names = [c.name, ...c.alt, ...h.demonyms].filter((x) => x && x.length > 2).sort((a, b) => b.length - a.length);
    const isL = (ch) => !!ch && /\p{L}/u.test(ch);
    let out = text;
    for (const nm of names) {
      const q = plain(nm);
      for (let i = plain(out).indexOf(q); i >= 0; i = plain(out).indexOf(q, i + 1)) {
        if (isL(out[i - 1]) || isL(out[i + q.length])) continue;
        out = out.slice(0, i) + "▇".repeat(Math.min(q.length, 10)) + out.slice(i + q.length);
      }
    }
    const full = plain(c.name).replace(/[^a-z]/g, ""), stem = full.slice(0, 5);
    return out.replace(/[\p{L}'’-]+/gu, (w) => {
      const n = plain(w).replace(/[^a-z]/g, "");
      const hit = n.length > 2 && ((stem.length === 5 && n.startsWith(stem)) || (full.length >= 5 && n.includes(full)));
      return hit ? "▇".repeat(Math.min(w.length, 10)) : w;
    });
  }
  function hintHTML(code, i) {
    const c = BY[code];
    if (i < 3) return esc(HINTS[code].hints[i]);
    if (i === 3) {
      const reg = c.region === "Americas" ? "the Americas" : c.region;
      const sub = (["Caribbean", "Balkans", "Caucasus", "Middle East"].includes(c.sub) ? "the " : "") + c.sub;
      const where = !c.sub || c.sub === c.region || c.sub.includes("&") || maskGive(code, c.sub) !== c.sub ? reg : `${sub}, ${reg}`;
      // A hidden word becomes a visible "redacted" tag; a name that's all give-away is described instead.
      const red = (x) => esc(x).replace(/▇+/g, '<span class="redact" title="Hidden, because it would give the answer away">▇▇▇</span>');
      const say = (x, what) => (/\p{L}/u.test(x) ? `<b>${red(x)}</b>` : `<i>${what} named after the country</i>`);
      const langs = [...new Set(c.langs.map((l) => say(maskGive(code, l), "a language")))];
      const list = langs.length > 1 ? langs.slice(0, -1).join(", ") + " and " + langs[langs.length - 1] : langs[0];
      return `It's in <b>${esc(where)}</b>. People speak ${list}, and pay in ${say(maskGive(code, c.currency), "a currency")}.`;
    }
    return `<span class="hint-flag"><img src="${flagSrc(code)}" alt="Flag"></span>Its flag is shown here, and its capital starts with <b>${esc(c.capital.charAt(0))}</b>.`;
  }

  let MY = null;   // the game on screen: { mode, date, code, hints, guesses, done, solved }
  let MY_EVT = "";  // what just happened, so Barnaby can react: start, hint, wrong, solve, lose
  function mysteryToday() {
    const d = today();
    S.mystery = S.mystery || {};
    let g = S.mystery[d];
    if (!g || g.code !== mysteryCode(d)) g = S.mystery[d] = { code: mysteryCode(d), hints: 1, guesses: [], done: false, solved: false };
    return Object.assign({}, g, { mode: "daily", date: d });
  }
  function startMystery(practice) {
    if (practice) {
      const avoid = new Set([mysteryCode(), ...(MY && MY.code ? [MY.code] : [])]);
      const code = pick(MY_ORDER.filter((k) => !avoid.has(k)));
      MY = { mode: "practice", code, hints: 1, guesses: [], done: false, solved: false };
    } else MY = mysteryToday();
    MY_EVT = "start";
    route("mystery");
  }
  function persistMystery() {
    if (MY.mode !== "daily") return;
    const { mode, date, fresh, ...rec } = MY;
    (S.mystery = S.mystery || {})[MY.date] = rec;
    save();
  }
  function mysteryHint() {
    if (!MY || MY.done || MY.hints >= 5) return;
    MY.hints++; MY_EVT = "hint";
    persistMystery(); render();
    const list = $("#my-hints"); if (list) list.lastElementChild.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function mysteryGuess(code) {
    if (!MY || MY.done || !code) return;
    const msg = $("#my-msg");
    if (MY.guesses.includes(code)) { if (msg) { msg.textContent = `You already guessed ${BY[code].name}.`; msg.className = "blitz-msg bad-text"; } return; }
    MY.guesses.push(code); MY_EVT = "wrong";
    if (code === MY.code) { MY.done = true; MY.solved = true; MY_EVT = "solve"; }
    else if (MY.guesses.length >= MY_GUESSES) { MY.done = true; MY.solved = false; MY_EVT = "lose"; }
    if (MY.done) finishMystery();
    else persistMystery();
    render();
    if (!MY.done) {
      const m = $("#my-msg"); if (m) { m.textContent = `Not ${BY[code].name}. −${WRONG_COST} points.`; m.className = "blitz-msg bad-text"; }
      const inp = $("#my-input"); if (inp) { inp.classList.remove("nope"); void inp.offsetWidth; inp.classList.add("nope"); }
    }
  }
  function finishMystery() {
    MY.score = scoreOf(MY); MY.fresh = true;
    const L = S.learned[MY.code];
    if (L && (!MY.solved || MY.hints >= 4)) {
      // Struggled with a country you know: bring it back for review today.
      if (!MY.solved) L.box = Math.max(0, L.box - 1);
      L.due = today(); L.t = Date.now();
    }
    const d = dayRec(); d.mystery = (d.mystery || 0) + 1;
    markActive();
    if (MY.mode === "daily") persistMystery(); else save();
    if (MY.solved) setTimeout(confetti, 150);
  }
  function mysteryStats() {
    const all = Object.entries(S.mystery || {}).filter(([, g]) => g.done).sort(([a], [b]) => a.localeCompare(b));
    const solved = all.filter(([, g]) => g.solved);
    let streak = 0, d = today();
    if (!(S.mystery || {})[d] || !S.mystery[d].done) d = addDays(d, -1);
    while (S.mystery && S.mystery[d] && S.mystery[d].solved) { streak++; d = addDays(d, -1); }
    const dist = [0, 0, 0, 0, 0]; solved.forEach(([, g]) => dist[Math.min(5, g.hints) - 1]++);
    return { played: all.length, solved: solved.length, streak, dist, best: Math.max(0, ...solved.map(([, g]) => g.score || 0)),
      avg: solved.length ? Math.round(solved.reduce((a, [, g]) => a + (g.score || 0), 0) / solved.length) : 0 };
  }
  function shareText(g) {
    const hints = "🟨".repeat(g.hints) + "⬛".repeat(5 - g.hints);
    const guesses = g.guesses.map((k) => (k === g.code ? "🟩" : "🟥")).join("");
    return `Mapdah Mystery #${mysteryNo(g.date)}\n${hints} ${g.hints}/5 hints\n${guesses} ${g.solved ? g.guesses.length + (g.guesses.length === 1 ? " guess" : " guesses") : "not solved"}\n⭐ ${g.score} points\n${APP_URL}`;
  }
  function untilTomorrow() {
    const now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const m = Math.max(1, Math.round((t - now) / 60000));
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  }
  function mysteryPaint() {
    hoverOn = true; globe.title = "";
    const wrong = new Set(MY.guesses.filter((k) => k !== MY.code));
    const showAns = MY.done;
    globe.styleFor = (k) => (showAns && k === MY.code ? { fill: MY.solved ? V.found : V.hl, stroke: V.hlStroke } : wrong.has(k) ? { fill: V.bad } : null);
    globe.markers = [...wrong].filter(isSmall).map((k) => ({ ll: BY[k].ll, code: k, r: 3.5, color: V.bad, square: true }));
    if (showAns && isSmall(MY.code)) globe.markers.push({ ll: BY[MY.code].ll, code: MY.code, r: 5, color: MY.solved ? V.found : V.hl, pulse: true, square: true });
    globe.labels = showAns ? [{ ll: BY[MY.code].ll, text: BY[MY.code].name, strong: true, dy: isSmall(MY.code) ? -18 : 0 }] : [];
    globe.redraw();
  }
  function mysteryLine(g) {
    const c = BY[g.code], left = MY_GUESSES - g.guesses.length, lastG = g.guesses[g.guesses.length - 1];
    if (g.done) {
      if (!g.solved) return [`Ah, it was ${c.name}. A tricky one! We'll crack the next.`, "sad"];
      if (MY_EVT !== "solve") return [g.mode === "daily" ? `You found ${c.name} today. I'll seal a new one in the envelope tonight.` : `It was ${c.name}. Fancy another?`, "idle"];
      if (g.guesses.length === 1 && g.hints === 1) return ["Extraordinary! First clue, first guess!", "happy"];
      return [`Splendid! It was ${c.name} all along.`, "happy"];
    }
    if (MY_EVT === "wrong" && lastG) return [`Not ${BY[lastG].name}, I'm afraid. ${left === 1 ? "One guess left, make it count!" : left + " guesses left."}`, left === 1 ? "excited" : "sad"];
    if (MY_EVT === "hint") return [["", "", "Another clue. Still a tricky one!", "Here's some trivia to narrow it down.", "Now the basics: where it is, what they speak and what they spend.", "The giveaway: its flag, and the first letter of its capital!"][g.hints], g.hints >= 4 ? "excited" : "think"];
    if (!g.guesses.length && g.hints === 1) return [g.mode === "daily" ? "I've sealed today's country in this envelope. Here's the first clue, and it's a deep cut!" : "A practice round! I've sealed another country in here. First clue below.", "think"];
    return ["Still puzzling? Look over the clues again.", "think"];
  }
  function renderMystery() {
    if (!MY) MY = mysteryToday();
    const g = MY, c = BY[g.code], daily = g.mode === "daily";
    const head = daily ? `Mystery #${mysteryNo(g.date)}` : "Practice mystery";
    const pips = Array.from({ length: MY_GUESSES }, (_, i) => {
      const k = g.guesses[i];
      return `<i class="pip ${k ? (k === g.code ? "ok" : "bad") : ""}"></i>`;
    }).join("");
    const hints = Array.from({ length: g.done ? 5 : g.hints }, (_, i) => {
      const locked = g.done && i >= g.hints;
      return `<li class="hint-card ${locked ? "after" : ""} ${!g.done && i === g.hints - 1 ? "new" : ""}" style="--i:${i}">
        <div class="hint-k"><span class="hint-n">${i + 1}</span>${HINT_LABEL[i]}${locked ? `<span class="muted"> · not needed</span>` : ""}</div>
        <div class="hint-t">${hintHTML(g.code, i)}</div></li>`;
    }).join("");
    const guessed = g.guesses.length ? `<div class="chips my-guesses">${g.guesses.map((k) => `<span class="chip ${k === g.code ? "good" : "bad"}"><img src="${flagSrc(k)}" alt="">${esc(BY[k].name)}</span>`).join("")}</div>` : "";
    let body;
    if (!g.done) {
      body = `
        <div class="my-play">
          <div class="my-suggest-wrap">
            <input class="answer-input" id="my-input" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Type a country…" aria-label="Your guess">
            <div class="my-suggest" id="my-suggest" role="listbox" hidden></div>
          </div>
          <button class="btn primary" data-act="myGuess">Guess</button>
        </div>
        <div class="blitz-msg" id="my-msg">${MY_GUESSES - g.guesses.length} ${MY_GUESSES - g.guesses.length === 1 ? "guess" : "guesses"} left.</div>
        ${g.hints < 5 ? `<button class="btn ghost hint-btn" data-act="myHint">Reveal hint ${g.hints + 1}: ${HINT_LABEL[g.hints]} <span class="cost">−${nextHintCost(g)}</span></button>` : `<p class="muted" style="margin:0">That's every hint. Make it count!</p>`}`;
    } else {
      const st = mysteryStats(), L = S.learned[g.code];
      body = `
        <div class="card result-card ${g.solved ? "win" : "lose"} stack">
          <div class="eyebrow">${g.solved ? (g.guesses.length === 1 && g.hints === 1 ? "Perfect game!" : "Solved") : "Out of guesses"}</div>
          <div class="result-ans"><img src="${flagSrc(g.code)}" alt=""><div><h2>${esc(c.name)}</h2><div class="muted">Capital: ${esc(c.capital)} · ${esc(c.sub || c.region)}</div></div></div>
          <div class="result-score"><span class="score-big" id="my-score" data-to="${g.score}">${g.fresh ? 0 : g.score}</span><span class="muted">points · ${g.hints}/5 hints · ${g.guesses.length} ${g.guesses.length === 1 ? "guess" : "guesses"}</span></div>
          ${L ? (!g.solved || g.hints >= 4 ? `<p class="muted" style="margin:0">It's back in today's reviews so it sticks.</p>` : "") : `<p class="muted" style="margin:0">You haven't learned ${esc(c.inName)} yet.</p>`}
          <div class="row">
            ${daily ? `<button class="btn primary" data-act="myShare">Share result</button>` : `<button class="btn primary" data-act="myPractice">Another one</button>`}
            <button class="btn" data-act="open" data-code="${g.code}">About ${esc(c.name)}</button>
            ${L ? "" : `<button class="btn" data-act="learnNow" data-code="${g.code}">Add to my countries</button>`}
          </div>
        </div>
        ${daily ? `<div class="card stack">
          <div class="row"><h3>Your record</h3><span class="spacer"></span><span class="muted" style="font-size:13px">Next mystery in ${untilTomorrow()}</span></div>
          <div class="stat-grid">
            <div class="stat"><div class="n">${st.played}</div><div class="l">played</div></div>
            <div class="stat"><div class="n">${st.played ? Math.round((st.solved / st.played) * 100) : 0}%</div><div class="l">solved</div></div>
            <div class="stat"><div class="n">${st.streak}</div><div class="l">win streak</div></div>
          </div>
          <div class="dist">${st.dist.map((n, i) => `<div class="dist-row ${g.solved && g.hints === i + 1 ? "me" : ""}"><span>${i + 1} ${i ? "hints" : "hint"}</span><div class="bar"><span style="width:${n ? Math.max(4, (n / Math.max(...st.dist, 1)) * 100) : 0}%"></span></div><b>${n}</b></div>`).join("")}</div>
          <div class="row"><button class="btn" data-act="myPractice">Play a practice round</button></div>
        </div>` : ""}`;
    }
    panel.innerHTML = `<div class="stack fade-in mystery">
      <div class="page-head"><div class="q-top"><span>${head}${daily ? ` · ${esc(new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }))}` : ""}</span>${g.done ? "" : `<span class="pips" title="Guesses">${pips}</span>`}</div>
      ${g.done ? "" : `<div class="my-head"><div><h1>Mystery country</h1><p class="muted">Guess it in as few hints and guesses as you can.</p></div>
        <div class="my-points"><b id="my-points">${pointsNow(g)}</b><span>points</span></div></div>`}</div>
      ${g.done ? `${body}<h3>How it went</h3>${guessed}<ol class="hints" id="my-hints">${hints}</ol>` : `<ol class="hints" id="my-hints">${hints}</ol>${guessed}${body}`}
    </div>`;
    const [line, mood] = mysteryLine(g);
    mysteryPaint();
    Guide.show({ text: line, mood, hold: "envelope", aim: g.done ? c.ll : null });
    if (g.done) {
      globe.flyTo([c.ll[0], c.ll[1]], zoomFor(g.code));
      setHint(g.solved ? "Found it!" : `It was ${esc(c.name)}`);
      const sc = $("#my-score");
      if (g.fresh && sc) { delete g.fresh; countUp(sc, g.score); }
    } else {
      globeOverview();
      setHint("Click a country to pick it as your guess");
      bindGuessInput();
    }
  }
  function countUp(el, to) {
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function guessMatches(q) {
    const n = norm(q); if (!n) return [];
    const scored = [];
    for (const c of LIST) {
      const names = [c.name, ...c.alt].map(norm);
      let s = -1;
      if (names.includes(n)) s = 0;
      else if (names.some((x) => x.startsWith(n))) s = 1;
      else if (names.some((x) => x.split(" ").some((w) => w.startsWith(n)))) s = 2;
      if (s >= 0) scored.push([s, c]);
    }
    return scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, 6).map((x) => x[1].code);
  }
  function bindGuessInput() {
    const inp = $("#my-input"), box = $("#my-suggest");
    if (!inp) return;
    let opts = [], sel = 0;
    const draw = () => {
      box.hidden = !opts.length;
      box.innerHTML = opts.map((k, i) => `<button type="button" role="option" class="${i === sel ? "on" : ""} ${MY.guesses.includes(k) ? "used" : ""}" data-code="${k}"><img src="${flagSrc(k)}" alt="">${esc(BY[k].name)}</button>`).join("");
    };
    inp.addEventListener("input", () => { opts = guessMatches(inp.value); sel = 0; draw(); });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && opts.length) { e.preventDefault(); sel = (sel + 1) % opts.length; draw(); }
      else if (e.key === "ArrowUp" && opts.length) { e.preventDefault(); sel = (sel - 1 + opts.length) % opts.length; draw(); }
      else if (e.key === "Escape") { opts = []; draw(); }
      else if (e.key === "Enter") { e.preventDefault(); if (MYTHS[norm(inp.value)]) { mythGuess(inp.value); opts = []; draw(); } else submitGuess(opts[sel]); }
    });
    box.addEventListener("mousedown", (e) => { const b = e.target.closest("button"); if (b) { e.preventDefault(); submitGuess(b.dataset.code); } });
    if (matchMedia("(hover: hover)").matches) setTimeout(() => inp.focus(), 30);
  }
  // A made-up place: a line from Barnaby, and it doesn't count as a guess.
  function mythGuess(v) {
    const m = $("#my-msg"); if (m) { m.textContent = "Not on any map. No points lost."; m.className = "blitz-msg"; }
    Guide.say(MYTHS[norm(v)], "excited"); $("#my-input").value = "";
  }
  function submitGuess(code) {
    const inp = $("#my-input");
    if (!code && inp && MYTHS[norm(inp.value)]) return mythGuess(inp.value);
    if (!code && inp) {
      const v = inp.value;
      const exact = LIST.find((c) => [c.name, ...c.alt].map(norm).includes(norm(v)));
      code = exact ? exact.code : (LIST.find((c) => checkTyped(v, [c.name, ...c.alt]).ok) || {}).code;
      if (!code) { const m = $("#my-msg"); if (m && v.trim()) { m.textContent = "That's not a country I know. Check the spelling?"; m.className = "blitz-msg bad-text"; } return; }
    }
    mysteryGuess(code);
  }

  // Paper confetti for wins.
  function confetti() {
    const cv = document.createElement("canvas"); cv.className = "confetti"; document.body.appendChild(cv);
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext("2d"); x.scale(dpr, dpr);
    const cols = ["#d4a537", "#b8452f", "#4f8278", "#f7e9a6", "#e2b65e", "#b49bcb"];
    const P = Array.from({ length: 120 }, () => ({ x: W / 2 + (Math.random() - 0.5) * 160, y: H * 0.35, vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 12 - 4,
      w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: pick(cols) }));
    const t0 = performance.now();
    const step = (t) => {
      x.clearRect(0, 0, W, H);
      P.forEach((p) => { p.vy += 0.36; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
        x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.scale(1, Math.abs(Math.cos(p.a * 1.7)) * 0.8 + 0.2); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
      if (t - t0 < 2800) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- stats
  function renderStats() {
    const learned = learnedCodes();
    const mastered = learned.filter((c) => level(S.learned[c].box) === 3).length;
    let ans = 0, cor = 0;
    Object.values(S.days).forEach((d) => { ans += d.answered; cor += d.correct; });
    // accuracy by question type: lessons & reviews (facets) plus Flags/Capitals rounds (drill)
    const T = {};
    const add = (t, f) => { const x = (T[t] = T[t] || { n: 0, ok: 0 }); x.n += f.n; x.ok += f.ok; };
    learned.forEach((c) => Object.entries(S.learned[c].facets).forEach(([t, f]) => add(t, f)));
    Object.values(S.drill).forEach((D) => Object.entries(D).forEach(([t, f]) => add(t, f)));
    const types = Object.entries(T).filter(([t, x]) => x.n > 0 && TYPE_NAME[t]).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
    // review forecast
    const fc = Array.from({ length: 14 }, (_, i) => ({ d: addDays(today(), i), n: 0 }));
    learned.forEach((c) => { const due = S.learned[c].due; const i = due <= today() ? 0 : fc.findIndex((x) => x.d === due); if (i >= 0) fc[i].n++; });
    const fmax = Math.max(1, ...fc.map((x) => x.n)), ftot = fc.reduce((a, x) => a + x.n, 0);
    const dayName = (s, i) => (i === 0 ? "Today" : new Date(s + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric" }));
    // activity heatmap: 20 weeks, Monday first
    const now = new Date(), dow = (now.getDay() + 6) % 7;
    const start = addDays(today(), -dow - 7 * 19);
    const cells = [], months = [];
    for (let w = 0; w < 20; w++) {
      const col = [];
      for (let r = 0; r < 7; r++) {
        const d = addDays(start, w * 7 + r);
        if (d > today()) { col.push(`<i class="hm-cell future"></i>`); continue; }
        const rec = S.days[d], v = rec ? rec.answered + rec.learned.length : 0;
        const lv = v === 0 ? 0 : v < 10 ? 1 : v < 25 ? 2 : v < 50 ? 3 : 4;
        const label = `${new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}: ${rec ? `${rec.answered} answers${rec.learned.length ? `, ${rec.learned.length} new` : ""}` : "no activity"}`;
        col.push(`<i class="hm-cell l${lv}" data-tip="${esc(label)}"></i>`);
      }
      const first = addDays(start, w * 7);
      months.push(w === 0 || first.slice(5, 7) !== addDays(first, -7).slice(5, 7) ? new Date(first + "T12:00").toLocaleDateString(undefined, { month: "short" }) : "");
      cells.push(`<div class="hm-col">${col.join("")}</div>`);
    }
    const stamps = SUBS.filter((s) => expDone(s.sub)).map((s) => s.sub);
    const tricky = learned.filter((c) => S.learned[c].n >= 3).map((c) => ({ c, a: S.learned[c].ok / S.learned[c].n, l: S.learned[c].lapses }))
      .filter((x) => x.a < 0.8).sort((a, b) => a.a - b.a || b.l - a.l).slice(0, 10);
    panel.innerHTML = `<div class="stack fade-in">
      <div class="page-head"><h1>Journal</h1><p class="muted">Your expedition log: what you've charted, and how well it's sticking.</p></div>
      <div class="stat-grid six">
        <div class="stat"><div class="n">${learned.length}</div><div class="l">learned</div></div>
        <div class="stat"><div class="n">${mastered}</div><div class="l">mastered</div></div>
        <div class="stat"><div class="n">${ans ? Math.round((cor / ans) * 100) + "%" : "—"}</div><div class="l">all-time accuracy</div></div>
        <div class="stat"><div class="n">${ans.toLocaleString()}</div><div class="l">questions answered</div></div>
        <div class="stat"><div class="n">${streakNow()}</div><div class="l">day streak</div></div>
        <div class="stat"><div class="n">${bestStreak()}</div><div class="l">best streak</div></div>
      </div>
      <div class="card stack"><h3>Expedition stamps</h3>
        ${stamps.length ? `<div class="stamps">${stamps.map((sub, i) => stampHTML(sub, false, i)).join("")}</div>` : `<p class="muted" style="margin:0">Finish an expedition and Barnaby stamps it here. There are ${SUBS.length} to complete.</p>`}</div>
      <div class="card stack">
        <h3>Activity · last 20 weeks</h3>
        <div class="heatmap" id="heatmap">
          <div class="hm-days"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
          <div class="hm-body"><div class="hm-months">${months.map((m) => `<span>${m}</span>`).join("")}</div><div class="hm-grid">${cells.join("")}</div></div>
        </div>
        <div class="hm-legend">Less ${[0, 1, 2, 3, 4].map((l) => `<i class="hm-cell l${l}"></i>`).join("")} More</div>
      </div>
      <div class="card stack">
        <h3>Reviews coming up</h3>
        <div><span class="big-num">${ftot}</span> <span class="muted">in the next 14 days${fc[0].n ? ` · ${fc[0].n} due today` : ""}</span></div>
        <div class="fc" role="img" aria-label="Reviews due per day for the next 14 days">${fc.map((x, i) => `<div class="fc-col" data-tip="${esc(dayName(x.d, i))}: ${x.n} ${x.n === 1 ? "review" : "reviews"}"><div class="fc-bar-wrap"><div class="fc-bar" style="height:${x.n ? Math.max(4, (x.n / fmax) * 100) : 0}%"></div></div><span class="fc-lbl">${i === 0 ? "Today" : new Date(x.d + "T12:00").toLocaleDateString(undefined, { weekday: "narrow" })}</span></div>`).join("")}</div>
      </div>
      <div class="card stack">
        <h3>Accuracy by question type</h3>
        ${types.length ? `<p class="muted" style="margin:0;font-size:13px">Weakest first. Reviews automatically lean toward the types you find hardest.</p>
        <div class="acc-rows">${types.map(([t, x]) => { const p = Math.round((x.ok / x.n) * 100); return `<div class="acc-row" data-tip="${esc(TYPE_NAME[t])}: ${x.ok} of ${x.n} right"><span>${esc(TYPE_NAME[t])}</span><div class="acc-track"><div class="acc-fill" style="width:${p}%"></div></div><span class="num">${p}%<small> · ${x.n}</small></span></div>`; }).join("")}</div>`
        : `<p class="muted" style="margin:0">Answer a few questions and your strengths and weak spots will show up here.</p>`}
      </div>
      ${tricky.length ? `<div class="card stack"><h3>Your trickiest countries</h3><div class="chips">${tricky.map((x) => `<button class="chip" data-act="open" data-code="${x.c}"><img src="${flagSrc(x.c)}" alt="">${esc(BY[x.c].name)}<span class="muted">${Math.round(x.a * 100)}%</span></button>`).join("")}</div></div>` : ""}
      ${Object.keys(S.blitz).length ? `<div class="card stack"><h3>Region blitz bests</h3><div class="blitz-picks">${REGIONS.filter((r) => S.blitz[r]).map((r) => `<button class="btn" data-act="blitz" data-r="${r}">${r}<span class="k">${S.blitz[r].best}/${S.blitz[r].total}</span></button>`).join("")}</div></div>` : ""}
    </div>`;
    bindTips(panel);
    globeMastery(null); globeOverview();
    setHint(learned.length ? "Coloured by how well you know each country" : "");
  }
  // Hover/tap tooltips for chart marks
  const chartTip = document.createElement("div");
  chartTip.className = "chart-tip"; chartTip.hidden = true; document.body.appendChild(chartTip);
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      const show = () => { const b = el.getBoundingClientRect(); chartTip.textContent = el.dataset.tip; chartTip.hidden = false;
        const w = chartTip.offsetWidth; chartTip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + "px"; chartTip.style.top = b.top - chartTip.offsetHeight - 8 + "px"; };
      el.addEventListener("pointerenter", show); el.addEventListener("click", show);
      el.addEventListener("pointerleave", () => (chartTip.hidden = true));
    });
  }
  window.addEventListener("scroll", () => (chartTip.hidden = true), true);

  // ---------------------------------------------------------------- actions
  const ACT = {
    home: () => route("home"),
    lesson: () => startLesson(),
    lessonSub: (el) => startLesson(el.dataset.sub),
    viewSub: (el) => { const v = subView(el.dataset.sub); globe.flyTo(v.ll, v.z); },
    browse: () => { EXP.selected = null; route("explore"); },
    review: startReview,
    practice: startPractice,
    lessonNext: () => { if (LES.i < LES.codes.length - 1) { LES.i++; render(); panel.scrollTop = 0; } else startCheck(LES.codes); },
    lessonBack: () => { if (LES.i > 0) { LES.i--; render(); } },
    choose: (el) => answerChoice(Number(el.dataset.i)),
    submit: answerTyped,
    dontknow: () => finishAnswer(false),
    next: nextQuestion,
    open: (el) => { EXP.selected = el.dataset.code; if (VIEW === "explore") render(); else route("explore"); panel.scrollTop = 0; },
    go: (el) => route(el.dataset.v),
    endSession: () => route(SES && isDrill(SES.mode) ? SES.mode : "home"),
    drill: (el) => startDrill(el.dataset.kind, false),
    drillTricky: (el) => startDrill(el.dataset.kind, true),
    scope: (el) => { DR[el.dataset.kind].scope = el.dataset.s; render(); },
    tile: (el, e) => {
      if (e && e.target.closest(".speak")) return;
      const D = DR[VIEW]; if (!D) return;
      if (D.hide) el.classList.toggle("shown");
      else { EXP.selected = el.dataset.code; route("explore"); }
    },
    speak: (el) => speak(el.dataset.code),
    blitz: (el) => startBlitz(el.dataset.r),
    blitzStop: () => endBlitz(),
    safetySnooze: () => { LOCAL.set("safetySnooze", String(Date.now() + 21 * 864e5)); render(); },
    mystery: () => startMystery(false),
    myPractice: () => startMystery(true),
    myHint: mysteryHint,
    myGuess: () => submitGuess(null),
    myShare: () => {
      const t = shareText(MY);
      if (navigator.share && matchMedia("(pointer: coarse)").matches) navigator.share({ text: t }).catch(() => {});
      else (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Result copied. Paste it anywhere!"), () => toast("Couldn't copy"));
    },
    copyLink: () => { (navigator.clipboard ? navigator.clipboard.writeText(APP_URL) : Promise.reject()).then(() => toast("Link copied"), () => toast(APP_URL)); },
    install: () => { if (installPrompt) { installPrompt.prompt(); installPrompt.userChoice.finally(() => { installPrompt = null; render(); }); } },
    syncOn: (el) => {
      const inp = $("#gh-token"), tok = inp && inp.value.trim();
      if (!tok) { toast("Paste your token first"); return; }
      el.disabled = true; el.textContent = "Connecting…";
      window.AtlasSync.connect(tok).then((user) => { toast(`Connected to GitHub as ${user}`); render(); })
        .catch((err) => { toast(err.message || "Couldn't connect"); el.disabled = false; el.textContent = "Connect"; });
    },
    syncNow: () => { window.AtlasSync.syncNow().then(() => { toast(window.AtlasSync.status().state === "error" ? "Sync failed" : "Synced"); render(); }); },
    syncOff: () => { if (confirm("Turn off cloud sync on this device? Your progress stays here and in your gist.")) { window.AtlasSync.disconnect(); render(); } },
    snapRestore: (el) => {
      const d = el.dataset.d;
      if (!confirm(`Roll your progress back to the snapshot from ${d}? Anything since then will be replaced.`)) return;
      window.AtlasSync.getSnapshot(d).then((s) => { if (!s) throw new Error(); S = repair(s); S.epoch = Date.now(); save(); toast("Progress restored"); route("home"); })
        .catch(() => toast("Couldn't read that snapshot"));
    },
    exploreBack: () => { EXP.selected = null; render(); },
    filter: (el) => { EXP.filter = el.dataset.f; render(); },
    learnNow: (el) => {
      const code = el.dataset.code; learn(code);
      S.curriculum = S.curriculum.filter((c) => c !== code).concat(code);
      save(); toast(`${BY[code].name} added. First review tomorrow.`); render();
    },
    export: () => {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mapdah-backup-${today()}.json`; a.click(); LOCAL.set("lastBackup", today()); toast("Backup downloaded");
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    import: () => $("#importFile").click(),
    reset: () => { if (confirm("Erase all progress and start over? This can't be undone.")) { window.AtlasSync.snapshot(S, true); S = fresh(); S.epoch = Date.now(); save(); toast("Progress reset"); route("home"); } },
  };
  panel.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el && !el.disabled && ACT[el.dataset.act]) ACT[el.dataset.act](el, e);
  });
  document.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => route(b.dataset.nav)));
  document.querySelector(".brand").addEventListener("click", () => route("home"));

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (VIEW === "quiz" && SES) {
      if (!SES.answered) {
        if (SES.q.choices && /^[1-4]$/.test(e.key) && e.target.tagName !== "INPUT") { e.preventDefault(); answerChoice(Number(e.key) - 1); }
        else if (SES.q.typed && e.key === "Enter") { e.preventDefault(); answerTyped(); }
      } else if (e.key === "Enter" && !e.target.closest("button")) { e.preventDefault(); nextQuestion(); }
    } else if (VIEW === "lesson" && e.target.tagName !== "INPUT") {
      if (e.key === "ArrowRight" || (e.key === "Enter" && !e.target.closest("button"))) ACT.lessonNext();
      if (e.key === "ArrowLeft") ACT.lessonBack();
    }
  });

  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2400);
  }

  // ---------------------------------------------------------------- boot
  window.AtlasSync.init({
    getState: () => S,
    setState: (s) => { S = repair(s); persist(); Guide.enabled(S.settings.guide !== false); if (MY && MY.mode === "daily" && S.mystery[MY.date]) MY = mysteryToday(); if (["home", "intro", "expeditions", "explore", "settings", "stats", "flags", "capitals", "blitzpick", "mystery"].includes(VIEW)) render(); },
    onStatus: updateSyncStatus,
  });
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController) { hadController = true; return; }   // first install, not an update
      const t = $("#toast");
      t.innerHTML = `A new version of Mapdah is ready <button class="linkish" id="reload-btn">Reload</button>`;
      t.hidden = false; clearTimeout(toastTimer);
      $("#reload-btn").onclick = () => location.reload();
    });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
  }

  // test hook
  Guide.enabled(S.settings.guide !== false);
  window.__atlas = { startMystery, mysteryCode, mysteryNo, mysteryRound, roundOrder, MY_ORDER, hintHTML, MY: () => MY, S: () => S, BY, NEI, AREA, CAP, globe, makeQuestion, checkTyped, route, startSession, startDrill, startBlitz, shapeSVG, chooseType, merge: window.AtlasSync.merge };
  route(!learnedCodes().length && !LOCAL.get("seenIntro") ? "intro" : "home");
  offerHandoff();
})();
