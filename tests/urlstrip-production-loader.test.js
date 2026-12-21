const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const cleaner = require('../static/urlstrip/cleaner.js');
const root = path.resolve(__dirname, '../static');
if (!globalThis.crypto) globalThis.crypto = require('node:crypto').webcrypto;

(async () => {
  const requests = [];
  function fetchRules(corrupt = false) {
    return async url => {
      const pathname = new URL(url, 'https://www.tacitalabs.com').pathname;
      requests.push(pathname);
      const bytes = fs.readFileSync(path.join(root, pathname));
      return {ok: true, json: async () => JSON.parse(bytes), arrayBuffer: async () => {
        const data = Buffer.from(bytes);
        if (corrupt) data[0] ^= 1;
        return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      }};
    };
  }
  const engine = await cleaner.loadEngine({fetch: fetchRules()});
  assert.equal(engine.manifest.channel, 'stable');
  assert.equal(engine.manifest.schemaVersion, 2);
  assert.equal(engine.manifest.currentVersion, '2026.11.18.2');
  assert.equal(requests[0], '/urlstrip/rules/v2/stable/manifest.json');
  assert.ok(requests.every(p => p.includes('/v2/stable/')));
  assert.equal(cleaner.cleanUrl(engine, 'https://example.com/?campaign_id=1&ad_id=2&filter.v.availability=1&q=a%20b&q=c+d#frag').cleanedUrl,
    'https://example.com/?filter.v.availability=1&q=a%20b&q=c+d#frag');
  assert.equal(cleaner.cleanUrl(engine, 'https://www.instagram.com/stories/example/123/?hvrq=1&keep=a%2fb').cleanedUrl,
    'https://www.instagram.com/stories/example/123/?keep=a%2fb');
  assert.equal(cleaner.cleanUrl(engine, 'https://old.reddit.com/r/privacy/?utm_source=x&context=3', {privacyRedirectSettings:{redditRedirectEnabled:true,redditFrontendBaseURL:'https://retired.invalid'}}).cleanedUrl,
    'https://old.reddit.com/r/privacy/?context=3');
  assert.equal(cleaner._private.applyPrivacyRedirect('https://reddit.com/', {redditRedirectEnabled:true}), null);
  await assert.rejects(cleaner.loadEngine({fetch: fetchRules(true)}), /integrity/);
  // Execute the actual production UI: undefined removed-control references must fail here.
  const elements = new Map();
  function element() { return {value:'',textContent:'',hidden:false,disabled:false,addEventListener(type,fn){this[type]=fn;},replaceChildren(){this.children=[];},append(...nodes){this.children=nodes;},setAttribute(){},appendChild(){},focus(){},select(){}}; }
  const tool = {querySelector(selector) { if(!elements.has(selector)) elements.set(selector, element()); return elements.get(selector); }};
  let loaded = false;
  const context = {document:{querySelector:()=>tool,createElement:element},window:{URLStripWeb:{...cleaner,loadEngine:async()=>{loaded=true;return engine;}}},navigator:{},setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync(path.join(root,'urlstrip/tool.js'),'utf8'), context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loaded,true);
  assert.equal(elements.get('[data-urlstrip-clean]').disabled,false);
  elements.get('[data-urlstrip-tool] #urlstrip-input').value='https://example.com/?utm_source=x&keep=1';
  elements.get('[data-urlstrip-clean]').click();
  assert.equal(elements.get('#urlstrip-output').value,'https://example.com/?keep=1');
  for (const path of ['/s/Synthetic', '/r/Example/s/Synthetic/']) {
    const url = 'https://www.reddit.com' + path;
    for (const suffix of ['', '?utm_source=synthetic']) {
      elements.get('[data-urlstrip-tool] #urlstrip-input').value = url + suffix;
      elements.get('[data-urlstrip-clean]').click();
      assert.equal(elements.get('[data-result-label]').textContent, 'Unresolved Reddit share link');
      assert.equal(elements.get('#urlstrip-output').value, url);
      assert.ok(!elements.get('[data-urlstrip-result]').className.includes('is-cleaned'));
    }
  }
  const input = elements.get('[data-urlstrip-tool] #urlstrip-input');
  const wrapper = 'https://www.linkedin.com/safety/go?url=https%3A%2F%2Fexample.org%2F%3Futm_source%3Ddemo';
  const writes = [];
  context.navigator.clipboard = {writeText: async value => writes.push(value)};
  input.value = wrapper;
  elements.get('[data-urlstrip-clean]').click();
  assert.equal(elements.get('#urlstrip-output').value, wrapper);
  assert.deepEqual(writes, []);
  const [preview, direct] = elements.get('[data-result-details]').children;
  assert.equal(preview.value, 'https://example.org/');
  await elements.get('[data-urlstrip-copy]').click();
  await direct.click();
  await elements.get('[data-urlstrip-copy]').click();
  assert.deepEqual(writes, [wrapper, preview.value, wrapper]);
  input.value = 'https://vm.tiktok.com/Synthetic/';
  elements.get('[data-urlstrip-clean]').click();
  assert.equal(elements.get('[data-result-label]').textContent, 'Unresolved TikTok short link');
  assert.equal(elements.get('[data-result-details]').children.length, 0);
  const markup=fs.readFileSync(path.resolve(__dirname,'../layouts/shortcodes/urlstrip-tool.html'),'utf8');
  assert.ok(!markup.includes('data-privacy-rewrite'));
  console.log('ok - production Stable loading, integrity rejection, retired settings and real UI initialization');
})().catch(error=>{console.error(error);process.exitCode=1;});
