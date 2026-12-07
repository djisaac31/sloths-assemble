import { api, loadWorlds, slothStats } from './world-data.mjs';

const byId = id => document.getElementById(id);
const form = byId('roomForm');
const code = new URLSearchParams(location.search).get('code');
const status = byId('battleStatus');
let room, selected, busy = false, polling = false, stopped = false, revision = 0;
const choices = [];
const groups = [];
const tokens = new Map();

function message(text) { status.textContent = text; }

function post(action, data = {}) {
  return api('/api/battle/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, ...data })
  });
}

if (form) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const input = byId('roomValue').value.trim();
      const hosting = form.dataset.action === 'host';
      const result = await post(form.dataset.action, hosting ? { limit: Number(input) } : { code: input });
      location.assign('/battle.html?code=' + encodeURIComponent(result.code) + '&v=14');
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
}

function renderGroups() {
  const list = byId('groups');
  list.replaceChildren();
  groups.forEach((group, index) => {
    const row = document.createElement('li');
    row.textContent = (group.length === 1 ? 'Solo' : 'Squad of ' + group.length) + ' · ' +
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
  for (const world of worlds) {
    for (const id of world.tamed.filter(id => !world.sold?.includes(id))) {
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
  if (!choices.length) roster.textContent = 'Collect a sloth in a signed-in world, then return here.';
  for (const group of room.groups) {
    const recovered = group.map(pick => choices.find(choice => choice.pick.world === pick.world && choice.pick.id === pick.id));
    if (recovered.every(Boolean)) groups.push(recovered);
  }
  renderGroups();
}

function render() {
  byId('roomInfo').textContent = 'Room ' + room.code + ' · Up to ' + room.limit + ' slots each · ' +
    room.players.map(player => player.name + (player.ready ? ' (' + player.count + ' units, ' + player.members + ' sloths)' : ' (choosing)')).join(' vs ');
  byId('staging').hidden = room.phase !== 'lobby';
  byId('arena').hidden = room.phase === 'lobby';
  if (room.phase === 'lobby') updatePicker();
  if (room.phase !== 'lobby') renderArena();
  if (room.phase === 'finished') {
    message(room.winner === 'Draw' ? 'Draw.' : room.winner + ' won the battle.');
    stopped = true;
  }
}

function renderArena() {
  const now = Date.now();
  for (const unit of room.units) {
    let token = tokens.get(unit.id);
    if (!token) {
      token = document.createElement('button');
      token.className = 'unit';
      token.type = 'button';
      token.addEventListener('click', event => { event.stopPropagation(); selectUnit(unit.id); });
      tokens.set(unit.id, token);
      byId('battlefield').append(token);
    }
    token.hidden = unit.hp <= 0;
    token.style.left = unit.x + '%';
    token.style.top = unit.y + '%';
    token.classList.toggle('mine', unit.side === room.side);
    token.classList.toggle('enemy', unit.side !== room.side);
    token.classList.toggle('active', unit.id === selected);
    token.classList.toggle('flame', unit.flame > now);
    token.classList.toggle('guarding', unit.guard > now);
    token.classList.toggle('stunned', unit.stunned > now);
    token.textContent = unit.count > 1 ? '×' + unit.count : unit.hp;
    token.title = unit.members.join(', ') + ' · ' + unit.hp + '/' + unit.maxHp + ' HP';
    token.setAttribute('aria-label', unit.name + ', ' + unit.count + ' sloths, ' + unit.hp + ' health' +
      (unit.side === room.side ? ', yours' : ', enemy'));
  }
  const unit = room.units.find(entry => entry.id === selected && entry.hp > 0);
  if (!unit) selected = undefined;
  byId('unitInfo').textContent = unit ? unit.name + ' · ' + unit.hp + '/' + unit.maxHp + ' HP · ' +
    unit.members.join(', ') : 'Select one of your units.';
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
  ability.disabled = !unit || remaining > 0 || room.phase !== 'battle';
  ability.textContent = remaining > 0 ? 'Recharging (' + Math.ceil(remaining / 1000) + 's)' : 'Use ability';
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
  busy = true;
  revision++;
  try {
    room = await post(action, data);
    message('');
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
  if (!code) { message('Create or join a room first.'); return; }
  try {
    room = await api('/api/battle/state?code=' + encodeURIComponent(code));
    const { worlds } = await loadWorlds();
    makeRoster(worlds);
    render();
  } catch (error) { message(error.message); return; }
  function addSelection() {
    const chosen = selections();
    if (!chosen.length || groups.length >= room.limit) return;
    groups.push(chosen);
    for (const choice of chosen) choice.input.checked = false;
    renderGroups();
  }
  byId('addGroup').addEventListener('click', addSelection);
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
    if (room.phase !== 'battle' || selected === undefined) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const coordinate = (value, start, span) => Math.max(0, Math.min(100, (value - start) * 100 / span));
    command('order', { unit: selected, order: 'move',
      x: coordinate(event.clientX, rect.left, rect.width), y: coordinate(event.clientY, rect.top, rect.height) });
  });
  byId('copyCode').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(room.code); message('Copied room code ' + room.code + '.'); }
    catch { message('Room code: ' + room.code); }
  });
  byId('leaveRoom').addEventListener('click', async () => {
    try { await post('leave'); location.assign('/host.html'); }
    catch (error) { message(error.message); }
  });
  setInterval(refresh, 300);
}
