# Online Store (GitHub Pages)

A product catalogue website that runs entirely from one GitHub repository. No server and no database.

- Visitors browse products by category. Products show an optional price and open a contact dialog. Payment methods are informational.
- The owner signs in to edit products, categories, photos, pages, navigation, footer, product display settings, contact links, payment methods, site text and branding.
- A save that changes content creates one Git commit on the live site. GitHub Actions runs the tests and builds and publishes the new version.

## How it works

- Data: `public/content/store.json`. Photos: `public/media/`.
- The admin page signs in with a fine-grained GitHub token and saves by committing to this repository through the GitHub API.
- Only the repository owner can sign in. Collaborators, other users and read-only tokens are refused.

## Setup

1. Create a **public** repository on GitHub and push this project to it.
2. Repository **Settings > Pages > Source: GitHub Actions**.
3. Optional: Settings > Secrets and variables > Actions > new secret `VITE_ADMIN_PATH` with a private address word (default is `admin`; pick something hard to guess). This hides the address only. It is not security. The token is.
4. Wait for the "Deploy" workflow to finish. The site is at `https://<user>.github.io/<repo>/`.
5. Open `https://<user>.github.io/<repo>/<your-admin-path>`. The sign-in page has a link that creates the token. Choose **Only select repositories**, pick this repository, set **Contents: Read and write**, expiry 90 days.
6. In **Site settings**, set the site name and currency. In **Contact links**, replace the sample Instagram username or choose a different primary contact.

Turn on two-factor authentication on your GitHub account and keep the recovery codes.

## Local use

```
npm ci
npm run dev        # http://localhost:5173/<your-admin-path>
npm test           # run tests once: npx vitest --run
npm run build
npm run doctor     # checks files, photos and settings
npm run doctor -- https://<user>.github.io/<repo>/ --token
```

Optional local password for `npm run dev` only: run `npm run local-password`. It stores a one-way hash in `.env`. It does not work on the published site.

Copy `.env.example` to `.env` for local settings. Git ignores `.env` and the private guides in `docs/`.

The doctor prompts for the token without echoing it. Use the live sign-in page to confirm that the token has **Contents: Read and write** on your repository.

After saving in the admin panel, run `git pull` before editing files locally.

## Notes

- A product marked hidden is not shown, but it is still readable in the public `store.json`. Do not store secrets there.
- Keep the repository under about 1 GB. Photos are compressed in the browser before saving.
- Undo any change from the repository's commit history.
- If the token leaks: GitHub > Settings > Developer settings > Fine-grained tokens > delete it, then create a new one.
- GitHub Pages terms can limit commercial use. The build is host-agnostic, so the same `dist` output can be hosted on Cloudflare Pages or similar.

## Updating the guides

When changing an admin screen, address, setup command or deploy step, update this README and the corresponding private guide in `docs/` in the same change. Run `npm test`, `npm run build` and `npm run doctor` to check the documented workflow.
