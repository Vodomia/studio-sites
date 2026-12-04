# Vodomia Studio — public product site

Public home for Vodomia prototypes and early access:

- **Katip Takip** — offline court-clerk case/deadline/handover tracker; **free beta r1** with live demo, downloadable single-file package and HMK 150 guide.
- **Mahfuz** — tasavvuf music archive/restoration pilot; private preview and early access.
- **On Path** — English hadith Shorts; link to YouTube channel.
- **English Quiz** — offline vocabulary quiz; in development.

## Katip Takip beta r1 (2026-12-05)

- Live demo: `/katip/app/`
- Landing page: `/katip/`
- HMK 150 guide + calculator: `/katip/hmk-150/`
- Offline package: `/katip/katip-takip-beta-r1.zip` (HTML + `data-v9.js` + BENIOKU)
- In-app feedback: copies a prefilled report or opens a GitHub issue.
- Landing screenshots: `/katip/assets/katip-desktop.png`, `/katip/assets/katip-mobile.png`

## Feedback / early access

Use GitHub Issues:

- Early access: `.github/ISSUE_TEMPLATE/early-access.yml`
- Feedback: `.github/ISSUE_TEMPLATE/feedback.yml`

These are public issues. Do not post case/client data, personal data, or confidential material. For Katip Takip use demo/sample data only.

## SEO / distribution

- `sitemap.xml` and `robots.txt` at the site root.
- IndexNow key file: `9f2c1a7e4b6d4c8e9a1f3b5d7c9e2a4b.txt`.
- Canonical, Open Graph and Twitter meta on the home and Katip pages.
- `SoftwareApplication` and `FAQPage` structured data on the Katip pages.
- Share + source attribution: `?source=whatsapp|linkedin|email|paylasim`; the app feedback body and GitHub issue title carry the source tag. No analytics or personal data.

## Disclaimers

- Katip Takip is a prototype/beta, not UYAP or a firm record system. Legal deadlines must be verified from the case file. Use real/corporate data only in environments permitted by your institution.
- Mahfuz publishing is subject to source rights/clearance; no audio/video is published here before that gate.
- Prices/paid plans are not live; payment/store decisions remain with the founder.

## Deploy

Static site served by GitHub Pages from `main` (root). No build step.
