# Stage 9 — Implementation Readiness Review Report (Round 2)

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (`DetailedRange`, lines 185..222, with lines 1..184 as design context)
*   **Standard:** `implementation-readiness-standard.md`
*   **Reviewers:** `egm-implementation-readiness`, `egm-codebase-details`, `egm-style`
*   **Date:** 2026-12-17

---

## Part 1: Implementation Readiness Critic (`egm-implementation-readiness`)

**Verdict:** Needs revision before coding (1 Blocker, 4 Majors, 1 Nit).

### `IR-1` [Blocker] — CLI `--json` Error Contract Mismatch and Unspecified Validation Bounds
* **Affected Scope:** Lines 92–95, 195, 202, 208 (`archify/bin/portal.mjs`, `archify/bin/archify.mjs`)
* **Finding:** `archify.mjs:308` routes `rejectCliArgument` errors to `reportArtifactArgumentFailure` (`{ schemaVersion: 1, ok: false, command: "portal", stage: "arguments", error, diagnostics }`, exit `2`), contradicting line 95's `{ "ok": false, "error": "..." }`. Runtime bind errors (`EADDRINUSE`) are unhandled by `archify.mjs:307` unless caught in `portal.mjs`, with no specified `--json` schema or output stream. Flag validation bounds (`--port` `0..65535`, `--max-depth`, unknown flags, `--flag=value`, non-directory `[dir]`, >1 positional arg) are omitted.
* **Concrete Fix:** Lock exact flag parsing/validation bounds, adopt `reportArtifactArgumentFailure` for argument errors (exit `2`), and specify explicit `portal.mjs` bind-error handling (exit `1` + explicit `--json` schema on `stdout`).

### `IR-2` [Major] — Missing Exported Signatures and Dispatch Contract Across the Four New Modules
* **Affected Scope:** Lines 195–198, 202 (`portal.mjs`, `catalog.mjs`, `server.mjs`, `ui.mjs`, `archify.mjs`)
* **Finding:** Export names, option objects, return shapes, and in-process vs. `runNode` dispatch for `case 'portal':` are omitted for `portal.mjs`, `catalog.mjs`, and `server.mjs`.
* **Concrete Fix:** Specify exact exported signatures (`commandPortal(args)`, `scanWorkspace`/`createCatalogStore`, `startPortalServer`, `renderPortalHtml()`) and in-process dispatch in `archify.mjs`.

### `IR-3` [Major] — Bounded Sidecar Matching Cites Only `DELIVERY_SIDECAR_SUFFIXES`
* **Affected Scope:** Lines 79–81, 104, 196 (`catalog.mjs`)
* **Finding:** `DELIVERY_SIDECAR_SUFFIXES` only contains `.delivery*.json` suffixes, omitting `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, and `.visual-check.json`. Calling `boundedSidecarStem` with only `DELIVERY_SIDECAR_SUFFIXES` misses other bounded receipt families.
* **Concrete Fix:** Specify matching against each receipt family's suffix array (`delivery-paths.mjs`, `visual-check-constants.mjs`, `visual-check-paths.mjs`, `finalize.mjs`).

### `IR-4` [Major] — Underspecified `catalog.json` Field Shapes and `story-media` Primary Selection
* **Affected Scope:** Lines 112–129, 196, 207 (`catalog.mjs`)
* **Finding:** Omits `item.id` format, `counts` object keys (`total` vs. 5 categories), and deterministic `primaryUrl`/`updatedAt` selection priority for `story-media` folders lacking `.html`.
* **Concrete Fix:** Lock `id: "${category}/${slug}"`, `counts: { total, diagrams, explainer, analysis, stories, pr }`, and `story-media` priority order (`.mp4` > `.webm` > `-dark.svg` > `-light.svg` > `-still-*.svg` > lexicographical POSIX filename).

### `IR-5` [Major] — `containedBy` / `resolvePhysicalLocation` Must Explicitly Require Existing Regular Files
* **Affected Scope:** Lines 137, 196–197 (`catalog.mjs`, `server.mjs`)
* **Finding:** `containedBy` returns `status === 'match'` for non-existent `'future'` paths and directories. Checking only `status === 'match'` lets vanished files or directories reach `createReadStream`.
* **Concrete Fix:** Require `resolved.status === 'resolved' && resolved.location.kind === 'existing'`, `containedBy(root, resolved.location.path).status === 'match'`, and `stat.isFile() === true`, returning `404` otherwise.

### `IR-6` [Nit] — Unenumerated MIME Table, Minor Spec Drift, and Bare `gate-check.mjs` Command
* **Affected Scope:** Lines 197, 217, 222
* **Concrete Fix:** Tabulate exact `Content-Type` strings for all 9 extensions, widen line 217 to sync companion spec drift, and qualify `gate-check.mjs` with its invocation path.

---

## Part 2: Codebase Details Auditor (`egm-codebase-details`)

**Verdict:** FAIL (3 Blockers, 2 Majors, 1 Nit).

### Verified Clean References
- `archify/bin/archify.mjs`: `dispatchCommand` (L164), `commandDoctor()` tuples (L49–69), `--json` allowlist (L308), `soleCommandHelp` (L190–191).
- `archify/bin/cli/runtime.mjs`: `TYPES` (L9), `COMMAND_USAGE` (L15), `rejectCliArgument` (L79/L558).
- `archify/renderers/shared/path-semantics.mjs`: `resolvePhysicalLocation` (L586), `containedBy` (L950), `sidecarNamespaceComponentKey` probe-file warning (L654, L760).
- `archify/bin/open-artifact.mjs`: `openLoopbackUrl` (L132).
- Prototype files `archify/portal/portal-prototype.html`, `archify/portal/serve-prototype.mjs`, and root `GATES.md` exist.

### `CB-1` [Blocker] — Story HTML Substring Check Uses `#`-Prefixed CSS Selectors That Never Exist in Emitted HTML
* **Affected Scope:** Lines 112, 196 vs. `archify/story/story-stage-html.mjs:278`, `archify/story/story-attachment.mjs:16`
* **Evidence:** Emitted HTML contains `<script type="application/json" id="story-stage-meta">` and `<script id="archify-story-payload" type="application/json">`, NEVER `#story-stage-meta` or `#archify-story-payload`. Calling `html.includes('#story-stage-meta')` will match zero real story HTML files.
* **Concrete Fix:** Update line 112 to match `id="story-stage-meta"` and `id="archify-story-payload"` while keeping the normalized `storyMarker` catalog enum (`"#story-stage-meta" | "#archify-story-payload" | null`) distinct.

### `CB-2` [Blocker] — Bounded Sidecar Matching Omits Visual/Browser/Finalize Suffix Sets & NFC/Case-Folded Stems
* **Affected Scope:** Lines 79–81, 104, 196, 207 vs. `delivery-paths.mjs:4–8`, `sidecar-path.mjs:10–38`, `visual-check-constants.mjs:17–23`, `visual-check-paths.mjs:31–37, 77–84`, `finalize.mjs:582–599`
* **Evidence:** Each receipt family uses a different suffix array (`DELIVERY_SIDECAR_SUFFIXES` max 22B, `['.browser-check.json']` 19B, `VISUAL_SIDECAR_SUFFIXES` max 33B, `['.finalize.json', '.finalize-summary.json']` derived from `browserCheckSidecarPaths`), and macOS/case-insensitive filesystems NFC-normalize and case-fold the stem before hashing.
* **Concrete Fix:** Match each receipt kind against its real suffix set (`DELIVERY_SIDECAR_SUFFIXES`, `['.browser-check.json']`, `VISUAL_SIDECAR_SUFFIXES`, `['.finalize.json', '.finalize-summary.json']`) over both raw and NFC/case-folded stems.

### `CB-3` [Blocker] — PR Pack Attachment Omits `views[].html`/`snapshot`, `primaryUrl`, Object-Shaped `svgs`, and Absolute Path Re-Anchoring
* **Affected Scope:** Lines 113, 126, 196, 207 vs. `archify/pr/build.mjs:137–138, 180–275, 300–318`
* **Evidence:** `buildPrPack` emits `receipt.views[].html`, `receipt.views[].snapshot`, object-shaped `receipt.views[].svgs` (`{ light?, dark? }`), nullable `receipt.story.svgs`, and **absolute** paths (`path.resolve(outDir)`). Moved/copied PR packs will fail `containedBy` unless re-anchored via `path.relative(receipt.outDir, filePath)`. `primaryUrl` precedence for PR packs is also omitted.
* **Concrete Fix:** List all actual `pr-pack.receipt.json` fields (`markdown.path`, `views[].html`, `views[].snapshot`, `Object.values(views[].svgs || {})`, `Object.values(story?.svgs || {})`, `assets[].path`), define `primaryUrl` precedence (`views[].html` -> `pr-pack.md` -> `pr-pack.receipt.json`), and re-anchor absolute paths via `path.relative(receipt.outDir, p)` inside `packRoot` before `containedBy`.

### `CB-4` [Major] — `--json` Argument-Failure Envelope & Unhandled Bind Errors
* **Affected Scope:** Lines 92, 95, 195, 202 vs. `archify/bin/archify.mjs:306–313`, `archify/bin/cli/runtime.mjs:485–525`
* **Evidence:** Same codebase mismatch as `IR-1` / `ZO-2`: `reportArtifactArgumentFailure` emits `{ schemaVersion: 1, ok: false, command, stage: "arguments", error, diagnostics }`, and `EADDRINUSE` must be caught in `portal.mjs`.
* **Concrete Fix:** Align line 95 with `reportArtifactArgumentFailure` and specify explicit `portal.mjs` bind-error handling (`exit 1`).

### `CB-5` [Major] — `pnpm run test:full` Requires New `archify/` Files to Be Git-Tracked & Bare `gate-check.mjs`
* **Affected Scope:** Lines 202, 221–222 vs. `scripts/stage-clean-skill.mjs:67–89`, `test/skill-installation.test.mjs:72, 129–137`
* **Evidence:** `stageCleanSkill` runs `git ls-files --stage -z -- archify`. Adding `portal` files to `commandDoctor()` in tracked `archify.mjs` causes `test/skill-installation.test.mjs` (`pnpm run test:full`) to fail until the new files are tracked/staged in Git. Also, `gate-check.mjs` is not in the repo or `package.json`.
* **Concrete Fix:** Note the Git-tracking prerequisite before `pnpm run test:full` and specify the full `unlazy` `gate-check.mjs` invocation path.

### `CB-6` [Nit] — Range Extension Drift vs. `archify-portal-catalog-contract.md:85`
* **Affected Scope:** Lines 139, 217 vs. `docs/specs/archify-portal-catalog-contract.md:85`
* **Concrete Fix:** Align `Range`-eligible extensions across both documents.

---

## Part 3: Style Critic Lens (`egm-style`, `DetailedRange` lines 185..222)

Summary: 0 Blockers, 3 Majors, 4 Nits.

### `STY9-1` [Major] — Line 208 (49-Word Run-On Sentence)
* **Concrete Fix:** Split `test/portal-server.test.mjs` coverage into four short active-voice sub-bullets (<=23 words each).

### `STY9-2` [Major] — Line 207 (Incomplete 5-Category List & 27-Word Sentence)
* **Concrete Fix:** List all five categories in one <=24-word sub-bullet, move secondary checks to sub-bullets, and drop filler `Also`.

### `STY9-3` [Major] — Lines 212–213 (Passive Voice `is created` & Repeated `Remove`)
* **Concrete Fix:** Rewrite in active voice (`Remove this file after you create ...`).

### `STY9-4` [Nit] — Line 196 (27-Word Bullet & Vague `pure`)
* **Concrete Fix:** Split into two short active sentences (18 and 14 words).

### `STY9-5` [Nit] — Line 221 (Buried `pnpm run test:full`)
* **Concrete Fix:** Promote `pnpm run test:full` to its own numbered verification step.

### `STY9-6` [Nit] — Lines 189, 215 (Inconsistent Heading Grammar)
* **Concrete Fix:** Standardize headings (`### 0. Verify Pre-Coding Acceptance Gates` and `### 5. Update Companion Docs and Run Verification Commands`).

### `STY9-7` [Nit] — Lines 191, 217 (`prototype hygiene`, `Sync` vs. `Update`)
* **Concrete Fix:** Replace `prototype hygiene` with `prototype file removal`, and use `Update` consistently on line 217.
