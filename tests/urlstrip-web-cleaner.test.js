const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const URLStrip = require('../static/urlstrip/cleaner.js');

const root = path.resolve(__dirname, '..');
const clearRules = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/2026.10.29.1/data.min.json'), 'utf8'));
const supplementaryRules = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/2026.10.29.1/urlstrip-supplementary.json'), 'utf8'));
const betaClearRules = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/2026.10.29.1/data.min.json'), 'utf8'));
const betaSupplementaryRules = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/2026.10.29.1/urlstrip-supplementary.json'), 'utf8'));
const stableManifest = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/manifest.json'), 'utf8'));
const betaManifest = JSON.parse(fs.readFileSync(path.join(root, 'static/urlstrip/rules/beta/manifest.json'), 'utf8'));
const conformanceCorpus = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/cleaning-conformance-v1.json'), 'utf8'));
const engine = URLStrip.createEngine(clearRules, supplementaryRules);
const betaEngine = URLStrip.createEngine(betaClearRules, betaSupplementaryRules);

function clean(input) {
  return URLStrip.cleanUrl(engine, input);
}

function cleanBeta(input) {
  return URLStrip.cleanUrl(betaEngine, input);
}

function cleanWithPrivacyRewrites(input, settings) {
  return URLStrip.cleanUrl(engine, input, { privacyRedirectSettings: settings });
}

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

for (const channel of ['stable','beta']) test('Reddit offline handling: ' + channel, () => {
  const base = path.join(root, 'static/urlstrip/rules/v2', channel);
  const version = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'))).currentVersion;
  const project = file => ({providers:Object.fromEntries(
    JSON.parse(fs.readFileSync(path.join(base, version, file))).rules.map(r => [r.id, {...r.match,...r.action}])
  )});
  const engine = URLStrip.createEngine(project('data.min.json'), project('urlstrip-supplementary.json'));
  const run = url => URLStrip.cleanUrl(engine, url);
  const x = 'https://x.com/example/status/1234567890123456789';
  assert.equal(run(x + '?a=sample&lang=en').cleanedUrl, x + '?lang=en');
  for (const base of [x.replace('x.com', 'twitter.com'), x + '/photo/1']) {
    const input = base + '?a=sample&lang=en';
    assert.equal(run(input).cleanedUrl || run(input).originalUrl, input);
  }
  assert.equal(run('https://youtu.be/Example1234?si=sample&t=42').cleanedUrl, 'https://youtu.be/Example1234?t=42');
  const wrapper = 'https://linkedin.com/safety/go?url=';
  const target = encodeURIComponent('https://example.org/a?utm_source=news&page=2');
  for (const prefix of [wrapper, wrapper.replace('linkedin', 'www.linkedin')]) {
    assert.equal(run(prefix + target).originalUrl, prefix + target);
    assert.equal(run(prefix + target).directUrl, 'https://example.org/a?page=2');
  }
  for (const bad of [target + '&url=x', target + '&%75rl=x', 'javascript:alert(1)', 'https://user@example.org',
                     'https://example.org:443/', encodeURIComponent(wrapper + target), 'https://vm.tiktok.com/example', 'https://bit.ly/demo',
                     'https://example.org/?next=https%253A%252F%252Fevil.invalid']) assert.ok(!run(wrapper + bad).directUrl);
  for (const short of ['https://vm.tiktok.com/Synthetic/', 'https://vm.tiktok.com/Synthetic/?utm_source=news']) {
    assert.equal(run(short).status, 'unresolved');
    assert.equal(run(short).classification, 'tiktok_share');
  }
  assert.notEqual(run('https://vm.tiktok.com.invalid/test').status, 'unresolved');
  const state = 'context=3&sort=top&t=week&q=raw%2f+a&after=t3_A&before=t3_B&limit=5&correlator=keep#part%2f';
  const trackers = 'correlation_id=X&share_id=X&ref=X&ref_source=X&ref_campaign=X&rdt_cid=X&utm_source=X';
  for (const path of ['/r/Synthetic/comments/abc/title/', '/r/Synthetic/comments/abc/title/def/']) {
    const url = 'https://www.reddit.com' + path + '?';
    assert.equal(run(url + trackers + '&' + state).cleanedUrl, url + state);
    assert.equal(run(url + state).status, 'unchanged');
  }
  for (const url of ["https://reddit.com/s/Synthetic_1","HTTPS://WWW.REDDIT.COM/r/Example_1/s/Synthetic-2/"]) {
    assert.equal(run(url).status,'unresolved');
    const result = run(url + '?' + trackers + '&' + state);
    assert.equal(result.status,'unresolved');
    assert.equal(result.cleanedUrl,new URL(url).href + '?' + state);
    assert.match(result.message,/Unresolved Reddit/);
  }
  for (const url of [
  "https://reddit.com.evil.test/s/X",
  "https://user@reddit.com/s/X",
  "https://reddit.com:443/s/X",
  "https://old.reddit.com/s/X",
  "https://reddit.com/s/",
  "https://reddit.com/s/X/y",
  "https://reddit.com/r//s/X",
  "https://reddit.com/r/A%2Fb/s/X",
  "https://reddit.com/s/a%2fb",
  "http://reddit.com/s/X",
  "https://reddit.com/s/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "https://reddit.com/r/example/comments/abc/title/",
  "https://reddit.com/search?q=/s/X"
]) {
    assert.notEqual(run(url).status,'unresolved',url);
  }
});

// v2 Beta feed-only policy proof with the existing shipped cleaner implementation.
// Production now defaults to v2 Stable; Beta remains test-only.
for (const channel of ['stable','beta']) test(`v2 ${channel} global attribution IDs preserve functional state and raw query bytes`, () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, `static/urlstrip/rules/v2/${channel}/manifest.json`)));
  const dir = path.join(root, `static/urlstrip/rules/v2/${channel}`, manifest.currentVersion);
  const project = name => {
    const doc = JSON.parse(fs.readFileSync(path.join(dir, name)));
    return {providers:Object.fromEntries(doc.rules.map(rule => {
      assert.equal(rule.type, 'provider');
      assert.deepEqual(rule.requires, ['provider.regex.v1','query.raw.v1','authority.strict.v1']);
      assert.deepEqual(rule.dependsOn, []);
      return [rule.id, {...rule.match, ...rule.action}];
    }))};
  };
  const engine = URLStrip.createEngine(project('data.min.json'), project('urlstrip-supplementary.json'));
  for (const origin of ['https://shop.example','https://unrelated.example:8443','http://another.example']) {
    const preserved = 'filter.v.availability=1&keep=alpha%2fbeta&literal=a+b&bare&keep=%7e&campaign_ids=keep&my_ad_id=keep&ad_id_extra=keep';
    const input = origin + '/synthetic?ad_id=synthetic-first&' + preserved + '&campaign_id=synthetic-second&ad_id=synthetic-third&campaign_id=synthetic-fourth#section';
    const expected = origin + '/synthetic?' + preserved + '#section';
    const result = URLStrip.cleanUrl(engine,input);
    assert.equal(result.cleanedUrl,expected);
    assert.deepEqual(result.removedQueryParameters,['ad_id','campaign_id','ad_id','campaign_id']);
    assert.equal(URLStrip.cleanUrl(engine,expected).status,'unchanged');
  }
});

test('immutable v2 2026.12.04.1 retains original two-key attribution behavior', () => {
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'static/urlstrip/rules/v2/beta/2026.12.04.1/manifest.json')));
 assert.equal(manifest.currentVersion,'2026.12.04.1');
 const dir=path.join(root,'static/urlstrip/rules/v2/beta',manifest.currentVersion);
 const project=name=>({providers:Object.fromEntries(JSON.parse(fs.readFileSync(path.join(dir,name))).rules.map(r=>[r.id,{...r.match,...r.action}]))});
 const candidate=URLStrip.createEngine(project('data.min.json'),project('urlstrip-supplementary.json'));
 const keep='var=synthetic-variation&keep=alpha%2fbeta&literal=a+b&bare&keep=%7e&mkcids=keep&plmtId=synthetic&mesgId=synthetic&mkpid=synthetic&emsid=synthetic&ch=synthetic&euid&bu=synthetic&trkId=synthetic&cnvId=synthetic&cnvCtxId=synthetic&osub=synthetic&crd=synthetic&segname&recoId=synthetic&recoPos=synthetic';
 for(const host of ['ebay.com','www.ebay.com']) {
  const base='https://'+host+'/itm/123456789012',expected=base+'?'+keep+'#details';
  const result=URLStrip.cleanUrl(candidate,base+'?mkevt=1&'+keep+'&mkcid=8&mkevt=2#details');
  assert.equal(result.cleanedUrl,expected);assert.deepEqual(result.removedQueryParameters,['mkevt','mkcid','mkevt']);
  assert.equal(URLStrip.cleanUrl(candidate,expected).status,'unchanged');
  const query='mkevt=1&plmtId=synthetic&mesgId=synthetic&mkpid=synthetic&emsid=synthetic&mkcid=7&ch=synthetic&euid&bu=synthetic&trkId=synthetic&cnvId=synthetic&cnvCtxId=synthetic&osub=synthetic%7E1&crd=synthetic&segname&recoId=synthetic&recoPos=1';
  const shape=URLStrip.cleanUrl(candidate,base+'?'+query);
  assert.equal(shape.cleanedUrl,base+'?'+query.split('&').filter(t=>!['mkevt','mkcid'].includes(t.split('=')[0])).join('&'));
  assert.deepEqual(shape.removedQueryParameters,['mkevt','mkcid']);
 }
 for(const base of ['https://sub.ebay.com/itm/123456789012','https://ebay.com.example/itm/123456789012','https://ebay.com@evil.example/itm/123456789012','https://user@ebay.com/itm/123456789012','https://@ebay.com/itm/123456789012','https://ebay.com:443/itm/123456789012','https://ebay.com:8443/itm/123456789012','https://ebay.com/cart','https://ebay.com/itm/not-numeric','http://ebay.com/itm/123456789012']) {
  const input=base+'?mkevt=1&mkcid=8',result=URLStrip.cleanUrl(candidate,input);
  assert.equal(result.status,'unchanged');assert.equal(result.originalUrl,input);
 }
});

test('v2 Beta cross-site _kx cleanup preserves functional raw bytes', () => {
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'static/urlstrip/rules/v2/beta/manifest.json')));
 assert.equal(manifest.currentVersion,'2026.12.14.3');
 const dir=path.join(root,'static/urlstrip/rules/v2/beta',manifest.currentVersion);
 const project=name=>({providers:Object.fromEntries(JSON.parse(fs.readFileSync(path.join(dir,name))).rules.map(r=>[r.id,{...r.match,...r.action}]))});
 const candidate=URLStrip.createEngine(project('data.min.json'),project('urlstrip-supplementary.json'));
 const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/okayama-kx.json')));
 for(const c of fixture.positives){
  const result=URLStrip.cleanUrl(candidate,c.input);
  assert.equal(result.cleanedUrl,c.expected);assert.deepEqual(result.removedQueryParameters,c.removed);
  assert.equal(URLStrip.cleanUrl(candidate,c.expected).status,'unchanged');
 }
 for(const input of fixture.negatives){
  const result=URLStrip.cleanUrl(candidate,input);assert.equal(result.status,'unchanged',input);assert.equal(result.originalUrl,input);assert.equal(result.cleanedUrl,undefined);
 }
});
test('v2 Beta owner-reported eBay metadata policy preserves functional raw bytes', () => {
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'static/urlstrip/rules/v2/beta/manifest.json')));
 assert.equal(manifest.currentVersion,'2026.12.14.3');
 const dir=path.join(root,'static/urlstrip/rules/v2/beta',manifest.currentVersion);
 const project=name=>({providers:Object.fromEntries(JSON.parse(fs.readFileSync(path.join(dir,name))).rules.map(r=>[r.id,{...r.match,...r.action}]))});
 const candidate=URLStrip.createEngine(project('data.min.json'),project('urlstrip-supplementary.json'));
 const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/ebay-item-reported-metadata.json')));
 for(const c of fixture.positives){
  const result=URLStrip.cleanUrl(candidate,c.input);
  assert.equal(result.cleanedUrl,c.expected);assert.deepEqual(result.removedQueryParameters,c.removed);
  assert.equal(URLStrip.cleanUrl(candidate,c.expected).status,'unchanged');
 }
 for(const input of fixture.negatives){
  const result=URLStrip.cleanUrl(candidate,input);assert.equal(result.status,'unchanged');assert.equal(result.originalUrl,input);assert.equal(result.cleanedUrl,undefined);
 }
});

console.log(`compiled providers: ${engine.providers.length}; skipped: ${engine.skippedProviders.length}`);
assert.ok(engine.providers.length > 200, 'should compile the bundled provider set');

test('Stable and Beta optional X status a is scoped and preserves raw state', () => {
  const input = "https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&a=synthetic-one&literal=a+b&bare&a=synthetic-two&keep=1&keep=2&last=%7e#post";
  const expected = "https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&literal=a+b&bare&keep=1&keep=2&last=%7e#post";
  const result = cleanBeta(input);
  assert.equal(result.cleanedUrl, expected);
  assert.deepEqual(result.removedQueryParameters, ['a', 'a']);
  assert.equal(cleanBeta(expected).status, 'unchanged');
  assert.deepEqual(clean(input), result, 'Stable must match the exact phone-tested Beta package');
  const adjacent = cleanBeta('https://x.com/synthetic/status/1234567890123456789?s=synthetic&a=synthetic&keep=1');
  assert.equal(adjacent.cleanedUrl, 'https://x.com/synthetic/status/1234567890123456789?keep=1');
  assert.deepEqual(adjacent.removedQueryParameters, ['s', 'a']);
  for (const input of [
  "https://www.x.com/synthetic/status/1234567890123456789?a=keep",
  "https://mobile.x.com/synthetic/status/1234567890123456789?a=keep",
  "https://twitter.com/synthetic/status/1234567890123456789?a=keep",
  "https://twitterviewer.net/synthetic/status/1234567890123456789?a=keep",
  "https://x.com.example/synthetic/status/1234567890123456789?a=keep",
  "https://x.com@evil.example/synthetic/status/1234567890123456789?a=keep",
  "http://x.com/synthetic/status/1234567890123456789?a=keep",
  "https://x.com:8443/synthetic/status/1234567890123456789?a=keep",
  "https://x.com/synthetic?a=keep",
  "https://x.com/i/status/1234567890123456789?a=keep",
  "https://x.com/synthetic/status/not-a-number?a=keep",
  "https://x.com/synthetic/status/1234567890123456789/video/1?a=keep",
  "https://x.com/synthetic/status/1234567890123456789/analytics?a=keep",
  "https://x.com/synthetic/status/1234567890123456789?aa=keep&ab=keep",
  "https://x.com/synthetic/status/123456789012345678901?a=keep",
  "https://x.com/synthetic/status/1234567890123456789/?a=keep"
]) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
    assert.equal(clean(input).status, 'unchanged', input);
  }
});

test('public rule manifests remain compatible with released iOS builds', () => {
  const supportedFileKinds = new Set(['clearurls', 'urlstrip-supplementary']);
  for (const [channel, manifest] of [['stable', stableManifest], ['beta', betaManifest]]) {
    assert.deepEqual(
      manifest.files.map(file => file.kind),
      ['clearurls', 'urlstrip-supplementary'],
      `${channel} must not publish file kinds the released iOS decoder cannot read`
    );
    assert.ok(
      manifest.files.every(file => supportedFileKinds.has(file.kind)),
      `${channel} contains an unsupported public rule file kind`
    );
  }
});

test('Stable promotes the exact tested Beta and preserves the status-share baseline', () => {
  assert.deepEqual(stableManifest, betaManifest);
  assert.equal(stableManifest.currentVersion, '2026.10.29.1');
  assert.equal(betaManifest.currentVersion, '2026.10.29.1');

  const xStatusShare = cleanBeta(
    'https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&s=synthetic-share&literal=a+b&bare&last=%7e#post'
  );
  assert.equal(xStatusShare.status, 'cleaned');
  assert.equal(
    xStatusShare.cleanedUrl,
    'https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&literal=a+b&bare&last=%7e#post'
  );
  assert.deepEqual(xStatusShare.removedQueryParameters, ['s']);
  assert.equal(cleanBeta(xStatusShare.cleanedUrl).status, 'unchanged');

  const stableXStatusShare = clean(
    'https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&s=synthetic-share&literal=a+b&bare&last=%7e#post'
  );
  assert.equal(stableXStatusShare.status, 'cleaned');
  assert.equal(
    stableXStatusShare.cleanedUrl,
    'https://x.com/Synthetic_User/status/1234567890123456789?first=alpha%2fbeta&literal=a+b&bare&last=%7e#post'
  );
  assert.deepEqual(stableXStatusShare.removedQueryParameters, ['s']);

  const xVideoShare = cleanBeta(
    'https://x.com/Synthetic_User/status/1234567890123456789/video/1?first=alpha%2fbeta&s=synthetic-share&literal=a+b&bare&last=%7e#clip'
  );
  assert.equal(xVideoShare.status, 'cleaned');
  assert.equal(
    xVideoShare.cleanedUrl,
    'https://x.com/Synthetic_User/status/1234567890123456789/video/1?first=alpha%2fbeta&literal=a+b&bare&last=%7e#clip'
  );
  assert.deepEqual(xVideoShare.removedQueryParameters, ['s']);
  assert.equal(cleanBeta(xVideoShare.cleanedUrl).status, 'unchanged');

  const duplicateXShare = cleanBeta(
    'https://x.com/synthetic/status/987654321098765432/video/1?s=first&keep=1&s=second#watch'
  );
  assert.equal(
    duplicateXShare.cleanedUrl,
    'https://x.com/synthetic/status/987654321098765432/video/1?keep=1#watch'
  );
  assert.deepEqual(duplicateXShare.removedQueryParameters, ['s', 's']);

  for (const input of [
    'https://www.x.com/synthetic/status/1234567890123456789?s=keep',
    'https://mobile.x.com/synthetic/status/1234567890123456789?s=keep',
    'https://www.x.com/synthetic/status/1234567890123456789/video/1?s=keep',
    'https://mobile.x.com/synthetic/status/1234567890123456789/video/1?s=keep',
    'https://x.com.example/synthetic/status/1234567890123456789/video/1?s=keep',
    'https://x.com@evil.example/synthetic/status/1234567890123456789/video/1?s=keep',
    'http://x.com/synthetic/status/1234567890123456789/video/1?s=keep',
    'https://x.com/synthetic/status/1234567890123456789/photo/1?s=keep',
    'https://x.com/synthetic/status/1234567890123456789/video/2?s=keep',
    'https://x.com/synthetic/status/1234567890123456789/analytics?s=keep',
    'https://x.com/synthetic/status/1234567890123456789/?s=keep',
    'https://x.com/synthetic/status/1234567890123456789s?s=keep',
    'https://x.com/synthetic/status/123456789012345678901?s=keep',
    'https://x.com/synthetic/status/not-a-number/video/1?s=keep',
    'https://example.com/synthetic/status/1234567890123456789/video/1?s=keep',
    'https://x.com/synthetic/status/1234567890123456789/video/1?ss=keep',
  ]) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
  }

  const youtubeShare = cleanBeta('https://youtu.be/u8iqKpVSRJg?is=xB5pJwZ-hshpOXJw');
  assert.equal(youtubeShare.status, 'cleaned');
  assert.equal(youtubeShare.cleanedUrl, 'https://youtu.be/u8iqKpVSRJg');
  assert.deepEqual(youtubeShare.removedQueryParameters, ['is']);

  const result = cleanBeta('https://example.com/deal?at_recipient_id=5336&adjust_campaign=summer&mt_campaign=launch&ranMID=13275&sfmc_id=subscriber&tgclid=click&keep=1');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://example.com/deal?keep=1');
  assert.deepEqual(result.removedQueryParameters, [
    'at_recipient_id',
    'adjust_campaign',
    'mt_campaign',
    'ranMID',
    'sfmc_id',
    'tgclid',
  ]);

  const scoped = cleanBeta('https://dailyshincho.jp/article?ui_campaign=c&ui_medium=m&ui_source=s&keep=1');
  assert.equal(scoped.status, 'cleaned');
  assert.equal(scoped.cleanedUrl, 'https://dailyshincho.jp/article?keep=1');

  const unrelatedScopedNames = cleanBeta('https://example.com/?in=keep&input=keep&media=keep&fr=keep&anc=keep&ui_source=keep');
  assert.equal(unrelatedScopedNames.status, 'unchanged');

  const instagramShare = cleanBeta('https://www.instagram.com/reel/example/?stkn=synthetic-share-token');
  assert.equal(instagramShare.status, 'cleaned');
  assert.equal(instagramShare.cleanedUrl, 'https://www.instagram.com/reel/example/');
  assert.deepEqual(instagramShare.removedQueryParameters, ['stkn']);

  const instagramXtok = cleanBeta('https://www.instagram.com/reel/SyNtHeTiC01/?xtok=synthetic-xtok');
  assert.equal(instagramXtok.status, 'cleaned');
  assert.equal(instagramXtok.cleanedUrl, 'https://www.instagram.com/reel/SyNtHeTiC01/');
  assert.deepEqual(instagramXtok.removedQueryParameters, ['xtok']);

  const instagramXtokPreservesState = cleanBeta(
    'https://www.instagram.com/p/example/?img_index=2&xtok=first&hl=en&xtok=second#media'
  );
  assert.equal(
    instagramXtokPreservesState.cleanedUrl,
    'https://www.instagram.com/p/example/?img_index=2&hl=en#media'
  );
  assert.deepEqual(instagramXtokPreservesState.removedQueryParameters, ['xtok', 'xtok']);

  const instagramExln = cleanBeta('https://www.instagram.com/p/SyNtHeTiC02/?exln=synthetic-exln');
  assert.equal(instagramExln.status, 'cleaned');
  assert.equal(instagramExln.cleanedUrl, 'https://www.instagram.com/p/SyNtHeTiC02/');
  assert.deepEqual(instagramExln.removedQueryParameters, ['exln']);

  const instagramExlnPreservesState = cleanBeta(
    'https://www.instagram.com/p/example/?img_index=2&exln=share&hl=en#media'
  );
  assert.equal(
    instagramExlnPreservesState.cleanedUrl,
    'https://www.instagram.com/p/example/?img_index=2&hl=en#media'
  );
  assert.deepEqual(instagramExlnPreservesState.removedQueryParameters, ['exln']);

  const instagramPsln = cleanBeta('https://www.instagram.com/reel/SyNtHeTiC03/?psln=synthetic-psln');
  assert.equal(instagramPsln.status, 'cleaned');
  assert.equal(instagramPsln.cleanedUrl, 'https://www.instagram.com/reel/SyNtHeTiC03/');
  assert.deepEqual(instagramPsln.removedQueryParameters, ['psln']);

  const instagramPslnPreservesState = cleanBeta(
    'https://www.instagram.com/reel/example/?img_index=2&psln=first&hl=en&psln=second#media'
  );
  assert.equal(
    instagramPslnPreservesState.cleanedUrl,
    'https://www.instagram.com/reel/example/?img_index=2&hl=en#media'
  );
  assert.deepEqual(instagramPslnPreservesState.removedQueryParameters, ['psln', 'psln']);

  const reportedVrfl = cleanBeta(
    'https://www.instagram.com/reel/SyNtHeTiC04/?vrfl=synthetic-vrfl'
  );
  assert.equal(reportedVrfl.cleanedUrl, 'https://www.instagram.com/reel/SyNtHeTiC04/');
  assert.deepEqual(reportedVrfl.removedQueryParameters, ['vrfl']);

  const mixedVrfl = cleanBeta(
    'https://www.instagram.com/reel/SyNtHeTiC04/?img_index=2&vrfl=synthetic-vrfl&hl=en'
  );
  assert.equal(mixedVrfl.cleanedUrl, 'https://www.instagram.com/reel/SyNtHeTiC04/?img_index=2&hl=en');
  assert.deepEqual(mixedVrfl.removedQueryParameters, ['vrfl']);

  const instagramHybrid = cleanBeta(
    'https://www.instagram.com/p/example/?xtok=x&img_index=2&rotate_20261008=unseen&hl=en&exln=e&psln=p#media'
  );
  assert.equal(instagramHybrid.cleanedUrl, 'https://www.instagram.com/p/example/?img_index=2&hl=en#media');
  assert.deepEqual(instagramHybrid.removedQueryParameters, ['xtok', 'rotate_20261008', 'exln', 'psln']);
  assert.equal(cleanBeta(instagramHybrid.cleanedUrl).status, 'unchanged');

  for (const [input, expected] of [
    ['https://www.instagram.com/reel/example/?future_rotator=one&hl=fr', 'https://www.instagram.com/reel/example/?hl=fr'],
    ['https://instagram.com/example.profile/?future_rotator=two&img_index=4', 'https://instagram.com/example.profile/?img_index=4'],
  ]) {
    assert.equal(cleanBeta(input).cleanedUrl, expected, input);
  }

  for (const input of [
    'https://www.instagram.com/explore/?future_rotator=keep',
    'https://www.instagram.com/accounts/edit/?future_rotator=keep',
    'https://www.instagram.com/stories/example/?future_rotator=keep',
    'https://www.instagram.com/p/?future_rotator=keep',
    'https://www.instagram.com/p/example/comments/?future_rotator=keep',
    'https://m.instagram.com/p/example/?future_rotator=keep',
    'https://instagram.com.example.com/p/example/?future_rotator=keep',
    'https://instagram.com@example.com/p/example/?future_rotator=keep',
  ]) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
  }

  const unrelatedInstagramName = cleanBeta('https://example.com/article?stkn=keep');
  assert.equal(unrelatedInstagramName.status, 'unchanged');
  assert.equal(cleanBeta('https://instagram.com.example.com/reel/example/?xtok=keep').status, 'unchanged');
  assert.equal(cleanBeta('https://instagram.com.example.com/p/example/?exln=keep').status, 'unchanged');
  assert.equal(cleanBeta('https://instagram.com@example.com/p/example/?exln=keep').status, 'unchanged');
  assert.equal(cleanBeta('https://instagram.com.example.com/reel/example/?psln=keep').status, 'unchanged');
  assert.equal(cleanBeta('https://instagram.com@example.com/reel/example/?psln=keep').status, 'unchanged');

  const septemberScopedCases = [
    ['https://medal.tv/clips/example?invite=tracking&keep=1', 'https://medal.tv/clips/example?keep=1'],
    ['https://rumble.com/video?e9s=tracking&sci=tracking&keep=1', 'https://rumble.com/video?keep=1'],
    ['https://bookbang.jp/article?ui_campaign=c&ui_medium=m&ui_source=s&keep=1', 'https://bookbang.jp/article?keep=1'],
    ['https://www.vivareal.com.br/imovel?source=tracking&keep=1', 'https://www.vivareal.com.br/imovel?keep=1'],
    ['https://video.unext.jp/title?abm=a&adid=b&cid=c&keep=1', 'https://video.unext.jp/title?keep=1'],
    ['https://www.smartnews.com/article?placement=feed&share_id=share&keep=1', 'https://www.smartnews.com/article?keep=1'],
    ['https://news.golfdigest.co.jp/news?ctid=tracking&keep=1', 'https://news.golfdigest.co.jp/news?keep=1'],
    ['https://www.gog.com/game/example?smclient=tracking&keep=1', 'https://www.gog.com/game/example?keep=1'],
    ['https://www.nikkei.com/article/example?extpf=tracking&keep=1', 'https://www.nikkei.com/article/example?keep=1'],
  ];
  for (const [input, expected] of septemberScopedCases) {
    const result = cleanBeta(input);
    assert.equal(result.status, 'cleaned', input);
    assert.equal(result.cleanedUrl, expected, input);

    const stableResult = clean(input);
    assert.equal(stableResult.status, 'cleaned', `stable: ${input}`);
    assert.equal(stableResult.cleanedUrl, expected, `stable: ${input}`);
  }

  const septemberGenericNames = cleanBeta('https://example.com/?invite=keep&e9s=keep&sci=keep&ui_campaign=keep&ui_medium=keep&ui_source=keep&source=keep&abm=keep&adid=keep&cid=keep&placement=keep&share_id=keep&ctid=keep&smclient=keep&extpf=keep');
  assert.equal(septemberGenericNames.status, 'unchanged');

  const septemberLookalikes = [
    'https://medal.tv.example.com/?invite=keep',
    'https://unext.jp/?abm=keep&adid=keep&cid=keep',
    'https://golfdigest.co.jp/?ctid=keep',
  ];
  for (const input of septemberLookalikes) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
    assert.equal(clean(input).status, 'unchanged', `stable: ${input}`);
  }

  const september14ScopedCases = [
    ['https://jisin.jp/article?rf=tracking&keep=1', 'https://jisin.jp/article?keep=1'],
    ['https://newsdig.tbs.co.jp/article?ex_position=top&ex_id=id&keep=1', 'https://newsdig.tbs.co.jp/article?keep=1'],
    ['https://jprime.jp/article?display=feed&from=share&keep=1', 'https://jprime.jp/article?keep=1'],
    ['https://ck12.org/lesson?_eid=email&_mid=message&keep=1', 'https://ck12.org/lesson?keep=1'],
    ['https://newspicks.com/news?invoker=share&keep=1', 'https://newspicks.com/news?keep=1'],
    ['https://spotfund.com/story?source=share&share_location=button&SFID=id&keep=1', 'https://spotfund.com/story?keep=1'],
    ['https://canadapost-postescanada.ca/track?abid=a&bid=b&rid=r&keep=1', 'https://canadapost-postescanada.ca/track?keep=1'],
    ['https://minkara.carview.co.jp/article?cid=campaign&keep=1', 'https://minkara.carview.co.jp/article?keep=1'],
    ['https://note.com/article?external_type=share&external_position=footer&rt=ref&keep=1', 'https://note.com/article?keep=1'],
    ['https://myfans.jp/post?aff=partner&keep=1', 'https://myfans.jp/post?keep=1'],
    ['https://asahi.com/article?oai=tracking&keep=1', 'https://asahi.com/article?keep=1'],
    ['https://yomiuri.co.jp/article?from=share&keep=1', 'https://yomiuri.co.jp/article?keep=1'],
    ['https://sponichi.co.jp/article?nid=tracking&keep=1', 'https://sponichi.co.jp/article?keep=1'],
    ['https://allabout.co.jp/article?af_type=share&af_id=id&keep=1', 'https://allabout.co.jp/article?keep=1'],
    ['https://yahoo.co.jp/article?cpt_n=n&cpt_s=s&cpt_m=m&cpt_c=c&fr=ref&keep=1', 'https://yahoo.co.jp/article?keep=1'],
  ];
  for (const [input, expected] of september14ScopedCases) {
    assert.equal(cleanBeta(input).cleanedUrl, expected, input);
  }
  for (const host of ['khb-tv.co.jp', 'kab.co.jp', 'kfb.co.jp', 'maidonanews.jp', 'ncctv.co.jp', 'yorozoonews.jp', 'news.ksb.co.jp']) {
    assert.equal(cleanBeta(`https://${host}/news?ro=referrer&ri=id&keep=1`).cleanedUrl, `https://${host}/news?keep=1`, host);
  }

  const september14HostileCases = [
    'https://example.com/?from=keep&source=keep&cid=keep&display=keep&fr=keep&rt=keep&rid=keep&bid=keep&ro=keep&ri=keep',
    'https://news.ksb.co.jp.example.com/?ro=keep&ri=keep',
    'https://tbs.co.jp/?ex_position=keep&ex_id=keep',
    'https://ksb.co.jp/?ro=keep&ri=keep',
    'https://carview.co.jp/?cid=keep',
  ];
  for (const input of september14HostileCases) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
  }

  const deferred = cleanBeta('https://example.com/article?_bhlid=keep&sms_click=keep&oft_id=keep&sc_uid=keep&external_click_id=keep');
  assert.equal(deferred.status, 'unchanged');

  const temu = cleanBeta('https://www.temu.com/item.html?_x_ads_account=acct&_x_ads_id=ad&_x_ns_source=g&_x_campaign=sale&goods_id=123&sku_id=keep&g_region=US');
  assert.equal(temu.status, 'cleaned');
  assert.equal(temu.cleanedUrl, 'https://www.temu.com/item.html?goods_id=123&sku_id=keep&g_region=US');
  assert.deepEqual(temu.removedQueryParameters, ['_x_ads_account', '_x_ads_id', '_x_ns_source', '_x_campaign']);

  const aws = cleanBeta('https://pages.awscloud.com/event?trk=campaign&keep=1');
  assert.equal(aws.cleanedUrl, 'https://pages.awscloud.com/event?keep=1');

  const wikipedia = cleanBeta('https://en.wikipedia.org/wiki/Privacy?wprov=sfti1&oldid=123');
  assert.equal(wikipedia.cleanedUrl, 'https://en.wikipedia.org/wiki/Privacy?oldid=123');

  const unrelated = cleanBeta('https://example.com/?_x_ads_account=keep&trk=keep&wprov=keep');
  assert.equal(unrelated.status, 'unchanged');

  const vendorIdentifiers = cleanBeta('https://example.com/article?adobe_mc_ref=referrer&adobe_mc_sdid=session&admitad_uid=user&vgo_ee=encrypted_contact&keep=1');
  assert.equal(vendorIdentifiers.status, 'cleaned');
  assert.equal(vendorIdentifiers.cleanedUrl, 'https://example.com/article?keep=1');
  assert.deepEqual(vendorIdentifiers.removedQueryParameters, ['adobe_mc_ref', 'adobe_mc_sdid', 'admitad_uid', 'vgo_ee']);

  const stableVendorIdentifiers = clean('https://example.com/article?adobe_mc_ref=referrer&adobe_mc_sdid=session&admitad_uid=user&vgo_ee=encrypted_contact&keep=1');
  assert.equal(stableVendorIdentifiers.status, 'cleaned');
  assert.equal(stableVendorIdentifiers.cleanedUrl, 'https://example.com/article?keep=1');

  const stableScoped = clean('https://dailyshincho.jp/article?ui_campaign=c&ui_medium=m&ui_source=s&keep=1');
  assert.equal(stableScoped.status, 'cleaned');
  assert.equal(stableScoped.cleanedUrl, 'https://dailyshincho.jp/article?keep=1');

  const stableAppliesInstagramStkn = clean('https://www.instagram.com/reel/example/?stkn=synthetic');
  assert.equal(stableAppliesInstagramStkn.status, 'cleaned');
  assert.equal(stableAppliesInstagramStkn.cleanedUrl, 'https://www.instagram.com/reel/example/');

  const stableAppliesSeptember14Rule = clean('https://jisin.jp/article?rf=synthetic');
  assert.equal(stableAppliesSeptember14Rule.status, 'cleaned');
  assert.equal(stableAppliesSeptember14Rule.cleanedUrl, 'https://jisin.jp/article');
});

test('beta applies Guardian and NYT exact-host rules without rewriting preserved bytes', () => {
  const guardian = cleanBeta('https://www.theguardian.com/world/article?CMP=share_btn_url&keep=%2f%41%20%2b&dup=one&dup=two+words#section%2fraw');
  assert.equal(guardian.status, 'cleaned');
  assert.equal(
    guardian.cleanedUrl,
    'https://www.theguardian.com/world/article?keep=%2f%41%20%2b&dup=one&dup=two+words#section%2fraw'
  );
  assert.deepEqual(guardian.removedQueryParameters, ['CMP']);

  const nyt = cleanBeta('https://www.nytimes.com/article?SMID=url-share&unlocked_article_code=gift%2Bcode&gift=keep+this&unknown=%2fraw#comments%2fraw');
  assert.equal(nyt.status, 'cleaned');
  assert.equal(
    nyt.cleanedUrl,
    'https://www.nytimes.com/article?unlocked_article_code=gift%2Bcode&gift=keep+this&unknown=%2fraw#comments%2fraw'
  );
  assert.deepEqual(nyt.removedQueryParameters, ['SMID']);

  for (const input of [
    'https://news.theguardian.com/article?CMP=keep',
    'https://theguardian.com.example.com/article?CMP=keep',
    'https://www.nytimes.com.example.com/article?smid=keep',
    'https://example.com/article?smid=keep&cmp=keep',
  ]) {
    assert.equal(cleanBeta(input).status, 'unchanged', input);
  }
});

test('generic UTM and fbclid cleanup', () => {
  const result = clean('https://example.com/article?page=1&utm_source=twitter&utm_medium=social&utm_campaign=spring&fbclid=abc123');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://example.com/article?page=1');
  assert.deepEqual(result.removedQueryParameters, ['utm_source', 'utm_medium', 'utm_campaign', 'fbclid']);
});

test('cleaning preserves untouched query bytes, duplicates, plus characters, and fragments', () => {
  const input = 'https://example.com/article?utm_source=tracking&keep=%2f%41%20%2b&dup=one&dup=two+words&unknown=a%2Bb#section%2fraw';
  const result = clean(input);
  assert.equal(result.status, 'cleaned');
  assert.equal(
    result.cleanedUrl,
    'https://example.com/article?keep=%2f%41%20%2b&dup=one&dup=two+words&unknown=a%2Bb#section%2fraw'
  );
  assert.deepEqual(result.removedQueryParameters, ['utm_source']);
});

test('cross-engine conformance corpus matches browser JavaScript', () => {
  assert.equal(conformanceCorpus.schemaVersion, 1);
  for (const fixture of conformanceCorpus.cases) {
    const result = clean(fixture.input);
    assert.equal(result.cleanedUrl || result.originalUrl, fixture.expected, `${fixture.name}: output mismatch`);
    assert.deepEqual(result.removedQueryParameters || [], fixture.removed, `${fixture.name}: removed mismatch`);
  }
});

test('unchanged clean URL', () => {
  const result = clean('https://example.com/page?id=42&lang=en');
  assert.equal(result.status, 'unchanged');
});

test('invalid and unsupported URL inputs', () => {
  assert.equal(clean('not a url').status, 'invalid');
  assert.equal(clean('ftp://example.com/file').status, 'invalid');
});

test('Amazon query and raw path cleanup', () => {
  const result = clean('https://www.amazon.com/dp/B08N5WRWNW/ref=sr_1_1?qid=123&tag=affiliate-20&keep=1');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://www.amazon.com/dp/B08N5WRWNW?keep=1');
  assert.ok(result.removedQueryParameters.includes('qid'));
  assert.ok(result.removedQueryParameters.includes('tag'));
});

test('Google redirect unwrapping and inner cleanup', () => {
  const result = clean('https://www.google.com/url?q=https%3A%2F%2Fexample.com%2Fpage%3Futm_source%3Dnews%26id%3D7&sa=D&source=web');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://example.com/page?id=7');
  assert.equal(result.redirectUnwrapped, true);
});

test('Google search client and local-result fragment cleanup', () => {
  const result = clean('https://www.google.com/search?q=mk+trucking+reviews&client=ms-android-cricket-us-rvc3#lkt=LocalPoiPhotos&lpg=cid:CgIgAQ%3D%3D,ik:CAoSHENJQUJJaEJKZXFCemdDQmRVWEh3ZUVYZ2E5TDg%3D&trex=m_t:lcl_akp,rc_f:nav,rc_ludocids:12964900451710185810,rc_q:MK%2520Trucking,ru_q:MK%2520Trucking,trex_id:LpesYc');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://www.google.com/search?q=mk+trucking+reviews');
  assert.deepEqual(result.removedQueryParameters, ['client']);
  assert.ok(result.matchedRuleIds.includes('Analytics:google_search:local_fragment'));

  const preserved = clean('https://www.google.com/search?q=swift#section');
  assert.equal(preserved.status, 'unchanged');
});

test('Facebook redirect unwrapping', () => {
  const result = clean('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Farticle&h=abc123');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://example.com/article');
});

test('YouTube shared link cleanup', () => {
  const result = clean('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123tracking&feature=shared');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('Instagram shareable-route cleanup stays scoped to Instagram', () => {
  const result = clean('https://www.instagram.com/p/example/?igsi=synthetic&unknown=synthetic');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://www.instagram.com/p/example/');
  assert.deepEqual(result.removedQueryParameters, ['igsi', 'unknown']);

  const unrelated = clean('https://example.com/article?igsi=keep');
  assert.equal(unrelated.status, 'unchanged');
});

test('Substack r is stripped while post_id is kept', () => {
  const result = clean('https://heathercoxrichardson.substack.com/p/april-5-2026?post_id=193322318&r=6q25e');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://heathercoxrichardson.substack.com/p/april-5-2026?post_id=193322318');
  assert.deepEqual(result.removedQueryParameters, ['r']);
});

test('Reddit JS challenge artifacts strip only in challenge context', () => {
  const result = clean('https://www.reddit.com/r/AskReddit/comments/1t2by9k/title/?solution=a2297558c581a9de&js_challenge=1&token=bbbe4bf1&jsc_orig_r=&context=keep');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://www.reddit.com/r/AskReddit/comments/1t2by9k/title/?context=keep');
  assert.deepEqual(result.removedQueryParameters, ['solution', 'js_challenge', 'token', 'jsc_orig_r']);

  const unchanged = clean('https://www.reddit.com/settings/privacy?token=keepme&context=keep');
  assert.equal(unchanged.status, 'unchanged');
});

test('diagnostic hosted rules update parameter is loaded', () => {
  const result = clean('https://example.com/?urlstrip_update_test=1&keep=1');
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://example.com/?keep=1');
});

test('privacy rewrites are disabled by default', () => {
  const result = clean('https://x.com/tacitalabs/status/123');
  assert.equal(result.status, 'unchanged');
});

test('retired X/Twitter privacy settings are ignored while tracker stripping remains active', () => {
  const result = cleanWithPrivacyRewrites('https://twitter.com/tacitalabs/status/123?utm_source=news', {
    xRedirectEnabled: true,
    xFrontendBaseURL: 'https://retired.invalid',
  });
  assert.equal(result.status, 'cleaned');
  assert.equal(result.cleanedUrl, 'https://twitter.com/tacitalabs/status/123');
  assert.deepEqual(result.removedQueryParameters, ['utm_source']);
  assert.equal(result.privacyRedirect, null);
});

test('retired Reddit settings preserve canonical hosts and shortlinks', () => {
  const result = cleanWithPrivacyRewrites('https://old.reddit.com/r/privacy/comments/abc/example/?context=3', {
    redditRedirectEnabled: true,
  });
  assert.equal(result.status, 'unchanged');
  assert.equal(result.originalUrl, 'https://old.reddit.com/r/privacy/comments/abc/example/?context=3');

  const shortlink = cleanWithPrivacyRewrites('https://redd.it/abc123', {
    redditRedirectEnabled: true,
  });
  assert.equal(shortlink.status, 'unchanged');
});

for (const channel of ["stable","beta"]) test(`v2 ${channel} Stories hvrq exact scope and preserved bytes`, () => {
 const manifest=JSON.parse(fs.readFileSync(path.join(root,`static/urlstrip/rules/v2/${channel}/manifest.json`)));
 assert.equal(manifest.currentVersion,channel === "beta" ? "2026.12.14.3" : "2026.11.18.2");
 const dir=path.join(root,`static/urlstrip/rules/v2/${channel}`,manifest.currentVersion);
 const project=name=>({providers:Object.fromEntries(JSON.parse(fs.readFileSync(path.join(dir,name))).rules.map(r=>[r.id,{...r.match,...r.action}]))});
 const e=URLStrip.createEngine(project("data.min.json"),project("urlstrip-supplementary.json"));
 const cases=JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures/instagram-stories-metadata.json")));
 for(const c of cases.positives) {
  const result=URLStrip.cleanUrl(e,c.input);
  assert.equal(result.cleanedUrl,c.expected);
  assert.deepEqual(result.removedQueryParameters,c.removed);
  assert.equal(URLStrip.cleanUrl(e,c.expected).status,"unchanged");
 }
 for(const input of cases.negatives) {
  const result=URLStrip.cleanUrl(e,input);
  assert.equal(result.status,"unchanged",input);
  assert.equal(result.originalUrl,input);
  assert.equal(result.cleanedUrl,undefined);
  assert.deepEqual(result.removedQueryParameters || [],[]);
 }
});

test("Parsing alone preserves complete URL spelling and no-op status", () => {
 for(const input of [
  "https://@example.com/path?keep=a%2fb+z&bare#part",
  "https://EXAMPLE.com:443/path?keep=%7e",
  "http://example.com:80/path?keep=one&keep=two",
  "https://example.com",
  "https://example.com/%7eSynthetic?hl=en",
 ]) {
  const result=clean(input);
  assert.equal(result.status,"unchanged",input);
  assert.equal(result.originalUrl,input);
  assert.equal(result.cleanedUrl,undefined);
 }
});
