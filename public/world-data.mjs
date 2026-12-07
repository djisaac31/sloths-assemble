export const guestKey = 'sloths-assemble-worlds-v1';
export const slothsPerWorld = 10;
const speciesAbilities = ['Fire Breath', 'Quick Dash', 'Guard', 'Healing Mist', 'Vine Snare', 'Rally', 'Crown Slam', 'Alfred’s Blessing'];
export const levels = [
  ['Canopy Camp', [0,0,0,0,0,0,0,1,1,1]],
  ['Mossy Heights', [0,0,0,1,1,1,1,2,2,3]],
  ['Moonlit Falls', [1,1,2,2,2,2,3,3,3,4]],
  ['Alfred’s Summit', [2,2,3,3,4,4,5,5,6,7]]
];
export const varieties = [
  ['Branchuff', '#98633d', 'Common', 12], ['Amberamble', '#d99938', 'Uncommon', 20],
  ['Mossmuzzle', '#668046', 'Rare', 32], ['Silversway', '#888d95', 'Epic', 48],
  ['Lunaloft', '#7465a7', 'Legendary', 75], ['Mythmoss', '#298e90', 'Mythical', 105],
  ['Crownclasp', '#bf536b', 'Supreme King', 145], ['Alfred', '#f7cb68', 'Alfred', 200]
];
export const foods = [
  ['Forest Berries', 1, 0], ['Canopy Crunch', 0, 2],
  ['Normal Fettuccine Alfredo', 2, 2], ['Speedy Fettuccine Alfredo', 5, 1],
  ['Super Fettuccine Alfredo', 2, 5], ['Ultra Fettuccine Alfredo', 4, 5],
  ['Supreme King Fettuccine Alfredo', 7, 7]
];
export const packs = [
  ['Forager Pack', 24, [0, 0]],
  ['Canopy Feast', 55, [0, 1, 1]],
  ['Fettuccine Alfredo Pack', 180, [2, 3, 4, 5, 6]]
];
export const armour = [
  ['Leafweave Vest', 2, 1], ['Barkplate', 0, 4], ['Silverwind Mail', 4, 3],
  ['Summit Crownplate', 5, 6]
];
export const armourPacks = [
  ['Woodland Armour Pack', 30, [0, 1]],
  ['Silverwind Armour Pack', 80, [1, 2]],
  ['Summit Armour Pack', 155, [2, 3]]
];

export function slothKind(world, id) {
  const level = Math.floor(id / slothsPerWorld);
  if (level === 0 && world.rules !== 2) return id % 5;
  return levels[level][1][id % slothsPerWorld];
}

export function unlockedLevel(world) {
  const forest = world.tamed.filter(id => id < 10).length;
  const heights = world.tamed.filter(id => id >= 10 && id < 20).length;
  const falls = world.tamed.filter(id => id >= 20 && id < 30).length;
  return forest < 4 ? 0 : heights < 5 ? 1 : falls < 6 ? 2 : 3;
}

export function slothStats(world, id) {
  const kind = slothKind(world, id);
  const [name, , rarity, value] = varieties[kind];
  const meals = world.meals?.[id] || [];
  const gear = armour[world.equipped?.[id]];
  return {
    name, rarity, value, ability: speciesAbilities[kind], evolution: meals.length, gear: gear?.[0] || 'None',
    speed: meals.reduce((sum, food) => sum + foods[food][1], 5 + kind + (gear?.[1] || 0)),
    strength: meals.reduce((sum, food) => sum + foods[food][2], 4 + kind * 2 + (gear?.[2] || 0))
  };
}

export function statsText(stats) {
  return stats.rarity + ' · Speed ' + stats.speed + ' · Strength ' + stats.strength +
    ' · Ability: ' + stats.ability + ' · Evolution ' + stats.evolution +
    ' · Armour: ' + stats.gear + ' · Sell value ' + stats.value + ' coins';
}

export async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The server is unavailable.');
  return data;
}

export async function loadWorlds() {
  const { user } = await api('/api/me');
  const worlds = user ? (await api('/api/worlds')).worlds : JSON.parse(localStorage.getItem(guestKey) || '[]');
  return { user, worlds };
}

export function countDefeats(world) {
  const ids = [...new Set(world.tamed)].filter(id => Number.isInteger(id) && id >= 0 && id < levels.length * slothsPerWorld);
  const counts = varieties.map(() => 0);
  for (const id of ids) counts[slothKind(world, id)]++;
  return { counts, total: ids.length };
}
