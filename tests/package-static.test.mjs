import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const developmentFiles = new Set([
  path.join(root, 'src/sim/bots.js'),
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
  const forbidden = /(__jamHarnessStatus|__TG__|__tidegripDebug|bots\.js|debug\.js|debug-main\.js|debug-e2e\.html|edgeProvider|onRuntime|startAtZone|triggerHide|forceResults|forceGameOver|debugController|createExpertBot|createMediocreBot|\?debug|debug=1|URLSearchParams|location\.search)/;
  for (const file of productionFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(forbidden.test(text), false, `developer harness reference in ${path.relative(root, file)}`);
  }
});

test('production boot does not import bots or expose the local debug controller', () => {
  const boot = fs.readFileSync(path.join(root, 'src/boot.js'), 'utf8');
  assert.equal(/(bots\.js|createExpertBot|createMediocreBot|edgeProvider|onRuntime|startAtZone|triggerHide|forceResults|forceGameOver|debugController)/.test(boot), false);
  assert.match(boot, /export async function bootGame\(\)/);
  assert.equal(/(startAt:|bot:\s|events:\s*\(\)|state:\s*\(\)|forceHide|audioState)/.test(boot), false);
});

test('production entrypoint is separate from the local browser harness entrypoint', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const debugPage = fs.readFileSync(path.join(root, 'debug-e2e.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(index, /\.\/src\/main\.js/);
  assert.match(debugPage, /\.\/src\/platform\/debug-main\.js/);
  assert.equal(main.includes('platform/debug'), false);
});

test('itch pack script excludes bots and every local harness module', () => {
  const pack = fs.readFileSync(path.join(root, 'scripts/pack-itch.sh'), 'utf8');
  assert.match(pack, /cp -R "\$ROOT\/src\/\." "\$STAGING\/src\/"/);
  assert.match(pack, /rm -f[^\n]*bots\.js/);
  assert.match(pack, /rm -f[^\n]*debug\.js/);
  assert.match(pack, /rm -f[^\n]*debug-main\.js/);
  assert.match(pack, /debug-e2e\.html/);
  assert.match(pack, /edgeProvider/);
  assert.match(pack, /onRuntime/);
  assert.match(pack, /startAtZone/);
  assert.match(pack, /triggerHide/);
  assert.match(pack, /forceResults/);
  assert.match(pack, /debugController/);
});

test('package verifier rejects developer files, harness references, and external URLs', () => {
  const verify = fs.readFileSync(path.join(root, 'scripts/verify-package.mjs'), 'utf8');
  for (const needle of ['bots\\.js', 'debug\\.js', 'debug-main\\.js', 'debug-e2e\\.html', 'edgeProvider', 'onRuntime', 'startAtZone', 'triggerHide', 'forceResults', 'debugController', 'https?:\\/\\/', 'crcValid', 'namedImports']) {
    assert.ok(verify.includes(needle), `package verifier missing ${needle}`);
  }
});
