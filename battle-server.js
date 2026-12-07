const { randomInt } = require('node:crypto');
const rooms = new Map();
const catalogue = import('./public/world-data.mjs');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function player(session) {
  return { id: session.userId, name: session.username, squad: [], ready: false };
}

function roomCode() {
  let code;
  do {
    code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function tick(room, now) {
  if (room.phase !== 'battle') return;
  const dt = Math.min((now - room.updated) / 1000, .35);
  room.updated = now;
  for (const unit of room.units) {
    if (unit.hp <= 0 || unit.stunned > now) continue;
    const enemy = room.units.find(other => other.id === unit.target && other.hp > 0);
    const goal = enemy || unit.goal;
    if (!goal) continue;
    const range = distance(unit, goal);
    if (enemy && range <= 6) {
      if (now >= unit.nextHit) {
        const damage = Math.ceil(unit.damage * (unit.rally > now ? 1.4 : 1));
        enemy.hp = Math.max(0, enemy.hp - (enemy.guard > now ? Math.ceil(damage / 2) : damage));
        unit.nextHit = now + 850;
      }
    } else if (range > .15) {
      const step = Math.min(range, unit.speed * dt * (unit.dash > now ? 2 : 1) * (unit.snared > now ? .35 : 1));
      unit.x += (goal.x - unit.x) * step / range;
      unit.y += (goal.y - unit.y) * step / range;
    } else {
      unit.goal = null;
    }
  }
  const alive = new Set(room.units.filter(unit => unit.hp > 0).map(unit => unit.side));
  if (alive.size <= 1) {
    room.phase = 'finished';
    room.winner = alive.size ? room.players[[...alive][0]].name : 'Draw';
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touched > 30 * 60_000 || now - room.created > 2 * 60 * 60_000) rooms.delete(code);
    else tick(room, now);
  }
}, 100).unref();

function snapshot(room, side) {
  return {
    code: room.code, limit: room.limit, phase: room.phase, side, winner: room.winner,
    players: room.players.map(({ name, ready, squad }) => ({
      name, ready, count: squad.length, members: squad.reduce((total, group) => total + group.length, 0)
    })),
    groups: room.players[side].squad.map(group => group.map(sloth => sloth.pick)),
    units: room.units || []
  };
}

async function battleApi({ req, res, pathname, session, sendJson, readBody, readUsers, allowedOrigin }) {
  const send = (status, data) => sendJson(res, status, data);
  const fail = (status, error) => send(status, { error });
  if (!session) return fail(401, 'Log in on the homepage to play PvP.');
  if (req.method !== 'GET' && req.method !== 'POST') return fail(405, 'Method not allowed.');
  if (req.method === 'POST' && !allowedOrigin(req)) return fail(403, 'Request blocked.');
  const command = pathname.slice('/api/battle/'.length);
  const body = req.method === 'POST' ? await readBody(req) : null;
  if (req.method === 'POST' && (!body || typeof body !== 'object')) return fail(400, 'Invalid request.');
  if (command === 'host' && req.method === 'POST') {
    if (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 10) return fail(400, 'Choose 1–10 battle slots per player.');
    if (rooms.size >= 300 || [...rooms.values()].filter(room => room.players[0].id === session.userId).length >= 5) {
      return fail(429, 'Too many rooms are open. Continue an existing room or close yours.');
    }
    const now = Date.now();
    const code = roomCode();
    const room = { code, limit: body.limit, players: [player(session)], phase: 'lobby', created: now, touched: now };
    rooms.set(code, room);
    return send(201, snapshot(room, 0));
  }
  const rawCode = body?.code ?? new URL(req.url, 'http://localhost').searchParams.get('code');
  const room = typeof rawCode === 'string' && rooms.get(rawCode.trim().toUpperCase());
  if (!room) return fail(404, 'Room code not found or the room expired.');
  let side = room.players.findIndex(entry => entry.id === session.userId);
  if (command === 'join' && req.method === 'POST' && side === -1) {
    if (room.phase !== 'lobby' || room.players.length >= 2) return fail(409, 'This room is full or already started.');
    side = room.players.push(player(session)) - 1;
  }
  if (side === -1) return fail(403, 'Join this room before playing.');
  room.touched = Date.now();
  if ((command === 'state' && req.method === 'GET') || (command === 'join' && req.method === 'POST')) {
    return send(200, snapshot(room, side));
  }
  if (req.method !== 'POST') return fail(405, 'Method not allowed.');
  if (command === 'leave') {
    if (side === 0 || room.phase !== 'lobby') rooms.delete(room.code);
    else room.players.splice(side, 1);
    return send(200, { ok: true });
  }
  if (command === 'squad' && room.phase === 'lobby') {
    const { groups } = body;
    if (!Array.isArray(groups) || !groups.length || groups.length > room.limit ||
        groups.some(group => !Array.isArray(group) || !group.length || group.length > 10)) {
      return fail(400, 'Each battle slot needs one solo sloth or a squad of 2–10 sloths.');
    }
    const { slothStats } = await catalogue;
    if (room.phase !== 'lobby' || room.players[side]?.id !== session.userId) return fail(409, 'The lobby changed.');
    const worlds = readUsers().find(user => user.id === session.userId)?.worlds || [];
    const seen = new Set();
    const squad = [];
    for (const group of groups) {
      const members = [];
      for (const pick of group) {
        if (!pick || typeof pick.world !== 'string' || !Number.isInteger(pick.id) || pick.id < 0 || pick.id >= 40) {
          return fail(400, 'Invalid sloth.');
        }
        const key = pick.world + ':' + pick.id;
        const world = worlds.find(item => item.id === pick.world);
        if (!world?.tamed.includes(pick.id) || world.sold?.includes(pick.id) || seen.has(key)) {
          return fail(400, 'Choose different sloths you currently own.');
        }
        seen.add(key);
        members.push({ ...slothStats(world, pick.id), pick: { world: pick.world, id: pick.id } });
      }
      squad.push(members);
    }
    room.players[side].squad = squad;
    room.players[side].ready = true;
    return send(200, snapshot(room, side));
  }
  if (command === 'start' && room.phase === 'lobby') {
    if (side !== 0 || room.players.length !== 2 || room.players.some(entry => !entry.ready)) {
      return fail(409, 'Both players must lock their squads before the host can start.');
    }
    room.units = room.players.flatMap((entry, team) => entry.squad.map((group, index) => {
      const count = group.length;
      const strength = group.reduce((sum, member) => sum + member.strength, 0) / count;
      const slowest = Math.min(...group.map(member => member.speed));
      const hp = 100 + (count - 1) * 30;
      return {
        id: team * 10 + index, side: team, name: count === 1 ? group[0].name : 'Squad ' + (index + 1), count,
        members: group.map(member => member.name), abilities: [...new Set(group.map(member => member.ability))],
        x: team === 0 ? 14 : 86, y: entry.squad.length === 1 ? 50 : 8 + index * 84 / (entry.squad.length - 1), hp, maxHp: hp,
        damage: Math.min(20, 7 + Math.floor(strength / 3)) + (count - 1) * 2,
        speed: Math.min(18, 8 + slowest * .2), nextHit: 0, cooldowns: {}
      };
    }));
    room.phase = 'battle';
    room.updated = Date.now();
    return send(200, snapshot(room, side));
  }
  if (command === 'order' && room.phase === 'battle') {
    const unit = room.units.find(entry => entry.id === body.unit && entry.side === side && entry.hp > 0);
    if (!unit) return fail(400, 'Select one of your living sloths.');
    if (body.order === 'move' && [body.x, body.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
      unit.goal = { x: body.x, y: body.y };
      unit.target = null;
    } else if (body.order === 'attack') {
      const enemy = room.units.find(entry => entry.id === body.target && entry.side !== side && entry.hp > 0);
      if (!enemy) return fail(400, 'Select a living enemy.');
      unit.target = enemy.id;
      unit.goal = null;
    } else if (body.order === 'ability') {
      const now = Date.now();
      if (unit.stunned > now) return fail(409, 'This unit is stunned.');
      const ability = body.ability;
      if (!unit.abilities.includes(ability)) return fail(400, 'This unit does not have that ability.');
      if (now < (unit.cooldowns[ability] || 0)) return fail(409, 'That ability is still recharging.');
      if (ability === 'Fire Breath') {
        const enemies = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= 16);
        if (!enemies.length) return fail(409, 'Move closer to an enemy before using Fire Breath.');
        for (const enemy of enemies) enemy.hp = Math.max(0, enemy.hp - (enemy.guard > now ? 12 : 24));
        unit.flame = now + 600;
      } else if (ability === 'Quick Dash') unit.dash = now + 2500;
      else if (ability === 'Guard') unit.guard = now + 3500;
      else if (ability === 'Healing Mist') {
        const friends = room.units.filter(entry => entry.side === side && entry.hp > 0 &&
          entry.hp < entry.maxHp && distance(unit, entry) <= 16);
        if (!friends.length) return fail(409, 'No injured allies are close enough.');
        for (const friend of friends) friend.hp = Math.min(friend.maxHp, friend.hp + 30);
      } else if (ability === 'Vine Snare') {
        const enemies = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= 20);
        if (!enemies.length) return fail(409, 'No enemies are close enough.');
        for (const enemy of enemies) enemy.snared = now + 3500;
      } else if (ability === 'Rally') {
        for (const friend of room.units) {
          if (friend.side === side && friend.hp > 0 && distance(unit, friend) <= 18) friend.rally = now + 4500;
        }
      } else if (ability === 'Crown Slam') {
        const enemies = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= 11);
        if (!enemies.length) return fail(409, 'Move closer to an enemy before using Crown Slam.');
        for (const enemy of enemies) {
          enemy.hp = Math.max(0, enemy.hp - (enemy.guard > now ? 9 : 18));
          enemy.stunned = now + 2000;
        }
      } else if (ability === 'Alfred’s Blessing') {
        for (const friend of room.units) {
          if (friend.side !== side || friend.hp <= 0 || distance(unit, friend) > 18) continue;
          friend.hp = Math.min(friend.maxHp, friend.hp + 25);
          friend.guard = Math.max(friend.guard || 0, now + 3500);
        }
      }
      unit.cooldowns[ability] = now + 7000;
    } else {
      return fail(400, 'Invalid order.');
    }
    return send(200, snapshot(room, side));
  }
  return fail(409, 'That command is unavailable in this room.');
}

module.exports = { battleApi };
