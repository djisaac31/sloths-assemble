const cost = 45;
function startWorkers(room) {
  room.nextHire = 20;
  room.fallenWarriors = [];
  room.reserve = structuredClone(room.units);
  for (const base of room.bases) {
    base.marshmallows = 0;
    base.reviveCost = cost;
    base.patch = {x: base.side ? 76 : 24, y: 78};
    base.workers = [0,1,2].map(i => ({x:base.x,y:55+i*3,trips:0}));
  }
}
function revive(room, side) {
  const base = room.bases[side];
  if (base.marshmallows < cost) return false;
  const fallen = room.units.filter(u => u.side === side && !u.hired && u.hp <= 0 && !(u.readyAt > Date.now()));
  if (!fallen.length) return false;
  for (const unit of fallen) {
    const index = room.units.indexOf(unit);
    room.units[index] = structuredClone(room.reserve[index]);
  }
  base.marshmallows -= cost;
  return true;
}
function harvest(room, now) {
  for (const base of room.bases) {
    base.workers.forEach((worker,i) => {
      const cycle = Math.max(0,now-room.startedAt-i*650)/6000;
      const trips = Math.floor(cycle);
      base.marshmallows += (trips-worker.trips)*5;
      worker.trips = trips;
      worker.loaded = cycle-trips >= .5;
      const t = 1-Math.abs(2*(cycle-trips)-1);
      worker.x = base.x+(base.patch.x-base.x)*t;
      worker.y = 56+22*t+(i-1)*4;
    });
  }
  for (const {id,name,side,hired,hp} of room.units) {
    if (hired && hp<=0) room.fallenWarriors.push({id,name,side});
  }
  room.units = room.units.filter(u=>!u.hired || u.hp>0);
  if (room.difficulty && !room.units.some(u=>u.side===1 && u.hp>0)) revive(room,1);
}


const recruits = [
  {name:'Trail Scout',price:15,hp:55,damage:5,speed:14,art:7},
  {name:'Bark Warrior',price:25,hp:85,damage:7,speed:10,art:16},
  {name:'Sun Guard',price:40,hp:115,damage:9,speed:8,art:30}
];
function construct(room,side,order,type) {
  const b=room.bases[side];
  if(order==='train'){
    const spec=Number.isInteger(type) && recruits[type];
    const army=room.units.filter(u=>u.side===side && u.hired && u.hp>0);
    if(!b.barracks || !spec || army.length>=12 || b.marshmallows<spec.price) return false;
    b.marshmallows-=spec.price;
    const slot=Array.from({length:12},(_,i)=>i).find(i=>!army.some(u=>u.slot===i));
    room.units.push({...spec,side,slot,id:room.nextHire++,hired:true,count:1,members:[spec.name],
      x:(side?82:18)+(side?-1:1)*(slot%4)*5,y:14+Math.floor(slot/4)*8,
      maxHp:spec.hp,nextHit:0,abilities:[],cooldowns:{}});
    return true;
  }
  const price=order==='barracks'?30:order==='tower'?35:0;
  if(!price || b[order] || b.marshmallows<price) return false;
  b.marshmallows-=price;
  b[order]={x:side?100-(order==='tower'?32:11):order==='tower'?32:11,y:order==='tower'?49:19};
  return true;
}
function visible(room,side,u){
  const b=room.bases[side];
  return u.side===side || room.phase==='finished' ||
    [b,b.tower,...room.units.filter(v=>v.side===side && v.hp>0)].some(v=>v && Math.hypot(v.x-u.x,v.y-u.y)<= (v===b.tower?32:22));
}
module.exports = {startWorkers,harvest,revive,construct,visible,recruits};
