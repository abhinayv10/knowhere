// Offline support.
// App code (HTML, CSS, JS, hints): network first, so updates arrive; the cached copy is the offline fallback.
// Flags, fonts, icons and libraries: cache first, in a separate cache that survives app updates.
// The deploy workflow replaces __VERSION__ with the commit, so each release installs a new worker and the
// page can tell the player a new version is ready.
const VERSION = "__VERSION__";
const APP = "knowhere-app-" + VERSION;
const STATIC = "knowhere-static-v1";
const CORE = [
  "./", "index.html", "styles.css", "manifest.webmanifest",
  "js/world.js", "js/data-core.js", "js/data-europe.js", "js/data-asia.js", "js/data-africa.js", "js/data-americas-oceania.js",
  "js/data-capitals.js", "js/hints-europe.js", "js/hints-asia.js", "js/hints-africa.js", "js/hints-americas-oceania.js",
  "js/sync.js", "js/map.js", "js/guide.js", "js/app.js",
];
const ASSETS = [
  "vendor/d3.min.js", "vendor/topojson-client.min.js",
  "fonts/archivo-latin.woff2", "fonts/archivo-ext.woff2", "fonts/garamond-latin.woff2", "fonts/garamond-ext.woff2",
  "fonts/garamond-italic-latin.woff2", "fonts/garamond-italic-ext.woff2",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon-32.png",
];
const FLAGS = "ad ae af ag al am ao ar at au az ba bb bd be bf bg bh bi bj bn bo br bs bt bw by bz ca cd cf cg ch ci cl cm cn co cr cu cv cy cz de dj dk dm do dz ec ee eg er es et fi fj fm fr ga gb gd ge gh gm gn gq gr gt gw gy hn hr ht hu id ie il in iq ir is it jm jo jp ke kg kh ki km kn kp kr kw kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mr mt mu mv mw mx my mz na ne ng ni nl no np nr nz om pa pe pg ph pk pl ps pt pw py qa ro rs ru rw sa sb sc sd se sg si sk sl sm sn so sr ss st sv sy sz td tg th tj tl tm tn to tr tt tv tw tz ua ug us uy uz va vc ve vn vu ws xk ye za zm zw".split(" ").map((c) => `flags/${c}.svg`);

// Fill the static cache: reuse a copy an older version already cached, otherwise download it.
async function fill(urls) {
  const st = await caches.open(STATIC);
  await Promise.allSettled(urls.map(async (u) => {
    if (await st.match(u)) return;
    const old = await caches.match(u);
    await (old ? st.put(u, old) : st.add(u));
  }));
}
// Install quickly (app code plus small assets) so updates take over fast; flags follow after activation.
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP);
    await app.addAll(CORE.map((u) => new Request(u, { cache: "reload" })));
    await fill(ASSETS);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    await fill(FLAGS);   // mostly copies from the old cache, before it's deleted
    const keys = await caches.keys();
    // Only our own old caches: Tapdah lives on the same site and keeps its caches next to ours.
    await Promise.all(keys.filter((k) => k !== APP && k !== STATIC && /^(knowhere|mapdah|globenaut)-/.test(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
const IS_STATIC = /\/(flags|fonts|icons|vendor)\//;
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (IS_STATIC.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(APP);
    try {
      const res = await Promise.race([fetch(req, { cache: "no-cache" }), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 4000))]);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await caches.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? caches.match("index.html") : Response.error());
    }
  })());
});
