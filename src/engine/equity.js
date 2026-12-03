/**
 * Pure Texas Hold'em Range Equity engine (Exact River enumeration + Monte Carlo simulation).
 * Used inside equityWorker.js and directly testable in unit tests.
 */

import { FULL_DECK, RANK_VALUE } from './cards.js';
import { evaluateHandScore } from './handEvaluator.js';

export function matchesVillainRange(c1, c2, rangeId) {
  if (rangeId === 'random') return true;
  const v1 = RANK_VALUE[c1[0]];
  const v2 = RANK_VALUE[c2[0]];
  const hi = Math.max(v1, v2);
  const lo = Math.min(v1, v2);
  const suited = c1[1] === c2[1];
  const pair = hi === lo;

  if (rangeId === 'pairs') return pair;
  if (rangeId === 'broadway') return hi >= 10 && lo >= 10;

  if (rangeId === 'tight10') {
    if (pair && hi >= 7) return true;
    if (suited && hi === 14 && lo >= 10) return true;
    if (suited && hi === 13 && lo >= 11) return true;
    if (suited && hi === 12 && lo === 11) return true;
    if (!suited && hi === 14 && lo >= 11) return true;
    if (!suited && hi === 13 && lo === 12) return true;
    return false;
  }

  if (rangeId === 'top20') {
    if (pair && hi >= 5) return true;
    if (suited && hi === 14 && lo >= 7) return true;
    if (suited && hi === 13 && lo >= 9) return true;
    if (suited && hi === 12 && lo >= 10) return true;
    if (suited && hi === 11 && lo === 10) return true;
    if (suited && hi === 10 && lo === 9) return true;
    if (!suited && hi === 14 && lo >= 10) return true;
    if (!suited && hi === 13 && lo >= 11) return true;
    if (!suited && hi === 12 && lo === 11) return true;
    return false;
  }

  return true;
}

export function buildValidVillainCombos(unseen, rangeId) {
  const combos = [];
  const n = unseen.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (matchesVillainRange(unseen[i], unseen[j], rangeId)) {
        combos.push([i, j]);
      }
    }
  }
  return combos;
}

export function runEquitySimulation({ hero, board = [], dead = [], rangeId = 'random', trials = 6000 }) {
  if (!hero || hero.length < 2) {
    return { ready: false };
  }

  const used = new Set([...hero, ...board, ...dead]);
  const unseen = FULL_DECK.filter((c) => !used.has(c));
  const cardsNeeded = 5 - board.length;
  const villainCombos = buildValidVillainCombos(unseen, rangeId);

  if (villainCombos.length === 0 || unseen.length < 2 + cardsNeeded) {
    return {
      ready: true,
      exact: cardsNeeded === 0,
      winPct: 0,
      tiePct: 0,
      equityPct: 0,
      trials: 0,
      combosCount: 0,
    };
  }

  let wins = 0;
  let ties = 0;
  let completed = 0;

  if (cardsNeeded === 0) {
    const heroScore = evaluateHandScore([...hero, ...board]);
    for (let k = 0; k < villainCombos.length; k++) {
      const [i, j] = villainCombos[k];
      const vScore = evaluateHandScore([unseen[i], unseen[j], ...board]);
      if (heroScore > vScore) wins++;
      else if (heroScore === vScore) ties++;
      completed++;
    }
  } else {
    const numCombos = villainCombos.length;
    const unseenLen = unseen.length;
    const pool = new Array(unseenLen);

    for (let t = 0; t < trials; t++) {
      const [vi, vj] = villainCombos[(Math.random() * numCombos) | 0];
      const v1 = unseen[vi];
      const v2 = unseen[vj];

      let m = 0;
      for (let idx = 0; idx < unseenLen; idx++) {
        if (idx !== vi && idx !== vj) pool[m++] = unseen[idx];
      }

      const runout = board.slice();
      for (let c = 0; c < cardsNeeded; c++) {
        const pick = c + ((Math.random() * (m - c)) | 0);
        const tmp = pool[c];
        pool[c] = pool[pick];
        pool[pick] = tmp;
        runout.push(pool[c]);
      }

      const hScore = evaluateHandScore([hero[0], hero[1], ...runout]);
      const vScore = evaluateHandScore([v1, v2, ...runout]);
      if (hScore > vScore) wins++;
      else if (hScore === vScore) ties++;
      completed++;
    }
  }

  const winPct = completed > 0 ? (wins / completed) * 100 : 0;
  const tiePct = completed > 0 ? (ties / completed) * 100 : 0;
  const equityPct = winPct + tiePct * 0.5;

  return {
    ready: true,
    exact: cardsNeeded === 0,
    winPct,
    tiePct,
    equityPct,
    trials: completed,
    combosCount: villainCombos.length,
  };
}
