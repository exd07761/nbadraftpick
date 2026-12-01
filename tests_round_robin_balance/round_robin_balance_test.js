'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(
  path.join(__dirname, '..', 'js', 'data.js'),
  'utf8'
).replace(/\r\n/g, '\n');
const start = source.indexOf('function generateRoundRobinRounds(teamIds) {');
const end = source.indexOf('\n}\n', start) + 2;
if (start < 0 || end < 2) throw new Error('Round Robin generator not found');

const sandbox = { generateId: (() => { let id = 0; return () => 'test-' + (++id); })() };
vm.createContext(sandbox);
vm.runInContext(source.slice(start, end) + '\nthis.generateRoundRobinRounds = generateRoundRobinRounds;', sandbox);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

for (const teamCount of [2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14, 16, 20]) {
  const ids = Array.from({ length: teamCount }, (_, i) => 'team-' + i);
  const rounds = sandbox.generateRoundRobinRounds(ids);
  const expectedRounds = teamCount % 2 === 0 ? teamCount - 1 : teamCount;
  const expectedGames = teamCount * (teamCount - 1) / 2;
  const games = rounds.flatMap(round => round.matchups).filter(m => m.teamB !== null);
  assert(rounds.length === expectedRounds, teamCount + ' teams: incorrect round count');
  assert(games.length === expectedGames, teamCount + ' teams: incorrect game count');

  const pairs = new Set();
  const homeCounts = Object.fromEntries(ids.map(id => [id, 0]));
  const awayCounts = Object.fromEntries(ids.map(id => [id, 0]));
  for (const round of rounds) {
    const appearances = new Set();
    for (const m of round.matchups) {
      assert(!appearances.has(m.teamA), teamCount + ' teams: team appears twice in one round');
      appearances.add(m.teamA);
      if (m.teamB === null) continue;
      assert(!appearances.has(m.teamB), teamCount + ' teams: team appears twice in one round');
      appearances.add(m.teamB);
      assert(m.home && m.away && m.home !== m.away, teamCount + ' teams: missing/invalid home-away assignment');
      assert([m.teamA, m.teamB].includes(m.home) && [m.teamA, m.teamB].includes(m.away), 'home/away must match the pairing');
      const pair = [m.teamA, m.teamB].sort().join('|');
      assert(!pairs.has(pair), teamCount + ' teams: duplicate opponent pairing');
      pairs.add(pair);
      homeCounts[m.home]++;
      awayCounts[m.away]++;
    }
  }
  const homeValues = Object.values(homeCounts);
  assert(Math.max(...homeValues) - Math.min(...homeValues) <= 1, teamCount + ' teams: home counts differ by more than one');
  assert(ids.every(id => homeCounts[id] + awayCounts[id] === teamCount - 1), teamCount + ' teams: incorrect per-team game total');
  if (teamCount %  2 === 1) assert(homeValues.every(v => v === (teamCount - 1) / 2), teamCount + ' teams: odd-size home count is not exact');
  console.log('ok - ' + teamCount + ' teams');
}
console.log('All round-robin balance checks passed.');
