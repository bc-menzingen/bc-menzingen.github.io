---
tags: [adr]
status: accepted
date: 2026-12-16
amends: [0005-keep-live-badminton-optional.md]
sources:
  - src/game/profile.ts
  - src/game/rating.ts
  - src/game/court.ts
  - worker/index.js
  - worker/standings.js
  - tests/standings.test.mjs
---

# 0006 — Separate training and live Elo

> Amends [ADR 0005](0005-keep-live-badminton-optional.md) to persist a browser
> identity and multiplayer ratings.

## Context

Players want a name, adaptive training and a ranking without signing up. A tab
session ends too soon to preserve progress. Trusting results from a browser
would let a local change affect the shared ranking.

## Decision

The first use of a game creates a random ID in local storage. The browser and
Worker derive the same nickname from that ID. Training Elo and difficulty stay
on the device. The optional game connection sends the ID as its first message.
The Worker allows one connected socket per ID and runs each live match itself.
Only a completed live match changes the shared ranking. The Worker updates both
ratings in one SQLite transaction and returns the top ten and personal standing
without exposing IDs. See [game settings](../README.md#badminton).

## Consequences

No account is needed. The ID is a pseudonym, without proof of ownership. Someone
who copies it can use the same profile. Names can coincide. Clearing browser data
creates a new identity on the next visit and leaves the old rating in the table.
Browsers with storage disabled keep the local profile only until navigation.
Cloudflare processes the ID when players connect and stores IDs and current Elo
for ranked players. No record of individual games is kept.

## The tell

Run `mise run check` for Elo, level limits, ranking order and ties. In two independent
browser profiles complete a live match and reconnect. Check that the standings
persist, that a second tab cannot play against the first, and that a training
result leaves the live ranking unchanged. Local tests cannot verify a deployed
Worker's retention or access settings.
