# Archify Portal Catalog, Discovery, and HTTP Security Contract (S-1051)

This contract specifies the `schemaVersion: 1` JSON payloads, five-category single-root discovery rules, and read-only HTTP serving invariants for `archify portal [dir]`. Every timestamped `.archify/` run stays directly addressable as its own entry. Standalone story media attaches only beside verified Archify artifacts or inside `.archify/`. All file serving enforces `path-semantics.mjs` containment, a strict MIME allowlist, and HTTP `Range` streaming.

## Terms

See [GLOSSARY.md](../../GLOSSARY.md) for `Artifact Category`, `Portal`, `Artifact Endpoint`, `Receipt`, `Artifact Catalog`, and `Workspace Root`.

## Why

The catalog schema, five-category discovery rules, scan bounds, and HTTP file-serving security rules must be locked before implementing `archify portal [dir]` or drafting `egm-draft`. This prevents any implementer from inventing ad hoc conventions.

## Locked decisions

### Q1: Multiple timestamped `.archify/` runs

**Decision: Option A — keep every timestamped folder as its own catalog entry (`<slug>-<YYYYMMDD-HHMMSS>`), sorted newest-first.**

| Option | User experience | Technical correctness | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A: Keep every timestamped folder as its own entry (`<slug>-<YYYYMMDD-HHMMSS>`), newest-first** | mixed | good | good | good |
| B: Expose newest run at `<slug>` and nest older runs under `history[]` | good | mixed | mixed | good |
| C: Index only the newest run per `<type>-<slug>` | mixed | poor | mixed | good |

- **Why A won:** Each disk folder maps one-to-one to a deterministic URL under `/artifacts/<category>/<slug>/<file>` with zero hidden runs or collapsing logic. Its weakest axis is user experience: repeated regenerations appear as separate entries until the Portal UI groups or filters them.
- **Why B lost:** Collapsing runs under `history[]` complicates URL routing and breaks bookmarks whenever a newer run replaces `<slug>`.
- **Why C lost:** Dropping older runs hides valid historical outputs without telling the reader.

### Q2: Story video and dual-theme SVG discovery

**Decision: Option A — attach `.mp4`, `.webm`, `<stem>-light.svg`, `<stem>-dark.svg`, and `<stem>-still-*.svg` only when they sit beside a verified Archify HTML or receipt, or inside `.archify/`. Log skipped media in `GET /api/diagnostics.json`.**

| Option | User experience | Technical correctness | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A: Attach media beside verified Archify HTML/receipts or inside `.archify/`, log skips in diagnostics** | mixed | good | good | good |
| B: Index every `.mp4`, `.webm`, and `-light.svg`/`-dark.svg` under the Workspace Root | good | poor | poor | mixed |
| C: Ignore standalone story videos and SVGs until `story` CLI writes a receipt | poor | good | good | good |

- **Why A won:** Scoping loose media to `.archify/` and verified artifact directories prevents false positives on unrelated repository files while surfacing skipped media transparently in `/api/diagnostics.json`. Its weakest axis is user experience: a standalone `.mp4` saved in an arbitrary folder outside `.archify/` will not appear until moved into `.archify/`.
- **Why B lost:** Broad media scanning indexes unrelated repository videos, fixtures, and icons.
- **Why C lost:** Hiding existing `story video` and `story svg` outputs breaks the five-category portal goal.

### Q3: Scan bounds, refresh behavior, and HTTP file-serving defaults

**Decision: Option A — max depth 5, default ignore list, 2,000-entry cap, cached catalog refreshed via `GET /api/catalog.json?refresh=1`, strict MIME allowlist, per-request `path-semantics.mjs` containment, and HTTP `Range` (`206`/`416`) streaming.**

| Option | User experience | Technical correctness | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A: Bounded startup scan (depth 5, cap 2,000), `?refresh=1`, strict MIME allowlist, `path-semantics.mjs` check, `Range` streaming** | mixed | good | good | good |
| B: Same bounds and serving rules plus continuous `fs.watch` auto-refresh | good | mixed | mixed | mixed |
| C: Synchronous full rescan on every `GET /api/catalog.json` request with no cap | good | poor | poor | poor |

- **Why A won:** Bounded scanning with explicit `?refresh=1` avoids OS file-watcher descriptor leaks and keeps startup fast on large monorepos. Its weakest axis is user experience: newly generated artifacts require clicking Refresh or requesting `?refresh=1`.
- **Why B lost:** Recursive `fs.watch` behaves inconsistently across macOS, Linux, and Windows and leaks descriptors on large trees.
- **Why C lost:** Unbounded synchronous rescans stall the event loop and risk memory exhaustion.

## Concrete Contract Specification

### 1. `GET /api/catalog.json` (`schemaVersion: 1`)

- Returns `application/json; charset=utf-8` with `Cache-Control: no-store`.
- Top-level fields: `schemaVersion` (`1`), `mode` (`"read-only"`), `generatedAt` (ISO-8601), `rootName` (basename only), `counts` (`{ total, diagrams, explainer, analysis, stories, pr }`), and `items[]` sorted newest-first by `updatedAt`, then deterministic `id` (`"${category}/${slug}"`).
- Each item carries: `id`, `category` (`"diagrams" | "explainer" | "analysis" | "stories" | "pr"`), `type`, `slug`, `title`, `updatedAt`, `verification` (`"verified" | "partial" | "unverified"`), `storyMarker`, `primaryUrl` (portal-relative `artifacts/<category>/<slug>/<relPath...>`), `files[]` (`{ name, role, mime, bytes, url }`), and `receipts[]` (`{ name, kind, url }`).

### 2. Five-Category Real-CLI Discovery Rules

1. **Native Diagrams (10 types):** Match `.html` files with `.delivery.json`, `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, or `.visual-check.json` (resolving bounded `.~archify-<sha256>` stems via `sidecar-path.mjs`), plus sibling `.svg` files.
2. **Explainer (1 type):** Match `explainer` `.html` files with delivery/finalize receipts, attaching any pre-exported sibling `.pdf`, `.png`, or `.webp` files.
3. **Code Analysis:** Match `analysis/repo.analysis.html` and sibling `overview.json`, `findings.json`, `module-graph.json`, `review.json`, `raw-facts.json`, `view-context.json`, plus allowlisted parent `baseline.json`, `archify.config.json`, `analysis-baseline.json`, and `overlay-map.json` when present.
4. **Stories and Motion:** Read bounded head (64 KiB) and tail (256 KiB) slices of candidate `.html` files for `id="story-stage-meta"` (`story stage`) or `id="archify-story-payload"` (`story attach`), plus sibling or `.archify/` `.mp4`, `.webm`, `<stem>-light.svg`, `<stem>-dark.svg`, and `<stem>-still-*.svg`.
5. **PR Review:** Match `pr-pack.receipt.json` (`kind: "pr-pack-receipt"`), re-anchoring absolute receipt paths via `receipt.outDir` for `markdown.path`, `views[].html`, `views[].snapshot`, `views[].svgs`, `story.svgs`, and `assets[].path`.

### 3. Scan Bounds, Diagnostics, and Health

- Default max depth: `5`. Default ignored directories: `.git`, `node_modules`, `.venv`, `target`, `dist`, `build`, `coverage`, `.next`, `.turbo`, `.cache`, `.pnpm-store`, `__pycache__`. Default directory ceiling: `5000`. Default allowlisted index cap: `2000`.
- `GET /api/health` returns `200` JSON: `{ ok: true, mode: "read-only", rootName, artifactCount, uptimeMs }`.
- `GET /api/diagnostics.json` returns `200` JSON: `{ schemaVersion: 1, scanDurationMs, truncated, skipped[] }` with structured codes (`portal/symlink-escape`, `portal/receipt-invalid`, `portal/unattached-media`, `portal/slug-collision`, `portal/entry-cap-reached`).

### 4. HTTP File Serving, MIME Allowlist, and `Range` Streaming

- Bind `127.0.0.1` only. Accept `GET` and `HEAD` only (return `405` for other methods).
- Check the `Host` header against loopback `127.0.0.1:<port>` and `localhost:<port>` (`403` otherwise).
- Resolve every target file through `archify/renderers/shared/path-semantics.mjs` (`resolvePhysicalLocation` and `containedBy`) on every request. Reject escaping symlinks or unknown files with `404`.
- Serve only allowlisted extensions indexed by `catalog.mjs` (`.html`, `.svg`, `.json`, `.md`, `.pdf`, `.png`, `.webp`, `.mp4`, `.webm`), returning `404` for any unindexed path. Always send `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
- Support uniform single-range HTTP `Range: bytes=start-end` and `bytes=start-` across all indexed artifact files via `fs.createReadStream`, clamping `end = Math.min(end, size - 1)` when `start < size` and returning `Accept-Ranges: bytes`, `206 Partial Content`, `Content-Range`, or `416 Range Not Satisfiable`.

## Routine choices

None. All three questions were durable contract decisions.

## Verified facts

- `archify/story/story-stage-html.mjs:278` embeds `<script type="application/json" id="story-stage-meta">`.
- `archify/story/story-attachment.mjs:16` embeds `<script id="archify-story-payload" type="application/json">`.
- `archify/pr/build.mjs:300-320` emits `pr-pack.receipt.json` with `kind: "pr-pack-receipt"`, `views`, `story`, and `markdown`.
- `archify/renderers/shared/path-semantics.mjs` provides `containedBy` and `resolvePhysicalLocation`.
- `archify/renderers/shared/sidecar-path.mjs` provides `boundedSidecarStem` for `.~archify-<sha256>` sidecars.

## Risks

- **Nested `.archify/` depth:** Workspaces placing `.archify/` deeper than depth 5 will be skipped unless max depth is configurable via CLI flag.
- **Incomplete story HTML marker scans:** Reading only a small byte prefix of a large HTML file could miss `<script id="archify-story-payload">` near the end. Scanners must also inspect the tail bytes.

## Deferred

None.

## Open threads

None.
