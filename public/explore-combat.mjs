import { encounterResolved, rarityOrder, varieties } from './world-data.mjs?v=49';

import { updateTreeClimb } from './tree-climbing.mjs?v=62';

export const maxHealth = 100;
export const camp = { x: 3.5, y: 3.5, angle: 0 };
const aggressive = new Set([3, 5, 6, 7, 11, 14, 72, 76, 80, 81, 82, 84, 87]);
const defensive = new Set([2, 8, 12, 15, 64, 69, 73, 77, 78, 83, 85]);

const nightSpecies = new Set(['Duskweaver', 'Moonglass', 'Nightlotus']);
const skittishSpecies = new Set(['Slothcorn', 'Driftwhisk', 'Opalwhisk', 'Frostfern', 'Moonglass', 'Nightlotus']);

export function nightOnly(kind) {
  return nightSpecies.has(varieties[kind][0]);
}

export function canEncounter(world, sloth) {
  return !encounterResolved(world, sloth.id) && (!nightOnly(sloth.kind) || world.night === true);
}

export function isSkittish(kind) {
  return skittishSpecies.has(varieties[kind][0]);
}

export function leaveTracks(world, sloths, now) {
  for (const sloth of sloths) {
    if (!canEncounter(world, sloth) || sloth.elevation > .08 || rarityOrder.indexOf(varieties[sloth.kind][2]) < 2) continue;
    const tracks = sloth.tracks ??= [];
    const last = tracks.at(-1);
    if (!last || (now - last.at >= 280 && Math.hypot(sloth.x - last.x, sloth.y - last.y) >= .35)) {
      tracks.push({ x: sloth.x, y: sloth.y, at: now });
      if (tracks.length > 10) tracks.shift();
    }
  }
}

export function temperament(kind) {
  return aggressive.has(kind) ? 'Aggressive' : defensive.has(kind) ? 'Defensive' : 'Peaceful';
}

export function runWildSloths(world, sloths, now, dt, blocked, visible, crouched = false) {
  for (const sloth of sloths) {
    sloth.running = false;
    if (!canEncounter(world, sloth)) continue;
    const dx = world.x - sloth.x;
    const dy = world.y - sloth.y;
    const distance = Math.hypot(dx, dy);
    const chase = aggressive.has(sloth.kind) && distance > 1.1 && distance < 5 && visible(sloth);
    const startled = !crouched && isSkittish(sloth.kind) && distance < 2.7 && visible(sloth);
    const flee = !aggressive.has(sloth.kind) && (startled || now < sloth.fleeUntil);
    if (updateTreeClimb(sloth, now, dt, blocked, !chase && !flee && !sloth.attackAt &&
      !sloth.hits && distance > 2.8 && distance < 15)) continue;
    if (distance < .05) continue;

    sloth.homeX ??= sloth.x;
    sloth.homeY ??= sloth.y;
    let heading = Math.atan2(dy, dx);
    let speed = flee ? -2.35 : 1.85;
    if (!chase && !flee) {
      // Pause for nearby players so the first encounter and feeding remain approachable.
      const clock = now + sloth.id * 713;
      if (distance < 2.6 || clock % 3100 > 1800) continue;
      const homeX = sloth.homeX - sloth.x, homeY = sloth.homeY - sloth.y;
      heading = Math.hypot(homeX, homeY) > 2.4
        ? Math.atan2(homeY, homeX) : sloth.id * 2.399 + Math.floor(clock / 3100) * 1.8;
      speed = .62;
    }
    const stepX = Math.cos(heading) * speed * dt;
    const stepY = Math.sin(heading) * speed * dt;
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

export function wildAttack(world, sloths, now, visible, damageScale = 1) {
  for (const sloth of sloths) {
    if (!canEncounter(world, sloth) || sloth.elevation > .08 || Math.hypot(sloth.x - world.x, sloth.y - world.y) > 1.65 ||
        (!aggressive.has(sloth.kind) && !(defensive.has(sloth.kind) && (sloth.hits || sloth.swordHits))) || !visible(sloth)) {
      sloth.attackAt = 0;
      continue;
    }
    if (!sloth.attackAt) sloth.attackAt = now + 650;
    if (now < sloth.attackAt) continue;
    sloth.attackAt = now + 1350;
    const damage = Math.max(1, Math.round((7 + Math.min(sloth.kind, 9)) * damageScale));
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

export function swordStrike(world, sloth, power = 1) {
  if (!canEncounter(world, sloth)) return null;
  const tier = rarityOrder.indexOf(varieties[sloth.kind][2]);
  sloth.swordHits = (sloth.swordHits || 0) + power;
  const { remaining } = swordHealth(sloth);
  if (remaining) return { remaining };
  (world.defeated ??= []).push(sloth.id);
  if (world.trust) delete world.trust[sloth.id];
  const before = world.coins ?? world.tamed.length * 8;
  world.coins = Math.min(10000, before + 8 + tier * 4);
  return { remaining: 0, coins: world.coins - before };
}
