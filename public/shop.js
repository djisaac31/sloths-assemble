import { foodPower } from './garden-data.mjs?v=51';
import { api, armour, armourPacks, foods, guestKey, loadWorlds, ownsSloth, packs, slothStats, statsText } from './world-data.mjs?v=85';
import { bonusChance, prepareShop, shopOrder } from './shop-data.mjs?v=85';

import { swords, swordPacks, equippedSword } from './swords.mjs?v=69';

const byId = id => document.getElementById(id);
const make = (tag, text) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
};
const worldSelect = byId('shopWorld');
const slothSelect = byId('shopSloth');
let user, worlds = [], busy = false;
let reward;
const reveal = byId('packReveal');
const foodStyles = [['fern', '🍃'], ['sun', '🍯'], ['pasta', '🍝'], ['orchard', '🍐'], ['moon', '🌙']];
foodStyles.push(...['🫐','🍯','🌿','🌺','🥧','🍏','🌆','✨','🧄','👑'].map((icon,i)=>[['fern','sun','orchard','moon','pasta'][i%5],icon]));
const armourStyles = [['bark', '🛡'], ['silver', '✦'], ['crown', '♛'], ['cavern', '◆'], ['dawn', '☀']];

function button(text, order, disabled = false) {
  const control = make('button', text);
  control.type = 'button';
  control.disabled = disabled || busy;
  control.addEventListener('click', () => purchase(order));
  return control;
}

function qualifyingChance(tiers, minimum) {
  return tiers.reduce((sum, [, chance, items]) =>
    sum + chance * items.filter(item => foodPower(item) >= minimum).length / items.length, 0);
}

function showPacks(container, listings, items, coins, isArmour) {
  container.replaceChildren();
  const minimum = isArmour ? 0 : Number(byId('foodStrength').value);
  listings.forEach(([name, price, contents], item) => {
    if (!isArmour) {
      const term=byId('packSearch').value.trim().toLowerCase();
      const names=[name,...contents.flatMap(([, ,ids])=>ids.map(id=>items[id][0]))];
      if ((byId('affordable').checked && price>coins)||!names.some(n=>n.toLowerCase().includes(term))) return;
    }
    const chance = minimum ? qualifyingChance(contents, minimum) : 0;
    if (minimum && !chance) return;
    const card = make('div');
    card.className = 'pack-card';
    const [theme, symbol] = (isArmour ? armourStyles : foodStyles)[item];
    const wrapper = make('div');
    wrapper.className = 'pack-wrapper';
    wrapper.dataset.theme = theme;
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.append(make('span', symbol));
    const info = make('div');
    const details = make('details');
    details.append(make('summary', 'Contents and odds'));
    if (isArmour) {
      details.append(make('p', 'Guaranteed: ' + contents.map(id => items[id][0]).join(', ')),
        make('p', Math.round(bonusChance * 100) + '% chance of one extra item from this pack.'));
    } else {
      details.append(make('p', 'One food per pack. Items within each rarity are equally likely.'));
      const odds = make('ul');
      odds.className = 'drop-odds';
      for (const [rarity, chance, drops] of contents) {
        const tier = make('li');
        tier.append(make('strong', rarity + ' · ' + chance + '%'),
          make('span', drops.map(id => items[id][0] + ' (+' + foodPower(id) + ' trust)').join(' / ')));
        odds.append(tier);
      }
      details.append(odds);
    }
    info.append(make('h3', name));
    if(!isArmour){
      const average=contents.reduce((total,[,odds,ids])=>total+odds/100*ids.reduce((sum,id)=>sum+foodPower(id),0)/ids.length,0);
      info.append(make('p','Average trust +'+average.toFixed(1)));
    }
    if (minimum) info.append(make('p', new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(chance) +
      '% chance of food with +' + minimum + ' trust or more'));
    info.append(details);
    card.append(wrapper, info, button('Buy Pack · ' + price + ' coins', { type: 'buy', item, armour: isArmour }, coins < price));
    container.append(card);
  });
  if (!container.children.length) container.append(make('p', 'No matching packs. Try clearing filters.'));
}

function showReveal(result, order) {
  reward = result;
  const [theme, symbol] = order.type === 'buySword' ? ['silver', '⚔'] : (order.armour ? armourStyles : foodStyles)[order.item];
  const wrapper = byId('revealWrapper');
  wrapper.dataset.theme = theme;
  wrapper.classList.remove('opened');
  byId('revealSymbol').textContent = symbol;
  byId('packTitle').textContent = result.name;
  byId('packRewards').hidden = true;
  byId('openPack').hidden = false;
  reveal.showModal();
  byId('openPack').focus();
}

byId('openPack').addEventListener('click', () => {
  if (!reward) return;
  byId('revealWrapper').classList.add('opened');
  byId('openPack').hidden = true;
  const counts = new Map();
  for (const item of reward.items) counts.set(item, (counts.get(item) || 0) + 1);
  byId('rewardItems').replaceChildren(...Array.from(counts, ([name, count]) => make('li', name + ' × ' + count)));
  byId('rewardRarity').hidden = !reward.rarity;
  byId('rewardRarity').textContent = reward.rarity || '';
  byId('rewardRarity').dataset.tier = reward.rarity || '';
  byId('bonusItem').hidden = !reward.bonus;
  byId('bonusItem').textContent = reward.bonus ? 'Bonus · ' + reward.bonus : '';
  byId('packRewards').hidden = false;
  byId('packRewards').querySelector('button').focus();
});

function renderSwordPacks(world) {
  const shelf = byId('swordPacks');
  shelf.replaceChildren(...swordPacks.map(({ name, price, drops }, item) => {
    const card = make('article');
    card.className = 'pack-card';
    const wrapper = make('div');
    wrapper.className = 'pack-wrapper';
    wrapper.dataset.theme = item ? 'crown' : 'silver';
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.append(make('span', '⚔'));
    const details = make('details');
    details.append(make('summary','Contents and odds'));
    const odds = make('ul');
    odds.className = 'drop-odds';
    for (const [id, chance] of drops) odds.append(make('li', swords[id].name + ' · ' + chance + '%'));
    details.append(odds, make('p', 'Duplicate swords refund half the pack price.'));
    const info = make('div');
    info.append(make('h3', name), details);
    card.append(wrapper, info, button('Buy Pack · ' + price + ' coins', { type: 'buySword', item }, world.coins < price));
    return card;
  }));
  byId('swordInventory').replaceChildren(...[0, ...(world.swords || [])].map(item => {
    const sword = swords[item];
    const row = make('li');
    const current = equippedSword(world) === sword;
    row.append(make('strong', sword.name), make('p', sword.hits + ' damage · ' + sword.reach + ' reach'),
      button(current ? 'Equipped' : 'Equip', { type: 'equipSword', item }, current));
    return row;
  }));
}

import {recipes,dish} from './kitchen.mjs';
function kitchen(world){
  const grid=byId('recipes');
  grid.replaceChildren();
  recipes.forEach((_,item)=>{
    const meal=dish(world.food,item);
    if(!meal.available && byId('cookable').checked) return;
    const card=make('article');
    card.className='pack-card';
    card.append(make('h3',meal.name),make('strong','+'+meal.trust+' trust'),make('p',meal.needs),
      button(world.food[meal.out]>=1000?'Bag full':'Cook one',{type:'cook',item,quantity:1},!meal.available));
    if(meal.available>1) card.append(button('Cook all × '+meal.available,{type:'cook',item,quantity:meal.available}));
    grid.append(card);
  });
  if(!grid.children.length) grid.append(make('p','Harvest crops in the Garden or uncheck the filter to see ingredients.'));
}
byId('cookable').onchange=render;
byId('affordable').onchange=render;
byId('packSearch').oninput=render;
function render() {
  const saved = worlds.find(world => world.id === worldSelect.value);
  if (!saved) return;
  const world = prepareShop(structuredClone(saved));
  worldSelect.disabled = busy;
  slothSelect.disabled = busy;
  byId('shopCoins').textContent = world.coins + ' coins';
  showPacks(byId('foodPacks'), packs, foods, world.coins, false);
  showPacks(byId('armourPacks'), armourPacks, armour, world.coins, true);
  renderSwordPacks(world);
  kitchen(world);

  const previous = slothSelect.value;
  const owned = world.tamed.filter(id => ownsSloth(world, id));
  slothSelect.replaceChildren(new Option('Select an owned sloth', ''));
  for (const id of owned) slothSelect.add(new Option(slothStats(world, id).name + ' #' + (id + 1), id));
  if (previous !== '' && owned.includes(Number(previous))) slothSelect.value = previous;
  const id = slothSelect.value === '' ? null : Number(slothSelect.value);
  const stats = id === null ? null : slothStats(world, id);
  byId('battleStats').textContent = stats ? statsText(stats) : owned.length ? '' : 'Collect a sloth in this world to upgrade it.';
  const bag = byId('shopInventory');
  bag.replaceChildren();
  const actions = byId('shopActions');
  actions.replaceChildren();

  for (const [items, stock, type, verb] of [[foods, world.food, 'feed', 'Feed'], [armour, world.armourBag, 'equip', 'Equip']]) {
    items.forEach(([name, speed, strength], item) => {
      if (!stock[item]) return;
      bag.append(make('li', name + ' × ' + stock[item]));
      if (!stats || type === 'feed' || world.equipped[id] === item) return;
      actions.append(button(verb + ' ' + name + ' (+' + speed + ' speed, +' + strength + ' strength)', { type, id, item }));
    });
  }
  if (!bag.children.length) bag.append(make('li', 'No unused food or armour.'));
  if (!stats) return;
  if (Object.hasOwn(world.equipped, id)) actions.append(button('Remove armour', { type: 'remove', id }));
  const sell = button('Sell for ' + stats.value + ' coins', { type: 'sell', id });
  sell.className = 'sell';
  actions.append(sell);
}

async function purchase(order) {
  if (busy) return;
  if(order.type==="cook" && order.quantity>1 && !confirm("Use ingredients for "+order.quantity+" dishes?")) return;
  if (order.type === 'sell' && !window.confirm('Sell this sloth? It will leave your collection.')) return;
  const worldId = worldSelect.value;
  busy = true;
  render();
  try {
    const latest = user ? (await api('/api/worlds')).worlds : JSON.parse(localStorage.getItem(guestKey) || '[]');
    const index = latest.findIndex(world => world.id === worldId);
    if (index < 0) throw new Error('This world is no longer available.');
    const updated = prepareShop(structuredClone(latest[index]));
    const result = shopOrder(updated, order);
    latest[index] = updated;
    if (user) {
      await api('/api/worlds', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) });
    } else {
      localStorage.setItem(guestKey, JSON.stringify(latest));
    }
    worlds = latest;
    const pack = order.type === 'buy' || order.type === 'buySword';
    byId('shopStatus').textContent = pack ? 'Saved pack rewards to your inventory.' : result;
    if(order.type==="cook") byId("kitchenStatus").textContent=result;
    if (pack) showReveal(result, order);
  } catch (error) {
    if(order.type==="cook") byId("kitchenStatus").textContent=error.message;
    byId('shopStatus').textContent = error.message;
  } finally {
    busy = false;
    render();
  }
}

worldSelect.addEventListener('change', () => { slothSelect.value = ''; render(); });
slothSelect.addEventListener('change', render);
byId('foodStrength').addEventListener('change', render);
try {
  ({ user, worlds } = await loadWorlds());
  for (const world of worlds) worldSelect.add(new Option(world.name, world.id));
  const params = new URLSearchParams(location.search);
  const preferred = params.get('world');
  const filter = byId('foodStrength');
  for (let strength = 3; strength <= Math.max(...foods.map((_, item) => foodPower(item))); strength++) {
    filter.add(new Option('+' + strength + ' trust or more', strength));
  }
  if (Array.from(filter.options).some(option => option.value === params.get('trust'))) filter.value = params.get('trust');
  if (worlds.some(world => world.id === preferred)) worldSelect.value = preferred;
  byId('noWorlds').hidden = worlds.length > 0;
  byId('shopContent').hidden = !worlds.length;
  byId('shopStatus').textContent = '';
  render();
} catch (error) {
  byId('shopStatus').textContent = error.message;
}
