import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(entry) {
  const r=await build({entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'node'});
  return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].text).toString('base64'));
}
const {loadAccounts,saveAccounts,withAccount,withoutAccount,ACCOUNT_KEY}=await load('src/account-store.ts');
const {restorePairing}=await load('src/pairing.ts');
const mockStorage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const account=(id='a',name='TestPlayer')=>({user:{id:id.repeat(32),name,skins:[],capes:[]},token:'test-minecraft-token',ms:'test-ms-token'});
test('saved account and selected identity survive a fresh page load',()=>{
  const storage=mockStorage();saveAccounts(storage,withAccount(loadAccounts(storage),account()));
  const restored=loadAccounts(storage);
  assert.equal(restored.accounts.length,1);assert.equal(restored.selectedId,'a'.repeat(32));
  assert.deepEqual(restored.accounts[0],account());
});
test('signing in again updates the existing account without duplicating it',()=>{
  const storage=mockStorage();saveAccounts(storage,withAccount(loadAccounts(storage),account()));
  const renewed={...account(),token:'new-test-token'};
  saveAccounts(storage,withAccount(loadAccounts(storage),renewed));
  assert.equal(loadAccounts(storage).accounts.length,1);
  assert.equal(loadAccounts(storage).accounts[0].token,'new-test-token');
});
test('remembering multiple accounts and removing one preserves the others',()=>{
  const storage=mockStorage();let state=withAccount(loadAccounts(storage),account());
  state=withAccount(state,account('b','SecondPlayer'));saveAccounts(storage,state);
  state=withoutAccount(loadAccounts(storage),'b'.repeat(32));saveAccounts(storage,state);
  assert.deepEqual(loadAccounts(storage).accounts.map(a=>a.user.name),['TestPlayer']);
  assert.equal(loadAccounts(storage).selectedId,'a'.repeat(32));
  saveAccounts(storage,withoutAccount(state,'a'.repeat(32)));assert.deepEqual(loadAccounts(storage),{accounts:[],selectedId:null});
});
test('blocked storage raises a useful error instead of claiming a successful save',()=>{
  assert.throws(()=>saveAccounts(undefined,{accounts:[],selectedId:null}),/could not save/);
  assert.throws(()=>saveAccounts({setItem(){throw new Error('QuotaExceededError');}},{accounts:[],selectedId:null}),/Allow site storage/);
});
test('malformed storage cannot break the page or introduce invalid accounts',()=>{
  const storage=mockStorage();storage.setItem(ACCOUNT_KEY,'broken JSON');assert.equal(loadAccounts(storage).accounts.length,0);
  storage.setItem(ACCOUNT_KEY,JSON.stringify({version:1,accounts:[{user:{name:'<script>'}}]}));assert.equal(loadAccounts(storage).accounts.length,0);
});
test('a popup reload retains pairing for twenty minutes, but an unpaired tab cannot reuse it',()=>{
  const storage=mockStorage();const fragment='#pair='+'a'.repeat(64)+'&returnOrigin=null';
  const original=restorePairing(fragment,true,storage,1000);
  assert.deepEqual(restorePairing('',true,storage,2000),original);
  assert.equal(restorePairing('',true,storage,1000+20*60*1000),null);
  restorePairing(fragment,true,storage,1000);
  assert.equal(restorePairing('',false,storage,2000),null);
});
