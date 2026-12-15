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
test('pairing requires a real opener, full nonce and exact HTTP origin or local file',()=>{
  const good='#pair='+ 'a'.repeat(64)+'&returnOrigin=https%3A%2F%2Fgame.example';
  assert.equal(parsePairing(good,true).returnOrigin,'https://game.example');
  assert.equal(parsePairing(good,false),null);
  assert.equal(parsePairing(good.replace('https%3A%2F%2Fgame.example','javascript%3Aalert(1)'),true),null);
  assert.equal(parsePairing(good.replace('https%3A%2F%2Fgame.example','https%3A%2F%2Fgame.example%2Fpath'),true),null);
  assert.equal(parsePairing('#pair=short&returnOrigin=null',true),null);
  assert.equal(parsePairing('#pair='+ 'b'.repeat(64)+'&returnOrigin=null',true).returnOrigin,'null');
});
