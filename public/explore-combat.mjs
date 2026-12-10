import { encounterResolved, rarityOrder, varieties } from './world-data.mjs?v=43';

export const maxHealth = 100;
export const camp = { x: 3.5, y: 3.5, angle: 0 };
const aggressive = new Set([3, 5, 6, 7, 11, 14, 72, 76, 80, 81, 82, 84, 87]);
const defensive = new Set([2, 8, 12, 15, 64, 69, 73, 77, 78, 83, 85]);

export function temperament(kind) {
  return aggressive.has(kind) ? 'Aggressive' : defensive.has(kind) ? 'Defensive' : 'Peaceful';
}

export function runWildSloths(world, sloths, now, dt, blocked, visible) {
  for (const sloth of sloths) {
    sloth.running = false;
    if (encounterResolved(world, sloth.id)) continue;
    const dx = world.x - sloth.x;
    const dy = world.y - sloth.y;
    const distance = Math.hypot(dx, dy);
    const chase = aggressive.has(sloth.kind) && distance > 1.1 && distance < 5 && visible(sloth);
    const flee = !aggressive.has(sloth.kind) && now < sloth.fleeUntil;
    if ((!chase && !flee) || distance < .05) continue;

    const speed = flee ? -2.35 : 1.85;
    const stepX = dx / distance * speed * dt;
    const stepY = dy / distance * speed * dt;
    if (stepX && !blocked(sloth.x + stepX + Math.sign(stepX) * .16, sloth.y)) {
      sloth.x += stepX;
      sloth.running = true;
    }
    if (stepY && !blocked(sloth.x, sloth.y + stepY + Math.sign(stepY) * .16)) {
      sloth.y += stepY;
      sloth.running = true;
    }
  }
}

export function wildAttack(world, sloths, now, visible) {
  for (const sloth of sloths) {
    if (encounterResolved(world, sloth.id) || Math.hypot(sloth.x - world.x, sloth.y - world.y) > 1.65 ||
        (!aggressive.has(sloth.kind) && !(defensive.has(sloth.kind) && (sloth.hits || sloth.swordHits))) || !visible(sloth)) {
      sloth.attackAt = 0;
      continue;
    }
    if (!sloth.attackAt) sloth.attackAt = now + 650;
    if (now < sloth.attackAt) continue;
    sloth.attackAt = now + 1350;
    const damage = 7 + Math.min(sloth.kind, 9);
    world.health = Math.max(0, world.health - damage);
    if (world.health === 0) {
      Object.assign(world, camp, { health: maxHealth });
      for (const opponent of sloths) opponent.attackAt = 0;
      return { sloth, damage, respawned: true };
    }
    return { sloth, damage, respawned: false };
  }
  return null;
}


export function swordHealth(sloth) {
  const tier = rarityOrder.indexOf(varieties[sloth.kind][2]);
  const max = 2 + Math.floor(tier / 2);
  return { max, remaining: Math.max(0, max - (sloth.swordHits || 0)) };
}

export function swordStrike(world, sloth) {
  if (encounterResolved(world, sloth.id)) return null;
  const tier = rarityOrder.indexOf(varieties[sloth.kind][2]);
  sloth.swordHits = (sloth.swordHits || 0) + 1;
  const { remaining } = swordHealth(sloth);
  if (remaining) return { remaining };
  (world.defeated ??= []).push(sloth.id);
  if (world.trust) delete world.trust[sloth.id];
  const before = world.coins ?? world.tamed.length * 8;
  world.coins = Math.min(10000, before + 8 + tier * 4);
  return { remaining: 0, coins: world.coins - before };
}
