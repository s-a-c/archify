# Archify Portal and Artifact Endpoints

* **Author:** s-a-c
* **Date:** 2026-12-16

## Overview

Archify generates five artifact categories across separate CLI commands. These categories are ten native diagram types, one-page explainers, code analysis, guided stories, and PR review packs. Today no single local entry point indexes these outputs or exposes read-only endpoints for browsing their HTML views, exports, configurations, and receipts.

Following a seven-lens EGM Goldfish audit, v1 scopes strictly to one zero-dependency local CLI portal (`archify portal [dir]`) inside `archify/`. The server binds loopback `127.0.0.1` only, scans one Workspace Root (default `cwd`), and serves five read-only routes (`GET /`, `GET /api/catalog.json`, `GET /api/health`, `GET /api/diagnostics.json`, and `GET /artifacts/<category>/<slug>/<file>`). Existing `serve.mjs`, `preview.mjs`, and `website/` stay untouched in v1.

## Analysis

Seven independent Goldfish lenses audited the initial dual-host design against the real codebase. The audit found three structural defects that drove the pivot to Option 1 (read-only loopback CLI portal):

1. **Same-origin CSRF and LAN exposure eliminated:** Mounting arbitrary delivered `.html` artifacts on the same origin as mutating `serve.mjs` POST routes (`POST /analyze`, `/task`, `/review`) would let artifact scripts scrape CSRF tokens. Keeping `archify portal` strictly read-only on `127.0.0.1` removes the entire CSRF, DNS-rebinding, and multi-repo child-process locking surface.
2. **Packaging and Astro conflicts eliminated:** `website/src/data/gallery-presentation.mjs` is not shared with `archify/`, and `scripts/stage-clean-skill.mjs` packages only `archify/`. Deferring static `website/` `/portal` routes avoids Astro `build: { format: 'file' }`, `stage-public.mjs` allowlist edits, bilingual `en`/`zh` SEO parity constraints, and Cloudflare's 25 MiB per-file ceiling.
3. **Real CLI output contracts reconciled:** Discovery now targets the exact files the codebase produces today:
   - **Native Diagrams (10 types):** `.html`, `.svg`, `.delivery.json`, `.finalize.json`, `.finalize-summary.json`, `.browser-check.json`, `.visual-check.json`, and bounded `.~archify-<sha256>` sidecar stems via `sidecar-path.mjs`.
   - **Explainer (1 type):** `.html`, receipts, and any pre-exported sibling `.pdf`, `.png`, or `.webp` files. Browser-only PDF and long-image exports remain inside `reader.js`.
   - **Code Analysis:** `<out>/analysis/repo.analysis.html`, `findings.json`, `module-graph.json`, `overview.json`, `review.json`, `raw-facts.json`, `view-context.json`, `<out>/baseline.json`, and any present config or map JSON files.
   - **Stories and Motion:** `story attach` or `story stage` `.html`, `<stem>-light.svg`, `<stem>-dark.svg`, `<stem>-still-*.svg`, and `.mp4`/`.webm` streamed via HTTP `Range` (`206`).
   - **PR Review:** Multi-view packs discovered via `pr-pack.receipt.json`, exposing `pr-pack.md`, the receipt JSON, and all `views/<viewId>.*` files.

### Inventive Transforms and Ideal Final Result

- **Reuse existing safety modules:** Use `archify/renderers/shared/path-semantics.mjs` (`containedBy` and `resolvePhysicalLocation`), `sidecar-path.mjs`, and `bin/open-artifact.mjs` instead of writing new path containment code.
- **Explicit operational visibility:** Expose `GET /api/health` for liveness and `GET /api/diagnostics.json` for skipped symlinks, invalid receipts, and slug collisions so missing artifacts never fail silently.
- **Ideal Final Result:** One zero-dependency CLI command (`archify portal [dir]`) discovers and serves every real Archify output safely on `127.0.0.1` with zero changes to existing servers or `website/`.

## Goals vs. Non-Goals

* **In-Scope Goals (v1):**
  * Zero-dependency local CLI command `archify portal [dir]` in `archify/bin/portal.mjs` and `archify/portal/`.
  * Read-only loopback HTTP endpoints (`GET /`, `GET /api/catalog.json`, `GET /api/health`, `GET /api/diagnostics.json`, `GET /artifacts/<category>/<slug>/<file>`) with HTTP `Range` (`206`) media streaming and `path-semantics.mjs` containment.
  * Accurate single-root discovery across all five real CLI artifact categories, plus a 5-category Portal UI with receipt and export detail drawer.
  * Paired 1:1 Linear (`archify`) and GitHub (`s-a-c/archify`) Wayfinder decision map before gated implementation on branch `endpoints`.
* **Out-of-Scope Non-Goals (v1):**
  * Dual-host static `/portal` routes inside `website/` or changes to `stage-public.mjs`.
  * Unified interactive Code Analysis (`POST /analyze`, `/task`, `/review`) or Live Preview (SSE `/events`) adapters inside `archify portal`.
  * Multi-root `archify.portal.json` manifests, `--lan` / `--allow-lan-actions`, or standalone static bundle export.
  * On-demand HTTP generation endpoints or standalone dashboard chrome.

## Alternatives Weighed

* **Dual-host `archify portal` + static `website/` `/portal` routes (initial Q1 `A + C`):** Rejected by author after Goldfish audit. `website/src/pages/gallery.astro` already exists, `gallery-presentation.mjs` is not shared with `archify/`, and Astro `format: 'file'` plus Cloudflare's 25 MiB limit add heavy friction for v1.
* **Unified interactive `serve.mjs` and `preview.mjs` mounting (initial Q2 `B`):** Rejected by author after Goldfish audit. Same-origin artifact HTML collapses CSRF isolation, and both existing tools work cleanly as standalone commands.
* **Multi-root `archify.portal.json` manifest discovery (initial Q3 `C`) and `--lan` mode (initial Q6 `A`):** Rejected by author after Goldfish audit. Both add premature collision, precedence, and network authentication complexity before single-root browsing exists.
* **Local portal plus standalone static export (`Option 2`):** Rejected by author for v1. Adds file copying, path rewriting, and size-budget checks before local browsing ships.
* **Local portal plus new showcase entries in `website/src/pages/gallery.astro` (`Option 3`):** Rejected by author for v1. Keeps v1 strictly inside `archify/` with zero website edits.

## Key Decisions & Staging for Next Steps

* **Revised design baseline:** [docs/specs/archify-portal-endpoints-design.md](../../docs/specs/archify-portal-endpoints-design.md)
* **Domain glossary:** [GLOSSARY.md](../../GLOSSARY.md)
* **Tracker setup:** [docs/agents/issue-tracker.md](../../docs/agents/issue-tracker.md)
* **Pruned Wayfinder decision map:** [Archify Portal and Artifact Endpoints Map](https://linear.app/s-a-c/issue/S-1050/archify-portal-and-artifact-endpoints-map) (GitHub twin: [#1](https://github.com/s-a-c/archify/issues/1)) now tracks two surviving v1 contract tickets before `GATES.md` and implementation on branch `endpoints`:
  1. [Artifact Catalog schema, 5-category discovery rules, and HTTP Range/security contract](https://linear.app/s-a-c/issue/S-1051/artifact-catalog-schema-receipt-parsers-and-multi-root-slug-collision) (sole unblocked frontier ticket)
  2. [Local Portal UI shell and artifact detail drawer](https://linear.app/s-a-c/issue/S-1054/shared-portal-ui-shell-detail-drawer-and-static-website-showcase) (blocked by the catalog schema ticket)
