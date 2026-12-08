// The world as an old engraved wall map laid on Tapdah's walnut: a rectangular Miller map drawn on canvas with d3-geo.
// It keeps the interface the app used for the old globe (flyTo, setZoom, styleFor, markers, labels,
// onClick, onHover, projection.invert), and adds a dotted route line and a per-frame callback.
(function () {
  // Miller's cylindrical projection: the rectangular world of an old wall map, kinder to the far north than Mercator.
  function millerRaw(l, p) { return [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))]; }
  millerRaw.invert = (x, y) => [x, 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI];
  // The sheet runs from the top of Greenland down past Cape Horn into the Southern Ocean.
  const NORTH = 84, SOUTH = -62, RAD = Math.PI / 180;
  const millerY = (lat) => millerRaw(0, lat * RAD)[1];
  const OCEANS = [
    { ll: [29, -48], text: "Atlantic Ocean" }, { ll: [-36, -14], text: "Atlantic Ocean" }, { ll: [-12, -122], text: "Pacific Ocean" },
    { ll: [-30, 78], text: "Indian Ocean" }, { ll: [-55, 30], text: "Southern Ocean" },
  ];

  // Compass points the rhumb lines radiate from, like on an old portolan chart.
  const ROSES = [[22, -42], [-30, 70], [4, -150]];
  // Old stains on the parchment: [lat, lng, size, strength]. They stay put on the map as you pan.
  const STAINS = [[52, -150, 0.5, 0.1], [-38, -78, 0.42, 0.08], [8, 62, 0.34, 0.07], [64, 92, 0.38, 0.07], [-48, 128, 0.3, 0.09], [30, -20, 0.22, 0.06]];

  // A tile of paper grain, made once: fine speckle plus a few longer fibres.
  function paperGrain() {
    const c = document.createElement("canvas"), n = 220; c.width = c.height = n;
    const g = c.getContext("2d"), img = g.createImageData(n, n);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n * n; i++) {
      const v = rnd(), o = i * 4;
      img.data[o] = 96; img.data[o + 1] = 66; img.data[o + 2] = 34; img.data[o + 3] = v > 0.985 ? 70 : v * 26;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = "rgba(96, 66, 34, .08)"; g.lineWidth = 0.6;
    for (let i = 0; i < 40; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * Math.PI, l = 6 + rnd() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    return c;
  }

  class WorldMap {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.items = opts.items;            // [{feature, code, bounds}]
      this.borders = opts.borders;        // inner borders (MultiLineString)
      this.land = opts.land;              // all land merged, for coastlines
      this.base = document.createElement("canvas");
      this.grain = paperGrain();
      this.bctx = this.base.getContext("2d");
      this.proj0 = d3.geoProjection(millerRaw).rotate([-11, 0]).precision(0.4);
      this.projection = d3.geoProjection(millerRaw).rotate([-11, 0]).precision(0.4);
      this.graticule = d3.geoGraticule().step([30, 30])();
      this.cx = 0; this.cy = 0;           // view centre, in unzoomed map pixels from the map's centre
      this.zoom = 1;
      this.styleFor = () => null;         // code -> {fill, stroke} | null
      this.markers = [];                  // [{ll:[lat,lng], color, code, pulse, r, square, ring}]
      this.labels = [];                   // [{ll:[lat,lng], text, strong, small, dy, color}]
      this.route = null;                  // [[lat,lng], ...]: a dotted expedition route
      this.title = "";                    // a line under the chart's title, shown when the whole world fits
      this.onClick = null; this.onHover = null; this.onFrame = null;
      this.autoSpin = false;              // kept for the old interface; a flat chart doesn't spin
      this.interactive = true;
      this.dirty = true;
      this._anim = null;
      this._pointers = new Map();
      this.readColors();
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { this.readColors(); this.redraw(); });
      this._bind();
      requestAnimationFrame((t) => this._frame(t));
    }

    readColors() {
      const cs = getComputedStyle(document.documentElement);
      const v = (n) => cs.getPropertyValue(n).trim();
      this.colors = {
        sea: v("--sea"), land: v("--land"), coast: v("--coast"), ripple: v("--ripple"), rhumb: v("--rhumb"),
        border: v("--land-border"), grat: v("--graticule"), ink: v("--chart-ink"), title: v("--chart-title"),
        label: v("--map-label"), halo: v("--map-halo"), oceanLabel: v("--ocean-label"), marker: v("--hl"),
      };
    }

    resize() {
      const parent = this.canvas.parentElement;
      const w = parent.clientWidth, h = parent.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const old = this.s0;
      this.w = w; this.h = h; this.dpr = dpr;
      for (const c of [this.canvas, this.base]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px";
      const pad = Math.max(14, Math.min(w, h) * 0.04);
      // fit the sheet (2π wide, from NORTH to SOUTH tall) inside the pane, leaving room for the border
      const yN = -millerY(NORTH), yS = -millerY(SOUTH), edge = pad + 9;
      const s0 = Math.min((w - 2 * edge) / (2 * Math.PI), (h - 2 * edge) / (yS - yN));
      this.proj0.scale(s0).translate([w / 2, h / 2]);
      this.s0 = s0; this.t0 = this.proj0.translate();
      this.b = [-Math.PI * s0, yN * s0, Math.PI * s0, yS * s0];   // the sheet, in pixels from the map's centre
      if (old) { this.cx *= this.s0 / old; this.cy *= this.s0 / old; }
      this.redraw();
    }

    // ---- view ----
    _clamp() {
      const [x0, y0, x1, y1] = this.b, k = this.zoom;
      const fit = (c, lo, hi, size) => ((hi - lo) * k <= size ? (lo + hi) / 2 : Math.max(lo + size / (2 * k), Math.min(hi - size / (2 * k), c)));
      this.cx = fit(this.cx, x0, x1, this.w); this.cy = fit(this.cy, y0, y1, this.h);
    }
    _apply() {
      this._clamp();
      this.projection.scale(this.s0 * this.zoom).translate([this.w / 2 - this.cx * this.zoom, this.h / 2 - this.cy * this.zoom]);
    }
    _offset(ll) { const p = this.proj0([ll[1], ll[0]]); return p ? [p[0] - this.t0[0], p[1] - this.t0[1]] : [0, 0]; }
    redraw() { this.dirty = true; }
    // The sheet's rectangle on screen right now: [x0, y0, x1, y1].
    _rect() {
      const k = this.zoom, ox = this.w / 2 - this.cx * k, oy = this.h / 2 - this.cy * k;
      return [ox + this.b[0] * k, oy + this.b[1] * k, ox + this.b[2] * k, oy + this.b[3] * k];
    }
    center() { const p = this.proj0.invert([this.t0[0] + this.cx, this.t0[1] + this.cy]) || [0, 0]; return [p[0], p[1]]; }
    project(ll) { this._apply(); return this.projection([ll[1], ll[0]]); }
    // The old globe's zoom numbers, turned into the same amount of detail on the flat map.
    zoomFrom(z) { return Math.max(1, Math.min(40, z * 0.36 * Math.min(this.w, this.h) / this.s0)); }

    flyTo(ll, zoom, duration) {
      const k1 = zoom == null ? this.zoom : this.zoomFrom(zoom);
      const [x1, y1] = this._offset(ll);
      this._fly(x1, y1, k1, duration);
    }
    overview(duration) { if (this.zoom > 1.02 || this._anim) this._fly(0, 0, 1, duration); }
    _fly(x1, y1, k1, duration) {
      this._clamp();
      const from = [this.cx, this.cy, this.w / this.zoom], to = [x1, y1, this.w / k1];
      const I = d3.interpolateZoom(from, to);
      const dur = duration || Math.max(500, Math.min(1500, I.duration * 0.9));
      const start = performance.now();
      this._anim = (now) => {
        const t = Math.min(1, (now - start) / dur), v = I(d3.easeCubicInOut(t));
        this.cx = v[0]; this.cy = v[1]; this.zoom = Math.max(1, this.w / v[2]);
        this.redraw();
        if (t >= 1) this._anim = null;
      };
    }
    setZoom(z) { this._anim = null; this.zoom = Math.max(1, Math.min(40, z)); this.redraw(); }
    zoomAt(pt, f) {
      this._anim = null;
      const k = this.zoom, k1 = Math.max(1, Math.min(40, k * f));
      const ux = this.cx + (pt[0] - this.w / 2) / k, uy = this.cy + (pt[1] - this.h / 2) / k;
      this.zoom = k1; this.cx = ux - (pt[0] - this.w / 2) / k1; this.cy = uy - (pt[1] - this.h / 2) / k1;
      this.redraw();
    }

    // ---- drawing ----
    _frame(now) {
      if (this._anim) this._anim(now);
      if (this.dirty) {
        this._drawBase(); this.dirty = false; this._overlay(now);
        if (this.onFrame) this.onFrame();
        if (this._hoverPt && !this._dragging && this.onHover) {
          const h = this.interactive ? this.hitTest(this._hoverPt[0], this._hoverPt[1]) : null;
          this.onHover(h && h.code ? h.code : null, this._hoverPt);
        }
      } else if (this.markers.some((m) => m.pulse)) this._overlay(now);
      requestAnimationFrame((t) => this._frame(t));
    }

    _drawBase() {
      if (!this.w) return;
      this._apply();
      const ctx = this.bctx, c = this.colors, p = this.projection, k = this.zoom;
      const path = d3.geoPath(p, ctx);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);

      // the sea, and everything inside the chart's edge
      ctx.save();
      const [X0, Y0, X1, Y1] = this._rect();
      ctx.beginPath(); ctx.rect(X0, Y0, X1 - X0, Y1 - Y0); ctx.fillStyle = c.sea; ctx.fill(); ctx.clip();

      // rhumb lines
      ctx.strokeStyle = c.rhumb; ctx.lineWidth = 0.7; ctx.beginPath();
      const reach = Math.hypot(this.w, this.h) * 1.2;
      for (const r of ROSES) {
        const o = p([r[1], r[0]]); if (!o) continue;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.moveTo(o[0], o[1]); ctx.lineTo(o[0] + Math.cos(a) * reach, o[1] + Math.sin(a) * reach); }
      }
      ctx.stroke();

      ctx.beginPath(); path(this.graticule); ctx.strokeStyle = c.grat; ctx.lineWidth = 0.6; ctx.stroke();

      // coastal ripples: the engraver's water lines, three thin rings around every shore
      ctx.lineJoin = "round";
      const rk = Math.min(1.6, Math.sqrt(k));
      for (const w of [15, 10, 5.5]) {
        ctx.beginPath(); path(this.land);
        ctx.strokeStyle = c.ripple; ctx.lineWidth = w * rk; ctx.stroke();
        ctx.strokeStyle = c.sea; ctx.lineWidth = w * rk - 1.3; ctx.stroke();
      }

      // ocean names
      if (k < 2.6 && this.s0 * k > 75) {
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = c.oceanLabel;
        ctx.font = `700 ${Math.round(Math.max(9, Math.min(13, this.s0 * k * 0.075)))}px Archivo, sans-serif`;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
        for (const o of OCEANS) { const q = p([o.ll[1], o.ll[0]]); if (q) ctx.fillText(o.text.toUpperCase(), q[0], q[1]); }
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
      }

      // land, grouped by fill colour
      const groups = new Map(), strokes = [];
      for (const it of this.items) {
        const s = this.styleFor(it.code) || null;
        const fill = (s && s.fill) || c.land;
        if (!groups.has(fill)) groups.set(fill, []);
        groups.get(fill).push(it.feature);
        if (s && s.stroke) strokes.push([it.feature, s.stroke]);
      }
      for (const [fill, feats] of groups) { ctx.beginPath(); for (const f of feats) path(f); ctx.fillStyle = fill; ctx.fill(); }
      ctx.beginPath(); path(this.borders); ctx.strokeStyle = c.border; ctx.lineWidth = 0.7; ctx.setLineDash(k > 3 ? [3, 2] : []); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); path(this.land); ctx.strokeStyle = c.coast; ctx.lineWidth = 0.9; ctx.stroke();
      for (const [f, col] of strokes) { ctx.beginPath(); path(f); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke(); }

      // age: stains, grain, and edges browned by years of handling
      ctx.globalCompositeOperation = "multiply";
      for (const [lat, lng, size, a] of STAINS) {
        const q = p([lng, lat]); if (!q) continue;
        const r = this.s0 * k * size, g = ctx.createRadialGradient(q[0], q[1], r * 0.1, q[0], q[1], r);
        g.addColorStop(0, `rgba(150, 105, 50, ${a})`); g.addColorStop(0.75, `rgba(150, 105, 50, ${a * 0.6})`); g.addColorStop(1, "rgba(150, 105, 50, 0)");
        ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
      }
      ctx.fillStyle = ctx.createPattern(this.grain, "repeat"); ctx.fillRect(0, 0, this.w, this.h);
      // browned edges: each side of the sheet darkens toward its border
      const band = Math.min(X1 - X0, Y1 - Y0) * 0.16;
      for (const [ax, ay, bx, by] of [[X0, 0, X0 + band, 0], [X1, 0, X1 - band, 0], [0, Y0, 0, Y0 + band], [0, Y1, 0, Y1 - band]]) {
        const g = ctx.createLinearGradient(ax, ay, bx, by);
        g.addColorStop(0, "rgba(110, 68, 28, .42)"); g.addColorStop(0.35, "rgba(120, 78, 36, .14)"); g.addColorStop(1, "rgba(120, 78, 36, 0)");
        ctx.fillStyle = g; ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.restore();

      // the border: a graduated frame of alternating bars every 10 degrees, between two rules
      const bw = 7;
      ctx.fillStyle = c.land;
      ctx.fillRect(X0 - bw, Y0 - bw, X1 - X0 + 2 * bw, bw); ctx.fillRect(X0 - bw, Y1, X1 - X0 + 2 * bw, bw);
      ctx.fillRect(X0 - bw, Y0, bw, Y1 - Y0); ctx.fillRect(X1, Y0, bw, Y1 - Y0);
      ctx.fillStyle = c.ink;
      const step = (X1 - X0) / 36;
      for (let i = 0; i < 36; i += 2) { ctx.fillRect(X0 + i * step, Y0 - bw, step, bw); ctx.fillRect(X0 + i * step, Y1, step, bw); }
      const ky = (lat) => this.h / 2 + (-millerY(lat) * this.s0 - this.cy) * k;
      for (let lat = SOUTH, i = 0; lat < NORTH; lat += 10, i++) {
        if (i % 2) continue;
        const ya = ky(Math.min(NORTH, lat + 10)), yb = ky(lat);
        ctx.fillRect(X0 - bw, ya, bw, yb - ya); ctx.fillRect(X1, ya, bw, yb - ya);
      }
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1; ctx.strokeRect(X0 - 0.5, Y0 - 0.5, X1 - X0 + 1, Y1 - Y0 + 1);
      ctx.lineWidth = 2.5; ctx.strokeRect(X0 - bw - 1.25, Y0 - bw - 1.25, X1 - X0 + 2 * bw + 2.5, Y1 - Y0 + 2 * bw + 2.5);

      // the title, above the world when there's room: Tapdah's eyebrow and headline
      const top = this.h / 2 - this.cy * k + this.b[1] * k;
      if (k < 1.35 && top > 74) {
        const a = Math.min(1, (1.35 - k) / 0.25), size = Math.round(Math.max(22, Math.min(34, top * 0.22))), y = top - Math.min(top * 0.5, size * 1.9);
        ctx.save(); ctx.globalAlpha = a; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const ty = y - (this.title ? size * 0.36 : 0);
        ctx.fillStyle = c.title; ctx.font = `800 ${size}px Archivo, sans-serif`;
        if ("letterSpacing" in ctx) ctx.letterSpacing = -Math.round(size * 0.02) + "px";
        ctx.fillText("The world", this.w / 2, ty);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        if (this.title) { ctx.globalAlpha = a * 0.7; ctx.font = `600 ${Math.round(size * 0.46)}px Archivo, sans-serif`; ctx.fillText(this.title, this.w / 2, y + size * 0.52); }
        ctx.restore();
      }
    }

    _overlay(now) {
      const ctx = this.ctx, c = this.colors, p = this.projection;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.drawImage(this.base, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      if (this.route && this.route.length > 1) {
        const pts = this.route.map((ll) => p([ll[1], ll[0]])).filter(Boolean);
        ctx.save();
        ctx.strokeStyle = c.ink; ctx.lineWidth = 2; ctx.setLineDash([2, 6]); ctx.lineCap = "round"; ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
          ctx.quadraticCurveTo(mx - dy * 0.18, my + dx * 0.18, b[0], b[1]);
        }
        ctx.stroke(); ctx.restore();
      }

      for (const m of this.markers) {
        const q = p([m.ll[1], m.ll[0]]); if (!q) continue;
        const [x, y] = q, col = m.color || c.marker;
        if (m.pulse) {
          const ph = (now % 1600) / 1600;
          ctx.beginPath(); ctx.arc(x, y, 6 + ph * 16, 0, 2 * Math.PI);
          ctx.strokeStyle = col; ctx.globalAlpha = 1 - ph; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
        }
        const r = m.r || 5;
        ctx.beginPath();
        if (m.square) { ctx.moveTo(x, y - r - 1); ctx.lineTo(x + r + 1, y); ctx.lineTo(x, y + r + 1); ctx.lineTo(x - r - 1, y); ctx.closePath(); }
        else ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = m.ring || c.coast; ctx.stroke();
      }
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      const spacing = "letterSpacing" in ctx;
      for (const l of this.labels) {
        const q = p([l.ll[1], l.ll[0]]); if (!q) continue;
        const text = l.small ? l.text : l.text.toUpperCase();
        ctx.font = l.strong ? "800 15px Archivo, sans-serif" : l.small ? "600 13px Archivo, sans-serif" : "700 11px Archivo, sans-serif";
        if (spacing) ctx.letterSpacing = l.small ? "0px" : l.strong ? "1.5px" : "1.2px";
        const yy = q[1] + (l.dy || 0);
        ctx.strokeStyle = c.halo; ctx.lineWidth = 4; ctx.strokeText(text, q[0], yy);
        ctx.fillStyle = l.color || c.label; ctx.fillText(text, q[0], yy);
      }
      if (spacing) ctx.letterSpacing = "0px";
    }

    // ---- hit testing ----
    hitTest(x, y) {
      this._apply();
      const p = this.projection, ll = p.invert([x, y]);
      if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return null;
      const back = p(ll);
      if (!back || Math.hypot(back[0] - x, back[1] - y) > 1.5) return null;
      const r = this._rect(); if (x < r[0] || x > r[2] || y < r[1] || y > r[3]) return null;   // off the sheet
      for (const m of this.markers) {
        if (!m.code) continue;
        const q = p([m.ll[1], m.ll[0]]);
        if (q && Math.hypot(q[0] - x, q[1] - y) < 12) return { code: m.code, ll: m.ll, marker: true };
      }
      const [lng, lat] = ll;
      for (const it of this.items) {
        const [[x0, y0], [x1, y1]] = it.bounds;
        if (lat < y0 - 0.5 || lat > y1 + 0.5) continue;
        if (x0 <= x1 ? (lng < x0 - 0.5 || lng > x1 + 0.5) : (lng < x0 - 0.5 && lng > x1 + 0.5)) continue;
        if (d3.geoContains(it.feature, ll)) return { code: it.code, ll: [lat, lng] };
      }
      return { code: null, ll: [lat, lng] };
    }

    _bind() {
      const el = this.canvas;
      let start = null, c0 = null, moved = false, pinch0 = null;
      const pos = (e) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      el.addEventListener("pointerdown", (e) => {
        if (!this.interactive) return;
        el.setPointerCapture(e.pointerId);
        this._pointers.set(e.pointerId, pos(e));
        if (this._pointers.size === 2) {
          const [a, b] = [...this._pointers.values()];
          pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.zoom, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
        } else { start = pos(e); c0 = [this.cx, this.cy]; moved = false; }
        this._dragging = true; this._anim = null;
        if (this.onHover) this.onHover(null);
      });
      el.addEventListener("pointermove", (e) => {
        const pt = pos(e);
        if (this._pointers.has(e.pointerId)) {
          this._pointers.set(e.pointerId, pt);
          if (this._pointers.size === 2 && pinch0) {
            const [a, b] = [...this._pointers.values()];
            const f = (pinch0.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0.d) / this.zoom;
            this.zoomAt(pinch0.mid, f); moved = true; return;
          }
          if (!start) return;
          const dx = pt[0] - start[0], dy = pt[1] - start[1];
          if (Math.hypot(dx, dy) > 4) moved = true;
          this.cx = c0[0] - dx / this.zoom; this.cy = c0[1] - dy / this.zoom;
          this.redraw();
          if (this.onHover) this.onHover(null);
        } else if (this.onHover && this.interactive && e.pointerType !== "touch") {
          this._hoverPt = pt;
          const h = this.hitTest(pt[0], pt[1]);
          this.onHover(h && h.code ? h.code : null, pt);
        }
      });
      const end = (e) => {
        if (!this._pointers.has(e.pointerId)) return;
        this._pointers.delete(e.pointerId);
        if (this._pointers.size < 2) pinch0 = null;
        if (this._pointers.size === 0) {
          this._dragging = false;
          if (start && !moved && this.onClick) {
            const pt = pos(e); const h = this.hitTest(pt[0], pt[1]);
            if (h) this.onClick(h, pt);
          }
          start = null;
        }
      };
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
      el.addEventListener("pointerleave", () => { this._hoverPt = null; if (this.onHover && !this._dragging) this.onHover(null); });
      el.addEventListener("wheel", (e) => {
        if (!this.interactive) return;
        e.preventDefault();
        if (this.onHover) this.onHover(null);
        this.zoomAt(pos(e), Math.exp(-e.deltaY * 0.0015));
      }, { passive: false });
    }
  }
  window.WorldMap = WorldMap;
})();
