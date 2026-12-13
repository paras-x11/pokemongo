# Online Store (GitHub Pages)

A product catalogue website that runs entirely from one GitHub repository. No server and no database.

- Visitors browse products by category. A product shows a price or an "Inquire" button, and both open a dialog with your contact links (Instagram first).
- The owner signs in to a hidden admin page to add or edit categories, products, photos, contact links and the site name.
- Every admin save is one Git commit. GitHub Actions then republishes the site (about 2 minutes).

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
6. Sign in, open Site settings and set the site name and your Instagram username.

Turn on two-factor authentication on your GitHub account and keep the recovery codes.

## Local use

```
npm install
npm run dev        # http://localhost:5173/<your-admin-path>
npm test           # run tests once: npx vitest --run
npm run build
npm run doctor     # checks files, photos and settings
npm run doctor -- https://<user>.github.io/<repo>/ --token <token>
```

Optional local password for `npm run dev` only: run `npm run local-password`. It stores a one-way hash in `.env`. It does not work on the published site.

Copy `.env.example` to `.env` for local settings. `.env` is never committed.

After saving in the admin panel, run `git pull` before editing files locally.

## Notes

- A product marked hidden is not shown, but it is still readable in the public `store.json`. Do not store secrets there.
- Keep the repository under about 1 GB. Photos are compressed in the browser before saving.
- Undo any change from the repository's commit history.
- If the token leaks: GitHub > Settings > Developer settings > Fine-grained tokens > delete it, then create a new one.
- GitHub Pages terms can limit commercial use. The build is host-agnostic, so the same `dist` output can be hosted on Cloudflare Pages or similar.
