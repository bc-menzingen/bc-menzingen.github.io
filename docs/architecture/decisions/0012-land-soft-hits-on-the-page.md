---
tags: [adr]
status: accepted
date: 2026-12-18
amends: [0008-share-shuttles-across-visitors.md]
sources:
  - src/game/strike.ts
  - src/game/practice.ts
  - src/game/shuttles.ts
  - worker/index.js
  - worker/shuttles.js
  - tests/shuttles.test.mjs
---

# 0012 — Land soft hits on the page

## Context

Every hit on a [shared shuttle](0008-share-shuttles-across-visitors.md) used to
clear the page, however gentle, and one stroke could sweep up many shuttles.
A stroke should hit one shuttle and the swing should decide how far it flies.
A shuttle that stays on the page needs the same position for every visitor,
without raising the usage of the Worker.

## Decision

Keep up to 200 shuttles and let a stroke hit only the first one in its path.
Reuse the shots and the flight model of a match. Map every page to the same
court, independent of the screen, with an invisible floor a fifth of the page below the
shuttle or 5% above the bottom edge. Share the swing. The Worker and each
browser compute the flight from it with the same module and round the landing
to whole percentages.

A hit names the position of the shuttle. The Worker ignores it if the shuttle has
moved. It relays an accepted hit with the shuttle as it was before, so a visitor
who hit at the same moment ends up with the shared result.

Limit a burst to 40 changes per connection, independent of the board size.

## Consequences

A stroke sends one message and writes one row. The Worker computes the flight in
a single pass without timers and can hibernate while browsers animate it.
Incoming messages and written rows count toward the Cloudflare quota. Outgoing
messages do not. A shuttle can now be hit repeatedly, so rows written grow with
strokes instead of drops. The limit applies per connection and does not stop
someone who opens many.

A larger board covers more text, especially on phones, and costs up to 200 row
reads whenever the object wakes. The site and the Worker must run the same flight
model. Deploy them together when changing it, or landings differ until a reload.

## The tell

Run `mise run check` for landings, exits, stale hits and persistence. Follow the
[two-browser check](../README.md#optional-live-matches) with a soft hit and compare
the position in both browsers before and after a reload. These checks cannot
measure the usage of the deployed Worker. Inspect it in the Cloudflare dashboard.
