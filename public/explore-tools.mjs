export function sprintFrame(stamina, exhausted, wantsSprint, moving, dt) {
  const sprinting = moving && wantsSprint && !exhausted && stamina > 0;
  const next = Math.max(0, Math.min(100, stamina + dt * (sprinting ? -28 : 19)));
  return { stamina: next, exhausted: next === 0 || (exhausted && next < 30), sprinting };
}

export function campDirection(player, camp) {
  const dx = camp.x - player.x, dy = camp.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < .8) return 'At camp';
  const heading = Math.atan2(dy, dx) - player.angle;
  const relative = Math.atan2(Math.sin(heading), Math.cos(heading));
  const direction = Math.abs(relative) < Math.PI / 6 ? 'ahead' :
    Math.abs(relative) > Math.PI * 5 / 6 ? 'behind you' : relative > 0 ? 'to your right' : 'to your left';
  return 'Camp ' + direction + ' · ' + Math.round(distance) + ' blocks';
}
