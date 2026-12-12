import { isWildId } from './world-data.mjs?v=49';

export const skillBranches = [
  { title: 'Haki', skills: [
    { id: 'canopy-haki', name: 'Canopy Haki', cost: 1, description: 'For 8 seconds, take less damage, hit harder and calm skittish sloths.' },
    { id: 'haki-mastery', name: 'Haki Mastery', cost: 3, description: 'Haki lasts 12 seconds and recharges faster.' }
  ] },
  { title: 'Trail', skills: [
    { id: 'trail-pace', name: 'Trail Pace', cost: 1, description: 'Walk 12% faster.' },
    { id: 'deep-breath', name: 'Deep Breath', cost: 3, description: 'Spend 30% less stamina while sprinting.' }
  ] },
  { title: 'Bond', skills: [
    { id: 'gentle-hand', name: 'Gentle Hand', cost: 1, description: 'Suitable food gives one extra trust.' },
    { id: 'forest-friend', name: 'Forest Friend', cost: 3, description: 'Suitable food gives two extra trust in total.' }
  ] },
  { title: 'Guard', skills: [
    { id: 'thick-bark', name: 'Thick Bark', cost: 2, description: 'Take 25% less damage from wild sloths.' },
    { id: 'steady-blade', name: 'Steady Blade', cost: 4, description: 'Recover 25% faster after swinging your sword.' }
  ] }
];

export { fruits } from './fruit-powers.mjs?v=68';

export function skillPoints(world) {
  const earned = (world.seedsFound || []).reduce((count, sites) => count + sites.length, 0) +
    world.tamed.filter(isWildId).length + (world.defeated?.length || 0) +
    (world.campRewards?.length || 0) + (world.fruits?.length || 0) + (world.bossWins?.length || 0) + (world.campaignBossWins?.length || 0);
  const spent = skillBranches.flatMap(branch => branch.skills).reduce((total, skill) =>
    total + (hasSkill(world, skill.id) ? skill.cost : 0), 0);
  return earned - spent;
}

export function hasSkill(world, id) {
  return world.skills?.includes(id) ?? false;
}

export function canUnlock(world, skill, previous) {
  return !hasSkill(world, skill.id) && (!previous || hasSkill(world, previous.id)) &&
    skillPoints(world) >= skill.cost;
}

export function validSkills(world) {
  if (world.skills === undefined) return true;
  if (!Array.isArray(world.skills) || new Set(world.skills).size !== world.skills.length) return false;
  const known = skillBranches.flatMap(branch => branch.skills);
  return world.skills.every(id => known.some(skill => skill.id === id)) &&
    skillBranches.every(branch => !hasSkill(world, branch.skills[1].id) || hasSkill(world, branch.skills[0].id)) &&
    skillPoints(world) >= 0;
}

export function conquerorTrial(world, level) {
  return [
    ['Unlock Haki Mastery', hasSkill(world, 'haki-mastery')],
    ['Defeat the biome boss', world.bossWins?.includes(level) ?? false],
    ['Find 5 seeds in this biome', (world.seedsFound?.[level]?.length || 0) >= 5],
    ['Claim this biome’s camp quest reward', world.campRewards?.includes(level) ?? false],
    ['Discover this biome’s rare fruit', world.fruits?.includes(level + 4) ?? false]
  ];
}
