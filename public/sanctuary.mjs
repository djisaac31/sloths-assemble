import { foods, levels, ownsSloth, slothKind } from './world-data.mjs';
import { foundSeeds } from './biome-goals.mjs';

export const crests = ['Fern Crest', 'River Crest', 'Moon Crest', 'Sun Crest'];
const perks = ['spots nearby seeds', 'points toward treasure', 'picks up rare sloth tracks'];

export function companionProfile(world, id) {
  const role = slothKind(world, id) % perks.length;
  return { role, perk: perks[role], food: role % 2, bonded: world.sanctuaryBonds?.includes(id) ?? false };
}

export function feedCompanion(world, id) {
  if (!ownsSloth(world, id)) return false;
  const { food, bonded } = companionProfile(world, id);
  if (bonded || !(world.food?.[food] > 0) || !foods[food]) return false;
  world.food[food]--;
  (world.sanctuaryBonds ??= []).push(id);
  return true;
}

export function campContracts(world) {
  const nightSightings = Object.values(world.sightings ?? {}).filter(period => period & 2).length;
  return [
    { name: 'Night Watch', task: 'Log 3 night sightings', count: nightSightings, target: 3, reward: 45 },
    { name: 'Lost Supplies', task: 'Recover 2 treasure maps and find 3 seeds', count: Math.min(world.treasureMaps?.length ?? 0, 2) +
      Math.min(levels.reduce((sum, _, level) => sum + foundSeeds(world, level), 0), 3), target: 5, reward: 65 },
    { name: 'Bramble Duel', task: 'Land the finishing blow on a boss with Bramble Cutter', count: Number(world.brambleBossWin === true), target: 1, reward: 90 }
  ];
}

export function claimContract(world, index) {
  const contract = campContracts(world)[index];
  if (!contract || contract.count < contract.target || world.contractClaims?.includes(index)) return null;
  const coins = Math.min(10000 - world.coins, contract.reward);
  world.coins += coins;
  (world.contractClaims ??= []).push(index);
  return coins;
}

export function makeRematch(boss) {
  return { ...boss, name: boss.name + ' · Rematch', rematch: true, baseHealth: Math.ceil(boss.baseHealth * 1.65),
    damage: Math.ceil(boss.damage * 1.25), reward: 0 };
}

export function validSanctuary(world, chapterCount) {
  const validList = (list, check) => list === undefined ||
    (Array.isArray(list) && new Set(list).size === list.length && list.every(check));
  const hasCrest = index => Number.isInteger(index) && index >= 0 && index < crests.length;
  return (world.companion === undefined || world.tamed.includes(world.companion)) &&
    validList(world.sanctuaryBonds, id => world.tamed.includes(id)) &&
    (world.brambleBossWin === undefined || (world.brambleBossWin === true && world.swords?.includes(1) &&
      Boolean(world.bossWins?.length || world.campaignBossWins?.length || world.rematchWins?.length))) &&
    validList(world.rematchWins, index => hasCrest(index) && world.campaignChapters?.length === chapterCount) &&
    (world.sanctuaryCrest === undefined || world.rematchWins?.includes(world.sanctuaryCrest)) &&
    validList(world.contractClaims, index => {
      const contract = Number.isInteger(index) && campContracts(world)[index];
      return contract && contract.count >= contract.target;
    });
}
