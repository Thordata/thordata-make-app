import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRuntime } from '../tools/runtime.mjs';
import { loadCatalog } from '../tools/schema.mjs';
import { loadProfile } from '../tools/profiles.mjs';

test('Maps accepts a place identifier without a query',async()=>{
  const f=await loadRuntime(),catalog=await loadCatalog();
  const schema=catalog.engines.find(e=>e.id==='google_maps');
  assert.equal(f.tdSerp({place_id:'ChIJExample'},schema,'').place_id,'ChIJExample');
});

test('redaction preserves ordinary URLs containing credential-like substrings',async()=>{
  const f=await loadRuntime();
  assert.equal(f.tdRedact('https://example.com/?design=wood',[]),'https://example.com/?design=wood');
  assert.equal(f.tdRedact('https://example.com/?api_key=private',['private']),'[redacted URL]');
  assert.equal(f.tdRedact('https://example.com/?token=public-article',['unrelated-api-key']),'https://example.com/?token=public-article');
});

test('Universal preserves product platform while fixing transport platform',async()=>{
  const f=await loadRuntime();
  const r=f.tdUniversal({service:'SERP',path:'/request',method:'POST',body:'{"engine":"google_play_product","product_id":"abc","platform":"phone"}'},loadProfile('production'),'fake-key');
  assert.equal(r.body.platform,'phone');
  assert.equal(r.headers.platform,'make');
});

test('scraper URL validation rejects invalid ports and encoded host delimiters',async()=>{
  const f=await loadRuntime();
  const schema={id:'example',domain:'example.com',fields:[{name:'url',type:'string',required:true}]};
  for(const url of ['https://example.com:invalid/path','https://example.com:99999/path','https://example.com%40evil.com/path']) assert.throws(()=>f.tdScrape({url},schema,true),/Invalid parameters/);
});

test('ambiguous submission envelopes retain unknown-outcome semantics',async()=>{
  const f=await loadRuntime();
  for(const body of [{},'bad-json',{code:200,data:{}},{data:{task_id:'task-1'}}]) assert.throws(()=>f.tdSubmitted(body,'example'),/submission outcome is unknown/i);
});

test('download error envelopes are not emitted as scraped records',async()=>{
  const f=await loadRuntime();
  assert.throws(()=>f.tdRecords({code:401,data:null},'task-1','key','',1000),/Authentication failed/);
  assert.throws(()=>f.tdRecords({error_code:403,data:null},'task-1','key','',1000),/access/);
  assert.equal(f.tdRecords({code:123,name:'Business record'},'task-1','key','',1000).record_count,1);
});

test('error classification parses text envelopes without quoting remote messages',async()=>{
  const f=await loadRuntime();
  assert.match(f.tdMessage(200,'{"code":402,"msg":"secret"}','read',''),/enough credits/);
  assert.match(f.tdMessage(401,{code:402},'read',''),/enough credits/);
});

test('array choices are validated after country normalization',async()=>{
  const f=await loadRuntime();
  const field={name:'cr',type:'array',options:[{value:'countryUS'},{value:'countryGB'}]};
  assert.equal(f.tdValue(['us','gb'],field),'countryUS|countryGB');
  assert.throws(()=>f.tdValue(['zz'],field),/Invalid parameters/);
});

test('Universal redacts known transport download fields without changing business links',async()=>{
  const f=await loadRuntime();
  const out=f.tdUniversalResult({code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?api_key=another-secret'}},200,{},'Web Scraper Tasks','connection-secret');
  assert.equal(out.body.data.download,'[redacted URL]');
});

test('Universal rejects protected JSON controls in query and body before form encoding',async()=>{
  const f=await loadRuntime(),profile=loadProfile('production');
  for(const extra of [{query:[{key:'json',value:'0'}]},{query:[{key:'isjson',value:'0'}]},{body:'{"json":0}'}]) {
    assert.throws(()=>f.tdUniversal({service:'SERP',path:'/request',method:'POST',...extra},profile,'fake-key'),/Invalid parameters/);
  }
});
