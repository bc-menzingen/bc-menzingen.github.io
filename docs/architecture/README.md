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
| `src/content/pages/` | One file per page. The file name is the URL. `startseite`, `news`, `404`, and `shuttle-reset` have their own template |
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
| `src/components/GamePreference.astro` | Checkbox for placing shuttles in the Impressum |
| `src/components/GamePrivacy.astro` | Game disclosures for the enabled features on the Impressum page |
| `src/styles/global.css` | All styles; colors and geometry follow the former theme |

Scripts handle the menu, contact details and optional badminton game. Without
JavaScript the menu stays open. The submenu is always visible on narrow and touch screens,
and drops down on hover or focus otherwise.

## Badminton

When shuttle clicks are enabled, [Badminton.astro](../../src/components/Badminton.astro)
adds an initially hidden overlay to every page except the reset form and
[Impressum](../../src/content/pages/impressum.md). The footer links to the
Impressum, where visitors can change their preference without opening a game connection.
Without JavaScript the overlay and switch stay hidden.
Unchecking “Shuttles mit meinen Klicks platzieren” saves `badminton-off` in
local storage. [Practice checks the setting](../../src/game/dropPreference.ts)
on each drop. It stops new drops from clicks and taps immediately, including
with the racket equipped. The board stays connected and visible. Intentional
swings and matches still work. See [ADR 0010](decisions/0010-give-visitors-control-over-shuttles.md).
The default build omits the overlay and opens no game connections.
See [ADR 0005](decisions/0005-keep-live-badminton-optional.md).

- [Practice](../../src/game/practice.ts) leaves a shuttle at each click or tap.
  With a game endpoint configured, visitors on all game-enabled pages share the same
  shuttles. Without one, shuttles stay in the tab.
  Pick up the racket to drag through shuttles. Each stroke hits at most one,
  the first in its path. The [strike](../../src/game/strike.ts) uses the swing,
  shots and flight of a match. An invisible floor lies a fifth of the page below
  the shuttle, or 5% above the bottom edge for low shuttles. A hard swing
  sends the shuttle out at the side. After a soft one it lands on the floor and
  stays there for the next stroke. Crossing the whole page takes two.
  The tenth successful swing unlocks the robot for the rest of the tab session.
  Take the racket again or press Escape to resume normal touch scrolling.
- [Court](../../src/game/court.ts) opens a modal match over a local
  [illustration of the Menzingen hills](../../src/assets/menzingen.webp).
  The browser loads the illustration lazily as an image behind the SVG court.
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
  for live matches. After a live match both players stay connected and can join the
  queue again from the court, so two players alone meet for a rematch. The Worker
  tells a player when the latest opponent leaves. Idle and waiting connections
  can hibernate. A pair has 30 seconds to signal readiness. The Worker sends
  both players the same match state 30 times a second.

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

For local development, `mise run dev` enables all four features. Pass
`--features shuttle-clicks,racket,computer-game` to omit matchmaking or
`--features none` to disable the game. The task sets the same features on
Astro and the [local Worker](#optional-live-matches).

For builds and standalone `npm run dev`, set `PUBLIC_GAME_FEATURES` in the local
`.env` or as a GitHub Actions repository variable. Restart development or
rebuild Pages to apply the change. The
[feature list](../../src/game/features.ts) enables only the tags you list, subject
to their prerequisites. Leave the variable unset or blank, or use `none`, to
disable everything even when `PUBLIC_GAME_SOCKET` is configured.

| Tag | Enables | Requires |
| --- | --- | --- |
| `shuttle-clicks` | Click or tap to drop shuttles | — |
| `racket` | Pick up a racket and swipe | `shuttle-clicks` |
| `computer-game` | Unlock training after ten successful swings | Both previous tags |
| `multiplayer-game` | Live matches and shared Elo | `shuttle-clicks`, `racket` and `PUBLIC_GAME_SOCKET` |

The first release uses `PUBLIC_GAME_FEATURES=shuttle-clicks` in GitHub Actions
and [the Worker configuration](../../worker/cloudflare.config.ts). The Worker accepts drops, ignores hits
and closes matchmaking to direct connections. The site and Worker deploy separately.
To enable shared hits or live matches later, enable the corresponding tags on the
Worker and redeploy it before changing the site flags. Computer training runs locally.

For example, this enables shuttles, swiping and training without matchmaking.
Leave `PUBLIC_GAME_SOCKET` unset to keep the shuttles local as well.

```sh
PUBLIC_GAME_FEATURES=shuttle-clicks,racket,computer-game
```

To enable everything, configure the [Worker](#optional-live-matches) and set

```sh
PUBLIC_GAME_FEATURES=shuttle-clicks,racket,computer-game,multiplayer-game
```

### Shared shuttles

With `shuttle-clicks` and `PUBLIC_GAME_SOCKET`, every page with the overlay connects to
`/shuttles` on the Worker, including when `multiplayer-game` is disabled.
The [shuttle board](../../worker/shuttles.js) keeps up to 200 unhit shuttles
across visits. Each [connection](../../src/game/socket.ts) starts with the
current set. Drops use whole viewport percentages so shuttles appear at
corresponding positions on different screens. A hit sends the shuttle flying
for everyone. The Worker and every browser compute the same landing from the
swing, in percentages of the page. The Worker ignores a hit on a shuttle that
has moved in the meantime. Only the visitor swinging the racket earns progress.

A stroke costs the Worker one incoming message and one SQL statement. The
object sets no timers for the flight and hibernates between messages. Each
connection may send 40 changes at once, then ten per second. Waking the object
reads the whole board. See
[ADR 0012](decisions/0012-land-soft-hits-on-the-page.md).

On the first drop, the browser chooses a band color, preferring one missing
from the visible board, and saves it in local storage under `badminton-band-v1`.
The Worker validates the color against the shared palette and stores it with
the shuttle. Older shuttles and the match shuttle retain the blue band.
Colors can repeat. They can also help visitors group clicks across pages.

Cloudflare receives connection metadata on page load when sharing is active. Other visitors can
see drops from ordinary clicks, including navigation. The shuttle messages
omit player IDs, page URLs and clicked elements. See
[ADR 0008](decisions/0008-share-shuttles-across-visitors.md).

### Resetting shared shuttles

The [reset form](../../src/pages/shuttle-reset.astro) at `/shuttle-reset/` has
no navigation link, sitemap entry or game overlay. It requests `noindex`.
The form is disabled without a shared board. It posts the password in the
request body to `/shuttles/reset` over HTTPS on the configured Worker host
(HTTP only for local testing on `127.0.0.1`).

The [Worker](../../worker/index.js) checks the site origin and feature flag.
The [reset handler](../../worker/reset.js) limits attempts by IP to about
five per minute per Cloudflare location and checks the Worker secret.
Success clears SQLite and memory, then sends an empty snapshot to all
connected pages. Disconnected pages catch up on reconnect. Training progress,
matches, standings and tab-only shuttles are independent of the shared board.
See [ADR 0009](decisions/0009-authorize-shuttle-resets-in-the-worker.md).

For a local check, run `mise run dev`. Drop shuttles and
open `http://localhost:4321/shuttle-reset/` in a third tab. A wrong password
should leave both pages unchanged. Enter `dummy-reset` and check that both
pages clear immediately, stay empty on reload and still accept new clicks.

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

Run `mise run dev` from the repository root. The [dev task](../../.mise/tasks/dev)
starts Astro and runs `cf dev` locally on `ws://127.0.0.1:8787`. It overrides
`PUBLIC_GAME_FEATURES` and `PUBLIC_GAME_SOCKET` for development only.
Use the exact site origin because the Worker checks it. To choose a different
port, run `mise run dev --port 4322`. Ctrl+C stops both servers.

With the default settings, open `http://localhost:4321` in two browser profiles on different pages.
Drop a shuttle in the first and reload the second. Both should show the
same shuttle. Drop another in the second profile. Check that both profiles
see the same colors after reloading, and that only the bands differ. Hit the
first shuttle in the second profile and check that both see the flight.
Only the second should gain a swing. Put the racket away.

In the first profile, start a computer rally. Take the racket in the second. The current point should
finish and both scores should reset to zero for the live match. Closing either
court should end the live match. The shuttle connection stays open.

Let a live match finish by missing five serves. Both courts should offer ↻. After
the first click that court waits for an opponent. After the second a new match
starts at zero for both. Closing a waiting court leaves the queue. Close one court
during a match, on the result and while the other waits. The other court should
say that the opponent has left.
For the regular browser suite, leave `PUBLIC_GAME_SOCKET` unset. Use the
default build to check that badminton stays off, build with
`PUBLIC_GAME_FEATURES=shuttle-clicks` to check the first release, or rebuild with
`PUBLIC_GAME_FEATURES=shuttle-clicks,racket,computer-game` to check training.

To share shuttles, [configure the deployment](../../README.md#reset-shared-shuttles)
in GitHub Actions. Keep the account ID, token and public endpoint together
on the `bcmenzingen` account. If you need to deploy manually, explicitly
select the same account as the workflow. Sign in with `npx cf auth login` from
`worker/` using the installed CLI, or provide a scoped API token. Run the
following from the repository root for an existing Worker with its reset
secret already configured.

```sh
npm run build --prefix worker &&
  account=$(gh variable get CLOUDFLARE_ACCOUNT_ID) &&
  CLOUDFLARE_ACCOUNT_ID="${account:?Missing account ID}" \
    npm run deploy --prefix worker
```

The [Worker configuration](../../worker/cloudflare.config.ts) allows the production
site origin. Set the GitHub Actions repository variable `PUBLIC_GAME_SOCKET` to the
public Worker URL using `wss://`, include `shuttle-clicks` in
`PUBLIC_GAME_FEATURES` and rebuild Pages. Keep credentials out of the URL.
Use the root URL, as the browser selects the shuttle path. To disable matchmaking
while sharing shuttles, omit `multiplayer-game` from the explicit feature list.
To turn off both connections, remove the endpoint and rebuild. Redeploy the
Worker before publishing changes to the protocol, storage or shared physics.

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
| `/impressum/` | `src/pages/[slug].astro`, with the privacy notice and drop preference, without the game overlay |
| `/news/` | `src/pages/news.astro`, not linked in the navigation |
| `/shuttle-reset/` | `src/pages/shuttle-reset.astro`, unlisted administration page |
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

A separate job builds the Worker with `cf build` and checks the output with
`cf deploy --prebuilt --dry-run` on pull requests and on `main`. The
[Worker package](../../worker/package.json) pins the Cloudflare CLI and the
Wrangler bundler separately from Astro. The Worker accesses its SQLite
Durable Objects through `ctx.exports.Court` and `ctx.exports.Shuttles`.
See [ADR 0011](decisions/0011-build-the-worker-with-cf.md).

On `main`, the job deploys the same output with `cf deploy --prebuilt` using the
[GitHub Actions settings](../../README.md#reset-shared-shuttles). GitHub
Pages waits for that job to succeed. The job skips
deployment when both the token and the password are absent. The job passes
the password to `cf` in a temporary JSON secrets file outside the site,
including an empty value to disable resets when the password is removed.
Removing the deployment credentials leaves the deployed Worker unchanged.
