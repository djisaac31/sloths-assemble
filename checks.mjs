import test from 'node:test';
import assert from 'node:assert/strict';
import {trails,claimTrails} from './public/trails.mjs';
import {recipes,dish} from './public/kitchen.mjs';
import {shopOrder,prepareShop} from './public/shop-data.mjs';
import {levels,wildIds,packs,foods,slothKind} from './public/world-data.mjs';
import {createBoss,tickBoss} from './public/biome-bosses.mjs';
import {gardenStatus,harvestAllPots,offerFood} from './public/garden-data.mjs';
const world=()=>prepareShop({rules:8,tamed:[],coins:1000});
recipes.forEach(([a,n,b,m,out],item)=>test('Cook '+foods[out][0],()=>{
 const w=world(), order={type:'cook',item,quantity:2};
 w.food[a]=2*n; w.food[b]=2*m;
 assert.equal(dish(w.food,item).available,2);
 shopOrder(w,order);
 assert.equal(w.food[out],2);assert.equal(w.food[a]+w.food[b],0);
 assert.throws(()=>shopOrder(w,order));
}));
packs.forEach(([name,price,tiers],item)=>test(name,()=>{
 let start=0;
 for(const [,chance,ids] of tiers){
 for(const [index,id] of ids.entries()){
 const w=world(), rng=[(start+chance/2)/100,(index+.5)/ids.length];
 shopOrder(w,{type:'buy',item},()=>rng.shift());
 assert.equal(w.coins,1000-price);assert.equal(w.food[id],1);
 if(item===1)assert.doesNotMatch(foods[id][0],/Alfredo/);
 }
 start+=chance;
 }
 assert.ok(Math.abs(start-100)<.00001);
}));
levels.forEach(([name],level)=>{
 test(name+' trails',()=>{
 const w=world(), ids=[level], local=wildIds(level);
 w.tamed=local;
 w.sightings=Object.fromEntries(local.map(id=>[slothKind(w,id)*4+level,3]));
 w.seedsFound=[];w.seedsFound[level]=[0,1,2,3,4,5];
 w.rolls=[];w.rolls[level]=6;
 Object.assign(w,{bossWins:ids,campRewards:ids,rematchWins:ids,openedTreasureChests:ids});
 const tasks=trails(w).filter(t=>t.level===level);
 assert.equal(tasks.length,15);assert.ok(tasks.every(t=>t.ready));
 const all=tasks.map(t=>t.id);
 assert.equal(claimTrails(w,all),tasks.reduce((a,t)=>a+t.reward,0));
 assert.equal(claimTrails(JSON.parse(JSON.stringify(w)),all),0);
 });
 test(name+' dodge',()=>{const b=createBoss(level);tickBoss(b,b,10);assert.ok(b.attackAt);assert.equal(tickBoss(b,{x:1,y:1},b.attackAt),0)});
 test(name+' enraged',()=>{const b=createBoss(level);b.health=b.maxHealth/2;tickBoss(b,b,10);assert.equal(tickBoss(b,b,b.attackAt),b.damage);assert.equal(b.attackName,'Follow-up strike');assert.equal(tickBoss(b,b,b.attackAt),b.damage)});
 test(name+' heavy',()=>{const b=createBoss(level);b.attackCount=2;tickBoss(b,b,10);assert.ok(tickBoss(b,b,b.attackAt)>b.damage)});
});
for(const quantity of [-1,0,1.5,Infinity])test('Reject batch '+quantity,()=>{
 const w=world();w.food.fill(30);const copy=w.food.slice();assert.throws(()=>shopOrder(w,{type:'cook',item:0,quantity}));assert.deepEqual(w.food,copy);
});
test('Wallet ceiling',()=>{const w={...world(),coins:9999,bossWins:[0]};assert.equal(claimTrails(w,[7]),0);assert.ok(!w.trailClaims)});
test('Locked rewards',()=>assert.equal(claimTrails(world(),trails(world()).map(t=>t.id)),0));
test('Two pots',()=>{const w={...world(),garden:{nextAt:1,pots:[{nextAt:1}]}};assert.deepEqual(harvestAllPots(w,40000),[4,6]);assert.equal(gardenStatus(w,40000).ready,0)});
test('Tame once',()=>{const w=world();w.food[0]=2;assert.ok(offerFood(w,0,0,0).tamed);assert.equal(offerFood(w,0,0,0),null);assert.equal(w.food[0],1)});
test('Full dish slot',()=>{const w=world();w.food.fill(1000);assert.throws(()=>shopOrder(w,{type:'cook',item:0,quantity:1}))});
