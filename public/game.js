import { api, guestKey, loadWorlds, slothsPerWorld, varieties, levels, slothKind,
  slothStats, statsText, unlockedLevel, packs, foods, armour, armourPacks } from './world-data.mjs?v=13';

const byId = id => document.getElementById(id);
const canvas = byId('view');
const ctx = canvas.getContext('2d');
const { width, height } = canvas;
const horizon = height / 2;
const focal = width * .75;
const size = 24;
const limit = 12;
const mode = new URLSearchParams(location.search).get('tab') === 'continue' ? 'continue' : 'start';
const keys = new Set();
const biomeColors = [
  { sky: '#a6e2fc', light: '#ffe08a', ground: ['#688d40', '#719845'], canopy: ['#517e3c', '#416735'] },
  { sky: '#b2e3ca', light: '#fff3a6', ground: ['#427757', '#498661'], canopy: ['#376d55', '#285842'] },
  { sky: '#344874', light: '#e1e4ff', ground: ['#52627e', '#626d8d'], canopy: ['#48567a', '#3c4664'] },
  { sky: '#f0b179', light: '#fff1be', ground: ['#a57547', '#bb8d53'], canopy: ['#a6743a', '#8c6036'] }
];
let user, worlds = [], active, grid, sloths, target;
let frame = 0, last = 0, busy = false, saving = Promise.resolve();
let selected = null, speedBonus = 0, strengthBonus = 0;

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
    summary.textContent = levels[world.level ?? 0][0] + ' · ' + world.tamed.length + ' defeated · ' +
      world.tamed.filter(id => !world.sold?.includes(id)).length + ' owned';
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
  const first = active.level * slothsPerWorld;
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
  sloths = [{ id: first, x: 4.7, y: 3.5, kind: slothKind(active, first), hits: 0 }];
  const open = [];
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      if (!grid[y][x] && (x >= 7 || y >= 5)) open.push([x, y]);
    }
  }
  for (let id = 1; id < slothsPerWorld; id++) {
    const [x, y] = open.splice(Math.floor(random() * open.length), 1)[0];
    const globalId = first + id;
    sloths.push({ id: globalId, x: x + .5, y: y + .5, kind: slothKind(active, globalId), hits: 0 });
  }
}

function collection() {
  const list = byId('collection');
  list.replaceChildren();
  const owned = active.tamed.filter(id => !active.sold.includes(id));
  byId('count').textContent = '(' + owned.length + ' owned · ' + active.tamed.length + ' defeated)';
  speedBonus = 0;
  strengthBonus = 0;
  for (const id of owned) {
    const stats = slothStats(active, id);
    speedBonus = Math.max(speedBonus, Math.min(1.8, (stats.speed - 5) * .075));
    strengthBonus = Math.max(strengthBonus, Math.min(2, Math.floor(stats.strength / 10)));
    const item = document.createElement('li');
    item.append(action(stats.name + ' #' + (id + 1), () => { selected = id; details(); }));
    list.append(item);
  }
  byId('coins').textContent = active.coins + ' coins';
  const level = byId('level');
  level.replaceChildren();
  const unlocked = unlockedLevel(active);
  levels.forEach(([name], index) => {
    const option = new Option((index + 1) + '. ' + name + (index > unlocked ? ' (locked)' : ''), index);
    option.disabled = index > unlocked;
    level.add(option);
  });
  level.value = active.level;
  const cleared = sloths.filter(sloth => active.tamed.includes(sloth.id)).length;
  const hint = ['Defeat 4 in Canopy Camp to unlock Mossy Heights.', 'Defeat 5 in Mossy Heights to unlock Moonlit Falls.',
    'Defeat 6 in Moonlit Falls to unlock Alfred’s Summit.', 'All levels unlocked.'];
  byId('levelHint').textContent = cleared + ' / ' + slothsPerWorld + ' defeated here. ' + hint[unlocked];
  renderShop('packs', 'foodStock', packs, foods, active.food, 'No food in your bag.');
  renderShop('armourPacks', 'armourStock', armourPacks, armour, active.armourBag, 'No spare armour.');
  details();
}

function renderShop(shopId, stockId, catalogue, items, stock, emptyText) {
  const shop = byId(shopId);
  shop.replaceChildren();
  for (const [name, price, contents] of catalogue) {
    const button = action(name + ' · ' + price + ' coins', () => {
      if (busy || active.coins < price) return;
      active.coins -= price;
      for (const id of contents) stock[id]++;
      saveUpdate('Opened ' + name + '.');
    });
    button.disabled = active.coins < price;
    const listing = document.createElement('div');
    const description = document.createElement('div');
    description.textContent = contents.map(id => items[id][0]).join(', ');
    listing.append(button, description);
    shop.append(listing);
  }
  byId(stockId).textContent = stock.map((count, id) => count ? items[id][0] + ' × ' + count : '')
    .filter(Boolean).join(' · ') || emptyText;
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
  panel.hidden = selected === null || active.sold.includes(selected);
  if (panel.hidden) return;
  const id = selected;
  const stats = slothStats(active, id);
  const title = document.createElement('h3');
  title.textContent = stats.name + ' #' + (id + 1);
  const summary = document.createElement('p');
  summary.textContent = statsText(stats);
  const actions = document.createElement('div');
  actions.className = 'controls';
  const sell = action('Sell for ' + stats.value + ' coins', () => {
    if (busy || active.sold.includes(id)) return;
    unequip(id);
    active.sold.push(id);
    active.coins += stats.value;
    selected = null;
    saveUpdate('Sold ' + stats.name + '.');
  });
  actions.append(sell);
  foods.forEach(([name, speed, strength], food) => {
    if (!active.food[food] || stats.evolution >= 20) return;
    actions.append(action('Feed ' + name + ' (+' + speed + ' speed, +' + strength + ' strength)', () => {
      if (busy || !active.food[food] || active.sold.includes(id)) return;
      active.food[food]--;
      (active.meals[id] ||= []).push(food);
      saveUpdate(stats.name + ' evolved.');
    }));
  });
  armour.forEach(([name, speed, strength], gear) => {
    if (!active.armourBag[gear] || active.equipped[id] === gear) return;
    actions.append(action('Equip ' + name + ' (+' + speed + ' speed, +' + strength + ' strength)', () => {
      if (busy || !active.armourBag[gear] || active.sold.includes(id)) return;
      unequip(id);
      active.armourBag[gear]--;
      active.equipped[id] = gear;
      saveUpdate('Equipped ' + name + '.');
    }));
  });
  if (Object.hasOwn(active.equipped, id)) {
    actions.append(action('Remove armour', () => {
      if (busy) return;
      unequip(id);
      saveUpdate('Returned armour to your bag.');
    }));
  }
  panel.append(title, summary, actions);
}

function unequip(id) {
  if (!Object.hasOwn(active.equipped, id)) return;
  active.armourBag[active.equipped[id]]++;
  delete active.equipped[id];
}

function saveUpdate(text) {
  collection();
  message(text);
  persist().catch(error => message('Save failed. ' + error.message));
}

function enter(world) {
  active = world;
  active.level ??= 0;
  active.sold ??= [];
  active.coins ??= active.tamed.length * 8;
  active.food ??= foods.map(() => 0);
  active.meals ??= {};
  active.armourBag ??= armour.map(() => 0);
  active.equipped ??= {};
  selected = null;
  buildWorld((world.seed + active.level * 7919) >>> 0);
  byId('worldName').textContent = world.name;
  byId('menu').hidden = true;
  byId('play').hidden = false;
  message('');
  collection();
  canvas.focus();
  last = 0;
  frame = requestAnimationFrame(tick);
}

function cell(x, y) { return grid[Math.floor(y)]?.[Math.floor(x)] ?? 2; }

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
  return { distance: Math.max(distance, .025), side, material: cell(x, y) };
}

function drawSloth(sprite, color, depths) {
  const scale = focal / sprite.distance;
  const left = sprite.screen - scale * .36;
  const top = horizon - scale * .25;
  const pixels = [
    [1, 4, 6, 4, color], [0, 5, 2, 3, color], [6, 5, 2, 3, color],
    [1, 0, 6, 5, color], [2, 1, 4, 3, '#f2d5a5'],
    [2, 2, 1, 1, '#3a2725'], [5, 2, 1, 1, '#3a2725'], [3, 3, 2, 1, '#624633']
  ];
  const unit = scale * .09;
  for (const [x, y, w, h, fill] of pixels) {
    ctx.fillStyle = fill;
    const start = Math.max(0, Math.floor(left + x * unit));
    const end = Math.min(width, Math.ceil(left + (x + w) * unit));
    for (let column = start; column < end; column++) {
      if (sprite.distance < depths[column]) ctx.fillRect(column, top + y * unit, 1, h * unit + .5);
    }
  }
}

function draw() {
  const palette = biomeColors[active.level];
  ctx.fillStyle = palette.sky;
  ctx.fillRect(0, 0, width, horizon);
  ctx.fillStyle = palette.light;
  ctx.fillRect(width - 104, 35, 44, 44);
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  for (let row = horizon; row < height; row += 2) {
    const depth = focal * .5 / Math.max(1, row - horizon);
    for (let col = 0; col < width; col += 4) {
      const offset = (col - width / 2) / focal;
      const x = Math.floor(active.x + depth * (c - s * offset));
      const y = Math.floor(active.y + depth * (s + c * offset));
      ctx.fillStyle = palette.ground[(x + y) & 1];
      ctx.fillRect(col, row, 4, 2);
    }
  }
  const depths = new Float32Array(width);
  for (let col = 0; col < width; col++) {
    const offset = (col - width / 2) / focal;
    const hit = ray(c - s * offset, s + c * offset);
    depths[col] = hit.distance;
    const scale = focal / hit.distance;
    ctx.fillStyle = hit.material === 1 ? (hit.side ? '#6d4b32' : '#89603b') : (hit.side ? '#344e39' : '#486b46');
    ctx.fillRect(col, horizon - scale * .5, 1, scale);
    ctx.fillStyle = palette.canopy[hit.side];
    ctx.fillRect(col, horizon - scale * .8, 1, scale * .53);
  }

  target = null;
  const sprites = [];
  for (const sloth of sloths) {
    if (active.tamed.includes(sloth.id)) continue;
    const dx = sloth.x - active.x, dy = sloth.y - active.y;
    const distance = dx * c + dy * s;
    if (distance < .16) continue;
    sprites.push({ sloth, distance, screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  sprites.sort((a, b) => b.distance - a.distance);
  for (const sprite of sprites) {
    drawSloth(sprite, varieties[sprite.sloth.kind][1], depths);
    if (sprite.distance <= 2.5 && sprite.distance < depths[width / 2] &&
        Math.abs(sprite.screen - width / 2) < focal * .31 / sprite.distance) target = sprite.sloth;
  }
  ctx.fillStyle = target ? '#ffdc69' : '#fff';
  ctx.fillRect(width / 2 - 7, horizon - 1, 14, 2);
  ctx.fillRect(width / 2 - 1, horizon - 7, 2, 14);
  if (target) {
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(varieties[target.kind][0] + ' · ' + varieties[target.kind][2], width / 2, horizon - 22);
  }
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, .05) : 0;
  last = now;
  const axis = (plus, minus) => Number(keys.has(plus)) - Number(keys.has(minus));
  active.angle += axis('ArrowRight', 'ArrowLeft') * dt * 2.1;
  const forward = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown');
  const strafe = axis('KeyD', 'KeyA');
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  const speed = dt * (3.2 + speedBonus) / Math.max(1, Math.hypot(forward, strafe));
  move((c * forward - s * strafe) * speed, (s * forward + c * strafe) * speed);
  draw();
  frame = requestAnimationFrame(tick);
}

function tame() {
  if (busy || !active || !target || active.tamed.includes(target.id)) return;
  target.hits += 1 + strengthBonus;
  if (target.hits < 3 + target.kind) return;
  active.tamed.push(target.id);
  active.coins += 8 + target.kind * 4;
  saveUpdate(varieties[target.kind][0] + ' sloth joined your collection!');
}

byId('create').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || worlds.length >= limit) return;
  busy = true;
  const world = {
    id: crypto.randomUUID(), name: byId('name').value.trim() || 'Canopy Camp',
    seed: crypto.getRandomValues(new Uint32Array(1))[0], x: 3.5, y: 3.5, angle: 0, tamed: [], rules: 2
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
    keys.clear();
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
  if (!active || byId('play').hidden || (event.code === 'Space' && document.activeElement?.tagName === 'BUTTON')) return;
  if (!/^(Key[WASD]|Arrow(Left|Right|Up|Down)|Space)$/.test(event.code)) return;
  event.preventDefault();
  if (event.code === 'Space' && !event.repeat) tame();
  keys.add(event.code);
});
document.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => {
  if (document.pointerLockElement === canvas) tame();
  else canvas.requestPointerLock?.()?.catch(() => message('Use the arrow keys to turn.'));
});
document.addEventListener('mousemove', event => {
  if (active && document.pointerLockElement === canvas) active.angle += event.movementX * .003;
});
byId('tame').addEventListener('click', tame);
byId('level').addEventListener('change', event => {
  const level = Number(event.target.value);
  if (!active || busy || level > unlockedLevel(active)) return;
  Object.assign(active, { level, x: 3.5, y: 3.5, angle: 0 });
  target = null;
  buildWorld((active.seed + level * 7919) >>> 0);
  saveUpdate('Entered ' + levels[level][0] + '.');
  canvas.focus();
});
const viewport = byId('viewport');
byId('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (viewport.requestFullscreen) await viewport.requestFullscreen();
    else viewport.classList.toggle('expanded');
  } catch {
    viewport.classList.toggle('expanded');
  }
  byId('fullscreen').textContent = document.fullscreenElement || viewport.classList.contains('expanded') ? 'Exit full screen' : 'Full screen';
});
document.addEventListener('fullscreenchange', () => {
  byId('fullscreen').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    keys.add(button.dataset.key);
  });
  button.addEventListener('lostpointercapture', () => keys.delete(button.dataset.key));
}

byId('create').querySelector('button').disabled = true;
document.querySelector('[data-mode="' + mode + '"]').setAttribute('aria-current', 'page');
try {
  ({ user, worlds } = await loadWorlds());
  byId('identity').textContent = user ? 'Playing as ' + user.username : 'Guest · saved in this browser';
  renderMenu();
} catch (error) {
  byId('identity').textContent = 'Worlds unavailable';
  message(error.message);
}
