const cost = 45;
function startWorkers(room) {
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
  const fallen = room.units.filter(u => u.side === side && u.hp <= 0);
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
  if (room.difficulty && !room.units.some(u=>u.side===1 && u.hp>0)) revive(room,1);
}
module.exports = {startWorkers,harvest,revive};
