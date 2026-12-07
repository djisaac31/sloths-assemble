import { countDefeats, loadWorlds, slothsPerWorld, varieties } from './world-data.js';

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
  const byVariety = varieties.map((_, index) =>
    worldCounts.reduce((sum, world) => sum + world.counts[index], 0));
  byId('totals').append(
    row('div', 'Sloths defeated and collected', total),
    row('div', 'Sloths remaining', worlds.length * slothsPerWorld - total),
    row('div', 'Varieties collected', byVariety.filter(Boolean).length + ' / ' + varieties.length),
    row('div', 'Worlds', worlds.length)
  );
  varieties.forEach(([name, color], index) => {
    byId('varieties').append(row('li', name, byVariety[index] + ' collected', color));
  });
  for (const world of worldCounts) {
    byId('worldCounts').append(row('li', world.name,
      world.total + ' defeated · ' + (slothsPerWorld - world.total) + ' remaining'));
  }
  byId('status').textContent = worlds.length ? '' : 'Start a world to begin your collection.';
  byId('results').hidden = false;
} catch (error) {
  byId('status').textContent = 'Could not load your collection. ' + error.message;
}
