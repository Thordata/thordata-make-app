import test from 'node:test';
import assert from 'node:assert/strict';

const product=(id='new_configured_scraper')=>({value:id,spider_id:id,name:'Configured Product',spider_name:'example.com',product_type:'text',execution_path:'/builder'});
const list=operations=>({code:0,data:{schema_version:'1',resource:'web_scraper_sdk',operations}});
const schema=p=>({code:0,data:{schema_version:'1',resource:'web_scraper',spider_id:p.spider_id,spider_name:p.spider_name,product_type:'text',execution_path:'/builder',parameters:[{key:'url',label:'URL',type:'string',control:'input',required:true,options:[]}],validation_rules:[],general_parameters:[],warnings:[]}});
async function implementation(){let m;try{m=await import('../tools/check-scraper-catalog.mjs');}catch{m={};}assert.equal(typeof m.checkScraperCatalog,'function');return m;}

test('reads newly configured products in backend order without using an ID whitelist',async()=>{
  const {checkScraperCatalog}=await implementation(); const products=[product('new_b'),product('new_a')];const calls=[];
  const report=await checkScraperCatalog({fetcher:async u=>{calls.push(u);return new Response(JSON.stringify(u.includes('/sdk/operations')?list(products):schema(products.find(p=>u.includes(p.spider_id)))));}});
  assert.deepEqual(report.products.map(p=>p.spider_id),['new_b','new_a']);
  assert.equal(calls.length,3);assert.ok(calls.every(u=>u.startsWith('http://api-dev-test.thordata.com/')));
  assert.equal(report.discoveryValidated,true);assert.equal(report.platformValidated,false);
});

test('empty catalog is valid and there is no legacy or production fallback',async()=>{
  const {checkScraperCatalog}=await implementation();let calls=0;
  const report=await checkScraperCatalog({fetcher:async()=>{calls++;return new Response(JSON.stringify(list([])));}});
  assert.equal(report.products.length,0);assert.equal(calls,1);
  await assert.rejects(()=>checkScraperCatalog({fetcher:async()=>{throw new Error('offline');}}),/catalog request failed/);
});

test('rejects duplicate identities and mismatched schemas without submission',async()=>{
  const {checkScraperCatalog}=await implementation();const p=product();
  await assert.rejects(()=>checkScraperCatalog({fetcher:async()=>new Response(JSON.stringify(list([p,p])))}),/duplicate/i);
  await assert.rejects(()=>checkScraperCatalog({fetcher:async u=>new Response(JSON.stringify(u.includes('/sdk/operations')?list([p]):schema(product('different'))))}),/schema/i);
});

test('records unsupported media instead of requesting its text schema or builder',async()=>{
  const {checkScraperCatalog}=await implementation();let calls=0;
  const report=await checkScraperCatalog({fetcher:async()=>{calls++;return new Response(JSON.stringify(list([{...product(),product_type:'video',execution_path:'/video_builder'}])));}});
  assert.equal(report.products.length,0);assert.equal(report.unsupported.length,1);assert.equal(calls,1);
});

test('the readiness probe rejects complex schemas the native module cannot render',async()=>{
  const {checkScraperCatalog}=await implementation();const p=product();const complex=schema(p);complex.data.parameters[0].type='object';
  await assert.rejects(()=>checkScraperCatalog({fetcher:async u=>new Response(JSON.stringify(u.includes('/sdk/operations')?list([p]):complex))}),/schema field/);
});
