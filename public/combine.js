import { api, armour, foods, fusionRecipes, guestKey, isWildId, loadWorlds, ownsSloth, slothKind, slothStats, statsText, varieties } from './world-data.mjs?v=70';
import { prepareShop, shopOrder } from './shop-data.mjs?v=73';

const byId = id => document.getElementById(id);
const make = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};
const worldSelect = byId('combineWorld');
const slothSelect = byId('feedSloth');
const foodSelect = byId('feedFood');
const armourSelect = byId('fitArmour');
const picked = new Set();
let user, worlds = [], busy = false;

function currentWorld() { return worlds.find(world => world.id === worldSelect.value); }

function selectOptions(select, placeholder, options) {
  const previous = select.value;
  select.replaceChildren(new Option(placeholder, ''), ...options.map(([id, label]) => new Option(label, id)));
  if (options.some(([id]) => String(id) === previous)) select.value = previous;
  select.disabled = busy || !options.length;
}

function feedControls(world) {
  if (!world) return;
  const id = slothSelect.value === '' ? null : Number(slothSelect.value);
  const food = foodSelect.value === '' ? null : Number(foodSelect.value);
  const stats = id === null ? null : slothStats(world, id);
  byId('feedStats').textContent = stats ? statsText(stats) : '';
  byId('foodEffect').textContent = food === null ? '' : '+' + foods[food][1] + ' speed · +' + foods[food][2] + ' strength';
  byId('feedButton').disabled = busy || !stats || food === null || stats.evolution >= 20;
}

function armourControls(world) {
  if (!world) return;
  const sloth = slothSelect.value;
  const item = armourSelect.value;
  const equipped = sloth === '' ? undefined : world.equipped?.[Number(sloth)];
  byId('wornArmour').textContent = sloth === '' ? 'Choose a sloth above.' :
    'Wearing ' + (armour[equipped]?.[0] ?? 'no armour') + '.';
  byId('equipArmour').disabled = busy || sloth === '' || item === '' || Number(item) === equipped;
  byId('removeArmour').disabled = busy || equipped === undefined;
}

function render() {
  const saved = currentWorld();
  if (!saved) return;
  const world = prepareShop(structuredClone(saved));
  const owned = world.tamed.filter(id => ownsSloth(world, id));
  const names = new Map(owned.map(id => [id, slothStats(world, id).name + ' #' + (id + 1)]));
  renderFusions(world, owned);
  worldSelect.disabled = busy;
  const assigned = new Set(world.squads.flatMap(squad => squad.members));
  const available = new Set(owned.filter(id => !assigned.has(id)));
  for (const id of picked) if (!available.has(id)) picked.delete(id);
  const roster = byId('roster');
  roster.replaceChildren();
  for (const id of available) {
    const label = make('label');
    const input = make('input');
    input.type = 'checkbox';
    input.checked = picked.has(id);
    input.disabled = busy || (!input.checked && picked.size >= 10);
    input.addEventListener('change', () => {
      if (input.checked) picked.add(id);
      else picked.delete(id);
      for (const control of roster.querySelectorAll('input')) control.disabled = !control.checked && picked.size >= 10;
      updateSquadControls(world);
    });
    label.append(input, make('span', names.get(id)));
    roster.append(label);
  }
  if (!available.size) roster.textContent = owned.length ? 'All your sloths are in squads.' : 'Collect sloths in this world to build your first squad.';
  updateSquadControls(world);
  const squads = byId('savedSquads');
  squads.replaceChildren();
  for (const squad of world.squads) {
    const item = make('li');
    const remove = make('button', 'Disband');
    remove.type = 'button';
    remove.disabled = busy;
    remove.addEventListener('click', () => save({ type: 'removeSquad', squadId: squad.id }));
    item.append(make('strong', squad.name), make('p', squad.members.map(id => names.get(id)).join(', ')), remove);
    squads.append(item);
  }
  if (!world.squads.length) squads.append(make('li', 'No saved squads in this world.'));
  selectOptions(slothSelect, 'Select an owned sloth', [...names]);
  selectOptions(foodSelect, 'Select food', world.food.flatMap((quantity, id) => quantity ? [[id, foods[id][0] + ' × ' + quantity]] : []));
  selectOptions(armourSelect, 'Select armour', armour.flatMap(([name, speed, strength], id) =>
    world.armourBag[id] ? [[id, name + ' · +' + speed + ' speed · +' + strength + ' strength']] : []));
  feedControls(world);
  armourControls(world);
}

function renderFusions(world, owned) {
  const list = byId('fusionRecipes');
  list.replaceChildren();
  for (const recipe of fusionRecipes) {
    const card = make('article');
    card.className = 'pack-card fusion-card';
    const [name, , rarity] = varieties[recipe.kind];
    const parents = recipe.parents.map(kind => owned.find(id => isWildId(id) && slothKind(world, id) === kind));
    const already = world.tamed.includes(recipe.id);
    const button = make('button', already ? 'Already fused' : 'Fuse ' + name);
    button.type = 'button';
    button.disabled = busy || already || parents.some(id => id === undefined);
    button.addEventListener('click', () => {
      if (window.confirm('Fuse these two parents into ' + name + '? This uses both parents.')) {
        save({ type: 'fuse', recipe: recipe.id, parents });
      }
    });
    const title = make('h3', name);
    const tier = make('span', rarity);
    tier.className = 'fusion-tier';
    tier.dataset.rarity = rarity;
    const pair = make('div');
    pair.className = 'fusion-pair';
    const [first, second] = recipe.parents.map(kind => make('span', varieties[kind][0]));
    pair.append(first, make('b', '+'), second);
    card.append(tier, title, pair, button);
    list.append(card);
  }
}

function updateSquadControls(world) {
  byId('pickCount').textContent = picked.size + ' / 10 selected · ' + world.squads.length + ' / 10 saved squads';
  byId('saveSquad').disabled = busy || picked.size < 2 || world.squads.length >= 10;
}

async function save(order) {
  if (busy) return;
  const id = worldSelect.value;
  busy = true;
  render();
  try {
    const latest = user ? (await api('/api/worlds')).worlds : JSON.parse(localStorage.getItem(guestKey) || '[]');
    const index = latest.findIndex(world => world.id === id);
    if (index < 0) throw new Error('This world is no longer available.');
    worlds = latest;
    const updated = prepareShop(structuredClone(latest[index]));
    const message = shopOrder(updated, order);
    latest[index] = updated;
    if (user) {
      await api('/api/worlds', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) });
    } else {
      localStorage.setItem(guestKey, JSON.stringify(latest));
    }
    worlds = latest;
    if (order.type === 'squad') {
      picked.clear();
      byId('squadName').value = '';
    }
    byId('combineStatus').textContent = message;
  } catch (error) {
    byId('combineStatus').textContent = error.message;
  } finally {
    busy = false;
    render();
  }
}

worldSelect.addEventListener('change', () => {
  picked.clear();
  slothSelect.value = '';
  foodSelect.value = '';
  armourSelect.value = '';
  render();
});
slothSelect.addEventListener('change', () => {
  feedControls(currentWorld());
  armourControls(currentWorld());
});
armourSelect.addEventListener('change', () => armourControls(currentWorld()));
byId('equipArmour').addEventListener('click', () => {
  if (slothSelect.value !== '' && armourSelect.value !== '') {
    save({ type: 'equip', id: Number(slothSelect.value), item: Number(armourSelect.value) });
  }
});
byId('removeArmour').addEventListener('click', () => {
  if (slothSelect.value !== '') save({ type: 'remove', id: Number(slothSelect.value) });
});
foodSelect.addEventListener('change', () => feedControls(currentWorld()));
byId('squadForm').addEventListener('submit', event => {
  event.preventDefault();
  save({ type: 'squad', name: byId('squadName').value, members: [...picked], squadId: crypto.randomUUID() });
});
byId('feedButton').addEventListener('click', () => {
  if (slothSelect.value === '' || foodSelect.value === '') return;
  save({ type: 'feed', id: Number(slothSelect.value), item: Number(foodSelect.value) });
});

try {
  ({ user, worlds } = await loadWorlds());
  for (const world of worlds) worldSelect.add(new Option(world.name, world.id));
  byId('emptyCombine').hidden = Boolean(worlds.length);
  byId('combineContent').hidden = !worlds.length;
  byId('combineStatus').textContent = '';
  render();
} catch (error) {
  byId('combineStatus').textContent = error.message;
}
