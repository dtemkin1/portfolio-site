# Diego Temkin's portfolio site

The source for [diegotemkin.com](https://www.diegotemkin.com), an Astro site designed as a station platform. A countdown board lists my work, and a small command prompt lets you get around by typing if you'd like to. Below the board, a live display shows Red Line arrivals at Kendall/MIT, what I'm playing on Spotify, and my WMBR show when it's on air.

## Run it

```sh
pnpm install
pnpm dev      # local site at http://localhost:4321
pnpm test     # tests for the board, prompt, live display, and Worker
pnpm build    # production build in dist/
pnpm fix      # format and lint
```

## Add a project

Add a Markdown file to `src/content/work/`, or use the CMS at `/admin/`. The board lists `now: true` work first, then sorts by `publishDate`, and `draft: true` hides an entry everywhere. Links to a demo or the code go under `links`, each with a `label` and a `url`.

Pushing to `main` deploys to GitHub Pages.

## CMS

`/admin/` runs [Sveltia CMS](https://sveltiacms.app/), set up in `public/admin/config.yml`, with previews in `src/pages/admin/index.astro`. Sign in with **Sign In with Token**, using a fine-grained GitHub token for this repository with Contents and Pull requests set to read and write. Each change opens a pull request, and publishing merges it.

Sveltia is in beta, so the script is limited to patch updates. Read its release notes before raising the version.

## CV

The CV is `src/content/cv/resume.json`, in the [JSON Resume](https://jsonresume.org/schema) format. Its `$schema` line gives VS Code autocomplete and checks as you edit, and the build checks the parts the site shows. Dates are `YYYY-MM`; leave out `endDate` for a current role.

It becomes three things at build time:

- `/cv/`, the page, dated by the file's last commit
- `/cv.json`, the full JSON Resume, with the publications from ORCID added
- `/cv.pdf`, printed from `/cv/` by `src/integrations/cv-pdf.ts` at the end of `astro build`, using the Google Chrome you have installed

A role can link its work page with `"project": "<file name in src/content/work>"`.

After each successful deploy, the `cv-gist` workflow copies the live `/cv.json` into a Gist as `resume.json`, for tools that read JSON Resume from a Gist. It needs the repository variable `CV_GIST_ID` (the Gist's ID) and the secret `GIST_TOKEN` (a token that can edit Gists); without the variable, the step is skipped.

## Publications

Publications and presentations, on the CV and the work pages that cite them, load from the public ORCID record (`PROFILES.orcid` in `src/lib/site.ts`) at build time. Edit them on ORCID; the site rebuilds every morning, or run the deploy from the Actions tab to update sooner. The authors come from each work's BibTeX on ORCID, or from its contributors when it has none. The last works are saved in `.cache/orcid.json`, which the deploy workflow keeps between runs. An unchanged record isn't refetched, and if ORCID can't be reached, the build warns and uses the saved works. It only fails when there are none saved.

To show a publication on a work page, list its BibTeX key from ORCID under `publications` in the work's front matter, or in the CMS:

```yaml
publications:
  - congNbSPolicyCommunication2025
```

A work with no BibTeX on ORCID goes by its ORCID put code. A key that doesn't match a work on ORCID fails the build.

## Notes

The Elsewhere card on the About page lists pages elsewhere that feature me, newest first. Add one in the CMS under Notes, or as a file in `src/content/notes/`:

```yaml
title: "Student spotlight: Diego Temkin"
source: MIT News
date: 2025-12-17
url: https://news.mit.edu/2025/student-spotlight-diego-temkin-1217
note: One optional line shown under it.
project: jtl-k12 # optional, a work page's file name
current: true # optional, also shows it at the top of the home board
```

A note with a `project` also shows on that work page. A `project` that doesn't match a work page fails the build. The card is hidden when there are no notes. Turn `current` off once a note is old news.

## Live display

The site never talks to the MBTA, Spotify, WMBR, Open-Meteo, or GitHub directly. A Cloudflare Worker in `worker/` holds the API keys, caches each source, and serves everything from `https://api.diegotemkin.com/live`. It only answers requests from this site and from localhost.

The station, line, colors, and music toggle are in `LIVE_CONFIG` in `src/lib/live.ts`. The WMBR host name to match is `DJ` in `worker/src/index.ts`.

When a source fails, its rows are left out, and the Worker logs which one and why. Look for `Live feed:` in the Worker's logs in the Cloudflare dashboard, or run `pnpm exec wrangler tail --config worker/wrangler.toml`.

### Run the Worker locally

1. Copy the secrets into `worker/.dev.vars`, which is gitignored:

   ```sh
   MBTA_KEY=...
   SPOTIFY_CLIENT_ID=...
   SPOTIFY_CLIENT_SECRET=...
   GITHUB_TOKEN=...
   ```

2. Get a Spotify refresh token once. Your Spotify app needs the redirect URI `http://127.0.0.1:8888/callback`. The script saves `SPOTIFY_REFRESH_TOKEN` to `worker/.dev.vars`.

   ```sh
   pnpm worker:spotify
   ```

3. Start the Worker, and point the site at it with `PUBLIC_LIVE_API=http://localhost:8787/live` in `.env`:

   ```sh
   pnpm worker:dev
   ```

The MBTA key and GitHub token are optional; without them, the MBTA and GitHub allow fewer requests. The GitHub token needs no permissions, since it only reads public activity. Without the Spotify settings, the music row stays off.

### Deploy the Worker

```sh
pnpm exec wrangler login
pnpm exec wrangler secret put MBTA_KEY --config worker/wrangler.toml
# repeat for SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN, and GITHUB_TOKEN
pnpm worker:deploy
```

After that, pushing a change to `worker/` or `src/lib/live.ts` to `main` deploys the Worker once its checks and tests pass. This needs the repository secrets `CLOUDFLARE_API_TOKEN`, a Cloudflare token made from the "Edit Cloudflare Workers" template, and `CLOUDFLARE_ACCOUNT_ID`. To deploy without a change, run "Deploy the Worker" from the Actions tab.

`pnpm worker:check` type-checks the Worker and its tests.
