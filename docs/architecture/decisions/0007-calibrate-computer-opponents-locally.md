---
tags: [adr]
status: accepted
date: 2026-12-16
sources:
  - src/game/match.ts
  - src/game/opponents.ts
  - src/game/league.json
  - scripts/simulate.mjs
  - tests/simulation.test.mjs
---

# 0007 — Calibrate computer opponents locally

## Context

Changes to shot timing, movement and court boundaries can favor different playing
styles. Fixed difficulty increments give us no way to measure that effect. Training
should still work on a static site without sending player results to a server.

## Decision

Run a seeded tournament in Node using the same match engine and computer
controllers as the browser. During training, score each combination of pace and
positioning by its point differential against opponents with nearby starting skills.
Use a separate seed for a round robin with the selected settings. Swap sides in
each pairing to balance the first serve. Fit the Elo win probability curve to the
match results with a league average of 1000. Save the settings and rounded ratings
in the repository for the browser to load at build time.

## Consequences

The simulator can run locally without a browser or live service. Each release has
a stable ladder and uses no visitor data for training. The ratings depend on the
competing strategies and sample size. Human players may find a particular style
harder than its Elo suggests.

## The tell

Follow the [simulation instructions](../README.md#simulating-computer-opponents).
Run `mise run simulate --train --write` with the default seed and inspect
`git diff -- src/game/league.json`. Unchanged rules and candidates should
reproduce the saved league. Run `mise run check` for coverage of the shared rules,
play styles and seeded fixtures. Reproducibility cannot establish how challenging
each opponent feels on a phone or desktop.
