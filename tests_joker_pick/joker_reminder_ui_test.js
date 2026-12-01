'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'admin', 'draft.js'), 'utf8');
const dom = new JSDOM('<!doctype html><body></body>');
const player = { id: 'next', name: 'Next Player', position: 'PG', overall: 80, pool: 'green' };
const submitted = [];
let toastMessage = '';
const context = {
  document: dom.window.document,
  window: dom.window,
  CORE_POSITIONS: ['PG', 'SG', 'SF', 'PF', 'C'],
  escapeHtml: value => String(value ?? ''),
  AuthBoundary: { requireAuth() {}, getCurrentUser: () => ({ username: 'commissioner' }) },
  showToast(message) { toastMessage = message; },
  AdminActions: {
    makeDraftPick(seasonId, playerId, options) {
      submitted.push({ seasonId, playerId, options: options ? JSON.parse(JSON.stringify(options)) : null });
    },
  },
  AdminApp: { renderView() {} },
  LeagueData: {
    getDraftState() { return { currentParticipantId: 'team-a' }; },
  },
};
vm.createContext(context);
vm.runInContext(`${source}\nthis.draftView = AdminDraftView;`, context, { filename: 'draft.js' });
const season = { id: 'season-1', participants: { 'team-a': { name: 'Team A' } }, draftPrivileges: {} };

for (const privilegeType of ['ace', 'joker']) {
  context.draftView._openDraftConfirm(season, player);
  const inputs = [...dom.window.document.querySelectorAll('input[name="draftPrivilege"]')];
  const standard = inputs.find(input => input.value === 'none');
  const choice = inputs.find(input => input.value === privilegeType);
  assert.ok(standard, 'standard-pick option remains available');
  assert.ok(choice, `${privilegeType} option remains available`);
  assert.equal(standard.checked, true);
  const positionWrap = dom.window.document.getElementById('draftEffectivePositionWrap');
  assert.equal(positionWrap.hidden, true, 'standard pick hides position selection');
  choice.checked = true;
  choice.dispatchEvent(new dom.window.Event('change'));
  assert.equal(positionWrap.hidden, false, `${privilegeType} pick shows position selection`);
  const positionSelect = dom.window.document.getElementById('draftEffectivePosition');
  positionSelect.value = 'SF';
  positionSelect.dispatchEvent(new dom.window.Event('change'));

  const confirm = dom.window.document.getElementById('modalConfirmBtn');
  const reminder = dom.window.document.getElementById('draftRuleReminder');
  assert.equal(confirm.textContent, `${privilegeType === 'ace' ? 'Ace' : 'Joker'} Pick`);
  assert.equal(confirm.disabled, false);
  assert.match(dom.window.document.getElementById('draftPositionSummary').textContent, /SF/);
  assert.notEqual(reminder.style.display, 'none');
  assert.match(reminder.textContent, /consumed after confirmation/);
  confirm.click();
  assert.match(toastMessage, new RegExp(`${privilegeType === 'ace' ? 'Ace' : 'Joker'} Pick`));
}

assert.deepEqual(submitted.map(entry => entry.options?.privilegeType), ['ace', 'joker']);
assert.deepEqual(submitted.map(entry => entry.options?.effectivePosition), ['SF', 'SF']);
console.log('Ace/Joker selection controls remain available, update the confirmation label, and submit the selected privilege.');
