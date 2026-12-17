import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startPortalServer, isAllowedHost } from '../archify/portal/server.mjs';
import { DIAGRAM_SUBTYPES } from '../archify/portal/catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const archifyBin = path.join(repoRoot, 'archify/bin/archify.mjs');

async function withTempWorkspace(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'archify-portal-srv-'));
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

function rawRequest({ port, method = 'GET', path: reqPath = '/', headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: reqPath,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function runCliOnce(args, { cwd = repoRoot } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [archifyBin, ...args], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

describe('portal HTTP server, security, Range streaming, and CLI lifecycle', () => {
  it('serves UI HTML, API routes, HEAD without body, and security headers across all responses', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, '.archify/architecture-app-20260501-120000/app.html', '<title>App</title><h1>App</h1>');
      await writeFile(root, '.archify/architecture-app-20260501-120000/app.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
      await writeFile(root, '.archify/architecture-app-20260501-120000/app.delivery.json', JSON.stringify({ type: 'architecture', title: 'App' }));
      await writeFile(root, '.archify/architecture-app-20260501-120000/app.finalize.json', JSON.stringify({ ok: true }));

      const portal = await startPortalServer({ rootDir: root, port: 0 });
      try {
        // GET /
        const uiRes = await rawRequest({ port: portal.port, path: '/' });
        assert.equal(uiRes.statusCode, 200);
        assert.equal(uiRes.headers['content-type'], 'text/html; charset=utf-8');
        assert.equal(uiRes.headers['cache-control'], 'no-store');
        assert.equal(uiRes.headers['x-content-type-options'], 'nosniff');
        const html = uiRes.body.toString('utf8');
        for (const label of ['Native Diagrams', 'Explainer', 'Code Analysis', 'Stories and Motion', 'PR Review']) {
          assert.ok(html.includes(label), `UI missing category ${label}`);
        }
        for (const subtype of DIAGRAM_SUBTYPES) {
          assert.ok(html.includes(subtype), `UI missing subtype ${subtype}`);
        }
        assert.ok(html.includes('<details>') || html.includes("createElement('details')"));
        assert.ok(html.includes('archify-portal-theme'));
        assert.ok(html.includes('noopener noreferrer'));

        // HEAD / and HEAD /api/health
        const headUi = await rawRequest({ port: portal.port, method: 'HEAD', path: '/' });
        assert.equal(headUi.statusCode, 200);
        assert.equal(headUi.body.length, 0);
        assert.ok(Number(headUi.headers['content-length']) > 0);

        const healthRes = await rawRequest({ port: portal.port, path: '/api/health' });
        assert.equal(healthRes.statusCode, 200);
        assert.equal(healthRes.headers['cache-control'], 'no-store');
        assert.equal(healthRes.headers['x-content-type-options'], 'nosniff');
        const health = JSON.parse(healthRes.body.toString('utf8'));
        assert.equal(health.ok, true);
        assert.equal(health.mode, 'read-only');
        assert.equal(health.rootName, path.basename(root));
        assert.equal(health.artifactCount, 1);

        const catRes = await rawRequest({ port: portal.port, path: '/api/catalog.json' });
        assert.equal(catRes.statusCode, 200);
        const cat = JSON.parse(catRes.body.toString('utf8'));
        assert.equal(cat.items.length, 1);

        const diagRes = await rawRequest({ port: portal.port, path: '/api/diagnostics.json' });
        assert.equal(diagRes.statusCode, 200);
        assert.equal(diagRes.headers['cache-control'], 'no-store');

        // Standalone .svg sends static CSP script-src 'none'
        const svgUrl = `/${cat.items[0].files.find((f) => f.name === 'app.svg').url}`;
        const svgRes = await rawRequest({ port: portal.port, path: svgUrl });
        assert.equal(svgRes.statusCode, 200);
        assert.equal(svgRes.headers['content-type'], 'image/svg+xml');
        assert.equal(svgRes.headers['content-security-policy'], "script-src 'none'");
        assert.equal(svgRes.headers['accept-ranges'], 'bytes');

        const headSvg = await rawRequest({ port: portal.port, method: 'HEAD', path: svgUrl });
        assert.equal(headSvg.statusCode, 200);
        assert.equal(headSvg.body.length, 0);
        assert.equal(headSvg.headers['accept-ranges'], 'bytes');
      } finally {
        await portal.close();
      }
    });
  });

  it('enforces method 405, Host 403 (with port-80 support), Sec-Fetch-Site 403, 400 encoding, and 404 containment/TOCTOU', async () => {
    assert.equal(isAllowedHost('127.0.0.1:8080', 8080), true);
    assert.equal(isAllowedHost('localhost:8080', 8080), true);
    assert.equal(isAllowedHost('127.0.0.1', 80), true);
    assert.equal(isAllowedHost('localhost', 80), true);
    assert.equal(isAllowedHost('127.0.0.1', 8080), false);
    assert.equal(isAllowedHost('evil.example:8080', 8080), false);
    assert.equal(isAllowedHost('', 8080), false);

    await withTempWorkspace(async (root) => {
      const htmlPath = await writeFile(root, '.archify/architecture-sec-20260501-120000/sec.html', '<title>Sec</title>');
      await writeFile(root, '.archify/architecture-sec-20260501-120000/sec.delivery.json', JSON.stringify({ type: 'architecture' }));

      const portal = await startPortalServer({ rootDir: root, port: 0 });
      try {
        // 405 POST
        const postRes = await rawRequest({ port: portal.port, method: 'POST', path: '/api/catalog.json' });
        assert.equal(postRes.statusCode, 405);
        assert.equal(postRes.headers.allow, 'GET, HEAD');
        assert.equal(postRes.headers['cache-control'], 'no-store');
        assert.equal(JSON.parse(postRes.body.toString('utf8')).ok, false);

        // 403 bad Host
        const badHost = await rawRequest({ port: portal.port, path: '/api/health', headers: { Host: 'attacker.test:1234' } });
        assert.equal(badHost.statusCode, 403);

        // 403 cross-site ?refresh=1
        const crossRefresh = await rawRequest({
          port: portal.port,
          path: '/api/catalog.json?refresh=1',
          headers: { 'Sec-Fetch-Site': 'cross-site' },
        });
        assert.equal(crossRefresh.statusCode, 403);

        const sameRefresh = await rawRequest({
          port: portal.port,
          path: '/api/catalog.json?refresh=1',
          headers: { 'Sec-Fetch-Site': 'same-origin' },
        });
        assert.equal(sameRefresh.statusCode, 200);

        // 400 invalid percent-encoding
        const badEnc = await rawRequest({ port: portal.port, path: '/artifacts/diagrams/sec/%ZZ' });
        assert.equal(badEnc.statusCode, 400);

        // 404 %2F, .., unindexed path
        const slashSmuggle = await rawRequest({ port: portal.port, path: '/artifacts/diagrams/sec-20260501-120000/..%2Fsec.html' });
        assert.equal(slashSmuggle.statusCode, 404);
        const dotdot = await rawRequest({ port: portal.port, path: '/artifacts/diagrams/sec-20260501-120000/../sec.html' });
        assert.equal(dotdot.statusCode, 404);
        const unindexed = await rawRequest({ port: portal.port, path: '/artifacts/diagrams/sec-20260501-120000/nope.txt' });
        assert.equal(unindexed.statusCode, 404);

        // TOCTOU vanished file -> 404
        const cat = JSON.parse((await rawRequest({ port: portal.port, path: '/api/catalog.json' })).body.toString('utf8'));
        const primaryUrl = `/${cat.items[0].primaryUrl}`;
        await fs.rm(htmlPath);
        const vanished = await rawRequest({ port: portal.port, path: primaryUrl });
        assert.equal(vanished.statusCode, 404);
      } finally {
        await portal.close();
      }
    });
  });

  it('supports uniform Range 206/416 streaming with end clamping, 0-byte 416, and 200 fallback on suffix/multi/invalid ranges', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, '.archify/story-vid-20260501-120000/vid.webm', '0123456789');
      await writeFile(root, '.archify/story-vid-20260501-120000/empty.mp4', '');
      await writeFile(root, '.archify/architecture-rng-20260501-120000/rng.html', '<title>Rng</title>');
      await writeFile(root, '.archify/architecture-rng-20260501-120000/rng.delivery.json', '{"type":"architecture"}');

      const portal = await startPortalServer({ rootDir: root, port: 0 });
      try {
        const cat = JSON.parse((await rawRequest({ port: portal.port, path: '/api/catalog.json' })).body.toString('utf8'));
        const story = cat.items.find((i) => i.category === 'stories');
        const diag = cat.items.find((i) => i.category === 'diagrams');
        const webmUrl = `/${story.files.find((f) => f.name === 'vid.webm').url}`;
        const emptyUrl = `/${story.files.find((f) => f.name === 'empty.mp4').url}`;
        const jsonUrl = `/${diag.receipts[0].url}`;

        // bytes=0-
        const rOpen = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: 'bytes=0-' } });
        assert.equal(rOpen.statusCode, 206);
        assert.equal(rOpen.headers['content-range'], 'bytes 0-9/10');
        assert.equal(rOpen.body.toString('utf8'), '0123456789');

        // bytes=2-5
        const rSlice = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: 'bytes=2-5' } });
        assert.equal(rSlice.statusCode, 206);
        assert.equal(rSlice.headers['content-range'], 'bytes 2-5/10');
        assert.equal(rSlice.body.toString('utf8'), '2345');

        // end >= size clamping
        const rClamp = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: 'bytes=7-999' } });
        assert.equal(rClamp.statusCode, 206);
        assert.equal(rClamp.headers['content-range'], 'bytes 7-9/10');
        assert.equal(rClamp.body.toString('utf8'), '789');

        // Uniform Range on .json receipt
        const rJson = await rawRequest({ port: portal.port, path: jsonUrl, headers: { Range: 'bytes=0-3' } });
        assert.equal(rJson.statusCode, 206);
        assert.equal(rJson.body.toString('utf8'), '{"ty');

        // 416 on 0-byte file, start >= size, start > end
        const rEmpty = await rawRequest({ port: portal.port, path: emptyUrl, headers: { Range: 'bytes=0-0' } });
        assert.equal(rEmpty.statusCode, 416);
        assert.equal(rEmpty.headers['content-range'], 'bytes */0');

        const rOob = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: 'bytes=10-12' } });
        assert.equal(rOob.statusCode, 416);
        assert.equal(rOob.headers['content-range'], 'bytes */10');

        const rInvOrder = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: 'bytes=6-3' } });
        assert.equal(rInvOrder.statusCode, 416);

        // 200 fallback on suffix, multi-range, and invalid/non-bytes Range
        for (const range of ['bytes=-4', 'bytes=0-1, 3-4', 'items=0-2', 'bytes=abc-def']) {
          const rFull = await rawRequest({ port: portal.port, path: webmUrl, headers: { Range: range } });
          assert.equal(rFull.statusCode, 200, `Expected 200 fallback for Range: ${range}`);
          assert.equal(rFull.body.toString('utf8'), '0123456789');
        }
      } finally {
        await portal.close();
      }
    });
  });

  it('returns 503 JSON on failed ?refresh=1 while preserving last valid snapshot for non-refresh reads', async () => {
    await withTempWorkspace(async (root) => {
      await writeFile(root, '.archify/architecture-ok-20260501-120000/ok.html', '<title>OK</title>');
      await writeFile(root, '.archify/architecture-ok-20260501-120000/ok.delivery.json', JSON.stringify({ type: 'architecture' }));

      let failScan = false;
      const { scanWorkspace } = await import('../archify/portal/catalog.mjs');
      const portal = await startPortalServer({
        rootDir: root,
        port: 0,
        scanner: async (r, opts) => {
          if (failScan) throw new Error('simulated refresh error');
          return scanWorkspace(r, opts);
        },
      });
      try {
        failScan = true;
        const failed = await rawRequest({ port: portal.port, path: '/api/catalog.json?refresh=1' });
        assert.equal(failed.statusCode, 503);
        assert.equal(JSON.parse(failed.body.toString('utf8')).ok, false);

        const cached = await rawRequest({ port: portal.port, path: '/api/catalog.json' });
        assert.equal(cached.statusCode, 200);
        assert.equal(JSON.parse(cached.body.toString('utf8')).items.length, 1);

        failScan = false;
        const recovered = await rawRequest({ port: portal.port, path: '/api/catalog.json?refresh=1' });
        assert.equal(recovered.statusCode, 200);
      } finally {
        await portal.close();
      }
    });
  });

  it('runs CLI lifecycle: -h/--help, invalid args (exit 2), bind error (exit 1), --json startup and SIGTERM exit 0', async () => {
    // -h and --help exit 0
    const helpShort = await runCliOnce(['portal', '-h']);
    assert.equal(helpShort.code, 0);
    assert.ok(helpShort.stdout.includes('archify portal'));

    const helpLong = await runCliOnce(['portal', '--help']);
    assert.equal(helpLong.code, 0);
    assert.ok(helpLong.stdout.includes('archify portal'));

    // Invalid args under --json -> exit 2 with reportArtifactArgumentFailure envelope
    const badFlag = await runCliOnce(['portal', '--unknown', '--json']);
    assert.equal(badFlag.code, 2);
    const badJson = JSON.parse(badFlag.stdout);
    assert.equal(badJson.schemaVersion, 1);
    assert.equal(badJson.ok, false);
    assert.equal(badJson.command, 'portal');
    assert.equal(badJson.stage, 'arguments');

    const badPort = await runCliOnce(['portal', '--port=70000', '--json']);
    assert.equal(badPort.code, 2);

    const badDepth = await runCliOnce(['portal', '--max-depth', '-1', '--json']);
    assert.equal(badDepth.code, 2);

    await withTempWorkspace(async (root) => {
      // Bind error EADDRINUSE -> exit 1 with JSON on stdout
      const blocker = net.createServer();
      await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
      const busyPort = blocker.address().port;
      try {
        const bindErr = await runCliOnce(['portal', root, '--port', String(busyPort), '--no-open', '--json']);
        assert.equal(bindErr.code, 1);
        const errPayload = JSON.parse(bindErr.stdout);
        assert.equal(errPayload.ok, false);
        assert.equal(errPayload.code, 'EADDRINUSE');
      } finally {
        await new Promise((resolve) => blocker.close(resolve));
      }

      // Live startup --json --no-open + SIGTERM clean exit 0
      const child = spawn(process.execPath, [archifyBin, 'portal', root, '--port', '0', '--no-open', '--json'], {
        cwd: repoRoot,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const firstLine = await new Promise((resolve, reject) => {
        let buf = '';
        const timer = setTimeout(() => reject(new Error('Portal startup timed out')), 5000);
        child.stdout.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          const nl = buf.indexOf('\n');
          if (nl !== -1) {
            clearTimeout(timer);
            resolve(buf.slice(0, nl));
          }
        });
        child.on('error', reject);
        child.on('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`Exited prematurely with code ${code}`));
        });
      });

      const startup = JSON.parse(firstLine);
      assert.equal(startup.ok, true);
      assert.equal(startup.mode, 'read-only');
      assert.equal(startup.rootName, path.basename(root));
      assert.match(startup.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);

      const exitCode = await new Promise((resolve) => {
        child.on('exit', (code) => resolve(code));
        child.kill('SIGTERM');
      });
      assert.equal(exitCode, 0);
    });
  });
});
