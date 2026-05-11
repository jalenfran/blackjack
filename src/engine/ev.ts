import type { DeckState, Rank } from './deck';
import { RANKS, deckTotal } from './deck';
import { evaluateHand } from './hand';

export interface GameRules {
  dealerHitsSoft17: boolean;
}

// Memoization key: dealer total + soft flag + deck fingerprint would be too large,
// so we use dealer total + soft + remaining deck counts as a string key.
// For performance we limit exact EV to when remaining deck <= ~80 cards (2 decks),
// otherwise we use the condensed value-group deck.

// Compute dealer final outcome probabilities from a given state.
// Returns probability distribution over dealer final totals (17-21 + bust).
type DealerOutcomes = { [total: number]: number; bust: number };

const dealerCache = new Map<string, DealerOutcomes>();

function deckKey(deck: DeckState): string {
  return RANKS.map(r => deck[r]).join(',');
}

export function dealerOutcomes(
  dealerHand: Rank[],
  deck: DeckState,
  rules: GameRules
): DealerOutcomes {
  const { total, soft, bust } = evaluateHand(dealerHand);

  if (bust) return { bust: 1, 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };

  const shouldStand =
    total > 17 ||
    (total === 17 && !(rules.dealerHitsSoft17 && soft));

  if (total >= 17 && shouldStand) {
    const result: DealerOutcomes = { bust: 0, 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };
    result[total] = 1;
    return result;
  }

  const key = `${deckKey(deck)}|${total}|${soft ? 1 : 0}|${rules.dealerHitsSoft17 ? 1 : 0}`;
  if (dealerCache.has(key)) return dealerCache.get(key)!;

  const remaining = deckTotal(deck);
  if (remaining === 0) return { bust: 1, 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };

  const outcomes: DealerOutcomes = { bust: 0, 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 };

  for (const rank of RANKS) {
    if (deck[rank] === 0) continue;
    const prob = deck[rank] / remaining;
    const newDeck = { ...deck, [rank]: deck[rank] - 1 };
    const sub = dealerOutcomes([...dealerHand, rank], newDeck, rules);
    for (const k of Object.keys(sub) as unknown as (keyof DealerOutcomes)[]) {
      outcomes[k] = (outcomes[k] ?? 0) + prob * (sub[k] ?? 0);
    }
  }

  dealerCache.set(key, outcomes);
  return outcomes;
}

// Player EV for standing: compare player total against dealer outcomes
export function evStand(playerTotal: number, dOutcomes: DealerOutcomes): number {
  if (playerTotal > 21) return -1; // bust

  let ev = 0;
  ev += (dOutcomes.bust ?? 0) * 1; // dealer busts → player wins
  for (let dt = 17; dt <= 21; dt++) {
    const prob = dOutcomes[dt] ?? 0;
    if (playerTotal > dt) ev += prob * 1;
    else if (playerTotal < dt) ev += prob * -1;
    // tie → 0
  }
  return ev;
}

const hitCache = new Map<string, number>();

// Player EV for hitting: draw one card, then play optimally
export function evHit(
  playerHand: Rank[],
  deck: DeckState,
  dOutcomes: DealerOutcomes,
  rules: GameRules,
  depth: number = 0
): number {
  if (depth > 6) return evStand(evaluateHand(playerHand).total, dOutcomes);

  const remaining = deckTotal(deck);
  if (remaining === 0) return -1;

  const handKey = playerHand.join(',');
  const key = `${handKey}|${deckKey(deck)}|${rules.dealerHitsSoft17 ? 1 : 0}`;
  if (hitCache.has(key)) return hitCache.get(key)!;

  let ev = 0;
  for (const rank of RANKS) {
    if (deck[rank] === 0) continue;
    const prob = deck[rank] / remaining;
    const newHand = [...playerHand, rank];
    const newDeck = { ...deck, [rank]: deck[rank] - 1 };
    const { bust, total } = evaluateHand(newHand);

    if (bust) {
      ev += prob * -1;
    } else if (total === 21) {
      ev += prob * evStand(21, dOutcomes);
    } else {
      // Choose best between stand and hit
      const standEV = evStand(total, dOutcomes);
      const hitEV = evHit(newHand, newDeck, dOutcomes, rules, depth + 1);
      ev += prob * Math.max(standEV, hitEV);
    }
  }

  hitCache.set(key, ev);
  return ev;
}

// EV for doubling down: draw exactly one card, then stand
export function evDouble(
  playerHand: Rank[],
  deck: DeckState,
  dOutcomes: DealerOutcomes
): number {
  const remaining = deckTotal(deck);
  if (remaining === 0) return -2;

  let ev = 0;
  for (const rank of RANKS) {
    if (deck[rank] === 0) continue;
    const prob = deck[rank] / remaining;
    const newHand = [...playerHand, rank];
    const { bust, total } = evaluateHand(newHand);
    // Double: 2x bet, stand after draw
    const outcome = bust ? -1 : evStand(total, dOutcomes);
    ev += prob * outcome * 2;
  }
  return ev;
}

// EV for splitting: approximate by treating each split hand independently
export function evSplit(
  splitRank: Rank,
  deck: DeckState,
  dealerUpcardHand: Rank[],
  rules: GameRules
): number {
  // Remove one card of splitRank from deck (the other card stays)
  const newDeck = { ...deck };
  // Each hand starts with one card of splitRank
  // Simulate one hand: draw one card and play optimally
  const remaining = deckTotal(newDeck);
  if (remaining === 0) return -2;

  // Recompute dealer outcomes from current deck
  const dOutcomes = dealerOutcomes(dealerUpcardHand, newDeck, rules);

  let ev = 0;
  for (const rank of RANKS) {
    if (newDeck[rank] === 0) continue;
    const prob = newDeck[rank] / remaining;
    const hand = [splitRank, rank];
    const { bust, total, soft } = evaluateHand(hand);
    if (bust) {
      ev += prob * -1;
      continue;
    }
    if (total === 21 && !soft) {
      // 21 after split is not a natural blackjack (pays 1:1)
      ev += prob * evStand(21, dOutcomes);
      continue;
    }
    const standEV = evStand(total, dOutcomes);
    const hitEV = evHit(hand, { ...newDeck, [rank]: newDeck[rank] - 1 }, dOutcomes, rules);
    ev += prob * Math.max(standEV, hitEV);
  }

  // Two hands
  return ev * 2;
}

export interface EVResult {
  stand: number;
  hit: number;
  double: number;
  split: number | null;
  recommendation: 'Stand' | 'Hit' | 'Double' | 'Split';
  confidence: number; // how much better is best vs second best (0-1 scale of EV diff)
}

export function clearCaches() {
  dealerCache.clear();
  hitCache.clear();
}

export function computeEV(
  playerHand: Rank[],
  dealerUpcardHand: Rank[], // just the visible upcard in an array
  deck: DeckState,
  rules: GameRules,
  canDouble: boolean = true,
  canSplit: boolean = true
): EVResult {
  const { total, bust } = evaluateHand(playerHand);

  if (bust) {
    return { stand: -1, hit: -1, double: -1, split: null, recommendation: 'Stand', confidence: 1 };
  }

  if (total === 21) {
    return { stand: 1, hit: -1, double: -1, split: null, recommendation: 'Stand', confidence: 1 };
  }

  const dOutcomes = dealerOutcomes(dealerUpcardHand, deck, rules);

  const stand = evStand(total, dOutcomes);
  const hit = evHit(playerHand, deck, dOutcomes, rules);
  const double = canDouble ? evDouble(playerHand, deck, dOutcomes) : -Infinity;

  // Split: only if pair
  let split: number | null = null;
  if (canSplit && playerHand.length === 2) {
    const v = (r: Rank) => (['J', 'Q', 'K', '10'].includes(r) ? '10' : r);
    if (v(playerHand[0]) === v(playerHand[1])) {
      split = evSplit(playerHand[0], deck, dealerUpcardHand, rules);
    }
  }

  const options: { action: EVResult['recommendation']; ev: number }[] = [
    { action: 'Stand', ev: stand },
    { action: 'Hit', ev: hit },
  ];
  if (canDouble) options.push({ action: 'Double', ev: double });
  if (split !== null) options.push({ action: 'Split', ev: split });

  options.sort((a, b) => b.ev - a.ev);
  const best = options[0];
  const second = options[1];
  const confidence = Math.min(1, Math.max(0, (best.ev - second.ev) / 0.5));

  return {
    stand,
    hit,
    double: canDouble ? double : -Infinity,
    split,
    recommendation: best.action,
    confidence,
  };
}
