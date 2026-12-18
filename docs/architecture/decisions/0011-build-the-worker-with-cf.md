---
tags: [adr]
status: accepted
date: 2026-12-18
sources:
  - worker/cloudflare.config.ts
  - worker/package.json
  - worker/index.js
  - .mise/tasks/dev
  - .mise/tasks/install
  - .github/workflows/deploy.yml
---

# 0011 — Build the Worker with cf

## Context

The Worker used to bundle only during deployment on `main`. Pull requests
could pass the site checks with a broken Worker configuration. We want to
validate the Worker independently and deploy the exact output we checked.

## Decision

Use the [Cloudflare CLI](https://developers.cloudflare.com/cf/projects/)
with typed configuration and the existing Wrangler bundler. Install both in
`worker/` with a separate npm lockfile. With the configuration at the root,
`cf` selected Astro. With an npm workspace, it could not find the hoisted
bundler in the Worker directory.

Keep the Worker name, compatibility date, rate limit namespace and both
SQLite class names. Declare the live classes in `exports` and access them
through `ctx.exports` with the existing object name `club`. Local development
continues to use `worker/.wrangler/state`.

Build and dry-run the Worker on pull requests and on `main`. Only the
deployment step on `main` receives Cloudflare credentials and the reset
password. It deploys that job's prebuilt output before Pages publishes.

## Consequences

Contributors install two locked packages with one mise task. Worker checks
need no account. Manual deployments require Cloudflare CLI authentication
and a fresh build. The static site stays on GitHub Pages.

## The tell

Run the [Worker checks](../../../CONTRIBUTING.md#setup-and-validation).
Inspect `worker/.cloudflare/output/v1/workers/default/worker.config.json`
for both SQLite exports and the production settings. Exercise the
[local reset](../README.md#resetting-shared-shuttles) and verify shared drops
survive a restart. A dry run cannot confirm production data or permissions.
