export const biomeBosses = [
  { name: 'Rootback', health: 9, damage: 18, reward: 60, color: '#baff70' },
  { name: 'Mosshorn', health: 13, damage: 22, reward: 95, color: '#53edd3' },
  { name: 'Moonbark', health: 17, damage: 26, reward: 135, color: '#cda3ff' },
  { name: 'Summit Sentinel', health: 22, damage: 32, reward: 190, color: '#ffd166' }
];

export function createBoss(level, campaignFight, chapter) {
  const boss = campaignFight || biomeBosses[level];
  return { ...boss, x: boss.x ?? 18.5 + level * 3, y: 3.5, baseHealth: boss.health, maxHealth: boss.health, windup: 1,
    attackAt: 0, readyAt: 0, boss: true, campaignChapter: campaignFight ? chapter : null };
}

export function tickBoss(boss, world, now) {
  if (!boss || !boss.health) return 0;
  const distance = Math.hypot(boss.x - world.x, boss.y - world.y);
  if (boss.attackAt) {
    if (now < boss.attackAt) return 0;
    boss.attackAt = 0;
    const chained = boss.rematch && !boss.followUp && boss.health <= boss.maxHealth / 2;
    boss.followUp = Boolean(chained);
    if (chained) boss.attackAt = now + 580 * boss.windup;
    else boss.readyAt = now + (boss.health <= boss.maxHealth / 2 ? 850 : 1350);
    const reach = boss.rematch ? 2.4 : boss.campaignChapter === null ? 2.15 : 2.22;
    return distance <= reach ? boss.damage : 0;
  }
  if (distance <= 2.85 && now >= boss.readyAt) {
    boss.attackAt = now + (boss.health <= boss.maxHealth / 2 ? 650 : 1000) * boss.windup;
  }
  return 0;
}
