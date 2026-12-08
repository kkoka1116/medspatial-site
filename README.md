# Innerform Lab site

Public lab website: https://kkoka1116.github.io/medspatial-site/

Innerform builds models that read a 3D shape and infer what is inside it (stress in bone, density in an asteroid,
an ocean under ice). This repository holds only the website; research code and data live elsewhere and are not
released.

## Layout
- `index.html`: lab home (research themes, projects, preprints, publishing standard, people).
- `pubs/<slug>.html`: one page per preprint, with interactive figures drawn in plain JS/SVG from frozen numbers.
- `pubs/fig/`: static figures copied from the frozen public record.
- `assets/lab.css`, `assets/lab.js`: shared style and helpers. `assets/*-data.js`: frozen numbers used by figures.
- `didymos.html`: Didymos slice viewer (simulated interiors). `notebook-2026-12-04.html`: archived results page.

## Publishing a finding (the standard)
1. Pass/fail bars are written and committed before the run. Misses are reported as misses.
2. The write-up is frozen with its results files and SHA-256 hashes and deposited on Zenodo (CC BY-NC 4.0) by the
   author; models and code are not distributed.
3. Add `pubs/<slug>.html` (copy an existing page), use only numbers from the frozen record, list limits up front,
   and add an entry to the Preprints list and the matching project card on `index.html`. Add the DOI once minted.
4. No patient data, no case IDs, nothing derived from embargoed datasets. Say "fidelity to our FE", not accuracy,
   and "simulation only" where it applies.

Research use only; not a medical device. Site text and figures: CC BY-NC 4.0.
