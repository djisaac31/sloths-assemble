const {visible} = require('./workers');
const difficulties = {
  easy: { label: 'Easy', slots: 1, groupSize: 1, delay: 6500, interval: 1800, strength: 3, speed: 5 },
  normal: { label: 'Normal', slots: 2, groupSize: 2, delay: 2400, interval: 900, strength: 8, speed: 10 },
  hard: { label: 'Hard', slots: 4, groupSize: 3, delay: 850, interval: 400, strength: 15, speed: 16 }
};

function practiceOpponent(difficulty, limit) {
  const config = Object.hasOwn(difficulties, difficulty) && difficulties[difficulty];
  if (!config) return null;
  const species = [['Branchuff', 'Fire Breath'], ['Lunaloft', 'Vine Snare'], ['Crownclasp', 'Crown Slam']];
  const squad = Array.from({ length: Math.min(config.slots, limit) }, () =>
    Array.from({ length: config.groupSize }, (_, member) => ({
      name: species[member][0], ability: species[member][1], strength: config.strength, speed: config.speed
    })));
  return { name: config.label + ' AI', id: null, ready: true, squad };
}

function startAI(room, now) {
  if (room.difficulty) room.aiNext = now + difficulties[room.difficulty].delay;
}

function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function orderAI(room, now, fireBreath) {
  if (!room.difficulty || now < room.aiNext) return;
  room.aiNext = now + difficulties[room.difficulty].interval;
  const enemies = room.units.filter(unit => unit.side === 0 && unit.hp > 0 && visible(room,1,unit));
  const units = room.units.filter(unit => unit.side === 1 && unit.hp > 0);
  for (const [index, unit] of units.entries()) {
    if (unit.stunned > now) continue;
    const enemy = enemies.reduce((nearest, candidate) =>
      !nearest || distance(unit, candidate) < distance(unit, nearest) ? candidate : nearest, null);
    unit.target = null;
    unit.targetBase = null;
    unit.goal = null;
    if (room.difficulty === 'hard' && unit.abilities.includes('Fire Breath') && enemy && distance(unit, enemy) <= 16 &&
        now >= (unit.cooldowns['Fire Breath'] || 0)) fireBreath(unit, now);
    if (room.difficulty === 'hard' && enemy && distance(room.bases[1], enemy) <= 24) {
      unit.target = enemy.id;
    } else if (room.difficulty !== 'easy' && index === 0 && room.lookout.owner !== 1) {
      if (enemy && distance(enemy, room.lookout) <= 11) unit.target = enemy.id;
      else unit.goal = { x: room.lookout.x, y: room.lookout.y };
    } else if (room.difficulty === 'normal' && enemy && distance(unit, enemy) <= 12) {
      unit.target = enemy.id;
    } else {
      unit.targetBase = 0;
    }
  }
}

module.exports = { practiceOpponent, startAI, orderAI };
