const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('desktop updates land directly on both current URLStrip installers', () => {
  const { desktop } = JSON.parse(fs.readFileSync('public/urlstrip/releases/desktop.json', 'utf8'));
  assert.equal(desktop.downloadUrl, 'https://www.tacitalabs.com/download.html#urlstrip-desktop');
  const product = fs.readFileSync('public/urlstrip.html', 'utf8');
  for (const platform of ['macOS', 'Windows']) {
    assert.ok(product.includes('href=/download.html#urlstrip-desktop>Download URLStrip for ' + platform) ||
      product.includes('href="/download.html#urlstrip-desktop">Download URLStrip for ' + platform));
  }

  // Hugo minification may omit attribute quotes.
  const html = fs.readFileSync('public/download.html', 'utf8');
  assert.equal(html.match(/\bid="?urlstrip-desktop"?(?=[\s>])/g)?.length, 1);
  const section = html.match(/<h2 id="?urlstrip-desktop"?>URLStrip desktop downloads<\/h2>\s*<p>(.*?)<\/p>/s);
  assert.ok(section, 'Expected desktop heading immediately followed by download buttons');
  const links = [...section[1].matchAll(/<a [^>]*href="?([^"\s>]+)"?[^>]*>([^<]+)<\/a>/g)];
  assert.equal(links.length, 2);
  const folder = '/urlstrip/releases/' + desktop.currentVersion + '-build' + desktop.currentBuild + '/';
  for (const [index, platform, extension] of [[0, 'macOS', '.dmg'], [1, 'Windows', '.exe']]) {
    const [, href, label] = links[index];
    assert.equal(label, 'Download URLStrip for ' + platform);
    assert.ok(href.startsWith(folder + 'URLStrip-') && href.endsWith(extension), href);
    assert.ok(fs.statSync('public' + href).isFile());
  }
});
