export const difficulties = {
  story: { name: 'Story', detail: 'Lighter damage and slower bosses.', damage: .65, bossHealth: .75, windup: 1.3 },
  standard: { name: 'Standard', detail: 'The usual enemy strength and timing.', damage: 1, bossHealth: 1, windup: 1 },
  veteran: { name: 'Veteran', detail: 'Stronger enemies and faster boss attacks.', damage: 1.35, bossHealth: 1.3, windup: .78 }
};

export function difficultyFor(world) {
  return difficulties[world?.difficulty] ?? difficulties.standard;
}

export const campaignItems = {
  tonic: { name: 'Healing Tonic', detail: 'Restore 40 HP.' },
  tea: { name: 'Trail Tea', detail: 'Refill stamina.' },
  ward: { name: 'Bark Ward', detail: 'Halve incoming damage for 8 seconds.' }
};

const chapterItems = [
  { tonic: 2, tea: 1 }, { tea: 2 }, { tonic: 1, ward: 1 }, { tonic: 2, ward: 1 },
  { tonic: 2 }, { tea: 2, ward: 1 }, { tonic: 1, tea: 1, ward: 1 }, { tonic: 2, ward: 2 },
  { tonic: 2, tea: 2, ward: 1 }, { tonic: 3, tea: 2, ward: 3 }
];

export function rewardsForChapter(index) {
  return chapterItems[index] ?? {};
}

export function campaignItemCount(world, id) {
  const earned = (world.campaignChapters ?? []).reduce((total, index) => total + (chapterItems[index]?.[id] ?? 0), 0);
  return earned - (world.campaignItemSpends?.[id] ?? 0);
}

export function validateCampaignKit(world, chapterCount) {
  const { difficulty, campaignItemSpends, campaignScenes, campaignStory } = world;
  if (difficulty !== undefined && !Object.hasOwn(difficulties, difficulty)) return false;
  if (campaignStory !== undefined && typeof campaignStory !== 'boolean') return false;
  if (campaignScenes !== undefined && (!Array.isArray(campaignScenes) || new Set(campaignScenes).size !== campaignScenes.length ||
      campaignScenes.some(index => !Number.isInteger(index) || index < 0 || index > chapterCount ||
        index > (world.campaignChapters?.length ?? 0)))) return false;
  if (campaignItemSpends === undefined) return true;
  return campaignItemSpends && typeof campaignItemSpends === 'object' && !Array.isArray(campaignItemSpends) &&
    Object.entries(campaignItemSpends).every(([id, count]) => Object.hasOwn(campaignItems, id) &&
      Number.isInteger(count) && count >= 0 && campaignItemCount(world, id) >= 0);
}

export const campaignScenes = [
  ['The forest goes dark', 'At dusk, the last lights fade above Canopy Camp.', 'A tiny sloth waits at the foot of the trail. The first light begins here.'],
  ['Across the ridges', 'The camp beacon sends a beam through the trees.', 'High on the ridge, something answers. Follow the old trail into Mossy Heights.'],
  ['The waterfall at night', 'Moonlight reaches the stones beneath the falls.', 'Listen between the cascades. The journal needs a record of what comes out after dark.'],
  ['The summit wind', 'The Summit beacon stands above a sea of clouds.', 'Its keeper is still on watch. Find Dawnheart Melon before you face the Sentinel.'],
  ['A home worth keeping', 'Four lights shine together over the camp.', 'The journey continues. Your garden can feed the sloths who have come home with you.'],
  ['At the forge', 'A lantern swings above the Mossy Heights workbench.', 'Pack a sword for the watch ahead, and fit armour on a sloth before you leave.'],
  ['The other side of midnight', 'A call carries from deep in the waterfall grove.', 'Find Echo Persimmon and return with a record of the different sloths you saw at night.'],
  ['The warden wakes', 'A shadow rises over the Mossy Heights trail.', 'The Ridge Warden tests anyone who passes. Watch its wind-up and make each strike count.'],
  ['The longest climb', 'The path to the Summit is clear again.', 'Gather its last seeds and find the Sunstone Pear. The final watch is approaching.'],
  ['Before the dawn', 'A shape towers beyond the farthest beacon.', 'The Dawn Colossus has found the summit. You are the last keeper on the trail.'],
  ['The morning watch', 'Sunlight reaches the camp, and the four beacons burn together.', 'The trail is open. The canopy will remember its Beacon Guardian.']
];
