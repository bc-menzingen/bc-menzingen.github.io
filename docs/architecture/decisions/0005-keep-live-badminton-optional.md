---
tags: [adr]
status: accepted
date: 2026-12-16
amends: [0001-build-a-static-site-with-astro.md]
amended-by: [0006-separate-training-and-live-elo.md, 0008-share-shuttles-across-visitors.md]
sources:
  - src/components/Badminton.astro
  - src/game/practice.ts
  - src/game/court.ts
  - src/game/match.ts
  - worker/index.js
  - worker/cloudflare.config.ts
  - .github/workflows/deploy.yml
---

# 0005 — Keep live badminton optional

> Amends [ADR 0001](0001-build-a-static-site-with-astro.md) for players who opt in
> to badminton on a build with a configured game endpoint.
>
> [ADR 0006](0006-separate-training-and-live-elo.md) adds a browser ID and
> persistent live ratings for ranked players.
>
> [ADR 0008](0008-share-shuttles-across-visitors.md) allows all visitors to share drops
> and hits on builds configured with the game endpoint and shuttle clicks.

## Context

GitHub Pages can host the game and a computer opponent. Matching visitors on different
devices needs a rendezvous service. Peer-to-peer play would still need signaling and
would put one player in charge of the score. Connecting on every page view would
send information about ordinary visits to another provider.

## Decision

Ship the game in the static build. Store practice progress and shuttle positions in
session storage in the tab. A build without `PUBLIC_GAME_SOCKET` plays locally.
Only taking the racket or starting the unlocked computer game may open the configured
WebSocket. See [setup and controls](../README.md#badminton).

Use a separately deployed Cloudflare Worker and a SQLite-backed Durable Object for
the optional game service. One object pairs waiting sockets, keeps active matches in
memory, and runs the same physics as the computer game. Both players finish any
ongoing computer point before the first live serve.

## Consequences

The site and computer opponent work independently of the service. A configured game
exposes connection metadata to Cloudflare and sends readiness, court movement and
stroke inputs. Browsing clicks, practice positions and contact details stay local.
The service stores no match history. Restarting the object can end a match. A single
object suits a small club and shares the provider's account quotas.

## The tell

Run `mise run check` and the [browser checks](../../../CONTRIBUTING.md#setup-and-validation)
with no endpoint. Inspect WebSocket traffic in a preview with the endpoint configured.
Browsing alone must open no game connection. With two separate sessions, verify
that the second racket starts a fresh match after the first player's current point.
Local checks cannot establish latency, availability or quotas for a deployed Worker.
