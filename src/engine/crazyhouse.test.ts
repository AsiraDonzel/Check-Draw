import { describe, expect, it } from 'vitest';
import { applyDrop, applyMove, createGame } from './game';
import { getAIMove, evaluateCrazy } from './ai';
import { createCrazyState, crazyLegalMoves, generateDropMoves, isLegalDrop, noteCrazyPosition, pawnDropAllowed, positionKey } from '../variants/crazyhouse';
import { parseFen, pieceAt, tryLoad } from './chess';
import type { Color, GameState, PT } from './types';

function crazyGame(fen: string, reserveW: PT[] = [], reserveB: PT[] = []): GameState {
  const g = createGame('extra', () => 0.5, fen, 'crazyhouse');
  const crazy = createCrazyState(fen);
  crazy.reserve = { w: [...reserveW], b: [...reserveB] };
  crazy.positions = { [positionKey({ fen, crazy })]: 1 };
  return { ...g, crazy };
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE_FEN = '6rk/6pp/8/8/8/8/8/6K1 w - - 0 1'; // Kh8 boxed by own Rg8, pawns g7/h7; Nf7 is mate

describe('Crazyhouse reserves & captures', () => {
  it('starting position: both reserves empty, no drops, 20 standard moves', () => {
    const s = createGame('extra', () => 0.5, START, 'crazyhouse');
    expect(s.crazy?.reserve).toEqual({ w: [], b: [] });
    expect(generateDropMoves(s, 'w')).toEqual([]);
    const moves = crazyLegalMoves(s);
    expect(moves.length).toBe(20);
    expect(moves.every((m) => m.type === 'move')).toBe(true);
  });

  it("capture opponent's queen -> queen joins capturer's reserve", () => {
    const s = crazyGame('3q3k/8/8/8/8/8/8/3R1K2 w - - 0 1');
    const after = applyMove(s, { from: 'd1', to: 'd8' })!;
    expect(after).not.toBeNull();
    expect(after.crazy?.reserve.w).toContain('q');
    expect(after.crazy?.reserve.b).toEqual([]);
  });

  it('capture a pawn -> pawn in reserve; capturer colour applies (black captures)', () => {
    const s = crazyGame('4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1');
    const after = applyMove(s, { from: 'd5', to: 'e4' })!;
    expect(after.crazy?.reserve.b).toEqual(['p']);
    expect(after.crazy?.reserve.w).toEqual([]);
  });

  it('capture a promoted queen -> reserve holds a queen, not a pawn', () => {
    const s = crazyGame('kr6/P7/8/8/8/8/8/4K3 w - - 0 1');
    const promoted = applyMove(s, { from: 'a7', to: 'b8', promotion: 'q' })!;
    expect(promoted.crazy?.reserve.w).toEqual(['r']); // the captured rook
    const captured = applyMove(promoted, { from: 'a8', to: 'b8' })!; // Kxb8 captures the promoted queen
    expect(captured.crazy?.reserve.b).toEqual(['q']);
  });
});

describe('Crazyhouse drop legality', () => {
  it('pawn drop on rank 1 or 8 is illegal and rejected', () => {
    const s = crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['p']);
    expect(pawnDropAllowed('a1')).toBe(false);
    expect(pawnDropAllowed('a8')).toBe(false);
    expect(pawnDropAllowed('a2')).toBe(true);
    expect(isLegalDrop(s, { piece: 'p', to: 'a1' }, 'w')).toBe(false);
    expect(isLegalDrop(s, { piece: 'p', to: 'a8' }, 'w')).toBe(false);
    expect(applyDrop(s, { drop: 'p', to: 'a1' })).toBeNull();
    expect(applyDrop(s, { drop: 'p', to: 'a8' })).toBeNull();
  });

  it('pawn dropped on rank 2 can double-step and triggers en passant', () => {
    const s = crazyGame('4k3/8/8/8/3p4/8/8/4K3 w - - 0 1', ['p']);
    const dropped = applyDrop(s, { drop: 'p', to: 'e2' })!;
    expect(dropped).not.toBeNull();
    expect(pieceAt(parseFen(dropped.fen).grid, 'e2')?.type).toBe('p');
    expect(dropped.crazy?.reserve.w).toEqual([]);
    const blackMoved = applyMove(dropped, { from: 'e8', to: 'e7' })!;
    const doubled = applyMove(blackMoved, { from: 'e2', to: 'e4' })!;
    expect(doubled).not.toBeNull();
    expect(parseFen(doubled.fen).ep).toBe('e3');
    // en passant capture is available to the black pawn on d4
    expect(crazyLegalMoves(doubled).some((m) => m.type === 'move' && m.from === 'd4' && m.to === 'e3')).toBe(true);
    const epCaptured = applyMove(doubled, { from: 'd4', to: 'e3' })!;
    expect(pieceAt(parseFen(epCaptured.fen).grid, 'e4')).toBeNull();
    expect(epCaptured.crazy?.reserve.b).toEqual(['p']);
  });

  it('pawn dropped on rank 7 is not promoted immediately; it promotes on its next move', () => {
    const s = crazyGame('k7/8/8/8/8/8/8/4K3 w - - 0 1', ['p']);
    const dropped = applyDrop(s, { drop: 'p', to: 'e7' })!;
    expect(pieceAt(parseFen(dropped.fen).grid, 'e7')).toEqual({ type: 'p', color: 'w' });
    const blackMoved = applyMove(dropped, { from: 'a8', to: 'b8' })!;
    expect(crazyLegalMoves(blackMoved).some((m) => m.type === 'move' && m.from === 'e7' && m.to === 'e8' && m.promotion === 'q')).toBe(true);
    const promoted = applyMove(blackMoved, { from: 'e7', to: 'e8', promotion: 'q' })!;
    expect(pieceAt(parseFen(promoted.fen).grid, 'e8')).toEqual({ type: 'q', color: 'w' });
  });

  it('rook dropped on a1 is legal and grants no castling rights', () => {
    const s = crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['r']);
    const dropped = applyDrop(s, { drop: 'r', to: 'a1' })!;
    expect(dropped).not.toBeNull();
    expect(parseFen(dropped.fen).castling).toBe('-');
    const blackMoved = applyMove(dropped, { from: 'e8', to: 'e7' })!;
    expect(crazyLegalMoves(blackMoved).some((m) => m.type === 'move' && m.from === 'e1' && (m.to === 'g1' || m.to === 'c1'))).toBe(false);
  });

  it('drop that leaves own king in check is illegal; a blocking drop is legal', () => {
    const s = crazyGame('4r1k1/8/8/8/8/8/8/4K3 w - - 0 1', ['n']);
    expect(isLegalDrop(s, { piece: 'n', to: 'a3' }, 'w')).toBe(false);
    expect(applyDrop(s, { drop: 'n', to: 'a3' })).toBeNull();
    expect(isLegalDrop(s, { piece: 'n', to: 'e2' }, 'w')).toBe(true);
  });

  it('drop that gives check is legal and lands as check', () => {
    // black holds a pawn in reserve so the bare K+N-vs-K insufficiency draw does not fire
    const s = crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['n'], ['p']);
    const after = applyDrop(s, { drop: 'n', to: 'd6' })!;
    expect(after).not.toBeNull();
    expect(after.result).toBeNull();
    expect(after.fen.split(' ')[1]).toBe('b');
    expect(pieceAt(parseFen(after.fen).grid, 'd6')).toEqual({ type: 'n', color: 'w' });
  });

  it('drop that gives checkmate is legal and wins immediately (via drop)', () => {
    const s = crazyGame(MATE_FEN, ['n']);
    const after = applyDrop(s, { drop: 'n', to: 'f7' })!;
    expect(after.result?.type).toBe('checkmate');
    expect(after.result?.winner).toBe('w');
    expect(after.result?.via).toBe('drop');
    expect(after.mode).toBe('over');
  });

  it('drop on an occupied square is illegal', () => {
    const s = crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['r']);
    expect(isLegalDrop(s, { piece: 'r', to: 'e1' }, 'w')).toBe(false);
    expect(applyDrop(s, { drop: 'r', to: 'e1' })).toBeNull();
  });

  it('drop with an empty reserve: no drops available, applyDrop rejects', () => {
    const s = crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(generateDropMoves(s, 'w')).toEqual([]);
    expect(applyDrop(s, { drop: 'q', to: 'a1' })).toBeNull();
  });
});

describe('Crazyhouse draws', () => {
  it('threefold repetition with identical reserves is a draw', () => {
    let s = crazyGame(START);
    const cycle = [
      { from: 'g1', to: 'f3' },
      { from: 'g8', to: 'f6' },
      { from: 'f3', to: 'g1' },
      { from: 'f6', to: 'g8' },
    ];
    for (let round = 0; round < 2; round++) {
      for (const mv of cycle) s = applyMove(s, mv)!;
    }
    expect(s.result?.type).toBe('draw');
    expect(s.result?.reason).toBe('Threefold repetition');
  });

  it('threefold with different reserve contents is NOT a repetition', () => {
    const s = crazyGame(START);
    const bare = positionKey(s);
    const withPawnState: GameState = { ...s, crazy: { reserve: { w: ['p'] as PT[], b: [] as PT[] }, positions: {} } };
    expect(positionKey(withPawnState)).not.toBe(bare);
    // Noting the same board under a different reserve counts separately — no draw after repeated notes on the other identity.
    let s2: GameState = { ...s, crazy: { reserve: { w: [] as PT[], b: [] as PT[] }, positions: { ...s.crazy!.positions } } };
    s2 = noteCrazyPosition(s2); // start position: 2nd occurrence
    const s3: GameState = { ...s2, crazy: { reserve: { w: ['p'] as PT[], b: [] as PT[] }, positions: { ...s2.crazy!.positions } } };
    const noted = noteCrazyPosition(s3); // same board, pawn reserve: 1st occurrence of THAT identity
    expect(noted.result).toBeNull();
    const noted2state: GameState = { ...noted, crazy: { reserve: { w: [] as PT[], b: [] as PT[] }, positions: { ...noted.crazy!.positions } } };
    const noted2 = noteCrazyPosition(noted2state); // back to bare identity: 3rd occurrence -> draw
    expect(noted2.result?.type).toBe('draw');
  });

  it('50-move rule: quiet move at halfmove 99 draws; any drop resets the counter', () => {
    const s99 = crazyGame('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 99 60');
    const drawn = applyMove(s99, { from: 'g1', to: 'f3' })!;
    expect(drawn.result?.type).toBe('draw');
    expect(drawn.result?.reason).toBe('Fifty-move rule');

    const s99r = crazyGame('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 99 60', ['n']);
    const dropped = applyDrop(s99r, { drop: 'n', to: 'f3' })!;
    expect(dropped).not.toBeNull();
    expect(dropped.result).toBeNull();
    expect(parseFen(dropped.fen).half).toBe(0);
  });

  it('insufficient material: both reserves empty -> draw; one reserve non-empty -> game continues', () => {
    const fen = '4k3/8/8/8/8/8/8/4KN2 w - - 0 1';
    const bare = applyMove(crazyGame(fen), { from: 'f1', to: 'g3' })!;
    expect(bare.result?.type).toBe('draw');
    expect(bare.result?.reason).toBe('Insufficient material');

    const withReserve = applyMove(crazyGame(fen, ['p']), { from: 'f1', to: 'g3' })!;
    expect(withReserve.result).toBeNull();
    const foeReserve = applyMove(crazyGame(fen, [], ['p']), { from: 'f1', to: 'g3' })!;
    expect(foeReserve.result).toBeNull();
  });
});

describe('Crazyhouse AI', () => {
  const richFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';

  it('AI at all difficulties never makes an illegal drop/move', () => {
    const positions: GameState[] = [
      crazyGame(MATE_FEN, ['n']),
      crazyGame(richFen, ['q', 'p'], ['n']),
      crazyGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['r', 'b', 'n', 'p'], ['q']),
      crazyGame(START, []),
    ];
    for (const s of positions) {
      for (const diff of ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const) {
        const mv = getAIMove(s, diff);
        const ns = 'drop' in mv ? applyDrop(s, mv) : applyMove(s, mv);
        expect(ns, `${diff} produced illegal move ${JSON.stringify(mv)}`).not.toBeNull();
      }
    }
  });

  it('AI at Super and Ultimate finds the drop-to-mate', () => {
    const s = crazyGame(MATE_FEN, ['n']);
    for (const diff of ['super', 'ultimate'] as const) {
      const mv = getAIMove(s, diff);
      expect(mv).toEqual({ drop: 'n', to: 'f7' });
    }
  });

  it('AI avoids leaving its king exposed to a drop-check when a drop is required (in-check position)', () => {
    // White king in check from rook e8; reserve knight. Every legal reply must resolve the check.
    const s = crazyGame('4r1k1/8/8/8/8/8/8/4K2R w - - 0 1', ['n']);
    for (const diff of ['medium', 'advanced', 'super', 'ultimate'] as const) {
      const mv = getAIMove(s, diff);
      const ns = 'drop' in mv ? applyDrop(s, mv) : applyMove(s, mv);
      expect(ns, `${diff} reply ${JSON.stringify(mv)}`).not.toBeNull();
      // after the reply it is black to move; white must no longer be in check once turn returns — check via probe:
      const parts = ns!.fen.split(' ');
      parts[1] = 'w';
      expect(tryLoad(parts.join(' '))!.isCheck()).toBe(false);
    }
  });

  it('evaluation treats reserve pieces as valuable (queen in reserve ~ board queen-ish)', () => {
    const fen = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
    const bare = evaluateCrazy(crazyGame(fen), 'strong');
    const withQueen = evaluateCrazy(crazyGame(fen, ['q']), 'strong');
    const foeQueen = evaluateCrazy(crazyGame(fen, [], ['q']), 'strong');
    expect(withQueen > bare + 500).toBe(true);
    expect(foeQueen < bare - 500).toBe(true);
  });
});
