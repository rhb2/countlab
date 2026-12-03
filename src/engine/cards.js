/**
 * Shared playing-card primitives for Blackjack and Texas Hold'em.
 */

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
export const RANK_DISPLAY = {
  '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
  'T': '10', 'J': 'J', 'Q': 'Q', 'K': 'K', 'A': 'A',
};

export const RANK_VALUE = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14,
};

export const SUITS = ['s', 'h', 'd', 'c'];
export const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const SUIT_NAME = { s: 'Spades', h: 'Hearts', d: 'Diamonds', c: 'Clubs' };

/**
 * Create a canonical 52-card deck array ordered by suit (s, h, d, c) and rank (A down to 2 or 2 up to A).
 */
export function createStandardDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(`${rank}${suit}`);
    }
  }
  return deck;
}

export const FULL_DECK = Object.freeze(createStandardDeck());

export function parseCard(cardId) {
  if (!cardId || cardId.length !== 2) return null;
  const rank = cardId[0];
  const suit = cardId[1];
  if (!RANK_VALUE[rank] || !SUIT_SYMBOL[suit]) return null;
  return {
    id: cardId,
    rank,
    suit,
    value: RANK_VALUE[rank],
    displayRank: RANK_DISPLAY[rank],
    symbol: SUIT_SYMBOL[suit],
  };
}

export function formatCard(cardId) {
  const c = parseCard(cardId);
  return c ? `${c.displayRank}${c.symbol}` : cardId;
}

export function shuffle(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

