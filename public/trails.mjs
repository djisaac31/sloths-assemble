import {levels, wildIds, slothKind, rolledLevel, varieties} from './world-data.mjs?v=85';

export function trails(world) {
  return levels.flatMap(([area], level) => {
    const ids = wildIds(level);
    const local = world.tamed.filter(id => ids.includes(id) || rolledLevel(id) === level);
    const seen = new Set(local.map(id => slothKind(world,id)));
    let day = 0, night = 0;
    for (const [key, mask] of Object.entries(world.sightings || {})) {
      if (+key % levels.length !== level) continue;
      seen.add(Math.floor(+key / levels.length));
      if (mask & 1) day++;
      if (mask & 2) night++;
    }
    const has = key => Number(Boolean(world[key]?.includes(level)));
    const tasks = [
      ['Find all seed sites', world.seedsFound?.[level]?.length || 0, 6],
      ['Open the treasure chest', has('openedTreasureChests'), 1],
      ['Log daytime species', day, 3],
      ['Log nighttime species', night, 2],
      ['Tame local sloths', local.length, 4],
      ['Meet different species', seen.size, 8],
      ['Trigger wild spawns', world.rolls?.[level] || 0, 6],
      ['Beat the biome boss', has('bossWins'), 1],
      ['Finish the camp quest', has('campRewards'), 1],
      ['Win the boss rematch', has('rematchWins'), 1]
    ];
    const kinds = [...new Set(ids.map(id => slothKind({rules:8},id)))].slice(0,10);
    for(let i=0;i<5;i++){
      const pair = [kinds[i],kinds[i+5]];
      tasks.push(['Spot or tame ' + pair.map(k => varieties[k][0]).join(' + '),pair.filter(k=>seen.has(k)).length,2,pair.filter(k=>!seen.has(k)).map(k=>varieties[k][0])]);
    }
    return tasks.map(([label,count,goal,missing],i)=>{
      const id = level*15+i;
      return {id,area,level,label,count,goal,missing,ready:count>=goal,claimed:world.trailClaims?.includes(id) || false,reward:5+level*3+(i===9?25:i>=10?5:0)};
    });
  });
}

export function claimTrails(world,ids) {
  let earned=0;
  for(const task of trails(world)){
    if(!ids.includes(task.id)||task.claimed||!task.ready||world.coins+task.reward>10000) continue;
    (world.trailClaims ??= []).push(task.id);
    earned+=task.reward;
    world.coins+=task.reward;
  }
  return earned;
}
