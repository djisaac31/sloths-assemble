import { foods, rarityOrder, varieties } from './world-data.mjs?v=33';

export const growthMs = 8000;
const harvestLimit = 5;
const foodLimit = 1000;

export function gardenStatus(world, now = Date.now()) {
  const nextAt = world.garden?.nextAt ?? now;
  const ready = Math.max(0, Math.min(harvestLimit, 1 + Math.floor((now - nextAt) / growthMs)));
  return { ready, wait: ready ? 0 : nextAt - now };
}

export function harvestGarden(world, now = Date.now()) {
  const { ready } = gardenStatus(world, now);
  const bag = foods.map((_, index) => world.food?.[index] ?? 0);
  const yields = [0, 0];
  let cycle = world.garden?.cycle ?? 0;
  let collected = 0;
  for (; collected < ready; collected++) {
    const item = cycle === 4 ? 1 : 0;
    if (bag[item] === foodLimit) break;
    bag[item]++;
    yields[item]++;
    cycle = (cycle + 1) % harvestLimit;
  }
  if (collected) {
    world.food = bag;
    const firstReadyAt = Math.max(world.garden?.nextAt ?? now, now - (harvestLimit - 1) * growthMs);
    world.garden = { nextAt: firstReadyAt + collected * growthMs, cycle };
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

export function offerFood(world, id, kind, item) {
  if (!foods[item] || !world.food?.[item] || world.tamed.includes(id)) return null;
  if (foodPower(item) < minimumFoodPower(kind)) return null;
  world.food[item]--;
  const progress = (world.trust?.[id] ?? 0) + foodPower(item);
  const needed = trustNeeded(kind);
  if (progress < needed) {
    (world.trust ??= {})[id] = progress;
    return { progress, needed, tamed: false };
  }
  if (world.trust) delete world.trust[id];
  world.tamed.push(id);
  return { progress: needed, needed, tamed: true };
}
