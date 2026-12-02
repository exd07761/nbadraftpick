/**
 * admin/seasons.js — Season management view
 *
 * NBA2K27 live-pool redesign: a new season no longer has a "Use NBA2K27
 * seeded pool" checkbox, and creating one no longer copies the curated
 * NBA2K27 pool into `data.players`/`league/main` at all (that's what
 * pushed that single Firestore document past its 1 MiB limit). Every new
 * season is automatically scoped to LiveNba2k27PoolCache's live pool
 * (js/data.js) the moment it's created — the Draft immediately shows the
 * NBA2K27 players, with no manual seed step and nothing to undo.
 *
 * The OLD manual "Seed NBA2K27 Pool" / "Undo Seed" buttons are gone from
 * this form entirely, but AdminActions.seedSeasonFromNba2k27Pool()/
 * undoSeasonSeed() are UNCHANGED and still exported — every season that
 * was already created the old way (`playerPoolScope` set to its own id,
 * with real records copied into `data.players`) keeps resolving its
 * players exactly as before. This view only stops OFFERING that old path
 * for new seasons; it still shows the retry buttons for any existing
 * season still in that old, not-yet-fully-seeded state (playerPoolScope
 * set to its own id — not the live-pool sentinel — with no draft picks
 * yet), so nothing that already depended on them breaks.
 */
const AdminSeasonsView = {
  render(container) {
    const seasons = LeagueData.getAllSeasons();
    const currentId = LeagueData.getCurrentSeasonId();

    container.innerHTML = `
      <div class="admin-section">
        <div class="admin-section-header">
          <h2>Seasons</h2>
          <button class="btn btn-primary" id="btnNewSeason">+ New Season</button>
        </div>

        <div id="newSeasonForm" class="inline-form hidden">
          <input type="text" id="newSeasonName" class="input" placeholder="Season name (e.g. Season 4)" maxlength="60">
          <input type="number" id="newSeasonEntryFee" class="input input-sm" placeholder="Entry Fee" min="0" step="1" value="300" title="Entry Fee (₱)">
          <input type="number" id="newSeasonFreeTrades" class="input input-sm" placeholder="Free Trades" min="0" step="1" value="2" title="Free Trades">
          <input type="number" id="newSeasonFreeSwaps" class="input input-sm" placeholder="Free Swaps" min="0" step="1" value="2" title="Free Swaps">
          <label class="helper-text"><input type="checkbox" id="newSeasonIsTest"> Test season (temporary data; can be deleted with draft privilege history)</label>
          <button class="btn btn-primary" id="btnCreateSeason">Create</button>
          <button class="btn btn-ghost" id="btnCancelSeason">Cancel</button>
        </div>

        ${seasons.length === 0 ? `
        <div class="empty-state">
          <p>No seasons yet. Create one to get started.</p>
        </div>` : `
        <div class="table-scroll">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Season</th><th>Status</th><th>Participants</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${seasons.map(s => {
              const count = LeagueData.getParticipants(s.id).length;
              const hasPicks = (s.playerDraftPicks || []).length > 0;
              // Old-workflow season: playerPoolScope is set, but to its OWN
              // id rather than the live-pool sentinel — meaning it was
              // (or still needs to be) seeded via the retired manual flow.
              // A brand-new season's playerPoolScope is always the live
              // sentinel, so this is never true for it.
              const isOldWorkflowScope = s.playerPoolScope && s.playerPoolScope !== LIVE_NBA2K27_POOL_SCOPE;
              return `
                <tr class="${s.id === currentId ? 'row-active' : ''}">
                  <td>
                    ${escapeHtml(s.name)}
                    ${s.id === currentId ? '<span class="badge-current">CURRENT</span>' : ''}
                    ${s.isTestSeason === true ? '<span class="status-chip status-draft" title="Test season; its records may be permanently deleted">TEST</span>' : ''}
                    ${s.playerPoolScope ? '<span class="status-chip" title="Drafts from the NBA2K27 player pool">NBA2K27 POOL</span>' : ''}
                  </td>
                  <td><span class="status-chip status-${s.status}">${formatStatus(s.status)}</span></td>
                  <td>${count}</td>
                  <td class="action-cell">
                    ${s.id !== currentId ? `<button class="btn btn-sm btn-ghost" data-action="setCurrent" data-id="${s.id}">Set Current</button>` : ''}
                    ${isOldWorkflowScope && !hasPicks ? `<button class="btn btn-sm btn-secondary" data-action="seedPool" data-id="${s.id}" data-name="${escapeHtml(s.name)}">Seed NBA2K27 Pool</button>` : ''}
                    ${isOldWorkflowScope && !hasPicks ? `<button class="btn btn-sm btn-ghost" data-action="undoSeed" data-id="${s.id}" data-name="${escapeHtml(s.name)}">Undo Seed</button>` : ''}
                    <button class="btn btn-sm btn-danger" data-action="deleteSeason" data-id="${s.id}" data-name="${escapeHtml(s.name)}">Delete</button>
                  </td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>`}

        <div id="seedResultPanel"></div>
      </div>`;

    // New season toggle
    container.querySelector('#btnNewSeason').onclick = () => {
      container.querySelector('#newSeasonForm').classList.remove('hidden');
      container.querySelector('#newSeasonName').focus();
    };
    container.querySelector('#btnCancelSeason').onclick = () => {
      container.querySelector('#newSeasonForm').classList.add('hidden');
    };
    container.querySelector('#btnCreateSeason').onclick = async () => {
      AuthBoundary.requireAuth();
      const name = container.querySelector('#newSeasonName').value.trim();
      if (!name) { showToast('Enter a season name.', 'error'); return; }

      // Entry Fee / Free Trades / Free Swaps — F1 schema fields only, no
      // financial behavior wired to these values yet. Blank inputs fall
      // back to createSeason()'s own defaults (300/2/2) rather than being
      // sent as overrides.
      const entryFeeVal = container.querySelector('#newSeasonEntryFee').value.trim();
      const freeTradesVal = container.querySelector('#newSeasonFreeTrades').value.trim();
      const freeSwapsVal = container.querySelector('#newSeasonFreeSwaps').value.trim();
      const financialSettings = {};
      if (entryFeeVal !== '') financialSettings.entryFee = entryFeeVal;
      if (freeTradesVal !== '') financialSettings.freeTrades = freeTradesVal;
      if (freeSwapsVal !== '') financialSettings.freeSwaps = freeSwapsVal;

      const createBtn = container.querySelector('#btnCreateSeason');
      createBtn.disabled = true;
      createBtn.textContent = 'Creating…';
      const isTestSeason = container.querySelector('#newSeasonIsTest').checked;

      // Every new season is scoped to the live NBA2K27 pool automatically
      // (see AdminActions.createSeason's `scopePlayerPool` doc) — no
      // checkbox, no seed step. The Draft/Roster/Players pages resolve its
      // players from LiveNba2k27PoolCache the moment this season exists;
      // nothing is copied into `data.players`/`league/main` here.
      let season;
      try {
        season = AdminActions.createSeason(name, financialSettings, true, isTestSeason);
        // The test marker is what grants the database guard's deletion
        // exception, so do not report test-season creation until its save is
        // confirmed. Ordinary season creation keeps its existing behavior.
        if (isTestSeason) await ActiveSync.waitForPendingSave();
      } catch (e) {
        showToast(e.message, 'error');
        createBtn.disabled = false;
        createBtn.textContent = 'Create';
        return;
      }

      // Make sure the live pool is actually in memory before handing
      // control back — normally already true (the app bootstrap awaits
      // LiveNba2k27PoolCache.ensureLoaded() before any view ever renders,
      // same as it does for FirebaseSync), so this typically resolves
      // immediately. Guards the rare case of an admin clicking Create
      // before that bootstrap step has settled.
      try {
        await SupabaseLiveNba2k27PoolCache.ensureLoaded();
      } catch (e) {
        showToast(`"${name}" created, but the NBA2K27 pool failed to load: ${e.message}. Reload and try the Draft page again.`, 'error');
        AdminApp.renderView('seasons');
        return;
      }

      showToast(`"${name}" created — NBA2K27 players are ready to draft.`, 'success');
      AdminApp.renderView('seasons');
    };

    // Table actions
    container.querySelectorAll('[data-action]').forEach(btn => {
      btn.onclick = async () => {
        AuthBoundary.requireAuth();
        const { action, id, name } = btn.dataset;
        if (action === 'setCurrent') {
          AdminActions.setCurrentSeason(id);
          showToast('Current season updated.', 'success');
          AdminApp.renderView('seasons');
        } else if (action === 'deleteSeason') {
          const season = LeagueData.getSeason(id);
          const deleteMessage = season && season.isTestSeason === true
            ? `Delete test season "${name}" and all of its draft privilege history and season-scoped records? This cannot be undone.`
            : `Delete season "${name}"? This cannot be undone.`;
          if (!confirm(deleteMessage)) return;
          btn.disabled = true;
          btn.textContent = 'Deleting…';
          try {
            await AdminActions.deleteSeason(id);
            showToast('Season deleted and confirmed in the cloud.', 'success');
            AdminApp.renderView('seasons');
          } catch (e) {
            // saveAndConfirm() refreshes SupabaseSync's cache before it
            // rejects. If that authoritative refresh shows the season is
            // already gone (for example, the write committed but its RPC
            // response was lost), reflect that confirmed state without
            // claiming the request itself received a successful response.
            const seasonStillExists = !!LeagueData.getSeason(id);
            AdminApp.renderView('seasons');
            if (!seasonStillExists) {
              showToast('The season is no longer present in the confirmed cloud data.', 'success');
            } else {
              showToast(formatSeasonDeletionError(e), 'error');
            }
          }
        } else if (action === 'seedPool') {
          // Retained only for a season still in the OLD manual-seed state
          // (see isOldWorkflowScope above) — never rendered for a new
          // season, which is always live-pool scoped from creation.
          btn.disabled = true;
          btn.textContent = 'Seeding…';
          try {
            const result = await AdminActions.seedSeasonFromNba2k27Pool(id);
            showToast(`Seeded ${result.seeded} player(s) into "${name}".`, 'success');
            container.querySelector('#seedResultPanel').innerHTML = renderSeedResult(name, result);
          } catch (e) {
            showToast(e.message, 'error');
            btn.disabled = false;
            btn.textContent = 'Seed NBA2K27 Pool';
          }
        } else if (action === 'undoSeed') {
          if (!confirm(`Remove every NBA2K27-seeded player from "${name}"? This only works before any pick has been made.`)) return;
          try {
            const result = AdminActions.undoSeasonSeed(id);
            showToast(`Removed ${result.removed} seeded player(s) from "${name}".`, 'success');
            AdminApp.renderView('seasons');
          } catch (e) {
            showToast(e.message, 'error');
          }
        }
      };
    });
  }
};

function formatSeasonDeletionError(error) {
  const code = error && typeof error.code === 'string' ? error.code : '';
  const message = error && typeof error.message === 'string' ? error.message : '';

  if (code === 'PT409' || code === '40001') {
    return 'The league changed in another session. The latest state was loaded; reload before trying again.';
  }
  if (code === '42501') {
    return 'Commissioner authorization was rejected. The season was not deleted.';
  }
  if (code === '23514' && /season.*draft privilege|draft privilege.*season/i.test(message)) {
    return 'This season has draft privilege history and cannot be deleted.';
  }
  if (code === '23514' || code === '22P02' || code === '22023') {
    return `The database rejected the deletion (SQLSTATE ${code}). The season was not deleted.`;
  }
  if (/refresh failed|could not be confirmed|reload before editing/i.test(message)) {
    return 'The cloud save could not be confirmed. The latest available state was loaded; reload before editing again.';
  }
  return code
    ? `The cloud save failed (SQLSTATE ${code}). The season was not deleted.`
    : 'The cloud save could not be confirmed. The season was not deleted; reload before editing again.';
}

function renderSeedResult(seasonName, r) {
  return `
    <div class="nba-promo-confirm-card" style="margin-top:1rem;">
      <div class="nba-promo-eyebrow">NBA2K27 Pool Seed — ${escapeHtml(seasonName)}</div>
      <div>Source entries examined <strong>${r.totalExamined}</strong></div>
      <div>Seeded <strong>${r.seeded}</strong></div>
      <div>Already seeded (skipped) <strong>${r.alreadySeeded}</strong></div>
      <div>UNASSIGNED (skipped) <strong>${r.unassigned}</strong></div>
      <div>Orphan — no source record <strong>${r.orphan}</strong></div>
      <div>Invalid position <strong>${r.invalidPosition}</strong></div>
      <div>Invalid pool <strong>${r.invalidPool}</strong></div>
      <div>Missing effective name <strong>${r.missingName}</strong></div>
      <div>Invalid overall <strong>${r.invalidOverall}</strong></div>
      ${r.skippedDetails && r.skippedDetails.length ? `
        <details style="margin-top:0.5rem;">
          <summary class="helper-text">Skipped player details (${r.skippedDetails.length})</summary>
          <ul class="helper-text">${r.skippedDetails.map(d => `<li>${escapeHtml(d.slug)} — ${escapeHtml(d.reason)}</li>`).join('')}</ul>
        </details>` : ''}
    </div>`;
}
