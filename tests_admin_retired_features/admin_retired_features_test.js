'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const adminSource = fs.readFileSync(path.join(root, 'js', 'admin.js'), 'utf8');
const retiredViews = ['trades', 'financial', 'nba2k27PositionSort', 'nba2k27LiveImport'];
const requiredActiveViews = ['participants', 'players', 'backup', 'nba2kImport', 'hallOfFame'];

const sidebarLinks = Array.from(html.matchAll(/<a\b(?=[^>]*\badmin-nav-link\b)([^>]*)>([\s\S]*?)<\/a>/gi));
const sidebarViews = sidebarLinks.map(([, attrs]) => attrs.match(/\bdata-view="([^"]+)"/)?.[1]).filter(Boolean);

for (const retired of retiredViews) {
  assert(!sidebarViews.includes(retired), `retired view ${retired} must not be in the sidebar`);
}
for (const label of ['Trade / Swap', 'Finances', 'NBA 2K27 Position Sorting', 'NBA 2K27 Live Update']) {
  assert(!sidebarLinks.some(([, , contents]) => contents.includes(label)), `retired label ${label} must not be in the sidebar`);
}
for (const active of requiredActiveViews) {
  assert(sidebarViews.includes(active), `active view ${active} must remain in the sidebar`);
}
assert(!html.includes('js/admin/trades.js'), 'retired Trade / Swap view script must not be imported');
assert(!html.includes('js/admin/financial.js'), 'retired Finances view script must not be imported');
assert(!html.includes('css/admin-financial-theme.css'), 'retired Finances stylesheet must not be imported');

const rendered = [];
const links = sidebarViews.map((view) => ({
  dataset: { view },
  classList: { toggle() {} },
  addEventListener(type, handler) { if (type === 'click') this.onClick = handler; },
}));
const container = { innerHTML: '' };
const shell = { classList: { contains: () => true } };
const elements = {
  adminViewContainer: container,
  adminShell: shell,
  loginScreen: { classList: { add() {}, remove() {} } },
  adminUsername: { textContent: '' },
};
const document = {
  addEventListener() {},
  querySelectorAll(selector) { return selector === '.admin-nav-link' ? links : []; },
  getElementById(id) { return elements[id] || null; },
};
const names = [
  'AdminSeasonsView', 'AdminParticipantsView', 'AdminPlayersView', 'AdminDraftOrderView',
  'AdminDraftView', 'AdminTeamAssignmentView', 'AdminRosterView', 'AdminScheduleView',
  'AdminPlayoffsView', 'AdminBackupView', 'Nba2kImport', 'Nba2kDatabaseView',
  'Nba2k27PoolView', 'AdminHallOfFameView',
];
const sandbox = {
  document,
  AuthBoundary: { onAuthStateChanged() {}, getCurrentUser: () => null },
  ActiveSync: { onRemoteChange() {} },
};
for (const name of names) sandbox[name] = { render(target) { rendered.push(name); target.innerHTML = name; } };
vm.createContext(sandbox);
vm.runInContext(adminSource, sandbox, { filename: 'js/admin.js' });
const adminApp = vm.runInContext('AdminApp', sandbox);
for (const retired of retiredViews) {
  assert(!(retired in adminApp.routes), `retired route ${retired} must not be registered`);
}
adminApp.init();

for (const link of links) {
  let prevented = false;
  link.onClick({ preventDefault() { prevented = true; } });
  assert(prevented, `sidebar click for ${link.dataset.view} should prevent hash navigation`);
  const route = adminApp.routes[link.dataset.view];
  assert(route, `sidebar route ${link.dataset.view} must be registered`);
  assert.strictEqual(container.innerHTML, Object.keys(sandbox).find((name) => sandbox[name] === route),
    `sidebar route ${link.dataset.view} should render its registered view`);
}
assert.strictEqual(rendered.length, sidebarViews.length, 'every remaining sidebar route should render once');
console.log(`Admin retired-feature regression passed (${sidebarViews.length} active sidebar routes).`);
