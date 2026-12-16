const { randomInt, randomUUID } = require('node:crypto');
const { createLookout, updateLookout, lookoutBoost, captureSeconds } = require('./lookout');
const { practiceOpponent, startAI, orderAI } = require('./training-ai');
const { resolveLineup } = require('./lineups');
const rooms = new Map();
const pendingResults = new Map();
const savingResults = new Set();
const catalogue = import('./public/world-data.mjs');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const holdMinimumMs = 10_000;
const rosterPowers = new Map([
  ['Acorn Cover', { guard: 4000 }], ['Root Dash', { dash: 3500 }],
  ['Pebble Burst', { damage: 12, range: 17 }], ['Lava Puff', { damage: 20, range: 14 }],
  ['Prism Ward', { guard: 2500, dash: 1800 }], ['Aurora Mend', { heal: 24, range: 20 }],
  ['Cloud Charge', { dash: 4000, guard: 1600 }], ['Regal Roar', { rally: 5500, range: 19 }],
  ['Twinbloom Shield', { guard: 4200, heal: 12, range: 16 }],
  ['Bark Brace', { guard: 3300 }], ['Pebble Pace', { dash: 2700 }], ['Soft Cover', { guard: 2900, heal: 5 }],
  ['Hazel Hustle', { dash: 3000, guard: 1000 }], ['Dew Patch', { heal: 15, range: 12 }], ['Willow Step', { dash: 3900 }],
  ['Slate Toss', { damage: 15, range: 18 }], ['Nectar Patch', { heal: 20, range: 15 }],
  ['Ash Burst', { damage: 22, range: 13 }], ['Thicket Ward', { guard: 3400, range: 14 }],
  ['Prism Rush', { dash: 2800, guard: 2600 }], ['Voltage Snap', { damage: 23, range: 15 }],
  ['Dusk Chorus', { rally: 4200, range: 20 }], ['Sunbeam Mend', { heal: 32, range: 16 }],
  ['Mist Ward', { guard: 4000, heal: 8, range: 17 }], ['Starfall', { damage: 25, range: 19 }],
  ['Golden Edict', { rally: 5200, guard: 2100, range: 16 }], ['Regal Rush', { dash: 3600, rally: 3600, range: 14 }],
  ['Glimmer Shield', { guard: 4400, range: 18 }], ['Mirror Bloom', { guard: 3000, heal: 20, range: 14 }],
  ['Twig Tuck', { guard: 3000, range: 13 }],
  ['Clover Poultice', { heal: 10, range: 14 }],
  ['Nutkin Skip', { dash: 2500, range: 15 }],
  ['Maple Shell', { guard: 3700, range: 16 }],
  ['Reed Sprint', { dash: 3600, range: 17 }],
  ['Bramble Salve', { heal: 17, range: 18 }],
  ['Creek Screen', { guard: 4000, range: 19 }],
  ['Birch Flick', { damage: 13, range: 12 }],
  ['Coral Spike', { damage: 17, range: 13 }],
  ['Opal Barrier', { guard: 4300, range: 14 }],
  ['Rain Remedy', { heal: 23, range: 15 }],
  ['Quartz Glide', { dash: 4100, range: 16 }],
  ['Cinder Shower', { damage: 21, range: 17 }],
  ['Marsh Bastion', { guard: 4900, range: 18 }],
  ['Frost Rush', { dash: 4300, range: 19 }],
  ['Dawn Poultice', { heal: 27, range: 12 }],
  ['Pulse Wave', { damage: 24, range: 13 }],
  ['Chromatic Veil', { guard: 5100, range: 14 }],
  ['Zephyr Charge', { dash: 4700, range: 15 }],
  ['Solstice Hymn', { rally: 4600, range: 16 }],
  ['Moonglass Remedy', { heal: 33, range: 17 }],
  ['Thunder Arc', { damage: 28, range: 18 }],
  ['Astral Flare', { damage: 30, range: 19 }],
  ['Lotus Sanctuary', { heal: 37, range: 12 }],
  ['Forge Command', { rally: 5500, range: 13 }],
  ['Sovereign Bulwark', { guard: 5600, range: 14 }],
  ['Snowpetal Aura', { heal: 39, range: 15 }],
  ['Roseshard Volley', { damage: 32, range: 16 }]
]);

function holdLocked(unit, now) { return unit.holding && unit.holdUntil > now; }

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

function damageTarget(room, unit, target, amount, treehouse = false) {
  if (!treehouse && target.holding) amount = Math.ceil(amount * .8);
  const dealt = Math.min(target.hp, amount);
  target.hp -= dealt;
  if (!treehouse && !target.hp && !target.hired) target.readyAt = Date.now()+10000;
  room.recap.damage[unit.id] = (room.recap.damage[unit.id] || 0) + dealt;
  if (treehouse) room.recap.treehouseDamage[unit.side] += dealt;
}

function fireBreath(room, unit, now) {
  const enemies = room.units.filter(entry => entry.side !== unit.side && entry.hp > 0 && distance(unit, entry) <= 16);
  if (!enemies.length) return false;
  for (const enemy of enemies) damageTarget(room, unit, enemy, enemy.guard > now ? 12 : 24);
  unit.flame = now + 600;
  unit.cooldowns['Fire Breath'] = now + 7000;
  return true;
}

async function saveResult(result, record) {
  if (savingResults.has(result.matchId)) return;
  savingResults.add(result.matchId);
  try { await record(result); pendingResults.delete(result.matchId); }
  catch (error) {
    if (!pendingResults.has(result.matchId)) console.error('Could not save PvP result. Retrying:', error.message);
    pendingResults.set(result.matchId, { result, record });
  } finally {
    savingResults.delete(result.matchId);
  }
}

const { startWorkers, harvest, revive, construct, visible, recruits } = require('./workers');

function tick(room, now) {
  if (room.phase !== 'battle') return;
  const dt = Math.min((now - room.updated) / 1000, .35);
  room.updated = now;
  orderAI(room, now, (unit, at) => fireBreath(room, unit, at));
  const previousOwner = room.lookout.owner;
  updateLookout(room.lookout, room.units, dt);
  const owner = room.lookout.owner;
  if (owner !== null) {
    if (owner !== previousOwner) room.recap.captures[owner]++;
    room.recap.holdSeconds[owner] += dt;
  }
  for (const unit of room.units) {
    if (unit.hp <= 0 || unit.stunned > now) continue;
    const orderedEnemy = room.units.find(other => other.id === unit.target && other.hp > 0 && visible(room,unit.side,other));
    const base = room.bases.find(entry => entry.side === unit.targetBase);
    const nearby = room.units.find(other => other.side !== unit.side && other.hp > 0 && distance(unit, other) <= 6);
    const enemy = orderedEnemy || ((!unit.goal || unit.attackMove) && !base ? nearby : null);
    const goal = enemy || base || unit.goal;
    if (!goal) continue;
    const range = distance(unit, goal);
    if ((enemy && range <= 6) || (base && range <= 9)) {
      if (now >= unit.nextHit) {
        const damage = Math.ceil(unit.damage * (unit.rally > now ? 1.4 : 1) * lookoutBoost(room.lookout, unit));
        if (enemy) damageTarget(room, unit, enemy, enemy.guard > now ? Math.ceil(damage / 2) : damage);
        else {
          damageTarget(room, unit, base, damage, true);
          if (!base.hp) {
            room.phase = 'finished';
            room.finishedAt = now;
            room.winner = room.players[unit.side].name;
            if (!room.difficulty && room.recordResult) {
              const damage = [0, 0];
              for (const soldier of room.units.concat(room.fallenWarriors)) damage[soldier.side] += room.recap.damage[soldier.id] || 0;
              saveResult({
                matchId: room.matchId, timestamp: now, winner: unit.side, damage,
                players: room.players.map(({ id, name }) => ({ id, name }))
              }, room.recordResult);
            }
            return;
          }
        }
        unit.nextHit = now + 850;
      }
    } else if (range > .15) {
      const step = Math.min(range, unit.speed * .8 * dt * (unit.dash > now ? 2 : 1) * (unit.snared > now ? .35 : 1));
      unit.x += (goal.x - unit.x) * step / range;
      unit.y += (goal.y - unit.y) * step / range;
    } else {
      [unit.goal, unit.patrol] = [unit.patrol || null, unit.patrol ? unit.goal : null];
    }
  }
  harvest(room, now);
}

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touched > 30 * 60_000 || now - room.created > 2 * 60 * 60_000) rooms.delete(code);
    else tick(room, now);
  }
}, 100).unref();

setInterval(() => {
  for (const { result, record } of pendingResults.values()) saveResult(result, record);
}, 5000).unref();

function snapshot(room, side) {
  return {
    chat: room.chat || [], code: room.code, limit: room.limit, phase: room.phase, side, winner: room.winner, difficulty: room.difficulty,
    players: room.players.map(({ name, ready, squad }) => ({
      name, ready, count: squad.length, members: squad.reduce((total, group) => total + group.length, 0)
    })),
    groups: room.players[side].squad.map(group => group.map(sloth => sloth.pick)),
    recruits, units: (room.units || []).filter(u=>visible(room,side,u)),
    bases: (room.bases || []).map(b=>b.side===side?b:{side:b.side,x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,
      tower:b.tower && visible(room,side,b.tower)?b.tower:null,
      barracks:b.barracks && visible(room,side,b.barracks)?b.barracks:null}), now: Date.now(),
    startedAt: room.startedAt, finishedAt: room.finishedAt,
    lookout: room.lookout ? { ...room.lookout, captureSeconds } : null,
    recap: room.phase === 'finished' ? {
      treehouseDamage: room.recap.treehouseDamage, captures: room.recap.captures,
      holdSeconds: room.recap.holdSeconds.map(Math.floor),
      topUnits: room.units.concat(room.fallenWarriors).map(unit => ({ name: unit.name, side: unit.side, damage: room.recap.damage[unit.id] || 0 }))
        .sort((a, b) => b.damage - a.damage).slice(0, 5)
    } : null
  };
}

async function battleApi({ req, res, pathname, session, sendJson, readBody, readUsers, allowedOrigin, recordResult }) {
  const send = (status, data) => sendJson(res, status, data);
  const fail = (status, error) => send(status, { error });
  if (!session) return fail(401, 'Log in on the homepage to play PvP.');
  if (req.method !== 'GET' && req.method !== 'POST') return fail(405, 'Method not allowed.');
  if (req.method === 'POST' && !allowedOrigin(req)) return fail(403, 'Request blocked.');
  const command = pathname.slice('/api/battle/'.length);
  const body = req.method === 'POST' ? await readBody(req) : null;
  if (req.method === 'POST' && (!body || typeof body !== 'object')) return fail(400, 'Invalid request.');
  if ((command === 'host' || command === 'practice') && req.method === 'POST') {
    if (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 10) return fail(400, 'Choose 1–10 battle slots per player.');
    if (rooms.size >= 300 || [...rooms.values()].filter(room => room.players[0].id === session.userId).length >= 5) {
      return fail(429, 'Too many rooms are open. Continue an existing room or close yours.');
    }
    const now = Date.now();
    const code = roomCode();
    const room = { code, limit: body.limit, players: [player(session)], phase: 'lobby', created: now, touched: now, recordResult };
    if (command === 'practice') {
      const opponent = practiceOpponent(body.difficulty, body.limit);
      if (!opponent) return fail(400, 'Choose Easy, Normal, or Hard.');
      room.difficulty = body.difficulty;
      room.players.push(opponent);
    }
    rooms.set(code, room);
    return send(201, snapshot(room, 0));
  }
  const rawCode = body?.code ?? new URL(req.url, 'http://localhost').searchParams.get('code');
  const room = typeof rawCode === 'string' && rooms.get(rawCode.trim().toUpperCase());
  if (!room) return fail(404, 'Room code not found or the room expired.');
  let side = room.players.findIndex(entry => entry.id === session.userId);
  if (command === 'join' && req.method === 'POST' && side === -1) {
    if (room.difficulty) return fail(403, 'Practice rooms are private.');
    if (room.phase !== 'lobby' || room.players.length >= 2) return fail(409, 'This room is full or already started.');
    side = room.players.push(player(session)) - 1;
  }
  if (side === -1) return fail(403, 'Join this room before playing.');
  room.touched = Date.now();
  if ((command === 'state' && req.method === 'GET') || (command === 'join' && req.method === 'POST')) {
    return send(200, snapshot(room, side));
  }
  if (req.method !== 'POST') return fail(405, 'Method not allowed.');
  if (command === 'chat' && room.phase === 'lobby') {
    const text = typeof body.text === 'string' && body.text.trim().slice(0,140);
    if (!text) return fail(400, 'Enter a message.');
    room.chat = [...(room.chat || []), room.players[side].name + ' · ' + text].slice(-30);
    return send(200, snapshot(room,side));
  }
  if (command === 'addAI' && room.phase === 'lobby' && !side && room.players.length === 1 && !room.players[0].ready) {
    room.difficulty = 'normal';
    room.players.push(practiceOpponent('normal',room.limit));
    return send(200,snapshot(room,side));
  }
  if (command === 'rematch' && room.difficulty && room.phase === 'finished' && side === 0) {
    room.phase = 'lobby';
    room.players[0].ready = false;
    for (const key of ['units', 'bases', 'lookout', 'recap', 'winner', 'startedAt', 'finishedAt', 'reserve']) delete room[key];
    return send(200, snapshot(room, side));
  }
  if (command === 'leave') {
    if (side === 0 || room.phase !== 'lobby') rooms.delete(room.code);
    else room.players.splice(side, 1);
    return send(200, { ok: true });
  }
  if (command === 'unready' && room.phase === 'lobby') {
    room.players[side].ready = false;
    return send(200, snapshot(room, side));
  }
  if (command === 'squad' && room.phase === 'lobby') {
    const { groups } = body;
    if (!Array.isArray(groups) || !groups.length || groups.length > room.limit ||
        groups.some(group => !Array.isArray(group) || !group.length || group.length > 10)) {
      return fail(400, 'Each battle slot needs one solo sloth or a squad of 2–10 sloths.');
    }
    const data = await catalogue;
    const worlds = (await readUsers()).find(user => user.id === session.userId)?.worlds || [];
    if (room.phase !== 'lobby' || room.players[side]?.id !== session.userId) return fail(409, 'The lobby changed.');
    const squad = resolveLineup(groups, worlds, room.limit, data);
    if (!squad) return fail(400, 'Choose different sloths you currently own.');
    room.players[side].squad = squad;
    room.players[side].ready = true;
    if (room.players.length !== 2 || room.players.some(entry => !entry.ready)) return send(200, snapshot(room, side));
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
    room.bases = room.players.map((_, side) => ({
      side, x: side ? 93 : 7, y: 50, hp: 300, maxHp: 300
    }));
    room.lookout = createLookout();
    room.recap = { damage: {}, treehouseDamage: [0, 0], captures: [0, 0], holdSeconds: [0, 0] };
    startWorkers(room);
    room.phase = 'battle';
    room.matchId = randomUUID();
    room.updated = Date.now();
    room.startedAt = room.updated;
    startAI(room, room.updated);
    return send(200, snapshot(room, side));
  }
  if (command === 'order' && room.phase === 'battle') {
    const now = Date.now();
    if (['train','barracks','tower'].includes(body.order)) {
      if (!construct(room,side,body.order,body.type)) return fail(409,'Check your buildings, marshmallows and 12-warrior limit.');
      return send(200,snapshot(room,side));
    }
    if (body.order === 'revive') {
      if (!revive(room,side)) return fail(409,'You need 45 marshmallows and a fallen unit.');
      return send(200,snapshot(room,side));
    }
    if (body.order === 'moveAll') {
      if (![body.x, body.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
        return fail(400, 'Choose a destination inside the battlefield.');
      }
      const living = room.units.filter(entry => entry.side === side && entry.hp > 0);
      const units = living.filter(unit => !holdLocked(unit, now));
      if (living.length && !units.length) return fail(409, 'Your units are still committed to Hold Position.');
      units.forEach((unit, index) => {
        const clamp = value => Math.max(2, Math.min(98, value));
        unit.attackMove = false; unit.patrol = null;
        unit.goal = { x: clamp(body.x + (index % 3 - 1) * 3), y: clamp(body.y + (Math.floor(index / 3) - 1) * 4) };
        unit.target = null;
        unit.targetBase = null;
        unit.holding = false;
        unit.holdUntil = 0;
      });
      return send(200, { ...snapshot(room, side), skippedHolding: living.length - units.length });
    }
    const unit = room.units.find(entry => entry.id === body.unit && entry.side === side && entry.hp > 0);
    if (!unit) return fail(400, 'Select one of your living sloths.');
    if (['move','attackMove','patrol','stop','attack','siege'].includes(body.order) && holdLocked(unit, now)) {
      return fail(409, 'Hold Position has ' + Math.ceil((unit.holdUntil - now) / 1000) + ' seconds left.');
    }
    if (body.order === 'stop') {
      unit.goal = unit.target = unit.targetBase = null;
      unit.holding = false;
    } else if (body.order === 'hold') {
      if (unit.holding) return send(200, snapshot(room, side));
      unit.goal = null;
      unit.target = null;
      unit.targetBase = null;
      unit.holding = true;
      unit.holdUntil = now + holdMinimumMs;
    } else if (['move','attackMove','patrol'].includes(body.order) && [body.x, body.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
      unit.holding = false;
      unit.holdUntil = 0;
      unit.attackMove = body.order !== "move";
      unit.patrol = body.order === "patrol" ? {x:unit.x,y:unit.y} : null;
      unit.goal = { x: body.x, y: body.y };
      unit.target = null;
      unit.targetBase = null;
    } else if (body.order === 'attack') {
      const enemy = room.units.find(entry => entry.id === body.target && entry.side !== side && entry.hp > 0);
      if (!enemy || !visible(room,side,enemy)) return fail(400, 'Select a visible enemy.');
      unit.holding = false;
      unit.holdUntil = 0;
      unit.target = enemy.id;
      unit.goal = null;
      unit.targetBase = null;
    } else if (body.order === 'siege') {
      if (body.target !== 1 - side) return fail(400, 'Choose the enemy treehouse.');
      unit.holding = false;
      unit.holdUntil = 0;
      unit.targetBase = body.target;
      unit.target = null;
      unit.goal = null;
    } else if (body.order === 'ability') {
      if (unit.stunned > now) return fail(409, 'This unit is stunned.');
      const ability = body.ability;
      if (!unit.abilities.includes(ability)) return fail(400, 'This unit does not have that ability.');
      if (now < (unit.cooldowns[ability] || 0)) return fail(409, 'That ability is still recharging.');
      if (ability === 'Fire Breath') {
        if (!fireBreath(room, unit, now)) return fail(409, 'Move closer to an enemy before using Fire Breath.');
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
          damageTarget(room, unit, enemy, enemy.guard > now ? 9 : 18);
          enemy.stunned = now + 2000;
        }
      } else if (ability === 'Alfred’s Blessing') {
        for (const friend of room.units) {
          if (friend.side !== side || friend.hp <= 0 || distance(unit, friend) > 18) continue;
          friend.hp = Math.min(friend.maxHp, friend.hp + 25);
          friend.guard = Math.max(friend.guard || 0, now + 3500);
        }
      } else if (ability === 'Ultra Tempest' || ability === 'Frost Step') {
        const tempest = ability === 'Ultra Tempest';
        const enemies = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= (tempest ? 20 : 12));
        if (tempest && !enemies.length) return fail(409, 'Move closer to an enemy before using Ultra Tempest.');
        for (const enemy of enemies) {
          if (tempest) damageTarget(room, unit, enemy, enemy.guard > now ? 8 : 16);
          enemy.snared = Math.max(enemy.snared || 0, now + 2500);
        }
        if (!tempest) unit.dash = now + 3000;
      } else if (ability === 'Bloom Guard' || ability === 'Isaac’s Rally') {
        const bloom = ability === 'Bloom Guard';
        for (const friend of room.units) {
          if (friend.side !== side || friend.hp <= 0 || distance(unit, friend) > 18) continue;
          if (bloom) friend.guard = Math.max(friend.guard || 0, now + 3500);
          else friend.rally = Math.max(friend.rally || 0, now + 6000);
        }
        if (!bloom) unit.guard = Math.max(unit.guard || 0, now + 2500);
      } else if (ability === 'Giulio’s Jet') {
        unit.dash = now + 2000;
        const enemy = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= 14)
          .sort((a, b) => distance(unit, a) - distance(unit, b))[0];
        if (enemy) damageTarget(room, unit, enemy, enemy.guard > now ? 7 : 14);
      } else if (ability === 'Bob’s Brace') {
        unit.guard = Math.max(unit.guard || 0, now + 4500);
      } else if (ability === 'George’s Remedy') {
        const friend = room.units.filter(entry => entry.side === side && entry.hp > 0 &&
          entry.hp < entry.maxHp && distance(unit, entry) <= 18).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (!friend) return fail(409, 'No injured allies are close enough.');
        friend.hp = Math.min(friend.maxHp, friend.hp + 40);
      } else if (ability === 'Cube Shift') {
        unit.dash = now + 2500;
        unit.guard = Math.max(unit.guard || 0, now + 2000);
      } else if (rosterPowers.has(ability)) {
        const power = rosterPowers.get(ability);
        const teammates = room.units.filter(entry => entry.side === side && entry.hp > 0 && distance(unit, entry) <= (power.range || 0));
        if (power.damage) {
          const enemies = room.units.filter(entry => entry.side !== side && entry.hp > 0 && distance(unit, entry) <= power.range);
          if (!enemies.length) return fail(409, 'Move closer to an enemy before using ' + ability + '.');
          for (const enemy of enemies) damageTarget(room, unit, enemy, enemy.guard > now ? Math.ceil(power.damage / 2) : power.damage);
        }
        if (power.dash) unit.dash = Math.max(unit.dash || 0, now + power.dash);
        for (const ally of teammates) {
          if (power.guard) ally.guard = Math.max(ally.guard || 0, now + power.guard);
          if (power.rally) ally.rally = Math.max(ally.rally || 0, now + power.rally);
          if (power.heal) ally.hp = Math.min(ally.maxHp, ally.hp + power.heal);
        }
      }
      unit.cooldowns[ability] = now + 7000;
    } else {
      return fail(400, 'Invalid order.');
    }
    if (['stop','hold','attack','siege'].includes(body.order)) {
      unit.attackMove = false;
      unit.patrol = null;
    }
    return send(200, snapshot(room, side));
  }
  return fail(409, 'That command is unavailable in this room.');
}

module.exports = { battleApi };
