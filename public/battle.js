import {slothPixels} from './sloth-art.mjs';
import {varieties} from './world-data.mjs?v=89';
import { api, loadWorlds, battleRoster, intactSquads, slothStats } from './world-data.mjs?v=89';

const byId = id => document.getElementById(id);
const form = byId('roomForm');
const code = new URLSearchParams(location.search).get('code');
const status = byId('battleStatus');
let room, selected, busy = false, polling = false, stopped = false, revision = 0;
let lineups = [], lineupBusy = false, moveAll = false;
const choices = [];
const groups = [];
const savedButtons = [];
const tokens = new Map();
const treehouses = new Map();

function message(text) { status.textContent = text; }

function post(action, data = {}) {
  return api('/api/battle/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, ...data })
  });
}

let mode = 'move';
if (form) {
  if (form.dataset.action === 'join' && code) byId('roomValue').value = code.toUpperCase();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const input = byId('roomValue').value.trim();
      const action = form.dataset.action;
      const options = action === 'join' ? { code: input } : { limit: Number(input) };
      if (action === 'practice') options.difficulty = byId('difficulty').value;
      const result = await post(action, options);
      location.assign('/battle.html?code=' + encodeURIComponent(result.code) + '&v=90');
    } catch (error) {
      message(error.message);
      button.disabled = false;
    }
  });
} else {
  configureRoom();
}

function selections() { return choices.filter(choice => choice.input.checked); }

function updatePicker() {
  const count = selections().length;
  const ready = room.players[room.side].ready;
  for (const choice of choices) {
    choice.input.disabled = ready || groups.some(group => group.includes(choice)) ||
      groups.length >= room.limit || (!choice.input.checked && count >= 10);
  }
  byId('selectedCount').textContent = count + ' / 10 selected · ' + groups.length + ' / ' + room.limit + ' slots used';
  byId('addGroup').disabled = ready || count === 0 || groups.length >= room.limit;
  byId('lockSquad').disabled = groups.length === 0 && count === 0;
  byId('lockSquad').hidden = ready;
  byId('editLineup').hidden = !ready;
  byId('readyState').textContent = ready ? 'You’re ready. Waiting for the other player.' :
    count ? 'Ready will add your current selection as one unit.' : '';
  for (const button of byId('groups').querySelectorAll('button')) button.disabled = ready;
  for (const { control, members } of savedButtons) {
    control.disabled = ready || groups.length >= room.limit ||
      members.some(member => groups.some(group => group.includes(member)));
  }
  updateLineupControls();
}

function updateLineupControls() {
  const ready = room.players[room.side].ready;
  const select = byId('lineupSelect');
  select.disabled = ready || lineupBusy || !lineups.length;
  const current = lineups.find(item => item.name === select.value);
  byId('loadLineup').disabled = select.disabled || !current;
  byId('removeLineup').disabled = select.disabled || !current;
  byId('saveLineup').disabled = ready || lineupBusy || (!groups.length && !selections().length);
  byId('lineupName').disabled = ready || lineupBusy;
}

function renderLineups(name = '') {
  byId('lineupSelect').replaceChildren(new Option('Choose a saved lineup', ''),
    ...lineups.map(entry => new Option(entry.name + ' · ' + entry.groups.length + ' slots', entry.name)));
  if (lineups.some(entry => entry.name === name)) byId('lineupSelect').value = name;
  updateLineupControls();
}

async function changeLineups(body) {
  if (lineupBusy) return;
  lineupBusy = true;
  updateLineupControls();
  try {
    ({ lineups } = await api('/api/lineups', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }));
    renderLineups(body.name);
    message(body.action === 'remove' ? 'Lineup removed.' : 'Lineup saved.');
  } catch (error) {
    message(error.message);
  } finally {
    lineupBusy = false;
    updateLineupControls();
  }
}

function renderGroups() {
  const list = byId('groups');
  list.replaceChildren();
  groups.forEach((group, index) => {
    const row = document.createElement('li');
    const saved = savedButtons.find(({ members }) => members.length === group.length && members.every(m => group.includes(m)));
    row.textContent = saved ? saved.control.textContent + ' ' : (group.length === 1 ? 'Solo' : 'Squad of ' + group.length) + ' · ' +
      group.map(choice => choice.name).join(', ') + ' ';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      groups.splice(index, 1);
      renderGroups();
    });
    row.append(remove);
    list.append(row);
  });
  updatePicker();
}

function makeRoster(worlds) {
  const roster = byId('roster');
  const decks = worlds.map(world => ({world, ...battleRoster(world)}));
  for (const {world, singles} of decks) {
    for (const id of singles) {
      const stats = slothStats(world, id);
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      const title = document.createElement('span');
      title.textContent = stats.name + ' #' + (id + 1);
      const detail = document.createElement('small');
      detail.textContent = world.name + ' · ' + stats.ability +
        ' · Speed ' + stats.speed + ' · Strength ' + stats.strength;
      title.append(detail);
      label.append(input, title);
      roster.append(label);
      choices.push({ input, name: stats.name + ' #' + (id + 1), pick: { world: world.id, id } });
      input.addEventListener('change', updatePicker);
    }
  }
  if (!choices.length) roster.textContent = decks.some(deck => deck.squads.length)
    ? 'All your sloths are in squads. Disband a squad on Combine to use its members separately.'
    : 'Collect a sloth in a signed-in world, then return here.';
  const saved = byId('savedDeckSquads');
  for (const {world, squads} of decks) {
    for (const squad of squads) {
      const members = squad.members.map(id => ({
        pick: { world: world.id, id }, name: slothStats(world,id).name + ' #' + (id + 1)
      }));
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = squad.name + ' · ' + members.length + ' sloths · ' + world.name;
      control.title = members.map(m=>m.name).join(', ');
      control.addEventListener('click', () => {
        if (control.disabled) return;
        groups.push(members);

        if (groups.length >= room.limit) for (const choice of choices) choice.input.checked = false;
        renderGroups();
      });
      savedButtons.push({ control, members });
      saved.append(control);
    }
  }
  if (!savedButtons.length) saved.textContent = 'No saved squads yet.';
  const allMembers = [...choices, ...savedButtons.flatMap(s => s.members)];
  for (const group of room.groups) {
    if (!intactSquads(worlds, group)) continue;
    const recovered = group.map(pick => allMembers.find(choice => choice.pick.world === pick.world && choice.pick.id === pick.id));
    if (recovered.every(Boolean)) groups.push(recovered);
  }
  renderGroups();
}

function render() {
  byId('copyCode').hidden = Boolean(room.difficulty);
  byId('roomInfo').textContent = (room.difficulty ? 'Private practice' : 'Room ' + room.code) + ' · Up to ' + room.limit + ' slots each · ' +
    room.players.map(player => player.name + (player.ready ? ' (' + player.count + ' units, ' + player.members + ' sloths)' : ' (choosing)')).join(' vs ');
  byId('staging').hidden = room.phase !== 'lobby';
  byId('arena').hidden = room.phase === 'lobby';
  if (room.phase === 'lobby') { updatePicker(); lobby(); }
  else if (!document.body.classList.contains('playing')) {
    document.body.classList.add('playing');
    byId('arena').prepend(status);
    byId('arena').scrollIntoView();
    pan(room.side,.5);
  }
  if (room.phase !== 'lobby') renderArena();
  if (room.phase === 'finished') {
    message(room.winner === 'Draw' ? 'Draw.' : room.winner + ' won the battle.');
    renderRecap();
    stopped = true;
  }
}

function renderRecap() {
  if (!room.recap) return;
  const panel = byId('battleRecap');
  panel.hidden = false;
  byId('outcome').textContent = room.bases[room.side].hp === 0 ? 'Defeat' : '🏆 Victory!';
  byId('duration').textContent = room.winner + ' won in ' + byId('battleClock').textContent;
  panel.scrollIntoView({block:'center'});
  byId('practiceAgain').hidden = !room.difficulty;
  byId('recapTeams').replaceChildren(...room.players.map((player, side) => {
    const card = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = player.name;
    const details = document.createElement('span');
    const base = room.bases.find(item => item.side === side);
    details.textContent = 'Treehouse ' + base.hp + '/' + base.maxHp + ' HP · ' +
      room.recap.treehouseDamage[side] + ' siege damage · ' + room.recap.captures[side] +
      ' lookout captures · ' + room.recap.holdSeconds[side] + 's held';
    card.append(title, details);
    return card;
  }));
  byId('recapDamage').replaceChildren(...room.recap.topUnits.map(unit => {
    const item = document.createElement('li');
    item.textContent = room.players[unit.side].name + ' · ' + unit.name + ' · ' + unit.damage + ' damage';
    return item;
  }));
}

function renderArena() {
  const now = Date.now();
  const seconds = Math.max(0, Math.floor(((room.finishedAt ?? room.now) - room.startedAt) / 1000));
  byId('battleClock').textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  byId('moveAll').disabled = room.phase !== 'battle';
  economy();
  const shown = new Set(room.units.map(u=>u.id));
  for (const [id,el] of tokens) if(!shown.has(id)){ el.remove(); tokens.delete(id); }
  renderTreehouses();
  renderLookout();
  for (const unit of room.units) {
    let token = tokens.get(unit.id);
    if (!token) {
      token = document.createElement('button');
      token.className = 'unit';
      token.type = 'button';
      token.addEventListener('click', event => { event.stopPropagation(); selectUnit(unit.id); });
      formation(token,unit);
      tokens.set(unit.id, token);
      byId('battlefield').append(token);
    }
    if (token.dataset.hp && unit.hp < Number(token.dataset.hp)) {
      token.animate([{filter:'brightness(2)'},{filter:'none'}],{duration:280});
    }
    token.dataset.hp = unit.hp;
    token.hidden = unit.hp <= 0;
    token.style.left = unit.x + '%';
    token.style.top = unit.y + '%';
    token.classList.toggle('mine', unit.side === room.side);
    token.classList.toggle('enemy', unit.side !== room.side);
    token.classList.toggle('active', unit.id === selected);
    token.classList.toggle('flame', unit.flame > now);
    token.classList.toggle('guarding', unit.guard > now);
    token.classList.toggle('holding', Boolean(unit.holding));
    token.classList.toggle('stunned', unit.stunned > now);

    token.style.setProperty('--life', 100 * unit.hp/unit.maxHp + '%');
    token.title = unit.members.join(', ') + ' · ' + unit.hp + '/' + unit.maxHp + ' HP';
    token.setAttribute('aria-label', unit.name + ', ' + unit.count + ' sloths, ' + unit.hp + ' health' +
      (unit.side === room.side ? ', yours' : ', enemy'));
  }
  const unit = room.units.find(entry => entry.id === selected && entry.hp > 0);
  if (!unit) selected = undefined;
  byId('holdPosition').disabled = !unit || Boolean(unit.holding) || room.phase !== 'battle';
  const holdSeconds = unit?.holding ? Math.max(0, Math.ceil((unit.holdUntil - room.now) / 1000)) : 0;
  byId('unitInfo').textContent = unit ? unit.name + ' · ' + unit.hp + '/' + unit.maxHp + ' HP · ' +
    unit.members.join(', ') + (unit.holding ? ' · Holding position' + (holdSeconds ? ' (' + holdSeconds + 's left)' : '') : '') : 'Select one of your units.';
  const ability = byId('useAbility');
  const picker = byId('abilityChoice');
  const available = unit?.abilities || [];
  const previous = picker.value;
  if ([...picker.options].map(option => option.value).join('|') !== available.join('|')) {
    picker.replaceChildren(...available.map(name => new Option(name, name)));
    if (available.includes(previous)) picker.value = previous;
  }
  picker.disabled = !unit || room.phase !== 'battle';
  const remaining = (unit?.cooldowns[picker.value] || 0) - now;
  ability.disabled = !available.length || !unit || remaining > 0 || room.phase !== 'battle';
  ability.textContent = remaining > 0 ? 'Recharging (' + Math.ceil(remaining / 1000) + 's)' : 'Use ability';
}

function renderLookout() {
  const point = room.lookout;
  if (!point) return;
  const marker = byId('lookoutPoint');
  marker.style.left = point.x + '%';
  marker.style.top = point.y + '%';
  marker.dataset.owner = point.owner === null ? 'neutral' : point.owner === room.side ? 'ally' : 'enemy';
  marker.disabled = room.phase !== 'battle';
  const owner = point.owner === null ? 'Neutral' : 'Held by ' + room.players[point.owner].name;
  const count = point.contested ? ' · contested' : point.target === null ? '' :
    ' · ' + room.players[point.target].name + ' capturing (' + Math.min(99, Math.floor(point.progress / point.captureSeconds * 100)) + '%)';
  byId('lookoutStatus').textContent = 'Lookout: ' + owner + count;
}

function renderTreehouses() {
  for (const base of room.bases) {
    let view = treehouses.get(base.side);
    const mine = base.side === room.side;
    const name = room.players[base.side].name + '’s treehouse';
    if (!view) {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'treehouse ' + (mine ? 'mine' : 'enemy');
      marker.style.left = base.x + '%';
      marker.style.top = base.y + '%';
      marker.textContent = '🏡 Treehouse';
      marker.addEventListener('click', event => {
        event.stopPropagation();
        if (mine || room.phase !== 'battle') return;
        if (selected === undefined) { message('Select a unit before ordering a siege.'); return; }
        command('order', { unit: selected, order: 'siege', target: base.side });
      });
      byId('battlefield').append(marker);
      const card = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = name;
      const meter = document.createElement('progress');
      meter.max = base.maxHp;
      meter.setAttribute('aria-label', name + ' health');
      const value = document.createElement('span');
      card.append(title, meter, value);
      byId('treehouseHealth').append(card);
      view = { marker, meter, value };
      treehouses.set(base.side, view);
    }
    view.marker.disabled = mine || room.phase !== 'battle';
    view.marker.setAttribute('aria-label', mine ? name : 'Attack ' + name);
    view.marker.classList.toggle('destroyed', base.hp === 0);
    view.meter.value = base.hp;
    view.value.textContent = base.hp + '/' + base.maxHp + ' HP';
  }
}

function selectUnit(id) {
  if (room.phase !== 'battle') return;
  const unit = room.units.find(entry => entry.id === id && entry.hp > 0);
  if (!unit) return;
  if (unit.side === room.side) {
    selected = id;
    renderArena();
  } else if (selected !== undefined) {
    command('order', { unit: selected, order: 'attack', target: id });
  }
}

async function command(action, data) {
  if (busy) return;
  if (action === 'order') arm('move');
  busy = true;
  revision++;
  try {
    room = await post(action, data);
    message(room.skippedHolding ? room.skippedHolding + ' unit(s) are still committed to Hold Position.' : '');
    render();
  } catch (error) {
    message(error.message);
  } finally { busy = false; }
}

async function refresh() {
  if (busy || polling || stopped) return;
  polling = true;
  const requestRevision = revision;
  try {
    const next = await api('/api/battle/state?code=' + encodeURIComponent(code));
    if (!busy && !stopped && requestRevision === revision) {
      room = next;
      render();
    }
  } catch (error) {
    message(error.message);
  } finally { polling = false; }
}

async function configureRoom() {
  let worlds;
  if (!code) { message('Create or join a room first.'); return; }
  try {
    room = await api('/api/battle/state?code=' + encodeURIComponent(code));
    ({ worlds } = await loadWorlds());
    makeRoster(worlds);
    render();
  } catch (error) { message(error.message); return; }
  if (room.phase === 'lobby') {
    try { ({ lineups } = await api('/api/lineups')); renderLineups(); }
    catch (error) { message(error.message); }
  }
  setupCommands();
  byId('mini').onclick=e=>{
    const rect=e.currentTarget.getBoundingClientRect();
    pan((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
  };
  function addSelection() {
    const chosen = selections();
    if (!chosen.length || groups.length >= room.limit) return;
    groups.push(chosen);
    for (const choice of chosen) choice.input.checked = false;
    renderGroups();
  }
  byId('addGroup').addEventListener('click', addSelection);
  byId('lineupSelect').addEventListener('change', updateLineupControls);
  byId('lineupForm').addEventListener('submit', event => {
    event.preventDefault();
    addSelection();
    changeLineups({ name: byId('lineupName').value.trim(), groups: groups.map(group => group.map(choice => choice.pick)) });
  });
  byId('loadLineup').addEventListener('click', () => {
    const entry = lineups.find(item => item.name === byId('lineupSelect').value);
    if (!entry || entry.groups.length > room.limit) { message('This lineup needs more battle slots.'); return; }
    if (!entry.groups.every(group => intactSquads(worlds,group))) {
      message('This lineup splits a saved squad. Choose the full squad or disband it on Combine.');
      return;
    }
    const allMembers = [...choices, ...savedButtons.flatMap(s => s.members)];
    const restored = entry.groups.map(group => group.map(pick =>
      allMembers.find(choice => choice.pick.world === pick.world && choice.pick.id === pick.id)));
    if (restored.some(group => group.some(choice => !choice))) { message('This lineup includes sloths you no longer own.'); return; }
    groups.splice(0, groups.length, ...restored);
    for (const choice of choices) choice.input.checked = false;
    renderGroups();
    message('Loaded ' + entry.name + '.');
  });
  byId('removeLineup').addEventListener('click', () => changeLineups({ action: 'remove', name: byId('lineupSelect').value }));
  byId('lockSquad').addEventListener('click', () => {
    addSelection();
    command('squad', { groups: groups.map(group => group.map(choice => choice.pick)) });
  });
  byId('editLineup').addEventListener('click', () => command('unready'));
  byId('abilityChoice').addEventListener('change', renderArena);
  byId('useAbility').addEventListener('click', () => command('order', {
    unit: selected, order: 'ability', ability: byId('abilityChoice').value
  }));
  byId('battlefield').addEventListener('click', event => {
    if (room.phase !== 'battle' || (!moveAll && selected === undefined)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const coordinate = (value, start, span) => Math.max(0, Math.min(100, (value - start) * 100 / span));
    command('order', { unit: selected, order: moveAll ? 'moveAll' : mode,
      x: coordinate(event.clientX, rect.left, rect.width), y: coordinate(event.clientY, rect.top, rect.height) });
  });
  byId('moveAll').addEventListener('click', () => {
    arm('move'); moveAll = !moveAll;
    byId('moveAll').setAttribute('aria-pressed', String(moveAll));
  });
  byId('holdPosition').addEventListener('click', () => command('order', { unit: selected, order: 'hold' }));
  document.addEventListener('keydown', event => {
    if (!room || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const shortcut = {a:'attackMove',p:'patrol',s:'stop',h:'holdPosition',r:'revive'}[event.key.toLowerCase()];
    if (shortcut && room.phase === 'battle' && !/^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) {
      event.preventDefault(); byId(shortcut).click(); return;
    }
    if (room.phase !== 'battle' || !/^[0-9]$/.test(event.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
    const index = event.key === '0' ? 9 : Number(event.key) - 1;
    const unit = room.units.find(item => item.id === room.side * 10 + index && item.hp > 0);
    if (unit) { selectUnit(unit.id); pan(unit.x/100,unit.y/100); }
  });
  byId('battleFullscreen').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (byId('arena').requestFullscreen) await byId('arena').requestFullscreen();
      else throw new Error('Fullscreen is unavailable in this browser.');
    } catch (error) { message(error.message); }
  });
  document.addEventListener('fullscreenchange', () => {
    byId('battleFullscreen').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
  byId('practiceAgain').addEventListener('click', async () => {
    const button = byId('practiceAgain');
    button.disabled = true;
    try { await post('rematch'); location.reload(); }
    catch (error) { message(error.message); button.disabled = false; }
  });
  byId('lookoutPoint').addEventListener('click', event => {
    event.stopPropagation();
    if (room.phase !== 'battle' || !room.lookout) return;
    if (selected === undefined) { message('Select a unit to move to the lookout.'); return; }
    command('order', { unit: selected, order: moveAll ? 'moveAll' : mode, x: room.lookout.x, y: room.lookout.y });
  });
  byId('copyCode').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(room.code); message('Copied room code ' + room.code + '.'); }
    catch { message('Room code: ' + room.code); }
  });
  byId('leaveRoom').addEventListener('click', async () => {
    try { await post('leave'); location.assign(room.difficulty ? '/practice.html' : '/host.html'); }
    catch (error) { message(error.message); }
  });
  setInterval(refresh, 300);
}

function lobby() {
  byId('invite').textContent = room.difficulty ? 'AI' : room.code;
  byId('roomTitle').textContent = room.difficulty ? 'Private practice' : 'Room open';
  byId('slots').textContent = 'Canopy Crossing · ' + room.players.length + '/2 players · ' + room.limit + ' slots each';
  byId('link').hidden = byId('chat').hidden = !!room.difficulty;
  byId('bot').hidden = room.players.length > 1 || room.players[0].ready;
  const log = byId('log'), lines = room.chat.join('\n') || 'No lobby messages yet.';
  if (log.textContent !== lines) { log.textContent = lines; log.scrollTop = log.scrollHeight; }
  byId('teams').replaceChildren(...[0,1].map(side => {
    const player = room.players[side], card = document.createElement('article');
    const title = document.createElement('strong'), detail = document.createElement('p');
    title.textContent = (player?.name || 'Waiting for challenger') + (side === room.side ? ' · You' : '');
    detail.textContent = 'Team ' + (side+1) + (side ? room.difficulty ? ' · AI' : ' · Guest' : ' · Host') +
      (player ? player.ready ? ' · Ready · ' + player.members + ' sloths' : ' · Choosing lineup' : '');
    card.append(title,detail);
    return card;
  }));
}
function arm(next) {
  mode = next;
  if (next !== 'move') {
    moveAll = false;
    byId('moveAll').setAttribute('aria-pressed','false');
  }
  byId('hint').textContent = next === 'move' ? '' : 'Choose a destination';
  for (const id of ['attackMove','patrol']) byId(id).setAttribute('aria-pressed',String(next===id));
}
function setupCommands() {
  byId('leaveBattle').onclick = () => byId('leaveRoom').click();
  byId('choose').onclick = () => byId('deck').scrollIntoView();
  byId('bot').onclick = () => command('addAI');
  byId('chat').onsubmit = e => {
    e.preventDefault();
    if (!busy) { command('chat',{text:byId('chatText').value}); byId('chatText').value=''; }
  };
  byId('link').onclick = async () => {
    const url = location.origin+'/join.html?code='+room.code;
    try { await navigator.clipboard.writeText(url); message('Invite link copied.'); } catch { message(url); }
  };
  for (const id of ['attackMove','patrol']) byId(id).onclick = () => arm(mode===id?'move':id);
  for (const order of ['revive','stop']) byId(order).onclick = () => command('order',{order,unit:selected});
  byId('battlefield').oncontextmenu = e => {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:e.clientX,clientY:e.clientY}));
  };
  byId('review').onclick = () => { byId('battleRecap').hidden=true; byId('results').hidden=false; };
  byId('results').onclick = renderRecap;
}
function economy() {
  const home = room.bases[room.side];
  const fallen=room.units.filter(u=>u.side===room.side && !u.hired && u.hp<=0);
  const down=fallen.filter(u=>u.readyAt<=room.now).reduce((n,u)=>n+u.count,0);
  byId('timer').textContent=fallen.map(u=>u.name+' · '+(u.readyAt>room.now?Math.ceil((u.readyAt-room.now)/1000)+'s':'Ready')).join(' / ');
  buildings(home);
  byId('stock').textContent = home.marshmallows+' Marshmallows · 3 workers · '+down+' ready to revive';
  byId('revive').disabled = room.phase!=='battle' || !down || home.marshmallows<home.reviveCost;
  for (const id of ['attackMove','patrol','stop']) byId(id).disabled = room.phase!=='battle' || !room.units.some(u=>u.id===selected && u.hp>0);
  const lights = [home,...room.units.filter(u=>u.side===room.side && u.hp>0)];
  byId('battlefield').style.setProperty('--lights',lights.map(o=>
    'radial-gradient(ellipse 29% 56% at '+o.x+'% '+o.y+'%, #fbffb933 70%, transparent 100%)').join(','));
  const sight=[...lights,...(home.tower?[home.tower]:[])];
  byId('mist').style.maskImage=sight.map(v=>'radial-gradient(ellipse '+(v===home.tower?'32% 32%':'22% 22%')+' at '+v.x+'% '+v.y+'%, transparent 92%, black 100%)').join(',');
  byId('mist').style.maskComposite='intersect';
  const roster=byId('squadFinder');
  const army=room.units.filter(u=>u.side===room.side);
  const rosterKey=JSON.stringify(army.map(u=>[u.id,u.name,u.count,u.hp>0]));
  if(roster.dataset.key!==rosterKey){
    roster.dataset.key=rosterKey;
    roster.replaceChildren();
    for(const unit of army){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.unit=unit.id;
      button.title=unit.members.join(', ');
      button.textContent=unit.name+' ×'+unit.count+(unit.hp<=0?' · Down':'');
      button.disabled=unit.hp<=0;
      button.onclick=()=>{
        const current=room.units.find(u=>u.id===unit.id);
        if(!current?.hp)return;
        selectUnit(current.id);
        pan(current.x/100,current.y/100);
      };
      roster.append(button);
    }
  }
  for(const button of roster.children)button.setAttribute('aria-pressed',String(button.dataset.unit===String(selected)));
  byId('mist').hidden=room.phase==='finished';
  const c=byId('mini').getContext('2d');
  c.clearRect(0,0,180,90);
  function dot(obj,color,r) {
    c.fillStyle=color; c.beginPath(); c.arc(obj.x*1.8,obj.y*.9,r,0,Math.PI*2); c.fill();
  }
  for(const v of sight){
    const r=v===home.tower?32:22;
    c.fillStyle='#779e54'; c.beginPath(); c.ellipse(v.x*1.8,v.y*.9,r*1.8,r*.9,0,0,7); c.fill();
  }
  const view=byId('viewport');
  c.strokeStyle='#ffda65';
  c.strokeRect(view.scrollLeft/view.scrollWidth*180,view.scrollTop/view.scrollHeight*90,view.clientWidth/view.scrollWidth*180,view.clientHeight/view.scrollHeight*90);
  dot(room.lookout,'#ffdf78',5);
  for (const obj of [...room.units,...room.bases]) if(obj.hp>0) dot(obj,obj.side===room.side?'#96ebff':'#ff9086',obj.maxHp===300?6:3);
  for(const base of [home]) [base.patch,...base.workers].forEach((w,i)=>{
    const id='worker'+base.side+i;
    let el=byId(id);
    if(!el){
      el=document.createElement('span'); el.id=id; el.className=i?'worker':'patch';
      byId('battlefield').append(el);
    }
    el.textContent=i ? (w.loaded?'🦥⚪':'🦥') : '';
    el.style.left=w.x+'%'; el.style.top=w.y+'%';
    dot(w,'white',i?1.5:3);
  });
}

function pan(x,y){
  const v=byId('viewport');
  v.scrollLeft=x*v.scrollWidth-v.clientWidth/2;
  v.scrollTop=y*v.scrollHeight-v.clientHeight/2;
}
function formation(token,u){
  const cols=Math.ceil(Math.sqrt(u.count));
  token.style.setProperty('--cols',cols);
  token.classList.add('formation');
  token.dataset.label=u.name+' ×'+u.count;
  for(const [i,name] of u.members.entries()){
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=16;
    const ctx=sprite.getContext('2d');
    const kind=u.art ?? Math.max(0,varieties.findIndex(v=>v[0]===name));
    for(const [x,y,w,h,color] of slothPixels[kind]){
      ctx.fillStyle=color; ctx.fillRect(x,y,w,h);
    }
    ctx.fillStyle='hsl('+((u.id*41+i*73)%360)+' 85% 65%)';
    ctx.fillRect(4,11,8,2);
    sprite.title=name;
    token.append(sprite);
  }
  if(u.hired) token.classList.add('hired');
}
function buildings(home){
  for(const order of ['barracks','tower']){
    const button=byId(order);
    button.hidden=!!home[order];
    button.disabled=room.phase!=='battle'||home.marshmallows<(order==='tower'?35:30);
    button.onclick=()=>command('order',{order});
    for(const base of room.bases){
      const id=order+base.side, pos=base[order];
      let el=byId(id);
      if(!pos){el?.remove();continue;}
      if(!el){
        el=document.createElement('span');el.id=id;el.className='structure';
        el.textContent=order==='tower'?'🗼':'🏰';
        el.title=order;el.style.left=pos.x+'%';el.style.top=pos.y+'%';
        byId('battlefield').append(el);
      }
    }
  }
  const list=byId('training');
  if(!home.barracks)return;
  const count=room.units.filter(u=>u.side===room.side&&u.hired&&u.hp>0).length;
  room.recruits.forEach((spec,type)=>{
    let b=list.children[type];
    if(!b){
      b=document.createElement('button');
      b.textContent=spec.name+' · '+spec.price;
      b.title=spec.hp+' HP · '+spec.damage+' damage · '+spec.speed+' speed · No revival';
      b.onclick=()=>command('order',{order:'train',type});
      list.append(b);
    }
    b.disabled=room.phase!=='battle'||home.marshmallows<spec.price||count>=12;
  });
}
