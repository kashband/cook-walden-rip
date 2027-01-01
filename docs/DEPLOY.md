# Going live on Hostinger (kabrastan.rip)

How the live site is hosted and deployed. Written for someone new to this; follow the
setup top to bottom once, and after that every merge to `main` goes live by itself.
How the admin page stores and edits records: `docs/ADMIN.md`.

## The five pieces, in plain words

| Piece   | What it is                                                   | For us |
| ------- | ------------------------------------------------------------ | ------ |
| Code    | The source files (React, TypeScript, plot shapes, PHP)       | This repo on GitHub |
| Build   | Turns the code into plain files a browser reads              | `npm run build` → `dist/` (~2 MB) |
| Hosting | An always-on computer that serves those files                | Hostinger Premium Web Hosting |
| Domain  | The name people type                                         | `kabrastan.rip` (registered at Hostinger) |
| DNS     | The address book that points the domain at the hosting       | Hostinger's, set up automatically |

HTTPS (the padlock) is a free certificate Hostinger issues and renews. Nothing to buy.

## How a change goes live

```
push / merge to main
   │
   ▼
GitHub Action "Deploy to Hostinger"  (.github/workflows/deploy.yml)
   │  npm ci → npm run build → FTP upload of dist/ (only changed files)
   ▼
Hostinger:  domains/kabrastan.rip/
              ├── public_html/   ← the built site, incl. api/*.php + .htaccess. Deploys write ONLY here.
              └── data/          ← records.json, backups, admin password. Deploys never touch it.
```

- Code changes: merge to `main`, live in a few minutes. Watch progress in the repo's
  **Actions** tab.
- Record changes (burials, owners, statuses): made on `kabrastan.rip/#/admin`, live
  immediately, no deploy involved.
- The FTP account used by the Action is rooted at `public_html`, so it can't reach
  `data/` even by mistake. `data/` is also not reachable from the web; the map gets the
  records through the PHP API.
- Until the three FTP secrets exist, the workflow just logs "skipping deploy" and
  succeeds, so merging before setup is harmless.

## One-time setup

### 1. Buy the hosting plan

Buy **Premium Web Hosting** (12-month term is a fine start). It is the cheapest plan with
PHP, FTP, free SSL, SFTP/SSH for troubleshooting and email on the domain. Business/Cloud
add nothing this site needs. At checkout choose "use a domain I already own" →
`kabrastan.rip`. Skip add-ons; no paid SSL is needed.

### 2. Create the website

hPanel → **Websites** → **Create or migrate a website** → an **empty / custom PHP-HTML
site** on `kabrastan.rip`. Not WordPress, not the website builder, and **not "Web App"**
(Web Apps overwrite the whole site folder on every deploy and don't document PHP).
If a starter page appears in `public_html`, delete its files in File Manager.

### 3. Turn on HTTPS

hPanel → **Security** → **SSL**: install the free certificate if it isn't active yet,
and turn on **Force HTTPS**. Can take up to an hour after the domain is attached.

### 4. Make the private data folder

hPanel → **Files** → **File Manager** → open `domains/kabrastan.rip/` (the folder that
contains `public_html`) → create a folder `data`. Upload the starting `records.json` into
it (see `docs/ADMIN.md` for where that file comes from). The PHP looks for `data/` beside
`public_html` by default; the `CEMETERY_PRIVATE_DIR` setting can point it elsewhere.

### 5. Create the deploy FTP account

hPanel → **Files** → **FTP Accounts** → create an account whose directory is
**`public_html`** (that exact folder, not the account root). Note the FTP host (shown on
that page, often `ftp.kabrastan.rip` or an IP), the username and the password.

### 6. Give GitHub the FTP login

GitHub → this repo → **Settings** → **Secrets and variables** → **Actions** →
**New repository secret**, three times:

| Secret         | Value                       |
| -------------- | --------------------------- |
| `FTP_SERVER`   | the FTP host from step 5    |
| `FTP_USERNAME` | the FTP username            |
| `FTP_PASSWORD` | the FTP password            |

The upload uses encrypted FTP (FTPS). If the first deploy fails with a TLS/SSL error,
add a repository **variable** (same page, Variables tab) `FTP_PROTOCOL` = `ftp`.

### 7. First deploy, then claim the admin password right away

GitHub → **Actions** → **Deploy to Hostinger** → **Run workflow** (on `main`). When it
goes green, **immediately** open `https://kabrastan.rip/#/admin` and set the admin
password. The first visit claims it, so do this before sharing the link. Then check the
public map loads and a plot opens.

### 8. Check that edits survive deploys

- On `/#/admin`, change one plot and save. Reload the public map: the change shows, and a
  dated copy appears in `data/backups/`.
- Push any small code change. After it deploys, the edit is still there.

### 9. Retire the old demo

- Repo **Settings** → **Pages** → unpublish. `kashband.github.io/cook-walden-rip` stops
  working.
- Repo **Settings** → **General** → **Change visibility** → private. Deploys keep
  working; GitHub Actions run the same on private repos.

## When something goes wrong

- **Deploy failed:** Actions tab → open the red run → the failing step says why. Most
  often a wrong FTP secret, or TLS (see step 6).
- **Site shows an old version:** hard-refresh (Ctrl/Cmd+Shift+R). If still old, check the
  latest Actions run went green.
- **Need to undo a code change:** revert the commit on GitHub; the revert deploys like
  any other change.
- **Need to undo a records edit:** see "Undoing a mistake" in `docs/ADMIN.md`.
- **Never** point the FTP account at the account root or `domains/kabrastan.rip/`: the
  Action uploads into the FTP account's top folder, so only an account rooted at
  `public_html` puts the site in the right place and keeps deploys out of `data/`.

## Before announcing widely

- IABA leadership's okay to publish names and burial dates on the live site.
- Real contact address for the "Contact IABA" button (`src/config.ts`), e.g. a
  `@kabrastan.rip` mailbox included with the Premium plan.
