export const challengeInfo = [
  ['Bramble Patch', 'Red brambles hurt if you stand in them. Skirt the patch.'],
  ['Deep Moss', 'Dark moss slows your steps. Use the clear lanes to move faster.'],
  ['Moonlit Crossing', 'Pale stepping stones appear in waves. Time your crossing or take the dry route.'],
  ['Summit Gusts', 'The exposed golden ridge catches gusts. Shelter outside it when the wind picks up.']
];

export const terrainColors = {
  bramble: '#a64b51', moss: '#254d3f', water: '#3e6ba2', stone: '#b7c8e0', ridge: '#dca46a'
};

export function terrainAt(level, x, y, now) {
  if (level === 0 && x >= 8 && x < 12 && y >= 6 && y < 10) return 'bramble';
  if (level === 1 && x >= 7 && x < 16 && y >= 8 && y < 12) return 'moss';
  if (level === 2 && x >= 8 && x < 12 && y >= 7 && y < 17) {
    const steppingLane = y === 11 || y === 12;
    return steppingLane && now % 3600 < 2000 ? 'stone' : 'water';
  }
  if (level === 3 && x >= 9 && x < 15 && y >= 6 && y < 18) return 'ridge';
  return '';
}

export function challengeEffects(level, x, y, now) {
  const terrain = terrainAt(level, Math.floor(x), Math.floor(y), now);
  return {
    terrain, speed: terrain === 'water' ? .48 : terrain === 'moss' ? .58 : 1,
    damage: terrain === 'bramble' ? 5 : terrain === 'water' ? 6 : 0,
    push: terrain === 'ridge' && now % 4800 >= 3400 ? (Math.floor(now / 4800) % 2 ? -2.2 : 2.2) : 0
  };
}
