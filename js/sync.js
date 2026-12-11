// Automatic backup: daily snapshots in IndexedDB, plus optional sync to a secret GitHub Gist.
(function () {
  "use strict";
  const FILE = "atlas-daily.json";
  // Only the description: sync finds its gist by FILE, so renaming the app never loses a backup.
  const DESC = "Knowhere progress backup (auto-synced by the app)";
  const CFG_KEY = "atlasDaily.sync";
  const API = "https://api.github.com";

  // ------------------------------------------------------------ merge
  // Combines two progress states without losing anything either side learned.
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function stable(o) {
    return JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
      ? Object.keys(v).sort().reduce((r, key) => ((r[key] = v[key]), r), {}) : v));
  }
  function pickCard(a, b) {
    if ((a.t || 0) !== (b.t || 0)) return (a.t || 0) > (b.t || 0) ? a : b;
    if ((a.n || 0) !== (b.n || 0)) return (a.n || 0) > (b.n || 0) ? a : b;
    return a;
  }
  function merge(local, remote) {
    if (!remote) return clone(local);
    if (!local) return clone(remote);
    // A reset bumps the epoch: the newer generation wins outright.
    if ((local.epoch || 0) !== (remote.epoch || 0)) return clone((local.epoch || 0) > (remote.epoch || 0) ? local : remote);
    const out = clone(local), r = remote;
    // settings + lesson order travel together, newest wins
    if ((r.settingsT || 0) > (local.settingsT || 0)) {
      out.settings = clone(r.settings || {}); out.settingsT = r.settingsT;
      if (r.curriculum) out.curriculum = clone(r.curriculum);
    }
    out.learned = out.learned || {};
    for (const [k, card] of Object.entries(r.learned || {})) out.learned[k] = out.learned[k] ? clone(pickCard(out.learned[k], card)) : clone(card);
    out.days = out.days || {};
    for (const [d, rec] of Object.entries(r.days || {})) {
      const o = out.days[d];
      if (!o) { out.days[d] = clone(rec); continue; }
      const seen = new Set(o.learned || []);
      o.learned = [...(o.learned || []), ...(rec.learned || []).filter((x) => !seen.has(x))];
      if ((rec.answered || 0) > (o.answered || 0)) { o.answered = rec.answered; o.correct = rec.correct || 0; }
      if ((rec.mystery || 0) > (o.mystery || 0)) o.mystery = rec.mystery;
    }
    out.drill = out.drill || {};
    for (const [k, types] of Object.entries(r.drill || {})) {
      const o = (out.drill[k] = out.drill[k] || {});
      for (const [t, f] of Object.entries(types)) if (!o[t] || (f.n || 0) > (o[t].n || 0)) o[t] = clone(f);
    }
    out.blitz = out.blitz || {};
    for (const [k, b] of Object.entries(r.blitz || {})) if (!out.blitz[k] || (b.best || 0) > (out.blitz[k].best || 0)) out.blitz[k] = clone(b);
    // daily mystery: a finished game beats an unfinished one, otherwise the one further along wins
    out.mystery = out.mystery || {};
    const prog = (g) => (g.done ? 100 : 0) + (g.hints || 0) + (g.guesses || []).length;
    for (const [d, g] of Object.entries(r.mystery || {})) if (!out.mystery[d] || prog(g) > prog(out.mystery[d])) out.mystery[d] = clone(g);
    return out;
  }

  // ------------------------------------------------------------ daily snapshots (IndexedDB)
  const KEEP = 14;
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("no indexedDB"));
      const rq = indexedDB.open("atlasDaily", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("snapshots", { keyPath: "date" });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction("snapshots", mode), st = t.objectStore("snapshots");
      const out = fn(st);
      t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    }));
  }
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  let lastSnap = 0;
  function snapshot(state, force) {
    if (!force && Date.now() - lastSnap < 60 * 1000) return Promise.resolve();
    if (!state || !Object.keys(state.learned || {}).length) return Promise.resolve();
    lastSnap = Date.now();
    const rec = { date: today(), at: Date.now(), learned: Object.keys(state.learned).length, data: JSON.stringify(state) };
    return tx("readwrite", (st) => st.put(rec))
      .then(() => tx("readonly", (st) => st.getAllKeys()))
      .then((keys) => { keys.sort(); const old = keys.slice(0, Math.max(0, keys.length - KEEP)); if (old.length) return tx("readwrite", (st) => old.forEach((k) => st.delete(k))); })
      .catch(() => {});
  }
  function listSnapshots() {
    return tx("readonly", (st) => st.getAll()).then((rows) => rows.map((r) => ({ date: r.date, at: r.at, learned: r.learned })).sort((a, b) => b.date.localeCompare(a.date))).catch(() => []);
  }
  function getSnapshot(date) { return tx("readonly", (st) => st.get(date)).then((r) => (r ? JSON.parse(r.data) : null)); }

  // ------------------------------------------------------------ GitHub Gist sync
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { cfg = {}; }
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
  const status = { state: cfg.token ? "idle" : "off", error: "", last: cfg.last || 0 };
  let hooks = { getState: () => null, setState: () => {}, onStatus: () => {} };
  function setStatus(s, err) { status.state = s; status.error = err || ""; hooks.onStatus(status); }

  async function gh(path, opts = {}, token = cfg.token) {
    const res = await fetch(API + path, Object.assign({ cache: "no-store" }, opts, {
      headers: Object.assign({ Accept: "application/vnd.github+json", Authorization: "Bearer " + token }, opts.body ? { "Content-Type": "application/json" } : {}),
    }));
    if (res.status === 401) { const e = new Error("GitHub didn't accept the token. It may have expired or been revoked."); e.auth = true; throw e; }
    if (!res.ok) throw new Error(`GitHub error ${res.status}`);
    return res.status === 204 ? null : res.json();
  }
  async function pull() {
    const g = await gh(`/gists/${cfg.gistId}`);
    const f = g.files && g.files[FILE];
    if (!f) return null;
    let text = f.content;
    if (f.truncated) text = await (await fetch(f.raw_url, { cache: "no-store" })).text();
    try { return JSON.parse(text); } catch (e) { return null; }
  }
  function pushBody(state) { return JSON.stringify({ description: DESC, files: { [FILE]: { content: JSON.stringify(state) } } }); }
  async function push(state) { await gh(`/gists/${cfg.gistId}`, { method: "PATCH", body: pushBody(state) }); }

  async function connect(token) {
    token = token.trim();
    const user = await gh("/user", {}, token);
    let gistId = null;
    for (let page = 1; page <= 5 && !gistId; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`, {}, token);
      const hit = list.find((g) => g.files && g.files[FILE]);
      if (hit) gistId = hit.id;
      if (list.length < 100) break;
    }
    if (!gistId) {
      const g = await gh("/gists", { method: "POST", body: JSON.stringify({ description: DESC, public: false, files: { [FILE]: { content: JSON.stringify(hooks.getState()) } } }) }, token);
      gistId = g.id;
    }
    cfg = { token, gistId, user: user.login, last: 0 }; saveCfg();
    await syncNow();
    return cfg.user;
  }
  function disconnect() { cfg = {}; saveCfg(); clearTimeout(timer); setStatus("off"); }

  let chain = Promise.resolve(), timer = null, dirty = false;
  function syncNow() {
    if (!cfg.token) return Promise.resolve();
    clearTimeout(timer); timer = null;
    chain = chain.then(async () => {
      if (!cfg.token) return;
      setStatus("syncing");
      try {
        dirty = false;
        const remote = await pull();
        const local = hooks.getState();
        const merged = merge(local, remote);
        if (stable(merged) !== stable(local)) hooks.setState(merged);
        if (!remote || stable(merged) !== stable(remote)) await push(merged);
        cfg.last = status.last = Date.now(); saveCfg();
        setStatus("idle");
      } catch (e) {
        if (e.auth) { cfg.token = ""; saveCfg(); setStatus("error", e.message); }
        else setStatus("error", navigator.onLine === false ? "Offline. Will sync when you're back online." : e.message || "Sync failed");
        dirty = true;
      }
    });
    return chain;
  }
  function changed(state) {
    snapshot(state);
    if (!cfg.token) return;
    dirty = true;
    clearTimeout(timer); timer = setTimeout(syncNow, 4000);
  }
  // Leaving the page: push straight away so nothing is lost.
  function flush() {
    if (!cfg.token || !dirty) return;
    clearTimeout(timer); timer = null; dirty = false;
    try {
      fetch(`${API}/gists/${cfg.gistId}`, { method: "PATCH", keepalive: true, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + cfg.token, "Content-Type": "application/json" }, body: pushBody(hooks.getState()) }).catch(() => { dirty = true; });
    } catch (e) { dirty = true; }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
    else if (cfg.token && Date.now() - (cfg.last || 0) > 30 * 1000) syncNow();
  });
  window.addEventListener("pagehide", flush);
  window.addEventListener("online", () => { if (cfg.token && dirty) syncNow(); });

  function init(h) {
    hooks = Object.assign(hooks, h);
    const s = hooks.getState();
    snapshot(s, true);
    if (cfg.token) syncNow();
  }

  window.AtlasSync = {
    init, merge, stable, changed, connect, disconnect, syncNow,
    status: () => status, user: () => cfg.user || "", enabled: () => !!cfg.token,
    snapshot, listSnapshots, getSnapshot,
  };
})();
