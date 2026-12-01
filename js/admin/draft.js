/**
 * admin/draft.js — Phase 2 draft engine + Phase 4B draft experience,
 * redesigned Phase 10.3 into a 2K-style draft console.
 *
 * DATA LAYER — existing draft engine with season privilege handling:
 *   - LeagueData.getDraftState(seasonId)            — round/pick/current participant, derived every render
 *   - LeagueData.getDraftPoolStatus(seasonId, pid)   — every player + status: available/drafted/variant-locked/position-locked/no-position
 *   - LeagueData.getParticipantRoster(seasonId, pid) — that participant's picks, filtered from the
 *                                                       append-only season.playerDraftPicks log in the
 *                                                       order they were made — this IS chronological pick
 *                                                       order already; the Draft Roster panel below renders
 *                                                       this array as-is and never re-sorts it by position.
 *   - LeagueData.getPositionState(seasonId, pid)     — { filled, missing, allFilled } for the Position
 *                                                       Needs panel; this file never recomputes that logic.
 *   - AdminActions.makeDraftPick enforces one Joker/Ace privilege per participant;
 *     position restrictions are skipped only for those privileged picks.
 *
 * VISUAL LAYER — Phase 10.3: the five position columns now render through
 * the shared positionPoolGrid()/_positionPoolRow() component
 * (shared-utils.js, mode:'draft') — the same component the Players pages
 * use — so drafted/locked players stay visible (never removed from the
 * DOM) with a clear status tag, and available players are clickable
 * rows that open a confirmation modal instead of an inline "Draft"
 * button. The left sidebar (On the Clock / Draft Roster / Position
 * Needs) and the search-as-you-type suggestion dropdown are new in
 * Phase 10.3; the old stacked pool sections + bottom round-by-round
 * Draft History panel were replaced by this sidebar (draft history is
 * still fully intact in the data — season.playerDraftPicks — this is a
 * presentation change only, nothing was deleted from the data model).
 */
const AdminDraftView = {
  _filter: '',
  _activePool: 'green',
  _outsideClickBound: false,
  _skipInFlight: false, // Revision 1 — frontend double-submission guard, same pattern as admin/backup.js's this._running

  render(container) {
    const season = LeagueData.getCurrentSeason();
    if (!season) {
      container.innerHTML = `<div class="empty-state"><p>No current season. Create a season first.</p></div>`;
      return;
    }

    // Phase 6.8G: same defensive live-pool readiness check as
    // PublicDraftView (js/views/draft.js) — see that file's comment for
    // the full reasoning. admin.js's own boot Promise.all normally
    // already loads this, and js/admin/seasons.js has its own narrower
    // guard right after creating a live-scoped season, but neither
    // covers every later visit to this page, so this check is
    // independently defensive. isLoaded() only ever goes false→true, so
    // this cannot re-trigger once loaded, and rejection renders a
    // terminal error state instead of retrying automatically.
    if (season.playerPoolScope === LIVE_NBA2K27_POOL_SCOPE && !SupabaseLiveNba2k27PoolCache.isLoaded()) {
      container.innerHTML = `<div class="empty-state"><p>Loading the NBA2K27 player pool…</p></div>`;
      SupabaseLiveNba2k27PoolCache.ensureLoaded().then(
        () => { this.render(container); },
        (err) => {
          console.error('[AdminDraftView] Failed to load the live NBA2K27 pool:', err);
          container.innerHTML = `<div class="empty-state"><p>Couldn't load the NBA2K27 player pool. Please reload this page to try again.</p></div>`;
        }
      );
      return;
    }

    const draftOrder = LeagueData.getPlayerDraftOrder(season.id);
    if (!draftOrder.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p>Set the Player Draft Order (DuckRace #1) before starting the draft.</p>
          <button class="btn btn-primary" data-action="goDraftOrder">Go to DuckRace Orders</button>
        </div>`;
      container.querySelector('[data-action="goDraftOrder"]').onclick = () => AdminApp.renderView('draftOrder');
      return;
    }

    const state = LeagueData.getDraftState(season.id);
    const poolStatus = LeagueData.getDraftPoolStatus(season.id, state.currentParticipantId);
    const gridMode = state.draftComplete ? 'view' : 'draft';

    container.innerHTML = `
      <div class="admin-section draft-v2">
        <div class="admin-section-header">
          <h2>Player Draft — ${escapeHtml(season.name)}</h2>
        </div>

        ${state.draftComplete ? `
        <div class="success-banner">
          ✓ Draft marked complete. ${state.totalPicksMade} pick${state.totalPicksMade !== 1 ? 's' : ''} made.
          NBA team assignment (DuckRace #2) is a separate process — it does not start automatically.
        </div>` : ''}
        ${!state.draftComplete && state.poolExhausted ? `
        <div class="success-banner">
          All players in the database have been drafted. Add more players or mark the draft complete.
        </div>` : ''}

        <div class="draft-topbar">
          <div class="draft-search-wrap" id="draftSearchWrap">
            <span class="draft-search-icon">🔍</span>
            <input type="text" id="draftPlayerSearch" class="draft-search-input"
              placeholder="Search players by name or position…" value="${escapeHtml(this._filter)}" autocomplete="off">
            ${this._filter ? `<button type="button" class="draft-search-clear" id="draftSearchClear" title="Clear search">×</button>` : ''}
            <div class="draft-search-dropdown hidden" id="draftSearchDropdown"></div>
          </div>

          <div class="pool-tabs draft-pool-tabs" id="draftPoolTabs">
            ${this._renderPoolTabButtons(poolStatus)}
          </div>

          <div class="draft-topbar-actions">
            <button class="btn btn-ghost" id="btnUndoPick" ${state.totalPicksMade === 0 ? 'disabled' : ''}>Undo Last Pick</button>
            ${!state.draftComplete && state.currentParticipantId ? `
            <button class="btn btn-ghost" id="btnSkipPick">
              Skip
            </button>` : ''}
            ${state.draftComplete
              ? ''
              : `<button class="btn btn-primary" id="btnMarkDraftComplete">Mark Draft Complete</button>`}
          </div>
        </div>

        <div class="draft-body">
          <aside class="draft-sidebar">
            ${this._renderOnClockCard(season, state)}
            ${this._renderPrivilegeBoard(season, state)}
            ${this._renderDraftRosterCard(season, state)}
            ${this._renderPositionNeedsCard(season, state)}
          </aside>

          <main class="draft-main">
            <div id="availablePlayersWrapper">
              ${this._renderPools(this._applyFilter(poolStatus), gridMode)}
            </div>
          </main>
        </div>
      </div>`;

    this._bindEvents(container, season, state);
    container.querySelectorAll('[data-draft-privilege-action]').forEach(button => button.addEventListener('click', () => {
      AuthBoundary.requireAuth();
      const participantId = button.dataset.participantId;
      const participantName = season.participants[participantId]?.name || 'This participant';
      try {
        if (button.dataset.draftPrivilegeAction === 'assign-joker') {
          AdminActions.assignDraftJoker(season.id, participantId, AuthBoundary.getCurrentUser()?.username || null);
          showToast(`${participantName}'s Joker privilege assigned.`, 'success');
        } else {
          if (!confirm(`Upgrade ${participantName}'s Joker privilege to Ace? The original pick and used status are preserved. No pick or privilege use is added.`)) return;
          AdminActions.upgradeDraftJokerToAce(season.id, participantId, AuthBoundary.getCurrentUser()?.username || null);
          showToast(`${participantName}'s Joker privilege upgraded to Ace.`, 'success');
        }
        AdminApp.renderView('draft');
      } catch (e) { showToast(e.message, 'error'); }
    }));
  },

  _applyFilter(poolStatusList) {
    const q = this._filter.toLowerCase();
    if (!q) return poolStatusList;
    return poolStatusList.filter(({ player }) =>
      player.name.toLowerCase().includes(q) ||
      (player.position || '').toLowerCase().includes(q)
    );
  },

  // ── Sidebar: On the Clock ──────────────────────────────────────────────
  _renderOnClockCard(season, state) {
    if (state.draftComplete) {
      return `
        <div class="draft-card draft-otc-card">
          <div class="draft-card-label">Draft Complete</div>
          <p class="muted" style="margin-top:0.5rem;">${state.totalPicksMade} total pick${state.totalPicksMade !== 1 ? 's' : ''} made.</p>
        </div>`;
    }
    if (!state.currentParticipantId) {
      return `
        <div class="draft-card draft-otc-card">
          <div class="draft-card-label">On the Clock</div>
          <p class="muted" style="margin-top:0.5rem;">No player pool remaining.</p>
        </div>`;
    }

    const abbr = season.nbaTeamAssignments[state.currentParticipantId];
    const privilege = season.draftPrivileges?.[state.currentParticipantId];
    const privilegeLabel = privilege
      ? `${privilege.type === 'ace' ? 'Ace' : 'Joker'} — ${privilege.status === 'consumed' ? 'Used' : 'Available'}${privilege.source === 'upgraded' ? ' · Upgraded' : ''}`
      : 'No privilege assigned';

    return `
      <div class="draft-card draft-otc-card">
        <div class="draft-card-label">On the Clock</div>
        <div class="otc-team-row">
          ${teamBadge(abbr, { size: 'lg' })}
          <div class="otc-identity">
            <span class="otc-participant-name">${escapeHtml(state.currentParticipant?.name || '')}</span>
            ${abbr ? `<span class="otc-team-name">${escapeHtml(LeagueData.getNBATeam(abbr)?.name || '')}</span>` : `<span class="otc-team-name muted">No NBA team assigned yet</span>`}
          </div>
        </div>
        ${state.isBonusTurn ? `
        <div class="info-banner" style="margin-top:0.5rem;padding:0.5rem 0.75rem;font-size:0.85rem;">
          ⭐ ${state.picksNeededThisTurn} pick opportunities available this turn (earlier Skips banked some) — opportunity ${state.picksTakenThisTurn + 1} of ${state.picksNeededThisTurn}. Pick or Skip freely; a Skip here just banks another opportunity for next time.
        </div>` : ''}
        <div class="draft-status-chip" style="margin-top:.6rem"><span class="status-label">Draft privilege</span><span class="status-value">${escapeHtml(privilegeLabel)}</span></div>
        <div class="otc-stats-grid">
          <div class="draft-status-chip">
            <span class="status-label">Round</span>
            <span class="status-value">${state.currentRound ?? '—'}</span>
          </div>
          <div class="draft-status-chip">
            <span class="status-label">Pick in Round</span>
            <span class="status-value">${state.currentPickInRound ?? '—'}</span>
          </div>
          <div class="draft-status-chip">
            <span class="status-label">Overall Pick</span>
            <span class="status-value">${state.currentPickOverall ?? '—'}</span>
          </div>
          <div class="draft-status-chip">
            <span class="status-label">Total Picks</span>
            <span class="status-value">${state.totalPicksMade}</span>
          </div>
        </div>
      </div>`;
  },

  _renderPrivilegeBoard(season, state) {
    const participants = (season.playerDraftOrder || []).map(id => season.participants[id]).filter(Boolean);
    if (!participants.length) return '';
    return `<div class="draft-card"><div class="draft-card-label">Draft Privileges</div>
      <div class="draft-roster-list">${participants.map(p => {
        const privilege = season.draftPrivileges?.[p.id];
        const legacyUsed = (season.playerDraftPicks || []).some(pick => pick.participantId === p.id && (pick.isJoker || pick.privilegeType));
        const usedEventIndex = privilege?.history?.findIndex(event => event.type === 'used' || event.type === 'legacy_used') ?? -1;
        const upgradeEventIndex = privilege?.history?.findIndex(event => event.type === 'upgraded') ?? -1;
        const usageTiming = privilege?.status === 'consumed' && privilege.source === 'upgraded'
          ? usedEventIndex >= 0 && upgradeEventIndex >= 0 && usedEventIndex < upgradeEventIndex ? ' · Used as Joker before upgrade' : ' · Used as Ace after upgrade'
          : '';
        const stateLabel = privilege
          ? `${privilege.type === 'ace' ? 'Ace' : 'Joker'} · ${privilege.status === 'consumed' ? 'Used' : 'Available'}${privilege.source === 'upgraded' ? ' · Upgraded from Joker' : ''}${usageTiming}`
          : legacyUsed ? 'Joker · Used (legacy)' : 'No privilege';
        return `<div class="draft-roster-row"><span class="drr-name">${escapeHtml(p.name)}</span><span class="draft-privilege-state">${escapeHtml(stateLabel)}</span>
          ${!state.draftComplete && !privilege && !legacyUsed ? `<button class="btn btn-sm btn-ghost" data-draft-privilege-action="assign-joker" data-participant-id="${p.id}">Assign Joker</button>` : ''}
          ${!state.draftComplete && (!privilege ? legacyUsed : privilege.type === 'joker') ? `<button class="btn btn-sm btn-primary" data-draft-privilege-action="upgrade-ace" data-participant-id="${p.id}">Upgrade Joker to Ace</button><small class="muted">Upgrading preserves usage. A used Joker stays used.</small>` : ''}
          ${privilege?.history?.length ? `<details><summary>History</summary><ul class="muted">${privilege.history.map(h => `<li>${escapeHtml(h.type)}${h.privilege ? ` · ${escapeHtml(h.privilege)}` : h.from && h.to ? ` · ${escapeHtml(h.from)} → ${escapeHtml(h.to)}` : ''}${h.status ? ` · ${escapeHtml(h.status)}` : ''} · ${escapeHtml(h.timestamp || 'Legacy record')}</li>`).join('')}</ul></details>` : ''}
        </div>`;
      }).join('')}</div></div>`;
  },

  _getDraftRatingPreview(season, participantId, player) {
    const rosterSummary = LeagueData.getRosterSummary(season.id)
      .find(summary => summary.participant.id === participantId);
    const currentRating = rosterSummary?.totalRating ?? 0;
    const ratingCap = rosterSummary?.ratingCap ?? season.ratingCap ?? 875;
    const selectedPlayerOvr = player.overall ?? 0;
    const selectedAlreadyOnRoster = rosterSummary?.rosterEntries?.some(entry => entry.playerId === player.id) || false;
    const projectedRating = currentRating + (selectedAlreadyOnRoster ? 0 : selectedPlayerOvr);
    const remainingCap = ratingCap - projectedRating;
    return { currentRating, selectedPlayerOvr, projectedRating, ratingCap, remainingCap };
  },

  _renderDraftRatingPreview(season, participantId, player) {
    const rating = this._getDraftRatingPreview(season, participantId, player);
    const capMessage = rating.remainingCap < 0
      ? `<p class="draft-rating-warning" role="alert">Projected roster is ${Math.abs(rating.remainingCap)} OVR over the ${rating.ratingCap} cap.</p>`
      : `<p class="draft-rating-remaining">${rating.remainingCap} OVR remaining under the ${rating.ratingCap} cap.</p>`;
    return `<div class="draft-rating-grid">
      <div><span>Current Roster Rating</span><strong>${rating.currentRating}</strong></div>
      <div><span>Selected Player OVR</span><strong>${rating.selectedPlayerOvr}</strong></div>
      <div><span>Projected Roster Rating</span><strong>${rating.projectedRating}</strong></div>
      <div><span>Remaining Rating Cap</span><strong>${rating.remainingCap}</strong></div>
    </div>${capMessage}`;
  },

  // ── Sidebar: Draft Roster — chronological pick order, NEVER regrouped
  // by position. getParticipantRoster() already returns picks filtered
  // from the append-only playerDraftPicks log in the order they were
  // made, so array index + 1 IS this participant's pick number. ──────────
  _renderDraftRosterCard(season, state) {
    const participantId = state.currentParticipantId;
    if (!participantId) {
      return `
        <div class="draft-card draft-roster-card">
          <div class="draft-card-label">Draft Roster</div>
          <p class="muted" style="margin-top:0.5rem;">—</p>
        </div>`;
    }

    const roster = LeagueData.getParticipantRoster(season.id, participantId);

    return `
      <div class="draft-card draft-roster-card">
        <div class="draft-card-label">Draft Roster <span class="draft-roster-count">(${roster.length})</span></div>
        <div class="draft-roster-list">
          ${roster.length === 0
            ? `<p class="muted" style="padding:0.25rem 0;">No picks yet.</p>`
            : roster.map((r, i) => this._renderRosterRow(r, i + 1)).join('')}
        </div>
      </div>`;
  },

  _renderRosterRow(r, pickNum) {
    const p = r.player;
    if (!p) {
      return `
        <div class="draft-roster-row">
          <span class="drr-num">${pickNum}</span>
          <span class="drr-name muted">(removed player)</span>
        </div>`;
    }
    // Rule 13/14: a Joker Pick shows its DESIGNATED position (chip +
    // small "JOKER" tag, reusing the existing PINK classification color
    // via classificationBadge) instead of the natural position chip —
    // same "effective position" idea the rest of the app already uses
    // for a Joker anywhere else (roster/trade views).
    const pos = r.effectivePosition || (CORE_POSITIONS.includes(p.position) ? p.position : '—');
    const poolClass = r.isJoker ? 'draft-pos-chip-joker' : (p.pool === 'blue' ? 'draft-pos-chip-blue' : 'draft-pos-chip-green');
    return `
      <div class="draft-roster-row">
        <span class="drr-num">${pickNum}</span>
        <span class="draft-pos-chip ${poolClass}">${escapeHtml(pos)}</span>
        <span class="drr-name" title="${escapeHtml(p.name)}">${r.privilegeType === 'ace' ? '<span class="draft-joker-tag">ACE</span> ' : r.isJoker || r.privilegeType === 'joker' ? '<span class="draft-joker-tag">JOKER</span> ' : ''}${escapeHtml(p.name)}</span>
        <span class="drr-ovr">${p.overall ?? '—'}</span>
      </div>`;
  },

  // ── Sidebar: Position Needs — reads LeagueData.getPositionState() as-is,
  // never recomputes the mandatory-first-five rule itself. ───────────────
  _renderPositionNeedsCard(season, state) {
    const participantId = state.currentParticipantId;
    if (!participantId) return '';

    const posState = LeagueData.getPositionState(season.id, participantId);

    return `
      <div class="draft-card draft-needs-card">
        <div class="draft-card-label">Position Need</div>
        <div class="position-need-row">
          ${CORE_POSITIONS.map(pos => `
            <span class="position-need-pill ${posState.filled[pos] ? 'position-need-pill--complete' : 'position-need-pill--needed'}" title="${posState.filled[pos] ? 'Filled' : 'Needed'}">
              ${pos}<span class="position-need-dot" aria-hidden="true"></span>
            </span>`).join('')}
        </div>
        ${posState.allFilled
          ? `<p class="position-complete-msg">✓ First five complete — any position now allowed.</p>`
          : ''}
        <div class="draft-needs-legend">
          <span class="legend-dot-sm complete"></span> Filled
          <span class="legend-dot-sm needed"></span> Needed
        </div>
      </div>`;
  },

  // ── Pool tab buttons (topbar) — content panes live in the main column;
  // click handler toggles both by data-pool / data-pool-pane, wherever
  // they are in the DOM, so the two can live in different containers. ────
  // Phase D1: added the White tab alongside Green/Blue — White players
  // are Blue-like for every game/league rule (isBlueLike, unchanged) but
  // are their own pool for display/tab purposes, same as Green/Blue.
  _renderPoolTabButtons(poolStatusList) {
    const green = poolStatusList.filter(e => e.player.pool === 'green');
    const blue = poolStatusList.filter(e => e.player.pool === 'blue');
    const white = poolStatusList.filter(e => e.player.pool === 'white');
    const active = this._activePool || 'green';
    return `
      <button type="button" class="pool-tab pool-tab-green ${active === 'green' ? 'active' : ''}" data-pool="green">
        <span class="pool-dot"></span> Green Pool <span class="pool-tab-count">${green.length}</span>
      </button>
      <button type="button" class="pool-tab pool-tab-blue ${active === 'blue' ? 'active' : ''}" data-pool="blue">
        <span class="pool-dot"></span> Blue Pool <span class="pool-tab-count">${blue.length}</span>
      </button>
      <button type="button" class="pool-tab pool-tab-white ${active === 'white' ? 'active' : ''}" data-pool="white">
        <span class="pool-dot"></span> White Pool <span class="pool-tab-count">${white.length}</span>
      </button>`;
  },

  // Players with no pool assigned still exist in the underlying data but
  // are intentionally excluded from all tabs — no user-facing
  // "Unassigned Pool" anywhere in Phase 10. Phase D1: added the White
  // pane, reusing positionPoolGrid() exactly like Green/Blue already do —
  // no new grid logic.
  _renderPools(poolStatusList, mode) {
    const green = poolStatusList.filter(e => e.player.pool === 'green');
    const blue = poolStatusList.filter(e => e.player.pool === 'blue');
    const white = poolStatusList.filter(e => e.player.pool === 'white');
    const active = this._activePool || 'green';

    return `
      <div class="pool-pane ${active === 'green' ? 'active' : ''}" data-pool-pane="green">
        ${positionPoolGrid(green, 'green', { mode, secondaryPosition: true })}
      </div>
      <div class="pool-pane ${active === 'blue' ? 'active' : ''}" data-pool-pane="blue">
        ${positionPoolGrid(blue, 'blue', { mode, secondaryPosition: true })}
      </div>
      <div class="pool-pane ${active === 'white' ? 'active' : ''}" data-pool-pane="white">
        ${positionPoolGrid(white, 'white', { mode, secondaryPosition: true })}
      </div>`;
  },

  _bindEvents(container, season, state) {
    const searchInput = container.querySelector('#draftPlayerSearch');
    const dropdown = container.querySelector('#draftSearchDropdown');
    const gridMode = state.draftComplete ? 'view' : 'draft';
    const poolStatus = LeagueData.getDraftPoolStatus(season.id, state.currentParticipantId);

    const refreshBoard = () => {
      container.querySelector('#availablePlayersWrapper').innerHTML =
        this._renderPools(this._applyFilter(poolStatus), gridMode);
      this._bindBoardEvents(container, season);
    };

    searchInput.oninput = e => {
      this._filter = e.target.value;
      refreshBoard();
      this._updateSearchDropdown(container, season, poolStatus, gridMode);
    };
    searchInput.addEventListener('focus', () => this._updateSearchDropdown(container, season, poolStatus, gridMode));
    searchInput.addEventListener('keydown', e => { if (e.key === 'Escape') dropdown.classList.add('hidden'); });
    // Bound once, ever — looks up the live #draftSearchWrap by id at click
    // time rather than closing over this render's `container`, so it never
    // needs to be re-registered (and never leaks) across re-renders.
    if (!this._outsideClickBound) {
      document.addEventListener('click', (e) => {
        const wrap = document.getElementById('draftSearchWrap');
        const dd = document.getElementById('draftSearchDropdown');
        if (wrap && dd && !wrap.contains(e.target)) dd.classList.add('hidden');
      }, { capture: true });
      this._outsideClickBound = true;
    }

    container.querySelector('#draftSearchClear')?.addEventListener('click', () => {
      this._filter = '';
      AdminApp.renderView('draft');
    });

    this._bindBoardEvents(container, season);

    // Pool tabs — Green Pool / Blue Pool only, no Unassigned tab
    container.querySelectorAll('.pool-tab').forEach(tab => {
      tab.onclick = () => {
        this._activePool = tab.dataset.pool;
        container.querySelectorAll('.pool-tab').forEach(t => t.classList.toggle('active', t === tab));
        container.querySelectorAll('.pool-pane').forEach(p =>
          p.classList.toggle('active', p.dataset.poolPane === this._activePool));
      };
    });

    // Undo
    container.querySelector('#btnUndoPick').onclick = () => {
      AuthBoundary.requireAuth();
      try {
        AdminActions.undoLastDraftPick(season.id);
        showToast('Last pick undone.', 'success');
        AdminApp.renderView('draft');
      } catch (e) {
        showToast(e.message, 'error');
      }
    };

    // Skip (Revision 1) — the only path that calls AdminActions.skipDraftPick.
    // Frontend double-submission guard mirrors admin/backup.js's pattern:
    // a this._skipInFlight flag plus immediately disabling the button.
    const skipBtn = container.querySelector('#btnSkipPick');
    if (skipBtn && !skipBtn.disabled) {
      skipBtn.onclick = () => {
        if (this._skipInFlight) return;
        this._openSkipConfirm(season, skipBtn);
      };
    }

    // Mark complete
    container.querySelector('#btnMarkDraftComplete')?.addEventListener('click', () => {
      AuthBoundary.requireAuth();
      AdminActions.markDraftComplete(season.id);
      showToast('Draft marked complete.', 'success');
      AdminApp.renderView('draft');
    });
  },

  // Bind (or re-bind, after any innerHTML refresh) clicks on drafted-eligible
  // rows in the position board — opens the confirmation modal. Never calls
  // makeDraftPick directly from here; that only happens after the modal's
  // own "Draft Player" button is clicked.
  _bindBoardEvents(container, season) {
    container.querySelectorAll('[data-action="selectPlayer"]').forEach(row => {
      const open = () => {
      const player = LeagueData.getPlayer(row.dataset.playerId, season.id);
        if (player) this._openDraftConfirm(season, player);
      };
      row.onclick = open;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
  },

  _updateSearchDropdown(container, season, poolStatus, gridMode) {
    const dropdown = container.querySelector('#draftSearchDropdown');
    const q = this._filter.trim().toLowerCase();
    if (!q) { dropdown.classList.add('hidden'); dropdown.innerHTML = ''; return; }

    const matches = poolStatus.filter(({ player }) =>
      player.name.toLowerCase().includes(q) || (player.position || '').toLowerCase().includes(q)
    ).slice(0, 6);

    if (!matches.length) {
      dropdown.innerHTML = `<div class="draft-search-empty">No players match "${escapeHtml(this._filter)}"</div>`;
      dropdown.classList.remove('hidden');
      return;
    }

    dropdown.innerHTML = `
      ${matches.map(({ player, status }) => {
        // Bug fix — see _positionPoolRow in shared-utils.js for the full
        // rationale: 'position-locked'/'no-position' come from the
        // player's NATURAL position and must not block opening the
        // confirm modal, since a Joker Pick can draft them at a different
        // effective position. Only 'drafted' and 'variant-locked' are
        // truly absolute here.
        const openable = status !== 'drafted' && status !== 'signed' && status !== 'rostered' && status !== 'variant-locked';
        const label = { drafted: 'Drafted', signed: 'Signed', rostered: 'Rostered', 'variant-locked': 'Variant taken', 'position-locked': 'Locked', 'no-position': 'No position' }[status];
        return `
          <div class="draft-search-row ${openable ? '' : 'disabled'}" ${openable ? `data-action="selectPlayer" data-player-id="${player.id}"` : ''}>
            <span class="dsr-name">${escapeHtml(player.name)}</span>
            <span class="dsr-pos">${player.position || '—'}</span>
            <span class="dsr-ovr">${player.overall ?? '—'}</span>
            <span class="pool-badge pool-badge-${player.pool || 'green'}">${poolLabel(player.pool)}</span>
            ${label ? `<span class="dsr-status">${label}</span>` : ''}
          </div>`;
      }).join('')}
      <div class="draft-search-footer" id="draftSearchViewAll">View all results for "${escapeHtml(this._filter)}"</div>`;

    dropdown.classList.remove('hidden');

    dropdown.querySelectorAll('[data-action="selectPlayer"]').forEach(row => {
      row.onclick = () => {
        const player = LeagueData.getPlayer(row.dataset.playerId, season.id);
        dropdown.classList.add('hidden');
        if (player) this._openDraftConfirm(season, player);
      };
    });
    dropdown.querySelector('#draftSearchViewAll')?.addEventListener('click', () => {
      dropdown.classList.add('hidden');
      container.querySelector('#draftPlayerSearch').blur();
    });
  },

  // ── Skip confirmation modal (Revision 1) — mirrors the same modal
  // pattern as _openDraftConfirm below. this._skipInFlight guards against
  // rapid double-clicks on the confirm button itself, same idea as
  // admin/backup.js's this._running. ──────────────────────────────────────
  _openSkipConfirm(season, triggerBtn) {
    document.getElementById('skipConfirmOverlay')?.remove();
    const state = LeagueData.getDraftState(season.id);
    const remainingOpportunities = Math.max(1, state.picksNeededThisTurn - state.picksTakenThisTurn);
    const currentName = escapeHtml(state.currentParticipant?.name || 'This participant');
    const opportunityLabel = remainingOpportunities === 1 ? 'opportunity' : 'opportunities';
    const skipCount = remainingOpportunities;

    const overlay = document.createElement('div');
    overlay.id = 'skipConfirmOverlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="skipConfirmTitle">
        <div class="modal-eyebrow">Skip Pick</div>
        <div class="modal-player-name" id="skipConfirmTitle">Skip ${currentName}'s turn?</div>
        <p class="modal-prompt">
          ${currentName} has ${remainingOpportunities} pick ${opportunityLabel} remaining in this sitting.
          ${remainingOpportunities > 1
            ? `Skip all ${remainingOpportunities} remaining opportunities now? Each skipped opportunity will be banked for their next scheduled turn.`
            : 'Skip this opportunity now? It will be banked for their next scheduled turn.'}
        </p>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="skipModalCancelBtn">Cancel</button>
          <button class="btn btn-primary" id="skipModalConfirmBtn">${remainingOpportunities > 1 ? `Skip All ${remainingOpportunities}` : 'Skip Opportunity'}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.getElementById('skipModalCancelBtn').onclick = close;
    const onKeydown = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKeydown); } };
    document.addEventListener('keydown', onKeydown);

    document.getElementById('skipModalConfirmBtn').onclick = () => {
      if (this._skipInFlight) return;
      this._skipInFlight = true;
      if (triggerBtn) triggerBtn.disabled = true;
      AuthBoundary.requireAuth();
      try {
        AdminActions.skipDraftPick(season.id, skipCount);
        showToast(`${currentName}'s ${skipCount === 1 ? 'opportunity' : `${skipCount} opportunities`} skipped.`, 'success');
        close();
        AdminApp.renderView('draft');
      } catch (e) {
        showToast(e.message, 'error');
        close();
      } finally {
        this._skipInFlight = false;
      }
    };
  },

  // ── Confirmation modal — the ONLY path that calls AdminActions.makeDraftPick.
  // Appended to document.body (not `container`) since AdminApp.renderView
  // replaces `container`'s entire innerHTML on success; the overlay is
  // explicitly removed before that happens either way. ──────────────────
  _openDraftConfirm(season, player) {
    document.getElementById('draftConfirmOverlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'draftConfirmOverlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="draftConfirmTitle">
        <div class="modal-eyebrow">Draft Player</div>
        <div class="modal-player-name" id="draftConfirmTitle">${escapeHtml(player.name)}</div>
        <div class="modal-player-meta">
          <span>${player.position || '—'}</span> · <span>${player.overall ?? '—'} OVR</span>
          <span class="pool-badge pool-badge-${player.pool || 'green'}" style="margin-left:0.5rem;">${player.pool === 'white' ? 'White Pool' : player.pool === 'blue' ? 'Blue Pool' : 'Green Pool'}</span>
        </div>
        <p class="modal-prompt">Choose how this player will be drafted.</p>
        ${(() => {
          const pid = LeagueData.getDraftState(season.id).currentParticipantId;
          const privilege = season.draftPrivileges?.[pid];
          const canUse = privilege?.status !== 'consumed';
          return `<label class="draft-joker-toggle"><input type="radio" name="draftPrivilege" value="none" checked><span><strong>Standard Pick</strong><small>Uses the player's natural primary position and normal draft restrictions.</small></span></label>
            ${canUse && (!privilege || privilege.type === 'joker') ? `<label class="draft-joker-toggle"><input type="radio" name="draftPrivilege" value="joker"><span><strong>Joker Pick</strong><small>Special draft privilege. Select any of the five positions for this player.</small></span></label>` : ''}
            ${canUse && (!privilege || privilege.type === 'ace') ? `<label class="draft-joker-toggle"><input type="radio" name="draftPrivilege" value="ace"><span><strong>Ace Pick${privilege?.source === 'upgraded' ? ' · Upgraded' : ''}</strong><small>Premium draft privilege. Select any of the five positions for this player.</small></span></label>` : ''}
            ${!canUse ? `<p class="muted">${privilege.type === 'ace' ? 'Ace' : 'Joker'} privilege already used.</p>` : ''}
            <div id="draftEffectivePositionWrap" class="draft-effective-position" hidden><label for="draftEffectivePosition">Position for this player</label><select id="draftEffectivePosition"><option value="">Select a position</option>${['PG','SG','SF','PF','C'].map(position => `<option value="${position}">${position}</option>`).join('')}</select><p class="muted">The selected position is saved to the roster. This privilege is consumed after confirmation.</p></div>
            <div id="draftPositionSummary" class="draft-position-summary" hidden></div>`;
        })()}
        <section id="draftRatingPreview" class="draft-rating-preview" aria-live="polite" hidden>
          <h3>Roster Rating Preview</h3>
          <div id="draftRatingPreviewValues"></div>
        </section>
        <div id="draftRuleReminder" class="info-banner" role="status" aria-live="polite"
          style="display:none;margin-top:0.75rem;"></div>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="modalCancelBtn">Cancel</button>
          <button class="btn btn-primary" id="modalConfirmBtn">Draft Player</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.getElementById('modalCancelBtn').onclick = close;
    const onKeydown = e => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKeydown); } };
    document.addEventListener('keydown', onKeydown);

    // Privileged picks require an explicit roster position. The selected
    // effectivePosition is persisted with both the pick and roster projection.
    const privilegeInputs = [...overlay.querySelectorAll('input[name="draftPrivilege"]')];
    const confirmBtn = document.getElementById('modalConfirmBtn');
    const ruleReminder = document.getElementById('draftRuleReminder');
    const positionWrap = document.getElementById('draftEffectivePositionWrap');
    const positionSelect = document.getElementById('draftEffectivePosition');
    const positionSummary = document.getElementById('draftPositionSummary');
    const ratingPreview = document.getElementById('draftRatingPreview');
    const ratingPreviewValues = document.getElementById('draftRatingPreviewValues');
    const participantId = LeagueData.getDraftState(season.id).currentParticipantId;
    const updateConfirmLabel = () => {
      const selected = privilegeInputs.find(input => input.checked)?.value || 'none';
      const privileged = selected === 'ace' || selected === 'joker';
      const position = positionSelect?.value || '';
      confirmBtn.textContent = selected === 'ace' ? 'Ace Pick' : selected === 'joker' ? 'Joker Pick' : 'Standard Pick';
      positionWrap.hidden = !privileged;
      positionSummary.hidden = !privileged || !position;
      positionSummary.textContent = privileged && position ? `Selected roster position: ${position}` : '';
      ratingPreview.hidden = !privileged;
      if (privileged) ratingPreviewValues.innerHTML = this._renderDraftRatingPreview(season, participantId, player);
      ruleReminder.textContent = privileged ? 'The selected position will be assigned to this player. The privilege will be consumed after confirmation.' : '';
      ruleReminder.style.display = privileged ? '' : 'none';
      confirmBtn.disabled = privileged && !position;
    };
    privilegeInputs.forEach(input => input.addEventListener('change', updateConfirmLabel));
    positionSelect?.addEventListener('change', updateConfirmLabel);
    updateConfirmLabel();

    document.getElementById('modalConfirmBtn').onclick = () => {
      AuthBoundary.requireAuth();
      const privilegeType = privilegeInputs.find(input => input.checked)?.value;
      const effectivePosition = positionSelect?.value;
      if ((privilegeType === 'joker' || privilegeType === 'ace') && !effectivePosition) {
        showToast('Select a position for this privileged pick.', 'error');
        return;
      }
      try {
        AdminActions.makeDraftPick(season.id, player.id, privilegeType && privilegeType !== 'none' ? { privilegeType, effectivePosition, actor: AuthBoundary.getCurrentUser()?.username || null } : undefined);
        showToast(`${player.name} drafted${privilegeType && privilegeType !== 'none' ? ` with ${privilegeType === 'ace' ? 'Ace' : 'Joker'} Pick` : ''}.`, 'success');
        this._filter = ''; // clear search so the next view starts fresh
        close();
        AdminApp.renderView('draft');
      } catch (e) {
        showToast(e.message, 'error');
        close();
      }
    };
  },
};
