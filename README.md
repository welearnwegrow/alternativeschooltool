# Alternative School Tool

A public web tool where schools place themselves on the conventional-to-alternative spectrum, practice by practice. It uses the framework from Jacob (2020), an expansion of Raywid's continuum.

Anyone with the link can:
- **see** every school, its place on the spectrum, and every rating
- **add a school** (name, place, year, board, founding philosophy, plus a private email)
- **add a rating for a school**: a role (founder or administrator, facilitator or teacher, parent, student, or other), an optional name or initials, 1–4 on nine practices, the management model, and optional examples

No sign-in is needed.
- **Ratings:** the browser remembers each rating, and the person also gets a private edit link. Anyone with that link can change or remove the rating.
- **School details:** only the person who added a school can edit its details. They do this by typing the same email again (case doesn't matter). After 8 wrong tries, editing is locked for an hour.
- **Privacy:** emails and edit links are never shown publicly.

Where it runs:
- **Site:** GitHub Pages, at `https://welearnwegrow.github.io/alternativeschooltool/`, published from `public/` by `.github/workflows/pages.yml` on every push. The admin page is `…/alternativeschooltool/admin.html`.
- **Go-between:** a Cloudflare Worker, `alternativeschooltool`, that holds the Notion key and checks every request. The site's address for it is in `public/config.js`.
- **Data:** two Notion databases, Schools and Ratings. The Worker re-reads them at most once a minute, so edits made directly in Notion show on the site within about a minute.

Admin, either in Notion or on the admin page:
- tick **Hidden** to hide a school or rating from the site
- edit any field
- change a rating's **School** to move it (this is how you merge duplicates)
- use Notion's export for a CSV. The admin page offers merge, hide, delete and CSV too.

Don't edit the **ID** or **Edit key** columns in Notion. The site depends on them.

## Setup

1. **GitHub:** repo Settings → Pages → Source: **GitHub Actions**.
2. **Notion:** in each database, ••• → Connections → add the **alternativeschooltool** connection.
3. **Cloudflare:** Workers & Pages → Import a repository → `welearnwegrow/alternativeschooltool` → Save and Deploy. Then Settings → Variables and Secrets → add these Secrets:
   - `NOTION_TOKEN`: the connection's internal integration secret
   - `ADMIN_KEY`: the admin page password

   The database IDs and the allowed site address are already in `wrangler.toml`.
4. **Check:** if the Worker's address isn't `alternativeschooltool.jayajohnyramchandani.workers.dev`, put the real one in `public/config.js` and push.

Every push redeploys both the site and the Worker.

## Changing the wording

Practices, bands, roles, management models and the citation are in `public/framework.js`. Page text is in `public/app.js` and `public/index.html`. The look is in `public/style.css`.

## Local testing

```bash
npm install
# .dev.vars: ADMIN_KEY=..., NOTION_TOKEN=..., and optionally NOTION_API_BASE to point at a test server
npx wrangler dev
```

## Preview for review

`node scripts/build-preview.mjs` writes `preview/dist/index.html`. That page runs the real site code against an in-browser register with invented sample schools, so it can be reviewed as a claude.ai artifact. The admin password there is `preview`.

## Files

- `src/logic.js`: all rules: validation, the email check, edit links, admin actions, and what the public may see. The Worker and the preview both use it.
- `src/worker.js`: the Worker: it keeps one copy of the register, saves changes one at a time, checks the admin password, allows only the GitHub Pages site to call it, and limits each connection to 80 changes per 10 minutes.
- `src/notion.js`: maps schools and ratings to the Notion columns. The column names must match.
- `public/`: the site (`index.html`, `admin.html`, `app.js`, `api.js`, `framework.js`, `style.css`).

## Limits worth knowing

- **Unchecked ratings:** nothing checks who is rating. Anyone can say they are a parent at any school. Hidden entries, the split-views flag and the admin page are the only checks.
- **The email check is weak:** anyone who knows the email given when a school was added can edit that school's details.
- **Rough bands:** a school's band is its average rating rounded to the nearest band. Jacob classified schools qualitatively, so the band is only a guide.

## Source

Jacob, E. (2020). *Educational process, learning experiences and management model: A qualitative analysis of alternative schools in India* [Doctoral dissertation, University of Kerala].
