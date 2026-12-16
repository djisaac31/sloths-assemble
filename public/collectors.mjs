import { ownsSloth } from './world-data.mjs?v=85';

export function collectionSize(world) {
  return [...new Set(world.tamed)].filter(id => ownsSloth(world,id)).length;
}

export function collectors(users, viewerId) {
  const rows = users.map(user => ({
    name: user.username,
    value: (user.worlds || []).reduce((total, world) => total + collectionSize(world), 0),
    mine: Boolean(viewerId && viewerId === user.id)
  })).filter(row => row.value > 0).sort((a,b) => b.value - a.value || a.name.localeCompare(b.name));
  let rank = 0;
  rows.forEach((row,i) => {
    if (!i || row.value !== rows[i-1].value) rank = i+1;
    row.rank = rank;
  });
  return { top: rows.slice(0,50), me: rows.find(row=>row.mine) || null };
}
