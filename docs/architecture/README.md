# Architecture

A static website built with Astro 7 and plain CSS
([ADR 0001](decisions/0001-build-a-static-site-with-astro.md)) and published on GitHub
Pages at <https://bcmenzingen.ch/>
([ADR 0004](decisions/0004-serve-the-site-at-bcmenzingen-ch.md)). It rebuilds the former
WordPress site ([ADR 0002](decisions/0002-rebuild-the-former-site-from-the-wayback-machine.md)).
All text is German, written with Swiss spelling ("ss", not "ß"). See
[CONTRIBUTING.md](../../CONTRIBUTING.md) for checks.

## Content

Markdown files with YAML frontmatter, validated by `src/content.config.ts`:

| Path | Contents |
| --- | --- |
| `src/content/pages/` | One file per page; the file name is the URL. `startseite`, `news`, and `404` have their own template |
| `src/content/news/` | One file per news post, with `title` and `date`; the file name is the URL |
| `src/content/shared/site.md` | Navigation, training times, sponsors, and interface labels |
| `src/assets/` | Images, scaled and converted to WebP at build time |
| `public/` | Files published unchanged: the favicon |

### Adding a page or a news post

Add a Markdown file to `src/content/pages/` or `src/content/news/`. File names must be unique
across both directories, as both are published at `/<file name>/`. Add a page to `nav` in
`site.md` to link it, and every new route to `routes` in `tests/site.test.mjs`.

## Templates

| Path | Purpose |
| --- | --- |
| `src/layouts/Site.astro` | HTML shell, header, navigation, training times, and footer of every page |
| `src/components/Post.astro` | A news post, on its own page and in the list |
| `src/components/ContactReveal.astro` | Contact details on the Kontakt page |
| `src/styles/global.css` | All styles; colors and geometry follow the former theme |

Scripts handle the menu, contact details and optional badminton game. Without
JavaScript the menu stays open. The submenu is always visible on narrow and touch screens,
and drops down on hover or focus otherwise.

## Badminton

[Badminton.astro](../../src/components/Badminton.astro) adds an initially hidden
overlay to every page. Without JavaScript it stays hidden. The game adds no requests
to other services in the default build. See [ADR 0005](decisions/0005-keep-live-badminton-optional.md).

- [Practice](../../src/game/practice.ts) leaves a shuttle at each click or tap.
  Pick up the racket to drag through shuttles. Each stroke that hits one or more
  counts once. A fast swipe through the center launches a shuttle faster than
  a glancing hit. The page animation scales the drag curve to the distance to
  the edge of the viewport so even a gentle hit clears the page.
  The tenth successful swing unlocks the robot for the rest of the tab session.
  Take the racket again or press Escape to resume normal touch scrolling.
- [Court](../../src/game/court.ts) opens a modal match over a local
  [illustration of the Menzingen hills](../../src/assets/menzingen.webp).
  Tap or click on your half
  to move. Swipe right for a forehand or left for a backhand. Swipe up for a clear,
  down fast on a high shuttle for a smash, gently for a drop or net shot, and flat
  with speed for a drive. A fast flick at release adds power. Contact just in front
  of the player gives more depth than a late swing.
  For a high clear to the back line, swipe steeply upward or turn the racket
  upward at the end. A flatter clear gives the opponent less time to recover.
  A soft clear falls short and a full-power clear can go long.
  The [swipe calculation](../../src/game/swing.ts) compares the direction of
  the last third of the path with the overall direction. For a hard smash,
  meet the shuttle high, sweep forward and turn downward at the end. The
  downward finish makes the shot steeper and shortens its flight time. A
  flatter finish can send the shuttle long. Live play sends the measured bend
  with the swing and keeps the pointer samples on the device.
  A shuttle landing on the back line is in.
  The [court markings](../../src/game/lines.ts) project singles,
  doubles and service lines into the side view. The outer edges of the back lines
  meet the scoring boundaries where the shuttle lands. A marker shows where the
  cork touched down. The game calls a landing on the paint "Linie". A long shot
  costs the hitter the point, highlights the area outside the court in red and
  shows the distance past the line in centimeters. Players see their own side
  on the left. First to five wins.
- [Match](../../src/game/match.ts) handles footwork, shots, flight, collisions and
  points. It runs in the browser for solo play and in the [Worker](../../worker/index.js)
  for live matches. Waiting connections can hibernate. A pair has 30 seconds to
  signal readiness. The Worker sends both players the same match state 30 times a second.

### Shuttle flight and impact

At contact, the game combines the incoming speed perpendicular to the strings
with the racket speed and direction. Timing and reach affect how much power
transfers. Drops and net shots absorb more of the incoming speed. The racket
speeds and rebound factors are tuned for touch and mouse play.

For clears, the upward angle controls lift and hang time. The racket gains
speed more gradually on hard swipes for finer control near the back line.
Contact farther back on the court adds pace to compensate for drag. Defensive
opponents and those alternating long and short shots favor high clears.
All opponents use the higher arc to lift a low shuttle.

The [flight model](../../src/game/flight.ts) works in meters and seconds and
projects the result onto the side view. Every tick applies gravity and quadratic
air resistance in both directions. It uses the 4.6 m aerodynamic length from
[Cohen et al., The physics of badminton](https://doi.org/10.1088/1367-2630/17/6/063001).
Hard shots lose speed quickly and clears descend steeply. The game checks the
net and floor between ticks. Computer opponents predict the landing by advancing
a copy of the shuttle with the same flight model. Only actual contact with the
net or floor ends the rally.

### Feature switches

Set `PUBLIC_GAME_FEATURES` in the local `.env` or as a GitHub Actions repository
variable. Restart development or rebuild Pages to apply the change. The
[feature list](../../src/game/features.ts) enables all tags when the variable is
unset or blank. Use `none` to disable all four. A list enables only the tags it
contains, subject to their prerequisites.

| Tag | Enables | Requires |
| --- | --- | --- |
| `shuttle-clicks` | Click or tap to drop shuttles | — |
| `racket` | Pick up a racket and swipe | `shuttle-clicks` |
| `computer-game` | Unlock training after ten successful swings | Both previous tags |
| `multiplayer-game` | Live matches and shared Elo | `shuttle-clicks`, `racket` and `PUBLIC_GAME_SOCKET` |

For example, this enables shuttles, swiping and training with no live connection.

```sh
PUBLIC_GAME_FEATURES=shuttle-clicks,racket,computer-game
```

### Player profiles and Elo

Taking the racket with a game enabled reveals the trophy button. It opens the
player profile. A random ID in `localStorage` under `badminton-player-v1` gives
the browser a stable generated name. The player starts at 1000 Elo in each mode.
The [Elo calculation](../../src/game/rating.ts) uses a K-factor of 32.

The [training draw](../../src/game/training.ts) starts with five consecutive
opponent ratings centered on the one closest to 1000 Elo. A win moves the
range up one distinct rating and a loss moves it down one, stopping at the
ends of the league. Tied opponents stay together. Each draw picks a random
opponent in the range, excluding the previous playing style when possible.
Ranges overlap, so an individual draw can still be stronger after a loss.
Your own Elo change depends on the opponent you actually played.

The trophy shows the range, the next opponent and the full list of 35 opponents.
The [profile](../../src/game/profile.ts) saves the center rating and the drawn
name so leaving a match unfinished keeps the same draw. Older profiles keep
their ID and Elo. The former five levels and the 15-opponent ladder map to
the nearest range by their old opponent ratings.

Training progress is local. Live games use
[separate standings](../../worker/standings.js) in the Worker. Only finished
matches count. The trophy shows the top ten and your rank after joining the
live service. See [ADR 0006](decisions/0006-separate-training-and-live-elo.md).

### Simulating computer opponents

Run the [simulator](../../scripts/simulate.mjs) locally from the repository root.
It uses the same match rules, movement and racket controls as the game. Each
pair plays both sides with the same random seed. The default 50 rounds give
100 matches per pair and 59,500 matches for the full league.

| Command | Result |
| --- | --- |
| `mise run simulate` | Replay the saved opponents and print ratings, wins and shot statistics |
| `mise run simulate --duel Nora,Silas --rounds 100 --seed 724` | Compare two opponents over 200 matches |
| `mise run simulate --train` | Test six combinations of shot speed and positioning per opponent and rate the winners |
| `mise run simulate --train --write` | Train, rate and save the [league](../../src/game/league.json) for the next site build |

Edit [opponents.ts](../../src/game/opponents.ts) to test a new shot selection or
movement algorithm. Five styles favor defense, attack, all-around play,
net shots or counterattacks. Two others mix drops and smashes from a similar
height or alternate long clears and short drops.
Use the same seed to compare changes, then try
another seed to check whether the result holds. Edit the candidate list in the
simulator to change the starting skills and styles, then use `--train`.
Only `--write` changes the saved league. Review and commit it with any changes
to the rules or opponents. These ratings measure relative strength in simulated
matches. See [ADR 0007](decisions/0007-calibrate-computer-opponents-locally.md).

### Optional live matches

For local testing run these commands from the repository root in separate terminals.

```sh
npx wrangler@4.173.1 dev --config worker/wrangler.jsonc --local --var SITE_ORIGIN:http://127.0.0.1:4322 --port 8787
PUBLIC_GAME_SOCKET=ws://127.0.0.1:8787 mise run dev --host 127.0.0.1 --port 4322
```

Open the site at `http://127.0.0.1:4322` in two separate browser profiles. In the first,
start a computer rally. Take the racket in the second. The current point should
finish and both scores should reset to zero for the live match. Closing either
court should end the live connection. For the regular browser suite, leave
`PUBLIC_GAME_FEATURES` and `PUBLIC_GAME_SOCKET` unset and use the preview build.

To enable online play, deploy separately from GitHub Pages with
`npx wrangler@4.173.1 deploy --config worker/wrangler.jsonc` from a Cloudflare
account. The [Worker configuration](../../worker/wrangler.jsonc) allows the production
site origin. Set the GitHub Actions repository variable `PUBLIC_GAME_SOCKET` to the
public Worker URL using `wss://` and rebuild Pages. Keep credentials out of the URL.
To disable matchmaking, remove the variable and rebuild. The Worker has its own
deployment lifecycle. Redeploy it when changing the game protocol or shared physics.

## Contact details

Described in [ADR 0003](decisions/0003-show-contact-details-behind-a-captcha.md).

1. GitHub Actions passes the secrets `CONTACT_EMAIL` and `CONTACT_PHONE` to the build.
   `astro.config.mjs` declares and validates both; both are optional.
2. `ContactReveal.astro` encrypts them and puts the result into `data-contact`. Without any
   details it renders a sentence instead.
3. After the visitor confirms the dialog, the browser finds the key by proof of work,
   decrypts the details, and turns the placeholders into links.

`tests/site.test.mjs` rejects email addresses, phone numbers, and documents in the repository
and, in plain text, in the build. It checks neither image metadata nor Git history.

## Routes

| Route | Source |
| --- | --- |
| `/` | `src/pages/index.astro` |
| `/ueber-uns/`, `/vorstand/`, `/kontakt/` | `src/pages/[slug].astro` |
| `/news/` | `src/pages/news.astro`, not linked in the navigation |
| `/<post>/` | `src/pages/[post].astro` |
| `/404.html` | `src/pages/404.astro` |
| `/category/allgemein/`, `/author/kevin/`, `/anlaesse/`, `/events/` | redirects to `/news/` in `astro.config.mjs` |
| `/robots.txt`, `/sitemap-index.xml` | `src/pages/robots.txt.ts`, `@astrojs/sitemap` |

Internal links start at `/`: the site must be served from the root of its domain. If the
domain changes, change `site` in `astro.config.mjs` and `origin` in `tests/site.test.mjs`.

## Build and deployment

`.mise/config.toml` pins Node.js, and the tasks in `.mise/tasks/` wrap the npm scripts.
[deploy.yml](../../.github/workflows/deploy.yml) runs `mise run check` on every pull request
and push to `main`, and publishes `dist/` from `main`. The domain is set in the Pages settings
of the repository, and its DNS zone is at Infomaniak.
