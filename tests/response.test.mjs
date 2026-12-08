import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

function runtime() {
  const c=vm.createContext({Buffer,iml:{}});
  for(const file of readdirSync(new URL('../tools/reference-functions/',import.meta.url))) {
    const code=readFileSync(new URL('../tools/reference-functions/'+file,import.meta.url),'utf8');
    vm.runInContext(code,c); const name=/function\s+(\w+)/.exec(code)[1]; c.iml[name]=c[name];
  }
  return c.iml;
}

test('SERP responses normalize supported envelopes and reject errors without exposing messages', () => {
  const f=runtime();
  assert.equal(typeof f.tdSerpResult,'function');
  const s={id:'google',query_field:'q'};
  for(const body of [{organic:[]},{code:200,data:{organic:[]}},{code:0,data:JSON.stringify({organic:[]})}]) {
    const r=f.tdSerpResult(body,s,{q:'hello'},'secret');
    assert.equal(r.engine,'google'); assert.equal(r.query,'hello'); assert.deepEqual(Array.from(r.result.organic),[]);
  }
  assert.throws(()=>f.tdSerpResult({code:402,msg:'secret'},s,{q:'hello'},'secret'),/enough credits/);
  assert.throws(()=>f.tdSerpResult('not-json',s,{},'secret'),/unexpected response/);
});

test('JSON and readiness helpers keep application errors in English',()=>{
  const f=runtime();
  assert.equal(typeof f.tdJson,'function');
  assert.throws(()=>f.tdJson('bad'),/unexpected response/);
  assert.equal(f.tdReady({status:'Ready',task_id:'task-1'}),true);
  assert.throws(()=>f.tdReady({status:'Running',task_id:'task-1'}),/still running/);
  assert.throws(()=>f.tdReady({status:'Failed',task_id:'task-1'}),/task failed/);
});

test('download lookup validates envelope and returned task identity before retrieving a URL',()=>{
  const f=runtime();
  assert.equal(typeof f.tdDownloadAddress,'function');
  const p={scraperOrigin:'https://scraperapi.thordata.com',downloadPath:'/download'};
  const download=p.scraperOrigin+'/download?task_id=task-1&type=json&api_key=secret';
  assert.equal(f.tdDownloadAddress({code:200,data:{tasks_ids:'task-1',download}},'task-1',p).url,download);
  assert.throws(()=>f.tdDownloadAddress({code:200,data:{tasks_ids:'other',download}},'task-1',p),/unexpected response/);
});

test('universal output validates business errors and returns only safe headers',()=>{
  const f=runtime();
  assert.equal(typeof f.tdUniversalResult,'function');
  const out=f.tdUniversalResult({code:200,data:[]},200,{'content-type':'application/json','set-cookie':'secret'},'Web Scraper Tasks','secret');
  assert.equal(out.headers['content-type'],'application/json');
  assert.equal(out.headers['set-cookie'],undefined);
  assert.throws(()=>f.tdUniversalResult({code:402,msg:'secret'},200,{},'SERP','secret'),/enough credits/);
});
