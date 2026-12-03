/**
 * Texas Hold'em Live Companion View
 * Features interactive 4x13 deck matrix, Hero/Board/Dead slots, strictly deduplicated outs,
 * exact combinatorics vs Rule of 2 & 4, blocker analysis, and Web Worker range equity + Pot Odds.
 */

import { RANKS, SUITS, RANK_DISPLAY, SUIT_SYMBOL, parseCard } from '../engine/cards.js';
import { computePokerState } from '../engine/poker.js';
import { store } from '../state/store.js';

let equityWorker = null;
let equityReqId = 0;
let lastEquityKey = '';

function ensureEquityWorker(onUpdate) {
  if (!equityWorker && typeof Worker !== 'undefined') {
    equityWorker = new Worker(new URL('../workers/equityWorker.js', import.meta.url), {
      type: 'module',
    });
    equityWorker.onmessage = (e) => {
      if (e.data.requestId !== equityReqId) return;
      store.equityLoading = false;
      store.equityResult = e.data;
      onUpdate();
    };
  }
}

export function triggerEquityCalculation(onUpdate) {
  const { poker } = store.getState();
  const key = JSON.stringify([poker.hero, poker.board, poker.dead, poker.villainRange]);
  if (key === lastEquityKey) return;
  lastEquityKey = key;

  if (poker.hero.length < 2) {
    store.equityResult = null;
    store.equityLoading = false;
    return;
  }

  ensureEquityWorker(onUpdate);
  if (!equityWorker) return;

  equityReqId += 1;
  store.equityLoading = true;
  equityWorker.postMessage({
    requestId: equityReqId,
    hero: poker.hero,
    board: poker.board,
    dead: poker.dead,
    rangeId: poker.villainRange,
    trials: 6000,
  });
}

function renderCardPill(cardId, removable = true) {
  const c = parseCard(cardId);
  if (!c) return '';
  return `
    <button class="playing-card suit-${c.suit}" ${removable ? `data-remove-card="${cardId}"` : ''} title="${removable ? 'Click to remove' : ''}">
      <span class="pc-rank">${c.displayRank}</span>
      <span class="pc-suit">${c.symbol}</span>
    </button>
  `;
}

export function renderPokerView(container, rerender) {
  triggerEquityCalculation(rerender);
  const state = store.getState();
  const pState = computePokerState(state.poker);
  const { hero, board, dead, activeSlot, potSize, callAmount, villainRange } = state.poker;

  const outSet = new Set(pState.outs.outCards.map((o) => o.cardId));
  const comboSet = new Set(pState.outs.comboOuts);

  const eq = store.equityResult;
  const displayEquity = eq && eq.ready ? eq.equityPct : null;
  const reqEq = pState.potOdds.requiredEquityPct;
  const callIsPlusEV = displayEquity !== null && callAmount > 0 ? displayEquity >= reqEq : null;

  const streetLabel =
    pState.street === 'preflop'
      ? 'Preflop'
      : pState.street === 'flop'
        ? 'Flop (2 cards to come)'
        : pState.street === 'turn'
          ? 'Turn (1 card to come)'
          : 'River (Showdown)';

  container.innerHTML = `
    <div class="split-grid">
      <!-- LEFT PANE: Slots + 4x13 Interactive 52-Card Matrix -->
      <div class="stack-md">
        <section class="panel panel-felt">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Hold'em Table &amp; Dead-Card Tracker</h2>
              <div class="panel-subtitle">Click deck or type 2 keys (e.g. <kbd>A</kbd><kbd>s</kbd>, <kbd>T</kbd><kbd>d</kbd>) · <kbd>Tab</kbd> switches slot</div>
            </div>
            <div class="row-wrap">
              <button id="pk-preset-combo" class="btn btn-sm" title="Load classic Flush + Straight Combo Draw">Combo Draw Demo</button>
              <button id="pk-clear" class="btn btn-sm btn-danger" ${pState.knownCount === 0 ? 'disabled' : ''}>New Hand</button>
            </div>
          </div>

          <!-- Active Card Slots -->
          <div class="poker-slots-row" style="margin-bottom: 14px;">
            <div class="slot-group ${activeSlot === 'hero' ? 'active-slot' : ''}" data-slot="hero">
              <div class="slot-group-title">
                <span>Hero (${hero.length}/2)</span>
                ${activeSlot === 'hero' ? '<span class="pill-badge pill-emerald">Active</span>' : ''}
              </div>
              <div class="slot-cards">
                ${hero.map((c) => renderCardPill(c)).join('')}
                ${Array.from({ length: Math.max(0, 2 - hero.length) })
                  .map(() => `<div class="playing-card placeholder">Hole</div>`)
                  .join('')}
              </div>
            </div>

            <div class="slot-group ${activeSlot === 'board' ? 'active-slot' : ''}" data-slot="board">
              <div class="slot-group-title">
                <span>Board (${board.length}/5)</span>
                ${activeSlot === 'board' ? '<span class="pill-badge pill-sky">Active</span>' : ''}
              </div>
              <div class="slot-cards">
                ${board.map((c) => renderCardPill(c)).join('')}
                ${Array.from({ length: Math.max(0, 5 - board.length) })
                  .map((_, i) => {
                    const idx = board.length + i;
                    const lbl = idx < 3 ? 'Flop' : idx === 3 ? 'Turn' : 'River';
                    return `<div class="playing-card placeholder">${lbl}</div>`;
                  })
                  .join('')}
              </div>
            </div>

            <div class="slot-group ${activeSlot === 'dead' ? 'active-slot' : ''}" data-slot="dead">
              <div class="slot-group-title">
                <span>Dead / Folded (${dead.length})</span>
                ${activeSlot === 'dead' ? '<span class="pill-badge pill-amber">Active</span>' : ''}
              </div>
              <div class="slot-cards">
                ${
                  dead.length === 0
                    ? `<div class="playing-card placeholder">None</div>`
                    : dead.map((c) => renderCardPill(c)).join('')
                }
              </div>
            </div>
          </div>

          <!-- 4x13 Exact Remaining Deck Matrix -->
          <div class="row-between" style="margin-bottom: 8px;">
            <span style="font-size: 13px; font-weight: 700;">52-Card Deck Matrix <span class="tabular text-muted">(${pState.unseenCount} unseen)</span></span>
            <div class="row-wrap tabular" style="font-size: 12px;">
              ${SUITS.map((s) => `<span class="suit-${s}">${SUIT_SYMBOL[s]} ${pState.remainingBySuit[s]}</span>`).join('')}
            </div>
          </div>

          <div class="deck-matrix" id="pk-deck-matrix">
            ${SUITS.map((suit) =>
              RANKS.slice()
                .reverse()
                .map((rank) => {
                  const id = `${rank}${suit}`;
                  let stateCls = '';
                  if (hero.includes(id)) stateCls = 'state-hero';
                  else if (board.includes(id)) stateCls = 'state-board';
                  else if (dead.includes(id)) stateCls = 'state-dead';
                  else if (comboSet.has(id)) stateCls = 'is-combo-out';
                  else if (outSet.has(id)) stateCls = 'is-out';

                  return `
                    <button class="matrix-cell suit-${suit} ${stateCls}" data-card="${id}" title="${RANK_DISPLAY[rank]}${SUIT_SYMBOL[suit]}">
                      <span>${RANK_DISPLAY[rank]}</span>
                      <span>${SUIT_SYMBOL[suit]}</span>
                    </button>
                  `;
                })
                .join('')
            ).join('')}
          </div>

          <div class="legend-row" style="margin-top: 12px;">
            <span><span class="legend-dot" style="background: var(--accent-emerald);"></span>Hero</span>
            <span><span class="legend-dot" style="background: var(--accent-sky);"></span>Board</span>
            <span><span class="legend-dot" style="background: var(--accent-amber);"></span>Single Out</span>
            <span><span class="legend-dot" style="background: var(--accent-violet);"></span>Combo Out (Deduplicated)</span>
            <span><span class="legend-dot" style="background: var(--bg-base); border: 1px solid var(--border-strong);"></span>Dead Card</span>
          </div>
        </section>

        <!-- Blocker & Card Removal Explainer -->
        <section class="panel">
          <div class="panel-header" style="margin-bottom: 10px;">
            <div>
              <h3 class="panel-title">Blockers &amp; Card Removal</h3>
              <div class="panel-subtitle">How your cards &amp; dead cards shrink opponent combinations</div>
            </div>
          </div>
          ${
            pState.blockers.length === 0
              ? `<div class="panel-subtitle">Select Hero cards (especially Aces, Kings, or flush-suit cards) to see live combo removal math.</div>`
              : `<div class="callout-list">
                  ${pState.blockers
                    .map(
                      (b) => `
                    <div class="callout-item">
                      <div class="callout-head">
                        <span>${b.title}</span>
                        <span class="pill-badge pill-sky tabular">${b.remaining} / ${b.baseline} combos</span>
                      </div>
                      <div class="callout-desc">${b.summary}</div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }
        </section>
      </div>

      <!-- RIGHT PANE: Hand Strength, Deduplicated Outs, Rule of 2 & 4, Pot Odds & Equity -->
      <div class="stack-md">
        <!-- Hand Strength & Outs KPIs -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">${pState.currentEval.label}</h2>
              <div class="panel-subtitle">${streetLabel}${pState.startingHand ? ` · Starting Hand: ${pState.startingHand}` : ''}</div>
            </div>
            <span class="pill-badge pill-emerald">${pState.currentEval.categoryName}</span>
          </div>

          <div class="kpi-grid kpi-grid-4">
            <div class="kpi-card">
              <span class="kpi-label">Deduplicated Outs</span>
              <span class="kpi-value tabular text-warn">${pState.outs.totalOuts}</span>
              <span class="kpi-sub">${pState.outs.cleanOuts} clean · ${pState.outs.dirtyOuts} caution</span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">Next Card Exact</span>
              <span class="kpi-value tabular text-sky">${pState.drawProbs.nextCardPct.toFixed(1)}%</span>
              <span class="kpi-sub">Rule of 2: ${pState.drawProbs.ruleOf2Pct.toFixed(0)}%</span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">${pState.street === 'flop' ? 'By River Exact' : 'Hit Turn→River'}</span>
              <span class="kpi-value tabular text-pos">${pState.drawProbs.byRiverPct.toFixed(1)}%</span>
              <span class="kpi-sub">
                ${
                  pState.street === 'flop'
                    ? `Rule of 4: ${pState.drawProbs.ruleOf4Pct.toFixed(0)}% (${pState.drawProbs.ruleErrorPct >= 0 ? '+' : ''}${pState.drawProbs.ruleErrorPct.toFixed(1)}%)`
                    : `${pState.outs.totalOuts} / ${pState.unseenCount} unseen`
                }
              </span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">Est. Hand Equity</span>
              <span class="kpi-value tabular ${callIsPlusEV === true ? 'text-pos' : callIsPlusEV === false ? 'text-neg' : ''}">
                ${store.equityLoading ? '…' : displayEquity !== null ? `${displayEquity.toFixed(1)}%` : '—'}
              </span>
              <span class="kpi-sub">
                ${eq && eq.ready ? `${eq.exact ? 'Exact' : `${eq.trials} sim`} vs ${eq.combosCount} combos` : 'Need 2 Hero cards'}
              </span>
            </div>
          </div>
        </section>

        <!-- Categorized Outs Breakdown -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Deduplicated Outs Breakdown</h3>
              <div class="panel-subtitle">Each unseen improving card is counted once under its strongest resulting hand</div>
            </div>
            ${
              pState.outs.comboOuts.length > 0
                ? `<span class="pill-badge pill-violet tabular">${pState.outs.comboOuts.length} Combo Outs (No Double-Count!)</span>`
                : ''
            }
          </div>

          ${
            hero.length < 2 || (board.length !== 3 && board.length !== 4)
              ? `<div class="panel-subtitle">Enter 2 Hero cards and either a 3-card Flop or 4-card Turn to analyze exact outs and Rule of 2 &amp; 4 comparisons.</div>`
              : pState.outs.byCategory.length === 0
                ? `<div class="panel-subtitle">No single-card category improvements available on this street (you may already hold a strong made hand!).</div>`
                : `<div class="stack-sm">
                    ${pState.outs.byCategory
                      .map(
                        (grp) => `
                      <div class="outs-category">
                        <div>
                          <div style="font-weight: 700;">${grp.categoryName} <span class="tabular text-warn">(${grp.cards.length})</span></div>
                          <div class="outs-cards-mini" style="margin-top: 4px;">
                            ${grp.cards
                              .map((o) => {
                                const c = parseCard(o.cardId);
                                const cls = o.isCombo ? 'combo' : o.dirtyReason ? 'dirty' : '';
                                const tip = o.isCombo
                                  ? 'Combo out: completes both Flush & Straight — counted once'
                                  : o.dirtyReason || o.label;
                                return `<span class="mini-card-tag suit-${c.suit} ${cls}" title="${tip}">${c.displayRank}${c.symbol}${o.dirtyReason ? '⚠' : ''}</span>`;
                              })
                              .join('')}
                          </div>
                        </div>
                        <span class="tabular text-muted" style="font-size: 12px; white-space: nowrap;">
                          ${((grp.cards.length / pState.unseenCount) * 100).toFixed(1)}%
                        </span>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
          }
        </section>

        <!-- Pot Odds & Range Equity Decision Helper -->
        <section class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Pot Odds vs. Equity Lab</h3>
              <div class="panel-subtitle">Compare the price the pot offers against your simulated hand equity</div>
            </div>
            ${
              callIsPlusEV !== null
                ? `<span class="pill-badge ${callIsPlusEV ? 'pill-emerald' : 'pill-rose'}">
                    ${callIsPlusEV ? '+EV Call (Equity > Required)' : '-EV Call (Need Implied Odds)'}
                  </span>`
                : ''
            }
          </div>

          <div class="pot-inputs" style="margin-bottom: 14px;">
            <label class="field-label">
              <span>Current Pot ($)</span>
              <input id="pk-pot" type="number" min="0" step="10" class="num-input tabular" value="${potSize}" />
            </label>
            <label class="field-label">
              <span>Bet to Call ($)</span>
              <input id="pk-call" type="number" min="0" step="10" class="num-input tabular" value="${callAmount}" />
            </label>
            <label class="field-label">
              <span>Villain Range</span>
              <select id="pk-range" class="select-input">
                <option value="random" ${villainRange === 'random' ? 'selected' : ''}>Any 2 Cards (100%)</option>
                <option value="top20" ${villainRange === 'top20' ? 'selected' : ''}>Standard Open (~20%)</option>
                <option value="tight10" ${villainRange === 'tight10' ? 'selected' : ''}>Tight / 3-Bet (~10%)</option>
                <option value="broadway" ${villainRange === 'broadway' ? 'selected' : ''}>Broadway Only (T+)</option>
                <option value="pairs" ${villainRange === 'pairs' ? 'selected' : ''}>Pocket Pairs Only</option>
              </select>
            </label>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card">
              <span class="kpi-label">Pot Odds Ratio</span>
              <span class="kpi-value tabular" style="font-size: 20px;">${pState.potOdds.ratioLabel}</span>
              <span class="kpi-sub">Win $${pState.potOdds.pot} for $${pState.potOdds.call}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Required Equity</span>
              <span class="kpi-value tabular text-amber" style="font-size: 20px;">${reqEq.toFixed(1)}%</span>
              <span class="kpi-sub">${callAmount} ÷ (${potSize} + ${callAmount})</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Equity Margin</span>
              <span class="kpi-value tabular ${callIsPlusEV === true ? 'text-pos' : callIsPlusEV === false ? 'text-neg' : ''}" style="font-size: 20px;">
                ${
                  displayEquity !== null && callAmount > 0
                    ? `${displayEquity - reqEq >= 0 ? '+' : ''}${(displayEquity - reqEq).toFixed(1)}%`
                    : '—'
                }
              </span>
              <span class="kpi-sub">
                ${eq && eq.ready ? `Win ${eq.winPct.toFixed(1)}% · Tie ${eq.tiePct.toFixed(1)}%` : 'Awaiting Hero hand'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  // Wire interactions
  container.querySelectorAll('.slot-group').forEach((el) => {
    el.addEventListener('click', (e) => {
      const remBtn = e.target.closest('[data-remove-card]');
      if (remBtn) {
        e.stopPropagation();
        store.pokerToggleCard(remBtn.dataset.removeCard);
        return;
      }
      store.update((s) => { s.poker.activeSlot = el.dataset.slot; });
    });
  });

  container.querySelector('#pk-deck-matrix').addEventListener('click', (e) => {
    const cell = e.target.closest('.matrix-cell');
    if (cell) store.pokerToggleCard(cell.dataset.card);
  });

  container.querySelector('#pk-clear').addEventListener('click', () => store.pokerClearHand());

  // Classic Flush + Open-Ended Straight Combo Draw (Ah Kh on Qh Jh 2c -> 15 exact outs!)
  container.querySelector('#pk-preset-combo').addEventListener('click', () => {
    store.pokerLoadPreset(['Th', '9h'], ['8h', '7h', '2c'], ['Qs'], 120, 60);
  });

  container.querySelector('#pk-pot').addEventListener('change', (e) => {
    store.update((s) => { s.poker.potSize = Math.max(0, Number(e.target.value) || 0); });
  });
  container.querySelector('#pk-call').addEventListener('change', (e) => {
    store.update((s) => { s.poker.callAmount = Math.max(0, Number(e.target.value) || 0); });
  });
  container.querySelector('#pk-range').addEventListener('change', (e) => {
    store.update((s) => { s.poker.villainRange = e.target.value; });
  });
}

export function getPokerMathCards() {
  const s = store.getState().poker;
  const p = computePokerState(s);
  const outs = p.outs.totalOuts;
  const rem = p.unseenCount;

  const summary =
    p.street === 'flop'
      ? `Outs: ${outs}/${rem} | By River: ${p.drawProbs.byRiverPct.toFixed(1)}% vs Rule of 4: ${p.drawProbs.ruleOf4Pct.toFixed(0)}% | Pot Odds: ${p.potOdds.requiredEquityPct.toFixed(1)}%`
      : `Unseen: ${rem}/52 | Next Card: ${outs}/${rem} (${p.drawProbs.nextCardPct.toFixed(1)}%) | Pot Odds: ${p.potOdds.requiredEquityPct.toFixed(1)}%`;

  const cards = [
    {
      title: '1. Exact Unseen Deck Size',
      eq: `N_rem = 52 - Hero(${s.hero.length}) - Board(${s.board.length}) - Dead(${s.dead.length}) = ${rem}`,
      note: 'Dead or exposed cards directly shrink the denominator, subtly shifting exact hit probabilities.',
    },
    {
      title: '2. Next-Card Exact Probability',
      eq: `P(next) = ${outs} ÷ ${rem} = ${p.drawProbs.nextCardPct.toFixed(2)}% (Rule of 2 = ${p.drawProbs.ruleOf2Pct.toFixed(0)}%)`,
      note: 'Exact hypergeometric probability of hitting any deduplicated improving out on the very next street.',
    },
    {
      title: '3. Flop-to-River Exact Combinatorics',
      eq:
        p.street === 'flop'
          ? `P(hit) = 1 - (${rem - outs}/${rem}) × (${rem - outs - 1}/${rem - 1}) = ${p.drawProbs.byRiverPct.toFixed(2)}%`
          : `Active on Flop (currently ${p.street}). Rule of 4 approximates 2-card probability.`,
      note:
        p.street === 'flop'
          ? `Rule of 4 estimates ${p.drawProbs.ruleOf4Pct.toFixed(0)}% (error: ${p.drawProbs.ruleErrorPct >= 0 ? '+' : ''}${p.drawProbs.ruleErrorPct.toFixed(2)}%).`
          : 'On the Turn, only 1 card remains so use the Rule of 2 instead of Rule of 4.',
    },
    {
      title: '4. Pot Odds Breakeven Formula',
      eq: `Req. Equity = Call($${p.potOdds.call}) ÷ (Pot($${p.potOdds.pot}) + Call($${p.potOdds.call})) = ${p.potOdds.requiredEquityPct.toFixed(2)}%`,
      note: 'Calling is immediately profitable (+EV) whenever your true equity exceeds the required equity.',
    },
  ];

  return { summary, cards };
}

