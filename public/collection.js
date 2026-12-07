import { countDefeats, loadWorlds, slothsPerWorld, varieties, levels, slothStats, statsText } from './world-data.mjs';

const byId = id => document.getElementById(id);

function row(tag, label, value, color) {
  const item = document.createElement(tag);
  const term = document.createElement(tag === 'div' ? 'dt' : 'span');
  const detail = document.createElement(tag === 'div' ? 'dd' : 'strong');
  term.textContent = label;
  detail.textContent = value;
  if (color) item.style.borderLeft = '6px solid ' + color;
  item.append(term, detail);
  return item;
}

try {
  const { user, worlds } = await loadWorlds();
  byId('identity').textContent = user ? user.username : 'Guest · this browser';
  const worldCounts = worlds.map(world => ({ name: world.name, ...countDefeats(world) }));
  const total = worldCounts.reduce((sum, world) => sum + world.total, 0);
  const owned = worlds.flatMap(world => world.tamed.filter(id => !world.sold?.includes(id))
    .map(id => ({ id, world, stats: slothStats(world, id) })));
  const capacity = levels.length * slothsPerWorld;
  const byVariety = varieties.map((_, index) =>
    worldCounts.reduce((sum, world) => sum + world.counts[index], 0));
  byId('totals').append(
    row('div', 'Sloths defeated', total),
    row('div', 'Sloths owned', owned.length),
    row('div', 'Sloths remaining across all levels', worlds.length * capacity - total),
    row('div', 'Varieties collected', byVariety.filter(Boolean).length + ' / ' + varieties.length),
    row('div', 'Worlds', worlds.length)
  );
  varieties.forEach(([name, color, rarity], index) => {
    byId('varieties').append(row('li', name + ' · ' + rarity, byVariety[index] + ' collected', color));
  });
  for (const world of worldCounts) {
    byId('worldCounts').append(row('li', world.name,
      world.total + ' defeated · ' + (capacity - world.total) + ' remaining'));
  }
  const cards = byId('ownedSloths');
  if (!owned.length) cards.textContent = 'Your owned sloths will appear here.';
  for (const { id, world, stats } of owned) {
    const card = document.createElement('details');
    const name = document.createElement('summary');
    const description = document.createElement('p');
    name.textContent = stats.name + ' #' + (id + 1) + ' · ' + world.name;
    description.textContent = statsText(stats);
    card.append(name, description);
    cards.append(card);
  }
  byId('status').textContent = worlds.length ? '' : 'Start a world to begin your collection.';
  byId('results').hidden = false;
} catch (error) {
  byId('status').textContent = 'Could not load your collection. ' + error.message;
}
