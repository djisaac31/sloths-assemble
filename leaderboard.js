const fs = require('node:fs');
const path = require('node:path');
const { writeJson } = require('./storage');

function monthOf(timestamp) { return new Date(timestamp).toISOString().slice(0, 7); }

function leaderboardStore(directory) {
  function read(month) {
    const file = path.join(directory, 'leaderboard-' + month + '.json');
    let scores;
    try { scores = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      scores = { matches: {}, players: {} };
    }
    return { file, scores };
  }

  function record({ matchId, timestamp, players, winner, damage, difficulty }) {
    if (difficulty || players.length !== 2 || players.some(player => !player.id) ||
        players[0].id === players[1].id || ![0, 1].includes(winner)) return false;
    const { file, scores } = read(monthOf(timestamp));
    if (Object.hasOwn(scores.matches, matchId)) return false;
    scores.matches[matchId] = true;
    players.forEach((player, side) => {
      const score = scores.players[player.id] ||= { name: player.name, wins: 0, damage: 0 };
      score.name = player.name;
      score.wins += Number(side === winner);
      score.damage += damage[side];
    });
    writeJson(file, scores);
    return true;
  }

  function rankings(now = Date.now()) {
    const month = monthOf(now);
    const { scores } = read(month);
    const rows = Object.values(scores.players);
    const rank = (key, tie) => rows.filter(row => row[key] > 0)
      .sort((a, b) => b[key] - a[key] || b[tie] - a[tie] || a.name.localeCompare(b.name)).slice(0, 50)
      .map(row => ({ name: row.name, value: row[key] }));
    return { month, wins: rank('wins', 'damage'), damage: rank('damage', 'wins') };
  }

  return { record, rankings };
}

module.exports = { leaderboardStore };
