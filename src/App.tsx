import { useState, useCallback, useMemo } from 'react';
import {
  RANKS, buildDeck, removeCard,
  evaluateHand, handLabel,
  computeEV, clearCaches,
} from './engine';
import type { Rank, DeckState, EVResult, GameRules } from './engine';
import './App.css';

function parseRank(input: string): Rank | null {
  const s = input.trim().toUpperCase();
  if (RANKS.includes(s as Rank)) return s as Rank;
  if (s === '1') return 'A';
  return null;
}

function CardChip({ rank, onRemove }: { rank: Rank; onRemove: () => void }) {
  return (
    <span className="card-chip" onClick={onRemove} title="Click to remove">
      {rank} <span className="remove-x">×</span>
    </span>
  );
}

const haptic = (type: 'light' | 'medium' | 'heavy' = 'light') => {
  if ('vibrate' in navigator) {
    const pattern = type === 'light' ? 10 : type === 'medium' ? 20 : 30;
    navigator.vibrate(pattern);
  }
};

function CardInput({
  label,
  cards,
  onAdd,
  onRemoveLast,
  onRemoveAt,
}: {
  label: string;
  cards: Rank[];
  onAdd: (r: Rank) => void;
  onRemoveLast: () => void;
  onRemoveAt: (i: number) => void;
}) {
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');

  const submit = () => {
    const rank = parseRank(val);
    if (!rank) {
      setErr(`Unknown card "${val}". Use A 2-9 10 J Q K`);
      haptic('light');
      return;
    }
    setErr('');
    setVal('');
    haptic('light');
    onAdd(rank);
  };

  return (
    <div className="card-input-group">
      <div className="card-input-label">{label}</div>
      <div className="card-chips">
        {cards.map((r, i) => (
          <CardChip key={i} rank={r} onRemove={() => onRemoveAt(i)} />
        ))}
        {cards.length === 0 && <span className="no-cards">—</span>}
      </div>
      <div className="card-input-row">
        <input
          className="card-text-input"
          value={val}
          onChange={e => { setVal(e.target.value); setErr(''); }}
          onKeyDown={e => {
            if (e.key === 'Enter') submit();
            if (e.key === 'Backspace' && val === '') onRemoveLast();
          }}
          placeholder="e.g. A, K, 7, 10"
          maxLength={3}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
        />
        <button className="add-btn" onClick={submit}>+</button>
      </div>
      {err && <div className="input-error">{err}</div>}
    </div>
  );
}

function EVBar({ label, ev, isBest }: { label: string; ev: number; isBest: boolean }) {
  const pct = Math.round(((ev + 1) / 2) * 100);
  const color = ev >= 0 ? '#4ade80' : '#f87171';
  return (
    <div className={`ev-bar-row${isBest ? ' ev-best' : ''}`}>
      <div className="ev-bar-label">{label}</div>
      <div className="ev-bar-track">
        <div
          className="ev-bar-fill"
          style={{ width: `${Math.max(2, pct)}%`, background: color }}
        />
      </div>
      <div className="ev-bar-value" style={{ color }}>
        {ev > 0 ? '+' : ''}{(ev * 100).toFixed(1)}%
      </div>
    </div>
  );
}

interface Settings {
  numDecks: number;
  dealerHitsSoft17: boolean;
  canDouble: boolean;
  canSplit: boolean;
  continuousShuffle: boolean;
}

const DEFAULT: Settings = { numDecks: 6, dealerHitsSoft17: true, canDouble: true, canSplit: true, continuousShuffle: false };

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT);
  const [showSettings, setShowSettings] = useState(false);
  const [deck, setDeck] = useState<DeckState>(() => buildDeck(DEFAULT.numDecks));
  const [playerCards, setPlayerCards] = useState<Rank[]>([]);
  const [dealerCards, setDealerCards] = useState<Rank[]>([]);
  const [result, setResult] = useState<EVResult | null>(null);
  const [computing, setComputing] = useState(false);
  const [handsTracked, setHandsTracked] = useState(0);

  const rules: GameRules = { dealerHitsSoft17: settings.dealerHitsSoft17 };

  const consumeCard = useCallback((rank: Rank, d: DeckState): DeckState => {
    return removeCard(d, rank) ?? d;
  }, []);

  const addPlayerCard = (rank: Rank) => {
    setDeck(d => consumeCard(rank, d));
    setPlayerCards(p => [...p, rank]);
    setResult(null);
  };

  const addDealerCard = (rank: Rank) => {
    setDeck(d => consumeCard(rank, d));
    setDealerCards(p => [...p, rank]);
    setResult(null);
  };

  const removePlayerAt = (i: number) => {
    const rank = playerCards[i];
    setDeck(d => ({ ...d, [rank]: d[rank] + 1 }));
    setPlayerCards(p => p.filter((_, idx) => idx !== i));
    setResult(null);
  };

  const removeDealerAt = (i: number) => {
    const rank = dealerCards[i];
    setDeck(d => ({ ...d, [rank]: d[rank] + 1 }));
    setDealerCards(p => p.filter((_, idx) => idx !== i));
    setResult(null);
  };

  const analyze = () => {
    if (playerCards.length < 2 || dealerCards.length < 1) return;
    setComputing(true);
    haptic('medium');
    clearCaches();
    setTimeout(() => {
      try {
        const deckForAnalysis = settings.continuousShuffle ? buildDeck(settings.numDecks) : deck;
        const ev = computeEV(
          playerCards,
          dealerCards,
          deckForAnalysis,
          rules,
          settings.canDouble && playerCards.length === 2,
          settings.canSplit,
        );
        setResult(ev);
        haptic('light');
      } catch (e) {
        console.error(e);
      }
      setComputing(false);
    }, 10);
  };

  const newHand = () => {
    if (playerCards.length > 0 || dealerCards.length > 0) {
      setHandsTracked(h => h + 1);
    }
    setPlayerCards([]);
    setDealerCards([]);
    setResult(null);
  };

  const resetShoe = () => {
    setDeck(buildDeck(settings.numDecks));
    setPlayerCards([]);
    setDealerCards([]);
    setResult(null);
    setHandsTracked(0);
    clearCaches();
  };

  const playerHand = useMemo(() => evaluateHand(playerCards), [playerCards]);
  const totalCards = Object.values(deck).reduce((a, b) => a + b, 0);
  const deckUsed = Math.round((1 - totalCards / (settings.numDecks * 52)) * 100);

  const recColor = (rec: string) => {
    if (rec === 'Hit') return '#60a5fa';
    if (rec === 'Stand') return '#4ade80';
    if (rec === 'Double') return '#fbbf24';
    if (rec === 'Split') return '#c084fc';
    return '#fff';
  };

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">♠ Blackjack Advisor</h1>
        <button className="icon-btn" onClick={() => setShowSettings(s => !s)} aria-label="Settings">⚙</button>
      </header>

      {showSettings && (
        <div className="settings-panel">
          <div className="settings-row">
            <label>Number of decks</label>
            <select
              value={settings.numDecks}
              onChange={e => {
                const n = parseInt(e.target.value);
                setSettings(s => ({ ...s, numDecks: n }));
                setDeck(buildDeck(n));
                setHandsTracked(0);
                setPlayerCards([]);
                setDealerCards([]);
                setResult(null);
              }}
            >
              {[1, 2, 4, 6, 8].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="settings-row">
            <label>Dealer hits soft 17</label>
            <input type="checkbox" checked={settings.dealerHitsSoft17}
              onChange={e => setSettings(s => ({ ...s, dealerHitsSoft17: e.target.checked }))} />
          </div>
          <div className="settings-row">
            <label>Allow double down</label>
            <input type="checkbox" checked={settings.canDouble}
              onChange={e => setSettings(s => ({ ...s, canDouble: e.target.checked }))} />
          </div>
          <div className="settings-row">
            <label>Allow split</label>
            <input type="checkbox" checked={settings.canSplit}
              onChange={e => setSettings(s => ({ ...s, canSplit: e.target.checked }))} />
          </div>
          <div className="settings-row">
            <label>Continuous shuffle (CSM)</label>
            <input type="checkbox" checked={settings.continuousShuffle}
              onChange={e => setSettings(s => ({ ...s, continuousShuffle: e.target.checked }))} />
          </div>
        </div>
      )}

      <div className="shoe-bar">
        <div className="shoe-info">
          <span className="shoe-stat">{settings.numDecks}d shoe</span>
          <span className="shoe-stat">{settings.continuousShuffle ? 'CSM' : `${deckUsed}% dealt`}</span>
          <span className="shoe-stat">{handsTracked} hand{handsTracked !== 1 ? 's' : ''}</span>
        </div>
        <button className="text-btn" onClick={resetShoe}>Reset Shoe</button>
      </div>

      <div className="hands-section">
        <CardInput
          label="Your Hand"
          cards={playerCards}
          onAdd={addPlayerCard}
          onRemoveLast={() => removePlayerAt(playerCards.length - 1)}
          onRemoveAt={removePlayerAt}
        />
        {playerCards.length > 0 && (
          <div className={`hand-eval${playerHand.bust ? ' bust' : ''}`}>
            {handLabel(playerCards)}{playerHand.bust ? ' — BUST' : ''}
          </div>
        )}

        <div className="divider" />

        <CardInput
          label="Dealer's Upcard"
          cards={dealerCards}
          onAdd={addDealerCard}
          onRemoveLast={() => removeDealerAt(dealerCards.length - 1)}
          onRemoveAt={removeDealerAt}
        />
        {dealerCards.length > 0 && (
          <div className="hand-eval">
            Showing: {handLabel(dealerCards)}
          </div>
        )}
      </div>

      <div className="action-row">
        <button
          className="analyze-btn"
          onClick={analyze}
          disabled={computing || playerCards.length < 2 || dealerCards.length < 1}
        >
          {computing ? '⏳ Computing…' : '▶ Analyze'}
        </button>
        <button className="new-hand-btn" onClick={newHand}>Next Hand →</button>
      </div>

      {result && !computing && (
        <div className="result-card">
          <div className="rec-label">Recommended Action</div>
          <div className="recommendation" style={{ color: recColor(result.recommendation) }}>
            {result.recommendation}
          </div>
          <div className="confidence-row">
            <span>Confidence</span>
            <div className="conf-bar-track">
              <div
                className="conf-bar-fill"
                style={{ width: `${Math.round(result.confidence * 100)}%` }}
              />
            </div>
            <span>{Math.round(result.confidence * 100)}%</span>
          </div>

          <div className="ev-section-label">Expected Value per Unit</div>
          <div className="ev-bars">
            <EVBar label="Stand" ev={result.stand} isBest={result.recommendation === 'Stand'} />
            <EVBar label="Hit" ev={result.hit} isBest={result.recommendation === 'Hit'} />
            {settings.canDouble && playerCards.length === 2 && isFinite(result.double) && (
              <EVBar label="Double" ev={result.double} isBest={result.recommendation === 'Double'} />
            )}
            {result.split !== null && (
              <EVBar label="Split" ev={result.split} isBest={result.recommendation === 'Split'} />
            )}
          </div>
          <div className="ev-note">
            Positive EV = you gain on average. Calculated from remaining deck ({totalCards} cards).
          </div>
        </div>
      )}

      {playerCards.length < 2 && !result && (
        <div className="hint">Enter at least 2 cards for your hand and 1 dealer upcard, then tap Analyze.</div>
      )}
    </div>
  );
}
