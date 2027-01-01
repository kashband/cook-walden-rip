# Cook-Walden IABA Cemetery Map

Interactive map of the IABA-owned (Shia mosque) section of Cook-Walden Capital Parks
cemetery, modeled on Chronicle's `.rip` cemetery maps (reference: https://map.chronicle.rip/HIC —
plot polygons over aerial imagery, color-coded by status, click a plot for details).

## Purpose & audience

A **pitch demo for IABA leadership** — a working proof of concept, not production software.
Fake/partial data is acceptable; visual credibility matters. Hosting cost stays minimal:
one Hostinger shared plan (static build + a few PHP files), no paid services beyond it.

## Key facts

- Cemetery: Cook-Walden Capital Parks, 14501 N Interstate Hwy 35, Pflugerville, TX 78660
- IABA owns **only one section** of the cemetery — only that section is mapped
- Section center coordinates: `30.43730366645736, -97.66220675345387`
- **Official layout diagram in hand** (2026-07-05): `data/reference/IABA-Layout.pdf`
  (+ rendered PNG). 52 lots (01–36, 47–62; 37–46 don't exist) of up to 16 spaces each
  (A1–A4/B1–B4 over C1–C4/D1–D4, 8 wide × 2 deep), color-coded by status. **Digitized**
  to `data/reference/layout-spaces.json` (672 spaces, statuses + pixel geometry) by
  `scripts/digitize_layout.py`, then **placed on the ground by the owner** (2026-07-07:
  rotation 137° CW, 1.0 m × 3.0 m spaces) → `data/plots.geojson`;
  refit to the aerial photos 2027-01-01, see "Placement" below.
- **IABA records workbook in hand** (2026-07-12): `CW.xlsx` (kept OUT of the repo —
  internal doc; lives in the owner's Downloads). Sheets: `All` (159 member-owned
  spaces: owner, used flag, burial date, deceased), `Burials` (35 burials), plus the
  colored grid sheets the PDF was exported from. Space IDs use `4A-2` = our `04-A2`.
  It post-dates the PDF: 4 vacant→used changes + burial `59-D4` in dashed lot 59
  (see `COLOR_OVERRIDES` in the digitizer). Merged into `data/plots.geojson` by
  `scripts/import_records.py` (re-runnable; name corrections inside).

## Locked decisions (2026-07-05, with project owner)

- **Static site, no backend, no auth.** Plot data lives in flat files in the repo;
  updates are file edits.
- **Geo-accurate map:** Leaflet over Esri World Imagery satellite tiles; plots are
  GeoJSON polygons at real lat/lng. (Google tiles are license-prohibited for this use.)
- **Grid authoring:** a dev-only in-app grid generator/editor (`/editor` route) that
  parametrically generates the plot grid and exports GeoJSON — never hand-draw plots.
- **Labeling (updated 2026-07-05):** the real IABA scheme from the layout diagram —
  lot number + space code, plot ID format `"14-B3"` (lot 14, space B3). The earlier
  `A-1` placeholder scheme is obsolete.
- **Purchase flow (updated 2026-07-12):** there is currently **nothing for sale** —
  every vacant (light blue) space is deeded to a community member, and white spaces
  are NOT IABA-owned. Vacant plots display their **owner's name** (approved by owner
  2026-07-12) plus a "Contact IABA" mailto so interested buyers can be connected with
  the owner. Direct-purchase UX only becomes relevant if IABA expands the section.
  Contact email is a placeholder (`src/config.ts`) until IABA provides the real one.

## Admin & records (decided 2026-12-20, supersedes the Supabase/Cloudflare plan below)

Site moves to Hostinger (domain `kabrastan.rip`); no Supabase, no Cloudflare. Records live
in `data/records.json` **beside** `public_html` on the server (never in the deploy), read
and written only through the PHP API in `public/api/`; `/#/admin` is a password login +
click-a-plot edit form. Plot geometry stays static in the repo. Details: `docs/ADMIN.md`.
**No names in anything committed or shipped** (2026-12-23): `data/plots.geojson` holds
geometry + status only; the full records' reference copy is the git-ignored
`private/records.json` (written by `scripts/import_records.py`). Supabase scaffolding removed.

## Going live (decided 2026-09-19; superseded for hosting & data, see above)

Moving from the public GitHub Pages demo to a real, private-code, admin-editable site.
Runbook: `docs/DEPLOY.md`.

- **Host (updated 2026-12-20):** Hostinger **Premium Web Hosting**, a regular PHP/HTML
  site (not Hostinger's "Web App", which overwrites the site folder every deploy) on the
  domain `kabrastan.rip`, registered at Hostinger. Free auto-renewed SSL. Cloudflare and
  Supabase are both dropped; the M7 Supabase scaffolding was removed.
- **Deploys:** `.github/workflows/deploy.yml` builds on every push to `main` and FTP-uploads
  `dist/` (incl. `api/*.php` + `.htaccess`) into `public_html`. FTP login lives in repo
  secrets `FTP_SERVER`/`FTP_USERNAME`/`FTP_PASSWORD`; the FTP account is rooted at
  `public_html`. No secrets = the workflow skips. The repo can go private.
- **Records live on the server, not in the deploy:** `data/` beside `public_html` holds
  `records.json`, backups and the admin password hash; deploys never write there. See
  `docs/ADMIN.md`.
- **Geometry stays static & public:** plot polygons aren't sensitive and never change, so
  they remain a repo file the client joins to the fetched records by `id`. Digitizing/
  placement stays a dev-only task; admins only ever edit records.

## Stack

Vite + React + TypeScript · Leaflet (`react-leaflet`) · `@turf/turf` for grid math ·
hash routing (`#/plot/A-12`) so plot pages work on a static host.

## Data model

`data/plots.geojson` — FeatureCollection of plot polygons. Feature properties (owner and
person now live only in the records file, `{updated, records: {id: {status, owner?,
person?}}}`, never in this file):

```
id: "14-B3"         // real IABA scheme: lot number + space code
lot: 14, space: "B3"
status: "buried" | "occupied" | "vacant" | "unowned" | "bohri" | "other" | "unusable"
                    // owner-confirmed (2026-07-07): red=buried (not IABA) ·
                    // darkblue=occupied (IABA community, needs person labels) ·
                    // lightblue=vacant (open for IABA community → contact link) ·
                    // white=unowned (likely cemetery-available, not IABA's) ·
                    // gray=bohri (adjacent community) · darkgray=other community
                    // (unconfirmed) · green=tree/bench/obstacle
color: "red" | ...  // original diagram color, kept alongside status
owner?: "LAST, First"           // deed holder — published on VACANT plots only
person?: { name, burial? }      // deceased + ISO burial date, on occupied/buried
photos?: string[]   // future: marker photos from survey
```

Visitor view (approved by owner 2026-12-23): the public map collapses the seven statuses
into three groups (`src/groups.ts`): **IABA burial** (has a person, or occupied) in deep navy,
**Reserved by an IABA family** (vacant) in light blue, and **Not part of IABA** (everything
else) as a faint outline. `#/names` lists every person. Admin keeps the seven original colours.

Tapping and zooming (owner feedback 2027-01-01): **one tap opens a grave's details and the
map stays where it is** (it moves only if the grave is hidden or, on phones, under 16 px
wide). No section-then-space step, no space codes, one clean outline; lot numbers are small
and plain, only when zoomed in (`LOT_NUMBERS` in `src/config.ts`), and faded graves do
nothing (`FADED_TAPPABLE`). Scroll zoom is proportional and eased (`src/smoothZoom.ts`).
The plan's view lives outside React so moving the map never rebuilds its shapes.

Plan drawing (approved by owner 2026-12-23): the **default** visitor view is an upright
drawing of the official layout (`src/PlanMap.tsx`, geometry in `src/planLayout.ts`), with the
**paved road and the hedges as orientation landmarks**. "Aerial photo" (the Leaflet map) is the
second view; the choice is remembered per browser. Colours come only from `src/groups.ts`.

Placement (refit 2027-01-01, at the owner's request): the graves are fitted to the markers
visible in the public 2021 and 2022 aerial photos, not hand-sized: 134.9° CW, 1.01 m × 2.72 m
spaces (lots 47–62 are 1.075 m wide). Parameters live in `scripts/place_plots.py` →
`data/plots.geojson`, mirrored in `src/layout.ts` (`place_plots.py --check` compares them).
The plan is **to scale** and uses the same placement, so plan and photo always agree.
Road and hedges are traced from the 2021 photo by `scripts/trace_landmarks.py` →
`data/landmarks.json` (lng/lat). The hedge's south-west arm was replanted around 2020: it now
runs **outside lots 47–61**, not in the narrow gap beside lots 48–58 (a few trees remain there,
the layout's green cells); the bottom arm has an opening near lots 27/32.

Map direction (**prototype 2027-01-01, owner still choosing**): `ORIENTATIONS` in
`src/planLayout.ts` holds north up (I-35 on the left, the default for now) and south up (I-35 on
the right, woods on the left). The aerial photo is drawn by `PlanMap` too, so both views turn
together; Leaflet is left only in `/editor`. I-35 is a marker at the screen edge
(`src/HighwayAnchor.tsx`), not to scale; `src/OverviewMap.tsx` is the whole cemetery from
OpenStreetMap-derived data (`data/overview.json`, keep the credit). `VITE_PREVIEW=1` adds the
switch between directions.

Privacy scope (owner-approved 2026-07-12): deceased names + burial dates are public;
owner names are public on vacant plots only. The workbook's Notes column (Deeded/AB/
anecdotes) is internal — never export it.

## Docs

- `docs/ADMIN.md` — records storage, admin login/edit, backups, local API dev
- `docs/DESIGN.md` — architecture, imagery/licensing, grid-generator UX, plot detail spec
- `docs/ROADMAP.md` — milestones M1–M6 with acceptance criteria; check here for current phase
- `docs/OPEN-QUESTIONS.md` — unknowns that need the owner or IABA; check before inventing facts

## Conventions

- Don't present invented data (names, statuses, boundaries) as real — mark demo data clearly.
- Keep everything runnable with `npm install && npm run dev`, no API keys or paid services.
- When a decision here changes, update this file and the relevant doc in the same commit.
