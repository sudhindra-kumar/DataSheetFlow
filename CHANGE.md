# Changelog — DataSheetFlow

All notable changes implemented in the **2026-12-11** server fix, industrial UI/UX redesign, and repository polish pass.

---

## 1. Server & Runtime Fixes

- **PDFKit ESM Compatibility Shim** (`server/lib/pdfkit.ts`):
  - Added a shared `createRequire` wrapper loading `pdfkit` via CJS (`./js/pdfkit.js`) to resolve `ERR_MODULE_NOT_FOUND` on `./js/pdfkit.node.mjs` under Node.js ESM (`pdfkit@0.21.0`).
  - Updated imports in `server/lib/exportPdf.ts`, `server/lib/references.ts`, and `server/seed/generateDemoFiles.ts`.

---

## 2. Industrial Design System & Foundation

- **3-Voice Typography** (`index.html`, `src/index.css`):
  - **Display**: `Barlow Condensed` (`--font-display`) with tight `-0.02em` tracking.
  - **Body / UI**: `IBM Plex Sans` (`--font-sans`), `1.6` line-height, `65ch` measure (`.dsf-measure`).
  - **Telemetry / Specs**: `IBM Plex Mono` (`--font-mono`) with `tabular-nums` enforced on numerical data.
- **Machined Steel + Drafting Paper Tokens** (`src/index.css`):
  - Light mode (`#F4F5F6` / `#FFFFFF`, `1px` `#D6DBE0` hairlines, `#0F1419` / `#4A5562` ink).
  - Dark mode (`#0E1114` / `#171C21`, `rgba(255,255,255,0.10)` hairlines, `#F3F5F7` / `#9AA4B0` ink).
  - Single signal accent `#E85D04` (Safety Valve Orange) replacing legacy blue/indigo gradients and rounded pill styles.
- **Liquid Glassmorphism & GPU Motion Layers** (`src/index.css`, `src/components/AtmosphericBackdrop.tsx`):
  - Added `.dsf-glass-dark`, `.dsf-glass-light`, `.dsf-glass-adaptive`, `.dsf-glass-sheen`, and frosted `.dsf-sidebar` / `.dsf-topbar` / `.dsf-surface-card` surfaces.
  - Replaced legacy radial blobs with GPU-composited drifting atmospheric depth planes (`.dsf-motion-plane-a`, `.dsf-motion-plane-b`), a `64px` drafting grid (`.dsf-drafting-grid`), and a calibration scanline (`.dsf-motion-scanline`), with full `prefers-reduced-motion` support.
- **Reusable Industrial Primitives** (`src/components/industrial/IndustrialPrimitives.tsx`):
  - Added `TechEyebrow`, `SectionHeader`, `SpecRow`, `TechBadge`, `HairlineDivider`, `MaskedReveal`, `AnimatedCounter`, `MagneticAction` (`useMotionValue` + `useSpring`), `StaggerGrid`, and `StaggerItem`.

---

## 3. Landing Experience, Pump Slideshow & Imagery

- **Generated Industrial Photography** (`src/assets/images/`):
  - `hero-pump-bay.jpg` — High-pressure stainless-steel pump test bay & manifold skid.
  - `metallurgy-impeller.jpg` — CNC-machined duplex impeller & SiC cartridge mechanical seal.
  - `plant-application-refinery.jpg` — Parallel chemical & desalination pump trains.
  - `pump-centrifugal-oh2.jpg` — API 610 (OH2) centerline-mounted heavy process pump.
  - `pump-multistage-bb4.jpg` — API 610 (BB4) ring-section multistage pump.
  - `pump-slurry-hd.jpg` — Heavy-duty mining abrasive slurry pump.
  - `pump-submersible-vs4.jpg` — Vertical submersible wet-pit sump pump.
  - `pump-chemical-iso.jpg` — ISO 5199 back-pull-out chemical transfer pump.
- **Landing Page & Navigation Polish** (`src/components/LandingPage.tsx`, `src/components/industrial/PumpCatalogData.ts`, `src/components/industrial/PumpSchematicSvg.tsx`, `src/components/industrial/PumpSlideshow.tsx`):
  - **Header**: Sticky theme-aware frosted-glass header with top ISO/API utility bar, single-line nav links with scroll-spy tracking (`IntersectionObserver`), live `#E85D04` scroll progress hairline, Light/Dark theme toggle (`useTheme`), and animated slide-out mobile hamburger drawer (`Escape`, backdrop click, scroll lock).
  - **Hero**: 55/45 split with full-bleed parallax facility photo, `AnimatedCounter` telemetry (`2,400 m³/h`, `640 m`, `API 610`), magnetic CTAs, and an interactive **`Blueprint` / `Test Bay Photo`** switcher over the SVG sectional/H-Q schematic.
  - **Post-Hero Pump Slideshow**: Interactive 5-pump hardware carousel (`PumpSlideshow`) with `Auto`/`Paused` toggle, `200ms`/`350ms` transitions, live progress bar, thumbnail selector strip, and direct workbench links.
  - **Catalog, Metallurgy, Applications & Governance**: Duty-filterable pump catalog with `16:9` imagery, sticky metallurgy selector + interactive cutaway SVG + ASTM/EN alloy matrix, 5-sector application blueprint grid, and an asymmetric 12-column governance split.
  - **RFQ Duty Sizing & Footer**: Deterministic hydraulic/shaft power & API 610 motor margin calculator with `"Copy Spec"` clipboard action, multi-column engineering footer, floating Back-to-Top anchor, and accessible `Terms of Use` / `Data Provenance` / `API / ISO Notice` dialog modals.
  - **Spacing & Responsive Tightening**: Standardized `max-w-[1360px]` container gutters, single-line header discipline, compact above-the-fold hero proportions, and responsive grid border fixes verified across `375px`, `768px`, `1280px`, and `1440px`.

---

## 4. Engineering Workbench & Repository Hygiene

- **Workspace Consistency**:
  - Upgraded `src/components/LayoutShell.tsx`, `src/components/StatusBadge.tsx`, `src/pages/DashboardPage.tsx`, `src/App.tsx`, and all 8 workflow pages + 9 modals/drawers to `2px` machined corners, `1px` borders, and unified theme tokens without changing backend contracts or engineering calculations.
- **Metadata & CI**:
  - Updated `index.html` with inline SVG `DSF` favicon and `theme-color` meta tags.
  - Added `LICENSE` (MIT), `.github/workflows/ci.yml` (`lint`, `build`, `vitest`, `test:e2e`), and updated `README.md`.

---

## 5. Verification Summary

- `npm run lint` (`tsc --noEmit`): passed (`0` errors)
- `npm run build` (`vite build`): passed (`791ms`, `2,712` modules)
- `vitest run --testTimeout=15000`: `5` test files / `37` tests passed
- `npm run test:e2e` (`tsx tests/e2e.ts`): `20/20` passed
- Headless Chrome CDP QA (`http://localhost:3000`): `0` runtime exceptions, `0` console errors, `0` HTTP errors, `0` multi-line header wraps, `overflow: false` at `375px`, `768px`, `1280px`, and `1440px`
