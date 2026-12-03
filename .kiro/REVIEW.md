# Kiro review record — Midnight Handover: Night Sweep

On 3 December 2026 the entrant asked Kiro to review the project and prepare an English README. The request was “审阅整个项目，写好README.MD然后用英文说明” (review the whole project, prepare the README, and explain it in English).

Kiro replied, “I'll start by exploring the project structure.” One session returned a file listing that included `src/`, `index.html` and `dist/offline.html`. The subsequent requests to read the documentation were cancelled before approval. In another session, workspace permissions blocked file listing; Kiro reported that it had not written the README. These sessions establish that the review was requested and started; they do not establish that Kiro completed a code review or produced the published README.

The entrant also reports using Kiro to draft and expand the project requirements. That statement is separate from the two review sessions summarized above.

This public note was compiled after the sessions. It contains selected project-specific excerpts, not a raw chat export. The [review guide](steering/night-sweep.md) was added afterwards for future work.

## Kiro code review — shared clock clue

**Method.** Static read only. Kiro opened four files with the IDE file reader. It did not run the game, the build, or the tests, and it did not list the directory or use a terminal. Reading a test is not the same as running it.

**Files actually read**
- `src/data/levels.ts` (read in full)
- `src/App.tsx` (read in full, in two reads because of the tool's size limit)
- `tests/game.test.mjs` (read in full, in three reads)
- `.kiro/REVIEW.md` (read in full; the text above this section is unchanged)

**Question.** The player clicks the wall clock in the left photo, then the same clock in the right photo. What does each photo show, how many times is the score added, and how many handover entries are recorded?

**Conclusion.** No defect found in this flow. The second click is ignored.
- Both photos show the clue as confirmed after the first click.
- The score increases once, by 120 (`HOTSPOT_BONUS`).
- The handover list shows one confirmed entry (row 01), and the progress counter reads 1 / 3.
- The second click gives no score, no penalty, no error count and no toast.

**Code basis**
1. `src/data/levels.ts`: the lobby level (`id: 'lobby-00-05'`) defines the clock once, as hotspot `lobby-clock` (x 77, y 58, radius 30). There is one coordinate and no separate left or right entry. Both photos use the same hotspot, so the same clue ID is produced by a click on either photo.
2. `src/App.tsx`, `GameScreen`: renders two `SceneCard` components (`side="before"` and `side="after"`). Each one maps over `level.hotspots` and draws a `<button className="hotspot-button">` for every hotspot, using the same `foundIds` array. So a clue found on one side gets `hotspot-found`, `aria-pressed={true}` and the check mark on both sides at once.
3. `src/App.tsx`, `handleHotspot`: calls `event.stopPropagation()`, so the click does not reach the `onClick` on `.scene-stage` (`handleBoardMiss`) and cannot count as a wrong click. It then runs `syncClock()`, and returns early if the clock has expired or `foundRef.current.has(spot.id)` is true. On the first click it adds `lobby-clock` to `foundRef`, calls `setFoundIds`, and adds 120 to `scoreRef` and `setScore`. On the second click the `foundRef` check hits and the function returns before any state change. `foundRef` is a ref updated synchronously, so two clicks in the same tick would also be deduplicated, though no test covers that.
4. `src/App.tsx`, clue panel in `GameScreen`: the "handover" list is not an appended log. It is `level.hotspots.map(...)` with `found = foundIds.includes(spot.id)` per row. One clue ID can therefore make at most one row confirmed. `ResultScreen` counts `foundIds.length` the same way.
5. The round ends only when `nextFound.size === activeLevel.hotspots.length`, so a repeated click cannot advance it. The time bonus (`TIME_BONUS`) is added once, inside `finishRound`.

**Test coverage (read, not run)**
- `either photograph scores once; wrong clicks respect the floor`: calls `point(0, 77, 58)` then `point(1, 77, 58)` with real mouse clicks at the lobby clock position on the left and right photo. It then asserts `.score-stat strong` is `120`, `.progress-label strong` is `1 / 3`, and that `button[aria-pressed="true"].hotspot-button` has count 2. This is the direct coverage for the question asked.
- `animated markers never change the hit area...`: double-clicks the left clock edge and asserts score `120` and `误点 0 次`. This is the same photo twice, not both photos.
- `a script-src self host boots...`: a single click only.

**Not verified**
- Nothing was executed. Whether the tests pass, and whether `dist/` matches the current source, is unknown.
- The test does not assert the number of confirmed rows in `.clue-row` / `.clue-found` or the absence of a toast on the second click. These follow from the code but are not asserted. The error counter is only covered indirectly: the later assertion `误点 2 次` (one miss before the clock clicks, one after) implies the second clock click added no error, if the test passes.
- The SVG files (`lobby-advanced-before.svg`, `lobby-advanced-after.svg`) were not opened. Whether the clock is drawn at (77, 58) in both images was not checked.
- CSS (hover, disabled and found styles) was not read, so the visual appearance of the marker on both photos is inferred from the class names only.
- Touch input, the English UI, and the other two levels' clocks (`kitchen-clock`, which uses the same shared-hotspot pattern) were not examined at runtime.
- `.kiro/steering/night-sweep.md`, linked above, was not opened.

**Minor observation (not a defect).** Clicking an already confirmed hotspot is silent: the button stays enabled and there is no feedback. A player who clicks the second photo's clock may not see any response. This is a design choice that matches the on-screen text "Each difference counts once." (`hintDetail`).
