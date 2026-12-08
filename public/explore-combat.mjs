export const maxHealth = 100;
export const camp = { x: 3.5, y: 3.5, angle: 0 };
const aggressive = new Set([3, 5, 6, 7, 11, 14, 72, 76, 80, 81, 82, 84, 87]);
const defensive = new Set([2, 8, 12, 15, 64, 69, 73, 77, 78, 83, 85]);

export function temperament(kind) {
  return aggressive.has(kind) ? 'Aggressive' : defensive.has(kind) ? 'Defensive' : 'Peaceful';
}

export function wildAttack(world, sloths, now, visible) {
  for (const sloth of sloths) {
    if (world.tamed.includes(sloth.id) || Math.hypot(sloth.x - world.x, sloth.y - world.y) > 1.65 ||
        (!aggressive.has(sloth.kind) && !(defensive.has(sloth.kind) && sloth.hits)) || !visible(sloth)) {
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
