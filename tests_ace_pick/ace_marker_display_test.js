'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const docData = {
  players: {
    acePlayer: { id: 'acePlayer', name: 'Ace Player', position: 'SF', overall: 90, pool: 'green' },
    jokerPlayer: { id: 'jokerPlayer', name: 'Joker Player', position: 'C', overall: 85, pool: 'green' },
    privilegeOnlyJokerPlayer: { id: 'privilegeOnlyJokerPlayer', name: 'Privilege-only Joker Player', position: 'PF', overall: 83, pool: 'green' },
    normalPlayer: { id: 'normalPlayer', name: 'Normal Player', position: 'PG', overall: 80, pool: 'green' },
  },
  seasons: {
    s: {
      id: 's', name: 'Marker Test Season',
      participants: { p1: { id: 'p1', name: 'Team One' }, p2: { id: 'p2', name: 'Team Two' }, p3: { id: 'p3', name: 'Team Three' } },
      playerDraftOrder: ['p1', 'p2', 'p3'],
      playerDraftPicks: [
        { round: 1, pick: 1, participantId: 'p1', playerId: 'acePlayer', privilegeType: 'ace', effectivePosition: 'C' },
        { round: 1, pick: 2, participantId: 'p2', playerId: 'jokerPlayer', isJoker: true },
        { round: 2, pick: 3, participantId: 'p1', playerId: 'normalPlayer' },
        { round: 2, pick: 4, participantId: 'p3', playerId: 'privilegeOnlyJokerPlayer', privilegeType: 'joker', effectivePosition: 'SF' },
      ],
      draftSkips: [], bonusPicks: {}, transactions: [], pot: 0, currentSeasonDay: 1,
      ratingCap: 875, draftComplete: true, rostersInitialized: false, currentRosters: {},
    },
  },
  settings: { currentSeasonId: 's' },
};

function makeSandbox() {
  const snapshot = { exists: true, data: () => structuredClone(docData), metadata: { hasPendingWrites: false } };
  const sandbox = {
    console,
    window: { USE_SUPABASE_SYNC: false },
    firebase: { firestore: () => ({
      collection: () => ({ doc: () => ({ onSnapshot: callback => { callback(snapshot); return () => {}; }, set: () => Promise.resolve() }) }),
      enablePersistence: () => Promise.resolve(),
    }) },
  };
  vm.createContext(sandbox);
  for (const file of [
    'js/data.js', 'js/shared-utils.js', 'js/admin/draft.js', 'js/admin/roster.js',
    'js/views/roster.js', 'js/views/draft.js',
  ]) vm.runInContext(read(file), sandbox, { filename: file });
  vm.runInContext(`
    this.LeagueData = LeagueData;
    this.AdminActions = AdminActions;
    this.FirebaseSync = FirebaseSync;
    this.AdminDraftView = AdminDraftView;
    this.AdminRosterView = AdminRosterView;
    this.PublicRosterView = PublicRosterView;
    this.PublicDraftView = PublicDraftView;
  `, sandbox);
  sandbox.FirebaseSync.init();
  return sandbox;
}

const sandbox = makeSandbox();
const { LeagueData, AdminActions, AdminDraftView, AdminRosterView, PublicRosterView, PublicDraftView } = sandbox;
const season = () => LeagueData.getSeason('s');
const summaryFor = id => LeagueData.getRosterSummary('s').find(s => s.participant.id === id);
const cardNameCell = (html, name) => {
  const nameIndex = html.indexOf(name);
  assert.notEqual(nameIndex, -1, `expected roster HTML to contain ${name}`);
  return html.slice(Math.max(0, nameIndex - 100), nameIndex);
};

// 1, 2, and 8: the actual live-draft roster row renders one privilege marker,
// preserves legacy Joker records, and leaves standard picks unmarked.
{
  const p1Roster = LeagueData.getCurrentRoster('s', 'p1');
  const p2Roster = LeagueData.getCurrentRoster('s', 'p2');
  const p3Roster = LeagueData.getCurrentRoster('s', 'p3');
  const aceRow = AdminDraftView._renderRosterRow(p1Roster[0], 1);
  const jokerRow = AdminDraftView._renderRosterRow(p2Roster[0], 2);
  const standardRow = AdminDraftView._renderRosterRow(p1Roster[1], 3);
  const privilegeOnlyJokerRow = AdminDraftView._renderRosterRow(p3Roster[0], 4);
  assert.match(aceRow, /class="draft-joker-tag">ACE<\/span>/);
  assert.match(aceRow, /draft-pos-chip[^>]*>C<\/span>/, 'live draft roster shows Ace effective position');
  assert.doesNotMatch(aceRow, /class="draft-joker-tag">JOKER<\/span>/);
  assert.match(jokerRow, /class="draft-joker-tag">JOKER<\/span>/);
  assert.doesNotMatch(jokerRow, /class="draft-joker-tag">ACE<\/span>/);
  assert.doesNotMatch(standardRow, /class="draft-joker-tag">(?:ACE|JOKER)<\/span>/);
  assert.match(privilegeOnlyJokerRow, /class="draft-joker-tag">JOKER<\/span>/);
  console.log('ok - live draft roster marks Ace and legacy Joker picks; standard picks stay unmarked');
}

// 3-6 and 8: both roster views use the same marker class before and after
// roster initialization, with no marker on the standard pick.
for (const initialized of [false, true]) {
  if (initialized) AdminActions.initializeRostersFromDraft('s');
  for (const [label, renderCard] of [
    ['Admin Roster', (summary) => AdminRosterView._renderRosterCard(summary, 875, null, 's')],
    ['Public Roster', (summary) => PublicRosterView._renderRosterCard(summary, 875, null)],
  ]) {
    const one = renderCard(summaryFor('p1'));
    const two = renderCard(summaryFor('p2'));
    const three = renderCard(summaryFor('p3'));
    assert.match(cardNameCell(one, 'Ace Player'), /class="draft-joker-tag">ACE<\/span>/, `${label} Ace marker`);
    assert.match(cardNameCell(two, 'Joker Player'), /class="draft-joker-tag">JOKER<\/span>/, `${label} legacy Joker marker`);
    assert.match(cardNameCell(three, 'Privilege-only Joker Player'), /class="draft-joker-tag">JOKER<\/span>/, `${label} privilege-only Joker marker`);
    assert.match(three, /PINK/, `${label} privilege-only Joker classification`);
    assert.match(three, /title="Joker-assigned position"/, `${label} privilege-only Joker position indicator`);
    assert.match(three, /<td>SF <span title="Joker-assigned position">/, `${label} shows selected Joker effective position`);
    assert.match(two, /PINK/, `${label} legacy Joker classification`);
    assert.match(two, /title="Joker-assigned position"/, `${label} legacy Joker position indicator`);
    assert.doesNotMatch(one, /title="Joker-assigned position"/, `${label} Ace has no Joker position indicator`);
    assert.doesNotMatch(one, /PINK/, `${label} Ace has no Joker classification`);
    assert.doesNotMatch(cardNameCell(one, 'Normal Player'), /class="draft-joker-tag">(?:ACE|JOKER)<\/span>/, `${label} standard pick has no privilege marker`);
    assert.doesNotMatch(cardNameCell(one, 'Normal Player'), /title="Joker-assigned position"/, `${label} standard pick has no Joker position indicator`);
    assert.doesNotMatch(cardNameCell(three, 'Privilege-only Joker Player'), /ACE<\/span>/, `${label} Joker not misclassified as Ace`);
    console.log(`ok - ${label} renders Ace, legacy and privilege-only Joker, and unmarked standard picks (${initialized ? 'initialized' : 'pre-initialized'})`);
  }
}

// An Ace privilege remains Ace even if a stale legacy flag is present.
for (const [label, renderCard] of [
  ['Admin Roster', (summary) => AdminRosterView._renderRosterCard(summary, 875, null, 's')],
  ['Public Roster', (summary) => PublicRosterView._renderRosterCard(summary, 875, null)],
]) {
  const aceSummary = summaryFor('p1');
  aceSummary.rosterEntries.find(entry => entry.playerId === 'acePlayer').isJoker = true;
  const html = renderCard(aceSummary);
  assert.match(cardNameCell(html, 'Ace Player'), /class="draft-joker-tag">ACE<\/span>/, `${label} Ace marker takes precedence`);
  assert.doesNotMatch(html, /PINK|title="Joker-assigned position"/, `${label} Ace does not receive Joker treatment`);
}
console.log('ok - Ace classification takes precedence over a stale Joker flag');

// 7: public full draft history distinguishes Ace and Joker picks and leaves a
// normal pick unlabeled. ACE takes precedence if historical flags coexist.
{
  const currentSeason = season();
  const state = LeagueData.getDraftState('s');
  const history = PublicDraftView._renderHistoryPanel(currentSeason, state);
  assert.match(history, /<strong>ACE PICK<\/strong> Ace Player/);
  assert.match(history, /<strong>JOKER PICK<\/strong> Joker Player/);
  assert.match(history, /C · 90/, 'history shows the selected effective position');
  assert.match(history, /Normal Player/);
  assert.doesNotMatch(history, /<strong>(?:ACE PICK|JOKER PICK)<\/strong> Normal Player/);
  console.log('ok - draft history distinguishes ACE PICK and JOKER PICK without tagging standard picks');
}

// Existing confirmation controls remain visible and unchanged.
assert.match(read('js/admin/draft.js'), /value="ace"/);
assert.match(read('js/admin/draft.js'), /value="joker"/);
console.log('ok - Ace and Joker options remain available in the draft confirmation modal');
{
  const currentSeason = season();
  currentSeason.draftPrivileges = {
    p1: { type: 'ace', status: 'available', source: 'upgraded', history: [{ type: 'upgraded', from: 'joker', to: 'ace' }] },
    p2: { type: 'joker', status: 'consumed', source: 'direct', history: [{ type: 'used', privilege: 'joker' }] },
    p3: { type: 'ace', status: 'consumed', source: 'upgraded', history: [{ type: 'used', privilege: 'joker' }, { type: 'upgraded', from: 'joker', to: 'ace', status: 'consumed' }] },
  };
  const board = AdminDraftView._renderPrivilegeBoard(currentSeason, { draftComplete: false });
  assert.match(board, /Ace · Available · Upgraded from Joker/);
  assert.match(board, /Joker · Used/);
  assert.match(board, /Ace · Used · Upgraded from Joker · Used as Joker before upgrade/);
  assert.match(board, /Upgrade Joker to Ace/);
  console.log('ok - admin privilege board shows type, usage status, upgrade action, and history context');
}
assert.match(read('css/admin.css'), /\.draft-joker-tag\s*\{[^}]*color:\s*#c2185b/s);
assert.match(read('css/public-theme.css'), /\.draft-joker-tag\s*\{[^}]*color:\s*#c2185b/s);
console.log('ok - public roster marker reuses the existing Joker tag visual treatment');
