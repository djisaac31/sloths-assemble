import { levels, rolledLevel, varieties, wildIds, isWildId } from './world-data.mjs?v=49';
import { foundSeeds } from './biome-goals.mjs?v=47';
import { gardenPots, potLimit, potPrice } from './garden-data.mjs?v=56';

const quests = [
  ['First Harvest', 1, 1, 1, potPrice],
  ['Mossy Heights Forager', 2, 2, 1, 60],
  ['Moonlit Falls Naturalist', 2, 3, 2, 90],
  ['Summit Steward', 3, 5, 2, 120]
];

export function campQuest(world, level) {
  const [name, seeds, harvest, tames, coins] = quests[level];
  const residents = wildIds(level);
  const tamed = world.tamed.filter(id => isWildId(id) &&
    (residents.includes(id) || rolledLevel(id) === level)).length;
  const tasks = [
    [foundSeeds(world, level), seeds, 'Seeds found here'],
    [world.garden?.harvested ?? 0, harvest, 'Food harvested in the Garden'],
    [tamed, tames, 'Sloths tamed here']
  ];
  return {
    name, tasks, coins, ready: tasks.every(([count, goal]) => count >= goal),
    freePot: level === 0 && gardenPots(world).length < potLimit
  };
}

export function claimCampQuest(world, level) {
  const quest = campQuest(world, level);
  if (!quest.ready || world.campRewards?.includes(level)) return '';
  (world.campRewards ??= []).push(level);
  if (quest.freePot) {
    (world.garden.pots ??= []).push({ nextAt: null, cycle: 0 });
    return 'Quest complete. A free pot is ready in your Garden.';
  }
  const coins = Math.min(10000 - world.coins, quest.coins);
  world.coins += coins;
  return 'Quest complete. +' + coins + ' coins.';
}

export function recordSighting(world, kind) {
  const key = kind * levels.length + world.level;
  const period = world.night ? 2 : 1;
  const previous = world.sightings?.[key] ?? 0;
  if (previous & period) return false;
  (world.sightings ??= {})[key] = previous | period;
  return true;
}

export function sightings(world) {
  return Object.entries(world.sightings ?? {}).map(([key, period]) => ({
    name: varieties[Math.floor(key / levels.length)][0],
    habitat: levels[key % levels.length][0],
    time: ['Day', 'Night', 'Day and night'][period - 1]
  })).sort((a, b) => a.name.localeCompare(b.name) || a.habitat.localeCompare(b.habitat));
}
