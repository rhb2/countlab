/**
 * Interactive Practice & Drill Suite for Blackjack and Texas Hold'em.
 *
 * Blackjack Drills:
 *   1. Flashcard Cadence Trainer (1-3 cards per tick, cancellation pair tips, checkpoints)
 *   2. True Count Conversion Sprint (visual discard tray + RC -> TC division)
 *   3. Full-Shoe Countdown (1-deck shoe endurance check verifying balanced zero-sum)
 *
 * Hold'em Drills:
 *   1. Count the Outs Challenge (realistic draws including combo draws & dead cards)
 *   2. Pot Odds Call/Fold Snap Quiz (10s shot clock + Rule of 2 & 4 breakdown)
 *   3. Blocker Detective (calculate remaining villain combos given blockers & board)
 */

import { FULL_DECK, RANKS, SUITS, RANK_DISPLAY, SUIT_SYMBOL, parseCard, shuffle } from '../engine/cards.js';
import { COUNTING_SYSTEMS, findCancellationPairs } from '../engine/blackjack.js';
import { computeDeduplicatedOuts, computeDrawProbabilities, computePotOdds } from '../engine/poker.js';
import { store } from '../state/store.js';

// Ephemeral drill state (persists while switching cards/answers inside Drill Mode)
const drillState = {
  bjTab: 'flashcard', // 'flashcard' | 'truecount' | 'fullshoe'
  pkTab: 'outs',      // 'outs' | 'potodds' | 'blockers'

  // BJ Flashcard
  fc: {
    active: false,
    speedMs: 1400,
    batchSize: 2,
    deck: [],
    dealt: [],
    currentBatch: [],
    runningCount: 0,
    awaitingCheck: false,
    feedback: null,
    timerId: null,
  },

  // BJ True Count Sprint
  tc: null,

  // BJ Full-Shoe Countdown
  shoe: {
    deck: [],
    index: 0,
    runningCount: 0,
    revealedLast3: false,
    feedback: null,
  },

  // Hold'em Outs Challenge
  outsQuiz: null,

  // Hold'em Pot Odds Snap Quiz
  potQuiz: null,
  potTimerId: null,

  // Hold'em Blocker Detective
  blockerQuiz: null,
};

export function cleanupDrillTimers() {
  if (drillState.fc.timerId) {
    clearTimeout(drillState.fc.timerId);
    drillState.fc.timerId = null;
  }
  if (drillState.potTimerId) {
    clearInterval(drillState.potTimerId);
    drillState.potTimerId = null;
  }
}

function renderLargeCard(cardId) {
  const c = parseCard(cardId);
  if (!c) return '';
  return `
    <div class="playing-card large suit-${c.suit}">
      <span class="pc-rank">${c.displayRank}</span>
      <span class="pc-suit">${c.symbol}</span>
    </div>
  `;
}

function renderDrillStatsBanner(game) {
  const st = store.getState().drillStats[game];
  const acc = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
  return `
    <div class="row-wrap">
      <span class="pill-badge pill-emerald tabular">Accuracy: ${acc}% (${st.correct}/${st.total})</span>
      <span class="pill-badge pill-amber tabular">Streak: ${st.streak} (Best ${st.bestStreak})</span>
    </div>
  `;
}

export function renderDrillsView(container, rerender) {
  const { game } = store.getState();
  if (game === 'blackjack') {
    renderBlackjackDrills(container, rerender);
  } else {
    renderPokerDrills(container, rerender);
  }
}

/* ============================================================================
 * BLACKJACK DRILLS
 * ========================================================================== */

function renderBlackjackDrills(container, rerender) {
  const sysId = store.getState().bj.systemId;
  const sys = COUNTING_SYSTEMS[sysId] || COUNTING_SYSTEMS.hilo;

  container.innerHTML = `
    <div class="stack-md">
      <section class="panel">
        <div class="panel-header" style="margin-bottom: 10px;">
          <div>
            <h2 class="panel-title">Blackjack Counting Drills <span class="pill-badge pill-sky">${sys.name}</span></h2>
            <div class="panel-subtitle">Build effortless mental counting speed, cancellation reflexes, and deck estimation</div>
          </div>
          ${renderDrillStatsBanner('blackjack')}
        </div>

        <div class="drill-tabs">
          <button class="btn ${drillState.bjTab === 'flashcard' ? 'btn-primary' : ''}" data-bjtab="flashcard">1. Flashcard Cadence</button>
          <button class="btn ${drillState.bjTab === 'truecount' ? 'btn-primary' : ''}" data-bjtab="truecount">2. True Count Sprint</button>
          <button class="btn ${drillState.bjTab === 'fullshoe' ? 'btn-primary' : ''}" data-bjtab="fullshoe">3. Full-Deck Countdown</button>
        </div>

        <div id="bj-drill-body"></div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-bjtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cleanupDrillTimers();
      drillState.fc.active = false;
      drillState.bjTab = btn.dataset.bjtab;
      rerender();
    });
  });

  const body = container.querySelector('#bj-drill-body');
  if (drillState.bjTab === 'flashcard') renderFlashcardDrill(body, sys, rerender);
  else if (drillState.bjTab === 'truecount') renderTrueCountSprint(body, rerender);
  else renderFullShoeDrill(body, sys, rerender);
}

function renderFlashcardDrill(body, sys, rerender) {
  const fc = drillState.fc;
  const pairs = findCancellationPairs(
    fc.currentBatch.map((c) => c[0]),
    sys.id
  );

  body.innerHTML = `
    <div class="stack-md">
      <div class="row-between">
        <div class="row-wrap">
          <label class="field-label">
            <span>Cards / Deal</span>
            <select id="fc-batch" class="select-input">
              ${[1, 2, 3].map((n) => `<option value="${n}" ${fc.batchSize === n ? 'selected' : ''}>${n} ${n === 1 ? 'Card' : 'Cards'}</option>`).join('')}
            </select>
          </label>
          <label class="field-label">
            <span>Cadence</span>
            <select id="fc-speed" class="select-input">
              <option value="2200" ${fc.speedMs === 2200 ? 'selected' : ''}>Relaxed (2.2s)</option>
              <option value="1400" ${fc.speedMs === 1400 ? 'selected' : ''}>Standard (1.4s)</option>
              <option value="850" ${fc.speedMs === 850 ? 'selected' : ''}>Fast (0.85s)</option>
            </select>
          </label>
        </div>

        <div class="row-wrap">
          ${
            !fc.active && !fc.awaitingCheck
              ? `<button id="fc-start" class="btn btn-primary">▶ Start 6-Deal Round</button>`
              : `<button id="fc-stop" class="btn btn-danger">■ Stop</button>`
          }
        </div>
      </div>

      <div class="drill-stage">
        ${
          fc.currentBatch.length === 0 && !fc.awaitingCheck
            ? `<div>
                <div style="font-size: 16px; font-weight: 700; margin-bottom: 6px;">Ready to train ${sys.name} speed counting?</div>
                <div class="panel-subtitle">Cards will flash in groups of ${fc.batchSize}. Mentally cancel opposite pairs (like 5 + K = 0) and enter the Running Count at the checkpoint.</div>
              </div>`
            : `<div class="row-wrap" style="justify-content: center; gap: 14px;">
                ${fc.currentBatch.map((c) => renderLargeCard(c)).join('')}
              </div>
              <div class="panel-subtitle tabular">Cards seen this round: ${fc.dealt.length}</div>
              ${
                pairs.length > 0 && !fc.awaitingCheck
                  ? `<span class="pill-badge pill-sky">Cancellation Tip: ${pairs.map((p) => `${p[0]} & ${p[1]} cancel to 0`).join(' · ')}</span>`
                  : ''
              }`
        }

        ${
          fc.awaitingCheck
            ? `<form id="fc-form" class="row-wrap" style="justify-content: center; margin-top: 6px;">
                <label class="field-label" style="text-align: left;">
                  <span>What is the Running Count?</span>
                  <input id="fc-answer" type="number" class="num-input tabular" style="width: 140px;" placeholder="e.g. +2 or -1" autofocus required />
                </label>
                <button type="submit" class="btn btn-primary" style="margin-top: 16px;">Check Count</button>
              </form>`
            : ''
        }
      </div>

      ${
        fc.feedback
          ? `<div class="feedback-banner ${fc.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${fc.feedback.ok ? 'Spot on!' : 'Not quite.'}</strong> ${fc.feedback.message}
              <div class="panel-subtitle tabular" style="margin-top: 4px;">Sequence: ${fc.feedback.seq}</div>
            </div>`
          : ''
      }
    </div>
  `;

  body.querySelector('#fc-batch').addEventListener('change', (e) => {
    fc.batchSize = Number(e.target.value);
    rerender();
  });
  body.querySelector('#fc-speed').addEventListener('change', (e) => {
    fc.speedMs = Number(e.target.value);
    rerender();
  });

  const startBtn = body.querySelector('#fc-start');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      cleanupDrillTimers();
      fc.deck = shuffle(FULL_DECK);
      fc.dealt = [];
      fc.currentBatch = [];
      fc.runningCount = 0;
      fc.awaitingCheck = false;
      fc.feedback = null;
      fc.active = true;

      let dealsRemaining = 6;
      const tick = () => {
        if (!fc.active) return;
        if (dealsRemaining <= 0) {
          fc.active = false;
          fc.awaitingCheck = true;
          rerender();
          return;
        }
        const batch = fc.deck.splice(0, fc.batchSize);
        fc.currentBatch = batch;
        for (const c of batch) {
          fc.dealt.push(c);
          fc.runningCount += sys.tags[c[0]] ?? 0;
        }
        dealsRemaining -= 1;
        rerender();
        fc.timerId = setTimeout(tick, fc.speedMs);
      };
      tick();
    });
  }

  const stopBtn = body.querySelector('#fc-stop');
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      cleanupDrillTimers();
      fc.active = false;
      fc.awaitingCheck = false;
      rerender();
    });
  }

  const form = body.querySelector('#fc-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(body.querySelector('#fc-answer').value);
      const ok = val === fc.runningCount;
      store.recordDrillResult('blackjack', ok);
      fc.awaitingCheck = false;
      fc.feedback = {
        ok,
        message: `Exact ${sys.name} Running Count is ${fc.runningCount > 0 ? '+' + fc.runningCount : fc.runningCount} (you entered ${val > 0 ? '+' + val : val}).`,
        seq: fc.dealt.map((c) => `${RANK_DISPLAY[c[0]]}${SUIT_SYMBOL[c[1]]}(${sys.tags[c[0]] > 0 ? '+' + sys.tags[c[0]] : sys.tags[c[0]]})`).join(' · '),
      };
      rerender();
    });
  }
}

function generateTrueCountQuestion() {
  const totalDecks = 6;
  const remainingHalves = [2, 3, 4, 5, 6, 7, 8, 9, 10][Math.floor(Math.random() * 9)]; // 1.0 to 5.0 decks
  const decksRem = remainingHalves / 2;
  const decksDiscarded = totalDecks - decksRem;
  const rc = Math.floor(Math.random() * 21) - 10; // -10 to +10
  const exactTC = rc / decksRem;
  const flooredTC = Math.trunc(exactTC);
  return {
    totalDecks,
    decksRem,
    decksDiscarded,
    rc,
    exactTC,
    flooredTC,
    feedback: null,
  };
}

function renderTrueCountSprint(body, rerender) {
  if (!drillState.tc) drillState.tc = generateTrueCountQuestion();
  const q = drillState.tc;
  const fillPct = (q.decksDiscarded / q.totalDecks) * 100;

  body.innerHTML = `
    <div class="stack-md">
      <div class="drill-stage">
        <div class="row-wrap" style="gap: 28px; justify-content: center; align-items: center;">
          <div style="display: flex; flex-direction: column; align-items: center; gap: 6px;">
            <div class="discard-tray">
              <div class="discard-stack" style="height: ${fillPct}%;"></div>
            </div>
            <span class="panel-subtitle tabular">Discard Tray (${q.decksDiscarded.toFixed(1)} / ${q.totalDecks} decks dealt)</span>
          </div>

          <div style="text-align: left; max-width: 320px;">
            <div class="kpi-label">6-Deck Shoe Checkpoint</div>
            <div class="kpi-value tabular ${q.rc >= 0 ? 'text-pos' : 'text-neg'}" style="margin: 6px 0;">
              RC = ${q.rc > 0 ? '+' + q.rc : q.rc}
            </div>
            <div class="panel-subtitle" style="margin-bottom: 12px;">
              Estimate remaining decks from the discard tray (${q.decksRem.toFixed(1)} decks left) and compute the True Count (round to nearest 0.5 or truncated integer).
            </div>

            <form id="tc-form" class="row-wrap">
              <input id="tc-input" type="number" step="0.1" class="num-input tabular" style="width: 120px;" placeholder="e.g. 2.0" required />
              <button type="submit" class="btn btn-primary">Check TC</button>
              <button type="button" id="tc-next" class="btn">Next →</button>
            </form>
          </div>
        </div>
      </div>

      ${
        q.feedback
          ? `<div class="feedback-banner ${q.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${q.feedback.ok ? 'Accurate!' : 'Close — check the division.'}</strong> ${q.feedback.message}
            </div>`
          : ''
      }
    </div>
  `;

  body.querySelector('#tc-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number(body.querySelector('#tc-input').value);
    const ok = Math.abs(val - q.exactTC) <= 0.35 || val === q.flooredTC;
    store.recordDrillResult('blackjack', ok);
    q.feedback = {
      ok,
      message: `TC = ${q.rc} ÷ ${q.decksRem.toFixed(1)} decks = ${q.exactTC.toFixed(2)} (truncated: ${q.flooredTC}).`,
    };
    rerender();
  });

  body.querySelector('#tc-next').addEventListener('click', () => {
    drillState.tc = generateTrueCountQuestion();
    rerender();
  });
}

function renderFullShoeDrill(body, sys, rerender) {
  const s = drillState.shoe;
  if (s.deck.length === 0) {
    s.deck = shuffle(FULL_DECK);
    s.index = 0;
    s.runningCount = 0;
    s.revealedLast3 = false;
    s.feedback = null;
  }

  const remaining = s.deck.length - s.index;
  const currentCard = s.index > 0 ? s.deck[s.index - 1] : null;
  const atCheck = remaining <= 3;

  body.innerHTML = `
    <div class="stack-md">
      <div class="row-between">
        <span class="panel-subtitle">Count down a single 52-card deck. We stop with <strong>3 cards hidden</strong> so you can verify your count!</span>
        <button id="shoe-reset" class="btn btn-sm">Shuffle New Deck</button>
      </div>

      <div class="drill-stage">
        ${
          currentCard
            ? renderLargeCard(currentCard)
            : `<div style="font-size: 15px; font-weight: 700;">Single-Deck Zero-Sum Endurance Run (${sys.name})</div>`
        }
        <div class="panel-subtitle tabular">Dealt: ${s.index} / 52 · Hidden at end: ${remaining}</div>

        ${
          !atCheck
            ? `<div class="row-wrap">
                <button id="shoe-next-1" class="btn btn-primary">Deal Next Card</button>
                <button id="shoe-next-3" class="btn">Deal 3 Cards</button>
              </div>`
            : `<form id="shoe-check-form" class="row-wrap" style="justify-content: center;">
                <input id="shoe-ans" type="number" class="num-input tabular" style="width: 140px;" placeholder="Your RC?" required />
                <button type="submit" class="btn btn-primary">Verify vs. Last 3 Cards</button>
              </form>`
        }
      </div>

      ${
        s.feedback
          ? `<div class="feedback-banner ${s.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${s.feedback.ok ? 'Perfect full-deck count!' : 'Off by ' + Math.abs(s.feedback.diff) + '.'}</strong>
              ${s.feedback.message}
              <div class="panel-subtitle tabular" style="margin-top: 6px;">Hidden last 3 cards: ${s.feedback.last3}</div>
            </div>`
          : ''
      }
    </div>
  `;

  body.querySelector('#shoe-reset').addEventListener('click', () => {
    s.deck = shuffle(FULL_DECK);
    s.index = 0;
    s.runningCount = 0;
    s.feedback = null;
    rerender();
  });

  const dealN = (n) => {
    for (let i = 0; i < n && s.deck.length - s.index > 3; i++) {
      const c = s.deck[s.index++];
      s.runningCount += sys.tags[c[0]] ?? 0;
    }
    rerender();
  };

  body.querySelector('#shoe-next-1')?.addEventListener('click', () => dealN(1));
  body.querySelector('#shoe-next-3')?.addEventListener('click', () => dealN(3));

  body.querySelector('#shoe-check-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number(body.querySelector('#shoe-ans').value);
    const ok = val === s.runningCount;
    store.recordDrillResult('blackjack', ok);
    const hidden = s.deck.slice(s.index);
    const hiddenSum = hidden.reduce((acc, c) => acc + (sys.tags[c[0]] ?? 0), 0);
    s.feedback = {
      ok,
      diff: val - s.runningCount,
      message: `True Running Count after 49 cards is ${s.runningCount > 0 ? '+' + s.runningCount : s.runningCount}. Notice how RC (${s.runningCount}) + hidden 3 cards (${hiddenSum}) = ${s.runningCount + hiddenSum}${sys.balanced ? ' (balanced zero-sum!)' : ' (+4 for unbalanced KO)'}.`,
      last3: hidden.map((c) => `${RANK_DISPLAY[c[0]]}${SUIT_SYMBOL[c[1]]} (${sys.tags[c[0]]})`).join(', '),
    };
    rerender();
  });
}

/* ============================================================================
 * TEXAS HOLD'EM DRILLS
 * ========================================================================== */

const OUTS_SCENARIOS = [
  {
    title: 'Nut Flush Draw + Two Overcards',
    hero: ['As', 'Ks'],
    board: ['9s', '5s', '2d'],
    dead: [],
    hint: 'Count remaining Spades (9) plus Aces (3) and Kings (3) without double-counting.',
  },
  {
    title: 'Flush + Open-Ended Straight Combo Draw',
    hero: ['Th', '9h'],
    board: ['8h', '7h', '2c'],
    dead: [],
    hint: '9 Hearts + 8 Straight cards (J and 6) MINUS the 2 Straight-Flush cards (Jh, 6h) so you never double-count!',
  },
  {
    title: 'Flush Draw with an Exposed Dead Card',
    hero: ['Ah', 'Jh'],
    board: ['Kh', '7h', '3c'],
    dead: ['Qh'],
    hint: 'Normally 9 hearts remain, but Qh was exposed dead! Remember to subtract dead outs and check Pair outs.',
  },
  {
    title: 'Gutshot Straight + Pair on the Turn',
    hero: ['Jd', 'Td'],
    board: ['9c', '7s', '2h', 'Jc'],
    dead: [],
    hint: 'You already have Top Pair (Jacks). Which unseen cards make Trips (J), Two Pair (T), or a Straight (8)?',
  },
  {
    title: 'Open-Ended Straight Draw on the Flop',
    hero: ['9c', '8c'],
    board: ['7d', '6s', 'Kh'],
    dead: ['Td'],
    hint: 'Count remaining Tens and Fives (watch out for the dead T♦!), plus 9s and 8s that pair your hand.',
  },
];

function renderPokerDrills(container, rerender) {
  container.innerHTML = `
    <div class="stack-md">
      <section class="panel">
        <div class="panel-header" style="margin-bottom: 10px;">
          <div>
            <h2 class="panel-title">Hold'em Outs, Pot Odds &amp; Blocker Drills</h2>
            <div class="panel-subtitle">Sharpen mental deduplication, Rule of 2 &amp; 4 speed, and card-removal intuition</div>
          </div>
          ${renderDrillStatsBanner('poker')}
        </div>

        <div class="drill-tabs">
          <button class="btn ${drillState.pkTab === 'outs' ? 'btn-primary' : ''}" data-pktab="outs">1. Count the Outs</button>
          <button class="btn ${drillState.pkTab === 'potodds' ? 'btn-primary' : ''}" data-pktab="potodds">2. Pot Odds Snap Quiz</button>
          <button class="btn ${drillState.pkTab === 'blockers' ? 'btn-primary' : ''}" data-pktab="blockers">3. Blocker Detective</button>
        </div>

        <div id="pk-drill-body"></div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-pktab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cleanupDrillTimers();
      drillState.pkTab = btn.dataset.pktab;
      rerender();
    });
  });

  const body = container.querySelector('#pk-drill-body');
  if (drillState.pkTab === 'outs') renderOutsDrill(body, rerender);
  else if (drillState.pkTab === 'potodds') renderPotOddsDrill(body, rerender);
  else renderBlockerDrill(body, rerender);
}

function nextOutsScenario() {
  const sc = OUTS_SCENARIOS[Math.floor(Math.random() * OUTS_SCENARIOS.length)];
  const outsData = computeDeduplicatedOuts(sc.hero, sc.board, sc.dead);
  return { ...sc, outsData, feedback: null, showHint: false };
}

function renderOutsDrill(body, rerender) {
  if (!drillState.outsQuiz) drillState.outsQuiz = nextOutsScenario();
  const q = drillState.outsQuiz;
  const street = q.board.length === 3 ? 'flop' : 'turn';
  const probs = computeDrawProbabilities(q.outsData.totalOuts, q.outsData.unseenCount, street);

  body.innerHTML = `
    <div class="stack-md">
      <div class="drill-stage">
        <div class="pill-badge pill-sky">${q.title}</div>

        <div class="row-wrap" style="gap: 24px; justify-content: center;">
          <div>
            <div class="kpi-label" style="margin-bottom: 6px;">Hero Hand</div>
            <div class="row-wrap">${q.hero.map(renderLargeCard).join('')}</div>
          </div>
          <div>
            <div class="kpi-label" style="margin-bottom: 6px;">Board (${street.toUpperCase()})</div>
            <div class="row-wrap">${q.board.map(renderLargeCard).join('')}</div>
          </div>
          ${
            q.dead.length > 0
              ? `<div>
                  <div class="kpi-label text-warn" style="margin-bottom: 6px;">Exposed Dead Card</div>
                  <div class="row-wrap">${q.dead.map(renderLargeCard).join('')}</div>
                </div>`
              : ''
          }
        </div>

        <form id="outs-form" class="row-wrap" style="justify-content: center;">
          <label class="field-label" style="text-align: left;">
            <span>Total Deduplicated Improving Outs?</span>
            <input id="outs-input" type="number" min="0" max="47" class="num-input tabular" style="width: 150px;" placeholder="e.g. 15" required />
          </label>
          <button type="submit" class="btn btn-primary" style="margin-top: 16px;">Check Outs</button>
          <button type="button" id="outs-hint" class="btn" style="margin-top: 16px;">Hint</button>
          <button type="button" id="outs-next" class="btn" style="margin-top: 16px;">Next Scenario →</button>
        </form>

        ${q.showHint ? `<div class="panel-subtitle text-warn">${q.hint}</div>` : ''}
      </div>

      ${
        q.feedback
          ? `<div class="feedback-banner ${q.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${q.feedback.ok ? 'Exact match!' : 'Check the breakdown:'}</strong>
              There are <strong>${q.outsData.totalOuts} deduplicated outs</strong> out of ${q.outsData.unseenCount} unseen cards
              (${probs.nextCardPct.toFixed(1)}% next card${street === 'flop' ? `, ${probs.byRiverPct.toFixed(1)}% by river vs Rule of 4: ${probs.ruleOf4Pct}%` : ''}).
              <div class="panel-subtitle" style="margin-top: 6px;">
                ${q.outsData.byCategory.map((g) => `${g.categoryName}: ${g.cards.length} (${g.cards.map((c) => `${RANK_DISPLAY[c.cardId[0]]}${SUIT_SYMBOL[c.cardId[1]]}`).join(', ')})`).join(' · ')}
              </div>
            </div>`
          : ''
      }
    </div>
  `;

  body.querySelector('#outs-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number(body.querySelector('#outs-input').value);
    const ok = val === q.outsData.totalOuts;
    store.recordDrillResult('poker', ok);
    q.feedback = { ok };
    rerender();
  });

  body.querySelector('#outs-hint').addEventListener('click', () => {
    q.showHint = true;
    rerender();
  });

  body.querySelector('#outs-next').addEventListener('click', () => {
    drillState.outsQuiz = nextOutsScenario();
    rerender();
  });
}

function generatePotOddsScenario() {
  const draws = [
    { name: 'Flush Draw', outs: 9, street: 'turn' },
    { name: 'Open-Ended Straight Draw', outs: 8, street: 'turn' },
    { name: 'Gutshot Straight Draw', outs: 4, street: 'turn' },
    { name: 'Flush + Gutshot Combo Draw', outs: 12, street: 'flop' },
    { name: 'Flush Draw (All-In on Flop)', outs: 9, street: 'flop' },
  ];
  const d = draws[Math.floor(Math.random() * draws.length)];
  const pot = [80, 100, 120, 150, 200][Math.floor(Math.random() * 5)];
  const betFractions = [0.25, 0.33, 0.5, 0.75, 1.0];
  const call = Math.round((pot * betFractions[Math.floor(Math.random() * betFractions.length)]) / 5) * 5;
  const unseen = d.street === 'flop' ? 47 : 46;
  const probs = computeDrawProbabilities(d.outs, unseen, d.street);
  const drawEquity = d.street === 'flop' ? probs.byRiverPct : probs.nextCardPct;
  const potOdds = computePotOdds(pot, call);

  return {
    ...d,
    pot,
    call,
    unseen,
    drawEquity,
    potOdds,
    correctAction: drawEquity >= potOdds.requiredEquityPct ? 'call' : 'fold',
    secondsLeft: 10,
    feedback: null,
  };
}

function renderPotOddsDrill(body, rerender) {
  if (!drillState.potQuiz) drillState.potQuiz = generatePotOddsScenario();
  const q = drillState.potQuiz;

  if (!q.feedback && !drillState.potTimerId) {
    drillState.potTimerId = setInterval(() => {
      if (!drillState.potQuiz || drillState.potQuiz.feedback) {
        cleanupDrillTimers();
        return;
      }
      drillState.potQuiz.secondsLeft -= 1;
      if (drillState.potQuiz.secondsLeft <= 0) {
        cleanupDrillTimers();
        store.recordDrillResult('poker', false);
        drillState.potQuiz.feedback = {
          ok: false,
          timeout: true,
        };
      }
      rerender();
    }, 1000);
  }

  body.innerHTML = `
    <div class="stack-md">
      <div class="drill-stage">
        <div class="row-wrap" style="justify-content: center;">
          <span class="pill-badge pill-sky">${q.street.toUpperCase()} · ${q.name} (${q.outs} clean outs)</span>
          <span class="pill-badge ${q.secondsLeft <= 3 ? 'pill-rose' : 'pill-amber'} tabular">⏱ ${q.secondsLeft}s</span>
        </div>

        <div style="font-size: 20px; font-weight: 800;">
          Pot is <span class="text-pos tabular">$${q.pot}</span> · Villain bets <span class="text-warn tabular">$${q.call}</span> to you
        </div>
        <div class="panel-subtitle">Assuming zero implied odds (must hit your draw to win), is calling immediately +EV?</div>

        <div class="row-wrap" style="justify-content: center;">
          <button id="pot-call" class="btn btn-primary" ${q.feedback ? 'disabled' : ''}>✓ +EV Call</button>
          <button id="pot-fold" class="btn btn-danger" ${q.feedback ? 'disabled' : ''}>✕ -EV Fold</button>
          <button id="pot-next" class="btn">Next Spot →</button>
        </div>
      </div>

      ${
        q.feedback
          ? `<div class="feedback-banner ${q.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${q.feedback.timeout ? 'Time up!' : q.feedback.ok ? 'Correct math!' : 'Wrong decision.'}</strong>
              Required equity = $${q.call} ÷ ($${q.pot} + $${q.call}) = <strong>${q.potOdds.requiredEquityPct.toFixed(1)}%</strong>.
              Your ${q.outs}-out draw hits <strong>${q.drawEquity.toFixed(1)}%</strong> (${q.street === 'flop' ? `Rule of 4 ≈ ${q.outs * 4}%` : `Rule of 2 ≈ ${q.outs * 2}%`}),
              so the direct-odds play is <strong>${q.correctAction.toUpperCase()}</strong>.
            </div>`
          : ''
      }
    </div>
  `;

  const answer = (choice) => {
    cleanupDrillTimers();
    const ok = choice === q.correctAction;
    store.recordDrillResult('poker', ok);
    q.feedback = { ok, choice };
    rerender();
  };

  body.querySelector('#pot-call')?.addEventListener('click', () => answer('call'));
  body.querySelector('#pot-fold')?.addEventListener('click', () => answer('fold'));
  body.querySelector('#pot-next').addEventListener('click', () => {
    cleanupDrillTimers();
    drillState.potQuiz = generatePotOddsScenario();
    rerender();
  });
}

function generateBlockerScenario() {
  const presets = [
    {
      prompt: 'How many Pocket Aces (AA) combinations can Villain still hold?',
      hero: ['As', 'Qd'],
      board: ['Kh', '7c', '2s'],
      answer: 3,
      explanation: 'There are 6 total AA combos in a fresh deck. You hold 1 Ace (A♠), leaving 3 unseen Aces → C(3,2) = 3 combos.',
    },
    {
      prompt: 'How many Ace-King (AK, suited + offsuit) combinations can Villain still hold?',
      hero: ['Ah', 'Kh'],
      board: ['9d', '6c', '2s'],
      answer: 9,
      explanation: 'Normally 4 × 4 = 16 AK combos exist. Holding both an Ace and a King leaves 3 unseen Aces × 3 unseen Kings = 9 combos.',
    },
    {
      prompt: 'How many Pocket Kings (KK) combinations remain after this flop?',
      hero: ['Kc', 'Jc'],
      board: ['Ks', '8d', '4h'],
      answer: 1,
      explanation: 'Two Kings are visible (K♣ in your hand, K♠ on the flop), leaving only 2 unseen Kings (K♥, K♦) → C(2,2) = 1 single KK combo!',
    },
    {
      prompt: 'How many Ace-high Nut Flush combinations can Villain hold on this 3-spade board?',
      hero: ['As', 'Th'],
      board: ['Qs', '7s', '3s'],
      answer: 0,
      explanation: 'You hold the A♠! That blocks 100% of all Ace-high nut flush combos (0 remaining).',
    },
  ];
  return { ...presets[Math.floor(Math.random() * presets.length)], feedback: null };
}

function renderBlockerDrill(body, rerender) {
  if (!drillState.blockerQuiz) drillState.blockerQuiz = generateBlockerScenario();
  const q = drillState.blockerQuiz;

  body.innerHTML = `
    <div class="stack-md">
      <div class="drill-stage">
        <div style="font-size: 16px; font-weight: 700;">${q.prompt}</div>

        <div class="row-wrap" style="gap: 24px; justify-content: center;">
          <div>
            <div class="kpi-label" style="margin-bottom: 6px;">Hero Hand</div>
            <div class="row-wrap">${q.hero.map(renderLargeCard).join('')}</div>
          </div>
          <div>
            <div class="kpi-label" style="margin-bottom: 6px;">Board</div>
            <div class="row-wrap">${q.board.map(renderLargeCard).join('')}</div>
          </div>
        </div>

        <form id="blk-form" class="row-wrap" style="justify-content: center;">
          <input id="blk-input" type="number" min="0" max="16" class="num-input tabular" style="width: 120px;" placeholder="Combos?" required />
          <button type="submit" class="btn btn-primary">Check Combos</button>
          <button type="button" id="blk-next" class="btn">Next Spot →</button>
        </form>
      </div>

      ${
        q.feedback
          ? `<div class="feedback-banner ${q.feedback.ok ? 'correct' : 'wrong'}">
              <strong>${q.feedback.ok ? 'Sharp blocker math!' : `Answer: ${q.answer} combos.`}</strong> ${q.explanation}
            </div>`
          : ''
      }
    </div>
  `;

  body.querySelector('#blk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number(body.querySelector('#blk-input').value);
    const ok = val === q.answer;
    store.recordDrillResult('poker', ok);
    q.feedback = { ok };
    rerender();
  });

  body.querySelector('#blk-next').addEventListener('click', () => {
    drillState.blockerQuiz = generateBlockerScenario();
    rerender();
  });
}

