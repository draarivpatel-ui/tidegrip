import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createChromeProfileDir, findChromeExecutable } from '../scripts/verify-smoke.mjs';

test('default Chrome profile directories are portable and unique', async () => {
  const first = await createChromeProfileDir();
  const second = await createChromeProfileDir();
  try {
    assert.equal(path.dirname(first), os.tmpdir());
    assert.equal(path.dirname(second), os.tmpdir());
    assert.notEqual(first, second);
    assert.equal((await fs.stat(first)).isDirectory(), true);
    assert.equal((await fs.stat(second)).isDirectory(), true);
  } finally {
    await fs.rm(first, { recursive: true, force: true });
    await fs.rm(second, { recursive: true, force: true });
  }
});

test('CHROME_PATH can supply a browser executable on nonstandard installs', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tidegrip-chrome-path-test-'));
  const executable = path.join(tempDir, 'chromium');
  const previous = process.env.CHROME_PATH;
  try {
    await fs.writeFile(executable, '#!/bin/sh\n', { mode: 0o755 });
    process.env.CHROME_PATH = executable;
    assert.equal(await findChromeExecutable(), executable);
  } finally {
    if (previous === undefined) delete process.env.CHROME_PATH;
    else process.env.CHROME_PATH = previous;
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
