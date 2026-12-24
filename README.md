# BeamQuickCheck

**Live site:** https://beamquickcheck.flinger.app/ (Google-indexable; canonical host)

**Mirror:** https://beamquickcheck.surge.sh/ (same site; *.surge.sh serves Disallow: / to search engines)

**Full Excel toolkit (US$14):** https://payhip.com/b/hG8ZF

BeamQuickCheck is a free online beam calculator for structural and civil engineering students and junior engineers. It computes support reactions, shear force, bending moment and deflection, and draws the loading, shear, moment and deflection diagrams, in SI or US units.

## Pages

| Page | URL |
|---|---|
| All beam types | https://beamquickcheck.surge.sh/ |
| Simply supported beam calculator | https://beamquickcheck.surge.sh/simply-supported-beam-calculator.html |
| Cantilever beam calculator | https://beamquickcheck.surge.sh/cantilever-beam-calculator.html |
| Continuous beam calculator (two equal spans) | https://beamquickcheck.surge.sh/continuous-beam-calculator.html |
| Free Lite Excel sample | https://beamquickcheck.surge.sh/downloads/Beam-Quick-Check-Lite-FREE.xlsx |

Supported cases:

- Simply supported beam: full uniform load, partial uniform load, and a point load anywhere on the span
- Cantilever: uniform load and a point load at the free end
- Two equal continuous spans: uniform load on each span, including pattern loading

The calculation engine (`site/beam.js`) is an Euler-Bernoulli finite-element beam model.

## Repository layout

- `site/`: the static website (HTML, CSS, JS, sitemap, robots.txt)
- `b64/`: binary assets (the Lite Excel sample and preview images) stored as base64 text
- `binary-assets.sha256`: checksums of the decoded binary assets
- `.github/workflows/deploy-pages.yml`: assembles `_site` (decoding `b64/`), verifies checksums and deploys to GitHub Pages

## Disclaimer

For education and preliminary checks only. Results assume linear-elastic behaviour, prismatic members and ideal supports. Have a licensed professional engineer verify any real project.
