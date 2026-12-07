const captureRadius = 11;
const auraRadius = 20;
const captureSeconds = 3;

function nearby(unit, point, radius) {
  return Math.hypot(unit.x - point.x, unit.y - point.y) <= radius;
}

function createLookout() { return { x: 50, y: 50, owner: null, target: null, progress: 0, contested: false }; }

function updateLookout(point, units, seconds) {
  const teams = new Set(units.filter(unit => unit.hp > 0 && nearby(unit, point, captureRadius)).map(unit => unit.side));
  point.contested = teams.size > 1;
  const onlyTeam = teams.size === 1 ? [...teams][0] : null;
  if (onlyTeam === null || onlyTeam === point.owner) {
    point.target = null;
    point.progress = 0;
    return;
  }
  if (onlyTeam !== point.target) {
    point.target = onlyTeam;
    point.progress = 0;
  }
  point.progress += seconds;
  if (point.progress + Number.EPSILON >= captureSeconds) {
    point.owner = onlyTeam;
    point.target = null;
    point.progress = 0;
  }
}

function lookoutBoost(point, unit) {
  return point.owner === unit.side && nearby(unit, point, auraRadius) ? 1.25 : 1;
}

module.exports = { createLookout, updateLookout, lookoutBoost, captureSeconds };
