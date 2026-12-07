const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { battleApi } = require('./battle-server');
const { resolveLineup } = require('./lineups');
const { dataDirectory, writeJson } = require('./storage');
const { leaderboardStore } = require('./leaderboard');
const worldData = import('./public/world-data.mjs');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = dataDirectory(process.env, path.join(__dirname, 'data'));
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const leaderboard = leaderboardStore(DATA_DIR);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const sessions = new Map();
const attempts = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) writeJson(USERS_FILE, []);

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 16_384) reject(new Error('Request too large'));
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function readUsers() {
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
}

function writeUsers(users) {
  writeJson(USERS_FILE, users);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 210_000, 32, 'sha256').toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expected) {
  const actual = Buffer.from(hashPassword(password, salt).hash, 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
}

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(part => {
    const index = part.indexOf('=');
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))];
  }));
}

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
}

function sessionFromRequest(req) {
  const token = parseCookies(req).sloth_session;
  if (!token) return null;
  const [id, signature] = token.split('.');
  if (!id || !signature || sign(id) !== signature) return null;
  const session = sessions.get(id);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(id);
    return null;
  }
  return session;
}

function createSession(res, user) {
  const id = crypto.randomBytes(24).toString('base64url');
  sessions.set(id, { userId: user.id, username: user.username, expiresAt: Date.now() + SESSION_TTL_MS });
  const secure = IS_PRODUCTION ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sloth_session=${id}.${sign(id)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}`);
}

function clearSession(req, res) {
  const token = parseCookies(req).sloth_session;
  if (token) sessions.delete(token.split('.')[0]);
  res.setHeader('Set-Cookie', `sloth_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${IS_PRODUCTION ? '; Secure' : ''}`);
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const expected = `${IS_PRODUCTION ? 'https' : 'http'}://${req.headers.host}`;
  return origin === expected;
}

function rateLimited(req) {
  const key = req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (attempts.get(key) || []).filter(time => now - time < 60_000);
  recent.push(now);
  attempts.set(key, recent);
  return recent.length > 20;
}

async function handleApi(req, res, pathname) {
  if (pathname.startsWith('/api/battle/')) {
    return battleApi({ req, res, pathname, session: sessionFromRequest(req), sendJson, readBody, readUsers, allowedOrigin, recordResult: leaderboard.record });
  }
  if (pathname === '/api/leaderboard' && req.method === 'GET') return sendJson(res, 200, leaderboard.rankings());
  if (pathname === '/api/lineups') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in to use saved lineups.' });
    if (req.method === 'GET') {
      const user = readUsers().find(item => item.id === session.userId);
      return sendJson(res, 200, { lineups: user?.lineups || [] });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
    if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
    const body = await readBody(req);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 32) return sendJson(res, 400, { error: 'Enter a lineup name up to 32 characters.' });
    const data = await worldData;
    const users = readUsers();
    const user = users.find(item => item.id === session.userId);
    if (!user) return sendJson(res, 401, { error: 'Log in to save your lineup.' });
    const lineups = user.lineups ||= [];
    const index = lineups.findIndex(entry => entry.name.toLowerCase() === name.toLowerCase());
    if (body.action === 'remove') {
      if (index >= 0) lineups.splice(index, 1);
    } else {
      const lineup = resolveLineup(body.groups, user.worlds || [], 10, data);
      if (!lineup) return sendJson(res, 400, { error: 'Choose different sloths you currently own.' });
      if (index < 0 && lineups.length >= 6) return sendJson(res, 409, { error: 'You can save up to six lineups.' });
      const entry = { name, groups: lineup.map(group => group.map(sloth => sloth.pick)) };
      if (index < 0) lineups.push(entry);
      else lineups[index] = entry;
    }
    writeUsers(users);
    return sendJson(res, 200, { lineups });
  }
  if (pathname === '/api/journal') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in again to sync your journal.' });
    if (req.method === 'GET') {
      const user = readUsers().find(item => item.id === session.userId);
      return sendJson(res, 200, { pin: user?.journalPin ?? null });
    }
    if (req.method === 'PUT') {
      if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
      const body = await readBody(req);
      const pin = body?.pin;
      const { varieties } = await worldData;
      if (pin !== null && (!Number.isInteger(pin) || pin < 0 || pin >= varieties.length)) {
        return sendJson(res, 400, { error: 'Choose a valid Dex entry.' });
      }
      const users = readUsers();
      const user = users.find(item => item.id === session.userId);
      if (!user) return sendJson(res, 401, { error: 'Log in again to sync your journal.' });
      user.journalPin = pin;
      writeUsers(users);
      return sendJson(res, 200, { pin });
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  if (pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, { ok: true });

  if (pathname === '/api/me' && req.method === 'GET') {
    const session = sessionFromRequest(req);
    return sendJson(res, 200, { user: session ? { username: session.username } : null });
  }

  if (pathname === '/api/worlds') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in again to access your worlds.' });
    if (req.method === 'GET') {
      const user = readUsers().find(item => item.id === session.userId);
      return sendJson(res, 200, { worlds: user?.worlds || [] });
    }
    if (req.method === 'PUT') {
      if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
      const world = await readBody(req);
      if (!validWorld(world, await worldData)) return sendJson(res, 400, { error: 'Invalid world save.' });
      const users = readUsers();
      const user = users.find(item => item.id === session.userId);
      if (!user) return sendJson(res, 401, { error: 'Log in again to save.' });
      const worlds = user.worlds ||= [];
      const index = worlds.findIndex(item => item.id === world.id);
      if (index < 0 && worlds.length >= 12) return sendJson(res, 409, { error: 'World limit reached.' });
      if (index < 0) worlds.push(world);
      else worlds[index] = world;
      writeUsers(users);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (req.method === 'POST' && (!allowedOrigin(req) || rateLimited(req))) {
    return sendJson(res, allowedOrigin(req) ? 429 : 403, { error: allowedOrigin(req) ? 'Too many attempts. Try again in a minute.' : 'Request blocked.' });
  }

  if (pathname === '/api/signup' && req.method === 'POST') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const normalized = username.toLowerCase();
    const password = String(body.password || '');
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return sendJson(res, 400, { error: 'Username must be 3–20 letters, numbers, or underscores.' });
    if (password.length < 8 || password.length > 128) return sendJson(res, 400, { error: 'Password must be 8–128 characters.' });
    const users = readUsers();
    if (users.some(user => user.normalized === normalized)) return sendJson(res, 409, { error: 'That username is already taken.' });
    const passwordData = hashPassword(password);
    const user = { id: crypto.randomUUID(), username, normalized, ...passwordData, createdAt: new Date().toISOString() };
    users.push(user);
    writeUsers(users);
    createSession(res, user);
    return sendJson(res, 201, { user: { username: user.username } });
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    const body = await readBody(req);
    const normalized = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = readUsers().find(item => item.normalized === normalized);
    if (!user || !verifyPassword(password, user.salt, user.hash)) return sendJson(res, 401, { error: 'Username or password is incorrect.' });
    createSession(res, user);
    return sendJson(res, 200, { user: { username: user.username } });
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    clearSession(req, res);
    return sendJson(res, 200, { ok: true });
  }

  sendJson(res, 404, { error: 'Not found.' });
}

function validWorld(world, catalogue) {
  const capacity = catalogue.totalWildEncounters + catalogue.fusionRecipes.length;
  return world && typeof world.id === 'string' && /^[a-f0-9-]{36}$/.test(world.id) &&
    typeof world.name === 'string' && world.name.trim().length > 0 && world.name.length <= 32 &&
    Number.isInteger(world.seed) && world.seed >= 0 && world.seed <= 0xffffffff &&
    [world.x, world.y].every(value => Number.isFinite(value) && value >= 1 && value < 23) &&
    Number.isFinite(world.angle) && (world.health === undefined ||
      (Number.isInteger(world.health) && world.health >= 1 && world.health <= 100)) &&
    Array.isArray(world.tamed) && world.tamed.length <= capacity &&
    new Set(world.tamed).size === world.tamed.length &&
    (world.rolls === undefined || (Array.isArray(world.rolls) && world.rolls.length === catalogue.levels.length &&
      world.rolls.every(used => Number.isInteger(used) && used >= 0 && used <= catalogue.rollsPerBiome))) &&
    world.tamed.every(id => catalogue.validSlothId(id) && catalogue.worldHasRolled(world, id)) &&
    (world.rules === undefined || [2, 3, 4, 5].includes(world.rules)) &&
    (world.level === undefined || (Number.isInteger(world.level) && world.level >= 0 && world.level <= 3)) &&
    (world.coins === undefined || (Number.isInteger(world.coins) && world.coins >= 0 && world.coins <= 10000)) &&
    (!(world.rules >= 3) || (world.level ?? 0) <= catalogue.unlockedLevel(world)) &&
    (world.sold === undefined || (Array.isArray(world.sold) && world.sold.length <= capacity &&
      new Set(world.sold).size === world.sold.length && world.sold.every(id => world.tamed.includes(id)))) &&
    (world.food === undefined || (Array.isArray(world.food) && [7, 18].includes(world.food.length) &&
      world.food.every(count => Number.isInteger(count) && count >= 0 && count <= 1000))) &&
    (world.armourBag === undefined || (Array.isArray(world.armourBag) && world.armourBag.length === 4 &&
      world.armourBag.every(count => Number.isInteger(count) && count >= 0 && count <= 1000))) &&
    (world.equipped === undefined || (world.equipped && typeof world.equipped === 'object' && !Array.isArray(world.equipped) &&
      Object.entries(world.equipped).every(([id, gear]) => /^(0|[1-9][0-9]?)$/.test(id) &&
        world.tamed.includes(Number(id)) && !world.sold?.includes(Number(id)) &&
        Number.isInteger(gear) && gear >= 0 && gear < 4))) &&
    (world.meals === undefined || (world.meals && typeof world.meals === 'object' && !Array.isArray(world.meals) &&
      Object.entries(world.meals).every(([id, items]) => /^(0|[1-9][0-9]?)$/.test(id) &&
        world.tamed.includes(Number(id)) && Array.isArray(items) && items.length <= 20 &&
        items.every(item => Number.isInteger(item) && item >= 0 && item < 18)))) &&
    (world.squads === undefined || (Array.isArray(world.squads) && world.squads.length <= 10 &&
      world.squads.every(squad => squad && typeof squad.id === 'string' && /^[a-f0-9-]{36}$/.test(squad.id) &&
        typeof squad.name === 'string' && squad.name.trim().length > 0 && squad.name.length <= 32 &&
        Array.isArray(squad.members) && squad.members.length >= 2 && squad.members.length <= 10 &&
        new Set(squad.members).size === squad.members.length &&
        squad.members.every(id => world.tamed.includes(id) && !world.sold?.includes(id))) &&
      new Set(world.squads.map(squad => squad.id)).size === world.squads.length)) && validFusions(world, catalogue);
}

function validFusions(world, catalogue) {
  const fusions = world.fusions;
  if (fusions !== undefined && (!fusions || typeof fusions !== 'object' || Array.isArray(fusions))) return false;
  const entries = Object.entries(fusions || {});
  const used = new Set();
  for (const [id, parents] of entries) {
    const expected = catalogue.fusionRecipes.find(recipe => String(recipe.id) === id)?.parents;
    if (!expected || !world.tamed.includes(Number(id)) || !Array.isArray(parents) || parents.length !== 2) return false;
    for (let index = 0; index < parents.length; index++) {
      const parent = parents[index];
      if (!catalogue.isWildId(parent) || !world.tamed.includes(parent) || catalogue.slothKind(world, parent) !== expected[index] || world.sold?.includes(parent) ||
          used.has(parent) || Object.hasOwn(world.equipped || {}, parent) ||
          world.squads?.some(squad => squad.members.includes(parent))) return false;
      used.add(parent);
    }
  }
  return world.tamed.every(id => catalogue.isWildId(id) || Object.hasOwn(fusions || {}, id));
}

const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return sendJson(res, 403, { error: 'Forbidden.' });
  fs.readFile(filePath, (error, data) => {
    if (error) return sendJson(res, 404, { error: 'Not found.' });
    const extension = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': contentTypes[extension] || 'application/octet-stream',
      'Cache-Control': extension === '.png' ? 'public, max-age=86400' : 'no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname);
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, pathname);
    else sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (error) {
    console.error(error);
    if (error.message === 'Request too large') return sendJson(res, 413, { error: error.message });
    if (error.message === 'Invalid JSON') return sendJson(res, 400, { error: error.message });
    sendJson(res, 500, { error: 'The server could not complete the request. Try again shortly.' });
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) if (session.expiresAt < now) sessions.delete(id);
}, 60_000).unref();

server.listen(PORT, HOST, () => console.log(`Sloths Assemble is running on http://localhost:${PORT}`));
