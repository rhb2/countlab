/**
 * Blackjack Live Hand Advisor ("Should I Hit?")
 * Combines complete multi-deck Basic Strategy (Hard, Soft, Pairs, Surrender, S17/H17, DAS),
 * Illustrious 18 + Fab 4 True-Count deviations, and exact remaining-shoe Bust/Hit probabilities.
 */

import { RANKS, RANK_DISPLAY } from './cards.js';

export function rankBlackjackValue(rank) {
  if (rank === 'A') return 11;
  if (rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank) || 0;
}

/**
 * Evaluate a Blackjack hand of 1+ rank strings (e.g. ['A', '6'], ['T', '6'], ['5', '4', '7']).
 */
export function evaluateBlackjackHand(ranks) {
  if (!ranks || ranks.length === 0) {
    return {
      ranks: [],
      total: 0,
      isSoft: false,
      isPair: false,
      pairValue: null,
      isBlackjack: false,
      isBust: false,
      label: 'No cards',
    };
  }

  let total = 0;
  let acesAs11 = 0;
  for (const r of ranks) {
    if (r === 'A') {
      total += 11;
      acesAs11 += 1;
    } else {
      total += rankBlackjackValue(r);
    }
  }

  while (total > 21 && acesAs11 > 0) {
    total -= 10;
    acesAs11 -= 1;
  }

  const isSoft = acesAs11 > 0 && total <= 21;
  const isBust = total > 21;
  const isBlackjack = ranks.length === 2 && total === 21;
  const v0 = ranks.length === 2 ? rankBlackjackValue(ranks[0]) : null;
  const v1 = ranks.length === 2 ? rankBlackjackValue(ranks[1]) : null;
  const isPair = ranks.length === 2 && v0 === v1;

  let label;
  if (isBlackjack) label = 'Blackjack (21)!';
  else if (isBust) label = `Bust (${total})`;
  else if (isSoft) label = `Soft ${total}`;
  else label = `Hard ${total}`;

  return {
    ranks,
    total,
    isSoft,
    isPair,
    pairValue: isPair ? v0 : null,
    isBlackjack,
    isBust,
    label,
  };
}

/**
 * Compute exact single-card Hit outcome probabilities using the live remaining cards in the shoe.
 */
export function computeHitOutcomes(playerRanks, remainingByRank, cardsRemaining) {
  if (!playerRanks || playerRanks.length === 0 || cardsRemaining <= 0) {
    return {
      bustCards: 0,
      bustPct: 0,
      make17to21Cards: 0,
      make17to21Pct: 0,
      make21Cards: 0,
      make21Pct: 0,
      safeUnder17Cards: 0,
      safeUnder17Pct: 0,
      cardsRemaining: 0,
    };
  }

  let bustCards = 0;
  let make17to21Cards = 0;
  let make21Cards = 0;
  let safeUnder17Cards = 0;

  for (const r of RANKS) {
    const count = remainingByRank[r] || 0;
    if (count <= 0) continue;
    const next = evaluateBlackjackHand([...playerRanks, r]);
    if (next.isBust) {
      bustCards += count;
    } else if (next.total === 21) {
      make21Cards += count;
      make17to21Cards += count;
    } else if (next.total >= 17) {
      make17to21Cards += count;
    } else {
      safeUnder17Cards += count;
    }
  }

  return {
    bustCards,
    bustPct: (bustCards / cardsRemaining) * 100,
    make17to21Cards,
    make17to21Pct: (make17to21Cards / cardsRemaining) * 100,
    make21Cards,
    make21Pct: (make21Cards / cardsRemaining) * 100,
    safeUnder17Cards,
    safeUnder17Pct: (safeUnder17Cards / cardsRemaining) * 100,
    cardsRemaining,
  };
}

/**
 * Standard multi-deck Basic Strategy action codes:
 *   H  = Hit
 *   S  = Stand
 *   Dh = Double if allowed (2 cards), else Hit
 *   Ds = Double if allowed (2 cards), else Stand
 *   P  = Split
 *   Rh = Surrender if allowed (2 cards), else Hit
 */
function getBasicStrategyCode(hand, dealerVal, rules) {
  const { s17 = true, das = true, surrender = false } = rules || {};
  const canSplit = hand.isPair && hand.ranks.length === 2;
  const canDouble = hand.ranks.length === 2;
  const canSurrender = surrender && hand.ranks.length === 2;

  // 1. Late Surrender (when enabled & 2 cards)
  if (canSurrender && !hand.isSoft) {
    if (hand.total === 16 && !hand.isPair && (dealerVal === 9 || dealerVal === 10 || dealerVal === 11)) {
      return { code: 'Rh', reason: `Hard 16 vs. Dealer ${dealerLabel(dealerVal)} loses over 50% of the time; Late Surrender saves expected value compared to playing it out.` };
    }
    if (hand.total === 15 && (dealerVal === 10 || (!s17 && dealerVal === 11))) {
      return { code: 'Rh', reason: `Hard 15 vs. Dealer ${dealerLabel(dealerVal)} is a heavy underdog; Late Surrender caps your loss at 0.5 units.` };
    }
    if (!s17 && hand.total === 17 && dealerVal === 11) {
      return { code: 'Rh', reason: 'Under H17 rules, Hard 17 vs. Dealer Ace is slightly better surrendered than stood.' };
    }
  }

  // 2. Pair Splitting
  if (canSplit) {
    const pv = hand.pairValue;
    if (pv === 11) return { code: 'P', reason: 'Always split Aces: two hands starting with 11 are dramatically stronger than a single Soft 12.' };
    if (pv === 8) return { code: 'P', reason: 'Always split 8s: escaping Hard 16 (the worst starting hand) to play two hands starting from 8 improves EV.' };
    if (pv === 9 && dealerVal !== 7 && dealerVal !== 10 && dealerVal !== 11) {
      return { code: 'P', reason: `Split 9s vs. Dealer ${dealerLabel(dealerVal)} to press your advantage against a vulnerable dealer upcard (stand vs. 7, 10, A).` };
    }
    if (pv === 7 && dealerVal <= 7) {
      return { code: 'P', reason: `Split 7s vs. Dealer ${dealerLabel(dealerVal)} instead of playing a weak Hard 14.` };
    }
    if (pv === 6 && (dealerVal >= 3 && dealerVal <= 6 || (das && dealerVal === 2))) {
      return { code: 'P', reason: `Split 6s vs. Dealer ${dealerLabel(dealerVal)} to capitalize on dealer bust frequency.` };
    }
    if (pv === 4 && das && (dealerVal === 5 || dealerVal === 6)) {
      return { code: 'P', reason: `With Double After Split (DAS) allowed, splitting 4s against Dealer ${dealerLabel(dealerVal)} maximizes value.` };
    }
    if ((pv === 2 || pv === 3) && (dealerVal >= 4 && dealerVal <= 7 || (das && dealerVal <= 3))) {
      return { code: 'P', reason: `Split ${pv}s vs. Dealer ${dealerLabel(dealerVal)} to build two profitable hands against a weak/medium upcard.` };
    }
  }

  // 3. Soft Totals (hand has Ace counted as 11)
  if (hand.isSoft) {
    const t = hand.total;
    if (t >= 20) return { code: 'S', reason: `Soft ${t} is a premium pat hand — always Stand.` };
    if (t === 19) {
      if (!s17 && dealerVal === 6 && canDouble) {
        return { code: 'Ds', reason: 'On H17 tables, Soft 19 vs. Dealer 6 has a narrow Double Down edge; otherwise Stand.' };
      }
      return { code: 'S', reason: 'Soft 19 is already strong — Stand and let the dealer draw.' };
    }
    if (t === 18) {
      if (dealerVal >= 3 && dealerVal <= 6) {
        return { code: 'Ds', reason: `Soft 18 vs. Dealer ${dealerLabel(dealerVal)}: Double Down to press your edge against a bust-prone dealer (Stand if doubling is unavailable).` };
      }
      if (!s17 && dealerVal === 2) {
        return { code: 'Ds', reason: 'On H17 tables, Double Soft 18 vs. Dealer 2 (Stand if 3+ cards).' };
      }
      if (dealerVal === 2 || dealerVal === 7 || dealerVal === 8) {
        return { code: 'S', reason: `Soft 18 vs. Dealer ${dealerLabel(dealerVal)} is strong enough to Stand.` };
      }
      return { code: 'H', reason: `Soft 18 is an underdog vs. Dealer ${dealerLabel(dealerVal)} — Hit aggressively since you cannot bust on one card.` };
    }
    if (t === 17) {
      if (dealerVal >= 3 && dealerVal <= 6) {
        return { code: 'Dh', reason: `Soft 17 vs. Dealer ${dealerLabel(dealerVal)}: Double Down (or Hit on 3+ cards) — free shot to improve with 0% bust risk.` };
      }
      return { code: 'H', reason: `Never stand on Soft 17 — you have 0% one-card bust risk and need to improve vs. Dealer ${dealerLabel(dealerVal)}.` };
    }
    if (t === 15 || t === 16) {
      if (dealerVal >= 4 && dealerVal <= 6) return { code: 'Dh', reason: `Soft ${t} vs. Dealer ${dealerLabel(dealerVal)}: Double (else Hit) against the dealer's weakest bust cards.` };
      return { code: 'H', reason: `Hit Soft ${t} — zero risk of busting on the next card.` };
    }
    if (t === 13 || t === 14) {
      if (dealerVal === 5 || dealerVal === 6) return { code: 'Dh', reason: `Soft ${t} vs. Dealer ${dealerLabel(dealerVal)}: Double (else Hit) against dealer 5 or 6.` };
      return { code: 'H', reason: `Hit Soft ${t} — you cannot bust on one card.` };
    }
    return { code: 'H', reason: 'Hit low Soft total — zero bust risk.' };
  }

  // 4. Hard Totals
  const t = hand.total;
  if (t >= 17) {
    return { code: 'S', reason: `Hard ${t} is a pat hand — hitting carries extreme bust risk, so always Stand.` };
  }
  if (t >= 13 && t <= 16) {
    if (dealerVal >= 2 && dealerVal <= 6) {
      return { code: 'S', reason: `Stand on stiff Hard ${t} vs. Dealer ${dealerLabel(dealerVal)}: let the dealer draw and risk busting.` };
    }
    return { code: 'H', reason: `Dealer ${dealerLabel(dealerVal)} is too strong to hope for a bust — Hit Hard ${t} despite the bust risk (standing loses even more).` };
  }
  if (t === 12) {
    if (dealerVal >= 4 && dealerVal <= 6) {
      return { code: 'S', reason: `Stand on Hard 12 vs. Dealer ${dealerLabel(dealerVal)}: dealer 4–6 busts often enough that avoiding a 10-bust wins.` };
    }
    return { code: 'H', reason: `Hit Hard 12 vs. Dealer ${dealerLabel(dealerVal)}: only 10-value cards bust you (~31% in a fresh shoe), while hitting beats standing.` };
  }
  if (t === 11) {
    if (dealerVal === 11 && s17) {
      return { code: 'H', reason: 'On S17 multi-deck games, Basic Strategy Hits 11 vs. Ace (though it flips to Double at True Count ≥ +1!).' };
    }
    return { code: 'Dh', reason: `Hard 11 vs. Dealer ${dealerLabel(dealerVal)}: prime Double Down spot (Hit if 3+ cards).` };
  }
  if (t === 10) {
    if (dealerVal <= 9) return { code: 'Dh', reason: `Hard 10 vs. Dealer ${dealerLabel(dealerVal)}: strong Double Down opportunity (Hit if 3+ cards).` };
    return { code: 'H', reason: `Hit Hard 10 vs. strong Dealer ${dealerLabel(dealerVal)} (flips to Double at TC ≥ +4).` };
  }
  if (t === 9) {
    if (dealerVal >= 3 && dealerVal <= 6) return { code: 'Dh', reason: `Hard 9 vs. Dealer ${dealerLabel(dealerVal)}: Double Down against a weak dealer upcard.` };
    return { code: 'H', reason: `Hit Hard 9 vs. Dealer ${dealerLabel(dealerVal)} — zero risk of busting.` };
  }

  return { code: 'H', reason: `Hard ${t} cannot bust on one card — always Hit.` };
}

/**
 * Check if the live Hi-Lo equivalent True Count triggers an Illustrious 18 / Fab 4 deviation
 * for this exact Player Hand vs. Dealer Upcard.
 */
function checkCountDeviation(hand, dealerVal, tc, rules) {
  const canDouble = hand.ranks.length === 2;
  const canSplit = hand.isPair && hand.ranks.length === 2;
  const canSurrender = Boolean(rules?.surrender) && hand.ranks.length === 2;
  const s17 = rules?.s17 !== false;

  // Pair of 10s splits (Illustrious 18)
  if (canSplit && hand.pairValue === 10) {
    if (dealerVal === 5 && tc >= 5) {
      return { code: 'P', threshold: 'TC ≥ +5', reason: 'Illustrious 18 Deviation: At TC ≥ +5, the shoe is so rich in 10s/Aces that splitting 20 vs. Dealer 5 outperforms Standing.' };
    }
    if (dealerVal === 6 && tc >= 4) {
      return { code: 'P', threshold: 'TC ≥ +4', reason: 'Illustrious 18 Deviation: At TC ≥ +4, splitting 10s vs. Dealer 6 maximizes profit against a heavily bust-prone dealer.' };
    }
  }

  if (hand.isSoft) return null;

  const t = hand.total;

  // Fab 4 Surrender Deviations (when surrender is enabled)
  if (canSurrender) {
    if (t === 14 && dealerVal === 10 && tc >= 3) {
      return { code: 'Rh', threshold: 'TC ≥ +3', reason: 'Fab 4 Deviation: At TC ≥ +3, Surrendering 14 vs. 10 saves EV because extra 10s make hitting bust too often.' };
    }
    if (t === 15 && dealerVal === 9 && tc >= 2) {
      return { code: 'Rh', threshold: 'TC ≥ +2', reason: 'Fab 4 Deviation: At TC ≥ +2, Surrender 15 vs. 9.' };
    }
    if (t === 15 && dealerVal === 11 && s17 && tc >= 1) {
      return { code: 'Rh', threshold: 'TC ≥ +1', reason: 'Fab 4 Deviation: At TC ≥ +1 on S17, Surrender 15 vs. Ace.' };
    }
    if (t === 15 && dealerVal === 10 && tc < 0) {
      return { code: 'H', threshold: 'TC < 0', reason: 'Fab 4 Deviation: At negative counts (TC < 0), Hit 15 vs. 10 instead of Surrendering because fewer 10s reduce your bust risk.' };
    }
  }

  // Illustrious 18 Hard Deviations
  if (t === 16 && dealerVal === 10 && tc > 0 && !canSurrender) {
    return { code: 'S', threshold: 'TC > 0', reason: 'Illustrious 18 Deviation: At any positive count (TC > 0), Stand on Hard 16 vs. 10 instead of Hitting.' };
  }
  if (t === 16 && dealerVal === 9 && tc >= 5 && !canSurrender) {
    return { code: 'S', threshold: 'TC ≥ +5', reason: 'Illustrious 18 Deviation: At TC ≥ +5, Stand on Hard 16 vs. 9.' };
  }
  if (t === 15 && dealerVal === 10 && tc >= 4 && !canSurrender) {
    return { code: 'S', threshold: 'TC ≥ +4', reason: 'Illustrious 18 Deviation: At TC ≥ +4, the surplus of 10s makes Standing on Hard 15 vs. 10 better than Hitting.' };
  }
  if (t === 10 && dealerVal === 10 && canDouble && tc >= 4) {
    return { code: 'Dh', threshold: 'TC ≥ +4', reason: 'Illustrious 18 Deviation: At TC ≥ +4, Double Hard 10 vs. 10 to press your high-card advantage.' };
  }
  if (t === 10 && dealerVal === 11 && canDouble && tc >= (s17 ? 4 : 3)) {
    return { code: 'Dh', threshold: s17 ? 'TC ≥ +4' : 'TC ≥ +3', reason: `Illustrious 18 Deviation: At TC ≥ +${s17 ? 4 : 3}, Double Hard 10 vs. Dealer Ace.` };
  }
  if (t === 11 && dealerVal === 11 && s17 && canDouble && tc >= 1) {
    return { code: 'Dh', threshold: 'TC ≥ +1', reason: 'Illustrious 18 Deviation: At TC ≥ +1 on S17, Double Hard 11 vs. Dealer Ace instead of Hitting.' };
  }
  if (t === 9 && dealerVal === 2 && canDouble && tc >= 1) {
    return { code: 'Dh', threshold: 'TC ≥ +1', reason: 'Illustrious 18 Deviation: At TC ≥ +1, Double Hard 9 vs. Dealer 2.' };
  }
  if (t === 9 && dealerVal === 7 && canDouble && tc >= 3) {
    return { code: 'Dh', threshold: 'TC ≥ +3', reason: 'Illustrious 18 Deviation: At TC ≥ +3, Double Hard 9 vs. Dealer 7.' };
  }
  if (t === 12 && dealerVal === 3 && tc >= 2) {
    return { code: 'S', threshold: 'TC ≥ +2', reason: 'Illustrious 18 Deviation: At TC ≥ +2, Stand on Hard 12 vs. Dealer 3 instead of Hitting.' };
  }
  if (t === 12 && dealerVal === 2 && tc >= 3) {
    return { code: 'S', threshold: 'TC ≥ +3', reason: 'Illustrious 18 Deviation: At TC ≥ +3, Stand on Hard 12 vs. Dealer 2 instead of Hitting.' };
  }
  if (t === 12 && dealerVal === 4 && tc < 0) {
    return { code: 'H', threshold: 'TC < 0', reason: 'Illustrious 18 Negative-Count Deviation: At TC < 0, Hit Hard 12 vs. 4 because fewer 10s make drawing safer.' };
  }
  if (t === 12 && dealerVal === 5 && tc <= -2) {
    return { code: 'H', threshold: 'TC ≤ -2', reason: 'Illustrious 18 Negative-Count Deviation: At TC ≤ -2, Hit Hard 12 vs. 5.' };
  }
  if (t === 12 && dealerVal === 6 && tc <= -1) {
    return { code: 'H', threshold: 'TC ≤ -1', reason: 'Illustrious 18 Negative-Count Deviation: At TC ≤ -1, Hit Hard 12 vs. 6.' };
  }
  if (t === 13 && dealerVal === 2 && tc <= -1) {
    return { code: 'H', threshold: 'TC ≤ -1', reason: 'Illustrious 18 Negative-Count Deviation: At TC ≤ -1, Hit Hard 13 vs. 2 because of low-card surplus.' };
  }
  if (t === 13 && dealerVal === 3 && tc <= -2) {
    return { code: 'H', threshold: 'TC ≤ -2', reason: 'Illustrious 18 Negative-Count Deviation: At TC ≤ -2, Hit Hard 13 vs. 3.' };
  }

  return null;
}

function resolveAction(code, canDouble, canSurrender) {
  switch (code) {
    case 'H':
      return { action: 'HIT', tone: 'sky', short: 'Hit' };
    case 'S':
      return { action: 'STAND', tone: 'emerald', short: 'Stand' };
    case 'Dh':
      return canDouble
        ? { action: 'DOUBLE DOWN', tone: 'amber', short: 'Double (else Hit)' }
        : { action: 'HIT', tone: 'sky', short: 'Hit (3+ cards)' };
    case 'Ds':
      return canDouble
        ? { action: 'DOUBLE DOWN', tone: 'amber', short: 'Double (else Stand)' }
        : { action: 'STAND', tone: 'emerald', short: 'Stand (3+ cards)' };
    case 'P':
      return { action: 'SPLIT', tone: 'violet', short: 'Split' };
    case 'Rh':
      return canSurrender
        ? { action: 'SURRENDER', tone: 'rose', short: 'Surrender (else Hit)' }
        : { action: 'HIT', tone: 'sky', short: 'Hit' };
    default:
      return { action: 'STAND', tone: 'emerald', short: 'Stand' };
  }
}

function dealerLabel(val) {
  return val === 11 ? 'Ace' : String(val);
}

/**
 * Main Blackjack Hand Advisor entry point.
 */
export function computeBlackjackAdvice({
  playerCards = [],
  dealerUpcard = null,
  bjState,
  rules = { s17: true, das: true, surrender: false },
}) {
  const hand = evaluateBlackjackHand(playerCards);
  const hitOutcomes = computeHitOutcomes(
    playerCards,
    bjState?.remainingByRank || {},
    bjState?.cardsRemaining || 0
  );

  // Terminal states
  if (hand.isBust) {
    return {
      ready: true,
      hand,
      dealerUpcard,
      action: 'BUST',
      tone: 'rose',
      isDeviation: false,
      basicAction: 'BUST',
      reason: `Hand total is ${hand.total} (> 21). Tap "Next Hand" to keep counting into the next round.`,
      hitOutcomes,
      insuranceCallout: null,
    };
  }

  if (hand.isBlackjack) {
    return {
      ready: true,
      hand,
      dealerUpcard,
      action: 'BLACKJACK!',
      tone: 'emerald',
      isDeviation: false,
      basicAction: 'STAND',
      reason: 'Natural 21! Stand automatically (typically pays 3:2 unless dealer also holds Blackjack).',
      hitOutcomes,
      insuranceCallout:
        dealerUpcard === 'A'
          ? {
              recommended: Boolean(bjState?.insuranceProfitable),
              text: bjState?.insuranceProfitable
                ? `Even Money is +EV right now (${bjState.composition.tens.pct.toFixed(1)}% remaining cards are 10-value > 33.3%).`
                : `Decline Even Money (${bjState?.composition?.tens?.pct?.toFixed(1) || '30.8'}% remaining 10s < 33.3% break-even).`,
            }
          : null,
    };
  }

  if (hand.total === 21) {
    return {
      ready: true,
      hand,
      dealerUpcard,
      action: 'STAND',
      tone: 'emerald',
      isDeviation: false,
      basicAction: 'STAND',
      reason: 'You have 21 — always Stand!',
      hitOutcomes,
      insuranceCallout: null,
    };
  }

  if (playerCards.length < 2 || !dealerUpcard) {
    return {
      ready: false,
      hand,
      dealerUpcard,
      action: 'WAITING',
      tone: 'muted',
      isDeviation: false,
      basicAction: null,
      reason: !dealerUpcard
        ? 'Select Dealer Upcard and at least 2 Player cards to get a live Hit / Stand recommendation.'
        : 'Add at least 2 Player cards to get a live Hit / Stand recommendation.',
      hitOutcomes,
      insuranceCallout: null,
    };
  }

  const dealerVal = rankBlackjackValue(dealerUpcard);
  const canDouble = playerCards.length === 2;
  const canSurrender = Boolean(rules?.surrender) && playerCards.length === 2;

  const basic = getBasicStrategyCode(hand, dealerVal, rules);
  const basicResolved = resolveAction(basic.code, canDouble, canSurrender);

  const tc = bjState?.hiLoEquivTC ?? 0;
  const dev = checkCountDeviation(hand, dealerVal, tc, rules);
  const finalResolved = dev ? resolveAction(dev.code, canDouble, canSurrender) : basicResolved;
  const isDeviation = Boolean(dev && finalResolved.action !== basicResolved.action);

  const insuranceCallout =
    dealerUpcard === 'A' && playerCards.length === 2
      ? {
          recommended: Boolean(bjState?.insuranceProfitable),
          text: bjState?.insuranceProfitable
            ? `Insurance Alert: Remaining 10-value density is ${bjState.composition.tens.pct.toFixed(1)}% (> 33.3% break-even) — Taking Insurance is +EV.`
            : `Insurance Alert: Remaining 10-value density is ${bjState?.composition?.tens?.pct?.toFixed(1) || '30.8'}% (< 33.3%) — Decline Insurance.`,
        }
      : null;

  return {
    ready: true,
    hand,
    dealerUpcard,
    dealerDisplay: RANK_DISPLAY[dealerUpcard] || dealerUpcard,
    action: finalResolved.action,
    tone: finalResolved.tone,
    isDeviation,
    deviationThreshold: dev?.threshold || null,
    basicAction: basicResolved.action,
    reason: isDeviation ? dev.reason : basic.reason,
    basicReason: basic.reason,
    hitOutcomes,
    insuranceCallout,
  };
}

