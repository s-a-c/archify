import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { containedBy, resolvePhysicalLocation } from '../renderers/shared/path-semantics.mjs';
import { MIME_TYPES, createCatalogStore } from './catalog.mjs';
import { renderPortalHtml } from './ui.mjs';

const BASE_HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
});

export function isAllowedHost(hostHeader, boundPort) {
  if (typeof hostHeader !== 'string' || !hostHeader) return false;
  const normalized = hostHeader.trim().toLowerCase();
  if (normalized === `127.0.0.1:${boundPort}` || normalized === `localhost:${boundPort}`) {
    return true;
  }
  if (boundPort === 80 && (normalized === '127.0.0.1' || normalized === 'localhost')) {
    return true;
  }
  return false;
}

function sendJson(res, statusCode, payload, { head = false, extraHeaders = {} } = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    ...BASE_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.byteLength),
    ...extraHeaders,
  });
  if (head) res.end();
  else res.end(body);
}

function sendError(res, statusCode, message, { head = false, extraHeaders = {} } = {}) {
  sendJson(res, statusCode, { ok: false, error: message }, { head, extraHeaders });
}

function parseSingleByteRange(rangeHeader, size) {
  if (typeof rangeHeader !== 'string' || !rangeHeader.trim()) return { kind: 'none' };
  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) return { kind: 'ignore' };
  const spec = trimmed.slice(6).trim();
  if (!spec || spec.includes(',')) return { kind: 'ignore' };
  const match = /^(\d+)-(\d*)$/.exec(spec);
  if (!match) return { kind: 'ignore' };
  const start = Number.parseInt(match[1], 10);
  const endRaw = match[2] === '' ? size - 1 : Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(endRaw)) return { kind: 'ignore' };
  if (size === 0 || start >= size || start > endRaw) {
    return { kind: 'unsatisfiable' };
  }
  const end = Math.min(endRaw, size - 1);
  return { kind: 'partial', start, end };
}

function decodeArtifactRoute(pathname) {
  // pathname starts with '/artifacts/'
  const rawTail = pathname.slice('/artifacts/'.length);
  const rawSegments = rawTail.split('/');
  if (rawSegments.length < 3) return { status: 'not-found' };
  const decoded = [];
  for (const segment of rawSegments) {
    if (!segment) return { status: 'not-found' };
    let value;
    try {
      value = decodeURIComponent(segment);
    } catch {
      return { status: 'bad-encoding' };
    }
    if (value === '.' || value === '..' || value.includes('/') || value.includes('\\') || value.includes('\0')) {
      return { status: 'not-found' };
    }
    decoded.push(value);
  }
  return { status: 'ok', routeKey: decoded.join('/') };
}

export async function startPortalServer({
  rootDir,
  port = 0,
  maxDepth = 5,
  maxEntries = 2000,
  maxDirectories = 5000,
  maxHtmlReads = 5000,
  scanner,
} = {}) {
  const rootResolved = resolvePhysicalLocation(path.resolve(rootDir));
  if (rootResolved.status !== 'resolved' || rootResolved.location.kind !== 'existing') {
    throw new Error(`Workspace root does not exist: ${rootDir}`);
  }
  const rootPath = rootResolved.location.path;

  const store = createCatalogStore(rootPath, {
    maxDepth,
    maxEntries,
    maxDirectories,
    maxHtmlReads,
    ...(scanner ? { scanner } : {}),
  });

  // Eager initial scan before listen() resolves
  await store.getSnapshot({ refresh: false });

  const startedAt = Date.now();
  const portalHtml = Buffer.from(renderPortalHtml(), 'utf8');
  let boundPort = port;

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const isHead = method === 'HEAD';

    if (method !== 'GET' && method !== 'HEAD') {
      sendError(res, 405, 'Method not allowed. Only GET and HEAD are supported.', {
        head: isHead,
        extraHeaders: { Allow: 'GET, HEAD' },
      });
      return;
    }

    if (!isAllowedHost(req.headers.host, boundPort)) {
      sendError(res, 403, 'Forbidden Host header.', { head: isHead });
      return;
    }

    let url;
    try {
      url = new URL(req.url || '/', `http://127.0.0.1:${boundPort}`);
    } catch {
      sendError(res, 400, 'Malformed request URL.', { head: isHead });
      return;
    }

    const pathname = url.pathname;

    if (pathname === '/') {
      res.writeHead(200, {
        ...BASE_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': String(portalHtml.byteLength),
      });
      if (isHead) res.end();
      else res.end(portalHtml);
      return;
    }

    if (pathname === '/api/health') {
      try {
        const { catalog } = await store.getSnapshot({ refresh: false });
        sendJson(res, 200, {
          ok: true,
          mode: 'read-only',
          rootName: catalog.rootName,
          artifactCount: catalog.counts.total,
          uptimeMs: Date.now() - startedAt,
        }, { head: isHead });
      } catch (error) {
        sendError(res, 500, error.message || 'Health check failed.', { head: isHead });
      }
      return;
    }

    if (pathname === '/api/catalog.json') {
      const wantRefresh = url.searchParams.get('refresh') === '1';
      if (wantRefresh) {
        const secFetchSite = req.headers['sec-fetch-site'];
        if (typeof secFetchSite === 'string' && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
          sendError(res, 403, 'Cross-site catalog refresh is forbidden.', { head: isHead });
          return;
        }
      }
      try {
        const { catalog } = await store.getSnapshot({ refresh: wantRefresh });
        sendJson(res, 200, catalog, { head: isHead });
      } catch (error) {
        sendError(res, wantRefresh ? 503 : 500, error.message || 'Catalog scan failed.', { head: isHead });
      }
      return;
    }

    if (pathname === '/api/diagnostics.json') {
      try {
        const { diagnostics } = await store.getSnapshot({ refresh: false });
        sendJson(res, 200, diagnostics, { head: isHead });
      } catch (error) {
        sendError(res, 500, error.message || 'Diagnostics unavailable.', { head: isHead });
      }
      return;
    }

    if (pathname.startsWith('/artifacts/')) {
      const decoded = decodeArtifactRoute(pathname);
      if (decoded.status === 'bad-encoding') {
        sendError(res, 400, 'Invalid percent-encoding in artifact path.', { head: isHead });
        return;
      }
      if (decoded.status !== 'ok') {
        sendError(res, 404, 'Artifact not found.', { head: isHead });
        return;
      }

      const candidatePath = store.resolveRoute(decoded.routeKey);
      if (!candidatePath) {
        sendError(res, 404, 'Artifact not found.', { head: isHead });
        return;
      }

      const ext = path.extname(candidatePath).toLowerCase();
      if (!Object.hasOwn(MIME_TYPES, ext)) {
        sendError(res, 404, 'Artifact not found.', { head: isHead });
        return;
      }

      const resolved = resolvePhysicalLocation(candidatePath);
      if (
        resolved.status !== 'resolved'
        || resolved.location.kind !== 'existing'
        || containedBy(rootPath, resolved.location.path).status !== 'match'
      ) {
        sendError(res, 404, 'Artifact not found.', { head: isHead });
        return;
      }

      let stat;
      try {
        stat = await fsp.stat(resolved.location.path);
        if (!stat.isFile()) {
          sendError(res, 404, 'Artifact not found.', { head: isHead });
          return;
        }
      } catch {
        sendError(res, 404, 'Artifact not found.', { head: isHead });
        return;
      }

      const commonHeaders = {
        ...BASE_HEADERS,
        'Content-Type': MIME_TYPES[ext],
        'Accept-Ranges': 'bytes',
        ...(ext === '.svg' ? { 'Content-Security-Policy': "script-src 'none'" } : {}),
      };

      if (isHead) {
        res.writeHead(200, {
          ...commonHeaders,
          'Content-Length': String(stat.size),
        });
        res.end();
        return;
      }

      const range = parseSingleByteRange(req.headers.range, stat.size);
      if (range.kind === 'unsatisfiable') {
        sendError(res, 416, 'Range not satisfiable.', {
          head: false,
          extraHeaders: { 'Content-Range': `bytes */${stat.size}` },
        });
        return;
      }

      let streamOpts;
      if (range.kind === 'partial') {
        res.writeHead(206, {
          ...commonHeaders,
          'Content-Range': `bytes ${range.start}-${range.end}/${stat.size}`,
          'Content-Length': String(range.end - range.start + 1),
        });
        streamOpts = { start: range.start, end: range.end };
      } else {
        res.writeHead(200, {
          ...commonHeaders,
          'Content-Length': String(stat.size),
        });
        streamOpts = undefined;
      }

      const stream = fs.createReadStream(resolved.location.path, streamOpts);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendError(res, 404, 'Artifact not found.');
        } else {
          res.destroy();
        }
      });
      res.on('close', () => {
        stream.destroy();
      });
      stream.pipe(res);
      return;
    }

    sendError(res, 404, 'Route not found.', { head: isHead });
  });

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      const addr = server.address();
      boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });

  const url = `http://127.0.0.1:${boundPort}/`;
  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        server.closeAllConnections?.();
        resolve();
      }, 2000);
      timer.unref();
      server.close(() => {
        clearTimeout(timer);
        resolve();
      });
      server.closeIdleConnections?.();
    });
  }

  return { server, url, port: boundPort, store, close };
}
