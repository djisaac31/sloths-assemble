export const swords = [
  { name: 'Camp Sword', rarity: 'Starter', hits: 1, reach: 2.45, recovery: 420, color: '#b9d1db' },
  { name: 'Bramble Cutter', rarity: 'Common', hits: 1, reach: 2.75, recovery: 360, color: '#b3e893' },
  { name: 'Riverglass Blade', rarity: 'Uncommon', hits: 1, reach: 2.9, recovery: 305, color: '#77dce8' },
  { name: 'Sunforge Saber', rarity: 'Rare', hits: 2, reach: 2.8, recovery: 460, color: '#ffd36e' },
  { name: 'Moonsteel Edge', rarity: 'Epic', hits: 2, reach: 2.9, recovery: 325, color: '#dcb4ff' }
];

export const swordPacks = [
  { name: 'Trail Blade Pack', price: 28, drops: [[1, 74], [2, 24], [3, 2]] },
  { name: 'Summit Blade Pack', price: 90, drops: [[2, 56], [3, 36], [4, 8]] }
];

export function equippedSword(world) {
  return swords[world.sword] || swords[0];
}

export function swordOrder(world, order, random) {
  if (order.type === 'equipSword') {
    const id = order.item;
    if (id !== 0 && !world.swords?.includes(id)) throw new Error('You do not own that sword.');
    world.sword = id;
    return 'Equipped ' + swords[id].name + '.';
  }
  const pack = swordPacks[order.item];
  if (!pack || world.coins < pack.price) throw new Error('You need more coins for this sword pack.');
  let roll = random() * 100;
  const drop = pack.drops.find(([, chance]) => (roll -= chance) < 0);
  const id = drop[0];
  const duplicate = world.swords?.includes(id);
  const refund = duplicate ? Math.floor(pack.price / 2) : 0;
  world.coins -= pack.price - refund;
  if (!duplicate) (world.swords ??= []).push(id);
  return { name: pack.name, items: [swords[id].name], rarity: swords[id].rarity,
    bonus: duplicate ? 'Duplicate refund · ' + refund + ' coins' : null };
}
