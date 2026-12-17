import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { TYPES } from '../bin/cli/runtime.mjs';
import { DELIVERY_SIDECAR_SUFFIXES } from '../bin/cli/delivery-paths.mjs';
import { VISUAL_SIDECAR_SUFFIXES } from '../bin/visual-check-constants.mjs';
import { containedBy, resolvePhysicalLocation } from '../renderers/shared/path-semantics.mjs';
import { boundedSidecarStem, sidecarStemFromComponent } from '../renderers/shared/sidecar-path.mjs';

export const DIAGRAM_SUBTYPES = Object.freeze([...TYPES].filter((type) => type !== 'explainer'));

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
});

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'target',
  'dist',
  'build',
  'coverage',
  '.next',
  '.turbo',
  '.cache',
  '.pnpm-store',
  '__pycache__',
]);

const ANALYSIS_JSON_ALLOWLIST = new Set([
  'overview.json',
  'findings.json',
  'module-graph.json',
  'review.json',
  'raw-facts.json',
  'view-context.json',
]);

const ANALYSIS_ROOT_CONFIG_ALLOWLIST = new Set([
  'baseline.json',
  'archify.config.json',
  'analysis-baseline.json',
  'overlay-map.json',
]);

const MAX_SKIPPED_ENTRIES = 1000;
const MAX_BUNDLE_FILES = 200;
const STORY_HEAD_BYTES = 64 * 1024;
const STORY_TAIL_BYTES = 256 * 1024;
const STORY_SINGLE_READ_LIMIT = STORY_HEAD_BYTES + STORY_TAIL_BYTES;

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function normalizeComponentKey(component) {
  return component
    .normalize('NFC')
    .toLocaleUpperCase('en-US')
    .toLocaleLowerCase('en-US')
    .normalize('NFC');
}

function encodePortalUrl(category, slug, relPosix) {
  const segments = relPosix.split('/').map((seg) => encodeURIComponent(seg));
  return `artifacts/${encodeURIComponent(category)}/${encodeURIComponent(slug)}/${segments.join('/')}`;
}

function humanizeSlug(slug) {
  return slug
    .replace(/-\d{8}-\d{6}$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim() || slug;
}

function extractHtmlTitle(htmlText) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(htmlText);
  if (!match) return null;
  const cleaned = match[1].replace(/\s+/g, ' ').trim();
  return cleaned || null;
}

function isInsideArchifyDir(relPosix) {
  return relPosix === '.archify' || relPosix.startsWith('.archify/') || relPosix.includes('/.archify/');
}

function isMediaFile(name) {
  const lower = name.toLowerCase();
  return lower.endsWith('.mp4')
    || lower.endsWith('.webm')
    || lower.endsWith('-light.svg')
    || lower.endsWith('-dark.svg')
    || /-still-[^/]+\.svg$/i.test(name);
}

function storyMediaPriority(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.mp4')) return 0;
  if (lower.endsWith('.webm')) return 1;
  if (lower.endsWith('-dark.svg')) return 2;
  if (lower.endsWith('-light.svg')) return 3;
  if (/-still-[^/]+\.svg$/i.test(name)) return 4;
  return 5;
}

function classifyRole(relPosix, isPrimary, category) {
  if (isPrimary) return 'primary';
  const lower = relPosix.toLowerCase();
  const base = path.posix.basename(lower);
  if (lower.endsWith('.mp4') || lower.endsWith('.webm')) return 'video';
  if (lower.endsWith('.md')) return 'markdown';
  if (category === 'pr' && lower.endsWith('.html')) return 'view';
  if (category === 'analysis' && ANALYSIS_ROOT_CONFIG_ALLOWLIST.has(base)) return 'config';
  if (lower.endsWith('.json')) return 'data';
  return 'export';
}

function buildSidecarCandidateNames(htmlName) {
  const variants = [htmlName];
  const normalized = normalizeComponentKey(htmlName);
  if (normalized !== htmlName) variants.push(normalized);

  const candidates = {
    delivery: new Set(),
    'browser-check': new Set(),
    'visual-check': new Set(),
    finalize: new Set(),
    'finalize-summary': new Set(),
  };

  for (const variant of variants) {
    const { stem, options } = sidecarStemFromComponent(variant);
    const deliveryStem = boundedSidecarStem(stem, DELIVERY_SIDECAR_SUFFIXES, options);
    candidates.delivery.add(`${deliveryStem}.delivery.json`);
    if (variant.endsWith('.html')) {
      candidates.delivery.add(`${variant.slice(0, -'.html'.length)}.delivery.json`);
    }

    const browserStem = boundedSidecarStem(stem, ['.browser-check.json'], options);
    candidates['browser-check'].add(`${browserStem}.browser-check.json`);

    const visualStem = boundedSidecarStem(stem, VISUAL_SIDECAR_SUFFIXES, options);
    candidates['visual-check'].add(`${visualStem}.visual-check.json`);

    const finalizeStem = boundedSidecarStem(browserStem, ['.finalize.json', '.finalize-summary.json']);
    candidates.finalize.add(`${finalizeStem}.finalize.json`);
    const summaryCandidate = `${finalizeStem}.finalize-summary.json`;
    const summaryStem = Buffer.byteLength(summaryCandidate, 'utf8') <= 255 && summaryCandidate.length <= 255
      ? finalizeStem
      : boundedSidecarStem(finalizeStem, ['.finalize-summary.json']);
    candidates['finalize-summary'].add(`${summaryStem}.finalize-summary.json`);
  }
  return candidates;
}

async function readStoryMarkers(physicalPath, size) {
  const fh = await fs.open(physicalPath, 'r');
  try {
    let text = '';
    if (size <= STORY_SINGLE_READ_LIMIT) {
      const buf = Buffer.alloc(size);
      const { bytesRead } = await fh.read(buf, 0, size, 0);
      text = buf.subarray(0, bytesRead).toString('utf8');
    } else {
      const headBuf = Buffer.alloc(STORY_HEAD_BYTES);
      const tailBuf = Buffer.alloc(STORY_TAIL_BYTES);
      const headRes = await fh.read(headBuf, 0, STORY_HEAD_BYTES, 0);
      const tailRes = await fh.read(tailBuf, 0, STORY_TAIL_BYTES, Math.max(0, size - STORY_TAIL_BYTES));
      text = `${headBuf.subarray(0, headRes.bytesRead).toString('utf8')}\n${tailBuf.subarray(0, tailRes.bytesRead).toString('utf8')}`;
    }
    const hasStage = text.includes('id="story-stage-meta"');
    const hasAttach = text.includes('id="archify-story-payload"');
    const title = extractHtmlTitle(text);
    if (hasStage) return { type: 'story-stage', storyMarker: '#story-stage-meta', title };
    if (hasAttach) return { type: 'story-attach', storyMarker: '#archify-story-payload', title };
    return { type: null, storyMarker: null, title };
  } finally {
    await fh.close();
  }
}

async function readHeadTitle(physicalPath, size) {
  const len = Math.min(size, STORY_HEAD_BYTES);
  if (len <= 0) return null;
  const fh = await fs.open(physicalPath, 'r');
  try {
    const buf = Buffer.alloc(len);
    const { bytesRead } = await fh.read(buf, 0, len, 0);
    return extractHtmlTitle(buf.subarray(0, bytesRead).toString('utf8'));
  } finally {
    await fh.close();
  }
}

function deriveArchifyRunInfo(dirRelPosix) {
  const segments = dirRelPosix.split('/');
  const archifyIdx = segments.lastIndexOf('.archify');
  if (archifyIdx === -1 || archifyIdx !== segments.length - 2) return null;
  const folder = segments[segments.length - 1];
  for (const type of TYPES) {
    if (folder.startsWith(`${type}-`)) {
      return { type, slug: folder.slice(type.length + 1), folder };
    }
  }
  return { type: null, slug: folder, folder };
}

function computeVerification(parsedReceipts) {
  const finalizeOk = parsedReceipts.finalize?.ok === true;
  const browserOk = parsedReceipts['browser-check']?.ok === true;
  if (finalizeOk || browserOk) return 'verified';
  if (parsedReceipts.delivery && parsedReceipts.delivery !== 'invalid') return 'partial';
  return 'unverified';
}

export async function scanWorkspace(
  rootDir,
  {
    maxDepth = 5,
    maxEntries = 2000,
    maxDirectories = 5000,
    maxHtmlReads = 5000,
  } = {},
) {
  const startedAt = Date.now();
  const rootResolved = resolvePhysicalLocation(path.resolve(rootDir));
  if (rootResolved.status !== 'resolved' || rootResolved.location.kind !== 'existing') {
    throw new Error(`Workspace root does not exist: ${rootDir}`);
  }
  const rootPath = rootResolved.location.path;
  const rootStat = await fs.stat(rootPath);
  if (!rootStat.isDirectory()) {
    throw new Error(`Workspace root is not a directory: ${rootDir}`);
  }

  const skipped = [];
  let truncated = false;
  let capRecorded = false;
  let visitedDirs = 0;
  let indexedFiles = 0;
  let htmlReads = 0;

  function recordSkip(code, relPosix, reason) {
    if (code === 'portal/entry-cap-reached') {
      truncated = true;
      if (!capRecorded) {
        capRecorded = true;
        skipped.push({ code, path: relPosix, reason });
      }
      return;
    }
    if (skipped.length >= MAX_SKIPPED_ENTRIES) {
      truncated = true;
      return;
    }
    skipped.push({ code, path: relPosix, reason });
  }

  function hitCap(relPosix, reason) {
    recordSkip('portal/entry-cap-reached', relPosix, reason);
  }

  async function validateRegularFile(candidatePath, relPosix, extraContainer = null) {
    const resolved = resolvePhysicalLocation(candidatePath);
    if (resolved.status !== 'resolved' || resolved.location.kind !== 'existing') {
      recordSkip('portal/symlink-escape', relPosix, 'Target path does not resolve to an existing file.');
      return null;
    }
    const physicalPath = resolved.location.path;
    if (containedBy(rootPath, physicalPath).status !== 'match') {
      recordSkip('portal/symlink-escape', relPosix, 'Path escapes Workspace Root.');
      return null;
    }
    if (extraContainer && containedBy(extraContainer, physicalPath).status !== 'match') {
      recordSkip('portal/symlink-escape', relPosix, 'Path escapes bundle root.');
      return null;
    }
    try {
      const stat = await fs.stat(physicalPath);
      if (!stat.isFile()) return null;
      return { physicalPath, stat };
    } catch {
      return null;
    }
  }

  async function readJsonFile(physicalPath, relPosix) {
    try {
      const raw = await fs.readFile(physicalPath, 'utf8');
      return { ok: true, data: JSON.parse(raw) };
    } catch (error) {
      recordSkip('portal/receipt-invalid', relPosix, `Invalid JSON receipt: ${error.message}`);
      return { ok: false, data: null };
    }
  }

  const claimedPaths = new Set();
  const claimedDirs = new Set();
  const rawItems = [];

  function isClaimed(relPosix) {
    if (claimedPaths.has(relPosix)) return true;
    for (const dir of claimedDirs) {
      if (relPosix === dir || relPosix.startsWith(`${dir}/`)) return true;
    }
    return false;
  }

  // Breadth-first queue: { absDir, relPosix, depth }
  const queue = [{ absDir: rootPath, relPosix: '', depth: 0 }];

  while (queue.length > 0) {
    if (visitedDirs >= maxDirectories) {
      hitCap(queue[0].relPosix || '.', `Directory ceiling (${maxDirectories}) reached.`);
      break;
    }
    const current = queue.shift();
    if (current.relPosix && isClaimed(current.relPosix)) continue;
    visitedDirs += 1;

    let dirents;
    try {
      dirents = await fs.readdir(current.absDir, { withFileTypes: true });
    } catch {
      continue;
    }

    // Sort lexicographically, prioritizing .archify first at the same level
    dirents.sort((a, b) => {
      if (a.name === '.archify' && b.name !== '.archify') return -1;
      if (b.name === '.archify' && a.name !== '.archify') return 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });

    const filesByName = new Map();
    const subdirs = [];

    for (const dirent of dirents) {
      const relPosix = current.relPosix ? `${current.relPosix}/${dirent.name}` : dirent.name;
      if (dirent.isSymbolicLink()) {
        // Skip symlinked directories; validate symlinked files later
        try {
          const stat = await fs.stat(path.join(current.absDir, dirent.name));
          if (stat.isDirectory()) continue;
        } catch {
          recordSkip('portal/symlink-escape', relPosix, 'Broken or escaping symbolic link.');
          continue;
        }
        filesByName.set(dirent.name, { name: dirent.name, relPosix, absPath: path.join(current.absDir, dirent.name) });
        continue;
      }
      if (dirent.isDirectory()) {
        if (IGNORED_DIRS.has(dirent.name)) continue;
        if (current.depth < maxDepth) {
          subdirs.push({ absDir: path.join(current.absDir, dirent.name), relPosix, depth: current.depth + 1 });
        }
        continue;
      }
      if (dirent.isFile()) {
        filesByName.set(dirent.name, { name: dirent.name, relPosix, absPath: path.join(current.absDir, dirent.name) });
      }
    }

    // PHASE 1A: PR Review Pack detection (pr-pack.receipt.json)
    if (filesByName.has('pr-pack.receipt.json') && !isClaimed(filesByName.get('pr-pack.receipt.json').relPosix)) {
      const receiptEntry = filesByName.get('pr-pack.receipt.json');
      const validatedReceipt = await validateRegularFile(receiptEntry.absPath, receiptEntry.relPosix);
      if (validatedReceipt) {
        const parsed = await readJsonFile(validatedReceipt.physicalPath, receiptEntry.relPosix);
        if (parsed.ok && parsed.data && parsed.data.kind === 'pr-pack-receipt') {
          const receipt = parsed.data;
          if (typeof receipt.outDir !== 'string' || !path.isAbsolute(receipt.outDir)) {
            recordSkip('portal/receipt-invalid', receiptEntry.relPosix, 'PR pack receipt.outDir must be an absolute path.');
          } else {
            const packRoot = current.absDir;
            const packRel = current.relPosix;
            if (packRel) claimedDirs.add(packRel);
            claimedPaths.add(receiptEntry.relPosix);

            const attached = new Map();
            let bundleCount = 1; // receipt itself

            async function attachPrPath(rawPath, kindOverride = null) {
              if (!rawPath || typeof rawPath !== 'string' || bundleCount >= MAX_BUNDLE_FILES) return null;
              const relFromOut = path.isAbsolute(rawPath) ? path.relative(receipt.outDir, rawPath) : rawPath;
              if (
                path.isAbsolute(relFromOut)
                || relFromOut === '..'
                || relFromOut.startsWith(`..${path.sep}`)
                || relFromOut.startsWith('../')
              ) {
                recordSkip('portal/symlink-escape', packRel ? `${packRel}/${toPosix(relFromOut)}` : toPosix(relFromOut), 'PR receipt path escapes receipt.outDir.');
                return null;
              }
              const targetAbs = path.resolve(packRoot, relFromOut);
              const bundleRelPosix = toPosix(path.relative(packRoot, targetAbs));
              const wsRelPosix = packRel ? `${packRel}/${bundleRelPosix}` : bundleRelPosix;
              const ext = path.extname(bundleRelPosix).toLowerCase();
              if (!Object.hasOwn(MIME_TYPES, ext)) return null;
              const v = await validateRegularFile(targetAbs, wsRelPosix, packRoot);
              if (!v) return null;
              if (!attached.has(bundleRelPosix)) {
                attached.set(bundleRelPosix, {
                  bundleRelPosix,
                  wsRelPosix,
                  physicalPath: v.physicalPath,
                  stat: v.stat,
                  mime: MIME_TYPES[ext],
                  kindOverride,
                });
                claimedPaths.add(wsRelPosix);
                bundleCount += 1;
              }
              return bundleRelPosix;
            }

            const mdRel = receipt.markdown?.path ? await attachPrPath(receipt.markdown.path) : null;
            let firstViewHtml = null;
            for (const view of Array.isArray(receipt.views) ? receipt.views : []) {
              if (view?.html) {
                const vHtml = await attachPrPath(view.html);
                if (vHtml && !firstViewHtml) firstViewHtml = vHtml;
              }
              if (view?.snapshot) await attachPrPath(view.snapshot);
              if (view?.svgs && typeof view.svgs === 'object') {
                for (const svgPath of Object.values(view.svgs)) {
                  await attachPrPath(svgPath);
                }
              }
            }
            if (receipt.story?.svgs && typeof receipt.story.svgs === 'object') {
              for (const svgPath of Object.values(receipt.story.svgs)) {
                await attachPrPath(svgPath);
              }
            }
            for (const asset of Array.isArray(receipt.assets) ? receipt.assets : []) {
              if (asset?.path) await attachPrPath(asset.path);
            }

            const primaryRel = firstViewHtml || mdRel || 'pr-pack.receipt.json';
            const primaryInfo = attached.get(primaryRel) || {
              bundleRelPosix: 'pr-pack.receipt.json',
              wsRelPosix: receiptEntry.relPosix,
              physicalPath: validatedReceipt.physicalPath,
              stat: validatedReceipt.stat,
              mime: MIME_TYPES['.json'],
            };
            const slug = path.basename(packRoot);
            const title = (typeof receipt.title === 'string' && receipt.title.trim()) || humanizeSlug(slug);

            rawItems.push({
              category: 'pr',
              type: 'pr-pack',
              slug,
              sortPath: receiptEntry.relPosix,
              title,
              updatedAt: primaryInfo.stat.mtime.toISOString(),
              verification: receipt.ok === false ? 'unverified' : 'verified',
              storyMarker: null,
              primaryRel,
              bundleFiles: [...attached.values()],
              bundleReceipts: [
                {
                  name: 'pr-pack.receipt.json',
                  kind: 'pr-pack-receipt',
                  physicalPath: validatedReceipt.physicalPath,
                },
              ],
            });
            indexedFiles += bundleCount;
            continue; // Do not recurse into claimed PR pack subdirectories
          }
        }
      }
    }

    // PHASE 1B: Code Analysis detection (<out>/analysis/repo.analysis.html)
    const analysisSubdir = subdirs.find((s) => path.basename(s.absDir) === 'analysis');
    if (analysisSubdir && !isClaimed(analysisSubdir.relPosix)) {
      const repoHtmlAbs = path.join(analysisSubdir.absDir, 'repo.analysis.html');
      const repoHtmlRel = `${analysisSubdir.relPosix}/repo.analysis.html`;
      let hasAnalysisHtml = false;
      try {
        const lstat = await fs.lstat(repoHtmlAbs);
        hasAnalysisHtml = lstat.isFile() || lstat.isSymbolicLink();
      } catch {
        hasAnalysisHtml = false;
      }

      if (hasAnalysisHtml) {
        const validatedHtml = await validateRegularFile(repoHtmlAbs, repoHtmlRel);
        if (validatedHtml) {
          claimedDirs.add(analysisSubdir.relPosix);
          const bundleFiles = [
            {
              bundleRelPosix: 'analysis/repo.analysis.html',
              wsRelPosix: repoHtmlRel,
              physicalPath: validatedHtml.physicalPath,
              stat: validatedHtml.stat,
              mime: MIME_TYPES['.html'],
            },
          ];
          const bundleReceipts = [];
          let overviewValid = false;
          let findingsValid = false;
          let bundleCount = 1;

          // Allowlisted analysis/*.json
          let analysisEntries = [];
          try {
            analysisEntries = await fs.readdir(analysisSubdir.absDir, { withFileTypes: true });
            analysisEntries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
          } catch {
            analysisEntries = [];
          }
          for (const entry of analysisEntries) {
            if (!ANALYSIS_JSON_ALLOWLIST.has(entry.name)) continue;
            if (bundleCount >= MAX_BUNDLE_FILES) break;
            const rel = `${analysisSubdir.relPosix}/${entry.name}`;
            const v = await validateRegularFile(path.join(analysisSubdir.absDir, entry.name), rel);
            if (!v) continue;
            claimedPaths.add(rel);
            const bundleRel = `analysis/${entry.name}`;
            if (entry.name === 'overview.json') {
              const p = await readJsonFile(v.physicalPath, rel);
              overviewValid = p.ok;
            } else if (entry.name === 'findings.json') {
              const p = await readJsonFile(v.physicalPath, rel);
              findingsValid = p.ok;
            }
            if (entry.name === 'view-context.json') {
              bundleReceipts.push({ name: bundleRel, kind: 'analysis-context', physicalPath: v.physicalPath });
            } else {
              bundleFiles.push({
                bundleRelPosix: bundleRel,
                wsRelPosix: rel,
                physicalPath: v.physicalPath,
                stat: v.stat,
                mime: MIME_TYPES['.json'],
              });
            }
            bundleCount += 1;
          }

          // Allowlisted parent <out>/ config/baseline JSON
          for (const configName of [...ANALYSIS_ROOT_CONFIG_ALLOWLIST].sort()) {
            if (!filesByName.has(configName) || bundleCount >= MAX_BUNDLE_FILES) continue;
            const entry = filesByName.get(configName);
            const v = await validateRegularFile(entry.absPath, entry.relPosix);
            if (!v) continue;
            claimedPaths.add(entry.relPosix);
            bundleFiles.push({
              bundleRelPosix: configName,
              wsRelPosix: entry.relPosix,
              physicalPath: v.physicalPath,
              stat: v.stat,
              mime: MIME_TYPES['.json'],
            });
            bundleCount += 1;
          }

          const title = (await readHeadTitle(validatedHtml.physicalPath, validatedHtml.stat.size)) || humanizeSlug(path.basename(current.absDir));
          const slug = path.basename(current.absDir);
          rawItems.push({
            category: 'analysis',
            type: 'code-analysis',
            slug,
            sortPath: repoHtmlRel,
            title,
            updatedAt: validatedHtml.stat.mtime.toISOString(),
            verification: overviewValid && findingsValid ? 'verified' : 'partial',
            storyMarker: null,
            primaryRel: 'analysis/repo.analysis.html',
            bundleFiles,
            bundleReceipts,
          });
          indexedFiles += bundleCount;
        }
      }
    }

    // Enqueue unclaimed subdirectories for BFS
    for (const sub of subdirs) {
      if (!isClaimed(sub.relPosix)) queue.push(sub);
    }

    // PHASE 2: Classify unclaimed files in current directory (stories > explainer > diagrams)
    const htmlEntries = [...filesByName.values()].filter(
      (f) => f.name.toLowerCase().endsWith('.html') && !isClaimed(f.relPosix),
    );
    const runInfo = current.relPosix ? deriveArchifyRunInfo(current.relPosix) : null;
    const isSingleArchifyFolder = Boolean(runInfo) && htmlEntries.length <= 1;

    for (const htmlEntry of htmlEntries) {
      if (indexedFiles >= maxEntries) {
        hitCap(htmlEntry.relPosix, `Indexed entry cap (${maxEntries}) reached.`);
        break;
      }
      const validatedHtml = await validateRegularFile(htmlEntry.absPath, htmlEntry.relPosix);
      if (!validatedHtml) continue;

      // Match sidecar receipts in memory
      const sidecarCandidates = buildSidecarCandidateNames(htmlEntry.name);
      const matchedReceipts = [];
      const parsedReceipts = {};

      for (const kind of ['delivery', 'finalize', 'finalize-summary', 'browser-check', 'visual-check']) {
        for (const candidateName of sidecarCandidates[kind]) {
          const entry = filesByName.get(candidateName);
          if (!entry || isClaimed(entry.relPosix)) continue;
          const v = await validateRegularFile(entry.absPath, entry.relPosix);
          if (!v) continue;
          const parsed = await readJsonFile(v.physicalPath, entry.relPosix);
          parsedReceipts[kind] = parsed.ok ? parsed.data : 'invalid';
          matchedReceipts.push({ name: entry.name, kind, physicalPath: v.physicalPath, relPosix: entry.relPosix });
          claimedPaths.add(entry.relPosix);
          break;
        }
      }

      // Check story markers (bounded by maxHtmlReads)
      let storyInfo = { type: null, storyMarker: null, title: null };
      if (htmlReads < maxHtmlReads) {
        htmlReads += 1;
        storyInfo = await readStoryMarkers(validatedHtml.physicalPath, validatedHtml.stat.size);
      } else {
        hitCap(htmlEntry.relPosix, `HTML marker scan cap (${maxHtmlReads}) reached.`);
      }

      const hasReceipts = matchedReceipts.length > 0;
      let category = null;
      let type = null;
      let storyMarker = null;

      if (storyInfo.type) {
        category = 'stories';
        type = storyInfo.type;
        storyMarker = storyInfo.storyMarker;
      } else if (hasReceipts) {
        const receiptType = parsedReceipts.delivery && parsedReceipts.delivery !== 'invalid'
          ? parsedReceipts.delivery.type
          : null;
        if (receiptType === 'explainer' || runInfo?.type === 'explainer') {
          category = 'explainer';
          type = 'explainer';
        } else {
          category = 'diagrams';
          if (typeof receiptType === 'string' && DIAGRAM_SUBTYPES.includes(receiptType)) {
            type = receiptType;
          } else if (runInfo?.type && DIAGRAM_SUBTYPES.includes(runInfo.type)) {
            type = runInfo.type;
          } else {
            type = 'unknown';
          }
        }
      } else {
        // Standalone .html with neither receipts nor story markers: silently ignore
        continue;
      }

      claimedPaths.add(htmlEntry.relPosix);
      const htmlStem = htmlEntry.name.replace(/\.html$/i, '');
      const bundleFiles = [
        {
          bundleRelPosix: htmlEntry.name,
          wsRelPosix: htmlEntry.relPosix,
          physicalPath: validatedHtml.physicalPath,
          stat: validatedHtml.stat,
          mime: MIME_TYPES['.html'],
        },
      ];
      let bundleCount = 1 + matchedReceipts.length;

      async function attachSibling(entry) {
        if (!entry || isClaimed(entry.relPosix) || bundleCount >= MAX_BUNDLE_FILES) return;
        const ext = path.extname(entry.name).toLowerCase();
        if (!Object.hasOwn(MIME_TYPES, ext)) return;
        const v = await validateRegularFile(entry.absPath, entry.relPosix);
        if (!v) return;
        claimedPaths.add(entry.relPosix);
        bundleFiles.push({
          bundleRelPosix: entry.name,
          wsRelPosix: entry.relPosix,
          physicalPath: v.physicalPath,
          stat: v.stat,
          mime: MIME_TYPES[ext],
        });
        bundleCount += 1;
      }

      if (category === 'stories') {
        for (const entry of filesByName.values()) {
          if (isClaimed(entry.relPosix)) continue;
          const lower = entry.name.toLowerCase();
          const stemMatch = entry.name === `${htmlStem}.mp4`
            || entry.name === `${htmlStem}.webm`
            || entry.name === `${htmlStem}-light.svg`
            || entry.name === `${htmlStem}-dark.svg`
            || (entry.name.startsWith(`${htmlStem}-still-`) && lower.endsWith('.svg'))
            || (type === 'story-attach' && entry.name === `${htmlStem}.svg`);
          if (stemMatch || (isSingleArchifyFolder && isMediaFile(entry.name))) {
            await attachSibling(entry);
          }
        }
      } else if (category === 'explainer') {
        for (const ext of ['.pdf', '.png', '.webp']) {
          await attachSibling(filesByName.get(`${htmlStem}${ext}`));
        }
      } else if (category === 'diagrams') {
        await attachSibling(filesByName.get(`${htmlStem}.svg`));
      }

      const verification = category === 'stories'
        ? (type === 'story-attach' && hasReceipts ? computeVerification(parsedReceipts) : 'unverified')
        : computeVerification(parsedReceipts);

      const slug = runInfo ? runInfo.slug : htmlStem;
      const receiptTitle = parsedReceipts.delivery && parsedReceipts.delivery !== 'invalid'
        && typeof parsedReceipts.delivery.title === 'string' && parsedReceipts.delivery.title.trim()
        ? parsedReceipts.delivery.title.trim()
        : null;
      const title = receiptTitle || storyInfo.title || humanizeSlug(slug);

      rawItems.push({
        category,
        type,
        slug,
        sortPath: htmlEntry.relPosix,
        title,
        updatedAt: validatedHtml.stat.mtime.toISOString(),
        verification,
        storyMarker,
        primaryRel: htmlEntry.name,
        bundleFiles,
        bundleReceipts: matchedReceipts.map(({ name, kind, physicalPath }) => ({ name, kind, physicalPath })),
      });
      indexedFiles += bundleCount;
    }

    // Media-only .archify/ folder -> story-media
    if (htmlEntries.length === 0 && current.relPosix && isInsideArchifyDir(current.relPosix)) {
      const mediaEntries = [...filesByName.values()].filter(
        (f) => !isClaimed(f.relPosix) && isMediaFile(f.name),
      );
      if (mediaEntries.length > 0 && indexedFiles < maxEntries) {
        mediaEntries.sort((a, b) => {
          const pDiff = storyMediaPriority(a.name) - storyMediaPriority(b.name);
          if (pDiff !== 0) return pDiff;
          return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
        });
        const bundleFiles = [];
        for (const entry of mediaEntries) {
          if (bundleFiles.length >= MAX_BUNDLE_FILES) break;
          const ext = path.extname(entry.name).toLowerCase();
          if (!Object.hasOwn(MIME_TYPES, ext)) continue;
          const v = await validateRegularFile(entry.absPath, entry.relPosix);
          if (!v) continue;
          claimedPaths.add(entry.relPosix);
          bundleFiles.push({
            bundleRelPosix: entry.name,
            wsRelPosix: entry.relPosix,
            physicalPath: v.physicalPath,
            stat: v.stat,
            mime: MIME_TYPES[ext],
          });
        }
        if (bundleFiles.length > 0) {
          const primary = bundleFiles[0];
          const slug = path.basename(current.absDir);
          rawItems.push({
            category: 'stories',
            type: 'story-media',
            slug,
            sortPath: primary.wsRelPosix,
            title: humanizeSlug(slug),
            updatedAt: primary.stat.mtime.toISOString(),
            verification: 'unverified',
            storyMarker: null,
            primaryRel: primary.bundleRelPosix,
            bundleFiles,
            bundleReceipts: [],
          });
          indexedFiles += bundleFiles.length;
        }
      }
    }

    // Record unmatched media outside .archify/
    if (!isInsideArchifyDir(current.relPosix)) {
      for (const entry of filesByName.values()) {
        if (isClaimed(entry.relPosix)) continue;
        if (isMediaFile(entry.name)) {
          recordSkip('portal/unattached-media', entry.relPosix, 'Media file is outside .archify/ and not attached to a verified artifact.');
        }
      }
    }
  }

  // Deterministic collision resolution: sort by normalized POSIX relative path
  rawItems.sort((a, b) => (a.sortPath < b.sortPath ? -1 : a.sortPath > b.sortPath ? 1 : 0));

  const seenCategorySlugs = new Set();
  const routes = new Map();
  const items = [];
  const counts = {
    total: 0,
    diagrams: 0,
    explainer: 0,
    analysis: 0,
    stories: 0,
    pr: 0,
  };

  for (const raw of rawItems) {
    let finalSlug = raw.slug;
    const key = `${raw.category}/${finalSlug}`;
    if (seenCategorySlugs.has(key)) {
      const hash8 = createHash('sha256').update(raw.sortPath).digest('hex').slice(0, 8);
      finalSlug = `${raw.slug}-${hash8}`;
      recordSkip('portal/slug-collision', raw.sortPath, `Disambiguated duplicate slug "${raw.slug}" to "${finalSlug}".`);
    }
    seenCategorySlugs.add(`${raw.category}/${finalSlug}`);

    const files = raw.bundleFiles.map((f) => {
      const routeKey = `${raw.category}/${finalSlug}/${f.bundleRelPosix}`;
      routes.set(routeKey, f.physicalPath);
      return {
        name: f.bundleRelPosix,
        role: classifyRole(f.bundleRelPosix, f.bundleRelPosix === raw.primaryRel, raw.category),
        mime: f.mime,
        bytes: f.stat.size,
        url: encodePortalUrl(raw.category, finalSlug, f.bundleRelPosix),
      };
    });

    const receipts = raw.bundleReceipts.map((r) => {
      const routeKey = `${raw.category}/${finalSlug}/${r.name}`;
      routes.set(routeKey, r.physicalPath);
      return {
        name: r.name,
        kind: r.kind,
        url: encodePortalUrl(raw.category, finalSlug, r.name),
      };
    });

    const primaryUrl = encodePortalUrl(raw.category, finalSlug, raw.primaryRel);
    const id = `${raw.category}/${finalSlug}`;

    items.push({
      id,
      category: raw.category,
      type: raw.type,
      slug: finalSlug,
      title: raw.title,
      updatedAt: raw.updatedAt,
      verification: raw.verification,
      storyMarker: raw.storyMarker,
      primaryUrl,
      files,
      receipts,
    });
    counts[raw.category] += 1;
    counts.total += 1;
  }

  // Sort newest-first by updatedAt, then deterministic id
  items.sort((a, b) => {
    if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const catalog = {
    schemaVersion: 1,
    mode: 'read-only',
    generatedAt: new Date().toISOString(),
    rootName: path.basename(rootPath),
    counts,
    items,
  };

  const diagnostics = {
    schemaVersion: 1,
    scanDurationMs: Date.now() - startedAt,
    truncated,
    skipped,
  };

  return { catalog, diagnostics, routes };
}

export function createCatalogStore(rootDir, options = {}) {
  const { scanner = scanWorkspace, ...scanOptions } = options;
  let activeSnapshot = null;
  let inFlightScan = null;

  async function runScan() {
    if (!inFlightScan) {
      inFlightScan = Promise.resolve()
        .then(() => scanner(rootDir, scanOptions))
        .then((nextSnapshot) => {
          activeSnapshot = Object.freeze({
            catalog: nextSnapshot.catalog,
            diagnostics: nextSnapshot.diagnostics,
            routes: nextSnapshot.routes,
          });
          return activeSnapshot;
        })
        .finally(() => {
          inFlightScan = null;
        });
    }
    return inFlightScan;
  }

  return {
    async getSnapshot({ refresh = false } = {}) {
      if (refresh || !activeSnapshot) {
        const snap = await runScan();
        return { catalog: snap.catalog, diagnostics: snap.diagnostics };
      }
      return { catalog: activeSnapshot.catalog, diagnostics: activeSnapshot.diagnostics };
    },
    resolveRoute(routeKey) {
      return activeSnapshot ? activeSnapshot.routes.get(routeKey) ?? null : null;
    },
  };
}
