export const canopyHeight = 2.45;
export const climbSpeed = 1.65;

export function nearbyClimbableTree(player, cell) {
  const tileX = Math.floor(player.x), tileY = Math.floor(player.y);
  let nearest, range = .96;
  for (let y = tileY - 1; y <= tileY + 1; y++) {
    for (let x = tileX - 1; x <= tileX + 1; x++) {
      if (cell(x + .5, y + .5) !== 1) continue;
      const distance = Math.hypot(player.x - x - .5, player.y - y - .5);
      if (distance >= range) continue;
      nearest = { x, y };
      range = distance;
    }
  }
  return nearest;
}

export function climbElevation(height, direction, seconds) {
  return Math.max(0, Math.min(canopyHeight, height + direction * climbSpeed * seconds));
}
