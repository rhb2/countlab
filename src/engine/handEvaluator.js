/**
 * Deterministic 5-to-7 card Texas Hold'em Hand Evaluator.
 * Produces a comparable integer score where higher score = strictly better 5-card hand.
 * Category encoding (bits 20..23):
 *   8 = Straight Flush
 *   7 = Four of a Kind
 *   6 = Full House
 *   5 = Flush
 *   4 = Straight
 *   3 = Three of a Kind
 *   2 = Two Pair
 *   1 = One Pair
 *   0 = High Card
 */

import { RANK_VALUE, parseCard } from './cards.js';

export const HAND_CATEGORIES = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
];

const SUIT_INDEX = { s: 0, h: 1, d: 2, c: 3 };

function packScore(category, c1 = 0, c2 = 0, c3 = 0, c4 = 0, c5 = 0) {
  return (category << 20) | (c1 << 16) | (c2 << 12) | (c3 << 8) | (c4 << 4) | c5;
}

/**
 * Find highest straight high-card value (5..14) from a 15-bit rank mask (bit v set for rank v=2..14).
 * Returns 0 if no straight.
 */
function highestStraightFromMask(mask) {
  // Check 14 (A-K-Q-J-T) down to 6 (6-5-4-3-2)
  for (let high = 14; high >= 6; high--) {
    const windowMask = 0x1f << (high - 4);
    if ((mask & windowMask) === windowMask) return high;
  }
  // Wheel straight: A-2-3-4-5 (bits 14, 2, 3, 4, 5)
  const wheelMask = (1 << 14) | (1 << 5) | (1 << 4) | (1 << 3) | (1 << 2);
  if ((mask & wheelMask) === wheelMask) return 5;
  return 0;
}

/**
 * Evaluate 5, 6, or 7 cards (array of card IDs like ['As', 'Kd', ...]).
 * Also handles 2..4 cards gracefully (preflop / partial board) by ranking pairs/high cards.
 */
export function evaluateHand(cardIds) {
  const n = cardIds.length;
  if (n === 0) {
    return { category: 0, categoryName: 'No Cards', score: 0, label: 'Select cards' };
  }

  const rankCounts = new Int8Array(15); // index 2..14
  const suitCounts = new Int8Array(4);
  const suitMasks = new Int32Array(4);
  let allRankMask = 0;

  for (let i = 0; i < n; i++) {
    const id = cardIds[i];
    const rv = RANK_VALUE[id[0]];
    const si = SUIT_INDEX[id[1]];
    rankCounts[rv]++;
    suitCounts[si]++;
    suitMasks[si] |= 1 << rv;
    allRankMask |= 1 << rv;
  }

  // 1. Check Flush & Straight Flush (only possible with >= 5 cards)
  let flushSuit = -1;
  if (n >= 5) {
    for (let s = 0; s < 4; s++) {
      if (suitCounts[s] >= 5) {
        flushSuit = s;
        break;
      }
    }
  }

  if (flushSuit !== -1) {
    const sfHigh = highestStraightFromMask(suitMasks[flushSuit]);
    if (sfHigh > 0) {
      const name = sfHigh === 14 ? 'Royal Flush' : 'Straight Flush';
      return {
        category: 8,
        categoryName: name,
        score: packScore(8, sfHigh),
        label: sfHigh === 14 ? 'Royal Flush' : `Straight Flush (${rankName(sfHigh)} high)`,
      };
    }
  }

  // Collect ranks by multiplicity (descending)
  const quads = [];
  const trips = [];
  const pairs = [];
  const singles = [];

  for (let r = 14; r >= 2; r--) {
    const c = rankCounts[r];
    if (c === 4) quads.push(r);
    else if (c === 3) trips.push(r);
    else if (c === 2) pairs.push(r);
    else if (c === 1) singles.push(r);
  }

  // 2. Four of a Kind
  if (quads.length > 0) {
    const q = quads[0];
    let kicker = 0;
    for (let r = 14; r >= 2; r--) {
      if (r !== q && rankCounts[r] > 0) {
        kicker = r;
        break;
      }
    }
    return {
      category: 7,
      categoryName: 'Four of a Kind',
      score: packScore(7, q, kicker),
      label: `Four of a Kind, ${rankPlural(q)}`,
    };
  }

  // 3. Full House
  if (trips.length > 0 && (trips.length >= 2 || pairs.length > 0)) {
    const t = trips[0];
    const p = trips.length >= 2 ? trips[1] : pairs[0];
    return {
      category: 6,
      categoryName: 'Full House',
      score: packScore(6, t, p),
      label: `Full House, ${rankPlural(t)} full of ${rankPlural(p)}`,
    };
  }

  // 4. Flush
  if (flushSuit !== -1) {
    const fMask = suitMasks[flushSuit];
    const top5 = [];
    for (let r = 14; r >= 2 && top5.length < 5; r--) {
      if (fMask & (1 << r)) top5.push(r);
    }
    return {
      category: 5,
      categoryName: 'Flush',
      score: packScore(5, top5[0], top5[1], top5[2], top5[3], top5[4]),
      label: `Flush (${rankName(top5[0])} high)`,
    };
  }

  // 5. Straight
  if (n >= 5) {
    const stHigh = highestStraightFromMask(allRankMask);
    if (stHigh > 0) {
      return {
        category: 4,
        categoryName: 'Straight',
        score: packScore(4, stHigh),
        label: `Straight (${rankName(stHigh)} high)`,
      };
    }
  }

  // 6. Three of a Kind
  if (trips.length > 0) {
    const t = trips[0];
    const k1 = singles[0] || 0;
    const k2 = singles[1] || 0;
    return {
      category: 3,
      categoryName: 'Three of a Kind',
      score: packScore(3, t, k1, k2),
      label: `Three of a Kind, ${rankPlural(t)}`,
    };
  }

  // 7. Two Pair
  if (pairs.length >= 2) {
    const p1 = pairs[0];
    const p2 = pairs[1];
    let kicker = singles[0] || 0;
    if (pairs.length >= 3 && pairs[2] > kicker) kicker = pairs[2];
    return {
      category: 2,
      categoryName: 'Two Pair',
      score: packScore(2, p1, p2, kicker),
      label: `Two Pair, ${rankPlural(p1)} & ${rankPlural(p2)}`,
    };
  }

  // 8. One Pair
  if (pairs.length === 1) {
    const p = pairs[0];
    return {
      category: 1,
      categoryName: 'One Pair',
      score: packScore(1, p, singles[0] || 0, singles[1] || 0, singles[2] || 0),
      label: `Pair of ${rankPlural(p)}`,
    };
  }

  // 9. High Card
  return {
    category: 0,
    categoryName: 'High Card',
    score: packScore(0, singles[0] || 0, singles[1] || 0, singles[2] || 0, singles[3] || 0, singles[4] || 0),
    label: `${rankName(singles[0] || 0)} High`,
  };
}

/**
 * Fast numeric-only score for Monte Carlo loops (avoids string allocations).
 */
export function evaluateHandScore(cardIds) {
  return evaluateHand(cardIds).score;
}

function rankName(val) {
  const map = {
    14: 'Ace', 13: 'King', 12: 'Queen', 11: 'Jack', 10: 'Ten',
    9: 'Nine', 8: 'Eight', 7: 'Seven', 6: 'Six', 5: 'Five',
    4: 'Four', 3: 'Three', 2: 'Two',
  };
  return map[val] || String(val);
}

function rankPlural(val) {
  if (val === 6) return 'Sixes';
  return `${rankName(val)}s`;
}

export function describeStartingHand(hero) {
  if (hero.length < 2) return null;
  const c1 = parseCard(hero[0]);
  const c2 = parseCard(hero[1]);
  if (!c1 || !c2) return null;
  const [hi, lo] = c1.value >= c2.value ? [c1, c2] : [c2, c1];
  if (hi.value === lo.value) return `${hi.rank}${lo.rank} (Pocket ${rankPlural(hi.value)})`;
  return `${hi.rank}${lo.rank}${hi.suit === lo.suit ? 's (Suited)' : 'o (Offsuit)'}`;
}

