---
title: This website
description: Edit, preview and deploy the Fitvora documentation website.
---

The website is built with [Astro Starlight](https://starlight.astro.build/) from the `website/` folder. It has
its own `package.json` and `bun.lock`, so it never adds anything to the app.

```powershell
./scripts/docker.ps1 -Website bun install
./scripts/docker.ps1 -Website -Ports bun run dev   # http://localhost:4330/fitvora/
./scripts/docker.ps1 -Website bun run build        # also fails on broken internal links
```

## Add or change a page

Pages are Markdown files in `website/src/content/docs/`. Add a new page to `sidebar` in
`website/astro.config.ts`. The site lives under `/fitvora/`, so internal links start with it:
`[Backup](/fitvora/data/backup/)`.

A pull request that changes what people see or do in the app updates the matching page too.

## Analytics

Production builds load [Umami](https://umami.is/) when these are set. Without them the site has no analytics.

| Variable | Value |
|---|---|
| `PUBLIC_UMAMI_SCRIPT_URL` | Address of the tracker script |
| `PUBLIC_UMAMI_WEBSITE_ID` | ID of the website in Umami |
| `PUBLIC_UMAMI_DOMAINS` | Optional: host names to count, separated by commas |

For a local build, copy `website/.env.example` to `website/.env`. The live site reads GitHub Actions
repository variables with the same names.

## Deployment

`.github/workflows/website.yml` builds the site for every pull request that changes it, and deploys it to
GitHub Pages from `master`.
