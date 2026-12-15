import { encounterResolved, wildIds } from './world-data.mjs';

export const sanctuaryUpgrades = [
  { name: 'Leaf Hammock', cost: 35, activity: 'Napping in the hammock', pose: 'napping' },
  { name: 'Climbing Branch', cost: 50, activity: 'Climbing the new branch', pose: 'climbing' },
  { name: 'Feeding Station', cost: 65, activity: 'Visiting the feeding station', pose: 'roaming' }
];

export function rescueSite(level) {
  return { x: 14.5 + level * 4, y: 3.5 };
}

export function recruitRescue(world) {
  const level = world.level;
  if (world.rescues?.includes(level)) return null;
  const id = wildIds(level).find(id => !encounterResolved(world, id));
  if (id !== undefined) {
    world.tamed.push(id);
    delete world.trust?.[id];
  }
  (world.rescues ??= []).push(level);
  world.coins = Math.min(10000, world.coins + 30);
  return { id };
}

export function buySanctuaryUpgrade(world, index) {
  const upgrade = sanctuaryUpgrades[index];
  if (!upgrade || world.sanctuaryUpgrades?.includes(index) || world.coins < upgrade.cost) return false;
  world.coins -= upgrade.cost;
  (world.sanctuaryUpgrades ??= []).push(index);
  return true;
}

export function validCampActivities(world) {
  function validIds(list, max) {
    return list === undefined || (Array.isArray(list) && list.length <= max && new Set(list).size === list.length &&
      list.every(id => Number.isInteger(id) && id >= 0 && id < max));
  }
  return validIds(world.rescues, 4) && validIds(world.sanctuaryUpgrades, sanctuaryUpgrades.length);
}
