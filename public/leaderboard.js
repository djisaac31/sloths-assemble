import { collectors, collectionSize } from './collectors.mjs';
import { guestKey, api } from './world-data.mjs?v=39';

function renderRanking(id, entries) {
  const body = document.getElementById(id);
  if (!entries.length) {
    const row = body.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 3;
    cell.textContent = id === 'rankOwned' ? 'Tame your first sloth to join the board.' : 'No results this month yet.';
    return;
  }
  entries.forEach(({ name, value, rank, mine }, index) => {
    const row = body.insertRow();
    row.insertCell().textContent = String(rank ?? index + 1);
    if (mine) row.className = 'my-rank';
    row.insertCell().textContent = name;
    row.insertCell().textContent = value.toLocaleString();
  });
}

async function showCollectors() {
  const summary = document.getElementById('myCount');
  const data = await api('/api/collectors').catch(() => null);
  if (data?.signedIn) {
    summary.textContent = data.me ? 'Your rank is #' + data.me.rank + ' · ' + data.me.value + ' owned' : 'You own 0 sloths.';
  } else {
    const worlds = JSON.parse(localStorage.getItem(guestKey) || '[]');
    const total = worlds.reduce((n,w)=>n+collectionSize(w),0);
    if (!data || data.local) {
      document.getElementById('collectorTitle').textContent = 'Your worlds on this device';
      document.getElementById('ownerLabel').textContent = 'World';
      summary.textContent = 'Guest saves · ' + total + ' owned. Online rankings are unavailable.';
      renderRanking('rankOwned',collectors(worlds.map(w=>({username:w.name,worlds:[w]}))).top);
      return;
    }
    summary.textContent = 'Guest saves · ' + total + ' owned locally. Sign in and copy your worlds to join the shared board.';
  }
  renderRanking('rankOwned',data.top);
}
showCollectors().catch(()=>{ document.getElementById('myCount').textContent='Could not load sloth counts.'; });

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
