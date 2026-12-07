import { varieties } from './world-data.mjs?v=30';

export function dexMatches(query, rarity) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return varieties.flatMap(([name, , tier], kind) => {
    const text = (name + ' ' + tier).toLowerCase();
    return (!rarity || tier === rarity) && words.every(word => text.includes(word)) ? [kind] : [];
  });
}
