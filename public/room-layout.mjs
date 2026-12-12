export function buildDuelMap() {
  return Array.from({ length: 12 }, (_, y) => Array.from({ length: 12 }, (_, x) => {
    if (x === 0 || y === 0 || x === 11 || y === 11) return 2;
    return (x === 5 || x === 6) && (y === 3 || y === 8) ? 1 : 0;
  }));
}
