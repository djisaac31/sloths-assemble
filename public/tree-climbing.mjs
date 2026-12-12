const faces = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function findTrunk(sloth, cell) {
  const tileX = Math.floor(sloth.x), tileY = Math.floor(sloth.y);
  let nearest, range = 2.4;
  for (let y = tileY - 2; y <= tileY + 2; y++) {
    for (let x = tileX - 2; x <= tileX + 2; x++) {
      if (cell(x + .5, y + .5) !== 1) continue;
      for (const [dx, dy] of faces) {
        const spot = { x: x + .5 + dx * .58, y: y + .5 + dy * .58 };
        const distance = Math.hypot(spot.x - sloth.x, spot.y - sloth.y);
        if (distance >= range || cell(spot.x, spot.y)) continue;
        const steps = Math.ceil(distance / .16);
        let clear = true;
        for (let step = 1; step < steps; step++) {
          const fraction = step / steps;
          if (cell(sloth.x + (spot.x - sloth.x) * fraction, sloth.y + (spot.y - sloth.y) * fraction)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        nearest = { ...spot, treeX: x, treeY: y };
        range = distance;
      }
    }
  }
  return nearest;
}

export function updateTreeClimb(sloth, now, dt, cell, canStart) {
  sloth.nextClimb ??= now + 2500 + (sloth.id % 11) * 840;
  if (!sloth.climb) {
    if (!canStart || now < sloth.nextClimb) return false;
    sloth.nextClimb = now + 6000 + Math.random() * 4000;
    const trunk = findTrunk(sloth, cell);
    if (!trunk) return false;
    sloth.climb = { ...trunk, phase: 'approach' };
  }

  const climb = sloth.climb;
  if (cell(climb.treeX + .5, climb.treeY + .5) !== 1) climb.phase = 'down';
  if (climb.phase === 'approach') {
    const dx = climb.x - sloth.x, dy = climb.y - sloth.y;
    const distance = Math.hypot(dx, dy);
    const step = Math.min(distance, dt * .95);
    if (distance > 0) {
      sloth.x += dx / distance * step;
      sloth.y += dy / distance * step;
    }
    sloth.running = true;
    if (distance < .02) climb.phase = 'up';
  } else if (climb.phase === 'up') {
    sloth.elevation = Math.min(1.40, (sloth.elevation || 0) + dt * .64);
    if (sloth.elevation >= 1.40) {
      climb.phase = 'rest';
      climb.restUntil = now + 2700 + Math.random() * 2400;
    }
  } else if (climb.phase === 'rest') {
    if (now >= climb.restUntil) climb.phase = 'down';
  } else {
    sloth.elevation = Math.max(0, (sloth.elevation || 0) - dt * .74);
    if (sloth.elevation === 0) {
      sloth.climb = null;
      sloth.nextClimb = now + 9500 + Math.random() * 4500;
    }
  }
  return true;
}
