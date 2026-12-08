# Globenaut

A geography trainer on an interactive globe: learn 5 countries a day, keep them fresh with spaced-repetition quizzes, and play the daily Mystery Country game.

**Play it:** https://abhinayv10.github.io/globenaut/. It works offline and can be installed on a phone ("Add to Home screen").

It's set in a 16-bit explorer's map room: a parchment globe on a wood-panelled wall, with **Professor Barnaby**, a pixel-art old geographer, as your guide. He introduces each country in a lesson, reacts to your answers in quizzes, and hosts the daily Mystery Country.

![A lesson with Professor Barnaby](docs/screenshot-lesson.png)

- **Today**: review what's due, learn today's new countries, take a quick check, or play a timed Region blitz.
- **Mystery**: one mystery country a day, the same for everyone. Five hints run from obscure to obvious; each extra hint and each wrong guess costs points. Share your result, or play practice rounds. Countries you miss go back into your reviews.
- **Flags** / **Capitals**: drill just flags or just capitals, including lookalike flags and "famous city, not the capital" rounds.
- **Explore**: browse all 197 countries, with memory hooks and pronunciation.
- **Stats**: activity heatmap, upcoming reviews, accuracy by question type, trickiest countries.
- **Settings**: daily goal, question options, automatic backup (daily snapshots and GitHub Gist sync between devices), and backup files.

No build step. It's static HTML, CSS and JS. `js/data-*.js` hold the country data, `js/hints-*.js` the Mystery Country hints (three hand-written ones per country; the region, language, currency, flag and capital hints are built from the data), `js/data-capitals.js` capital locations, memory hooks and lookalike lists, `js/globe.js` the canvas globe, `js/guide.js` Professor Barnaby (a pixel sprite drawn from code), `js/sync.js` backup and sync, `js/app.js` everything else. `sw.js` makes it work offline.

## Development

- `npm install` once, then `npm run serve` to try it at http://127.0.0.1:8123/.
- `npm test` runs the data checks (every country complete, hints never give the answer away, every script cached for offline use) and the browser checks (lesson, Mystery game and scoring, the progress hand-off, phone layout). The browser checks need Chrome; set `CHROME_PATH` if it isn't installed in the usual place.
- Pushing to `main` runs the same tests on GitHub; the site is only published if they pass (`.github/workflows/pages.yml`). The deploy stamps the commit into `sw.js`, which is how open copies of the app learn that a new version is ready.

Credits: map data from Natural Earth via world-atlas, flags from flag-icons (MIT), fonts VT323 and IBM Plex Mono (OFL).
