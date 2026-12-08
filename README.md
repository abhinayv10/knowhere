# Globenaut

A geography trainer built around an antique world map that fills in as you learn: go on expeditions region by region, keep countries fresh with spaced-repetition quizzes, and play the daily Mystery Country game.

**Play it:** https://abhinayv10.github.io/globenaut/. It works offline and can be installed on a phone ("Add to Home screen").

It's a map room: a hand-coloured chart pinned on a walnut wall, and every country you learn is inked onto your atlas in its region's colour, darker as you master it. **Professor Barnaby**, an old geographer, points things out on the map during lessons and hosts the Mystery Country. He stays quiet during quizzes, and you can turn him off in Settings.

It lives next door to [Tapdah](https://abhinayv10.github.io/tapdah/), the Morse code trainer, and shares its look.

![A lesson with Professor Barnaby](docs/screenshot-lesson.png)

- **Atlas**: your map and the one next step for today (reviews first, then the next expedition stop), progress by continent, recently charted countries, and a list of all 197.
- **Expeditions**: the world split into sub-regions (Western Europe, the Andes, the Sahel…). Each expedition visits a few countries along a dotted route; finish a sub-region's check to earn its passport stamp.
- **Drills**: flags, capitals (including lookalike flags and "famous city, not the capital" rounds), timed Region blitz, and weak-spot practice.
- **Mystery**: one mystery country a day, the same for everyone. Five hints run from obscure to obvious; each extra hint and each wrong guess costs points. Share your result, or play practice rounds. Countries you miss go back into your reviews.
- **Journal**: activity heatmap, expedition stamps, upcoming reviews, accuracy by question type, trickiest countries.
- **Settings**: daily goal, question options, automatic backup (daily snapshots and GitHub Gist sync between devices), and backup files.

No build step. It's static HTML, CSS and JS. `js/data-*.js` hold the country data, `js/hints-*.js` the Mystery Country hints (three hand-written ones per country; the region, language, currency, flag and capital hints are built from the data), `js/data-capitals.js` capital locations, memory hooks and lookalike lists, `js/map.js` the canvas world map (d3, Natural Earth projection), `js/guide.js` Professor Barnaby (an animated SVG), `js/sync.js` backup and sync, `js/app.js` everything else. `sw.js` makes it work offline.

## Development

- `npm install` once, then `npm run serve` to try it at http://127.0.0.1:8123/.
- `npm test` runs the data checks (every country complete, hints never give the answer away, every script cached for offline use) and the browser checks (lesson, Mystery game and scoring, the progress hand-off, phone layout). The browser checks need Chrome; set `CHROME_PATH` if it isn't installed in the usual place.
- Pushing to `main` runs the same tests on GitHub; the site is only published if they pass (`.github/workflows/pages.yml`). The deploy stamps the commit into `sw.js`, which is how open copies of the app learn that a new version is ready.

Credits: map data from Natural Earth via world-atlas, flags from flag-icons (MIT), fonts Archivo and EB Garamond (OFL).
