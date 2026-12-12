import { seedSitesPerBiome } from './biome-goals.mjs?v=47';

const previousSizes = [36, 42, 48, 54];
const biomeSizes = [60, 72, 84, 96];
export function biomeSize(level) { return biomeSizes[level]; }

export function buildBiomeMap(worldSeed, level) {
  const previous = buildLayout(worldSeed, level, previousSizes[level]);
  const expanded = buildLayout(worldSeed, level, biomeSize(level), previous.grid);
  const oldSize = previous.grid.length;
  const outerTiles = expanded.spawnTiles.filter(([x, y]) => x >= oldSize || y >= oldSize);
  const spawnTiles = [...previous.spawnTiles.slice(0, 12), ...outerTiles, ...previous.spawnTiles.slice(12)];
  // Change the material of existing obstacles so seeds, paths and saves remain reachable.
  for (let y = 2; y < expanded.grid.length - 2; y++) {
    for (let x = 2; x < expanded.grid.length - 2; x++) {
      if (expanded.grid[y][x] !== 1 || (x < 9 && y < 5)) continue;
      const ridge = Math.sin((x + level * 4) * .19 + Math.sin(y * .27)) + Math.cos(y * .28 - x * .13);
      if (ridge > [1.32, .94, 1.07, .35][level]) expanded.grid[y][x] = 3;
    }
  }
  return { ...expanded, spawnTiles, seedTiles: previous.seedTiles, innerTiles: previous.spawnTiles };
}

function buildLayout(worldSeed, level, size, previous) {
  let seed = (worldSeed + Math.imul(level + 1, 0x9e3779b1)) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const density = [.15, .26, .19, .12][level];
  const stride = [8, 7, 9, 10][level];
  const lanes = [2, 1, 2, 3][level];
  const phaseX = Math.floor(random() * stride);
  const phaseY = Math.floor(random() * stride);
  const grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) return 2;
    if (previous && y < previous.length - 1 && x < previous.length - 1) return previous[y][x];
    if ((x < 7 && y < 5) || x === 3 || y === 3) return 0;
    if ((x + phaseX) % stride < lanes || (y + phaseY) % stride < lanes) return 0;
    return random() < density ? 1 : 0;
  }));

  const reachable = new Set([3 * size + 3]);
  const queue = [[3, 3]];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const [x, y] = queue[cursor];
    for (const [nextX, nextY] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const key = nextY * size + nextX;
      if (grid[nextY]?.[nextX] !== 0 || reachable.has(key)) continue;
      reachable.add(key);
      queue.push([nextX, nextY]);
    }
  }
  const spawnTiles = queue.filter(([x, y]) => x >= 2 && y >= 2 && x < size - 2 && y < size - 2 && (x >= 7 || y >= 5));
  for (let i = spawnTiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [spawnTiles[i], spawnTiles[j]] = [spawnTiles[j], spawnTiles[i]];
  }
  const seedTiles = [[5, 3], ...spawnTiles.slice(-seedSitesPerBiome + 1)];
  return { grid, reachable, spawnTiles, seedTiles };
}

export function nextSeedStep(grid, x, y, seedTiles, collected) {
  const size = grid.length;
  const start = y * size + x;
  const targets = new Set(seedTiles.flatMap(([column, row], index) =>
    collected.includes(index) ? [] : [row * size + column]));
  if (!targets.size) return null;
  const queue = [{ x, y, step: { x, y }, distance: 0 }];
  const seen = new Set([start]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (targets.has(current.y * size + current.x)) return current;
    for (const [nextX, nextY] of [[current.x + 1, current.y], [current.x - 1, current.y],
      [current.x, current.y + 1], [current.x, current.y - 1]]) {
      const key = nextY * size + nextX;
      if (grid[nextY]?.[nextX] !== 0 || seen.has(key)) continue;
      seen.add(key);
      queue.push({ x: nextX, y: nextY, distance: current.distance + 1,
        step: current.distance ? current.step : { x: nextX, y: nextY } });
    }
  }
  return null;
}

export function findTrailShortcut({ grid, reachable }) {
  const size = grid.length;
  const candidates = [];
  for (let y = 2; y < 22; y++) {
    for (let x = 2; x < 22; x++) {
      if (grid[y][x] !== 1 && grid[y][x] !== 3) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const ax = x - dx, ay = y - dy;
        const bx = x + dx, by = y + dy;
        if (!reachable.has(ay * size + ax) || !reachable.has(by * size + bx)) continue;
        candidates.push({ x, y, ax, ay, bx, by, distance: Math.abs(ax - 3) + Math.abs(ay - 3) });
      }
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  for (const { x, y, ax, ay, bx, by } of candidates) {
    if (nextSeedStep(grid, ax, ay, [[bx, by]], [])?.distance >= 4) {
      return { x, y, approach: { x: ax + .5, y: ay + .5 } };
    }
  }
  return null;
}
