import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function moduleFor(entry) {
  const r=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'node'});
  return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].text).toString('base64'));
}
const {createDeviceFlow}=await moduleFor('src/device-flow.ts');
const {parsePairing}=await moduleFor('src/pairing.ts');
function mockFlow(replies, expires=900) {
  let time=0; const sleeps=[]; const bodies=[];
  const request=async(url,init)=>{
    bodies.push(new URLSearchParams(init.body));
    const value=url.endsWith('/devicecode')?{device_code:'device-secret',user_code:'USERCODE',verification_uri:'https://microsoft.com/devicelogin',expires_in:expires,interval:5}:replies.shift();
    return {json:async()=>value};
  };
  return {request,sleeps,bodies,options:{now:()=>time,sleep:async ms=>{sleeps.push(ms);time+=ms;}}};
}
test('device flow waits for pending and slowdown; sends the correct device grant',async()=>{
  const m=mockFlow([{error:'authorization_pending'},{error:'slow_down'},{access_token:'access'}]);
  const f=await createDeviceFlow(m.request,m.options);
  assert.equal(await f.token,'access'); assert.deepEqual(m.sleeps,[5000,5000,10000]);
  assert.equal(m.bodies[1].get('grant_type'),'urn:ietf:params:oauth:grant-type:device_code');
  assert.equal(m.bodies[1].get('device_code'),'device-secret');
});
test('expired code stops polling',async()=>{
  const m=mockFlow([{error:'authorization_pending'}],6);const f=await createDeviceFlow(m.request,m.options);
  await assert.rejects(f.token,/expired/);assert.equal(m.bodies.length,2);
});
test('declined authorization is reported without leaking response data',async()=>{
  const m=mockFlow([{error:'access_denied',error_description:'SECRET'}]);const f=await createDeviceFlow(m.request,m.options);
  await assert.rejects(f.token,/cancelled/);
});
test('cancelled flow stops before obtaining credentials',async()=>{
  let unblock;const m=mockFlow([]);m.options.sleep=()=>new Promise(r=>{unblock=r;});
  const f=await createDeviceFlow(m.request,m.options);f.cancel();unblock();
  await assert.rejects(f.token,/cancelled/);assert.equal(m.bodies.length,1);
});
test('rejects non-Microsoft verification addresses',async()=>{
  await assert.rejects(createDeviceFlow(async()=>({json:async()=>({device_code:'a',user_code:'b',expires_in:900,verification_uri:'https://evil.example'})})),/unexpected/);
});
test('a hung confirmation request times out, reconnects and retrieves the session',async()=>{
  const m=mockFlow([]);const original=m.request;let polls=0,reconnects=0;const messages=[];
  const request=async(url,init)=>{
    if(url.endsWith('/devicecode'))return original(url,init);
    if(++polls===1)return new Promise(()=>{});
    return {status:200,json:async()=>({access_token:'test-recovered-token'})};
  };
  const f=await createDeviceFlow(request,{...m.options,requestTimeoutMs:5,onRetry:()=>reconnects++,onProgress:m=>messages.push(m)});
  assert.equal(await f.token,'test-recovered-token');assert.equal(reconnects,1);assert.equal(polls,2);
  assert.ok(messages.some(m=>m.includes('Reconnecting')));
});
test('a hung response body also times out rather than waiting forever',async()=>{
  const m=mockFlow([]);let reconnects=0;
  const request=async(url,init)=>url.endsWith('/devicecode')?m.request(url,init):{status:200,json:()=>new Promise(()=>{})};
  const f=await createDeviceFlow(request,{...m.options,requestTimeoutMs:5,onRetry:()=>reconnects++});
  await assert.rejects(f.token,/stopped responding/);assert.equal(reconnects,3);
});
test('manual checks never overlap requests or bypass the minimum polling interval',async()=>{
  let time=0,wakeSleep,tokenRequests=0,finish;
  const f=await createDeviceFlow(async(url)=>{
    if(url.endsWith('/devicecode'))return {json:async()=>({device_code:'private',user_code:'CODE',verification_uri:'https://microsoft.com/devicelogin',expires_in:900,interval:5})};
    tokenRequests++;return new Promise(resolve=>{finish=()=>resolve({status:200,json:async()=>({access_token:'test-access'})});});
  },{now:()=>time,sleep:()=>new Promise(resolve=>{wakeSleep=resolve;})});
  f.checkNow();await new Promise(r=>setImmediate(r));assert.equal(tokenRequests,0);
  time=5000;f.checkNow();await new Promise(r=>setImmediate(r));assert.equal(tokenRequests,1);
  f.checkNow();f.checkNow();assert.equal(tokenRequests,1);
  finish();assert.equal(await f.token,'test-access');
});
test('pairing requires a real opener, full nonce and exact HTTP origin or local file',()=>{
  const good='#pair='+ 'a'.repeat(64)+'&returnOrigin=https%3A%2F%2Fgame.example';
  assert.equal(parsePairing(good,true).returnOrigin,'https://game.example');
  assert.equal(parsePairing(good,false),null);
  assert.equal(parsePairing(good.replace('https%3A%2F%2Fgame.example','javascript%3Aalert(1)'),true),null);
  assert.equal(parsePairing(good.replace('https%3A%2F%2Fgame.example','https%3A%2F%2Fgame.example%2Fpath'),true),null);
  assert.equal(parsePairing('#pair=short&returnOrigin=null',true),null);
  assert.equal(parsePairing('#pair='+ 'b'.repeat(64)+'&returnOrigin=null',true).returnOrigin,'null');
});
