import { forestArt } from './forest-art.mjs?v=42';
import { slothPixels } from './sloth-art.mjs?v=41';
import { api, guestKey, loadWorlds, foods, varieties, levels, slothKind, countDefeats, encounterResolved, ownsSloth, wildIds,
  slothStats, statsText, unlockedLevel, portalProgress, rollId, rollsPerBiome, spawnOdds, wildHitsToTame } from './world-data.mjs?v=43';
import { camp, maxHealth, runWildSloths, swordHealth, swordStrike, temperament, wildAttack } from './explore-combat.mjs?v=45';
import { challengeEffects, challengeInfo, terrainAt, terrainColors } from './biome-challenges.mjs';
import { foodPower, minimumFoodPower, offerFood, trustNeeded } from './garden-data.mjs?v=35';
import { campDirection, sprintFrame } from './explore-tools.mjs';

const byId = id => document.getElementById(id);
const canvas = byId('view');
const ctx = canvas.getContext('2d');
const { width, height } = canvas;
const horizon = height / 2;
const focal = width * .75;
const size = 24;
const limit = 12;
const params = new URLSearchParams(location.search);
const mode = params.get('tab') === 'continue' ? 'continue' : 'start';
const keys = new Set();
const touchKeys = new Map();
let lookPointer = null;
const groundColors = [
  ['#688d40', '#719845'], ['#427757', '#498661'],
  ['#52627e', '#626d8d'], ['#a57547', '#bb8d53']
];
let user, worlds = [], active, grid, sloths, target;
const biomeArt = [];
const depths = new Float32Array(width);
let frame = 0, last = 0, busy = false, saving = Promise.resolve();
let selected = null;
let hurtUntil = 0, lastOffer = -Infinity, lastSwing = -Infinity;
let nextTerrainHit = 0;
let stamina = 100, exhausted = false, sprintToggle = false, nextOverlay = 0;
const map = byId('minimap');
const mapCtx = map.getContext('2d');

function message(text) {
  byId('status').textContent = byId('play').hidden ? text : '';
  byId('gameStatus').textContent = byId('play').hidden ? '' : text;
}

function persist() {
  const snapshot = JSON.stringify(active);
  const allWorlds = JSON.stringify(worlds);
  saving = saving.catch(() => {}).then(async () => {
    if (user) {
      await api('/api/worlds', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: snapshot
      });
    } else {
      localStorage.setItem(guestKey, allWorlds);
    }
  });
  return saving;
}

function renderMenu() {
  byId('menu').hidden = false;
  byId('play').hidden = true;
  const continuing = mode === 'continue';
  byId('modeTitle').textContent = continuing ? 'Continue Game' : 'Start Game';
  byId('create').hidden = continuing;
  const list = byId('worlds');
  list.hidden = !continuing || !worlds.length;
  byId('emptyWorlds').hidden = !continuing || worlds.length > 0;
  byId('emptyWorldsMessage').textContent = user ? 'There are no worlds saved to this account.' :
    'There are no guest worlds saved in this browser.';
  list.replaceChildren();
  for (const world of worlds) {
    const row = document.createElement('div');
    row.className = 'slot';
    const label = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = world.name;
    const summary = document.createElement('small');
    summary.textContent = levels[world.level ?? 0][0] + ' · ' + countDefeats(world).total + ' tamed · ' + (world.defeated?.length || 0) + ' sword defeats · ' +
      world.tamed.filter(id => ownsSloth(world, id)).length + ' owned';
    label.append(title, summary);
    const button = document.createElement('button');
    button.textContent = 'Continue ' + world.name;
    button.addEventListener('click', () => enter(world));
    row.append(label, button);
    list.append(row);
  }
  byId('create').querySelector('button').disabled = worlds.length >= limit;
}

function buildWorld(seed) {
  const [first, ...others] = wildIds(active.level);
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) return 2;
    if (x < 7 && y < 5) return 0;
    return random() < .12 + active.level * .035 ? 1 : 0;
  }));
  sloths = [{ id: first, x: 4.7, y: 3.5, kind: slothKind(active, first), hits: active.trust?.[first] || 0 }];
  const open = [];
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      if (!grid[y][x] && (x >= 7 || y >= 5)) open.push([x, y]);
    }
  }
  for (const id of others) {
    const [x, y] = open.splice(Math.floor(random() * open.length), 1)[0];
    sloths.push({ id, x: x + .5, y: y + .5, kind: slothKind(active, id), hits: active.trust?.[id] || 0 });
  }
  const pending = activeRoll();
  if (pending !== null) sloths.push({ id: pending, x: 4.7, y: 2.45, kind: slothKind(active, pending), hits: active.trust?.[pending] || 0 });
}

function activeRoll() {
  const used = active.rolls?.[active.level] || 0;
  const id = rollId(active.level, used);
  return used && !encounterResolved(active, id) ? id : null;
}

function renderPortal(unlocked) {
  const level = byId('level');
  const selectedLevel = level.value;
  level.replaceChildren();
  levels.forEach(([name], index) => {
    const option = new Option((index + 1) + '. ' + name + (index > unlocked ? ' (locked)' : ''), index);
    option.disabled = index > unlocked;
    level.add(option);
  });
  level.value = selectedLevel !== '' && Number(selectedLevel) <= unlocked ? selectedLevel : active.level;
  byId('travel').disabled = Number(level.value) === active.level;
  const goal = portalProgress(active, unlocked);
  const requirement = goal.needed ? 'Next portal: ' + goal.count + '/' + goal.needed + ' encounters cleared in ' +
    levels[unlocked][0] + (active.rules >= 3 ? ' · ' + goal.rarity + ' sloth ' + (goal.hasRarity ? 'found' : 'needed') : '') + '.' : 'All portals unlocked.';
  const residents = wildIds(active.level);
  const cleared = residents.filter(id => encounterResolved(active, id)).length;
  byId('levelHint').textContent = levels[active.level][0] + ' · ' + cleared + '/' + residents.length + ' resident encounters cleared. ' + requirement;
  const [challenge, guidance] = challengeInfo[active.level];
  byId('biomeChallenge').textContent = challenge + ' · ' + guidance;
  const used = active.rolls?.[active.level] || 0;
  const pending = activeRoll();
  byId('rollSpawn').disabled = pending !== null || used >= rollsPerBiome;
  byId('spawnHint').textContent = pending !== null
    ? varieties[slothKind(active, pending)][0] + ' spawned near the starting clearing.'
    : (rollsPerBiome - used) + ' wild rolls left in this biome.';
  byId('spawnOdds').replaceChildren(...spawnOdds(active.level, active.rules).map(([kind, weight]) => {
    const row = document.createElement('li');
    row.textContent = varieties[kind][0] + ' · ' + varieties[kind][2] + ' · ' + weight / 100 + '%';
    return row;
  }));
}

function collection() {
  const list = byId('collection');
  list.replaceChildren();
  const owned = active.tamed.filter(id => ownsSloth(active, id));
  byId('count').textContent = '(' + owned.length + ' owned · ' + countDefeats(active).total + ' tamed · ' + (active.defeated?.length || 0) + ' sword defeats)';
  for (const id of owned) {
    const stats = slothStats(active, id);
    const item = document.createElement('li');
    item.append(action(stats.name + ' #' + (id + 1), () => { selected = id; details(); }));
    list.append(item);
  }
  byId('coins').textContent = active.coins + ' coins';
  renderPortal(unlockedLevel(active));
  details();
}

function action(label, callback) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', callback);
  return button;
}

function details() {
  const panel = byId('slothStats');
  panel.replaceChildren();
  panel.hidden = selected === null || !ownsSloth(active, selected);
  if (panel.hidden) return;
  const id = selected;
  const stats = slothStats(active, id);
  const title = document.createElement('h3');
  title.textContent = stats.name + ' #' + (id + 1);
  const summary = document.createElement('p');
  summary.textContent = statsText(stats);
  panel.append(title, summary);
}

function saveUpdate(text) {
  collection();
  message(text);
  persist().catch(error => message('Save failed. ' + error.message));
}

function enter(world) {
  active = world;
  active.level ??= 0;
  active.health ??= maxHealth;
  active.rolls ??= levels.map(() => 0);
  active.sold ??= [];
  active.coins ??= active.tamed.length * 8;
  byId('shopLink').href = '/shop.html?world=' + encodeURIComponent(active.id);
  byId('gardenLink').href = '/garden.html?world=' + encodeURIComponent(active.id);
  renderFood();
  selected = null;
  hurtUntil = 0;
  lastOffer = -Infinity;
  lastSwing = -Infinity;
  nextTerrainHit = 0;
  resetSprint();
  nextOverlay = 0;
  byId('level').replaceChildren();
  buildWorld((world.seed + active.level * 7919) >>> 0);
  byId('worldName').textContent = world.name;
  byId('menu').hidden = true;
  byId('play').hidden = false;
  message('');
  collection();
  renderHealth();
  canvas.focus();
  last = 0;
  frame = requestAnimationFrame(tick);
}

function cell(x, y) { return grid[Math.floor(y)]?.[Math.floor(x)] ?? 2; }

function renderHealth() {
  byId('healthBar').value = active.health;
  byId('healthValue').textContent = active.health + ' / ' + maxHealth + ' HP';
}

function resetSprint() {
  stamina = 100;
  exhausted = false;
  sprintToggle = false;
  byId('sprintToggle').setAttribute('aria-pressed', 'false');
}

function renderExploreTools(now) {
  if (now < nextOverlay) return;
  nextOverlay = now + 90;
  byId('staminaBar').value = Math.round(stamina);
  byId('campCompass').textContent = campDirection(active, camp);
  if (!mapCtx || map.hidden) return;
  const scale = map.width / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      mapCtx.fillStyle = grid[y][x] ? '#263c35' : (terrainColors[terrainAt(active.level, x, y, now)] || '#91b77b');
      mapCtx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  mapCtx.fillStyle = '#ffe690';
  mapCtx.fillRect((camp.x - .4) * scale, (camp.y - .4) * scale, .8 * scale, .8 * scale);
  mapCtx.strokeStyle = '#141d29';
  mapCtx.lineWidth = 2;
  mapCtx.beginPath();
  mapCtx.moveTo(active.x * scale, active.y * scale);
  mapCtx.lineTo((active.x + Math.cos(active.angle) * 1.4) * scale, (active.y + Math.sin(active.angle) * 1.4) * scale);
  mapCtx.stroke();
  mapCtx.fillStyle = 'white';
  mapCtx.beginPath();
  mapCtx.arc(active.x * scale, active.y * scale, 2.5, 0, Math.PI * 2);
  mapCtx.fill();
}

function clearPath(sloth) {
  const dx = sloth.x - active.x;
  const dy = sloth.y - active.y;
  for (let fraction = .1; fraction < 1; fraction += .1) {
    if (cell(active.x + dx * fraction, active.y + dy * fraction)) return false;
  }
  return true;
}

function move(dx, dy) {
  const x = active.x + dx;
  const y = active.y + dy;
  if (x >= 1.18 && x <= 22.82 && !cell(x + Math.sign(dx) * .17, active.y)) active.x = x;
  if (y >= 1.18 && y <= 22.82 && !cell(active.x, y + Math.sign(dy) * .17)) active.y = y;
}

function ray(dx, dy) {
  let x = Math.floor(active.x), y = Math.floor(active.y);
  const stepX = dx < 0 ? -1 : 1, stepY = dy < 0 ? -1 : 1;
  const strideX = Math.abs(1 / dx), strideY = Math.abs(1 / dy);
  let nextX = (dx < 0 ? active.x - x : x + 1 - active.x) * strideX;
  let nextY = (dy < 0 ? active.y - y : y + 1 - active.y) * strideY;
  let distance, side;
  do {
    side = nextX < nextY ? 0 : 1;
    if (side === 0) { distance = nextX; nextX += strideX; x += stepX; }
    else { distance = nextY; nextY += strideY; y += stepY; }
  } while (!cell(x, y));
  const intersection = side ? active.x + dx * distance : active.y + dy * distance;
  return { distance: Math.max(distance, .025), side, material: cell(x, y), u: intersection - Math.floor(intersection) };
}

function drawSloth(sprite, depths, now) {
  const scale = focal / sprite.distance;
  const left = sprite.screen - scale * .36;
  const stride = sprite.sloth.running ? Math.sin(now / 60) * Math.min(7, scale * .028) : 0;
  const top = horizon - scale * .25 + stride;
  const pixels = slothPixels[sprite.sloth.kind];
  const unit = scale * .045;
  for (const [x, y, w, h, fill] of pixels) {
    ctx.fillStyle = fill;
    const start = Math.max(0, Math.floor(left + x * unit));
    const end = Math.min(width, Math.ceil(left + (x + w) * unit));
    for (let column = start; column < end; column++) {
      if (sprite.distance < depths[column]) ctx.fillRect(column, top + y * unit, 1, h * unit + .5);
    }
  }
}

function draw(now) {
  const ground = groundColors[active.level];
  const art = biomeArt[active.level] ??= forestArt(active.level, width, horizon);
  ctx.drawImage(art.sky, 0, 0);
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  for (let row = horizon; row < height; row += 2) {
    const depth = focal * .5 / Math.max(1, row - horizon);
    const step = depth / focal;
    const left = -width / 2 * step;
    let worldX = active.x + depth * c - s * left;
    let worldY = active.y + depth * s + c * left;
    for (let col = 0; col < width; col += 4) {
      const x = Math.floor(worldX), y = Math.floor(worldY);
      const terrain = terrainColors[terrainAt(active.level, x, y, now)];
      const detail = depth < 8 && ((Math.floor(worldX * 11) * 17 ^ Math.floor(worldY * 11) * 31) & 31) === 0;
      ctx.fillStyle = terrain || (detail ? art.groundDetail : ground[(x + y) & 1]);
      ctx.fillRect(col, row, 4, 2);
      worldX -= s * step * 4;
      worldY += c * step * 4;
    }
  }
  ctx.fillStyle = 'rgba(25, 30, 42, .20)';
  ctx.fillRect(0, horizon, width, 16);
  ctx.imageSmoothingEnabled = false;
  for (let col = 0; col < width; col++) {
    const offset = (col - width / 2) / focal;
    const hit = ray(c - s * offset, s + c * offset);
    depths[col] = hit.distance;
    const scale = focal / hit.distance;
    const texel = Math.floor(hit.u * art.tileSize);
    const isTree = hit.material === 1;
    const bottom = horizon + scale * .5;
    const trunkTop = horizon - scale * (isTree ? 1.04 : .5);
    const crown = horizon - scale * (1.42 + Math.sin(hit.u * 12) * .06);
    const wall = isTree ? art.bark : art.stone;
    ctx.drawImage(wall, texel, 0, 1, art.tileSize, col, trunkTop, 1, bottom - trunkTop);
    if (isTree) ctx.drawImage(art.leaves, texel, 0, 1, art.tileSize, col, crown, 1, scale * .58);
    ctx.globalAlpha = Math.min(.49, (hit.side ? .15 : .04) + hit.distance * .026);
    ctx.fillStyle = '#172839';
    const shadeTop = isTree ? crown : trunkTop;
    ctx.fillRect(col, shadeTop, 1, bottom - shadeTop);
    ctx.globalAlpha = 1;
  }

  target = null;
  const sprites = [];
  for (const sloth of sloths) {
    if (encounterResolved(active, sloth.id)) continue;
    const dx = sloth.x - active.x, dy = sloth.y - active.y;
    const distance = dx * c + dy * s;
    if (distance < .16) continue;
    sprites.push({ sloth, distance, screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  sprites.sort((a, b) => b.distance - a.distance);
  for (const sprite of sprites) {
    drawSloth(sprite, depths, now);
    if (sprite.distance <= 2.5 && sprite.distance < depths[width / 2] &&
        Math.abs(sprite.screen - width / 2) < focal * .31 / sprite.distance) target = sprite.sloth;
  }
  const swing = Math.max(0, 1 - (now - lastSwing) / 260);
  ctx.save();
  ctx.translate(width * .86, height + 5);
  ctx.rotate(-.53 - swing * .8);
  ctx.fillStyle = '#303d51';
  ctx.fillRect(-7, -96, 14, 76);
  ctx.fillStyle = '#e0edfa';
  ctx.fillRect(-4, -93, 8, 69);
  ctx.fillStyle = '#cca15a';
  ctx.fillRect(-16, -24, 32, 6);
  ctx.fillStyle = '#6f4a35';
  ctx.fillRect(-4, -18, 8, 20);
  ctx.restore();
  ctx.fillStyle = target ? '#ffdc69' : '#fff';
  ctx.fillRect(width / 2 - 7, horizon - 1, 14, 2);
  ctx.fillRect(width / 2 - 1, horizon - 7, 2, 14);
  if (target) {
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#172839dc';
    ctx.fillRect(width / 2 - 206, 14, 412, 59);
    ctx.fillStyle = '#fff4dc';
    ctx.fillText(varieties[target.kind][0] + ' · ' + temperament(target.kind) + ' · ' +
      target.hits + '/' + trustNeeded(target.kind) + ' trust', width / 2, 31);
    ctx.fillText('Needs food with at least +' + minimumFoodPower(target.kind) + ' trust', width / 2, 49);
    const health = swordHealth(target);
    ctx.fillText('Sword HP ' + health.remaining + '/' + health.max, width / 2, 66);
  }
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, .05) : 0;
  last = now;
  const held = code => keys.has(code) || touchKeys.has(code);
  const axis = (plus, minus) => Number(held(plus)) - Number(held(minus));
  active.angle += axis('ArrowRight', 'ArrowLeft') * dt * 2.1;
  const forward = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown');
  const strafe = axis('KeyD', 'KeyA');
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  const challenge = challengeEffects(active.level, active.x, active.y, now);
  const sprint = sprintFrame(stamina, exhausted, sprintToggle || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    Boolean(forward || strafe), dt);
  stamina = sprint.stamina;
  exhausted = sprint.exhausted;
  const speed = dt * (sprint.sprinting ? 5.1 : 3.2) * challenge.speed / Math.max(1, Math.hypot(forward, strafe));
  move((c * forward - s * strafe) * speed, (s * forward + c * strafe) * speed);
  if (!busy && challenge.push) move(0, challenge.push * dt);
  if (!busy && challenge.damage && now >= nextTerrainHit) {
    nextTerrainHit = now + 1100;
    active.health -= challenge.damage;
    const knockout = active.health <= 0;
    if (knockout) { Object.assign(active, camp, { health: maxHealth }); resetSprint(); }
    hurtUntil = now + 180;
    renderHealth();
    message(knockout ? 'You returned to camp. Your collection is safe.' : 'Terrain damage · ' + challenge.damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  if (!busy) runWildSloths(active, sloths, now, dt, cell, clearPath);
  const hit = busy ? null : wildAttack(active, sloths, now, clearPath);
  if (hit) {
    if (hit.respawned) resetSprint();
    hurtUntil = now + 180;
    renderHealth();
    message(hit.respawned ? 'You were knocked out and returned to camp. Your collection is safe.' :
      varieties[hit.sloth.kind][0] + ' hit you for ' + hit.damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  draw(now);
  const sword = byId('sword');
  const cooling = now - lastSwing < 420;
  if (sword.disabled !== cooling) sword.disabled = cooling;
  if (sword.classList.contains('recharging') !== cooling) sword.classList.toggle('recharging', cooling);
  renderExploreTools(now);
  if (now < hurtUntil) {
    ctx.fillStyle = '#b4202755';
    ctx.fillRect(0, 0, width, height);
  }
  frame = requestAnimationFrame(tick);
}

function renderFood() {
  const selector = byId('tameFood');
  const previous = selector.value;
  const options = foods.flatMap(([name], item) => {
    const count = active.food?.[item];
    return count ? [new Option(name + ' × ' + count + ' · +' + foodPower(item) + ' trust', item)] : [];
  });
  const empty = !options.length;
  selector.replaceChildren(...(empty ? [new Option('No food in bag', '')] : options));
  if (options.some(option => option.value === previous)) selector.value = previous;
  selector.disabled = empty;
}

function tame() {
  if (busy || !active) return;
  const selector = byId('tameFood');
  if (selector.value === '') {
    message('Harvest food in the Garden or buy a pack in the Battle Shop.');
    return;
  }
  if (!target || encounterResolved(active, target.id)) {
    message('Get close to a wild sloth and aim at it to offer food.');
    return;
  }
  const now = performance.now();
  if (now - lastOffer < 320) return;
  const item = Number(selector.value);
  const minimum = minimumFoodPower(target.kind);
  if (foodPower(item) < minimum) {
    message(varieties[target.kind][0] + ' needs food worth at least +' + minimum + ' trust. Your food is still in the bag.');
    return;
  }
  const result = offerFood(active, target.id, target.kind, item);
  if (!result) return;
  lastOffer = now;
  target.hits = result.progress;
  renderFood();
  const name = varieties[target.kind][0];
  if (result.tamed) {
    active.coins += 8 + (wildHitsToTame(target.kind) - 3) * 4;
    saveUpdate(name + ' joined your collection!');
  } else {
    message(name + ' accepted ' + foods[item][0] + ' · ' + result.progress + '/' + result.needed + ' trust.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
}

function swingSword() {
  if (!active || busy) return;
  const now = performance.now();
  if (now - lastSwing < 420) return;
  lastSwing = now;
  if (!target || encounterResolved(active, target.id)) {
    message('Get close to a wild sloth and aim at it to swing the sword.');
    return;
  }
  const name = varieties[target.kind][0];
  const result = swordStrike(active, target);
  if (result.remaining) {
    target.fleeUntil = now + 1300;
    message(name + ' · ' + result.remaining + ' sword hits left.');
  } else {
    saveUpdate(name + ' defeated · +' + result.coins + ' coins.');
  }
}

byId('create').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || worlds.length >= limit) return;
  busy = true;
  const world = {
    id: crypto.randomUUID(), name: byId('name').value.trim() || 'Canopy Camp',
    seed: crypto.getRandomValues(new Uint32Array(1))[0], ...camp, health: maxHealth, tamed: [], rules: 6
  };
  active = world;
  worlds.push(world);
  try { await persist(); enter(world); }
  catch (error) { worlds.pop(); active = null; message(error.message); }
  finally { busy = false; }
});

async function leaveWorld(destination) {
  if (busy) return;
  busy = true;
  try {
    await persist();
    cancelAnimationFrame(frame);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    viewport.classList.remove('expanded');
    active = null;
    if (destination) {
      location.assign(destination);
    } else {
      renderMenu();
      message('World saved.');
    }
  } catch (error) { message(error.message); }
  finally { busy = false; }
}

byId('leave').addEventListener('click', () => leaveWorld());
for (const link of document.querySelectorAll('[data-save-world]')) {
  link.addEventListener('click', event => {
    if (!active || byId('play').hidden) return;
    event.preventDefault();
    leaveWorld(event.currentTarget.href);
  });
}

document.addEventListener('keydown', event => {
  if (!active || byId('play').hidden || ['SELECT', 'INPUT'].includes(document.activeElement?.tagName) || (event.code === 'Space' && document.activeElement?.tagName === 'BUTTON')) return;
  if (!/^(Key[WASD]|Arrow(Left|Right|Up|Down)|Shift(Left|Right)|Space|KeyF)$/.test(event.code)) return;
  event.preventDefault();
  if (event.code === 'Space' && !event.repeat) tame();
  if (event.code === 'KeyF' && !event.repeat) swingSword();
  keys.add(event.code);
});
document.addEventListener('keyup', event => keys.delete(event.code));
function resetInput() {
  keys.clear();
  touchKeys.clear();
  lookPointer = null;
}
window.addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetInput();
});
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' || !active || lookPointer) return;
  canvas.setPointerCapture(event.pointerId);
  lookPointer = { id: event.pointerId, x: event.clientX };
});
canvas.addEventListener('pointermove', event => {
  if (!active || lookPointer?.id !== event.pointerId) return;
  active.angle -= (event.clientX - lookPointer.x) * .007;
  lookPointer.x = event.clientX;
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => {
    if (lookPointer?.id === event.pointerId) lookPointer = null;
  });
}
canvas.addEventListener('click', event => {
  if (event.pointerType === 'touch' || event.pointerType === 'pen' ||
      event.sourceCapabilities?.firesTouchEvents) return;
  if (document.pointerLockElement === canvas) tame();
  else canvas.requestPointerLock?.()?.catch(() => message('Use the arrow keys to turn.'));
});
document.addEventListener('mousemove', event => {
  if (active && document.pointerLockElement === canvas) active.angle += event.movementX * .003;
});
byId('tame').addEventListener('click', tame);
byId('sword').addEventListener('click', swingSword);
byId('sprintToggle').addEventListener('click', () => {
  sprintToggle = !sprintToggle;
  byId('sprintToggle').setAttribute('aria-pressed', String(sprintToggle));
});
byId('mapToggle').addEventListener('click', () => {
  map.hidden = !map.hidden;
  byId('mapToggle').textContent = map.hidden ? 'Show Map' : 'Hide Map';
  byId('mapToggle').setAttribute('aria-pressed', String(!map.hidden));
});
byId('restCamp').addEventListener('click', () => {
  if (!active || busy) return;
  if (Math.hypot(active.x - camp.x, active.y - camp.y) > 1) {
    message('Return to the starting spot to rest.');
    return;
  }
  if (sloths.some(sloth => !encounterResolved(active, sloth.id) && sloth.attackAt &&
      Math.hypot(active.x - sloth.x, active.y - sloth.y) <= 1.65)) {
    message('Move away from the attacking sloth before resting.');
    return;
  }
  active.health = maxHealth;
  renderHealth();
  saveUpdate('Rested at camp.');
});
byId('level').addEventListener('change', event => {
  byId('travel').disabled = !active || Number(event.target.value) === active.level;
});
byId('travel').addEventListener('click', () => {
  const level = Number(byId('level').value);
  if (!active || busy || level > unlockedLevel(active)) return;
  Object.assign(active, { level, x: 3.5, y: 3.5, angle: 0 });
  target = null;
  buildWorld((active.seed + level * 7919) >>> 0);
  saveUpdate('Entered ' + levels[level][0] + '.');
  canvas.focus();
});
byId('rollSpawn').addEventListener('click', () => {
  if (!active || busy || activeRoll() !== null || active.rolls[active.level] >= rollsPerBiome) return;
  const id = rollId(active.level, ++active.rolls[active.level]);
  const kind = slothKind(active, id);
  sloths.push({ id, x: 4.7, y: 2.45, kind, hits: 0 });
  saveUpdate('Wild spawn: ' + varieties[kind][0] + ' · ' + varieties[kind][2] + '.');
});
const viewport = byId('viewport');
byId('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (viewport.classList.contains('expanded')) viewport.classList.remove('expanded');
    else if (viewport.requestFullscreen) await viewport.requestFullscreen();
    else viewport.classList.add('expanded');
  } catch {
    viewport.classList.toggle('expanded');
  }
  byId('fullscreen').textContent = document.fullscreenElement || viewport.classList.contains('expanded') ? 'Exit full screen' : 'Full screen';
});
document.addEventListener('fullscreenchange', () => {
  byId('fullscreen').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
for (const button of document.querySelectorAll('[data-key]')) {
  const code = button.dataset.key;
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || touchKeys.has(code)) return;
    button.setPointerCapture(event.pointerId);
    touchKeys.set(code, event.pointerId);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, event => {
      if (touchKeys.get(code) === event.pointerId) touchKeys.delete(code);
    });
  }
}

byId('create').querySelector('button').disabled = true;
document.querySelector('[data-mode="' + mode + '"]').setAttribute('aria-current', 'page');
try {
  ({ user, worlds } = await loadWorlds());
  byId('identity').textContent = user ? 'Playing as ' + user.username : 'Guest · saved in this browser';
  const requestedWorld = mode === 'continue' && worlds.find(world => world.id === params.get('world'));
  if (requestedWorld) {
    history.replaceState(null, '', '/game.html?tab=continue');
    enter(requestedWorld);
  } else {
    renderMenu();
  }
} catch (error) {
  byId('identity').textContent = 'Worlds unavailable';
  message(error.message);
}
