export const biomeBosses = [
  { name: 'Rootback', health: 14, damage: 18, reward: 60, color: '#baff70' },
  { name: 'Mosshorn', health: 19, damage: 22, reward: 95, color: '#53edd3' },
  { name: 'Moonbark', health: 24, damage: 26, reward: 135, color: '#cda3ff' },
  { name: 'Summit Sentinel', health: 30, damage: 32, reward: 190, color: '#ffd166' }
];

export function createBoss(level, campaignFight, chapter) {
  const boss = campaignFight || biomeBosses[level];
  return { ...boss, x: boss.x ?? 18.5 + level * 3, y: 3.5, baseHealth: boss.health, maxHealth: boss.health, windup: 1,
    attackAt: 0, readyAt: 0, boss: true, campaignChapter: campaignFight ? chapter : null };
}

export function tickBoss(boss, world, now) {
  if (!boss?.health) return 0;
  const distance = Math.hypot(boss.x - world.x, boss.y - world.y);
  const enraged = boss.health <= boss.maxHealth / 2;
  if (boss.attackAt) {
    if (now < boss.attackAt) return 0;
    boss.attackAt = 0;
    boss.hitReach = boss.attackName === 'Heavy slam' ? 3.05 : 2.4;
    const damage = boss.attackName === 'Heavy slam' ? Math.ceil(boss.damage * 1.25) : boss.damage;
    if (enraged && boss.attackName === 'Sweep') {
      boss.attackName = 'Follow-up strike';
      boss.attackAt = now + 560 * boss.windup;
    } else boss.readyAt = now + (enraged ? 720 : 1050);
    return distance <= boss.hitReach ? damage : 0;
  }
  if (distance <= 3.35 && now >= boss.readyAt) {
    boss.attackCount = (boss.attackCount ?? 0) + 1;
    const heavy = boss.attackCount % 3 === 0;
    boss.attackName = heavy ? 'Heavy slam' : 'Sweep';
    boss.attackAt = now + (heavy ? 1350 : enraged ? 730 : 980) * boss.windup;
  }
  return 0;
}
