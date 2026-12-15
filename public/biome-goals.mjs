export const seedSitesPerBiome = 6;
export const biomeGoals = [
  { title: 'Camp Forager', seeds: 2, rolls: 1, reward: 25 },
  { title: 'Moss Trail Scout', seeds: 3, rolls: 2, reward: 40 },
  { title: 'Moonlit Tracker', seeds: 4, rolls: 3, reward: 60 },
  { title: 'Summit Expedition', seeds: 5, rolls: 4, reward: 100 }
];

export function foundSeeds(world, level) {
  return world.seedsFound?.[level]?.length || 0;
}

export function challengeMet(world, level) {
  const goal = biomeGoals[level];
  return foundSeeds(world, level) >= goal.seeds && (world.rolls?.[level] || 0) >= goal.rolls;
}

export const seedsPerTreasureChest = 2;

export function openTreasureChest(world, level) {
  if (!biomeGoals[level] || world.openedTreasureChests?.includes(level)) return [];
  (world.openedTreasureChests ??= []).push(level);
  const items = [seedsPerTreasureChest + ' Garden Seeds'];
  if (!world.treasureMaps?.includes(level)) {
    (world.treasureMaps ??= []).push(level);
    items.push('Treasure Map');
  }
  return items;
}

export function seedBalance(world) {
  const found = (world.seedsFound || []).reduce((total, sites) => total + sites.length, 0);
  const planted = [world.garden, ...(world.garden?.pots || [])].filter(pot => pot?.seeded).length;
  return found + (world.openedTreasureChests?.length ?? 0) * seedsPerTreasureChest - planted;
}
