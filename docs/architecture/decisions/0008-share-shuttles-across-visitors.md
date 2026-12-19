---
tags: [adr]
status: accepted
date: 2026-12-16
amends: [0001-build-a-static-site-with-astro.md, 0005-keep-live-badminton-optional.md]
amended-by: [0009-authorize-shuttle-resets-in-the-worker.md, 0010-give-visitors-control-over-shuttles.md, 0012-land-soft-hits-on-the-page.md]
sources:
  - src/game/practice.ts
  - src/game/shuttles.ts
  - src/game/socket.ts
  - worker/index.js
  - worker/shuttles.js
  - worker/cloudflare.config.ts
  - tests/shuttles.test.mjs
---

# 0008 — Share shuttles across visitors

> [ADR 0009](0009-authorize-shuttle-resets-in-the-worker.md) adds a reset for the
> shared board and excludes the reset page from the game overlay.
>
> [ADR 0010](0010-give-visitors-control-over-shuttles.md) adds band colors, a
> browser preference for placing shuttles and a privacy notice.
>
> [ADR 0012](0012-land-soft-hits-on-the-page.md) keeps a softly hit shuttle on the
> board and limits a stroke to one shuttle. It raises the board from 40 to 200
> shuttles.

## Context

Visitors on different pages should see one another's drops and hits, even
before taking the racket. Tab storage cannot reach another device. Reusing a
match connection would put ordinary visitors in the matchmaking queue.

## Decision

With `shuttle-clicks` and `PUBLIC_GAME_SOCKET` enabled, every page opens a
separate WebSocket at `/shuttles` on the game Worker. This amends the connection
rules in [ADR 0001](0001-build-a-static-site-with-astro.md) and
[ADR 0005](0005-keep-live-badminton-optional.md). Without an endpoint the site
continues to keep drops and progress in the tab.

One SQLite-backed Durable Object holds the latest 40 unhit shuttles across
all routes. It sends the current set on connection, validates changes and
relays them to other visitors. A hit removes the shuttle. The browser animates
the flight for its own screen size. Swing progress remains local.

## Consequences

Every visit to a configured site exposes connection metadata to Cloudflare.
Other visitors can observe placement and timing, including drops from navigation
clicks. Drops carry a fresh shuttle ID, whole viewport percentages and an angle.
Hits carry the shuttle ID, direction and power. The browser omits the page URL,
clicked element and player identity from these messages. Contact links and
dialogs do not drop shuttles.

The board stores no event history. An unhit shuttle stays until displaced.
A visitor can clear shuttles for everyone. Each connection has a burst limit,
and every accepted change costs more to distribute as the audience grows.
During an outage practice continues locally. Reconnection restores the shared
set and discards any local changes made while disconnected.

## The tell

Run `mise run check` for message validation, persistence, duplicate hits and
eviction. Follow the [two-browser check](../README.md#optional-live-matches).
A visit should open only the shuttle connection. Matchmaking starts separately
when playing. The default build should open neither socket. Local checks cannot
establish production capacity or account quotas.
