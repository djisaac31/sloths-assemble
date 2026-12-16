import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoss,tickBoss,phase} from './public/biome-bosses.mjs';
import {campaignFights} from './public/campaign.mjs';
for(let i=0;i<4;i++){
 const b=createBoss(i);
 test(b.name+' progression',()=>{
   if(i){const before=createBoss(i-1);assert.ok(b.health>before.health && b.damage>before.damage)}
   assert.equal(phase(b),1);
 });
 for(const evade of [true,false])test(b.name+(evade?' special dodge':' special hit'),()=>{
   const foe={...b,attackCount:1};
   const player={x:b.x+2.3,y:b.y};
   tickBoss(foe,player,1);
   assert.equal(tickBoss(foe,player,foe.attackAt-1),0);
   if(evade)player.x=b.x+[3.6,2.3,4.2,1][i];
   assert.equal(tickBoss(foe,player,foe.attackAt,evade&&i===1?.4:0),evade?0:b.damage);
 });
 test(b.name+' last stand',()=>{
   const foe={...b,health:1};
   assert.equal(phase(foe),3);
   tickBoss(foe,b,1);
   assert.equal(tickBoss(foe,b,foe.attackAt),Math.ceil(b.damage*1.12));
   assert.equal(foe.attackName,'Follow-up strike');
   assert.ok(tickBoss(foe,b,foe.attackAt)>b.damage);
   if(i>=2){assert.equal(foe.attackName,'Heavy slam');assert.ok(tickBoss(foe,b,foe.attackAt)>b.damage)}
   assert.equal(foe.attackAt,0);
 });
}
test('Campaign finale',()=>assert.ok(campaignFights[9].health>createBoss(3).health));
