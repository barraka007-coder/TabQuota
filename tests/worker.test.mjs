import test from 'node:test';
import assert from 'node:assert/strict';
const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn)},emit(...x){for(const f of this.listeners)f(...x)}});
const store=initial=>({data:structuredClone(initial),async get(k){return {[k]:structuredClone(this.data[k])}},async set(x){Object.assign(this.data,structuredClone(x))}});
let records=[],nextId=100,failId=null;
const local=store({settings:{limit:2}}),session=store({});
const mock={
 storage:{local,session}, runtime:{id:'test',onInstalled:event(),onStartup:event(),onMessage:event()},
 tabs:{onCreated:event(),onActivated:event(),onRemoved:event(),onAttached:event(),onDetached:event(),onReplaced:event(),onUpdated:event(),
 async query(q){return structuredClone(records.filter(x=>(q.windowId==null||x.windowId===q.windowId)&&(!q.active||x.active)))},
 async get(id){const t=records.find(t=>t.id===id);if(!t)throw Error('missing');return structuredClone(t)},
 async remove(id){if(id===failId)throw Error('simulated failure');records=records.filter(t=>t.id!==id);this.onRemoved.emit(id)},
 async create(p){const w=p.windowId??1;for(const t of records)if(t.windowId===w)t.active=false;const t={...p,id:nextId++,windowId:w,lastAccessed:Date.now(),title:p.url};records.push(t);this.onCreated.emit(t);return structuredClone(t)}
 },
 windows:{WINDOW_ID_NONE:-1,onFocusChanged:event(),async get(id){if(!records.some(t=>t.windowId===id))throw Error('gone');return {id,type:'normal'}},async update(){}},
 alarms:{onAlarm:event(),async get(){return {}},async create(){}},action:{async setBadgeText(){},async setBadgeBackgroundColor(){}}
};
globalThis.chrome=mock;
await import('../extension/worker.mjs');
const call=(type,extra={})=>new Promise((resolve,reject)=>mock.runtime.onMessage.listeners[0]({type,...extra},{id:'test'},r=>r.ok?resolve(r.data):reject(Error(r.error))));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const tab=(id,lastAccessed,extra={})=>({id,lastAccessed,windowId:1,index:id,active:false,url:'https://example.net/'+id,title:'Tab '+id,...extra});
test('worker closes correct LRU, writes history, restores and applies limit again',async()=>{
 records=[tab(1,100),tab(2,10),tab(3,200,{active:true})];
 mock.tabs.onCreated.emit(records[2]);await sleep(1000);
 assert.deepEqual(records.map(t=>t.id),[1,3]);let state=await call('state');assert.equal(state.history[0].url,'https://example.net/2');
 await call('restore',{id:state.history[0].id});await sleep(1000);
 state=await call('state');assert.equal(records.length,2);assert.equal(records.find(t=>t.active).url,'https://example.net/2');assert.equal(state.history[0].url,'https://example.net/1');
});
test('pause prevents closing, resume enforces',async()=>{
 await call('pause');records.push(tab(5,3));mock.tabs.onCreated.emit(records.at(-1));await sleep(900);assert.equal(records.length,3);
 await call('resume');await sleep(900);assert.equal(records.length,2);
});
test('failed removal does not block another candidate',async()=>{
 records=[tab(10,1),tab(11,2),tab(12,3,{active:true})];failId=10;
 mock.alarms.onAlarm.emit({name:'tabquota-recheck'});await sleep(400);
 assert.deepEqual(records.map(t=>t.id),[10,12]);failId=null;
});
test('settings persistence, no unsafe clear or closure while disabled',async()=>{
 await call('save',{settings:{enabled:false,scope:'window',limit:1,domains:['example.net']}});
 records=[tab(20,1),tab(21,2,{active:true}),tab(22,3,{windowId:2,active:true})];
 mock.tabs.onCreated.emit(records[0]);await sleep(900);
 const s=await call('state');assert.equal(s.count,3);assert.equal(s.settings.scope,'window');assert.equal(s.settings.enabled,false);
 await call('clear');assert.equal((await call('state')).history.length,0);
});
