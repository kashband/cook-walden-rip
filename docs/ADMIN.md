# Admin panel & plot records

How plot records are stored and edited on the live site (decided with the owner
2026-12-20: data file + PHP login on Hostinger; no Supabase, no Cloudflare).

## The pieces

```
public_html/                 <- the built site (dist/). Deploys replace this folder.
  index.html, assets/ ...
  api/records.php            GET: live records (public view hides owners of non-vacant plots)
  api/auth.php               admin login / logout / first-run password setup
  api/save.php               POST: save one plot's record (admins only)
data/                        <- beside public_html, NOT web-reachable, never touched by deploys
  records.json               the live records (uploaded once by hand, then edited by admins)
  config.json                admin password hash
  backups/                   a dated copy of records.json before every save (newest 500 kept)
  changes.log                one line per save: time, plot, before, after, IP
```

- **Plot shapes** stay in `data/plots.geojson` in the repo (they never change). The map
  joins the fetched records onto them by plot `id`.
- **No names ship with the site** (decided 2026-12-23). `data/plots.geojson` carries
  only geometry and status. If the API can't be reached (plain `npm run dev`, the GitHub
  Pages demo) the map shows colours by status and says names aren't available.
- **Reference copy:** `private/records.json` in the repo folder is git-ignored. It's the
  starting copy that `scripts/import_records.py` writes from CW.xlsx, together with
  `private/import-corrections.json`. The owner keeps it; a copy is in the project files.
- Once the site is live, **`data/records.json` on the server is the source of truth**.
  Never re-upload the reference copy over it, or admin edits are lost.

## First-time setup on Hostinger

1. In File Manager, open the folder that holds `public_html` (on Hostinger
   `domains/kabrastan.rip/`). Create a folder named `data` next to `public_html`.
2. Upload `records.json` (the reference copy) into that `data` folder.
3. Upload the built site (`dist/` contents, including `api/` and `api/.htaccess`) into
   `public_html`.
4. Right away, open `https://kabrastan.rip/#/admin` and set the password (below).

## Using it

1. Go to `https://<site>/#/admin`.
2. **First time only:** the page asks you to set the admin password (10+ characters).
   Do this right after the first deploy, since until then anyone could set it. To reset
   a forgotten password, delete `data/config.json` in Hostinger's File Manager and set a
   new one.
3. Log in, click a plot (or search a name / plot ID), change the fields, press **Save**.
   Visitors see the change the next time they load the map.

Owner names are public only on **vacant** plots; on any other status the API strips the
owner before it reaches visitors. Never add internal notes to records: they'd be public.

## Undoing a mistake

Open Hostinger **File Manager → data/backups/**, find the copy from just before the bad
save (file names are UTC timestamps; `changes.log` says which save did what), and copy it
over `data/records.json`.

## Running it locally

```
npm run dev:api   # PHP API on :8080, storing data in .dev-data/ (git-ignored),
                  # seeded on first run from private/records.json
npm run dev       # Vite on :5173, proxies /api to :8080
```
Then open `http://localhost:5173/#/admin`. Needs PHP 8 installed locally, and
`private/records.json` for names (without it the map shows statuses only).

## Security notes

- Password is stored as a bcrypt hash; sessions are HTTP-only, SameSite=Strict cookies
  (Secure over HTTPS); every write needs a per-session CSRF token.
- 10 wrong passwords from one IP lock logins from that IP for 15 minutes.
- One shared admin password for now. Per-person accounts can come with the database.

## Moving to a database later

Hostinger plans include MySQL. Only `load_records()` and `save_record()` in
`public/api/_lib.php` need rewriting; the map, admin page and API URLs stay the same.
