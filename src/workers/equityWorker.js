/**
 * Dedicated Web Worker for Texas Hold'em Monte Carlo & Exact River Range Equity.
 */

import { runEquitySimulation } from '../engine/equity.js';

self.onmessage = (event) => {
  const { requestId, hero, board, dead, rangeId = 'random', trials = 6000 } = event.data;
  const result = runEquitySimulation({ hero, board, dead, rangeId, trials });
  self.postMessage({ requestId, ...result });
};
