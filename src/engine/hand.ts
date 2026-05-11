import type { Rank } from './deck';
import { cardValue } from './deck';

export interface HandResult {
  total: number;   // best total <= 21, or lowest bust total
  soft: boolean;   // true if an ace is counted as 11
  bust: boolean;
}

export function evaluateHand(ranks: Rank[]): HandResult {
  let total = 0;
  let aces = 0;

  for (const r of ranks) {
    if (r === 'A') {
      aces++;
      total += 11;
    } else {
      total += cardValue(r);
    }
  }

  let soft = aces > 0 && total <= 21;

  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }

  soft = aces > 0 && total <= 21;

  return { total, soft, bust: total > 21 };
}

export function handLabel(ranks: Rank[]): string {
  const { total, soft } = evaluateHand(ranks);
  if (ranks.length === 2 && ranks[0] === 'A' && ranks[1] === 'A') return 'Pair of Aces';
  if (ranks.length === 2 && ranks[0] === ranks[1]) return `Pair of ${ranks[0]}s`;
  return soft ? `Soft ${total}` : `Hard ${total}`;
}

export function isPair(ranks: Rank[]): boolean {
  if (ranks.length !== 2) return false;
  const v = (r: Rank) => (['J', 'Q', 'K', '10'].includes(r) ? '10' : r);
  return v(ranks[0]) === v(ranks[1]);
}
