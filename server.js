const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { battleApi } = require('./battle-server');
const { firstPersonApi } = require('./first-person-server');
const { resolveLineup } = require('./lineups');
const { dataDirectory, writeJson } = require('./storage');
const { leaderboardStore } = require('./leaderboard');
const worldData = import('./public/world-data.mjs');
const biomeGoals = import('./public/biome-goals.mjs');
const biomeMap = import('./public/biome-map.mjs');
const gardenData = import('./public/garden-data.mjs');
const campProgress = import('./public/camp-progress.mjs');
const skillTree = import('./public/skill-tree.mjs');
const fruitPowers = import('./public/fruit-powers.mjs');
const swords = import('./public/swords.mjs');
const campaign = import('./public/campaign.mjs');
const saveValidation = import('./public/save-validation.mjs');
const campaignKit = import('./public/campaign-kit.mjs');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const databaseUrl = process.env.DATABASE_URL?.trim();
const database = databaseUrl
  ? require('./postgres-storage').postgresStorage(databaseUrl)
  : null;
const GUEST_ONLY = !database && (process.env.GUEST_ONLY === 'true' || (process.env.RENDER === 'true' && !process.env.DATA_DIR));
const DATA_DIR = GUEST_ONLY || database ? null : dataDirectory(process.env, path.join(__dirname, 'data'));
const USERS_FILE = DATA_DIR ? path.join(DATA_DIR, 'users.json') : null;
const rankingUrl = process.env.LEADERBOARD_DATABASE_URL?.trim();
const rankingDatabase = rankingUrl ? require('./postgres-storage').postgresStorage(rankingUrl) : database;
const leaderboard = rankingDatabase || DATA_DIR ? leaderboardStore(DATA_DIR, rankingDatabase) : null;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const sessions = new Map();
const attempts = new Map();

if (DATA_DIR) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) writeJson(USERS_FILE, []);
} else if (GUEST_ONLY) {
  console.log('Render guest mode: progress is stored in each player’s browser. Set DATABASE_URL to enable accounts.');
}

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

function readBody(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      if (body.length > limit) return;
      body += chunk;
      if (body.length > limit) reject(new Error('Request too large'));
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function readUsers() {
  return database ? database.read('users', []) : JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
}

async function updateUsers(change) {
  if (database) return database.update('users', [], change);
  const users = readUsers();
  const result = change(users);
  if (result !== false) writeJson(USERS_FILE, users);
  return result;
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
  const token = (parseCookies(req).sloth_hub || parseCookies(req).sloth_session);
  if (!token) return null;
  const [id, signature] = token.split('.');
  if (!id || !signature || sign(id) !== signature) return null;
  const session = sessions.get(id);
  if (!session || (session.grant && !require("./universe").active(session.grant)) || session.expiresAt < Date.now()) {
    sessions.delete(id);
    return null;
  }
  return session;
}

function createSession(res, user, embedded=false, grant=null) {
  const id = crypto.randomBytes(24).toString('base64url');
  sessions.set(id, { grant, userId: user.id, username: user.username, expiresAt: Date.now() + SESSION_TTL_MS });
  if(embedded) return res.setHeader('Set-Cookie', 'sloth_hub='+id+'.'+sign(id)+'; HttpOnly; Secure; Partitioned; SameSite=None; Path=/; Max-Age=43200');
  const secure = IS_PRODUCTION ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sloth_session=${id}.${sign(id)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}`);
}

function clearSession(req, res) {
  const token = (parseCookies(req).sloth_hub || parseCookies(req).sloth_session);
  if (token) sessions.delete(token.split('.')[0]);
  if(parseCookies(req).sloth_hub)return res.setHeader('Set-Cookie','sloth_hub=; HttpOnly; Secure; Partitioned; SameSite=None; Path=/; Max-Age=0');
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
  if(pathname==='/api/frame-login'){
    if(req.method!=='POST'||!req.headers.origin||!allowedOrigin(req))return sendJson(res,403,{error:'Invalid origin'});
    const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const grant=require('./universe').active(token);
    if(!grant)return sendJson(res,401,{error:'Reconnect your Sloths account.'});
    createSession(res,{id:grant.id,username:grant.name},true,token);
    return sendJson(res,200,{name:grant.name});
  }
  if (pathname.startsWith('/api/universe/')) return require('./universe').universe(req,res,pathname,
    {database,session:sessionFromRequest(req),readBody,sendJson,allowedOrigin});
  if (pathname === '/api/collectors' && req.method === 'GET') {
    if (GUEST_ONLY) return sendJson(res, 200, { local: true });
    const { collectors } = await import('./public/collectors.mjs');
    const session = sessionFromRequest(req);
    return sendJson(res, 200, { ...collectors(await readUsers(), session?.userId), signedIn: Boolean(session) });
  }
  if (pathname === '/api/leaderboard' && req.method === 'GET') {
    if (!leaderboard) return sendJson(res, 503, { error: 'The shared leaderboard is offline.' });
    return sendJson(res, 200, await leaderboard.rankings());
  }
  if (GUEST_ONLY) {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, storage: 'guest-only' });
    }
    if (req.method === 'GET' && pathname === '/api/me') {
      return sendJson(res, 200, { user: null, storage: 'guest-only' });
    }
    if (req.method === 'POST' && ['/api/login', '/api/signup'].includes(pathname)) {
      return sendJson(res, 503, { error: 'Accounts are unavailable in guest mode. On Render, set DATABASE_URL in Environment and redeploy.' });
    }
    return sendJson(res, 503, { error: 'This server is in guest mode. Online accounts and battles require an account server.' });
  }
  if (pathname.startsWith('/api/first-person/')) {
    return firstPersonApi({ req, res, pathname, session: sessionFromRequest(req), sendJson, readBody, allowedOrigin, readUsers, updateUsers });
  }
  if (pathname.startsWith('/api/battle/')) {
    return battleApi({ req, res, pathname, session: sessionFromRequest(req), sendJson, readBody, readUsers, allowedOrigin, recordResult: leaderboard.record });
  }
  if (pathname === '/api/lineups') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in to use saved lineups.' });
    if (req.method === 'GET') {
      const user = (await readUsers()).find(item => item.id === session.userId);
      return sendJson(res, 200, { lineups: user?.lineups || [] });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
    if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
    const body = await readBody(req);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 32) return sendJson(res, 400, { error: 'Enter a lineup name up to 32 characters.' });
    const data = await worldData;
    const response = await updateUsers(users => {
      const user = users.find(item => item.id === session.userId);
      if (!user) return [401, { error: 'Log in to save your lineup.' }];
      const lineups = user.lineups ||= [];
      const index = lineups.findIndex(entry => entry.name.toLowerCase() === name.toLowerCase());
      if (body.action === 'remove') {
        if (index >= 0) lineups.splice(index, 1);
      } else {
        const lineup = resolveLineup(body.groups, user.worlds || [], 10, data);
        if (!lineup) return [400, { error: 'Choose different sloths you currently own.' }];
        if (index < 0 && lineups.length >= 6) return [409, { error: 'You can save up to six lineups.' }];
        const entry = { name, groups: lineup.map(group => group.map(sloth => sloth.pick)) };
        if (index < 0) lineups.push(entry);
        else lineups[index] = entry;
      }
      return [200, { lineups }];
    });
    return sendJson(res, ...response);
  }
  if (pathname === '/api/journal') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in again to sync your journal.' });
    if (req.method === 'GET') {
      const user = (await readUsers()).find(item => item.id === session.userId);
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
      const response = await updateUsers(users => {
        const user = users.find(item => item.id === session.userId);
        if (!user) return [401, { error: 'Log in again to sync your journal.' }];
        user.journalPin = pin;
        return [200, { pin }];
      });
      return sendJson(res, ...response);
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  if (pathname === '/api/health' && req.method === 'GET') {
    if (database) await database.read('users', []);
    return sendJson(res, 200, { ok: true, storage: database ? 'postgres' : 'disk' });
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const session = sessionFromRequest(req);
    return sendJson(res, 200, { user: session ? { username: session.username } : null });
  }

  if (['/api/garden/harvest', '/api/garden/buy', '/api/garden/plant'].includes(pathname) && req.method === 'POST') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in again to harvest.' });
    if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
    const body = await readBody(req);
    const { harvestGarden, harvestAllPots, buyGardenPot, plantGardenPot } = await gardenData;
    const response = await updateUsers(users => {
      const user = users.find(item => item.id === session.userId);
      const world = user?.worlds?.find(item => item.id === body?.id);
      if (!world) return [404, { error: 'Saved world not found.' }];
      if (pathname === '/api/garden/buy') {
        if (!buyGardenPot(world)) return [409, { error: 'You need more coins or already have the maximum number of pots.' }];
        return [200, { world }];
      }
      if (pathname === '/api/garden/plant') {
        if (!plantGardenPot(world, body.pot)) return [409, { error: 'You need a seed and an empty pot.' }];
        return [200, { world }];
      }
      const yields = body.pot === 'all' ? harvestAllPots(world) : harvestGarden(world, Date.now(), body.pot ?? 0);
      return [200, { world, yields }];
    });
    return sendJson(res, ...response);
  }

  if (pathname === '/api/worlds') {
    const session = sessionFromRequest(req);
    if (!session) return sendJson(res, 401, { error: 'Log in again to access your worlds.' });
    if (req.method === 'GET') {
      const user = (await readUsers()).find(item => item.id === session.userId);
      return sendJson(res, 200, { worlds: user?.worlds || [] });
    }
    if (req.method === 'PUT') {
      if (!allowedOrigin(req)) return sendJson(res, 403, { error: 'Request blocked.' });
      const world = await readBody(req);
      const gardenRules = await gardenData;
      const { campQuest } = await campProgress;
      if (!(await saveValidation).validWorld(world, await worldData, gardenRules, await biomeMap, await biomeGoals, await skillTree, await fruitPowers, await swords, await campaign, await campaignKit)) return sendJson(res, 400, { error: 'Invalid world save.' });
      const response = await updateUsers(users => {
        const user = users.find(item => item.id === session.userId);
        if (!user) return [401, { error: 'Log in again to save.' }];
        const worlds = user.worlds ||= [];
        const index = worlds.findIndex(item => item.id === world.id);
        if (index < 0 && worlds.length >= 12) return [409, { error: 'World limit reached.' }];
        const { gardenPots } = gardenRules;
        const previousWorld = worlds[index] || {};
        if ((world.campaignChapters?.length ?? 0) < (previousWorld.campaignChapters?.length ?? 0) ||
            previousWorld.campaignBossWins?.some(chapter => !world.campaignBossWins?.includes(chapter))) {
          return [409, { error: 'Campaign progress changed. Reopen this world before saving.' }];
        }
        if (Object.entries(previousWorld.campaignItemSpends ?? {}).some(([id, count]) =>
          (world.campaignItemSpends?.[id] ?? 0) < count)) {
          return [409, { error: 'Your campaign items changed. Reopen this world before saving.' }];
        }
        const previous = gardenPots(previousWorld);
        const oldRewards = previousWorld.campRewards ?? [];
        const rewards = world.campRewards ?? [];
        if (oldRewards.some(level => !rewards.includes(level)) ||
            rewards.some(level => !oldRewards.includes(level) && !campQuest(world, level).ready)) {
          return [409, { error: 'Camp quest progress changed. Reopen this world.' }];
        }
        if (rewards.includes(0) && !oldRewards.includes(0) && previous.length < gardenRules.potLimit) {
          previous.push({ nextAt: null, cycle: 0 });
        }
        const current = gardenPots(world);
        if ((world.garden?.harvested ?? 0) !== (previousWorld.garden?.harvested ?? 0) ||
            current.length !== previous.length || current.some((pot, i) =>
          pot?.nextAt !== previous[i]?.nextAt || pot?.cycle !== previous[i]?.cycle ||
          pot?.seeded !== previous[i]?.seeded)) {
          return [409, { error: 'This garden changed. Reopen the world before saving.' }];
        }
        if (index < 0) worlds.push(world);
        else worlds[index] = world;
        return [200, { ok: true }];
      });
      return sendJson(res, ...response);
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
    const passwordData = hashPassword(password);
    const user = { id: crypto.randomUUID(), username, normalized, ...passwordData, createdAt: new Date().toISOString() };
    const created = await updateUsers(users => {
      if (users.some(item => item.normalized === normalized)) return false;
      users.push(user);
      return true;
    });
    if (!created) return sendJson(res, 409, { error: 'That username is already taken.' });
    createSession(res, user, req.headers['x-sloth-frame']==='1');
    return sendJson(res, 201, { user: { username: user.username } });
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    const body = await readBody(req);
    const normalized = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = (await readUsers()).find(item => item.normalized === normalized);
    if (!user || !verifyPassword(password, user.salt, user.hash)) return sendJson(res, 401, { error: 'Username or password is incorrect.' });
    createSession(res, user, req.headers['x-sloth-frame']==='1');
    return sendJson(res, 200, { user: { username: user.username } });
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    clearSession(req, res);
    return sendJson(res, 200, { ok: true });
  }

  sendJson(res, 404, { error: 'Not found.' });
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
      'Content-Security-Policy': path.basename(filePath)==='universe.html' ? "frame-ancestors 'none'" : "frame-ancestors https://stormy-tropic-czw3.here.now",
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
