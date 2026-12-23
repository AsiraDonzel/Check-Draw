import type { Card, CardKind } from './types';

export interface CardSpec {
  kind: CardKind;
  name: string;
  copies: number;
  effect: string;
  short: string;
  icon: string;
  tier: 'number' | 'colored' | 'special';
}

export const CARD_SPECS: Record<CardKind, CardSpec> = {
  number: { kind: 'number', name: 'Number 0–9', copies: 20, effect: 'No effect.', short: 'No effect', icon: '', tier: 'number' },
  skip: { kind: 'skip', name: 'Skip', copies: 4, effect: "Next player draws their card but its effect is nullified; they make a normal move.", short: "Nullifies the next player's card", icon: '⊘', tier: 'colored' },
  reverse: { kind: 'reverse', name: 'Reverse', copies: 4, effect: 'Physical board rotation (Mode A) or an extra turn (Mode B).', short: 'Rotate board / extra turn', icon: '⇄', tier: 'colored' },
  wild: { kind: 'wild', name: 'Wild', copies: 3, effect: 'Drawer names a piece type; next player must move that type if a legal move exists.', short: 'Name a piece type', icon: '★', tier: 'colored' },
  swap: { kind: 'swap', name: 'Piece Swap', copies: 2, effect: 'Immediately swap any two pieces on the board (legal for you, never checkmate).', short: 'Swap any two pieces', icon: '⇋', tier: 'special' },
  supports: { kind: 'supports', name: 'Add Supports', copies: 1, effect: 'Pending: next turn, instead of moving, add one rook/bishop/knight to your own back two ranks.', short: 'Add a rook/bishop/knight', icon: '♜', tier: 'special' },
  minor: { kind: 'minor', name: 'Add Minor Piece', copies: 1, effect: 'Pending: next turn, instead of moving, add one knight/bishop to your own back two ranks.', short: 'Add a knight/bishop', icon: '♞', tier: 'special' },
  capture: { kind: 'capture', name: 'Capture Order', copies: 3, effect: 'Next player must capture if a legal capture exists.', short: 'Next player must capture', icon: '✕', tier: 'colored' },
  pawn: { kind: 'pawn', name: 'Pawn Order', copies: 3, effect: 'Next player must move a pawn if a legal pawn move exists.', short: 'Next player must move a pawn', icon: '♟', tier: 'colored' },
  copycat: { kind: 'copycat', name: 'Copycat', copies: 3, effect: 'Next player must move the same piece type the drawer just moved, if legal.', short: 'Next player copies piece type', icon: '❏', tier: 'colored' },
  redraw: { kind: 'redraw', name: 'Redraw', copies: 3, effect: 'Discard and draw again immediately; resolve the new card.', short: 'Draw again', icon: '↻', tier: 'colored' },
  quiet: { kind: 'quiet', name: 'Quiet Move', copies: 2, effect: 'Next player must make a non-capturing move if legal.', short: 'Next move: no captures', icon: '◌', tier: 'colored' },
  color: { kind: 'color', name: 'Square Color', copies: 2, effect: 'Drawer names light/dark; next player must move a piece on that square color if legal.', short: 'Name light/dark squares', icon: '◐', tier: 'colored' },
  checkOrder: { kind: 'checkOrder', name: 'Check Order', copies: 1, effect: 'Next player must give check if a legal checking move exists.', short: 'Next player must give check', icon: '♚', tier: 'special' },
};

export function cardName(card: Card): string {
  return card.kind === 'number' ? `Number ${card.value}` : CARD_SPECS[card.kind].name;
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (let v = 0; v <= 9; v++) {
    for (let c = 0; c < 2; c++) deck.push({ id: `number-${v}-${c}`, kind: 'number', value: v });
  }
  (Object.keys(CARD_SPECS) as CardKind[]).forEach((kind) => {
    if (kind === 'number') return;
    for (let c = 0; c < CARD_SPECS[kind].copies; c++) deck.push({ id: `${kind}-${c}`, kind });
  });
  return deck;
}

export type Rng = () => number;

export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
