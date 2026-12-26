# BeamQuickCheck

**Live site:** https://beamquickcheck.flinger.app/ (Google-indexable; canonical host)

**Mirror:** https://beamquickcheck.surge.sh/ (same site; `*.surge.sh` serves `Disallow: /` to search engines)

**Full Excel toolkit (US$14):** https://payhip.com/b/hG8ZF

**FE Civil & Structural Study System (US$9):** https://payhip.com/b/dPfJD

**Complete Structural & FE Bundle (US$19 — save $4):** https://payhip.com/b/SlzZ3

BeamQuickCheck is a free online structural quick-check suite for civil and structural engineering students and junior engineers. It computes beam reactions, shear, moment and deflection diagrams, CSA S16-19 / AISC 360-22 beam and column buckling checks, and standard W-shape & lumber section properties in SI or US units — with 1-click printable PDF calc sheets.

## Pages

| Page | URL |
|---|---|
| All beam types | https://beamquickcheck.flinger.app/ |
| Simply supported beam calculator | https://beamquickcheck.flinger.app/simply-supported-beam-calculator.html |
| Cantilever beam calculator | https://beamquickcheck.flinger.app/cantilever-beam-calculator.html |
| Continuous beam calculator (two equal spans) | https://beamquickcheck.flinger.app/continuous-beam-calculator.html |
| Column buckling calculator (CSA S16 / AISC 360 / Euler) | https://beamquickcheck.flinger.app/column-buckling-calculator.html |
| W-Shape & lumber section properties explorer | https://beamquickcheck.flinger.app/section-properties.html |
| Free Lite Excel sample | https://beamquickcheck.flinger.app/downloads/Beam-Quick-Check-Lite-FREE.xlsx |

Supported tools:

- **Beams:** Simply supported (full UDL, partial UDL, point load), cantilever, and two-span continuous (including pattern loading) with CSA S16-19 / AISC 360-22 strength & L/Δ checks
- **Columns:** Euler elastic buckling, CSA S16-19 Cl. 13.3.1 (Class C, n = 1.34), and AISC 360-22 Ch. E3 (LRFD & ASD) with interactive buckling curve and printable PDF calc sheet
- **Section Properties:** Searchable/sortable SI & US W-shape and lumber/LVL table with 1-click deep links into the beam & column calculators, plus a custom section calculator (rectangle, I-beam, hollow box, circle)

The beam engine (`site/beam.js`) is an Euler-Bernoulli finite-element model; the column & custom section engine is in `site/column.js`.

## Repository layout

- `site/`: the static website (HTML, CSS, JS, sitemap, robots.txt, plus `downloads/` and `img/`)
- `b64/`: the same binary assets stored as base64 text, kept for the Pages assemble step
- `binary-assets.sha256`: checksums of the decoded binary assets
- `.github/workflows/deploy-pages.yml`: assembles `_site` (decoding `b64/`), verifies checksums and deploys to GitHub Pages

Serve `site/` as a static folder. The calculator pages, CSS, JS, images, and Lite Excel download all use paths relative to that folder root.

## Disclaimer

For education and preliminary checks only. Results assume linear-elastic behaviour, prismatic members and ideal supports. Have a licensed professional engineer verify any real project.
