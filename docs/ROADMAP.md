# Roadmap

Status legend: ☐ not started · ◐ in progress · ☑ done

## ☑ M1 — Map shell (2026-07-05)

Vite + React + TS app; Leaflet map with Esri World Imagery, centered on the IABA
section (`30.43730366645736, -97.66220675345387`); section boundary polygon rendered
from `data/section.geojson` (initial boundary eyeballed from imagery is fine).

**Done when:** `npm run dev` shows satellite imagery of the section with a visible
boundary outline, on desktop and phone-sized viewports.

## ☑ M2 — Grid generator (2026-07-07)

`/editor` dev route places the digitized layout with one similarity transform: anchor
lat/lng, rotation, space width/depth in meters (diagram px→m scale); nudge controls;
GeoJSON export. (Parametric generation was made obsolete by M2.5.)

**Done (2026-07-07):** owner aligned the layout on the map (rotation 137° CW,
1.0 m × 3.0 m spaces) and exported `data/plots.geojson` (671 plots); transform params
kept in the file's metadata. Refit 2027-01-01 to the 2021/2022 aerial photos by
`scripts/place_plots.py`; editor defaults match it.

## ☑ M2.5 — Digitize the layout diagram (2026-07-05)

`scripts/digitize_layout.py` samples every space's fill color from the 4800px render
(lot labels located by color, frames measured from solid borders, partial lots
whitelisted) → `data/reference/layout-spaces.json`: 671 spaces with statuses + pixel
rects. QA overlay verified against the original; zero unclassified cells.
Counts (owner-confirmed statuses, 2026-07-07): 278 unowned / 129 vacant / 100 buried /
64 bohri / 48 other / 30 occupied / 22 unusable.

## ☑ M3 — Plot layer (2026-07-07)

Visitor map renders `plots.geojson` color-coded by status (diagram colors), with an
always-visible legend (status + count) and hover tooltips (ID + status).

**Done:** all seven statuses distinguishable at section zoom; legend matches the data.

## ☑ M4 — Plot detail (2026-07-07)

`#/plot/<id>` routes; detail sidebar (desktop) / bottom sheet (mobile); status badge,
per-status explanation, person info when present, prefilled "Contact IABA" mailto on
**vacant** plots (the community's actual inventory — white "available" spaces turned
out not to be IABA-owned). Contact email is a placeholder pending the real one.

**Done:** clicking any plot flies to it and opens its detail; the URL is shareable
(reload lands on the same plot); a vacant plot's contact link opens a prefilled email.

## ☑ M5 — Person data (2026-07-12; records import replaced the survey)

IABA's internal records workbook (CW.xlsx) supplied what the field survey was for:
`scripts/import_records.py` merges 35 burials (deceased + burial date) and 125
vacant-plot owners into `plots.geojson`, syncs the five post-PDF status changes, and
adds plot 59-D4. Owner-confirmed name corrections live in the script.

**Done:** every occupied plot shows a person, every vacant plot shows its owner, and
the import is re-runnable against future workbook updates. A field walk is now only
needed for validation/photos (stretch, folded into M6+).

## ☑ M6 — Polish & deploy (2026-07-12)

Client-side search over deceased names / owners / plot IDs (pan/zoom to result);
GitHub Pages deployment via Actions (`.github/workflows/deploy.yml`, Vite
`base: "./"`); attribution and "demo data" disclaimers were in place since M3/M4.

**Done (2026-07-12):** live at **https://kashband.github.io/cook-walden-rip/**
($0 hosting). Search finds known plots; deep links like `#/plot/59-D4` load cold.

One-time setup gotcha: the workflow's `GITHUB_TOKEN` can't create the Pages site
(`configure-pages` with `enablement: true` → "Resource not accessible by
integration"), even on a public repo. The site was created once out-of-band
(`gh api repos/<owner>/<repo>/pages -X POST -f build_type=workflow`); after that
the workflow deploys on every push to `main` with no special enablement flag.

## ✕ M7 — Supabase + Cloudflare launch (2026-09-19, superseded 2026-12-20)

Designed (Supabase `plots` table + filtered view, Cloudflare Pages hosting) and then
dropped by the owner: one more service and account to hand off, and free Supabase
projects pause when idle. The scaffolding (`supabase/`, `scripts/export_seed.py`) was
removed; it is preserved on `release/0.1`.

## ◐ M8 — Live on kabrastan.rip (Hostinger) (2026-12-20)

Runbook: `docs/DEPLOY.md`. Admin & records: `docs/ADMIN.md`.

- **Hosting:** Hostinger Premium Web Hosting, regular PHP/HTML site, domain
  `kabrastan.rip` (registered at Hostinger), free SSL.
- **Deploys:** GitHub Action builds and FTP-uploads `dist/` into `public_html` on every
  push to `main`.
- **Records:** `records.json` in a private `data/` folder beside `public_html`, edited at
  `/#/admin` through PHP; deploys never touch it.

**Done when:** `https://kabrastan.rip` serves the map over HTTPS; a merge to `main` is live
within a few minutes; an admin edit shows immediately and survives the next deploy; the
GitHub Pages demo is off and the repo is private.

- [x] Plan rewritten for Hostinger; Supabase scaffolding removed; deploy workflow added
- [ ] Admin panel merged (PR #2)
- [ ] Owner: buy Premium, create the PHP/HTML site, SSL, `data/` folder, FTP account, GitHub secrets
- [ ] First deploy, then claim the admin password immediately
- [ ] Verify an edit survives a deploy
- [ ] Turn off GitHub Pages; make the repo private
- [ ] IABA's okay to publish names/dates; real contact address
