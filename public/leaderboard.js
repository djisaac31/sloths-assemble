import { api } from './world-data.mjs?v=39';

function renderRanking(id, entries) {
  const body = document.getElementById(id);
  if (!entries.length) {
    const row = body.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 3;
    cell.textContent = 'No results this month yet.';
    return;
  }
  entries.forEach(({ name, value }, index) => {
    const row = body.insertRow();
    row.insertCell().textContent = String(index + 1);
    row.insertCell().textContent = name;
    row.insertCell().textContent = value.toLocaleString();
  });
}

const status = document.getElementById('rankingStatus');
try {
  const data = await api('/api/leaderboard');
  document.getElementById('rankingMonth').textContent = new Intl.DateTimeFormat('en', {
    month: 'long', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(data.month + '-01T00:00:00Z'));
  renderRanking('rankWins', data.wins);
  renderRanking('rankDamage', data.damage);
  document.getElementById('rankings').hidden = false;
  status.textContent = '';
} catch (error) {
  status.textContent = 'Could not load the leaderboard. ' + error.message;
}
