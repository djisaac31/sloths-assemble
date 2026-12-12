export const biomeBosses = [
  { name: 'Rootback', health: 9, damage: 18, reward: 60, color: '#baff70' },
  { name: 'Mosshorn', health: 13, damage: 22, reward: 95, color: '#53edd3' },
  { name: 'Moonbark', health: 17, damage: 26, reward: 135, color: '#cda3ff' },
  { name: 'Summit Sentinel', health: 22, damage: 32, reward: 190, color: '#ffd166' }
];

export function createBoss(level) {
  const boss = biomeBosses[level];
  return { ...boss, x: 18.5 + level * 3, y: 3.5, maxHealth: boss.health, attackAt: 0, readyAt: 0, boss: true };
}

export function tickBoss(boss, world, now) {
  if (!boss || !boss.health) return 0;
  const distance = Math.hypot(boss.x - world.x, boss.y - world.y);
  if (boss.attackAt) {
    if (now < boss.attackAt) return 0;
    boss.attackAt = 0;
    boss.readyAt = now + (boss.health <= boss.maxHealth / 2 ? 850 : 1350);
    return distance <= 2.15 ? boss.damage : 0;
  }
  if (distance <= 2.85 && now >= boss.readyAt) {
    boss.attackAt = now + (boss.health <= boss.maxHealth / 2 ? 650 : 1000);
  }
  return 0;
}
