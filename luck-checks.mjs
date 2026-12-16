import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBiomeMap,biomeSize} from './public/biome-map.mjs';
import {prepareShop,shopOrder} from './public/shop-data.mjs';
import {packs} from './public/world-data.mjs';
import {offerFood,harvestAllPots} from './public/garden-data.mjs';
import {campaignChapter} from './public/campaign.mjs';
import {readWorldBackup} from './public/world-backups.mjs';
import {assignFruit,fruits} from './public/fruit-powers.mjs';
import {createBoss,tickBoss} from './public/biome-bosses.mjs';
import {solve,start,slide,directions} from './public/glide.mjs';
import boards from './public/glide-boards.mjs';
import {nearbyClimbableTree} from './public/player-climb.mjs';

test('888 seeded game runs',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval'],now:100000});
 const {battleApi}=await import('./battle-server.js');
 const advance=ms=>{for(let i=0;i<ms;i+=100)t.mock.timers.tick(100)};
 for(let seed=1;seed<=888;seed++){
 try{
 let state=seed;
 const rng=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const pick=n=>Math.floor(rng()*n);
 const level=seed%4, size=biomeSize(level);
 const {seedTiles,spawnTiles,reachable,grid}=buildBiomeMap(pick(4294967296),level);
 assert.equal(grid.length,size);
 assert.ok(spawnTiles.length>0 && seedTiles.length>0);
 for(const [x,y] of [...seedTiles,...spawnTiles])assert.ok(reachable.has(y*size+x));
 assert.ok(nearbyClimbableTree({x:1.75,y:1.5},(x,y)=>x===2.5&&y===1.5?1:0));
 const w=prepareShop({id:'a'.repeat(36),name:'Seed '+seed,seed,x:3,y:3,angle:0,rules:7,tamed:[],coins:2000});
 const item=pick(packs.length);
 shopOrder(w,{type:'buy',item},rng);
 assert.equal(w.coins,2000-packs[item][1]);
 w.food[0]+=2;
 assert.ok(offerFood(w,0,0,0).tamed);
 assert.equal(offerFood(w,0,0,0),null);
 const backup=()=>readWorldBackup(new Blob([JSON.stringify({format:'sloths-assemble-worlds',version:1,worlds:[w]})]));
 assert.deepEqual((await backup())[0].tamed,[0]);
 w.garden={nextAt:1,cycle:pick(5),pots:[{nextAt:1,cycle:pick(5)}]};
 const now=40000+pick(50000);
 assert.equal(harvestAllPots(w,now).reduce((a,b)=>a+b),10);
 assert.ok(campaignChapter(w,seed%10).objectives.length);
 const fruit=pick(fruits.length); w.fruits=[fruit];
 assert.ok(assignFruit(w,fruit,seed%2?0:undefined));assert.ok(!assignFruit(w,fruit));
 const boss=createBoss(level);
 tickBoss(boss,boss,100);
 assert.ok(boss.attackAt>100);
 assert.equal(tickBoss(boss,{x:1,y:1},boss.attackAt),0);
 const [board,par]=boards[(seed*73)%1000],{path}=solve(board);
 assert.equal(path.length,par);
 assert.ok([...path].reduce((s,d)=>slide(board,s,directions[d]),start(board)).win);
 let code;
 const call=(action,body={},id=1)=>battleApi({req:{method:'POST'},pathname:'/api/battle/'+action,session:{userId:id,username:'P'+id},
 allowedOrigin:()=>true,readBody:()=>({code,...body}),readUsers:()=>[{id,worlds:[{id:'a',seed,rules:7,tamed:[0,1,2,3,4]}]}],
 sendJson:(_,status,data)=>{assert.ok(status<300,data.error);return data}});
 const ai=seed%2;
 code=(await call(ai?'practice':'host',{limit:1,difficulty:['easy','normal','hard'][seed%3]})).code;
 if(!ai)await call('join',{},2);
 const lineup=n=>({groups:[Array.from({length:n},(_,id)=>({world:'a',id}))]});
 await call('squad',lineup(3+pick(3)));
 if(!ai)await call('squad',lineup(1),2);
 await call('order',{order:'patrol',unit:0,x:pick(30),y:pick(100)});
 advance(14000+pick(8)*100);
 await call('order',{order:'barracks'});
 advance(18000);
 let game=await call('join');
 if(game.phase==='battle'){
 game=await call('order',{order:'train',type:pick(3)});
 for(const u of game.units.filter(u=>u.side===0&&u.hp>0))await call('order',{order:'siege',unit:u.id,target:1});
 advance(85000);
 game=await call('join');
 }
 assert.ok(game.bases.every(b=>b.hp>=0 && b.hp<=300));
 assert.equal(game.phase==='finished',game.bases.some(b=>b.hp===0));
 assert.ok(game.units.every(u=>u.hp>=0 && u.hp<=u.maxHp && u.x>=0 && u.x<=100 && u.y>=0 && u.y<=100));
 await call('leave');
 }catch(e){e.message='Seed '+seed+' '+e.message;throw e}
 }
});
