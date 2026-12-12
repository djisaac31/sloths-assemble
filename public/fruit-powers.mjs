export const fruits = [
  { name: 'Galeplum', color: '#63f0ed', rarity: 'Uncommon', effect: 'gale', duration: 6000, speed: 4, strength: -2,
    description: 'Refill stamina and run faster.', awakened: 'Tailwind', upgrade: 'Run even faster for longer.' },
  { name: 'Brambleheart', color: '#ff855b', rarity: 'Uncommon', effect: 'heal', duration: 0, speed: -3, strength: 5,
    description: 'Restore 40 health.', awakened: 'Heartwood', upgrade: 'Restore 65 health.' },
  { name: 'Moonveil Fig', color: '#d6a4ff', rarity: 'Rare', effect: 'veil', duration: 8000, speed: 5, strength: -3,
    description: 'Approach skittish sloths quietly.', awakened: 'Moonshadow', upgrade: 'Stay quiet longer and move faster.' },
  { name: 'Sunstone Pear', color: '#ffe078', rarity: 'Rare', effect: 'ward', duration: 8000, speed: -4, strength: 6,
    description: 'Take half damage temporarily.', awakened: 'Solar Shell', upgrade: 'Reduce incoming damage further.' },
  { name: 'Sparkberry', color: '#fd8ae8', rarity: 'Rare', effect: 'spark', duration: 6500, speed: 5, strength: -2,
    description: 'Your sword recovers faster.', awakened: 'Flash Strike', upgrade: 'Sword hits deal extra damage.' },
  { name: 'Glacier Pomegranate', color: '#94dcff', rarity: 'Epic', effect: 'ward', duration: 10000, speed: -5, strength: 8,
    description: 'Raise an ice shield that halves damage.', awakened: 'Glacier Shell', upgrade: 'The ice shield absorbs more damage.' },
  { name: 'Echo Persimmon', color: '#bdabff', rarity: 'Epic', effect: 'veil', duration: 12000, speed: 7, strength: -4,
    description: 'Muffle your approach for longer.', awakened: 'Silent Rush', upgrade: 'Move faster while muffled.' },
  { name: 'Dawnheart Melon', color: '#fff0a1', rarity: 'Mythic', effect: 'dawn', duration: 9000, speed: 9, strength: -5,
    description: 'Spring higher and surge forward with elastic energy.', awakened: 'Sunburst Rebound', upgrade: 'Jump higher and absorb half of incoming damage.' }
];

export function masteryTier(uses = 0) {
  return uses >= 8 ? 2 : uses >= 3 ? 1 : 0;
}

export function fruitLevel(index) {
  return index % 4;
}

export function assignFruit(world, index, slothId) {
  if (!world.fruits?.includes(index) || world.eatenFruits?.includes(index) ||
      Object.values(world.slothFruits || {}).includes(index)) return false;
  if (slothId === undefined) {
    (world.eatenFruits ??= []).push(index);
    world.equippedFruit = index;
  } else {
    if (world.slothFruits?.[slothId] !== undefined) return false;
    (world.slothFruits ??= {})[slothId] = index;
    if (world.equippedFruit === index) delete world.equippedFruit;
  }
  return true;
}
