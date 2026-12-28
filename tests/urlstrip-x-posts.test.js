const assert = require('node:assert/strict');
const cleaner = require('../static/urlstrip/cleaner.js');

for (const channel of ['stable', 'beta']) {
  const dir = '../static/urlstrip/rules/v2/' + channel + '/';
  const manifest = require(dir + 'manifest.json');
  const engine = cleaner.createEngine(...manifest.files.map(f => {
    const doc = require(dir + manifest.currentVersion + '/' + f.path);
    return { providers: Object.fromEntries(doc.rules.map(r => [r.id, { ...r.match, ...r.action }])) };
  }));
  assert.ok(engine.providers.length > 200);
  const result = (input, aggressiveXPosts = false) => cleaner.cleanUrl(engine, input, { aggressiveXPosts });
  const out = (input, aggressive) => result(input, aggressive).cleanedUrl || input;
  const base = 'https://x.com/example/status/123';
  const code = 'abcdefghijklmnopqrs';
  const share = 'EC=' + code;
  for (const key of '2A 2N 5F 9W AN Dk EC I9 Ki LW M5 Ob Ow P7 R5 RO SJ WB wN Yg'.split(' ')) {
    assert.equal(out(base + '?' + key + '=' + code + '&s=20'), base, key);
  }
  const keep = "t=42&lang=en&cc=1&x1=%2f+a&&bare&x1=2#frag";
  for (const path of ['', '/photo/1', '/video/1']) {
    const url = base + path + '?';
    assert.equal(out(url + share + '&' + share + '&' + keep), url + keep);
    assert.equal(out(url + keep), url + keep);
    assert.equal(out(url + 'foo=1&lang=en&t=42&cc=1#f', true), url + 'lang=en&t=42&cc=1#f');
  }
  const policy = result(base + '?foo=1', true);
  assert.equal(policy.policyRemoved, 1);
  assert.deepEqual(policy.matchedRuleIds, []);
  assert.deepEqual(policy.matchedCategories, []);
  for (const key of ['ec=' + code, 'ZZ=' + code, 'EC=short', share + 'x', 'EC=abcdefghijklmnopqr!', '%45C=' + code]) {
    assert.equal(out(base + '?' + key), base + '?' + key);
  }
  for (const prefix of ['https://u@x.com', 'https://x.com.evil.test', 'https://twitter.com', 'http://x.com',
    'https://x.com:443', 'https://proxy.test', 'https://x.com/../x', 'https://www.x.com']) {
    const url = prefix + '/example/status/123?' + share + '&new=1';
    assert.equal(out(url, true), url);
  }
  for (const path of ['i/status/123', 'home/status/123', 'example/status/abc', 'example/status/123/edit',
    'example/status/123/photo/0', 'example/status/123/video/5', 'example/status/123456789012345678901']) {
    const url = 'https://x.com/' + path + '?' + share + '&new=1';
    assert.equal(out(url, true), url);
  }
  for (const key of ['sig', 'access_token', '%73ignature', 'oauth_token']) {
    const url = base + '?' + share + '&' + key + '=x&utm_source=y';
    assert.equal(out(url, true), url);
  }
  for (const key of ['utm\\_source', 'utm%5C_source', 'UTM%5c_MEDIUM']) {
    assert.equal(out('https://example.org/?' + key + '=x&k=a+b'), 'https://example.org/?k=a+b');
  }
  const negative = 'https://example.org/utm%5C_source?utm%255C_source=x&v=utm%5C_source&new=1&utm%5C_custom=y';
  assert.equal(out(negative, true), negative);
  console.log(channel, manifest.currentVersion, 'passed');
}
