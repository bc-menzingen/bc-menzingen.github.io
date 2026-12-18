---
tags: [adr]
status: accepted
date: 2026-12-17
amends: [0008-share-shuttles-across-visitors.md]
sources:
  - src/components/GamePreference.astro
  - src/components/GamePrivacy.astro
  - src/content/pages/impressum.md
  - src/game/dropPreference.ts
  - src/game/practice.ts
  - src/game/shuttles.ts
  - worker/shuttles.js
  - tests/shuttles.test.mjs
---

# 0010 — Give visitors control over shuttles

## Context

[Shared shuttles](0008-share-shuttles-across-visitors.md) reveal the timing
and approximate position of ordinary clicks. A consistent band color makes
multiple drops easier to recognize. Assigning colors through player profiles
would require identifying visitors who have never joined a match.

## Decision

Choose a color locally on the first drop and remember it in the browser.
Share only the palette color alongside the existing shuttle fields. Keep
the original blue as the fallback for older drops.

Keep the configured game on by default. Provide a persistent opt-out for
placing shuttles on the privacy notice linked from every footer. Check it
before choosing a color, saving or sending a drop. Exclude the footer link
from practice. The privacy notice describes the features enabled by the
build flags and endpoint. It omits the overlay so visitors can read the
notice and change the preference without connecting to the game service.

## Consequences

The color can repeat across browsers. Visitors can associate clicks by color
even without a player ID. Disabling new drops leaves existing shuttles,
swings and matches intact. Viewing a shared board still sends connection
metadata to Cloudflare. Clearing site data resets the color and preference.

## The tell

Run `mise run check` to exercise validation and migration from the original
SQLite table. Follow the [two-profile check](../README.md#optional-live-matches).
Verify in browser network tools that the notice opens no game socket.
Disable drops in one profile, then return to the homepage. Verify that clicks
send no drops and the socket still receives the other profile's drops, even
after a reload. These checks cannot verify provider retention or the club's
contractual arrangements.
