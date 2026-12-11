// Browser test: run with `node tests/e2e.js` (needs Chrome; set CHROME_PATH if it isn't in the usual place).
const puppeteer = require("puppeteer-core");
const serve = require("./serve");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME_PATH || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
  : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");

let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };

(async () => {
  const { server, url } = await serve();
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: process.platform === "linux" ? ["--no-sandbox"] : [] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let dialogs = [], answerDialog = true;
  page.on("dialog", (d) => { dialogs.push(d.message()); answerDialog ? d.accept() : d.dismiss(); });
  await page.setViewport({ width: 1366, height: 860 });
  const A = (fn, ...args) => page.evaluate(fn, ...args);
  // Go via a blank page: a URL that differs only in its #hash wouldn't reload the app.
  const open = async (hash = "") => { await page.goto("about:blank"); await page.goto(url + "index.html?local" + hash, { waitUntil: "load" }); await page.waitForFunction(() => window.__atlas); await sleep(300); };
  const click = async (sel) => { await page.click(sel); await sleep(150); };

  try {
    await open();
    check((await page.title()).startsWith("Knowhere"), "page loads with the Knowhere title");
    check(!!(await page.$(".intro-hero")), "a first visit opens the introduction");
    await click('[data-nav="home"]');
    check(!!(await page.$(".mystery-card")), "the atlas shows the daily Mystery card");

    // --- lesson and its quick check
    await click('[data-act="lesson"]');
    for (let i = 0; i < 5; i++) await click('[data-act="lessonNext"]');
    for (let guard = 0; guard < 40; guard++) {
      if (await page.$('[data-act="endSession"]')) break;
      if (await page.$('[data-act="next"]')) { await click('[data-act="next"]'); continue; }
      if (await page.$('[data-act="choose"]')) { await click('[data-act="choose"]'); continue; }
      if (await page.$('[data-act="dontknow"]')) { await click('[data-act="dontknow"]'); continue; }
      await sleep(200);
    }
    check(await A(() => Object.keys(window.__atlas.S().learned).length === 5), "a lesson teaches 5 countries and its check reaches the summary");

    // --- daily mystery: two extra hints + one wrong guess = 1000 - 100 - 150 - 100
    await click('[data-nav="mystery"]');
    const ans = await A(() => window.__atlas.MY().code);
    await click('[data-act="myHint"]'); await click('[data-act="myHint"]');
    const wrong = ans === "FR" ? "Germany" : "France";
    await page.type("#my-input", wrong); await page.keyboard.press("Enter"); await sleep(300);
    check((await page.$eval("#my-points", (e) => e.textContent)) === "650", "hints and a wrong guess cost the right number of points");
    await page.type("#my-input", await A((k) => window.__atlas.BY[k].name, ans)); await click('[data-act="myGuess"]'); await sleep(500);
    const rec = await A(() => { const S = window.__atlas.S(); return Object.values(S.mystery)[0]; });
    check(rec && rec.solved && rec.score === 650 && !("fresh" in rec), "solving saves the result with score 650");
    check(await A(() => /1/.test(document.querySelector("#streak").textContent)), "playing counts toward the day streak");
    await open();
    await click('[data-nav="mystery"]');
    check(!!(await page.$(".result-card.win")), "the finished puzzle is still shown after a reload");

    // --- a crafted link must not wipe progress
    const before = await A(() => Object.keys(window.__atlas.S().learned).length);
    dialogs = [];
    const wipe = encodeURIComponent(JSON.stringify({ v: 1, epoch: 9e15, learned: {}, days: {}, settings: { goal: 10 }, settingsT: 9e15 }));
    await open("#merge=" + wipe); await sleep(700);
    const after = await A(() => ({ n: Object.keys(window.__atlas.S().learned).length, goal: window.__atlas.S().settings.goal }));
    check(after.n === before && after.goal === 5 && dialogs.length === 0, "a malicious #merge link can't erase progress or change settings");
    check(await A(() => !location.hash), "the #merge data is removed from the address bar");
    // a real hand-off asks first, and only adds
    const add = encodeURIComponent(JSON.stringify({ v: 1, epoch: 9e15, learned: { NZ: { on: "2026-11-01", box: 3, due: "2027-01-01", n: 4, ok: 4, lapses: 0, facets: {}, t: 1 } }, days: {} }));
    answerDialog = false; dialogs = [];
    await open("#merge=" + add); await sleep(800);
    check(dialogs.length === 1 && !(await A(() => !!window.__atlas.S().learned.NZ)), "a hand-off asks first, and saying no changes nothing");
    answerDialog = true; dialogs = [];
    await open("#merge=" + add); await sleep(800);
    check(await A(() => !!window.__atlas.S().learned.NZ && Object.keys(window.__atlas.S().learned).length === 6 && window.__atlas.S().epoch !== 9e15), "saying yes adds the countries without replacing anything");

    // --- an unreadable save is kept, not overwritten
    await A(() => localStorage.setItem("atlasDaily.v1", "{not json"));
    await open();
    check(await A(() => Object.keys(localStorage).some((k) => k.startsWith("atlasDaily.v1.unreadable-"))), "an unreadable save is copied aside before starting fresh");

    // --- every screen renders
    for (const v of ["intro", "expeditions", "drills", "mystery", "stats", "settings", "home"]) { await click(`.topbar [data-nav="${v}"]`); await sleep(200); }
    await click('[data-act="browse"]');
    check(!!(await page.$("#list button")), "the country list opens from the atlas");
    await click('[data-nav="drills"]'); await click('[data-act="go"][data-v="capitals"]');
    check(!!(await page.$(".cap-list")), "drills switch between flags and capitals");
    await click('[data-nav="expeditions"]');
    check((await page.$$(".exp-row")).length > 15, "expeditions list every sub-region");
    await click('[data-nav="settings"]');
    check(!!(await page.$(".about")) && !!(await page.$("details.advanced")), "settings has the About section and GitHub sync under Advanced");
    await click('[data-nav="drills"]'); await click('[data-act="go"][data-v="flags"]'); await click('[data-act="drill"]');
    check(!!(await page.$(".choice, .answer-input")), "a flag quiz starts");
    await A(() => window.__atlas.startBlitz("Europe")); await sleep(300);
    check(!!(await page.$("#bl-input")), "region blitz starts");
    await click('[data-act="blitzStop"]');

    // --- phone layout
    await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });
    for (const v of ["intro", "home", "expeditions", "mystery", "settings"]) {
      await A((v) => window.__atlas.route(v), v); await sleep(250);
      check(await A(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scrolling on a phone (${v})`);
    }
    check(errors.length === 0, "no errors in the page" + (errors.length ? ": " + errors.join(" | ") : ""));
  } catch (e) {
    check(false, "test crashed: " + e.message);
  } finally {
    await browser.close(); server.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nall browser checks passed");
  process.exit(failures ? 1 : 0);
})();
