# Quantum Compass

A clean, physically verified **Quantum ESPRESSO** workflow studio for crystal structure inspection, SSSP input generation, and interactive band/DOS analysis.

## Highlights

- **Built-in QE v7.6 Reference Demos** — Explore real PBE calculations for **Silicon** (indirect gap), **BCC Iron** (spin-polarized `nspin = 2`), and **Monolayer Graphene** (2D Dirac cone) with zero setup.
- **3D Crystal & CIF Support** — 13 primitive-cell presets plus symmetry-aware `.cif` import and interactive Three.js visualization.
- **SSSP-Verified Inputs & `.zip` Bundle** — Pre-flight physics checks (`ecutwfc`/`ecutrho`, 2D `kz = 1`, magnetic `nspin = 2`, `nbnd`), `Fast / Standard / Accurate` presets, and ready-to-run `scf.in`, `bands`, `dos`, `download_pp.sh`, and `run.sh`.
- **Interactive Band + DOS Plots** — Parses real `pw.x`, `bands.x`, and `dos.x` outputs (non-spin & spin-polarized) with adaptive energy ranges, zoom/pan, and SVG/PNG export.

## Quick Start

```bash
npm ci
npm run dev      # Start local dev server
npm test         # Run physics & parser unit tests
npm run build    # Production build -> dist/
```

## Deploy on Cloudflare Pages

Connect this repository in **Cloudflare Dashboard → Workers & Pages → Pages**:

- **Build command**: `npm run build`
- **Build output directory**: `dist`

## License

[MIT](./LICENSE)
