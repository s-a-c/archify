import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  DIAGRAM_SUBTYPES,
  MIME_TYPES,
  scanWorkspace,
  createCatalogStore,
} from '../archify/portal/catalog.mjs';
import {
  boundedSidecarStem,
  sidecarStemFromComponent,
} from '../archify/renderers/shared/sidecar-path.mjs';
import { DELIVERY_SIDECAR_SUFFIXES } from '../archify/bin/cli/delivery-paths.mjs';
import { VISUAL_SIDECAR_SUFFIXES } from '../archify/bin/visual-check-constants.mjs';

async function withTempWorkspace(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'archify-portal-cat-'));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function writeFile(root, relPath, content = '') {
  const full = path.join(root, relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, content);
  return full;
}

describe('portal catalog discovery and security', () => {
  it('exports the 10 native diagram subtypes (excluding explainer) and 9 MIME types', () => {
    assert.deepEqual([...DIAGRAM_SUBTYPES], [
      'architecture',
      'workflow',
      'sequence',
      'dataflow',
      'lifecycle',
      'erd',
      'tree',
      'class',
      'timeline',
      'waterfall',
    ]);
    assert.equal(DIAGRAM_SUBTYPES.includes('explainer'), false);
    assert.equal(Object.keys(MIME_TYPES).length, 9);
    assert.equal(MIME_TYPES['.html'], 'text/html; charset=utf-8');
    assert.equal(MIME_TYPES['.svg'], 'image/svg+xml');
    assert.equal(MIME_TYPES['.webm'], 'video/webm');
  });

  it('indexes all 10 diagram types, keeps timestamped .archify runs newest-first, and resolves verification states', async () => {
    await withTempWorkspace(async (root) => {
      const olderDir = '.archify/architecture-checkout-20260101-100000';
      const newerDir = '.archify/architecture-checkout-20260102-120000';
      const oldHtml = await writeFile(root, `${olderDir}/checkout.html`, '<title>Checkout Old</title>');
      await writeFile(root, `${olderDir}/checkout.delivery.json`, JSON.stringify({ type: 'architecture', title: 'Checkout Old' }));
      await fs.utimes(oldHtml, new Date('2026-01-01T10:00:00Z'), new Date('2026-01-01T10:00:00Z'));

      const newHtml = await writeFile(root, `${newerDir}/checkout.html`, '<title>Checkout New</title>');
      await writeFile(root, `${newerDir}/checkout.svg`, '<svg/>');
      await writeFile(root, `${newerDir}/checkout.delivery.json`, JSON.stringify({ type: 'architecture', title: 'Checkout New' }));
      await writeFile(root, `${newerDir}/checkout.finalize.json`, JSON.stringify({ ok: true }));
      await writeFile(root, `${newerDir}/checkout.browser-check.json`, JSON.stringify({ ok: true }));
      await fs.utimes(newHtml, new Date('2026-01-02T12:00:00Z'), new Date('2026-01-02T12:00:00Z'));

      for (const subtype of DIAGRAM_SUBTYPES.filter((t) => t !== 'architecture')) {
        const d = `.archify/${subtype}-sample-20260103-090000`;
        await writeFile(root, `${d}/sample.html`, `<title>${subtype}</title>`);
        await writeFile(root, `${d}/sample.delivery.json`, JSON.stringify({ type: subtype }));
      }

      const { catalog, routes } = await scanWorkspace(root);
      assert.equal(catalog.schemaVersion, 1);
      assert.equal(catalog.mode, 'read-only');
      assert.equal(catalog.rootName, path.basename(root));
      assert.equal(catalog.counts.diagrams, 11);
      assert.equal(catalog.counts.total, 11);

      const archItems = catalog.items.filter((i) => i.type === 'architecture');
      assert.equal(archItems.length, 2);
      assert.equal(archItems[0].slug, 'checkout-20260102-120000');
      assert.equal(archItems[0].verification, 'verified');
      assert.equal(archItems[0].id, 'diagrams/checkout-20260102-120000');
      assert.ok(archItems[0].files.some((f) => f.name === 'checkout.svg' && f.role === 'export'));
      assert.ok(archItems[0].receipts.some((r) => r.kind === 'finalize'));
      assert.equal(archItems[1].slug, 'checkout-20260101-100000');
      assert.equal(archItems[1].verification, 'partial');

      const routeKey = `diagrams/${archItems[0].slug}/checkout.html`;
      assert.ok(routes.has(routeKey));
    });
  });

  it('matches multi-family bounded .~archify-<sha256> sidecars and double-bounded finalize receipts', async () => {
    await withTempWorkspace(async (root) => {
      const longStem = 'a'.repeat(235);
      const htmlName = `${longStem}.html`;
      const runDir = '.archify/workflow-long-20260201-120000';
      await writeFile(root, `${runDir}/${htmlName}`, '<title>Long Stem</title>');

      const { stem, options } = sidecarStemFromComponent(htmlName);
      const deliveryStem = boundedSidecarStem(stem, DELIVERY_SIDECAR_SUFFIXES, options);
      const browserStem = boundedSidecarStem(stem, ['.browser-check.json'], options);
      const visualStem = boundedSidecarStem(stem, VISUAL_SIDECAR_SUFFIXES, options);
      const finalizeStem = boundedSidecarStem(browserStem, ['.finalize.json', '.finalize-summary.json']);

      await writeFile(root, `${runDir}/${deliveryStem}.delivery.json`, JSON.stringify({ type: 'workflow', title: 'Bounded Workflow' }));
      await writeFile(root, `${runDir}/${browserStem}.browser-check.json`, JSON.stringify({ ok: true }));
      await writeFile(root, `${runDir}/${visualStem}.visual-check.json`, JSON.stringify({ ok: true }));
      await writeFile(root, `${runDir}/${finalizeStem}.finalize.json`, JSON.stringify({ ok: true }));
      await writeFile(root, `${runDir}/${finalizeStem}.finalize-summary.json`, JSON.stringify({ ok: true }));

      const { catalog } = await scanWorkspace(root);
      assert.equal(catalog.items.length, 1);
      const item = catalog.items[0];
      assert.equal(item.verification, 'verified');
      const kinds = new Set(item.receipts.map((r) => r.kind));
      assert.deepEqual(
        kinds,
        new Set(['delivery', 'browser-check', 'visual-check', 'finalize', 'finalize-summary']),
      );
    });
  });

  it('handles malformed receipts with portal/receipt-invalid and diagram type fallback', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, '.archify/erd-broken-20260301-100000/broken.html', '<title>Broken ERD</title>');
      await writeFile(root, '.archify/erd-broken-20260301-100000/broken.delivery.json', '{not-json');

      await writeFile(root, 'standalone/mystery.html', '<title>Mystery</title>');
      await writeFile(root, 'standalone/mystery.delivery.json', '{bad');

      const { catalog, diagnostics } = await scanWorkspace(root);
      assert.equal(catalog.items.length, 2);
      const erd = catalog.items.find((i) => i.title === 'Broken ERD');
      const mystery = catalog.items.find((i) => i.title === 'Mystery');
      assert.equal(erd.type, 'erd');
      assert.equal(erd.verification, 'unverified');
      assert.equal(mystery.type, 'unknown');
      assert.equal(mystery.verification, 'unverified');
      const invalidSkips = diagnostics.skipped.filter((s) => s.code === 'portal/receipt-invalid');
      assert.equal(invalidSkips.length, 2);
      assert.ok(invalidSkips.every((s) => !path.isAbsolute(s.path)));
    });
  });

  it('indexes explainers with stem-matched sibling exports without leaking unrelated files in shared folders', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, 'out/auth.html', '<title>Auth Explainer</title>');
      await writeFile(root, 'out/auth.delivery.json', JSON.stringify({ type: 'explainer', title: 'Auth Explainer' }));
      await writeFile(root, 'out/auth.pdf', '%PDF-1.4');
      await writeFile(root, 'out/auth.png', 'PNG');

      await writeFile(root, 'out/billing.html', '<title>Billing Diagram</title>');
      await writeFile(root, 'out/billing.delivery.json', JSON.stringify({ type: 'sequence', title: 'Billing' }));
      await writeFile(root, 'out/billing.svg', '<svg/>');
      await writeFile(root, 'out/billing.pdf', '%PDF-1.4');

      const { catalog } = await scanWorkspace(root);
      const exp = catalog.items.find((i) => i.category === 'explainer');
      const seq = catalog.items.find((i) => i.category === 'diagrams');
      assert.ok(exp);
      assert.ok(seq);
      assert.ok(exp.files.some((f) => f.name === 'auth.pdf' && f.role === 'export'));
      assert.ok(exp.files.some((f) => f.name === 'auth.png' && f.role === 'export'));
      assert.equal(exp.files.some((f) => f.name === 'billing.pdf'), false);
      assert.ok(seq.files.some((f) => f.name === 'billing.svg'));
      assert.equal(seq.files.some((f) => f.name === 'auth.pdf'), false);
    });
  });

  it('indexes code analysis rooted at <out>/ with strict JSON allowlists and analysis-context receipt', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, 'reports/analysis/repo.analysis.html', '<title>Repo Analysis</title>');
      await writeFile(root, 'reports/analysis/overview.json', JSON.stringify({ ok: true }));
      await writeFile(root, 'reports/analysis/findings.json', JSON.stringify({ findings: [] }));
      await writeFile(root, 'reports/analysis/view-context.json', JSON.stringify({ scope: 'all' }));
      await writeFile(root, 'reports/analysis/secret.json', JSON.stringify({ secret: true }));
      await writeFile(root, 'reports/baseline.json', JSON.stringify({ baseline: 1 }));
      await writeFile(root, 'reports/archify.config.json', JSON.stringify({ lang: 'ts' }));
      await writeFile(root, 'reports/package.json', JSON.stringify({ name: 'ignore-me' }));

      const { catalog, routes } = await scanWorkspace(root);
      assert.equal(catalog.counts.analysis, 1);
      const item = catalog.items[0];
      assert.equal(item.category, 'analysis');
      assert.equal(item.type, 'code-analysis');
      assert.equal(item.slug, 'reports');
      assert.equal(item.verification, 'verified');
      assert.ok(item.receipts.some((r) => r.name === 'analysis/view-context.json' && r.kind === 'analysis-context'));
      assert.ok(item.files.some((f) => f.name === 'archify.config.json' && f.role === 'config'));
      assert.ok(item.files.some((f) => f.name === 'baseline.json' && f.role === 'config'));
      assert.equal(item.files.some((f) => f.name.includes('secret.json')), false);
      assert.equal(item.files.some((f) => f.name.includes('package.json')), false);
      assert.equal(routes.has('analysis/reports/package.json'), false);
      assert.equal(routes.has('analysis/reports/analysis/secret.json'), false);
    });
  });

  it('classifies stories via head/tail marker reads, preserves story-attach receipts, and indexes media-only .archify folders', async () => {
    await withTempWorkspace(async (root) => {
      // >400 KiB story-attach with payload near </body> and diagram receipts
      const filler = 'x'.repeat(380 * 1024);
      const attachHtml = `<html><head><title>Attached Story</title></head><body>${filler}<script id="archify-story-payload" type="application/json">{}</script></body></html>`;
      await writeFile(root, '.archify/architecture-flow-20260401-100000/flow.html', attachHtml);
      await writeFile(root, '.archify/architecture-flow-20260401-100000/flow.svg', '<svg/>');
      await writeFile(root, '.archify/architecture-flow-20260401-100000/flow.delivery.json', JSON.stringify({ type: 'architecture' }));
      await writeFile(root, '.archify/architecture-flow-20260401-100000/flow.finalize.json', JSON.stringify({ ok: true }));
      await writeFile(root, '.archify/architecture-flow-20260401-100000/flow.webm', 'WEBM');

      // Tie-breaker: both markers present -> story-stage wins
      await writeFile(
        root,
        'stories/stage.html',
        '<script type="application/json" id="story-stage-meta">{}</script><script id="archify-story-payload" type="application/json">{}</script>',
      );
      await writeFile(root, 'stories/stage-light.svg', '<svg/>');
      await writeFile(root, 'stories/stage-dark.svg', '<svg/>');

      // Media-only .archify folder
      await writeFile(root, '.archify/story-clip-20260402-100000/clip.webm', 'WEBM');
      await writeFile(root, '.archify/story-clip-20260402-100000/clip.mp4', 'MP4');
      await writeFile(root, '.archify/story-clip-20260402-100000/clip-dark.svg', '<svg/>');

      // Unattached media outside .archify/
      await writeFile(root, 'scratch/demo.mp4', 'MP4');
      // Standalone .html with no receipts or story markers -> silently ignored
      await writeFile(root, 'scratch/plain.html', '<html><body>Hello</body></html>');

      const { catalog, diagnostics } = await scanWorkspace(root);
      assert.equal(catalog.counts.stories, 3);
      const attach = catalog.items.find((i) => i.type === 'story-attach');
      assert.ok(attach);
      assert.equal(attach.storyMarker, '#archify-story-payload');
      assert.equal(attach.verification, 'verified');
      assert.ok(attach.receipts.some((r) => r.kind === 'finalize'));
      assert.ok(attach.files.some((f) => f.name === 'flow.webm' && f.role === 'video'));
      assert.ok(attach.files.some((f) => f.name === 'flow.svg' && f.role === 'export'));

      const stage = catalog.items.find((i) => i.type === 'story-stage');
      assert.ok(stage);
      assert.equal(stage.storyMarker, '#story-stage-meta');

      const mediaOnly = catalog.items.find((i) => i.type === 'story-media');
      assert.ok(mediaOnly);
      assert.ok(mediaOnly.primaryUrl.endsWith('/clip.mp4'));

      assert.equal(catalog.items.some((i) => i.slug === 'plain'), false);
      assert.ok(diagnostics.skipped.some((s) => s.code === 'portal/unattached-media' && s.path === 'scratch/demo.mp4'));
    });
  });

  it('indexes PR packs with receipt.outDir re-anchoring, bundle claiming, and packRoot confinement', async () => {
    await withTempWorkspace(async (root) => {
      const fakeBuildDir = '/original/ci/runner/pr-pack-42';
      await writeFile(root, 'pr-42/pr-pack.md', '# PR Summary');
      await writeFile(root, 'pr-42/views/overview.html', '<script id="archify-story-payload" type="application/json">{}</script>');
      await writeFile(root, 'pr-42/views/overview.json', '{}');
      await writeFile(root, 'pr-42/views/overview.svg', '<svg/>');
      await writeFile(root, 'pr-42/views/overview-dark.svg', '<svg/>');
      await writeFile(root, 'pr-42/views/walkthrough-light.svg', '<svg/>');
      await writeFile(root, 'outside-secret.json', '{"secret":1}');

      await writeFile(
        root,
        'pr-42/pr-pack.receipt.json',
        JSON.stringify({
          kind: 'pr-pack-receipt',
          ok: true,
          outDir: fakeBuildDir,
          markdown: { path: `${fakeBuildDir}/pr-pack.md` },
          views: [
            {
              id: 'overview',
              html: `${fakeBuildDir}/views/overview.html`,
              snapshot: `${fakeBuildDir}/views/overview.json`,
              svgs: { single: `${fakeBuildDir}/views/overview.svg`, dark: `${fakeBuildDir}/views/overview-dark.svg` },
            },
          ],
          story: { svgs: { light: `${fakeBuildDir}/views/walkthrough-light.svg` } },
          assets: [{ path: '/original/ci/runner/outside-secret.json' }],
        }),
      );

      // PR pack with relative outDir -> portal/receipt-invalid
      await writeFile(
        root,
        'pr-bad/pr-pack.receipt.json',
        JSON.stringify({ kind: 'pr-pack-receipt', ok: true, outDir: 'relative/path' }),
      );

      const { catalog, diagnostics } = await scanWorkspace(root);
      assert.equal(catalog.counts.pr, 1);
      assert.equal(catalog.counts.stories, 0); // two-phase claiming prevented stories from stealing views/overview.html
      const pack = catalog.items[0];
      assert.equal(pack.slug, 'pr-42');
      assert.equal(pack.verification, 'verified');
      assert.ok(pack.primaryUrl.endsWith('/views/overview.html'));
      assert.ok(pack.files.some((f) => f.name === 'views/overview.svg'));
      assert.ok(pack.files.some((f) => f.name === 'views/walkthrough-light.svg'));
      assert.equal(pack.files.some((f) => f.name.includes('outside-secret.json')), false);
      assert.ok(diagnostics.skipped.some((s) => s.code === 'portal/symlink-escape'));
      assert.ok(diagnostics.skipped.some((s) => s.code === 'portal/receipt-invalid'));
      assert.equal(diagnostics.skipped.some((s) => s.code === 'portal/unattached-media'), false);
    });
  });

  it('enforces symlink containment, deterministic slug collisions, caps, and single-flight refresh retention', async () => {
    await withTempWorkspace(async (root) => {
      const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'archify-outside-'));
      try {
        const outsideHtml = await writeFile(outside, 'escape.html', '<title>Escape</title>');
        await fs.mkdir(path.join(root, 'a'), { recursive: true });
        await fs.mkdir(path.join(root, 'b'), { recursive: true });
        await fs.symlink(outsideHtml, path.join(root, 'a', 'escape.html'));
        await writeFile(root, 'a/escape.delivery.json', JSON.stringify({ type: 'architecture' }));

        // Deterministic slug collision across two folders
        await writeFile(root, 'a/dup.html', '<title>Dup A</title>');
        await writeFile(root, 'a/dup.delivery.json', JSON.stringify({ type: 'architecture' }));
        await writeFile(root, 'b/dup.html', '<title>Dup B</title>');
        await writeFile(root, 'b/dup.delivery.json', JSON.stringify({ type: 'architecture' }));

        const { catalog, diagnostics } = await scanWorkspace(root);
        assert.ok(diagnostics.skipped.some((s) => s.code === 'portal/symlink-escape'));
        const dups = catalog.items.filter((i) => i.slug.startsWith('dup'));
        assert.equal(dups.length, 2);
        const expectedHash = createHash('sha256').update('b/dup.html').digest('hex').slice(0, 8);
        assert.ok(dups.some((i) => i.slug === 'dup'));
        assert.ok(dups.some((i) => i.slug === `dup-${expectedHash}`));
        assert.ok(diagnostics.skipped.some((s) => s.code === 'portal/slug-collision'));

        // Entry cap test + exempt portal/entry-cap-reached
        const capped = await scanWorkspace(root, { maxEntries: 1 });
        assert.equal(capped.diagnostics.truncated, true);
        assert.ok(capped.diagnostics.skipped.some((s) => s.code === 'portal/entry-cap-reached'));

        // Single-flight refresh & failure retention
        let scanCalls = 0;
        let failNext = false;
        const store = createCatalogStore(root, {
          scanner: async (r, opts) => {
            scanCalls += 1;
            if (failNext) throw new Error('disk offline');
            await new Promise((resolve) => setTimeout(resolve, 25));
            return scanWorkspace(r, opts);
          },
        });
        const first = await store.getSnapshot({ refresh: false });
        assert.equal(scanCalls, 1);
        const [r1, r2] = await Promise.all([
          store.getSnapshot({ refresh: true }),
          store.getSnapshot({ refresh: true }),
        ]);
        assert.equal(scanCalls, 2);
        assert.equal(r1.catalog.generatedAt, r2.catalog.generatedAt);

        failNext = true;
        await assert.rejects(() => store.getSnapshot({ refresh: true }), /disk offline/);
        const stillValid = await store.getSnapshot({ refresh: false });
        assert.equal(stillValid.catalog.items.length, first.catalog.items.length);
        failNext = false;
        await store.getSnapshot({ refresh: true });
        assert.equal(scanCalls, 4);
      } finally {
        await fs.rm(outside, { recursive: true, force: true });
      }
    });
  });
});
