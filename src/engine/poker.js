/**
 * Texas Hold'em Card Tracking, Deduplicated Outs, Exact Combinatorics,
 * Rule of 2 & 4 Comparison, Blockers, and Pot Odds Engine.
 */

import { FULL_DECK, RANKS, SUITS, SUIT_SYMBOL, RANK_VALUE, parseCard } from './cards.js';
import { evaluateHand, HAND_CATEGORIES, describeStartingHand } from './handEvaluator.js';

/**
 * Exact 1-card and 2-card (Flop->River) hit probabilities.
 */
export function computeDrawProbabilities(outs, unseenCount, street) {
  if (unseenCount <= 0 || outs <= 0) {
    return {
      nextCardPct: 0,
      byRiverPct: 0,
      ruleOf2Pct: 0,
      ruleOf4Pct: 0,
      ruleErrorPct: 0,
    };
  }

  const clampedOuts = Math.min(outs, unseenCount);
  const nextCardProb = clampedOuts / unseenCount;
  const nextCardPct = nextCardProb * 100;

  let byRiverPct = nextCardPct;
  if (street === 'flop' && unseenCount >= 2) {
    const missBoth =
      ((unseenCount - clampedOuts) / unseenCount) *
      ((unseenCount - clampedOuts - 1) / (unseenCount - 1));
    byRiverPct = (1 - missBoth) * 100;
  }

  const ruleOf2Pct = Math.min(clampedOuts * 2, 100);
  const ruleOf4Pct = Math.min(clampedOuts * 4, 100);
  const ruleErrorPct =
    street === 'flop' ? ruleOf4Pct - byRiverPct : ruleOf2Pct - nextCardPct;

  return {
    nextCardPct,
    byRiverPct,
    ruleOf2Pct,
    ruleOf4Pct,
    ruleErrorPct,
  };
}

/**
 * Determine if a candidate card creates a potentially "dirty" board texture
 * (pairs the board when Hero doesn't make a Full House/Quads, or puts a 3rd/4th flush card when Hero doesn't make a Flush).
 */
function checkDirtyOut(cardId, board, newCategory) {
  const c = parseCard(cardId);
  if (!c) return null;
  const boardParsed = board.map(parseCard).filter(Boolean);

  // Board pairing warning if Hero only made Straight or Flush (not Full House+)
  if (newCategory === 4 || newCategory === 5) {
    const pairsBoard = boardParsed.some((b) => b.rank === c.rank);
    if (pairsBoard) return 'Pairs the board (watch for Full House)';
  }

  // Flush-completing warning if Hero only made Two Pair, Trips, or Straight
  if (newCategory >= 2 && newCategory <= 4) {
    const sameSuitOnBoard = boardParsed.filter((b) => b.suit === c.suit).length;
    if (sameSuitOnBoard >= 2) {
      return `Adds ${sameSuitOnBoard + 1}th ${SUIT_SYMBOL[c.suit]} to board (flush risk)`;
    }
  }

  return null;
}

/**
 * Compute strictly deduplicated outs for Hero on the Flop (3 board) or Turn (4 board).
 * Each unseen card is evaluated once: if it strictly improves Hero's hand category
 * (or improves an overcard pair / top pair on High Card), it is counted ONCE under its
 * highest resulting hand category, while also recording secondary draw improvements (combo outs).
 */
export function computeDeduplicatedOuts(hero, board, dead = []) {
  const used = new Set([...hero, ...board, ...dead]);
  const unseen = FULL_DECK.filter((c) => !used.has(c));

  if (hero.length !== 2 || (board.length !== 3 && board.length !== 4)) {
    return {
      totalOuts: 0,
      cleanOuts: 0,
      dirtyOuts: 0,
      comboOuts: [],
      outCards: [],
      byCategory: [],
      unseenCount: unseen.length,
    };
  }

  const currentEval = evaluateHand([...hero, ...board]);
  const boardEval = evaluateHand(board);

  // Detect draws hero individually participates in to tag combo outs accurately
  const suitCounts = { s: 0, h: 0, d: 0, c: 0 };
  for (const id of [...hero, ...board]) suitCounts[id[1]]++;

  const outMap = new Map(); // cardId -> { cardId, newCategory, categoryName, label, dirtyReason, isCombo }
  const groups = new Map(); // category -> { category, categoryName, cards: [] }

  for (const card of unseen) {
    const nextEval = evaluateHand([...hero, ...board, card]);
    const nextBoardEval = evaluateHand([...board, card]);

    // Ignore cards that only improve the board itself equally for everyone (playing the board)
    const strictlyBetterCategory = nextEval.category > currentEval.category;
    const usesHeroCard = nextEval.score > nextBoardEval.score;

    // Special case: Hero currently has High Card or One Pair; don't count a board pair that hero doesn't connect with
    const boardJustPaired = nextBoardEval.category > boardEval.category && !usesHeroCard;

    if (strictlyBetterCategory && !boardJustPaired) {
      // Detect combo out: would this card complete a Flush AND a Straight (i.e. Straight Flush or both)?
      const completesFlush = suitCounts[card[1]] === 4 && currentEval.category < 5;
      const straightWithoutFlush = checkCompletesStraightOnly([...hero, ...board, card], currentEval.category);
      const isCombo = completesFlush && straightWithoutFlush;

      const dirtyReason = checkDirtyOut(card, board, nextEval.category);
      const info = {
        cardId: card,
        newCategory: nextEval.category,
        categoryName: nextEval.categoryName,
        label: nextEval.label,
        dirtyReason,
        isCombo,
      };
      outMap.set(card, info);

      if (!groups.has(nextEval.category)) {
        groups.set(nextEval.category, {
          category: nextEval.category,
          categoryName: nextEval.categoryName,
          cards: [],
        });
      }
      groups.get(nextEval.category).cards.push(info);
    }
  }

  const outCards = Array.from(outMap.values());
  const byCategory = Array.from(groups.values()).sort((a, b) => b.category - a.category);
  const comboOuts = outCards.filter((o) => o.isCombo).map((o) => o.cardId);
  const dirtyOuts = outCards.filter((o) => o.dirtyReason).length;

  return {
    totalOuts: outCards.length,
    cleanOuts: outCards.length - dirtyOuts,
    dirtyOuts,
    comboOuts,
    outCards,
    byCategory,
    unseenCount: unseen.length,
  };
}

function checkCompletesStraightOnly(cards, currentCategory) {
  if (currentCategory >= 4) return false;
  let mask = 0;
  for (const c of cards) mask |= 1 << RANK_VALUE[c[0]];
  for (let high = 14; high >= 6; high--) {
    const w = 0x1f << (high - 4);
    if ((mask & w) === w) return true;
  }
  const wheel = (1 << 14) | (1 << 5) | (1 << 4) | (1 << 3) | (1 << 2);
  return (mask & wheel) === wheel;
}

/**
 * Compute educational Blocker & Card Removal insights.
 */
export function computeBlockerInsights(hero, board, dead = []) {
  const known = new Set([...hero, ...board, ...dead]);
  const insights = [];

  // 1. Pocket Aces & Kings combos remaining in unseen deck
  for (const [rank, label] of [['A', 'Pocket Aces (AA)'], ['K', 'Pocket Kings (KK)']]) {
    const rem = SUITS.filter((s) => !known.has(`${rank}${s}`)).length;
    const combos = (rem * (rem - 1)) / 2;
    const blocked = 6 - combos;
    if (blocked > 0) {
      insights.push({
        title: `${label} Combos`,
        remaining: combos,
        baseline: 6,
        summary: `Only ${combos} of 6 ${rank}${rank} combos remain (${Math.round((blocked / 6) * 100)}% blocked by known cards).`,
      });
    }
  }

  // 2. AK suited & offsuit combos remaining
  const remA = SUITS.filter((s) => !known.has(`A${s}`)).length;
  const remK = SUITS.filter((s) => !known.has(`K${s}`)).length;
  const akTotal = remA * remK;
  if (akTotal < 16) {
    insights.push({
      title: 'Ace-King (AK) Combos',
      remaining: akTotal,
      baseline: 16,
      summary: `${akTotal} of 16 total AK combos remain (${16 - akTotal} removed by card removal).`,
    });
  }

  // 3. Flush blocker on 3+ same-suit board
  if (board.length >= 3) {
    const bSuitCounts = { s: 0, h: 0, d: 0, c: 0 };
    for (const c of board) bSuitCounts[c[1]]++;
    for (const suit of SUITS) {
      if (bSuitCounts[suit] >= 3) {
        const aceId = `A${suit}`;
        const kingId = `K${suit}`;
        const unseenSuitCards = RANKS.filter((r) => !known.has(`${r}${suit}`)).length;
        if (hero.includes(aceId)) {
          insights.unshift({
            title: `Nut Flush Blocker (A${SUIT_SYMBOL[suit]})`,
            remaining: 0,
            baseline: unseenSuitCards,
            summary: `Holding A${SUIT_SYMBOL[suit]} removes 100% of opponent Ace-high nut flush combinations on this ${SUIT_SYMBOL[suit]} board.`,
          });
        } else if (hero.includes(kingId) && !board.includes(aceId)) {
          insights.unshift({
            title: `Second-Nut Flush Blocker (K${SUIT_SYMBOL[suit]})`,
            remaining: Math.max(0, unseenSuitCards - 1),
            baseline: unseenSuitCards,
            summary: `Holding K${SUIT_SYMBOL[suit]} blocks all King-high flush combos; ${unseenSuitCards} unseen ${SUIT_SYMBOL[suit]} cards remain in the deck.`,
          });
        }
      }
    }
  }

  return insights.slice(0, 4);
}

/**
 * Compute Pot Odds & Breakeven Equity.
 */
export function computePotOdds(potSize, callAmount) {
  const pot = Math.max(0, Number(potSize) || 0);
  const call = Math.max(0, Number(callAmount) || 0);
  if (call <= 0) {
    return {
      pot,
      call,
      totalPotAfterCall: pot,
      requiredEquityPct: 0,
      ratioLabel: 'Free check',
    };
  }
  const totalPotAfterCall = pot + call;
  const requiredEquityPct = (call / totalPotAfterCall) * 100;
  const ratio = pot / call;
  return {
    pot,
    call,
    totalPotAfterCall,
    requiredEquityPct,
    ratioLabel: `${ratio.toFixed(1)} : 1`,
  };
}

/**
 * Full Hold'em telemetry snapshot.
 */
export function computePokerState({ hero = [], board = [], dead = [], potSize = 100, callAmount = 50 }) {
  const used = new Set([...hero, ...board, ...dead]);
  const unseenCount = 52 - used.size;

  let street = 'preflop';
  if (board.length === 3) street = 'flop';
  else if (board.length === 4) street = 'turn';
  else if (board.length === 5) street = 'river';

  const currentEval = hero.length + board.length >= 2
    ? evaluateHand([...hero, ...board])
    : { category: 0, categoryName: 'Waiting', score: 0, label: 'Select Hero cards' };

  const outsData = computeDeduplicatedOuts(hero, board, dead);
  const drawProbs = computeDrawProbabilities(outsData.totalOuts, unseenCount, street);
  const cleanProbs = computeDrawProbabilities(outsData.cleanOuts, unseenCount, street);
  const blockers = computeBlockerInsights(hero, board, dead);
  const potOdds = computePotOdds(potSize, callAmount);
  const startingHand = describeStartingHand(hero);

  // Remaining cards per suit (useful visual summary)
  const remainingBySuit = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of FULL_DECK) {
    if (!used.has(c)) remainingBySuit[c[1]]++;
  }

  return {
    hero,
    board,
    dead,
    street,
    unseenCount,
    knownCount: used.size,
    startingHand,
    currentEval,
    outs: outsData,
    drawProbs,
    cleanProbs,
    blockers,
    potOdds,
    remainingBySuit,
    HAND_CATEGORIES,
  };
}

