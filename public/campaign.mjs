import { foundSeeds } from './biome-goals.mjs?v=47';
import { levels, wildIds, isWildId, rolledLevel } from './world-data.mjs?v=74';

export const chapterBiome = [0, 1, 2, 3, 0, 1, 2, 1, 3, 3];
export const chapterTitles = [
  'The First Light', 'A Trail Through the Moss', 'Lights Below the Falls', 'Dawn at the Summit',
  'Seeds of Renewal', 'The Mossy Forge', 'Echoes After Dark', 'The Ridge Warden',
  'The Summit Expedition', 'The Last Watch'
];

const descriptions = [
  'The canopy beacons have gone dark. Plant the first seed, befriend a local sloth, and face Rootback to relight the camp beacon.',
  'The light from camp reaches the ridges. Follow the Mossy Heights map to a rare fruit and face Mosshorn at the end of the trail.',
  'The next beacon is visible after dark. Record a night sighting at Moonlit Falls before challenging Moonbark.',
  'A beacon overlooks the canopy. Use the Summit map and its seed clue to find Dawnheart Melon, then face the Summit Sentinel.',
  'The four beacons are lit, but the trails still need care. Return to Canopy Camp and help its garden take root.',
  'You’ll need better gear for the watch ahead. Bring a pack sword and armour to Mossy Heights, then gather more seeds.',
  'Echo Persimmon grows below the falls. Watch for two kinds of sloth after dark and train an advanced power.',
  'The Ridge Warden has appeared on the Mossy Heights trail. Watch its wind-up and step back before it strikes.',
  'Prepare for the last watch. Search the Summit for five seeds and bring back a Sunstone Pear.',
  'The Dawn Colossus has appeared beyond the Summit beacon. Defeat it to finish the campaign.'
];

const rewards = [45, 80, 120, 200, 85, 100, 140, 180, 190, 300];

export const campaignFights = {
  7: { name: 'Ridge Warden', health: 68, damage: 33, reward: 225, color: '#b0e297', x: 30.5 },
  9: { name: 'Dawn Colossus', health: 105, damage: 41, reward: 400, color: '#ffc571', x: 36.5 }
};

function nightSightings(world) {
  return Object.entries(world.sightings ?? {}).filter(([key, period]) =>
    Number(key) % levels.length === 2 && (period & 2) !== 0).length;
}

export function campaignGoals(world, level) {
  if (level === 4) return [[foundSeeds(world, 0) >= 3, 'Find three seeds in Canopy Camp'],
    [(world.garden?.harvested ?? 0) >= 5, 'Harvest five portions of food'],
    [Boolean(world.campRewards?.includes(0)), 'Claim the Canopy Camp quest reward']];
  if (level === 5) return [[Boolean(world.swords?.length), 'Collect a sword from a Battle Shop pack'],
    [Boolean((Array.isArray(world.armourBag) && world.armourBag.some(Boolean)) || Object.keys(world.equipped ?? {}).length), 'Collect sloth armour'],
    [foundSeeds(world, 1) >= 3, 'Find three seeds in Mossy Heights']];
  if (level === 6) return [[Boolean(world.fruits?.includes(6)), 'Find Echo Persimmon'],
    [nightSightings(world) >= 2, 'Record two different sloth species after dark in Moonlit Falls'],
    [Boolean(world.skills?.includes('haki-mastery') || Object.values(world.fruitMastery ?? {}).some(uses => uses >= 3)),
      'Unlock Haki Mastery or awaken a fruit power']];
  if (level === 8) return [[foundSeeds(world, 3) >= 5, 'Find five Summit seeds'],
    [Boolean(world.fruits?.includes(3)), 'Find Sunstone Pear']];
  if (campaignFights[level]) return [[Boolean(world.campaignBossWins?.includes(level)),
    'Defeat the ' + campaignFights[level].name]];
  const boss = [Boolean(world.bossWins?.includes(level)), [
    'Defeat Rootback', 'Defeat Mosshorn', 'Defeat Moonbark', 'Defeat the Summit Sentinel'
  ][level]];
  const map = [Boolean(world.treasureMaps?.includes(level)), 'Find the ' + levels[level][0] + ' treasure map'];
  if (level === 0) {
    const residents = wildIds(0);
    const tamed = world.tamed.some(id => isWildId(id) && (residents.includes(id) || rolledLevel(id) === 0));
    return [[(world.garden?.harvested ?? 0) >= 1, 'Harvest food in your Garden'],
      [tamed, 'Tame a wild sloth in Canopy Camp'], map, boss];
  }
  if (level === 1) return [map, [Boolean(world.fruits?.includes(5)), 'Find Glacier Pomegranate'], boss];
  if (level === 2) {
    return [map, [nightSightings(world) >= 1, 'Record a sloth sighting after dark in Moonlit Falls'], boss];
  }
  return [map, [foundSeeds(world, 3) >= 3, 'Find three Summit seeds'],
    [Boolean(world.fruits?.includes(7)), 'Find Dawnheart Melon'], boss];
}

export function campaignChapter(world, level) {
  const objectives = campaignGoals(world, level);
  return { title: chapterTitles[level], biome: chapterBiome[level], description: descriptions[level], objectives, reward: rewards[level],
    ready: objectives.every(([complete]) => complete) };
}

export function validCampaignProgress(world) {
  const chapters = world.campaignChapters === undefined ? [] : world.campaignChapters;
  if (!Array.isArray(chapters) || chapters.length > chapterTitles.length) return false;
  const wins = world.campaignBossWins;
  if (wins !== undefined &&
      (!Array.isArray(wins) || new Set(wins).size !== wins.length ||
      !wins.every(index => Number.isInteger(index) && Object.hasOwn(campaignFights, index) && index <= chapters.length))) return false;
  return chapters.every((index, position) => index === position && campaignChapter(world, index).ready);
}
