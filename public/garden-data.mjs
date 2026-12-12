import { seedBalance } from './biome-goals.mjs?v=47';
import { foods, rarityOrder, varieties } from './world-data.mjs?v=49';

export const growthMs = 8000;
const harvestLimit = 5;
const foodLimit = 1000;

export const potPrice = 40;
export const potLimit = 5;

export function gardenPots(world) {
  return [world.garden, ...(world.garden?.pots || [])];
}

export function emptyPot(world, index) {
  const pot = gardenPots(world)[index];
  return pot ? pot.nextAt === null : index === 0 && world.rules >= 7;
}

export function plantGardenPot(world, index, now = Date.now()) {
  if (!Number.isInteger(index) || index < 0 || !emptyPot(world, index) || seedBalance(world) < 1) return false;
  const planted = { nextAt: now + growthMs, cycle: 0, seeded: true };
  if (index === 0) world.garden = { ...world.garden, ...planted };
  else world.garden.pots[index - 1] = planted;
  return true;
}

export function buyGardenPot(world, now = Date.now()) {
  const coins = world.coins ?? world.tamed.length * 8;
  if (gardenPots(world).length >= potLimit || coins < potPrice) return false;
  world.garden ??= { nextAt: world.rules >= 7 ? null : now, cycle: 0 };
  (world.garden.pots ??= []).push({ nextAt: null, cycle: 0 });
  world.coins = coins - potPrice;
  return true;
}

export function gardenStatus(world, now = Date.now(), index = 0) {
  if (emptyPot(world, index)) return { ready: 0, wait: 0 };
  const nextAt = gardenPots(world)[index]?.nextAt ?? now;
  const ready = Math.max(0, Math.min(harvestLimit, 1 + Math.floor((now - nextAt) / growthMs)));
  return { ready, wait: ready ? 0 : nextAt - now };
}

export function harvestGarden(world, now = Date.now(), index = 0) {
  const pots = gardenPots(world);
  const yields = [0, 0];
  if (!Number.isInteger(index) || index < 0 || index >= pots.length) return yields;
  const pot = pots[index];
  const { ready } = gardenStatus(world, now, index);
  const bag = foods.map((_, item) => world.food?.[item] ?? 0);
  let cycle = pot?.cycle ?? 0;
  let collected = 0;
  for (; collected < ready; collected++) {
    const item = index > 0 || cycle === 4 ? 1 : 0;
    if (bag[item] === foodLimit) break;
    bag[item]++;
    yields[item]++;
    cycle = (cycle + 1) % harvestLimit;
  }
  if (collected) {
    world.food = bag;
    const firstReadyAt = Math.max(pot?.nextAt ?? now, now - (harvestLimit - 1) * growthMs);
    const updated = { ...pot, nextAt: firstReadyAt + collected * growthMs, cycle };
    if (index === 0) world.garden = updated;
    else world.garden.pots[index - 1] = updated;
    world.garden.harvested = Math.min(5, (world.garden.harvested ?? 0) + collected);
  }
  return yields;
}

export function harvestAllPots(world, now = Date.now()) {
  const yields = [0, 0];
  for (const index of gardenPots(world).keys()) {
    const [berries, crunch] = harvestGarden(world, now, index);
    yields[0] += berries;
    yields[1] += crunch;
  }
  return yields;
}

export function foodPower(item) {
  return 2 + foods[item][1] + foods[item][2];
}

export function trustNeeded(kind) {
  return 3 + 2 * rarityOrder.indexOf(varieties[kind][2]);
}

const minimumFoodPowers = [3, 4, 6, 8, 9, 10, 12, 14, 15, 16, 19];

export function minimumFoodPower(kind) {
  return minimumFoodPowers[rarityOrder.indexOf(varieties[kind][2])];
}

export function offerFood(world, id, kind, item, extraTrust = 0) {
  if (!foods[item] || !world.food?.[item] || world.tamed.includes(id)) return null;
  if (foodPower(item) < minimumFoodPower(kind)) return null;
  world.food[item]--;
  const progress = (world.trust?.[id] ?? 0) + foodPower(item) + extraTrust;
  const needed = trustNeeded(kind);
  if (progress < needed) {
    (world.trust ??= {})[id] = progress;
    return { progress, needed, tamed: false };
  }
  if (world.trust) delete world.trust[id];
  world.tamed.push(id);
  return { progress: needed, needed, tamed: true };
}
