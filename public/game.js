import { drawPlayerModel } from './player-model.mjs';
import { canopyHeight, climbElevation, nearbyClimbableTree } from './player-climb.mjs';
import { rescueSite, recruitRescue, sanctuaryUpgrades, buySanctuaryUpgrade } from './camp-activities.mjs';
import { campContracts, claimContract, companionProfile, crests, feedCompanion, makeRematch } from './sanctuary.mjs';
import { exportWorlds, readWorldBackup } from './world-backups.mjs';
import { biomeGoals, challengeMet, foundSeeds, seedBalance, openTreasureChest } from './biome-goals.mjs?v=83';
import { buildBiomeMap, findTrailShortcut, nextSeedStep } from './biome-map.mjs?v=66';
import { campQuest, claimCampQuest, recordSighting, sightings } from './camp-progress.mjs?v=56';
import { forestArt, shadedSloth } from './forest-art.mjs?v=64.1';
import { createForestFloor } from './forest-floor.mjs?v=64';
import { slothPixels } from './sloth-art.mjs?v=41';
import { api, guestKey, loadWorlds, foods, varieties, levels, slothKind, countDefeats, encounterResolved, ownsSloth, wildIds,
  slothStats, statsText, unlockedLevel, portalProgress, rollId, rollsPerBiome, spawnOdds, wildHitsToTame } from './world-data.mjs?v=74';
import { camp, canEncounter, isSkittish, nightOnly, leaveTracks, maxHealth, runWildSloths, swordHealth, swordStrike, temperament, wildAttack } from './explore-combat.mjs?v=68';
import { challengeEffects, challengeInfo, terrainAt, terrainColors } from './biome-challenges.mjs';
import { foodPower, minimumFoodPower, offerFood, trustNeeded } from './garden-data.mjs?v=67';
import { campDirection, compassDirection, sprintFrame } from './explore-tools.mjs?v=67';

import { createForestAudio } from './forest-audio.mjs?v=61';

import { skillBranches, skillPoints, hasSkill, canUnlock, conquerorTrial } from './skill-tree.mjs?v=75';
import { fruits, masteryTier, assignFruit } from './fruit-powers.mjs?v=68';
import { buildDuelMap } from './room-layout.mjs?v=68';

import { equippedSword } from './swords.mjs?v=69';

import { createBoss, tickBoss, bossPixels, phase, cue } from './biome-bosses.mjs?v=86';

import { campaignChapter, chapterTitles, chapterBiome, campaignFights } from './campaign.mjs?v=86';

import { difficulties, difficultyFor, campaignItems, campaignItemCount, rewardsForChapter, campaignScenes } from './campaign-kit.mjs?v=76';

const byId = id => document.getElementById(id);
const canvas = byId('view');
const ctx = canvas.getContext('2d');
let { width, height } = canvas;
const screenCenter = height / 2;
let horizon = screenCenter;
let pitch = 0, jumpHeight = 0, jumpVelocity = 0;
const maxPitch = .61;
let standardFocal = width * .75;
let focal = standardFocal, binoculars = false, sightingTarget;
const binocularToggle = byId('binocularToggle');
const nightShade = ctx.createLinearGradient(0, 0, 0, height);
nightShade.addColorStop(0, '#0b164cbb');
nightShade.addColorStop(1, '#10162985');
let lanternGlow = ctx.createRadialGradient(width / 2, horizon * 1.13, 30, width / 2, horizon * 1.13, width * .43);
lanternGlow.addColorStop(0, '#ffdc783d');
lanternGlow.addColorStop(1, '#ffdc7800');
const limit = 12;
const params = new URLSearchParams(location.search);
const mode = params.get('tab') === 'continue' ? 'continue' : 'start';
const keys = new Set();
const touchKeys = new Map();
let lookPointer = null, stickPointer = null;
const moveStick = byId('moveStick');
let stickX = 0, stickY = 0, stickSprinting = false;
let forestFloor = createForestFloor(width, height);
let shortcut, practice, room, boss;
let rescue, practiceFight;
let itemWardUntil = 0, currentScene = 0, sceneLine = 0;
let nextRoomSync = 0, roomSyncing = false;
let fruitEffect = null, hakiUntil = 0, hakiReadyAt = 0, hakiStarted = -Infinity, conquerorUntil = 0;
let eyeHeight = .52;
let climbHeight = 0, playerClimb = null;
let sampleTime = 0, sampleFrames = 0, rayStep = 2;
const fpsMeter = byId('fpsMeter');
fpsMeter.hidden = !params.has('fps');
const slothSurfaces = new Map();
let user, worlds = [], active, grid, sloths, target, seedTiles;
const biomeArt = [];
let depths = new Float32Array(width);
let seedRouteKey, seedRoute, treasureRoute;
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
  if (practice || room) return Promise.resolve();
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

byId('copyWorlds').addEventListener('click', () => {
  if (!user || !worlds.length) return;
  try {
    const copies = JSON.parse(localStorage.getItem(guestKey) || '[]');
    const savedIds = new Set(copies.map(world => world.id));
    const newCopies = worlds.filter(world => !savedIds.has(world.id));
    if (!newCopies.length) {
      message('Your worlds already have copies in this browser.');
      return;
    }
    localStorage.setItem(guestKey, JSON.stringify(copies.concat(newCopies)));
    message('Copied ' + newCopies.length + ' world(s). Sign out from Home to play the browser copies.');
  } catch {
    message('Could not save copies. Check that browser storage is enabled and has space.');
  }
});

byId('exportWorlds').addEventListener('click', () => exportWorlds(worlds));
byId('importWorlds').addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file || busy) return;
  busy = true;
  try {
    const incoming = await readWorldBackup(file);
    const local = JSON.parse(localStorage.getItem(guestKey) || '[]');
    const ids = new Set(local.map(world => world.id));
    if (local.length + incoming.length > limit) throw new Error('These saves would exceed the 12-world limit.');
    const restored = incoming.map(world => ids.has(world.id) ? { ...world, id: crypto.randomUUID() } : world);
    const merged = local.concat(restored);
    localStorage.setItem(guestKey, JSON.stringify(merged));
    if (!user) {
      worlds = merged;
      renderMenu();
    }
    message('Imported ' + restored.length + ' world(s).' + (user ? ' Sign out to play the browser copies.' : ''));
  } catch (error) {
    message('Import failed. ' + error.message);
  } finally {
    busy = false;
    input.value = '';
  }
});

function renderMenu() {
  byId('roomControls').hidden = !user;
  byId('roomGuest').hidden = Boolean(user);
  const loadout = byId('roomLoadout');
  loadout.replaceChildren(new Option('No fruit power', ''), ...worlds.filter(world =>
    world.eatenFruits?.includes(world.equippedFruit)).map(world =>
    new Option(world.name + ' · ' + fruits[world.equippedFruit].name, world.id)));
  byId('menu').hidden = false;
  byId('play').hidden = true;
  byId('browserCopy').hidden = !user || mode !== 'continue' || !worlds.length;
  const continuing = mode === 'continue';
  byId('saveTools').hidden = !continuing;
  byId('exportWorlds').disabled = worlds.length === 0;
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
      world.tamed.filter(id => ownsSloth(world, id)).length + ' owned' +
      (world.campaignChapters?.length ? ' · ' + world.campaignChapters.length + '/' + chapterTitles.length + ' chapters' : '');
    label.append(title, summary);
    const button = document.createElement('button');
    button.textContent = 'Continue ' + world.name;
    button.addEventListener('click', () => enter(world));
    row.append(label, button);
    list.append(row);
  }
  for (const button of byId('create').querySelectorAll('button[type=submit], button:not([type])')) {
    button.disabled = worlds.length >= limit;
  }
}

function scaleBossDifficulty(enemy) {
  if (!enemy?.health) return enemy;
  const difficulty = difficultyFor(active);
  const fraction = enemy.health / enemy.maxHealth;
  enemy.maxHealth = Math.round(enemy.baseHealth * difficulty.bossHealth);
  enemy.health = Math.max(1, Math.round(enemy.maxHealth * fraction));
  enemy.windup = difficulty.windup;
  return enemy;
}

function activeBoss() {
  if (room) return room.boss;
  if (practice) return null;
  const chapter = active.campaignChapters?.length ?? 0;
  if (chapterBiome[chapter] === active.level && campaignFights[chapter] && !active.campaignBossWins?.includes(chapter)) {
    return scaleBossDifficulty(createBoss(active.level, campaignFights[chapter], chapter));
  }
  return active.bossWins?.includes(active.level) ? null : scaleBossDifficulty(createBoss(active.level));
}

function buildWorld() {
  rescue = practiceFight = null;
  boss = activeBoss();
  target = null;
  waypoint = null;
  mapCrop = null;
  lastFoodTarget = null;
  byId('targetFoodLink').hidden = true;
  const [first, ...others] = wildIds(active.level);
  wildSpawns = [];
  distanceSinceStep = 0;
  nextSlothSound = performance.now() + 1800;
  if (room) {
    shortcut = null;
    grid = room.mode === 'duel' ? buildDuelMap() : buildBiomeMap(active.seed, 0).grid;
    sloths = [];
    seedTiles = [];
    seedRouteKey = null;
    forestFloor.load(0, grid.length, true);
    buildMinimap();
    return;
  }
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
  ['sprint', 'Hold E while moving or push the stick all the way forward'],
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

const crestColors = ['#7abd54', '#55bfd3', '#ac87d4', '#e7aa3a'];

function atSanctuary() {
  if (!active || room || practice || busy) return false;
  if (Math.hypot(active.x - camp.x, active.y - camp.y) <= 1) return true;
  message('Return to camp to do this.');
  return false;
}

function renderSanctuary() {
  const owned = active.tamed.filter(id => ownsSloth(active, id));
  byId('sanctuaryLocation').textContent = owned.length ?
    'Visit camp to feed or choose a companion. A favorite snack unlocks its trail perk.' :
    'Tame a wild sloth to bring it to the sanctuary.';
  byId('sanctuaryUpgrades').replaceChildren(...sanctuaryUpgrades.map((upgrade, index) => {
    const built = active.sanctuaryUpgrades?.includes(index);
    const button = action(built ? upgrade.name + ' · Built' : 'Build ' + upgrade.name + ' · ' + upgrade.cost + ' coins', () => {
      if (atSanctuary() && buySanctuaryUpgrade(active, index)) saveUpdate(upgrade.name + ' is ready.');
    });
    button.disabled = Boolean(built || active.coins < upgrade.cost);
    return button;
  }));
  const companions = owned.map((id, index) => {
    const { food, bonded, perk } = companionProfile(active, id);
    const following = active.companion === id;
    const built = active.sanctuaryUpgrades ?? [];
    const upgradeId = following || !built.length ? undefined : built[index % built.length];
    const upgrade = sanctuaryUpgrades[upgradeId];
    const activity = following ? 'With you' : upgrade?.activity ?? ['Roaming', 'Climbing', 'Napping'][index % 3];
    const card = document.createElement('article');
    card.className = 'sanctuary-resident';
    if (active.sanctuaryCrest !== undefined) card.style.setProperty('--crest', crestColors[active.sanctuaryCrest]);
    const art = document.createElement('canvas');
    art.width = art.height = 64;
    art.className = upgrade?.pose ?? activity.toLowerCase();
    if (upgrade) card.dataset.upgrade = upgradeId;
    art.setAttribute('aria-hidden', 'true');
    const portrait = art.getContext('2d');
    for (const [x, y, w, h, color] of slothPixels[slothKind(active, id)]) {
      portrait.fillStyle = color;
      portrait.fillRect(x * 4, y * 4, w * 4, h * 4);
    }
    const label = document.createElement('strong');
    label.textContent = slothStats(active, id).name;
    const detail = document.createElement('p');
    detail.textContent = activity + ' · ' + (bonded ? perk : 'Likes ' + foods[food][0] + ' · ' + perk + ' after feeding');
    const follow = action(following ? 'Leave at camp' : 'Take along', () => {
      if (!atSanctuary()) return;
      if (following) delete active.companion;
      else active.companion = id;
      saveUpdate(following ? 'Your companion is resting at camp.' : label.textContent + ' is joining your outing.');
    });
    card.append(art, label, detail, follow);
    if (!bonded) {
      const feed = action('Feed ' + foods[food][0], () => {
        if (atSanctuary() && feedCompanion(active, id)) saveUpdate(label.textContent + ' now ' + perk + '.');
      });
      feed.disabled = !active.food?.[food];
      card.append(feed);
    }
    return card;
  });
  byId('sanctuaryResidents').replaceChildren(...companions);
  const crest = byId('sanctuaryCrest');
  crest.hidden = byId('sanctuaryCrestLabel').hidden = !active.rematchWins?.length;
  crest.replaceChildren(new Option('No crest', ''), ...(active.rematchWins ?? []).map(level => new Option(crests[level], level)));
  crest.value = active.sanctuaryCrest ?? '';
  byId('worldName').textContent = active.name + (active.sanctuaryCrest === undefined ? '' : ' · ' + crests[active.sanctuaryCrest]);
}

function renderCampActivities() {
  const done = active.rescues?.includes(active.level);
  byId('startRescue').hidden = Boolean(rescue || done || practiceFight);
  byId('rescueStatus').textContent = done ? 'This biome’s rescue is complete.' : rescue?.escorting ?
    'Guide the rescued sloth back to camp on foot.' : rescue ?
    'Follow the rescue compass and get close to the injured sloth.' : 'Rescue an injured sloth for a 30-coin reward.';
  byId('practiceBoss').textContent = practiceFight ? 'End boss practice' : 'Practice boss attacks';
  byId('practiceBoss').disabled = Boolean(rescue || (!practiceFight && boss?.rematch && boss.health));
  byId('practiceBossStatus').textContent = practiceFight ? 'Practice hits taken · ' + practiceFight.hits :
    'Practice the rematch double strike without losing health or earning rewards.';
}

byId('startRescue').addEventListener('click', () => {
  if (!atSanctuary() || rescue || practiceFight || active.rescues?.includes(active.level)) return;
  rescue = { ...rescueSite(active.level), escorting: false };
  renderContracts();
  canvas.focus();
});

function updateRescue() {
  if (!rescue) return;
  const destination = rescue.escorting ? camp : rescue;
  if (Math.hypot(active.x - destination.x, active.y - destination.y) > .85) return;
  if (!rescue.escorting) {
    rescue.escorting = true;
    renderCampActivities();
    message('You found the injured sloth. Walk it back to camp.');
    return;
  }
  const result = recruitRescue(active);
  rescue = null;
  if (result) saveUpdate(result.id === undefined ? 'Rescue complete · 30-coin reward.' :
    slothStats(active, result.id).name + ' joined your sanctuary. Rescue complete · 30-coin reward.');
}

byId('practiceBoss').addEventListener('click', () => {
  if (!active || room || practice || busy || rescue) return;
  if (practiceFight) {
    boss = practiceFight.previous;
    practiceFight = null;
    Object.assign(active, camp);
    resetView();
    target = null;
  } else {
    if (!atSanctuary() || (boss?.rematch && boss.health)) return;
    practiceFight = { previous: boss, hits: 0 };
    boss = scaleBossDifficulty(makeRematch(createBoss(active.level)));
    boss.name = 'Practice · ' + createBoss(active.level).name;
    boss.health = Math.ceil(boss.maxHealth / 2);
    target = null;
    message('Follow the boss trail. Back away when the attack begins, then dodge the follow-up.');
  }
  renderContracts();
  canvas.focus();
});

function renderContracts() {
  renderCampActivities();
  byId('campContracts').replaceChildren(...campContracts(active).map((contract, index) => {
    const item = document.createElement('li');
    const claimed = active.contractClaims?.includes(index);
    item.textContent = contract.name + ' · ' + contract.task + ' · ' +
      Math.min(contract.count, contract.target) + '/' + contract.target + (claimed ? ' · Claimed' : '');
    if (!claimed) {
      const button = action('Claim ' + contract.reward + ' coins', () => {
        if (!atSanctuary()) return;
        const coins = claimContract(active, index);
        if (coins !== null) saveUpdate(contract.name + ' complete · +' + coins + ' coins.');
      });
      button.disabled = contract.count < contract.target;
      item.append(button);
    }
    return item;
  }));
  const unlocked = active.campaignChapters?.length === chapterTitles.length;
  const rematch = byId('startRematch');
  rematch.hidden = !unlocked;
  rematch.disabled = Boolean(rescue || practiceFight || (boss?.rematch && boss.health));
  byId('rematchStatus').textContent = !unlocked ? 'Complete the campaign to unlock boss rematches.' :
    'Current biome reward · ' + crests[active.level] + (active.rematchWins?.includes(active.level) ? ' · Earned' : '') +
    '. Start at camp, then follow the boss trail.';
}

byId('sanctuaryCrest').addEventListener('change', event => {
  if (!atSanctuary()) {
    event.target.value = active.sanctuaryCrest ?? '';
    return;
  }
  if (event.target.value === '') delete active.sanctuaryCrest;
  else active.sanctuaryCrest = Number(event.target.value);
  saveUpdate('Sanctuary crest updated.');
});

byId('startRematch').addEventListener('click', () => {
  if (!atSanctuary() || rescue || practiceFight || active.campaignChapters?.length !== chapterTitles.length || (boss?.rematch && boss.health)) return;
  boss = scaleBossDifficulty(makeRematch(createBoss(active.level)));
  target = null;
  renderContracts();
  message('Rematch started. Follow the boss trail and watch for a second strike when it enrages.');
  canvas.focus();
});

function companionHint() {
  const id = active.companion;
  if (!ownsSloth(active, id)) return '';
  const profile = companionProfile(active, id);
  const name = slothStats(active, id).name;
  if (!profile.bonded) return name + ' is with you.';
  const seeds = active.seedsFound?.[active.level] ?? [];
  const spots = profile.role === 0 ? seedTiles.flatMap(([x, y], index) =>
    seeds.includes(index) ? [] : [{ x: x + .5, y: y + .5 }]) :
    profile.role === 1 ? [treasureChestLocation(), ...fruitLocations()].filter(Boolean) :
    wildSpawns.filter(sloth => canEncounter(active, sloth) && !['Common', 'Uncommon'].includes(varieties[sloth.kind][2]))
      .flatMap(sloth => sloth.tracks?.slice(-1).filter(track => performance.now() - track.at <= 26000) ?? []);
  let closest, distance = 25;
  for (const point of spots) {
    const range = Math.hypot(point.x - active.x, point.y - active.y);
    if (range < distance) { closest = point; distance = range; }
  }
  return closest ? name + ' · ' + ['Seed', 'Treasure', 'Rare tracks'][profile.role] + ' ' + compassDirection(active, closest) :
    name + ' · Scouting for ' + ['seeds', 'treasure', 'rare tracks'][profile.role];
}

import {trails,claimTrails} from './trails.mjs';
const region = byId('trailArea'), filter = byId('trailFilter');
levels.forEach(([name],i)=>region.add(new Option(name,i)));
function collectTrails(ids){
  if(!active || practice || room || busy) return;
  const coins=claimTrails(active,ids);
  if(coins) saveUpdate('Trail rewards · +'+coins+' coins');
  else message('Spend some coins first. Your wallet holds 10,000.');
}
function renderTrails(){
  if(!active || practice || room) return;
  const tasks=trails(active);
  const ready=t=>t.ready&&!t.claimed;
  byId('trailSummary').textContent='Trail board · '+tasks.filter(t=>t.claimed).length+'/60 collected · '+tasks.filter(ready).length+' ready';
  const visible=tasks.filter(t=>(!region.value||t.level===Number(region.value)) &&
    (!filter.value || (filter.value==='ready'?ready(t):filter.value==='open'?!t.ready:t.missing)));
  const ids=visible.filter(ready).map(t=>t.id);
  byId('trailClaim').disabled=!ids.length;
  byId('trailClaim').onclick=()=>collectTrails(ids);
  const list=byId('trailList');
  list.replaceChildren(...visible.sort((a,b)=>Number(ready(b))-Number(ready(a))).map(t=>{
    const row=document.createElement('li');
    row.textContent=t.area+' · '+t.label+' · '+Math.min(t.goal,t.count)+'/'+t.goal+
      (t.missing?.length===1?' · Find '+t.missing[0]:'')+(t.claimed?' ✓':' · '+t.reward+' coins');
    if(ready(t)) row.append(action('Collect',()=>collectTrails([t.id])));
    return row;
  }));
  if(!visible.length) list.textContent='No matching trails. Try another filter.';
}
region.onchange=filter.onchange=renderTrails;
byId('trailSummary').parentElement.ontoggle=renderTrails;

function collection() {
  if (practice || room) return;
  renderTrails();
  renderCampQuest();
  renderSanctuary();
  renderContracts();
  renderCampaign();
  renderTutorial();
  renderSkillTree();
  renderConquerorTrial();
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

import {mountGlide} from './glide-ui.mjs';
const glide=byId('glide');
const openGlide=mountGlide(glide,()=>active,()=>saveUpdate('Canopy Glide complete!'));
byId('openGlide').onclick=()=>{
  if (!active||room||practice||busy) return;
  resetInput();
  if(document.pointerLockElement===canvas) document.exitPointerLock();
  const pausedAt=performance.now(), pausedBoss=boss;
  glide.onclose=()=>{
    if(boss && pausedBoss===boss){
      const pause=performance.now()-pausedAt;
      if(boss.attackAt)boss.attackAt+=pause;
      if(boss.readyAt>pausedAt)boss.readyAt+=pause;
    }
  };
  openGlide();
};
const sceneDialog = byId('campaignScene');

function showSceneLine() {
  const scene = campaignScenes[currentScene];
  byId('sceneTitle').textContent = scene[0];
  byId('sceneLine').textContent = scene[sceneLine + 1];
  byId('sceneNext').textContent = sceneLine === scene.length - 2 ? 'Continue to game' : 'Next';
}

function playCampaignScene(replay = false) {
  if (!active || room || practice || busy || sceneDialog.open) return;
  const index = active.campaignChapters?.length ?? 0;
  if (!replay && (!(active.campaignStory || index) || active.campaignScenes?.includes(index))) return;
  currentScene = index;
  sceneLine = 0;
  sceneDialog.dataset.biome = String(chapterBiome[index] ?? 3);
  resetInput();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  showSceneLine();
  sceneDialog.showModal();
}

byId('watchScene').addEventListener('click', () => playCampaignScene(true));
byId('sceneNext').addEventListener('click', () => {
  if (sceneLine === campaignScenes[currentScene].length - 2) sceneDialog.close();
  else {
    sceneLine++;
    showSceneLine();
  }
});
byId('sceneSkip').addEventListener('click', () => sceneDialog.close());
sceneDialog.addEventListener('close', () => {
  if (!active || room || practice) return;
  if (!active.campaignScenes?.includes(currentScene)) {
    (active.campaignScenes ??= []).push(currentScene);
    persist().catch(error => message('Could not save your scene progress. ' + error.message));
  }
  canvas.focus({ preventScroll: true });
});

function renderCampaignKit() {
  byId('difficultySetting').value = active.difficulty ?? 'standard';
  byId('difficultyDetail').textContent = difficultyFor(active).detail;
  const select = byId('campaignItem');
  const previous = select.value;
  select.replaceChildren(...Object.entries(campaignItems).flatMap(([id, item]) => {
    const count = campaignItemCount(active, id);
    return count ? [new Option(item.name + ' × ' + count, id)] : [];
  }));
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
  select.disabled = !select.options.length;
  if (select.disabled) select.add(new Option('No supplies yet', ''));
  renderItemChoice();
}

function renderItemChoice() {
  const item = campaignItems[byId('campaignItem').value];
  byId('campaignItemDetail').textContent = item?.detail ?? 'Complete chapters to earn supplies.';
  byId('campaignItemUse').disabled = !item;
}

byId('campaignItem').addEventListener('change', renderItemChoice);
byId('difficultySetting').addEventListener('change', event => {
  const difficulty = event.target.value;
  if (!active || room || practice || busy || !Object.hasOwn(difficulties, difficulty)) return;
  active.difficulty = difficulty;
  scaleBossDifficulty(boss);
  saveUpdate('Difficulty set to ' + difficulties[difficulty].name + '.');
});
byId('campaignItemUse').addEventListener('click', () => {
  if (!active || room || practice || busy) return;
  const id = byId('campaignItem').value;
  if (!Object.hasOwn(campaignItems, id) || campaignItemCount(active, id) <= 0) return;
  const now = performance.now();
  if ((id === 'tonic' && active.health === maxHealth) || (id === 'tea' && stamina >= 100) ||
      (id === 'ward' && now < itemWardUntil)) {
    message('Save that supply for when you need it.');
    return;
  }
  if (id === 'tonic') {
    active.health = Math.min(maxHealth, active.health + 40);
    renderHealth();
  } else if (id === 'tea') resetSprint();
  else itemWardUntil = now + 8000;
  const spent = active.campaignItemSpends ??= {};
  spent[id] = (spent[id] || 0) + 1;
  saveUpdate('Used ' + campaignItems[id].name + '. ' + campaignItems[id].detail);
});

function renderCampaign() {
  const current = active.campaignChapters?.length ?? 0;
  const finished = current === chapterTitles.length;
  const chapter = campaignChapter(active, finished ? chapterTitles.length - 1 : current);
  byId('campaignProgress').textContent = current + ' of ' + chapterTitles.length + ' chapters complete';
  byId('campaignChapter').textContent = finished ? 'Beacon Guardian' : chapter.title;
  byId('campaignStory').textContent = finished ?
    'The Dawn Colossus is defeated, and all four beacons are burning again. You earned the Beacon Guardian title.' : chapter.description;
  byId('campaignChapters').replaceChildren(...chapterTitles.map((title, level) => {
    const item = document.createElement('li');
    item.textContent = (level + 1) + '. ' + title;
    if (level < current) item.className = 'chapter-done';
    else if (level === current) item.setAttribute('aria-current', 'step');
    return item;
  }));
  byId('campaignTasks').replaceChildren(...(finished ? [] : chapter.objectives.map(([complete, label]) => {
    const item = document.createElement('li');
    item.textContent = complete ? '✓ ' + label : label;
    if (complete) item.className = 'chapter-done';
    return item;
  })));
  const light = byId('lightBeacon');
  light.hidden = finished || chapter.biome !== active.level;
  light.textContent = (current < 4 ? 'Light this beacon' : 'Complete chapter') + ' · +' + chapter.reward + ' coins';
  light.disabled = !chapter.ready;
  const go = byId('campaignTravel');
  go.hidden = finished || chapter.biome === active.level;
  go.textContent = finished ? '' : 'Travel to ' + levels[chapter.biome][0];
  go.disabled = chapter.biome > unlockedLevel(active);
  const supplies = Object.entries(rewardsForChapter(current)).map(([id, count]) =>
    campaignItems[id].name + ' × ' + count).join(', ');
  byId('campaignReward').textContent = finished ? 'Title earned · Beacon Guardian' :
    'Chapter rewards · ' + chapter.reward + ' coins and ' + supplies;
  renderCampaignKit();
  const garden = byId('campaignGarden');
  const harvested = active.garden?.harvested ?? 0;
  garden.hidden = finished || !((current === 0 && harvested < 1) || (current === 4 && harvested < 5));
}

byId('lightBeacon').addEventListener('click', async () => {
  if (!active || room || practice || busy) return;
  const current = active.campaignChapters?.length ?? 0;
  if (current >= chapterTitles.length || active.level !== chapterBiome[current]) return;
  const chapter = campaignChapter(active, current);
  if (!chapter.ready) return;
  busy = true;
  const before = active.campaignChapters;
  const previousCoins = active.coins;
  active.campaignChapters = [...(before ?? []), current];
  active.coins = Math.min(10000, previousCoins + chapter.reward);
  try {
    await persist();
    if (chapterBiome[current + 1] === active.level && campaignFights[current + 1]) {
      boss = activeBoss();
      target = null;
    }
    collection();
    message(current === chapterTitles.length - 1 ? 'Campaign complete. You earned the title Beacon Guardian.' :
      current === 3 ? 'All four beacons are lit. You earned Canopy Keeper and unlocked the next campaign mission.' :
      current < 3 ? 'Beacon lit! ' + levels[chapterBiome[current + 1]][0] + ' is open.' :
      'Chapter complete. Next: ' + chapterTitles[current + 1] + '.');
  } catch (error) {
    if (before) active.campaignChapters = before;
    else delete active.campaignChapters;
    active.coins = previousCoins;
    collection();
    message('Could not save this chapter. ' + error.message);
  } finally { busy = false; }
  if ((active.campaignChapters?.length ?? 0) > current) playCampaignScene();
});

byId('campaignTravel').addEventListener('click', () => {
  if (!active) return;
  const chapter = active.campaignChapters?.length ?? 0;
  if (chapter < chapterTitles.length) travelTo(chapterBiome[chapter]);
});

function renderTutorial() {
  const panel = byId('tutorial');
  panel.hidden = !active.tutorial;
  if (!active.tutorial) return;
  const steps = [
    [Boolean(active.seedsFound?.[0]?.length), 'Follow the seed compass to the pink starter seed near camp.'],
    [Boolean(active.garden?.seeded), 'Open the Garden and plant the seed in your pot.'],
    [Boolean(active.garden?.harvested), 'Wait eight seconds, harvest your berries, and return to the world.'],
    [Boolean(active.tamed.length), 'Return to camp, aim at Branchuff, and offer it a berry.']
  ];
  const next = steps.findIndex(([complete]) => !complete);
  byId('tutorialNext').textContent = next < 0 ?
    'Tutorial complete. Explore, spend skill points, or visit the Battle Shop for a sword pack.' :
    'Step ' + (next + 1) + ' of ' + steps.length + ' · ' + steps[next][1];
  byId('tutorialGarden').hidden = next !== 1 && next !== 2;
  byId('tutorialShop').hidden = next !== -1;
}

function renderConquerorTrial() {
  const claimed = active.conquerorTrials?.includes(active.level);
  const trials = conquerorTrial(active, active.level);
  const list = byId('conquerorTrial');
  list.replaceChildren(...trials.map(([label, complete]) => {
    const row = document.createElement('li');
    row.textContent = (complete ? '✓ ' : '') + label;
    return row;
  }));
  const claim = byId('claimConqueror');
  claim.textContent = claimed ? 'Trial complete' : 'Complete this biome’s trial';
  claim.disabled = Boolean(claimed) || !trials.every(([, complete]) => complete);
}

function conquerorLevel() {
  return active?.conquerorTrials?.length || 0;
}

function activateConqueror() {
  if (!active || room || practice || busy) return;
  const tier = conquerorLevel();
  if (!tier) { message('Complete a Conqueror’s Haki trial in the Skill Tree first.'); return; }
  if (Date.now() < (active.conquerorReadyAt ?? 0)) { message('Conqueror’s Haki is recharging.'); return; }
  const now = performance.now();
  hakiStarted = now;
  conquerorUntil = now + 3300 + tier * 600;
  hakiUntil = Math.max(hakiUntil, conquerorUntil);
  hakiReadyAt = Math.max(hakiReadyAt, conquerorUntil);
  active.conquerorReadyAt = Date.now() + 75000;
  for (const sloth of sloths) {
    if (Math.hypot(active.x - sloth.x, active.y - sloth.y) <= 5 + tier) {
      sloth.conquerorStun = conquerorUntil;
      sloth.attackAt = 0;
    }
  }
  if (boss?.health && Math.hypot(active.x - boss.x, active.y - boss.y) <= 5 + tier) {
    boss.attackAt = 0;
    boss.readyAt = Math.max(boss.readyAt, now + 2300 + tier * 250);
  }
  message('Conqueror’s Haki! Nearby sloths are stunned and your blows hit harder.');
  persist().catch(error => message('Could not save your Haki cooldown. ' + error.message));
}

byId('claimConqueror').addEventListener('click', () => {
  if (!active || room || practice || busy || active.conquerorTrials?.includes(active.level) ||
      !conquerorTrial(active, active.level).every(([, complete]) => complete)) return;
  (active.conquerorTrials ??= []).push(active.level);
  saveUpdate('Conqueror’s Haki reached rank ' + conquerorLevel() + '. Press Shift+H or tap Conqueror.');
});
for (const id of ['conquerorUse', 'conquerorTouch']) byId(id).addEventListener('click', activateConqueror);

function activateHaki() {
  if (!active || room || practice || busy || !hasSkill(active, 'canopy-haki')) return;
  const now = performance.now();
  if (now < hakiReadyAt) return;
  const mastered = hasSkill(active, 'haki-mastery');
  hakiStarted = now;
  hakiUntil = now + (mastered ? 12000 : 8000);
  hakiReadyAt = now + (mastered ? 20000 : 26000);
  const interrupted = boss?.attackAt && Math.hypot(active.x - boss.x, active.y - boss.y) <= 3.2;
  if (interrupted) {
    boss.attackAt = 0;
    boss.readyAt = now + 1900;
  }
  message(interrupted ? 'Haki interrupted ' + boss.name + '! Strike while it recovers.' :
    'Canopy Haki active. Stronger hits, reduced damage, and calmer sloths.');
}
byId('hakiUse').addEventListener('click', activateHaki);
byId('hakiTouch').addEventListener('click', activateHaki);

function renderSkillTree() {
  const points = skillPoints(active);
  byId('skillPoints').textContent = points + ' skill ' + (points === 1 ? 'point' : 'points') + ' available';
  byId('skillBranches').replaceChildren(...skillBranches.map(branch => {
    const card = document.createElement('article');
    const heading = document.createElement('h3');
    heading.textContent = branch.title;
    card.append(heading);
    branch.skills.forEach((skill, i) => {
      const row = document.createElement('div');
      row.className = 'skill-node';
      const name = document.createElement('strong');
      name.textContent = skill.name;
      const description = document.createElement('p');
      description.textContent = skill.description;
      const button = action(hasSkill(active, skill.id) ? 'Unlocked' : 'Unlock · ' + skill.cost + ' points', () => {
        if (busy || !canUnlock(active, skill, branch.skills[i - 1])) return;
        (active.skills ??= []).push(skill.id);
        saveUpdate('Unlocked ' + skill.name + '.');
      });
      button.disabled = !canUnlock(active, skill, branch.skills[i - 1]);
      if (i && !hasSkill(active, branch.skills[i - 1])) button.title = 'Unlock ' + branch.skills[i - 1].name + ' first.';
      row.append(name, description, button);
      card.append(row);
    });
    return card;
  }));
  const fruitSelect = byId('fruitSelect');
  const selectedFruit = fruitSelect.value;
  const given = Object.values(active.slothFruits || {});
  const available = (active.fruits || []).filter(index => !given.includes(index));
  fruitSelect.replaceChildren(...available.map(index => new Option(fruits[index].name + ' · ' + fruits[index].rarity, index)));
  fruitSelect.disabled = !available.length;
  if (!available.length) fruitSelect.add(new Option('No fruit available', ''));
  else if (available.includes(Number(selectedFruit)) && selectedFruit !== '') fruitSelect.value = selectedFruit;
  else if (available.includes(active.equippedFruit)) fruitSelect.value = active.equippedFruit;
  renderFruitChoice();
}

function selectedFruitIndex() {
  const value = byId('fruitSelect').value;
  return value === '' ? -1 : Number(value);
}

function renderFruitChoice() {
  const index = selectedFruitIndex(), fruit = fruits[index];
  const eaten = active.eatenFruits?.includes(index);
  const uses = active.fruitMastery?.[index] || 0;
  const tier = masteryTier(uses);
  byId('fruitEffect').textContent = fruit ?
    fruit.description + ' · ' + (eaten ? 'Mastery ' + uses + '/8' : 'Eat to learn the power') +
      ' · ' + (tier >= 1 ? fruit.awakened + ': ' + fruit.upgrade : 'Awakened ability unlocks at 3 uses') :
    'Find the gold treasure map on the trail to reveal fruit locations. Rare fruits are deeper in the biome.';
  const eat = byId('eatFruit');
  eat.textContent = eaten ? 'Equip power' : 'Eat fruit';
  eat.disabled = !fruit || (eaten && active.equippedFruit === index);
  const recipient = byId('fruitSloth');
  const selected = recipient.value;
  recipient.replaceChildren(new Option('Choose a sloth', ''), ...active.tamed
    .filter(id => ownsSloth(active, id) && active.slothFruits?.[id] === undefined)
    .map(id => new Option(slothStats(active, id).name + ' #' + (id + 1), id)));
  if ([...recipient.options].some(option => option.value === selected)) recipient.value = selected;
  recipient.disabled = !fruit || eaten;
  byId('feedFruit').disabled = !fruit || eaten || recipient.value === '';
  byId('fruitTradeoff').textContent = fruit && !eaten ? 'Sloth effect · ' +
    (fruit.speed > 0 ? '+' : '') + fruit.speed + ' speed · ' +
    (fruit.strength > 0 ? '+' : '') + fruit.strength + ' strength' : '';
}

function fruitLocations() {
  if (practice || room || !active) return [];
  const level = active.level;
  const glade = 25 + level * 6 + (active.seed >>> (level * 3)) % 7;
  const sites = [{ index: level, x: 11.5 + level * 3, y: 3.5 },
    { index: level + 4, x: glade + .5, y: 3.5 }];
  return sites.filter(spot => !active.fruits?.includes(spot.index) &&
    (spot.index < 4 || active.treasureMaps?.includes(level)) &&
    (spot.index !== 7 || foundSeeds(active, level) >= 3));
}

function treasureChestLocation() {
  if (practice || room || !active || active.openedTreasureChests?.includes(active.level)) return null;
  return { x: 7.5 + active.level * 2, y: 3.5 };
}

function collectTreasureChest() {
  const spot = treasureChestLocation();
  if (!spot || Math.hypot(active.x - spot.x, active.y - spot.y) >= .65) return;
  const items = openTreasureChest(active, active.level);
  if (!items.length) return;
  const loot = byId('chestLoot');
  loot.hidden = false;
  loot.textContent = 'Treasure chest opened · ' + items.join(' · ');
  seedRouteKey = null;
  saveUpdate('Chest rewards added to your inventory.');
}

function collectFruit() {
  const spot = fruitLocations().find(site => Math.hypot(active.x - site.x, active.y - site.y) < .65);
  if (!spot) return;
  (active.fruits ??= []).push(spot.index);
  saveUpdate('Found ' + fruits[spot.index].name + '! Eat it or feed it to a sloth in Skill Tree and Fruits.');
}

function usingFruit(effect, now) {
  return fruitEffect?.effect === effect && now < fruitEffect.until;
}

function useFruit(awakened = false) {
  if (room) {
    if (room.mode === 'duel' && room.peer && !room.result && room.player.fruit !== null && Date.now() >= room.player.powerAt) room.power = true;
    return;
  }
  if (!active || practice || busy || active.equippedFruit === undefined ||
      Date.now() < (active.fruitReadyAt ?? 0)) return;
  const index = active.equippedFruit;
  const fruit = fruits[index];
  if (!active.eatenFruits?.includes(index)) { message('Eat the fruit in Skill Tree and Fruits first.'); return; }
  const uses = active.fruitMastery?.[index] || 0;
  const tier = masteryTier(uses);
  if (awakened && tier < 1) { message('Use this fruit power 3 times to awaken its second ability.'); return; }
  if (fruit.effect === 'gale' || fruit.effect === 'dawn') resetSprint();
  if (fruit.effect === 'heal') {
    if (active.health >= maxHealth) { message('Your health is already full.'); return; }
    active.health = Math.min(maxHealth, active.health + (awakened ? 65 : 40));
    renderHealth();
  }
  fruitEffect = { effect: fruit.effect, awakened, until: performance.now() + fruit.duration + (awakened && fruit.duration ? 3500 : 0) };
  (active.fruitMastery ??= {})[index] = Math.min(8, uses + 1);
  active.fruitReadyAt = Date.now() + (tier === 2 ? 18000 : 25000);
  saveUpdate((awakened ? fruit.awakened + '! ' + fruit.upgrade : fruit.name + '! ' + fruit.description) +
    (uses === 2 ? ' Awakened ability unlocked.' : uses === 7 ? ' Mastered! Future cooldowns are shorter.' : ''));
}

byId('fruitUse').addEventListener('click', () => useFruit());
byId('fruitAwakened').addEventListener('click', () => useFruit(true));
byId('fruitSelect').addEventListener('change', renderFruitChoice);
byId('fruitSloth').addEventListener('change', renderFruitChoice);
byId('eatFruit').addEventListener('click', () => {
  if (!active || busy) return;
  const index = selectedFruitIndex();
  if (active.eatenFruits?.includes(index)) active.equippedFruit = index;
  else if (!assignFruit(active, index)) return;
  saveUpdate('Equipped ' + fruits[index].name + ' power.');
});
byId('feedFruit').addEventListener('click', () => {
  const value = byId('fruitSloth').value, index = selectedFruitIndex();
  if (!active || busy || value === '' || !ownsSloth(active, Number(value))) return;
  const id = Number(value);
  if (!confirm('Give ' + fruits[index].name + ' to ' + slothStats(active, id).name + '? This consumes the fruit.')) return;
  if (assignFruit(active, index, id)) saveUpdate(slothStats(active, id).name + ' gained ' + fruits[index].name + '.');
});

function saveUpdate(text) {
  wildSpawns = wildSpawns.filter(sloth => !encounterResolved(active, sloth.id));
  collection();
  renderFieldReport();
  message(text);
  persist().catch(error => message('Save failed. ' + error.message));
}

function enter(world) {
  byId('chestLoot').hidden = true;
  active = world;
  fruitEffect = null;
  itemWardUntil = 0;
  hakiUntil = hakiReadyAt = 0;
  hakiStarted = -Infinity;
  conquerorUntil = 0;
  byId('play').classList.toggle('practice-mode', Boolean(practice));
  byId('play').classList.toggle('room-mode', Boolean(room));
  byId('leave').textContent = room ? 'Leave room' : practice ? 'Leave practice' : 'Save & return';
  active.level ??= 0;
  active.health ??= maxHealth;
  active.rolls ??= levels.map(() => 0);
  active.sold ??= [];
  active.coins ??= active.tamed.length * 8;
  outingStart = fieldCounts(active);
  lastPositionSave = performance.now();
  byId('saveStatus').textContent = room ? 'Room ' + room.code : practice ? 'Training only' : 'Saved';
  renderFieldReport();
  const worldQuery = practice ? '' : '?world=' + encodeURIComponent(active.id);
  byId('shopLink').href = '/shop.html' + worldQuery;
  byId('gardenLink').href = '/garden.html' + worldQuery;
  byId('tutorialGarden').href = '/garden.html' + worldQuery;
  byId('campaignGarden').href = '/garden.html' + worldQuery;
  byId('tutorialShop').href = '/shop.html' + worldQuery;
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
  climbHeight = 0;
  playerClimb = null;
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
  message(room ? 'Room code ' + room.code + ' · Share it with your friend.' : practice ? 'Use the checklist to try the controls.' : world.rules >= 7 && !world.seedsFound?.some(sites => sites.length)
    ? 'There is a starter seed near camp. Follow the seed compass, then plant it in the Garden.'
    : '');
  collection();
  if (practice) updatePractice();
  renderHealth();
  canvas.focus();
  last = 0;
  frame = requestAnimationFrame(tick);
  queueMicrotask(() => { if (active === world) playCampaignScene(); });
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
    terrain.fillStyle = tile === 3 ? '#777b83' : tile ? '#263c35' : '#91b77b';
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
  const companion = byId('companionHint');
  const hint = room || practice ? '' : companionHint();
  companion.hidden = !hint;
  if (companion.textContent !== hint) companion.textContent = hint;
  byId('timeOfDay').textContent = active.night ? 'Night' : 'Day';
  const hakiTime = now < hakiUntil ? Math.ceil((hakiUntil - now) / 1000) :
    now < hakiReadyAt ? Math.ceil((hakiReadyAt - now) / 1000) : 0;
  for (const id of ['hakiUse', 'hakiTouch']) {
    const haki = byId(id);
    haki.hidden = Boolean(room || practice || !hasSkill(active, 'canopy-haki'));
    haki.disabled = now < hakiReadyAt;
    haki.classList.toggle('haki-active', now < hakiUntil);
    const hakiLabel = now < hakiUntil ? 'Haki active · ' + hakiTime + 's' :
      hakiTime ? 'Haki · ' + hakiTime + 's' : id === 'hakiTouch' ? 'Haki' : 'Use Haki';
    if (haki.textContent !== hakiLabel) haki.textContent = hakiLabel;
  }
  const conquerorWait = Math.max(0, Math.ceil(((active.conquerorReadyAt || 0) - Date.now()) / 1000));
  for (const id of ['conquerorUse', 'conquerorTouch']) {
    const control = byId(id);
    control.hidden = Boolean(room || practice || !conquerorLevel());
    control.disabled = conquerorWait > 0;
    const label = conquerorWait ? 'Conqueror · ' + conquerorWait + 's' : 'Conqueror';
    if (control.textContent !== label) control.textContent = label;
  }
  const canClimb = !room && !practice && !practiceFight && Boolean(playerClimb || nearbyClimbableTree(active, cell));
  const climbLabel = playerClimb?.direction < 0 ? 'Climb tree' : playerClimb ? 'Descend' : 'Climb tree';
  for (const id of ['climbPlayer', 'touchClimb']) {
    const button = byId(id);
    button.disabled = !canClimb;
    if (button.textContent !== climbLabel) button.textContent = climbLabel;
  }
  const climbStatus = playerClimb ? climbHeight >= canopyHeight ? 'In the canopy' :
    playerClimb.direction < 0 ? 'Descending' : 'Climbing' : canClimb ? 'Tree within reach · C to climb' : '';
  if (byId('playerClimbStatus').textContent !== climbStatus) byId('playerClimbStatus').textContent = climbStatus;
  const bossStatus = byId('bossStatus');
  const bossDistance = boss ? Math.hypot(boss.x - active.x, boss.y - active.y) : Infinity;
  const bossText = boss && boss.health ? bossDistance < 9 ?
    boss.name + ' · ' + boss.health + '/' + boss.maxHealth + ' HP' +
      ' · ' + cue(boss) :
    'Boss trail · ' + boss.name + ' is ' + compassDirection(active, boss) + '.' :
    active.bossWins?.includes(active.level) ? 'Biome boss defeated.' : '';
  if (bossStatus.textContent !== bossText) bossStatus.textContent = bossText;
  const fruit = room ? (room.mode === 'duel' ? fruits[room.player.fruit] : null) :
    active.eatenFruits?.includes(active.equippedFruit) ? fruits[active.equippedFruit] : null;
  const mastery = masteryTier(active.fruitMastery?.[active.equippedFruit]);
  const awaken = byId('fruitAwakened');
  awaken.hidden = !fruit || mastery < 1 || Boolean(practice || room);
  awaken.disabled = Date.now() < (active.fruitReadyAt ?? 0);
  if (fruit && awaken.textContent !== fruit.awakened) awaken.textContent = fruit.awakened;
  const wait = Math.max(0, Math.ceil(((room?.player.powerAt || active.fruitReadyAt || 0) - Date.now()) / 1000));
  const use = byId('fruitUse');
  use.hidden = !fruit || Boolean(practice);
  use.disabled = wait > 0;
  const powerLabel = fruit ? (wait ? fruit.name + ' · ' + wait + 's' : 'Use ' + fruit.name) : '';
  if (use.textContent !== powerLabel) use.textContent = powerLabel;
  byId('lanternToggle').hidden = !active.night;
  const rescueCompass = byId('rescueCompass');
  rescueCompass.hidden = !rescue;
  if (rescue) {
    const destination = rescue.escorting ? camp : rescue;
    const guided = ownsSloth(active, active.companion) && companionProfile(active, active.companion).bonded &&
      companionProfile(active, active.companion).role === 2;
    const cue = (rescue.escorting ? 'Escort to camp' : guided ? 'Companion picked up the rescue trail' : 'Rescue call') + ' · ' +
      compassDirection(active, destination) + ' · ' + Math.ceil(Math.hypot(active.x - destination.x, active.y - destination.y)) + ' blocks';
    if (rescueCompass.textContent !== cue) rescueCompass.textContent = cue;
  }
  byId('campReturn').disabled = Boolean(rescue?.escorting) || Math.hypot(active.x - camp.x, active.y - camp.y) <= 1;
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
  if (target && !target.boss && !practice && target.kind !== lastFoodTarget) {
    lastFoodTarget = target.kind;
    const link = byId('targetFoodLink');
    link.href = '/shop.html?world=' + encodeURIComponent(active.id) + '&trust=' + minimumFoodPower(target.kind);
    link.textContent = 'Find food for ' + varieties[target.kind][0];
    link.hidden = false;
  }
  const x = Math.floor(active.x), y = Math.floor(active.y);
  const found = active.seedsFound?.[active.level] || [];
  const hasMap = active.treasureMaps?.includes(active.level);
  const goldMap = treasureChestLocation();
  const fruitSites = fruitLocations();
  const key = x + ',' + y + ':' + found.length + ':' + (hasMap ? fruitSites.length : 'map');
  if (key !== seedRouteKey) {
    seedRouteKey = key;
    seedRoute = nextSeedStep(grid, x, y, seedTiles, found);
    const treasureSites = goldMap ? [goldMap] : hasMap ? fruitSites : [];
    treasureRoute = treasureSites.length ? nextSeedStep(grid, x, y,
      treasureSites.map(site => [Math.floor(site.x), Math.floor(site.y)]), []) : null;
  }
  byId('seedCompass').textContent = practice ? '' : seedRoute
    ? 'Seed ' + compassDirection(active, { x: seedRoute.step.x + .5, y: seedRoute.step.y + .5 }) +
      ' · ' + seedRoute.distance + ' tiles by trail'
    : 'All seeds found here';
  const trail = byId('treasureCompass');
  const treasureText = treasureRoute ?
    (goldMap ? 'Treasure chest ' : 'Fruit ') +
      compassDirection(active, { x: treasureRoute.step.x + .5, y: treasureRoute.step.y + .5 }) +
      ' · ' + treasureRoute.distance + ' tiles by trail' :
    hasMap && active.level === 3 && foundSeeds(active, 3) < 3 && !active.fruits?.includes(7)
      ? 'Summit map clue: find 3 Summit seeds to reveal the mythic fruit.' : '';
  if (trail.textContent !== treasureText) trail.textContent = treasureText;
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
  if (goldMap) {
    mapCtx.fillStyle = '#ffc65c';
    mapCtx.fillRect(goldMap.x * scale - 2, goldMap.y * scale - 2, 4, 4);
  }
  if (hasMap) for (const fruitSpot of fruitSites) {
    mapCtx.fillStyle = fruits[fruitSpot.index].color;
    mapCtx.fillRect(fruitSpot.x * scale - 2, fruitSpot.y * scale - 2, 4, 4);
  }
  if (boss?.health) {
    mapCtx.fillStyle = '#ec5370';
    mapCtx.beginPath();
    mapCtx.moveTo(boss.x * scale, boss.y * scale - 3);
    mapCtx.lineTo(boss.x * scale + 3, boss.y * scale + 2);
    mapCtx.lineTo(boss.x * scale - 3, boss.y * scale + 2);
    mapCtx.fill();
  }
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
  if (room?.sloths?.length) {
    mapCtx.fillStyle = '#ffae60';
    for (const sloth of room.sloths) mapCtx.fillRect(sloth.x * scale - 1, sloth.y * scale - 1, 3, 3);
  }
  if (room?.peer && !room.peer.hiddenOnMap) {
    mapCtx.fillStyle = '#39dfe6';
    mapCtx.fillRect(room.peer.x * scale - 2, room.peer.y * scale - 2, 4, 4);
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
  const key = sprite.sloth.boss ? sprite.sloth.name : sprite.sloth.dummy ? 'dummy' : sprite.sloth.kind;
  if (!slothSurfaces.has(key)) {
    const pixels = sprite.sloth.boss ?
      bossPixels(sprite.sloth) : sprite.sloth.dummy ?
      [[7, 4, 3, 12, '#7b502f'], [3, 1, 11, 10, '#bc8750'], [5, 3, 7, 6, '#fff3d4'],
        [7, 4, 3, 4, '#a73b35']] : slothPixels[sprite.sloth.kind];
    slothSurfaces.set(key, shadedSloth(pixels));
  }
  const image = slothSurfaces.get(key);
  const size = scale * (sprite.sloth.boss ? 1.32 + (sprite.sloth.tier??0)*.12 : .72);
  const left = sprite.screen - size / 2;
  const elevation = sprite.sloth.elevation || 0;
  const climbing = ['up', 'down'].includes(sprite.sloth.climb?.phase);
  const reach = climbing ? Math.sin(now / 125) * scale * .014 : 0;
  const top = horizon + scale * (eyeHeight - .03 - elevation) - size + stride + reach;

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

let canopyShade = ctx.createRadialGradient(width * .53, height * .38, height * .18,
  width * .53, height * .38, width * .67);
canopyShade.addColorStop(0, '#10282100');
canopyShade.addColorStop(1, '#091d2455');
const sunShaft = ctx.createLinearGradient(0, 0, 0, height);
sunShaft.addColorStop(0, '#fff0ad08');
sunShaft.addColorStop(.52, '#fff0ad22');
sunShaft.addColorStop(1, '#fff0ad00');

function drawAtmosphere(cosine, sine) {
  ctx.fillStyle = canopyShade;
  ctx.fillRect(0, 0, width, height);
  if (active.night) return;
  const forward = Math.cos(.38) * cosine + Math.sin(.38) * sine;
  if (forward < .65) return;
  const source = width / 2 + (Math.sin(.38) * cosine - Math.cos(.38) * sine) * focal / forward;
  ctx.fillStyle = sunShaft;
  ctx.beginPath();
  for (const [offset, spread] of [[-170, 35], [-20, 54], [122, 29]]) {
    ctx.moveTo(source + offset, horizon - height * .7);
    ctx.lineTo(source + offset + spread * 4, horizon + height * .62);
    ctx.lineTo(source + offset + spread * 2.5, horizon + height * .62);
    ctx.closePath();
  }
  ctx.fill();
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
    const treeHeight = 2.75 + variation * 1.25;
    const mineralRidge = hit.material === 3;
    const wallHeight = isTree ? treeHeight : mineralRidge ?
      2.4 + active.level * .78 + variation * 1.5 + Math.sin(hit.u * Math.PI) * .58 : 1;
    const top = bottom - scale * wallHeight;
    const wall = isTree ? art.bark : art.stone;
    const crown = top - scale * (.12 + hit.curve * .48);
    const foliageHeight = scale * (.8 + hit.curve * 1.15);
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
  target = sightingTarget = null;
  let visibleClimber = null;
  const sprites = [];
  for (const sloth of sloths) {
    if (!canEncounter(active, sloth)) continue;
    const dx = sloth.x - active.x, dy = sloth.y - active.y;
    const distance = dx * c + dy * s;
    if (distance < .16) continue;
    sprites.push({ sloth, distance, screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  if (rescue && !rescue.escorting) {
    const dx = rescue.x - active.x, dy = rescue.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .2 && distance < 20) sprites.push({ sloth: { rescue: true, kind: 0 }, distance,
      screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  if (boss?.health) {
    const dx = boss.x - active.x, dy = boss.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .2 && distance < 24) sprites.push({ sloth: boss, distance,
      screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  for (const sloth of room?.sloths ?? []) {
    const dx = sloth.x - active.x, dy = sloth.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .2 && distance < 20) sprites.push({ sloth: { ...sloth, shared: true, running: true }, distance,
      screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  if (room?.peer) {
    const dx = room.peer.x - active.x, dy = room.peer.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .2) sprites.push({ sloth: { peer: room.peer }, distance,
      screen: width / 2 + (dy * c - dx * s) * focal / distance });
  }
  sprites.sort((a, b) => b.distance - a.distance);
  for (const sprite of sprites) {
    if (sprite.sloth.peer) {
      const stride = now < room.peerMovingUntil ? Math.sin(now / 90) * .085 : 0;
      drawPlayerModel(ctx, sprite.sloth.peer, active, { cosine: c, sine: s, focal, horizon, eyeHeight, width, distance: sprite.distance }, depths, stride);
      continue;
    }
    drawSloth(sprite, depths, now);
    if (sprite.sloth.rescue) continue;
    if (sprite.sloth.boss && sprite.sloth.attackAt) {
      const col = Math.round(sprite.screen);
      if (col >= 0 && col < width && sprite.distance < depths[col]) {
        ctx.fillStyle = '#ff9c6d';
        ctx.font = 'bold 22px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('!', sprite.screen, horizon + (eyeHeight - .8) * focal / sprite.distance);
      }
    }
    const mid = Math.round(sprite.screen);
    if (sprite.sloth.elevation > .15 && sprite.distance < 10 && mid >= 0 && mid < width &&
        sprite.distance < depths[mid]) visibleClimber = sprite.sloth;
    const scale = focal / sprite.distance;
    const elevation = sprite.sloth.elevation || 0;
    const bodySize = sprite.sloth.boss ? 1.32 + (sprite.sloth.tier??0)*.12 : .72;
    const projectedHead = horizon + scale * (eyeHeight - bodySize - .03 - elevation);
    const projectedFeet = horizon + scale * (eyeHeight - elevation);
    if (screenCenter < projectedHead || screenCenter > projectedFeet ||
        sprite.distance >= depths[width / 2] || Math.abs(sprite.screen - width / 2) >= scale * bodySize * .43) continue;
    const range = Math.hypot(sprite.sloth.x - active.x, sprite.sloth.y - active.y);
    if (range <= 2.9 && elevation <= .08) target = sprite.sloth;
    if (binoculars && range <= 15 && !sprite.sloth.boss && !sprite.sloth.shared) sightingTarget = sprite.sloth;
  }
  const binocularStatus = byId('binocularStatus');
  const observedLabel = sightingTarget ?
    varieties[sightingTarget.kind][0] + ' · ' +
      Math.round(Math.hypot(sightingTarget.x - active.x, sightingTarget.y - active.y)) + ' blocks away' : '';
  if (binocularStatus.textContent !== observedLabel) binocularStatus.textContent = observedLabel;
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
  const scroll = treasureChestLocation();
  if (scroll) {
    const dx = scroll.x - active.x, dy = scroll.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .25 && distance < 16) {
      const col = Math.round(width / 2 + (dy * c - dx * s) * focal / distance);
      if (col >= 0 && col < width && distance < depths[col]) {
        const size = Math.max(4, Math.min(20, focal / distance * .055));
        const y = horizon + focal / distance * (eyeHeight - .22) + Math.sin(now / 260) * 2;
        ctx.fillStyle = '#603a22';
        ctx.fillRect(col - size * .7, y - size * .47, size * 1.4, size * .88);
        ctx.fillStyle = '#c98642';
        ctx.fillRect(col - size * .65, y - size * .43, size * 1.3, size * .36);
        ctx.fillStyle = '#ffe086';
        ctx.fillRect(col - size * .12, y - size * .09, size * .24, size * .33);
      }
    }
  }
  for (const fruitSpot of fruitLocations()) {
    const dx = fruitSpot.x - active.x, dy = fruitSpot.y - active.y;
    const distance = dx * c + dy * s;
    if (distance > .25 && distance < 18) {
      const screen = Math.round(width / 2 + (dy * c - dx * s) * focal / distance);
      if (screen >= 0 && screen < width && distance < depths[screen]) {
        const radius = Math.max(3, Math.min(20, focal / distance * .065));
        const y = horizon + focal / distance * (eyeHeight - .22) + Math.sin(now / 240) * 2;
        ctx.fillStyle = fruits[fruitSpot.index].color;
        ctx.beginPath();
        ctx.arc(screen, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9dfaa';
        ctx.fillRect(screen - radius * .4, y - radius * .45, radius * .48, radius * .22);
      }
    }
  }
  if (active.night) {
    ctx.fillStyle = nightShade;
    ctx.fillRect(0, 0, width, height);
    if (lantern) {
      ctx.fillStyle = lanternGlow;
      ctx.fillRect(0, 0, width, height);
    }
  }
  drawAtmosphere(c, s);
  drawTaming(now);
  const swing = Math.max(0, 1 - (now - lastSwing) / 260);
  ctx.save();
  ctx.translate(width * .86, height + 5);
  ctx.rotate(-.53 - swing * .8);
  const steel = ctx.createLinearGradient(-7, 0, 7, 0);
  steel.addColorStop(0, '#506a82');
  steel.addColorStop(.46, now < hakiUntil ? '#f2a7ff' : equippedSword(active).color);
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
  if (now < hakiUntil) drawHakiAura(now);
  ctx.fillStyle = target || sightingTarget ? '#ffdc69' : '#fff';
  ctx.fillRect(width / 2 - 7, screenCenter - 1, 14, 2);
  ctx.fillRect(width / 2 - 1, screenCenter - 7, 2, 14);
  if (binoculars) {
    ctx.fillStyle = '#08191ebd';
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.ellipse(width / 2, screenCenter, width * .41, height * .44, 0, 0, Math.PI * 2);
    ctx.fill('evenodd');
    if (sightingTarget) {
      ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff4dc';
      ctx.fillText(varieties[sightingTarget.kind][0] + ' · Wildlife journal', width / 2, height - 31);
    }
  }
  if (boss?.health && Math.hypot(boss.x-active.x,boss.y-active.y)<6 && clearPath(boss)) {
    const w=Math.min(380,width-20), x=(width-w)/2;
    ctx.save();
    if(target && !target.boss) ctx.translate(0,72);
    ctx.fillStyle='#111927ed';
    ctx.fillRect(x,6,w,65);
    ctx.fillStyle='#593044';
    ctx.fillRect(x+10,31,w-20,7);
    ctx.fillStyle=boss.color;
    ctx.fillRect(x+10,31,(w-20)*boss.health/boss.maxHealth,7);
    ctx.font='bold 15px system-ui';
    ctx.textAlign='center';
    ctx.fillStyle='#fff4dc';
    ctx.fillText(boss.name+' · Phase '+phase(boss)+' · '+boss.health+'/'+boss.maxHealth,width/2,24,w-18);
    ctx.fillStyle=boss.attackAt?'#ffbf7b':'#bdefd4';
    ctx.fillText(cue(boss),width/2,57,w-16);
    if(boss.attackAt && !room) ctx.fillRect(x+10,63,(w-20)*Math.max(0,1-(boss.attackAt-now)/boss.duration),4);
    ctx.restore();
  }
  if(target?.boss)return;
  if (target?.shared) {
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#172839dc';
    ctx.fillRect(width / 2 - 180, 14, 360, 50);
    ctx.fillStyle = '#fff4dc';
    ctx.fillText(varieties[target.kind][0] + ' · ' + target.health + ' HP', width / 2, 33, width - 8);
    ctx.fillText(target.hits + '/' + trustNeeded(target.kind) + ' trust · Offer camp food', width / 2, 52, width - 8);
    return;
  }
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
      target.hits + '/' + trustNeeded(target.kind) + ' trust', width / 2, 31, width - 8);
    ctx.fillText('Needs food with at least +' + minimumFoodPower(target.kind) + ' trust', width / 2, 49, width - 8);
    const health = swordHealth(target);
    ctx.fillText('Sword HP ' + health.remaining + '/' + health.max, width / 2, 66, width - 8);
  }
}

function drawHakiAura(now) {
  const elapsed = now - hakiStarted;
  ctx.save();
  const glow = ctx.createRadialGradient(width / 2, height / 2, height * .38, width / 2, height / 2, width * .59);
  glow.addColorStop(0, '#491c8000');
  glow.addColorStop(1, now < conquerorUntil ? '#bf6322bd' : '#701cb69c');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  if (elapsed < 640) {
    const phase = elapsed / 640;
    ctx.globalAlpha = (1 - phase) * .85;
    ctx.strokeStyle = now < conquerorUntil ? '#fff1aa' : '#f4c2ff';
    ctx.lineWidth = 3 + 6 * (1 - phase);
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, 35 + phase * width * .63, 24 + phase * height * .68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = now < conquerorUntil ? '#ffb651' : '#bb79ff';
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9;
      const x = Math.cos(angle), y = Math.sin(angle);
      const reach = 33 + phase * 260;
      ctx.beginPath();
      ctx.moveTo(width / 2 + x * reach, height / 2 + y * reach * .68);
      ctx.lineTo(width / 2 + x * (reach + 20) - y * 8, height / 2 + y * (reach + 20) * .68 + x * 8);
      ctx.lineTo(width / 2 + x * (reach + 43), height / 2 + y * (reach + 43) * .68);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function isCrouching() {
  return crouched || keys.has('ShiftLeft') || keys.has('ShiftRight');
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, .05) : 0;
  last = now;
  if (glide.open || sceneDialog.open) {
    sampleTime = sampleFrames = 0;
    frame = requestAnimationFrame(tick);
    return;
  }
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
  const challenge = practice || room ? { speed: 1 } : challengeEffects(active.level, active.x, active.y, now);
  const sneaking = isCrouching();
  const sprint = sprintFrame(stamina, exhausted, !sneaking && (stickSprinting || sprintToggle || keys.has('KeyE')),
    Boolean(forward || strafe), dt, hasSkill(active, 'deep-breath') ? 19.6 : 28);
  stamina = sprint.stamina;
  exhausted = sprint.exhausted;
  const walkingSpeed = hasSkill(active, 'trail-pace') ? 3.584 : 3.2;
  const onlineEffect = room && Date.now() < room.player.effectUntil ? fruits[room.player.fruit]?.effect : null;
  const roomBoost = ['gale', 'dawn'].includes(onlineEffect) ? 1.28 : 1;
  const boost = !sneaking && (usingFruit('gale', now) || usingFruit('dawn', now) || (usingFruit('veil', now) && fruitEffect.awakened)) ? (fruitEffect.awakened ? 1.48 : 1.28) : 1;
  const speed = dt * (sneaking ? 1.65 : sprint.sprinting ? 5.1 : walkingSpeed) * boost * roomBoost * challenge.speed / Math.max(1, Math.hypot(forward, strafe));
  const beforeX = active.x, beforeY = active.y;
  if (!room?.result && !playerClimb) move((c * forward - s * strafe) * speed, (s * forward + c * strafe) * speed);
  if (!busy) playFootsteps(Math.hypot(active.x - beforeX, active.y - beforeY),
    challenge.terrain, sneaking, sprint.sprinting);
  const heightGoal = sneaking ? .37 : .52;
  const groundedCamera = eyeHeight - jumpHeight - climbHeight;
  updatePlayerClimb(dt);
  if (dt && (jumpVelocity || jumpHeight)) {
    jumpHeight = Math.max(0, jumpHeight + jumpVelocity * dt - 4.9 * dt * dt);
    jumpVelocity = jumpHeight > 0 ? jumpVelocity - 9.8 * dt : 0;
  }
  eyeHeight = groundedCamera + jumpHeight + climbHeight + (heightGoal - groundedCamera) * (1 - Math.exp(-dt * 13));
  if (practice) {
    if (forward) updatePractice('walk');
    if (Math.abs(pitch) >= .12) updatePractice('look');
    if (jumpHeight > .14) updatePractice('jump');
    if (sneaking) updatePractice('crouch');
    if (sprint.sprinting) updatePractice('sprint');
  }
  if (!busy && !practice && !room && !playerClimb && challenge.push) move(0, challenge.push * dt);
  if (!busy && !practice && !room && !playerClimb && challenge.damage && now >= nextTerrainHit) {
    nextTerrainHit = now + 1100;
    const shield = usingFruit('ward', now) ? (fruitEffect.awakened ? .33 : .5) :
      usingFruit('dawn', now) && fruitEffect.awakened ? .5 : 1;
    const damage = Math.max(1, Math.ceil(challenge.damage * shield * difficultyFor(active).damage * (now < itemWardUntil ? .5 : 1)));
    active.health -= damage;
    const knockout = active.health <= 0;
    if (knockout) { Object.assign(active, camp, { health: maxHealth }); resetSprint(); resetView(); }
    hurtUntil = now + 180;
    renderHealth();
    message(knockout ? 'You returned to camp. Your collection is safe.' : 'Terrain damage · ' + damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  if (!busy && !practice && !room) autoWildSpawn(now);
  if (!busy && !practice && !room && !practiceFight) { collectSeed(); collectTreasureChest(); collectFruit(); updateRescue(); }
  const movingSloths = now < conquerorUntil ? sloths.filter(sloth => !(now < sloth.conquerorStun)) : sloths;
  if (!busy && !practice && !room) runWildSloths(active, movingSloths, now, dt, cell, clearPath, sneaking || usingFruit('veil', now) || now < hakiUntil || (target && active.food?.some(Boolean)));
  if (!busy && !practice && !room) playWildSlothSound(now, c, s);
  leaveTracks(active, sloths, now);
  const fruitShield = usingFruit('ward', now) ? (fruitEffect.awakened ? .33 : .5) :
    usingFruit('dawn', now) && fruitEffect.awakened ? .5 : 1;
  const damageScale = difficultyFor(active).damage * (now < itemWardUntil ? .5 : 1) * (hasSkill(active, 'thick-bark') ? .75 : 1) * fruitShield * (now < conquerorUntil ? .20 : now < hakiUntil ? .35 : 1);
  const strike = !busy && !room ? tickBoss(boss, active, now, jumpHeight) : 0;
  const bossDamage = strike && clearPath(boss) ? strike : 0;
  if (bossDamage && practiceFight) {
    practiceFight.hits++;
    renderCampActivities();
    message('Practice hit. Look for the follow-up, then move back in.');
  } else if (bossDamage) {
    const damage = Math.max(1, Math.round(bossDamage * damageScale));
    active.health -= damage;
    if (active.health <= 0) {
      Object.assign(active, camp, { health: maxHealth });
      boss = activeBoss();
      resetSprint();
      resetView();
      message('The boss sent you back to camp. Try again when ready.');
    } else message(boss.name + ' hit you for ' + damage + ' HP.');
    renderHealth();
    hurtUntil = now + 180;
    persist().catch(error => message('Save failed. ' + error.message));
  }
  const hit = busy || practice || room || practiceFight || climbHeight > .7 ? null : wildAttack(active, movingSloths, now, clearPath, damageScale);
  if (hit) {
    if (hit.respawned) { resetSprint(); resetView(); }
    hurtUntil = now + 180;
    renderHealth();
    message(hit.respawned ? 'You were knocked out and returned to camp. Your collection is safe.' :
      varieties[hit.sloth.kind][0] + ' hit you for ' + hit.damage + ' HP.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
  if (!busy && !practice && !room && (forward || strafe) && now - lastPositionSave >= 12000) {
    lastPositionSave = now;
    persist().catch(error => message('Autosave failed. ' + error.message));
  }
  if (room) syncRoom(now);
  draw(now);
  const observed = sightingTarget || (target?.boss ? null : target);
  if (!busy && !practice && !room && observed && recordSighting(active, observed.kind)) {
    renderWildlife();
    renderContracts();
    renderCampaign();
    if (sightingTarget) message('Logged ' + varieties[observed.kind][0] + ' in the wildlife journal.');
    persist().catch(error => message('Could not save your sighting. ' + error.message));
  }
  const cooling = now - lastSwing < swordRecovery(now);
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
  byId('previousFood').disabled = byId('nextFood').disabled = options.length < 2;
}

function bestFoodFor(kind) {
  const candidates = foods.map((_, item) => item).filter(item =>
    active.food?.[item] && foodPower(item) >= minimumFoodPower(kind));
  candidates.sort((a, b) => foodPower(a) - foodPower(b));
  return candidates[0];
}

function cycleFood(direction) {
  const selector = byId('tameFood');
  if (!active || room || practice || selector.disabled) return;
  selector.selectedIndex = (selector.selectedIndex + direction + selector.length) % selector.length;
  message('Selected ' + foods[Number(selector.value)][0] + '.');
}

byId('previousFood').addEventListener('click', () => cycleFood(-1));
byId('nextFood').addEventListener('click', () => cycleFood(1));

function tame() {
  if (target?.boss) { message('Biome bosses are battle encounters.'); return; }
  if (busy || !active || practice) return;
  if (room) {
    if (room.mode === 'explore' && target?.shared) room.offer = target.id;
    else if (room.mode === 'explore') message('Aim at a nearby wild sloth and offer camp food.');
    return;
  }
  const selector = byId('tameFood');
  if (selector.value === '') {
    message('Harvest food in the Garden or buy a pack in the Battle Shop.');
    return;
  }
  if (!target || !canEncounter(active, target)) {
    message('Aim at a nearby wild sloth, then offer food.');
    return;
  }
  const now = performance.now();
  if (now - lastOffer < 320) return;
  let item = Number(selector.value);
  const minimum = minimumFoodPower(target.kind);
  if (foodPower(item) < minimum) {
    item = bestFoodFor(target.kind);
    if (item === undefined) {
      message(varieties[target.kind][0] + ' needs +' + minimum + ' trust. Use Match Food or visit the shop.');
      return;
    }
    selector.value = String(item);
  }
  const extraTrust = 1 + (hasSkill(active, 'forest-friend') ? 2 : Number(hasSkill(active, 'gentle-hand')));
  const result = offerFood(active, target.id, target.kind, item, extraTrust);
  if (!result) return;
  lastOffer = now;
  tamingEffect = { time: now, joined: result.tamed };
  target.hits = result.progress;
  renderFood();
  const name = varieties[target.kind][0];
  if (result.tamed) {
    const reward = 8 + (wildHitsToTame(target.kind) - 3) * 4;
    const tutorialBonus = active.tutorial && !active.tutorialReward ? 25 : 0;
    if (tutorialBonus) active.tutorialReward = true;
    active.coins = Math.min(10000, active.coins + reward + tutorialBonus);
    saveUpdate(name + ' joined your collection!' + (tutorialBonus ? ' Tutorial bonus: 25 coins.' : ''));
  } else {
    message(name + ' accepted ' + foods[item][0] + ' · ' + result.progress + '/' + result.needed + ' trust.');
    persist().catch(error => message('Save failed. ' + error.message));
  }
}

function swordRecovery(now) {
  const blade = equippedSword(active);
  return usingFruit('spark', now) ? Math.round(blade.recovery * .55) :
    hasSkill(active, 'steady-blade') ? Math.round(blade.recovery * .75) : blade.recovery;
}

function swingSword() {
  if (!active || busy) return;
  const now = performance.now();
  if (now - lastSwing < swordRecovery(now)) return;
  lastSwing = now;
  if (room) {
    if (room.mode === 'explore' && (target?.shared || target?.boss)) {
      room.attack = { slothId: target.shared ? target.id : undefined, boss: Boolean(target.boss) };
    } else if ((room.mode === 'duel' || room.pvp) && room.peer && !room.result) room.attack = true;
    return;
  }
  if (practice) {
    message(target?.dummy ? 'Training dummy hit.' : 'Move closer and aim at the training dummy.');
    if (target?.dummy) updatePractice('sword');
    return;
  }
  if (target?.boss) {
    const blade = equippedSword(active);
    if (Math.hypot(active.x - boss.x, active.y - boss.y) > blade.reach) {
      message('Move within sword range, then dodge the boss wind-up.');
      return;
    }
    const power = blade.hits + (now < conquerorUntil ? 2 : Number(now < hakiUntil)) + Number(usingFruit('spark', now) && fruitEffect.awakened);
    boss.health = Math.max(0, boss.health - power);
    if (boss.health > 0) { message(boss.name + ' · ' + boss.health + ' HP left.'); return; }
    if (practiceFight) {
      boss.health = Math.ceil(boss.maxHealth / 2);
      message('Good opening. Keep practicing or select End boss practice.');
      return;
    }
    if (active.sword === 1) active.brambleBossWin = true;
    if (boss.rematch) {
      const earned = active.rematchWins ??= [];
      const unlocked = !earned.includes(active.level);
      if (unlocked) earned.push(active.level);
      saveUpdate(unlocked ? 'Rematch won. Unlocked ' + crests[active.level] + '.' : 'Rematch won again.');
      return;
    }
    if (boss.campaignChapter === null) (active.bossWins ??= []).push(active.level);
    else (active.campaignBossWins ??= []).push(boss.campaignChapter);
    const payout = Math.min(10000 - active.coins, boss.reward);
    active.coins += payout;
    saveUpdate(boss.name + ' defeated · +' + payout + ' coins and 1 skill point.');
    return;
  }
  if (practiceFight) return;
  if (!target || !canEncounter(active, target)) {
    message('Get close to a wild sloth and aim at it to swing the sword.');
    return;
  }
  const blade = equippedSword(active);
  if (Math.hypot(active.x - target.x, active.y - target.y) > blade.reach) {
    message('Move closer to attack with ' + blade.name + '.');
    return;
  }
  const name = varieties[target.kind][0];
  const power = blade.hits + (now < conquerorUntil ? 2 : Number(now < hakiUntil)) + Number(usingFruit('spark', now) && fruitEffect.awakened);
  const result = swordStrike(active, target, power);
  if (result.remaining) {
    target.fleeUntil = now + 1300;
    message(name + ' · ' + result.remaining + ' sword hits left.');
  } else {
    saveUpdate(name + ' defeated · +' + result.coins + ' coins.');
  }
}

function roomRequest(action, data) {
  return api('/api/first-person/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
}

async function startRoom(action, payload) {
  if (!user || busy || active) return;
  busy = true;
  try {
    room = await roomRequest(action, { ...payload, worldId: byId('roomLoadout').value });
    byId('activeRoomCode').textContent = room.code;
    byId('roomCopyStatus').textContent = '';
    nextRoomSync = 0;
    enter({ name: room.mode === 'duel' ? 'First-person duel' : 'Shared Canopy Camp',
      seed: room.seed, ...room.player, tamed: [], rules: 7 });
    showRoomStatus();
  } catch (error) {
    byId('roomStatus').textContent = error.message;
  } finally { busy = false; }
}

function showRoomStatus() {
  const panel = byId('roomReport');
  byId('play').classList.toggle('shared-exploration', room.mode === 'explore');
  byId('saveSharedWorld').hidden = !room.host || room.mode !== 'explore';
  const text = room.result ? (room.result === 'win' ? 'You won the duel!' : 'You lost the duel.') :
    room.peer ? room.peer.name + (room.mode === 'duel' || room.pvp ? ' · ' + room.peer.health + ' HP' : ' · Friendly exploration') :
    'Waiting for a friend · Room ' + room.code;
  const progress = room.mode === 'explore' ? ' · ' + room.tamedCount + ' tamed · ' + room.defeated + ' defeated' : '';
  if (panel.textContent !== text + progress) panel.textContent = text + progress;
}

function syncRoom(now) {
  if (busy || roomSyncing || now < nextRoomSync) return;
  roomSyncing = true;
  nextRoomSync = now + 145;
  const current = room;
  const { x, y, angle } = active;
  const attack = current.attack, offer = current.offer, power = Boolean(current.power);
  current.attack = current.power = false;
  current.offer = undefined;
  roomRequest('sync', { code: current.code, x, y, angle, attack: Boolean(attack), power,
    boss: attack?.boss, slothId: (attack ? attack.slothId : offer), offer: !attack && offer !== undefined }).then(state => {
    if (room !== current) return;
    if (Math.hypot(x - state.player.x, y - state.player.y) > .05) {
      active.x = state.player.x;
      active.y = state.player.y;
    }
    const previousHealth = active.health;
    const respawned = state.player.respawns > (current.player.respawns || 0);
    if (state.peer && current.peer && Math.hypot(state.peer.x - current.peer.x, state.peer.y - current.peer.y) > .02) {
      current.peerMovingUntil = performance.now() + 260;
    }
    if (respawned) {
      Object.assign(active, { x: state.player.x, y: state.player.y });
      resetView();
      resetSprint();
      message('You were knocked out and returned to camp.');
    }
    Object.assign(current, state);
    boss = state.boss;
    if (state.notice) message(state.notice);
    active.health = state.player.health;
    if (previousHealth > active.health) hurtUntil = performance.now() + 180;
    if (previousHealth !== active.health) renderHealth();
    showRoomStatus();
  }).catch(error => {
    if (room !== current) return;
    nextRoomSync = performance.now() + 1500;
    byId('roomReport').textContent = error.message;
  }).finally(() => {
    if (room === current) roomSyncing = false;
  });
}

byId('resumeSharedWorld').addEventListener('click', () => startRoom('resume', {}));
byId('saveSharedWorld').addEventListener('click', async event => {
  const button = event.currentTarget;
  const current = room;
  if (!current) return;
  button.disabled = true;
  try {
    await roomRequest('save', { code: current.code });
    if (room === current) byId('roomCopyStatus').textContent = 'Shared world saved to your account.';
  } catch (error) {
    if (room === current) byId('roomCopyStatus').textContent = error.message;
  } finally { button.disabled = false; }
});

byId('hostExplore').addEventListener('click', () => startRoom('create', { mode: 'explore', pvp: byId('roomPvp').checked }));
byId('hostDuel').addEventListener('click', () => startRoom('create', { mode: 'duel' }));
byId('roomJoin').addEventListener('submit', event => {
  event.preventDefault();
  startRoom('join', { code: byId('roomCode').value.trim().toUpperCase() });
});

byId('copyRoomCode').addEventListener('click', async () => {
  if (!room) return;
  try {
    await navigator.clipboard.writeText(room.code);
    byId('roomCopyStatus').textContent = 'Code copied.';
  } catch {
    byId('roomCopyStatus').textContent = 'Share code ' + room.code + '.';
  }
});

byId('create').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || worlds.length >= limit) return;
  busy = true;
  const campaign = event.submitter?.id === 'startCampaign';
  const tutorial = campaign || event.submitter?.id === 'startTutorial';
  const world = {
    id: crypto.randomUUID(), name: byId('name').value.trim() || (campaign ? 'Beacon Expedition' : tutorial ? 'Training Camp' : 'Canopy Camp'),
    ...(tutorial ? { tutorial: true } : {}),
    ...(campaign ? { campaignStory: true } : {}),
    difficulty: byId('newDifficulty').value,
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
    if (room) {
      await roomRequest('leave', { code: room.code }).catch(() => {});
      room = null;
      roomSyncing = false;
    }
    const leavingPractice = Boolean(practice);
    practice = null;
    cancelAnimationFrame(frame);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    resetInput();
    if (isImmersive()) toggleScreen();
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

function setBinoculars(value) {
  binoculars = value;
  focal = value ? standardFocal * 1.92 : standardFocal;
  binocularToggle.setAttribute('aria-pressed', String(value));
  binocularToggle.textContent = value ? 'Lower binoculars' : 'Binoculars';
}

binocularToggle.addEventListener('click', () => {
  if (active && !busy && !practice) setBinoculars(!binoculars);
});

function resetView() {
  setBinoculars(false);
  eyeHeight -= jumpHeight + climbHeight;
  climbHeight = 0;
  playerClimb = null;
  pitch = jumpHeight = jumpVelocity = 0;
  horizon = screenCenter;
}

function togglePlayerClimb() {
  if (!active || room || practice || practiceFight || busy || jumpHeight || jumpVelocity) return;
  if (playerClimb) {
    playerClimb.direction *= -1;
    return;
  }
  const trunk = nearbyClimbableTree(active, cell);
  if (!trunk) {
    message('Move closer to a tree trunk to climb.');
    return;
  }
  resetSprint();
  playerClimb = { direction: 1 };
  const away = Math.atan2(active.y - trunk.y - .5, active.x - trunk.x - .5);
  active.angle = away;
}

function updatePlayerClimb(dt) {
  if (!playerClimb) return;
  climbHeight = climbElevation(climbHeight, playerClimb.direction, dt);
  if (climbHeight === 0 && playerClimb.direction < 0) playerClimb = null;
}

for (const id of ['climbPlayer', 'touchClimb']) {
  byId(id).addEventListener('click', () => {
    togglePlayerClimb();
    canvas.focus({ preventScroll: true });
  });
}

function jump() {
  if (active && !busy && !playerClimb && !jumpHeight && !jumpVelocity) {
    const onlineDawn = room && Date.now() < room.player.effectUntil && fruits[room.player.fruit]?.effect === 'dawn';
    jumpVelocity = onlineDawn ? 4.5 : usingFruit('dawn', performance.now()) ? (fruitEffect.awakened ? 5.3 : 4.5) : 3.2;
  }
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
  stickSprinting = false;
  moveStick.classList.remove('stick-sprinting');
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
  stickSprinting = stickY < (stickSprinting ? -.78 : -.92);
  moveStick.classList.toggle('stick-sprinting', stickSprinting);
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
  if (glide.open || sceneDialog.open || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !active || byId('play').hidden || ['SELECT', 'INPUT'].includes(document.activeElement?.tagName) || (event.code === 'Space' && document.activeElement?.tagName === 'BUTTON')) return;
  if (!/^(Key[WASDEC]|Arrow(Left|Right|Up|Down)|Shift(Left|Right)|Space|KeyF|KeyQ|KeyB|KeyR|KeyH|BracketLeft|BracketRight)$/.test(event.code)) return;
  event.preventDefault();
  if (event.code === 'Space' && !event.repeat) jump();
  if (event.code === 'KeyC' && !event.repeat) togglePlayerClimb();
  if (event.code === 'KeyQ' && !event.repeat) tame();
  if (event.code === 'KeyH' && !event.repeat) {
    if (event.shiftKey) activateConqueror();
    else activateHaki();
  }
  if (event.code === 'BracketLeft' && !event.repeat) cycleFood(-1);
  if (event.code === 'BracketRight' && !event.repeat) cycleFood(1);
  if (event.code === 'KeyR' && !event.repeat) useFruit(event.shiftKey);
  if (event.code === 'KeyB' && !event.repeat && !practice && !busy) setBinoculars(!binoculars);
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
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.sourceCapabilities?.firesTouchEvents) return;
  if (event.button === 2 || (event.button === 0 && event.ctrlKey)) {
    event.preventDefault();
    tame();
  }
});
canvas.addEventListener('click', event => {
  if (event.button !== 0 || event.ctrlKey || event.pointerType === 'touch' || event.pointerType === 'pen' ||
      event.sourceCapabilities?.firesTouchEvents) return;
  swingSword();
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.()?.catch(() => {});
  }
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('mousemove', event => {
  if (active && document.pointerLockElement === canvas) {
    active.angle += event.movementX * .003;
    lookVertically(-event.movementY * .003);
  }
});
byId('matchFood').addEventListener('click', () => {
  if (target?.boss) { message('Biome bosses are battle encounters.'); return; }
  if (!active || !target || !canEncounter(active, target)) {
    message('Aim at a nearby wild sloth first.');
    return;
  }
  const minimum = minimumFoodPower(target.kind);
  const item = bestFoodFor(target.kind);
  if (item === undefined) {
    message('You need food with +' + minimum + ' trust for ' + varieties[target.kind][0] + '.');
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
  if (!active || busy || rescue?.escorting) return;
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
function travelTo(level) {
  if (!active || busy || !Number.isInteger(level) || level < 0 ||
      level === active.level || level > unlockedLevel(active)) return;
  Object.assign(active, { level, ...camp });
  resetView();
  target = null;
  buildWorld();
  saveUpdate('Entered ' + levels[level][0] + '.');
  canvas.focus();
}
byId('travel').addEventListener('click', () => travelTo(Number(byId('level').value)));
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
function isImmersive() {
  return document.fullscreenElement === viewport || document.webkitFullscreenElement === viewport || viewport.classList.contains('expanded');
}
function fitScreen() {
  const full = isImmersive();
  byId('fullscreen').textContent = full ? 'Exit full screen' : 'Full screen';
  byId('screenTools').hidden = !full;
  if (!full) {
    viewport.classList.remove('showTools');
    byId('screenTools').setAttribute('aria-expanded','false');
  }
  const next = full && viewport.clientHeight ?
    Math.max(144, Math.min(1152, 2*Math.round(height*viewport.clientWidth/viewport.clientHeight/2))) : 640;
  if (next === width) return;
  canvas.width = width = next;
  standardFocal = Math.min(480, Math.max(245, width*.9));
  focal = standardFocal * (binoculars ? 1.92 : 1);
  depths = new Float32Array(width);
  forestFloor = createForestFloor(width,height);
  if (active && grid) forestFloor.load(room ? 0 : active.level,grid.length,Boolean(room || practice));
  lanternGlow = ctx.createRadialGradient(width/2,screenCenter*1.13,30,width/2,screenCenter*1.13,width*.43);
  lanternGlow.addColorStop(0,'#ffdc783d');
  lanternGlow.addColorStop(1,'#ffdc7800');
  canopyShade = ctx.createRadialGradient(width*.53,height*.38,height*.18,width*.53,height*.38,width*.67);
  canopyShade.addColorStop(0,'#10282100');
  canopyShade.addColorStop(1,'#091d2455');
}
async function toggleScreen() {
  try {
    if (document.fullscreenElement === viewport) await document.exitFullscreen();
    else if (document.webkitFullscreenElement === viewport) await document.webkitExitFullscreen();
    else if (isImmersive()) viewport.classList.remove('expanded');
    else if (viewport.requestFullscreen) await viewport.requestFullscreen();
    else if (viewport.webkitRequestFullscreen && document.webkitFullscreenEnabled) await viewport.webkitRequestFullscreen();
    else viewport.classList.add('expanded');
  } catch {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) viewport.classList.add('expanded');
  }
  fitScreen();
  if (active) canvas.focus({preventScroll:true});
}
byId('fullscreen').addEventListener('click',toggleScreen);
byId('touchFull').addEventListener('click',toggleScreen);
document.addEventListener('webkitfullscreenchange',()=>{
  if (document.webkitFullscreenElement === viewport) viewport.classList.add('expanded');
  else viewport.classList.remove('expanded');
  fitScreen();
});
document.addEventListener('webkitfullscreenerror',()=>{
  if (active && !isImmersive()) { viewport.classList.add('expanded'); fitScreen(); }
});
if (window.ResizeObserver) {
  new window.ResizeObserver(()=>{ if (isImmersive()) fitScreen(); }).observe(viewport);
}
byId('screenTools').onclick = event => {
  event.currentTarget.setAttribute('aria-expanded',String(viewport.classList.toggle('showTools')));
};
document.addEventListener('fullscreenchange',fitScreen);
window.addEventListener('resize',()=>{ if (isImmersive()) fitScreen(); });
document.addEventListener('keydown',e=>{
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !active || byId('play').hidden ||
      glide.open || sceneDialog.open || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (e.code === 'KeyV' || (e.code === 'Escape' && viewport.classList.contains('expanded'))) {
    e.preventDefault();
    toggleScreen();
  }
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
