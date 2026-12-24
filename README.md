# BeamQuickCheck

**Live site:** https://claytonwillis.github.io/beamquickcheck/

BeamQuickCheck is a free online beam calculator for structural and civil engineering students and junior engineers. It computes support reactions, shear force, bending moment and deflection, and draws the loading, shear, moment and deflection diagrams, in SI or US units.

## Pages

| Page | URL |
|---|---|
| All beam types | https://claytonwillis.github.io/beamquickcheck/ |
| Simply supported beam calculator | https://claytonwillis.github.io/beamquickcheck/simply-supported-beam-calculator.html |
| Cantilever beam calculator | https://claytonwillis.github.io/beamquickcheck/cantilever-beam-calculator.html |
| Continuous beam calculator (two equal spans) | https://claytonwillis.github.io/beamquickcheck/continuous-beam-calculator.html |
| Free Lite Excel sample | https://claytonwillis.github.io/beamquickcheck/downloads/Beam-Quick-Check-Lite-FREE.xlsx |

Supported cases:

- Simply supported beam: full uniform load, partial uniform load, and a point load anywhere on the span
- Cantilever: uniform load and a point load at the free end
- Two equal continuous spans: uniform load on each span, including pattern loading

The calculation engine (`site/beam.js`) is an Euler-Bernoulli finite-element beam model.

## Repository layout

- `site/`: the static website (HTML, CSS, JS, sitemap, robots.txt, plus `downloads/` and `img/`)
- `b64/`: the same binary assets stored as base64 text, kept for the Pages assemble step
- `binary-assets.sha256`: checksums of the decoded binary assets
- `.github/workflows/deploy-pages.yml`: assembles `_site` (decoding `b64/`), verifies checksums and deploys to GitHub Pages

Serve `site/` as a static folder. The calculator pages, CSS, JS, images, and Lite Excel download all use paths relative to that folder root.

## Disclaimer

For education and preliminary checks only. Results assume linear-elastic behaviour, prismatic members and ideal supports. Have a licensed professional engineer verify any real project.
