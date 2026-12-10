# DataSheetFlow

**DataSheetFlow traces every number, refuses to guess, checks every vendor, and remembers every engineer's decision across the project.**

## Tech Stack
- **Runtime & Server**: Node.js, Express, TypeScript (`tsx`)
- **Database**: SQLite (`better-sqlite3`, WAL mode)
- **Frontend**: React, Vite, Tailwind CSS, Recharts
- **Document Parsing**: `pdfjs-dist` (text-layer PDFs), `papaparse` (CSV), `xlsx` (spreadsheets), `pdfkit` (PDF exports)
- **Optional AI Reader / Phrasing**: `@google/genai` (gracefully runs in deterministic single-reader offline mode when `GEMINI_API_KEY` is not set; never performs engineering arithmetic)

## Core Capabilities
1. **Source Tracing & "Why this value?" Inspection**: Every extracted value links back to its document, page, and bounding box ("Show on document" highlight or "No exact position available"), unit conversion, governing rule (labelled *Project assumption* unless verified), reader results, approval status, and change history.
2. **Refusal to Guess (Abstention & Scanned PDF Guard)**:
   - Deterministic unit conversion in code (dimensional mismatch guard).
   - Every empty or abstained field displays a structured reason code (`BLANK_IN_SOURCE`, `READERS_DISAGREE`, `ONE_READER_ONLY`, `UNIT_MISSING`, `AMBIGUOUS_VALUE`, `OUT_OF_RANGE`, `NOT_FOUND`), selectable candidates when present, and a hedged *Possible consequence* note (`<= 25` words, to be confirmed by the engineer).
   - Scanned PDFs with no text layer are rejected cleanly rather than OCR-guessed.
3. **Engineer Approval Gate & Append-Only Decision Trail**:
   - Single demo user (**Elena Vance, Process Engineer**) recorded with timestamp on every approval, override, and conflict resolution.
   - Conflicts, missing fields, abstentions, and stale items block approval until resolved.
   - Append-only idempotent history log grouped by action with filters: `All`, `Approvals`, `Overrides`, `Conflicts`.
4. **Vendor Evaluation & 10-Year Lifetime Energy Cost (TCO)**:
   - Four-class vendor compliance matrix (`Compliant`, `Deviating`, `Unclear`, `Missing`), reduced materials seed list (labelled as seed list, not an engineering standard), pump H-Q curve overlay, physics self-contradiction checks, cover-letter exception mining, and normalized weighted scoring (weights sum to 100).
   - **10-Year TCO**: Purchase price (labelled *Synthetic demo price*), 10-year energy cost (`power_kW × hours/yr × years × tariff/kWh` using shaft power at duty point; shows *Not enough data* if efficiency is missing), 10-year total + delta vs. lowest total, editable assumptions (`8000 h/yr`, `10 yrs`, `8.00` placeholder tariff, currency selector), and *Cheapest to buy* / *Lowest 10-year total* badges.
5. **Cached Demo Mode**: Create offline-safe JSON snapshots (`/server/snapshots`) with timestamp and file hash, toggle *Use cached reading* (with automatic 8s live timeout fallback), permanent *Cached reading, snapshot [date]* badge, and *Run live* recovery.
6. **Decision Memory**: Remembers engineer conflict resolutions per client and field (e.g., resolving the temperature conflict on Clearwater Chemical Works `P-101A` suggests applying the same choice type on `P-102` using `P-102`'s own `105 °C` candidate; never copies values across pumps; manual entries are info-only; supports *Do not suggest again*).
7. **Vendor Clarification Email Drafts**: One tab per vendor gathering every `Unclear` and `Missing` cell for that vendor into a structured editable email draft (*Draft, not sent*), gated by a timestamped *Reviewed by Elena Vance* sign-off checkbox before Copy or Open in mail, keeping internal consequences out of the email body.
8. **Proof Lab (Blind-Test Scorecard & Plant a Trap)** & **References and Proof**: Live SQLite blind-test scorecard (never placeholder numbers) and 4 verified real-pipeline traps, plus the 34-source References and Proof registry.

## Quick Start
1. Copy `.env.example` to `.env` (leave `GEMINI_API_KEY` blank to run in deterministic offline mode).
2. Install dependencies (`npm install` — Node.js 22 LTS recommended).
3. Start the full-stack dev server: `npm run dev` (serves UI & API at `http://localhost:3000`).

## Commands
- `npm run dev` — Run Express + Vite dev server on port 3000
- `npm test` — Run Vitest unit test suite
- `npm run test:e2e` — Run SQLite & API end-to-end test suite
- `npm run build` — Build frontend bundle for production
- `npm run lint` — TypeScript strict type-check (`tsc --noEmit`)

See [CHANGE.md](CHANGE.md) for the latest industrial design system, slideshow, and runtime updates.

## UI Modernisation (December 2026)
- Premium public landing page with the pump-datasheet headline, product preview, workflow overview, and Get Started entry points.
- Responsive application shell with collapsible desktop navigation, mobile drawer, project selector, global field filter, decision trail, system status, guided tour, and theme switch.
- Refined enterprise visual system: clean white navigation, deep navy workspace, restrained royal-blue accents, clearer hierarchy, consistent surfaces, accessible focus states, and reduced-motion support.
- All existing functional pages remain connected to the original state provider and Express/SQLite APIs: Dashboard, Document Intake, Engineer Review, Revisions & Validation, Vendor Comparison, Export & Clarifications, Decision Memory, Blind Test Scorecard, and References & Proof.
- Existing extraction, normalization, source traceability, engineer approval, vendor evaluation, lifetime cost analysis, decision memory, audit trail, and proof workflows are preserved. No backend routes, database schema, or engineering calculations were intentionally changed for this visual pass.
- The 23 supplied UI screenshots are retained in `design-reference/` for future design review; they are reference material and are not loaded into the app.

Note: the supplied project does not expose standalone Project Management or Settings routes. Project switching, theme preferences, and existing validation-rule controls remain available within the current workflows rather than being replaced with nonfunctional mock pages.
