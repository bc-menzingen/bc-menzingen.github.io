---
tags: [adr]
status: accepted
date: 2026-12-16
amends: [0001-build-a-static-site-with-astro.md, 0008-share-shuttles-across-visitors.md]
sources:
  - src/pages/shuttle-reset.astro
  - worker/index.js
  - worker/reset.js
  - worker/shuttles.js
  - worker/cloudflare.config.ts
  - .github/workflows/deploy.yml
  - tests/shuttles.test.mjs
---

# 0009 — Authorize shuttle resets in the Worker

## Context

The club needs to clear the shared board for everyone while ordinary visitors
can still drop shuttles. Anyone can discover a static page or inspect its
JavaScript. Clearing browser storage would leave the shared board intact.

## Decision

Amend [ADR 0001](0001-build-a-static-site-with-astro.md) to allow one unlisted
administration form. Exclude that page from the overlay in
[ADR 0008](0008-share-shuttles-across-visitors.md) so interacting with the
form cannot drop shuttles. Send the password to the existing game Worker in
an HTTPS POST. Keep reset commands out of the visitor WebSocket protocol.

Deploy the password from GitHub Actions only in the Worker job on `main`.
The Worker checks the origin, limits attempts and compares the submitted
password with its secret. Only then does it call the shared Durable Object
to clear the board and broadcast the empty snapshot.

## Consequences

The form is public and the password grants access to anyone who knows it.
Changing the password requires a Worker deployment. Deploying the Worker
can interrupt live matches. The rate limit is approximate and local to each
Cloudflare location. A new click can add a shuttle immediately after a reset.

## The tell

Run `mise run check` and the [local reset check](../README.md#resetting-shared-shuttles).
Rejected requests must preserve both stored and visible shuttles. Review
`.github/workflows/deploy.yml` for password access outside the Worker job.
Local tests cannot verify the secrets or token permissions in production.
