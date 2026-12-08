// Professor Barnaby: Globenaut's pixel-art geographer. He guides lessons and hosts Mystery Country.
// Draws his sprite from code (no image files), animates it, and types what he says into a speech bubble.
window.Guide = (() => {
  "use strict";
  const W = 28, H = 30;
  const C = {
    K: "#24160d", H: "#dcc48c", h: "#ad945c", l: "#f3e6bb", b: "#7a4a2a",
    S: "#f1c39d", s: "#d49a74", W: "#f6f2e8", w: "#d3c9b6", N: "#e39b7e", M: "#6e2a1f",
    R: "#c8463a", r: "#8f2f28", J: "#8b7a48", j: "#665730", P: "#6b3f22",
    B: "#e3a947", g: "#9c6b22", L: "#bfe4dc", G: "#ffffff", p: "#ec8f7d", D: "#8fd0ff",
  };

  // ---- sprite ---------------------------------------------------------------
  function draw(pose) {
    const g = Array.from({ length: H }, () => Array(W).fill(null));
    const r = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j >= 0 && j < H && i >= 0 && i < W) g[j][i] = c; };
    const p = (x, y, c) => r(x, y, 1, 1, c);

    // jacket, satchel strap, scarf
    r(7, 22, 14, 1, "J"); r(5, 23, 18, 6, "J");
    r(5, 25, 2, 4, "j"); r(21, 25, 2, 4, "j"); r(11, 23, 1, 3, "j"); r(16, 23, 1, 3, "j"); r(18, 26, 3, 1, "j");
    [[8, 23], [9, 24], [10, 25], [11, 26], [12, 27], [13, 28]].forEach(([x, y]) => p(x, y, "P"));
    r(10, 21, 8, 2, "R"); r(10, 22, 8, 1, "r"); r(13, 23, 3, 2, "R"); r(14, 25, 2, 2, "r");
    // face, ears, hair tufts
    r(9, 9, 10, 8, "S"); r(9, 9, 10, 1, "s");
    r(8, 12, 1, 3, "S"); r(19, 12, 1, 3, "S"); p(8, 13, "s"); p(19, 13, "s");
    r(6, 10, 2, 4, "W"); p(7, 14, "W"); r(20, 10, 2, 4, "W"); p(20, 14, "W"); p(6, 13, "w"); p(21, 13, "w");
    // pith helmet
    r(13, 1, 2, 1, "h"); r(10, 2, 8, 1, "H"); r(9, 3, 10, 1, "H"); r(8, 4, 12, 3, "H");
    r(10, 3, 3, 1, "l"); r(9, 4, 2, 1, "l"); r(17, 4, 2, 3, "h"); r(8, 7, 12, 1, "b"); r(5, 8, 18, 1, "H"); r(18, 8, 5, 1, "h");
    // brows and glasses
    if (pose.brows === "worried") { r(10, 10, 3, 1, "W"); p(9, 11, "W"); r(15, 10, 3, 1, "W"); p(18, 11, "W"); }
    else if (pose.brows === "up") { r(9, 9, 4, 1, "W"); r(15, 9, 4, 1, "W"); }
    else { r(9, 10, 4, 1, "W"); r(15, 10, 4, 1, "W"); }
    r(10, 11, 2, 1, "g"); r(16, 11, 2, 1, "g"); r(10, 13, 2, 1, "g"); r(16, 13, 2, 1, "g");
    [9, 12, 15, 18].forEach((x) => p(x, 12, "g")); r(13, 12, 2, 1, "g");
    if (pose.eyes === "closed") { r(10, 12, 2, 1, "s"); r(16, 12, 2, 1, "s"); }
    else { p(10, 12, "L"); p(11, 12, "K"); p(16, 12, "K"); p(17, 12, "L"); }
    // nose, cheeks, beard, mustache, mouth
    r(13, 13, 2, 2, "N");
    p(9, 15, pose.blush ? "p" : "s"); p(18, 15, pose.blush ? "p" : "s"); if (pose.blush) { p(9, 14, "p"); p(18, 14, "p"); }
    r(9, 16, 10, 4, "W"); r(10, 20, 8, 1, "W"); r(11, 21, 6, 1, "W"); r(10, 19, 1, 1, "w"); r(17, 19, 1, 1, "w"); r(11, 21, 6, 1, "w");
    r(10, 15, 8, 1, "W"); p(9, 16, "W"); p(18, 16, "W"); p(12, 15, "w"); p(15, 15, "w");
    if (pose.mouth === "open") r(13, 17, 2, 2, "M");
    else if (pose.mouth === "smile") { p(12, 17, "M"); r(13, 18, 2, 1, "M"); p(15, 17, "M"); }
    else if (pose.mouth === "grin") { r(12, 17, 4, 1, "M"); r(13, 18, 2, 1, "M"); }
    else if (pose.mouth === "frown") { r(13, 17, 2, 1, "M"); p(12, 18, "M"); p(15, 18, "M"); }
    else r(13, 17, 2, 1, "M");
    // arm and magnifying glass
    if (pose.arm === "inspect") {
      r(15, 8, 4, 1, "B"); r(14, 9, 1, 6, "B"); r(19, 9, 1, 6, "B"); r(15, 15, 4, 1, "B"); r(15, 9, 4, 6, "L");
      r(16, 11, 2, 2, "K"); p(16, 11, "G"); p(15, 9, "G");
      p(20, 16, "P"); p(21, 17, "P"); p(22, 18, "P"); r(22, 19, 2, 2, "S"); r(21, 21, 3, 3, "J");
    } else {
      const up = pose.arm === "up" ? 3 : 0;
      r(22, 21 - up, 3, 4 + up, "J");
      r(23, 19 - up, 2, 2, "S"); r(24, 13 - up, 1, 6, "P");
      r(23, 8 - up, 3, 1, "B"); r(23, 12 - up, 3, 1, "B"); r(22, 9 - up, 1, 3, "B"); r(26, 9 - up, 1, 3, "B");
      r(23, 9 - up, 3, 3, "L"); p(23, 9 - up, "G");
    }
    if (pose.sweat) { p(5, 6, "D"); r(4, 7, 2, 1, "D"); }
    if (pose.sparkle) { p(2, 3, "B"); p(1, 4, "B"); p(3, 4, "B"); p(2, 5, "B"); p(26, 2, "l"); }

    // one-pixel dark outline around everything
    const out = g.map((row) => row.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (g[y][x]) continue;
      if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) out[y][x] = "K";
    }
    // rows of same-coloured pixels become single rects
    let svg = "";
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
      const c = out[y][x]; if (!c) { x++; continue; }
      let e = x; while (e + 1 < W && out[y][e + 1] === c) e++;
      svg += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1" fill="${C[c]}"/>`;
      x = e + 1;
    }
    return svg;
  }

  const POSES = {
    idle: { eyes: "open", mouth: "closed", arm: "idle" },
    happy: { eyes: "closed", mouth: "grin", arm: "up", blush: true, brows: "up", sparkle: true },
    excited: { eyes: "open", mouth: "smile", arm: "up", blush: true, brows: "up" },
    sad: { eyes: "open", mouth: "frown", arm: "idle", brows: "worried", sweat: true },
    think: { eyes: "open", mouth: "closed", arm: "inspect" },
  };
  const cache = {};
  function frame(mood, over) {
    const pose = Object.assign({}, POSES[mood] || POSES.idle, over || {});
    const key = JSON.stringify(pose);
    return cache[key] || (cache[key] = draw(pose));
  }

  // ---- speech + animation ------------------------------------------------------
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = "", timers = [], blinkT = 0, el = null, mood = "idle";
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  function paint(over) { if (el) el.querySelector("svg").innerHTML = frame(mood, over); }
  function blinkLoop() {
    clearTimeout(blinkT);
    blinkT = setTimeout(() => {
      if (el && document.body.contains(el) && POSES[mood].eyes !== "closed") { paint({ eyes: "closed" }); setTimeout(() => paint(), 140); }
      blinkLoop();
    }, 2400 + Math.random() * 3200);
  }
  function type(textEl, text) {
    clear();
    if (calm()) { textEl.textContent = text; return; }
    let i = 0;
    const step = () => {
      i = Math.min(text.length, i + 2);
      textEl.textContent = text.slice(0, i);
      // mouth flaps while he talks, unless his mood has its own mouth
      if (mood === "idle" || mood === "think") paint({ mouth: i < text.length && (i / 2) % 2 < 1 ? "open" : POSES[mood].mouth });
      if (i < text.length) timers.push(setTimeout(step, 28));
    };
    step();
  }

  // Put Barnaby into host (replacing its contents) saying text. Retypes only when the text changes.
  function render(host, text, newMood = "idle", opts = {}) {
    if (!host) return;
    mood = POSES[newMood] ? newMood : "idle";
    host.innerHTML = `<div class="guide ${opts.small ? "sm" : ""} mood-${mood}">
      <div class="g-sprite" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges"></svg></div>
      <div class="g-bubble" role="status"><div class="g-name">Prof. Barnaby</div><p class="g-text"></p></div></div>`;
    el = host.querySelector(".guide");
    paint();
    const t = el.querySelector(".g-text");
    if (text === last) { clear(); t.textContent = text; } else type(t, text);
    last = text;
    blinkLoop();
  }
  // Change what he says (and his mood) without rebuilding the page around him.
  function say(text, newMood = "idle") {
    if (!el || !document.body.contains(el)) return;
    mood = POSES[newMood] ? newMood : "idle";
    el.className = el.className.replace(/mood-\w+/, "mood-" + mood);
    void el.offsetWidth;
    paint();
    type(el.querySelector(".g-text"), text);
    last = text;
  }
  return { render, say, frame };
})();
