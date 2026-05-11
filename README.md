# Blackjack Advisor

A mobile-first web app that computes exact expected values (EV) for blackjack decisions using remaining deck composition.

## Features

- **Exact EV calculation** — recursive computation from the actual remaining deck, not a lookup table
- **All 4 actions** — Stand, Hit, Double, Split with color-coded EV bars
- **Deck tracking** — inputs cards to refine deck composition across hands
- **Continuous shuffle mode** — for online casinos that reshuffle after every hand
- **Configurable rules** — dealer hits soft 17, number of decks, double/split toggles

## Setup

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` on your phone or browser.

## How to Use

1. Enter your 2+ cards (type: `A`, `K`, `7`, `10`, etc.)
2. Enter dealer's upcard
3. Tap **Analyze** to compute recommendation
4. Tap **Next Hand →** to track the next hand (deck persists)
5. Use **⚙ Settings** to toggle rules (CSM, dealer H17, etc.)

## Build

```bash
npm run build
```
