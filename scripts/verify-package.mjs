import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startStaticServer, runBrowserSmoke } from './verify-smoke.mjs';

const execFileAsync = promisify(execFile);

export async function verifyPackage(options = {}) {
  const root = options.root ?? path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const zipPath = options.zipPath ?? path.join(root, 'dist', 'tidegrip-itch.zip');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tidegrip-package-'));
  let serverInfo = null;
  try {
    const listing = await execFileAsync('unzip', ['-Z1', zipPath]);
    const archiveEntries = listing.stdout.split('\n').filter(Boolean);
    const forbiddenEntries = archiveEntries.filter((name) => (
      /(^|\/)(debug\.js|debug-main\.js|debug-e2e\.html)$/.test(name)
      || /^(tests|scripts|tools)(\/|$)/.test(name)
    ));
    await execFileAsync('unzip', ['-q', zipPath, '-d', tempDir]);
    const indexStat = await fs.stat(path.join(tempDir, 'index.html')).catch(() => null);
    if (!indexStat?.isFile()) {
      return { ok: false, errors: ['root index.html missing from package'], zipPath };
    }
    serverInfo = await startStaticServer(tempDir);
    const url = new URL('index.html?debug=1&e2epkg=1', serverInfo.url).toString();
    const report = await runBrowserSmoke({ url, timeoutMs: options.timeoutMs ?? 15000, screenshotPath: options.screenshotPath });
    const errors = [...(report.errors ?? [])];
    if (forbiddenEntries.length) errors.push(`development entries in archive: ${forbiddenEntries.join(', ')}`);
    return {
      ...report,
      errors,
      ok: errors.length === 0,
      zipPath,
      archiveEntries: archiveEntries.length,
      unpackedFiles: archiveEntries.filter((name) => !name.endsWith('/')).length,
    };
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)], zipPath };
  } finally {
    if (serverInfo) await serverInfo.close();
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
  }
}

async function main() {
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const report = await verifyPackage({ root, screenshotPath: path.join(root, 'shots', 'package-smoke.png') });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

const invokedAs = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (import.meta.url === invokedAs) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
