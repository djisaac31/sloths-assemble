import { api, countDefeats, fusionRecipes, loadWorlds, levels, ownsSloth, rarityOrder, slothKind, slothStats,
  spawnTables, totalWildEncounters, validSlothId, varieties, wildIds } from './world-data.mjs?v=33';
import { journalProgress } from './journal.mjs?v=30';
import { dexMatches } from './dex-search.mjs?v=30';

const byId = id => document.getElementById(id);
const make = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};
const tierColors = ['#b2c1ad', '#85d88a', '#71b9f1', '#bd99f1', '#b7a3ff', '#ffbc68',
  '#79e2d9', '#ff8aa3', '#efa9d0', '#ffb379', '#ffe682'];
const rarities = rarityOrder;
const color = kind => tierColors[rarities.indexOf(varieties[kind][2])];
let selected = 0;
let records = null;
let journalPin = null, journalUser, journalWorlds = [], journalReady = false, journalBusy = false;
const journalKey = 'sloths-assemble-journal-v1';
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
  if (kind === 30) {
    fill('#f0d762', 18, 8, 5, 4);
    fill('#eb7775', 23, 8, 5, 4);
    fill('#8bf2b2', 28, 8, 4, 4);
  }
  if ([8, 16].includes(kind)) {
    fill('#fff2b0', 22, 3, 5, 7);
    fill('#fff2b0', 24, 0, 3, 4);
  } else if ([6, 7, 18].includes(kind)) {
    fill(color(kind), 16, 5, 16, 5);
    for (const x of [16, 23, 30]) fill(color(kind), x, 2, 2, 4);
  } else if (kind >= 2) {
    fill(color(kind), 19, 7, 10, 3);
    fill(color(kind), 23, 4, 3, 3);
  }
}

function fact(label, value) {
  const item = make('div');
  item.append(make('dt', label), make('dd', value));
  return item;
}

function render() {
  const matches = dexMatches(byId('dexQuery').value, byId('rarityFilter').value);
  const visible = new Set(matches);
  if (matches.length && !visible.has(selected)) selected = matches[0];
  cards.forEach(({ button, icon, count }, kind) => {
    button.hidden = !visible.has(kind);
    if (button.hidden) return;
    const record = records?.[kind];
    button.setAttribute('aria-pressed', String(kind === selected));
    count.textContent = record?.defeated ? record.owned.length + ' owned' : 'Undiscovered';
    portrait(icon, kind, Boolean(record?.defeated));
  });
  for (const grid of sections.values()) grid.parentElement.hidden = [...grid.children].every(card => card.hidden);
  byId('dexMatches').textContent = matches.length ? matches.length + ' matching species' : 'No sloths match this search.';
  byId('inspector').hidden = !matches.length;
  if (!matches.length) return;
  const [name, , rarity] = varieties[selected];
  const record = records?.[selected];
  const seen = Boolean(record?.defeated);
  byId('inspector').style.setProperty('--tier', color(selected));
  byId('speciesRarity').textContent = rarity;
  byId('speciesName').textContent = seen ? name : 'Undiscovered sloth';
  const recipe = fusionRecipes.find(entry => entry.kind === selected);
  byId('speciesCount').textContent = record ? record.defeated + (recipe ? ' fused · ' : ' defeated · ') + record.owned.length + ' owned' : 'Collection progress unavailable';
  const habitats = levels.filter((_, level) => wildIds(level).some(id => slothKind({ rules: 2 }, id) === selected) ||
    spawnTables[level].some(([kind]) => kind === selected)).map(([biome]) => biome);
  const sample = record?.sample;
  const facts = recipe ? [fact('Fusion recipe', recipe.parents.map(kind => varieties[kind][0]).join(' + '))] :
    [fact('Habitat', habitats.join(', '))];
  if (sample) facts.push(fact('Species ability', sample.ability));
  byId('speciesFacts').replaceChildren(...facts);
  byId('pinGoal').textContent = journalPin === selected ? 'Pinned to Journal' : 'Pin to Journal';
  byId('pinGoal').disabled = !journalReady || journalBusy || journalPin === selected;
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

function renderJournal() {
  const entry = journalPin === null ? null : journalProgress(journalWorlds, journalPin);
  byId('journalTitle').textContent = entry ? entry.title + (entry.found ? ' · Complete' : '') : 'Choose a Dex entry to pin a goal.';
  byId('journalTasks').replaceChildren(...(entry?.tasks || []).map(task =>
    make('li', (task.done ? '✓ ' : '○ ') + task.label + (!task.done && task.location ? ' · ' + task.location : ''))));
  byId('journalLocation').textContent = entry?.location || '';
  byId('unpinGoal').hidden = !entry;
  byId('unpinGoal').disabled = journalBusy;
}

async function setPin(pin) {
  if (!journalReady || journalBusy) return;
  journalBusy = true;
  render();
  renderJournal();
  try {
    if (journalUser) await api('/api/journal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
    else localStorage.setItem(journalKey, JSON.stringify(pin));
    journalPin = pin;
    byId('journalStatus').textContent = '';
  } catch (error) {
    byId('journalStatus').textContent = error.message;
  } finally {
    journalBusy = false;
    render();
    renderJournal();
  }
}

byId('pinGoal').addEventListener('click', () => setPin(selected));
byId('unpinGoal').addEventListener('click', () => setPin(null));

const sections = new Map(rarities.map(rarity => {
  const section = make('div');
  const heading = make('h2', rarity);
  const grid = make('div');
  grid.className = 'rarity-grid';
  section.append(heading, grid);
  byId('rarities').append(section);
  return [rarity, grid];
}));
varieties.forEach(([name, , rarity], kind) => {
  const button = make('button');
  button.type = 'button';
  button.className = 'rarity-card';
  button.style.setProperty('--tier', color(kind));
  const icon = make('canvas');
  icon.width = 48;
  icon.height = 40;
  icon.setAttribute('aria-hidden', 'true');
  const label = make('span', name);
  const count = make('small');
  label.append(count);
  button.append(icon, label);
  button.addEventListener('click', () => { selected = kind; render(); });
  cards.push({ button, icon, count });
  sections.get(rarity).append(button);
});
for (const rarity of rarities) byId('rarityFilter').add(new Option(rarity, rarity));
byId('dexQuery').addEventListener('input', render);
byId('rarityFilter').addEventListener('change', render);
render();

try {
  const { user, worlds } = await loadWorlds();
  journalUser = user;
  journalWorlds = worlds;
  byId('identity').textContent = user ? user.username : 'Guest · this browser';
  records = varieties.map(() => ({ defeated: 0, owned: [] }));
  let total = 0;
  const capacity = totalWildEncounters;
  for (const world of worlds) {
    const counts = countDefeats(world);
    total += counts.total;
    byId('worldCounts').append(make('li', world.name + ' · ' + counts.total + ' defeated · ' + (capacity - counts.total) + ' remaining'));
    for (const id of new Set(world.tamed)) {
      if (!validSlothId(id)) continue;
      const record = records[slothKind(world, id)];
      const stats = slothStats(world, id);
      record.defeated++;
      record.sample = stats;
      if (ownsSloth(world, id)) record.owned.push({ id, world, stats });
    }
  }
  byId('discovered').textContent = records.filter(record => record.defeated).length + ' / ' + varieties.length;
  byId('totals').replaceChildren(fact('Sloths defeated', total),
    fact('Sloths owned', records.reduce((sum, record) => sum + record.owned.length, 0)),
    fact('Sloths remaining', worlds.length * capacity - total), fact('Worlds', worlds.length));
  byId('status').textContent = worlds.length ? '' : 'Start a world to discover sloths.';
  render();
  try {
    const pin = user ? (await api('/api/journal')).pin : JSON.parse(localStorage.getItem(journalKey) || 'null');
    journalPin = Number.isInteger(pin) && varieties[pin] ? pin : null;
    journalReady = true;
    renderJournal();
    render();
  } catch (error) {
    byId('journalStatus').textContent = 'Could not load your journal. ' + error.message;
  }
} catch (error) {
  byId('status').textContent = 'Could not load your saved collection. ' + error.message;
}
