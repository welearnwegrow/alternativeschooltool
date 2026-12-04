# Alternative School Tool

A public web tool where schools place themselves on the conventional-to-alternative spectrum, practice by practice. It uses the framework from Jacob (2019), an expansion of Raywid's continuum.

Anyone with the link can:
- **see** every school, its place on the spectrum, and every rating
- **add a school** (name, place, year, board, founding philosophy, plus a private email)
- **add a rating for a school**: a role (founder or administrator, facilitator or teacher, parent, student, or other), an optional name or initials, 1–4 on nine practices, the management model, and optional examples

No sign-in is needed.
- **Ratings:** the browser remembers each rating, and the person also gets a private edit link. Anyone with that link can change or remove the rating.
- **School details:** only the person who added a school can edit its details. They do this by typing the same email again (case doesn't matter). After 8 wrong tries, editing is locked for an hour.
- **Privacy:** emails and edit links are never shown publicly.

Pages:
- `/`: the public site
- `/admin`: the admin page, which asks for the admin password. On it you can hide or unhide schools and ratings, delete ratings, edit any school (including its email), merge duplicate schools, and download or copy CSVs of schools and ratings.

## Deploying (Cloudflare, free plan)

1. In the Cloudflare dashboard: **Workers & Pages → Create → Import a repository →** pick `welearnwegrow/alternativeschooltool` → **Save and Deploy**. The default deploy command (`npx wrangler deploy`) is right.
2. Then go to **Settings → Variables and Secrets → Add →** type **Secret**, name `ADMIN_KEY`, and enter a password only you know → **Deploy**.
3. Every push to `main` redeploys in about a minute.

The data is kept in one Durable Object called "main". Redeploying keeps it.

## Changing the wording

Practices, bands, roles, management models and the citation are in `public/framework.js`. Page text is in `public/app.js` and `public/index.html`. The look is in `public/style.css`.

## Local testing

```bash
npm install
echo "ADMIN_KEY=anything" > .dev.vars
npx wrangler dev
```

## Preview for review

`node scripts/build-preview.mjs` writes `preview/dist/index.html`. That page runs the real site code against an in-browser register with invented sample schools, so it can be reviewed as a claude.ai artifact. The admin password there is `preview`.

## Files

- `src/logic.js`: all rules: validation, the email check, edit links, admin actions, and what the public may see. The Worker and the preview both use it.
- `src/worker.js`: the Worker, storage, the admin-password check, and a limit of 80 changes per connection every 10 minutes.
- `public/`: the site (`index.html`, `admin.html`, `app.js`, `api.js`, `framework.js`, `style.css`).

## Limits worth knowing

- **Unchecked ratings:** nothing checks who is rating. Anyone can say they are a parent at any school. Hidden entries, the split-views flag and the admin page are the only checks.
- **The email check is weak:** anyone who knows the email given when a school was added can edit that school's details.
- **Rough bands:** a school's band is its average rating rounded to the nearest band. Jacob classified schools qualitatively, so the band is only a guide.

## Source

Jacob, E. (2019). *Educational process, learning experience and management model* [Doctoral dissertation, University of Kerala].
