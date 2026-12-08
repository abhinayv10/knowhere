// Professor Barnaby: the old geographer who stands at the corner of the chart.
// He teaches in lessons (pointing at the country), hosts the Mystery Country, and keeps quiet in quizzes.
// window.Guide = { mount(wrap, map), show({text, mood, hold, aim}), say(text, mood), hide(), enabled(bool), onPoke }
(function () {
  const SVG = `
<svg class="barnaby" viewBox="0 0 320 360" overflow="visible" role="img" aria-label="Professor Barnaby, an old geographer with a pith helmet, round spectacles and a big white beard">
  <defs>
    <radialGradient id="bn-skin" cx=".42" cy=".35" r=".75"><stop offset="0" stop-color="#f6cfae"/><stop offset="1" stop-color="#d99a74"/></radialGradient>
    <linearGradient id="bn-khaki" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a08853"/><stop offset=".5" stop-color="#bea66e"/><stop offset="1" stop-color="#977f4c"/></linearGradient>
    <linearGradient id="bn-helmet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7efda"/><stop offset="1" stop-color="#d6c497"/></linearGradient>
    <linearGradient id="bn-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5d27a"/><stop offset=".55" stop-color="#d4a537"/><stop offset="1" stop-color="#8f6a1c"/></linearGradient>
  </defs>
  <g id="bn-body">
    <path d="M92 362 C96 298 138 262 200 259 C262 262 304 298 308 362 Z" fill="url(#bn-khaki)" stroke="#6f5d36" stroke-width="2.5"/>
    <path d="M170 262 L198 322 L190 362 L150 362 C150 320 156 286 170 262 Z" fill="#8f7a4a" opacity=".55"/>
    <path d="M230 262 L202 322 L210 362 L250 362 C250 320 244 286 230 262 Z" fill="#8f7a4a" opacity=".55"/>
    <g fill="#a58e58" stroke="#6f5d36" stroke-width="1.6"><rect x="128" y="306" width="34" height="30" rx="3"/><rect x="238" y="306" width="34" height="30" rx="3"/></g>
    <g fill="#8f7a4a" stroke="#6f5d36" stroke-width="1.6"><path d="M126 304 h38 l-3 11 h-32z"/><path d="M236 304 h38 l-3 11 h-32z"/></g>
    <circle cx="145" cy="311" r="2.6" fill="url(#bn-brass)"/><circle cx="255" cy="311" r="2.6" fill="url(#bn-brass)"/>
    <circle cx="200" cy="334" r="3.4" fill="url(#bn-brass)"/><circle cx="200" cy="352" r="3.4" fill="url(#bn-brass)"/>
    <path d="M168 252 L200 300 L232 252 Q200 268 168 252 Z" fill="#b8452f"/>
    <path d="M196 290 L206 290 L214 316 L200 308 L188 318 Z" fill="#8c2f25"/>

    <g id="bn-head">
      <g fill="#efece6"><circle cx="152" cy="160" r="12"/><circle cx="147" cy="176" r="13"/><circle cx="150" cy="192" r="11"/><circle cx="248" cy="160" r="12"/><circle cx="253" cy="176" r="13"/><circle cx="250" cy="192" r="11"/></g>
      <ellipse cx="154" cy="172" rx="9" ry="13" fill="#e3a984"/><ellipse cx="246" cy="172" rx="9" ry="13" fill="#e3a984"/>
      <ellipse cx="200" cy="166" rx="47" ry="55" fill="url(#bn-skin)"/>
      <g fill="#dcd6cb"><circle cx="170" cy="210" r="22"/><circle cx="230" cy="210" r="22"/><circle cx="186" cy="230" r="24"/><circle cx="214" cy="230" r="24"/><circle cx="200" cy="250" r="22"/></g>
      <g fill="#f4f1ea"><circle cx="168" cy="206" r="21"/><circle cx="232" cy="206" r="21"/><circle cx="184" cy="226" r="23"/><circle cx="216" cy="226" r="23"/><circle cx="200" cy="234" r="24"/><circle cx="200" cy="246" r="19"/><circle cx="178" cy="192" r="13"/><circle cx="222" cy="192" r="13"/></g>
      <path d="M182 236 q6 8 4 16 M200 240 q2 9 -1 16 M218 236 q-6 8 -4 16" stroke="#dcd6cb" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="172" cy="184" r="9" fill="#e88f78" opacity=".35"/><circle cx="228" cy="184" r="9" fill="#e88f78" opacity=".35"/>
      <path d="M200 168 C192 182 190 192 200 194 C210 192 208 182 200 168 Z" fill="#d68b68"/>
      <g id="bn-mouth">
        <path class="bn-m" id="bn-mN" d="M191 211 Q200 216 209 211" stroke="#7a3b2a" stroke-width="3" stroke-linecap="round" fill="none"/>
        <ellipse class="bn-m" id="bn-mT" cx="200" cy="211" rx="7" ry="5" fill="#6a2f22"/>
        <path class="bn-m" id="bn-mS" d="M186 207 Q200 225 214 207 Z" fill="#6a2f22"/>
        <ellipse class="bn-m" id="bn-mO" cx="200" cy="213" rx="5" ry="6.5" fill="#6a2f22"/>
        <path class="bn-m" id="bn-mF" d="M190 215 Q200 208 210 215" stroke="#7a3b2a" stroke-width="3" stroke-linecap="round" fill="none"/>
      </g>
      <path d="M200 197 C190 189 172 189 161 199 C156 204 151 201 149 195 C151 208 166 213 181 207 C191 203 196 201 200 201 C204 201 209 203 219 207 C234 213 249 208 251 195 C249 201 244 204 239 199 C228 189 210 189 200 197 Z" fill="#f7f4ee" stroke="#dcd6cb" stroke-width="1.5"/>
      <g id="bn-eyes" fill="#2a2118"><circle cx="183" cy="163" r="4"/><circle cx="217" cy="163" r="4"/><circle cx="184.5" cy="161.5" r="1.2" fill="#fff"/><circle cx="218.5" cy="161.5" r="1.2" fill="#fff"/></g>
      <ellipse class="bn-lid" cx="183" cy="163" rx="10" ry="8" fill="#eab894"/>
      <ellipse class="bn-lid" cx="217" cy="163" rx="10" ry="8" fill="#eab894"/>
      <g fill="rgba(255,255,255,.14)" stroke="#a07a2a" stroke-width="2.5"><circle cx="183" cy="163" r="13"/><circle cx="217" cy="163" r="13"/></g>
      <path d="M196 161 Q200 157 204 161 M170 160 L156 156 M230 160 L244 156" stroke="#a07a2a" stroke-width="2.5" fill="none"/>
      <path id="bn-brL" d="M167 147 Q181 136 196 144" stroke="#f4f1ea" stroke-width="8" stroke-linecap="round" fill="none"/>
      <path id="bn-brR" d="M204 144 Q219 136 233 147" stroke="#f4f1ea" stroke-width="8" stroke-linecap="round" fill="none"/>
      <ellipse cx="200" cy="141" rx="48" ry="6" fill="#000" opacity=".08"/>
      <path d="M134 134 C134 82 165 56 200 56 C235 56 266 82 266 134 Z" fill="url(#bn-helmet)" stroke="#b5a274" stroke-width="1.6"/>
      <path d="M200 58 C188 80 184 108 184 130 M200 58 C212 80 216 108 216 130 M168 66 C158 86 154 110 154 132 M232 66 C242 86 246 110 246 132" stroke="#d2c08f" stroke-width="1.6" fill="none"/>
      <path d="M136 120 C160 113 240 113 264 120 L265 132 C240 126 160 126 135 132 Z" fill="#7b5a36"/>
      <ellipse cx="200" cy="58" rx="9" ry="4.5" fill="#d6c497" stroke="#b5a274" stroke-width="1.2"/>
      <ellipse cx="200" cy="136" rx="86" ry="15" fill="#e8dbb5" stroke="#b5a274" stroke-width="1.6"/>
      <path d="M118 138 Q200 156 282 138" stroke="#c9b688" stroke-width="2" fill="none"/>
    </g>
  </g>

  <!-- the hand that holds a book (lessons) or the sealed mystery envelope -->
  <path d="M278 286 Q300 318 290 336 Q262 340 238 330" stroke="#6f5d36" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M278 286 Q300 318 290 336 Q262 340 238 330" stroke="#b39b64" stroke-width="30" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M250 320 L246 342" stroke="#8f7a4a" stroke-width="7" stroke-linecap="round"/>
  <g id="bn-book" transform="rotate(-12 222 318)">
    <rect x="194" y="294" width="56" height="42" rx="3" fill="#7a3b2a" stroke="#4a2018" stroke-width="1.6"/>
    <rect x="198" y="298" width="48" height="34" rx="1" fill="none" stroke="#d4a537" stroke-width="1.4"/>
    <path d="M212 306 h20 M215 312 h14" stroke="#d4a537" stroke-width="1.4"/>
    <rect x="247" y="296" width="5" height="38" fill="#f3e6cf"/>
  </g>
  <g id="bn-env" transform="rotate(-8 222 318)">
    <rect x="190" y="296" width="64" height="42" rx="2" fill="#f3e6cf" stroke="#b9a274" stroke-width="1.6"/>
    <path d="M190 296 L222 321 L254 296" fill="none" stroke="#b9a274" stroke-width="1.6"/>
    <circle cx="222" cy="321" r="7.5" fill="#b8452f"/><circle cx="222" cy="321" r="3.5" fill="#8c2f25"/>
  </g>
  <ellipse cx="236" cy="322" rx="12" ry="9" fill="#e7ad88"/>
  <path d="M228 318 q8 -3 16 0" stroke="#c98a66" stroke-width="1.5" fill="none"/>

  <!-- the pointing arm, with a telescoping brass-tipped pointer -->
  <g id="bn-arm">
    <path d="M124 284 Q94 278 60 272" stroke="#6f5d36" stroke-width="34" stroke-linecap="round" fill="none"/>
    <path d="M124 284 Q94 278 60 272" stroke="#b39b64" stroke-width="30" stroke-linecap="round" fill="none"/>
    <path d="M70 258 L66 288" stroke="#8f7a4a" stroke-width="7" stroke-linecap="round"/>
    <line id="bn-stick" x1="54" y1="268" x2="-150" y2="255" stroke="#6b4423" stroke-width="5.5" stroke-linecap="round"/>
    <line id="bn-shine" x1="54" y1="266" x2="-150" y2="253" stroke="#a7774a" stroke-width="1.4" stroke-linecap="round"/>
    <circle id="bn-tip" cx="-150" cy="255" r="4.5" fill="url(#bn-brass)" stroke="#8f6a1c" stroke-width="1"/>
    <ellipse cx="52" cy="269" rx="13" ry="11" fill="#e7ad88"/>
    <path d="M44 264 q8 -3 16 0 M43 270 q9 -3 18 0" stroke="#c98a66" stroke-width="1.5" fill="none"/>
  </g>
</svg>`;

  const SHOULDER = [124, 284], HAND = [54, 268];
  const BASE = Math.atan2(255 - 268, -150 - 54);           // the pointer's direction when the arm is at rest
  const DIR = [Math.cos(BASE), Math.sin(BASE)];
  const REST = 80;                                           // degrees: pointer held upright, like a staff
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let wrap, root, svg, bubble, textEl, map, aimLL = null, on = true, last = "", typer = null, flapper = null, blinker = null;

  function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }

  function mount(host, worldMap) {
    wrap = host; map = worldMap;
    root = el(`<div class="barnaby-wrap" hidden>
      <div class="b-bubble" hidden><div class="b-name">Prof. Barnaby</div><p class="b-text"></p></div>
      <button class="b-figure" type="button" aria-label="Professor Barnaby"></button></div>`);
    root.querySelector(".b-figure").innerHTML = SVG;
    wrap.appendChild(root);
    svg = root.querySelector("svg"); bubble = root.querySelector(".b-bubble"); textEl = root.querySelector(".b-text");
    root.querySelector(".b-figure").addEventListener("click", () => { if (Guide.onPoke) Guide.onPoke(); });
    const prev = map.onFrame;
    map.onFrame = () => { if (prev) prev(); aim(); };
    new ResizeObserver(() => aim()).observe(wrap);
    blink();
  }

  function blink() {
    clearTimeout(blinker);
    blinker = setTimeout(() => {
      if (svg && !root.hidden) { svg.classList.add("blink"); setTimeout(() => svg.classList.remove("blink"), 130); }
      blink();
    }, 2400 + Math.random() * 3200);
  }

  // Swing the arm so the pointer aims at the target, and stretch it most of the way there.
  function aim() {
    if (!svg || root.hidden) return;
    const arm = svg.querySelector("#bn-arm");
    let deg = REST, len = 118;
    if (aimLL && map && getComputedStyle(root).getPropertyValue("--can-point").trim() !== "0") {
      const q = map.project(aimLL), cb = map.canvas.getBoundingClientRect(), m = svg.getScreenCTM();
      if (q && m) {
        const sx = m.a * SHOULDER[0] + m.c * SHOULDER[1] + m.e, sy = m.b * SHOULDER[0] + m.d * SHOULDER[1] + m.f;
        const tx = cb.left + q[0], ty = cb.top + q[1];
        let a = (Math.atan2(ty - sy, tx - sx) - BASE) * 180 / Math.PI;
        a = ((a + 540) % 360) - 180;
        deg = Math.max(-40, Math.min(85, a));
        const hx = m.a * HAND[0] + m.c * HAND[1] + m.e, hy = m.b * HAND[0] + m.d * HAND[1] + m.f;
        len = Math.max(90, Math.min(520, (Math.hypot(tx - hx, ty - hy) - 26) / m.a));
      }
    }
    arm.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    const x2 = HAND[0] + DIR[0] * len, y2 = HAND[1] + DIR[1] * len;
    for (const id of ["#bn-stick", "#bn-shine"]) { const l = svg.querySelector(id); l.setAttribute("x2", x2.toFixed(1)); l.setAttribute("y2", (y2 - (id === "#bn-shine" ? 2 : 0)).toFixed(1)); }
    const tip = svg.querySelector("#bn-tip"); tip.setAttribute("cx", x2.toFixed(1)); tip.setAttribute("cy", y2.toFixed(1));
  }

  function mood(m) {
    svg.classList.remove("happy", "think", "concern", "surprise", "excited");
    if (m && m !== "idle") svg.classList.add(m === "sad" ? "concern" : m);
  }

  function stopTalking() { clearInterval(typer); clearInterval(flapper); typer = flapper = null; if (svg) svg.classList.remove("talk", "talking"); }

  function say(text, m) {
    if (!root || root.hidden) return;
    mood(m || "idle");
    if (!text) { bubble.hidden = true; last = ""; stopTalking(); return; }
    bubble.hidden = false;
    if (text === last) return;
    last = text;
    stopTalking();
    if (reduced) { textEl.textContent = text; return; }
    let i = 0; textEl.textContent = "";
    svg.classList.add("talking");
    flapper = setInterval(() => svg.classList.toggle("talk"), 120);
    typer = setInterval(() => {
      i = Math.min(text.length, i + 2);
      textEl.textContent = text.slice(0, i);
      if (i >= text.length) stopTalking();
    }, 26);
  }

  function show(o = {}) {
    if (!root) return;
    if (!on) return hide();
    const wasHidden = root.hidden;
    root.hidden = false;
    root.classList.toggle("hold-env", o.hold === "envelope");
    aimLL = o.aim || null;
    if (wasHidden) { last = ""; root.classList.remove("enter"); void root.offsetWidth; root.classList.add("enter"); }
    say(o.text || "", o.mood);
    aim();
  }

  function hide() { if (!root) return; root.hidden = true; aimLL = null; last = ""; stopTalking(); }

  const Guide = { mount, show, say, hide, aim, onPoke: null,
    enabled(v) { on = v !== false; if (!on) hide(); },
    get visible() { return !!root && !root.hidden; } };
  window.Guide = Guide;
})();
