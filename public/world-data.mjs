import { fruits as powerFruits } from './fruit-powers.mjs?v=68';
import { challengeMet } from './biome-goals.mjs?v=47';

export const guestKey = 'sloths-assemble-worlds-v1';
export const slothsPerWorld = 10;
const speciesAbilities = ['Fire Breath', 'Quick Dash', 'Guard', 'Healing Mist', 'Vine Snare', 'Rally', 'Crown Slam', 'Alfred’s Blessing',
  'Healing Mist', 'Guard', 'Quick Dash', 'Fire Breath', 'Vine Snare', 'Rally', 'Crown Slam', 'Healing Mist',
  'Quick Dash', 'Fire Breath', 'Rally', 'Crown Slam', 'Healing Mist', 'Vine Snare', 'Guard',
  'Ultra Tempest', 'Frost Step', 'Bloom Guard', 'Isaac’s Rally',
  'Giulio’s Jet', 'Bob’s Brace', 'George’s Remedy', 'Cube Shift',
  'Acorn Cover', 'Root Dash', 'Pebble Burst', 'Lava Puff', 'Prism Ward',
  'Aurora Mend', 'Cloud Charge', 'Regal Roar', 'Twinbloom Shield',
  'Bark Brace', 'Pebble Pace', 'Soft Cover', 'Hazel Hustle', 'Dew Patch', 'Willow Step',
  'Slate Toss', 'Nectar Patch', 'Ash Burst', 'Thicket Ward', 'Prism Rush', 'Voltage Snap',
  'Dusk Chorus', 'Sunbeam Mend', 'Mist Ward', 'Starfall', 'Golden Edict', 'Regal Rush',
  'Glimmer Shield', 'Mirror Bloom',
  'Twig Tuck', 'Clover Poultice', 'Nutkin Skip', 'Maple Shell',
  'Reed Sprint', 'Bramble Salve', 'Creek Screen', 'Birch Flick',
  'Coral Spike', 'Opal Barrier', 'Rain Remedy', 'Quartz Glide',
  'Cinder Shower', 'Marsh Bastion', 'Frost Rush', 'Dawn Poultice',
  'Pulse Wave', 'Chromatic Veil', 'Zephyr Charge', 'Solstice Hymn',
  'Moonglass Remedy', 'Thunder Arc', 'Astral Flare', 'Lotus Sanctuary',
  'Forge Command', 'Sovereign Bulwark', 'Snowpetal Aura', 'Roseshard Volley'];
export const rarityOrder = ['Common', 'Uncommon', 'Rare', 'Epic', 'Ultra', 'Legendary', 'Mythical',
  'Supreme King', 'Elsa & Isabella', 'Isaac', 'Alfred'];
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
  ['Crownclasp', '#bf536b', 'Supreme King', 145], ['Alfred', '#f7cb68', 'Alfred', 200],
  ['Slothcorn', '#cda3d2', 'Rare', 38], ['Fernflop', '#77a159', 'Common', 14],
  ['Speedy Sloth', '#e7aa55', 'Uncommon', 25], ['Embernap', '#c95f45', 'Epic', 53],
  ['Driftwhisk', '#84a1bc', 'Rare', 39], ['Dewdoze', '#65ad89', 'Uncommon', 24],
  ['Cometclaw', '#697bd1', 'Mythical', 112], ['Sunloaf', '#f2bb64', 'Legendary', 81],
  ['Unisloth', '#dda0e1', 'Legendary', 90], ['Flarefern', '#ad834e', 'Mythical', 115],
  ['Stormdoze', '#6ba2c7', 'Supreme King', 150],
  ['Ashmuzzle', '#ad6548', 'Epic', 60], ['Glowdrift', '#9d8dcc', 'Legendary', 91],
  ['Thornwhisk', '#528767', 'Epic', 63], ['Solarclasp', '#de8352', 'Supreme King', 168],
  ['Ultraloft', '#a990f1', 'Ultra', 98], ['Elsa', '#8ccfe7', 'Elsa & Isabella', 175],
  ['Isabella', '#ef93c4', 'Elsa & Isabella', 175], ['Isaac', '#efa65f', 'Isaac', 190],
  ['Giulio', '#e77b51', 'Isaac', 190], ['Bob', '#b48f63', 'Isaac', 190],
  ['George', '#6fa989', 'Isaac', 190], ['Rubix Cube', '#70b3ed', 'Isaac', 190],
  ['Acornap', '#ab774a', 'Common', 17], ['Briskroot', '#8ba557', 'Uncommon', 28],
  ['Pebblepaws', '#839ca5', 'Rare', 46], ['Volcanap', '#d0654c', 'Epic', 72],
  ['Prismclaw', '#b699ff', 'Ultra', 96], ['Aurorasway', '#63a6b0', 'Legendary', 105],
  ['Nimbusnooze', '#a8bdd9', 'Mythical', 132], ['Regalroot', '#c17b70', 'Supreme King', 170],
  ['Twinbloom', '#e18eb2', 'Elsa & Isabella', 180],
  ['Barkbean', '#98734f', 'Common', 16], ['Pebblenap', '#a0988a', 'Common', 17], ['Puffleaf', '#a7b86f', 'Common', 18],
  ['Hazelzip', '#b48f47', 'Uncommon', 26], ['Dewwhisk', '#76b4a1', 'Uncommon', 28], ['Willowwink', '#7da46d', 'Uncommon', 29],
  ['Slateclaw', '#74869b', 'Rare', 43], ['Nectarfur', '#d2a75a', 'Rare', 44],
  ['Ashglider', '#bc624d', 'Epic', 68], ['Brambleback', '#8e9660', 'Epic', 71],
  ['Prismtail', '#a194e2', 'Ultra', 97], ['Voltwhisk', '#d8b867', 'Ultra', 100],
  ['Duskweaver', '#706c9c', 'Legendary', 103], ['Sunmender', '#e6a862', 'Legendary', 108],
  ['Mistoracle', '#90b5c3', 'Mythical', 129], ['Starspindle', '#8583bd', 'Mythical', 135],
  ['Goldmantle', '#d6a858', 'Supreme King', 165], ['Thronepounce', '#b9697e', 'Supreme King', 174],
  ['Glimmerbloom', '#c19ade', 'Elsa & Isabella', 179], ['Mirrormallow', '#a8d7e2', 'Elsa & Isabella', 184],
  ['Twigwhisk', '#aa7854', 'Common', 18],
  ['Cloverdoze', '#7eaa65', 'Common', 19],
  ['Nutkin Nap', '#b29262', 'Common', 20],
  ['Maplemuzzle', '#bb765e', 'Common', 21],
  ['Reedrunner', '#82a65b', 'Uncommon', 29],
  ['Bramblebean', '#8e6856', 'Uncommon', 30],
  ['Creekcurl', '#6eaaa1', 'Uncommon', 31],
  ['Birchblink', '#c4a982', 'Uncommon', 32],
  ['Coralclaw', '#e78284', 'Rare', 44],
  ['Opalwhisk', '#a7aecf', 'Rare', 45],
  ['Rainruff', '#6795b8', 'Rare', 46],
  ['Quartzstep', '#a6b0bd', 'Rare', 47],
  ['Cindercrest', '#cf604b', 'Epic', 69],
  ['Marshwarden', '#637f62', 'Epic', 70],
  ['Frostfern', '#91bcc9', 'Epic', 71],
  ['Dawnpetal', '#df966f', 'Epic', 72],
  ['Pulsepaws', '#ad8acc', 'Ultra', 98],
  ['Chromadoze', '#a2a3e1', 'Ultra', 99],
  ['Zephyrclaw', '#7ebfac', 'Ultra', 100],
  ['Solstice Sway', '#dda466', 'Legendary', 106],
  ['Moonglass', '#8c8abf', 'Legendary', 107],
  ['Thundermane', '#8a81a6', 'Legendary', 108],
  ['Astralruff', '#797dba', 'Mythical', 132],
  ['Nightlotus', '#8f709d', 'Mythical', 133],
  ['Crownforge', '#ba775a', 'Supreme King', 169],
  ['Sovereign Sprig', '#9d8a57', 'Supreme King', 170],
  ['Snowpetal', '#a6cde4', 'Elsa & Isabella', 181],
  ['Roseshard', '#d487aa', 'Elsa & Isabella', 182]
];
export const extraWildKinds = [8, 9, 10, 11, 12, 13, 14, 15];
const firstHybridId = 48;
export const fusionRecipes = [
  { id: 48, kind: 16, parents: [8, 10] },
  { id: 49, kind: 17, parents: [9, 11] },
  { id: 50, kind: 18, parents: [14, 13] },
  { id: 51, kind: 19, parents: [2, 11] },
  { id: 52, kind: 20, parents: [12, 4] },
  { id: 53, kind: 21, parents: [9, 12] },
  { id: 54, kind: 22, parents: [15, 6] }
];
const firstNewResident = firstHybridId + fusionRecipes.length;
const newResidentKinds = Array.from({ length: 37 }, (_, index) => 23 + index);
const newResidentsByLevel = [
  [63, 64, 72, 73, 74, 75],
  [65, 66, 76, 77, 78, 79, 80],
  [55, 67, 68, 81, 82, 83, 84, 85],
  [56, 57, 58, 59, 60, 61, 62, 69, 70, 71, 86, 87, 88, 89, 90, 91]
];
export const rollsPerBiome = 16;
const firstRollId = 100;
const firstAddedResident = firstRollId + levels.length * rollsPerBiome;
const firstAddedKind = 60;
const addedResidentsByLevel = [
  [60, 61, 62, 63, 64, 65, 66, 67],
  [68, 69, 70, 71, 72, 73],
  [74, 75, 76, 77, 78, 79, 80, 81],
  [82, 83, 84, 85, 86, 87]
];
export const wildCount = firstHybridId + newResidentKinds.length + varieties.length - firstAddedKind;
export const totalWildEncounters = wildCount + levels.length * rollsPerBiome;
export const spawnTables = [
  [[0, 4800], [9, 3000], [1, 1200], [8, 1000]],
  [[0, 3000], [10, 2600], [2, 2600], [11, 1800]],
  [[13, 2850], [12, 2500], [2, 2200], [3, 1700], [4, 750]],
  [[3, 3250], [15, 2400], [5, 1900], [14, 1500], [6, 945], [7, 5]]
];
const expandedSpawns = [
  spawnTables[0], spawnTables[1],
  [[13, 2600], [12, 2500], [2, 2200], [3, 1700], [4, 750], [23, 250]],
  [[3, 2800], [15, 2100], [23, 1800], [5, 1500], [14, 1000], [6, 400],
    [24, 150], [25, 150], [26, 19], [27, 19], [28, 19], [29, 19], [30, 19], [7, 5]]
];
const addedRolls = [
  [[31, 600], [32, 300]], [[33, 450], [34, 200]], [[35, 200], [36, 120]],
  [[37, 200], [38, 100], [39, 50]]
];
const currentSpawns = expandedSpawns.map((table, level) => [
  [table[0][0], table[0][1] - addedRolls[level].reduce((sum, entry) => sum + entry[1], 0)],
  ...table.slice(1), ...addedRolls[level]
]);
const addedRollWeights = [
  [225, 225, 225, 225, 100, 100, 100, 100],
  [120, 120, 120, 120, 70, 70],
  [65, 65, 50, 50, 50, 35, 35, 35],
  [16, 16, 10, 10, 8, 8]
];
const latestSpawns = currentSpawns.map((table, level) => [
  [table[0][0], table[0][1] - addedRollWeights[level].reduce((sum, weight) => sum + weight, 0)],
  ...table.slice(1),
  ...addedResidentsByLevel[level].map((kind, index) => [kind, addedRollWeights[level][index]])
]);

export function spawnOdds(level, rules) {
  return (rules >= 6 ? latestSpawns : rules >= 5 ? currentSpawns : rules === 4 ? expandedSpawns : spawnTables)[level];
}
const portalGoals = [['Uncommon', 4], ['Rare', 5], ['Epic', 6]];

export function isWildId(id) {
  return Number.isInteger(id) && ((id >= 0 && id < firstHybridId) ||
    (id >= firstNewResident && id < firstNewResident + newResidentKinds.length) ||
    (id >= firstRollId && id < firstAddedResident + varieties.length - firstAddedKind));
}

export function validSlothId(id) {
  return isWildId(id) || (Number.isInteger(id) && id >= firstHybridId && id < firstNewResident);
}

export function rollId(level, used) { return firstRollId + level * rollsPerBiome + used - 1; }

export function rolledLevel(id) { return Math.floor((id - firstRollId) / rollsPerBiome); }

export function worldHasRolled(world, id) {
  if (id < firstRollId || id >= firstAddedResident) return true;
  const level = rolledLevel(id);
  return id <= rollId(level, world.rolls?.[level] || 0);
}

export function spawnKind(level, roll, rules) {
  for (const [kind, weight] of spawnOdds(level, rules)) {
    if (roll < weight) return kind;
    roll -= weight;
  }
  throw new Error('Invalid encounter roll.');
}

export function encounterResolved(world, id) {
  return world.tamed.includes(id) || Boolean(world.defeated?.includes(id));
}

export function portalProgress(world, level) {
  const ids = [...wildIds(level), ...Array.from({ length: world.rolls?.[level] || 0 }, (_, index) => rollId(level, index + 1))];
  const captured = ids.filter(id => encounterResolved(world, id));
  const goal = portalGoals[level];
  if (!goal) return { count: captured.length, met: true };
  const [rarity, needed] = goal;
  const hasRarity = captured.some(id => varieties[slothKind(world, id)][2] === rarity);
  const met = captured.length >= needed && (!(world.rules >= 3) || hasRarity) &&
    (!(world.rules >= 7) || challengeMet(world, level));
  return { count: captured.length, needed, rarity, hasRarity, met };
}

export function wildIds(level) {
  return [...Array.from({ length: slothsPerWorld }, (_, index) => level * slothsPerWorld + index),
    40 + level * 2, 41 + level * 2,
    ...newResidentsByLevel[level],
    ...addedResidentsByLevel[level].map(kind => firstAddedResident + kind - firstAddedKind)];
}

export function ownsSloth(world, id) {
  return world.tamed.includes(id) && !world.sold?.includes(id) &&
    !Object.values(world.fusions || {}).some(parents => parents.includes(id));
}
export function exclusiveSquads(squads) {
  const assigned = new Set();
  return squads.flatMap(squad => {
    const members = squad.members.filter(id => !assigned.has(id));
    if (members.length < 2) return [];
    for (const id of members) assigned.add(id);
    return [{ ...squad, members }];
  });
}

export const foods = [
  ['Forest Berries', 1, 0], ['Canopy Crunch', 0, 2],
  ['Normal Fettuccine Alfredo', 2, 2], ['Speedy Fettuccine Alfredo', 5, 1],
  ['Super Fettuccine Alfredo', 2, 5], ['Ultra Fettuccine Alfredo', 4, 5],
  ['Supreme King Fettuccine Alfredo', 7, 7],
  ['Creamy Fettuccine Alfredo', 1, 3], ['Herb Fettuccine Alfredo', 3, 3],
  ['Roasted Garlic Fettuccine Alfredo', 4, 4], ['Turbo Fettuccine Alfredo', 7, 2],
  ['Golden Fettuccine Alfredo', 6, 6], ['Truffle Fettuccine Alfredo', 3, 9],
  ['Moonlit Fettuccine Alfredo', 8, 6], ['Starlight Fettuccine Alfredo', 6, 9],
  ['Royal Crown Fettuccine Alfredo', 10, 8], ['Alfred’s Signature Fettuccine Alfredo', 11, 11],
  ['Alfred’s Feast Fettuccine Alfredo', 8, 15],
  ['Canopy Trail Mix', 2, 2], ['Honeyfruit Mash', 1, 3],
  ['Swiftseed Bar', 5, 1], ['Wildflower Granola', 3, 3],
  ['Thunder Acorn Cake', 2, 5], ['Golden Orchard Tart', 4, 4],
  ['Pearleaf Bites', 2, 3], ['Appleblossom Crisp', 4, 2], ['Sunfruit Skewer', 5, 3],
  ['Moonberry Preserve', 4, 5], ['Starfruit Crumble', 6, 4], ['Midnight Nectar', 7, 5]
];
export const packs = [
  ['Forager Pack', 24, [['Common', 80, [0]], ['Uncommon', 20, [1]]]],
  ['Canopy Feast', 55, [['Common', 55, [18, 19]], ['Uncommon', 35, [20, 21]], ['Rare', 10, [22, 23]]]],
  ['Fettuccine Alfredo Pack', 180, [
    ['Common', 32.95, [2, 7]], ['Uncommon', 24, [3, 8]], ['Rare', 17, [4, 9]],
    ['Epic', 11, [5, 10]], ['Legendary', 7, [11, 12]], ['Mythical', 5, [13, 14]],
    ['Supreme King', 3, [6, 15]], ['Alfred', .05, [16, 17]]
  ]],
  ['Orchard Basket', 70, [['Common', 50, [24]], ['Uncommon', 35, [25]], ['Rare', 15, [26]]]],
  ['Moonlit Picnic', 125, [['Rare', 60, [27]], ['Epic', 30, [28]], ['Legendary', 10, [29]]]],
  ...[
    ['Berry Satchel',32,0,18,24],['Honey Basket',42,1,19,21],
    ['Trail Runner',65,18,20,26],['Flower Market',68,19,21,22],
    ['Baker’s Box',85,25,22,23],['Orchard Gold',105,24,26,28],
    ['Dusk Picnic',120,23,27,29],['Starlit Harvest',155,26,28,29],
    ['Garlic Bistro',160,8,9,12],['Royal Kitchen',260,10,11,15]
  ].map(([name,price,a,b,c])=>[name,price,[['Common',60,[a]],['Rare',32,[b]],['Epic',8,[c]]]])
];
export const armour = [
  ['Leafweave Vest', 2, 1], ['Barkplate', 0, 4], ['Silverwind Mail', 4, 3],
  ['Summit Crownplate', 5, 6],
  ['Fernrunner Mantle', 7, 1], ['Basalt Guard', 0, 9],
  ['Moonlace Mail', 6, 5], ['Dawnforged Plate', 3, 10]
];
export const armourPacks = [
  ['Woodland Armour Pack', 30, [0, 1]],
  ['Silverwind Armour Pack', 80, [1, 2]],
  ['Summit Armour Pack', 155, [2, 3]],
  ['Cavern Armour Pack', 110, [4, 5]],
  ['Dawn Armour Pack', 205, [6, 7]]
];

export function slothKind(world, id) {
  if (id >= firstAddedResident) return firstAddedKind + id - firstAddedResident;
  if (id >= firstRollId) {
    let hash = (world.seed ^ Math.imul(id, 0x9e3779b1)) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
    return spawnKind(rolledLevel(id), Math.floor(((hash ^ (hash >>> 16)) >>> 0) * 10_000 / 0x100000000), world.rules);
  }
  if (id >= firstNewResident) return newResidentKinds[id - firstNewResident];
  if (id >= firstHybridId) return fusionRecipes[id - firstHybridId].kind;
  if (id >= 40) return extraWildKinds[id - 40];
  const level = Math.floor(id / slothsPerWorld);
  if (level === 0 && world.rules === undefined) return id % 5;
  return levels[level][1][id % slothsPerWorld];
}

export function unlockedLevel(world) {
  const locked = portalGoals.findIndex((_, level) => !portalProgress(world, level).met);
  const explorationLevel = locked === -1 ? levels.length - 1 : locked;
  const campaignLevel = Array.isArray(world.campaignChapters) ?
    Math.min(levels.length - 1, world.campaignChapters.length) : 0;
  return Math.max(explorationLevel, campaignLevel);
}

export function slothStats(world, id) {
  const kind = slothKind(world, id);
  const [name, , rarity, value] = varieties[kind];
  const meals = world.meals?.[id] || [];
  const gear = armour[world.equipped?.[id]];
  const fruit = powerFruits[world.slothFruits?.[id]];
  const tier = rarityOrder.indexOf(rarity);
  const baseSpeed = kind >= 40 ? 5 + tier * 2 + kind % 3 : 5 + kind;
  const baseStrength = kind >= 40 ? 4 + tier * 4 + kind % 3 : 4 + kind * 2;
  return {
    name, rarity, value, ability: speciesAbilities[kind], fruit: fruit?.name, evolution: meals.length, gear: gear?.[0] || 'None',
    speed: Math.max(1, meals.reduce((sum, food) => sum + foods[food][1], baseSpeed + (gear?.[1] || 0) + (fruit?.speed || 0))),
    strength: Math.max(1, meals.reduce((sum, food) => sum + foods[food][2], baseStrength + (gear?.[2] || 0) + (fruit?.strength || 0)))
  };
}

export function wildHitsToTame(kind) {
  return kind < 40 ? 3 + kind : 3 + rarityOrder.indexOf(varieties[kind][2]);
}

export function statsText(stats) {
  return stats.rarity + ' · Speed ' + stats.speed + ' · Strength ' + stats.strength +
    ' · Ability: ' + stats.ability + ' · Evolution ' + stats.evolution +
    (stats.fruit ? ' · Fruit: ' + stats.fruit : '') + ' · Armour: ' + stats.gear + ' · Sell value ' + stats.value + ' coins';
}

export async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The server is unavailable.');
  return data;
}

export async function loadWorlds() {
  const { user } = await api('/api/me', { signal: AbortSignal.timeout(3000) }).catch(() => ({ user: null }));
  const worlds = user ? (await api('/api/worlds')).worlds : JSON.parse(localStorage.getItem(guestKey) || '[]');
  for (const world of worlds) if (world.squads) world.squads = exclusiveSquads(world.squads);
  return { user, worlds };
}

export function countDefeats(world) {
  const ids = [...new Set(world.tamed)].filter(isWildId);
  const counts = varieties.map(() => 0);
  for (const id of ids) counts[slothKind(world, id)]++;
  return { counts, total: ids.length };
}

export function battleRoster(world) {
  const squads = exclusiveSquads((world.squads || []).filter(squad =>
    squad.members.every(id => ownsSloth(world, id))));
  const assigned = new Set(squads.flatMap(squad => squad.members));
  const singles = world.tamed.filter(id => ownsSloth(world, id) && !assigned.has(id));
  return { squads, singles };
}

export function intactSquads(worlds, picks) {
  return worlds.every(world => {
    const ids = new Set(picks.filter(p => p.world === world.id).map(p => p.id));
    if (!ids.size) return true;
    return battleRoster(world).squads.every(({ members }) =>
      !members.some(id => ids.has(id)) ||
      (picks.length === members.length && members.every(id => ids.has(id))));
  });
}
