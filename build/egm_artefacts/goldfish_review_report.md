# EGM Review Resolution Ledger (`goldfish_review_report.md`)

* **Target:** `docs/designDoc/archify-local-portal-endpoints.md`
* **Source Report:** `build/egm_artefacts/consolidated_review_report.md`
* **Date:** 2026-12-17

| Action | Priority | Status | Resolution Applied |
| --- | --- | --- | --- |
| **A1** | 🔴 Blocker | RESOLVED | Removed `sidecarNamespaceComponentKey` everywhere; switched to pure in-memory sidecar matching via `sidecar-path.mjs` (`boundedSidecarStem`, `isBoundedSidecarStem`) and `DELIVERY_SIDECAR_SUFFIXES`. |
| **A2** | 🔴 Blocker | RESOLVED | Replaced single `<file>` with multi-segment `/artifacts/<category>/<slug>/<relPath...>` via exact `Map<routeKey, physicalPath>` lookup; rooted Code Analysis at `<out>/` and PR Review at pack root including `receipt.views[].svgs`, `receipt.story.svgs`, `receipt.assets[].path`, and single-theme `views/<viewId>.svg`. |
| **A3** | 🔴 Blocker | RESOLVED | Added compact classifier precedence (`stories` > `pr` > `analysis` > `explainer` > `diagrams`), 10 MiB bounded `readFile` + `includes()` story scan, per-category `verification` rules, `storyMarker` and all schema enums, `slug`/`title`/`updatedAt` derivation, and `portal/receipt-invalid` fallback. |
| **A4** | 🔴 Blocker | RESOLVED | Dropped dead `415` on `GET /artifacts/...`; enforced MIME allowlist at index time in `catalog.mjs` and returned `404` on unindexed paths across design doc, companion specs, and `GATES.md`. |
| **A5** | 🟡 Major | RESOLVED | Mandated fail-closed `containedBy().status === 'match'`, symlink-dir skipping (`dirent.isSymbolicLink()`), `ENOENT`/`EACCES` -> `404`, stream `'error'`/`close` cleanup, and `server.closeIdleConnections()`/`closeAllConnections()` shutdown. |
| **A6** | 🟡 Major | RESOLVED | Specified `.archify/`-first prioritized BFS, expanded default ignore set, single-flight `inFlightScan` Promise coalescing for `?refresh=1`, and lexicographical POSIX path sort before `-<sha256-8>` collision suffixing. |
| **A7** | 🟡 Major | RESOLVED | Locked minimal RFC 9110 `Range` (`bytes=start-`, `bytes=start-end`, `Content-Range: bytes */<size>` on `416`, multi-range fallback `200`), `Allow: GET, HEAD` on `405`, and no stream creation on `HEAD`. |
| **A8** | 🟡 Major | RESOLVED | Wired `'portal'` into `archify/bin/archify.mjs:308` `--json` error allowlist, defined exit codes (`2`/`1`), reused `TYPES`, `rejectCliArgument`, `DELIVERY_SIDECAR_SUFFIXES`, documented non-fatal `openLoopbackUrl`, and noted `pnpm run test:full` pre-merge check. |
| **A9** | 🟡 Major | RESOLVED | Simplified `ui.mjs` to native `<details>`/`<summary>` + `rel="noopener noreferrer"` + `renderPortalHtml()`, replaced `B + drawer from C` with plain English, listed all 10 Native Diagram subtypes, and fixed `textContent` wording. |
| **A10** | 🟡 Major | RESOLVED | Unified `rootName` across CLI `--json`, `/api/catalog.json`, and `/api/health`, aligned portal-relative vs HTTP URLs, calibrated claims, moved Step 0 `GATES.md` before Step 1, removed hardcoded `/Users/s-a-c/...` path, and linked `GLOSSARY.md`, `DESIGN.md`, and `docs/specs/`. |
| **A11** | 🟢 Nit | RESOLVED | Trimmed `Technical Plan`/`Detailed Implementation` duplication, specified exact exports and companion-doc update rules, and dropped filler words (`real CLI`, `strictly`, repetitive `Rejected by author:`/`throwaway`). |
| **A12** | 🟢 Nit | RESOLVED | Standardized `Stories and Motion`, replaced `_Avoid_` word `links` with `endpoints`, split `## The Problem` into 5 symmetric bullets, promoted `### 3. API Response Contracts`, and added rationale to Non-Goals bullet 4. |
| **A13** | 🟢 Nit | RESOLVED | Removed unneeded `archify/package.json` `"portal"` script edit from `Detailed Implementation` and root `GATES.md` `OWNS`. |


---

## Round 2 Remediation Ledger (`R1`–`R18`, 2026-12-17)

| ID | Severity | Status | Resolution Applied |
| --- | --- | --- | --- |
| `R1` | Blocker | RESOLVED | Updated story HTML detection in `docs/designDoc/archify-local-portal-endpoints.md` and `archify-portal-catalog-contract.md` to match `id="story-stage-meta"` and `id="archify-story-payload"` via sequential head (64 KiB) + tail (256 KiB) slice reads (`story-stage` wins ties; no 10 MiB read, no streaming overlap, no concurrency pool). |
| `R2` | Blocker | RESOLVED | Specified multi-family bounded `.~archify-<sha256>` matching across `DELIVERY_SIDECAR_SUFFIXES`, `['.browser-check.json']`, `VISUAL_SIDECAR_SUFFIXES` (`archify/bin/visual-check-constants.mjs`), and `['.finalize.json', '.finalize-summary.json']` over raw and NFC/case-folded stems. |
| `R3` | Blocker | RESOLVED | Listed all `pr-pack.receipt.json` fields (`markdown.path`, `views[].html`, `views[].snapshot`, `views[].svgs`, `story.svgs`, `assets[].path`), locked `primaryUrl` precedence, and required `receipt.outDir` relative re-anchoring inside `packRoot` before `containedBy`. |
| `R4` | Blocker | RESOLVED | Aligned `--json` argument errors with `reportArtifactArgumentFailure` (`schemaVersion: 1`, exit `2`), added explicit `cli.mjs` bind-error handling (`exit 1` + JSON on `stdout`), and locked flag bounds (`--port` `0..65535`, `--max-depth >= 0`, `--flag=value`, unknown flags, directory check). |
| `R5` | Blocker | RESOLVED | Added `## Risks & Mitigations` table in `FeatureRange` covering trusted-workspace boundary, same-origin HTML, `Host`/`Sec-Fetch-Site`, symlink/TOCTOU checks, scan caps, head/tail bounds, and refresh/MP4 fallback. |
| `R6` | Major | RESOLVED | Colocated CLI entry at `archify/portal/cli.mjs` (matching `story/cli.mjs` and `pr/cli.mjs`), locked exported signatures for all four modules (`commandPortal`, `scanWorkspace`/`createCatalogStore`, `startPortalServer`, `renderPortalHtml`), and updated `GATES.md` `OWNS:`. |
| `R7` | Major | RESOLVED | Required `resolved.status === 'resolved' && resolved.location.kind === 'existing'`, `containedBy(...).status === 'match'`, and `stat.isFile() === true` (`404` otherwise). |
| `R8` | Major | RESOLVED | Allowlisted exact Code Analysis `<out>/` JSON files (`baseline.json`, `archify.config.json`, `analysis-baseline.json`, `overlay-map.json`), defined `story-media` folder qualification and primary order, locked `item.id` (`"${category}/${slug}"`), `counts` keys, and standalone `.html` ignore behavior. |
| `R9` | Major | RESOLVED | Decoupled internal `maxDirectories: 5000` ceiling from `maxEntries: 2000` allowlisted index cap, enforced caps at directory boundaries with sequential sorted BFS, and standardized `2000` formatting. |
| `R10` | Major | RESOLVED | Unified all 9 extensions under one `fs.createReadStream` responder (`HEAD`, `200`, `206`, `416`), clamped `end = Math.min(end, size - 1)` per RFC 9110, fell back to `200` on suffix/multi-range, and required `finally` cleanup keeping last valid snapshot on refresh error. |
| `R11` | Major | RESOLVED | Added `Sec-Fetch-Site` (`same-origin` or `none`, else `403`) on `?refresh=1` and static `Content-Security-Policy: script-src 'none'` on standalone `.svg` (no per-request CSP nonces on `/`). |
| `R12` | Major | RESOLVED | Consolidated compact `GET /api/catalog.json` object schema and enums in `§3`, added per-segment `encodeURIComponent` and 9-extension MIME table, and synced companion specs (`archify-portal-endpoints-design.md`, `archify-portal-catalog-contract.md`, `archify-portal-ui-contract.md`). |
| `R13` | Major | RESOLVED | Added Git-tracking (`git add`) prerequisite before `pnpm run test:full`, clarified `GATES.md`, prototype files, and `unlazy` verifier invocation, and removed undefined `(Variant A)` / `(Pure Variant B)` labels. |
| `R14` | Major | RESOLVED | Fixed singular `Writes` on lines 20/21/23, split >25-word sentences on lines 32/52/207/208, and rewrote Step 4 prototype removal in active voice. |
| `R15` | Nit | RESOLVED | Removed hardcoded `line 308`, prefixed all ASCII diagram paths with `archify/`, and stated behavioral invariants instead of internal callback syntax. |
| `R16` | Nit | RESOLVED | Added `#### Traversal and Containment Rules` and `§3` module attribution, standardized Step 0–5 imperative headings, promoted `pnpm run test:full` to its own numbered step, and replaced `prototype hygiene` / `Sync`. |
| `R17` | Nit | RESOLVED | Added inline explanations for bounded `.~archify-<sha256>` stems, `archify start`, `story stage`/`story attach`, and `/` or `⌘K` search focus; aligned Overview category names and replaced `&` / filler / passive fragments. |
| `R18` | Nit | REJECTED | Rejected `IC-4` (`fs.stat('.archify')` auto-refresh heuristic) per `IZO-1` to preserve predictable explicit `?refresh=1` (locked Q3). |


---

## Review Loop — Round 1 (`L1-1`–`L1-15`, 2026-12-17)

*   **Status:** Not clean (`2` Blockers, `17` Majors, `10` Nits raw across 6/6 reviewers; `egm-structural`: 0 findings) -> **15 deduplicated fixes auto-accepted and applied**. See `build/egm_artefacts/review_loop_round_1.md`.


## Review Loop — Round 2 (`L2-1`–`L2-6`, 2026-12-17)

*   **Status:** Not clean (`0` Blockers, `6` Majors, `7` Nits raw across 6/6 reviewers; `egm-structural`: 0, `egm-implementation-readiness`: 0, `egm-zoom-out`: 0 Blockers/Majors) -> **6 deduplicated fixes auto-accepted and applied**. See `build/egm_artefacts/review_loop_round_2.md`.


## Review Loop — Round 3 (`L3-1`–`L3-5`, 2026-12-17)

*   **Status:** Not clean (`0` Blockers, `2` Majors, `7` Nits raw across 6/6 reviewers; `egm-zoom-out`, `egm-implementation-readiness`, `egm-codebase-details`: 0 findings; `egm-structural`, `egm-style`: 0 Blockers/Majors) -> **5 deduplicated fixes auto-accepted and applied**. See `build/egm_artefacts/review_loop_round_3.md`.


## Review Loop — Round 4 (Clean Round #1, 2026-12-17)

*   **Status:** **CLEAN (`1 / 2`)** — `0` Blockers, `0` Majors, `4` Nits (`egm-zoom-out`, `egm-design`, `egm-structural`, `egm-implementation-readiness`, `egm-codebase-details`: all `No findings`; `egm-style`: 4 cosmetic Nits). Zero edits applied; text held frozen for Round 5 confirmation. See `build/egm_artefacts/review_loop_round_4.md`.


## Review Loop — Round 5 (Clean Round #2 — CONVERGED, 2026-12-17)

*   **Status:** **CLEAN (`2 / 2` — CONVERGED)** — `0` Blockers, `0` Majors, `4` Nits (`egm-zoom-out`, `egm-design`, `egm-structural`, `egm-implementation-readiness`: all `No findings`; `egm-codebase-details`: 1 diagram Nit; `egm-style`: 3 Nits). Zero edits applied. See `build/egm_artefacts/review_loop_round_5.md`.
