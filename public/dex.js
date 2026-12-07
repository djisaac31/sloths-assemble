import { countDefeats, loadWorlds, levels, slothKind, slothStats, slothsPerWorld, varieties } from './world-data.mjs?v=13';

const byId = id => document.getElementById(id);
const make = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};
const tierColors = ['#b2c1ad', '#85d88a', '#71b9f1', '#bd99f1', '#ffbc68', '#79e2d9', '#ff8aa3', '#ffe682'];
let selected = 0;
let records = null;
const cards = [];

function portrait(canvas, kind, visible) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const fill = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const fur = visible ? varieties[kind][1] : '#102520';
  fill('#0d211d', 10, 34, 30, 3);
  fill(fur, 9, 15, 30, 17);
  fill(fur, 12, 9, 24, 26);
  fill(fur, 17, 7, 14, 4);
  fill(fur, 6, 24, 8, 8);
  fill(fur, 34, 24, 8, 8);
  if (!visible) {
    fill('#b4c7b9', 21, 14, 7, 2);
    fill('#b4c7b9', 27, 16, 2, 4);
    fill('#b4c7b9', 23, 20, 5, 2);
    fill('#b4c7b9', 23, 22, 2, 3);
    fill('#b4c7b9', 23, 28, 2, 2);
    return;
  }
  fill('#f4d8ac', 13, 14, 22, 13);
  fill('#f4d8ac', 16, 12, 16, 17);
  fill('#694736', 14, 17, 7, 5);
  fill('#694736', 27, 17, 7, 5);
  fill('#1e211c', 17, 18, 3, 3);
  fill('#1e211c', 28, 18, 3, 3);
  fill('#64453a', 22, 21, 4, 3);
  fill('#64453a', 21, 26, 6, 1);
  for (const x of [7, 10, 13, 34, 37, 40]) fill('#eed1a3', x, 30, 1, 4);
  if (kind >= 6) {
    fill(tierColors[kind], 16, 5, 16, 5);
    for (const x of [16, 23, 30]) fill(tierColors[kind], x, 2, 2, 4);
  } else if (kind >= 2) {
    fill(tierColors[kind], 19, 7, 10, 3);
    fill(tierColors[kind], 23, 4, 3, 3);
  }
}

function fact(label, value) {
  const item = make('div');
  item.append(make('dt', label), make('dd', value));
  return item;
}

function render() {
  cards.forEach(({ button, icon, count }, kind) => {
    const record = records?.[kind];
    button.setAttribute('aria-pressed', String(kind === selected));
    count.textContent = !record ? 'View entry' : record.defeated ? record.owned.length + ' owned' : 'Undiscovered';
    portrait(icon, kind, Boolean(record?.defeated));
  });
  const [name, , rarity] = varieties[selected];
  const record = records?.[selected];
  const seen = Boolean(record?.defeated);
  byId('inspector').style.setProperty('--tier', tierColors[selected]);
  byId('speciesRarity').textContent = rarity;
  byId('speciesName').textContent = seen ? name : 'Undiscovered sloth';
  byId('speciesCount').textContent = record ? record.defeated + ' defeated · ' + record.owned.length + ' owned' : 'Collection progress unavailable';
  const habitats = levels.filter(([, slots]) => slots.includes(selected)).map(([biome]) => biome);
  const sample = record?.sample;
  const facts = [fact('Habitat', habitats.join(', '))];
  if (sample) facts.push(fact('Species ability', sample.ability));
  byId('speciesFacts').replaceChildren(...facts);
  portrait(byId('portrait'), selected, seen);
  const owned = byId('ownedSloths');
  owned.replaceChildren();
  for (const { id, world, stats } of record?.owned || []) {
    const entry = make('details');
    entry.append(make('summary', world.name + ' · Sloth #' + (id + 1)),
      make('p', 'Speed ' + stats.speed + ' · Strength ' + stats.strength + ' · Evolution ' + stats.evolution + ' · Armour: ' + stats.gear));
    owned.append(entry);
  }
}

varieties.forEach(([, , rarity], kind) => {
  const button = make('button');
  button.type = 'button';
  button.className = 'rarity-card';
  button.style.setProperty('--tier', tierColors[kind]);
  const icon = make('canvas');
  icon.width = 48;
  icon.height = 40;
  icon.setAttribute('aria-hidden', 'true');
  const label = make('span', rarity);
  const count = make('small');
  label.append(count);
  button.append(icon, label);
  button.addEventListener('click', () => { selected = kind; render(); });
  cards.push({ button, icon, count });
  byId('rarities').append(button);
});
render();

try {
  const { user, worlds } = await loadWorlds();
  byId('identity').textContent = user ? user.username : 'Guest · this browser';
  records = varieties.map(() => ({ defeated: 0, owned: [] }));
  let total = 0;
  const capacity = levels.length * slothsPerWorld;
  for (const world of worlds) {
    const counts = countDefeats(world);
    total += counts.total;
    byId('worldCounts').append(make('li', world.name + ' · ' + counts.total + ' defeated · ' + (capacity - counts.total) + ' remaining'));
    for (const id of new Set(world.tamed)) {
      if (!Number.isInteger(id) || id < 0 || id >= capacity) continue;
      const record = records[slothKind(world, id)];
      const stats = slothStats(world, id);
      record.defeated++;
      record.sample = stats;
      if (!world.sold?.includes(id)) record.owned.push({ id, world, stats });
    }
  }
  byId('discovered').textContent = records.filter(record => record.defeated).length + ' / ' + varieties.length;
  byId('totals').replaceChildren(fact('Sloths defeated', total),
    fact('Sloths owned', records.reduce((sum, record) => sum + record.owned.length, 0)),
    fact('Sloths remaining', worlds.length * capacity - total), fact('Worlds', worlds.length));
  byId('status').textContent = worlds.length ? '' : 'Start a world to discover sloths.';
  render();
} catch (error) {
  byId('status').textContent = 'Could not load your saved collection. ' + error.message;
}
