import test from 'node:test';
import assert from 'node:assert/strict';
import {universe} from './universe.js';
test('Hub grants isolate profiles, reject stale writes and expire on logout',async()=>{
 const rows=new Map(),database={read:(k,d)=>rows.get(k)||d,update:(k,d,fn)=>{const v=rows.get(k)||d,r=fn(v);rows.set(k,v);return r}};
 const hub='https://stormy-tropic-czw3.here.now';
 const call=(action,token,body,origin=hub,id='A')=>universe({method:body?'POST':'GET',headers:{origin,authorization:'Bearer '+token}},{setHeader(){}},'/api/universe/'+action,{database,readBody:()=>body,allowedOrigin:()=>origin==='sloths',session:{userId:id,username:id},sendJson:(_,status,data)=>({status,...data})});
 const a=await call('connect',null,{},'sloths'),b=await call('connect',null,{},'sloths','B');
 assert.equal((await call('connect',null,{})).status,403);
 for(let i=1;i<=17;i++){
 const body={revision:0,data:{score:i}};
 assert.equal((await call(i,a.token,body)).revision,1);
 assert.equal((await call(i,a.token,body)).status,409);
 assert.equal((await call(i,a.token)).data.score,i);
 assert.equal((await call(i,b.token)).data,null);
 }
 await call('logout',a.token,{});
 assert.equal((await call(1,a.token)).status,401)
});
