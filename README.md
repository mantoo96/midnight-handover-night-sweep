# Midnight Handover: Night Sweep

Compare photographs taken ten minutes apart in a haunted hotel. Find three changes in each scene and file the evidence in your night-shift report.

[Play the game](https://mantoo96.github.io/midnight-handover-night-sweep/) · [Standalone offline edition](https://mantoo96.github.io/midnight-handover-night-sweep/offline.html)

Select EN for English, choose Lobby and start the sweep. Tap either photo to mark a clue on both. Each case offers a free hint. No account is required.

![The investigation screen](media/investigation.png)

## Run locally

Install Node.js and run `npm ci`, then `npm run dev`. Use `npm run build` to generate the static site and standalone HTML in `dist/`. To run the browser tests, install Chromium with `npx playwright-core install chromium`, then run `npm test`.

The published build lives in `docs/`. See [third-party notices](THIRD_PARTY_NOTICES.md).

## Kiro and licensing

- [Kiro review record](.kiro/REVIEW.md): what Kiro was asked to review and what the available sessions show.
- [Project guidance for Kiro](.kiro/steering/night-sweep.md): checks for shared evidence, offline play and bilingual text.
- [MIT License](LICENSE) for this project. Third-party components retain their [respective notices](THIRD_PARTY_NOTICES.md).
