# Quantum Compass

A clean, physically verified **Quantum ESPRESSO** workflow studio for crystal structure inspection, SSSP input generation, and interactive band/DOS analysis — built with the **Zürich Specimen** editorial scientific design system.

**Live Demo:** https://quantum-compass.dxzlz2008.workers.dev/

![Quantum Compass — Zürich Specimen Workflow Studio](./docs/screenshot-desktop.png)

## Highlights

- **Built-in QE v7.6 Reference Demos** — Explore real PBE calculations for **Silicon** (indirect gap), **BCC Iron** (spin-polarized `nspin = 2`), and **Monolayer Graphene** (2D Dirac cone) with zero setup.
- **3D Crystal & CIF Support** — 13 primitive-cell presets plus symmetry-aware `.cif` import and interactive Three.js visualization.
- **SSSP-Verified Inputs & `.zip` Bundle** — Pre-flight physics checks (`ecutwfc`/`ecutrho`, 2D `kz = 1`, magnetic `nspin = 2`, `nbnd`), `Fast / Standard / Accurate` presets, and ready-to-run `scf.in`, `bands`, `dos`, `download_pp.sh`, `run.sh`, `submit_slurm.sh` (HPC), and `run_in_colab.ipynb` (zero-install Google Colab).
- **Drag-and-Drop Band + DOS Analysis** — Drop multiple `pw.x`, `bands.x`, and `dos.x` outputs at once for automatic classification, including dual spin-up/spin-down (`nspin = 2`) band structures, SCF convergence diagnostics, adaptive energy windows, zoom/pan, and SVG/PNG export.

## Quick Start

```bash
npm ci
npm run dev      # Start local dev server
npm run lint     # ESLint check
npm test         # Run physics & parser unit tests
npm run build    # Production build -> dist/
```

## Deploy on Cloudflare Workers

Connect this repository in **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**:

- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy` (default, reads [`wrangler.jsonc`](./wrangler.jsonc))

## Design System

Visual tokens and layout principles are locked in [`design-tokens.json`](./design-tokens.json), [`src/tokens.css`](./src/tokens.css), and [`PROJECT_DESIGN.md`](./PROJECT_DESIGN.md).

## License

[MIT](./LICENSE)
