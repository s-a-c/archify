# Archify Portal UI Contract (S-1054)

This contract locks the v1 user interface for `archify portal [dir]` inside `archify/portal/`. After reviewing three structural variants in the prototype, the author selected a **two-column workbench with a left category tree and native `<details>`/`<summary>` inline expandable detail trays**.

## Locked Layout: Two-Column Workbench with Inline Detail Trays

The production UI uses a zero-dependency two-column layout with no modal overlays and no pinned third sidebar:

1. **Left Tree Rail (248px, collapses cleanly on narrow viewports):**
   - Top header: `ARCHIFY PORTAL` brand label, Workspace Root basename, and Dark/Light theme toggle.
   - Navigation tree: `All Artifacts`, the five Artifact Categories (`Native Diagrams`, `Explainer`, `Code Analysis`, `Stories and Motion`, `PR Review`) with counts, and an expandable list of the 10 Native Diagram subtypes (`architecture`, `workflow`, `sequence`, `dataflow`, `lifecycle`, `erd`, `tree`, `class`, `timeline`, `waterfall`).
   - Bottom pinned controls: `Diagnostics` toggle (`GET /api/diagnostics.json` with skipped-item count) and `Refresh Catalog` button (`GET /api/catalog.json?refresh=1`).
2. **Main Artifact Pane (full remaining width):**
   - Top search bar (`/` or `⌘K` to focus) filtering across title, slug, category, subtype, file names, and receipts.
   - Scannable artifact rows sorted newest-first, each showing category/type pills, title, slug, non-color verification marker (`✓ Verified`, `◐ Partial`, `○ Unverified`), file/receipt counts, and a direct `Open ↗` button.
   - When `Diagnostics` is active, this pane shows the structured skip list (`portal/unattached-media`, `portal/symlink-escape`, `portal/receipt-invalid`, `portal/slug-collision`, `portal/entry-cap-reached`).
3. **Inline Detail Trays (Native `<details>`/`<summary>`):**
   - Clicking a row summary (or pressing `Enter`/`Space`) expands a native `<details>` detail tray directly beneath that row.
   - The tray shows `Open Full-Viewport ↗` (`rel="noopener noreferrer"`), `Copy Endpoint URL`, category-specific notes, Delivered Files & Endpoints, and Verification Receipts.
   - Category-specific tray rules:
     - **Native Diagrams:** Lists `.html`, `.svg`, and all sidecar `.json` receipts (including bounded `.~archify-<sha256>` stems).
     - **Explainer:** Lists `.html`, receipts, and any pre-exported sibling `.pdf`/`.png`/`.webp`, plus a note that long-image export runs client-side in `reader.js`.
     - **Code Analysis:** Lists `repo.analysis.html`, `overview.json`, `findings.json`, `module-graph.json`, `review.json`, `raw-facts.json`, `baseline.json`, and a note that interactive re-analysis runs in `archify start`.
     - **Stories and Motion:** Shows the discovery marker (`#story-stage-meta` or `#archify-story-payload`), dual-theme SVGs, still SVGs, and a `Stream 206 ↗` video action for `.mp4`/`.webm`.
     - **PR Review:** Lists `pr-pack.receipt.json`, `pr-pack.md`, and every view under `views/<viewId>.html`, `.json`, and `.svg`.

## Keyboard, Theme, and Accessibility Contract

- **Keyboard navigation:** `/` focuses search, `Tab` moves across native tree buttons and `<details>` summaries, and `Enter` or `Space` toggles the inline detail tray natively.
- **Themes and tokens:** Reuse `DESIGN.md` tokens (`#020617` canvas, `#0F172A` surface, `#FFFFFF` ink, `#94A3B8` muted, `#1E293B` border, semantic category accents, `JetBrains Mono` + system UI sans) plus high-contrast Light mode parity.
- **Accessibility:** Maintain visible `:focus-visible` outlines, ARIA landmarks, `aria-current` on tree nodes, `aria-expanded` on accordion rows, non-color status symbols (`✓`, `◐`, `○`), and `@media (prefers-reduced-motion: reduce)`.

## Throwaway Prototype Provenance

- Prototype files created during evaluation: `archify/portal/portal-prototype.html` and `archify/portal/serve-prototype.mjs`.
- These files remain untracked throwaway references until the user authorizes capturing them on a throwaway branch or removing them during implementation.
