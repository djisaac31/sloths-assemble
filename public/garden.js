import { seedBalance } from './biome-goals.mjs?v=83';
import { api, foods, guestKey, loadWorlds } from './world-data.mjs?v=49';
import { foodPower, gardenStatus, harvestGarden, harvestAllPots, gardenPots, buyGardenPot, emptyPot, plantGardenPot, potPrice, potLimit } from './garden-data.mjs?v=83';

const byId = id => document.getElementById(id);
const select = byId('gardenWorld');
const buy = byId('buyPot');
const harvestAll = byId('harvestAll');
const pots = byId('gardenPots');
const status = byId('gardenStatus');
let user, worlds = [], busy = false;

function renderTimer() {
  const world = worlds.find(item => item.id === select.value);
  if (!world) return;
  let anyReady = false, total = 0;
  for (const [index, card] of Array.from(pots.children).entries()) {
    const { ready, wait } = gardenStatus(world, Date.now(), index);
    const empty = emptyPot(world, index);
    total += ready;
    anyReady ||= ready > 0;
    card.querySelector('[data-timer]').textContent = empty ? 'Empty pot' : ready ? ready + ' ready to harvest' : 'Next harvest in ' + Math.ceil(wait / 1000) + 's';
    card.querySelector('button').disabled = busy || (empty ? seedBalance(world) < 1 : !ready);
  }
  harvestAll.textContent='Harvest all · '+total+' ready';
  harvestAll.disabled = busy || !anyReady;
  const coins = world.coins ?? world.tamed.length * 8;
  const full = pots.children.length >= potLimit;
  byId('gardenCoins').textContent = coins + ' coins · ' + seedBalance(world) + ' seeds · ' + pots.children.length + '/' + potLimit + ' pots';
  buy.textContent = full ? 'All pots purchased' : 'Buy a pot · ' + potPrice + ' coins';
  buy.disabled = busy || full || coins < potPrice;
}

function renderBag() {
  const world = worlds.find(item => item.id === select.value);
  byId('returnToWorld').href = '/game.html?tab=continue&world=' + encodeURIComponent(world.id);
  pots.replaceChildren(...gardenPots(world).map((_, index) => {
    const card = document.createElement('article');
    card.className = 'garden-plant';
    card.innerHTML = '<span class="garden-icon" aria-hidden="true">🪴</span><div><h2></h2><p></p><p data-timer></p><button type="button">Harvest food</button></div>';
    card.querySelector('h2').textContent = index ? 'Canopy Crunch Pot ' + (index + 1) : 'Forest Berry Plant';
    card.querySelector('p').textContent = index ? 'Grows Canopy Crunch.' : 'Grows Forest Berries, with Canopy Crunch every fifth harvest.';
    const empty = emptyPot(world, index);
    const button = card.querySelector('button');
    if (empty) button.textContent = 'Plant seed';
    button.addEventListener('click', () => gardenAction(empty ? 'plant' : 'harvest', index));
    return card;
  }));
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
buy.addEventListener('click', () => gardenAction('buy'));
harvestAll.addEventListener('click', () => gardenAction('harvest', 'all'));

async function gardenAction(action, pot) {
  if (busy) return;
  busy = true;
  select.disabled = true;
  renderTimer();
  try {
    let yields;
    if (user) {
      const result = await api('/api/garden/' + action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: select.value, pot })
      });
      worlds[worlds.findIndex(item => item.id === result.world.id)] = result.world;
      yields = result.yields;
    } else {
      const latest = (await loadWorlds()).worlds;
      const world = latest.find(item => item.id === select.value);
      if (!world) throw new Error('Refresh to see your saved worlds.');
      if (action === 'buy') {
        if (!buyGardenPot(world)) throw new Error('You need more coins or already have the maximum number of pots.');
      } else if (action === 'plant') {
        if (!plantGardenPot(world, pot)) throw new Error('You need a seed and an empty pot.');
      } else {
        yields = pot === 'all' ? harvestAllPots(world) : harvestGarden(world, Date.now(), pot);
      }
      localStorage.setItem(guestKey, JSON.stringify(latest));
      worlds = latest;
    }
    const items = (yields || []).flatMap((count, index) => count ? [foods[index][0] + ' × ' + count] : []);
    status.textContent = action === 'buy' ? 'Pot purchased. Plant a seed to start growing.' :
      action === 'plant' ? 'Seed planted. Food is growing.' : items.length ? 'Harvested ' + items.join(' and ') + '.' :
      'No food harvested. Check the timer or make room in your food bag.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    select.disabled = false;
    renderBag();
  }
}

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
