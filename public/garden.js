import { api, foods, guestKey, loadWorlds } from './world-data.mjs?v=33';
import { foodPower, gardenStatus, harvestGarden } from './garden-data.mjs?v=35';

const byId = id => document.getElementById(id);
const select = byId('gardenWorld');
const button = byId('harvest');
const status = byId('gardenStatus');
let user, worlds = [], busy = false;

function renderTimer() {
  const world = worlds.find(item => item.id === select.value);
  if (!world) return;
  const { ready, wait } = gardenStatus(world);
  byId('plantTimer').textContent = ready ? ready + ' ready to harvest' : 'Next harvest in ' + Math.ceil(wait / 1000) + 's';
  button.disabled = busy || !ready;
}

function renderBag() {
  const world = worlds.find(item => item.id === select.value);
  byId('gardenBag').replaceChildren(...foods.flatMap(([name], index) => {
    const count = world.food?.[index];
    if (!count) return [];
    const row = document.createElement('li');
    row.textContent = name + ' × ' + count + ' · +' + foodPower(index) + ' trust';
    return [row];
  }));
  if (!byId('gardenBag').children.length) {
    const row = document.createElement('li');
    row.textContent = 'Your food bag is empty.';
    byId('gardenBag').append(row);
  }
  renderTimer();
}

select.addEventListener('change', renderBag);
button.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  select.disabled = true;
  renderTimer();
  try {
    let yields;
    if (user) {
      const result = await api('/api/garden/harvest', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: select.value })
      });
      worlds[worlds.findIndex(item => item.id === result.world.id)] = result.world;
      yields = result.yields;
    } else {
      const latest = (await loadWorlds()).worlds;
      const world = latest.find(item => item.id === select.value);
      if (!world) throw new Error('Refresh to see your saved worlds.');
      yields = harvestGarden(world);
      localStorage.setItem(guestKey, JSON.stringify(latest));
      worlds = latest;
    }
    const items = yields.flatMap((count, index) => count ? [foods[index][0] + ' × ' + count] : []);
    status.textContent = items.length ? 'Harvested ' + items.join(' and ') + '.' :
      'No food harvested. Check the timer or make room in your food bag.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    select.disabled = false;
    renderBag();
  }
});

try {
  ({ user, worlds } = await loadWorlds());
  status.textContent = '';
  byId('gardenEmpty').hidden = worlds.length > 0;
  byId('gardenContent').hidden = !worlds.length;
  if (worlds.length) {
    select.replaceChildren(...worlds.map(world => new Option(world.name, world.id)));
    const picked = new URLSearchParams(location.search).get('world');
    if (worlds.some(world => world.id === picked)) select.value = picked;
    renderBag();
    setInterval(renderTimer, 250);
  }
} catch (error) {
  status.textContent = error.message;
}
