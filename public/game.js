import { biomeGoals, challengeMet, foundSeeds, seedBalance } from './biome-goals.mjs?v=47';
import { buildBiomeMap, findTrailShortcut, nextSeedStep } from './biome-map.mjs?v=56';
import { campQuest, claimCampQuest, recordSighting, sightings } from './camp-progress.mjs?v=56';
import { forestArt, shadedSloth } from './forest-art.mjs?v=64.1';
import { createForestFloor } from './forest-floor.mjs?v=64';
import { slothPixels } from './sloth-art.mjs?v=41';
import { api, guestKey, loadWorlds, foods, varieties, levels, slothKind, countDefeats, encounterResolved, ownsSloth, wildIds,
  slothStats, statsText, unlockedLevel, portalProgress, rollId, rollsPerBiome, spawnOdds, wildHitsToTame } from './world-data.mjs?v=49';
import { camp, canEncounter, isSkittish, nightOnly, leaveTracks, maxHealth, runWildSloths, swordHealth, swordStrike, temperament, wildAttack } from './explore-combat.mjs?v=62';
import { challengeEffects, challengeInfo, terrainAt, terrainColors } from './biome-challenges.mjs';
import { foodPower, minimumFoodPower, offerFood, trustNeeded } from './garden-data.mjs?v=35';
import { campDirection, compassDirection, sprintFrame } from './explore-tools.mjs?v=48';

import { createForestAudio } from './forest-audio.mjs?v=61';

const byId = id => document.getElementById(id);
const canvas = byId('view');
const ctx = canvas.getContext('2d');
const { width, height } = canvas;
const screenCenter = height / 2;
let horizon = screenCenter;
let pitch = 0, jumpHeight = 0, jumpVelocity = 0;
const maxPitch = .61;
const focal = width * .75;
const nightShade = ctx.createLinearGradient(0, 0, 0, height);
nightShade.addColorStop(0, '#0b164cbb');
nightShade.addColorStop(1, '#10162985');
const lanternGlow = ctx.createRadialGradient(width / 2, horizon * 1.13, 30, width / 2, horizon * 1.13, width * .43);
lanternGlow.addColorStop(0, '#ffdc783d');
lanternGlow.addColorStop(1, '#ffdc7800');
const limit = 12;
const params = new URLSearchParams(location.search);
const mode = params.get('tab') === 'continue' ? 'continue' : 'start';
const keys = new Set();
const touchKeys = new Map();
let lookPointer = null, stickPointer = null;
const moveStick = byId('moveStick');
let stickX = 0, stickY = 0;
const forestFloor = createForestFloor(width, height);
let shortcut, practice;
let eyeHeight = .52;
let sampleTime = 0, sampleFrames = 0, rayStep = 2;
const fpsMeter = byId('fpsMeter');
fpsMeter.hidden = !params.has('fps');
const slothSurfaces = new Map();
let user, worlds = [], active, grid, sloths, target, seedTiles;
const biomeArt = [];
const depths = new Float32Array(width);
let seedRouteKey, seedRoute;
const maxActiveSpawns = 3;
let rollTiles = [], wildSpawns = [], nextWildSpawn = Infinity;
let minimapTerrain, minimapHazards;
let frame = 0, last = 0, busy = false, saving = Promise.resolve();
let selected = null;
let tamingEffect;
let outingStart, localMap = false;
let waypoint, mapCrop, lastFoodTarget;
let crouched = false, lantern = true;
let hurtUntil = 0, lastOffer = -Infinity, lastSwing = -Infinity;
let nextTerrainHit = 0;
let stamina = 100, exhausted = false, sprintToggle = false, nextOverlay = 0;
const map = byId('minimap');
const mapCtx = map.getContext('2d');

const forestAudio = createForestAudio();
const soundToggle = byId('soundToggle');
const soundPreference = 'sloths-assemble-sound';
let soundMuted = localStorage.getItem(soundPreference) === 'muted';
let distanceSinceStep = 0, nextSlothSound = 0;

function applySoundPreference() {
  forestAudio.setMuted(soundMuted);
  soundToggle.setAttribute('aria-pressed', String(soundMuted));
  soundToggle.textContent = soundMuted ? 'Sound off' : 'Sound on';
}
applySoundPreference();

soundToggle.addEventListener('click', () => {
  soundMuted = !soundMuted;
  localStorage.setItem(soundPreference, soundMuted ? 'muted' : 'on');
  applySoundPreference();
  if (!soundMuted) forestAudio.unlock();
});

function unlockSound(event) {
  if (event.isTrusted && !forestAudio.ready()) forestAudio.unlock();
}
document.addEventListener('pointerdown', unlockSound, { passive: true });
document.addEventListener('keydown', event => {
  if (!event.repeat) unlockSound(event);
});

function playFootsteps(distance, terrain, crouching, sprinting) {
  if (!forestAudio.ready() || !distance) return;
  const stride = crouching ? .70 : sprinting ? 1.05 : .86;
  distanceSinceStep += distance;
  if (distanceSinceStep < stride) return;
  distanceSinceStep %= stride;
  const ground = terrain || ['dirt', 'moss', 'stone', 'ridge'][active.level];
  forestAudio.step(ground, crouching ? .38 : sprinting ? 1 : .73);
}

function playWildSlothSound(now, cosine, sine) {
  if (!forestAudio.ready() || now < nextSlothSound) return;
  let nearest, range = 10;
  for (const sloth of sloths) {
    if (!canEncounter(active, sloth)) continue;
    const distance = Math.hypot(sloth.x - active.x, sloth.y - active.y);
    if (distance >= range) continue;
    nearest = sloth;
    range = distance;
  }
  nextSlothSound = now + (nearest ? 3800 + Math.random() * 4000 : 800);
  if (!nearest) return;
  const direction = (-(nearest.x - active.x) * sine + (nearest.y - active.y) * cosine) / Math.max(1, range);
  forestAudio.sloth(direction, range, !clearPath(nearest));
}

function message(text) {
  byId('status').textContent = byId('play').hidden ? text : '';
  byId('gameStatus').textContent = byId('play').hidden ? '' : text;
}

let lastPositionSave = 0;
let saveRevision = 0;

function persist() {
  if (practice) return Promise.resolve();
  const revision = ++saveRevision;
  byId('saveStatus').textContent = 'Saving…';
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
  saving.then(() => {
    if (revision === saveRevision) byId('saveStatus').textContent = 'Saved';
  }, () => {
    if (revision === saveRevision) byId('saveStatus').textContent = 'Save failed';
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

function buildWorld() {
  waypoint = null;
  mapCrop = null;
  lastFoodTarget = null;
  byId('targetFoodLink').hidden = true;
  const [first, ...others] = wildIds(active.level);
  wildSpawns = [];
  distanceSinceStep = 0;
  nextSlothSound = performance.now() + 1800;
  if (practice) {
    shortcut = null;
    grid = Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) =>
      x === 0 || y === 0 || x === 9 || y === 9 ? 2 : 0));
    sloths = [{ id: first, x: 5.2, y: 3.5, kind: slothKind(active, first), hits: 0, dummy: true }];
    seedTiles = [];
    seedRouteKey = null;
    forestFloor.load(active.level, grid.length, true);
    buildMinimap();
    return;
  }
  const layout = buildBiomeMap(active.seed, active.level);
  grid = layout.grid;
  forestFloor.load(active.level, grid.length, false);
  shortcut = practice ? null : findTrailShortcut(layout);
  if (shortcut && active.shortcuts?.includes(active.level)) {
    grid[shortcut.y][shortcut.x] = 0;
    layout.reachable.add(shortcut.y * grid.length + shortcut.x);
  }
  buildMinimap();
  seedTiles = layout.seedTiles;
  rollTiles = layout.innerTiles.filter(([x, y]) => Math.hypot(x - camp.x, y - camp.y) < 11);
  nextWildSpawn = Infinity;
  seedRouteKey = null;
  const tile = Math.floor(active.y) * grid.length + Math.floor(active.x);
  if (!layout.reachable.has(tile)) Object.assign(active, camp);
  sloths = [{ id: first, x: 4.7, y: 3.5, kind: slothKind(active, first), hits: active.trust?.[first] || 0 }];
  for (const [index, id] of others.entries()) {
    const [x, y] = layout.spawnTiles[index];
    sloths.push({ id, x: x + .5, y: y + .5, kind: slothKind(active, id), hits: active.trust?.[id] || 0 });
  }
  for (let used = 1; used <= active.rolls[active.level]; used++) {
    const id = rollId(active.level, used);
    if (!encounterResolved(active, id)) addWildSpawn(id);
  }
}

function addWildSpawn(id) {
  const tile = rollTiles[(Math.imul(id + 1, 0x9e3779b1) >>> 0) % rollTiles.length];
  const [x, y] = tile || [4, 2];
  const sloth = { id, x: x + .5, y: y + .5, kind: slothKind(active, id), hits: active.trust?.[id] || 0 };
  sloths.push(sloth);
  wildSpawns.push(sloth);
  return sloth.kind;
}

function autoWildSpawn(now) {
  const used = active.rolls[active.level];
  if (used >= rollsPerBiome || wildSpawns.length >= maxActiveSpawns) return;
  if (nextWildSpawn === Infinity) {
    nextWildSpawn = now + (used ? 18000 + Math.random() * 17000 : 8000 + Math.random() * 6000);
  }
  if (now < nextWildSpawn) return;

  const id = rollId(active.level, ++active.rolls[active.level]);
  const kind = addWildSpawn(id);
  nextWildSpawn = Infinity;
  const name = varieties[kind][0];
  const hint = nightOnly(kind) && !active.night ? ' Look for it after dark.' :
    ' Look for an orange dot on the minimap.';
  saveUpdate('Wild sloth appeared: ' + name + '.' + hint);
}

function collectSeed() {
  const sites = active.seedsFound?.[active.level] || [];
  const index = seedTiles.findIndex(([x, y], i) => !sites.includes(i) &&
    Math.hypot(active.x - x - .5, active.y - y - .5) < .7);
  if (index < 0) return;
  active.seedsFound ??= levels.map(() => []);
  active.seedsFound[active.level].push(index);
  saveUpdate('Found a seed. Plant it in an empty pot in the Garden.');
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
  byId('levelHint').textContent = levels[active.level][0] + ' · ' + cleared + '/' + residents.length + ' resident encounters cleared · ' + grid.length + ' × ' + grid.length + ' map. ' + requirement;
  const task = biomeGoals[active.level];
  const complete = challengeMet(active, active.level);
  const claimed = active.challengeRewards?.includes(active.level);
  byId('seedChallenge').textContent = task.title + ' · Seeds ' + foundSeeds(active, active.level) + '/' + task.seeds +
    ' · Wild arrivals ' + (active.rolls[active.level] || 0) + '/' + task.rolls +
    ' · Seed pouch: ' + seedBalance(active);
  byId('claimChallenge').hidden = !complete || claimed;
  byId('claimChallenge').textContent = 'Claim ' + task.reward + ' coins';
  byId('biomeMilestones').replaceChildren(...levels.map(([name], index) => {
    const row = document.createElement('li');
    const task = biomeGoals[index];
    const state = active.challengeRewards?.includes(index) ? 'Reward claimed' :
      challengeMet(active, index) ? 'Reward ready' : 'Reward ' + task.reward + ' coins';
    row.textContent = name + (index > unlocked ? ' (locked)' : '') + ' · ' +
      foundSeeds(active, index) + '/' + task.seeds + ' seeds · ' +
      (active.rolls[index] || 0) + '/' + task.rolls + ' wild arrivals · ' + state;
    return row;
  }));
  const [challenge, guidance] = challengeInfo[active.level];
  byId('biomeChallenge').textContent = challenge + ' · ' + guidance;
  const used = active.rolls?.[active.level] || 0;
  const visible = wildSpawns.filter(sloth => canEncounter(active, sloth));
  const hints = [visible.length ? visible.map(({ kind }) => varieties[kind][0]).join(', ') +
    ' · Orange dots on the minimap.' : ''];
  if (visible.length < wildSpawns.length) hints.push('Some sloths come out after dark.');
  if (used >= rollsPerBiome) hints.push('All wild arrivals for this biome have appeared.');
  else if (wildSpawns.length < maxActiveSpawns) hints.push('Wild sloths appear on their own as you explore.');
  else hints.push('Tame or defeat a roaming sloth to make room for more arrivals.');
  byId('spawnHint').textContent = hints.filter(Boolean).join(' ');
  byId('spawnOdds').replaceChildren(...spawnOdds(active.level, active.rules).map(([kind, weight]) => {
    const row = document.createElement('li');
    row.textContent = varieties[kind][0] + ' · ' + varieties[kind][2] + ' · ' + weight / 100 + '%';
    return row;
  }));
}

function renderCampQuest() {
  const quest = campQuest(active, active.level);
  const claimed = active.campRewards?.includes(active.level);
  byId('questName').textContent = quest.name + (claimed ? ' · Complete' : '');
  byId('questTasks').replaceChildren(...quest.tasks.map(([count, goal, label]) => {
    const row = document.createElement('li');
    row.textContent = label + ' · ' + Math.min(count, goal) + '/' + goal;
    return row;
  }));
  const claim = byId('claimCampQuest');
  claim.textContent = quest.freePot ? 'Claim free garden pot' : 'Claim ' + quest.coins + ' coins';
  claim.hidden = Boolean(claimed);
  claim.disabled = !quest.ready;
}

function renderWildlife() {
  const entries = sightings(active);
  byId('wildlifeSummary').textContent = entries.length ? entries.length + ' species and habitat records' :
    'Aim at a nearby wild sloth to log its species, biome, and time of day.';
  byId('wildlifeList').replaceChildren(...entries.map(({ name, habitat, time }) => {
    const row = document.createElement('li');
    row.textContent = name + ' · ' + habitat + ' · ' + time;
    return row;
  }));
}

const practiceTasks = [
  ['walk', 'Walk with W or the movement stick'],
  ['look', 'Look up or down with the arrow keys or by dragging the view'],
  ['jump', 'Jump with Space or the Jump button'],
  ['crouch', 'Crouch with Shift or the Crouch button'],
  ['sprint', 'Hold E or tap Sprint, then move'],
  ['sword', 'Aim at the training dummy and attack']
];

function updatePractice(task) {
  if (task && practice.has(task)) return;
  if (task) practice.add(task);
  byId('practiceTasks').replaceChildren(...practiceTasks.map(([key, label]) => {
    const row = document.createElement('li');
    row.textContent = (practice.has(key) ? '✓ ' : '') + label;
    return row;
  }));
  if (practice.size === practiceTasks.length) message('Practice complete. You can keep training or leave the clearing.');
}

function collection() {
  if (practice) return;
  renderCampQuest();
  renderWildlife();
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

function fieldCounts(world) {
  return [
    (world.seedsFound || []).reduce((total, sites) => total + sites.length, 0),
    countDefeats(world).total,
    world.defeated?.length || 0,
    world.coins
  ];
}

function renderFieldReport() {
  const [seeds, tamed, defeated, coins] = fieldCounts(active).map((count, i) => count - outingStart[i]);
  byId('fieldReport').textContent = seeds + ' seeds found · ' + tamed + ' sloths tamed · ' +
    defeated + ' sword defeats · ' + (coins >= 0 ? '+' : '') + coins + ' coins';
}

function saveUpdate(text) {
  wildSpawns = wildSpawns.filter(sloth => !encounterResolved(active, sloth.id));
  collection();
  renderFieldReport();
  message(text);
  persist().catch(error => message('Save failed. ' + error.message));
}

function enter(world) {
  active = world;
  byId('play').classList.toggle('practice-mode', Boolean(practice));
  byId('leave').textContent = practice ? 'Leave practice' : 'Save & return';
  active.level ??= 0;
  active.health ??= maxHealth;
  active.rolls ??= levels.map(() => 0);
  active.sold ??= [];
  active.coins ??= active.tamed.length * 8;
  outingStart = fieldCounts(active);
  lastPositionSave = performance.now();
  byId('saveStatus').textContent = practice ? 'Training only' : 'Saved';
  renderFieldReport();
  const worldQuery = practice ? '' : '?world=' + encodeURIComponent(active.id);
  byId('shopLink').href = '/shop.html' + worldQuery;
  byId('gardenLink').href = '/garden.html' + worldQuery;
  renderFood();
  selected = null;
  hurtUntil = 0;
  lastOffer = -Infinity;
  tamingEffect = null;
  lastSwing = -Infinity;
  nextTerrainHit = 0;
  resetSprint();
  resetView();
  eyeHeight = .52;
  sampleTime = sampleFrames = 0;
  rayStep = 2;
  crouched = false;
  byId('crouchToggle').setAttribute('aria-pressed', 'false');
  nextOverlay = 0;
  byId('level').replaceChildren();
  buildWorld();
  byId('worldName').textContent = world.name;
  byId('menu').hidden = true;
  byId('play').hidden = false;
  message(practice ? 'Use the checklist to try the controls.' : world.rules >= 7 && !world.seedsFound?.some(sites => sites.length)
    ? 'There is a starter seed near camp. Follow the seed compass, then plant it in the Garden.'
    : '');
  collection();
  if (practice) updatePractice();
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

function buildMinimap() {
  minimapTerrain = document.createElement('canvas');
  minimapTerrain.width = map.width;
  minimapTerrain.height = map.height;
  const terrain = minimapTerrain.getContext('2d');
  const scale = map.width / grid.length;
  minimapHazards = [];
  grid.forEach((row, y) => row.forEach((tile, x) => {
    terrain.fillStyle = tile ? '#263c35' : '#91b77b';
    const left = Math.round(x * scale), top = Math.round(y * scale);
    const width = Math.round((x + 1) * scale) - left;
    const height = Math.round((y + 1) * scale) - top;
    terrain.fillRect(left, top, width, height);
    if (!practice && !tile && terrainAt(active.level, x, y, 0)) minimapHazards.push({ x, y, left, top, width, height });
  }));
}

function renderExploreTools(now) {
  if (now < nextOverlay) return;
  nextOverlay = now + 90;
  byId('staminaBar').value = Math.round(stamina);
  byId('campCompass').textContent = campDirection(active, camp);
  byId('timeOfDay').textContent = active.night ? 'Night' : 'Day';
  byId('lanternToggle').hidden = !active.night;
  byId('campReturn').disabled = Math.hypot(active.x - camp.x, active.y - camp.y) <= 1;
  byId('mapZoom').hidden = map.hidden;
  byId('clearWaypoint').hidden = !waypoint;
  byId('waypointCompass').textContent = waypoint ? 'Waypoint ' + compassDirection(active, waypoint) +
    ' · ' + Math.round(Math.hypot(active.x - waypoint.x, active.y - waypoint.y)) + ' blocks' : '';
  const closedShortcut = shortcut && !active.shortcuts?.includes(active.level);
  byId('trailStatus').textContent = !shortcut ? 'No blocked shortcut near this camp.' : closedShortcut ?
    'Blocked shortcut ' + compassDirection(active, shortcut.approach) + ' · ' +
      Math.round(Math.hypot(active.x - shortcut.approach.x, active.y - shortcut.approach.y)) + ' blocks. Follow the teal marker.' :
    'Shortcut open in this biome.';
  byId('clearTrail').hidden = !closedShortcut;
  if (closedShortcut) byId('clearTrail').disabled = Math.hypot(active.x - shortcut.approach.x, active.y - shortcut.approach.y) > 1;
  if (target && !practice && target.kind !== lastFoodTarget) {
    lastFoodTarget = target.kind;
    const link = byId('targetFoodLink');
    link.href = '/shop.html?world=' + encodeURIComponent(active.id) + '&trust=' + minimumFoodPower(target.kind);
    link.textContent = 'Find food for ' + varieties[target.kind][0];
    link.hidden = false;
  }
  const x = Math.floor(active.x), y = Math.floor(active.y);
  const found = active.seedsFound?.[active.level] || [];
  const key = x + ',' + y + ':' + found.length;
  if (key !== seedRouteKey) {
    seedRouteKey = key;
    seedRoute = nextSeedStep(grid, x, y, seedTiles, found);
  }
  byId('seedCompass').textContent = practice ? '' : seedRoute
    ? 'Seed ' + compassDirection(active, { x: seedRoute.step.x + .5, y: seedRoute.step.y + .5 }) +
      ' · ' + seedRoute.distance + ' tiles by trail'
    : 'All seeds found here';
  if (!mapCtx || map.hidden) return;
  const scale = map.width / grid.length;
  mapCtx.clearRect(0, 0, map.width, map.height);
  mapCtx.save();
  mapCrop = { scale, zoom: 1, left: 0, top: 0 };
  if (localMap) {
    const zoom = Math.max(1, grid.length / 22);
    const crop = map.width / zoom;
    const left = Math.max(0, Math.min(map.width - crop, active.x * scale - crop / 2));
    const top = Math.max(0, Math.min(map.height - crop, active.y * scale - crop / 2));
    mapCrop = { scale, zoom, left, top };
    mapCtx.setTransform(zoom, 0, 0, zoom, -left * zoom, -top * zoom);
  }
  mapCtx.drawImage(minimapTerrain, 0, 0);
  for (const tile of minimapHazards) {
    mapCtx.fillStyle = terrainColors[terrainAt(active.level, tile.x, tile.y, now)];
    mapCtx.fillRect(tile.left, tile.top, tile.width, tile.height);
  }
  mapCtx.fillStyle = '#f196ff';
  seedTiles.forEach(([x, y], index) => {
    if (!active.seedsFound?.[active.level]?.includes(index)) mapCtx.fillRect((x + .2) * scale, (y + .2) * scale, Math.max(2, scale * .6), Math.max(2, scale * .6));
  });
  mapCtx.fillStyle = '#ff8b38';
  for (const sloth of wildSpawns) {
    if (canEncounter(active, sloth)) mapCtx.fillRect(sloth.x * scale - 2, sloth.y * scale - 2, 4, 4);
  }
  for (const sloth of sloths) {
    if (!canEncounter(active, sloth)) continue;
    for (const track of sloth.tracks || []) {
      if (now - track.at > 26000 || Math.hypot(track.x - active.x, track.y - active.y) > 18) continue;
      mapCtx.fillStyle = '#e5c76a';
      mapCtx.fillRect(track.x * scale - 1, track.y * scale - 1, 2, 2);
    }
  }
  if (closedShortcut) {
    mapCtx.fillStyle = '#50f1cd';
    mapCtx.fillRect((shortcut.x + .5) * scale - 2, (shortcut.y + .5) * scale - 2, 4, 4);
  }
  if (waypoint) {
    mapCtx.fillStyle = '#4be5ff';
    mapCtx.beginPath();
    mapCtx.arc(waypoint.x * scale, waypoint.y * scale, 3 / mapCrop.zoom, 0, Math.PI * 2);
    mapCtx.fill();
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
  mapCtx.arc(active.x * scale, active.y * scale, localMap ? 1 : 2.5, 0, Math.PI * 2);
  mapCtx.fill();
  mapCtx.restore();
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
  const farEdge = grid.length - 1.18;
  if (x >= 1.18 && x <= farEdge && !cell(x + Math.sign(dx) * .17, active.y)) active.x = x;
  if (y >= 1.18 && y <= farEdge && !cell(active.x, y + Math.sign(dy) * .17)) active.y = y;
}

function ray(dx, dy) {
  let x = Math.floor(active.x), y = Math.floor(active.y);
  const stepX = dx < 0 ? -1 : 1, stepY = dy < 0 ? -1 : 1;
  const strideX = Math.abs(1 / dx), strideY = Math.abs(1 / dy);
  let nextX = (dx < 0 ? active.x - x : x + 1 - active.x) * strideX;
  let nextY = (dy < 0 ? active.y - y : y + 1 - active.y) * strideY;
  const lengthSquared = dx * dx + dy * dy;
  for (;;) {
    const side = nextX < nextY ? 0 : 1;
    const entry = side ? nextY : nextX;
    if (side === 0) { nextX += strideX; x += stepX; }
    else { nextY += strideY; y += stepY; }

    const material = cell(x, y);
    if (!material) continue;
    if (material === 1) {
      // Intersect a round trunk inside this tile.
      const offsetX = x + .5 - active.x;
      const offsetY = y + .5 - active.y;
      const center = (offsetX * dx + offsetY * dy) / lengthSquared;
      const radius = .43 + ((x * 13 + y * 7) & 3) * .016;
      const perpendicular = (offsetX * dy - offsetY * dx) ** 2 / lengthSquared;
      if (perpendicular > radius * radius) continue;
      const distance = center - Math.sqrt((radius * radius - perpendicular) / lengthSquared);
      const nx = (distance * dx - offsetX) / radius;
      const ny = (distance * dy - offsetY) / radius;
      return { x, y, material, distance: Math.max(distance, .025),
        u: (Math.atan2(ny, nx) / (Math.PI * 2) + 1) % 1,
        light: (nx * -.6 + ny * -.8 + 1) / 2,
        curve: Math.sqrt(Math.max(0, 1 - perpendicular / (radius * radius))) };
    }
    const intersection = side ? active.x + dx * entry : active.y + dy * entry;
    return { x, y, material, distance: Math.max(entry, .025),
      u: intersection - Math.floor(intersection), light: side ? .3 : .65 };
  }
}

function drawSloth(sprite, depths, now) {
  const scale = focal / sprite.distance;
  const stride = sprite.sloth.running ? Math.sin(now / 60) * Math.min(7, scale * .028) : 0;
  const key = sprite.sloth.dummy ? 'dummy' : sprite.sloth.kind;
  if (!slothSurfaces.has(key)) {
    const pixels = sprite.sloth.dummy ?
      [[7, 4, 3, 12, '#7b502f'], [3, 1, 11, 10, '#bc8750'], [5, 3, 7, 6, '#fff3d4'],
        [7, 4, 3, 4, '#a73b35']] : slothPixels[sprite.sloth.kind];
    slothSurfaces.set(key, shadedSloth(pixels));
  }
  const image = slothSurfaces.get(key);
  const left = sprite.screen - scale * .36;
  const elevation = sprite.sloth.elevation || 0;
  const climbing = ['up', 'down'].includes(sprite.sloth.climb?.phase);
  const reach = climbing ? Math.sin(now / 125) * scale * .014 : 0;
  const top = horizon + scale * (eyeHeight - .75 - elevation) + stride + reach;
  const size = scale * .72;
  const start = Math.max(0, Math.floor(left));
  const end = Math.min(width, Math.ceil(left + size));
  const floor = horizon + scale * eyeHeight;
  const fog = Math.max(.25, 1 - sprite.distance * .043);
  for (let column = start; column < end; column++) {
    if (sprite.distance >= depths[column]) continue;
    const u = (column + .5 - left) / size;
    const shadow = Math.max(0, 1 - ((u - .5) * 2) ** 2);
    ctx.globalAlpha = shadow * fog * .42 / (1 + elevation * 3);
    ctx.fillStyle = '#14231c';
    ctx.fillRect(column, floor - scale * .025 * shadow, 1, scale * .05 * shadow);
    ctx.globalAlpha = fog;
    const texel = Math.max(0, Math.min(image.width - 1, Math.floor(u * image.width)));
    ctx.drawImage(image, texel, 0, 1, image.height, column, top, 1, size);
  }
  ctx.globalAlpha = 1;
}

function drawTaming(now) {
  if (!tamingEffect) return;
  const progress = (now - tamingEffect.time) / 850;
  if (progress >= 1) {
    tamingEffect = null;
    return;
  }
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.fillStyle = tamingEffect.joined ? '#ffe28a' : '#ff9eae';
  ctx.textAlign = 'center';
  ctx.font = 'bold 25px system-ui';
  for (let i = 0; i < (tamingEffect.joined ? 7 : 3); i++) {
    const turn = i * 2.399;
    const radius = 23 + progress * 60;
    const x = width / 2 + Math.cos(turn) * radius;
    const y = horizon + Math.sin(turn) * radius * .55 - progress * 63;
    ctx.fillText(tamingEffect.joined && i % 2 ? '✦' : '♥', x, y);
  }
  ctx.restore();
}

const rockFaces = [
  [[0, 1, 5, 4], '#5b6961'], [[1, 2, 6, 5], '#87918a'],
  [[2, 3, 7, 6], '#a6a99a'], [[3, 0, 4, 7], '#69786c'],
  [[7, 6, 5, 4], '#c1c3ab']
];

function drawForestFloor(cosine, sine) {
  if (practice) return;
  const props = [];
  const centerX = Math.floor(active.x), centerY = Math.floor(active.y);
  for (let y = centerY - 9; y <= centerY + 9; y++) {
    for (let x = centerX - 9; x <= centerX + 9; x++) {
      if (cell(x, y) || terrainAt(active.level, x, y, 0) || (x < 7 && y < 5)) continue;
      const hash = (Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0xc2b2ae35)) >>> 0;
      if (hash % 23 > 2) continue;
      const dx = x + .24 + (hash & 7) * .075 - active.x;
      const dy = y + .24 + ((hash >>> 4) & 7) * .075 - active.y;
      const depth = dx * cosine + dy * sine;
      const side = dy * cosine - dx * sine;
      if (depth < .65 || depth > 10 || Math.abs(side) > depth * .71 + .4) continue;
      props.push({ depth, side, hash });
    }
  }
  props.sort((a, b) => b.depth - a.depth);
  for (const { depth, side, hash } of props) {
    const scale = focal / depth;
    const screen = width / 2 + side * scale;
    const floor = horizon + eyeHeight * scale;
    ctx.save();
    ctx.beginPath();
    const left = Math.max(0, Math.floor(screen - scale * .25));
    const right = Math.min(width, Math.ceil(screen + scale * .25));
    let span = left;
    for (let x = left; x <= right; x++) {
      if (x < right && depth < depths[x]) continue;
      if (x > span) ctx.rect(span, 0, x - span, height);
      span = x + 1;
    }
    ctx.clip();
    ctx.globalAlpha = 1 - depth * .045;
    if (hash % 23 === 0) {
      const size = .12 + ((hash >>> 8) & 7) * .009;
      const vertices = [
        [-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0],
        [-.65, -.5, .76], [.55, -.72, .62], [.68, .5, 1], [-.44, .6, .9]
      ].map(([x, z, y]) => {
        const distance = depth + z * size;
        return [width / 2 + (side + x * size) * focal / distance,
          horizon + (eyeHeight - y * size) * focal / distance];
      });
      for (const [indices, color] of rockFaces) {
        const points = indices.map(index => vertices[index]);
        const [a, b, d] = points;
        if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) >= 0) continue;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        for (const point of points.slice(1)) ctx.lineTo(...point);
        ctx.fill();
      }
    } else {
      for (let blade = -2; blade <= 2; blade++) {
        const tip = screen + blade * scale * .055;
        const height = scale * (.065 + ((hash >>> (blade + 5)) & 3) * .027);
        ctx.fillStyle = ['#89a94a', '#587f55', '#788dad', '#bb894b'][active.level];
        ctx.beginPath();
        ctx.moveTo(screen - scale * .014, floor);
        ctx.quadraticCurveTo(tip, floor - height * .8, tip + blade * 2, floor - height);
        ctx.lineTo(screen + scale * .018, floor);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawSky(art, cosine, sine) {
  ctx.fillStyle = active.night ? art.nightTop : art.skyTop;
  ctx.fillRect(0, 0, width, horizon);
  ctx.drawImage(active.night ? art.nightSky : art.sky, 0, horizon - screenCenter);
  if (active.night) ctx.drawImage(art.stars, 0, horizon - art.stars.height - 18);
  const bearing = active.night ? -.28 : .38;
  const skyX = Math.cos(bearing), skyY = Math.sin(bearing);
  const forward = skyX * cosine + skyY * sine;
  if (forward <= .1) return;
  const x = width / 2 + (skyY * cosine - skyX * sine) * focal / forward;
  const y = horizon - focal * .29 / forward;
  const image = active.night ? art.moon : art.sun;
  ctx.drawImage(image, x - image.width / 2, y - image.height / 2);
}

function draw(now) {
  const art = biomeArt[active.level] ??= forestArt(active.level, width, screenCenter);
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  drawSky(art, c, s);
  forestFloor.draw(ctx, active, c, s, focal, eyeHeight, horizon, now);
  ctx.save();
  ctx.translate(0, horizon - screenCenter);
  ctx.fillStyle = art.floorMist;
  ctx.fillRect(0, screenCenter, width, height);
  ctx.restore();
  ctx.imageSmoothingEnabled = false;
  for (let col = 0; col < width; col += rayStep) {
    const offset = (col - width / 2) / focal;
    const hit = ray(c - s * offset, s + c * offset);
    depths[col] = hit.distance;
    if (rayStep === 2) depths[col + 1] = hit.distance;
    const scale = focal / hit.distance;
    const light = Math.round(hit.light * (art.lightingSteps - 1));
    const haze = Math.round(Math.min(1, Math.max(0, (hit.distance - 2) * .043)) * (art.hazeSteps - 1));
    const texel = Math.floor(hit.u * art.tileSize) + light * art.tileSize;
    const textureRow = haze * art.tileSize;
    const isTree = hit.material === 1;
    const bottom = horizon + scale * eyeHeight;
    const variation = ((hit.x * 17 + hit.y * 11) & 7) / 7;
    const treeHeight = 1.65 + variation * .72;
    const wallHeight = isTree ? treeHeight : 1;
    const top = bottom - scale * wallHeight;
    const wall = isTree ? art.bark : art.stone;
    const crown = top - scale * (.12 + hit.curve * .48);
    const foliageHeight = scale * (.45 + hit.curve * .7);
    ctx.drawImage(wall, texel, textureRow, 1, art.tileSize, col, top, rayStep, scale * wallHeight);
    if (isTree) ctx.drawImage(art.leaves, texel, textureRow, 1, art.tileSize, col, crown, rayStep, foliageHeight);
    if (shortcut?.x === hit.x && shortcut.y === hit.y) {
      ctx.fillStyle = '#50f1cd';
      ctx.fillRect(col, bottom - scale * .67, rayStep, scale * .09);
    }
  }

  drawForestFloor(c, s);
  for (const sloth of sloths) {
    if (!canEncounter(active, sloth)) continue;
    for (const [i, track] of (sloth.tracks || []).entries()) {
      if (now - track.at > 26000) continue;
      const dx = track.x - active.x, dy = track.y - active.y;
      const distance = dx * c + dy * s;
      if (distance < .5 || distance > 13) continue;
      const screen = Math.round(width / 2 + (dy * c - dx * s) * focal / distance);
      if (screen < 0 || screen >= width || distance >= depths[screen]) continue;
      const mark = Math.max(2, Math.min(7, focal / distance * .016));
      ctx.fillStyle = '#f6d574';
      ctx.fillRect(screen + (i % 2 ? mark : -mark), horizon + focal / distance * eyeHeight, mark, Math.max(2, mark / 2));
    }
  }
  target = null;
  let visibleClimber = null;
  const sprites = [];
  for (const sloth of sloths) {
    if (!canEncounter(active, sloth)) continue;
    const dx = sloth.x - active.x, dy = sloth.y - active.y;
    const distance = dx * c + dy * s;
    if (distance < .16) continue;
    sprites.push({ sloth, distance, screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  sprites.sort((a, b) => b.distance - a.distance);
  for (const sprite of sprites) {
    drawSloth(sprite, depths, now);
    const mid = Math.round(sprite.screen);
    if (sprite.sloth.elevation > .15 && sprite.distance < 10 && mid >= 0 && mid < width &&
        sprite.distance < depths[mid]) visibleClimber = sprite.sloth;
    const projectedHead = horizon + focal / sprite.distance * (eyeHeight - .75);
    const projectedFeet = horizon + focal / sprite.distance * eyeHeight;
    if (!(sprite.sloth.elevation > .08) && screenCenter >= projectedHead && screenCenter <= projectedFeet &&
        sprite.distance <= 2.5 && sprite.distance < depths[width / 2] &&
        Math.abs(sprite.screen - width / 2) < focal * .31 / sprite.distance) target = sprite.sloth;
  }
  const climbHint = visibleClimber
    ? varieties[visibleClimber.kind][0] + (visibleClimber.climb?.phase === 'rest' ? ' is resting in a tree.' : ' is climbing a tree.')
    : '';
  const climbStatus = byId('climbStatus');
  if (climbStatus.textContent !== climbHint) climbStatus.textContent = climbHint;
  seedTiles.forEach(([x, y], index) => {
    if (active.seedsFound?.[active.level]?.includes(index)) return;
    const dx = x + .5 - active.x, dy = y + .5 - active.y;
    const distance = dx * c + dy * s;
    if (distance < .2) return;
    const screen = Math.round(width / 2 + (dy * c - dx * s) * focal / distance);
    if (screen < 0 || screen >= width || distance >= depths[screen]) return;
    const mark = Math.max(2, Math.min(9, focal / distance * .035));
    ctx.fillStyle = '#f196ff';
    ctx.fillRect(screen - mark / 2, Math.min(height - 8, horizon + focal / distance * (eyeHeight - .28)), mark, mark);
  });
  if (active.night) {
    ctx.fillStyle = nightShade;
    ctx.fillRect(0, 0, width, height);
    if (lantern) {
      ctx.fillStyle = lanternGlow;
      ctx.fillRect(0, 0, width, height);
    }
  }
  drawTaming(now);
  const swing = Math.max(0, 1 - (now - lastSwing) / 260);
  ctx.save();
  ctx.translate(width * .86, height + 5);
  ctx.rotate(-.53 - swing * .8);
  const steel = ctx.createLinearGradient(-7, 0, 7, 0);
  steel.addColorStop(0, '#506a82');
  steel.addColorStop(.46, '#eaffff');
  steel.addColorStop(.53, '#a4bfce');
  steel.addColorStop(1, '#385263');
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(0, -117);
  ctx.lineTo(7, -99);
  ctx.lineTo(7, -23);
  ctx.lineTo(-7, -23);
  ctx.lineTo(-7, -99);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#805427';
  ctx.fillRect(-18, -25, 36, 7);
  ctx.fillStyle = '#e5b968';
  ctx.fillRect(-17, -25, 34, 3);
  ctx.fillStyle = '#493227';
  ctx.fillRect(-5, -18, 10, 23);
  ctx.fillStyle = '#ad8257';
  for (let y = -15; y < 5; y += 5) ctx.fillRect(-4, y, 8, 2);
  ctx.restore();
  ctx.fillStyle = target ? '#ffdc69' : '#fff';
  ctx.fillRect(width / 2 - 7, screenCenter - 1, 14, 2);
  ctx.fillRect(width / 2 - 1, screenCenter - 7, 2, 14);
  if (target) {
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#172839dc';
    ctx.fillRect(width / 2 - 206, 14, 412, 59);
    ctx.fillStyle = '#fff4dc';
    if (practice) {
      ctx.fillText('Training dummy', width / 2, 46);
      return;
    }
    ctx.fillText(varieties[target.kind][0] + ' · ' + (isSkittish(target.kind) ? 'Skittish' : temperament(target.kind)) + ' · ' +
      target.hits + '/' + trustNeeded(target.kind) + ' trust', width / 2, 31);
    ctx.fillText('Needs food with at least +' + minimumFoodPower(target.kind) + ' trust', width / 2, 49);
    const health = swordHealth(target);
    ctx.fillText('Sword HP ' + health.remaining + '/' + health.max, width / 2, 66);
  }
}

function isCrouching() {
  return crouched || keys.has('ShiftLeft') || keys.has('ShiftRight');
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, .05) : 0;
  last = now;
  sampleTime ||= now;
  const sampleDuration = now - sampleTime;
  if (sampleDuration >= 2000) {
    const fps = Math.round(sampleFrames * 1000 / sampleDuration);
    if (!fpsMeter.hidden) fpsMeter.textContent = fps + ' FPS';
    // Use finer sampling when the display has extra frame budget.
    if (fps < 55) rayStep = 2;
    if (fps >= 70) rayStep = 1;
    sampleTime = now;
    sampleFrames = 0;
  }
  sampleFrames++;
  const held = code => keys.has(code) || touchKeys.has(code);
  const axis = (plus, minus) => Number(held(plus)) - Number(held(minus));
  active.angle += axis('ArrowRight', 'ArrowLeft') * dt * 2.1;
  lookVertically(axis('ArrowUp', 'ArrowDown') * dt * 1.15);
  const forward = Math.max(-1, Math.min(1, axis('KeyW', 'KeyS') - stickY));
  const strafe = Math.max(-1, Math.min(1, axis('KeyD', 'KeyA') + stickX));
  const c = Math.cos(active.angle), s = Math.sin(active.angle);
  const challenge = practice ? { speed: 1 } : challengeEffects(active.level, active.x, active.y, now);
  const sneaking = isCrouching();
  const sprint = sprintFrame(stamina, exhausted, !sneaking && (sprintToggle || keys.has('KeyE')),
    Boolean(forward || strafe), dt);
  stamina = sprint.stamina;
  exhausted = sprint.exhausted;
  const speed = dt * (sneaking ? 1.65 : sprint.sprinting ? 5.1 : 3.2) * challenge.speed / Math.max(1, Math.hypot(forward, strafe));
  const beforeX = active.x, beforeY = active.y;
  move((c * forward - s * strafe) * speed, (s * forward + c * strafe) * speed);
  if (!busy) playFootsteps(Math.hypot(active.x - beforeX, active.y - beforeY),
    challenge.terrain, sneaking, sprint.sprinting);
  const heightGoal = sneaking ? .37 : .52;
  const groundedCamera = eyeHeight - jumpHeight;
  if (dt && (jumpVelocity || jumpHeight)) {
    jumpHeight = Math.max(0, jumpHeight + jumpVelocity * dt - 4.9 * dt * dt);
    jumpVelocity = jumpHeight > 0 ? jumpVelocity - 9.8 * dt : 0;
  }
  eyeHeight = groundedCamera + jumpHeight + (heightGoal - groundedCamera) * (1 - Math.exp(-dt * 13));
  if (practice) {
    if (forward) updatePractice('walk');
    if (Math.abs(pitch) >= .12) updatePractice('look');
    if (jumpHeight > .14) updatePractice('jump');
    if (sneaking) updatePractice('crouch');
    if (sprint.sprinting) updatePractice('sprint');
  }
  if (!busy && !practice && challenge.push) move(0, challenge.push * dt);
  if (!busy && !practice && challenge.damage && now >= nextTerrainHit) {
    nextTerrainHit = now + 1100;
    active.health -= challenge.damage;
    const knockout = active.health <= 0;
    if (knockout) { Object.assign(active, camp, { health: maxHealth }); resetSprint(); resetView(); }
    hurtUntil = now + 180;
    renderHealth();
    message(knockout ? 'You returned to camp. Your collection is safe.' : 'Terrain damage · ' + challenge.damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  if (!busy && !practice) autoWildSpawn(now);
  if (!busy && !practice) collectSeed();
  if (!busy && !practice) runWildSloths(active, sloths, now, dt, cell, clearPath, sneaking);
  if (!busy && !practice) playWildSlothSound(now, c, s);
  leaveTracks(active, sloths, now);
  const hit = busy || practice ? null : wildAttack(active, sloths, now, clearPath);
  if (hit) {
    if (hit.respawned) { resetSprint(); resetView(); }
    hurtUntil = now + 180;
    renderHealth();
    message(hit.respawned ? 'You were knocked out and returned to camp. Your collection is safe.' :
      varieties[hit.sloth.kind][0] + ' hit you for ' + hit.damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  if (!busy && !practice && (forward || strafe) && now - lastPositionSave >= 12000) {
    lastPositionSave = now;
    persist().catch(error => message('Autosave failed. ' + error.message));
  }
  draw(now);
  if (!busy && !practice && target && recordSighting(active, target.kind)) {
    renderWildlife();
    persist().catch(error => message('Could not save your sighting. ' + error.message));
  }
  const cooling = now - lastSwing < 420;
  for (const sword of attackButtons) {
    if (sword.disabled !== cooling) sword.disabled = cooling;
  }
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
  if (busy || !active || practice) return;
  const selector = byId('tameFood');
  if (selector.value === '') {
    message('Harvest food in the Garden or buy a pack in the Battle Shop.');
    return;
  }
  if (!target || !canEncounter(active, target)) {
    message('Get close to a wild sloth and aim at it to offer food.');
    return;
  }
  if (isSkittish(target.kind) && !isCrouching()) {
    message('This sloth is skittish. Crouch before offering food.');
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
  tamingEffect = { time: now, joined: result.tamed };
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
  if (practice) {
    message(target?.dummy ? 'Training dummy hit.' : 'Move closer and aim at the training dummy.');
    if (target?.dummy) updatePractice('sword');
    return;
  }
  if (!target || !canEncounter(active, target)) {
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
    seed: crypto.getRandomValues(new Uint32Array(1))[0], ...camp, health: maxHealth, tamed: [], rules: 7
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
    const leavingPractice = Boolean(practice);
    practice = null;
    cancelAnimationFrame(frame);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    viewport.classList.remove('expanded');
    active = null;
    if (destination) {
      location.assign(destination);
    } else {
      renderMenu();
      message(leavingPractice ? 'Left the practice clearing.' : 'World saved.');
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

function lookVertically(delta) {
  pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch + delta));
  horizon = Math.round(screenCenter + Math.tan(pitch) * screenCenter);
}

function resetView() {
  eyeHeight -= jumpHeight;
  pitch = jumpHeight = jumpVelocity = 0;
  horizon = screenCenter;
}

function jump() {
  if (active && !busy && !jumpHeight && !jumpVelocity) jumpVelocity = 3.2;
}

for (const id of ['jump', 'touchJump']) {
  byId(id).addEventListener('click', () => {
    jump();
    canvas.focus({ preventScroll: true });
  });
}
byId('touchAttack').addEventListener('click', swingSword);
byId('touchOffer').addEventListener('click', tame);
const attackButtons = [byId('sword'), byId('touchAttack')];

function resetStick() {
  stickPointer = null;
  stickX = stickY = 0;
  moveStick.style.setProperty('--stick-x', '0px');
  moveStick.style.setProperty('--stick-y', '0px');
}

function moveStickTo(event) {
  const box = moveStick.getBoundingClientRect();
  const travel = box.width * .32;
  const x = (event.clientX - box.left - box.width / 2) / travel;
  const y = (event.clientY - box.top - box.height / 2) / travel;
  const distance = Math.hypot(x, y);
  const magnitude = Math.min(1, Math.max(0, (distance - .12) / .88));
  stickX = distance ? x / distance * magnitude : 0;
  stickY = distance ? y / distance * magnitude : 0;
  moveStick.style.setProperty('--stick-x', stickX * travel + 'px');
  moveStick.style.setProperty('--stick-y', stickY * travel + 'px');
}

moveStick.addEventListener('pointerdown', event => {
  if (!active || stickPointer !== null || event.button !== 0) return;
  moveStick.setPointerCapture(event.pointerId);
  stickPointer = event.pointerId;
  moveStickTo(event);
});
moveStick.addEventListener('pointermove', event => {
  if (event.pointerId === stickPointer) moveStickTo(event);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  moveStick.addEventListener(name, event => {
    if (event.pointerId === stickPointer) resetStick();
  });
}


document.addEventListener('keydown', event => {
  if (!active || byId('play').hidden || ['SELECT', 'INPUT'].includes(document.activeElement?.tagName) || (event.code === 'Space' && document.activeElement?.tagName === 'BUTTON')) return;
  if (!/^(Key[WASDE]|Arrow(Left|Right|Up|Down)|Shift(Left|Right)|Space|KeyF|KeyQ)$/.test(event.code)) return;
  event.preventDefault();
  if (event.code === 'Space' && !event.repeat) jump();
  if (event.code === 'KeyQ' && !event.repeat) tame();
  if (event.code === 'KeyF' && !event.repeat) swingSword();
  keys.add(event.code);
});
document.addEventListener('keyup', event => keys.delete(event.code));
function resetInput() {
  keys.clear();
  touchKeys.clear();
  lookPointer = null;
  resetStick();
}
window.addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetInput();
});
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' || !active || lookPointer) return;
  canvas.setPointerCapture(event.pointerId);
  lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointermove', event => {
  if (!active || lookPointer?.id !== event.pointerId) return;
  active.angle -= (event.clientX - lookPointer.x) * .007;
  lookVertically((event.clientY - lookPointer.y) * .006);
  lookPointer.x = event.clientX;
  lookPointer.y = event.clientY;
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => {
    if (lookPointer?.id === event.pointerId) lookPointer = null;
  });
}
canvas.addEventListener('click', event => {
  if (event.button !== 0 || event.pointerType === 'touch' || event.pointerType === 'pen' ||
      event.sourceCapabilities?.firesTouchEvents) return;
  swingSword();
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.()?.catch(() => {});
  }
});
canvas.addEventListener('contextmenu', event => {
  event.preventDefault();
  if (event.pointerType === 'touch' || event.pointerType === 'pen' ||
      event.sourceCapabilities?.firesTouchEvents) return;
  tame();
});
document.addEventListener('mousemove', event => {
  if (active && document.pointerLockElement === canvas) {
    active.angle += event.movementX * .003;
    lookVertically(-event.movementY * .003);
  }
});
byId('matchFood').addEventListener('click', () => {
  if (!active || !target || !canEncounter(active, target)) {
    message('Aim at a nearby wild sloth first.');
    return;
  }
  const minimum = minimumFoodPower(target.kind);
  const candidates = foods.map((_, item) => item).filter(item => active.food?.[item] && foodPower(item) >= minimum);
  candidates.sort((a, b) => foodPower(a) - foodPower(b));
  const item = candidates[0];
  if (item === undefined) {
    message('Your bag has no food worth +' + minimum + ' trust or more.');
    return;
  }
  byId('tameFood').value = String(item);
  message('Selected ' + foods[item][0] + '.');
});
byId('tame').addEventListener('click', tame);
byId('sword').addEventListener('click', swingSword);
function toggleCrouch() {
  crouched = !crouched;
  byId('crouchToggle').setAttribute('aria-pressed', String(crouched));
}
byId('crouchToggle').addEventListener('click', toggleCrouch);
byId('lanternToggle').addEventListener('click', () => {
  lantern = !lantern;
  byId('lanternToggle').setAttribute('aria-pressed', String(lantern));
});
byId('sprintToggle').addEventListener('click', () => {
  sprintToggle = !sprintToggle;
  byId('sprintToggle').setAttribute('aria-pressed', String(sprintToggle));
});
byId('mapToggle').addEventListener('click', () => {
  map.hidden = !map.hidden;
  byId('mapToggle').textContent = map.hidden ? 'Show Map' : 'Hide Map';
  byId('mapToggle').setAttribute('aria-pressed', String(!map.hidden));
});
map.addEventListener('click', event => {
  if (!active || !mapCrop) return;
  const rect = map.getBoundingClientRect();
  const { scale, zoom, left, top } = mapCrop;
  const x = Math.floor((((event.clientX - rect.left) / rect.width * map.width) / zoom + left) / scale);
  const y = Math.floor((((event.clientY - rect.top) / rect.height * map.height) / zoom + top) / scale);
  if (grid[y]?.[x] !== 0) {
    message('Choose a clear tile for your waypoint.');
    return;
  }
  waypoint = { x: x + .5, y: y + .5 };
});
byId('clearWaypoint').addEventListener('click', () => { waypoint = null; });
byId('mapZoom').addEventListener('click', () => {
  localMap = !localMap;
  byId('mapZoom').textContent = localMap ? 'Show whole map' : 'Zoom minimap';
  byId('mapZoom').setAttribute('aria-pressed', String(localMap));
});

function nearbyThreat() {
  return sloths.some(sloth => canEncounter(active, sloth) && sloth.attackAt &&
    Math.hypot(active.x - sloth.x, active.y - sloth.y) <= 1.65);
}

byId('campReturn').addEventListener('click', () => {
  if (!active || busy) return;
  if (nearbyThreat()) {
    message('Move away from the attacking sloth before returning to camp.');
    return;
  }
  Object.assign(active, camp);
  resetView();
  target = null;
  saveUpdate('Returned to camp.');
  canvas.focus();
});
byId('restCamp').addEventListener('click', () => {
  if (!active || busy) return;
  if (Math.hypot(active.x - camp.x, active.y - camp.y) > 1) {
    message('Return to the starting spot to rest.');
    return;
  }
  if (nearbyThreat()) {
    message('Move away from the attacking sloth before resting.');
    return;
  }
  active.health = maxHealth;
  active.night = !active.night;
  target = null;
  renderHealth();
  saveUpdate(active.night ? 'Rested until nightfall. Night sloths are out.' : 'Rested until sunrise.');
});
byId('level').addEventListener('change', event => {
  byId('travel').disabled = !active || Number(event.target.value) === active.level;
});
byId('travel').addEventListener('click', () => {
  const level = Number(byId('level').value);
  if (!active || busy || level > unlockedLevel(active)) return;
  Object.assign(active, { level, ...camp });
  resetView();
  target = null;
  buildWorld();
  saveUpdate('Entered ' + levels[level][0] + '.');
  canvas.focus();
});
byId('claimChallenge').addEventListener('click', () => {
  if (!active || busy || !challengeMet(active, active.level) || active.challengeRewards?.includes(active.level)) return;
  (active.challengeRewards ??= []).push(active.level);
  const before = active.coins;
  active.coins = Math.min(10000, before + biomeGoals[active.level].reward);
  saveUpdate('Challenge complete · +' + (active.coins - before) + ' coins.');
});
byId('startPractice').addEventListener('click', () => {
  if (busy || active) return;
  practice = new Set();
  enter({ name: 'Practice Clearing', seed: 1, ...camp, tamed: [], rules: 7 });
});

byId('claimCampQuest').addEventListener('click', async () => {
  if (!active || busy || practice) return;
  const before = { garden: structuredClone(active.garden), coins: active.coins,
    campRewards: active.campRewards?.slice() };
  const reward = claimCampQuest(active, active.level);
  if (!reward) return;
  busy = true;
  renderCampQuest();
  try {
    await persist();
    collection();
    message(reward);
  } catch (error) {
    Object.assign(active, before);
    if (!before.campRewards) delete active.campRewards;
    renderCampQuest();
    message('Could not claim the reward. ' + error.message);
  } finally {
    busy = false;
  }
});

byId('clearTrail').addEventListener('click', () => {
  if (!active || busy || !shortcut || active.shortcuts?.includes(active.level) ||
      Math.hypot(active.x - shortcut.approach.x, active.y - shortcut.approach.y) > 1) return;
  (active.shortcuts ??= []).push(active.level);
  grid[shortcut.y][shortcut.x] = 0;
  seedRouteKey = null;
  buildMinimap();
  saveUpdate('Shortcut cleared. This trail will stay open.');
  canvas.focus();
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
