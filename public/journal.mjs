import { fusionRecipes, levels, ownsSloth, slothKind, spawnTables, varieties, wildIds } from './world-data.mjs?v=30';

function habitats(kind) {
  return levels.filter((_, level) => wildIds(level).some(id => slothKind({ rules: 2 }, id) === kind) ||
    spawnTables[level].some(([species]) => species === kind)).map(([name]) => name).join(', ');
}

export function journalProgress(worlds, pin) {
  const species = varieties[pin];
  if (!species) return null;
  const recipe = fusionRecipes.find(entry => entry.kind === pin);
  const found = worlds.some(world => world.tamed.some(id => slothKind(world, id) === pin));
  if (!recipe) {
    return { title: species[0], found, tasks: [{ label: 'Discover ' + species[0], done: found }], location: habitats(pin) };
  }
  const candidates = worlds.map(world => ({
    world, found: recipe.parents.map(kind => world.tamed.some(id => ownsSloth(world, id) && slothKind(world, id) === kind))
  }));
  candidates.sort((a, b) => b.found.filter(Boolean).length - a.found.filter(Boolean).length);
  const best = candidates[0];
  return {
    title: 'Fuse ' + species[0], found,
    tasks: recipe.parents.map((kind, index) => ({ label: 'Own ' + varieties[kind][0],
      done: found || Boolean(best?.found[index]), location: habitats(kind) })),
    location: found ? 'Fusion recorded in the Dex.' : best ? 'Progress in ' + best.world.name + '. Both parents must be in the same world.' :
      'Collect both parents in the same world.'
  };
}
