/**
 * Blackjack Live Companion View + Live Hand Advisor ("Should I Hit?") + Math Formula Breakdown
 */

import { RANKS, RANK_DISPLAY } from '../engine/cards.js';
import { COUNTING_SYSTEMS, computeBlackjackState } from '../engine/blackjack.js';
import { computeBlackjackAdvice } from '../engine/blackjackAdvisor.js';
import { store } from '../state/store.js';

function formatSigned(num, decimals = 0) {
  const fixed = num.toFixed(decimals);
  return num > 0 ? `+${fixed}` : fixed;
}

export function renderBlackjackView(container) {
  const state = store.getState();
  const bj = computeBlackjackState(state.bj);
  const { inputTarget, playerCards, dealerUpcard, rules } = state.bj;
  const advice = computeBlackjackAdvice({
    playerCards,
    dealerUpcard,
    bjState: bj,
    rules,
  });

  const tcColor =
    bj.trueCount >= 1.5 ? 'text-pos' : bj.trueCount <= -1.5 ? 'text-neg' : '';
  const rcColor =
    bj.runningCount > 0 ? 'text-pos' : bj.runningCount < 0 ? 'text-neg' : '';
  const edgeColor =
    bj.estimatedEdgePct > 0.1 ? 'text-pos' : bj.estimatedEdgePct < -0.5 ? 'text-neg' : 'text-warn';

  const activeDeviations = bj.deviations.filter((d) => d.triggered);

  container.innerHTML = `
    <div class="split-grid">
      <!-- LEFT PANE: Fast Card Entry, Active Hand Slots & Shoe Config -->
      <div class="stack-md">
        <section class="panel panel-felt">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Blackjack Shoe &amp; Hand Input</h2>
              <div class="panel-subtitle">Tap ranks or press <kbd>2</kbd>–<kbd>9</kbd>, <kbd>T</kbd>, <kbd>J</kbd>, <kbd>Q</kbd>, <kbd>K</kbd>, <kbd>A</kbd> · <kbd>Tab</kbd> switches target</div>
            </div>
            <div class="row-wrap">
              <button id="bj-undo" class="btn btn-sm" ${bj.cardsDealt === 0 ? 'disabled' : ''}>↶ Undo</button>
              <button id="bj-reset" class="btn btn-sm btn-danger" ${bj.cardsDealt === 0 && playerCards.length === 0 && !dealerUpcard ? 'disabled' : ''}>New Shoe</button>
            </div>
          </div>

          <!-- Input Routing Target Bar -->
          <div class="target-bar">
            <div class="segmented-control" aria-label="Card Input Target">
              <button class="seg-btn ${inputTarget === 'dealer' ? 'active' : ''}" data-bjtarget="dealer">Dealer Upcard</button>
              <button class="seg-btn ${inputTarget === 'player' ? 'active' : ''}" data-bjtarget="player">Your Hand</button>
              <button class="seg-btn ${inputTarget === 'shoe' ? 'active' : ''}" data-bjtarget="shoe">Other Table Cards</button>
            </div>
            <button id="bj-next-hand" class="btn btn-sm" ${playerCards.length === 0 && !dealerUpcard ? 'disabled' : ''} title="Clear active hand while keeping the shoe count">
              Next Hand <kbd>N</kbd>
            </button>
          </div>

          <!-- Active Hand Slots (Dealer Upcard + Player Hand) -->
          <div class="bj-hand-slots" style="margin-bottom: 14px;">
            <div class="slot-group ${inputTarget === 'dealer' ? 'active-slot' : ''}" data-bjtarget="dealer">
              <div class="slot-group-title">
                <span>Dealer Upcard</span>
                ${inputTarget === 'dealer' ? '<span class="pill-badge pill-amber">Next Tap</span>' : ''}
              </div>
              <div class="slot-cards">
                ${dealerUpcard
      ? `<button class="playing-card" id="bj-clear-dealer" title="Click to clear dealer upcard">
                        <span class="pc-rank">${RANK_DISPLAY[dealerUpcard]}</span>
                        <span class="pc-suit text-muted" style="font-size: 10px;">DLR</span>
                      </button>`
      : `<div class="playing-card placeholder">Upcard</div>`
    }
              </div>
            </div>

            <div class="slot-group ${inputTarget === 'player' ? 'active-slot' : ''}" data-bjtarget="player">
              <div class="slot-group-title">
                <span>Your Hand ${playerCards.length > 0 ? `(${advice.hand.label})` : ''}</span>
                ${inputTarget === 'player' ? '<span class="pill-badge pill-emerald">Next Tap</span>' : ''}
              </div>
              <div class="slot-cards" id="bj-player-cards">
                ${playerCards
      .map(
        (r, idx) => `
                  <button class="playing-card" data-pidx="${idx}" title="Click to remove from hand">
                    <span class="pc-rank">${RANK_DISPLAY[r]}</span>
                    <span class="pc-suit text-pos" style="font-size: 10px;">YOU</span>
                  </button>`
      )
      .join('')}
                ${Array.from({ length: Math.max(0, 2 - playerCards.length) })
      .map(() => `<div class="playing-card placeholder">Card</div>`)
      .join('')}
              </div>
            </div>
          </div>

          <!-- 13-Rank Keypad -->
          <div class="rank-keypad" id="bj-keypad">
            ${RANKS.map((r) => {
        const tag = bj.system.tags[r];
        const tagClass = tag > 0 ? 'tag-pos' : tag < 0 ? 'tag-neg' : 'tag-zero';
        const tagText = tag > 0 ? `+${tag}` : String(tag);
        const rem = bj.remainingByRank[r];
        return `
                <button class="rank-key" data-rank="${r}" ${rem <= 0 ? 'disabled' : ''}>
                  <span class="rk-label">${RANK_DISPLAY[r]}</span>
                  <span class="rk-tag tabular ${tagClass}">${tagText}</span>
                  <span class="rk-rem tabular">${rem} left</span>
                </button>
              `;
      }).join('')}
          </div>

          <!-- Configuration Bar -->
          <div class="row-wrap" style="margin-top: 14px;">
            <label class="field-label">
              <span>System</span>
              <select id="bj-system" class="select-input">
                ${Object.values(COUNTING_SYSTEMS)
      .map(
        (sys) =>
          `<option value="${sys.id}" ${sys.id === bj.system.id ? 'selected' : ''}>${sys.name} (L${sys.level})</option>`
      )
      .join('')}
              </select>
            </label>

            <label class="field-label">
              <span>Decks</span>
              <select id="bj-decks" class="select-input">
                ${[1, 2, 4, 6, 8]
      .map((d) => `<option value="${d}" ${d === bj.decks ? 'selected' : ''}>${d} ${d === 1 ? 'Deck' : 'Decks'}</option>`)
      .join('')}
              </select>
            </label>

            <label class="field-label">
              <span>Deck Est.</span>
              <select id="bj-est-mode" class="select-input">
                <option value="exact" ${bj.estimationMode === 'exact' ? 'selected' : ''}>Exact</option>
                <option value="half" ${bj.estimationMode === 'half' ? 'selected' : ''}>Half-Deck</option>
                <option value="full" ${bj.estimationMode === 'full' ? 'selected' : ''}>Full-Deck</option>
              </select>
            </label>

            <label class="field-label">
              <span>Cut Card</span>
              <select id="bj-pen-target" class="select-input">
                ${[65, 75, 80, 85]
      .map((p) => `<option value="${p}" ${p === bj.penetrationTarget ? 'selected' : ''}>${p}%</option>`)
      .join('')}
              </select>
            </label>
          </div>

          <!-- Quick Demo & System Note -->
          <div class="row-between" style="margin-top: 12px;">
            <span class="panel-subtitle">${bj.system.sideCountNote}</span>
            <div class="row-wrap">
              <button id="bj-demo-16v10" class="btn btn-sm" title="Deal Hard 16 vs Dealer 10 to see Hit vs Stand deviation">Demo: 16 vs 10</button>
              <button id="bj-deal-sample" class="btn btn-sm">+ 5 Low Cards</button>
            </div>
          </div>
        </section>

        <!-- Seen Card History Tape -->
        <section class="panel">
          <div class="panel-header" style="margin-bottom: 8px;">
            <h3 class="panel-title">Seen Cards Tape <span class="pill-badge pill-sky tabular">${bj.cardsDealt} / ${bj.totalCards}</span></h3>
            <span class="panel-subtitle">Every card dealt to Dealer, You, or Table logs here · Click to remove</span>
          </div>
          <div class="history-tape" id="bj-history-tape">
            ${bj.history.length === 0
      ? `<span class="panel-subtitle">No cards logged yet. Tap any rank above or type on your keyboard to start counting.</span>`
      : bj.history
        .map((r, idx) => {
          const tag = bj.system.tags[r];
          const cls = tag > 0 ? 'tag-pos' : tag < 0 ? 'tag-neg' : '';
          return `<button class="card-chip ${cls}" data-idx="${idx}" title="Click to remove from shoe">${RANK_DISPLAY[r]} <span class="tabular text-muted">${tag > 0 ? '+' + tag : tag}</span></button>`;
        })
        .join('')
    }
          </div>
        </section>
      </div>

      <!-- RIGHT PANE: Live Hit/Stand Advisor, Telemetry, Composition & Deviations -->
      <div class="stack-md">
        <!-- LIVE HIT / STAND HAND ADVISOR -->
        <section class="panel">
          <div class="panel-header" style="margin-bottom: 10px;">
            <div>
              <h2 class="panel-title">Live Hit / Stand Advisor</h2>
              <div class="panel-subtitle">Combines Basic Strategy + Live True Count Deviations + Exact Remaining-Shoe Bust Math</div>
            </div>
            <div class="row-wrap">
              <label class="rule-toggle" title="Dealer Stands on Soft 17 (uncheck for H17)">
                <input type="checkbox" id="bj-rule-s17" ${rules.s17 ? 'checked' : ''} /> S17
              </label>
              <label class="rule-toggle" title="Double After Split allowed">
                <input type="checkbox" id="bj-rule-das" ${rules.das ? 'checked' : ''} /> DAS
              </label>
              <label class="rule-toggle" title="Late Surrender allowed">
                <input type="checkbox" id="bj-rule-surr" ${rules.surrender ? 'checked' : ''} /> Surrender
              </label>
            </div>
          </div>

          <div class="advisor-banner tone-${advice.tone}">
            <div>
              <div class="kpi-label" style="margin-bottom: 2px;">
                ${advice.ready && advice.dealerDisplay
      ? `${advice.hand.label} vs. Dealer ${advice.dealerDisplay}`
      : 'Recommended Action'
    }
              </div>
              <div class="advisor-verdict">${advice.action}</div>
            </div>
            <div class="row-wrap">
              ${advice.isDeviation
      ? `<span class="pill-badge pill-amber">Count Deviation (${advice.deviationThreshold}) · Overrides Basic: ${advice.basicAction}</span>`
      : advice.ready && advice.basicAction
        ? `<span class="pill-badge pill-sky">Basic Strategy (${rules.s17 ? 'S17' : 'H17'})</span>`
        : ''
    }
            </div>
          </div>

          <div class="panel-subtitle" style="margin-top: 10px; color: var(--text-primary); font-size: 13px;">
            ${advice.reason}
          </div>

          ${advice.insuranceCallout
      ? `<div class="callout-item ${advice.insuranceCallout.recommended ? 'active-dev' : ''}" style="margin-top: 10px;">
                  <div class="callout-desc" style="color: var(--text-primary);">${advice.insuranceCallout.text}</div>
                </div>`
      : ''
    }

          <!-- Exact Next-Card Hit Outcomes from Live Remaining Shoe -->
          ${playerCards.length > 0 && !advice.hand.isBust && advice.hand.total < 21
      ? `<div style="margin-top: 12px;">
                  <div class="kpi-grid">
                    <div class="kpi-card">
                      <span class="kpi-label">Bust Risk on Hit</span>
                      <span class="kpi-value tabular ${advice.hitOutcomes.bustPct === 0 ? 'text-pos' : advice.hitOutcomes.bustPct > 50 ? 'text-neg' : 'text-warn'}" style="font-size: 20px;">
                        ${advice.hitOutcomes.bustPct.toFixed(1)}%
                      </span>
                      <span class="kpi-sub tabular">${advice.hitOutcomes.bustCards} / ${advice.hitOutcomes.cardsRemaining} cards bust</span>
                    </div>
                    <div class="kpi-card">
                      <span class="kpi-label">Land on 17–21</span>
                      <span class="kpi-value tabular text-pos" style="font-size: 20px;">
                        ${advice.hitOutcomes.make17to21Pct.toFixed(1)}%
                      </span>
                      <span class="kpi-sub tabular">${advice.hitOutcomes.make17to21Cards} cards (${advice.hitOutcomes.make21Cards} make 21)</span>
                    </div>
                    <div class="kpi-card">
                      <span class="kpi-label">Safe Under 17</span>
                      <span class="kpi-value tabular text-sky" style="font-size: 20px;">
                        ${advice.hitOutcomes.safeUnder17Pct.toFixed(1)}%
                      </span>
                      <span class="kpi-sub tabular">${advice.hitOutcomes.safeUnder17Cards} cards stay alive</span>
                    </div>
                  </div>
                </div>`
      : ''
    }
        </section>

        <!-- Core KPI HUD -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Live Count Telemetry</h2>
              <div class="panel-subtitle">${bj.system.name} — ${bj.system.description}</div>
            </div>
            ${bj.cutCardReached
      ? `<span class="pill-badge pill-amber">Cut Card Reached (${bj.penetrationTarget}%)</span>`
      : `<span class="pill-badge pill-emerald">${bj.cardsRemaining} cards left</span>`
    }
          </div>

          <div class="kpi-grid kpi-grid-4">
            <div class="kpi-card">
              <span class="kpi-label">Running Count</span>
              <span class="kpi-value tabular ${rcColor}">${formatSigned(bj.runningCount)}</span>
              <span class="kpi-sub">${bj.irc !== 0 ? `IRC ${bj.irc} (${bj.system.name})` : 'Sum of seen tags'}</span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">${bj.system.balanced ? 'True Count' : 'Key Count Gap'}</span>
              <span class="kpi-value tabular ${tcColor}">
                ${bj.system.balanced
      ? formatSigned(bj.trueCount, 2)
      : formatSigned(bj.runningCount - bj.system.keyCount(bj.decks))
    }
              </span>
              <span class="kpi-sub">
                ${bj.system.balanced
      ? `÷ ${bj.estDecksRemaining.toFixed(2)} decks (${bj.estimationMode})`
      : `Key Count = ${bj.system.keyCount(bj.decks)}`
    }
              </span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">Est. Player Edge</span>
              <span class="kpi-value tabular ${edgeColor}">${formatSigned(bj.estimatedEdgePct, 2)}%</span>
              <span class="kpi-sub">Theory spread: ${bj.recommendedUnits}× unit</span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">Decks Remaining</span>
              <span class="kpi-value tabular">${bj.exactDecksRemaining.toFixed(2)}</span>
              <span class="kpi-sub">${bj.penetrationPct.toFixed(1)}% penetrated</span>
            </div>
          </div>

          <!-- Shoe Penetration Bar -->
          <div style="margin-top: 14px;">
            <div class="row-between" style="font-size: 12px; margin-bottom: 5px;">
              <span class="text-muted">Shoe Penetration</span>
              <span class="tabular">${bj.cardsDealt} dealt / ${bj.totalCards} total (${bj.penetrationPct.toFixed(1)}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${bj.cutCardReached ? 'bar-fill-amber' : 'bar-fill-emerald'}" style="width: ${Math.min(bj.penetrationPct, 100)}%"></div>
              <div class="cut-marker" style="left: ${bj.penetrationTarget}%" title="Cut card at ${bj.penetrationTarget}%"></div>
            </div>
          </div>
        </section>

        <!-- Remaining Shoe Composition -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Deck Richness vs. Fresh Shoe</h3>
              <div class="panel-subtitle">Why counts matter: more 10s &amp; Aces boost player 3:2 Blackjacks, doubles, and dealer busts</div>
            </div>
            <span class="pill-badge ${bj.insuranceProfitable ? 'pill-emerald' : 'pill-rose'} tabular">
              10-Value: ${bj.composition.tens.pct.toFixed(1)}% ${bj.insuranceProfitable ? '(> 33.3% Ins. +EV)' : '(Base 30.8%)'}
            </span>
          </div>

          <div class="stack-sm">
            ${renderCompRow('Low (2–6)', bj.composition.low, 'bar-fill-sky')}
            ${renderCompRow('Neutral (7–9)', bj.composition.mid, 'bar-fill-amber')}
            ${renderCompRow('High (10–A)', bj.composition.high, 'bar-fill-emerald')}
            <div class="divider"></div>
            ${renderCompRow('10-Value Only', bj.composition.tens, 'bar-fill-emerald')}
            ${renderCompRow('Aces Only', bj.composition.aces, 'bar-fill-rose')}
          </div>
        </section>

        <!-- Educational Illustrious 18 Deviations -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Illustrious 18 Educational Deviations</h3>
              <div class="panel-subtitle">Strategy adjustments triggered at the current Hi-Lo equivalent TC (${formatSigned(bj.hiLoEquivTC, 1)})</div>
            </div>
            <span class="pill-badge pill-violet tabular">${activeDeviations.length} Active</span>
          </div>

          <div class="callout-list">
            ${bj.deviations
      .slice(0, 6)
      .map(
        (dev) => `
              <div class="callout-item ${dev.triggered ? 'active-dev' : ''}">
                <div class="callout-head">
                  <span>${dev.hand}</span>
                  <span class="pill-badge ${dev.triggered ? 'pill-emerald' : 'pill-amber'} tabular">
                    ${dev.triggered ? `DEVIATE: ${dev.deviation}` : `Basic: ${dev.basic}`} (TC ${dev.direction === 'gte' ? '≥' : dev.direction === 'gt' ? '>' : dev.direction === 'lte' ? '≤' : '<'} ${dev.index > 0 ? '+' + dev.index : dev.index})
                  </span>
                </div>
                <div class="callout-desc">${dev.why}</div>
              </div>
            `
      )
      .join('')}
          </div>
        </section>
      </div>
    </div>
  `;

  // Wire target selectors (both segmented bar and slot boxes)
  container.querySelectorAll('[data-bjtarget]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('#bj-clear-dealer') || e.target.closest('[data-pidx]')) return;
      store.update((s) => { s.bj.inputTarget = el.dataset.bjtarget; });
    });
  });

  container.querySelector('#bj-clear-dealer')?.addEventListener('click', (e) => {
    e.stopPropagation();
    store.bjClearDealer();
  });

  container.querySelector('#bj-player-cards')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pidx]');
    if (btn) {
      e.stopPropagation();
      store.bjRemovePlayerCard(Number(btn.dataset.pidx));
    }
  });

  container.querySelector('#bj-keypad').addEventListener('click', (e) => {
    const btn = e.target.closest('.rank-key');
    if (btn && !btn.disabled) store.bjAddCard(btn.dataset.rank);
  });

  container.querySelector('#bj-history-tape').addEventListener('click', (e) => {
    const chip = e.target.closest('.card-chip');
    if (chip) store.bjRemoveAt(Number(chip.dataset.idx));
  });

  container.querySelector('#bj-undo').addEventListener('click', () => store.bjUndo());
  container.querySelector('#bj-next-hand').addEventListener('click', () => store.bjNextHand());
  container.querySelector('#bj-reset').addEventListener('click', () => store.bjResetShoe());

  container.querySelector('#bj-system').addEventListener('change', (e) => {
    store.update((s) => { s.bj.systemId = e.target.value; });
  });
  container.querySelector('#bj-decks').addEventListener('change', (e) => {
    store.update((s) => {
      s.bj.decks = Number(e.target.value);
      s.bj.history = [];
      s.bj.playerCards = [];
      s.bj.dealerUpcard = null;
    });
  });
  container.querySelector('#bj-est-mode').addEventListener('change', (e) => {
    store.update((s) => { s.bj.estimationMode = e.target.value; });
  });
  container.querySelector('#bj-pen-target').addEventListener('change', (e) => {
    store.update((s) => { s.bj.penetrationTarget = Number(e.target.value); });
  });

  container.querySelector('#bj-rule-s17').addEventListener('change', (e) => {
    store.update((s) => { s.bj.rules.s17 = e.target.checked; });
  });
  container.querySelector('#bj-rule-das').addEventListener('change', (e) => {
    store.update((s) => { s.bj.rules.das = e.target.checked; });
  });
  container.querySelector('#bj-rule-surr').addEventListener('change', (e) => {
    store.update((s) => { s.bj.rules.surrender = e.target.checked; });
  });

  container.querySelector('#bj-deal-sample').addEventListener('click', () => {
    const prevTarget = store.getState().bj.inputTarget;
    store.update((s) => { s.bj.inputTarget = 'shoe'; });
    ['2', '4', '5', '6', '3'].forEach((r) => store.bjAddCard(r));
    store.update((s) => { s.bj.inputTarget = prevTarget; });
  });

  container.querySelector('#bj-demo-16v10').addEventListener('click', () => {
    store.bjLoadHandExample('T', ['T', '6']);
  });
}

function renderCompRow(label, bucket, barClass) {
  const deltaStr = formatSigned(bucket.delta, 1);
  const deltaClass = bucket.delta > 0.2 ? 'text-pos' : bucket.delta < -0.2 ? 'text-neg' : 'text-muted';
  return `
    <div class="comp-row">
      <span style="font-weight: 600;">${label}</span>
      <div class="bar-track">
        <div class="bar-fill ${barClass}" style="width: ${Math.min(bucket.pct, 100)}%"></div>
      </div>
      <span class="tabular" style="text-align: right;">
        ${bucket.pct.toFixed(1)}% <span class="${deltaClass}">(${deltaStr}%)</span>
      </span>
    </div>
  `;
}

export function getBlackjackMathCards() {
  const bjState = store.getState().bj;
  const bj = computeBlackjackState(bjState);
  const advice = computeBlackjackAdvice({
    playerCards: bjState.playerCards,
    dealerUpcard: bjState.dealerUpcard,
    bjState: bj,
    rules: bjState.rules,
  });

  const advicePart = advice.ready ? ` | Advice: ${advice.action} (Bust ${advice.hitOutcomes.bustPct.toFixed(1)}%)` : '';
  const summary = bj.system.balanced
    ? `TC = ${formatSigned(bj.runningCount)} ÷ ${bj.estDecksRemaining.toFixed(2)} = ${formatSigned(bj.trueCount, 2)}${advicePart}`
    : `KO RC = ${bj.irc} + (${formatSigned(bj.runningDelta)}) = ${formatSigned(bj.runningCount)}${advicePart}`;

  const cards = [
    {
      title: '1. Running Count (RC)',
      eq: `RC = IRC (${bj.irc}) + Σ tag(seen) (${formatSigned(bj.runningDelta)}) = ${formatSigned(bj.runningCount)}`,
      note: `Recalculated live across all ${bj.cardsDealt} logged cards using ${bj.system.name} tags.`,
    },
    {
      title: bj.system.balanced ? '2. True Count (TC)' : '2. Unbalanced Key Count',
      eq: bj.system.balanced
        ? `TC = RC (${formatSigned(bj.runningCount)}) ÷ Est. Decks (${bj.estDecksRemaining.toFixed(2)}) = ${formatSigned(bj.trueCount, 2)}`
        : `Gap = RC (${formatSigned(bj.runningCount)}) - Key (${bj.system.keyCount(bj.decks)}) = ${formatSigned(bj.runningCount - bj.system.keyCount(bj.decks))}`,
      note: `Exact remaining decks = ${bj.cardsRemaining} ÷ 52 = ${bj.exactDecksRemaining.toFixed(2)} (mode: ${bj.estimationMode}).`,
    },
    {
      title: '3. Exact Bust Probability on Hit',
      eq:
        bjState.playerCards.length > 0
          ? `P(Bust) = ${advice.hitOutcomes.bustCards} ÷ ${advice.hitOutcomes.cardsRemaining || 1} = ${advice.hitOutcomes.bustPct.toFixed(2)}%`
          : 'Select Your Hand cards to compute exact shoe-adjusted Bust %.',
      note:
        bjState.playerCards.length > 0
          ? `Computed from the exact remaining shoe composition (${advice.hitOutcomes.make17to21Cards} cards land on 17–21).`
          : 'Soft hands always have 0.0% one-card bust probability because the Ace drops from 11 to 1.',
    },
    {
      title: '4. Insurance & Player Edge',
      eq: `P(10) = ${bj.composition.tens.count}/${bj.cardsRemaining || 1} (${bj.composition.tens.pct.toFixed(1)}%) | Edge ≈ ${formatSigned(bj.estimatedEdgePct, 2)}%`,
      note: bj.insuranceProfitable
        ? '10-density exceeds 33.33% — Insurance is mathematically +EV.'
        : '10-density below 33.33% — declining Insurance remains mathematically superior.',
    },
  ];

  return { summary, cards };
}
