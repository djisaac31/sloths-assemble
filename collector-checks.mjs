import test from 'node:test';
import assert from 'node:assert/strict';
import {collectors,collectionSize} from './public/collectors.mjs';
test('Hybrid replaces parents and sales reduce count',()=>{
 assert.equal(collectionSize({tamed:[1,2,3,48],sold:[3],fusions:{48:[1,2]}}),1);
});
test('Totals, ties, privacy and empty accounts',()=>{
 const users=['Z','A','B'].map(username=>({username,worlds:[{tamed:[1]},{tamed:[1]}],secret:'private'}));
 users[2].worlds.pop();
 const {top}=collectors([...users,{username:'empty'}]);
 assert.deepEqual(top.map(r=>[r.name,r.value,r.rank]),[['A',2,1],['Z',2,1],['B',1,3]]);
 assert.ok(!JSON.stringify(top).includes('private'));
});
test('Personal rank outside top 50',()=>{
 const users=Array.from({length:51},(_,i)=>({id:String(i),username:String(i),worlds:[{tamed:Array.from({length:i+1},(_,n)=>n)}]}));
 const result=collectors(users,'0');
 assert.equal(result.me.rank,51);assert.equal(result.top.length,50);
});
