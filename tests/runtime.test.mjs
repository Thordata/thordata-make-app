import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { loadProfile } from '../tools/profiles.mjs';

const directory = new URL('../tools/reference-functions/', import.meta.url);
function runtime() {
  assert.ok(existsSync(directory), 'Implement the native Make functions');
  const context = vm.createContext({ Buffer, iml: {} });
  for (const file of readdirSync(directory).filter(f => f.endsWith('.js'))) {
    const code = readFileSync(new URL(file, directory), 'utf8');
    assert.ok(code.length <= 5000, `${file} exceeds the Make function size limit`);
    vm.runInContext(code, context);
    const name = /function\s+(\w+)/.exec(code)[1];
    context.iml[name] = context[name];
  }
  return context.iml;
}
const plain = value => JSON.parse(JSON.stringify(value));
const key = 'test-secret-key-with-no-live-access';
const fields = [
  { name: 'q', type: 'string', required: true, visible: true },
  { name: 'num', type: 'number', required: false, visible: true, default: 10 },
  { name: 'flag', type: 'boolean', required: false, visible: true },
  { name: 'cr', type: 'array', required: false, visible: true },
  { name: 'lr', type: 'array', required: false, visible: true },
  { name: 'object', type: 'object', required: false, visible: true },
];
const schema = { id: 'google', query_field: 'q', fields, validation_rules: [] };

test('SERP preserves false, zero, UTF-8, JSON fields, and protected controls', () => {
  const f = runtime();
  const input = JSON.parse(readFileSync(new URL('fixtures/unicode/roundtrip.json', import.meta.url), 'utf8'));
  const value = f.tdSerp({ q: input.query, flag: false, num: 0, cr: ['us','gb'], lr: ['lang_en','lang_zh-CN'], object: '{"a":1}' }, schema, '{}');
  assert.equal(value.q, input.query);
  assert.equal(value.num, 0);
  assert.equal(value.flag, false);
  assert.equal(value.cr, 'countryUS|countryGB');
  assert.equal(value.lr, 'lang_en|lang_zh-CN');
  assert.equal(value.object, '{"a":1}');
  assert.equal(value.engine, 'google');
  assert.equal(value.isjson, 1);
  assert.equal(value.json, '1');
  assert.throws(() => f.tdSerp({q:'a'},schema,'{"engine":"bing"}'), /Invalid parameters/);
  assert.throws(() => f.tdSerp({},schema,''), /Invalid parameters/);
});

test('SERP validates alternate required groups and active exclusive fields', () => {
  const f = runtime();
  const s = {id:'example',fields:[{name:'a',type:'string',visible:true},{name:'b',type:'boolean',visible:true}],validation_rules:[{type:'required_any_of',fields:['a','b']},{type:'mutually_exclusive',fields:['a','b']}]};
  assert.throws(() => f.tdSerp({},s,''), /Invalid parameters/);
  assert.throws(() => f.tdSerp({a:'x',b:true},s,''), /Invalid parameters/);
  assert.equal(f.tdSerp({a:'x',b:false},s,'').a, 'x');
  assert.equal(f.tdSerp({a:'x',b:false},s,'').b, undefined);
});

test('schema values reject nonfinite numbers, unsafe JSON, and unsupported choices', () => {
  const f = runtime();
  assert.throws(() => f.tdValue('abc',{name:'num',type:'number'}), /Invalid parameters/);
  assert.throws(() => f.tdValue('maybe',{name:'flag',type:'boolean'}), /Invalid parameters/);
  assert.throws(() => f.tdValue('bad',{name:'choice',type:'options',options:[{value:'good'}]}), /Invalid parameters/);
  assert.throws(() => f.tdObject('{"__proto__":{"polluted":true}}'), /Invalid parameters/);
  assert.throws(() => f.tdObject('[]'), /Invalid parameters/);
  assert.equal(f.tdValue(false,{name:'flag',type:'boolean'}), false);
});

test('UULE matches the existing Latin-1 encoder and rejects unsupported locations', () => {
  const f = runtime();
  assert.equal(f.tdUule('Paris'), 'w+CAIQICIFUGFyaXM');
  const fixture = JSON.parse(readFileSync(new URL('fixtures/unicode/roundtrip.json', import.meta.url), 'utf8'));
  assert.throws(() => f.tdUule(fixture.query), /Encoded location/);
});

test('scraper submission encodes one object with fixed source fields and no hidden retry', () => {
  const f=runtime();
  const s={id:'youtube_video-post_by-explore',domain:'youtube.com',fields:[{name:'url',type:'string',required:true},{name:'all_tabs',type:'options',options:[{value:'true'},{value:'flase'}]}]};
  const body=f.tdScrape({url:'https://www.youtube.com/feed/explore',all_tabs:'flase'},s,false);
  assert.equal(body.spider_id,s.id);
  assert.equal(body.file_name,'{{TasksID}}');
  assert.equal(body.spider_errors,'false');
  assert.equal(body.api_source,'sdk');
  assert.equal(body.source_platform,'make');
  assert.equal(JSON.parse(body.spider_parameters)[0].all_tabs,'flase');
  assert.throws(() => f.tdScrape({url:'https://user:password@example.com'},s,true),/Invalid parameters/);
  assert.throws(() => f.tdValue(0,{name:'page_turning',type:'number'}),/Invalid parameters/);
});

test('task IDs, status, and submission envelopes fail closed', () => {
  const f=runtime();
  assert.equal(f.tdTaskId('task-123'),'task-123');
  assert.throws(() => f.tdTaskId('../abc'),/Invalid task ID/);
  assert.equal(f.tdStatus({code:200,data:[{task_id:'task-123',status:'Running'}]},'task-123').status,'Running');
  assert.throws(() => f.tdStatus({code:200,data:[]},'task-123'),/unexpected response/);
  assert.throws(() => f.tdStatus({code:200,data:[{task_id:'task-123',status:'Ready'},{task_id:'task-123',status:'Ready'}]},'task-123'),/unexpected response/);
  assert.throws(() => f.tdSubmitted({code:200,data:{}},'some-scraper'),/submission outcome is unknown/i);
});

test('download validation rejects host, task, query, fragment and encoding attacks', () => {
  const f=runtime();
  const p=loadProfile('test');
  const valid=p.scraperOrigin+'/download?task_id=task-123&type=json&api_key='+key;
  assert.equal(f.tdDownload(valid,'task-123',p).url,valid);
  assert.equal(f.tdDownload(valid,'task-123',p).key,key);
  for(const u of [valid.replace(p.scraperOrigin,'https://scraperapi.thordata.com'),valid.replace('/download','/download/../evil'),valid+'&type=csv',valid+'&extra=1',valid+'#fragment',valid.replace('task-123','other'),valid.replace('api_key=','api_key=%ZZ'),valid.replace(p.scraperOrigin,p.scraperOrigin+'.evil.com')]) {
    assert.throws(()=>f.tdDownload(u,'task-123',p),/invalid download address/);
  }
});

test('result data preserves Unicode and legitimate key names while removing known secrets', () => {
  const f=runtime();
  const input=JSON.parse(readFileSync(new URL('fixtures/unicode/roundtrip.json',import.meta.url),'utf8'));
  const out=f.tdRecords(input.records,'task-123',key,'download-secret',100000);
  assert.deepEqual(plain(out.records),input.records);
  assert.equal(out.record_count,input.records.length);
  assert.equal(out.task_status,'Ready');
  assert.deepEqual(plain(f.tdRecords([], 'task-123',key,'',1000).records),[]);
  assert.throws(()=>f.tdRecords({code:401,msg:'unsafe',data:null},'task-123',key,'',1000),/Authentication failed/);
  assert.throws(()=>f.tdRecords('invalid','task-123',key,'',1000),/unexpected response/);
  assert.throws(()=>f.tdRecords([{text:'123456789'}],'task-123',key,'',5),/supported response size/);
  const clean=f.tdRedact({keyword:'safe',key:'business-key',value:key,api_key:key},[key]);
  assert.equal(clean.key,'business-key');
  assert.equal(clean.keyword,'safe');
  assert.ok(!JSON.stringify(clean).includes(key));
});

test('universal calls reject environment, path and credential overrides', () => {
  const f=runtime(),p=loadProfile('test');
  const v=f.tdUniversal({service:'SERP',path:'/request_testasdadsa',method:'POST',body:'{"q":"hello"}',headers:[],query:[]},p,key);
  assert.equal(v.url,p.scraperOrigin+p.serpPath);
  assert.equal(v.headers.Authorization,`Bearer ${key}`);
  assert.equal(v.body.isjson,1);
  for(const path of ['https://evil.com','//evil.com','/../builder','/%2e%2e/builder','/a\\b','/request#x']) assert.throws(()=>f.tdUniversal({service:'SERP',path,method:'POST'},p,key),/Invalid parameters/);
  assert.throws(()=>f.tdUniversal({service:'SERP',path:p.serpPath,method:'POST',headers:[{key:'aUtHoRiZaTiOn',value:'evil'}]},p,key),/Invalid parameters/);
  assert.throws(()=>f.tdUniversal({service:'Web Scraper Tasks',path:'/account/delete',method:'POST'},p,key),/Invalid parameters/);
  assert.throws(()=>f.tdUniversal({service:'SERP',path:p.serpPath,method:'POST',body:'{"api_key":"evil"}'},p,key),/Invalid parameters/);
});

test('English diagnostics never contain upstream prose or credentials', () => {
  const f=runtime();
  assert.match(f.tdMessage(401,{msg:key},'submit','task-123'),/Authentication failed/);
  assert.match(f.tdMessage(503,{msg:key},'submit','task-123'),/submission outcome is unknown/i);
  assert.ok(!f.tdMessage(500,{msg:key},'read','task-123').includes(key));
});

test('schema-defined platform is preserved as product data independently of transport headers',()=>{
  const f=runtime();
  const s={id:'google_play_product',fields:[{name:'product_id',type:'string',required:true},{name:'platform',type:'options',options:[{value:'phone'}]}],validation_rules:[]};
  assert.equal(f.tdSerp({product_id:'test',platform:'phone'},s,'').platform,'phone');
});
