# Stage 8 — Intermediate Zoom Out Review Report (Round 2)

*   **Target:** `docs/designDoc/archify-local-portal-endpoints.md` (lines 1..222)
*   **Inputs Audited:** Stage 5 (`zoom_out_report.md`), Stage 6 (`comprehension_report.md`), Stage 7 (`critic_report.md`), and GoldfishContext contracts.
*   **Reviewer:** `egm-zoom-out`
*   **Date:** 2026-12-17
*   **Verdict:** Conditional Pass — 0 Blockers, 5 Major, 2 Nits.

The core v1 architecture remains lean and well-pruned against YAGNI. However, several fixes proposed across Stages 5–7 would introduce premature optimization, asymmetric heuristics, or unnecessary security/configuration plumbing if adopted verbatim. Below are the simplicity guardrails and resolution directives.

---

### `IZO-1` — Reject `IC-4` (`fs.stat('.archify')` Auto-Refresh Heuristic) as YAGNI and Asymmetric Complexity
* **Severity:** Major
* **Affected Scope:** Stage 5 `IC-4` → `Alternatives Considered — Alternative E` (lines 173–177) and `Technical Plan §2` (line 121)
* **Simplicity Rationale:** `IC-4` adds filesystem `stat` I/O to a cached endpoint for a partial heuristic that only detects top-level `.archify/` changes while missing nested edits, `analysis/`, `pr-pack`, and non-`.archify/` stories. Asymmetric auto-refresh is worse than predictable explicit refresh and contradicts locked Q3 in `archify-portal-catalog-contract.md`.
* **Concrete Recommendation:** Reject `IC-4` for v1. Keep the cached startup scan plus explicit single-flight `GET /api/catalog.json?refresh=1`.

### `IZO-2` — Prune Over-Engineering from Story-Marker Scanning Fixes (`IC-1` Streaming Overlap & `DES-3` Custom Concurrency Pool)
* **Severity:** Major
* **Affected Scope:** Stage 5 `IC-1` and Stage 7 `DES-3` → `Technical Plan §2 — Classifier Precedence` (lines 108–112)
* **Simplicity Rationale:** `IC-1`'s overlapping-chunk full-file stream still reads entire multi-MB non-story `.html` files to EOF, and `DES-3`'s custom async concurrency pool adds unnecessary semaphore complexity while complicating deterministic traversal.
* **Concrete Recommendation:** Adopt only exact script-tag marker matching (`id="story-stage-meta"` / `id="archify-story-payload"`) via a fixed **head + tail slice read** (two `fh.read` calls on bounded head/tail windows), executed sequentially during the sorted BFS walk.

### `IZO-3` — Avoid Multi-Knob Cap Surfaces and Transactional Bundle Rollback in `DES-4` / `IC-2`
* **Severity:** Major
* **Affected Scope:** Stage 5 `IC-2` and Stage 7 `DES-4` → `Technical Plan §2` (line 102)
* **Simplicity Rationale:** Adding multiple CLI cap knobs or transactional rollback logic turns a simple bounded BFS into over-engineered indexing machinery.
* **Concrete Recommendation:** Keep the CLI flag surface unchanged (`--max-depth` only). Use one internal directory-visit safety ceiling alongside the `2000` allowlisted-file index cap, traverse sequentially in lexicographically sorted order, and enforce the cap at **directory boundaries** so matched bundle directories index atomically with zero rollback machinery.

### `IZO-4` — Scope Down `DES-2` CSP Hardening to Avoid Per-Request Nonce Plumbing on `/`
* **Severity:** Major
* **Affected Scope:** Stage 7 `DES-2` → `Technical Plan §4–§5` (lines 131–145)
* **Simplicity Rationale:** Enforcing a strict CSP on `/` requires per-request nonce/hash plumbing without closing the same-origin threat model (delivered `.html` artifacts on the same origin must execute their own inline JS).
* **Concrete Recommendation:** Keep only the low-complexity, high-leverage parts of `DES-2`: document the single-user trusted-workspace boundary in `## Risks & Mitigations`, reject cross-site `?refresh=1` when `Sec-Fetch-Site` is present and not `'same-origin'`/`'none'` (`403`), and optionally send a static `Content-Security-Policy` header on standalone `.svg` endpoints if verified not to break exported SVGs. Do **not** add per-request CSP nonce machinery to `/`.

### `IZO-5` — Resolve `Range` Extension Drift via Uniform Streaming (`ZO-3` / `IC-3`) Instead of Maintaining Extension Lists (`DES-7` / `STR-3`)
* **Severity:** Major
* **Affected Scope:** Stage 5 `ZO-3`/`IC-3` vs. Stage 7 `DES-6`/`DES-7`/`STR-3` → `Technical Plan §4` (lines 138–139)
* **Simplicity Rationale:** Maintaining an extension-gated `Range` allowlist preserves an unnecessary branch and `HEAD`/`GET` mismatch; implementing suffix-range parsing (`bytes=-<n>`) adds parser complexity for a rare edge case.
* **Concrete Recommendation:** Route **all** indexed artifact files through one uniform `fs.createReadStream` responder (`HEAD`, `200`, `206`, `416`, always sending `Accept-Ranges: bytes` and `Content-Length`). Adopt `Math.min(end, size - 1)` end-clamping, and fall back to `200` on suffix ranges and multi-range headers.

### `IZO-6` — Guard Against Spec Bloat When Applying `STR-2` and `COMP-1`..`COMP-4`
* **Severity:** Nit
* **Affected Scope:** Stage 6 `COMP-1`..`COMP-4` and Stage 7 `STR-2` → `Technical Plan §2–§3` (lines 102–129) and `Detailed Implementation` (lines 185–222)
* **Concrete Recommendation:** Keep each fix tight (1–2 sentences or a compact JSON field sketch in `§3` referencing the catalog contract rather than duplicating full tables). Replace internal workflow jargon in Step 0 (`"runnable oracles"`, `"prototype hygiene"`) with plain descriptions and a link to `GATES.md`.

### `IZO-7` — Colocate Portal CLI Entry at `archify/portal/cli.mjs` (`ZO-5`)
* **Severity:** Nit
* **Affected Scope:** Technical Plan diagram (lines 74–88), §1 (line 90), Detailed Implementation §1–§2 (lines 195–203)
* **Concrete Recommendation:** Colocate the CLI entry at `archify/portal/cli.mjs` (lazily imported from `archify/bin/archify.mjs`, matching `archify/story/cli.mjs` and `archify/pr/cli.mjs`) so the entire portal subsystem lives under `archify/portal/`.

---

### Stage 5–7 Fixes Confirmed Clean for Adoption
* `ZO-1`, `ZO-2`, `ZO-4`/`COMP-6`/`STR-6`, `DES-1`/`STR-1`, `DES-5`, `COMP-2`/`COMP-3`/`COMP-5`/`COMP-7`, and `STY7-1`..`STY7-9` are clean, simplicity-preserving fixes.
