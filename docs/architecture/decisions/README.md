# Architectural decision records

ADRs explain lasting architectural choices and their tradeoffs. Read them alongside
the [current architecture](../README.md) and [contribution guide](../../../CONTRIBUTING.md).
Routine refactoring and individual implementation details do not need a record.

## Recording a decision

Copy [the template](_adr-template.md) to `NNNN-<slug>.md`, using the next four-digit
number starting at `0001`, and add a link and status to the index below. Include
Context, Decision, Consequences, and The tell.

Use `proposed` for unimplemented choices, `accepted` for implemented choices,
and `superseded` for replaced choices. Use the recording date; for retrospective
records add `recorded: true` and distinguish observed code from reconstructed
tradeoffs. Do not invent historical discussions or imply that a recording date is
the implementation date.

Preserve accepted rationale. For replacements, use `supersedes` / `superseded-by`
on the new and old records and mark the old record superseded. For partial changes,
use `amends` / `amended-by`, keep both records accepted, and explain the amendment
below the old title. Update both sides and the index.

Keep Markdown links and lineage paths relative to the ADR file. In `sources`,
code paths are repository-relative and document paths are ADR-relative. Remove
unused metadata and placeholders before accepting a record.

**The tell** identifies a repository-root search, focused test, or manual review
that can expose drift. State the expected result and limitations; a search alone
does not prove correctness.

## Decision index

| Record | Status |
| --- | --- |
| [0001 — Build a static site with Astro on GitHub Pages](0001-build-a-static-site-with-astro.md) | accepted, amended by 0004, 0005, 0008 and 0009 |
| [0002 — Rebuild the former site from the Wayback Machine](0002-rebuild-the-former-site-from-the-wayback-machine.md) | accepted |
| [0003 — Show contact details only behind a captcha](0003-show-contact-details-behind-a-captcha.md) | accepted |
| [0004 — Serve the site at bcmenzingen.ch](0004-serve-the-site-at-bcmenzingen-ch.md) | accepted; amends 0001 |
| [0005 — Keep live badminton optional](0005-keep-live-badminton-optional.md) | accepted, amends 0001, amended by 0006 and 0008 |
| [0006 — Separate training and live Elo](0006-separate-training-and-live-elo.md) | accepted, amends 0005 |
| [0007 — Calibrate computer opponents locally](0007-calibrate-computer-opponents-locally.md) | accepted |
| [0008 — Share shuttles across visitors](0008-share-shuttles-across-visitors.md) | accepted, amends 0001 and 0005, amended by 0009, 0010 and 0012 |
| [0009 — Authorize shuttle resets in the Worker](0009-authorize-shuttle-resets-in-the-worker.md) | accepted, amends 0001 and 0008 |
| [0010 — Give visitors control over shuttles](0010-give-visitors-control-over-shuttles.md) | accepted, amends 0008 |
| [0011 — Build the Worker with cf](0011-build-the-worker-with-cf.md) | accepted |
| [0012 — Land soft hits on the page](0012-land-soft-hits-on-the-page.md) | accepted, amends 0008 |
