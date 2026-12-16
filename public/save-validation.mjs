import { validCampActivities } from './camp-activities.mjs';
import { validSanctuary } from './sanctuary.mjs';

function uniqueSquadMembers(squads) {
  const members = squads.flatMap(squad => squad.members);
  return new Set(members).size === members.length;
}

function validPot(pot) {
  return pot && (pot.nextAt === null || Number.isSafeInteger(pot.nextAt)) &&
    Number.isInteger(pot.cycle) && pot.cycle >= 0 && pot.cycle < 5 &&
    (pot.seeded === undefined || (pot.seeded === true && pot.nextAt !== null));
}

function validBiomeList(list, count) {
  return Array.isArray(list) && list.length <= count && new Set(list).size === list.length &&
    list.every(level => Number.isInteger(level) && level >= 0 && level < count);
}

export function validWorld(world, catalogue, garden, maps, goals, skills, powers, blades, story, kit) {
  const capacity = catalogue.totalWildEncounters + catalogue.fusionRecipes.length;
  return world && typeof world.id === 'string' && /^[a-f0-9-]{36}$/.test(world.id) &&
    typeof world.name === 'string' && world.name.trim().length > 0 && world.name.length <= 32 &&
    Number.isInteger(world.seed) && world.seed >= 0 && world.seed <= 0xffffffff &&
    [world.x, world.y].every(value => Number.isFinite(value) && value >= 1 && value < maps.biomeSize(world.level ?? 0) - 1) &&
    Number.isFinite(world.angle) && (world.health === undefined ||
      (Number.isInteger(world.health) && world.health >= 1 && world.health <= 100)) &&
    (world.glideStars === undefined || (typeof world.glideStars === 'string' && /^[0-3]{0,1000}$/.test(world.glideStars))) &&
    (world.trailClaims === undefined || validBiomeList(world.trailClaims,60)) &&
    Array.isArray(world.tamed) && world.tamed.length <= capacity &&
    new Set(world.tamed).size === world.tamed.length &&
    (world.rolls === undefined || (Array.isArray(world.rolls) && world.rolls.length === catalogue.levels.length &&
      world.rolls.every(used => Number.isInteger(used) && used >= 0 && used <= catalogue.rollsPerBiome))) &&
    world.tamed.every(id => catalogue.validSlothId(id) && catalogue.worldHasRolled(world, id)) &&
    (world.defeated === undefined || (Array.isArray(world.defeated) &&
      world.defeated.length <= catalogue.totalWildEncounters && new Set(world.defeated).size === world.defeated.length &&
      world.defeated.every(id => catalogue.isWildId(id) && catalogue.worldHasRolled(world, id) && !world.tamed.includes(id)))) &&
    (world.night === undefined || typeof world.night === 'boolean') &&
    (world.rules === undefined || [2, 3, 4, 5, 6, 7].includes(world.rules)) &&
    (world.level === undefined || (Number.isInteger(world.level) && world.level >= 0 && world.level <= 3)) &&
    (world.coins === undefined || (Number.isInteger(world.coins) && world.coins >= 0 && world.coins <= 10000)) &&
    (!(world.rules >= 3) || (world.level ?? 0) <= catalogue.unlockedLevel(world)) &&
    (world.sold === undefined || (Array.isArray(world.sold) && world.sold.length <= capacity &&
      new Set(world.sold).size === world.sold.length && world.sold.every(id => world.tamed.includes(id)))) &&
    (world.seedsFound === undefined || (Array.isArray(world.seedsFound) && world.seedsFound.length === catalogue.levels.length &&
      world.seedsFound.every(sites => Array.isArray(sites) && sites.length <= goals.seedSitesPerBiome &&
        new Set(sites).size === sites.length &&
        sites.every(id => Number.isInteger(id) && id >= 0 && id < goals.seedSitesPerBiome)))) &&
    (world.challengeRewards === undefined || (Array.isArray(world.challengeRewards) &&
      new Set(world.challengeRewards).size === world.challengeRewards.length &&
      world.challengeRewards.every(level => Number.isInteger(level) && level >= 0 && level < catalogue.levels.length &&
        goals.challengeMet(world, level)))) &&
    (world.campRewards === undefined || validBiomeList(world.campRewards, catalogue.levels.length)) &&
    (world.shortcuts === undefined || validBiomeList(world.shortcuts, catalogue.levels.length)) &&
    (world.openedTreasureChests === undefined || (validBiomeList(world.openedTreasureChests, catalogue.levels.length) &&
      world.openedTreasureChests.every(level => world.treasureMaps?.includes(level)))) &&
    (world.treasureMaps === undefined || (validBiomeList(world.treasureMaps, catalogue.levels.length) &&
      world.treasureMaps.every(level => level <= catalogue.unlockedLevel(world)))) &&
    (world.bossWins === undefined || (validBiomeList(world.bossWins, catalogue.levels.length) &&
      world.bossWins.every(level => level <= catalogue.unlockedLevel(world)))) &&
    (world.swords === undefined || (validBiomeList(world.swords, blades.swords.length) && !world.swords.includes(0))) &&
    (world.sword === undefined || world.sword === 0 || (Number.isInteger(world.sword) && world.swords?.includes(world.sword))) &&
    (world.tutorial === undefined || typeof world.tutorial === 'boolean') &&
    (world.tutorialReward === undefined || (world.tutorialReward === true && world.tutorial && world.tamed.length > 0)) &&
    (world.fruits === undefined || (validBiomeList(world.fruits, skills.fruits.length) &&
      world.fruits.every(index => powers.fruitLevel(index) <= catalogue.unlockedLevel(world)))) &&
    (world.equippedFruit === undefined || (Number.isInteger(world.equippedFruit) &&
      world.fruits?.includes(world.equippedFruit))) &&
    (world.eatenFruits === undefined || (validBiomeList(world.eatenFruits, powers.fruits.length) &&
      world.eatenFruits.every(index => world.fruits?.includes(index)))) &&
    (world.fruitMastery === undefined || (world.fruitMastery && typeof world.fruitMastery === 'object' &&
      !Array.isArray(world.fruitMastery) && Object.entries(world.fruitMastery).every(([key, uses]) =>
        String(Number(key)) === key && world.eatenFruits?.includes(Number(key)) && [1,2,3,4,5,6,7,8].includes(uses)))) &&
    (world.slothFruits === undefined || (world.slothFruits && typeof world.slothFruits === 'object' &&
      !Array.isArray(world.slothFruits) && new Set(Object.values(world.slothFruits)).size === Object.keys(world.slothFruits).length &&
      Object.entries(world.slothFruits).every(([id, index]) => String(Number(id)) === id && world.tamed.includes(Number(id)) &&
        world.fruits?.includes(index) && !world.eatenFruits?.includes(index) && world.equippedFruit !== index))) &&
    (world.fruitReadyAt === undefined || (Number.isSafeInteger(world.fruitReadyAt) &&
      world.fruitReadyAt >= 0 && world.fruitReadyAt <= Date.now() + 30000)) &&
    (world.conquerorTrials === undefined || (validBiomeList(world.conquerorTrials, catalogue.levels.length) &&
      world.conquerorTrials.every(level => skills.conquerorTrial(world, level).every(([, complete]) => complete)))) &&
    (world.conquerorReadyAt === undefined || (Number.isSafeInteger(world.conquerorReadyAt) &&
      world.conquerorReadyAt >= 0 && world.conquerorReadyAt <= Date.now() + 120000)) &&
    skills.validSkills(world) &&
    (world.sightings === undefined || (world.sightings && typeof world.sightings === 'object' &&
      !Array.isArray(world.sightings) && Object.entries(world.sightings).every(([key, period]) =>
        /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < catalogue.varieties.length * catalogue.levels.length &&
        [1, 2, 3].includes(period)))) &&
    (world.garden === undefined || (validPot(world.garden) &&
      (world.garden.harvested === undefined || (Number.isInteger(world.garden.harvested) &&
        world.garden.harvested >= 1 && world.garden.harvested <= 5)) &&
      (world.garden.pots === undefined || (Array.isArray(world.garden.pots) && world.garden.pots.length < garden.potLimit &&
        world.garden.pots.every(validPot))) && goals.seedBalance(world) >= 0)) &&
    story.validCampaignProgress(world) && kit.validateCampaignKit(world, story.chapterTitles.length) &&
    validSanctuary(world, story.chapterTitles.length) && validCampActivities(world) &&
    (world.trust === undefined || (world.trust && typeof world.trust === 'object' && !Array.isArray(world.trust) &&
      Object.entries(world.trust).every(([key, progress]) => {
        const id = Number(key);
        return String(id) === key && catalogue.isWildId(id) && catalogue.worldHasRolled(world, id) &&
          !catalogue.encounterResolved(world, id) && Number.isInteger(progress) && progress > 0 &&
          progress < garden.trustNeeded(catalogue.slothKind(world, id));
      }))) &&
    (world.food === undefined || (Array.isArray(world.food) && [7, 18, 24, catalogue.foods.length].includes(world.food.length) &&
      world.food.every(count => Number.isInteger(count) && count >= 0 && count <= 1000))) &&
    (world.armourBag === undefined || (Array.isArray(world.armourBag) && [4, catalogue.armour.length].includes(world.armourBag.length) &&
      world.armourBag.every(count => Number.isInteger(count) && count >= 0 && count <= 1000))) &&
    (world.equipped === undefined || (world.equipped && typeof world.equipped === 'object' && !Array.isArray(world.equipped) &&
      Object.entries(world.equipped).every(([id, gear]) => /^(0|[1-9][0-9]*)$/.test(id) &&
        world.tamed.includes(Number(id)) && !world.sold?.includes(Number(id)) &&
        Number.isInteger(gear) && gear >= 0 && gear < catalogue.armour.length))) &&
    (world.meals === undefined || (world.meals && typeof world.meals === 'object' && !Array.isArray(world.meals) &&
      Object.entries(world.meals).every(([id, items]) => /^(0|[1-9][0-9]*)$/.test(id) &&
        world.tamed.includes(Number(id)) && Array.isArray(items) && items.length <= 20 &&
        items.every(item => Number.isInteger(item) && item >= 0 && item < catalogue.foods.length)))) &&
    (world.squads === undefined || (Array.isArray(world.squads) && world.squads.length <= 10 &&
      world.squads.every(squad => squad && typeof squad.id === 'string' && /^[a-f0-9-]{36}$/.test(squad.id) &&
        typeof squad.name === 'string' && squad.name.trim().length > 0 && squad.name.length <= 32 &&
        Array.isArray(squad.members) && squad.members.length >= 2 && squad.members.length <= 10 &&
        new Set(squad.members).size === squad.members.length &&
        squad.members.every(id => world.tamed.includes(id) && !world.sold?.includes(id))) &&
      new Set(world.squads.map(squad => squad.id)).size === world.squads.length &&
      uniqueSquadMembers(world.squads))) && validFusions(world, catalogue);
}

function validFusions(world, catalogue) {
  const fusions = world.fusions;
  if (fusions !== undefined && (!fusions || typeof fusions !== 'object' || Array.isArray(fusions))) return false;
  const entries = Object.entries(fusions || {});
  const used = new Set();
  for (const [id, parents] of entries) {
    const expected = catalogue.fusionRecipes.find(recipe => String(recipe.id) === id)?.parents;
    if (!expected || !world.tamed.includes(Number(id)) || !Array.isArray(parents) || parents.length !== 2) return false;
    for (let index = 0; index < parents.length; index++) {
      const parent = parents[index];
      if (!catalogue.isWildId(parent) || !world.tamed.includes(parent) || catalogue.slothKind(world, parent) !== expected[index] || world.sold?.includes(parent) ||
          used.has(parent) || Object.hasOwn(world.equipped || {}, parent) ||
          world.squads?.some(squad => squad.members.includes(parent))) return false;
      used.add(parent);
    }
  }
  return world.tamed.every(id => catalogue.isWildId(id) || Object.hasOwn(fusions || {}, id));
}

