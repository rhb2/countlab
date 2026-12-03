# CountLab — Educational Card Counting & Probability Trainer

**Live Demo:** https://closeuplab.com/cards/

CountLab is a zero-build, 100% client-side educational web app for learning card counting, deck composition, combinatorics, and probability across **Blackjack** and **Texas Hold'em Poker**.

> **Educational Scope:** Designed for self-study, home games, and play-money practice. Electronic devices are prohibited at casino tables, and real-money online poker rooms prohibit Real-Time Assistance (RTA).

## Quick Start

Serve the workspace with Python's built-in HTTP server (no Node.js or build step required):

```bash
cd /home/robert/ws/poker
python3 -m http.server 8765
```

Then open:
- **App:** `http://127.0.0.1:8765/`
- **Math Engine Unit Tests:** `http://127.0.0.1:8765/tests/engine.test.html`

## Modules & Features

### 1. Blackjack Card Counting
- **Live Companion**: 13-rank keypad + keyboard entry (`2`–`9`, `0`/`T`, `J`, `Q`, `K`, `A`, `Tab` target switch, `N` next hand, `Backspace`/`Z` undo, `Shift+R` reset).
- **Live Hit / Stand Advisor**: Recommends Hit, Stand, Double Down, Split, or Surrender combining complete multi-deck Basic Strategy (S17/H17, DAS, Late Surrender) + Illustrious 18 & Fab 4 True-Count deviations + exact remaining-shoe Bust/Hit probabilities.
- **4 Pluggable Systems**: Hi-Lo, KO (Knock-Out unbalanced), Hi-Opt I, and Omega II — switching systems recalculates your entire current shoe live.
- **Deck Estimation Modes**: Exact, Half-Deck, and Full-Deck remaining rounding.
- **Deck Richness & Illustrious 18**: Live Low/Neutral/High composition shift vs. fresh shoe baseline, exact 10-value % vs. the 33.33% Insurance threshold, and triggered Illustrious 18 deviations.
- **Practice Drills**: Flashcard Cadence Trainer (with cancellation-pair hints), True Count Conversion Sprint (visual discard tray), and Full-Deck Zero-Sum Countdown.

### 2. Texas Hold'em Card & Outs Tracking
- **Live Companion**: Interactive 4×13 deck matrix (with 4-color deck toggle), Hero / Board / Dead card slots, and two-key keyboard entry (`As`, `Kh`, `Td`, `7c`).
- **Strictly Deduplicated Outs**: Automatically evaluates every unseen card once, highlights combo outs (e.g., Straight Flush cards counted once rather than twice), and flags dirty/board-pairing outs.
- **Exact Combinatorics vs. Rule of 2 & 4**: Compares exact next-card and Flop-to-River hypergeometric probabilities against mental shortcuts.
- **Blockers & Pot Odds + Web Worker Equity**: Card-removal combo insights plus off-main-thread Monte Carlo / exact River equity against selectable villain ranges.
- **Practice Drills**: Count the Outs Challenge, Pot Odds Call/Fold Snap Quiz (10s shot clock), and Blocker Detective.

### 3. Live "Show the Math" Drawer
Every screen includes a collapsible bottom formula drawer displaying the exact live numbers plugged into each underlying formula.

