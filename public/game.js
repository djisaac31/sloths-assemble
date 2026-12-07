import { api, guestKey, loadWorlds, slothsPerWorld, varieties } from './world-data.js';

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
let user, worlds = [], active, grid, sloths, target;
let frame = 0, last = 0, busy = false, saving = Promise.resolve();

function message(text) { byId('status').textContent = text; }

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
  list.hidden = !continuing;
  list.replaceChildren();
  if (!worlds.length) list.textContent = 'Your saved worlds will appear here.';
  for (const world of worlds) {
    const row = document.createElement('div');
    row.className = 'slot';
    const label = document.createElement('span');
    label.textContent = world.name + ' · ' + world.tamed.length + ' sloths';
    const button = document.createElement('button');
    button.textContent = 'Continue ' + world.name;
    button.addEventListener('click', () => enter(world));
    row.append(label, button);
    list.append(row);
  }
  byId('create').querySelector('button').disabled = worlds.length >= limit;
}

function buildWorld(seed) {
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) return 2;
    if (x < 7 && y < 5) return 0;
    return random() < .12 ? 1 : 0;
  }));
  sloths = [{ id: 0, x: 4.7, y: 3.5, kind: 0, hits: 0 }];
  const open = [];
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      if (!grid[y][x] && (x >= 7 || y >= 5)) open.push([x, y]);
    }
  }
  for (let id = 1; id < slothsPerWorld; id++) {
    const [x, y] = open.splice(Math.floor(random() * open.length), 1)[0];
    sloths.push({ id, x: x + .5, y: y + .5, kind: id % varieties.length, hits: 0 });
  }
}

function collection() {
  const list = byId('collection');
  list.replaceChildren();
  byId('count').textContent = active.tamed.length + ' / ' + sloths.length;
  for (const id of active.tamed) {
    const item = document.createElement('li');
    item.textContent = varieties[sloths[id].kind][0];
    list.append(item);
  }
}

function enter(world) {
  active = world;
  buildWorld(world.seed);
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
  ctx.fillStyle = '#a6e2fc';
  ctx.fillRect(0, 0, width, horizon);
  ctx.fillStyle = '#ffe08a';
  ctx.fillRect(width - 104, 35, 44, 44);
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  for (let row = horizon; row < height; row += 2) {
    const depth = focal * .5 / Math.max(1, row - horizon);
    for (let col = 0; col < width; col += 4) {
      const offset = (col - width / 2) / focal;
      const x = Math.floor(active.x + depth * (c - s * offset));
      const y = Math.floor(active.y + depth * (s + c * offset));
      ctx.fillStyle = (x + y) % 2 ? '#719845' : '#688d40';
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
    ctx.fillStyle = hit.side ? '#416735' : '#517e3c';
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
    ctx.fillText(varieties[target.kind][0] + ' · ' + (3 - target.hits) + ' hits left', width / 2, horizon - 22);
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
  const speed = dt * 3.2 / Math.max(1, Math.hypot(forward, strafe));
  move((c * forward - s * strafe) * speed, (s * forward + c * strafe) * speed);
  draw();
  frame = requestAnimationFrame(tick);
}

function tame() {
  if (!active || !target || active.tamed.includes(target.id)) return;
  if (++target.hits < 3) return;
  active.tamed.push(target.id);
  collection();
  message(varieties[target.kind][0] + ' sloth joined your collection!');
  persist().catch(error => message(error.message));
}

byId('create').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || worlds.length >= limit) return;
  busy = true;
  const world = {
    id: crypto.randomUUID(), name: byId('name').value.trim() || 'Canopy Camp',
    seed: crypto.getRandomValues(new Uint32Array(1))[0], x: 3.5, y: 3.5, angle: 0, tamed: []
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
