import test from 'node:test';
import assert from 'node:assert/strict';

test('smoke checks default to read-only and reject billable production without explicit enablement',async()=>{
  let mod;
  try { mod=await import('../tools/smoke.mjs'); } catch { mod={}; }
  assert.equal(typeof mod.runSmoke,'function');
  const calls=[];
  const fetcher=async(url,options)=>{ calls.push({url,options}); return new Response(JSON.stringify({code:0,data:{list:[]}}),{status:200}); };
  const report=await mod.runSmoke({environment:'test',apiKey:'fake-key',fetcher});
  assert.equal(calls.length,1);
  assert.ok(calls[0].url.startsWith('http://api-dev-test.thordata.com/mcp/serp/statistics?'));
  assert.equal(calls[0].options.redirect,'error');
  assert.equal(report.check,'connection');
  assert.ok(!JSON.stringify(report).includes('fake-key'));
  await assert.rejects(()=>mod.runSmoke({environment:'production',apiKey:'fake-key',query:'example',fetcher}),/billable/i);
});

test('read-only connection check rejects an HTTP-200 authentication error with English output',async()=>{
  let mod;
  try { mod=await import('../tools/smoke.mjs'); } catch { mod={}; }
  assert.equal(typeof mod.runSmoke,'function');
  await assert.rejects(()=>mod.runSmoke({environment:'test',apiKey:'fake-key',fetcher:async()=>new Response(JSON.stringify({code:10047,msg:'fake-key'}))}),/Authentication failed/);
});

test('an explicitly enabled smoke search always sends the one-result limit',async()=>{
  const {runSmoke}=await import('../tools/smoke.mjs');
  let sent;
  await runSmoke({environment:'test',apiKey:'fake-key',query:'example',allowBillable:true,fetcher:async(url,options)=>{sent=options.body;return new Response('{"organic":[]}');}});
  assert.equal(sent.get('num'),'1');
});
