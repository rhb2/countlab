/**
 * CountLab Main Application Controller
 */

import { RANKS, SUITS } from './engine/cards.js';
import { store } from './state/store.js';
import { renderBlackjackView, getBlackjackMathCards } from './ui/blackjackView.js';
import { renderPokerView, getPokerMathCards } from './ui/pokerView.js';
import { renderDrillsView, cleanupDrillTimers } from './ui/drillsView.js';

const workspaceEl = document.getElementById('workspace');
const mathDrawerEl = document.getElementById('math-drawer');
const mathSummaryEl = document.getElementById('math-drawer-summary');
const mathBodyEl = document.getElementById('math-drawer-body');
const disclaimerEl = document.getElementById('disclaimer-bar');
const modalShortcuts = document.getElementById('modal-shortcuts');

function applyGlobalAttributes() {
  const s = store.getState();
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.dataset.fourColor = String(s.fourColor);

  document.getElementById('theme-icon').textContent = s.theme === 'dark' ? '☀' : '☾';
  document.getElementById('btn-four-color').classList.toggle('active', s.fourColor);
  disclaimerEl.classList.toggle('hidden', s.disclaimerDismissed);

  document.getElementById('nav-game-blackjack').classList.toggle('active', s.game === 'blackjack');
  document.getElementById('nav-game-poker').classList.toggle('active', s.game === 'poker');
  document.getElementById('nav-mode-live').classList.toggle('active', s.mode === 'live');
  document.getElementById('nav-mode-drill').classList.toggle('active', s.mode === 'drill');
}

function renderMathDrawer() {
  const s = store.getState();
  const data = s.game === 'blackjack' ? getBlackjackMathCards() : getPokerMathCards();
  mathSummaryEl.textContent = data.summary;
  mathBodyEl.innerHTML = data.cards
    .map(
      (c) => `
      <div class="formula-card">
        <h4>${c.title}</h4>
        <div class="formula-eq">${c.eq}</div>
        <div class="formula-note">${c.note}</div>
      </div>
    `
    )
    .join('');
}

function render() {
  applyGlobalAttributes();
  const s = store.getState();

  if (s.mode === 'drill') {
    renderDrillsView(workspaceEl, render);
  } else if (s.game === 'blackjack') {
    cleanupDrillTimers();
    renderBlackjackView(workspaceEl);
  } else {
    cleanupDrillTimers();
    renderPokerView(workspaceEl, render);
  }

  renderMathDrawer();
}

// Top navigation & controls
document.getElementById('nav-game-blackjack').addEventListener('click', () => {
  cleanupDrillTimers();
  store.update((s) => { s.game = 'blackjack'; });
});

document.getElementById('nav-game-poker').addEventListener('click', () => {
  cleanupDrillTimers();
  store.update((s) => { s.game = 'poker'; });
});

document.getElementById('nav-mode-live').addEventListener('click', () => {
  cleanupDrillTimers();
  store.update((s) => { s.mode = 'live'; });
});

document.getElementById('nav-mode-drill').addEventListener('click', () => {
  store.update((s) => { s.mode = 'drill'; });
});

document.getElementById('btn-four-color').addEventListener('click', () => {
  store.update((s) => { s.fourColor = !s.fourColor; });
});

document.getElementById('btn-theme').addEventListener('click', () => {
  store.update((s) => { s.theme = s.theme === 'dark' ? 'light' : 'dark'; });
});

document.getElementById('btn-dismiss-disclaimer').addEventListener('click', () => {
  store.update((s) => { s.disclaimerDismissed = true; });
});

document.getElementById('btn-toggle-math').addEventListener('click', () => {
  const collapsed = mathDrawerEl.classList.toggle('collapsed');
  document.getElementById('btn-toggle-math').setAttribute('aria-expanded', String(!collapsed));
});

document.getElementById('btn-shortcuts').addEventListener('click', () => {
  modalShortcuts.classList.remove('hidden');
});
document.getElementById('btn-close-shortcuts').addEventListener('click', () => {
  modalShortcuts.classList.add('hidden');
});
modalShortcuts.addEventListener('click', (e) => {
  if (e.target === modalShortcuts) modalShortcuts.classList.add('hidden');
});

// Global keyboard shortcuts (Live Companion modes only; ignored inside form inputs)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    modalShortcuts.classList.add('hidden');
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  const s = store.getState();
  if (s.mode !== 'live') return;

  if (s.game === 'blackjack') {
    if (e.shiftKey && e.key.toUpperCase() === 'R') {
      e.preventDefault();
      store.bjResetShoe();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const order = ['dealer', 'player', 'shoe'];
      const next = order[(order.indexOf(s.bj.inputTarget) + 1) % order.length];
      store.update((st) => { st.bj.inputTarget = next; });
      return;
    }
    if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      store.bjNextHand();
      return;
    }
    if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') {
      e.preventDefault();
      store.bjUndo();
      return;
    }
    const upper = e.key === '0' ? 'T' : e.key.toUpperCase();
    if (RANKS.includes(upper)) {
      e.preventDefault();
      store.bjAddCard(upper);
    }
  } else if (s.game === 'poker') {
    if (e.shiftKey && e.key.toUpperCase() === 'R') {
      e.preventDefault();
      store.pokerClearHand();
      store.pokerKeyBuffer = '';
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const order = ['hero', 'board', 'dead'];
      const next = order[(order.indexOf(s.poker.activeSlot) + 1) % order.length];
      store.update((st) => { st.poker.activeSlot = next; });
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      store.pokerKeyBuffer = '';
      store.pokerRemoveLast();
      return;
    }

    const k = e.key;
    const upper = k === '0' ? 'T' : k.toUpperCase();
    const lower = k.toLowerCase();

    if (!store.pokerKeyBuffer && RANKS.includes(upper)) {
      store.pokerKeyBuffer = upper;
    } else if (store.pokerKeyBuffer && SUITS.includes(lower)) {
      const cardId = `${store.pokerKeyBuffer}${lower}`;
      store.pokerKeyBuffer = '';
      store.pokerToggleCard(cardId);
    } else if (RANKS.includes(upper)) {
      store.pokerKeyBuffer = upper;
    } else {
      store.pokerKeyBuffer = '';
    }
  }
});

store.subscribe(render);
render();

