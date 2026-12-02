import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const runtimeFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|mjs|html|css)$/.test(entry.name)) runtimeFiles.push(full);
  }
}
walk(path.join(root, 'src'));
walk(path.join(root, 'engine'));
runtimeFiles.push(path.join(root, 'index.html'));

test('runtime files contain no email, home paths, private temp paths, school names, or blocked service references', () => {
  const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const homePath = /\/Users\//;
  const privateTmp = /\/private\/tmp\//;
  // Generic school wording only: a public test must never spell out the private names it guards.
  const schoolNames = /\b(?:elementary|middle|junior high|high)\s+school\b|\bISD\b/i;
  const blocked = /Flockbay/i;
  for (const file of runtimeFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(email.test(text), false, `email pattern in ${file}`);
    assert.equal(homePath.test(text), false, `home path in ${file}`);
    assert.equal(privateTmp.test(text), false, `private tmp path in ${file}`);
    assert.equal(schoolNames.test(text), false, `school pattern in ${file}`);
    assert.equal(blocked.test(text), false, `blocked reference in ${file}`);
  }
});
