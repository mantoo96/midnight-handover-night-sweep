---
inclusion: always
---

# Reviewing Night Sweep

Start with the [README](../../README.md). The first case presents two photographs ten minutes apart. A player may choose either photo; both share the same three pieces of evidence. Check the case data in `src/data/levels.ts` alongside the interaction code in `src/App.tsx`. If the clock is found on the left and then clicked on the right, both clocks should be marked and the evidence count should still be one.

The hosted game and the downloadable HTML are both deliverables. For changes to scene loading, check that the lobby starts in the hosted build and that the standalone edition can reach the kitchen offline. For text changes, check the same interaction in English and Chinese, including the hint and handover report.

When reviewing, name the file and the action that exposed the issue. Separate observed behavior from expected behavior and record which checks actually ran. If a file cannot be read, ask for that file and leave the corresponding finding open.
