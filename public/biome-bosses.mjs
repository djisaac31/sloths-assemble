export const biomeBosses = [
  { name:'Rootback', health:24, damage:20, reward:85, color:'#baff70' },
  { name:'Mosshorn', health:38, damage:25, reward:135, color:'#53edd3' },
  { name:'Moonbark', health:56, damage:30, reward:200, color:'#cda3ff' },
  { name:'Summit Sentinel', health:78, damage:36, reward:300, color:'#ffd166' }
];
export function createBoss(level,campaignFight,chapter){
  const boss=campaignFight||biomeBosses[level];
  return {...boss, tier:level, x:boss.x??18.5+level*3,y:3.5,baseHealth:boss.health,maxHealth:boss.health,
    windup:1,attackAt:0,readyAt:0,boss:true,campaignChapter:campaignFight?chapter:null};
}
export function phase(b){
  return b.health<=b.maxHealth*.25?3:b.health<=b.maxHealth*.5?2:1;
}
const signature=['Root burst','Ridge quake','Moon snare','Solar ring'];
const advice={'Ridge quake':'Jump as the bar fills','Moon snare':'Move away from your marked spot','Solar ring':'Get inside 1.8 blocks','Root burst':'Retreat beyond 3.2 blocks'};
export function cue(b){
  return b.attackAt?b.attackName+' · '+(advice[b.attackName]||'Back away'):
    ['','Guarding','Enraged','Last stand'][phase(b)];
}
function wind(b,name,now,ms){
  b.attackName=name;
  b.duration=ms*b.windup;
  b.attackAt=now+b.duration;
}
export function tickBoss(b,world,now,jump=0){
  if(!b?.health)return 0;
  const distance=Math.hypot(b.x-world.x,b.y-world.y);
  const stage=phase(b),tier=b.tier??0;
  if(b.attackAt){
    if(now<b.attackAt)return 0;
    b.attackAt=0;
    const name=b.attackName;
    b.hitReach=({'Heavy slam':3.1,'Root burst':3.2,'Ridge quake':4.4,'Moon snare':5,'Solar ring':5})[name]??(2.55+tier*.16);
    let hit=distance<=b.hitReach;
    if(name==='Ridge quake')hit&&=jump<.12;
    if(name==='Moon snare')hit&&=Math.hypot(world.x-b.markX,world.y-b.markY)<1.65;
    if(name==='Solar ring')hit&&=distance>=1.8;
    if(stage>=2&&name==='Sweep')wind(b,'Follow-up strike',now,600-tier*30);
    else if(stage===3&&tier>=2&&name==='Follow-up strike')wind(b,'Heavy slam',now,880);
    else b.readyAt=now+1120-tier*105-(stage-1)*155;
    return hit?Math.ceil(b.damage*(name==='Heavy slam'?1.25:1)*(stage===3?1.12:1)):0;
  }
  if(distance>3.5+tier*.25||now<b.readyAt)return 0;
  b.attackCount=(b.attackCount??0)+1;
  const turn=b.attackCount%3;
  const name=turn===1?'Sweep':turn===0?'Heavy slam':signature[tier];
  b.markX=world.x;
  b.markY=world.y;
  wind(b,name,now,(turn===1?1080:turn===0?1450:1550)-tier*65-(stage-1)*95);
  return 0;
}

export function bossPixels(b){
  const c=b.color,t=b.tier??0;
  const shell=['#684230','#234b46','#45356b','#89381c'][t];
  const crest=[
    [[0,2,2,7,c],[2,4,3,2,c],[14,2,2,7,c],[11,4,3,2,c],[6,1,4,2,'#569348']],
    [[1,0,2,5,c],[3,3,2,3,c],[13,0,2,5,c],[11,3,2,3,c],[7,1,2,5,'#fffada']],
    [[0,4,2,8,c],[14,4,2,8,c],[2,1,2,4,c],[12,1,2,4,c],[6,0,4,2,c],[7,1,2,1,shell]],
    [[2,0,2,5,c],[12,0,2,5,c],[7,0,2,5,c],[3,3,10,2,c],[0,7,3,3,c],[13,7,3,3,c]]
  ][t];
  return [[2,7,12,8,shell],[3,3,10,8,shell],[0,9,3,5,shell],[13,9,3,5,shell],
    ...crest,[4,6,3,1,'#fffbe9'],[9,6,3,1,'#fffbe9'],[5,7,2,1,c],[9,7,2,1,c],
    [6,9,4,1,'#191622'],[4,11,8,1,c],[7,12,2,2,c],[2,14,4,2,'#25242a'],[10,14,4,2,'#25242a']];
}
