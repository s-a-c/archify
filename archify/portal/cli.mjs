import fs from 'node:fs/promises';
import path from 'node:path';
import { openLoopbackUrl } from '../bin/open-artifact.mjs';
import { startPortalServer } from './server.mjs';

function parseIntegerOption(raw, name, { min, max }, rejectCliArgument) {
  if (!/^\d+$/.test(raw)) {
    rejectCliArgument(`Invalid ${name} value "${raw}". Expected an integer between ${min} and ${max}.`, {
      code: 'cli/invalid-arguments',
      subject: { command: 'portal', option: name, value: raw },
      supportedFixes: [`pass an integer between ${min} and ${max} to ${name}`],
    });
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    rejectCliArgument(`Invalid ${name} value "${raw}". Expected an integer between ${min} and ${max}.`, {
      code: 'cli/invalid-arguments',
      subject: { command: 'portal', option: name, value: raw },
      supportedFixes: [`pass an integer between ${min} and ${max} to ${name}`],
    });
  }
  return value;
}

function parsePortalArgs(args, rejectCliArgument) {
  const positional = [];
  let port = 0;
  let maxDepth = 5;
  let noOpen = false;
  let json = false;
  let help = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '-h' || arg === '--help') {
      help = true;
      continue;
    }
    if (!arg.startsWith('-')) {
      positional.push(arg);
      continue;
    }
    const eqIdx = arg.indexOf('=');
    const name = eqIdx === -1 ? arg : arg.slice(0, eqIdx);
    const inline = eqIdx === -1 ? undefined : arg.slice(eqIdx + 1);

    if (name === '--no-open' && inline === undefined) {
      noOpen = true;
      continue;
    }
    if (name === '--json' && inline === undefined) {
      json = true;
      continue;
    }
    if (name === '--port' || name === '--max-depth') {
      const value = inline !== undefined ? inline : args[i + 1];
      if (value === undefined || value === '' || (inline === undefined && value.startsWith('--'))) {
        rejectCliArgument(`${name} requires a value.`, {
          code: 'cli/missing-option-value',
          subject: { command: 'portal', option: name },
          supportedFixes: [`pass a value after ${name}`],
        });
      }
      if (inline === undefined) i += 1;
      if (name === '--port') {
        port = parseIntegerOption(value, '--port', { min: 0, max: 65535 }, rejectCliArgument);
      } else {
        maxDepth = parseIntegerOption(value, '--max-depth', { min: 0, max: 100 }, rejectCliArgument);
      }
      continue;
    }

    rejectCliArgument(`Unknown portal option "${arg}".`, {
      code: 'cli/unsupported-option',
      subject: { command: 'portal', option: arg },
      supportedFixes: ['remove the unknown option and retry'],
    });
  }

  if (positional.length > 1) {
    rejectCliArgument(`archify portal accepts at most one directory argument, received ${positional.length}.`, {
      code: 'cli/invalid-arguments',
      subject: { command: 'portal', positional },
      supportedFixes: ['pass at most one workspace directory to archify portal'],
    });
  }

  return {
    dir: positional[0] ? path.resolve(positional[0]) : process.cwd(),
    port,
    maxDepth,
    noOpen,
    json,
    help,
  };
}

export async function commandPortal(args, { rejectCliArgument, usage }) {
  const parsed = parsePortalArgs(args, rejectCliArgument);
  if (parsed.help) {
    console.log(usage());
    return;
  }

  let stat;
  try {
    stat = await fs.stat(parsed.dir);
  } catch {
    rejectCliArgument(`Workspace directory does not exist: "${parsed.dir}".`, {
      code: 'cli/invalid-arguments',
      subject: { command: 'portal', dir: parsed.dir },
      supportedFixes: ['pass an existing directory path to archify portal'],
    });
  }
  if (!stat.isDirectory()) {
    rejectCliArgument(`Workspace path is not a directory: "${parsed.dir}".`, {
      code: 'cli/invalid-arguments',
      subject: { command: 'portal', dir: parsed.dir },
      supportedFixes: ['pass a directory path instead of a file path'],
    });
  }

  let portal;
  try {
    portal = await startPortalServer({
      rootDir: parsed.dir,
      port: parsed.port,
      maxDepth: parsed.maxDepth,
    });
  } catch (error) {
    const code = error?.code || 'ERR_PORTAL_BIND';
    if (parsed.json) {
      console.log(JSON.stringify({ ok: false, code, error: error.message || String(error) }));
    } else {
      console.error(`archify portal: ${error.message || String(error)}`);
    }
    process.exitCode = 1;
    return;
  }

  const { catalog, diagnostics } = await portal.store.getSnapshot({ refresh: false });
  if (parsed.json) {
    console.log(JSON.stringify({
      ok: true,
      url: portal.url,
      mode: 'read-only',
      rootName: catalog.rootName,
      artifactCount: catalog.counts.total,
      skippedCount: diagnostics.skipped.length,
    }));
  } else {
    console.log(`Archify Portal (read-only): ${portal.url}`);
  }

  if (!parsed.noOpen) {
    try {
      openLoopbackUrl(portal.url);
    } catch {
      // Non-fatal (e.g., port 80 empty URL.port or headless environment)
    }
  }

  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    await portal.close();
    process.exit(0);
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
