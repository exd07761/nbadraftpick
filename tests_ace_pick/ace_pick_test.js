'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8');

function context(ratingCap = 875, initialPicks = []) {
  const players = {};
  for (const [id, position] of [['sf1','SF'],['sf2','SF'],['pg','PG'],['sg','SG'],['pf','PF'],['c','C'],['noPos',null]])
    players[id] = { id, name: id, position, overall: 80, pool: 'green' };
  const season = { id:'s', participants:{p1:{id:'p1',name:'P1'},p2:{id:'p2',name:'P2'}}, playerDraftOrder:['p1'], playerDraftPicks:initialPicks, draftSkips:[], bonusPicks:{}, transactions:[], pot:0, currentSeasonDay:1, ratingCap, draftComplete:false, rostersInitialized:false, currentRosters:{} };
  const doc = { exists:true, data:()=>({seasons:{s:season},players,settings:{}}), metadata:{hasPendingWrites:false} };
  const sandbox = { console, window:{USE_SUPABASE_SYNC:false}, firebase:{firestore:()=>({collection:()=>({doc:()=>({onSnapshot:fn=>{fn(doc);return()=>{}},set:()=>Promise.resolve()})}),enablePersistence:()=>Promise.resolve()})} };
  vm.createContext(sandbox); vm.runInContext(src,sandbox); vm.runInContext('this.LeagueData=LeagueData;this.AdminActions=AdminActions;this.FirebaseSync=FirebaseSync;',sandbox); sandbox.FirebaseSync.init();
  return { ...sandbox, players, get season() { return sandbox.LeagueData.getSeason('s'); } };
}
let failed=0;
function test(name, fn) { try { fn(); console.log(`ok - ${name}`); } catch(e) { failed++; console.error(`FAIL - ${name}\n${e.stack}`); } }
function draft(ctx,id,privilegeType) { return ctx.AdminActions.makeDraftPick('s',id,privilegeType?{privilegeType}:undefined); }

test('regular picks retain first-five position restrictions',()=>{ const c=context(); draft(c,'sf1'); assert.throws(()=>draft(c,'sf2'),/already has a SF/); });
test('Joker bypasses position restrictions and is consumed once',()=>{ const c=context(); draft(c,'sf1','joker'); assert.equal(c.season.draftPrivileges.p1.status,'consumed'); assert.throws(()=>draft(c,'sf2','joker'),/already used/); });
test('Ace bypasses position restrictions including unrecognized positions',()=>{ const c=context(); draft(c,'noPos','ace'); assert.equal(c.season.playerDraftPicks[0].privilegeType,'ace'); assert.equal(c.season.draftPrivileges.p1.status,'consumed'); });
test('Ace has no general participant-administration assignment action',()=>{ const c=context(); assert.equal(c.AdminActions.assignDraftAce,undefined); });
test('direct Joker and Ace cannot be combined',()=>{ const c=context(); draft(c,'sf1','joker'); c.AdminActions.undoLastDraftPick('s'); assert.throws(()=>draft(c,'sf2','ace'),/already used|only one/); });
test('direct Ace is restored after undo and can be used again',()=>{ const c=context(); draft(c,'sf1','ace'); c.AdminActions.undoLastDraftPick('s'); assert.equal(c.season.draftPrivileges.p1.status,'available'); draft(c,'sf2','ace'); assert.equal(c.season.playerDraftPicks.length,1); });
test('unused Joker can upgrade to Ace without adding a pick',()=>{ const c=context(); c.AdminActions.assignDraftJoker('s','p1','commissioner'); const before=c.season.playerDraftPicks.length; c.AdminActions.upgradeDraftJokerToAce('s','p1','commissioner'); assert.equal(c.season.playerDraftPicks.length,before); assert.equal(c.season.draftPrivileges.p1.type,'ace'); assert.equal(c.season.draftPrivileges.p1.status,'available'); assert.equal(c.season.draftPrivileges.p1.source,'upgraded'); });
test('used Joker can upgrade while preserving consumed state and pick history',()=>{ const c=context(); draft(c,'sf1','joker'); const original=JSON.stringify(c.season.playerDraftPicks[0]); c.AdminActions.upgradeDraftJokerToAce('s','p1','commissioner'); assert.equal(c.season.draftPrivileges.p1.type,'ace'); assert.equal(c.season.draftPrivileges.p1.status,'consumed'); assert.equal(JSON.stringify(c.season.playerDraftPicks[0]),original); assert.throws(()=>c.AdminActions.upgradeDraftJokerToAce('s','p1'),/cannot be downgraded|again/); });
test('undo restores the same Joker entitlement without reintroducing a second-Joker allowance',()=>{ const c=context(); draft(c,'sf1','joker'); c.AdminActions.undoLastDraftPick('s'); draft(c,'sf2','joker'); assert.equal(c.season.playerDraftPicks.length,1); assert.throws(()=>draft(c,'sf1','joker'),/already used/); });
test('player availability and rating rules still apply to Ace',()=>{ const c=context(75); assert.throws(()=>draft(c,'sf1','ace'),/rating cap/); assert.equal(c.season.draftPrivileges?.p1,undefined); });
test('undoing a regular pick preserves an unused Joker entitlement',()=>{ const c=context(); c.AdminActions.assignDraftJoker('s','p1','commissioner'); const before=JSON.stringify(c.season.draftPrivileges.p1.history); draft(c,'sf1'); c.AdminActions.undoLastDraftPick('s'); assert.equal(c.season.draftPrivileges.p1.status,'available'); assert.equal(JSON.stringify(c.season.draftPrivileges.p1.history),before); });
test('undoing a consumed Joker restores it and appends an undo event',()=>{ const c=context(); draft(c,'sf1','joker'); const used=JSON.stringify(c.season.draftPrivileges.p1.history[0]); c.AdminActions.undoLastDraftPick('s'); const p=c.season.draftPrivileges.p1; assert.equal(p.type,'joker'); assert.equal(p.status,'available'); assert.equal(JSON.stringify(p.history[0]),used); assert.equal(p.history.at(-1).type,'undone'); assert.equal(c.season.playerDraftPicks.length,0); });
test('undoing an Ace restores Ace and preserves history',()=>{ const c=context(); draft(c,'noPos','ace'); const used=JSON.stringify(c.season.draftPrivileges.p1.history[0]); c.AdminActions.undoLastDraftPick('s'); const p=c.season.draftPrivileges.p1; assert.equal(p.type,'ace'); assert.equal(p.status,'available'); assert.equal(JSON.stringify(p.history[0]),used); assert.equal(p.history.at(-1).type,'undone'); assert.equal(c.season.playerDraftPicks.length,0); });
test('undo after Joker-to-Ace conversion preserves Ace classification',()=>{ const c=context(); draft(c,'sf1','joker'); c.AdminActions.upgradeDraftJokerToAce('s','p1','commissioner'); const historyBeforeUndo=c.season.draftPrivileges.p1.history.slice(); c.AdminActions.undoLastDraftPick('s'); const p=c.season.draftPrivileges.p1; assert.equal(p.type,'ace'); assert.equal(p.status,'available'); assert.equal(p.history.length,historyBeforeUndo.length+1); assert.deepEqual(p.history.slice(0,-1),historyBeforeUndo); assert.equal(p.history.at(-1).privilege,'joker'); assert.equal(p.history.at(-1).type,'undone'); assert.equal(c.season.playerDraftPicks.length,0); });
test('legacy season with Joker pick upgrades and undoes without losing privilege history',()=>{ const c=context(875,[{pick:1,participantId:'p1',playerId:'sf1',isJoker:true}]); c.AdminActions.upgradeDraftJokerToAce('s','p1','commissioner'); assert.equal(c.season.draftPrivileges.p1.status,'consumed'); c.AdminActions.undoLastDraftPick('s'); assert.equal(c.season.draftPrivileges.p1.type,'ace'); assert.equal(c.season.draftPrivileges.p1.status,'available'); assert.equal(c.season.draftPrivileges.p1.history.at(-1).type,'undone'); });

if (failed) process.exitCode=1;
