# Stage 7 — Critic Review Report (Round 2)

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (`FeatureRange`, lines 1..184)
*   **Standard:** `feature-spec-standard.md`
*   **Reviewers:** `egm-design`, `egm-structural`, `egm-style`
*   **Date:** 2026-12-17

---

## Part 1: Design Critic Lens (`egm-design`)

### `DES-1` — Missing `Risks & Mitigations` (`Risks & Limits`) Section
* **Severity:** Blocker
* **Affected Scope:** Lines 1–184 (entire `FeatureRange`)
* **Critique:** `feature-spec-standard.md` requires a dedicated `Risks & Limits` / `Risks & Mitigations` section covering constraints, failure modes, security implications, scalability limits, and mitigations. `FeatureRange` omits it, leaving residual risks (same-origin artifact execution, truncation blind spots, video seeking edge cases, stale cache on refresh failure) undocumented.
* **Concrete Fix:** Add `## Risks & Mitigations` inside `FeatureRange` enumerating security, scalability, discovery-accuracy, and operational failure modes with mitigations and explicit v1 residual limits.

### `DES-2` — Unmitigated Same-Origin Active HTML/SVG Execution & Cross-Site `?refresh=1` Trigger
* **Severity:** Major
* **Affected Scope:** Lines 131–145 (`HTTP Server` and `UI`)
* **Critique:** Delivered `.html` and `.svg` artifacts share the same origin (`http://127.0.0.1:<port>`) as `/` and `/api/*` with no `Content-Security-Policy`, allowing untrusted `.html`/`.svg` scripts to read `/api/catalog.json` or mutate Portal `localStorage`. Furthermore, `Host` validation stops DNS rebinding but does not stop cross-site `<img src="http://127.0.0.1:<port>/api/catalog.json?refresh=1">` triggers from causing local disk-scan DoS.
* **Concrete Fix:** Document the v1 Workspace Root trust boundary in `Risks & Mitigations`; send a restrictive `Content-Security-Policy` on standalone `.svg` endpoints (and `/` UI); reject cross-site `?refresh=1` when `Sec-Fetch-Site` is present and not `'same-origin'`/`'none'` (returning `403`).

### `DES-3` — `stories` Classifier: 10 MiB Per-File Read Cap & False-Positive Substring Matching
* **Severity:** Major
* **Affected Scope:** Lines 108, 112 (`Classifier Precedence`)
* **Critique:** Reading every `.html` file up to 10 MiB risks multi-GiB I/O spikes, contradicts `archify-portal-catalog-contract.md` line 102 (payload near EOF in >10 MiB files), and checking bare `#story-stage-meta` / `#archify-story-payload` causes false positives on docs/HTML that mention those strings in prose (hijacking other categories due to highest precedence).
* **Concrete Fix:** Match exact script tag markers (`id="story-stage-meta"`, `id="archify-story-payload"`) via bounded head + tail window reads (e.g., first 64 KiB + last 256 KiB) with bounded async concurrency.

### `DES-4` — Ambiguous `maxEntries: 2000` Semantics, Non-Deterministic Async BFS, and Partial Bundles
* **Severity:** Major
* **Affected Scope:** Line 102 (`Discovery and Catalog Engine`)
* **Critique:** `"2000 indexed/visited file entries"` conflates walk limits with catalog size; unspecified async BFS level-order awaiting makes cap truncation non-deterministic; halting mid-directory can half-index multi-file bundles (e.g., `pr-pack.receipt.json` without `views/*.html`).
* **Concrete Fix:** Split and name `maxVisitedEntries` vs. `maxIndexedArtifacts`, specify deterministic sorted level-order traversal, and define bundle atomicity when a bundle root is matched.

### `DES-5` — Unbounded `"present config/map JSON"` in Code Analysis Bundle Root `<out>/`
* **Severity:** Major
* **Affected Scope:** Line 114 (`Classifier Precedence` — `analysis` row)
* **Critique:** If `<out>` is `.` (workspace root), an open-ended scan of `<out>/` for "present config/map JSON" could expose unrelated repo-root `.json` files (`package.json`, `tsconfig.json`, or local secret configs) over HTTP.
* **Concrete Fix:** Replace with an explicit allowlist of exact Code Analysis filenames (`archify.config.json`, `analysis-baseline.json`, `overlay-map.json`, `baseline.json`) and exclude arbitrary `.json` files.

### `DES-6` — RFC 9110 `Range` Streaming Gaps & Unspecified `?refresh=1` Failure Handling
* **Severity:** Major
* **Affected Scope:** Lines 121, 138–139 (`Discovery` and `HTTP Server`)
* **Critique:** Per RFC 9110 §14.1.2, `start < size` with `end >= size` must clamp `end = size - 1` and return `206` (not `416`); `200 OK` `GET` responses also need `Accept-Ranges: bytes` and `Content-Length`; suffix ranges (`bytes=-<n>`) are unaddressed; and `inFlightScan` error recovery (`finally` cleanup + retaining last valid snapshot vs. `500`/`503`) is unspecified.
* **Concrete Fix:** Lock RFC 9110 clamping (`416` only when `size === 0`, `start >= size`, or `start > end`), send `Accept-Ranges: bytes` on `200 GET` for range-capable assets, document suffix-range policy, and specify `inFlightScan` `finally` cleanup and failure behavior.

### `DES-7` — Companion Spec Drift, Prototype Jargon, and Missing Input/URL Edge-Case Bounds
* **Severity:** Nit
* **Affected Scope:** Lines 93–95, 102, 126, 136, 139, 179
* **Critique:** Undocumented drift against `archify-portal-catalog-contract.md` (12 vs. 7 ignored dirs; 5 vs. 3 `Range` extensions); undefined `(Variant A)` / `(Pure Variant B)` labels (line 179); missing per-segment `encodeURIComponent` requirement on catalog URL emission (line 126); unspecified `--port` (`0..65535`) and `--max-depth` integer bounds (lines 93–95).
* **Concrete Fix:** Reconcile companion spec drift, remove variant jargon, specify per-segment `encodeURIComponent`, and state `--port` and `--max-depth` bounds.

---

## Part 2: Structural Critic Lens (`egm-structural`)

*Formatting & syntax checks passed:* H1→H2→H3→H4 nesting has no skipped levels; Markdown table borders are consistent; fenced code blocks are closed; all 5 relative links resolve cleanly.

### `STR-1` — Missing Mandatory `Risks & Mitigations` (`Risks & Limits`) Section
* **Severity:** Blocker
* **Affected Scope:** Document-wide (`FeatureRange`, lines 1–184; expected after line 184)
* **Critique:** Omission of mandatory `Risks & Limits` / `Risks & Mitigations` H2 required by `feature-spec-standard.md`.
* **Concrete Fix:** Add `## Risks & Mitigations` after `## Alternatives Considered` with concrete failure modes, security boundaries, scalability limits, and mitigations.

### `STR-2` — Fragmented and Asymmetric `GET /api/catalog.json` Schema in `Technical Plan §3`
* **Severity:** Major
* **Affected Scope:** Lines 118–119 (`§2`) and lines 124–129 (`§3`)
* **Critique:** `GET /api/health` and `GET /api/diagnostics.json` show explicit JSON shapes, whereas `GET /api/catalog.json` omits `items[]`, `files[]`, and `receipts[]` object shapes, and scatters enums back in `§2`.
* **Concrete Fix:** Consolidate the complete `schemaVersion: 1` `GET /api/catalog.json` object schema and enums into `§3` and cross-reference from `§2`.

### `STR-3` — Cross-Reference Drift Against Linked "Locked" Contracts
* **Severity:** Major
* **Affected Scope:** Lines 44, 102, 139, 144
* **Critique:** Line 44 claims contracts are locked in companion specs, yet this doc diverges on ignored directories (12 vs. 7), `Range` extensions (5 vs. 3), and search shortcut (`/` vs. `/` or `⌘K`), while `archify-portal-endpoints-design.md` still mentions "detail drawer".
* **Concrete Fix:** Reconcile the differences or explicitly note that this doc supersedes those clauses and sync the companion specs.

### `STR-4` — Undefined Prototype Variant Labels in `Alternative F`
* **Severity:** Major
* **Affected Scope:** Line 179
* **Critique:** `(Variant A)` and `(Pure Variant B)` are never defined in `FeatureRange`.
* **Concrete Fix:** Rename heading to `### Alternative F: Slide-Over Drawer or 3-Column Pinned Inspector`.

### `STR-5` — Asymmetric H3 Module Attribution and Orphan H4 in `Technical Plan`
* **Severity:** Nit
* **Affected Scope:** Lines 90, 100, 106, 124, 131, 141
* **Critique:** `### 3. API Response Contracts` lacks module attribution unlike `§1`, `§2`, `§4`, `§5`; `§2` has a single orphan H4 (`#### Classifier Precedence...`) without a sibling H4 above line 102.
* **Concrete Fix:** Add module attribution to `### 3.` and add `#### Traversal and Containment Rules` above line 102.

### `STR-6` — Inconsistent Path Prefixes in ASCII Diagram and Hardcoded Source Line Number
* **Severity:** Nit
* **Affected Scope:** Lines 70–88, 92
* **Critique:** Reused modules in the ASCII diagram omit `archify/` prefix while new modules include it; line 92 hardcodes volatile `line 308`.
* **Concrete Fix:** Prefix all paths consistently with `archify/` and replace `line 308` with the hook/symbol name.

---

## Part 3: Style Critic Lens (`egm-style`)

Summary: 0 Blockers, 4 Majors, 5 Nits.

### `STY7-1` — Subject-Verb Number Mismatch in `## The Problem`
* **Severity:** Major
* **Affected Scope:** Lines 19–23
* **Critique:** Singular categories (`Explainer`, `Code Analysis`, `PR Review`) use `Write` instead of `Writes`.
* **Concrete Fix:** Use `Writes` on lines 20, 21, and 23.

### `STY7-2` — Ambiguous Metric `indexed/visited file entries` and `2000` vs. `2,000`
* **Severity:** Major
* **Affected Scope:** Lines 102, 177
* **Critique:** `indexed/visited` conflates two distinct counts; `2000` vs. `2,000` mixes number formatting.
* **Concrete Fix:** Name one metric (or split clearly) and standardize number formatting across lines 102 and 177.

### `STY7-3` — Undefined Prototype Labels `(Variant A)` / `(Pure Variant B)`
* **Severity:** Major
* **Affected Scope:** Line 179
* **Concrete Fix:** Remove the parenthetical labels.

### `STY7-4` — Two Sentences Exceed 25-Word ASD-STE100 Cap
* **Severity:** Major
* **Affected Scope:** Lines 32 and 52
* **Critique:** Line 32 (26 words after lead-in) and line 52 sentence 2 (26 words) exceed the 25-word description cap.
* **Concrete Fix:** Split each into two short active sentences (<=25 words each).

### `STY7-5` — Category Naming Drift in `## Overview`
* **Severity:** Nit
* **Affected Scope:** Line 11
* **Concrete Fix:** Align with canonical `GLOSSARY.md` names: `Native Diagrams (10 types), Explainer, Code Analysis, Stories and Motion, and PR Review`.

### `STY7-6` — Imprecise Modifier `a pr-pack.receipt.json directory`
* **Severity:** Nit
* **Affected Scope:** Line 62
* **Concrete Fix:** Change to `a PR pack directory with pr-pack.receipt.json`.

### `STY7-7` — Verb Inconsistency (`Emit exit code 1` vs. `exit with code 0`)
* **Severity:** Nit
* **Affected Scope:** Line 95
* **Concrete Fix:** Change to `Exit with code 1 on bind errors (EADDRINUSE).`

### `STY7-8` — Omitted UI Control Noun (`Place Dark/Light at the top`)
* **Severity:** Nit
* **Affected Scope:** Line 144
* **Concrete Fix:** Change to `Place the Dark/Light theme toggle at the top...`.

### `STY7-9` — Ampersands, Filler Word `purely`, and Passive Fragment
* **Severity:** Nit
* **Affected Scope:** Lines 104, 110, 120, 121, 171
* **Concrete Fix:** Replace `&` with `and` on lines 110, 120, 121; drop `purely` on line 104; rewrite line 171 as a full active sentence.
