'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'admin.css'), 'utf8');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'admin', 'draft.js'), 'utf8');
const dom = new JSDOM('<!doctype html><body></body>');
const style = dom.window.document.createElement('style');
style.textContent = css;
dom.window.document.head.appendChild(style);
const player = { id: 'next', name: 'Next Player', position: 'PG', overall: 97, pool: 'green' };
const submitted = [];
let toastMessage = '';
let activeParticipantId = 'team-a';
const ratingSummaries = [
  { participant: { id: 'team-a' }, totalRating: 650, ratingCap: 875, rosterEntries: [{ playerId: 'existing-a', player: { overall: 650 } }] },
  { participant: { id: 'team-b' }, totalRating: 220, ratingCap: 875, rosterEntries: [{ playerId: 'existing-b', player: { overall: 220 } }] },
];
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
    getDraftState() { return { currentParticipantId: activeParticipantId }; },
    getRosterSummary() { return ratingSummaries; },
  },
};
vm.createContext(context);
vm.runInContext(`${source}\nthis.draftView = AdminDraftView;`, context, { filename: 'draft.js' });
const season = { id: 'season-1', participants: { 'team-a': { name: 'Team A' } }, draftPrivileges: {} };
const selectPrivilege = type => {
  const input = dom.window.document.querySelector(`input[name="draftPrivilege"][value="${type}"]`);
  input.checked = true;
  input.dispatchEvent(new dom.window.Event('change'));
};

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
  assert.equal(dom.window.getComputedStyle(positionWrap).display, 'none', 'CSS keeps hidden position selection out of layout');
  const standardConfirm = dom.window.document.getElementById('modalConfirmBtn');
  assert.equal(standardConfirm.disabled, false, 'standard pick does not require a position selection');
  positionWrap.querySelector('select').value = 'C';
  standardConfirm.click();
  assert.equal(submitted.at(-1).options, null, 'standard pick submits no effective position or privilege options');
  assert.equal(submitted.at(-1).playerId, player.id);
  context.draftView._openDraftConfirm(season, player);
  const inputsAfterReopen = [...dom.window.document.querySelectorAll('input[name="draftPrivilege"]')];
  const standardAfterReopen = inputsAfterReopen.find(input => input.value === 'none');
  const choiceAfterReopen = inputsAfterReopen.find(input => input.value === privilegeType);
  const positionWrapAfterReopen = dom.window.document.getElementById('draftEffectivePositionWrap');
  assert.equal(standardAfterReopen.checked, true);
  choiceAfterReopen.checked = true;
  choiceAfterReopen.dispatchEvent(new dom.window.Event('change'));
  assert.equal(positionWrapAfterReopen.hidden, false, `${privilegeType} selection shows selector after switching from Standard`);
  assert.notEqual(dom.window.getComputedStyle(positionWrapAfterReopen).display, 'none');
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
  const ratingPreview = dom.window.document.getElementById('draftRatingPreview');
  assert.equal(ratingPreview.hidden, false, `${privilegeType} pick shows rating preview`);
  const ratingValues = dom.window.document.getElementById('draftRatingPreviewValues').textContent;
  assert.match(ratingValues, /Current Roster Rating\s*650/);
  assert.match(ratingValues, /Selected Player OVR\s*97/);
  assert.match(ratingValues, /Projected Roster Rating\s*747/);
  assert.match(ratingValues, /Remaining Rating Cap\s*128/);
  confirm.click();
  assert.match(toastMessage, new RegExp(`${privilegeType === 'ace' ? 'Ace' : 'Joker'} Pick`));
}

assert.deepEqual(submitted.map(entry => entry.options?.privilegeType), [undefined, 'ace', undefined, 'joker']);
assert.deepEqual(submitted.map(entry => entry.options?.effectivePosition), [undefined, 'SF', undefined, 'SF']);

// Position changes re-render the preview without counting the selected player twice.
context.draftView._openDraftConfirm(season, player);
const previewSelect = dom.window.document.getElementById('draftEffectivePosition');
dom.window.document.querySelector('input[name="draftPrivilege"][value="joker"]').checked = true;
dom.window.document.querySelector('input[name="draftPrivilege"][value="joker"]').dispatchEvent(new dom.window.Event('change'));
previewSelect.value = 'C';
previewSelect.dispatchEvent(new dom.window.Event('change'));
assert.match(dom.window.document.getElementById('draftRatingPreviewValues').textContent, /Projected Roster Rating\s*747/);

// Defensive guard: if the selected player appears in the current roster snapshot,
// the projection does not add their OVR a second time.
ratingSummaries[0].totalRating = 747;
ratingSummaries[0].rosterEntries.push({ playerId: player.id, player: { overall: player.overall } });
context.draftView._openDraftConfirm(season, player);
selectPrivilege('ace');
assert.match(dom.window.document.getElementById('draftRatingPreviewValues').textContent, /Projected Roster Rating\s*747/);
ratingSummaries[0].totalRating = 650;
ratingSummaries[0].rosterEntries.pop();

// Selecting a different player opens a fresh confirmation using that player's OVR.
context.draftView._openDraftConfirm(season, { ...player, id: 'lower-ovr', name: 'Lower OVR', overall: 80 });
selectPrivilege('ace');
assert.match(dom.window.document.getElementById('draftRatingPreviewValues').textContent, /Projected Roster Rating\s*730/);

// The on-clock participant's rating is used rather than another participant's.
activeParticipantId = 'team-b';
context.draftView._openDraftConfirm(season, player);
selectPrivilege('joker');
assert.match(dom.window.document.getElementById('draftRatingPreviewValues').textContent, /Current Roster Rating\s*220/);
assert.match(dom.window.document.getElementById('draftRatingPreviewValues').textContent, /Projected Roster Rating\s*317/);

// Over-cap selections show the amount over and do not hide existing data-layer validation.
ratingSummaries[1].totalRating = 800;
context.draftView._openDraftConfirm(season, player);
selectPrivilege('ace');
const overCapPosition = dom.window.document.getElementById('draftEffectivePosition');
overCapPosition.value = 'SF';
overCapPosition.dispatchEvent(new dom.window.Event('change'));
const overCapPreview = dom.window.document.getElementById('draftRatingPreviewValues');
assert.match(overCapPreview.textContent, /Projected Roster Rating\s*897/);
assert.match(overCapPreview.textContent, /Remaining Rating Cap\s*-22/);
assert.match(overCapPreview.textContent, /22 OVR over the 875 cap/);
assert.equal(dom.window.document.getElementById('modalConfirmBtn').disabled, false, 'the data-layer cap validator remains authoritative');

// Standard stays unchanged and keeps the privileged preview hidden.
context.draftView._openDraftConfirm(season, player);
assert.equal(dom.window.document.getElementById('draftRatingPreview').hidden, true);
console.log('Ace/Joker selection controls remain available, update the confirmation label, and submit the selected privilege.');
