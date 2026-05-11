// Card ranks. '10', 'J', 'Q', 'K' all have value 10. 'A' is 1 or 11.
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// Cards per rank in a single deck (4 suits)
const SINGLE_DECK_COUNT: Record<Rank, number> = {
  A: 4, '2': 4, '3': 4, '4': 4, '5': 4,
  '6': 4, '7': 4, '8': 4, '9': 4, '10': 4,
  J: 4, Q: 4, K: 4,
};

export type DeckState = Record<Rank, number>;

export function buildDeck(numDecks: number): DeckState {
  const deck: DeckState = {} as DeckState;
  for (const rank of RANKS) {
    deck[rank] = SINGLE_DECK_COUNT[rank] * numDecks;
  }
  return deck;
}

export function deckTotal(deck: DeckState): number {
  return RANKS.reduce((sum, r) => sum + deck[r], 0);
}

export function removeCard(deck: DeckState, rank: Rank): DeckState | null {
  if (deck[rank] <= 0) return null;
  return { ...deck, [rank]: deck[rank] - 1 };
}

export function cardValue(rank: Rank): number {
  if (rank === 'A') return 11; // handled as soft in hand eval
  if (['J', 'Q', 'K'].includes(rank)) return 10;
  return parseInt(rank);
}

// Groups for EV calculation — 10/J/Q/K are equivalent
export type ValueGroup = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export function rankToValue(rank: Rank): ValueGroup {
  if (rank === 'A') return 1;
  const v = cardValue(rank);
  return v as ValueGroup;
}

export function countByValue(deck: DeckState): Record<ValueGroup, number> {
  const counts: Record<number, number> = {};
  for (const rank of RANKS) {
    const v = rankToValue(rank);
    counts[v] = (counts[v] ?? 0) + deck[rank];
  }
  return counts as Record<ValueGroup, number>;
}
