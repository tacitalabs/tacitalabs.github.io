const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const trust = JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/rule-feed-keys.json')));
const root = path.join(__dirname,'../static/urlstrip/rules');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
for (const channel of ['stable','beta']) {
 const version = channel === 'beta' ? '2026.12.14.3' : '2026.11.18.2';
 const dir=path.join(root,'v2',channel), immutable=path.join(dir,version);
 const raw=fs.readFileSync(path.join(dir,'manifest.json')), sigraw=fs.readFileSync(path.join(dir,'manifest.sig'));
 assert.deepEqual(raw,fs.readFileSync(path.join(immutable,'manifest.json')));
 assert.deepEqual(sigraw,fs.readFileSync(path.join(immutable,'manifest.sig')));
 const sig=JSON.parse(sigraw), m=JSON.parse(raw);
 assert.equal(m.schemaVersion,2);assert.equal(m.channel,channel);assert.equal(m.currentVersion,version);
 assert.deepEqual(Object.keys(sig).sort(),['algorithm','keyID','signature']);assert.equal(sig.algorithm,'Ed25519');
 const pub=crypto.createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(trust[sig.keyID],'base64')]),format:'der',type:'spki'});
 assert(crypto.verify(null,Buffer.concat([Buffer.from('URLStrip rule-manifest v2\n'),raw]),pub,Buffer.from(sig.signature,'base64')));
 assert(!crypto.verify(null,Buffer.concat([Buffer.from('URLStrip rule-manifest v1\n'),raw]),pub,Buffer.from(sig.signature,'base64')));
 assert(!crypto.verify(null,Buffer.concat([Buffer.from('URLStrip rule-manifest v2\n'),raw,Buffer.from(' ')]),pub,Buffer.from(sig.signature,'base64')));
 assert.deepEqual(m.files.map(x=>x.path).sort(),['data.min.json','urlstrip-supplementary.json']);
 for(const file of m.files) {
  assert.equal(file.url,`https://www.tacitalabs.com/urlstrip/rules/v2/${channel}/${version}/${file.path}`);
  const bytes=fs.readFileSync(path.join(immutable,file.path));assert.equal(bytes.length,file.bytes);assert.equal(sha(bytes),file.sha256);
  const doc=JSON.parse(bytes), baseline=JSON.parse(fs.readFileSync(path.join(root,'2026.10.29.1',file.path))).providers;
  const additions = file.kind === 'urlstrip-supplementary' ? ['globalAttributionIDs','instagramStorySharingMetadata',...(channel === 'beta' ? ['ebayItemAttribution','ebayItemReportedMetadata','klaviyoEmail'] : [])] : [];
  assert.equal(doc.schemaVersion,2);assert.equal(doc.rules.length,Object.keys(baseline).length + additions.length);
  assert(!bytes.toString().toLowerCase().includes('rockchasing'));
  assert.deepEqual(doc.rules.map(r=>r.id).sort(),[...Object.keys(baseline),...additions].sort());
  for(const rule of doc.rules) {
   const old=rule.id === 'klaviyoEmail' ? {"urlPattern":"^https?://[^/?#@]+(?:[/?#]|$)","completeProvider":false,"rules":["(?-i:_kx)"],"rawRules":[],"referralMarketing":[],"exceptions":["^[^?#]*\\?(?:[^&#]*&)*(?:[xX]-(?:[aA][mM][zZ]|[gG][oO][oO][gG])-[^=&#]+|(?:[oO][aA][uU][tT][hH]_|[xX]-)?[sS][iI][gG](?:[nN][aA][tT][uU][rR][eE])?|[hH][mM][aA][cC]|[aA][wW][sS][aA][cC][cC][eE][sS][sS][kK][eE][yY][iI][dD]|[gG][oO][oO][gG][lL][eE][aA][cC][cC][eE][sS][sS][iI][dD]|[kK][eE][yY]-[pP][aA][iI][rR]-[iI][dD]|[^=&#]*%[0-9a-fA-F]{2}[^=&#]*)(?:[=&#]|$)"],"redirections":[],"forceRedirection":false} : rule.id === 'ebayItemReportedMetadata' ? {urlPattern:'^https://(?:www\\.)?ebay\\.com/itm/[0-9]+(?:\\?|$)',rules:['plmtId','mesgId','mkpid','emsid','ch','euid','bu','trkId','cnvId','cnvCtxId','osub','crd','segname','recoId','recoPos']} : rule.id === 'ebayItemAttribution' ? {urlPattern:'^https://(?:www\\.)?ebay\\.com/itm/[0-9]+(?:\\?|$)',rules:['mkevt','mkcid']} : rule.id === "instagramStorySharingMetadata" ? {"urlPattern":"^https:\\/\\/(?:www\\.)?instagram\\.com\\/stories\\/[A-Za-z0-9._]+\\/[0-9]+\\/?\\?","completeProvider":false,"rules":["hvrq"],"rawRules":[],"referralMarketing":[],"exceptions":["^https:\\/\\/(?:www\\.)?instagram\\.com\\/stories\\/highlights\\/"],"redirections":[],"forceRedirection":false} : rule.id === 'globalAttributionIDs' ? {urlPattern:'.*',rules:['campaign_id','ad_id']} : baseline[rule.id]; assert.equal(rule.type,'provider');assert.deepEqual(rule.dependsOn,[]);
   assert.deepEqual(rule.requires,['provider.regex.v1','query.raw.v1','authority.strict.v1']);
   assert.deepEqual(rule.match,{urlPattern:old.urlPattern,exceptions:old.exceptions||[]});
   for(const field of ['rules','rawRules','referralMarketing','redirections']) assert.deepEqual(rule.action[field],old[field]||[]);
   for(const field of ['completeProvider','forceRedirection']) assert.equal(rule.action[field],old[field]||false);
   const unknown=Object.fromEntries(Object.entries(old).filter(([key])=>!['urlPattern','exceptions','rules','rawRules','referralMarketing','redirections','completeProvider','forceRedirection'].includes(key)));
   assert.deepEqual(rule.unknownLegacySemantics||{},unknown);
  }
 }
 console.log(`ok - v2 ${channel}: production signature, immutable pointers, reviewed baseline plus exact authorized Beta delta, no provisional rules`);
}

// Owner policy appends only the exact reported metadata provider.
{
 const previous=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.12.04.1/urlstrip-supplementary.json"));
 const next=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.12.04.2/urlstrip-supplementary.json"));
 assert.deepEqual(next.rules.slice(0,-1),previous.rules);
 assert.equal(next.rules.at(-1).id,"ebayItemReportedMetadata");
 assert.deepEqual(fs.readFileSync(root+"/v2/beta/2026.12.04.2/data.min.json"),fs.readFileSync(root+"/v2/beta/2026.12.04.1/data.min.json"));
}
// Preserve every prior rule and exact ClearURLs asset in the eBay Beta.
{
 const previous=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.11.18.2/urlstrip-supplementary.json"));
 const next=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.12.04.1/urlstrip-supplementary.json"));
 assert.deepEqual(next.rules.slice(0,-1),previous.rules);
 assert.equal(next.rules.at(-1).id,"ebayItemAttribution");
 assert.deepEqual(fs.readFileSync(root+"/v2/beta/2026.12.04.1/data.min.json"),fs.readFileSync(root+"/v2/beta/2026.11.18.2/data.min.json"));
}
// Prove every existing v2 Beta envelope unchanged; only one new provider.
{
 const previous=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.11.17.1/urlstrip-supplementary.json"));
 const next=JSON.parse(fs.readFileSync(root+"/v2/beta/2026.11.18.2/urlstrip-supplementary.json"));
 assert.deepEqual(next.rules.slice(0,-1),previous.rules);
 assert.equal(next.rules.at(-1).id,"instagramStorySharingMetadata");
 assert.deepEqual(fs.readFileSync(root+"/v2/beta/2026.11.18.2/data.min.json"),fs.readFileSync(root+"/v2/beta/2026.11.17.1/data.min.json"));
}

{
 const prior = root + '/v2/beta/2026.12.04.2/';
 const current = root + '/v2/beta/2026.12.14.1/';
 const read = dir => JSON.parse(fs.readFileSync(dir+'urlstrip-supplementary.json'));
 const next = read(current);
 assert.equal(next.rules.pop().id, 'okayamaProductKlaviyo');
 assert.deepEqual(next, read(prior));
 assert.deepEqual(fs.readFileSync(current+'data.min.json'), fs.readFileSync(prior+'data.min.json'));
}

{
 const prior = root + '/v2/beta/2026.12.14.1/';
 const current = root + '/v2/beta/2026.12.14.3/';
 const read = dir => JSON.parse(fs.readFileSync(dir+'urlstrip-supplementary.json'));
 const before = read(prior), next = read(current);
 assert.equal(before.rules.pop().id, 'okayamaProductKlaviyo');
 assert.equal(next.rules.pop().id, 'klaviyoEmail');
 assert.deepEqual(next, before);
 assert.deepEqual(fs.readFileSync(current+'data.min.json'), fs.readFileSync(prior+'data.min.json'));
}
