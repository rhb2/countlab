/**
 * Blackjack Card Counting Engine
 * Supports multiple counting systems, exact & rounded remaining-deck estimation,
 * shoe composition analysis, and Illustrious 18 educational deviations.
 */

import { RANKS, RANK_DISPLAY } from './cards.js';

export const COUNTING_SYSTEMS = {
  hilo: {
    id: 'hilo',
    name: 'Hi-Lo',
    level: 1,
    balanced: true,
    description: 'The industry-standard balanced Level-1 system. Low cards (2–6) are +1, neutral (7–9) are 0, high cards (10–A) are -1.',
    tags: { '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 0, '8': 0, '9': 0, 'T': -1, 'J': -1, 'Q': -1, 'K': -1, 'A': -1 },
    irc: () => 0,
    sideCountNote: 'Aces are counted directly (-1); no separate Ace side-count needed.',
  },
  ko: {
    id: 'ko',
    name: 'KO (Knock-Out)',
    level: 1,
    balanced: false,
    description: 'An unbalanced Level-1 system that tags 7s as +1 so players can use the Running Count directly without true-count division.',
    tags: { '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 1, '8': 0, '9': 0, 'T': -1, 'J': -1, 'Q': -1, 'K': -1, 'A': -1 },
    irc: (decks) => 4 - 4 * decks,
    keyCount: (decks) => ({ 1: 2, 2: 1, 4: -1, 6: -4, 8: -6 }[decks] ?? (4 - 4 * decks) + decks * 2.5),
    sideCountNote: 'Unbalanced: a full shoe sums to +4 per deck, starting at IRC = 4 - 4 × Decks so the Pivot is always +4.',
  },
  hiopt1: {
    id: 'hiopt1',
    name: 'Hi-Opt I',
    level: 1,
    balanced: true,
    description: 'Higher playing efficiency by treating 2s and Aces as 0. Typically paired with an Ace side-count for betting accuracy.',
    tags: { '2': 0, '3': 1, '4': 1, '5': 1, '6': 1, '7': 0, '8': 0, '9': 0, 'T': -1, 'J': -1, 'Q': -1, 'K': -1, 'A': 0 },
    irc: () => 0,
    sideCountNote: 'Aces are neutral (0) in Hi-Opt I. Track Aces Remaining separately to evaluate Blackjack natural frequency.',
  },
  omega2: {
    id: 'omega2',
    name: 'Omega II',
    level: 2,
    balanced: true,
    description: 'A multi-level balanced system weighting 4, 5, 6 (+2) and 10s (-2) heavier for sharper playing & betting correlation.',
    tags: { '2': 1, '3': 1, '4': 2, '5': 2, '6': 2, '7': 1, '8': 0, '9': -1, 'T': -2, 'J': -2, 'Q': -2, 'K': -2, 'A': 0 },
    irc: () => 0,
    sideCountNote: 'Aces are neutral (0) for playing decisions; count Aces remaining to adjust betting true count.',
  },
};

export const ILLUSTRIOUS_18 = [
  {
    id: 'insurance',
    hand: 'Insurance vs. Dealer Ace',
    basic: 'Decline',
    deviation: 'Take Insurance',
    index: 3,
    direction: 'gte',
    why: 'Insurance pays 2:1, breaking even when > 33.3% (1/3) of remaining cards are 10-value. In a fresh shoe only 30.77% (16/52) are 10s; at Hi-Lo TC ≥ +3, 10-density crosses 33.3%.',
  },
  {
    id: '16v10',
    hand: 'Hard 16 vs. Dealer 10',
    basic: 'Hit',
    deviation: 'Stand',
    index: 0,
    direction: 'gt',
    why: '16 vs. 10 is razor-close in basic strategy. As soon as the Running Count turns positive (TC > 0), the surplus of high cards increases your bust risk enough that Standing outperforms Hitting.',
  },
  {
    id: '15v10',
    hand: 'Hard 15 vs. Dealer 10',
    basic: 'Hit',
    deviation: 'Stand',
    index: 4,
    direction: 'gte',
    why: 'At TC ≥ +4, the shoe is rich enough in 10s that hitting 15 busts too frequently compared to hoping the dealer busts.',
  },
  {
    id: '10v10',
    hand: 'Hard 10 vs. Dealer 10',
    basic: 'Hit',
    deviation: 'Double Down',
    index: 4,
    direction: 'gte',
    why: 'With heavy 10-density at TC ≥ +4, doubling 10 frequently lands 20 while the dealer still has to risk busting if holding a stiff hole card.',
  },
  {
    id: '12v3',
    hand: 'Hard 12 vs. Dealer 3',
    basic: 'Hit',
    deviation: 'Stand',
    index: 2,
    direction: 'gte',
    why: 'With extra 10s in the deck (TC ≥ +2), both your bust risk on 12 and the dealer’s bust probability from 3 rise significantly.',
  },
  {
    id: '12v2',
    hand: 'Hard 12 vs. Dealer 2',
    basic: 'Hit',
    deviation: 'Stand',
    index: 3,
    direction: 'gte',
    why: 'Dealer 2 is slightly stronger than 3, requiring TC ≥ +3 before Standing on 12 beats Hitting.',
  },
  {
    id: '11vA',
    hand: 'Hard 11 vs. Dealer Ace',
    basic: 'Hit (S17)',
    deviation: 'Double Down',
    index: 1,
    direction: 'gte',
    why: 'On S17 games, at TC ≥ +1 the extra 10-value cards make drawing to 21 on a double profitable against a non-blackjack Ace.',
  },
  {
    id: '9v2',
    hand: 'Hard 9 vs. Dealer 2',
    basic: 'Hit',
    deviation: 'Double Down',
    index: 1,
    direction: 'gte',
    why: 'Elevated 10-density increases the chance of making 19 on a single card while the dealer busts more often.',
  },
  {
    id: '12v4',
    hand: 'Hard 12 vs. Dealer 4',
    basic: 'Stand',
    deviation: 'Hit',
    index: 0,
    direction: 'lt',
    why: 'Negative-count deviation: when TC < 0, excess low cards reduce your chance of busting 12 and help the dealer draw out of 14.',
  },
  {
    id: '13v2',
    hand: 'Hard 13 vs. Dealer 2',
    basic: 'Stand',
    deviation: 'Hit',
    index: -1,
    direction: 'lte',
    why: 'Negative-count deviation: at TC ≤ -1, the shortage of 10s makes hitting 13 safer than standing against a dealer 2.',
  },
];

/**
 * Estimate remaining decks using exact, half-deck, or full-deck rounding.
 */
export function estimateDecksRemaining(cardsRemaining, mode = 'exact') {
  const exact = Math.max(cardsRemaining / 52, 0.25);
  if (cardsRemaining <= 0) return 0;
  if (mode === 'half') {
    return Math.max(Math.round((cardsRemaining / 52) * 2) / 2, 0.5);
  }
  if (mode === 'full') {
    return Math.max(Math.round(cardsRemaining / 52), 1);
  }
  return exact;
}

/**
 * Compute full Blackjack shoe telemetry from the ordered history of seen ranks.
 * Pure & deterministic — switching systems recomputes the entire shoe cleanly.
 */
export function computeBlackjackState({
  decks = 6,
  systemId = 'hilo',
  history = [],
  estimationMode = 'exact',
  penetrationTarget = 75,
}) {
  const system = COUNTING_SYSTEMS[systemId] || COUNTING_SYSTEMS.hilo;
  const totalCards = decks * 52;
  const remainingByRank = {};
  const seenByRank = {};

  for (const r of RANKS) {
    remainingByRank[r] = decks * 4;
    seenByRank[r] = 0;
  }

  let runningDelta = 0;
  for (const rank of history) {
    if (remainingByRank[rank] !== undefined && remainingByRank[rank] > 0) {
      remainingByRank[rank] -= 1;
      seenByRank[rank] += 1;
      runningDelta += system.tags[rank] ?? 0;
    }
  }

  const irc = system.irc(decks);
  const runningCount = irc + runningDelta;
  const cardsDealt = history.length;
  const cardsRemaining = Math.max(totalCards - cardsDealt, 0);
  const penetrationPct = totalCards > 0 ? (cardsDealt / totalCards) * 100 : 0;

  const exactDecksRemaining = cardsRemaining / 52;
  const estDecksRemaining = estimateDecksRemaining(cardsRemaining, estimationMode);

  // Balanced systems use True Count; unbalanced systems show Running Count vs Key Count
  const trueCount =
    cardsRemaining === 0
      ? 0
      : system.balanced
        ? runningCount / estDecksRemaining
        : runningCount;

  // Composition buckets: Low (2-6), Neutral (7-9), High (T,J,Q,K,A)
  const lowRanks = ['2', '3', '4', '5', '6'];
  const midRanks = ['7', '8', '9'];
  const highRanks = ['T', 'J', 'Q', 'K', 'A'];
  const tenRanks = ['T', 'J', 'Q', 'K'];

  const lowRem = lowRanks.reduce((acc, r) => acc + remainingByRank[r], 0);
  const midRem = midRanks.reduce((acc, r) => acc + remainingByRank[r], 0);
  const highRem = highRanks.reduce((acc, r) => acc + remainingByRank[r], 0);
  const tensRem = tenRanks.reduce((acc, r) => acc + remainingByRank[r], 0);
  const acesRem = remainingByRank['A'];

  const safeDenom = Math.max(cardsRemaining, 1);
  const lowPct = (lowRem / safeDenom) * 100;
  const midPct = (midRem / safeDenom) * 100;
  const highPct = (highRem / safeDenom) * 100;
  const tensPct = (tensRem / safeDenom) * 100;
  const acesPct = (acesRem / safeDenom) * 100;

  // Fresh shoe baselines
  const baseLowPct = (20 / 52) * 100; // 38.46%
  const baseMidPct = (12 / 52) * 100; // 23.08%
  const baseHighPct = (20 / 52) * 100; // 38.46%
  const baseTensPct = (16 / 52) * 100; // 30.77%
  const baseAcesPct = (4 / 52) * 100; // 7.69%

  // Approximate player edge (educational linear model on Hi-Lo equivalent TC)
  // Normalize level-2 or KO to approximate Hi-Lo TC for edge intuition
  let hiLoEquivTC = trueCount;
  if (systemId === 'omega2') hiLoEquivTC = trueCount / 1.8;
  if (systemId === 'ko') {
    const key = system.keyCount(decks);
    hiLoEquivTC = exactDecksRemaining > 0 ? (runningCount - key) / Math.max(exactDecksRemaining, 0.5) + 1 : 0;
  }

  const estimatedEdgePct = -0.5 + hiLoEquivTC * 0.5;
  const insuranceProfitable = tensPct > (100 / 3);

  // Educational Kelly-inspired spread unit (1 to 8 units)
  let recommendedUnits = 1;
  if (estimatedEdgePct > 0.25) {
    recommendedUnits = Math.min(8, Math.max(1, Math.floor(1 + estimatedEdgePct * 2.5)));
  }

  // Active Illustrious 18 deviations (based on Hi-Lo TC when Hi-Lo is selected, or Hi-Lo equivalent)
  const deviations = ILLUSTRIOUS_18.map((dev) => {
    const triggered =
      dev.direction === 'gte'
        ? hiLoEquivTC >= dev.index
        : dev.direction === 'gt'
          ? hiLoEquivTC > dev.index
          : dev.direction === 'lte'
            ? hiLoEquivTC <= dev.index
            : hiLoEquivTC < dev.index;
    return { ...dev, triggered };
  });

  return {
    decks,
    system,
    history,
    totalCards,
    cardsDealt,
    cardsRemaining,
    penetrationPct,
    penetrationTarget,
    cutCardReached: penetrationPct >= penetrationTarget,
    irc,
    runningDelta,
    runningCount,
    exactDecksRemaining,
    estDecksRemaining,
    estimationMode,
    trueCount,
    hiLoEquivTC,
    estimatedEdgePct,
    recommendedUnits,
    remainingByRank,
    seenByRank,
    composition: {
      low: { count: lowRem, pct: lowPct, delta: lowPct - baseLowPct, baseline: baseLowPct },
      mid: { count: midRem, pct: midPct, delta: midPct - baseMidPct, baseline: baseMidPct },
      high: { count: highRem, pct: highPct, delta: highPct - baseHighPct, baseline: baseHighPct },
      tens: { count: tensRem, pct: tensPct, delta: tensPct - baseTensPct, baseline: baseTensPct },
      aces: { count: acesRem, pct: acesPct, delta: acesPct - baseAcesPct, baseline: baseAcesPct },
    },
    insuranceProfitable,
    deviations,
  };
}

/**
 * Find simple cancellation pairs in a short sequence of cards (for educational drills).
 */
export function findCancellationPairs(ranks, systemId = 'hilo') {
  const sys = COUNTING_SYSTEMS[systemId] || COUNTING_SYSTEMS.hilo;
  const positives = [];
  const negatives = [];
  const pairs = [];
  ranks.forEach((r, idx) => {
    const t = sys.tags[r] ?? 0;
    if (t > 0) positives.push({ rank: r, idx, tag: t });
    else if (t < 0) negatives.push({ rank: r, idx, tag: t });
  });
  const count = Math.min(positives.length, negatives.length);
  for (let i = 0; i < count; i++) {
    if (positives[i].tag + negatives[i].tag === 0) {
      pairs.push([RANK_DISPLAY[positives[i].rank], RANK_DISPLAY[negatives[i].rank]]);
    }
  }
  return pairs;
}

