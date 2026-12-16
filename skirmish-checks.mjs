import test from 'node:test';
import assert from 'node:assert/strict';
import {startWorkers,harvest,revive} from './workers.js';

test('Three workers per team fund full recovery without resetting survivors',()=>{
 const room={startedAt:0,bases:[{side:0,x:7},{side:1,x:93}],units:[0,0,0,1].map((side,id)=>({side,id,hp:100,x:14,cooldowns:{}}))};
 startWorkers(room);
 assert.deepEqual(room.bases.map(b=>b.workers.length),[3,3]);
 room.units[0].hp=room.units[1].hp=0;
 room.units[2].hp=31;
 room.units[0].x=83;
 harvest(room,18000);
 assert.equal(revive(room,0),false);
 harvest(room,19400);
 assert.equal(revive(room,0),true);
 assert.deepEqual(room.units.map(u=>u.hp),[100,100,31,100]);
 assert.equal(room.units[0].x,14);
 assert.deepEqual(room.bases.map(b=>b.marshmallows),[0,45]);
 assert.equal(revive(room,1),false);
 assert.equal(room.bases[1].marshmallows,45);
});

test('Two players join, chat, patrol, attack, revive and win by siege',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval'],now:100000});
 const {battleApi}=await import('./battle-server.js');
 const advance = ms => { for(let i=0;i<ms;i+=100) t.mock.timers.tick(100); };
 let code;
 async function call(action,body={},id=1,expected=200){
  return battleApi({req:{method:'POST'},pathname:'/api/battle/'+action,session:{userId:id,username:'Player'+id},
   allowedOrigin:()=>true,readBody:()=>({code,...body}),readUsers:()=>[{id,worlds:[{id:'a',seed:1,rules:8,tamed:[0,1,2,3,4]}]}],
   sendJson:(_,status,data)=>{assert.equal(status,expected,data.error);return structuredClone(data)}});
 }
 code=(await call('host',{limit:2},1,201)).code;
 await call('join',{},2);
 assert.equal((await call('chat',{text:'hello'})).chat.length,1);
 const group = (...ids)=>ids.map(id=>({world:'a',id}));
 await call('squad',{groups:[group(0,1,2,3,4)]});
 assert.equal((await call('squad',{groups:[group(0)]},2)).phase,'battle');
 const order=(order,extra={})=>call('order',{order,unit:0,...extra});
 await order('patrol',{x:20,y:50});
 advance(1000);
 assert.equal((await order('stop')).units[0].goal,null);
 await order('attackMove',{x:90,y:50});
 advance(20500);
 await call('order',{order:'revive'},2,409);
 advance(6000);
 const state=await call('order',{order:'revive'},2);
 assert.equal(state.units[1].hp,100);
 assert.equal(state.bases[1].marshmallows,15);
 await order('siege',{target:1});
 advance(25000);
 const result=await call('join');
 assert.equal(result.phase,'finished');
 assert.equal(result.winner,'Player1');
 assert.equal(result.bases[1].hp,0);
});

import {construct,visible} from './workers.js';
test('Scout sight, buildings and permanent warrior losses',()=>{
  const room={startedAt:0,bases:[{side:0,x:7,y:50},{side:1,x:93,y:50}],units:[]};
  startWorkers(room);
  const foe={side:1,x:55,y:50};
  assert.equal(visible(room,0,foe),false);
  assert.equal(construct(room,0,'tower'),false);
  const b=room.bases[0];
  b.marshmallows=145;
  assert.equal(construct(room,0,'tower'),true);
  assert.equal(visible(room,0,foe),true);
  assert.equal(construct(room,0,'train',1),false);
  assert.equal(construct(room,0,'barracks'),true);
  assert.equal(construct(room,0,'barracks'),false);
  for(const type of [0,1,2]) assert.ok(construct(room,0,'train',type));
  assert.equal(b.marshmallows,0);
  assert.deepEqual(room.units.map(u=>u.damage),[5,7,9]);
  for(const u of room.units) u.hp=0;
  harvest(room,30000);
  assert.equal(revive(room,0),false);
  assert.equal(room.units.length,0);
  harvest(room,31000);
  assert.deepEqual(room.fallenWarriors.map(u=>u.id),[20,21,22]);
});
