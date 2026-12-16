import { armour, armourPacks, foods, packs, slothStats, slothKind, ownsSloth, fusionRecipes, isWildId, exclusiveSquads } from './world-data.mjs?v=85';

import { swordOrder } from './swords.mjs?v=69';

export function prepareShop(world) {
  world.sold ??= [];
  world.coins ??= world.tamed.length * 8;
  world.food = foods.map((_, index) => world.food?.[index] ?? 0);
  world.meals ??= {};
  world.armourBag = armour.map((_, index) => world.armourBag?.[index] ?? 0);
  world.equipped ??= {};
  world.squads = exclusiveSquads(world.squads || []);
  world.fusions ??= {};
  return world;
}

export const bonusChance = .2;
const inventoryLimit = 1000;

function checkInventorySpace(stock, items, label) {
  const counts = new Map();
  for (const item of items) {
    const count = (counts.get(item) || 0) + 1;
    if ((stock[item] || 0) + count > inventoryLimit) {
      throw new Error('Your ' + label + ' bag is full for this item.');
    }
    counts.set(item, count);
  }
}

export function foodDrop(tiers, random) {
  let roll = Math.floor(random() * 10_000);
  for (const [rarity, odds, items] of tiers) {
    const weight = Math.round(odds * 100);
    if (roll < weight) return { rarity, item: items[Math.floor(random() * items.length)] };
    roll -= weight;
  }
  throw new Error('Invalid pack odds.');
}

import {cook} from './kitchen.mjs';
export function shopOrder(world, order, random = Math.random) {
  if (order.type === 'cook') return cook(world.food,order.item,order.quantity);
  if (order.type === 'buySword' || order.type === 'equipSword') return swordOrder(world, order, random);
  if (order.type === 'fuse') {
    const recipe = fusionRecipes.find(entry => entry.id === order.recipe);
    const parents = order.parents;
    if (!recipe || world.tamed.includes(recipe.id) || !Array.isArray(parents) ||
        parents.length !== 2 || parents[0] === parents[1] ||
        !parents.every((id, index) => isWildId(id) && ownsSloth(world, id) && slothKind(world, id) === recipe.parents[index])) {
      throw new Error('Choose two eligible parents. Each hybrid can be created once per world.');
    }
    checkInventorySpace(world.armourBag,
      parents.filter(id => Object.hasOwn(world.equipped, id)).map(id => world.equipped[id]), 'armour');
    for (const id of parents) {
      if (!Object.hasOwn(world.equipped, id)) continue;
      world.armourBag[world.equipped[id]]++;
      delete world.equipped[id];
    }
    world.fusions[recipe.id] = [...parents];
    world.tamed.push(recipe.id);
    world.squads = world.squads.map(squad => ({ ...squad, members: squad.members.filter(id => !parents.includes(id)) }))
      .filter(squad => squad.members.length >= 2);
    return 'Created ' + slothStats(world, recipe.id).name + '!';
  }
  if (order.type === 'squad') {
    const name = order.name.trim();
    const members = [...new Set(order.members)];
    if (!name || name.length > 32) throw new Error('Enter a squad name with up to 32 characters.');
    if (world.squads.length >= 10) throw new Error('This world already has 10 saved squads.');
    if (members.length < 2 || members.length > 10 || members.some(id => !ownsSloth(world, id))) {
      throw new Error('Choose 2–10 different owned sloths.');
    }
    const assigned = new Set(world.squads.flatMap(squad => squad.members));
    if (members.some(id => assigned.has(id))) {
      throw new Error('One of these sloths is already in a squad. Disband that squad to free it.');
    }
    world.squads.push({ id: order.squadId, name, members });
    return 'Saved ' + name + '.';
  }
  if (order.type === 'removeSquad') {
    world.squads = world.squads.filter(squad => squad.id !== order.squadId);
    return 'Squad disbanded. Its sloths can join another squad.';
  }
  if (order.type === 'buy') {
    const listing = (order.armour ? armourPacks : packs)[order.item];
    if (!listing) throw new Error('Choose a pack.');
    const [name, price, contents] = listing;
    if (world.coins < price) throw new Error('You need more coins.');
    if (!order.armour) {
      const { rarity, item } = foodDrop(contents, random);
      checkInventorySpace(world.food, [item], 'food');
      world.coins -= price;
      world.food[item]++;
      return { name, items: [foods[item][0]], rarity, bonus: null };
    }
    const stock = world.armourBag;
    const bonusOptions = [...new Set(contents)];
    const bonus = random() < bonusChance ? bonusOptions[Math.floor(random() * bonusOptions.length)] : null;
    const rewards = bonus === null ? contents : [...contents, bonus];
    checkInventorySpace(stock, rewards, 'armour');
    world.coins -= price;
    for (const item of rewards) stock[item]++;
    return {
      name, items: contents.map(item => armour[item][0]),
      bonus: bonus === null ? null : armour[bonus][0]
    };
  }
  const { id, item } = order;
  if (!ownsSloth(world, id)) throw new Error('Choose an owned sloth.');
  const stats = slothStats(world, id);
  function removeArmour() {
    if (!Object.hasOwn(world.equipped, id)) return;
    const previous = world.equipped[id];
    checkInventorySpace(world.armourBag, [previous], 'armour');
    world.armourBag[previous]++;
    delete world.equipped[id];
  }
  if (order.type === 'feed') {
    if (!foods[item] || !world.food[item] || stats.evolution >= 20) throw new Error('That food cannot be used.');
    world.food[item]--;
    (world.meals[id] ||= []).push(item);
    return stats.name + ' evolved.';
  }
  if (order.type === 'equip') {
    if (!armour[item] || !world.armourBag[item] || world.equipped[id] === item) throw new Error('That armour is unavailable.');
    removeArmour();
    world.armourBag[item]--;
    world.equipped[id] = item;
    return 'Equipped ' + armour[item][0] + ' on ' + stats.name + '.';
  }
  if (order.type === 'remove') {
    removeArmour();
    return 'Returned armour to your bag.';
  }
  if (order.type === 'sell') {
    removeArmour();
    world.sold.push(id);
    world.squads = world.squads.map(squad => ({ ...squad, members: squad.members.filter(member => member !== id) }))
      .filter(squad => squad.members.length >= 2);
    const payout = Math.min(stats.value, 10000 - world.coins);
    world.coins += payout;
    return 'Sold ' + stats.name + ' for ' + payout + ' coins.';
  }
  throw new Error('Choose a shop action.');
}
