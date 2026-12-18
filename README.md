# bc-menzingen.github.io

The website of the Badmintonclub Menzingen: a static [Astro](https://astro.build) site
in German, published on GitHub Pages at <https://bcmenzingen.ch/>.

It is a rebuild of the former WordPress site from its last working captures in
the [Wayback Machine](https://web.archive.org/web/20240618234847/https://www.bcmenzingen.ch/).

## Run it locally

With [mise](https://mise.jdx.dev):

```sh
mise install && mise run install
cp .env.example .env
mise run dev    # http://localhost:4321
```

This starts Astro and the local badminton Worker with all game features enabled.
To keep shared shuttles and training but disable matchmaking, run

```sh
mise run dev --features shuttle-clicks,racket,computer-game
```

Use `--features none` to hide the game. See the [feature list](docs/architecture/README.md#feature-switches)
for prerequisites. Ctrl+C stops both servers.

## Editing content

All texts are Markdown files with YAML frontmatter; schemas are in `src/content.config.ts`.

- `src/content/pages/`: the pages. The file name is the URL.
- `src/content/news/`: the news posts. `title` and `date` are required.
- `src/content/shared/site.md`: navigation, training times, sponsors, and labels.
  The training times are also mentioned in `src/content/pages/ueber-uns.md`.
- `src/assets/`: images, scaled and converted at build time.

## Contact details behind a captcha

Email addresses and phone numbers must never be committed. The Kontakt page gets them from
two optional GitHub Actions secrets (Settings → Secrets and variables → Actions):

```sh
gh secret set CONTACT_EMAIL
gh secret set CONTACT_PHONE   # international format, starting with +
```

Both commands prompt for the value. Rerun the workflow after changing one. The page offers
only what is set; with neither, it invites visitors to a training instead.

The build publishes the details encrypted. After a visitor confirms a dialog, the browser
solves an [ALTCHA](https://altcha.org/) proof of work that yields the key. This needs no
server, sets no cookies, and sends nothing to third parties. It stops simple scrapers, but
not a bot that runs a real browser and completes the dialog.

`mise run test` fails if an email address or phone number is in the repository or, in plain
text, in the build.

## Reset shared shuttles

Open `/shuttle-reset/` and enter the reset password to remove the current shuttles
for everyone. The page is unlisted. New clicks still drop shuttles.

In **Settings → Secrets and variables → Actions**, configure the following for
the badminton Worker in the `bcmenzingen` Cloudflare account.

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `SHUTTLE_RESET_PASSWORD` | A long, unique password from a password manager |
| Secret | `CLOUDFLARE_API_TOKEN` | A token scoped to deploy Workers in `bcmenzingen` only |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | The account ID of `bcmenzingen` |
| Variable | `PUBLIC_GAME_SOCKET` | `wss://bc-menzingen-badminton.bc-menzingen-website.workers.dev` |
| Variable | `PUBLIC_GAME_FEATURES` | Include `shuttle-clicks` |

Push to `main` or run **Build and deploy** on `main` after changing the password.
The Worker job sends the password to Cloudflare as a Worker secret before
GitHub Pages publishes the site. The static site build never receives it.
Keep the Cloudflare credentials configured when
removing the password and run the workflow again to disable resets.
See [shared shuttles](docs/architecture/README.md#resetting-shared-shuttles)
for local testing.

## Migration notes

- The page texts are those of the newest working capture of each page (September 2023 to
  June 2024). Later captures only show an error.
- Text, colors, logo, images, and layout are kept. WordPress, its theme, and plugins are gone.
- The Kontakt form is gone, because it needs a server.
- The invitation to the general meeting of 2019 (PDF) is not published, as it contains a
  personal email address. A local copy belongs in `archive/`, which Git ignores.
- Not recoverable: the photo on "Über uns", and the photo album linked as "Fotos" (404).
- The sponsor logo of Kevin Horat has no link, as its domain now shows a hosting provider.
- `/news/` and the posts keep their URLs; as before, the navigation does not link them.
- The empty pages `/anlaesse/` and `/events/`, and the WordPress archives
  `/category/allgemein/` and `/author/kevin/`, redirect to `/news/`.

## Documentation

- [CONTRIBUTING.md](CONTRIBUTING.md): how to build, check, and submit changes.
- [AGENTS.md](AGENTS.md): instructions for AI coding agents.
- [Architecture](docs/architecture/README.md) and [decisions](docs/architecture/decisions/README.md).
