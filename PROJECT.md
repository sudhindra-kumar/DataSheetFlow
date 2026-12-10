# DataSheetFlow — Project Architecture & Verification Notes

## Product Story
DataSheetFlow traces every number, refuses to guess, checks every vendor, and remembers every engineer's decision across the project.

## Running Stack
- **Backend**: Express + TypeScript (`server.ts`) on port `3000`, serving API endpoints and Vite middleware in development.
- **Persistence**: SQLite (`better-sqlite3`) stored at `data/datasheetflow.db` (configurable via `SQLITE_PATH`). Offline demo snapshots are saved as JSON files in `server/snapshots/`.
- **Frontend**: React + TypeScript + Tailwind CSS (`src/`), with light and dark theme tokens (`dsf-*`).
- **Deterministic Engineering Modules (`shared/` & `server/lib/`)**:
  - `shared/tco.ts` — Pure 10-year lifetime energy cost and TCO comparison formulas.
  - `shared/consequences.ts` — Hedged, <= 25-word consequence sentences covering every flag type.
  - `shared/reasonLabels.ts` — Structured reason templates for all 7 empty/abstained codes.
  - `shared/sourceOverlay.ts` — Pixel highlight rectangle calculation with outside label placement.
  - `shared/vendorClarificationEmail.ts` — Per-vendor Unclear/Missing clarification email generator.
  - `server/lib/parser.ts` — Text-layer PDF (`pdfjs-dist`), CSV (`papaparse`), and XLSX (`xlsx`) parser with scanned-PDF refusal (no OCR).
  - `server/lib/materials.ts` — Reduced demo materials equivalency seed list (not an engineering standard).
  - `server/lib/physics.ts` — Deterministic hydraulic power, shaft power, motor margin, NPSH, and BEP checks.
  - `server/lib/decisionMemory.ts` — Same-client, same-field conflict resolution memory.
  - `server/lib/snapshots.ts` — Offline cached snapshot create/restore.
  - `server/lib/scorecard.ts` — Blind-test scorecard runner and 4 real-pipeline planted traps.
  - `server/lib/audit.ts` — Simple append-only, idempotent history table.

## Explicitly Excluded Scope
- No Python, FastAPI, or `pint` runtime/dependencies.
- No login screen, password hashing, JWT cookies, or multi-role selector (single demo user: **Elena Vance, Process Engineer**).
- No SHA-256 audit hash chain, tamper simulation, or "tamper-evident" claims.
- No Dirichlet / Monte Carlo rank stability sampling.
- No floating AI assistant chatbot (`Ask DataSheetFlow`).
- No OCR on scanned PDFs (refused cleanly with an explicit message).
- No Simple/Expert mode switch (single unified interface with *Why this value?* popover).
