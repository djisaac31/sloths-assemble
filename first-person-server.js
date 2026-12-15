const crypto = require('node:crypto');
const roomLayout = import('./public/room-layout.mjs');
const maps = import('./public/biome-map.mjs');
const powers = import('./public/fruit-powers.mjs');
const rooms = new Map();
const bossRules = import('./public/biome-bosses.mjs');
const foodRules = import('./public/garden-data.mjs');
const catalogue = import('./public/world-data.mjs');

function inSwordRange(grid, player, target, reach = 2.45) {
  const dx = target.x - player.x, dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  return distance <= reach &&
    (distance < .05 || (dx * Math.cos(player.angle) + dy * Math.sin(player.angle)) / distance >= .68) &&
    clear(grid, player, target);
}

function hurtExplorer(player, damage, now) {
  player.health = Math.max(0, player.health - damage);
  if (!player.health) {
    Object.assign(player, { x: player.spawnX, y: player.spawnY, health: 100, safeUntil: now + 2200 });
    player.respawns = (player.respawns || 0) + 1;
  }
}


function openAt(grid, x, y) {
  return grid[Math.floor(y)]?.[Math.floor(x)] === 0;
}

function clear(grid, from, to) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / .16));
  for (let i = 1; i <= steps; i++) {
    if (!openAt(grid, from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps)) return false;
  }
  return true;
}

function updateWildlife(room, now) {
  if (room.mode !== 'explore') return;
  const dt = Math.min(.25, (now - room.wildAt) / 1000);
  room.wildAt = now;
  if (room.sloths.length < 6 && now >= room.spawnAt) {
    const index = room.sloths.length;
    const available = room.spawnTiles.filter(([x, y]) =>
      room.sloths.every(sloth => Math.hypot(x + .5 - sloth.x, y + .5 - sloth.y) > 2));
    const [x, y] = available[crypto.randomInt(available.length)] ?? [8 + index * 2, 3];
    room.sloths.push({ id: room.nextSlothId++, kind: crypto.randomInt(5), hits: 0, health: 3, x: x + .5, y: y + .5,
      angle: Math.random() * Math.PI * 2 });
    room.spawnAt = now + 2400;
  }
  for (const sloth of room.sloths) {
    const x = sloth.x + Math.cos(sloth.angle) * dt * .55;
    const y = sloth.y + Math.sin(sloth.angle) * dt * .55;
    if (openAt(room.grid, x, y)) { sloth.x = x; sloth.y = y; }
    else sloth.angle += 1.8;
  }
}

async function firstPersonApi({ req, res, pathname, session, sendJson, readBody, allowedOrigin, readUsers, updateUsers }) {
  const reply = (status, data) => sendJson(res, status, data);
  const error = (status, message) => reply(status, { error: message });
  if (!session) return error(401, 'Sign in to play multiplayer.');
  if (req.method !== 'POST') return error(405, 'Use POST for room actions.');
  if (!allowedOrigin(req)) return error(403, 'Request blocked.');
  const input = await readBody(req);
  if (!input || typeof input !== 'object') return error(400, 'Invalid room action.');
  const action = pathname.split('/').at(-1);
  const fruitCatalog = await powers;
  const creating = action === 'create' || action === 'resume';
  const joining = creating || action === 'join';
  const exploration = action === 'resume' || input.mode === 'explore';
  const { createBoss, tickBoss } = await bossRules;
  const { trustNeeded } = await foodRules;
  const { varieties } = await catalogue;
  const accountSave = action === 'resume' ? (await readUsers()).find(user => user.id === session.userId)?.sharedWorld : null;
  if (action === 'resume' && !accountSave) return error(404, 'Save a shared world before resuming.');
  let notice = '';
  const saved = joining && input.worldId ? (await readUsers())
    .find(user => user.id === session.userId)?.worlds?.find(world => world.id === input.worldId) : null;
  const arena = action === 'create' && input.mode === 'duel' ? await roomLayout : null;
  const worldMaps = creating && exploration ? await maps : null;
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.updated > 30 * 60 * 1000) rooms.delete(code);
    else if (room.mode === 'explore') {
      room.players = room.players.filter(player => now - player.seen <= 45000);
      if (!room.players.length) rooms.delete(code);
    }
  }

  let room;
  if (creating) {
    if (!arena && !worldMaps) return error(400, 'Choose exploration or a duel.');
    room = [...rooms.values()].find(entry =>
      entry.players.some(player => player.slot === 0 && player.id === session.userId));
    if (room && room.mode !== (exploration ? 'explore' : 'duel')) return error(409, 'Reopen your existing room and leave it before changing modes.');
    if (!room) {
      if (rooms.size >= 300) return error(429, 'Too many rooms are open. Try again shortly.');
      const seed = accountSave?.seed ?? crypto.randomBytes(4).readUInt32LE();
      const map = worldMaps?.buildBiomeMap(seed, 0);
      const grid = arena ? arena.buildDuelMap() : map.grid;
      let code;
      do { code = crypto.randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(code));
      room = { code, mode: exploration ? 'explore' : 'duel', seed, grid, players: [], winner: null, updated: now,
        hostId: session.userId, pvp: accountSave?.pvp ?? (!exploration || input.pvp === true),
        sloths: accountSave?.sloths ?? [], nextSlothId: accountSave?.nextSlothId ?? 0,
        tamed: accountSave?.tamed ?? [], defeated: accountSave?.defeated ?? 0,
        boss: exploration ? { ...(accountSave?.boss ?? createBoss(0)), attackAt: 0, readyAt: 0 } : null,
        wildAt: now, spawnAt: now,
        spawnTiles: map?.innerTiles.filter(([x, y]) => Math.hypot(x - 3, y - 3) < 19) };
      rooms.set(code, room);
    }
  } else {
    const code = String(input.code ?? '').trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(code)) return error(400, 'Enter the six-character room code shared by the host.');
    room = rooms.get(code);
    if (!room) return error(404, 'Room expired or the code was incorrect.');
  }
  let player = room.players.find(entry => entry.id === session.userId);
  if (joining && !player) {
    if (room.players.length >= 2 || room.winner) return error(409, 'This room is full or the duel has ended.');
    const slot = room.players.some(entry => entry.slot === 0) ? 1 : 0;
    const equipped = saved?.equippedFruit;
    const fruit = saved?.eatenFruits?.includes(equipped) ? equipped : null;
    player = {
      id: session.userId, slot, name: session.username, x: room.mode === 'duel' ? (slot ? 9.5 : 2.5) : 3.5,
      y: room.mode === 'duel' ? 5.5 : (slot ? 4.5 : 3.5), angle: slot ? Math.PI : 0,
      health: 100, spawnX: room.mode === 'duel' ? (slot ? 9.5 : 2.5) : 3.5,
      spawnY: room.mode === 'duel' ? 5.5 : (slot ? 4.5 : 3.5), safeUntil: 0, seen: now, attackAt: 0, powerAt: 0, effectUntil: 0, fruit,
      mastery: fruitCatalog.masteryTier(saved?.fruitMastery?.[fruit])
    };
    room.players.push(player);
  }
  if (!player) return error(403, 'Join the room before playing.');
  if (action === 'leave') {
    if (room.mode === 'duel' && room.players.length === 2 && !room.winner) room.winner = room.players.find(entry => entry !== player).id;
    room.players = room.players.filter(entry => entry !== player);
    if (!room.players.length) rooms.delete(room.code);
    return reply(200, { ok: true });
  }
  if (action === 'save') {
    if (room.mode !== 'explore' || room.hostId !== session.userId) return error(403, 'Only the host can save this shared world.');
    const { seed, pvp, sloths, nextSlothId, tamed, defeated, boss } = room;
    const saved = structuredClone({ seed, pvp, sloths, nextSlothId, tamed, defeated, boss });
    const ok = await updateUsers(users => {
      const account = users.find(user => user.id === session.userId);
      if (!account) return false;
      account.sharedWorld = saved;
      return true;
    });
    return ok ? reply(200, { ok: true }) : error(401, 'Sign in again to save.');
  }
  if (!['create', 'resume', 'join', 'sync'].includes(action)) return error(404, 'Unknown room action.');

  const opponent = room.players.find(entry => entry !== player);
  if (action === 'sync' && !room.winner) {
    const { x, y, angle } = input;
    const power = fruitCatalog.fruits[player.fruit];
    const effect = now < player.effectUntil ? power?.effect : '';
    const speed = effect === 'gale' || effect === 'dawn' ? 8 : 5.5;
    const maxMove = .12 + speed * Math.min(.5, Math.max(0, now - player.seen) / 1000);
    if (Number.isFinite(angle)) player.angle = angle % (2 * Math.PI);
    if ([x, y].every(Number.isFinite) && Math.hypot(x - player.x, y - player.y) <= maxMove &&
        clear(room.grid, player, { x, y })) {
      player.x = x;
      player.y = y;
    }
    if (room.mode === 'explore') {
      const sloth = room.sloths.find(entry => entry.id === input.slothId);
      if (input.offer === true && sloth && now >= (player.offerAt || 0) && inSwordRange(room.grid, player, sloth, 2.8)) {
        player.offerAt = now + 450;
        sloth.hits += 5;
        const needed = trustNeeded(sloth.kind);
        notice = varieties[sloth.kind][0] + ' · ' + Math.min(sloth.hits, needed) + '/' + needed + ' trust';
        if (sloth.hits >= needed) {
          room.tamed.push({ kind: sloth.kind, name: player.name });
          if (room.tamed.length > 100) room.tamed.shift();
          room.sloths = room.sloths.filter(entry => entry !== sloth);
          notice = varieties[sloth.kind][0] + ' joined the shared camp.';
        }
      }
      if (input.attack === true && now >= player.attackAt && (input.boss || sloth)) {
        player.attackAt = now + 560;
        const enemy = input.boss === true ? room.boss : sloth;
        if (enemy?.health && inSwordRange(room.grid, player, enemy)) {
          enemy.health--;
          notice = (enemy.name ?? varieties[enemy.kind][0]) + ' · ' + enemy.health + ' HP';
          if (!enemy.health && sloth && enemy === sloth) {
            room.sloths = room.sloths.filter(entry => entry !== sloth);
            room.defeated++;
          }
        }
      }
      if (room.boss?.health) {
        const closest = room.players.reduce((nearest, entry) =>
          Math.hypot(entry.x - room.boss.x, entry.y - room.boss.y) <
          Math.hypot(nearest.x - room.boss.x, nearest.y - room.boss.y) ? entry : nearest, player);
        const damage = tickBoss(room.boss, closest, now);
        if (damage) for (const entry of room.players) {
          if (now >= entry.safeUntil && Math.hypot(entry.x - room.boss.x, entry.y - room.boss.y) <= room.boss.hitReach &&
              clear(room.grid, room.boss, entry)) hurtExplorer(entry, damage, now);
        }
      }
    }
    if (room.pvp && opponent) {
      if (now - opponent.seen > 45000) {
        if (room.mode === 'duel') room.winner = player.id;
      }
      else {
        if (room.mode === 'duel' && input.power === true && power && now >= player.powerAt) {
          player.powerAt = now + (player.mastery === 2 ? 18000 : 25000);
          player.effectUntil = now + power.duration;
          if (power.effect === 'heal') player.health = Math.min(100, player.health + (player.mastery ? 50 : 40));
        }
        if (input.attack === true && now >= player.attackAt) {
          player.attackAt = now + (effect === 'spark' ? 360 : 560);
          const dx = opponent.x - player.x, dy = opponent.y - player.y;
          const distance = Math.hypot(dx, dy);
          const facing = (dx * Math.cos(player.angle) + dy * Math.sin(player.angle)) / Math.max(distance, .01);
          if (distance <= 2.45 && facing >= .68 && now >= opponent.safeUntil && clear(room.grid, player, opponent)) {
            const shield = now < opponent.effectUntil && fruitCatalog.fruits[opponent.fruit]?.effect === 'ward';
            const damage = Math.round((effect === 'spark' ? 22 : 17) * (shield ? .5 : 1));
            opponent.health = Math.max(0, opponent.health - damage);
            if (!opponent.health && room.mode === 'duel') room.winner = player.id;
            else if (!opponent.health) {
              Object.assign(opponent, { x: opponent.spawnX, y: opponent.spawnY, health: 100, safeUntil: now + 2200 });
              opponent.respawns = (opponent.respawns || 0) + 1;
            }
          }
        }
      }
    }
  }
  updateWildlife(room, now);
  player.seen = now;
  room.updated = now;
  return reply(creating ? 201 : 200, {
    code: room.code, mode: room.mode, seed: room.seed, pvp: room.pvp, sloths: room.sloths, boss: room.boss ? { ...room.boss, attackAt: room.boss.attackAt ? 1 : 0 } : null,
    host: room.hostId === player.id, tamedCount: room.tamed.length, defeated: room.defeated, notice,
    player: { x: player.x, y: player.y, angle: player.angle, health: player.health, fruit: player.fruit,
      powerAt: player.powerAt, effectUntil: player.effectUntil, respawns: player.respawns || 0 },
    peer: opponent && now - opponent.seen <= 45000 ? {
      name: opponent.name, x: opponent.x, y: opponent.y, health: opponent.health, angle: opponent.angle, avatar: opponent.slot,
      hiddenOnMap: now < opponent.effectUntil && fruitCatalog.fruits[opponent.fruit]?.effect === 'veil'
    } : null,
    result: room.winner ? (room.winner === player.id ? 'win' : 'loss') : null
  });
}

module.exports = { firstPersonApi };
