import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const preview = 'docs/og-preview.png';
const imageUrl = 'https://aariv.xyz/tidegrip/' + preview;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function metaContent(kind, name) {
  const tag = html.match(new RegExp(`<meta\\b(?=[^>]*\\b${kind}="${name}")[^>]*>`, 'i'));
  const content = tag && tag[0].match(/\bcontent="([^"]+)"/i);
  return content && content[1];
}

test('social preview card points at the committed 1200x630 PNG', () => {
  assert.equal(metaContent('property', 'og:image'), imageUrl);
  assert.equal(metaContent('name', 'twitter:image'), imageUrl);
  assert.equal(metaContent('name', 'twitter:card'), 'summary_large_image');
  assert.equal(metaContent('property', 'og:image:width'), '1200');
  assert.equal(metaContent('property', 'og:image:height'), '630');
  // Pages publishes the repository root, so the URL path is the committed file path.
  assert.equal(new URL(imageUrl).pathname, '/tidegrip/' + preview);

  const png = fs.readFileSync(path.join(root, preview));
  assert.ok(png.length > 1000, 'preview image is present and not a stub');
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'png signature');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'first chunk is IHDR');
  assert.equal(png.readUInt32BE(16), 1200, 'width');
  assert.equal(png.readUInt32BE(20), 630, 'height');
  assert.equal(png.toString('ascii', png.length - 8, png.length - 4), 'IEND', 'png is complete');
});

test('itch package leaves the website preview tags out of the shipped index.html', () => {
  const pack = fs.readFileSync(path.join(root, 'scripts/pack-itch.sh'), 'utf8');
  const staged = pack.match(/grep -v -E '([^']+)' "\$ROOT\/index\.html" > "\$STAGING\/index\.html"/);
  assert.ok(staged, 'the pack script stages index.html through a filter');
  assert.ok(!/cp "\$ROOT\/index\.html" "\$STAGING\/index\.html"/.test(pack), 'index.html is never copied into the package unfiltered');
  // Every line that names the preview URL must be removed by that filter, so the
  // external reference guard below it still sees a package without the URL.
  const filter = new RegExp(staged[1]);
  const naming = html.split('\n').filter((line) => line.includes(imageUrl));
  assert.ok(naming.length >= 2, 'index.html names the preview URL in its image tags');
  for (const line of naming) assert.ok(filter.test(line), 'preview tag is not filtered out: ' + line.trim());
});
