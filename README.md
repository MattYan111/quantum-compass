# Quantum Compass

A clean, physically verified **Quantum ESPRESSO** workflow studio for crystal structure inspection, Materials Project lookup, SSSP input generation, and interactive band/DOS analysis — built with the **Zürich Specimen** editorial scientific design system.

**Live Demo:** https://quantum-compass.mattyanxx.com/

![Quantum Compass — Zürich Specimen Workflow Studio](./docs/screenshot-desktop.png)

## Highlights

- **Built-in QE v7.6 Reference Demos** — Explore real PBE calculations for **Silicon** (indirect gap), **BCC Iron** (spin-polarized `nspin = 2`), and **Monolayer Graphene** (2D Dirac cone) with zero setup.
- **Materials Project & 3D Crystal Inspection** — Search the Materials Project v2 database by formula, `mp-id`, or chemical system (`TiO2`, `mp-149`, `Fe-O`), pick from 13 primitive-cell presets, or import `.cif` files into the interactive Three.js viewer.
- **Assistant & Command Bar** — Natural-language command box supporting instant bilingual regex parameter parsing (`bands ecutwfc=60 k-grid 12x12x12`), material search, built-in QE physics troubleshooting, and optional LLM escalation via Cloudflare Workers.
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

### Optional Worker Secrets (Settings → Variables and Secrets)

| Secret | Purpose |
| :--- | :--- |
| `MP_API_KEY` | Enables `/api/mp/search` for one-click Materials Project crystal imports ([get free key](https://next-gen.materialsproject.org/api)) |
| `LLM_API_KEY` | Enables `/api/chat` (defaults to **DeepSeek `deepseek-flash`** at `https://api.deepseek.com`) |
| `LLM_BASE_URL` | Optional custom OpenAI-compatible base URL (defaults to `https://api.deepseek.com`) |
| `LLM_MODEL` | Optional model override (defaults to `deepseek-flash`) |
| `GEMINI_API_KEY` | Alternative native Google Gemini key (optional `GEMINI_MODEL`, defaults to `gemini-2.5-flash`) |

## Design System

Visual tokens and layout principles are locked in [`design-tokens.json`](./design-tokens.json), [`src/tokens.css`](./src/tokens.css), and [`PROJECT_DESIGN.md`](./PROJECT_DESIGN.md).

## License

[MIT](./LICENSE)
