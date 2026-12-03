/**
 * Lightweight reactive client store with localStorage persistence.
 */

const STORAGE_KEY = 'countlab_state_v1';

const DEFAULT_PERSISTED = {
  game: 'blackjack', // 'blackjack' | 'poker'
  mode: 'live',      // 'live' | 'drill'
  theme: 'dark',     // 'dark' | 'light'
  fourColor: true,
  disclaimerDismissed: false,
  bj: {
    decks: 6,
    systemId: 'hilo',
    estimationMode: 'exact',
    penetrationTarget: 75,
    history: [],
    inputTarget: 'player', // 'shoe' | 'dealer' | 'player'
    playerCards: [],
    dealerUpcard: null,
    rules: { s17: true, das: true, surrender: false },
  },
  poker: {
    hero: [],
    board: [],
    dead: [],
    activeSlot: 'hero', // 'hero' | 'board' | 'dead'
    potSize: 100,
    callAmount: 50,
    villainRange: 'random',
  },
  drillStats: {
    blackjack: { correct: 0, total: 0, streak: 0, bestStreak: 0 },
    poker: { correct: 0, total: 0, streak: 0, bestStreak: 0 },
  },
};

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PERSISTED);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PERSISTED,
      ...parsed,
      bj: {
        ...DEFAULT_PERSISTED.bj,
        ...(parsed.bj || {}),
        rules: { ...DEFAULT_PERSISTED.bj.rules, ...(parsed.bj?.rules || {}) },
      },
      poker: { ...DEFAULT_PERSISTED.poker, ...(parsed.poker || {}) },
      drillStats: {
        blackjack: { ...DEFAULT_PERSISTED.drillStats.blackjack, ...(parsed.drillStats?.blackjack || {}) },
        poker: { ...DEFAULT_PERSISTED.drillStats.poker, ...(parsed.drillStats?.poker || {}) },
      },
    };
  } catch {
    return structuredClone(DEFAULT_PERSISTED);
  }
}

class Store {
  constructor() {
    this.state = loadInitialState();
    this.listeners = new Set();
    // Volatile UI state (not persisted)
    this.pokerKeyBuffer = '';
    this.equityResult = null;
    this.equityLoading = false;
  }

  getState() {
    return this.state;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  notify() {
    this.persist();
    for (const fn of this.listeners) fn(this.state);
  }

  update(mutator) {
    mutator(this.state);
    this.notify();
  }

  // --- Blackjack actions ---
  bjAddCard(rank) {
    this.update((s) => {
      const maxPerRank = s.bj.decks * 4;
      const seenCount = s.bj.history.filter((r) => r === rank).length;
      if (seenCount < maxPerRank) {
        s.bj.history.push(rank);
        if (s.bj.inputTarget === 'dealer') {
          s.bj.dealerUpcard = rank;
          // Auto-advance to Player Hand for effortless Dealer -> Player entry
          s.bj.inputTarget = 'player';
        } else if (s.bj.inputTarget === 'player') {
          s.bj.playerCards.push(rank);
        }
      }
    });
  }

  bjUndo() {
    this.update((s) => {
      if (s.bj.history.length > 0) {
        const popped = s.bj.history.pop();
        if (s.bj.playerCards.length > 0 && s.bj.playerCards[s.bj.playerCards.length - 1] === popped) {
          s.bj.playerCards.pop();
        } else if (s.bj.dealerUpcard === popped && s.bj.playerCards.length === 0) {
          s.bj.dealerUpcard = null;
        }
      }
    });
  }

  bjRemoveAt(index) {
    this.update((s) => {
      if (index >= 0 && index < s.bj.history.length) {
        s.bj.history.splice(index, 1);
      }
    });
  }

  bjRemovePlayerCard(index) {
    this.update((s) => {
      if (index >= 0 && index < s.bj.playerCards.length) {
        s.bj.playerCards.splice(index, 1);
      }
    });
  }

  bjClearDealer() {
    this.update((s) => {
      s.bj.dealerUpcard = null;
      s.bj.inputTarget = 'dealer';
    });
  }

  bjNextHand() {
    this.update((s) => {
      s.bj.playerCards = [];
      s.bj.dealerUpcard = null;
      s.bj.inputTarget = 'dealer';
    });
  }

  bjLoadHandExample(dealerUpcard, playerCards, extraLowCards = []) {
    this.update((s) => {
      const toLog = [...extraLowCards, dealerUpcard, ...playerCards];
      for (const r of toLog) {
        const maxPerRank = s.bj.decks * 4;
        const seenCount = s.bj.history.filter((x) => x === r).length;
        if (seenCount < maxPerRank) s.bj.history.push(r);
      }
      s.bj.dealerUpcard = dealerUpcard;
      s.bj.playerCards = [...playerCards];
      s.bj.inputTarget = 'player';
    });
  }

  bjResetShoe() {
    this.update((s) => {
      s.bj.history = [];
      s.bj.playerCards = [];
      s.bj.dealerUpcard = null;
    });
  }

  // --- Poker actions ---
  pokerToggleCard(cardId) {
    this.update((s) => {
      const p = s.poker;
      // If card is already placed anywhere, clicking it removes it
      for (const bucket of ['hero', 'board', 'dead']) {
        const idx = p[bucket].indexOf(cardId);
        if (idx !== -1) {
          p[bucket].splice(idx, 1);
          return;
        }
      }
      // Otherwise insert into active slot (auto-advancing Hero -> Board when full)
      if (p.activeSlot === 'hero') {
        if (p.hero.length < 2) {
          p.hero.push(cardId);
          if (p.hero.length === 2) p.activeSlot = 'board';
        } else if (p.board.length < 5) {
          p.activeSlot = 'board';
          p.board.push(cardId);
        }
      } else if (p.activeSlot === 'board') {
        if (p.board.length < 5) {
          p.board.push(cardId);
        } else {
          p.activeSlot = 'dead';
          p.dead.push(cardId);
        }
      } else {
        p.dead.push(cardId);
      }
    });
  }

  pokerRemoveLast() {
    this.update((s) => {
      const p = s.poker;
      if (p.activeSlot === 'dead' && p.dead.length > 0) p.dead.pop();
      else if (p.board.length > 0) p.board.pop();
      else if (p.hero.length > 0) {
        p.hero.pop();
        p.activeSlot = 'hero';
      } else if (p.dead.length > 0) {
        p.dead.pop();
      }
    });
  }

  pokerClearHand() {
    this.update((s) => {
      s.poker.hero = [];
      s.poker.board = [];
      s.poker.dead = [];
      s.poker.activeSlot = 'hero';
    });
  }

  pokerLoadPreset(hero, board, dead = [], potSize = 120, callAmount = 40) {
    this.update((s) => {
      s.poker.hero = [...hero];
      s.poker.board = [...board];
      s.poker.dead = [...dead];
      s.poker.potSize = potSize;
      s.poker.callAmount = callAmount;
      s.poker.activeSlot = board.length < 5 ? 'board' : 'dead';
    });
  }

  recordDrillResult(game, isCorrect) {
    this.update((s) => {
      const st = s.drillStats[game];
      st.total += 1;
      if (isCorrect) {
        st.correct += 1;
        st.streak += 1;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
      } else {
        st.streak = 0;
      }
    });
  }
}

export const store = new Store();

