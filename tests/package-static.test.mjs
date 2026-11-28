import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const developmentFiles = new Set([
  path.join(root, 'src/platform/debug.js'),
  path.join(root, 'src/platform/debug-main.js'),
]);

function walk(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, output);
    else if (/\.(js|mjs|html|css)$/.test(entry.name)) output.push(full);
  }
  return output;
}

const productionFiles = [
  path.join(root, 'index.html'),
  ...walk(path.join(root, 'engine')),
  ...walk(path.join(root, 'src')),
].filter((file) => !developmentFiles.has(file));

test('production runtime carries no debug harness file reference, global, or debug query hook', () => {
  const forbidden = /(__jamHarnessStatus|__TG__|__tidegripDebug|debug\.js|debug-main\.js|\?debug|debug=1)/;
  for (const file of productionFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(forbidden.test(text), false, `developer harness reference in ${path.relative(root, file)}`);
  }
});

test('production entrypoint is separate from the local browser harness entrypoint', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const debugPage = fs.readFileSync(path.join(root, 'debug-e2e.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(index, /\.\/src\/main\.js/);
  assert.match(debugPage, /\.\/src\/platform\/debug-main\.js/);
  assert.equal(main.includes('platform/debug'), false);
});

test('itch pack script excludes both local harness modules', () => {
  const pack = fs.readFileSync(path.join(root, 'scripts/pack-itch.sh'), 'utf8');
  assert.match(pack, /debug\.js/);
  assert.match(pack, /debug-main\.js/);
  assert.match(pack, /rm -f/);
});
