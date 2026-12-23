// src/chess-uno-hybrid-game/src/main.tsx
import { StrictMode } from "https://esm.sh/react@19.2.6";
import { createRoot } from "https://esm.sh/react-dom@19.2.6/client";

// src/chess-uno-hybrid-game/src/App.tsx
import { useEffect as useEffect8, useMemo as useMemo7, useRef as useRef8, useState as useState8 } from "https://esm.sh/react@19.2.6";
import clsx10 from "https://esm.sh/clsx@2.1.1";

// src/chess-uno-hybrid-game/src/ui/useGameController.ts
import { useCallback, useEffect, useMemo, useRef, useState } from "https://esm.sh/react@19.2.6";

// src/chess-uno-hybrid-game/src/engine/game.ts
import { Chess as Chess2 } from "https://esm.sh/chess.js@1.4.0";

// src/chess-uno-hybrid-game/src/engine/deck.ts
var CARD_SPECS = {
  number: { kind: "number", name: "Number 0\u20139", copies: 20, effect: "No effect.", short: "No effect", icon: "", tier: "number" },
  skip: { kind: "skip", name: "Skip", copies: 4, effect: "Next player draws their card but its effect is nullified; they make a normal move.", short: "Nullifies the next player's card", icon: "\u2298", tier: "colored" },
  reverse: { kind: "reverse", name: "Reverse", copies: 4, effect: "Physical board rotation (Mode A) or an extra turn (Mode B).", short: "Rotate board / extra turn", icon: "\u21C4", tier: "colored" },
  wild: { kind: "wild", name: "Wild", copies: 3, effect: "Drawer names a piece type; next player must move that type if a legal move exists.", short: "Name a piece type", icon: "\u2605", tier: "colored" },
  swap: { kind: "swap", name: "Piece Swap", copies: 2, effect: "Immediately swap any two pieces on the board (legal for you, never checkmate).", short: "Swap any two pieces", icon: "\u21CB", tier: "special" },
  supports: { kind: "supports", name: "Add Supports", copies: 1, effect: "Pending: next turn, instead of moving, add one rook/bishop/knight to your own back two ranks.", short: "Add a rook/bishop/knight", icon: "\u265C", tier: "special" },
  minor: { kind: "minor", name: "Add Minor Piece", copies: 1, effect: "Pending: next turn, instead of moving, add one knight/bishop to your own back two ranks.", short: "Add a knight/bishop", icon: "\u265E", tier: "special" },
  capture: { kind: "capture", name: "Capture Order", copies: 3, effect: "Next player must capture if a legal capture exists.", short: "Next player must capture", icon: "\u2715", tier: "colored" },
  pawn: { kind: "pawn", name: "Pawn Order", copies: 3, effect: "Next player must move a pawn if a legal pawn move exists.", short: "Next player must move a pawn", icon: "\u265F", tier: "colored" },
  copycat: { kind: "copycat", name: "Copycat", copies: 3, effect: "Next player must move the same piece type the drawer just moved, if legal.", short: "Next player copies piece type", icon: "\u274F", tier: "colored" },
  redraw: { kind: "redraw", name: "Redraw", copies: 3, effect: "Discard and draw again immediately; resolve the new card.", short: "Draw again", icon: "\u21BB", tier: "colored" },
  quiet: { kind: "quiet", name: "Quiet Move", copies: 2, effect: "Next player must make a non-capturing move if legal.", short: "Next move: no captures", icon: "\u25CC", tier: "colored" },
  color: { kind: "color", name: "Square Color", copies: 2, effect: "Drawer names light/dark; next player must move a piece on that square color if legal.", short: "Name light/dark squares", icon: "\u25D0", tier: "colored" },
  checkOrder: { kind: "checkOrder", name: "Check Order", copies: 1, effect: "Next player must give check if a legal checking move exists.", short: "Next player must give check", icon: "\u265A", tier: "special" }
};
function cardName(card) {
  return card.kind === "number" ? `Number ${card.value}` : CARD_SPECS[card.kind].name;
}
function buildDeck() {
  const deck = [];
  for (let v = 0; v <= 9; v++) {
    for (let c = 0; c < 2; c++) deck.push({ id: `number-${v}-${c}`, kind: "number", value: v });
  }
  Object.keys(CARD_SPECS).forEach((kind) => {
    if (kind === "number") return;
    for (let c = 0; c < CARD_SPECS[kind].copies; c++) deck.push({ id: `${kind}-${c}`, kind });
  });
  return deck;
}
function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// src/chess-uno-hybrid-game/src/engine/chess.ts
import { Chess } from "https://esm.sh/chess.js@1.4.0";
var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
var FILES = "abcdefgh";
var other = (c) => c === "w" ? "b" : "w";
function humanColorOf(initial, game) {
  if (!game || game.reverseMode !== "rotate") return initial;
  return game.reverseCount % 2 === 1 ? other(initial) : initial;
}
var PIECE_NAMES = {
  p: "Pawn",
  n: "Knight",
  b: "Bishop",
  r: "Rook",
  q: "Queen",
  k: "King"
};
var PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function squareColor(sq) {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  return (f + r) % 2 === 0 ? "dark" : "light";
}
function parseFen(fen) {
  const [place, turn, castling, ep, half, full] = fen.split(" ");
  const grid = place.split("/").map((row) => {
    const out = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push(ch);
    }
    return out;
  });
  return { grid, turn, castling: castling ?? "-", ep: ep ?? "-", half: Number(half ?? 0), full: Number(full ?? 1) };
}
function buildFen(p) {
  const place = p.grid.map((row) => {
    let s = "";
    let n = 0;
    for (const c of row) {
      if (c === null) n++;
      else {
        if (n) s += n;
        n = 0;
        s += c;
      }
    }
    if (n) s += n;
    return s;
  }).join("/");
  return `${place} ${p.turn} ${p.castling || "-"} ${p.ep} ${p.half} ${p.full}`;
}
var sqToRC = (sq) => [8 - Number(sq[1]), FILES.indexOf(sq[0])];
var rcToSq = (r, c) => `${FILES[c]}${8 - r}`;
function pieceAt(grid, sq) {
  const [r, c] = sqToRC(sq);
  const ch = grid[r][c];
  if (!ch) return null;
  return { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" };
}
function sanitizeCastling(grid, castling) {
  let out = "";
  const at = (sq) => grid[sqToRC(sq)[0]][sqToRC(sq)[1]];
  if (castling.includes("K") && at("e1") === "K" && at("h1") === "R") out += "K";
  if (castling.includes("Q") && at("e1") === "K" && at("a1") === "R") out += "Q";
  if (castling.includes("k") && at("e8") === "k" && at("h8") === "r") out += "k";
  if (castling.includes("q") && at("e8") === "k" && at("a8") === "r") out += "q";
  return out || "-";
}
function turnOf(fen) {
  return fen.split(" ")[1];
}
function tryLoad(fen) {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}
function legalMoves(fen) {
  const c = tryLoad(fen);
  return c ? c.moves({ verbose: true }) : [];
}
function inCheck(fen) {
  const c = tryLoad(fen);
  return !!c && c.isCheck();
}
function kingSquare(fen, color) {
  const { grid } = parseFen(fen);
  const target = color === "w" ? "K" : "k";
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === target) return rcToSq(r, c);
  return null;
}
function positionAfterEdit(fen, edit, sideToMove) {
  const p = parseFen(fen);
  edit(p.grid);
  let wk = 0;
  let bk = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = p.grid[r][c];
      if (ch === "K") wk++;
      if (ch === "k") bk++;
      if ((ch === "P" || ch === "p") && (r === 0 || r === 7)) return null;
    }
  }
  if (wk !== 1 || bk !== 1) return null;
  p.castling = sanitizeCastling(p.grid, p.castling);
  p.ep = "-";
  p.half = 0;
  const notToMove = other(sideToMove);
  const probe = tryLoad(buildFen({ ...p, turn: notToMove }));
  if (!probe || probe.isCheck()) return null;
  p.turn = sideToMove;
  const finalFen = buildFen(p);
  const chess = tryLoad(finalFen);
  if (!chess) return null;
  return { fen: finalFen, chess };
}
function flipTurn(fen) {
  const t = turnOf(fen);
  return positionAfterEdit(fen, () => {
  }, other(t));
}

// src/chess-uno-hybrid-game/src/variants/royalQueen.ts
var isRoyal = (s) => {
  const v = typeof s === "string" || s == null ? s : s.variant;
  return v === "royal" || v === "royalDeck";
};
var threeCheckOn = (s) => s?.threeCheckEnabled !== false;
function stripCastling(fen) {
  const p = fen.split(" ");
  p[2] = "-";
  return p.join(" ");
}
function startingFenForVariant(fen, variant) {
  return variant === "royal" || variant === "royalDeck" ? stripCastling(fen) : fen;
}
function queenSquareInGrid(grid, color) {
  const ch = color === "w" ? "Q" : "q";
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === ch) return rcToSq(r, c);
  return null;
}
function queenSquare(fen, color) {
  return queenSquareInGrid(parseFen(fen).grid, color);
}
function squareAttacked(grid, sq, by) {
  const [tr, tc] = sqToRC(sq);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      const pColor = cell === cell.toUpperCase() ? "w" : "b";
      if (pColor !== by) continue;
      const type = cell.toLowerCase();
      const dr = tr - r;
      const dc = tc - c;
      if (dr === 0 && dc === 0) continue;
      const adr = Math.abs(dr);
      const adc = Math.abs(dc);
      if (type === "p") {
        const dir = by === "w" ? -1 : 1;
        if (dr === dir && adc === 1) return true;
      } else if (type === "n") {
        if (adr === 1 && adc === 2 || adr === 2 && adc === 1) return true;
      } else if (type === "k") {
        if (Math.max(adr, adc) === 1) return true;
      } else {
        const diag = adr === adc;
        const straight = dr === 0 || dc === 0;
        if (type === "b" && !diag) continue;
        if (type === "r" && !straight) continue;
        if (type === "q" && !diag && !straight) continue;
        const sr = Math.sign(dr);
        const sc = Math.sign(dc);
        let clear = true;
        let rr = r + sr;
        let cc = c + sc;
        while (rr !== tr || cc !== tc) {
          if (grid[rr][cc]) {
            clear = false;
            break;
          }
          rr += sr;
          cc += sc;
        }
        if (clear) return true;
      }
    }
  }
  return false;
}
function queenInCheck(fen, color) {
  const { grid } = parseFen(fen);
  const sq = queenSquareInGrid(grid, color);
  return !!sq && squareAttacked(grid, sq, other(color));
}
var isExposed = (royal, color) => !!royal && royal.exposureCounter[color] >= 4;
function createRoyalState(fen) {
  const { grid } = parseFen(fen);
  const wq = queenSquareInGrid(grid, "w");
  const bq = queenSquareInGrid(grid, "b");
  return {
    queenHistory: { w: wq ? [wq] : ["d1"], b: bq ? [bq] : ["d8"] },
    exposureCounter: { w: 0, b: 0 },
    checkCount: 0,
    lastCheckBy: null
  };
}
function updateExposure(royal, color, pieceType, to, wasInCheck) {
  const hist = royal.queenHistory[color];
  let counter = royal.exposureCounter[color];
  let newHist = hist;
  if (pieceType === "q") {
    const fresh = !hist.includes(to);
    newHist = [to, ...hist.filter((s) => s !== to)].slice(0, 4);
    counter = fresh && !wasInCheck ? 0 : Math.min(4, counter + 1);
  } else {
    counter = Math.min(4, counter + 1);
  }
  return {
    ...royal,
    queenHistory: { ...royal.queenHistory, [color]: newHist },
    exposureCounter: { ...royal.exposureCounter, [color]: counter }
  };
}
function noteQueenOccupied(royal, color, sq) {
  const hist = royal.queenHistory[color];
  if (hist[0] === sq) return royal;
  return {
    ...royal,
    queenHistory: { ...royal.queenHistory, [color]: [sq, ...hist.filter((s) => s !== sq)].slice(0, 4) }
  };
}
function updateCheckCount(royal, fenAfter, mover, enabled2 = true) {
  if (!enabled2 || !queenInCheck(fenAfter, other(mover))) return royal;
  return { ...royal, checkCount: Math.min(3, royal.checkCount + 1), lastCheckBy: mover };
}
var KNIGHT_DELTAS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
var KING_DELTAS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
var DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
var ORTH_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
var PROMOTIONS = ["r", "b", "n"];
function pieceOf(grid, r, c) {
  const cell = grid[r][c];
  if (!cell) return null;
  return { type: cell.toLowerCase(), color: cell === cell.toUpperCase() ? "w" : "b" };
}
function genPseudo(state, color) {
  const parts = parseFen(state.fen);
  const { grid } = parts;
  const royal = state.royal ?? createRoyalState(state.fen);
  const enemy = other(color);
  const ownQueenInCheck = queenInCheck(state.fen, color);
  const enemyExposed = isExposed(royal, enemy);
  const out = [];
  const canCaptureEnemyQueen = enemyExposed || ownQueenInCheck;
  const tryAdd = (from, r, c, piece, extra = {}) => {
    if (r < 0 || r > 7 || c < 0 || c > 7) return;
    const target = pieceOf(grid, r, c);
    if (target && target.color === color) return;
    if (target && target.type === "q" && target.color === enemy && !canCaptureEnemyQueen) return;
    out.push({ from, to: rcToSq(r, c), piece, captured: target?.type, ...extra });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = pieceOf(grid, r, c);
      if (!p || p.color !== color) continue;
      const from = rcToSq(r, c);
      if (p.type === "n") {
        for (const [dr, dc] of KNIGHT_DELTAS) tryAdd(from, r + dr, c + dc, "n");
      } else if (p.type === "k") {
        for (const [dr, dc] of KING_DELTAS) tryAdd(from, r + dr, c + dc, "k");
      } else if (p.type === "b" || p.type === "r" || p.type === "q") {
        const dirs = p.type === "b" ? DIAG_DIRS : p.type === "r" ? ORTH_DIRS : [...DIAG_DIRS, ...ORTH_DIRS];
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
            tryAdd(from, nr, nc, p.type);
            if (pieceOf(grid, nr, nc)) break;
            nr += dr;
            nc += dc;
          }
        }
      } else if (p.type === "p") {
        const dir = color === "w" ? -1 : 1;
        const startRow = color === "w" ? 6 : 1;
        const promoRow = color === "w" ? 0 : 7;
        const addPawn = (tr, tc, extra) => {
          if (tr === promoRow) {
            for (const pr of PROMOTIONS) out.push({ from, to: rcToSq(tr, tc), piece: "p", promotion: pr, ...extra });
          } else {
            out.push({ from, to: rcToSq(tr, tc), piece: "p", ...extra });
          }
        };
        const oneR = r + dir;
        if (oneR >= 0 && oneR <= 7 && !pieceOf(grid, oneR, c)) {
          addPawn(oneR, c, {});
          const twoR = r + 2 * dir;
          if (r === startRow && !pieceOf(grid, twoR, c)) addPawn(twoR, c, { doublePush: true });
        }
        for (const dc of [-1, 1]) {
          const tr = r + dir;
          const tc = c + dc;
          if (tr < 0 || tr > 7 || tc < 0 || tc > 7) continue;
          const target = pieceOf(grid, tr, tc);
          const to = rcToSq(tr, tc);
          if (target && target.color === enemy) {
            if (target.type === "q" && !canCaptureEnemyQueen) continue;
            addPawn(tr, tc, { captured: target.type });
          } else if (!target && parts.ep === to) {
            addPawn(tr, tc, { captured: "p", epCapture: true });
          }
        }
      }
    }
  }
  return out;
}
function applyPseudo(grid, mv) {
  const g = grid.map((row) => [...row]);
  const [r1, c1] = sqToRC(mv.from);
  const [r2, c2] = sqToRC(mv.to);
  const cell = g[r1][c1];
  g[r1][c1] = null;
  if (mv.epCapture) g[r1][c2] = null;
  let placed = cell;
  if (mv.promotion) placed = cell === cell.toUpperCase() ? mv.promotion.toUpperCase() : mv.promotion;
  g[r2][c2] = placed;
  return g;
}
function fenAfterMove(parts, mover, mv, gridAfter) {
  const [r1] = sqToRC(mv.from);
  const [r2, c2] = sqToRC(mv.to);
  const ep = mv.doublePush ? rcToSq((r1 + r2) / 2, c2) : "-";
  const half = mv.piece === "p" || mv.captured ? 0 : parts.half + 1;
  const full = parts.full + (mover === "b" ? 1 : 0);
  return buildFen({ grid: gridAfter, turn: other(mover), castling: "-", ep, half, full });
}
var PIECE_LETTER = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };
function sanBase(mv) {
  let s = PIECE_LETTER[mv.piece];
  if (mv.captured) {
    if (mv.piece === "p") s += mv.from[0];
    s += "x";
  }
  s += mv.to;
  if (mv.promotion) s += `=${PIECE_LETTER[mv.promotion]}`;
  return s;
}
function toMoveObject(mv, fenBefore, fenAfter, givesCheck) {
  const captured = mv.captured;
  const m = {
    color: parseFen(fenBefore).turn,
    piece: mv.piece,
    from: mv.from,
    to: mv.to,
    san: sanBase(mv) + (givesCheck ? "+" : ""),
    flags: mv.epCapture ? "e" : captured ? "c" : mv.promotion ? "p" : mv.doublePush ? "b" : "n",
    before: fenBefore,
    after: fenAfter,
    captured,
    promotion: mv.promotion,
    isCapture: () => !!captured,
    isPromotion: () => !!mv.promotion,
    isEnPassant: () => !!mv.epCapture,
    isKingsideCastling: () => false,
    isQueensideCastling: () => false
  };
  return m;
}
function legalMovesFiltered(state) {
  if (state.result) return [];
  const parts = parseFen(state.fen);
  const turn = parts.turn;
  const enemy = other(turn);
  const out = [];
  for (const mv of genPseudo(state, turn)) {
    const g2 = applyPseudo(parts.grid, mv);
    const qsq = queenSquareInGrid(g2, turn);
    if (qsq && squareAttacked(g2, qsq, enemy)) continue;
    const fenAfter = fenAfterMove(parts, turn, mv, g2);
    const givesCheck = queenInCheck(fenAfter, enemy);
    out.push(toMoveObject(mv, state.fen, fenAfter, givesCheck));
  }
  return out;
}
function queenDestinations(fen, color) {
  const parts = parseFen(fen);
  const { grid } = parts;
  const qsq = queenSquareInGrid(grid, color);
  if (!qsq) return [];
  const [r, c] = sqToRC(qsq);
  const out = [];
  for (const [dr, dc] of [...DIAG_DIRS, ...ORTH_DIRS]) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
      const t = pieceOf(grid, nr, nc);
      if (t && t.color === color) break;
      out.push(rcToSq(nr, nc));
      if (t) break;
      nr += dr;
      nc += dc;
    }
  }
  return out;
}
function freshQueenSquares(state, color) {
  const hist = state.royal?.queenHistory[color] ?? [];
  return queenDestinations(state.fen, color).filter((s) => !hist.includes(s));
}
function matchesConstraint(m, c) {
  switch (c.kind) {
    case "capture":
      return m.isCapture();
    case "pawn":
      return m.piece === "p";
    case "copycat":
    case "wild":
      return m.piece === c.pieceType;
    case "quiet":
      return !m.isCapture();
    case "color":
      return squareColor(m.from) === c.squareColor;
    case "check":
      return m.san.includes("+") || m.san.includes("#");
  }
}
function applyRoyalMove(state, input) {
  if (state.mode !== "move" || state.result) return null;
  const promo = input.promotion ?? "r";
  const legal = legalMovesFiltered(state).find(
    (m) => m.from === input.from && m.to === input.to && (!m.promotion || m.promotion === promo)
  );
  if (!legal) return null;
  if (state.constraint && state.constraint.target === parseFen(state.fen).turn) {
    const constrained = legalMovesFiltered(state).filter((m) => matchesConstraint(m, state.constraint));
    if (constrained.length && !constrained.some((m) => m.from === legal.from && m.to === legal.to && m.promotion === legal.promotion)) return null;
  }
  const mover = parseFen(state.fen).turn;
  const enemy = other(mover);
  const wasInCheck = queenInCheck(state.fen, mover);
  const enemyWasExposed = isExposed(state.royal, enemy);
  const parts = parseFen(state.fen);
  const pseudo = {
    from: legal.from,
    to: legal.to,
    piece: legal.piece,
    captured: legal.captured,
    promotion: legal.promotion,
    epCapture: legal.isEnPassant()
  };
  const g2 = applyPseudo(parts.grid, pseudo);
  const newFen = fenAfterMove(parts, mover, pseudo, g2);
  let royal = updateExposure(state.royal ?? createRoyalState(state.fen), mover, legal.piece, legal.to, wasInCheck);
  royal = updateCheckCount(royal, newFen, mover, threeCheckOn(state));
  const capturedRec = { w: [...state.captured.w], b: [...state.captured.b] };
  if (legal.captured) capturedRec[enemy].push(legal.captured);
  const enemyInCheck = queenInCheck(newFen, enemy);
  const capturedQueen = legal.captured === "q";
  const enemyLegalCount = capturedQueen ? 0 : legalMovesFiltered({ ...state, fen: newFen, royal, mode: "move", result: null }).length;
  let result = null;
  let san = legal.san;
  if (capturedQueen) {
    result = { type: "queen-capture", winner: mover, via: enemyWasExposed ? "exposed" : "capture", reason: `${mover === "w" ? "White" : "Black"} captured the royal queen` };
  } else if (enemyInCheck && enemyLegalCount === 0) {
    result = { type: "queen-capture", winner: mover, via: "mate", reason: `${enemy === "w" ? "White" : "Black"}'s queen has no legal response and is captured` };
    san = san.replace(/\+$/, "") + "#";
  } else if (threeCheckOn(state) && royal.checkCount >= 3) {
    result = { type: "three-check", winner: mover, reason: `${mover === "w" ? "White" : "Black"} gave three checks to the royal queen` };
  } else if (!enemyInCheck && enemyLegalCount === 0) {
    result = { type: "stalemate", reason: "Stalemate \u2014 the queen has no legal move" };
  } else if (parts.half + (legal.piece === "p" || legal.captured ? 0 : 1) >= 100) {
    result = { type: "draw", reason: "Fifty-move rule" };
  }
  const ply = state.ply + 1;
  const deckMode = state.variant === "royalDeck";
  return {
    ...state,
    fen: newFen,
    royal,
    result,
    history: [...state.history, { ply, color: mover, text: san, from: legal.from, to: legal.to }],
    captured: capturedRec,
    lastMove: { from: legal.from, to: legal.to },
    lastMovedType: legal.piece,
    constraint: null,
    ply,
    mode: result ? "over" : deckMode ? "draw" : "move",
    drawer: result ? null : deckMode ? mover : null,
    drawn: null,
    drawnNullified: false
  };
}
function backRankSquaresRoyal(player) {
  const ranks = player === "w" ? [1, 2] : [8, 7];
  const out = [];
  for (const r of ranks) for (const f of "abcdefgh") out.push(`${f}${r}`);
  return out;
}
function placementResultRoyal(state, player, type, sq) {
  const parts = parseFen(state.fen);
  if (pieceOf(parts.grid, ...sqToRC(sq))) return null;
  if (!backRankSquaresRoyal(player).includes(sq)) return null;
  if (type === "q" || type === "k") return null;
  const g2 = parts.grid.map((row) => [...row]);
  const [r, c] = sqToRC(sq);
  g2[r][c] = player === "w" ? type.toUpperCase() : type;
  const fen2 = buildFen({ ...parts, grid: g2, turn: other(player), castling: "-", ep: "-", half: 0 });
  if (queenInCheck(fen2, player)) return null;
  if (queenInCheck(fen2, other(player))) return null;
  const enemyLegal = legalMovesFiltered({ ...state, fen: fen2, mode: "move", result: null });
  if (enemyLegal.length === 0) return null;
  return { fen: fen2 };
}
function applyRoyalPlacement(state, type, sq) {
  if (state.mode !== "placement" || state.result) return null;
  const player = parseFen(state.fen).turn;
  const res = placementResultRoyal(state, player, type, sq);
  if (!res) return null;
  const royal = updateExposure(state.royal ?? createRoyalState(state.fen), player, type, sq, false);
  const ply = state.ply + 1;
  return {
    ...state,
    fen: res.fen,
    royal,
    pending: { ...state.pending, [player]: null },
    constraint: null,
    lastMove: { from: sq, to: sq },
    lastMovedType: type,
    history: [...state.history, { ply, color: player, text: `+${type.toUpperCase()}@${sq}`, from: sq, to: sq }],
    ply,
    mode: "draw",
    drawer: player
  };
}
function swapResultRoyal(state, a, b, drawer) {
  const parts = parseFen(state.fen);
  const pa = pieceOf(parts.grid, ...sqToRC(a));
  const pb = pieceOf(parts.grid, ...sqToRC(b));
  if (!pa || !pb || a === b) return null;
  if (pa.type === pb.type && pa.color === pb.color) return null;
  const g2 = parts.grid.map((row) => [...row]);
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  const t = g2[r1][c1];
  g2[r1][c1] = g2[r2][c2];
  g2[r2][c2] = t;
  for (let c = 0; c < 8; c++) {
    const top = g2[0][c];
    const bot = g2[7][c];
    if (top && top.toLowerCase() === "p" || bot && bot.toLowerCase() === "p") return null;
  }
  if (!queenSquareInGrid(g2, "w") || !queenSquareInGrid(g2, "b")) return null;
  const fen2 = buildFen({ ...parts, grid: g2, turn: other(drawer), castling: "-", ep: "-", half: 0 });
  if (queenInCheck(fen2, drawer)) return null;
  const opp = other(drawer);
  const oppLegal = legalMovesFiltered({ ...state, fen: fen2, mode: "move", result: null });
  if (oppLegal.length === 0) return null;
  const changedQueens = [];
  ["w", "b"].forEach((col) => {
    if (queenSquareInGrid(parts.grid, col) !== queenSquareInGrid(g2, col)) changedQueens.push(col);
  });
  return { fen: fen2, changedQueens };
}
function afterSwap(state, drawer, changedQueens, queenSquaresAfter) {
  let royal = state.royal ?? createRoyalState(state.fen);
  for (const col of changedQueens) {
    const sq = queenSquaresAfter[col];
    if (sq) royal = noteQueenOccupied(royal, col, sq);
  }
  const before = royal.checkCount;
  royal = updateCheckCount(royal, state.fen, drawer, threeCheckOn(state));
  let s = { ...state, royal };
  if (threeCheckOn(state) && royal.checkCount >= 3 && royal.checkCount !== before) {
    s = {
      ...s,
      result: { type: "three-check", winner: drawer, reason: `${drawer === "w" ? "White" : "Black"} gave three checks to the royal queen` },
      mode: "over",
      drawer: null
    };
  }
  return s;
}

// src/chess-uno-hybrid-game/src/variants/monoArmy.ts
var isMono = (s) => {
  if (!s) return false;
  if ("army" in s) return true;
  return s.variant === "mono" || s.variant === "monoDeck";
};
var DRAFT_FILES = ["a", "b", "c", "f", "g", "h"];
var TOKEN_BUDGET = 8;
var MAX_ROOKS = 4;
var TOKEN_COST = { r: 2, b: 1, n: 1 };
var rankOf = (color) => color === "w" ? "1" : "8";
function countsOf(draft) {
  const c = { r: 0, b: 0, n: 0 };
  for (const f of DRAFT_FILES) {
    const t = draft[f];
    if (t === "r" || t === "b" || t === "n") c[t]++;
  }
  return c;
}
function validateBuildCounts(counts, bishopDark, bishopLight) {
  const reasons = [];
  const tokens = counts.r * 2 + counts.b + counts.n;
  const points = counts.r * 5 + counts.b * 3 + counts.n * 3;
  const pieces = counts.r + counts.b + counts.n;
  const dark = bishopDark ?? Math.ceil(counts.b / 2);
  const light = bishopLight ?? counts.b - dark;
  if (counts.r > MAX_ROOKS) reasons.push(`Too many rooks: ${counts.r} drafted, maximum ${MAX_ROOKS}.`);
  if (tokens > TOKEN_BUDGET) reasons.push(`Over budget: ${tokens}/${TOKEN_BUDGET} tokens.`);
  if (pieces > 6) reasons.push(`Too many pieces: ${pieces}, the back rank holds 6 drafted squares.`);
  if (tokens < TOKEN_BUDGET && pieces < 6) reasons.push("Unspent tokens and empty squares: spend all 8 tokens or fill all 6 squares.");
  if (Math.abs(dark - light) > 1) reasons.push(`Bishops must alternate square colors (${dark} dark / ${light} light).`);
  return {
    valid: reasons.length === 0,
    reasons,
    counts: { ...counts },
    tokens,
    points,
    pieces,
    emptyFiles: [],
    bishopDark: dark,
    bishopLight: light,
    castling: { kingside: counts.r >= 2, queenside: counts.r >= 1 }
  };
}
function validateDraft(draft, color = "w") {
  const counts = countsOf(draft);
  let bishopDark = 0;
  let bishopLight = 0;
  for (const f of DRAFT_FILES) {
    if (draft[f] !== "b") continue;
    if (squareColor(`${f}${rankOf(color)}`) === "dark") bishopDark++;
    else bishopLight++;
  }
  const rep = validateBuildCounts(counts, bishopDark, bishopLight);
  rep.emptyFiles = DRAFT_FILES.filter((f) => !draft[f]);
  rep.castling = { kingside: draft.h === "r", queenside: draft.a === "r" };
  for (const f of DRAFT_FILES) {
    const t = draft[f];
    if (t && t !== "r" && t !== "b" && t !== "n") rep.reasons.push(`Square ${f}${rankOf(color)} holds ${t.toUpperCase()} \u2014 only rook, bishop or knight can be drafted.`);
  }
  rep.valid = rep.reasons.length === 0;
  return rep;
}
var PRESETS = {
  standard: { name: "Standard", blurb: "2R + 2N + 2B \u2014 the full mixed army", draft: { a: "r", b: "n", c: "b", f: "b", g: "n", h: "r" } },
  balanced: { name: "Balanced", blurb: "2R + 4N \u2014 rooks plus knight mass", draft: { a: "r", b: "n", c: "n", f: "n", g: "n", h: "r" } },
  rookwall: { name: "Rook Wall", blurb: "4R \u2014 endgame dominance, two squares empty", draft: { a: "r", b: "r", g: "r", h: "r" } },
  knightswarm: { name: "Knight Swarm", blurb: "6N \u2014 pure fork density, no castling", draft: { a: "n", b: "n", c: "n", f: "n", g: "n", h: "n" } },
  bishopbattery: { name: "Bishop Battery", blurb: "6B \u2014 both colors covered, no castling", draft: { a: "b", b: "b", c: "b", f: "b", g: "b", h: "b" } }
};
var PRESET_ORDER = ["standard", "balanced", "rookwall", "knightswarm", "bishopbattery"];
function mirrorDraft(draft) {
  return { ...draft };
}
var shuffle2 = (arr, rng) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function arrangementForCounts(counts, color = "w", rng = Math.random) {
  const rank = rankOf(color);
  const darkFiles = DRAFT_FILES.filter((f) => squareColor(`${f}${rank}`) === "dark");
  const lightFiles = DRAFT_FILES.filter((f) => squareColor(`${f}${rank}`) === "light");
  for (let attempt = 0; attempt < 200; attempt++) {
    const draft = {};
    const free = new Set(DRAFT_FILES);
    const rookSpots = [];
    if (counts.r >= 1) rookSpots.push("a");
    if (counts.r >= 2) rookSpots.push("h");
    const extraRooks = Math.max(0, counts.r - rookSpots.length);
    rookSpots.push(...shuffle2(DRAFT_FILES.filter((f) => f !== "a" && f !== "h"), rng).slice(0, extraRooks));
    for (const f of rookSpots) {
      draft[f] = "r";
      free.delete(f);
    }
    const shuffledDark = shuffle2(darkFiles.filter((f) => free.has(f)), rng);
    const shuffledLight = shuffle2(lightFiles.filter((f) => free.has(f)), rng);
    let wantDark = Math.min(Math.ceil(counts.b / 2), shuffledDark.length);
    let wantLight = Math.min(counts.b - wantDark, shuffledLight.length);
    wantDark = Math.min(counts.b - wantLight, shuffledDark.length);
    let placedB = 0;
    for (const f of shuffledDark.slice(0, wantDark)) {
      draft[f] = "b";
      free.delete(f);
      placedB++;
    }
    for (const f of shuffledLight.slice(0, wantLight)) {
      draft[f] = "b";
      free.delete(f);
      placedB++;
    }
    if (placedB < counts.b) {
      for (const f of shuffle2([...free], rng)) {
        if (placedB >= counts.b) break;
        draft[f] = "b";
        free.delete(f);
        placedB++;
      }
    }
    let placedN = 0;
    for (const f of shuffle2([...free], rng)) {
      if (placedN >= counts.n) break;
      draft[f] = "n";
      free.delete(f);
      placedN++;
    }
    if (placedN < counts.n) continue;
    const rep = validateDraft(draft, color);
    const got = countsOf(draft);
    if (got.r === counts.r && got.b === counts.b && got.n === counts.n && rep.valid) return draft;
  }
  return null;
}
function allLegalBuilds() {
  const out = [];
  for (let r = 0; r <= MAX_ROOKS; r++)
    for (let b = 0; b <= 6; b++)
      for (let n = 0; n <= 6; n++) {
        const c = { r, b, n };
        if (validateBuildCounts(c).valid) out.push(c);
      }
  return out;
}
function backRankString(draft, color) {
  const upper = color === "w";
  const cell = (f) => {
    if (f === "d") return upper ? "Q" : "q";
    if (f === "e") return upper ? "K" : "k";
    const t = draft[f];
    if (!t) return "";
    return upper ? t.toUpperCase() : t;
  };
  let s = "";
  let empties = 0;
  for (const f of "abcdefgh") {
    const ch = cell(f);
    if (!ch) empties++;
    else {
      if (empties) s += empties;
      empties = 0;
      s += ch;
    }
  }
  if (empties) s += empties;
  return s;
}
function castlingRights(white, black) {
  let s = "";
  if (white.h === "r") s += "K";
  if (white.a === "r") s += "Q";
  if (black.h === "r") s += "k";
  if (black.a === "r") s += "q";
  return s || "-";
}
function setupBoard(whiteDraft, blackDraft) {
  const placement = [
    backRankString(blackDraft, "b"),
    "pppppppp",
    "8",
    "8",
    "8",
    "8",
    "PPPPPPPP",
    backRankString(whiteDraft, "w")
  ].join("/");
  return `${placement} w ${castlingRights(whiteDraft, blackDraft)} - 0 1`;
}
function createMonoState(whiteDraft, blackDraft) {
  const armyOf = (d) => {
    const c = countsOf(d);
    const out = {};
    if (c.r) out.r = c.r;
    if (c.b) out.b = c.b;
    if (c.n) out.n = c.n;
    return out;
  };
  return {
    army: { w: armyOf(whiteDraft), b: armyOf(blackDraft) },
    emptySquares: [
      ...DRAFT_FILES.filter((f) => !whiteDraft[f]).map((f) => `${f}1`),
      ...DRAFT_FILES.filter((f) => !blackDraft[f]).map((f) => `${f}8`)
    ]
  };
}
function armyBadge(army) {
  const parts = [];
  if (army.r) parts.push(`${army.r}R`);
  if (army.n) parts.push(`${army.n}N`);
  if (army.b) parts.push(`${army.b}B`);
  return parts.join(" ") || "\u2014";
}
function isCastlingAvailable(state, color) {
  const clear = { kingside: false, queenside: false };
  const { grid, castling } = parseFen(state.fen);
  const rookAt = (sq) => {
    const p = pieceAt(grid, sq);
    return !!p && p.type === "r" && p.color === color;
  };
  if (color === "w") {
    clear.kingside = castling.includes("K") && rookAt("h1");
    clear.queenside = castling.includes("Q") && rookAt("a1");
  } else {
    clear.kingside = castling.includes("k") && rookAt("h8");
    clear.queenside = castling.includes("q") && rookAt("a8");
  }
  return clear;
}
function canCastleNow(state, color) {
  const avail = isCastlingAvailable(state, color);
  if (!avail.kingside && !avail.queenside) return false;
  const kingFrom = color === "w" ? "e1" : "e8";
  const fen = state.fen.split(" ");
  fen[1] = color;
  return legalMoves(fen.join(" ")).some((m) => m.piece === "k" && m.from === kingFrom && Math.abs(m.to.charCodeAt(0) - m.from.charCodeAt(0)) === 2);
}
function allowedPromotions(state, color) {
  const army = state.mono?.army[color];
  const out = ["q"];
  if (!army) return ["q", "r", "b", "n"];
  if (army.r) out.push("r");
  if (army.b) out.push("b");
  if (army.n) out.push("n");
  return out;
}
var PRESET_COUNTS = {
  standard: { r: 2, b: 2, n: 2 },
  balanced: { r: 2, b: 0, n: 4 },
  rookwall: { r: 4, b: 0, n: 0 },
  knightswarm: { r: 0, b: 0, n: 6 },
  bishopbattery: { r: 0, b: 6, n: 0 }
};
function buildMatchScore(mine, opp) {
  const rep = validateBuildCounts(mine);
  let score = rep.points * 10;
  score -= rep.pieces < 6 ? (6 - rep.pieces) * 14 : 0;
  if (mine.r >= 2) score += 10;
  else if (mine.r === 1) score += 4;
  if (mine.b > 0 && mine.b < 6) score += 6;
  if (opp) {
    score += mine.n * opp.r * 3;
    score += mine.b * opp.n * 3;
    score += mine.r * opp.b * 2;
    score += mine.r * opp.r * 1;
    if (opp.r === 0) score += 8;
    if (opp.n >= 5) score += mine.b * 4;
    if (opp.b >= 5) score += mine.n * 4;
  }
  return score;
}
function draftAI(difficulty, opponentDraft, color = "w") {
  const oppCounts = opponentDraft ? countsOf(opponentDraft) : null;
  const pick = (pool) => PRESET_COUNTS[pool[Math.floor(Math.random() * pool.length)]];
  const bestOf = (builds) => builds.reduce((best, c) => buildMatchScore(c, oppCounts) > buildMatchScore(best, oppCounts) ? c : best, builds[0]);
  let counts;
  switch (difficulty) {
    case "easy":
      counts = PRESET_COUNTS.standard;
      break;
    case "medium":
      counts = pick(["standard", "balanced"]);
      break;
    case "advanced":
      counts = pick(["balanced", "rookwall", "standard"]);
      break;
    case "super":
      counts = bestOf(PRESET_ORDER.map((p) => PRESET_COUNTS[p]));
      break;
    case "ultimate":
      counts = bestOf(allLegalBuilds());
      break;
  }
  const arranged = arrangementForCounts(counts, color, Math.random);
  if (arranged && validateDraft(arranged, color).valid) return arranged;
  return arrangementForCounts(PRESET_COUNTS.standard, color, () => 0.5) ?? { ...PRESETS.standard.draft };
}

// src/chess-uno-hybrid-game/src/variants/threeCheck.ts
var isRush = (s) => {
  if (!s) return false;
  if ("target" in s) return true;
  return s.variant === "rush" || s.variant === "rushDeck";
};
var RUSH_MIN = 5;
var RUSH_MAX = 15;
function targetConfig(n) {
  const t = Math.round(Number.isFinite(n) ? n : 10);
  return { target: Math.max(RUSH_MIN, Math.min(RUSH_MAX, t)) };
}
function positionKey(fen) {
  const p = fen.split(" ");
  return `${p[0]} ${p[1] ?? "w"} ${p[2] ?? "-"} ${p[3] ?? "-"}`;
}
function createRushState(fen, target) {
  return {
    target: targetConfig(target).target,
    checkCount: { w: 0, b: 0 },
    positions: { [positionKey(fen)]: 1 }
  };
}
function updateCheckCount2(state, mover, gaveCheck) {
  if (!state.rush || !gaveCheck || state.result) return state;
  const rush = {
    ...state.rush,
    checkCount: { ...state.rush.checkCount, [mover]: state.rush.checkCount[mover] + 1 }
  };
  if (rush.checkCount[mover] >= rush.target) {
    return {
      ...state,
      rush,
      result: {
        type: "three-check",
        winner: mover,
        via: "rush-target",
        reason: `${mover === "w" ? "White" : "Black"} reached ${rush.target} checks \u2014 Check Rush!`
      },
      mode: "over",
      drawer: null
    };
  }
  return { ...state, rush };
}
function notePosition(state) {
  if (!state.rush || state.result) return state;
  const key2 = positionKey(state.fen);
  const count = (state.rush.positions[key2] ?? 0) + 1;
  const rush = { ...state.rush, positions: { ...state.rush.positions, [key2]: count } };
  if (count >= 3) {
    return {
      ...state,
      rush,
      result: { type: "draw", reason: "Threefold repetition" },
      mode: "over",
      drawer: null
    };
  }
  return { ...state, rush };
}
function finishRushEvent(state, mover, gaveCheck) {
  let s = updateCheckCount2(state, mover, gaveCheck);
  if (!s.result) s = notePosition(s);
  return s;
}

// src/chess-uno-hybrid-game/src/engine/cards.ts
function swapResult(fen, a, b, drawer, state) {
  if (state && isRoyal(state)) {
    const r = swapResultRoyal(state, a, b, drawer);
    return r ? { fen: r.fen, changedQueens: r.changedQueens } : null;
  }
  const { grid } = parseFen(fen);
  const pa = pieceAt(grid, a);
  const pb = pieceAt(grid, b);
  if (!pa || !pb || a === b) return null;
  if (pa.type === pb.type && pa.color === pb.color) return null;
  const res = positionAfterEdit(
    fen,
    (g) => {
      const [r1, c1] = sqToRC(a);
      const [r2, c2] = sqToRC(b);
      const t = g[r1][c1];
      g[r1][c1] = g[r2][c2];
      g[r2][c2] = t;
    },
    other(drawer)
  );
  if (!res) return null;
  if (res.chess.isCheckmate() || res.chess.isStalemate()) return null;
  return res;
}
function occupiedSquares(fen) {
  const { grid } = parseFen(fen);
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c]) out.push(rcToSq(r, c));
  return out;
}
function legalSwaps(fen, drawer, state) {
  const sqs = occupiedSquares(fen);
  const out = [];
  for (let i = 0; i < sqs.length; i++) {
    for (let j = i + 1; j < sqs.length; j++) {
      if (swapResult(fen, sqs[i], sqs[j], drawer, state)) out.push([sqs[i], sqs[j]]);
    }
  }
  return out;
}
function swapPartners(fen, a, drawer, state) {
  return occupiedSquares(fen).filter((s) => s !== a && swapResult(fen, a, s, drawer, state));
}
var PLACEABLE = {
  supports: ["r", "b", "n"],
  minor: ["n", "b"]
};
function backRankSquares(player) {
  const ranks = player === "w" ? [1, 2] : [8, 7];
  const out = [];
  for (const r of ranks) for (const f of "abcdefgh") out.push(`${f}${r}`);
  return out;
}
function placementResult(fen, player, type, sq, state) {
  if (state && isRoyal(state)) {
    const r = placementResultRoyal(state, player, type, sq);
    return r ? { fen: r.fen, chess: void 0 } : null;
  }
  const { grid } = parseFen(fen);
  if (pieceAt(grid, sq)) return null;
  if (!backRankSquares(player).includes(sq)) return null;
  const res = positionAfterEdit(
    fen,
    (g) => {
      const [r, c] = sqToRC(sq);
      g[r][c] = player === "w" ? type.toUpperCase() : type;
    },
    other(player)
  );
  if (!res) return null;
  if (res.chess.isCheckmate()) return null;
  if (!isRush(state) && res.chess.isCheck()) return null;
  if (res.chess.isStalemate()) return null;
  return res;
}
function placementOptions(fen, player, kind, state) {
  const out = [];
  for (const type of PLACEABLE[kind]) {
    const squares = backRankSquares(player).filter((sq) => placementResult(fen, player, type, sq, state));
    if (squares.length) out.push({ type, squares });
  }
  return out;
}
function constraintMatches(c, m) {
  switch (c.kind) {
    case "capture":
      return m.isCapture();
    case "pawn":
      return m.piece === "p";
    case "copycat":
    case "wild":
      return m.piece === c.pieceType;
    case "quiet":
      return !m.isCapture();
    case "color":
      return squareColor(m.from) === c.squareColor;
    case "check":
      return m.san.includes("+") || m.san.includes("#");
  }
}
function constraintText(c) {
  const who = c.target === "w" ? "White" : "Black";
  switch (c.kind) {
    case "capture":
      return `${who} must capture`;
    case "pawn":
      return `${who} must move a pawn`;
    case "copycat":
      return `${who} must move a ${PIECE_NAMES[c.pieceType]}`;
    case "wild":
      return `${who} must move a ${PIECE_NAMES[c.pieceType]}`;
    case "quiet":
      return `${who} must make a non-capturing move`;
    case "color":
      return `${who} must move a piece standing on a ${c.squareColor} square`;
    case "check":
      return `${who} must give check`;
  }
}
function sideInCheck(state) {
  return isRoyal(state) ? queenInCheck(state.fen, turnOf(state.fen)) : inCheck(state.fen);
}
function getLegalMoves(state) {
  let all = isRoyal(state) ? legalMovesFiltered(state) : legalMoves(state.fen);
  if (isMono(state)) {
    const allowed = allowedPromotions(state, turnOf(state.fen));
    all = all.filter((m) => !m.promotion || allowed.includes(m.promotion));
  }
  const c = state.constraint;
  if (!c || c.target !== turnOf(state.fen)) return all;
  const filtered = all.filter((m) => constraintMatches(c, m));
  return filtered.length ? filtered : all;
}
function pendingWillExecute(state, player) {
  const kind = state.pending[player];
  if (!kind) return false;
  if (isRoyal(state) ? queenInCheck(state.fen, player) : inCheck(state.fen)) return false;
  return placementOptions(state.fen, player, kind, state).length > 0;
}
function addLog(state, entry) {
  const id = (state.log[0]?.id ?? 0) + 1;
  return { ...state, log: [{ id, ...entry }, ...state.log].slice(0, 60) };
}
var colorName = (c) => c === "w" ? "White" : "Black";
var pendingLabel = (k) => k === "supports" ? "Add Supports" : "Add Minor Piece";
function startTurn(state) {
  if (state.result) return { ...state, mode: "over" };
  const turn = turnOf(state.fen);
  let s = { ...state, mode: "move" };
  const kind = s.pending[turn];
  if (kind) {
    if (sideInCheck(s)) {
      s = { ...s, pending: { ...s.pending, [turn]: null } };
      s = addLog(s, { by: turn, text: `${pendingLabel(kind)} fizzled \u2014 ${colorName(turn)} is in check and must answer it.`, fizzled: true });
    } else if (placementOptions(s.fen, turn, kind, s).length === 0) {
      s = { ...s, pending: { ...s.pending, [turn]: null } };
      s = addLog(s, { by: turn, text: `${pendingLabel(kind)} fizzled \u2014 no legal square.`, fizzled: true });
    } else {
      s = { ...s, mode: "placement" };
    }
  }
  return s;
}
function finish(state, card, message, fizzled, patch = {}) {
  const drawer = state.drawer;
  let s = {
    ...state,
    ...patch,
    discard: [...state.discard, card],
    drawn: null,
    drawnNullified: false,
    drawer: null,
    redrawChain: 0,
    mode: "move"
  };
  s = addLog(s, { by: drawer, card, text: message, fizzled });
  return startTurn(s);
}
function finishNullified(state) {
  const card = state.drawn;
  return finish(state, card, `${cardName(card)} nullified by Skip \u2014 no effect.`, true);
}
var CONSTRAINT_KIND = {
  capture: "capture",
  pawn: "pawn",
  copycat: "copycat",
  quiet: "quiet",
  color: "color",
  checkOrder: "check",
  wild: "wild"
};
function resolveCard(state, card, choice) {
  const drawer = state.drawer;
  const opp = other(drawer);
  const who = colorName(drawer);
  const name = cardName(card);
  const fizzled = (why) => ({
    state: finish(state, card, `${name} fizzled \u2014 ${why}`, true),
    status: "fizzled",
    message: why
  });
  const resolved = (msg, patch = {}, extra = {}) => ({
    state: finish(state, card, msg, false, patch),
    status: "resolved",
    message: msg,
    ...extra
  });
  switch (card.kind) {
    case "number":
      return resolved(`${name}: no effect.`);
    case "skip":
      return resolved(`Skip: ${colorName(opp)}'s next card will be nullified.`, { skipFor: opp });
    case "reverse": {
      if (state.reverseMode === "rotate") {
        return resolved("Reverse: swap sides \u2014 each player now controls the other colour.", { reverseCount: state.reverseCount + 1 });
      }
      if (isRoyal(state)) {
        if (queenInCheck(state.fen, opp)) return fizzled(`${colorName(opp)} is in check.`);
        const p = parseFen(state.fen);
        const fen = buildFen({ ...p, turn: drawer, castling: "-", ep: "-" });
        const extraMoves = legalMovesFiltered({ ...state, fen, mode: "move", result: null });
        if (extraMoves.length === 0) return fizzled("no legal extra move.");
        return resolved(`Reverse: ${who} takes another turn!`, { fen });
      }
      if (inCheck(state.fen)) return fizzled(`${colorName(opp)} is in check.`);
      const flipped = flipTurn(state.fen);
      if (!flipped) return fizzled("an extra turn is not possible here.");
      if (flipped.chess.isCheckmate() || flipped.chess.isStalemate()) return fizzled("no legal extra move.");
      return resolved(`Reverse: ${who} takes another turn!`, { fen: flipped.fen });
    }
    case "redraw": {
      if (state.redrawChain >= 10) return fizzled("too many redraws in a row.");
      const s = addLog(
        { ...state, discard: [...state.discard, card], drawn: null, drawnNullified: false, redrawChain: state.redrawChain + 1, mode: "draw" },
        { by: drawer, card, text: "Redraw: discard and draw again." }
      );
      return { state: s, status: "redraw", message: "Redraw: drawing again\u2026" };
    }
    case "swap": {
      const swaps = legalSwaps(state.fen, drawer, state);
      if (swaps.length === 0) return fizzled("no legal swap exists.");
      if (!choice?.swap) return { state, status: "needsChoice", choice: "swap", message: "Choose two pieces to swap." };
      const [a, b] = choice.swap;
      const res = swapResult(state.fen, a, b, drawer, state);
      if (!res) return { state, status: "invalid", message: "That swap is illegal (check or checkmate)." };
      const { grid } = parseFen(state.fen);
      const pa = pieceAt(grid, a);
      const pb = pieceAt(grid, b);
      const givesRoyalCheck = isRoyal(state) && queenInCheck(res.fen, opp);
      const givesRushCheck = isRush(state) && !!res.chess?.isCheck();
      const msg = `Piece Swap: ${PIECE_NAMES[pa.type]} (${a}) \u21C4 ${PIECE_NAMES[pb.type]} (${b}).${givesRoyalCheck || givesRushCheck ? " Check!" : ""}`;
      const out = resolved(msg, { fen: res.fen, lastMove: null }, { swap: { a, b } });
      if (isRoyal(state)) {
        const changed = res.changedQueens ?? [];
        const qs = {};
        ["w", "b"].forEach((col) => {
          const q = queenSquare(res.fen, col);
          if (q) qs[col] = q;
        });
        return { ...out, state: afterSwap(out.state, drawer, changed, qs) };
      }
      if (isRush(state)) {
        const rc = res.chess;
        const gave = !!rc && rc.isCheck() && !rc.isCheckmate();
        return { ...out, state: finishRushEvent(out.state, drawer, gave) };
      }
      return out;
    }
    case "supports":
    case "minor": {
      const kind = card.kind;
      const msg = `${name}: ${who} will place a piece on their next turn instead of moving.`;
      return resolved(msg, { pending: { ...state.pending, [drawer]: kind } });
    }
    default: {
      const ckind = CONSTRAINT_KIND[card.kind];
      if (!ckind) return fizzled("unknown card.");
      const c = { kind: ckind, target: opp, source: card.kind };
      if (card.kind === "checkOrder" && (isRoyal(state) ? queenInCheck(state.fen, opp) : inCheck(state.fen))) {
        return fizzled(`${colorName(opp)} is in check and must answer it.`);
      }
      if (card.kind === "wild") {
        if (!choice?.pieceType) return { state, status: "needsChoice", choice: "pieceType", message: "Name a piece type." };
        c.pieceType = choice.pieceType;
      }
      if (card.kind === "color") {
        if (!choice?.squareColor) return { state, status: "needsChoice", choice: "squareColor", message: "Name a square color." };
        c.squareColor = choice.squareColor;
      }
      if (card.kind === "copycat") {
        if (!state.lastMovedType) return fizzled("there is no moved piece to copy.");
        c.pieceType = state.lastMovedType;
      }
      if (pendingWillExecute(state, opp)) {
        return fizzled(`${colorName(opp)} will place a piece instead of moving.`);
      }
      const matching = (isRoyal(state) ? legalMovesFiltered(state) : legalMoves(state.fen)).filter((m) => constraintMatches(c, m));
      if (matching.length === 0) {
        return fizzled(`${colorName(opp)} has no legal move that satisfies it.`);
      }
      return resolved(`${name}${c.pieceType ? ` (${PIECE_NAMES[c.pieceType]})` : ""}${c.squareColor ? ` (${c.squareColor})` : ""}: ${constraintText(c)}.`, {
        constraint: c
      });
    }
  }
}

// src/chess-uno-hybrid-game/src/variants/crazyhouse.ts
var isCrazy = (s) => {
  if (!s) return false;
  if ("reserve" in s) return true;
  return s.variant === "crazyhouse";
};
var pawnDropAllowed = (square) => square[1] !== "1" && square[1] !== "8";
var emptySquares = (fen) => {
  const { grid } = parseFen(fen);
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) out.push(rcToSq(r, c));
  return out;
};
function positionKey2(state) {
  const p = state.fen.split(" ");
  const res = state.crazy?.reserve ?? { w: [], b: [] };
  const pack = (a) => [...a].sort().join("");
  return `${p[0]} ${p[1] ?? "w"} ${p[2] ?? "-"} ${p[3] ?? "-"} |w:${pack(res.w)}|b:${pack(res.b)}`;
}
function createCrazyState(fen) {
  const st = { reserve: { w: [], b: [] }, positions: {} };
  st.positions[positionKey2({ fen, crazy: st })] = 1;
  return st;
}
function addToReserve(state, color, capturedPiece) {
  const cur = state.crazy ?? createCrazyState(state.fen);
  return {
    ...cur,
    positions: cur.positions,
    reserve: { ...cur.reserve, [color]: [...cur.reserve[color], capturedPiece] }
  };
}
function dropResultFen(fen, color, piece, to) {
  const p = parseFen(fen);
  const [r, c] = sqToRC(to);
  if (p.grid[r][c]) return null;
  p.grid[r][c] = color === "w" ? piece.toUpperCase() : piece;
  p.castling = sanitizeCastling(p.grid, p.castling);
  p.ep = "-";
  p.half = 0;
  if (color === "b") p.full += 1;
  p.turn = other(color);
  const out = buildFen(p);
  const chess = tryLoad(out);
  return chess ? { fen: out, chess } : null;
}
function isLegalDrop(state, drop, color) {
  const reserve = state.crazy?.reserve[color] ?? [];
  if (!reserve.includes(drop.piece)) return false;
  if (drop.piece === "k") return false;
  const { grid } = parseFen(state.fen);
  if (pieceAt(grid, drop.to)) return false;
  if (drop.piece === "p" && !pawnDropAllowed(drop.to)) return false;
  const res = dropResultFen(state.fen, color, drop.piece, drop.to);
  if (!res) return false;
  const parts = res.fen.split(" ");
  parts[1] = color;
  const probe = tryLoad(parts.join(" "));
  return !!probe && !probe.isCheck();
}
function generateDropMoves(state, color) {
  const reserve = state.crazy?.reserve[color] ?? [];
  if (!reserve.length) return [];
  const types = [...new Set(reserve)];
  const out = [];
  for (const piece of types) {
    for (const to of emptySquares(state.fen)) {
      if (piece === "p" && !pawnDropAllowed(to)) continue;
      if (isLegalDrop(state, { piece, to }, color)) out.push({ type: "drop", piece, to });
    }
  }
  return out;
}
function crazyLegalMoves(state) {
  const normals = legalMoves(state.fen).map((m) => ({
    type: "move",
    from: m.from,
    to: m.to,
    promotion: m.promotion,
    captured: m.captured,
    piece: m.piece
  }));
  return [...normals, ...generateDropMoves(state, turnOf(state.fen))];
}
function noteCrazyPosition(state) {
  if (!state.crazy || state.result) return state;
  const key2 = positionKey2(state);
  const count = (state.crazy.positions[key2] ?? 0) + 1;
  const next = { ...state, crazy: { ...state.crazy, positions: { ...state.crazy.positions, [key2]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };
  }
  return next;
}
function finishCrazyEvent(state, mover, chessAfter, opts) {
  if (state.result) return state;
  const oppReplies = crazyLegalMoves(state);
  if (oppReplies.length === 0) {
    if (chessAfter.isCheck()) {
      return {
        ...state,
        mode: "over",
        result: {
          type: "checkmate",
          winner: mover,
          ...opts.drop ? { via: "drop" } : {},
          reason: opts.drop ? `Drop mate! ${mover === "w" ? "White" : "Black"} wins.` : "Checkmate"
        }
      };
    }
    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };
  }
  let s = noteCrazyPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };
  }
  const reservesEmpty = (s.crazy?.reserve.w.length ?? 0) === 0 && (s.crazy?.reserve.b.length ?? 0) === 0;
  if (reservesEmpty && chessAfter.isInsufficientMaterial()) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };
  }
  return s;
}
var dropNotation = (piece, to) => `${piece.toUpperCase()}@${to}`;
var RESERVE_ORDER = ["q", "r", "b", "n", "p"];
function reserveSummary(reserve) {
  return [...reserve].sort((a, b) => RESERVE_ORDER.indexOf(a) - RESERVE_ORDER.indexOf(b)).map((t) => t.toUpperCase()).join(" ");
}

// src/chess-uno-hybrid-game/src/variants/fogOfWar.ts
var isFog = (s) => {
  if (!s) return false;
  if ("variant" in s) return s.variant === "fog";
  return "positions" in s && !("checkCount" in s);
};
var inBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
var KNIGHT_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
var KING_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
var DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function pieceRangeOnGrid(grid, square) {
  const out = /* @__PURE__ */ new Set();
  const pc = pieceAt(grid, square);
  if (!pc) return out;
  const [r, c] = sqToRC(square);
  const add = (rr, cc) => {
    if (inBoard(rr, cc)) out.add(rcToSq(rr, cc));
  };
  if (pc.type === "p") {
    const dir = pc.color === "w" ? -1 : 1;
    const startRow = pc.color === "w" ? 6 : 1;
    add(r + dir, c);
    if (r === startRow && inBoard(r + dir, c) && !grid[r + dir][c] && inBoard(r + 2 * dir, c) && !grid[r + 2 * dir][c]) {
      add(r + 2 * dir, c);
    }
    add(r + dir, c - 1);
    add(r + dir, c + 1);
    return out;
  }
  if (pc.type === "n" || pc.type === "k") {
    for (const [dr, dc] of pc.type === "n" ? KNIGHT_OFF : KING_OFF) add(r + dr, c + dc);
    return out;
  }
  const dirs = pc.type === "b" ? DIAG : pc.type === "r" ? ORTH : [...DIAG, ...ORTH];
  for (const [dr, dc] of dirs) {
    let rr = r + dr;
    let cc = c + dc;
    while (inBoard(rr, cc)) {
      out.add(rcToSq(rr, cc));
      if (grid[rr][cc]) break;
      rr += dr;
      cc += dc;
    }
  }
  return out;
}
function computeVisibility(state, color) {
  const { grid } = parseFen(state.fen);
  const out = /* @__PURE__ */ new Set();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pcColor = ch === ch.toUpperCase() ? "w" : "b";
      if (pcColor !== color) continue;
      const sq = rcToSq(r, c);
      out.add(sq);
      for (const s of pieceRangeOnGrid(grid, sq)) out.add(s);
    }
  }
  return out;
}
function visibleEnemyPieces(state, color) {
  const vis = computeVisibility(state, color);
  const { grid } = parseFen(state.fen);
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pcColor = ch === ch.toUpperCase() ? "w" : "b";
      if (pcColor === color) continue;
      const sq = rcToSq(r, c);
      if (vis.has(sq)) out.push({ square: sq, piece: ch.toLowerCase() });
    }
  }
  return out;
}
function fogLegalMoves(state) {
  const fen = state.fen;
  const parts = fen.split(" ");
  const ep = parts[3] ?? "-";
  const turn = turnOf(fen);
  const { grid } = parseFen(fen);
  const moves = [];
  const push = (from, to, piece, captured, promotion, enPassant) => {
    moves.push({ from, to, piece, captured, promotion, enPassant });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const color = ch === ch.toUpperCase() ? "w" : "b";
      if (color !== turn) continue;
      const type = ch.toLowerCase();
      const from = rcToSq(r, c);
      if (type === "p") {
        const dir = color === "w" ? -1 : 1;
        const startRow = color === "w" ? 6 : 1;
        const promoRow = color === "w" ? 0 : 7;
        const fwdR = r + dir;
        if (inBoard(fwdR, c) && !grid[fwdR][c]) {
          const to = rcToSq(fwdR, c);
          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);
          else push(from, to, "p");
          const dblR = r + 2 * dir;
          if (r === startRow && inBoard(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (!inBoard(fwdR, cc)) continue;
          const to = rcToSq(fwdR, cc);
          const target = grid[fwdR][cc];
          if (target) {
            const tc = target === target.toUpperCase() ? "w" : "b";
            if (tc !== color) {
              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);
              else push(from, to, "p", target.toLowerCase());
            }
          } else if (to === ep) {
            const capSq = rcToSq(r, cc);
            const cap = pieceAt(grid, capSq);
            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);
          }
        }
        continue;
      }
      if (type === "n" || type === "k") {
        for (const [dr, dc] of type === "n" ? KNIGHT_OFF : KING_OFF) {
          const rr = r + dr;
          const cc = c + dc;
          if (!inBoard(rr, cc)) continue;
          const t = grid[rr][cc];
          if (!t) push(from, rcToSq(rr, cc), type);
          else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());
          }
        }
        continue;
      }
      const dirs = type === "b" ? DIAG : type === "r" ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (inBoard(rr, cc)) {
          const t = grid[rr][cc];
          const to = rcToSq(rr, cc);
          if (!t) {
            push(from, to, type);
          } else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, to, type, t.toLowerCase());
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  return moves;
}
function positionKey3(state) {
  const p = state.fen.split(" ");
  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;
}
function createFogState(fen) {
  return { positions: { [positionKey3({ fen })]: 1 } };
}
function noteFogPosition(state) {
  if (!state.fog || state.result) return state;
  const key2 = positionKey3(state);
  const count = (state.fog.positions[key2] ?? 0) + 1;
  const next = { ...state, fog: { positions: { ...state.fog.positions, [key2]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };
  }
  return next;
}
function insuffMaterialFen(fen) {
  const { grid } = parseFen(fen);
  const minors = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const t = ch.toLowerCase();
      if (t === "p" || t === "r" || t === "q") return false;
      if (t === "b" || t === "n") minors.push({ type: t, sq: rcToSq(r, c) });
    }
  }
  if (minors.length <= 1) return true;
  return minors.length === 2 && minors.every((m) => m.type === "b") && squareColor(minors[0].sq) === squareColor(minors[1].sq);
}
function fogFenAfter(state, move) {
  const p = parseFen(state.fen);
  const [fr, fc] = sqToRC(move.from);
  const [tr, tc] = sqToRC(move.to);
  const pieceCh = p.grid[fr][fc];
  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";
  let capturedType;
  const targetCh = p.grid[tr][tc];
  if (targetCh) capturedType = targetCh.toLowerCase();
  p.grid[fr][fc] = null;
  if (move.enPassant) {
    p.grid[fr][tc] = null;
    capturedType = "p";
  }
  const placedType = move.promotion ?? pieceCh.toLowerCase();
  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;
  const isDouble = move.piece === "p" && Math.abs(tr - fr) === 2;
  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";
  p.castling = "-";
  p.half = move.piece === "p" || capturedType ? 0 : p.half + 1;
  if (mover === "b") p.full += 1;
  p.turn = other(mover);
  return { fen: buildFen(p), capturedType };
}
function finishFogEvent(state, mover, capturedType) {
  if (state.result) return state;
  if (capturedType === "k") {
    return {
      ...state,
      mode: "over",
      result: { type: "checkmate", winner: mover, via: "king-capture", reason: `King captured \u2014 ${mover === "w" ? "White" : "Black"} wins!` }
    };
  }
  if (fogLegalMoves(state).length === 0) {
    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };
  }
  let s = noteFogPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };
  }
  if (insuffMaterialFen(s.fen)) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };
  }
  return s;
}

// src/chess-uno-hybrid-game/src/variants/progressiveMarseillais.ts
var isProg = (s) => {
  if (!s) return false;
  if ("variant" in s) return s.variant === "progressive";
  return "turnIndex" in s;
};
var turnNForIndex = (submode, turnIndex) => submode === "progressive" ? turnIndex + 1 : turnIndex === 0 ? 1 : 2;
var colorOfTurn = (turnIndex) => turnIndex % 2 === 0 ? "w" : "b";
var formatN = (n) => n > 10 ? "10+" : String(n);
function createProgState(fen, opts = {}) {
  const st = {
    submode: opts.submode ?? "marseillais",
    passingThrough: opts.passingThrough ?? true,
    captureKing: opts.captureKing ?? false,
    turnIndex: 0,
    turnN: 1,
    movesRemaining: 1,
    movesMadeThisTurn: 0,
    turnMoves: [],
    lastTurnSummary: null,
    lastSingleMove: null,
    positions: {}
  };
  st.positions = { [positionKey4({ fen })]: 1 };
  return st;
}
var progOf = (state) => state.prog ?? createProgState(state.fen);
function positionKey4(state) {
  const p = state.fen.split(" ");
  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;
}
var inBoard2 = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
var KNIGHT_OFF2 = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
var KING_OFF2 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
var DIAG2 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var ORTH2 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function properAttackSquares(grid, square) {
  const out = /* @__PURE__ */ new Set();
  const pc = pieceAt(grid, square);
  if (!pc) return out;
  const [r, c] = sqToRC(square);
  const add = (rr, cc) => {
    if (inBoard2(rr, cc)) out.add(rcToSq(rr, cc));
  };
  if (pc.type === "p") {
    const dir = pc.color === "w" ? -1 : 1;
    add(r + dir, c - 1);
    add(r + dir, c + 1);
    return out;
  }
  if (pc.type === "n" || pc.type === "k") {
    for (const [dr, dc] of pc.type === "n" ? KNIGHT_OFF2 : KING_OFF2) add(r + dr, c + dc);
    return out;
  }
  const dirs = pc.type === "b" ? DIAG2 : pc.type === "r" ? ORTH2 : [...DIAG2, ...ORTH2];
  for (const [dr, dc] of dirs) {
    let rr = r + dr;
    let cc = c + dc;
    while (inBoard2(rr, cc)) {
      out.add(rcToSq(rr, cc));
      if (grid[rr][cc]) break;
      rr += dr;
      cc += dc;
    }
  }
  return out;
}
function isSquareAttacked(grid, sq, by) {
  const [tr, tc] = sqToRC(sq);
  const want = (type) => by === "w" ? type.toUpperCase() : type;
  const pawnRow = by === "w" ? tr + 1 : tr - 1;
  for (const dc of [-1, 1]) if (inBoard2(pawnRow, tc + dc) && grid[pawnRow][tc + dc] === want("p")) return true;
  for (const [dr, dc] of KNIGHT_OFF2) if (inBoard2(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want("n")) return true;
  for (const [dr, dc] of KING_OFF2) if (inBoard2(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want("k")) return true;
  for (const [dr, dc] of DIAG2) {
    let rr = tr + dr;
    let cc = tc + dc;
    while (inBoard2(rr, cc)) {
      const ch = grid[rr][cc];
      if (ch) {
        if (ch === want("b") || ch === want("q")) return true;
        break;
      }
      rr += dr;
      cc += dc;
    }
  }
  for (const [dr, dc] of ORTH2) {
    let rr = tr + dr;
    let cc = tc + dc;
    while (inBoard2(rr, cc)) {
      const ch = grid[rr][cc];
      if (ch) {
        if (ch === want("r") || ch === want("q")) return true;
        break;
      }
      rr += dr;
      cc += dc;
    }
  }
  return false;
}
function isKingInCheck(fen, color) {
  const ks = kingSquare(fen, color);
  if (!ks) return false;
  const { grid } = parseFen(fen);
  return isSquareAttacked(grid, ks, other(color));
}
function attackersOf(fen, color) {
  const ks = kingSquare(fen, color);
  if (!ks) return [];
  const { grid } = parseFen(fen);
  const enemy = other(color);
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc = ch === ch.toUpperCase() ? "w" : "b";
      if (pc !== enemy) continue;
      const sq = rcToSq(r, c);
      if (properAttackSquares(grid, sq).has(ks)) out.push({ square: sq, piece: ch.toLowerCase() });
    }
  }
  return out;
}
var withTurn = (fen, color) => {
  const parts = fen.split(" ");
  parts[1] = color;
  return parts.join(" ");
};
function progFenAfter(fen, move) {
  const p = parseFen(fen);
  const [fr, fc] = sqToRC(move.from);
  const [tr, tc] = sqToRC(move.to);
  const pieceCh = p.grid[fr][fc];
  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";
  let capturedType;
  const targetCh = p.grid[tr][tc];
  if (targetCh) capturedType = targetCh.toLowerCase();
  p.grid[fr][fc] = null;
  if (move.enPassant) {
    p.grid[fr][tc] = null;
    capturedType = "p";
  }
  const placedType = move.promotion ?? pieceCh.toLowerCase();
  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;
  if (move.castling === "k") {
    p.grid[fr][5] = p.grid[fr][7];
    p.grid[fr][7] = null;
  } else if (move.castling === "q") {
    p.grid[fr][3] = p.grid[fr][0];
    p.grid[fr][0] = null;
  }
  const pieceType = pieceCh.toLowerCase();
  let rights = p.castling === "-" ? "" : p.castling;
  const strip = (ch) => {
    rights = rights.replace(ch, "");
  };
  if (pieceType === "k") {
    if (mover === "w") {
      strip("K");
      strip("Q");
    } else {
      strip("k");
      strip("q");
    }
  }
  const homeRook = { a1: "Q", h1: "K", a8: "q", h8: "k" };
  if (pieceType === "r" && homeRook[move.from]) strip(homeRook[move.from]);
  if (capturedType === "r" && homeRook[move.to]) strip(homeRook[move.to]);
  p.castling = sanitizeCastling(p.grid, rights || "-");
  const isDouble = pieceType === "p" && Math.abs(tr - fr) === 2;
  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";
  p.half = pieceType === "p" || capturedType ? 0 : p.half + 1;
  if (mover === "b") p.full += 1;
  p.turn = other(mover);
  return { fen: buildFen(p), capturedType };
}
function pseudoMovesFen(fen, color) {
  const p = parseFen(fen);
  const { grid } = p;
  const ep = p.ep;
  const moves = [];
  const push = (from, to, piece, captured, promotion, enPassant, castling) => {
    moves.push({ from, to, piece, captured, promotion, enPassant, castling });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc = ch === ch.toUpperCase() ? "w" : "b";
      if (pc !== color) continue;
      const type = ch.toLowerCase();
      const from = rcToSq(r, c);
      if (type === "p") {
        const dir = color === "w" ? -1 : 1;
        const startRow = color === "w" ? 6 : 1;
        const promoRow = color === "w" ? 0 : 7;
        const fwdR = r + dir;
        if (inBoard2(fwdR, c) && !grid[fwdR][c]) {
          const to = rcToSq(fwdR, c);
          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);
          else push(from, to, "p");
          const dblR = r + 2 * dir;
          if (r === startRow && inBoard2(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (!inBoard2(fwdR, cc)) continue;
          const to = rcToSq(fwdR, cc);
          const target = grid[fwdR][cc];
          if (target) {
            const tc = target === target.toUpperCase() ? "w" : "b";
            if (tc !== color) {
              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);
              else push(from, to, "p", target.toLowerCase());
            }
          } else if (to === ep) {
            const capSq = rcToSq(r, cc);
            const cap = pieceAt(grid, capSq);
            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);
          }
        }
        continue;
      }
      if (type === "n" || type === "k") {
        for (const [dr, dc] of type === "n" ? KNIGHT_OFF2 : KING_OFF2) {
          const rr = r + dr;
          const cc = c + dc;
          if (!inBoard2(rr, cc)) continue;
          const t = grid[rr][cc];
          if (!t) push(from, rcToSq(rr, cc), type);
          else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());
          }
        }
        continue;
      }
      const dirs = type === "b" ? DIAG2 : type === "r" ? ORTH2 : [...DIAG2, ...ORTH2];
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (inBoard2(rr, cc)) {
          const t = grid[rr][cc];
          const to = rcToSq(rr, cc);
          if (!t) {
            push(from, to, type);
          } else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, to, type, t.toLowerCase());
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  const enemy = other(color);
  const row = color === "w" ? 7 : 0;
  const kingCh = color === "w" ? "K" : "k";
  const rookCh = color === "w" ? "R" : "r";
  const rights = p.castling === "-" ? "" : p.castling;
  const ksRight = color === "w" ? "K" : "k";
  const qsRight = color === "w" ? "Q" : "q";
  const eSq = rcToSq(row, 4);
  if (grid[row][4] === kingCh && !isSquareAttacked(grid, eSq, enemy)) {
    const safe = (cc) => !isSquareAttacked(grid, rcToSq(row, cc), enemy);
    if (rights.includes(ksRight) && grid[row][7] === rookCh && !grid[row][5] && !grid[row][6] && safe(5) && safe(6)) {
      push(eSq, rcToSq(row, 6), "k", void 0, void 0, void 0, "k");
    }
    if (rights.includes(qsRight) && grid[row][0] === rookCh && !grid[row][3] && !grid[row][2] && !grid[row][1] && safe(3) && safe(2)) {
      push(eSq, rcToSq(row, 2), "k", void 0, void 0, void 0, "q");
    }
  }
  return moves;
}
function legalMovesFen(fen, color, opts) {
  let moves = pseudoMovesFen(fen, color);
  if (!opts.captureKing) moves = moves.filter((m) => m.captured !== "k");
  const needSafe = !opts.passingThrough || opts.mustEndSafe;
  if (needSafe) {
    moves = moves.filter((m) => !isKingInCheck(progFenAfter(fen, m).fen, color));
  }
  return moves;
}
function progLegalMoves(state) {
  const prog = progOf(state);
  const color = turnOf(state.fen);
  return legalMovesFen(state.fen, color, {
    passingThrough: prog.passingThrough,
    captureKing: prog.captureKing,
    mustEndSafe: prog.movesRemaining <= 1
  });
}
function resolvingCandidates(fen, color, captureKing) {
  const attackers = attackersOf(fen, color);
  if (!attackers.length) return [];
  const ks = kingSquare(fen, color);
  const [kr, kc] = sqToRC(ks);
  const attackerSquares = new Set(attackers.map((a) => a.square));
  const blockSquares = /* @__PURE__ */ new Set();
  for (const a of attackers) {
    if (a.piece === "b" || a.piece === "r" || a.piece === "q") {
      const [ar, ac2] = sqToRC(a.square);
      const dr = Math.sign(kr - ar);
      const dc = Math.sign(kc - ac2);
      let rr = ar + dr;
      let cc = ac2 + dc;
      while (rr !== kr || cc !== kc) {
        blockSquares.add(rcToSq(rr, cc));
        rr += dr;
        cc += dc;
      }
    }
  }
  return pseudoMovesFen(fen, color).filter((m) => {
    if (!captureKing && m.captured === "k") return false;
    if (m.piece === "k") return true;
    if (m.to && attackerSquares.has(m.to)) return true;
    if (blockSquares.has(m.to)) return true;
    if (m.enPassant) {
      const [fr, fc] = sqToRC(m.from);
      const [, tc] = sqToRC(m.to);
      if (attackerSquares.has(rcToSq(fr, tc))) return true;
    }
    return false;
  });
}
function hasResolvingSequenceFen(fen, color, maxMoves, prog) {
  if (!isKingInCheck(fen, color)) return true;
  if (maxMoves <= 0) return false;
  const startFen = withTurn(fen, color);
  const oneMove = () => legalMovesFen(startFen, color, { passingThrough: prog.passingThrough, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;
  if (maxMoves === 1) return oneMove();
  if (!prog.passingThrough) return oneMove();
  const memo = /* @__PURE__ */ new Set();
  let nodes = 0;
  const dfs = (curFen, left) => {
    if (!isKingInCheck(curFen, color)) return true;
    if (left <= 0) return false;
    if (++nodes > 8e4) return false;
    const key2 = `${curFen}|${left}`;
    if (memo.has(key2)) return false;
    memo.add(key2);
    if (left === 1) {
      return legalMovesFen(curFen, color, { passingThrough: true, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;
    }
    const cands = resolvingCandidates(curFen, color, prog.captureKing);
    const score = (m) => m.captured === "k" ? 0 : m.piece === "k" ? 2 : m.to && blockSquaresOf(curFen, color).has(m.to) ? 1 : 3;
    const blockSquaresOf = (f, c) => {
      const s = /* @__PURE__ */ new Set();
      const ksq = kingSquare(f, c);
      if (!ksq) return s;
      const [kr2, kc2] = sqToRC(ksq);
      for (const a of attackersOf(f, c)) {
        if (a.piece === "b" || a.piece === "r" || a.piece === "q") {
          const [ar, ac2] = sqToRC(a.square);
          const dr = Math.sign(kr2 - ar);
          const dc = Math.sign(kc2 - ac2);
          let rr = ar + dr;
          let cc = ac2 + dc;
          while (rr !== kr2 || cc !== kc2) {
            s.add(rcToSq(rr, cc));
            rr += dr;
            cc += dc;
          }
        }
      }
      return s;
    };
    cands.sort((x, y) => score(x) - score(y));
    for (const m of cands) {
      const nf = progFenAfter(curFen, m).fen;
      if (!isKingInCheck(nf, color)) return true;
      if (dfs(withTurn(nf, color), left - 1)) return true;
      if (nodes > 8e4) return false;
    }
    return false;
  };
  return dfs(startFen, maxMoves);
}
function canResolveCheck(state, color, maxMoves) {
  return hasResolvingSequenceFen(state.fen, color, maxMoves, progOf(state));
}
var nameOf = (c) => c === "w" ? "White" : "Black";
function sanFor(move, afterFen, mover) {
  let san;
  if (move.castling === "k") san = "O-O";
  else if (move.castling === "q") san = "O-O-O";
  else if (move.piece === "p")
    san = `${move.captured ? `${FILES[move.from.charCodeAt(0) - 97]}x` : ""}${move.to}${move.promotion ? `=${move.promotion.toUpperCase()}` : ""}`;
  else san = `${move.piece.toUpperCase()}${move.captured ? "x" : ""}${move.to}`;
  if (move.captured !== "k" && isKingInCheck(afterFen, other(mover))) san += "+";
  return san;
}
function completeTurn(s, mover) {
  const prog = s.prog;
  const opp = other(mover);
  const idx = prog.turnIndex + 1;
  const newN = turnNForIndex(prog.submode, idx);
  const prog2 = {
    ...prog,
    turnIndex: idx,
    turnN: newN,
    movesRemaining: newN,
    movesMadeThisTurn: 0,
    turnMoves: [],
    lastTurnSummary: { color: mover, moves: [...prog.turnMoves], n: prog.turnN }
  };
  let s2 = { ...s, prog: prog2 };
  if (isKingInCheck(s2.fen, opp) && !hasResolvingSequenceFen(s2.fen, opp, newN, prog2)) {
    return { ...s2, mode: "over", result: { type: "checkmate", winner: mover, reason: "Checkmate" } };
  }
  if (progLegalMoves(s2).length === 0) {
    return { ...s2, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };
  }
  const key2 = positionKey4(s2);
  const count = (prog2.positions[key2] ?? 0) + 1;
  const positions = { ...prog2.positions, [key2]: count };
  s2 = { ...s2, prog: { ...prog2, positions } };
  if (count >= 3) {
    return { ...s2, mode: "over", result: { type: "draw", reason: "Threefold repetition" } };
  }
  return s2;
}
function finishProgSingle(s, mover, capturedType) {
  if (s.result) return s;
  const prog = s.prog;
  if (capturedType === "k") {
    return {
      ...s,
      mode: "over",
      result: { type: "checkmate", winner: mover, via: "king-capture", reason: `King captured \u2014 ${nameOf(mover)} wins!` }
    };
  }
  const opp = other(mover);
  const oppNextN = turnNForIndex(prog.submode, prog.turnIndex + 1);
  if (isKingInCheck(s.fen, opp) && !hasResolvingSequenceFen(s.fen, opp, oppNextN, prog)) {
    const reason = prog.turnN > 1 ? `Checkmate on move ${prog.movesMadeThisTurn} of ${prog.turnN}` : "Checkmate";
    return { ...s, mode: "over", result: { type: "checkmate", winner: mover, reason } };
  }
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };
  }
  if (insuffMaterialFen(s.fen)) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };
  }
  if (prog.movesRemaining > 0) {
    const fenMid = withTurn(s.fen, mover);
    const sMid = { ...s, fen: fenMid };
    const cont = progLegalMoves(sMid);
    if (cont.length === 0) {
      if (isKingInCheck(fenMid, mover)) {
        return { ...sMid, mode: "over", result: { type: "checkmate", winner: opp, reason: "Checkmate" } };
      }
      return completeTurn({ ...s, prog: { ...prog, movesRemaining: 0 } }, mover);
    }
    if (isKingInCheck(fenMid, mover) && !hasResolvingSequenceFen(fenMid, mover, prog.movesRemaining, prog)) {
      return { ...sMid, mode: "over", result: { type: "checkmate", winner: opp, reason: "Checkmate" } };
    }
    return sMid;
  }
  return completeTurn(s, mover);
}
function applyProgMove(state, input) {
  if (state.mode !== "move" || state.result) return null;
  const baseProg = state.prog ?? createProgState(state.fen);
  const prog = isProg(state) ? baseProg : baseProg;
  const withProg = { ...state, prog };
  const promo = input.promotion ?? "q";
  const m = progLegalMoves(withProg).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen: afterFen, capturedType } = progFenAfter(state.fen, m);
  const san = sanFor(m, afterFen, mover);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const [fr] = sqToRC(m.from);
  const [tr] = sqToRC(m.to);
  const prog2 = {
    ...prog,
    movesRemaining: Math.max(0, prog.movesRemaining - 1),
    movesMadeThisTurn: prog.movesMadeThisTurn + 1,
    turnMoves: [...prog.turnMoves, san],
    lastSingleMove: { from: m.from, to: m.to, piece: m.piece, double: m.piece === "p" && Math.abs(tr - fr) === 2 }
  };
  const ply = state.ply + 1;
  const s = {
    ...state,
    fen: afterFen,
    prog: prog2,
    captured,
    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],
    lastMove: { from: m.from, to: m.to },
    lastDrop: null,
    lastMovedType: m.piece,
    constraint: null,
    ply,
    mode: "move",
    drawer: null
  };
  return finishProgSingle(s, mover, capturedType);
}

// src/chess-uno-hybrid-game/src/variants/racingKings.ts
var isRacing = (s) => {
  if (!s) return false;
  if ("variant" in s) return s.variant === "racing";
  return "positions" in s && !!s && Object.keys(s).length === 1;
};
var RACING_START_FEN = "rkqbbnnr/pppppppp/8/8/8/8/PPPPPPPP/RKQBBNNR w - - 0 1";
var inBoard3 = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
var KNIGHT_OFF3 = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
var KING_OFF3 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
var DIAG3 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var ORTH3 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function neighboursOf(sq) {
  const [r, c] = sqToRC(sq);
  const out = [];
  for (const [dr, dc] of KING_OFF3) {
    if (inBoard3(r + dr, c + dc)) out.push(rcToSq(r + dr, c + dc));
  }
  return out;
}
function enemyKingZone(state, color) {
  const ek = kingSquare(state.fen, other(color));
  const zone = /* @__PURE__ */ new Set();
  if (!ek) return zone;
  zone.add(ek);
  for (const s of neighboursOf(ek)) zone.add(s);
  return zone;
}
var finishRowOf = (color) => color === "w" ? 0 : 7;
function distanceToFinish(state, color) {
  const ks = kingSquare(state.fen, color);
  if (!ks) return 99;
  const [r] = sqToRC(ks);
  return Math.abs(finishRowOf(color) - r);
}
function isWin(state) {
  const wk = kingSquare(state.fen, "w");
  if (wk && sqToRC(wk)[0] === 0) return "w";
  const bk = kingSquare(state.fen, "b");
  if (bk && sqToRC(bk)[0] === 7) return "b";
  return null;
}
function shortestKingPath(state, color) {
  const ks = kingSquare(state.fen, color);
  if (!ks) return null;
  const goalRow = finishRowOf(color);
  if (sqToRC(ks)[0] === goalRow) return [];
  const { grid } = parseFen(state.fen);
  const zone = enemyKingZone(state, color);
  const prev = /* @__PURE__ */ new Map();
  prev.set(ks, null);
  const queue = [ks];
  let goal = null;
  while (queue.length) {
    const cur2 = queue.shift();
    if (sqToRC(cur2)[0] === goalRow) {
      goal = cur2;
      break;
    }
    for (const nb of neighboursOf(cur2)) {
      if (prev.has(nb) || zone.has(nb)) continue;
      const pc = pieceAt(grid, nb);
      if (pc && pc.color === color) continue;
      prev.set(nb, cur2);
      queue.push(nb);
    }
  }
  if (!goal) return null;
  const path = [];
  let cur = goal;
  while (cur && cur !== ks) {
    path.unshift(cur);
    cur = prev.get(cur) ?? null;
  }
  return path;
}
function kingPathClear(state, color) {
  const path = shortestKingPath(state, color);
  if (!path || path.length === 0) return false;
  const { grid } = parseFen(state.fen);
  return path.every((sq) => {
    const [r, c] = sqToRC(sq);
    return !grid[r][c];
  });
}
function racingLegalMoves(state) {
  const fen = state.fen;
  const ep = fen.split(" ")[3] ?? "-";
  const turn = turnOf(fen);
  const { grid } = parseFen(fen);
  const moves = [];
  const push = (from, to, piece, captured, promotion, enPassant) => {
    moves.push({ from, to, piece, captured, promotion, enPassant });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const color = ch === ch.toUpperCase() ? "w" : "b";
      if (color !== turn) continue;
      const type = ch.toLowerCase();
      const from = rcToSq(r, c);
      if (type === "p") {
        const dir = color === "w" ? -1 : 1;
        const startRow = color === "w" ? 6 : 1;
        const promoRow = color === "w" ? 0 : 7;
        const fwdR = r + dir;
        if (inBoard3(fwdR, c) && !grid[fwdR][c]) {
          const to = rcToSq(fwdR, c);
          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);
          else push(from, to, "p");
          const dblR = r + 2 * dir;
          if (r === startRow && inBoard3(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (!inBoard3(fwdR, cc)) continue;
          const to = rcToSq(fwdR, cc);
          const target = grid[fwdR][cc];
          if (target) {
            const tc = target === target.toUpperCase() ? "w" : "b";
            if (tc !== color) {
              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);
              else push(from, to, "p", target.toLowerCase());
            }
          } else if (to === ep) {
            const capSq = rcToSq(r, cc);
            const cap = pieceAt(grid, capSq);
            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);
          }
        }
        continue;
      }
      if (type === "n" || type === "k") {
        for (const [dr, dc] of type === "n" ? KNIGHT_OFF3 : KING_OFF3) {
          const rr = r + dr;
          const cc = c + dc;
          if (!inBoard3(rr, cc)) continue;
          const t = grid[rr][cc];
          if (!t) push(from, rcToSq(rr, cc), type);
          else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());
          }
        }
        continue;
      }
      const dirs = type === "b" ? DIAG3 : type === "r" ? ORTH3 : [...DIAG3, ...ORTH3];
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (inBoard3(rr, cc)) {
          const t = grid[rr][cc];
          const to = rcToSq(rr, cc);
          if (!t) {
            push(from, to, type);
          } else {
            const tc = t === t.toUpperCase() ? "w" : "b";
            if (tc !== color) push(from, to, type, t.toLowerCase());
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  const zone = enemyKingZone(state, turn);
  return moves.filter((m) => m.captured !== "k" && !(m.piece === "k" && zone.has(m.to)));
}
function positionKey5(state) {
  const p = state.fen.split(" ");
  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;
}
function createRacingState(fen) {
  return { positions: { [positionKey5({ fen })]: 1 } };
}
function noteRacingPosition(state) {
  if (!state.racing || state.result) return state;
  const key2 = positionKey5(state);
  const count = (state.racing.positions[key2] ?? 0) + 1;
  const next = { ...state, racing: { positions: { ...state.racing.positions, [key2]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };
  }
  return next;
}
function racingFenAfter(state, move) {
  const p = parseFen(state.fen);
  const [fr, fc] = sqToRC(move.from);
  const [tr, tc] = sqToRC(move.to);
  const pieceCh = p.grid[fr][fc];
  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";
  let capturedType;
  const targetCh = p.grid[tr][tc];
  if (targetCh) capturedType = targetCh.toLowerCase();
  p.grid[fr][fc] = null;
  if (move.enPassant) {
    p.grid[fr][tc] = null;
    capturedType = "p";
  }
  const placedType = move.promotion ?? pieceCh.toLowerCase();
  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;
  const isDouble = move.piece === "p" && Math.abs(tr - fr) === 2;
  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";
  p.castling = "-";
  p.half = move.piece === "p" || capturedType ? 0 : p.half + 1;
  if (mover === "b") p.full += 1;
  p.turn = other(mover);
  return { fen: buildFen(p), capturedType };
}
function finishRacingEvent(state, mover) {
  if (state.result) return state;
  const winner = isWin(state);
  if (winner) {
    const rank = winner === "w" ? 8 : 1;
    return {
      ...state,
      mode: "over",
      result: {
        type: "checkmate",
        winner,
        via: "race-finish",
        reason: `${winner === "w" ? "White" : "Black"} king reached rank ${rank}!`
      }
    };
  }
  if (racingLegalMoves(state).length === 0) {
    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };
  }
  let s = noteRacingPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };
  }
  return s;
}

// src/chess-uno-hybrid-game/src/engine/game.ts
function createGame(reverseMode, rng = Math.random, fen = START_FEN, variant = "classic", threeCheck = true, monoDrafts, rushTarget = 10, progOpts) {
  const royalGame = variant === "royal" || variant === "royalDeck";
  const monoGame = variant === "mono" || variant === "monoDeck";
  const rushGame = variant === "rush" || variant === "rushDeck";
  const crazyGame = variant === "crazyhouse";
  const fogGame = variant === "fog";
  const progGame = variant === "progressive";
  const racingGame = variant === "racing";
  const monoFen = monoGame ? setupBoard(monoDrafts?.w ?? PRESETS.standard.draft, monoDrafts?.b ?? PRESETS.standard.draft) : null;
  const racingFen = racingGame ? fen === START_FEN ? RACING_START_FEN : fen : null;
  const startFen = monoFen ?? racingFen ?? startingFenForVariant(fen, variant);
  const base = {
    fen: startFen,
    deck: shuffle(buildDeck(), rng),
    discard: [],
    drawn: null,
    drawnNullified: false,
    drawer: null,
    mode: "move",
    pending: { w: null, b: null },
    constraint: null,
    skipFor: null,
    history: [],
    log: [],
    captured: { w: [], b: [] },
    lastMove: null,
    lastMovedType: null,
    reverseCount: 0,
    reverseMode,
    redrawChain: 0,
    result: null,
    ply: 0,
    variant,
    threeCheckEnabled: royalGame ? threeCheck : void 0,
    royal: royalGame ? createRoyalState(startingFenForVariant(fen, variant)) : null,
    mono: monoGame ? createMonoState(monoDrafts?.w ?? PRESETS.standard.draft, monoDrafts?.b ?? PRESETS.standard.draft) : null,
    rush: rushGame ? createRushState(startFen, rushTarget) : null,
    crazy: crazyGame ? createCrazyState(startFen) : null,
    fog: fogGame ? createFogState(startFen) : null,
    prog: progGame ? createProgState(startFen, progOpts) : null,
    racing: racingGame ? createRacingState(startFen) : null,
    lastDrop: null
  };
  return startTurn(base);
}
function applyMove(state, input) {
  if (isRoyal(state)) return applyRoyalMove(state, input);
  if (isFog(state)) return applyFogMove(state, input);
  if (isProg(state)) return applyProgMove(state, input);
  if (isRacing(state)) return applyRacingMove(state, input);
  if (state.mode !== "move" || state.result) return null;
  const promo = input.promotion ?? "q";
  const legal = getLegalMoves(state).find(
    (m2) => m2.from === input.from && m2.to === input.to && (!m2.promotion || m2.promotion === promo)
  );
  if (!legal) return null;
  const chess = new Chess2(state.fen);
  const m = chess.move({ from: input.from, to: input.to, promotion: legal.promotion });
  const mover = m.color;
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (m.captured) captured[other(mover)].push(m.captured);
  const crazyNext = isCrazy(state) && m.captured ? addToReserve(state, mover, m.captured) : state.crazy;
  const ply = state.ply + 1;
  const deckMode = state.variant === void 0 || state.variant === "classic" || state.variant === "royalDeck" || state.variant === "monoDeck" || state.variant === "rushDeck";
  let s = {
    ...state,
    fen: chess.fen(),
    history: [...state.history, { ply, color: mover, text: m.san, from: m.from, to: m.to }],
    captured,
    lastMove: { from: m.from, to: m.to },
    lastMovedType: m.piece,
    constraint: null,
    ply,
    crazy: crazyNext,
    lastDrop: null,
    mode: deckMode ? "draw" : "move",
    drawer: deckMode ? mover : null
  };
  if (isCrazy(state)) {
    s = finishCrazyEvent(s, mover, chess, { drop: false });
    if (s.result?.type === "checkmate") {
      s = addLog(s, { by: mover, text: `Checkmate! ${mover === "w" ? "White" : "Black"} wins.` });
    } else if (s.result?.type === "stalemate") {
      s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
    } else if (s.result) {
      s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
    }
  } else if (chess.isCheckmate()) {
    s = { ...s, mode: "over", drawer: null, result: { type: "checkmate", winner: mover, reason: "Checkmate" } };
    s = addLog(s, { by: mover, text: `Checkmate! ${mover === "w" ? "White" : "Black"} wins \u2014 no card is drawn.` });
  } else if (isRush(state)) {
    const viaCheckOrder = state.constraint?.kind === "check" && state.constraint.target === mover;
    const castled = m.flags.includes("k") || m.flags.includes("q");
    const gaveCheck = chess.isCheck() && (m.piece !== "k" || castled) && !viaCheckOrder;
    s = finishRushEvent(s, mover, gaveCheck);
    if (!s.result && chess.isStalemate()) {
      s = { ...s, mode: "over", drawer: null, result: { type: "stalemate", reason: "Stalemate" } };
      s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
    } else if (!s.result && (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves())) {
      s = { ...s, mode: "over", drawer: null, result: { type: "draw", reason: chess.isInsufficientMaterial() ? "Insufficient material" : "Fifty-move rule" } };
      s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
    }
  } else if (chess.isStalemate()) {
    s = { ...s, mode: "over", drawer: null, result: { type: "stalemate", reason: "Stalemate" } };
    s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
  } else if (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves()) {
    s = { ...s, mode: "over", drawer: null, result: { type: "draw", reason: chess.isInsufficientMaterial() ? "Insufficient material" : "Fifty-move rule" } };
    s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
  }
  return s;
}
function applyFogMove(state, input) {
  if (state.mode !== "move" || state.result) return null;
  const promo = input.promotion ?? "q";
  const m = fogLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen, capturedType } = fogFenAfter(state, m);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const san = m.piece === "p" ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ""}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ""}` : `${m.piece.toUpperCase()}${m.captured ? "x" : ""}${m.to}`;
  const ply = state.ply + 1;
  let s = {
    ...state,
    fen,
    captured,
    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],
    lastMove: { from: m.from, to: m.to },
    lastDrop: null,
    lastMovedType: m.piece,
    constraint: null,
    ply,
    mode: "move",
    drawer: null
  };
  s = finishFogEvent(s, mover, capturedType);
  if (s.result?.via === "king-capture") {
    s = addLog(s, { by: mover, text: `King captured! ${mover === "w" ? "White" : "Black"} wins.` });
  } else if (s.result?.type === "stalemate") {
    s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
  }
  return s;
}
function applyRacingMove(state, input) {
  if (state.mode !== "move" || state.result) return null;
  const promo = input.promotion ?? "q";
  const m = racingLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen, capturedType } = racingFenAfter(state, m);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const san = m.piece === "p" ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ""}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ""}` : `${m.piece.toUpperCase()}${m.captured ? "x" : ""}${m.to}`;
  const ply = state.ply + 1;
  let s = {
    ...state,
    fen,
    captured,
    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],
    lastMove: { from: m.from, to: m.to },
    lastDrop: null,
    lastMovedType: m.piece,
    constraint: null,
    ply,
    mode: "move",
    drawer: null
  };
  s = finishRacingEvent(s, mover);
  if (s.result?.via === "race-finish") {
    s = addLog(s, { by: mover, text: `Racing Kings! ${mover === "w" ? "White" : "Black"} king reached the finish rank.` });
  } else if (s.result?.type === "stalemate") {
    s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
  }
  return s;
}
function applyDrop(state, input) {
  if (!isCrazy(state) || state.mode !== "move" || state.result) return null;
  const mover = turnOf(state.fen);
  if (!isLegalDrop(state, { piece: input.drop, to: input.to }, mover)) return null;
  const res = dropResultFen(state.fen, mover, input.drop, input.to);
  if (!res) return null;
  const reserve = { w: [...state.crazy.reserve.w], b: [...state.crazy.reserve.b] };
  const idx = reserve[mover].indexOf(input.drop);
  if (idx < 0) return null;
  reserve[mover].splice(idx, 1);
  const ply = state.ply + 1;
  let s = {
    ...state,
    fen: res.fen,
    crazy: { reserve, positions: state.crazy.positions },
    history: [...state.history, { ply, color: mover, text: dropNotation(input.drop, input.to), from: input.to, to: input.to }],
    lastMove: { from: input.to, to: input.to },
    lastDrop: input.to,
    lastMovedType: input.drop,
    constraint: null,
    ply,
    mode: "move",
    drawer: null
  };
  s = finishCrazyEvent(s, mover, res.chess, { drop: true });
  if (s.result?.type === "checkmate") {
    s = addLog(s, { by: mover, text: `Drop mate! ${mover === "w" ? "White" : "Black"} wins.` });
  } else if (s.result?.type === "stalemate") {
    s = addLog(s, { by: null, text: "Stalemate \u2014 the game is a draw." });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw \u2014 ${s.result.reason}.` });
  }
  return s;
}
function applyPlacement(state, type, sq) {
  if (isRoyal(state)) return applyRoyalPlacement(state, type, sq);
  if (state.mode !== "placement") return null;
  const player = turnOf(state.fen);
  const res = placementResult(state.fen, player, type, sq, state);
  if (!res) return null;
  const deckMode = state.variant === void 0 || state.variant === "classic" || state.variant === "royalDeck" || state.variant === "monoDeck" || state.variant === "rushDeck";
  const ply = state.ply + 1;
  let s = {
    ...state,
    fen: res.fen,
    pending: { ...state.pending, [player]: null },
    constraint: null,
    lastMove: { from: sq, to: sq },
    lastMovedType: type,
    history: [...state.history, { ply, color: player, text: `+${type.toUpperCase()}@${sq}`, from: sq, to: sq }],
    ply,
    mode: deckMode ? "draw" : "move",
    drawer: deckMode ? player : null
  };
  if (isRush(state)) {
    const rc = res.chess;
    s = finishRushEvent(s, player, !!rc && rc.isCheck() && !rc.isCheckmate());
  }
  return s;
}
function drawCard(state, rng = Math.random) {
  let s = state;
  if (s.deck.length === 0) {
    s = addLog({ ...s, deck: shuffle(s.discard, rng), discard: [] }, { by: null, text: "Deck empty \u2014 discard pile reshuffled." });
  }
  const [card, ...rest] = s.deck;
  const nullified = s.skipFor !== null && s.skipFor === s.drawer;
  return { ...s, deck: rest, drawn: card, drawnNullified: nullified, skipFor: nullified ? null : s.skipFor };
}

// worker-inline:/./ai.worker?worker&inline
var __code = '// src/chess-uno-hybrid-game/src/engine/ai.ts\nimport { Chess as Chess3 } from "https://esm.sh/chess.js@1.4.0";\n\n// src/chess-uno-hybrid-game/src/engine/chess.ts\nimport { Chess } from "https://esm.sh/chess.js@1.4.0";\nvar FILES = "abcdefgh";\nvar other = (c) => c === "w" ? "b" : "w";\nvar PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };\nfunction squareColor(sq) {\n  const f = FILES.indexOf(sq[0]);\n  const r = Number(sq[1]) - 1;\n  return (f + r) % 2 === 0 ? "dark" : "light";\n}\nfunction parseFen(fen) {\n  const [place, turn, castling, ep, half, full] = fen.split(" ");\n  const grid = place.split("/").map((row) => {\n    const out = [];\n    for (const ch of row) {\n      if (/\\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);\n      else out.push(ch);\n    }\n    return out;\n  });\n  return { grid, turn, castling: castling ?? "-", ep: ep ?? "-", half: Number(half ?? 0), full: Number(full ?? 1) };\n}\nfunction buildFen(p) {\n  const place = p.grid.map((row) => {\n    let s = "";\n    let n = 0;\n    for (const c of row) {\n      if (c === null) n++;\n      else {\n        if (n) s += n;\n        n = 0;\n        s += c;\n      }\n    }\n    if (n) s += n;\n    return s;\n  }).join("/");\n  return `${place} ${p.turn} ${p.castling || "-"} ${p.ep} ${p.half} ${p.full}`;\n}\nvar sqToRC = (sq) => [8 - Number(sq[1]), FILES.indexOf(sq[0])];\nvar rcToSq = (r, c) => `${FILES[c]}${8 - r}`;\nfunction pieceAt(grid, sq) {\n  const [r, c] = sqToRC(sq);\n  const ch = grid[r][c];\n  if (!ch) return null;\n  return { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" };\n}\nfunction sanitizeCastling(grid, castling) {\n  let out = "";\n  const at = (sq) => grid[sqToRC(sq)[0]][sqToRC(sq)[1]];\n  if (castling.includes("K") && at("e1") === "K" && at("h1") === "R") out += "K";\n  if (castling.includes("Q") && at("e1") === "K" && at("a1") === "R") out += "Q";\n  if (castling.includes("k") && at("e8") === "k" && at("h8") === "r") out += "k";\n  if (castling.includes("q") && at("e8") === "k" && at("a8") === "r") out += "q";\n  return out || "-";\n}\nfunction turnOf(fen) {\n  return fen.split(" ")[1];\n}\nfunction tryLoad(fen) {\n  try {\n    return new Chess(fen);\n  } catch {\n    return null;\n  }\n}\nfunction legalMoves(fen) {\n  const c = tryLoad(fen);\n  return c ? c.moves({ verbose: true }) : [];\n}\nfunction inCheck(fen) {\n  const c = tryLoad(fen);\n  return !!c && c.isCheck();\n}\nfunction kingSquare(fen, color) {\n  const { grid } = parseFen(fen);\n  const target = color === "w" ? "K" : "k";\n  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === target) return rcToSq(r, c);\n  return null;\n}\nfunction positionAfterEdit(fen, edit, sideToMove) {\n  const p = parseFen(fen);\n  edit(p.grid);\n  let wk = 0;\n  let bk = 0;\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = p.grid[r][c];\n      if (ch === "K") wk++;\n      if (ch === "k") bk++;\n      if ((ch === "P" || ch === "p") && (r === 0 || r === 7)) return null;\n    }\n  }\n  if (wk !== 1 || bk !== 1) return null;\n  p.castling = sanitizeCastling(p.grid, p.castling);\n  p.ep = "-";\n  p.half = 0;\n  const notToMove = other(sideToMove);\n  const probe = tryLoad(buildFen({ ...p, turn: notToMove }));\n  if (!probe || probe.isCheck()) return null;\n  p.turn = sideToMove;\n  const finalFen = buildFen(p);\n  const chess = tryLoad(finalFen);\n  if (!chess) return null;\n  return { fen: finalFen, chess };\n}\n\n// src/chess-uno-hybrid-game/src/variants/royalQueen.ts\nvar isRoyal = (s) => {\n  const v = typeof s === "string" || s == null ? s : s.variant;\n  return v === "royal" || v === "royalDeck";\n};\nvar threeCheckOn = (s) => s?.threeCheckEnabled !== false;\nfunction queenSquareInGrid(grid, color) {\n  const ch = color === "w" ? "Q" : "q";\n  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === ch) return rcToSq(r, c);\n  return null;\n}\nfunction queenSquare(fen, color) {\n  return queenSquareInGrid(parseFen(fen).grid, color);\n}\nfunction squareAttacked(grid, sq, by) {\n  const [tr, tc] = sqToRC(sq);\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const cell = grid[r][c];\n      if (!cell) continue;\n      const pColor = cell === cell.toUpperCase() ? "w" : "b";\n      if (pColor !== by) continue;\n      const type = cell.toLowerCase();\n      const dr = tr - r;\n      const dc = tc - c;\n      if (dr === 0 && dc === 0) continue;\n      const adr = Math.abs(dr);\n      const adc = Math.abs(dc);\n      if (type === "p") {\n        const dir = by === "w" ? -1 : 1;\n        if (dr === dir && adc === 1) return true;\n      } else if (type === "n") {\n        if (adr === 1 && adc === 2 || adr === 2 && adc === 1) return true;\n      } else if (type === "k") {\n        if (Math.max(adr, adc) === 1) return true;\n      } else {\n        const diag = adr === adc;\n        const straight = dr === 0 || dc === 0;\n        if (type === "b" && !diag) continue;\n        if (type === "r" && !straight) continue;\n        if (type === "q" && !diag && !straight) continue;\n        const sr = Math.sign(dr);\n        const sc = Math.sign(dc);\n        let clear = true;\n        let rr = r + sr;\n        let cc = c + sc;\n        while (rr !== tr || cc !== tc) {\n          if (grid[rr][cc]) {\n            clear = false;\n            break;\n          }\n          rr += sr;\n          cc += sc;\n        }\n        if (clear) return true;\n      }\n    }\n  }\n  return false;\n}\nfunction queenInCheck(fen, color) {\n  const { grid } = parseFen(fen);\n  const sq = queenSquareInGrid(grid, color);\n  return !!sq && squareAttacked(grid, sq, other(color));\n}\nvar isExposed = (royal, color) => !!royal && royal.exposureCounter[color] >= 4;\nfunction createRoyalState(fen) {\n  const { grid } = parseFen(fen);\n  const wq = queenSquareInGrid(grid, "w");\n  const bq = queenSquareInGrid(grid, "b");\n  return {\n    queenHistory: { w: wq ? [wq] : ["d1"], b: bq ? [bq] : ["d8"] },\n    exposureCounter: { w: 0, b: 0 },\n    checkCount: 0,\n    lastCheckBy: null\n  };\n}\nfunction updateExposure(royal, color, pieceType, to, wasInCheck) {\n  const hist = royal.queenHistory[color];\n  let counter = royal.exposureCounter[color];\n  let newHist = hist;\n  if (pieceType === "q") {\n    const fresh = !hist.includes(to);\n    newHist = [to, ...hist.filter((s) => s !== to)].slice(0, 4);\n    counter = fresh && !wasInCheck ? 0 : Math.min(4, counter + 1);\n  } else {\n    counter = Math.min(4, counter + 1);\n  }\n  return {\n    ...royal,\n    queenHistory: { ...royal.queenHistory, [color]: newHist },\n    exposureCounter: { ...royal.exposureCounter, [color]: counter }\n  };\n}\nfunction noteQueenOccupied(royal, color, sq) {\n  const hist = royal.queenHistory[color];\n  if (hist[0] === sq) return royal;\n  return {\n    ...royal,\n    queenHistory: { ...royal.queenHistory, [color]: [sq, ...hist.filter((s) => s !== sq)].slice(0, 4) }\n  };\n}\nfunction updateCheckCount(royal, fenAfter, mover, enabled = true) {\n  if (!enabled || !queenInCheck(fenAfter, other(mover))) return royal;\n  return { ...royal, checkCount: Math.min(3, royal.checkCount + 1), lastCheckBy: mover };\n}\nvar KNIGHT_DELTAS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];\nvar KING_DELTAS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];\nvar DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];\nvar ORTH_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];\nvar PROMOTIONS = ["r", "b", "n"];\nfunction pieceOf(grid, r, c) {\n  const cell = grid[r][c];\n  if (!cell) return null;\n  return { type: cell.toLowerCase(), color: cell === cell.toUpperCase() ? "w" : "b" };\n}\nfunction genPseudo(state, color) {\n  const parts = parseFen(state.fen);\n  const { grid } = parts;\n  const royal = state.royal ?? createRoyalState(state.fen);\n  const enemy = other(color);\n  const ownQueenInCheck = queenInCheck(state.fen, color);\n  const enemyExposed = isExposed(royal, enemy);\n  const out = [];\n  const canCaptureEnemyQueen = enemyExposed || ownQueenInCheck;\n  const tryAdd = (from, r, c, piece, extra = {}) => {\n    if (r < 0 || r > 7 || c < 0 || c > 7) return;\n    const target = pieceOf(grid, r, c);\n    if (target && target.color === color) return;\n    if (target && target.type === "q" && target.color === enemy && !canCaptureEnemyQueen) return;\n    out.push({ from, to: rcToSq(r, c), piece, captured: target?.type, ...extra });\n  };\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const p = pieceOf(grid, r, c);\n      if (!p || p.color !== color) continue;\n      const from = rcToSq(r, c);\n      if (p.type === "n") {\n        for (const [dr, dc] of KNIGHT_DELTAS) tryAdd(from, r + dr, c + dc, "n");\n      } else if (p.type === "k") {\n        for (const [dr, dc] of KING_DELTAS) tryAdd(from, r + dr, c + dc, "k");\n      } else if (p.type === "b" || p.type === "r" || p.type === "q") {\n        const dirs = p.type === "b" ? DIAG_DIRS : p.type === "r" ? ORTH_DIRS : [...DIAG_DIRS, ...ORTH_DIRS];\n        for (const [dr, dc] of dirs) {\n          let nr = r + dr;\n          let nc = c + dc;\n          while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {\n            tryAdd(from, nr, nc, p.type);\n            if (pieceOf(grid, nr, nc)) break;\n            nr += dr;\n            nc += dc;\n          }\n        }\n      } else if (p.type === "p") {\n        const dir = color === "w" ? -1 : 1;\n        const startRow = color === "w" ? 6 : 1;\n        const promoRow = color === "w" ? 0 : 7;\n        const addPawn = (tr, tc, extra) => {\n          if (tr === promoRow) {\n            for (const pr of PROMOTIONS) out.push({ from, to: rcToSq(tr, tc), piece: "p", promotion: pr, ...extra });\n          } else {\n            out.push({ from, to: rcToSq(tr, tc), piece: "p", ...extra });\n          }\n        };\n        const oneR = r + dir;\n        if (oneR >= 0 && oneR <= 7 && !pieceOf(grid, oneR, c)) {\n          addPawn(oneR, c, {});\n          const twoR = r + 2 * dir;\n          if (r === startRow && !pieceOf(grid, twoR, c)) addPawn(twoR, c, { doublePush: true });\n        }\n        for (const dc of [-1, 1]) {\n          const tr = r + dir;\n          const tc = c + dc;\n          if (tr < 0 || tr > 7 || tc < 0 || tc > 7) continue;\n          const target = pieceOf(grid, tr, tc);\n          const to = rcToSq(tr, tc);\n          if (target && target.color === enemy) {\n            if (target.type === "q" && !canCaptureEnemyQueen) continue;\n            addPawn(tr, tc, { captured: target.type });\n          } else if (!target && parts.ep === to) {\n            addPawn(tr, tc, { captured: "p", epCapture: true });\n          }\n        }\n      }\n    }\n  }\n  return out;\n}\nfunction applyPseudo(grid, mv) {\n  const g = grid.map((row) => [...row]);\n  const [r1, c1] = sqToRC(mv.from);\n  const [r2, c2] = sqToRC(mv.to);\n  const cell = g[r1][c1];\n  g[r1][c1] = null;\n  if (mv.epCapture) g[r1][c2] = null;\n  let placed = cell;\n  if (mv.promotion) placed = cell === cell.toUpperCase() ? mv.promotion.toUpperCase() : mv.promotion;\n  g[r2][c2] = placed;\n  return g;\n}\nfunction fenAfterMove(parts, mover, mv, gridAfter) {\n  const [r1] = sqToRC(mv.from);\n  const [r2, c2] = sqToRC(mv.to);\n  const ep = mv.doublePush ? rcToSq((r1 + r2) / 2, c2) : "-";\n  const half = mv.piece === "p" || mv.captured ? 0 : parts.half + 1;\n  const full = parts.full + (mover === "b" ? 1 : 0);\n  return buildFen({ grid: gridAfter, turn: other(mover), castling: "-", ep, half, full });\n}\nvar PIECE_LETTER = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };\nfunction sanBase(mv) {\n  let s = PIECE_LETTER[mv.piece];\n  if (mv.captured) {\n    if (mv.piece === "p") s += mv.from[0];\n    s += "x";\n  }\n  s += mv.to;\n  if (mv.promotion) s += `=${PIECE_LETTER[mv.promotion]}`;\n  return s;\n}\nfunction toMoveObject(mv, fenBefore, fenAfter, givesCheck) {\n  const captured = mv.captured;\n  const m = {\n    color: parseFen(fenBefore).turn,\n    piece: mv.piece,\n    from: mv.from,\n    to: mv.to,\n    san: sanBase(mv) + (givesCheck ? "+" : ""),\n    flags: mv.epCapture ? "e" : captured ? "c" : mv.promotion ? "p" : mv.doublePush ? "b" : "n",\n    before: fenBefore,\n    after: fenAfter,\n    captured,\n    promotion: mv.promotion,\n    isCapture: () => !!captured,\n    isPromotion: () => !!mv.promotion,\n    isEnPassant: () => !!mv.epCapture,\n    isKingsideCastling: () => false,\n    isQueensideCastling: () => false\n  };\n  return m;\n}\nfunction legalMovesFiltered(state) {\n  if (state.result) return [];\n  const parts = parseFen(state.fen);\n  const turn = parts.turn;\n  const enemy = other(turn);\n  const out = [];\n  for (const mv of genPseudo(state, turn)) {\n    const g2 = applyPseudo(parts.grid, mv);\n    const qsq = queenSquareInGrid(g2, turn);\n    if (qsq && squareAttacked(g2, qsq, enemy)) continue;\n    const fenAfter = fenAfterMove(parts, turn, mv, g2);\n    const givesCheck = queenInCheck(fenAfter, enemy);\n    out.push(toMoveObject(mv, state.fen, fenAfter, givesCheck));\n  }\n  return out;\n}\nfunction queenDestinations(fen, color) {\n  const parts = parseFen(fen);\n  const { grid } = parts;\n  const qsq = queenSquareInGrid(grid, color);\n  if (!qsq) return [];\n  const [r, c] = sqToRC(qsq);\n  const out = [];\n  for (const [dr, dc] of [...DIAG_DIRS, ...ORTH_DIRS]) {\n    let nr = r + dr;\n    let nc = c + dc;\n    while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {\n      const t = pieceOf(grid, nr, nc);\n      if (t && t.color === color) break;\n      out.push(rcToSq(nr, nc));\n      if (t) break;\n      nr += dr;\n      nc += dc;\n    }\n  }\n  return out;\n}\nfunction freshQueenSquares(state, color) {\n  const hist = state.royal?.queenHistory[color] ?? [];\n  return queenDestinations(state.fen, color).filter((s) => !hist.includes(s));\n}\nfunction matchesConstraint(m, c) {\n  switch (c.kind) {\n    case "capture":\n      return m.isCapture();\n    case "pawn":\n      return m.piece === "p";\n    case "copycat":\n    case "wild":\n      return m.piece === c.pieceType;\n    case "quiet":\n      return !m.isCapture();\n    case "color":\n      return squareColor(m.from) === c.squareColor;\n    case "check":\n      return m.san.includes("+") || m.san.includes("#");\n  }\n}\nfunction applyRoyalMove(state, input) {\n  if (state.mode !== "move" || state.result) return null;\n  const promo = input.promotion ?? "r";\n  const legal = legalMovesFiltered(state).find(\n    (m) => m.from === input.from && m.to === input.to && (!m.promotion || m.promotion === promo)\n  );\n  if (!legal) return null;\n  if (state.constraint && state.constraint.target === parseFen(state.fen).turn) {\n    const constrained = legalMovesFiltered(state).filter((m) => matchesConstraint(m, state.constraint));\n    if (constrained.length && !constrained.some((m) => m.from === legal.from && m.to === legal.to && m.promotion === legal.promotion)) return null;\n  }\n  const mover = parseFen(state.fen).turn;\n  const enemy = other(mover);\n  const wasInCheck = queenInCheck(state.fen, mover);\n  const enemyWasExposed = isExposed(state.royal, enemy);\n  const parts = parseFen(state.fen);\n  const pseudo = {\n    from: legal.from,\n    to: legal.to,\n    piece: legal.piece,\n    captured: legal.captured,\n    promotion: legal.promotion,\n    epCapture: legal.isEnPassant()\n  };\n  const g2 = applyPseudo(parts.grid, pseudo);\n  const newFen = fenAfterMove(parts, mover, pseudo, g2);\n  let royal = updateExposure(state.royal ?? createRoyalState(state.fen), mover, legal.piece, legal.to, wasInCheck);\n  royal = updateCheckCount(royal, newFen, mover, threeCheckOn(state));\n  const capturedRec = { w: [...state.captured.w], b: [...state.captured.b] };\n  if (legal.captured) capturedRec[enemy].push(legal.captured);\n  const enemyInCheck = queenInCheck(newFen, enemy);\n  const capturedQueen = legal.captured === "q";\n  const enemyLegalCount = capturedQueen ? 0 : legalMovesFiltered({ ...state, fen: newFen, royal, mode: "move", result: null }).length;\n  let result = null;\n  let san = legal.san;\n  if (capturedQueen) {\n    result = { type: "queen-capture", winner: mover, via: enemyWasExposed ? "exposed" : "capture", reason: `${mover === "w" ? "White" : "Black"} captured the royal queen` };\n  } else if (enemyInCheck && enemyLegalCount === 0) {\n    result = { type: "queen-capture", winner: mover, via: "mate", reason: `${enemy === "w" ? "White" : "Black"}\'s queen has no legal response and is captured` };\n    san = san.replace(/\\+$/, "") + "#";\n  } else if (threeCheckOn(state) && royal.checkCount >= 3) {\n    result = { type: "three-check", winner: mover, reason: `${mover === "w" ? "White" : "Black"} gave three checks to the royal queen` };\n  } else if (!enemyInCheck && enemyLegalCount === 0) {\n    result = { type: "stalemate", reason: "Stalemate \\u2014 the queen has no legal move" };\n  } else if (parts.half + (legal.piece === "p" || legal.captured ? 0 : 1) >= 100) {\n    result = { type: "draw", reason: "Fifty-move rule" };\n  }\n  const ply = state.ply + 1;\n  const deckMode = state.variant === "royalDeck";\n  return {\n    ...state,\n    fen: newFen,\n    royal,\n    result,\n    history: [...state.history, { ply, color: mover, text: san, from: legal.from, to: legal.to }],\n    captured: capturedRec,\n    lastMove: { from: legal.from, to: legal.to },\n    lastMovedType: legal.piece,\n    constraint: null,\n    ply,\n    mode: result ? "over" : deckMode ? "draw" : "move",\n    drawer: result ? null : deckMode ? mover : null,\n    drawn: null,\n    drawnNullified: false\n  };\n}\nfunction backRankSquaresRoyal(player) {\n  const ranks = player === "w" ? [1, 2] : [8, 7];\n  const out = [];\n  for (const r of ranks) for (const f of "abcdefgh") out.push(`${f}${r}`);\n  return out;\n}\nfunction placementResultRoyal(state, player, type, sq) {\n  const parts = parseFen(state.fen);\n  if (pieceOf(parts.grid, ...sqToRC(sq))) return null;\n  if (!backRankSquaresRoyal(player).includes(sq)) return null;\n  if (type === "q" || type === "k") return null;\n  const g2 = parts.grid.map((row) => [...row]);\n  const [r, c] = sqToRC(sq);\n  g2[r][c] = player === "w" ? type.toUpperCase() : type;\n  const fen2 = buildFen({ ...parts, grid: g2, turn: other(player), castling: "-", ep: "-", half: 0 });\n  if (queenInCheck(fen2, player)) return null;\n  if (queenInCheck(fen2, other(player))) return null;\n  const enemyLegal = legalMovesFiltered({ ...state, fen: fen2, mode: "move", result: null });\n  if (enemyLegal.length === 0) return null;\n  return { fen: fen2 };\n}\nfunction applyRoyalPlacement(state, type, sq) {\n  if (state.mode !== "placement" || state.result) return null;\n  const player = parseFen(state.fen).turn;\n  const res = placementResultRoyal(state, player, type, sq);\n  if (!res) return null;\n  const royal = updateExposure(state.royal ?? createRoyalState(state.fen), player, type, sq, false);\n  const ply = state.ply + 1;\n  return {\n    ...state,\n    fen: res.fen,\n    royal,\n    pending: { ...state.pending, [player]: null },\n    constraint: null,\n    lastMove: { from: sq, to: sq },\n    lastMovedType: type,\n    history: [...state.history, { ply, color: player, text: `+${type.toUpperCase()}@${sq}`, from: sq, to: sq }],\n    ply,\n    mode: "draw",\n    drawer: player\n  };\n}\nfunction swapResultRoyal(state, a, b, drawer) {\n  const parts = parseFen(state.fen);\n  const pa = pieceOf(parts.grid, ...sqToRC(a));\n  const pb = pieceOf(parts.grid, ...sqToRC(b));\n  if (!pa || !pb || a === b) return null;\n  if (pa.type === pb.type && pa.color === pb.color) return null;\n  const g2 = parts.grid.map((row) => [...row]);\n  const [r1, c1] = sqToRC(a);\n  const [r2, c2] = sqToRC(b);\n  const t = g2[r1][c1];\n  g2[r1][c1] = g2[r2][c2];\n  g2[r2][c2] = t;\n  for (let c = 0; c < 8; c++) {\n    const top = g2[0][c];\n    const bot = g2[7][c];\n    if (top && top.toLowerCase() === "p" || bot && bot.toLowerCase() === "p") return null;\n  }\n  if (!queenSquareInGrid(g2, "w") || !queenSquareInGrid(g2, "b")) return null;\n  const fen2 = buildFen({ ...parts, grid: g2, turn: other(drawer), castling: "-", ep: "-", half: 0 });\n  if (queenInCheck(fen2, drawer)) return null;\n  const opp = other(drawer);\n  const oppLegal = legalMovesFiltered({ ...state, fen: fen2, mode: "move", result: null });\n  if (oppLegal.length === 0) return null;\n  const changedQueens = [];\n  ["w", "b"].forEach((col) => {\n    if (queenSquareInGrid(parts.grid, col) !== queenSquareInGrid(g2, col)) changedQueens.push(col);\n  });\n  return { fen: fen2, changedQueens };\n}\nfunction afterSwap(state, drawer, changedQueens, queenSquaresAfter) {\n  let royal = state.royal ?? createRoyalState(state.fen);\n  for (const col of changedQueens) {\n    const sq = queenSquaresAfter[col];\n    if (sq) royal = noteQueenOccupied(royal, col, sq);\n  }\n  const before = royal.checkCount;\n  royal = updateCheckCount(royal, state.fen, drawer, threeCheckOn(state));\n  let s = { ...state, royal };\n  if (threeCheckOn(state) && royal.checkCount >= 3 && royal.checkCount !== before) {\n    s = {\n      ...s,\n      result: { type: "three-check", winner: drawer, reason: `${drawer === "w" ? "White" : "Black"} gave three checks to the royal queen` },\n      mode: "over",\n      drawer: null\n    };\n  }\n  return s;\n}\n\n// src/chess-uno-hybrid-game/src/variants/monoArmy.ts\nvar isMono = (s) => {\n  if (!s) return false;\n  if ("army" in s) return true;\n  return s.variant === "mono" || s.variant === "monoDeck";\n};\nfunction isCastlingAvailable(state, color) {\n  const clear = { kingside: false, queenside: false };\n  const { grid, castling } = parseFen(state.fen);\n  const rookAt = (sq) => {\n    const p = pieceAt(grid, sq);\n    return !!p && p.type === "r" && p.color === color;\n  };\n  if (color === "w") {\n    clear.kingside = castling.includes("K") && rookAt("h1");\n    clear.queenside = castling.includes("Q") && rookAt("a1");\n  } else {\n    clear.kingside = castling.includes("k") && rookAt("h8");\n    clear.queenside = castling.includes("q") && rookAt("a8");\n  }\n  return clear;\n}\nfunction allowedPromotions(state, color) {\n  const army = state.mono?.army[color];\n  const out = ["q"];\n  if (!army) return ["q", "r", "b", "n"];\n  if (army.r) out.push("r");\n  if (army.b) out.push("b");\n  if (army.n) out.push("n");\n  return out;\n}\n\n// src/chess-uno-hybrid-game/src/variants/threeCheck.ts\nvar isRush = (s) => {\n  if (!s) return false;\n  if ("target" in s) return true;\n  return s.variant === "rush" || s.variant === "rushDeck";\n};\nfunction positionKey(fen) {\n  const p = fen.split(" ");\n  return `${p[0]} ${p[1] ?? "w"} ${p[2] ?? "-"} ${p[3] ?? "-"}`;\n}\nfunction updateCheckCount2(state, mover, gaveCheck) {\n  if (!state.rush || !gaveCheck || state.result) return state;\n  const rush = {\n    ...state.rush,\n    checkCount: { ...state.rush.checkCount, [mover]: state.rush.checkCount[mover] + 1 }\n  };\n  if (rush.checkCount[mover] >= rush.target) {\n    return {\n      ...state,\n      rush,\n      result: {\n        type: "three-check",\n        winner: mover,\n        via: "rush-target",\n        reason: `${mover === "w" ? "White" : "Black"} reached ${rush.target} checks \\u2014 Check Rush!`\n      },\n      mode: "over",\n      drawer: null\n    };\n  }\n  return { ...state, rush };\n}\nfunction notePosition(state) {\n  if (!state.rush || state.result) return state;\n  const key2 = positionKey(state.fen);\n  const count = (state.rush.positions[key2] ?? 0) + 1;\n  const rush = { ...state.rush, positions: { ...state.rush.positions, [key2]: count } };\n  if (count >= 3) {\n    return {\n      ...state,\n      rush,\n      result: { type: "draw", reason: "Threefold repetition" },\n      mode: "over",\n      drawer: null\n    };\n  }\n  return { ...state, rush };\n}\nfunction finishRushEvent(state, mover, gaveCheck) {\n  let s = updateCheckCount2(state, mover, gaveCheck);\n  if (!s.result) s = notePosition(s);\n  return s;\n}\n\n// src/chess-uno-hybrid-game/src/engine/cards.ts\nfunction swapResult(fen, a, b, drawer, state) {\n  if (state && isRoyal(state)) {\n    const r = swapResultRoyal(state, a, b, drawer);\n    return r ? { fen: r.fen, changedQueens: r.changedQueens } : null;\n  }\n  const { grid } = parseFen(fen);\n  const pa = pieceAt(grid, a);\n  const pb = pieceAt(grid, b);\n  if (!pa || !pb || a === b) return null;\n  if (pa.type === pb.type && pa.color === pb.color) return null;\n  const res = positionAfterEdit(\n    fen,\n    (g) => {\n      const [r1, c1] = sqToRC(a);\n      const [r2, c2] = sqToRC(b);\n      const t = g[r1][c1];\n      g[r1][c1] = g[r2][c2];\n      g[r2][c2] = t;\n    },\n    other(drawer)\n  );\n  if (!res) return null;\n  if (res.chess.isCheckmate() || res.chess.isStalemate()) return null;\n  return res;\n}\nfunction occupiedSquares(fen) {\n  const { grid } = parseFen(fen);\n  const out = [];\n  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c]) out.push(rcToSq(r, c));\n  return out;\n}\nfunction legalSwaps(fen, drawer, state) {\n  const sqs = occupiedSquares(fen);\n  const out = [];\n  for (let i = 0; i < sqs.length; i++) {\n    for (let j = i + 1; j < sqs.length; j++) {\n      if (swapResult(fen, sqs[i], sqs[j], drawer, state)) out.push([sqs[i], sqs[j]]);\n    }\n  }\n  return out;\n}\nvar PLACEABLE = {\n  supports: ["r", "b", "n"],\n  minor: ["n", "b"]\n};\nfunction backRankSquares(player) {\n  const ranks = player === "w" ? [1, 2] : [8, 7];\n  const out = [];\n  for (const r of ranks) for (const f of "abcdefgh") out.push(`${f}${r}`);\n  return out;\n}\nfunction placementResult(fen, player, type, sq, state) {\n  if (state && isRoyal(state)) {\n    const r = placementResultRoyal(state, player, type, sq);\n    return r ? { fen: r.fen, chess: void 0 } : null;\n  }\n  const { grid } = parseFen(fen);\n  if (pieceAt(grid, sq)) return null;\n  if (!backRankSquares(player).includes(sq)) return null;\n  const res = positionAfterEdit(\n    fen,\n    (g) => {\n      const [r, c] = sqToRC(sq);\n      g[r][c] = player === "w" ? type.toUpperCase() : type;\n    },\n    other(player)\n  );\n  if (!res) return null;\n  if (res.chess.isCheckmate()) return null;\n  if (!isRush(state) && res.chess.isCheck()) return null;\n  if (res.chess.isStalemate()) return null;\n  return res;\n}\nfunction placementOptions(fen, player, kind, state) {\n  const out = [];\n  for (const type of PLACEABLE[kind]) {\n    const squares = backRankSquares(player).filter((sq) => placementResult(fen, player, type, sq, state));\n    if (squares.length) out.push({ type, squares });\n  }\n  return out;\n}\nfunction constraintMatches(c, m) {\n  switch (c.kind) {\n    case "capture":\n      return m.isCapture();\n    case "pawn":\n      return m.piece === "p";\n    case "copycat":\n    case "wild":\n      return m.piece === c.pieceType;\n    case "quiet":\n      return !m.isCapture();\n    case "color":\n      return squareColor(m.from) === c.squareColor;\n    case "check":\n      return m.san.includes("+") || m.san.includes("#");\n  }\n}\nfunction getLegalMoves(state) {\n  let all = isRoyal(state) ? legalMovesFiltered(state) : legalMoves(state.fen);\n  if (isMono(state)) {\n    const allowed = allowedPromotions(state, turnOf(state.fen));\n    all = all.filter((m) => !m.promotion || allowed.includes(m.promotion));\n  }\n  const c = state.constraint;\n  if (!c || c.target !== turnOf(state.fen)) return all;\n  const filtered = all.filter((m) => constraintMatches(c, m));\n  return filtered.length ? filtered : all;\n}\nfunction addLog(state, entry) {\n  const id = (state.log[0]?.id ?? 0) + 1;\n  return { ...state, log: [{ id, ...entry }, ...state.log].slice(0, 60) };\n}\n\n// src/chess-uno-hybrid-game/src/variants/crazyhouse.ts\nvar isCrazy = (s) => {\n  if (!s) return false;\n  if ("reserve" in s) return true;\n  return s.variant === "crazyhouse";\n};\nvar pawnDropAllowed = (square) => square[1] !== "1" && square[1] !== "8";\nvar emptySquares = (fen) => {\n  const { grid } = parseFen(fen);\n  const out = [];\n  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) out.push(rcToSq(r, c));\n  return out;\n};\nfunction positionKey2(state) {\n  const p = state.fen.split(" ");\n  const res = state.crazy?.reserve ?? { w: [], b: [] };\n  const pack = (a) => [...a].sort().join("");\n  return `${p[0]} ${p[1] ?? "w"} ${p[2] ?? "-"} ${p[3] ?? "-"} |w:${pack(res.w)}|b:${pack(res.b)}`;\n}\nfunction createCrazyState(fen) {\n  const st = { reserve: { w: [], b: [] }, positions: {} };\n  st.positions[positionKey2({ fen, crazy: st })] = 1;\n  return st;\n}\nfunction addToReserve(state, color, capturedPiece) {\n  const cur = state.crazy ?? createCrazyState(state.fen);\n  return {\n    ...cur,\n    positions: cur.positions,\n    reserve: { ...cur.reserve, [color]: [...cur.reserve[color], capturedPiece] }\n  };\n}\nfunction dropResultFen(fen, color, piece, to) {\n  const p = parseFen(fen);\n  const [r, c] = sqToRC(to);\n  if (p.grid[r][c]) return null;\n  p.grid[r][c] = color === "w" ? piece.toUpperCase() : piece;\n  p.castling = sanitizeCastling(p.grid, p.castling);\n  p.ep = "-";\n  p.half = 0;\n  if (color === "b") p.full += 1;\n  p.turn = other(color);\n  const out = buildFen(p);\n  const chess = tryLoad(out);\n  return chess ? { fen: out, chess } : null;\n}\nfunction isLegalDrop(state, drop, color) {\n  const reserve = state.crazy?.reserve[color] ?? [];\n  if (!reserve.includes(drop.piece)) return false;\n  if (drop.piece === "k") return false;\n  const { grid } = parseFen(state.fen);\n  if (pieceAt(grid, drop.to)) return false;\n  if (drop.piece === "p" && !pawnDropAllowed(drop.to)) return false;\n  const res = dropResultFen(state.fen, color, drop.piece, drop.to);\n  if (!res) return false;\n  const parts = res.fen.split(" ");\n  parts[1] = color;\n  const probe = tryLoad(parts.join(" "));\n  return !!probe && !probe.isCheck();\n}\nfunction generateDropMoves(state, color) {\n  const reserve = state.crazy?.reserve[color] ?? [];\n  if (!reserve.length) return [];\n  const types = [...new Set(reserve)];\n  const out = [];\n  for (const piece of types) {\n    for (const to of emptySquares(state.fen)) {\n      if (piece === "p" && !pawnDropAllowed(to)) continue;\n      if (isLegalDrop(state, { piece, to }, color)) out.push({ type: "drop", piece, to });\n    }\n  }\n  return out;\n}\nfunction crazyLegalMoves(state) {\n  const normals = legalMoves(state.fen).map((m) => ({\n    type: "move",\n    from: m.from,\n    to: m.to,\n    promotion: m.promotion,\n    captured: m.captured,\n    piece: m.piece\n  }));\n  return [...normals, ...generateDropMoves(state, turnOf(state.fen))];\n}\nfunction noteCrazyPosition(state) {\n  if (!state.crazy || state.result) return state;\n  const key2 = positionKey2(state);\n  const count = (state.crazy.positions[key2] ?? 0) + 1;\n  const next = { ...state, crazy: { ...state.crazy, positions: { ...state.crazy.positions, [key2]: count } } };\n  if (count >= 3) {\n    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };\n  }\n  return next;\n}\nfunction finishCrazyEvent(state, mover, chessAfter, opts) {\n  if (state.result) return state;\n  const oppReplies = crazyLegalMoves(state);\n  if (oppReplies.length === 0) {\n    if (chessAfter.isCheck()) {\n      return {\n        ...state,\n        mode: "over",\n        result: {\n          type: "checkmate",\n          winner: mover,\n          ...opts.drop ? { via: "drop" } : {},\n          reason: opts.drop ? `Drop mate! ${mover === "w" ? "White" : "Black"} wins.` : "Checkmate"\n        }\n      };\n    }\n    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };\n  }\n  let s = noteCrazyPosition(state);\n  if (s.result) return s;\n  if (parseFen(s.fen).half >= 100) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };\n  }\n  const reservesEmpty = (s.crazy?.reserve.w.length ?? 0) === 0 && (s.crazy?.reserve.b.length ?? 0) === 0;\n  if (reservesEmpty && chessAfter.isInsufficientMaterial()) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };\n  }\n  return s;\n}\nvar dropNotation = (piece, to) => `${piece.toUpperCase()}@${to}`;\n\n// src/chess-uno-hybrid-game/src/variants/fogOfWar.ts\nvar isFog = (s) => {\n  if (!s) return false;\n  if ("variant" in s) return s.variant === "fog";\n  return "positions" in s && !("checkCount" in s);\n};\nvar inBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;\nvar KNIGHT_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];\nvar KING_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];\nvar DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\nvar ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];\nfunction pieceRangeOnGrid(grid, square) {\n  const out = /* @__PURE__ */ new Set();\n  const pc = pieceAt(grid, square);\n  if (!pc) return out;\n  const [r, c] = sqToRC(square);\n  const add = (rr, cc) => {\n    if (inBoard(rr, cc)) out.add(rcToSq(rr, cc));\n  };\n  if (pc.type === "p") {\n    const dir = pc.color === "w" ? -1 : 1;\n    const startRow = pc.color === "w" ? 6 : 1;\n    add(r + dir, c);\n    if (r === startRow && inBoard(r + dir, c) && !grid[r + dir][c] && inBoard(r + 2 * dir, c) && !grid[r + 2 * dir][c]) {\n      add(r + 2 * dir, c);\n    }\n    add(r + dir, c - 1);\n    add(r + dir, c + 1);\n    return out;\n  }\n  if (pc.type === "n" || pc.type === "k") {\n    for (const [dr, dc] of pc.type === "n" ? KNIGHT_OFF : KING_OFF) add(r + dr, c + dc);\n    return out;\n  }\n  const dirs = pc.type === "b" ? DIAG : pc.type === "r" ? ORTH : [...DIAG, ...ORTH];\n  for (const [dr, dc] of dirs) {\n    let rr = r + dr;\n    let cc = c + dc;\n    while (inBoard(rr, cc)) {\n      out.add(rcToSq(rr, cc));\n      if (grid[rr][cc]) break;\n      rr += dr;\n      cc += dc;\n    }\n  }\n  return out;\n}\nfunction computeVisibility(state, color) {\n  const { grid } = parseFen(state.fen);\n  const out = /* @__PURE__ */ new Set();\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const pcColor = ch === ch.toUpperCase() ? "w" : "b";\n      if (pcColor !== color) continue;\n      const sq = rcToSq(r, c);\n      out.add(sq);\n      for (const s of pieceRangeOnGrid(grid, sq)) out.add(s);\n    }\n  }\n  return out;\n}\nfunction visibleEnemyPieces(state, color) {\n  const vis = computeVisibility(state, color);\n  const { grid } = parseFen(state.fen);\n  const out = [];\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const pcColor = ch === ch.toUpperCase() ? "w" : "b";\n      if (pcColor === color) continue;\n      const sq = rcToSq(r, c);\n      if (vis.has(sq)) out.push({ square: sq, piece: ch.toLowerCase() });\n    }\n  }\n  return out;\n}\nfunction fogLegalMoves(state) {\n  const fen = state.fen;\n  const parts = fen.split(" ");\n  const ep = parts[3] ?? "-";\n  const turn = turnOf(fen);\n  const { grid } = parseFen(fen);\n  const moves = [];\n  const push = (from, to, piece, captured, promotion, enPassant) => {\n    moves.push({ from, to, piece, captured, promotion, enPassant });\n  };\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const color = ch === ch.toUpperCase() ? "w" : "b";\n      if (color !== turn) continue;\n      const type = ch.toLowerCase();\n      const from = rcToSq(r, c);\n      if (type === "p") {\n        const dir = color === "w" ? -1 : 1;\n        const startRow = color === "w" ? 6 : 1;\n        const promoRow = color === "w" ? 0 : 7;\n        const fwdR = r + dir;\n        if (inBoard(fwdR, c) && !grid[fwdR][c]) {\n          const to = rcToSq(fwdR, c);\n          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);\n          else push(from, to, "p");\n          const dblR = r + 2 * dir;\n          if (r === startRow && inBoard(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");\n        }\n        for (const dc of [-1, 1]) {\n          const cc = c + dc;\n          if (!inBoard(fwdR, cc)) continue;\n          const to = rcToSq(fwdR, cc);\n          const target = grid[fwdR][cc];\n          if (target) {\n            const tc = target === target.toUpperCase() ? "w" : "b";\n            if (tc !== color) {\n              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);\n              else push(from, to, "p", target.toLowerCase());\n            }\n          } else if (to === ep) {\n            const capSq = rcToSq(r, cc);\n            const cap = pieceAt(grid, capSq);\n            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);\n          }\n        }\n        continue;\n      }\n      if (type === "n" || type === "k") {\n        for (const [dr, dc] of type === "n" ? KNIGHT_OFF : KING_OFF) {\n          const rr = r + dr;\n          const cc = c + dc;\n          if (!inBoard(rr, cc)) continue;\n          const t = grid[rr][cc];\n          if (!t) push(from, rcToSq(rr, cc), type);\n          else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());\n          }\n        }\n        continue;\n      }\n      const dirs = type === "b" ? DIAG : type === "r" ? ORTH : [...DIAG, ...ORTH];\n      for (const [dr, dc] of dirs) {\n        let rr = r + dr;\n        let cc = c + dc;\n        while (inBoard(rr, cc)) {\n          const t = grid[rr][cc];\n          const to = rcToSq(rr, cc);\n          if (!t) {\n            push(from, to, type);\n          } else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, to, type, t.toLowerCase());\n            break;\n          }\n          rr += dr;\n          cc += dc;\n        }\n      }\n    }\n  }\n  return moves;\n}\nfunction positionKey3(state) {\n  const p = state.fen.split(" ");\n  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;\n}\nfunction noteFogPosition(state) {\n  if (!state.fog || state.result) return state;\n  const key2 = positionKey3(state);\n  const count = (state.fog.positions[key2] ?? 0) + 1;\n  const next = { ...state, fog: { positions: { ...state.fog.positions, [key2]: count } } };\n  if (count >= 3) {\n    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };\n  }\n  return next;\n}\nfunction insuffMaterialFen(fen) {\n  const { grid } = parseFen(fen);\n  const minors = [];\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const t = ch.toLowerCase();\n      if (t === "p" || t === "r" || t === "q") return false;\n      if (t === "b" || t === "n") minors.push({ type: t, sq: rcToSq(r, c) });\n    }\n  }\n  if (minors.length <= 1) return true;\n  return minors.length === 2 && minors.every((m) => m.type === "b") && squareColor(minors[0].sq) === squareColor(minors[1].sq);\n}\nfunction fogFenAfter(state, move) {\n  const p = parseFen(state.fen);\n  const [fr, fc] = sqToRC(move.from);\n  const [tr, tc] = sqToRC(move.to);\n  const pieceCh = p.grid[fr][fc];\n  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";\n  let capturedType;\n  const targetCh = p.grid[tr][tc];\n  if (targetCh) capturedType = targetCh.toLowerCase();\n  p.grid[fr][fc] = null;\n  if (move.enPassant) {\n    p.grid[fr][tc] = null;\n    capturedType = "p";\n  }\n  const placedType = move.promotion ?? pieceCh.toLowerCase();\n  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;\n  const isDouble = move.piece === "p" && Math.abs(tr - fr) === 2;\n  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";\n  p.castling = "-";\n  p.half = move.piece === "p" || capturedType ? 0 : p.half + 1;\n  if (mover === "b") p.full += 1;\n  p.turn = other(mover);\n  return { fen: buildFen(p), capturedType };\n}\nfunction finishFogEvent(state, mover, capturedType) {\n  if (state.result) return state;\n  if (capturedType === "k") {\n    return {\n      ...state,\n      mode: "over",\n      result: { type: "checkmate", winner: mover, via: "king-capture", reason: `King captured \\u2014 ${mover === "w" ? "White" : "Black"} wins!` }\n    };\n  }\n  if (fogLegalMoves(state).length === 0) {\n    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };\n  }\n  let s = noteFogPosition(state);\n  if (s.result) return s;\n  if (parseFen(s.fen).half >= 100) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };\n  }\n  if (insuffMaterialFen(s.fen)) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };\n  }\n  return s;\n}\n\n// src/chess-uno-hybrid-game/src/variants/progressiveMarseillais.ts\nvar isProg = (s) => {\n  if (!s) return false;\n  if ("variant" in s) return s.variant === "progressive";\n  return "turnIndex" in s;\n};\nvar turnNForIndex = (submode, turnIndex) => submode === "progressive" ? turnIndex + 1 : turnIndex === 0 ? 1 : 2;\nfunction createProgState(fen, opts = {}) {\n  const st = {\n    submode: opts.submode ?? "marseillais",\n    passingThrough: opts.passingThrough ?? true,\n    captureKing: opts.captureKing ?? false,\n    turnIndex: 0,\n    turnN: 1,\n    movesRemaining: 1,\n    movesMadeThisTurn: 0,\n    turnMoves: [],\n    lastTurnSummary: null,\n    lastSingleMove: null,\n    positions: {}\n  };\n  st.positions = { [positionKey4({ fen })]: 1 };\n  return st;\n}\nvar progOf = (state) => state.prog ?? createProgState(state.fen);\nfunction positionKey4(state) {\n  const p = state.fen.split(" ");\n  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;\n}\nvar inBoard2 = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;\nvar KNIGHT_OFF2 = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];\nvar KING_OFF2 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];\nvar DIAG2 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\nvar ORTH2 = [[1, 0], [-1, 0], [0, 1], [0, -1]];\nfunction properAttackSquares(grid, square) {\n  const out = /* @__PURE__ */ new Set();\n  const pc = pieceAt(grid, square);\n  if (!pc) return out;\n  const [r, c] = sqToRC(square);\n  const add = (rr, cc) => {\n    if (inBoard2(rr, cc)) out.add(rcToSq(rr, cc));\n  };\n  if (pc.type === "p") {\n    const dir = pc.color === "w" ? -1 : 1;\n    add(r + dir, c - 1);\n    add(r + dir, c + 1);\n    return out;\n  }\n  if (pc.type === "n" || pc.type === "k") {\n    for (const [dr, dc] of pc.type === "n" ? KNIGHT_OFF2 : KING_OFF2) add(r + dr, c + dc);\n    return out;\n  }\n  const dirs = pc.type === "b" ? DIAG2 : pc.type === "r" ? ORTH2 : [...DIAG2, ...ORTH2];\n  for (const [dr, dc] of dirs) {\n    let rr = r + dr;\n    let cc = c + dc;\n    while (inBoard2(rr, cc)) {\n      out.add(rcToSq(rr, cc));\n      if (grid[rr][cc]) break;\n      rr += dr;\n      cc += dc;\n    }\n  }\n  return out;\n}\nfunction isSquareAttacked(grid, sq, by) {\n  const [tr, tc] = sqToRC(sq);\n  const want = (type) => by === "w" ? type.toUpperCase() : type;\n  const pawnRow = by === "w" ? tr + 1 : tr - 1;\n  for (const dc of [-1, 1]) if (inBoard2(pawnRow, tc + dc) && grid[pawnRow][tc + dc] === want("p")) return true;\n  for (const [dr, dc] of KNIGHT_OFF2) if (inBoard2(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want("n")) return true;\n  for (const [dr, dc] of KING_OFF2) if (inBoard2(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want("k")) return true;\n  for (const [dr, dc] of DIAG2) {\n    let rr = tr + dr;\n    let cc = tc + dc;\n    while (inBoard2(rr, cc)) {\n      const ch = grid[rr][cc];\n      if (ch) {\n        if (ch === want("b") || ch === want("q")) return true;\n        break;\n      }\n      rr += dr;\n      cc += dc;\n    }\n  }\n  for (const [dr, dc] of ORTH2) {\n    let rr = tr + dr;\n    let cc = tc + dc;\n    while (inBoard2(rr, cc)) {\n      const ch = grid[rr][cc];\n      if (ch) {\n        if (ch === want("r") || ch === want("q")) return true;\n        break;\n      }\n      rr += dr;\n      cc += dc;\n    }\n  }\n  return false;\n}\nfunction isKingInCheck(fen, color) {\n  const ks = kingSquare(fen, color);\n  if (!ks) return false;\n  const { grid } = parseFen(fen);\n  return isSquareAttacked(grid, ks, other(color));\n}\nfunction attackersOf(fen, color) {\n  const ks = kingSquare(fen, color);\n  if (!ks) return [];\n  const { grid } = parseFen(fen);\n  const enemy = other(color);\n  const out = [];\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const pc = ch === ch.toUpperCase() ? "w" : "b";\n      if (pc !== enemy) continue;\n      const sq = rcToSq(r, c);\n      if (properAttackSquares(grid, sq).has(ks)) out.push({ square: sq, piece: ch.toLowerCase() });\n    }\n  }\n  return out;\n}\nvar withTurn = (fen, color) => {\n  const parts = fen.split(" ");\n  parts[1] = color;\n  return parts.join(" ");\n};\nfunction progFenAfter(fen, move) {\n  const p = parseFen(fen);\n  const [fr, fc] = sqToRC(move.from);\n  const [tr, tc] = sqToRC(move.to);\n  const pieceCh = p.grid[fr][fc];\n  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";\n  let capturedType;\n  const targetCh = p.grid[tr][tc];\n  if (targetCh) capturedType = targetCh.toLowerCase();\n  p.grid[fr][fc] = null;\n  if (move.enPassant) {\n    p.grid[fr][tc] = null;\n    capturedType = "p";\n  }\n  const placedType = move.promotion ?? pieceCh.toLowerCase();\n  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;\n  if (move.castling === "k") {\n    p.grid[fr][5] = p.grid[fr][7];\n    p.grid[fr][7] = null;\n  } else if (move.castling === "q") {\n    p.grid[fr][3] = p.grid[fr][0];\n    p.grid[fr][0] = null;\n  }\n  const pieceType = pieceCh.toLowerCase();\n  let rights = p.castling === "-" ? "" : p.castling;\n  const strip = (ch) => {\n    rights = rights.replace(ch, "");\n  };\n  if (pieceType === "k") {\n    if (mover === "w") {\n      strip("K");\n      strip("Q");\n    } else {\n      strip("k");\n      strip("q");\n    }\n  }\n  const homeRook = { a1: "Q", h1: "K", a8: "q", h8: "k" };\n  if (pieceType === "r" && homeRook[move.from]) strip(homeRook[move.from]);\n  if (capturedType === "r" && homeRook[move.to]) strip(homeRook[move.to]);\n  p.castling = sanitizeCastling(p.grid, rights || "-");\n  const isDouble = pieceType === "p" && Math.abs(tr - fr) === 2;\n  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";\n  p.half = pieceType === "p" || capturedType ? 0 : p.half + 1;\n  if (mover === "b") p.full += 1;\n  p.turn = other(mover);\n  return { fen: buildFen(p), capturedType };\n}\nfunction pseudoMovesFen(fen, color) {\n  const p = parseFen(fen);\n  const { grid } = p;\n  const ep = p.ep;\n  const moves = [];\n  const push = (from, to, piece, captured, promotion, enPassant, castling) => {\n    moves.push({ from, to, piece, captured, promotion, enPassant, castling });\n  };\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const pc = ch === ch.toUpperCase() ? "w" : "b";\n      if (pc !== color) continue;\n      const type = ch.toLowerCase();\n      const from = rcToSq(r, c);\n      if (type === "p") {\n        const dir = color === "w" ? -1 : 1;\n        const startRow = color === "w" ? 6 : 1;\n        const promoRow = color === "w" ? 0 : 7;\n        const fwdR = r + dir;\n        if (inBoard2(fwdR, c) && !grid[fwdR][c]) {\n          const to = rcToSq(fwdR, c);\n          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);\n          else push(from, to, "p");\n          const dblR = r + 2 * dir;\n          if (r === startRow && inBoard2(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");\n        }\n        for (const dc of [-1, 1]) {\n          const cc = c + dc;\n          if (!inBoard2(fwdR, cc)) continue;\n          const to = rcToSq(fwdR, cc);\n          const target = grid[fwdR][cc];\n          if (target) {\n            const tc = target === target.toUpperCase() ? "w" : "b";\n            if (tc !== color) {\n              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);\n              else push(from, to, "p", target.toLowerCase());\n            }\n          } else if (to === ep) {\n            const capSq = rcToSq(r, cc);\n            const cap = pieceAt(grid, capSq);\n            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);\n          }\n        }\n        continue;\n      }\n      if (type === "n" || type === "k") {\n        for (const [dr, dc] of type === "n" ? KNIGHT_OFF2 : KING_OFF2) {\n          const rr = r + dr;\n          const cc = c + dc;\n          if (!inBoard2(rr, cc)) continue;\n          const t = grid[rr][cc];\n          if (!t) push(from, rcToSq(rr, cc), type);\n          else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());\n          }\n        }\n        continue;\n      }\n      const dirs = type === "b" ? DIAG2 : type === "r" ? ORTH2 : [...DIAG2, ...ORTH2];\n      for (const [dr, dc] of dirs) {\n        let rr = r + dr;\n        let cc = c + dc;\n        while (inBoard2(rr, cc)) {\n          const t = grid[rr][cc];\n          const to = rcToSq(rr, cc);\n          if (!t) {\n            push(from, to, type);\n          } else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, to, type, t.toLowerCase());\n            break;\n          }\n          rr += dr;\n          cc += dc;\n        }\n      }\n    }\n  }\n  const enemy = other(color);\n  const row = color === "w" ? 7 : 0;\n  const kingCh = color === "w" ? "K" : "k";\n  const rookCh = color === "w" ? "R" : "r";\n  const rights = p.castling === "-" ? "" : p.castling;\n  const ksRight = color === "w" ? "K" : "k";\n  const qsRight = color === "w" ? "Q" : "q";\n  const eSq = rcToSq(row, 4);\n  if (grid[row][4] === kingCh && !isSquareAttacked(grid, eSq, enemy)) {\n    const safe = (cc) => !isSquareAttacked(grid, rcToSq(row, cc), enemy);\n    if (rights.includes(ksRight) && grid[row][7] === rookCh && !grid[row][5] && !grid[row][6] && safe(5) && safe(6)) {\n      push(eSq, rcToSq(row, 6), "k", void 0, void 0, void 0, "k");\n    }\n    if (rights.includes(qsRight) && grid[row][0] === rookCh && !grid[row][3] && !grid[row][2] && !grid[row][1] && safe(3) && safe(2)) {\n      push(eSq, rcToSq(row, 2), "k", void 0, void 0, void 0, "q");\n    }\n  }\n  return moves;\n}\nfunction legalMovesFen(fen, color, opts) {\n  let moves = pseudoMovesFen(fen, color);\n  if (!opts.captureKing) moves = moves.filter((m) => m.captured !== "k");\n  const needSafe = !opts.passingThrough || opts.mustEndSafe;\n  if (needSafe) {\n    moves = moves.filter((m) => !isKingInCheck(progFenAfter(fen, m).fen, color));\n  }\n  return moves;\n}\nfunction progLegalMoves(state) {\n  const prog = progOf(state);\n  const color = turnOf(state.fen);\n  return legalMovesFen(state.fen, color, {\n    passingThrough: prog.passingThrough,\n    captureKing: prog.captureKing,\n    mustEndSafe: prog.movesRemaining <= 1\n  });\n}\nfunction resolvingCandidates(fen, color, captureKing) {\n  const attackers = attackersOf(fen, color);\n  if (!attackers.length) return [];\n  const ks = kingSquare(fen, color);\n  const [kr, kc] = sqToRC(ks);\n  const attackerSquares = new Set(attackers.map((a) => a.square));\n  const blockSquares = /* @__PURE__ */ new Set();\n  for (const a of attackers) {\n    if (a.piece === "b" || a.piece === "r" || a.piece === "q") {\n      const [ar, ac] = sqToRC(a.square);\n      const dr = Math.sign(kr - ar);\n      const dc = Math.sign(kc - ac);\n      let rr = ar + dr;\n      let cc = ac + dc;\n      while (rr !== kr || cc !== kc) {\n        blockSquares.add(rcToSq(rr, cc));\n        rr += dr;\n        cc += dc;\n      }\n    }\n  }\n  return pseudoMovesFen(fen, color).filter((m) => {\n    if (!captureKing && m.captured === "k") return false;\n    if (m.piece === "k") return true;\n    if (m.to && attackerSquares.has(m.to)) return true;\n    if (blockSquares.has(m.to)) return true;\n    if (m.enPassant) {\n      const [fr, fc] = sqToRC(m.from);\n      const [, tc] = sqToRC(m.to);\n      if (attackerSquares.has(rcToSq(fr, tc))) return true;\n    }\n    return false;\n  });\n}\nfunction hasResolvingSequenceFen(fen, color, maxMoves, prog) {\n  if (!isKingInCheck(fen, color)) return true;\n  if (maxMoves <= 0) return false;\n  const startFen = withTurn(fen, color);\n  const oneMove = () => legalMovesFen(startFen, color, { passingThrough: prog.passingThrough, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;\n  if (maxMoves === 1) return oneMove();\n  if (!prog.passingThrough) return oneMove();\n  const memo = /* @__PURE__ */ new Set();\n  let nodes = 0;\n  const dfs = (curFen, left) => {\n    if (!isKingInCheck(curFen, color)) return true;\n    if (left <= 0) return false;\n    if (++nodes > 8e4) return false;\n    const key2 = `${curFen}|${left}`;\n    if (memo.has(key2)) return false;\n    memo.add(key2);\n    if (left === 1) {\n      return legalMovesFen(curFen, color, { passingThrough: true, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;\n    }\n    const cands = resolvingCandidates(curFen, color, prog.captureKing);\n    const score = (m) => m.captured === "k" ? 0 : m.piece === "k" ? 2 : m.to && blockSquaresOf(curFen, color).has(m.to) ? 1 : 3;\n    const blockSquaresOf = (f, c) => {\n      const s = /* @__PURE__ */ new Set();\n      const ksq = kingSquare(f, c);\n      if (!ksq) return s;\n      const [kr2, kc2] = sqToRC(ksq);\n      for (const a of attackersOf(f, c)) {\n        if (a.piece === "b" || a.piece === "r" || a.piece === "q") {\n          const [ar, ac] = sqToRC(a.square);\n          const dr = Math.sign(kr2 - ar);\n          const dc = Math.sign(kc2 - ac);\n          let rr = ar + dr;\n          let cc = ac + dc;\n          while (rr !== kr2 || cc !== kc2) {\n            s.add(rcToSq(rr, cc));\n            rr += dr;\n            cc += dc;\n          }\n        }\n      }\n      return s;\n    };\n    cands.sort((x, y) => score(x) - score(y));\n    for (const m of cands) {\n      const nf = progFenAfter(curFen, m).fen;\n      if (!isKingInCheck(nf, color)) return true;\n      if (dfs(withTurn(nf, color), left - 1)) return true;\n      if (nodes > 8e4) return false;\n    }\n    return false;\n  };\n  return dfs(startFen, maxMoves);\n}\nvar nameOf = (c) => c === "w" ? "White" : "Black";\nfunction sanFor(move, afterFen, mover) {\n  let san;\n  if (move.castling === "k") san = "O-O";\n  else if (move.castling === "q") san = "O-O-O";\n  else if (move.piece === "p")\n    san = `${move.captured ? `${FILES[move.from.charCodeAt(0) - 97]}x` : ""}${move.to}${move.promotion ? `=${move.promotion.toUpperCase()}` : ""}`;\n  else san = `${move.piece.toUpperCase()}${move.captured ? "x" : ""}${move.to}`;\n  if (move.captured !== "k" && isKingInCheck(afterFen, other(mover))) san += "+";\n  return san;\n}\nfunction completeTurn(s, mover) {\n  const prog = s.prog;\n  const opp = other(mover);\n  const idx = prog.turnIndex + 1;\n  const newN = turnNForIndex(prog.submode, idx);\n  const prog2 = {\n    ...prog,\n    turnIndex: idx,\n    turnN: newN,\n    movesRemaining: newN,\n    movesMadeThisTurn: 0,\n    turnMoves: [],\n    lastTurnSummary: { color: mover, moves: [...prog.turnMoves], n: prog.turnN }\n  };\n  let s2 = { ...s, prog: prog2 };\n  if (isKingInCheck(s2.fen, opp) && !hasResolvingSequenceFen(s2.fen, opp, newN, prog2)) {\n    return { ...s2, mode: "over", result: { type: "checkmate", winner: mover, reason: "Checkmate" } };\n  }\n  if (progLegalMoves(s2).length === 0) {\n    return { ...s2, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };\n  }\n  const key2 = positionKey4(s2);\n  const count = (prog2.positions[key2] ?? 0) + 1;\n  const positions = { ...prog2.positions, [key2]: count };\n  s2 = { ...s2, prog: { ...prog2, positions } };\n  if (count >= 3) {\n    return { ...s2, mode: "over", result: { type: "draw", reason: "Threefold repetition" } };\n  }\n  return s2;\n}\nfunction finishProgSingle(s, mover, capturedType) {\n  if (s.result) return s;\n  const prog = s.prog;\n  if (capturedType === "k") {\n    return {\n      ...s,\n      mode: "over",\n      result: { type: "checkmate", winner: mover, via: "king-capture", reason: `King captured \\u2014 ${nameOf(mover)} wins!` }\n    };\n  }\n  const opp = other(mover);\n  const oppNextN = turnNForIndex(prog.submode, prog.turnIndex + 1);\n  if (isKingInCheck(s.fen, opp) && !hasResolvingSequenceFen(s.fen, opp, oppNextN, prog)) {\n    const reason = prog.turnN > 1 ? `Checkmate on move ${prog.movesMadeThisTurn} of ${prog.turnN}` : "Checkmate";\n    return { ...s, mode: "over", result: { type: "checkmate", winner: mover, reason } };\n  }\n  if (parseFen(s.fen).half >= 100) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };\n  }\n  if (insuffMaterialFen(s.fen)) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Insufficient material" } };\n  }\n  if (prog.movesRemaining > 0) {\n    const fenMid = withTurn(s.fen, mover);\n    const sMid = { ...s, fen: fenMid };\n    const cont = progLegalMoves(sMid);\n    if (cont.length === 0) {\n      if (isKingInCheck(fenMid, mover)) {\n        return { ...sMid, mode: "over", result: { type: "checkmate", winner: opp, reason: "Checkmate" } };\n      }\n      return completeTurn({ ...s, prog: { ...prog, movesRemaining: 0 } }, mover);\n    }\n    if (isKingInCheck(fenMid, mover) && !hasResolvingSequenceFen(fenMid, mover, prog.movesRemaining, prog)) {\n      return { ...sMid, mode: "over", result: { type: "checkmate", winner: opp, reason: "Checkmate" } };\n    }\n    return sMid;\n  }\n  return completeTurn(s, mover);\n}\nfunction applyProgMove(state, input) {\n  if (state.mode !== "move" || state.result) return null;\n  const baseProg = state.prog ?? createProgState(state.fen);\n  const prog = isProg(state) ? baseProg : baseProg;\n  const withProg = { ...state, prog };\n  const promo = input.promotion ?? "q";\n  const m = progLegalMoves(withProg).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));\n  if (!m) return null;\n  const mover = turnOf(state.fen);\n  const { fen: afterFen, capturedType } = progFenAfter(state.fen, m);\n  const san = sanFor(m, afterFen, mover);\n  const captured = { w: [...state.captured.w], b: [...state.captured.b] };\n  if (capturedType) captured[other(mover)].push(capturedType);\n  const [fr] = sqToRC(m.from);\n  const [tr] = sqToRC(m.to);\n  const prog2 = {\n    ...prog,\n    movesRemaining: Math.max(0, prog.movesRemaining - 1),\n    movesMadeThisTurn: prog.movesMadeThisTurn + 1,\n    turnMoves: [...prog.turnMoves, san],\n    lastSingleMove: { from: m.from, to: m.to, piece: m.piece, double: m.piece === "p" && Math.abs(tr - fr) === 2 }\n  };\n  const ply = state.ply + 1;\n  const s = {\n    ...state,\n    fen: afterFen,\n    prog: prog2,\n    captured,\n    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],\n    lastMove: { from: m.from, to: m.to },\n    lastDrop: null,\n    lastMovedType: m.piece,\n    constraint: null,\n    ply,\n    mode: "move",\n    drawer: null\n  };\n  return finishProgSingle(s, mover, capturedType);\n}\n\n// src/chess-uno-hybrid-game/src/variants/racingKings.ts\nvar isRacing = (s) => {\n  if (!s) return false;\n  if ("variant" in s) return s.variant === "racing";\n  return "positions" in s && !!s && Object.keys(s).length === 1;\n};\nvar inBoard3 = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;\nvar KNIGHT_OFF3 = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];\nvar KING_OFF3 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];\nvar DIAG3 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\nvar ORTH3 = [[1, 0], [-1, 0], [0, 1], [0, -1]];\nfunction neighboursOf(sq) {\n  const [r, c] = sqToRC(sq);\n  const out = [];\n  for (const [dr, dc] of KING_OFF3) {\n    if (inBoard3(r + dr, c + dc)) out.push(rcToSq(r + dr, c + dc));\n  }\n  return out;\n}\nfunction enemyKingZone(state, color) {\n  const ek = kingSquare(state.fen, other(color));\n  const zone = /* @__PURE__ */ new Set();\n  if (!ek) return zone;\n  zone.add(ek);\n  for (const s of neighboursOf(ek)) zone.add(s);\n  return zone;\n}\nvar finishRowOf = (color) => color === "w" ? 0 : 7;\nfunction distanceToFinish(state, color) {\n  const ks = kingSquare(state.fen, color);\n  if (!ks) return 99;\n  const [r] = sqToRC(ks);\n  return Math.abs(finishRowOf(color) - r);\n}\nfunction isWin(state) {\n  const wk = kingSquare(state.fen, "w");\n  if (wk && sqToRC(wk)[0] === 0) return "w";\n  const bk = kingSquare(state.fen, "b");\n  if (bk && sqToRC(bk)[0] === 7) return "b";\n  return null;\n}\nfunction shortestKingPath(state, color) {\n  const ks = kingSquare(state.fen, color);\n  if (!ks) return null;\n  const goalRow = finishRowOf(color);\n  if (sqToRC(ks)[0] === goalRow) return [];\n  const { grid } = parseFen(state.fen);\n  const zone = enemyKingZone(state, color);\n  const prev = /* @__PURE__ */ new Map();\n  prev.set(ks, null);\n  const queue = [ks];\n  let goal = null;\n  while (queue.length) {\n    const cur2 = queue.shift();\n    if (sqToRC(cur2)[0] === goalRow) {\n      goal = cur2;\n      break;\n    }\n    for (const nb of neighboursOf(cur2)) {\n      if (prev.has(nb) || zone.has(nb)) continue;\n      const pc = pieceAt(grid, nb);\n      if (pc && pc.color === color) continue;\n      prev.set(nb, cur2);\n      queue.push(nb);\n    }\n  }\n  if (!goal) return null;\n  const path = [];\n  let cur = goal;\n  while (cur && cur !== ks) {\n    path.unshift(cur);\n    cur = prev.get(cur) ?? null;\n  }\n  return path;\n}\nfunction racingLegalMoves(state) {\n  const fen = state.fen;\n  const ep = fen.split(" ")[3] ?? "-";\n  const turn = turnOf(fen);\n  const { grid } = parseFen(fen);\n  const moves = [];\n  const push = (from, to, piece, captured, promotion, enPassant) => {\n    moves.push({ from, to, piece, captured, promotion, enPassant });\n  };\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const color = ch === ch.toUpperCase() ? "w" : "b";\n      if (color !== turn) continue;\n      const type = ch.toLowerCase();\n      const from = rcToSq(r, c);\n      if (type === "p") {\n        const dir = color === "w" ? -1 : 1;\n        const startRow = color === "w" ? 6 : 1;\n        const promoRow = color === "w" ? 0 : 7;\n        const fwdR = r + dir;\n        if (inBoard3(fwdR, c) && !grid[fwdR][c]) {\n          const to = rcToSq(fwdR, c);\n          if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", void 0, pr);\n          else push(from, to, "p");\n          const dblR = r + 2 * dir;\n          if (r === startRow && inBoard3(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), "p");\n        }\n        for (const dc of [-1, 1]) {\n          const cc = c + dc;\n          if (!inBoard3(fwdR, cc)) continue;\n          const to = rcToSq(fwdR, cc);\n          const target = grid[fwdR][cc];\n          if (target) {\n            const tc = target === target.toUpperCase() ? "w" : "b";\n            if (tc !== color) {\n              if (fwdR === promoRow) for (const pr of ["q", "r", "b", "n"]) push(from, to, "p", target.toLowerCase(), pr);\n              else push(from, to, "p", target.toLowerCase());\n            }\n          } else if (to === ep) {\n            const capSq = rcToSq(r, cc);\n            const cap = pieceAt(grid, capSq);\n            if (cap && cap.type === "p" && cap.color !== color) push(from, to, "p", "p", void 0, true);\n          }\n        }\n        continue;\n      }\n      if (type === "n" || type === "k") {\n        for (const [dr, dc] of type === "n" ? KNIGHT_OFF3 : KING_OFF3) {\n          const rr = r + dr;\n          const cc = c + dc;\n          if (!inBoard3(rr, cc)) continue;\n          const t = grid[rr][cc];\n          if (!t) push(from, rcToSq(rr, cc), type);\n          else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase());\n          }\n        }\n        continue;\n      }\n      const dirs = type === "b" ? DIAG3 : type === "r" ? ORTH3 : [...DIAG3, ...ORTH3];\n      for (const [dr, dc] of dirs) {\n        let rr = r + dr;\n        let cc = c + dc;\n        while (inBoard3(rr, cc)) {\n          const t = grid[rr][cc];\n          const to = rcToSq(rr, cc);\n          if (!t) {\n            push(from, to, type);\n          } else {\n            const tc = t === t.toUpperCase() ? "w" : "b";\n            if (tc !== color) push(from, to, type, t.toLowerCase());\n            break;\n          }\n          rr += dr;\n          cc += dc;\n        }\n      }\n    }\n  }\n  const zone = enemyKingZone(state, turn);\n  return moves.filter((m) => m.captured !== "k" && !(m.piece === "k" && zone.has(m.to)));\n}\nfunction positionKey5(state) {\n  const p = state.fen.split(" ");\n  return `${p[0]} ${p[1] ?? "w"} ${p[3] ?? "-"}`;\n}\nfunction noteRacingPosition(state) {\n  if (!state.racing || state.result) return state;\n  const key2 = positionKey5(state);\n  const count = (state.racing.positions[key2] ?? 0) + 1;\n  const next = { ...state, racing: { positions: { ...state.racing.positions, [key2]: count } } };\n  if (count >= 3) {\n    return { ...next, result: { type: "draw", reason: "Threefold repetition" }, mode: "over" };\n  }\n  return next;\n}\nfunction racingFenAfter(state, move) {\n  const p = parseFen(state.fen);\n  const [fr, fc] = sqToRC(move.from);\n  const [tr, tc] = sqToRC(move.to);\n  const pieceCh = p.grid[fr][fc];\n  const mover = pieceCh === pieceCh.toUpperCase() ? "w" : "b";\n  let capturedType;\n  const targetCh = p.grid[tr][tc];\n  if (targetCh) capturedType = targetCh.toLowerCase();\n  p.grid[fr][fc] = null;\n  if (move.enPassant) {\n    p.grid[fr][tc] = null;\n    capturedType = "p";\n  }\n  const placedType = move.promotion ?? pieceCh.toLowerCase();\n  p.grid[tr][tc] = mover === "w" ? placedType.toUpperCase() : placedType;\n  const isDouble = move.piece === "p" && Math.abs(tr - fr) === 2;\n  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : "-";\n  p.castling = "-";\n  p.half = move.piece === "p" || capturedType ? 0 : p.half + 1;\n  if (mover === "b") p.full += 1;\n  p.turn = other(mover);\n  return { fen: buildFen(p), capturedType };\n}\nfunction finishRacingEvent(state, mover) {\n  if (state.result) return state;\n  const winner = isWin(state);\n  if (winner) {\n    const rank = winner === "w" ? 8 : 1;\n    return {\n      ...state,\n      mode: "over",\n      result: {\n        type: "checkmate",\n        winner,\n        via: "race-finish",\n        reason: `${winner === "w" ? "White" : "Black"} king reached rank ${rank}!`\n      }\n    };\n  }\n  if (racingLegalMoves(state).length === 0) {\n    return { ...state, mode: "over", result: { type: "stalemate", reason: "Stalemate" } };\n  }\n  let s = noteRacingPosition(state);\n  if (s.result) return s;\n  if (parseFen(s.fen).half >= 100) {\n    return { ...s, mode: "over", result: { type: "draw", reason: "Fifty-move rule" } };\n  }\n  return s;\n}\n\n// src/chess-uno-hybrid-game/src/engine/game.ts\nimport { Chess as Chess2 } from "https://esm.sh/chess.js@1.4.0";\nfunction applyMove(state, input) {\n  if (isRoyal(state)) return applyRoyalMove(state, input);\n  if (isFog(state)) return applyFogMove(state, input);\n  if (isProg(state)) return applyProgMove(state, input);\n  if (isRacing(state)) return applyRacingMove(state, input);\n  if (state.mode !== "move" || state.result) return null;\n  const promo = input.promotion ?? "q";\n  const legal = getLegalMoves(state).find(\n    (m2) => m2.from === input.from && m2.to === input.to && (!m2.promotion || m2.promotion === promo)\n  );\n  if (!legal) return null;\n  const chess = new Chess2(state.fen);\n  const m = chess.move({ from: input.from, to: input.to, promotion: legal.promotion });\n  const mover = m.color;\n  const captured = { w: [...state.captured.w], b: [...state.captured.b] };\n  if (m.captured) captured[other(mover)].push(m.captured);\n  const crazyNext = isCrazy(state) && m.captured ? addToReserve(state, mover, m.captured) : state.crazy;\n  const ply = state.ply + 1;\n  const deckMode = state.variant === void 0 || state.variant === "classic" || state.variant === "royalDeck" || state.variant === "monoDeck" || state.variant === "rushDeck";\n  let s = {\n    ...state,\n    fen: chess.fen(),\n    history: [...state.history, { ply, color: mover, text: m.san, from: m.from, to: m.to }],\n    captured,\n    lastMove: { from: m.from, to: m.to },\n    lastMovedType: m.piece,\n    constraint: null,\n    ply,\n    crazy: crazyNext,\n    lastDrop: null,\n    mode: deckMode ? "draw" : "move",\n    drawer: deckMode ? mover : null\n  };\n  if (isCrazy(state)) {\n    s = finishCrazyEvent(s, mover, chess, { drop: false });\n    if (s.result?.type === "checkmate") {\n      s = addLog(s, { by: mover, text: `Checkmate! ${mover === "w" ? "White" : "Black"} wins.` });\n    } else if (s.result?.type === "stalemate") {\n      s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n    } else if (s.result) {\n      s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n    }\n  } else if (chess.isCheckmate()) {\n    s = { ...s, mode: "over", drawer: null, result: { type: "checkmate", winner: mover, reason: "Checkmate" } };\n    s = addLog(s, { by: mover, text: `Checkmate! ${mover === "w" ? "White" : "Black"} wins \\u2014 no card is drawn.` });\n  } else if (isRush(state)) {\n    const viaCheckOrder = state.constraint?.kind === "check" && state.constraint.target === mover;\n    const castled = m.flags.includes("k") || m.flags.includes("q");\n    const gaveCheck = chess.isCheck() && (m.piece !== "k" || castled) && !viaCheckOrder;\n    s = finishRushEvent(s, mover, gaveCheck);\n    if (!s.result && chess.isStalemate()) {\n      s = { ...s, mode: "over", drawer: null, result: { type: "stalemate", reason: "Stalemate" } };\n      s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n    } else if (!s.result && (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves())) {\n      s = { ...s, mode: "over", drawer: null, result: { type: "draw", reason: chess.isInsufficientMaterial() ? "Insufficient material" : "Fifty-move rule" } };\n      s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n    }\n  } else if (chess.isStalemate()) {\n    s = { ...s, mode: "over", drawer: null, result: { type: "stalemate", reason: "Stalemate" } };\n    s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n  } else if (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves()) {\n    s = { ...s, mode: "over", drawer: null, result: { type: "draw", reason: chess.isInsufficientMaterial() ? "Insufficient material" : "Fifty-move rule" } };\n    s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n  }\n  return s;\n}\nfunction applyFogMove(state, input) {\n  if (state.mode !== "move" || state.result) return null;\n  const promo = input.promotion ?? "q";\n  const m = fogLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));\n  if (!m) return null;\n  const mover = turnOf(state.fen);\n  const { fen, capturedType } = fogFenAfter(state, m);\n  const captured = { w: [...state.captured.w], b: [...state.captured.b] };\n  if (capturedType) captured[other(mover)].push(capturedType);\n  const san = m.piece === "p" ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ""}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ""}` : `${m.piece.toUpperCase()}${m.captured ? "x" : ""}${m.to}`;\n  const ply = state.ply + 1;\n  let s = {\n    ...state,\n    fen,\n    captured,\n    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],\n    lastMove: { from: m.from, to: m.to },\n    lastDrop: null,\n    lastMovedType: m.piece,\n    constraint: null,\n    ply,\n    mode: "move",\n    drawer: null\n  };\n  s = finishFogEvent(s, mover, capturedType);\n  if (s.result?.via === "king-capture") {\n    s = addLog(s, { by: mover, text: `King captured! ${mover === "w" ? "White" : "Black"} wins.` });\n  } else if (s.result?.type === "stalemate") {\n    s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n  } else if (s.result) {\n    s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n  }\n  return s;\n}\nfunction applyRacingMove(state, input) {\n  if (state.mode !== "move" || state.result) return null;\n  const promo = input.promotion ?? "q";\n  const m = racingLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));\n  if (!m) return null;\n  const mover = turnOf(state.fen);\n  const { fen, capturedType } = racingFenAfter(state, m);\n  const captured = { w: [...state.captured.w], b: [...state.captured.b] };\n  if (capturedType) captured[other(mover)].push(capturedType);\n  const san = m.piece === "p" ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ""}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ""}` : `${m.piece.toUpperCase()}${m.captured ? "x" : ""}${m.to}`;\n  const ply = state.ply + 1;\n  let s = {\n    ...state,\n    fen,\n    captured,\n    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],\n    lastMove: { from: m.from, to: m.to },\n    lastDrop: null,\n    lastMovedType: m.piece,\n    constraint: null,\n    ply,\n    mode: "move",\n    drawer: null\n  };\n  s = finishRacingEvent(s, mover);\n  if (s.result?.via === "race-finish") {\n    s = addLog(s, { by: mover, text: `Racing Kings! ${mover === "w" ? "White" : "Black"} king reached the finish rank.` });\n  } else if (s.result?.type === "stalemate") {\n    s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n  } else if (s.result) {\n    s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n  }\n  return s;\n}\nfunction applyDrop(state, input) {\n  if (!isCrazy(state) || state.mode !== "move" || state.result) return null;\n  const mover = turnOf(state.fen);\n  if (!isLegalDrop(state, { piece: input.drop, to: input.to }, mover)) return null;\n  const res = dropResultFen(state.fen, mover, input.drop, input.to);\n  if (!res) return null;\n  const reserve = { w: [...state.crazy.reserve.w], b: [...state.crazy.reserve.b] };\n  const idx = reserve[mover].indexOf(input.drop);\n  if (idx < 0) return null;\n  reserve[mover].splice(idx, 1);\n  const ply = state.ply + 1;\n  let s = {\n    ...state,\n    fen: res.fen,\n    crazy: { reserve, positions: state.crazy.positions },\n    history: [...state.history, { ply, color: mover, text: dropNotation(input.drop, input.to), from: input.to, to: input.to }],\n    lastMove: { from: input.to, to: input.to },\n    lastDrop: input.to,\n    lastMovedType: input.drop,\n    constraint: null,\n    ply,\n    mode: "move",\n    drawer: null\n  };\n  s = finishCrazyEvent(s, mover, res.chess, { drop: true });\n  if (s.result?.type === "checkmate") {\n    s = addLog(s, { by: mover, text: `Drop mate! ${mover === "w" ? "White" : "Black"} wins.` });\n  } else if (s.result?.type === "stalemate") {\n    s = addLog(s, { by: null, text: "Stalemate \\u2014 the game is a draw." });\n  } else if (s.result) {\n    s = addLog(s, { by: null, text: `Draw \\u2014 ${s.result.reason}.` });\n  }\n  return s;\n}\n\n// src/chess-uno-hybrid-game/src/engine/ai.ts\nvar PST = {\n  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],\n  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],\n  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],\n  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],\n  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],\n  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],\n  K: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]\n};\nvar KN_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];\nvar DIAG4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];\nvar ORTH4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];\nvar PASSED_BONUS = [0, 5, 10, 20, 35, 60, 100, 0];\nfunction evaluate(chess, level) {\n  const board = chess.board();\n  let score = 0;\n  if (level === "material") {\n    for (const row of board)\n      for (const p of row) if (p) score += p.color === "w" ? PIECE_VALUE[p.type] : -PIECE_VALUE[p.type];\n    return score;\n  }\n  let npm = 0;\n  for (const row of board) for (const p of row) if (p && p.type !== "p" && p.type !== "k") npm += PIECE_VALUE[p.type];\n  const endgame = npm < 2600;\n  const pawnCount = [new Array(8).fill(0), new Array(8).fill(0)];\n  const pawnRows = [[[], [], [], [], [], [], [], []], [[], [], [], [], [], [], [], []]];\n  const bishops = [0, 0];\n  const kings = [[0, 0], [0, 0]];\n  const attacked = [new Array(64).fill(9999), new Array(64).fill(9999)];\n  let mobility = 0;\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const p = board[r][c];\n      if (!p) continue;\n      const ci = p.color === "w" ? 0 : 1;\n      const sign = ci === 0 ? 1 : -1;\n      const idx = ci === 0 ? r * 8 + c : (7 - r) * 8 + c;\n      const table = p.type === "k" && endgame ? PST.K : PST[p.type];\n      score += sign * (PIECE_VALUE[p.type] + table[idx]);\n      if (p.type === "p") {\n        pawnCount[ci][c]++;\n        pawnRows[ci][c].push(r);\n        if (level === "full") {\n          const dr = ci === 0 ? -1 : 1;\n          for (const dc of [-1, 1]) {\n            const rr = r + dr;\n            const cc = c + dc;\n            if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], 100);\n          }\n        }\n      } else if (p.type === "b") bishops[ci]++;\n      else if (p.type === "k") kings[ci] = [r, c];\n      if (level === "full" && (p.type === "n" || p.type === "b" || p.type === "r" || p.type === "q")) {\n        const val = PIECE_VALUE[p.type];\n        let cnt = 0;\n        if (p.type === "n") {\n          for (const [dr, dc] of KN_OFF) {\n            const rr = r + dr;\n            const cc = c + dc;\n            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;\n            attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);\n            if (!board[rr][cc] || board[rr][cc].color !== p.color) cnt++;\n          }\n          mobility += sign * (cnt - 4) * 4;\n        } else {\n          const dirs = p.type === "b" ? DIAG4 : p.type === "r" ? ORTH4 : [...DIAG4, ...ORTH4];\n          for (const [dr, dc] of dirs) {\n            let rr = r + dr;\n            let cc = c + dc;\n            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {\n              attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);\n              const t = board[rr][cc];\n              if (t) {\n                if (t.color !== p.color) cnt++;\n                break;\n              }\n              cnt++;\n              rr += dr;\n              cc += dc;\n            }\n          }\n          const w = p.type === "q" ? 1 : p.type === "r" ? 2 : 3;\n          mobility += sign * (cnt - (p.type === "q" ? 10 : 6)) * w;\n        }\n      }\n    }\n  }\n  if (bishops[0] >= 2) score += 30;\n  if (bishops[1] >= 2) score -= 30;\n  if (level === "basic") return score;\n  for (let ci = 0; ci < 2; ci++) {\n    const sign = ci === 0 ? 1 : -1;\n    for (let f = 0; f < 8; f++) {\n      const n = pawnCount[ci][f];\n      if (!n) continue;\n      if (n > 1) score -= sign * 12 * (n - 1);\n      const left = f > 0 ? pawnCount[ci][f - 1] : 0;\n      const right = f < 7 ? pawnCount[ci][f + 1] : 0;\n      if (!left && !right) score -= sign * 12;\n      if (level === "full") {\n        for (const r of pawnRows[ci][f]) {\n          let passed = true;\n          for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {\n            for (const er of pawnRows[1 - ci][ff]) {\n              if (ci === 0 ? er < r : er > r) {\n                passed = false;\n                break;\n              }\n            }\n          }\n          if (passed) {\n            const adv = ci === 0 ? 7 - r : r;\n            score += sign * (PASSED_BONUS[adv] + (endgame ? PASSED_BONUS[adv] / 2 : 0));\n          }\n        }\n      }\n    }\n  }\n  if (!endgame) {\n    for (let ci = 0; ci < 2; ci++) {\n      const sign = ci === 0 ? 1 : -1;\n      const [kr, kc] = kings[ci];\n      let shield = 0;\n      for (let f = Math.max(0, kc - 1); f <= Math.min(7, kc + 1); f++) {\n        const rows = pawnRows[ci][f];\n        if (rows.length === 0) shield -= 15;\n        else if (rows.some((pr) => Math.abs(pr - kr) <= 2 && (ci === 0 ? pr < kr : pr > kr))) shield += 10;\n      }\n      score += sign * shield;\n    }\n  }\n  if (level === "full") {\n    score += mobility;\n    for (let r = 0; r < 8; r++) {\n      for (let c = 0; c < 8; c++) {\n        const p = board[r][c];\n        if (!p || p.type === "p" || p.type === "k") continue;\n        const ci = p.color === "w" ? 0 : 1;\n        const sign = ci === 0 ? 1 : -1;\n        const att = attacked[1 - ci][r * 8 + c];\n        const val = PIECE_VALUE[p.type];\n        if (att < val) score -= sign * Math.floor((val - att) / 6);\n        else if (att < 9999 && attacked[ci][r * 8 + c] === 9999) score -= sign * 8;\n      }\n    }\n    for (let r = 0; r < 8; r++)\n      for (let c = 0; c < 8; c++) {\n        const p = board[r][c];\n        if (p && p.type === "r") {\n          const ci = p.color === "w" ? 0 : 1;\n          const sign = ci === 0 ? 1 : -1;\n          if (pawnCount[ci][c] === 0) score += sign * (pawnCount[1 - ci][c] === 0 ? 20 : 10);\n        }\n      }\n  }\n  return score;\n}\nvar MATE = 1e5;\nvar INF = 1e6;\nvar key = (m) => m.from + m.to + (m.promotion ?? "");\nvar Searcher = class {\n  chess;\n  deadline;\n  stopped = false;\n  nodes = 0;\n  tt = /* @__PURE__ */ new Map();\n  killers = [];\n  cfg;\n  rushCounts;\n  constructor(fen, cfg) {\n    this.chess = new Chess3(fen);\n    this.cfg = cfg;\n    this.deadline = Date.now() + cfg.timeMs;\n    this.rushCounts = cfg.rush ? { ...cfg.rush.counts } : { w: 0, b: 0 };\n  }\n  /** After make(): credit `mover` if the move gave a countable check. Returns true if credited. */\n  rushAfterMake(m, mover) {\n    if (!this.cfg.rush) return false;\n    const castled = m.flags.includes("k") || m.flags.includes("q");\n    if (this.chess.isCheck() && !this.chess.isCheckmate() && (m.piece !== "k" || castled)) {\n      this.rushCounts[mover]++;\n      return true;\n    }\n    return false;\n  }\n  rushWon(mover) {\n    return !!this.cfg.rush && this.rushCounts[mover] >= this.cfg.rush.target;\n  }\n  /** Three-Check race terms from White\'s point of view: tally differential (heavier near the target) + check potential. */\n  rushBonusWhite() {\n    if (!this.cfg.rush) return 0;\n    const { target } = this.cfg.rush;\n    const cw = this.rushCounts.w;\n    const cb = this.rushCounts.b;\n    const prog = Math.max(cw, cb) / target;\n    let bonus = (cw - cb) * (25 + 110 * prog * prog);\n    const pot = { w: 0, b: 0 };\n    const wts = { q: 3, r: 2, b: 1, n: 1 };\n    for (const row of this.chess.board())\n      for (const p of row) if (p && wts[p.type]) pot[p.color] += wts[p.type];\n    bonus += (pot.w - pot.b) * (4 + 10 * prog);\n    return bonus;\n  }\n  staticEval() {\n    const s = evaluate(this.chess, this.cfg.level) + this.rushBonusWhite();\n    return this.chess.turn() === "w" ? s : -s;\n  }\n  order(moves, ply, ttMove) {\n    const ks = this.cfg.killers ? this.killers[ply] ?? [] : [];\n    const scored = moves.map((m) => {\n      let s = 0;\n      if (ttMove && key(m) === ttMove) s += 1e6;\n      if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;\n      if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];\n      if (!m.captured && ks.includes(key(m))) s += 5e3;\n      if (m.san.endsWith("+")) s += 50;\n      return { m, s };\n    });\n    scored.sort((a, b) => b.s - a.s);\n    return scored.map((x) => x.m);\n  }\n  make(m) {\n    this.chess.move({ from: m.from, to: m.to, promotion: m.promotion });\n  }\n  timeUp() {\n    if ((++this.nodes & 127) === 0 && Date.now() > this.deadline) this.stopped = true;\n    return this.stopped;\n  }\n  quiesce(alpha, beta, qd) {\n    if (this.timeUp()) return 0;\n    const stand = this.staticEval();\n    if (stand >= beta) return stand;\n    if (stand > alpha) alpha = stand;\n    if (qd <= 0) return alpha;\n    const moves = this.chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion);\n    for (const m of this.order(moves, 0)) {\n      const mover = this.chess.turn();\n      this.make(m);\n      const inc = this.rushAfterMake(m, mover);\n      const score = this.rushWon(mover) ? MATE : -this.quiesce(-beta, -alpha, qd - 1);\n      if (inc) this.rushCounts[mover]--;\n      this.chess.undo();\n      if (this.stopped) return 0;\n      if (score >= beta) return score;\n      if (score > alpha) alpha = score;\n    }\n    return alpha;\n  }\n  negamax(depth, alpha, beta, ply) {\n    if (this.timeUp()) return 0;\n    const chess = this.chess;\n    if (chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) return 0;\n    const alpha0 = alpha;\n    let ttMove;\n    let hash = "";\n    if (this.cfg.useTT) {\n      hash = chess.hash() + (this.cfg.rush ? `|${this.rushCounts.w},${this.rushCounts.b}` : "");\n      const e = this.tt.get(hash);\n      if (e) {\n        ttMove = e.move;\n        if (e.depth >= depth) {\n          if (e.flag === 0) return e.score;\n          if (e.flag === 1) alpha = Math.max(alpha, e.score);\n          else beta = Math.min(beta, e.score);\n          if (alpha >= beta) return e.score;\n        }\n      }\n    }\n    const moves = chess.moves({ verbose: true });\n    if (moves.length === 0) return chess.isCheck() ? -MATE + ply : 0;\n    if (depth <= 0) return this.cfg.quiescence ? this.quiesce(alpha, beta, 6) : this.staticEval();\n    let best = -INF;\n    let bestMove;\n    const mover = chess.turn();\n    for (const m of this.order(moves, ply, ttMove)) {\n      this.make(m);\n      const inc = this.rushAfterMake(m, mover);\n      const score = this.rushWon(mover) ? MATE - ply : -this.negamax(depth - 1, -beta, -alpha, ply + 1);\n      if (inc) this.rushCounts[mover]--;\n      chess.undo();\n      if (this.stopped) return 0;\n      if (score > best) {\n        best = score;\n        bestMove = m;\n      }\n      if (score > alpha) alpha = score;\n      if (alpha >= beta) {\n        if (this.cfg.killers && !m.captured) {\n          const ks = this.killers[ply] ??= [];\n          if (!ks.includes(key(m))) ks.unshift(key(m));\n          ks.length = Math.min(ks.length, 2);\n        }\n        break;\n      }\n    }\n    if (this.cfg.useTT && bestMove) {\n      const flag = best <= alpha0 ? 2 : best >= beta ? 1 : 0;\n      this.tt.set(hash, { depth, score: best, flag, move: key(bestMove) });\n      if (this.tt.size > 2e5) this.tt.clear();\n    }\n    return best;\n  }\n  /** Iterative deepening over the (possibly constrained) root move list. */\n  run(rootInputs) {\n    const all = this.chess.moves({ verbose: true });\n    let root = rootInputs ? all.filter((m) => rootInputs.some((r) => r.from === m.from && r.to === m.to && (!m.promotion || (r.promotion ?? "q") === m.promotion))) : all;\n    if (root.length === 0) return null;\n    if (root.length === 1) {\n      const m = root[0];\n      return { move: { from: m.from, to: m.to, promotion: m.promotion }, score: 0, depth: 0 };\n    }\n    let result = null;\n    for (let depth = 1; depth <= this.cfg.maxDepth; depth++) {\n      let alpha = -INF;\n      const scores = [];\n      let completed = true;\n      const rootMover = this.chess.turn();\n      for (const m of root) {\n        this.make(m);\n        const inc = this.rushAfterMake(m, rootMover);\n        const lo = Math.max(-INF, alpha - this.cfg.margin);\n        const score = this.rushWon(rootMover) ? MATE - 1 : -this.negamax(depth - 1, -INF, -lo, 1);\n        if (inc) this.rushCounts[rootMover]--;\n        this.chess.undo();\n        if (this.stopped) {\n          completed = false;\n          break;\n        }\n        scores.push({ m, s: score });\n        if (score > alpha) alpha = score;\n      }\n      if (!completed) {\n        if (!result) {\n          const sofar = scores.sort((a, b) => b.s - a.s)[0];\n          result = { move: sofar?.m ?? root[0], score: sofar?.s ?? 0, depth: 0, cands: [] };\n        }\n        break;\n      }\n      scores.sort((a, b) => b.s - a.s);\n      result = { move: scores[0].m, score: scores[0].s, depth, cands: scores };\n      root = scores.map((x) => x.m);\n      if (Math.abs(scores[0].s) > MATE - 100) break;\n      if (Date.now() > this.deadline) break;\n    }\n    if (!result) return null;\n    let pick = result.move;\n    if (this.cfg.margin > 0 && result.cands.length > 1) {\n      const top = result.cands.filter((c) => c.s >= result.score - this.cfg.margin && Math.abs(c.s) < MATE - 100);\n      if (top.length) pick = top[Math.floor(Math.random() * top.length)].m;\n    }\n    return { move: { from: pick.from, to: pick.to, promotion: pick.promotion }, score: result.score, depth: result.depth };\n  }\n};\nvar TIERS = {\n  advanced: { maxDepth: 2, timeMs: 4e3, quiescence: false, useTT: false, killers: false, level: "basic", margin: 0 },\n  super: { maxDepth: 4, timeMs: 2e3, quiescence: true, useTT: false, killers: false, level: "strong", margin: 0 },\n  ultimate: { maxDepth: 12, timeMs: 1500, quiescence: true, useTT: true, killers: true, level: "full", margin: 8 }\n};\nfunction searchScore(fen, root, cfg) {\n  const s = new Searcher(fen, cfg);\n  const r = s.run(root);\n  if (!r) {\n    const c = new Chess3(fen);\n    return c.isCheckmate() ? -MATE : 0;\n  }\n  if (r.depth === 0 && root && root.length === 1) {\n    const c = new Chess3(fen);\n    c.move({ from: r.move.from, to: r.move.to, promotion: r.move.promotion });\n    const st = evaluate(c, cfg.level);\n    return c.turn() === "w" ? -st : st;\n  }\n  return r.score;\n}\nfunction choiceConfig(d, budgetMs) {\n  switch (d) {\n    case "advanced":\n      return { ...TIERS.advanced, maxDepth: 1, timeMs: 1500 };\n    case "super":\n      return { ...TIERS.super, maxDepth: 2, timeMs: Math.min(400, budgetMs) };\n    case "ultimate":\n      return { ...TIERS.ultimate, maxDepth: 4, timeMs: Math.max(60, Math.min(300, budgetMs)), margin: 0 };\n    default:\n      return null;\n  }\n}\nvar rand = (arr) => arr[Math.floor(Math.random() * arr.length)];\nvar toInput = (m) => ({ from: m.from, to: m.to, promotion: m.promotion });\nfunction buildVariantContext(state) {\n  const royal = state.royal ?? createRoyalState(state.fen);\n  const turn = turnOf(state.fen);\n  return {\n    turn,\n    royalSquare: queenSquare(state.fen, turn),\n    exposureCounter: { ...royal.exposureCounter },\n    isExposed: { w: isExposed(royal, "w"), b: isExposed(royal, "b") },\n    checkCount: royal.checkCount,\n    threeCheck: threeCheckOn(state),\n    mono: isMono(state) && state.mono ? {\n      army: state.mono.army,\n      castling: { w: isCastlingAvailable(state, "w"), b: isCastlingAvailable(state, "b") },\n      promotions: { w: allowedPromotions(state, "w"), b: allowedPromotions(state, "b") }\n    } : void 0,\n    rush: isRush(state) && state.rush ? {\n      targetCheckCount: state.rush.target,\n      checkCount: { ...state.rush.checkCount },\n      playerCheckCount: state.rush.checkCount[turn],\n      aiCheckCount: state.rush.checkCount[other(turn)]\n    } : void 0,\n    crazy: isCrazy(state) && state.crazy ? {\n      reserves: { w: [...state.crazy.reserve.w], b: [...state.crazy.reserve.b] },\n      castling: parseFen(state.fen).castling,\n      halfmove: parseFen(state.fen).half\n    } : void 0,\n    fog: isFog(state) ? {\n      fullFen: state.fen,\n      visibility: [...computeVisibility(state, turn)],\n      enemyKingVisible: visibleEnemyPieces(state, turn).some((e) => e.piece === "k")\n    } : void 0,\n    prog: isProg(state) && state.prog ? {\n      currentN: state.prog.turnN,\n      movesRemaining: state.prog.movesRemaining,\n      passingThrough: state.prog.passingThrough,\n      opponentNextN: turnNForIndex(state.prog.submode, state.prog.turnIndex + 1)\n    } : void 0,\n    racing: isRacing(state) ? {\n      whiteKing: kingSquare(state.fen, "w"),\n      blackKing: kingSquare(state.fen, "b"),\n      distW: distanceToFinish(state, "w"),\n      distB: distanceToFinish(state, "b")\n    } : void 0\n  };\n}\nvar ROYAL_VALUES = { q: 1e5, k: 350, r: 500, b: 330, n: 320, p: 100 };\nvar ROYAL_MATE = 1e6;\nfunction evaluateRoyal(state) {\n  const royal = state.royal ?? createRoyalState(state.fen);\n  const { grid } = parseFen(state.fen);\n  let score = 0;\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const cell = grid[r][c];\n      if (!cell) continue;\n      const color = cell === cell.toUpperCase() ? "w" : "b";\n      const type = cell.toLowerCase();\n      const sign = color === "w" ? 1 : -1;\n      const idx = color === "w" ? r * 8 + c : (7 - r) * 8 + c;\n      const pst = type === "k" ? PST.k[idx] * 0.2 : PST[type][idx];\n      score += sign * (ROYAL_VALUES[type] + pst);\n    }\n  }\n  const wq = queenSquare(state.fen, "w");\n  const bq = queenSquare(state.fen, "b");\n  const checkBonus = threeCheckOn(state) ? 60 + royal.checkCount * 70 : 25;\n  if (wq && queenInCheck(state.fen, "w")) score -= checkBonus;\n  if (bq && queenInCheck(state.fen, "b")) score += checkBonus;\n  score -= royal.exposureCounter.w * 18 + (isExposed(royal, "w") ? 240 : 0);\n  score += royal.exposureCounter.b * 18 + (isExposed(royal, "b") ? 240 : 0);\n  score += freshQueenSquares(state, "w").length * 4 - freshQueenSquares(state, "b").length * 4;\n  const edge = (sq) => !sq ? 0 : sq[0] === "a" || sq[0] === "h" || sq[1] === "1" || sq[1] === "8" ? (sq[0] === "a" || sq[0] === "h") && (sq[1] === "1" || sq[1] === "8") ? 2 : 1 : 0;\n  score -= edge(wq) * 18;\n  score += edge(bq) * 18;\n  return score;\n}\nvar royalKey = (s) => {\n  const r = s.royal;\n  return `${s.fen}|${r?.exposureCounter.w ?? 0},${r?.exposureCounter.b ?? 0}|${r?.checkCount ?? 0}|${r?.queenHistory.w.join(".")}|${r?.queenHistory.b.join(".")}`;\n};\nfunction royalSuccessor(state, m) {\n  const ns = applyRoyalMove(state, m);\n  if (!ns) return null;\n  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null };\n}\nfunction royalOrder(moves) {\n  const score = (m) => {\n    let s = 0;\n    if (m.captured === "q") s += 1e6;\n    else if (m.captured) s += 1e4 + 10 * ROYAL_VALUES[m.captured];\n    if (m.promotion) s += 9e3;\n    if (m.san.includes("+")) s += 400;\n    return s;\n  };\n  return [...moves].sort((a, b) => score(b) - score(a));\n}\nfunction searchRoyal(state, depth, alpha, beta, ply, ctx) {\n  if (ctx.stopped) return 0;\n  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {\n    ctx.stopped = true;\n    return 0;\n  }\n  const turn = turnOf(state.fen);\n  if (state.result) {\n    if (!state.result.winner) return 0;\n    return state.result.winner === turn ? ROYAL_MATE - ply : -(ROYAL_MATE - ply);\n  }\n  const inCheckNow = queenInCheck(state.fen, turn);\n  if (depth <= 0 && !inCheckNow) {\n    const s = evaluateRoyal(state);\n    return turn === "w" ? s : -s;\n  }\n  const effDepth = depth <= 0 ? 1 : depth;\n  const key2 = royalKey(state);\n  const hit = ctx.tt.get(key2);\n  if (hit && hit.depth >= effDepth) return hit.score;\n  const moves = royalOrder(getLegalMoves(state));\n  if (!moves.length) return 0;\n  let best = -Infinity;\n  for (const m of moves) {\n    const ns = royalSuccessor(state, { from: m.from, to: m.to, promotion: m.promotion });\n    if (!ns) continue;\n    const sc = -searchRoyal(ns, effDepth - 1, -beta, -alpha, ply + 1, ctx);\n    if (ctx.stopped) return 0;\n    if (sc > best) best = sc;\n    if (sc > alpha) alpha = sc;\n    if (alpha >= beta) break;\n  }\n  if (!ctx.stopped && Number.isFinite(best)) ctx.tt.set(key2, { depth: effDepth, score: best });\n  return best;\n}\nfunction getAIMoveRoyal(state, difficulty, _ctx) {\n  const moves = getLegalMoves(state);\n  if (moves.length === 0) throw new Error("no legal moves");\n  if (moves.length === 1) return toInput(moves[0]);\n  const inputs = moves.map(toInput);\n  if (difficulty === "easy") {\n    if (Math.random() < 0.9) return rand(inputs);\n    let best = inputs[0];\n    let bestScore = -Infinity;\n    const me = turnOf(state.fen);\n    for (const mv of inputs) {\n      const ns = royalSuccessor(state, mv);\n      if (!ns) continue;\n      const sc = ns.result?.winner === me ? ROYAL_MATE : evaluateRoyal(ns) * (me === "w" ? 1 : -1);\n      if (sc > bestScore) {\n        bestScore = sc;\n        best = mv;\n      }\n    }\n    return best;\n  }\n  const cfg = difficulty === "medium" ? { maxDepth: 1, timeMs: 800, margin: 0 } : difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, margin: 0 } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, margin: 0 } : { maxDepth: 6, timeMs: 1500, margin: 8 };\n  const searchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map() };\n  let bestMove = null;\n  let bestScores = [];\n  for (let depth = 1; depth <= cfg.maxDepth; depth++) {\n    let alpha = -Infinity;\n    const scores = [];\n    let completed = true;\n    for (const m of royalOrder(moves)) {\n      const mv = toInput(m);\n      const ns = royalSuccessor(state, mv);\n      if (!ns) continue;\n      const sc = -searchRoyal(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, searchCtx);\n      if (searchCtx.stopped) {\n        completed = false;\n        break;\n      }\n      scores.push({ m: mv, s: sc });\n      if (sc > alpha) alpha = sc;\n    }\n    if (!completed || !scores.length) break;\n    scores.sort((a, b) => b.s - a.s);\n    bestScores = scores;\n    bestMove = scores[0].m;\n    if (Math.abs(scores[0].s) > ROYAL_MATE - 1e3) break;\n    if (Date.now() > searchCtx.deadline) break;\n  }\n  if (!bestMove) return rand(inputs);\n  if (cfg.margin > 0 && bestScores.length > 1) {\n    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < ROYAL_MATE - 1e3);\n    if (pool.length) return rand(pool).m;\n  }\n  return bestMove;\n}\nfunction opponentBestAfter(state, candidates, drawer) {\n  let bestForDrawer = Infinity;\n  for (const mv of candidates) {\n    const ns = royalSuccessor(state, mv);\n    if (!ns) continue;\n    let drawerScore;\n    if (ns.result?.winner === drawer) drawerScore = ROYAL_MATE;\n    else if (ns.result?.winner) drawerScore = -ROYAL_MATE;\n    else drawerScore = evaluateRoyal(ns) * (drawer === "w" ? 1 : -1);\n    if (drawerScore < bestForDrawer) bestForDrawer = drawerScore;\n  }\n  return bestForDrawer;\n}\nfunction chooseCardChoiceRoyal(state, card, difficulty) {\n  const drawer = state.drawer;\n  const opp = other(drawer);\n  const oppMoves = getLegalMoves({ ...state, constraint: null });\n  if (card.kind === "wild") {\n    const types = ALL_TYPES.filter((t) => oppMoves.some((m) => m.piece === t));\n    if (!types.length) return { pieceType: "p" };\n    if (difficulty === "easy") return { pieceType: rand(types) };\n    let best = types[0];\n    let bestScore = Infinity;\n    const oppQueenInCheck = queenInCheck(state.fen, opp);\n    for (const t of types) {\n      const cands = oppMoves.filter((m) => m.piece === t).map(toInput);\n      let sc = opponentBestAfter(state, cands, drawer);\n      if (t === "q") {\n        const hist = (state.royal ?? createRoyalState(state.fen)).queenHistory[opp];\n        const allStale = cands.every((m) => hist.includes(m.to));\n        if (allStale || oppQueenInCheck) sc -= difficulty === "medium" ? 40 : 150;\n      }\n      if (sc < bestScore) {\n        bestScore = sc;\n        best = t;\n      }\n    }\n    return { pieceType: best };\n  }\n  if (card.kind === "color") {\n    const byColor = ["light", "dark"].filter((col) => oppMoves.some((m) => squareColor(m.from) === col));\n    if (!byColor.length) return { squareColor: "light" };\n    if (difficulty === "easy") return { squareColor: rand(byColor) };\n    let best = byColor[0];\n    let bestScore = Infinity;\n    for (const col of byColor) {\n      const cands = oppMoves.filter((m) => squareColor(m.from) === col).map(toInput);\n      const sc = opponentBestAfter(state, cands, drawer);\n      if (sc < bestScore) {\n        bestScore = sc;\n        best = col;\n      }\n    }\n    return { squareColor: best };\n  }\n  if (card.kind === "swap") {\n    const swaps = legalSwaps(state.fen, drawer, state);\n    if (!swaps.length) return {};\n    if (difficulty === "easy") return { swap: rand(swaps) };\n    let best = swaps[0];\n    let bestScore = -Infinity;\n    for (const pair of swaps) {\n      const r = swapResultRoyal(state, pair[0], pair[1], drawer);\n      if (!r) continue;\n      const qs = {};\n      ["w", "b"].forEach((col) => {\n        const q = queenSquare(r.fen, col);\n        if (q) qs[col] = q;\n      });\n      const ns = afterSwap({ ...state, fen: r.fen }, drawer, r.changedQueens, qs);\n      const sc = ns.result?.winner === drawer ? ROYAL_MATE : evaluateRoyal(ns) * (drawer === "w" ? 1 : -1);\n      if (sc > bestScore) {\n        bestScore = sc;\n        best = pair;\n      }\n    }\n    return { swap: best };\n  }\n  return {};\n}\nfunction choosePlacementRoyal(state, difficulty) {\n  const player = turnOf(state.fen);\n  const kind = state.pending[player];\n  const opts = placementOptions(state.fen, player, kind, state);\n  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));\n  if (difficulty === "easy") return rand(flat);\n  let best = flat[0];\n  let bestScore = -Infinity;\n  for (const c of flat) {\n    const ns = applyRoyalPlacement({ ...state, mode: "placement" }, c.type, c.square);\n    if (!ns) continue;\n    const sc = evaluateRoyal(ns) * (player === "w" ? 1 : -1);\n    if (sc > bestScore) {\n      bestScore = sc;\n      best = c;\n    }\n  }\n  return best;\n}\nvar CRAZY_MATE = 1e6;\nvar RESERVE_FACTOR = 0.7;\nvar DROP_POTENTIAL = { q: 30, r: 16, b: 12, n: 12, p: 8 };\nfunction evaluateCrazy(state, level = "strong") {\n  const chess = tryLoad(state.fen);\n  if (!chess) return 0;\n  let score = evaluate(chess, level);\n  const reserve = state.crazy?.reserve ?? { w: [], b: [] };\n  let reserveScore = 0;\n  for (const t of reserve.w) reserveScore += PIECE_VALUE[t] * RESERVE_FACTOR;\n  for (const t of reserve.b) reserveScore -= PIECE_VALUE[t] * RESERVE_FACTOR;\n  score += reserveScore;\n  const { grid } = parseFen(state.fen);\n  const empties = [];\n  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) empties.push(rcName(r, c));\n  const potential = (pieces) => {\n    let bonus = 0;\n    for (const t of new Set(pieces)) {\n      const hasSquare = empties.some((sq) => t !== "p" || pawnDropAllowed(sq));\n      if (hasSquare) bonus += DROP_POTENTIAL[t] ?? 0;\n    }\n    return bonus;\n  };\n  score += potential(reserve.w) - potential(reserve.b);\n  const cast = parseFen(state.fen).castling;\n  if (cast !== "-") {\n    for (const ch of cast) score += ch === ch.toUpperCase() ? 14 : -14;\n  }\n  const probe = (color) => {\n    const parts = state.fen.split(" ");\n    parts[1] = color;\n    const c = tryLoad(parts.join(" "));\n    return !!c && c.isCheck();\n  };\n  if (probe("w")) score -= 50;\n  if (probe("b")) score += 50;\n  return score;\n}\nvar rcName = (r, c) => `${"abcdefgh"[c]}${8 - r}`;\nvar toAnyMove = (m) => m.type === "drop" ? { drop: m.piece, to: m.to } : { from: m.from, to: m.to, promotion: m.promotion };\nfunction crazySuccessor(state, m) {\n  const ns = m.type === "drop" ? applyDrop(state, { drop: m.piece, to: m.to }) : applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });\n  if (!ns) return null;\n  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };\n}\nfunction crazyOrder(moves) {\n  const score = (m) => {\n    let s = 0;\n    if (m.type === "move") {\n      if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;\n      if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];\n    } else {\n      s += 2e3 + PIECE_VALUE[m.piece] * 0.7;\n      const file = "abcdefgh".indexOf(m.to[0]);\n      const rank = Number(m.to[1]);\n      s += (rank >= 3 && rank <= 6 ? 60 : 0) + (file >= 2 && file <= 5 ? 40 : 0);\n    }\n    return s;\n  };\n  return [...moves].sort((a, b) => score(b) - score(a));\n}\nfunction dropUseful(state, ns, m) {\n  if (m.type !== "drop") return true;\n  const mover = turnOf(state.fen);\n  if (ns.result?.winner === mover) return true;\n  const after = tryLoad(ns.fen);\n  if (after?.isCheck()) return true;\n  if (inCheck(state.fen)) return true;\n  if (m.piece === "p" && (mover === "w" ? m.to[1] === "7" : m.to[1] === "2")) return true;\n  const parts = ns.fen.split(" ");\n  parts[1] = mover;\n  const probe = tryLoad(parts.join(" "));\n  if (probe) {\n    for (const pm of probe.moves({ verbose: true })) {\n      if (pm.from === m.to && pm.captured && PIECE_VALUE[pm.captured] >= 300) return true;\n    }\n  }\n  return false;\n}\nfunction searchCrazy(state, depth, alpha, beta, ply, ctx) {\n  if (ctx.stopped) return 0;\n  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {\n    ctx.stopped = true;\n    return 0;\n  }\n  const turn = turnOf(state.fen);\n  if (state.result) {\n    if (!state.result.winner) return 0;\n    return state.result.winner === turn ? CRAZY_MATE - ply : -(CRAZY_MATE - ply);\n  }\n  if (depth <= 0) {\n    const s = evaluateCrazy(state, ctx.level);\n    return turn === "w" ? s : -s;\n  }\n  const key2 = positionKey2(state);\n  const hit = ctx.tt.get(key2);\n  if (hit && hit.depth >= depth) return hit.score;\n  const moves = crazyOrder(crazyLegalMoves(state));\n  if (!moves.length) return inCheck(state.fen) ? -CRAZY_MATE + ply : 0;\n  let best = -Infinity;\n  for (const m of moves) {\n    const ns = crazySuccessor(state, m);\n    if (!ns) continue;\n    if (ctx.prune && ply >= 1 && m.type === "drop" && !dropUseful(state, ns, m)) continue;\n    const sc = -searchCrazy(ns, depth - 1, -beta, -alpha, ply + 1, ctx);\n    if (ctx.stopped) return 0;\n    if (sc > best) best = sc;\n    if (sc > alpha) alpha = sc;\n    if (alpha >= beta) break;\n  }\n  if (!ctx.stopped && Number.isFinite(best)) {\n    ctx.tt.set(key2, { depth, score: best });\n    if (ctx.tt.size > 2e5) ctx.tt.clear();\n  }\n  return best;\n}\nfunction greedyCrazy(state, moves) {\n  const me = turnOf(state.fen);\n  let bestScore = -Infinity;\n  let best = [];\n  for (const m of moves) {\n    const ns = crazySuccessor(state, m);\n    if (!ns) continue;\n    let s;\n    if (ns.result?.winner === me) s = CRAZY_MATE;\n    else if (ns.result?.winner) s = -CRAZY_MATE;\n    else {\n      s = evaluateCrazy(ns, "basic") * (me === "w" ? 1 : -1);\n      const c = tryLoad(ns.fen);\n      if (c?.isCheck()) s += 150;\n    }\n    if (s > bestScore) {\n      bestScore = s;\n      best = [m];\n    } else if (s === bestScore) best.push(m);\n  }\n  return toAnyMove(rand(best.length ? best : moves));\n}\nfunction getAIMoveCrazy(state, difficulty) {\n  const moves = crazyLegalMoves(state);\n  if (moves.length === 0) throw new Error("no legal moves");\n  if (moves.length === 1) return toAnyMove(moves[0]);\n  if (difficulty === "easy") {\n    if (Math.random() < 0.9) return toAnyMove(rand(moves));\n    return greedyCrazy(state, moves);\n  }\n  if (difficulty === "medium") return greedyCrazy(state, moves);\n  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, level: "basic", prune: false } : difficulty === "super" ? { maxDepth: 3, timeMs: 2e3, level: "strong", prune: true } : { maxDepth: 4, timeMs: 1500, level: "full", prune: true };\n  const ctx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map(), level: cfg.level, prune: cfg.prune };\n  const ordered = crazyOrder(moves);\n  let bestMove = null;\n  for (let depth = 1; depth <= cfg.maxDepth; depth++) {\n    let alpha = -Infinity;\n    const scores = [];\n    let completed = true;\n    for (const m of ordered) {\n      const ns = crazySuccessor(state, m);\n      if (!ns) continue;\n      const sc = ns.result?.winner === turnOf(state.fen) ? CRAZY_MATE - 1 : -searchCrazy(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);\n      if (ctx.stopped) {\n        completed = false;\n        break;\n      }\n      scores.push({ m, s: sc });\n      if (sc > alpha) alpha = sc;\n    }\n    if (!completed || !scores.length) break;\n    scores.sort((a, b) => b.s - a.s);\n    bestMove = toAnyMove(scores[0].m);\n    ordered.length = 0;\n    ordered.push(...scores.map((x) => x.m));\n    if (Math.abs(scores[0].s) > CRAZY_MATE - 1e3) break;\n    if (Date.now() > ctx.deadline) break;\n  }\n  return bestMove ?? greedyCrazy(state, moves);\n}\nvar FOG_MATE = 1e6;\nvar chebyshev = (a, b) => {\n  const [r1, c1] = sqToRC(a);\n  const [r2, c2] = sqToRC(b);\n  return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2));\n};\nfunction evaluateFog(state, level = "strong") {\n  const chess = tryLoad(state.fen);\n  let score;\n  if (chess) {\n    score = evaluate(chess, level);\n  } else {\n    score = 0;\n    const { grid: grid2 } = parseFen(state.fen);\n    for (const row of grid2)\n      for (const ch of row) {\n        if (!ch) continue;\n        const v = PIECE_VALUE[ch.toLowerCase()];\n        score += ch === ch.toUpperCase() ? v : -v;\n      }\n  }\n  const wk = kingSquare(state.fen, "w");\n  const bk = kingSquare(state.fen, "b");\n  if (!wk || !bk) return score;\n  const { grid } = parseFen(state.fen);\n  let wSeeBk = 0;\n  let bSeeWk = 0;\n  let wSeeWk = 0;\n  let bSeeBk = 0;\n  let minDistW = 99;\n  let minDistB = 99;\n  const visW = /* @__PURE__ */ new Set();\n  const visB = /* @__PURE__ */ new Set();\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const color = ch === ch.toUpperCase() ? "w" : "b";\n      const sq = rcToSq(r, c);\n      const range = pieceRangeOnGrid(grid, sq);\n      if (color === "w") {\n        range.forEach((s) => visW.add(s));\n        visW.add(sq);\n        if (range.has(bk)) wSeeBk++;\n        if (range.has(wk)) wSeeWk++;\n        minDistW = Math.min(minDistW, chebyshev(sq, bk));\n      } else {\n        range.forEach((s) => visB.add(s));\n        visB.add(sq);\n        if (range.has(wk)) bSeeWk++;\n        if (range.has(bk)) bSeeBk++;\n        minDistB = Math.min(minDistB, chebyshev(sq, wk));\n      }\n    }\n  }\n  score += 22 * wSeeBk - 6 * Math.min(minDistW, 14);\n  score -= 22 * bSeeWk - 6 * Math.min(minDistB, 14);\n  score += 14 * wSeeWk - 14 * bSeeBk;\n  score += (visW.size - visB.size) * 1.5;\n  const turn = turnOf(state.fen);\n  if (turn === "w" && wSeeBk > 0) score += 140;\n  if (turn === "b" && bSeeWk > 0) score -= 140;\n  return score;\n}\nfunction fogSuccessor(state, m) {\n  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });\n  if (!ns) return null;\n  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };\n}\nfunction fogOrder(state, moves) {\n  const enemyKing = kingSquare(state.fen, other(turnOf(state.fen)));\n  const score = (m) => {\n    let s = 0;\n    if (m.captured === "k") s += 1e7;\n    else if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;\n    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];\n    if (enemyKing) s += Math.max(0, chebyshev(m.from, enemyKing) - chebyshev(m.to, enemyKing)) * 20;\n    return s;\n  };\n  return [...moves].sort((a, b) => score(b) - score(a));\n}\nfunction searchFog(state, depth, alpha, beta, ply, ctx) {\n  if (ctx.stopped) return 0;\n  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {\n    ctx.stopped = true;\n    return 0;\n  }\n  const turn = turnOf(state.fen);\n  if (state.result) {\n    if (!state.result.winner) return 0;\n    return state.result.winner === turn ? FOG_MATE - ply : -(FOG_MATE - ply);\n  }\n  if (depth <= 0) {\n    const s = evaluateFog(state, ctx.level);\n    return turn === "w" ? s : -s;\n  }\n  const key2 = positionKey3(state);\n  const hit = ctx.tt.get(key2);\n  if (hit && hit.depth >= depth) return hit.score;\n  const moves = fogOrder(state, fogLegalMoves(state));\n  if (!moves.length) return 0;\n  let best = -Infinity;\n  for (const m of moves) {\n    const ns = fogSuccessor(state, m);\n    if (!ns) continue;\n    const sc = -searchFog(ns, depth - 1, -beta, -alpha, ply + 1, ctx);\n    if (ctx.stopped) return 0;\n    if (sc > best) best = sc;\n    if (sc > alpha) alpha = sc;\n    if (alpha >= beta) break;\n  }\n  if (!ctx.stopped && Number.isFinite(best)) {\n    ctx.tt.set(key2, { depth, score: best });\n    if (ctx.tt.size > 2e5) ctx.tt.clear();\n  }\n  return best;\n}\nfunction greedyFog(state, moves) {\n  const me = turnOf(state.fen);\n  let bestScore = -Infinity;\n  let best = [];\n  for (const m of moves) {\n    const ns = fogSuccessor(state, m);\n    if (!ns) continue;\n    let s;\n    if (ns.result?.winner === me) s = FOG_MATE;\n    else if (ns.result?.winner) s = -FOG_MATE;\n    else s = evaluateFog(ns, "basic") * (me === "w" ? 1 : -1);\n    if (s > bestScore) {\n      bestScore = s;\n      best = [m];\n    } else if (s === bestScore) best.push(m);\n  }\n  const pick = rand(best.length ? best : moves);\n  return { from: pick.from, to: pick.to, promotion: pick.promotion };\n}\nfunction getAIMoveFog(state, difficulty) {\n  const moves = fogLegalMoves(state);\n  if (moves.length === 0) throw new Error("no legal moves");\n  const kingCap = moves.find((m) => m.captured === "k");\n  if (kingCap) return { from: kingCap.from, to: kingCap.to, promotion: kingCap.promotion };\n  if (moves.length === 1) {\n    const m = moves[0];\n    return { from: m.from, to: m.to, promotion: m.promotion };\n  }\n  if (difficulty === "easy") {\n    if (Math.random() < 0.9) {\n      const m = rand(moves);\n      return { from: m.from, to: m.to, promotion: m.promotion };\n    }\n    return greedyFog(state, moves);\n  }\n  if (difficulty === "medium") return greedyFog(state, moves);\n  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, level: "basic" } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, level: "strong" } : { maxDepth: 6, timeMs: 1500, level: "full" };\n  const ctx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map(), level: cfg.level };\n  const ordered = fogOrder(state, moves);\n  const me = turnOf(state.fen);\n  let bestMove = null;\n  for (let depth = 1; depth <= cfg.maxDepth; depth++) {\n    let alpha = -Infinity;\n    const scores = [];\n    let completed = true;\n    for (const m of ordered) {\n      const ns = fogSuccessor(state, m);\n      if (!ns) continue;\n      const sc = ns.result?.winner === me ? FOG_MATE - 1 : -searchFog(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);\n      if (ctx.stopped) {\n        completed = false;\n        break;\n      }\n      scores.push({ m, s: sc });\n      if (sc > alpha) alpha = sc;\n    }\n    if (!completed || !scores.length) break;\n    scores.sort((a, b) => b.s - a.s);\n    const top = scores[0].m;\n    bestMove = { from: top.from, to: top.to, promotion: top.promotion };\n    ordered.length = 0;\n    ordered.push(...scores.map((x) => x.m));\n    if (Math.abs(scores[0].s) > FOG_MATE - 1e3) break;\n    if (Date.now() > ctx.deadline) break;\n  }\n  return bestMove ?? greedyFog(state, moves);\n}\nvar PROG_MATE = 1e6;\nfunction progAttackerCount(state, kingColor) {\n  const ks = kingSquare(state.fen, kingColor);\n  if (!ks) return 99;\n  const { grid } = parseFen(state.fen);\n  const enemy = other(kingColor);\n  let n = 0;\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const pc = ch === ch.toUpperCase() ? "w" : "b";\n      if (pc !== enemy) continue;\n      if (properAttackSquares(grid, rcToSq(r, c)).has(ks)) n++;\n    }\n  }\n  return n;\n}\nfunction evaluateProg(state, level = "strong") {\n  const chess = tryLoad(state.fen);\n  let score;\n  if (chess) {\n    score = evaluate(chess, level);\n  } else {\n    score = 0;\n    const { grid: grid2 } = parseFen(state.fen);\n    for (let r = 0; r < 8; r++) {\n      for (let c = 0; c < 8; c++) {\n        const ch = grid2[r][c];\n        if (!ch) continue;\n        const t = ch.toLowerCase();\n        const idx = ch === ch.toUpperCase() ? r * 8 + c : (7 - r) * 8 + c;\n        const pst = t === "k" ? PST.k[idx] * 0.2 : PST[t][idx];\n        score += (ch === ch.toUpperCase() ? 1 : -1) * (PIECE_VALUE[t] + pst);\n      }\n    }\n  }\n  const prog = state.prog;\n  const { grid } = parseFen(state.fen);\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (ch === "P") score += r === 1 ? 130 : r === 2 ? 55 : 0;\n      else if (ch === "p") score -= r === 6 ? 130 : r === 5 ? 55 : 0;\n    }\n  }\n  if (prog) {\n    const turn = turnOf(state.fen);\n    const nW = turn === "w" ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);\n    const nB = turn === "b" ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);\n    const wgt = (n) => n >= 4 ? 36 : n === 3 ? 30 : n === 2 ? 24 : 12;\n    score -= progAttackerCount(state, "w") * wgt(nW);\n    score += progAttackerCount(state, "b") * wgt(nB);\n  }\n  return score;\n}\nfunction progOrder(moves) {\n  const score = (m) => {\n    let s = 0;\n    if (m.captured === "k") s += 1e7;\n    else if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;\n    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];\n    if (m.castling) s += 600;\n    return s;\n  };\n  return [...moves].sort((a, b) => score(b) - score(a));\n}\nfunction genSequences(state, ctx) {\n  const out = [];\n  const startTurn2 = state.prog?.turnIndex ?? 0;\n  const rec = (cur, acc) => {\n    if (ctx.stopped || out.length >= ctx.maxSeqs) return;\n    if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {\n      ctx.stopped = true;\n      return;\n    }\n    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) {\n      if (acc.length) out.push({ seq: acc, state: cur });\n      return;\n    }\n    const moves = progOrder(progLegalMoves(cur));\n    const limit = acc.length === 0 ? ctx.branchRoot : ctx.branchDeep;\n    for (const m of moves.slice(0, limit)) {\n      const input = { from: m.from, to: m.to, promotion: m.promotion };\n      const ns = applyMove(cur, input);\n      if (!ns) continue;\n      rec(ns, [...acc, input]);\n      if (ctx.stopped || out.length >= ctx.maxSeqs) return;\n    }\n  };\n  rec(state, []);\n  return out;\n}\nfunction progScoreFinal(state, me, level) {\n  if (state.result) {\n    if (!state.result.winner) return 0;\n    return state.result.winner === me ? PROG_MATE : -PROG_MATE;\n  }\n  let s = evaluateProg(state, level) * (me === "w" ? 1 : -1);\n  if (isKingInCheck(state.fen, other(me))) s += 70;\n  return s;\n}\nfunction progOpponentBest(state, opp, level, ctx, tt) {\n  const key2 = tt ? `${state.fen}|${state.prog?.turnIndex ?? 0}|${state.prog?.movesRemaining ?? 0}` : "";\n  const hit = tt?.get(key2);\n  if (hit !== void 0) return hit;\n  const seqs = genSequences(state, ctx);\n  let best = -Infinity;\n  for (const s of seqs) {\n    const v = progScoreFinal(s.state, opp, level);\n    if (v > best) best = v;\n  }\n  if (!Number.isFinite(best)) best = 0;\n  if (tt && !ctx.stopped) {\n    tt.set(key2, best);\n    if (tt.size > 2e5) tt.clear();\n  }\n  return best;\n}\nfunction greedyProgSequence(state) {\n  const me = turnOf(state.fen);\n  const startTurn2 = state.prog?.turnIndex ?? 0;\n  const seq = [];\n  let cur = state;\n  for (let guard = 0; guard < 40; guard++) {\n    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) break;\n    const moves = progLegalMoves(cur);\n    if (!moves.length) break;\n    let bestScore = -Infinity;\n    let best = [];\n    for (const m of progOrder(moves)) {\n      const input = { from: m.from, to: m.to, promotion: m.promotion };\n      const ns2 = applyMove(cur, input);\n      if (!ns2) continue;\n      let s;\n      if (ns2.result?.winner === me) s = PROG_MATE;\n      else if (ns2.result?.winner) s = -PROG_MATE;\n      else if (ns2.result) s = 0;\n      else {\n        s = evaluateProg(ns2, "basic") * (me === "w" ? 1 : -1);\n        if (isKingInCheck(ns2.fen, other(me))) s += 90;\n      }\n      if (s > bestScore) {\n        bestScore = s;\n        best = [input];\n      } else if (s === bestScore) best.push(input);\n    }\n    const pick = rand(best.length ? best : moves.map((m) => ({ from: m.from, to: m.to, promotion: m.promotion })));\n    const ns = applyMove(cur, pick);\n    if (!ns) break;\n    seq.push(pick);\n    cur = ns;\n  }\n  return seq;\n}\nfunction randomProgSequence(state) {\n  const startTurn2 = state.prog?.turnIndex ?? 0;\n  const seq = [];\n  let cur = state;\n  for (let guard = 0; guard < 40; guard++) {\n    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) break;\n    const moves = progLegalMoves(cur);\n    if (!moves.length) break;\n    const m = rand(moves);\n    const input = { from: m.from, to: m.to, promotion: m.promotion };\n    const ns = applyMove(cur, input);\n    if (!ns) break;\n    seq.push(input);\n    cur = ns;\n  }\n  return seq;\n}\nfunction getAIMoveProg(state, difficulty) {\n  const me = turnOf(state.fen);\n  const rootMoves = progLegalMoves(state);\n  if (rootMoves.length === 0) throw new Error("no legal moves");\n  const ordered = progOrder(rootMoves);\n  for (const m of ordered) {\n    const input = { from: m.from, to: m.to, promotion: m.promotion };\n    const ns = applyMove(state, input);\n    if (ns?.result?.winner === me) return [input];\n  }\n  if (difficulty === "easy") return randomProgSequence(state);\n  if (difficulty === "medium") return greedyProgSequence(state);\n  const prog = state.prog;\n  const n = prog?.movesRemaining ?? 1;\n  const big = n >= 4;\n  const cfg = difficulty === "advanced" ? { timeMs: 2e3, level: "basic", branchRoot: n <= 2 ? 100 : 16, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6e3, reply: false, replyTopK: 0 } : difficulty === "super" ? { timeMs: 2e3, level: "strong", branchRoot: n <= 2 ? 100 : 20, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6e3, reply: true, replyTopK: 60 } : { timeMs: 1800, level: "full", branchRoot: big ? 14 : n === 3 ? 18 : 100, branchDeep: big ? 9 : n === 3 ? 12 : 100, maxSeqs: 6e3, reply: true, replyTopK: 120 };\n  const ctx = {\n    deadline: Date.now() + cfg.timeMs,\n    nodes: 0,\n    stopped: false,\n    branchRoot: cfg.branchRoot,\n    branchDeep: cfg.branchDeep,\n    maxSeqs: cfg.maxSeqs\n  };\n  const seqs = genSequences(state, ctx);\n  if (!seqs.length) return greedyProgSequence(state);\n  const scored = seqs.map((s) => ({ ...s, base: progScoreFinal(s.state, me, cfg.level) }));\n  scored.sort((a, b) => b.base - a.base);\n  if (Math.abs(scored[0].base) > PROG_MATE - 1e3) return scored[0].seq;\n  if (!cfg.reply) return scored[0].seq;\n  const opp = other(me);\n  const tt = difficulty === "ultimate" ? /* @__PURE__ */ new Map() : void 0;\n  const replyCtx = {\n    deadline: ctx.deadline,\n    nodes: 0,\n    stopped: false,\n    branchRoot: big ? 10 : 16,\n    branchDeep: big ? 7 : 10,\n    maxSeqs: 2500\n  };\n  let bestSeq = scored[0].seq;\n  let bestVal = -Infinity;\n  const topK = Math.min(cfg.replyTopK, scored.length);\n  for (let i = 0; i < topK; i++) {\n    const cand = scored[i];\n    let val = cand.base;\n    if (!cand.state.result) {\n      const oppBest = progOpponentBest(cand.state, opp, cfg.level, replyCtx, tt);\n      val = oppBest >= PROG_MATE - 1e3 ? -PROG_MATE + i : cand.base - 0.9 * oppBest;\n    }\n    if (val > bestVal) {\n      bestVal = val;\n      bestSeq = cand.seq;\n    }\n    if (replyCtx.stopped || Date.now() > ctx.deadline) break;\n  }\n  return bestSeq;\n}\nvar RACE_MATE = 1e6;\nvar RACE_DIST = [1600, 1150, 760, 480, 280, 140, 60, 0];\nfunction evaluateRacing(state) {\n  const distW = distanceToFinish(state, "w");\n  const distB = distanceToFinish(state, "b");\n  let score = (RACE_DIST[Math.min(7, distW)] ?? 0) - (RACE_DIST[Math.min(7, distB)] ?? 0);\n  const turn = turnOf(state.fen);\n  if (turn === "w" && distW === 1) score += 260;\n  if (turn === "b" && distB === 1) score -= 260;\n  if (distW < distB) score += 30;\n  else if (distB < distW) score -= 30;\n  const { grid } = parseFen(state.fen);\n  const pathTerm = (color) => {\n    const path = shortestKingPath(state, color);\n    if (!path) return -340;\n    if (path.length === 0) return 200;\n    let enemyBlockers = 0;\n    let clear = true;\n    for (const sq of path) {\n      const [r, c] = sqToRC(sq);\n      const ch = grid[r][c];\n      if (ch) {\n        clear = false;\n        const pc = ch === ch.toUpperCase() ? "w" : "b";\n        if (pc !== color) enemyBlockers++;\n      }\n    }\n    let v = -(path.length - distanceToFinish(state, color)) * 45;\n    v -= enemyBlockers * 35;\n    if (clear) v += 45;\n    return v;\n  };\n  score += pathTerm("w") - pathTerm("b");\n  const epW = shortestKingPath(state, "b");\n  if (epW) {\n    const zoneW = enemyKingZone(state, "w");\n    let covered = 0;\n    for (const sq of epW) {\n      if (zoneW.has(sq)) covered++;\n    }\n    score += covered * 22;\n  }\n  const epB = shortestKingPath(state, "w");\n  if (epB) {\n    const zoneB = enemyKingZone(state, "b");\n    let covered = 0;\n    for (const sq of epB) {\n      if (zoneB.has(sq)) covered++;\n    }\n    score -= covered * 22;\n  }\n  let mat = 0;\n  for (let r = 0; r < 8; r++) {\n    for (let c = 0; c < 8; c++) {\n      const ch = grid[r][c];\n      if (!ch) continue;\n      const v = PIECE_VALUE[ch.toLowerCase()];\n      mat += ch === ch.toUpperCase() ? v : -v;\n    }\n  }\n  score += mat * 0.08;\n  return score;\n}\nfunction racingSuccessor(state, m) {\n  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });\n  if (!ns) return null;\n  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };\n}\nfunction racingOrder(state, moves) {\n  const me = turnOf(state.fen);\n  const myDist = distanceToFinish(state, me);\n  const enemyPath = new Set(shortestKingPath(state, other(me)) ?? []);\n  const score = (m) => {\n    let s = 0;\n    if (m.piece === "k") {\n      const [r, c] = sqToRC(m.to);\n      const nd = Math.abs((me === "w" ? 0 : 7) - r);\n      s += (myDist - nd) * 900;\n      if (m.captured) s += 800 + PIECE_VALUE[m.captured];\n    } else if (m.captured) {\n      s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;\n    }\n    if (enemyPath.has(m.to)) s += 1400;\n    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];\n    if (m.piece === "p") {\n      const adv = me === "w" ? 6 - sqToRC(m.from)[0] : sqToRC(m.from)[0] - 1;\n      s += adv * 12;\n    }\n    return s;\n  };\n  return [...moves].sort((a, b) => score(b) - score(a));\n}\nfunction searchRacing(state, depth, alpha, beta, ply, ctx) {\n  if (ctx.stopped) return 0;\n  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {\n    ctx.stopped = true;\n    return 0;\n  }\n  const turn = turnOf(state.fen);\n  if (state.result) {\n    if (!state.result.winner) return 0;\n    return state.result.winner === turn ? RACE_MATE - ply : -(RACE_MATE - ply);\n  }\n  if (depth <= 0) {\n    const s = evaluateRacing(state);\n    return turn === "w" ? s : -s;\n  }\n  const k = positionKey5(state);\n  const hit = ctx.tt.get(k);\n  if (hit && hit.depth >= depth) return hit.score;\n  const moves = racingOrder(state, racingLegalMoves(state));\n  if (!moves.length) return 0;\n  let best = -Infinity;\n  for (const m of moves) {\n    const ns = racingSuccessor(state, m);\n    if (!ns) continue;\n    const sc = -searchRacing(ns, depth - 1, -beta, -alpha, ply + 1, ctx);\n    if (ctx.stopped) return 0;\n    if (sc > best) best = sc;\n    if (sc > alpha) alpha = sc;\n    if (alpha >= beta) break;\n  }\n  if (!ctx.stopped && Number.isFinite(best)) {\n    ctx.tt.set(k, { depth, score: best });\n    if (ctx.tt.size > 2e5) ctx.tt.clear();\n  }\n  return best;\n}\nfunction greedyRacing(state, moves) {\n  const me = turnOf(state.fen);\n  let bestScore = -Infinity;\n  let best = [];\n  for (const m of moves) {\n    const ns = racingSuccessor(state, m);\n    if (!ns) continue;\n    let s;\n    if (ns.result?.winner === me) s = RACE_MATE;\n    else if (ns.result?.winner) s = -RACE_MATE;\n    else if (ns.result) s = 0;\n    else s = evaluateRacing(ns) * (me === "w" ? 1 : -1);\n    if (s > bestScore) {\n      bestScore = s;\n      best = [m];\n    } else if (s === bestScore) best.push(m);\n  }\n  const pick = rand(best.length ? best : moves);\n  return { from: pick.from, to: pick.to, promotion: pick.promotion };\n}\nfunction getAIMoveRacing(state, difficulty) {\n  const moves = racingLegalMoves(state);\n  if (moves.length === 0) throw new Error("no legal moves");\n  const me = turnOf(state.fen);\n  for (const m of moves) {\n    if (m.piece !== "k") continue;\n    const ns = racingSuccessor(state, m);\n    if (ns?.result?.winner === me) return { from: m.from, to: m.to, promotion: m.promotion };\n  }\n  if (moves.length === 1) {\n    const m = moves[0];\n    return { from: m.from, to: m.to, promotion: m.promotion };\n  }\n  if (difficulty === "easy") {\n    if (Math.random() < 0.85) {\n      const m = rand(moves);\n      return { from: m.from, to: m.to, promotion: m.promotion };\n    }\n    return greedyRacing(state, moves);\n  }\n  if (difficulty === "medium") return greedyRacing(state, moves);\n  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, margin: 0 } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, margin: 0 } : { maxDepth: 6, timeMs: 1500, margin: 8 };\n  const ctx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map() };\n  const ordered = racingOrder(state, moves);\n  let bestMove = null;\n  let bestScores = [];\n  for (let depth = 1; depth <= cfg.maxDepth; depth++) {\n    let alpha = -Infinity;\n    const scores = [];\n    let completed = true;\n    for (const m of ordered) {\n      const ns = racingSuccessor(state, m);\n      if (!ns) continue;\n      const sc = ns.result?.winner === me ? RACE_MATE - 1 : -searchRacing(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);\n      if (ctx.stopped) {\n        completed = false;\n        break;\n      }\n      scores.push({ m, s: sc });\n      if (sc > alpha) alpha = sc;\n    }\n    if (!completed || !scores.length) break;\n    scores.sort((a, b) => b.s - a.s);\n    bestScores = scores;\n    const top = scores[0].m;\n    bestMove = { from: top.from, to: top.to, promotion: top.promotion };\n    ordered.length = 0;\n    ordered.push(...scores.map((x) => x.m));\n    if (Math.abs(scores[0].s) > RACE_MATE - 1e3) break;\n    if (Date.now() > ctx.deadline) break;\n  }\n  if (!bestMove) return greedyRacing(state, moves);\n  if (cfg.margin > 0 && bestScores.length > 1) {\n    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < RACE_MATE - 1e3);\n    if (pool.length) {\n      const pick = rand(pool).m;\n      return { from: pick.from, to: pick.to, promotion: pick.promotion };\n    }\n  }\n  return bestMove;\n}\nfunction getAIMove(state, difficulty, variantContext) {\n  if (isRoyal(state)) return getAIMoveRoyal(state, difficulty, variantContext ?? buildVariantContext(state));\n  if (isCrazy(state)) return getAIMoveCrazy(state, difficulty);\n  if (isFog(state)) return getAIMoveFog(state, difficulty);\n  if (isProg(state)) return getAIMoveProg(state, difficulty);\n  if (isRacing(state)) return getAIMoveRacing(state, difficulty);\n  const moves = getLegalMoves(state);\n  if (moves.length === 0) throw new Error("no legal moves");\n  if (moves.length === 1) return toInput(moves[0]);\n  const inputs = moves.map(toInput);\n  if (difficulty === "easy") {\n    if (Math.random() < 0.9) return rand(inputs);\n    return greedy(state.fen, moves);\n  }\n  const rushCtx = isRush(state) && state.rush ? { target: state.rush.target, counts: { ...state.rush.checkCount } } : void 0;\n  if (difficulty === "medium") return greedy(state.fen, moves, rushCtx);\n  const r = new Searcher(state.fen, rushCtx ? { ...TIERS[difficulty], rush: rushCtx } : TIERS[difficulty]).run(inputs);\n  return r ? r.move : rand(inputs);\n}\nfunction greedy(fen, moves, rush) {\n  const chess = new Chess3(fen);\n  const me = chess.turn();\n  let bestScore = -INF;\n  let best = [];\n  for (const m of moves) {\n    chess.move({ from: m.from, to: m.to, promotion: m.promotion });\n    let s = evaluate(chess, "material") * (me === "w" ? 1 : -1);\n    if (chess.isCheckmate()) s += 5e4;\n    else if (rush) {\n      const castled = m.flags.includes("k") || m.flags.includes("q");\n      if (chess.isCheck() && (m.piece !== "k" || castled)) {\n        s += rush.counts[me] + 1 >= rush.target ? 5e4 : 120 + 30 * rush.counts[me];\n      }\n    }\n    chess.undo();\n    if (s > bestScore) {\n      bestScore = s;\n      best = [m];\n    } else if (s === bestScore) best.push(m);\n  }\n  return toInput(rand(best));\n}\nvar ALL_TYPES = ["p", "n", "b", "r", "q", "k"];\nfunction chooseCardChoice(state, card, difficulty) {\n  if (isRoyal(state)) return chooseCardChoiceRoyal(state, card, difficulty);\n  const fen = state.fen;\n  const aiColor = state.drawer;\n  if (card.kind === "wild") {\n    const moves = legalMoves(fen);\n    const counts = /* @__PURE__ */ new Map();\n    for (const m of moves) counts.set(m.piece, (counts.get(m.piece) ?? 0) + 1);\n    const types = ALL_TYPES.filter((t) => counts.has(t));\n    if (types.length === 0) return { pieceType: "p" };\n    if (difficulty === "easy") return { pieceType: rand(types) };\n    if (difficulty === "medium") {\n      const min = Math.min(...types.map((t) => counts.get(t)));\n      return { pieceType: rand(types.filter((t) => counts.get(t) === min)) };\n    }\n    const cfg = choiceConfig(difficulty, 1500 / types.length);\n    let best = types[0];\n    let bestScore = INF;\n    for (const t of types) {\n      const root = moves.filter((m) => m.piece === t).map(toInput);\n      const s = searchScore(fen, root, cfg) + (difficulty === "ultimate" ? Math.random() * 6 : 0);\n      if (s < bestScore) {\n        bestScore = s;\n        best = t;\n      }\n    }\n    return { pieceType: best };\n  }\n  if (card.kind === "color") {\n    const moves = legalMoves(fen);\n    const colors = ["light", "dark"];\n    const opts = colors.filter((c) => moves.some((m) => squareColor(m.from) === c));\n    if (opts.length === 0) return { squareColor: "light" };\n    if (difficulty === "easy") return { squareColor: rand(opts) };\n    if (difficulty === "medium") {\n      const cnt = (c) => moves.filter((m) => squareColor(m.from) === c).length;\n      return { squareColor: cnt("light") <= cnt("dark") ? "light" : "dark" };\n    }\n    const cfg = choiceConfig(difficulty, 700);\n    let best = opts[0];\n    let bestScore = INF;\n    for (const c of opts) {\n      const s = searchScore(fen, moves.filter((m) => squareColor(m.from) === c).map(toInput), cfg);\n      if (s < bestScore) {\n        bestScore = s;\n        best = c;\n      }\n    }\n    return { squareColor: best };\n  }\n  if (card.kind === "swap") {\n    const swaps = legalSwaps(fen, aiColor);\n    if (swaps.length === 0) return {};\n    if (difficulty === "easy") return { swap: rand(swaps) };\n    const level = difficulty === "medium" ? "basic" : difficulty === "advanced" ? "basic" : "strong";\n    const ranked = swaps.map((pair) => {\n      const res = swapResult(fen, pair[0], pair[1], aiColor);\n      let st = evaluate(res.chess, level) * (aiColor === "w" ? 1 : -1);\n      if (isRush(state) && state.rush && res.chess.isCheck() && !res.chess.isCheckmate()) {\n        st += state.rush.checkCount[aiColor] + 1 >= state.rush.target ? 5e4 : 350 + 120 * state.rush.checkCount[aiColor];\n      }\n      return { pair, fen: res.fen, st };\n    }).sort((a, b) => b.st - a.st);\n    if (difficulty === "medium") return { swap: ranked[0].pair };\n    const top = ranked.slice(0, difficulty === "advanced" ? 30 : difficulty === "super" ? 20 : 16);\n    const cfg = choiceConfig(difficulty, 1400 / top.length);\n    let best = top[0];\n    let bestScore = -INF;\n    for (const c of top) {\n      const s = -searchScore(c.fen, null, cfg);\n      if (s > bestScore) {\n        bestScore = s;\n        best = c;\n      }\n    }\n    return { swap: best.pair };\n  }\n  return {};\n}\nfunction choosePlacement(state, difficulty) {\n  if (isRoyal(state)) return choosePlacementRoyal(state, difficulty);\n  const player = turnOf(state.fen);\n  const kind = state.pending[player];\n  const opts = placementOptions(state.fen, player, kind);\n  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));\n  if (difficulty === "easy") return rand(flat);\n  const level = difficulty === "medium" || difficulty === "advanced" ? "basic" : "strong";\n  const enemy = other(player);\n  const ranked = flat.map((c) => {\n    const res = placementResult(state.fen, player, c.type, c.square);\n    const unsafe = res.chess.isAttacked(c.square, enemy) ? 1 : 0;\n    const st = evaluate(res.chess, level) * (player === "w" ? 1 : -1) - unsafe * 60;\n    return { ...c, fen: res.fen, st };\n  }).sort((a, b) => b.st - a.st);\n  if (difficulty === "medium") return ranked[0];\n  const top = ranked.slice(0, difficulty === "advanced" ? 20 : 14);\n  const cfg = choiceConfig(difficulty, 1200 / top.length);\n  let best = top[0];\n  let bestScore = -INF;\n  for (const c of top) {\n    const s = -searchScore(c.fen, null, cfg);\n    if (s > bestScore) {\n      bestScore = s;\n      best = c;\n    }\n  }\n  return best;\n}\nfunction handleAIRequest(req) {\n  switch (req.op) {\n    case "move":\n      return getAIMove(req.state, req.difficulty);\n    case "choice":\n      return chooseCardChoice(req.state, req.card, req.difficulty);\n    case "placement":\n      return choosePlacement(req.state, req.difficulty);\n  }\n}\n\n// src/chess-uno-hybrid-game/src/engine/ai.worker.ts\nself.onmessage = (e) => {\n  const { id, req } = e.data;\n  try {\n    const result = handleAIRequest(req);\n    self.postMessage({ id, result });\n  } catch (err) {\n    self.postMessage({ id, error: String(err) });\n  }\n};\n';
var __InlineWorker = class extends Worker {
  constructor() {
    super(URL.createObjectURL(new Blob([__code], { type: "text/javascript" })), { type: "module" });
  }
};

// src/chess-uno-hybrid-game/src/engine/ai.ts
import { Chess as Chess3 } from "https://esm.sh/chess.js@1.4.0";
var PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  K: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
};
var KN_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
var DIAG4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var ORTH4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
var PASSED_BONUS = [0, 5, 10, 20, 35, 60, 100, 0];
function evaluate(chess, level) {
  const board = chess.board();
  let score = 0;
  if (level === "material") {
    for (const row of board)
      for (const p of row) if (p) score += p.color === "w" ? PIECE_VALUE[p.type] : -PIECE_VALUE[p.type];
    return score;
  }
  let npm = 0;
  for (const row of board) for (const p of row) if (p && p.type !== "p" && p.type !== "k") npm += PIECE_VALUE[p.type];
  const endgame = npm < 2600;
  const pawnCount = [new Array(8).fill(0), new Array(8).fill(0)];
  const pawnRows = [[[], [], [], [], [], [], [], []], [[], [], [], [], [], [], [], []]];
  const bishops = [0, 0];
  const kings = [[0, 0], [0, 0]];
  const attacked = [new Array(64).fill(9999), new Array(64).fill(9999)];
  let mobility = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const ci = p.color === "w" ? 0 : 1;
      const sign = ci === 0 ? 1 : -1;
      const idx = ci === 0 ? r * 8 + c : (7 - r) * 8 + c;
      const table = p.type === "k" && endgame ? PST.K : PST[p.type];
      score += sign * (PIECE_VALUE[p.type] + table[idx]);
      if (p.type === "p") {
        pawnCount[ci][c]++;
        pawnRows[ci][c].push(r);
        if (level === "full") {
          const dr = ci === 0 ? -1 : 1;
          for (const dc of [-1, 1]) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], 100);
          }
        }
      } else if (p.type === "b") bishops[ci]++;
      else if (p.type === "k") kings[ci] = [r, c];
      if (level === "full" && (p.type === "n" || p.type === "b" || p.type === "r" || p.type === "q")) {
        const val = PIECE_VALUE[p.type];
        let cnt = 0;
        if (p.type === "n") {
          for (const [dr, dc] of KN_OFF) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
            attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);
            if (!board[rr][cc] || board[rr][cc].color !== p.color) cnt++;
          }
          mobility += sign * (cnt - 4) * 4;
        } else {
          const dirs = p.type === "b" ? DIAG4 : p.type === "r" ? ORTH4 : [...DIAG4, ...ORTH4];
          for (const [dr, dc] of dirs) {
            let rr = r + dr;
            let cc = c + dc;
            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
              attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);
              const t = board[rr][cc];
              if (t) {
                if (t.color !== p.color) cnt++;
                break;
              }
              cnt++;
              rr += dr;
              cc += dc;
            }
          }
          const w = p.type === "q" ? 1 : p.type === "r" ? 2 : 3;
          mobility += sign * (cnt - (p.type === "q" ? 10 : 6)) * w;
        }
      }
    }
  }
  if (bishops[0] >= 2) score += 30;
  if (bishops[1] >= 2) score -= 30;
  if (level === "basic") return score;
  for (let ci = 0; ci < 2; ci++) {
    const sign = ci === 0 ? 1 : -1;
    for (let f = 0; f < 8; f++) {
      const n = pawnCount[ci][f];
      if (!n) continue;
      if (n > 1) score -= sign * 12 * (n - 1);
      const left = f > 0 ? pawnCount[ci][f - 1] : 0;
      const right = f < 7 ? pawnCount[ci][f + 1] : 0;
      if (!left && !right) score -= sign * 12;
      if (level === "full") {
        for (const r of pawnRows[ci][f]) {
          let passed = true;
          for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
            for (const er of pawnRows[1 - ci][ff]) {
              if (ci === 0 ? er < r : er > r) {
                passed = false;
                break;
              }
            }
          }
          if (passed) {
            const adv = ci === 0 ? 7 - r : r;
            score += sign * (PASSED_BONUS[adv] + (endgame ? PASSED_BONUS[adv] / 2 : 0));
          }
        }
      }
    }
  }
  if (!endgame) {
    for (let ci = 0; ci < 2; ci++) {
      const sign = ci === 0 ? 1 : -1;
      const [kr, kc] = kings[ci];
      let shield = 0;
      for (let f = Math.max(0, kc - 1); f <= Math.min(7, kc + 1); f++) {
        const rows = pawnRows[ci][f];
        if (rows.length === 0) shield -= 15;
        else if (rows.some((pr) => Math.abs(pr - kr) <= 2 && (ci === 0 ? pr < kr : pr > kr))) shield += 10;
      }
      score += sign * shield;
    }
  }
  if (level === "full") {
    score += mobility;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.type === "p" || p.type === "k") continue;
        const ci = p.color === "w" ? 0 : 1;
        const sign = ci === 0 ? 1 : -1;
        const att = attacked[1 - ci][r * 8 + c];
        const val = PIECE_VALUE[p.type];
        if (att < val) score -= sign * Math.floor((val - att) / 6);
        else if (att < 9999 && attacked[ci][r * 8 + c] === 9999) score -= sign * 8;
      }
    }
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === "r") {
          const ci = p.color === "w" ? 0 : 1;
          const sign = ci === 0 ? 1 : -1;
          if (pawnCount[ci][c] === 0) score += sign * (pawnCount[1 - ci][c] === 0 ? 20 : 10);
        }
      }
  }
  return score;
}
var MATE = 1e5;
var INF = 1e6;
var key = (m) => m.from + m.to + (m.promotion ?? "");
var Searcher = class {
  chess;
  deadline;
  stopped = false;
  nodes = 0;
  tt = /* @__PURE__ */ new Map();
  killers = [];
  cfg;
  rushCounts;
  constructor(fen, cfg) {
    this.chess = new Chess3(fen);
    this.cfg = cfg;
    this.deadline = Date.now() + cfg.timeMs;
    this.rushCounts = cfg.rush ? { ...cfg.rush.counts } : { w: 0, b: 0 };
  }
  /** After make(): credit `mover` if the move gave a countable check. Returns true if credited. */
  rushAfterMake(m, mover) {
    if (!this.cfg.rush) return false;
    const castled = m.flags.includes("k") || m.flags.includes("q");
    if (this.chess.isCheck() && !this.chess.isCheckmate() && (m.piece !== "k" || castled)) {
      this.rushCounts[mover]++;
      return true;
    }
    return false;
  }
  rushWon(mover) {
    return !!this.cfg.rush && this.rushCounts[mover] >= this.cfg.rush.target;
  }
  /** Three-Check race terms from White's point of view: tally differential (heavier near the target) + check potential. */
  rushBonusWhite() {
    if (!this.cfg.rush) return 0;
    const { target } = this.cfg.rush;
    const cw = this.rushCounts.w;
    const cb = this.rushCounts.b;
    const prog = Math.max(cw, cb) / target;
    let bonus = (cw - cb) * (25 + 110 * prog * prog);
    const pot = { w: 0, b: 0 };
    const wts = { q: 3, r: 2, b: 1, n: 1 };
    for (const row of this.chess.board())
      for (const p of row) if (p && wts[p.type]) pot[p.color] += wts[p.type];
    bonus += (pot.w - pot.b) * (4 + 10 * prog);
    return bonus;
  }
  staticEval() {
    const s = evaluate(this.chess, this.cfg.level) + this.rushBonusWhite();
    return this.chess.turn() === "w" ? s : -s;
  }
  order(moves, ply, ttMove) {
    const ks = this.cfg.killers ? this.killers[ply] ?? [] : [];
    const scored = moves.map((m) => {
      let s = 0;
      if (ttMove && key(m) === ttMove) s += 1e6;
      if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
      if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];
      if (!m.captured && ks.includes(key(m))) s += 5e3;
      if (m.san.endsWith("+")) s += 50;
      return { m, s };
    });
    scored.sort((a, b) => b.s - a.s);
    return scored.map((x) => x.m);
  }
  make(m) {
    this.chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  }
  timeUp() {
    if ((++this.nodes & 127) === 0 && Date.now() > this.deadline) this.stopped = true;
    return this.stopped;
  }
  quiesce(alpha, beta, qd) {
    if (this.timeUp()) return 0;
    const stand = this.staticEval();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return alpha;
    const moves = this.chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
    for (const m of this.order(moves, 0)) {
      const mover = this.chess.turn();
      this.make(m);
      const inc = this.rushAfterMake(m, mover);
      const score = this.rushWon(mover) ? MATE : -this.quiesce(-beta, -alpha, qd - 1);
      if (inc) this.rushCounts[mover]--;
      this.chess.undo();
      if (this.stopped) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }
  negamax(depth, alpha, beta, ply) {
    if (this.timeUp()) return 0;
    const chess = this.chess;
    if (chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) return 0;
    const alpha0 = alpha;
    let ttMove;
    let hash = "";
    if (this.cfg.useTT) {
      hash = chess.hash() + (this.cfg.rush ? `|${this.rushCounts.w},${this.rushCounts.b}` : "");
      const e = this.tt.get(hash);
      if (e) {
        ttMove = e.move;
        if (e.depth >= depth) {
          if (e.flag === 0) return e.score;
          if (e.flag === 1) alpha = Math.max(alpha, e.score);
          else beta = Math.min(beta, e.score);
          if (alpha >= beta) return e.score;
        }
      }
    }
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) return chess.isCheck() ? -MATE + ply : 0;
    if (depth <= 0) return this.cfg.quiescence ? this.quiesce(alpha, beta, 6) : this.staticEval();
    let best = -INF;
    let bestMove;
    const mover = chess.turn();
    for (const m of this.order(moves, ply, ttMove)) {
      this.make(m);
      const inc = this.rushAfterMake(m, mover);
      const score = this.rushWon(mover) ? MATE - ply : -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      if (inc) this.rushCounts[mover]--;
      chess.undo();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (this.cfg.killers && !m.captured) {
          const ks = this.killers[ply] ??= [];
          if (!ks.includes(key(m))) ks.unshift(key(m));
          ks.length = Math.min(ks.length, 2);
        }
        break;
      }
    }
    if (this.cfg.useTT && bestMove) {
      const flag = best <= alpha0 ? 2 : best >= beta ? 1 : 0;
      this.tt.set(hash, { depth, score: best, flag, move: key(bestMove) });
      if (this.tt.size > 2e5) this.tt.clear();
    }
    return best;
  }
  /** Iterative deepening over the (possibly constrained) root move list. */
  run(rootInputs) {
    const all = this.chess.moves({ verbose: true });
    let root = rootInputs ? all.filter((m) => rootInputs.some((r) => r.from === m.from && r.to === m.to && (!m.promotion || (r.promotion ?? "q") === m.promotion))) : all;
    if (root.length === 0) return null;
    if (root.length === 1) {
      const m = root[0];
      return { move: { from: m.from, to: m.to, promotion: m.promotion }, score: 0, depth: 0 };
    }
    let result = null;
    for (let depth = 1; depth <= this.cfg.maxDepth; depth++) {
      let alpha = -INF;
      const scores = [];
      let completed = true;
      const rootMover = this.chess.turn();
      for (const m of root) {
        this.make(m);
        const inc = this.rushAfterMake(m, rootMover);
        const lo = Math.max(-INF, alpha - this.cfg.margin);
        const score = this.rushWon(rootMover) ? MATE - 1 : -this.negamax(depth - 1, -INF, -lo, 1);
        if (inc) this.rushCounts[rootMover]--;
        this.chess.undo();
        if (this.stopped) {
          completed = false;
          break;
        }
        scores.push({ m, s: score });
        if (score > alpha) alpha = score;
      }
      if (!completed) {
        if (!result) {
          const sofar = scores.sort((a, b) => b.s - a.s)[0];
          result = { move: sofar?.m ?? root[0], score: sofar?.s ?? 0, depth: 0, cands: [] };
        }
        break;
      }
      scores.sort((a, b) => b.s - a.s);
      result = { move: scores[0].m, score: scores[0].s, depth, cands: scores };
      root = scores.map((x) => x.m);
      if (Math.abs(scores[0].s) > MATE - 100) break;
      if (Date.now() > this.deadline) break;
    }
    if (!result) return null;
    let pick = result.move;
    if (this.cfg.margin > 0 && result.cands.length > 1) {
      const top = result.cands.filter((c) => c.s >= result.score - this.cfg.margin && Math.abs(c.s) < MATE - 100);
      if (top.length) pick = top[Math.floor(Math.random() * top.length)].m;
    }
    return { move: { from: pick.from, to: pick.to, promotion: pick.promotion }, score: result.score, depth: result.depth };
  }
};
var TIERS = {
  advanced: { maxDepth: 2, timeMs: 4e3, quiescence: false, useTT: false, killers: false, level: "basic", margin: 0 },
  super: { maxDepth: 4, timeMs: 2e3, quiescence: true, useTT: false, killers: false, level: "strong", margin: 0 },
  ultimate: { maxDepth: 12, timeMs: 1500, quiescence: true, useTT: true, killers: true, level: "full", margin: 8 }
};
function searchScore(fen, root, cfg) {
  const s = new Searcher(fen, cfg);
  const r = s.run(root);
  if (!r) {
    const c = new Chess3(fen);
    return c.isCheckmate() ? -MATE : 0;
  }
  if (r.depth === 0 && root && root.length === 1) {
    const c = new Chess3(fen);
    c.move({ from: r.move.from, to: r.move.to, promotion: r.move.promotion });
    const st = evaluate(c, cfg.level);
    return c.turn() === "w" ? -st : st;
  }
  return r.score;
}
function choiceConfig(d, budgetMs) {
  switch (d) {
    case "advanced":
      return { ...TIERS.advanced, maxDepth: 1, timeMs: 1500 };
    case "super":
      return { ...TIERS.super, maxDepth: 2, timeMs: Math.min(400, budgetMs) };
    case "ultimate":
      return { ...TIERS.ultimate, maxDepth: 4, timeMs: Math.max(60, Math.min(300, budgetMs)), margin: 0 };
    default:
      return null;
  }
}
var rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
var toInput = (m) => ({ from: m.from, to: m.to, promotion: m.promotion });
function buildVariantContext(state) {
  const royal = state.royal ?? createRoyalState(state.fen);
  const turn = turnOf(state.fen);
  return {
    turn,
    royalSquare: queenSquare(state.fen, turn),
    exposureCounter: { ...royal.exposureCounter },
    isExposed: { w: isExposed(royal, "w"), b: isExposed(royal, "b") },
    checkCount: royal.checkCount,
    threeCheck: threeCheckOn(state),
    mono: isMono(state) && state.mono ? {
      army: state.mono.army,
      castling: { w: isCastlingAvailable(state, "w"), b: isCastlingAvailable(state, "b") },
      promotions: { w: allowedPromotions(state, "w"), b: allowedPromotions(state, "b") }
    } : void 0,
    rush: isRush(state) && state.rush ? {
      targetCheckCount: state.rush.target,
      checkCount: { ...state.rush.checkCount },
      playerCheckCount: state.rush.checkCount[turn],
      aiCheckCount: state.rush.checkCount[other(turn)]
    } : void 0,
    crazy: isCrazy(state) && state.crazy ? {
      reserves: { w: [...state.crazy.reserve.w], b: [...state.crazy.reserve.b] },
      castling: parseFen(state.fen).castling,
      halfmove: parseFen(state.fen).half
    } : void 0,
    fog: isFog(state) ? {
      fullFen: state.fen,
      visibility: [...computeVisibility(state, turn)],
      enemyKingVisible: visibleEnemyPieces(state, turn).some((e) => e.piece === "k")
    } : void 0,
    prog: isProg(state) && state.prog ? {
      currentN: state.prog.turnN,
      movesRemaining: state.prog.movesRemaining,
      passingThrough: state.prog.passingThrough,
      opponentNextN: turnNForIndex(state.prog.submode, state.prog.turnIndex + 1)
    } : void 0,
    racing: isRacing(state) ? {
      whiteKing: kingSquare(state.fen, "w"),
      blackKing: kingSquare(state.fen, "b"),
      distW: distanceToFinish(state, "w"),
      distB: distanceToFinish(state, "b")
    } : void 0
  };
}
var ROYAL_VALUES = { q: 1e5, k: 350, r: 500, b: 330, n: 320, p: 100 };
var ROYAL_MATE = 1e6;
function evaluateRoyal(state) {
  const royal = state.royal ?? createRoyalState(state.fen);
  const { grid } = parseFen(state.fen);
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      const color = cell === cell.toUpperCase() ? "w" : "b";
      const type = cell.toLowerCase();
      const sign = color === "w" ? 1 : -1;
      const idx = color === "w" ? r * 8 + c : (7 - r) * 8 + c;
      const pst = type === "k" ? PST.k[idx] * 0.2 : PST[type][idx];
      score += sign * (ROYAL_VALUES[type] + pst);
    }
  }
  const wq = queenSquare(state.fen, "w");
  const bq = queenSquare(state.fen, "b");
  const checkBonus = threeCheckOn(state) ? 60 + royal.checkCount * 70 : 25;
  if (wq && queenInCheck(state.fen, "w")) score -= checkBonus;
  if (bq && queenInCheck(state.fen, "b")) score += checkBonus;
  score -= royal.exposureCounter.w * 18 + (isExposed(royal, "w") ? 240 : 0);
  score += royal.exposureCounter.b * 18 + (isExposed(royal, "b") ? 240 : 0);
  score += freshQueenSquares(state, "w").length * 4 - freshQueenSquares(state, "b").length * 4;
  const edge = (sq) => !sq ? 0 : sq[0] === "a" || sq[0] === "h" || sq[1] === "1" || sq[1] === "8" ? (sq[0] === "a" || sq[0] === "h") && (sq[1] === "1" || sq[1] === "8") ? 2 : 1 : 0;
  score -= edge(wq) * 18;
  score += edge(bq) * 18;
  return score;
}
var royalKey = (s) => {
  const r = s.royal;
  return `${s.fen}|${r?.exposureCounter.w ?? 0},${r?.exposureCounter.b ?? 0}|${r?.checkCount ?? 0}|${r?.queenHistory.w.join(".")}|${r?.queenHistory.b.join(".")}`;
};
function royalSuccessor(state, m) {
  const ns = applyRoyalMove(state, m);
  if (!ns) return null;
  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null };
}
function royalOrder(moves) {
  const score = (m) => {
    let s = 0;
    if (m.captured === "q") s += 1e6;
    else if (m.captured) s += 1e4 + 10 * ROYAL_VALUES[m.captured];
    if (m.promotion) s += 9e3;
    if (m.san.includes("+")) s += 400;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}
function searchRoyal(state, depth, alpha, beta, ply, ctx2) {
  if (ctx2.stopped) return 0;
  if ((++ctx2.nodes & 255) === 0 && Date.now() > ctx2.deadline) {
    ctx2.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? ROYAL_MATE - ply : -(ROYAL_MATE - ply);
  }
  const inCheckNow = queenInCheck(state.fen, turn);
  if (depth <= 0 && !inCheckNow) {
    const s = evaluateRoyal(state);
    return turn === "w" ? s : -s;
  }
  const effDepth = depth <= 0 ? 1 : depth;
  const key2 = royalKey(state);
  const hit = ctx2.tt.get(key2);
  if (hit && hit.depth >= effDepth) return hit.score;
  const moves = royalOrder(getLegalMoves(state));
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = royalSuccessor(state, { from: m.from, to: m.to, promotion: m.promotion });
    if (!ns) continue;
    const sc = -searchRoyal(ns, effDepth - 1, -beta, -alpha, ply + 1, ctx2);
    if (ctx2.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx2.stopped && Number.isFinite(best)) ctx2.tt.set(key2, { depth: effDepth, score: best });
  return best;
}
function getAIMoveRoyal(state, difficulty, _ctx) {
  const moves = getLegalMoves(state);
  if (moves.length === 0) throw new Error("no legal moves");
  if (moves.length === 1) return toInput(moves[0]);
  const inputs = moves.map(toInput);
  if (difficulty === "easy") {
    if (Math.random() < 0.9) return rand(inputs);
    let best = inputs[0];
    let bestScore = -Infinity;
    const me = turnOf(state.fen);
    for (const mv of inputs) {
      const ns = royalSuccessor(state, mv);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? ROYAL_MATE : evaluateRoyal(ns) * (me === "w" ? 1 : -1);
      if (sc > bestScore) {
        bestScore = sc;
        best = mv;
      }
    }
    return best;
  }
  const cfg = difficulty === "medium" ? { maxDepth: 1, timeMs: 800, margin: 0 } : difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, margin: 0 } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, margin: 0 } : { maxDepth: 6, timeMs: 1500, margin: 8 };
  const searchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map() };
  let bestMove = null;
  let bestScores = [];
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores = [];
    let completed = true;
    for (const m of royalOrder(moves)) {
      const mv = toInput(m);
      const ns = royalSuccessor(state, mv);
      if (!ns) continue;
      const sc = -searchRoyal(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, searchCtx);
      if (searchCtx.stopped) {
        completed = false;
        break;
      }
      scores.push({ m: mv, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestScores = scores;
    bestMove = scores[0].m;
    if (Math.abs(scores[0].s) > ROYAL_MATE - 1e3) break;
    if (Date.now() > searchCtx.deadline) break;
  }
  if (!bestMove) return rand(inputs);
  if (cfg.margin > 0 && bestScores.length > 1) {
    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < ROYAL_MATE - 1e3);
    if (pool.length) return rand(pool).m;
  }
  return bestMove;
}
function opponentBestAfter(state, candidates, drawer) {
  let bestForDrawer = Infinity;
  for (const mv of candidates) {
    const ns = royalSuccessor(state, mv);
    if (!ns) continue;
    let drawerScore;
    if (ns.result?.winner === drawer) drawerScore = ROYAL_MATE;
    else if (ns.result?.winner) drawerScore = -ROYAL_MATE;
    else drawerScore = evaluateRoyal(ns) * (drawer === "w" ? 1 : -1);
    if (drawerScore < bestForDrawer) bestForDrawer = drawerScore;
  }
  return bestForDrawer;
}
function chooseCardChoiceRoyal(state, card, difficulty) {
  const drawer = state.drawer;
  const opp = other(drawer);
  const oppMoves = getLegalMoves({ ...state, constraint: null });
  if (card.kind === "wild") {
    const types = ALL_TYPES.filter((t) => oppMoves.some((m) => m.piece === t));
    if (!types.length) return { pieceType: "p" };
    if (difficulty === "easy") return { pieceType: rand(types) };
    let best = types[0];
    let bestScore = Infinity;
    const oppQueenInCheck = queenInCheck(state.fen, opp);
    for (const t of types) {
      const cands = oppMoves.filter((m) => m.piece === t).map(toInput);
      let sc = opponentBestAfter(state, cands, drawer);
      if (t === "q") {
        const hist = (state.royal ?? createRoyalState(state.fen)).queenHistory[opp];
        const allStale = cands.every((m) => hist.includes(m.to));
        if (allStale || oppQueenInCheck) sc -= difficulty === "medium" ? 40 : 150;
      }
      if (sc < bestScore) {
        bestScore = sc;
        best = t;
      }
    }
    return { pieceType: best };
  }
  if (card.kind === "color") {
    const byColor = ["light", "dark"].filter((col) => oppMoves.some((m) => squareColor(m.from) === col));
    if (!byColor.length) return { squareColor: "light" };
    if (difficulty === "easy") return { squareColor: rand(byColor) };
    let best = byColor[0];
    let bestScore = Infinity;
    for (const col of byColor) {
      const cands = oppMoves.filter((m) => squareColor(m.from) === col).map(toInput);
      const sc = opponentBestAfter(state, cands, drawer);
      if (sc < bestScore) {
        bestScore = sc;
        best = col;
      }
    }
    return { squareColor: best };
  }
  if (card.kind === "swap") {
    const swaps = legalSwaps(state.fen, drawer, state);
    if (!swaps.length) return {};
    if (difficulty === "easy") return { swap: rand(swaps) };
    let best = swaps[0];
    let bestScore = -Infinity;
    for (const pair of swaps) {
      const r = swapResultRoyal(state, pair[0], pair[1], drawer);
      if (!r) continue;
      const qs = {};
      ["w", "b"].forEach((col) => {
        const q = queenSquare(r.fen, col);
        if (q) qs[col] = q;
      });
      const ns = afterSwap({ ...state, fen: r.fen }, drawer, r.changedQueens, qs);
      const sc = ns.result?.winner === drawer ? ROYAL_MATE : evaluateRoyal(ns) * (drawer === "w" ? 1 : -1);
      if (sc > bestScore) {
        bestScore = sc;
        best = pair;
      }
    }
    return { swap: best };
  }
  return {};
}
function choosePlacementRoyal(state, difficulty) {
  const player = turnOf(state.fen);
  const kind = state.pending[player];
  const opts = placementOptions(state.fen, player, kind, state);
  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));
  if (difficulty === "easy") return rand(flat);
  let best = flat[0];
  let bestScore = -Infinity;
  for (const c of flat) {
    const ns = applyRoyalPlacement({ ...state, mode: "placement" }, c.type, c.square);
    if (!ns) continue;
    const sc = evaluateRoyal(ns) * (player === "w" ? 1 : -1);
    if (sc > bestScore) {
      bestScore = sc;
      best = c;
    }
  }
  return best;
}
var CRAZY_MATE = 1e6;
var RESERVE_FACTOR = 0.7;
var DROP_POTENTIAL = { q: 30, r: 16, b: 12, n: 12, p: 8 };
function evaluateCrazy(state, level = "strong") {
  const chess = tryLoad(state.fen);
  if (!chess) return 0;
  let score = evaluate(chess, level);
  const reserve = state.crazy?.reserve ?? { w: [], b: [] };
  let reserveScore = 0;
  for (const t of reserve.w) reserveScore += PIECE_VALUE[t] * RESERVE_FACTOR;
  for (const t of reserve.b) reserveScore -= PIECE_VALUE[t] * RESERVE_FACTOR;
  score += reserveScore;
  const { grid } = parseFen(state.fen);
  const empties = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) empties.push(rcName(r, c));
  const potential = (pieces) => {
    let bonus = 0;
    for (const t of new Set(pieces)) {
      const hasSquare = empties.some((sq) => t !== "p" || pawnDropAllowed(sq));
      if (hasSquare) bonus += DROP_POTENTIAL[t] ?? 0;
    }
    return bonus;
  };
  score += potential(reserve.w) - potential(reserve.b);
  const cast = parseFen(state.fen).castling;
  if (cast !== "-") {
    for (const ch of cast) score += ch === ch.toUpperCase() ? 14 : -14;
  }
  const probe = (color) => {
    const parts = state.fen.split(" ");
    parts[1] = color;
    const c = tryLoad(parts.join(" "));
    return !!c && c.isCheck();
  };
  if (probe("w")) score -= 50;
  if (probe("b")) score += 50;
  return score;
}
var rcName = (r, c) => `${"abcdefgh"[c]}${8 - r}`;
var toAnyMove = (m) => m.type === "drop" ? { drop: m.piece, to: m.to } : { from: m.from, to: m.to, promotion: m.promotion };
function crazySuccessor(state, m) {
  const ns = m.type === "drop" ? applyDrop(state, { drop: m.piece, to: m.to }) : applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}
function crazyOrder(moves) {
  const score = (m) => {
    let s = 0;
    if (m.type === "move") {
      if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
      if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];
    } else {
      s += 2e3 + PIECE_VALUE[m.piece] * 0.7;
      const file = "abcdefgh".indexOf(m.to[0]);
      const rank = Number(m.to[1]);
      s += (rank >= 3 && rank <= 6 ? 60 : 0) + (file >= 2 && file <= 5 ? 40 : 0);
    }
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}
function dropUseful(state, ns, m) {
  if (m.type !== "drop") return true;
  const mover = turnOf(state.fen);
  if (ns.result?.winner === mover) return true;
  const after = tryLoad(ns.fen);
  if (after?.isCheck()) return true;
  if (inCheck(state.fen)) return true;
  if (m.piece === "p" && (mover === "w" ? m.to[1] === "7" : m.to[1] === "2")) return true;
  const parts = ns.fen.split(" ");
  parts[1] = mover;
  const probe = tryLoad(parts.join(" "));
  if (probe) {
    for (const pm of probe.moves({ verbose: true })) {
      if (pm.from === m.to && pm.captured && PIECE_VALUE[pm.captured] >= 300) return true;
    }
  }
  return false;
}
function searchCrazy(state, depth, alpha, beta, ply, ctx2) {
  if (ctx2.stopped) return 0;
  if ((++ctx2.nodes & 255) === 0 && Date.now() > ctx2.deadline) {
    ctx2.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? CRAZY_MATE - ply : -(CRAZY_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateCrazy(state, ctx2.level);
    return turn === "w" ? s : -s;
  }
  const key2 = positionKey2(state);
  const hit = ctx2.tt.get(key2);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = crazyOrder(crazyLegalMoves(state));
  if (!moves.length) return inCheck(state.fen) ? -CRAZY_MATE + ply : 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = crazySuccessor(state, m);
    if (!ns) continue;
    if (ctx2.prune && ply >= 1 && m.type === "drop" && !dropUseful(state, ns, m)) continue;
    const sc = -searchCrazy(ns, depth - 1, -beta, -alpha, ply + 1, ctx2);
    if (ctx2.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx2.stopped && Number.isFinite(best)) {
    ctx2.tt.set(key2, { depth, score: best });
    if (ctx2.tt.size > 2e5) ctx2.tt.clear();
  }
  return best;
}
function greedyCrazy(state, moves) {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best = [];
  for (const m of moves) {
    const ns = crazySuccessor(state, m);
    if (!ns) continue;
    let s;
    if (ns.result?.winner === me) s = CRAZY_MATE;
    else if (ns.result?.winner) s = -CRAZY_MATE;
    else {
      s = evaluateCrazy(ns, "basic") * (me === "w" ? 1 : -1);
      const c = tryLoad(ns.fen);
      if (c?.isCheck()) s += 150;
    }
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  return toAnyMove(rand(best.length ? best : moves));
}
function getAIMoveCrazy(state, difficulty) {
  const moves = crazyLegalMoves(state);
  if (moves.length === 0) throw new Error("no legal moves");
  if (moves.length === 1) return toAnyMove(moves[0]);
  if (difficulty === "easy") {
    if (Math.random() < 0.9) return toAnyMove(rand(moves));
    return greedyCrazy(state, moves);
  }
  if (difficulty === "medium") return greedyCrazy(state, moves);
  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, level: "basic", prune: false } : difficulty === "super" ? { maxDepth: 3, timeMs: 2e3, level: "strong", prune: true } : { maxDepth: 4, timeMs: 1500, level: "full", prune: true };
  const ctx2 = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map(), level: cfg.level, prune: cfg.prune };
  const ordered = crazyOrder(moves);
  let bestMove = null;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores = [];
    let completed = true;
    for (const m of ordered) {
      const ns = crazySuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === turnOf(state.fen) ? CRAZY_MATE - 1 : -searchCrazy(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx2);
      if (ctx2.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestMove = toAnyMove(scores[0].m);
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > CRAZY_MATE - 1e3) break;
    if (Date.now() > ctx2.deadline) break;
  }
  return bestMove ?? greedyCrazy(state, moves);
}
var FOG_MATE = 1e6;
var chebyshev = (a, b) => {
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2));
};
function evaluateFog(state, level = "strong") {
  const chess = tryLoad(state.fen);
  let score;
  if (chess) {
    score = evaluate(chess, level);
  } else {
    score = 0;
    const { grid: grid2 } = parseFen(state.fen);
    for (const row of grid2)
      for (const ch of row) {
        if (!ch) continue;
        const v = PIECE_VALUE[ch.toLowerCase()];
        score += ch === ch.toUpperCase() ? v : -v;
      }
  }
  const wk = kingSquare(state.fen, "w");
  const bk = kingSquare(state.fen, "b");
  if (!wk || !bk) return score;
  const { grid } = parseFen(state.fen);
  let wSeeBk = 0;
  let bSeeWk = 0;
  let wSeeWk = 0;
  let bSeeBk = 0;
  let minDistW = 99;
  let minDistB = 99;
  const visW = /* @__PURE__ */ new Set();
  const visB = /* @__PURE__ */ new Set();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const color = ch === ch.toUpperCase() ? "w" : "b";
      const sq = rcToSq(r, c);
      const range = pieceRangeOnGrid(grid, sq);
      if (color === "w") {
        range.forEach((s) => visW.add(s));
        visW.add(sq);
        if (range.has(bk)) wSeeBk++;
        if (range.has(wk)) wSeeWk++;
        minDistW = Math.min(minDistW, chebyshev(sq, bk));
      } else {
        range.forEach((s) => visB.add(s));
        visB.add(sq);
        if (range.has(wk)) bSeeWk++;
        if (range.has(bk)) bSeeBk++;
        minDistB = Math.min(minDistB, chebyshev(sq, wk));
      }
    }
  }
  score += 22 * wSeeBk - 6 * Math.min(minDistW, 14);
  score -= 22 * bSeeWk - 6 * Math.min(minDistB, 14);
  score += 14 * wSeeWk - 14 * bSeeBk;
  score += (visW.size - visB.size) * 1.5;
  const turn = turnOf(state.fen);
  if (turn === "w" && wSeeBk > 0) score += 140;
  if (turn === "b" && bSeeWk > 0) score -= 140;
  return score;
}
function fogSuccessor(state, m) {
  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}
function fogOrder(state, moves) {
  const enemyKing = kingSquare(state.fen, other(turnOf(state.fen)));
  const score = (m) => {
    let s = 0;
    if (m.captured === "k") s += 1e7;
    else if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];
    if (enemyKing) s += Math.max(0, chebyshev(m.from, enemyKing) - chebyshev(m.to, enemyKing)) * 20;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}
function searchFog(state, depth, alpha, beta, ply, ctx2) {
  if (ctx2.stopped) return 0;
  if ((++ctx2.nodes & 255) === 0 && Date.now() > ctx2.deadline) {
    ctx2.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? FOG_MATE - ply : -(FOG_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateFog(state, ctx2.level);
    return turn === "w" ? s : -s;
  }
  const key2 = positionKey3(state);
  const hit = ctx2.tt.get(key2);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = fogOrder(state, fogLegalMoves(state));
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = fogSuccessor(state, m);
    if (!ns) continue;
    const sc = -searchFog(ns, depth - 1, -beta, -alpha, ply + 1, ctx2);
    if (ctx2.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx2.stopped && Number.isFinite(best)) {
    ctx2.tt.set(key2, { depth, score: best });
    if (ctx2.tt.size > 2e5) ctx2.tt.clear();
  }
  return best;
}
function greedyFog(state, moves) {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best = [];
  for (const m of moves) {
    const ns = fogSuccessor(state, m);
    if (!ns) continue;
    let s;
    if (ns.result?.winner === me) s = FOG_MATE;
    else if (ns.result?.winner) s = -FOG_MATE;
    else s = evaluateFog(ns, "basic") * (me === "w" ? 1 : -1);
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  const pick = rand(best.length ? best : moves);
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}
function getAIMoveFog(state, difficulty) {
  const moves = fogLegalMoves(state);
  if (moves.length === 0) throw new Error("no legal moves");
  const kingCap = moves.find((m) => m.captured === "k");
  if (kingCap) return { from: kingCap.from, to: kingCap.to, promotion: kingCap.promotion };
  if (moves.length === 1) {
    const m = moves[0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (difficulty === "easy") {
    if (Math.random() < 0.9) {
      const m = rand(moves);
      return { from: m.from, to: m.to, promotion: m.promotion };
    }
    return greedyFog(state, moves);
  }
  if (difficulty === "medium") return greedyFog(state, moves);
  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, level: "basic" } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, level: "strong" } : { maxDepth: 6, timeMs: 1500, level: "full" };
  const ctx2 = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map(), level: cfg.level };
  const ordered = fogOrder(state, moves);
  const me = turnOf(state.fen);
  let bestMove = null;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores = [];
    let completed = true;
    for (const m of ordered) {
      const ns = fogSuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? FOG_MATE - 1 : -searchFog(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx2);
      if (ctx2.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    const top = scores[0].m;
    bestMove = { from: top.from, to: top.to, promotion: top.promotion };
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > FOG_MATE - 1e3) break;
    if (Date.now() > ctx2.deadline) break;
  }
  return bestMove ?? greedyFog(state, moves);
}
var PROG_MATE = 1e6;
function progAttackerCount(state, kingColor) {
  const ks = kingSquare(state.fen, kingColor);
  if (!ks) return 99;
  const { grid } = parseFen(state.fen);
  const enemy = other(kingColor);
  let n = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc = ch === ch.toUpperCase() ? "w" : "b";
      if (pc !== enemy) continue;
      if (properAttackSquares(grid, rcToSq(r, c)).has(ks)) n++;
    }
  }
  return n;
}
function evaluateProg(state, level = "strong") {
  const chess = tryLoad(state.fen);
  let score;
  if (chess) {
    score = evaluate(chess, level);
  } else {
    score = 0;
    const { grid: grid2 } = parseFen(state.fen);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const ch = grid2[r][c];
        if (!ch) continue;
        const t = ch.toLowerCase();
        const idx = ch === ch.toUpperCase() ? r * 8 + c : (7 - r) * 8 + c;
        const pst = t === "k" ? PST.k[idx] * 0.2 : PST[t][idx];
        score += (ch === ch.toUpperCase() ? 1 : -1) * (PIECE_VALUE[t] + pst);
      }
    }
  }
  const prog = state.prog;
  const { grid } = parseFen(state.fen);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (ch === "P") score += r === 1 ? 130 : r === 2 ? 55 : 0;
      else if (ch === "p") score -= r === 6 ? 130 : r === 5 ? 55 : 0;
    }
  }
  if (prog) {
    const turn = turnOf(state.fen);
    const nW = turn === "w" ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);
    const nB = turn === "b" ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);
    const wgt = (n) => n >= 4 ? 36 : n === 3 ? 30 : n === 2 ? 24 : 12;
    score -= progAttackerCount(state, "w") * wgt(nW);
    score += progAttackerCount(state, "b") * wgt(nB);
  }
  return score;
}
function progOrder(moves) {
  const score = (m) => {
    let s = 0;
    if (m.captured === "k") s += 1e7;
    else if (m.captured) s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];
    if (m.castling) s += 600;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}
function genSequences(state, ctx2) {
  const out = [];
  const startTurn2 = state.prog?.turnIndex ?? 0;
  const rec = (cur, acc) => {
    if (ctx2.stopped || out.length >= ctx2.maxSeqs) return;
    if ((++ctx2.nodes & 255) === 0 && Date.now() > ctx2.deadline) {
      ctx2.stopped = true;
      return;
    }
    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) {
      if (acc.length) out.push({ seq: acc, state: cur });
      return;
    }
    const moves = progOrder(progLegalMoves(cur));
    const limit = acc.length === 0 ? ctx2.branchRoot : ctx2.branchDeep;
    for (const m of moves.slice(0, limit)) {
      const input = { from: m.from, to: m.to, promotion: m.promotion };
      const ns = applyMove(cur, input);
      if (!ns) continue;
      rec(ns, [...acc, input]);
      if (ctx2.stopped || out.length >= ctx2.maxSeqs) return;
    }
  };
  rec(state, []);
  return out;
}
function progScoreFinal(state, me, level) {
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === me ? PROG_MATE : -PROG_MATE;
  }
  let s = evaluateProg(state, level) * (me === "w" ? 1 : -1);
  if (isKingInCheck(state.fen, other(me))) s += 70;
  return s;
}
function progOpponentBest(state, opp, level, ctx2, tt) {
  const key2 = tt ? `${state.fen}|${state.prog?.turnIndex ?? 0}|${state.prog?.movesRemaining ?? 0}` : "";
  const hit = tt?.get(key2);
  if (hit !== void 0) return hit;
  const seqs = genSequences(state, ctx2);
  let best = -Infinity;
  for (const s of seqs) {
    const v = progScoreFinal(s.state, opp, level);
    if (v > best) best = v;
  }
  if (!Number.isFinite(best)) best = 0;
  if (tt && !ctx2.stopped) {
    tt.set(key2, best);
    if (tt.size > 2e5) tt.clear();
  }
  return best;
}
function greedyProgSequence(state) {
  const me = turnOf(state.fen);
  const startTurn2 = state.prog?.turnIndex ?? 0;
  const seq = [];
  let cur = state;
  for (let guard = 0; guard < 40; guard++) {
    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) break;
    const moves = progLegalMoves(cur);
    if (!moves.length) break;
    let bestScore = -Infinity;
    let best = [];
    for (const m of progOrder(moves)) {
      const input = { from: m.from, to: m.to, promotion: m.promotion };
      const ns2 = applyMove(cur, input);
      if (!ns2) continue;
      let s;
      if (ns2.result?.winner === me) s = PROG_MATE;
      else if (ns2.result?.winner) s = -PROG_MATE;
      else if (ns2.result) s = 0;
      else {
        s = evaluateProg(ns2, "basic") * (me === "w" ? 1 : -1);
        if (isKingInCheck(ns2.fen, other(me))) s += 90;
      }
      if (s > bestScore) {
        bestScore = s;
        best = [input];
      } else if (s === bestScore) best.push(input);
    }
    const pick = rand(best.length ? best : moves.map((m) => ({ from: m.from, to: m.to, promotion: m.promotion })));
    const ns = applyMove(cur, pick);
    if (!ns) break;
    seq.push(pick);
    cur = ns;
  }
  return seq;
}
function randomProgSequence(state) {
  const startTurn2 = state.prog?.turnIndex ?? 0;
  const seq = [];
  let cur = state;
  for (let guard = 0; guard < 40; guard++) {
    if (cur.result || cur.prog && cur.prog.turnIndex !== startTurn2) break;
    const moves = progLegalMoves(cur);
    if (!moves.length) break;
    const m = rand(moves);
    const input = { from: m.from, to: m.to, promotion: m.promotion };
    const ns = applyMove(cur, input);
    if (!ns) break;
    seq.push(input);
    cur = ns;
  }
  return seq;
}
function getAIMoveProg(state, difficulty) {
  const me = turnOf(state.fen);
  const rootMoves = progLegalMoves(state);
  if (rootMoves.length === 0) throw new Error("no legal moves");
  const ordered = progOrder(rootMoves);
  for (const m of ordered) {
    const input = { from: m.from, to: m.to, promotion: m.promotion };
    const ns = applyMove(state, input);
    if (ns?.result?.winner === me) return [input];
  }
  if (difficulty === "easy") return randomProgSequence(state);
  if (difficulty === "medium") return greedyProgSequence(state);
  const prog = state.prog;
  const n = prog?.movesRemaining ?? 1;
  const big = n >= 4;
  const cfg = difficulty === "advanced" ? { timeMs: 2e3, level: "basic", branchRoot: n <= 2 ? 100 : 16, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6e3, reply: false, replyTopK: 0 } : difficulty === "super" ? { timeMs: 2e3, level: "strong", branchRoot: n <= 2 ? 100 : 20, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6e3, reply: true, replyTopK: 60 } : { timeMs: 1800, level: "full", branchRoot: big ? 14 : n === 3 ? 18 : 100, branchDeep: big ? 9 : n === 3 ? 12 : 100, maxSeqs: 6e3, reply: true, replyTopK: 120 };
  const ctx2 = {
    deadline: Date.now() + cfg.timeMs,
    nodes: 0,
    stopped: false,
    branchRoot: cfg.branchRoot,
    branchDeep: cfg.branchDeep,
    maxSeqs: cfg.maxSeqs
  };
  const seqs = genSequences(state, ctx2);
  if (!seqs.length) return greedyProgSequence(state);
  const scored = seqs.map((s) => ({ ...s, base: progScoreFinal(s.state, me, cfg.level) }));
  scored.sort((a, b) => b.base - a.base);
  if (Math.abs(scored[0].base) > PROG_MATE - 1e3) return scored[0].seq;
  if (!cfg.reply) return scored[0].seq;
  const opp = other(me);
  const tt = difficulty === "ultimate" ? /* @__PURE__ */ new Map() : void 0;
  const replyCtx = {
    deadline: ctx2.deadline,
    nodes: 0,
    stopped: false,
    branchRoot: big ? 10 : 16,
    branchDeep: big ? 7 : 10,
    maxSeqs: 2500
  };
  let bestSeq = scored[0].seq;
  let bestVal = -Infinity;
  const topK = Math.min(cfg.replyTopK, scored.length);
  for (let i = 0; i < topK; i++) {
    const cand = scored[i];
    let val = cand.base;
    if (!cand.state.result) {
      const oppBest = progOpponentBest(cand.state, opp, cfg.level, replyCtx, tt);
      val = oppBest >= PROG_MATE - 1e3 ? -PROG_MATE + i : cand.base - 0.9 * oppBest;
    }
    if (val > bestVal) {
      bestVal = val;
      bestSeq = cand.seq;
    }
    if (replyCtx.stopped || Date.now() > ctx2.deadline) break;
  }
  return bestSeq;
}
var RACE_MATE = 1e6;
var RACE_DIST = [1600, 1150, 760, 480, 280, 140, 60, 0];
function evaluateRacing(state) {
  const distW = distanceToFinish(state, "w");
  const distB = distanceToFinish(state, "b");
  let score = (RACE_DIST[Math.min(7, distW)] ?? 0) - (RACE_DIST[Math.min(7, distB)] ?? 0);
  const turn = turnOf(state.fen);
  if (turn === "w" && distW === 1) score += 260;
  if (turn === "b" && distB === 1) score -= 260;
  if (distW < distB) score += 30;
  else if (distB < distW) score -= 30;
  const { grid } = parseFen(state.fen);
  const pathTerm = (color) => {
    const path = shortestKingPath(state, color);
    if (!path) return -340;
    if (path.length === 0) return 200;
    let enemyBlockers = 0;
    let clear = true;
    for (const sq of path) {
      const [r, c] = sqToRC(sq);
      const ch = grid[r][c];
      if (ch) {
        clear = false;
        const pc = ch === ch.toUpperCase() ? "w" : "b";
        if (pc !== color) enemyBlockers++;
      }
    }
    let v = -(path.length - distanceToFinish(state, color)) * 45;
    v -= enemyBlockers * 35;
    if (clear) v += 45;
    return v;
  };
  score += pathTerm("w") - pathTerm("b");
  const epW = shortestKingPath(state, "b");
  if (epW) {
    const zoneW = enemyKingZone(state, "w");
    let covered = 0;
    for (const sq of epW) {
      if (zoneW.has(sq)) covered++;
    }
    score += covered * 22;
  }
  const epB = shortestKingPath(state, "w");
  if (epB) {
    const zoneB = enemyKingZone(state, "b");
    let covered = 0;
    for (const sq of epB) {
      if (zoneB.has(sq)) covered++;
    }
    score -= covered * 22;
  }
  let mat = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const v = PIECE_VALUE[ch.toLowerCase()];
      mat += ch === ch.toUpperCase() ? v : -v;
    }
  }
  score += mat * 0.08;
  return score;
}
function racingSuccessor(state, m) {
  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: "move", drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}
function racingOrder(state, moves) {
  const me = turnOf(state.fen);
  const myDist = distanceToFinish(state, me);
  const enemyPath = new Set(shortestKingPath(state, other(me)) ?? []);
  const score = (m) => {
    let s = 0;
    if (m.piece === "k") {
      const [r, c] = sqToRC(m.to);
      const nd = Math.abs((me === "w" ? 0 : 7) - r);
      s += (myDist - nd) * 900;
      if (m.captured) s += 800 + PIECE_VALUE[m.captured];
    } else if (m.captured) {
      s += 1e4 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    }
    if (enemyPath.has(m.to)) s += 1400;
    if (m.promotion) s += 9e3 + PIECE_VALUE[m.promotion];
    if (m.piece === "p") {
      const adv = me === "w" ? 6 - sqToRC(m.from)[0] : sqToRC(m.from)[0] - 1;
      s += adv * 12;
    }
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}
function searchRacing(state, depth, alpha, beta, ply, ctx2) {
  if (ctx2.stopped) return 0;
  if ((++ctx2.nodes & 255) === 0 && Date.now() > ctx2.deadline) {
    ctx2.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? RACE_MATE - ply : -(RACE_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateRacing(state);
    return turn === "w" ? s : -s;
  }
  const k = positionKey5(state);
  const hit = ctx2.tt.get(k);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = racingOrder(state, racingLegalMoves(state));
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = racingSuccessor(state, m);
    if (!ns) continue;
    const sc = -searchRacing(ns, depth - 1, -beta, -alpha, ply + 1, ctx2);
    if (ctx2.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx2.stopped && Number.isFinite(best)) {
    ctx2.tt.set(k, { depth, score: best });
    if (ctx2.tt.size > 2e5) ctx2.tt.clear();
  }
  return best;
}
function greedyRacing(state, moves) {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best = [];
  for (const m of moves) {
    const ns = racingSuccessor(state, m);
    if (!ns) continue;
    let s;
    if (ns.result?.winner === me) s = RACE_MATE;
    else if (ns.result?.winner) s = -RACE_MATE;
    else if (ns.result) s = 0;
    else s = evaluateRacing(ns) * (me === "w" ? 1 : -1);
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  const pick = rand(best.length ? best : moves);
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}
function getAIMoveRacing(state, difficulty) {
  const moves = racingLegalMoves(state);
  if (moves.length === 0) throw new Error("no legal moves");
  const me = turnOf(state.fen);
  for (const m of moves) {
    if (m.piece !== "k") continue;
    const ns = racingSuccessor(state, m);
    if (ns?.result?.winner === me) return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (moves.length === 1) {
    const m = moves[0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (difficulty === "easy") {
    if (Math.random() < 0.85) {
      const m = rand(moves);
      return { from: m.from, to: m.to, promotion: m.promotion };
    }
    return greedyRacing(state, moves);
  }
  if (difficulty === "medium") return greedyRacing(state, moves);
  const cfg = difficulty === "advanced" ? { maxDepth: 2, timeMs: 2e3, margin: 0 } : difficulty === "super" ? { maxDepth: 4, timeMs: 2e3, margin: 0 } : { maxDepth: 6, timeMs: 1500, margin: 8 };
  const ctx2 = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: /* @__PURE__ */ new Map() };
  const ordered = racingOrder(state, moves);
  let bestMove = null;
  let bestScores = [];
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores = [];
    let completed = true;
    for (const m of ordered) {
      const ns = racingSuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? RACE_MATE - 1 : -searchRacing(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx2);
      if (ctx2.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestScores = scores;
    const top = scores[0].m;
    bestMove = { from: top.from, to: top.to, promotion: top.promotion };
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > RACE_MATE - 1e3) break;
    if (Date.now() > ctx2.deadline) break;
  }
  if (!bestMove) return greedyRacing(state, moves);
  if (cfg.margin > 0 && bestScores.length > 1) {
    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < RACE_MATE - 1e3);
    if (pool.length) {
      const pick = rand(pool).m;
      return { from: pick.from, to: pick.to, promotion: pick.promotion };
    }
  }
  return bestMove;
}
function getAIMove(state, difficulty, variantContext) {
  if (isRoyal(state)) return getAIMoveRoyal(state, difficulty, variantContext ?? buildVariantContext(state));
  if (isCrazy(state)) return getAIMoveCrazy(state, difficulty);
  if (isFog(state)) return getAIMoveFog(state, difficulty);
  if (isProg(state)) return getAIMoveProg(state, difficulty);
  if (isRacing(state)) return getAIMoveRacing(state, difficulty);
  const moves = getLegalMoves(state);
  if (moves.length === 0) throw new Error("no legal moves");
  if (moves.length === 1) return toInput(moves[0]);
  const inputs = moves.map(toInput);
  if (difficulty === "easy") {
    if (Math.random() < 0.9) return rand(inputs);
    return greedy(state.fen, moves);
  }
  const rushCtx = isRush(state) && state.rush ? { target: state.rush.target, counts: { ...state.rush.checkCount } } : void 0;
  if (difficulty === "medium") return greedy(state.fen, moves, rushCtx);
  const r = new Searcher(state.fen, rushCtx ? { ...TIERS[difficulty], rush: rushCtx } : TIERS[difficulty]).run(inputs);
  return r ? r.move : rand(inputs);
}
function greedy(fen, moves, rush) {
  const chess = new Chess3(fen);
  const me = chess.turn();
  let bestScore = -INF;
  let best = [];
  for (const m of moves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    let s = evaluate(chess, "material") * (me === "w" ? 1 : -1);
    if (chess.isCheckmate()) s += 5e4;
    else if (rush) {
      const castled = m.flags.includes("k") || m.flags.includes("q");
      if (chess.isCheck() && (m.piece !== "k" || castled)) {
        s += rush.counts[me] + 1 >= rush.target ? 5e4 : 120 + 30 * rush.counts[me];
      }
    }
    chess.undo();
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  return toInput(rand(best));
}
var ALL_TYPES = ["p", "n", "b", "r", "q", "k"];
function chooseCardChoice(state, card, difficulty) {
  if (isRoyal(state)) return chooseCardChoiceRoyal(state, card, difficulty);
  const fen = state.fen;
  const aiColor = state.drawer;
  if (card.kind === "wild") {
    const moves = legalMoves(fen);
    const counts = /* @__PURE__ */ new Map();
    for (const m of moves) counts.set(m.piece, (counts.get(m.piece) ?? 0) + 1);
    const types = ALL_TYPES.filter((t) => counts.has(t));
    if (types.length === 0) return { pieceType: "p" };
    if (difficulty === "easy") return { pieceType: rand(types) };
    if (difficulty === "medium") {
      const min = Math.min(...types.map((t) => counts.get(t)));
      return { pieceType: rand(types.filter((t) => counts.get(t) === min)) };
    }
    const cfg = choiceConfig(difficulty, 1500 / types.length);
    let best = types[0];
    let bestScore = INF;
    for (const t of types) {
      const root = moves.filter((m) => m.piece === t).map(toInput);
      const s = searchScore(fen, root, cfg) + (difficulty === "ultimate" ? Math.random() * 6 : 0);
      if (s < bestScore) {
        bestScore = s;
        best = t;
      }
    }
    return { pieceType: best };
  }
  if (card.kind === "color") {
    const moves = legalMoves(fen);
    const colors = ["light", "dark"];
    const opts = colors.filter((c) => moves.some((m) => squareColor(m.from) === c));
    if (opts.length === 0) return { squareColor: "light" };
    if (difficulty === "easy") return { squareColor: rand(opts) };
    if (difficulty === "medium") {
      const cnt = (c) => moves.filter((m) => squareColor(m.from) === c).length;
      return { squareColor: cnt("light") <= cnt("dark") ? "light" : "dark" };
    }
    const cfg = choiceConfig(difficulty, 700);
    let best = opts[0];
    let bestScore = INF;
    for (const c of opts) {
      const s = searchScore(fen, moves.filter((m) => squareColor(m.from) === c).map(toInput), cfg);
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return { squareColor: best };
  }
  if (card.kind === "swap") {
    const swaps = legalSwaps(fen, aiColor);
    if (swaps.length === 0) return {};
    if (difficulty === "easy") return { swap: rand(swaps) };
    const level = difficulty === "medium" ? "basic" : difficulty === "advanced" ? "basic" : "strong";
    const ranked = swaps.map((pair) => {
      const res = swapResult(fen, pair[0], pair[1], aiColor);
      let st = evaluate(res.chess, level) * (aiColor === "w" ? 1 : -1);
      if (isRush(state) && state.rush && res.chess.isCheck() && !res.chess.isCheckmate()) {
        st += state.rush.checkCount[aiColor] + 1 >= state.rush.target ? 5e4 : 350 + 120 * state.rush.checkCount[aiColor];
      }
      return { pair, fen: res.fen, st };
    }).sort((a, b) => b.st - a.st);
    if (difficulty === "medium") return { swap: ranked[0].pair };
    const top = ranked.slice(0, difficulty === "advanced" ? 30 : difficulty === "super" ? 20 : 16);
    const cfg = choiceConfig(difficulty, 1400 / top.length);
    let best = top[0];
    let bestScore = -INF;
    for (const c of top) {
      const s = -searchScore(c.fen, null, cfg);
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return { swap: best.pair };
  }
  return {};
}
function choosePlacement(state, difficulty) {
  if (isRoyal(state)) return choosePlacementRoyal(state, difficulty);
  const player = turnOf(state.fen);
  const kind = state.pending[player];
  const opts = placementOptions(state.fen, player, kind);
  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));
  if (difficulty === "easy") return rand(flat);
  const level = difficulty === "medium" || difficulty === "advanced" ? "basic" : "strong";
  const enemy = other(player);
  const ranked = flat.map((c) => {
    const res = placementResult(state.fen, player, c.type, c.square);
    const unsafe = res.chess.isAttacked(c.square, enemy) ? 1 : 0;
    const st = evaluate(res.chess, level) * (player === "w" ? 1 : -1) - unsafe * 60;
    return { ...c, fen: res.fen, st };
  }).sort((a, b) => b.st - a.st);
  if (difficulty === "medium") return ranked[0];
  const top = ranked.slice(0, difficulty === "advanced" ? 20 : 14);
  const cfg = choiceConfig(difficulty, 1200 / top.length);
  let best = top[0];
  let bestScore = -INF;
  for (const c of top) {
    const s = -searchScore(c.fen, null, cfg);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}
function handleAIRequest(req) {
  switch (req.op) {
    case "move":
      return getAIMove(req.state, req.difficulty);
    case "choice":
      return chooseCardChoice(req.state, req.card, req.difficulty);
    case "placement":
      return choosePlacement(req.state, req.difficulty);
  }
}

// src/chess-uno-hybrid-game/src/engine/aiClient.ts
var worker = null;
var nextId = 1;
var pending = /* @__PURE__ */ new Map();
function ensureWorker() {
  if (worker) return worker;
  try {
    const w = new __InlineWorker();
    worker = w;
    w.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.error) p.reject(new Error(e.data.error));
      else p.resolve(e.data.result);
    };
    w.onerror = () => {
      const inflight = [...pending.values()];
      pending.clear();
      worker?.terminate();
      worker = null;
      for (const p of inflight) {
        try {
          p.resolve(handleAIRequest(p.req));
        } catch (err) {
          p.reject(err);
        }
      }
    };
  } catch {
    worker = null;
  }
  return worker;
}
function askAI(req) {
  const w = ensureWorker();
  if (!w) return Promise.resolve(handleAIRequest(req));
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, req });
    w.postMessage({ id, req });
  });
}
function disposeAI() {
  worker?.terminate();
  worker = null;
  pending.clear();
}

// src/chess-uno-hybrid-game/src/ui/sound.ts
var ctx = null;
var enabled = true;
function setSoundEnabled(v) {
  enabled = v;
}
function ac() {
  try {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
function tone(freq, dur, type, vol, delay = 0, slideTo) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(1e-4, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(1e-4, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}
function noise(dur, vol, from, to, delay = 0) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(1e-4, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(1e-4, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}
function play(name) {
  if (!enabled) return;
  switch (name) {
    case "move":
      tone(520, 0.07, "triangle", 0.12, 0, 380);
      break;
    case "capture":
      tone(110, 0.22, "sine", 0.4, 0, 55);
      noise(0.08, 0.15, 1800, 600);
      break;
    case "card":
      noise(0.28, 0.18, 400, 3200);
      break;
    case "chime":
      tone(784, 0.5, "sine", 0.14);
      tone(1175, 0.6, "sine", 0.1, 0.09);
      tone(1568, 0.7, "sine", 0.07, 0.18);
      break;
    case "check":
      tone(440, 0.15, "square", 0.06);
      tone(330, 0.25, "square", 0.06, 0.12);
      break;
    case "fizzle":
      tone(300, 0.3, "sawtooth", 0.05, 0, 90);
      break;
    case "win":
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, "triangle", 0.12, i * 0.12));
      break;
    case "lose":
      [392, 330, 262].forEach((f, i) => tone(f, 0.45, "triangle", 0.1, i * 0.18));
      break;
    case "reserve":
      tone(988, 0.35, "sine", 0.09);
      tone(1319, 0.45, "sine", 0.07, 0.07);
      break;
    case "drop":
      tone(330, 0.12, "triangle", 0.12, 0, 520);
      tone(1175, 0.3, "sine", 0.06, 0.08);
      break;
    case "turn":
      tone(587, 0.16, "sine", 0.1);
      tone(880, 0.22, "sine", 0.09, 0.1);
      break;
  }
}
function unlockAudio() {
  ac();
}

// src/chess-uno-hybrid-game/src/ui/useGameController.ts
var KEY = "checkdraw.save.v1";
var isValidGame = (g) => !!g && typeof g.fen === "string" && Array.isArray(g.deck);
var reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
var defaultSettings = () => ({
  difficulty: "medium",
  reverseMode: "rotate",
  hardMode: false,
  animations: !reducedMotion(),
  sound: true,
  colorblind: false,
  playerColor: "w",
  variant: "classic",
  threeCheck: true,
  monoDraftMode: "independent",
  monoDraft: { ...PRESETS.standard.draft },
  monoPreset: "standard",
  rushTarget: 10
});
function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s.settings) return null;
    const normVariant = (v) => v === "royalDeck" ? "royal" : v === "monoDeck" ? "mono" : v === "rushDeck" ? "rush" : v;
    if (s.settings) s.settings.variant = normVariant(s.settings.variant);
    if (s.game && isValidGame(s.game)) s.game.variant = normVariant(s.game.variant);
    if (!s.game || !isValidGame(s.game)) s.game = null;
    s.past = Array.isArray(s.past) ? s.past.filter(isValidGame) : [];
    s.future = Array.isArray(s.future) ? s.future.filter(isValidGame) : [];
    for (const g of [...s.past, ...s.future]) g.variant = normVariant(g.variant);
    const fixCrazy = (g) => {
      if (g.variant === "crazyhouse" && !g.crazy) g.crazy = createCrazyState(g.fen);
    };
    if (s.game) fixCrazy(s.game);
    [...s.past, ...s.future].forEach(fixCrazy);
    const fixProg = (g) => {
      if (g.variant === "progressive" && !g.prog) {
        g.prog = createProgState(g.fen, {
          submode: s.settings?.progSubmode ?? "marseillais",
          passingThrough: s.settings?.progPassingThrough ?? true,
          captureKing: s.settings?.progCaptureKing ?? false
        });
      }
    };
    if (s.game) fixProg(s.game);
    [...s.past, ...s.future].forEach(fixProg);
    const fixRacing = (g) => {
      if (g.variant === "racing" && !g.racing) g.racing = createRacingState(g.fen);
    };
    if (s.game) fixRacing(s.game);
    [...s.past, ...s.future].forEach(fixRacing);
    return s;
  } catch {
    return null;
  }
}
function useGameController() {
  const saved = useMemo(loadSave, []);
  const [settings, setSettings] = useState(() => ({ ...defaultSettings(), ...saved?.settings ?? {} }));
  const [game, setGame] = useState(saved?.game ?? null);
  const [screen, setScreen] = useState(saved?.game ? "game" : "start");
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [awaitingDraw, setAwaitingDraw] = useState(false);
  const [past, setPast] = useState(saved?.past ?? []);
  const [future, setFuture] = useState(saved?.future ?? []);
  const [cardView, setCardView] = useState(null);
  const [prompt, setPrompt] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [pulseSq, setPulseSq] = useState([]);
  const [deckPulse, setDeckPulse] = useState(false);
  const [shake, setShake] = useState(false);
  const [selected, setSelected] = useState(null);
  const [promo, setPromo] = useState(null);
  const [dropPiece, setDropPiece] = useState(null);
  const [fogFeed, setFogFeed] = useState([]);
  const [lastSeenEnemies, setLastSeenEnemies] = useState(/* @__PURE__ */ new Map());
  const fogPrevRef = useRef(null);
  const fogIdRef = useRef(0);
  const [placeType, setPlaceType] = useState(null);
  const [placeSq, setPlaceSq] = useState(null);
  const gameRef = useRef(game);
  const settingsRef = useRef(settings);
  const runRef = useRef(0);
  const timers = useRef(/* @__PURE__ */ new Set());
  const toastId = useRef(0);
  const promptRef = useRef(null);
  promptRef.current = prompt;
  const pastRef = useRef(past);
  pastRef.current = past;
  const futureRef = useRef(future);
  futureRef.current = future;
  const awaitingDrawRef = useRef(false);
  awaitingDrawRef.current = awaitingDraw;
  const drawWaitRef = useRef(null);
  const commit = useCallback((g) => {
    gameRef.current = g;
    setGame(g);
  }, []);
  const sleep = useCallback(
    (ms) => new Promise((res) => {
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        res();
      }, ms);
      timers.current.add(id);
    }),
    []
  );
  const tm = (ms) => settingsRef.current.animations ? ms : Math.round(ms * 0.25);
  const toast = useCallback((text, kind = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    const tid = window.setTimeout(() => {
      timers.current.delete(tid);
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 2800);
    timers.current.add(tid);
  }, []);
  const cancelAll = useCallback(() => {
    runRef.current++;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.clear();
    const dw = drawWaitRef.current;
    drawWaitRef.current = null;
    dw?.resolve();
    const pr = promptRef.current;
    if (pr && pr.kind !== "swap") pr.resolve({});
    setToasts([]);
    setBusy(false);
    setThinking(false);
    setAwaitingDraw(false);
    setCardView(null);
    setPrompt(null);
    setPulseSq([]);
    setDeckPulse(false);
  }, []);
  const afterMoveFx = (prev, next) => {
    const capt = next.captured.w.length + next.captured.b.length > prev.captured.w.length + prev.captured.b.length;
    play(capt ? "capture" : "move");
    if (capt && isCrazy(next)) play("reserve");
    if (capt && settingsRef.current.animations) {
      setShake(true);
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setShake(false);
      }, 260);
      timers.current.add(id);
    }
  };
  const processDraw = async (token) => {
    const alive = () => runRef.current === token;
    let g = gameRef.current;
    const human = humanColorOf(settingsRef.current.playerColor, g);
    const drawer = g.drawer;
    const mine = drawer === human;
    if (mine && !g.drawn) {
      setAwaitingDraw(true);
      await new Promise((resolve) => {
        drawWaitRef.current = { resolve };
      });
      drawWaitRef.current = null;
      setAwaitingDraw(false);
      if (!alive()) return;
      g = gameRef.current;
    }
    if (!g.drawn) {
      g = drawCard(g);
      commit(g);
    }
    const card = g.drawn;
    const spec = CARD_SPECS[card.kind];
    setDeckPulse(true);
    play("card");
    setCardView({ card, phase: "enter" });
    await sleep(tm(650));
    setDeckPulse(false);
    setCardView({ card, phase: "flip" });
    await sleep(tm(700));
    if (!alive()) return;
    setCardView({ card, phase: "show", caption: `${mine ? "You" : "AI"} drew ${cardName(card)}` });
    if (spec.tier !== "number") play("chime");
    await sleep(tm(1200));
    if (!alive()) return;
    if (g.drawnNullified) {
      setCardView({ card, phase: "show", stamp: "NULLIFIED", nullified: true, fizzled: true, caption: "Skip nullifies this card" });
      play("fizzle");
      toast(`${mine ? "Your" : "AI's"} ${cardName(card)} was nullified by Skip`, "fizzle");
      await sleep(tm(1300));
      if (!alive()) return;
      g = finishNullified(g);
      commit(g);
      setCardView((v) => v ? { ...v, phase: "exit" } : v);
      await sleep(tm(550));
      setCardView(null);
      return;
    }
    let res = resolveCard(g, card);
    let cardGone = false;
    while (res.status === "needsChoice" || res.status === "invalid") {
      let choice;
      const kind = res.choice ?? "swap";
      if (mine) {
        if (kind === "swap") {
          if (!cardGone) {
            setCardView((v) => v ? { ...v, phase: "exit" } : v);
            await sleep(tm(550));
            setCardView(null);
            cardGone = true;
          }
        }
        choice = await new Promise((resolve) => {
          setPrompt(kind === "swap" ? { kind: "swap", first: null, second: null, resolve } : { kind: kind === "pieceType" ? "wild" : "color", resolve });
        });
      } else {
        setThinking(true);
        const t0 = Date.now();
        choice = await askAI({ op: "choice", state: g, difficulty: settingsRef.current.difficulty, card });
        const wait = 500 - (Date.now() - t0);
        if (wait > 0) await sleep(wait);
        setThinking(false);
      }
      if (!alive()) return;
      res = resolveCard(g, card, choice);
    }
    const fizz = res.status === "fizzled";
    const who = mine ? "You" : "AI";
    if (res.status === "redraw") {
      toast(`${who}: Redraw \u2014 drawing again`, "info");
      commit(res.state);
      setCardView((v) => v ? { ...v, phase: "exit" } : v);
      await sleep(tm(550));
      setCardView(null);
      return;
    }
    if (res.swap) {
      const { a, b } = res.swap;
      if (!cardGone) {
        setCardView((v) => v ? { ...v, caption: res.message } : v);
        await sleep(tm(1e3));
        setCardView((v) => v ? { ...v, phase: "exit" } : v);
        await sleep(tm(550));
        setCardView(null);
      }
      toast(`${who}: ${res.message}`, mine ? "info" : "ai");
      setPulseSq([a, b]);
      await sleep(tm(750));
      if (!alive()) return;
      play("card");
      commit(res.state);
      await sleep(tm(900));
      setPulseSq([]);
    } else {
      setCardView({
        card,
        phase: fizz ? "fizzle" : "show",
        fizzled: fizz,
        stamp: card.kind === "skip" && !fizz ? "SKIP" : void 0,
        caption: fizz ? `Fizzled \u2014 ${res.message}` : res.message
      });
      if (fizz) {
        play("fizzle");
        toast(`Fizzled \u2014 ${res.message}`, "fizzle");
      } else if (!mine) toast(`AI played ${cardName(card)}: ${res.message}`, "ai");
      else toast(res.message, "info");
      await sleep(tm(fizz ? 1300 : 1500));
      if (!alive()) return;
      commit(res.state);
      setCardView((v) => v ? { ...v, phase: "exit" } : v);
      await sleep(tm(550));
      setCardView(null);
      if (res.state.reverseCount !== g.reverseCount) {
        play("card");
        if (res.state.reverseMode === "rotate") {
          const now = humanColorOf(settingsRef.current.playerColor, res.state);
          toast(`Sides swapped \u2014 you now control the ${now === "w" ? "White" : "Black"} pieces`, "info");
        }
        await sleep(tm(900));
      }
    }
    const top = res.state.log[0];
    if (top && !top.card && top.fizzled) toast(top.text, "fizzle");
  };
  const aiTurn = async (token) => {
    const alive = () => runRef.current === token;
    const g = gameRef.current;
    const diff = settingsRef.current.difficulty;
    setThinking(true);
    const t0 = Date.now();
    if (g.mode === "placement") {
      const p = await askAI({ op: "placement", state: g, difficulty: diff });
      const wait = 600 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      const ng = applyPlacement(g, p.type, p.square);
      if (!ng) throw new Error("AI produced an illegal placement");
      toast(`AI added a ${PIECE_NAMES[p.type]} on ${p.square}`, "ai");
      play("chime");
      commit(ng);
      await sleep(tm(500));
    } else if (isProg(g)) {
      const seq = await askAI({ op: "move", state: g, difficulty: diff });
      const wait = 550 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      if (!Array.isArray(seq) || !seq.length) throw new Error("AI produced no moves");
      let cur = g;
      for (let i = 0; i < seq.length; i++) {
        const ng = applyMove(cur, seq[i]);
        if (!ng) throw new Error("AI produced an illegal move");
        afterMoveFx(cur, ng);
        cur = ng;
        commit(cur);
        if (cur.result) break;
        if (i < seq.length - 1) await sleep(tm(420));
        if (!alive()) return;
      }
      const summary = cur.prog?.lastTurnSummary;
      if (!cur.result && summary && summary.color !== humanColorOf(settingsRef.current.playerColor, cur)) {
        toast(`AI: ${summary.moves.join(", ")}`, "ai");
        play("turn");
      }
      await sleep(tm(450));
    } else {
      const mv = await askAI({ op: "move", state: g, difficulty: diff });
      const wait = 550 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      const ng = "drop" in mv ? applyDrop(g, mv) : applyMove(g, mv);
      if (!ng) throw new Error("AI produced an illegal move");
      if ("drop" in mv) {
        play("drop");
        toast(`AI dropped a ${PIECE_NAMES[mv.drop]} on ${mv.to}`, "ai");
      } else {
        afterMoveFx(g, ng);
      }
      commit(ng);
      await sleep(tm(450));
    }
  };
  const drive = useCallback(async () => {
    const token = ++runRef.current;
    const alive = () => runRef.current === token;
    setBusy(true);
    try {
      while (alive()) {
        const g = gameRef.current;
        if (!g || g.result || g.mode === "over") break;
        if (g.mode === "draw") {
          await processDraw(token);
          continue;
        }
        if (turnOf(g.fen) === humanColorOf(settingsRef.current.playerColor, g)) break;
        await aiTurn(token);
      }
    } catch (e) {
      console.error(e);
      toast("Something went wrong; please restart the game.", "fizzle");
    } finally {
      if (alive()) {
        setBusy(false);
        setThinking(false);
      }
    }
  }, []);
  useEffect(() => {
    settingsRef.current = settings;
    setSoundEnabled(settings.sound);
  }, [settings]);
  useEffect(() => {
    if (gameRef.current && screen === "game") void drive();
    return () => {
      cancelAll();
      disposeAI();
    };
  }, []);
  useEffect(() => {
    try {
      if (game && screen === "game") localStorage.setItem(KEY, JSON.stringify({ settings, game, past, future }));
      else localStorage.setItem(KEY, JSON.stringify({ settings, game: null, past: [], future: [] }));
    } catch {
    }
  }, [game, settings, screen, past, future]);
  const fen = game?.fen;
  const result = game?.result;
  useEffect(() => {
    setSelected(null);
    setPromo(null);
    setDropPiece(null);
    setPlaceType(null);
    setPlaceSq(null);
    if (fen && !result && game && isProg(game) && game.prog) {
      const human = humanColorOf(settingsRef.current.playerColor, game);
      if (turnOf(game.fen) === human && game.prog.movesMadeThisTurn === 0 && isKingInCheck(game.fen, human)) {
        toast(`Check! Resolve it this turn (${game.prog.movesRemaining} move${game.prog.movesRemaining === 1 ? "" : "s"}).`, "check");
        play("check");
      }
    } else if (fen && !result && game && isRacing(game)) {
    } else if (fen && !result && game && sideInCheck(game)) {
      toast("Check!", "check");
      play("check");
    }
  }, [fen]);
  useEffect(() => {
    if (!game || !isFog(game)) {
      fogPrevRef.current = null;
      return;
    }
    const human = humanColorOf(settingsRef.current.playerColor, game);
    const opp = other(human);
    const enemiesNow = new Map(visibleEnemyPieces(game, human).map((e) => [e.square, e.piece]));
    const prev = fogPrevRef.current;
    fogPrevRef.current = {
      fen: game.fen,
      historyLen: game.history.length,
      enemies: enemiesNow,
      capHuman: game.captured[human].length,
      capOpp: game.captured[opp].length
    };
    if (!prev) {
      setLastSeenEnemies(/* @__PURE__ */ new Map());
      return;
    }
    if (prev.fen === game.fen) return;
    if (game.history.length < prev.historyLen) {
      setFogFeed([]);
      setLastSeenEnemies(/* @__PURE__ */ new Map());
      return;
    }
    const events = [];
    const push = (text, tone2) => events.push({ id: ++fogIdRef.current, text, tone: tone2 });
    const last = game.history[game.history.length - 1];
    if (game.captured[human].length > prev.capHuman && last && last.color !== human) {
      const t = game.captured[human][game.captured[human].length - 1];
      if (t === "k") push(`Your king was captured on ${last.to}!`, "bad");
      else push(`Your ${PIECE_NAMES[t]} on ${last.to} was captured.`, "bad");
    }
    if (game.captured[opp].length > prev.capOpp && last && last.color === human) {
      const t = game.captured[opp][game.captured[opp].length - 1];
      if (t === "k") push(`You captured the enemy king on ${last.to}!`, "good");
      else push(`You captured a ${PIECE_NAMES[t]} on ${last.to}.`, "good");
    }
    if (game.result?.via !== "king-capture") {
      for (const [sq, pt] of enemiesNow) {
        const before = prev.enemies.get(sq);
        if (before !== pt) {
          if (before) push(`Enemy piece on ${sq} disappeared.`, "info");
          push(`Enemy piece appeared on ${sq}.`, "info");
        }
      }
      for (const sq of prev.enemies.keys()) {
        if (!enemiesNow.has(sq)) push(`Enemy piece on ${sq} disappeared.`, "info");
      }
    }
    setLastSeenEnemies((prevMap) => {
      const m = new Map(prevMap);
      for (const sq of enemiesNow.keys()) m.delete(sq);
      for (const [sq, pt] of prev.enemies) if (!enemiesNow.has(sq)) m.set(sq, pt);
      return m;
    });
    if (events.length) setFogFeed((f) => [...f, ...events].slice(-8));
  }, [game]);
  useEffect(() => {
    if (!result) return;
    if (result.type === "checkmate" || result.type === "queen-capture" || result.type === "three-check") play(result.winner === humanColorOf(settingsRef.current.playerColor, gameRef.current) ? "win" : "lose");
  }, [result]);
  const updateSettings = (p) => setSettings((s) => ({ ...s, ...p }));
  const startGame = (s, colorChoice) => {
    unlockAudio();
    cancelAll();
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
    const playerColor = colorChoice === "auto" ? Math.random() < 0.5 ? "w" : "b" : colorChoice;
    const ns = { ...s, playerColor };
    settingsRef.current = ns;
    setSettings(ns);
    const monoVariant = ns.variant === "mono" || ns.variant === "monoDeck";
    let monoDrafts;
    if (monoVariant) {
      const hd = ns.monoDraft ?? { ...PRESETS.standard.draft };
      const aiColor = playerColor === "w" ? "b" : "w";
      const mode = ns.monoDraftMode ?? "independent";
      const ad = mode === "mirror" ? mirrorDraft(hd) : draftAI(ns.difficulty, hd, aiColor);
      monoDrafts = playerColor === "w" ? { w: hd, b: ad } : { w: ad, b: hd };
    }
    commit(createGame(ns.reverseMode, Math.random, void 0, ns.variant ?? "classic", ns.threeCheck ?? true, monoDrafts, ns.rushTarget ?? 10, {
      submode: ns.progSubmode ?? "marseillais",
      passingThrough: ns.progPassingThrough ?? true,
      captureKing: ns.progCaptureKing ?? false
    }));
    setScreen("game");
    void drive();
  };
  const quit = () => {
    cancelAll();
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
    commit(null);
    setScreen("start");
  };
  const humanColor = humanColorOf(settings.playerColor, game);
  const humanTurn = !!game && !game.result && !busy && !prompt && turnOf(game.fen) === humanColor;
  const legal = useMemo(() => {
    if (!game || !humanTurn || game.mode !== "move") return [];
    if (isFog(game)) {
      return fogLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: "",
        flags: "",
        isCapture: () => !!m.captured
      }));
    }
    if (isProg(game)) {
      return progLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: "",
        flags: m.castling ?? "",
        isCapture: () => !!m.captured
      }));
    }
    if (isRacing(game)) {
      return racingLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: "",
        flags: "",
        isCapture: () => !!m.captured
      }));
    }
    return getLegalMoves(game);
  }, [game, humanTurn]);
  const dropInfo = useMemo(() => {
    const empty = { legal: /* @__PURE__ */ new Set(), illegal: /* @__PURE__ */ new Set() };
    if (!game || !humanTurn || !dropPiece || !isCrazy(game)) return empty;
    const me = humanColorOf(settings.playerColor, game);
    const legal2 = new Set(generateDropMoves(game, me).filter((d) => d.piece === dropPiece).map((d) => d.to));
    const illegal = new Set(emptySquares(game.fen).filter((sq) => !legal2.has(sq)));
    return { legal: legal2, illegal };
  }, [game, humanTurn, dropPiece, settings.playerColor]);
  const placeOpts = useMemo(() => {
    if (!game || !humanTurn || game.mode !== "placement") return [];
    const player = turnOf(game.fen);
    return placementOptions(game.fen, player, game.pending[player], game);
  }, [game, humanTurn]);
  const pushHistory = (snapshot) => {
    const np = [...pastRef.current, snapshot];
    pastRef.current = np;
    setPast(np);
    futureRef.current = [];
    setFuture([]);
  };
  const canUndo = past.length > 0 && !thinking && !prompt && (!busy || awaitingDraw);
  const canRedo = future.length > 0 && !thinking && !prompt && !busy;
  const undo = () => {
    if (thinking || prompt || busy && !awaitingDraw) return;
    const stack = pastRef.current;
    const cur = gameRef.current;
    if (!cur || !stack.length) return;
    const target = stack[stack.length - 1];
    cancelAll();
    const np = stack.slice(0, -1);
    const nf = [...futureRef.current, cur];
    pastRef.current = np;
    setPast(np);
    futureRef.current = nf;
    setFuture(nf);
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
    setPlaceType(null);
    setPlaceSq(null);
    commit(target);
    toast("Undone \u2014 back to your previous turn", "info");
    if (target.mode === "draw" || !target.result && turnOf(target.fen) !== humanColorOf(settingsRef.current.playerColor, target)) void drive();
  };
  const redo = () => {
    if (busy || thinking || prompt) return;
    const stack = futureRef.current;
    const cur = gameRef.current;
    if (!cur || !stack.length) return;
    const target = stack[stack.length - 1];
    cancelAll();
    const nf = stack.slice(0, -1);
    const np = [...pastRef.current, cur];
    futureRef.current = nf;
    setFuture(nf);
    pastRef.current = np;
    setPast(np);
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
    setPlaceType(null);
    setPlaceSq(null);
    commit(target);
    toast("Redone", "info");
    if (target.mode === "draw" || !target.result && turnOf(target.fen) !== humanColorOf(settingsRef.current.playerColor, target)) void drive();
  };
  const undoRef = useRef(undo);
  undoRef.current = undo;
  const redoRef = useRef(redo);
  redoRef.current = redo;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setDropPiece(null);
        setSelected(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undoRef.current();
      } else if (k === "z" && e.shiftKey || k === "y") {
        e.preventDefault();
        redoRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const clickDraw = useCallback(() => {
    const w = drawWaitRef.current;
    if (!w) return;
    drawWaitRef.current = null;
    setAwaitingDraw(false);
    w.resolve();
  }, []);
  const doMove = (m) => {
    const g = gameRef.current;
    if (!g) return;
    const ng = applyMove(g, m);
    if (!ng) return;
    const progFirstSingle = isProg(g) && g.prog ? g.prog.movesRemaining >= g.prog.turnN : true;
    if (progFirstSingle) pushHistory(g);
    afterMoveFx(g, ng);
    commit(ng);
    if (isProg(ng) && ng.prog && g.prog && ng.prog.turnIndex !== g.prog.turnIndex && !ng.result) {
      play("turn");
      const summary = ng.prog.lastTurnSummary;
      toast(summary ? `${summary.color === "w" ? "White" : "Black"}: ${summary.moves.join(", ")} \u2014 turn complete` : "Turn complete", "info");
    }
    void drive();
  };
  const doDrop = (d) => {
    const g = gameRef.current;
    if (!g) return;
    const ng = applyDrop(g, d);
    if (!ng) {
      toast("Illegal drop", "fizzle");
      return;
    }
    pushHistory(g);
    setDropPiece(null);
    setSelected(null);
    play("drop");
    toast(`You dropped a ${PIECE_NAMES[d.drop]} on ${d.to}`, "good");
    commit(ng);
    void drive();
  };
  const selectReservePiece = (t) => {
    if (!humanTurn) return;
    setSelected(null);
    setDropPiece((cur) => cur === t ? null : t);
  };
  const confirmPlacement = () => {
    const g = gameRef.current;
    if (!g || !placeType || !placeSq) return;
    const ng = applyPlacement(g, placeType, placeSq);
    if (!ng) return;
    pushHistory(g);
    play("chime");
    toast(`You added a ${PIECE_NAMES[placeType]} on ${placeSq}`, "good");
    commit(ng);
    void drive();
  };
  const swapPartnerSet = useMemo(() => {
    if (!game || prompt?.kind !== "swap" || !prompt.first || prompt.second) return /* @__PURE__ */ new Set();
    return new Set(swapPartners(game.fen, prompt.first, humanColor, game));
  }, [game?.fen, prompt]);
  const swapClick = (sq) => {
    const g = gameRef.current;
    const p = promptRef.current;
    if (!g || !p || p.kind !== "swap" || p.second) return;
    const me = humanColorOf(settingsRef.current.playerColor, g);
    const { grid } = parseFen(g.fen);
    if (!pieceAt(grid, sq)) {
      toast("Click a piece to swap", "info");
      return;
    }
    if (!p.first || sq === p.first) {
      if (sq === p.first) {
        setPrompt({ ...p, first: null });
        return;
      }
      if (swapPartners(g.fen, sq, me, g).length === 0) {
        toast("That piece has no legal swap partner", "fizzle");
        return;
      }
      setPrompt({ ...p, first: sq });
      return;
    }
    if (swapResult(g.fen, p.first, sq, me, g)) {
      const first = p.first;
      setPrompt({ ...p, second: sq });
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setPrompt(null);
        p.resolve({ swap: [first, sq] });
      }, tm(550));
      timers.current.add(id);
    } else if (swapPartners(g.fen, sq, me, g).length > 0) {
      setPrompt({ ...p, first: sq });
    } else {
      toast("Illegal swap: your king would be in check, or it would be checkmate", "fizzle");
    }
  };
  const answerPrompt = (c) => {
    const p = promptRef.current;
    if (!p || p.kind === "swap") return;
    setPrompt(null);
    p.resolve(c);
  };
  const onSquareClick = (sq) => {
    const g = gameRef.current;
    if (!g) return;
    if (prompt?.kind === "swap") return swapClick(sq);
    if (!humanTurn) return;
    if (g.mode === "placement") {
      if (placeType && placeOpts.find((o) => o.type === placeType)?.squares.includes(sq)) setPlaceSq(sq);
      return;
    }
    if (g.mode !== "move") return;
    if (dropPiece && isCrazy(g)) {
      if (dropInfo.legal.has(sq)) {
        doDrop({ drop: dropPiece, to: sq });
        return;
      }
      const { grid } = parseFen(g.fen);
      if (!pieceAt(grid, sq)) toast("That square is not a legal drop", "fizzle");
      return;
    }
    if (selected) {
      const mv = legal.filter((m) => m.from === selected && m.to === sq);
      if (mv.length) {
        if (mv[0].promotion) setPromo({ from: selected, to: sq });
        else doMove({ from: selected, to: sq });
        return;
      }
    }
    if (legal.some((m) => m.from === sq)) setSelected(selected === sq ? null : sq);
    else {
      const { grid } = parseFen(g.fen);
      const pc = pieceAt(grid, sq);
      if (pc && pc.color === humanColorOf(settings.playerColor, g) && g.constraint) toast("That piece cannot move under the active card", "fizzle");
      setSelected(null);
    }
  };
  const pulse = useMemo(() => {
    const s = new Set(pulseSq);
    if (prompt?.kind === "swap") {
      if (prompt.first) s.add(prompt.first);
      if (prompt.second) s.add(prompt.second);
    }
    return s;
  }, [pulseSq, prompt]);
  return {
    settings,
    updateSettings,
    game,
    screen,
    busy,
    thinking,
    cardView,
    prompt,
    toasts,
    deckPulse,
    shake,
    pulse,
    selected,
    promo,
    setPromo,
    placeType,
    setPlaceType: (t) => {
      setPlaceType(t);
      setPlaceSq(null);
    },
    placeSq,
    setPlaceSq,
    placeOpts,
    legal,
    humanTurn,
    dropPiece,
    dropInfo,
    fogFeed,
    lastSeenEnemies,
    selectReservePiece,
    doDrop,
    swapPartnerSet,
    humanColor,
    awaitingDraw,
    clickDraw,
    canUndo,
    canRedo,
    undo,
    redo,
    startGame,
    quit,
    doMove,
    confirmPlacement,
    answerPrompt,
    onSquareClick,
    other
  };
}

// src/chess-uno-hybrid-game/src/ui/Board.tsx
import { useEffect as useEffect2, useRef as useRef2, useState as useState2 } from "https://esm.sh/react@19.2.6";
import clsx from "https://esm.sh/clsx@2.1.1";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wK.svg
var wK_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgdmlld0JveD0iMCAwIDQ1IDQ1Ij48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2Utd2lkdGg9IjEuNSI+PHBhdGggc3Ryb2tlLWxpbmVqb2luPSJtaXRlciIgZD0iTTIyLjUgMTEuNjNWNk0yMCA4aDUiLz48cGF0aCBmaWxsPSIjZmZmIiBzdHJva2UtbGluZWNhcD0iYnV0dCIgc3Ryb2tlLWxpbmVqb2luPSJtaXRlciIgZD0iTTIyLjUgMjVzNC41LTcuNSAzLTEwLjVjMCAwLTEtMi41LTMtMi41cy0zIDIuNS0zIDIuNWMtMS41IDMgMyAxMC41IDMgMTAuNSIvPjxwYXRoIGZpbGw9IiNmZmYiIGQ9Ik0xMS41IDM3YzUuNSAzLjUgMTUuNSAzLjUgMjEgMHYtN3M5LTQuNSA2LTEwLjVjLTQtNi41LTEzLjUtMy41LTE2IDRWMjd2LTMuNWMtMy41LTcuNS0xMy0xMC41LTE2LTQtMyA2IDUgMTAgNSAxMHoiLz48cGF0aCBkPSJNMTEuNSAzMGM1LjUtMyAxNS41LTMgMjEgMG0tMjEgMy41YzUuNS0zIDE1LjUtMyAyMSAwbS0yMSAzLjVjNS41LTMgMTUuNS0zIDIxIDAiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wQ.svg
var wQ_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9IiNmZmYiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBkPSJNOCAxMmEyIDIgMCAxIDEtNCAwIDIgMiAwIDEgMSA0IDBtMTYuNS00LjVhMiAyIDAgMSAxLTQgMCAyIDIgMCAxIDEgNCAwTTQxIDEyYTIgMiAwIDEgMS00IDAgMiAyIDAgMSAxIDQgME0xNiA4LjVhMiAyIDAgMSAxLTQgMCAyIDIgMCAxIDEgNCAwTTMzIDlhMiAyIDAgMSAxLTQgMCAyIDIgMCAxIDEgNCAwIi8+PHBhdGggc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiIGQ9Ik05IDI2YzguNS0xLjUgMjEtMS41IDI3IDBsMi0xMi03IDExVjExbC01LjUgMTMuNS0zLTE1LTMgMTUtNS41LTE0VjI1TDcgMTR6Ii8+PHBhdGggc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiIGQ9Ik05IDI2YzAgMiAxLjUgMiAyLjUgNCAxIDEuNSAxIDEgLjUgMy41LTEuNSAxLTEuNSAyLjUtMS41IDIuNS0xLjUgMS41LjUgMi41LjUgMi41IDYuNSAxIDE2LjUgMSAyMyAwIDAgMCAxLjUtMSAwLTIuNSAwIDAgLjUtMS41LTEtMi41LS41LTIuNS0uNS0yIC41LTMuNSAxLTIgMi41LTIgMi41LTQtOC41LTEuNS0xOC41LTEuNS0yNyAweiIvPjxwYXRoIGZpbGw9Im5vbmUiIGQ9Ik0xMS41IDMwYzMuNS0xIDE4LjUtMSAyMiAwTTEyIDMzLjVjNi0xIDE1LTEgMjEgMCIvPjwvZz48L3N2Zz4=";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wR.svg
var wR_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9IiNmZmYiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBzdHJva2UtbGluZWNhcD0iYnV0dCIgZD0iTTkgMzloMjd2LTNIOXptMy0zdi00aDIxdjR6bS0xLTIyVjloNHYyaDVWOWg1djJoNVY5aDR2NSIvPjxwYXRoIGQ9Im0zNCAxNC0zIDNIMTRsLTMtMyIvPjxwYXRoIHN0cm9rZS1saW5lY2FwPSJidXR0IiBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMzEgMTd2MTIuNUgxNFYxNyIvPjxwYXRoIGQ9Im0zMSAyOS41IDEuNSAyLjVoLTIwbDEuNS0yLjUiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMTEgMTRoMjMiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wB.svg
var wB_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9Im5vbmUiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48ZyBmaWxsPSIjZmZmIiBzdHJva2UtbGluZWNhcD0iYnV0dCI+PHBhdGggZD0iTTkgMzZjMy4zOS0uOTcgMTAuMTEuNDMgMTMuNS0yIDMuMzkgMi40MyAxMC4xMSAxLjAzIDEzLjUgMiAwIDAgMS42NS41NCAzIDItLjY4Ljk3LTEuNjUuOTktMyAuNS0zLjM5LS45Ny0xMC4xMS40Ni0xMy41LTEtMy4zOSAxLjQ2LTEwLjExLjAzLTEzLjUgMS0xLjM1LjQ5LTIuMzIuNDctMy0uNSAxLjM1LTEuOTQgMy0yIDMtMnoiLz48cGF0aCBkPSJNMTUgMzJjMi41IDIuNSAxMi41IDIuNSAxNSAwIC41LTEuNSAwLTIgMC0yIDAtMi41LTIuNS00LTIuNS00IDUuNS0xLjUgNi0xMS41LTUtMTUuNS0xMSA0LTEwLjUgMTQtNSAxNS41IDAgMC0yLjUgMS41LTIuNSA0IDAgMC0uNS41IDAgMnoiLz48cGF0aCBkPSJNMjUgOGEyLjUgMi41IDAgMSAxLTUgMCAyLjUgMi41IDAgMSAxIDUgMHoiLz48L2c+PHBhdGggc3Ryb2tlLWxpbmVqb2luPSJtaXRlciIgZD0iTTE3LjUgMjZoMTBNMTUgMzBoMTVtLTcuNS0xNC41djVNMjAgMThoNSIvPjwvZz48L3N2Zz4=";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wN.svg
var wN_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9Im5vbmUiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBmaWxsPSIjZmZmIiBkPSJNMjIgMTBjMTAuNSAxIDE2LjUgOCAxNiAyOUgxNWMwLTkgMTAtNi41IDgtMjEiLz48cGF0aCBmaWxsPSIjZmZmIiBkPSJNMjQgMThjLjM4IDIuOTEtNS41NSA3LjM3LTggOS0zIDItMi44MiA0LjM0LTUgNC0xLjA0Mi0uOTQgMS40MS0zLjA0IDAtMy0xIDAgLjE5IDEuMjMtMSAyLTEgMC00LjAwMyAxLTQtNCAwLTIgNi0xMiA2LTEyczEuODktMS45IDItMy41Yy0uNzMtLjk5NC0uNS0yLS41LTMgMS0xIDMgMi41IDMgMi41aDJzLjc4LTEuOTkyIDIuNS0zYzEgMCAxIDMgMSAzIi8+PHBhdGggZmlsbD0iIzAwMCIgZD0iTTkuNSAyNS41YS41LjUgMCAxIDEtMSAwIC41LjUgMCAxIDEgMSAwbTUuNDMzLTkuNzVhLjUgMS41IDMwIDEgMS0uODY2LS41LjUgMS41IDMwIDEgMSAuODY2LjUiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/wP.svg
var wP_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxwYXRoIGZpbGw9IiNmZmYiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2Utd2lkdGg9IjEuNSIgZD0iTTIyLjUgOWMtMi4yMSAwLTQgMS43OS00IDQgMCAuODkuMjkgMS43MS43OCAyLjM4QzE3LjMzIDE2LjUgMTYgMTguNTkgMTYgMjFjMCAyLjAzLjk0IDMuODQgMi40MSA1LjAzLTMgMS4wNi03LjQxIDUuNTUtNy40MSAxMy40N2gyM2MwLTcuOTItNC40MS0xMi40MS03LjQxLTEzLjQ3IDEuNDctMS4xOSAyLjQxLTMgMi40MS01LjAzIDAtMi40MS0xLjMzLTQuNS0zLjI4LTUuNjIuNDktLjY3Ljc4LTEuNDkuNzgtMi4zOCAwLTIuMjEtMS43OS00LTQtNHoiLz48L3N2Zz4=";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bK.svg
var bK_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgdmlld0JveD0iMCAwIDQ1IDQ1Ij48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBzdHJva2Utd2lkdGg9IjEuNSI+PHBhdGggc3Ryb2tlLWxpbmVqb2luPSJtaXRlciIgZD0iTTIyLjUgMTEuNlY2Ii8+PHBhdGggZmlsbD0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiIHN0cm9rZS1saW5lam9pbj0ibWl0ZXIiIGQ9Ik0yMi41IDI1czQuNS03LjUgMy0xMC41YzAgMC0xLTIuNS0zLTIuNXMtMyAyLjUtMyAyLjVjLTEuNSAzIDMgMTAuNSAzIDEwLjUiLz48cGF0aCBmaWxsPSIjMDAwIiBkPSJNMTEuNSAzN2EyMi4zIDIyLjMgMCAwIDAgMjEgMHYtN3M5LTQuNSA2LTEwLjVjLTQtNi41LTEzLjUtMy41LTE2IDRWMjd2LTMuNWMtMy41LTcuNS0xMy0xMC41LTE2LTQtMyA2IDUgMTAgNSAxMHoiLz48cGF0aCBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMjAgOGg1Ii8+PHBhdGggc3Ryb2tlPSIjZWNlY2VjIiBkPSJNMzIgMjkuNXM4LjUtNCA2LTkuN0MzNC4xIDE0IDI1IDE4IDIyLjUgMjQuNnYyLjEtMi4xQzIwIDE4IDkuOSAxNCA3IDE5LjljLTIuNSA1LjYgNC44IDkgNC44IDkiLz48cGF0aCBzdHJva2U9IiNlY2VjZWMiIGQ9Ik0xMS41IDMwYzUuNS0zIDE1LjUtMyAyMSAwbS0yMSAzLjVjNS41LTMgMTUuNS0zIDIxIDBtLTIxIDMuNWM1LjUtMyAxNS41LTMgMjEgMCIvPjwvZz48L3N2Zz4=";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bQ.svg
var bQ_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48ZyBzdHJva2U9Im5vbmUiPjxjaXJjbGUgY3g9IjYiIGN5PSIxMiIgcj0iMi43NSIvPjxjaXJjbGUgY3g9IjE0IiBjeT0iOSIgcj0iMi43NSIvPjxjaXJjbGUgY3g9IjIyLjUiIGN5PSI4IiByPSIyLjc1Ii8+PGNpcmNsZSBjeD0iMzEiIGN5PSI5IiByPSIyLjc1Ii8+PGNpcmNsZSBjeD0iMzkiIGN5PSIxMiIgcj0iMi43NSIvPjwvZz48cGF0aCBzdHJva2UtbGluZWNhcD0iYnV0dCIgZD0iTTkgMjZjOC41LTEuNSAyMS0xLjUgMjcgMGwyLjUtMTIuNUwzMSAyNWwtLjMtMTQuMS01LjIgMTMuNi0zLTE0LjUtMyAxNC41LTUuMi0xMy42TDE0IDI1IDYuNSAxMy41eiIvPjxwYXRoIHN0cm9rZS1saW5lY2FwPSJidXR0IiBkPSJNOSAyNmMwIDIgMS41IDIgMi41IDQgMSAxLjUgMSAxIC41IDMuNS0xLjUgMS0xLjUgMi41LTEuNSAyLjUtMS41IDEuNS41IDIuNS41IDIuNSA2LjUgMSAxNi41IDEgMjMgMCAwIDAgMS41LTEgMC0yLjUgMCAwIC41LTEuNS0xLTIuNS0uNS0yLjUtLjUtMiAuNS0zLjUgMS0yIDIuNS0yIDIuNS00LTguNS0xLjUtMTguNS0xLjUtMjcgMHoiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0iYnV0dCIgZD0iTTExIDM4LjVhMzUgMzUgMSAwIDAgMjMgMCIvPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2VjZWNlYyIgZD0iTTExIDI5YTM1IDM1IDEgMCAxIDIzIDBtLTIxLjUgMi41aDIwbS0yMSAzYTM1IDM1IDEgMCAwIDIyIDBtLTIzIDNhMzUgMzUgMSAwIDAgMjQgMCIvPjwvZz48L3N2Zz4=";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bR.svg
var bR_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBzdHJva2UtbGluZWNhcD0iYnV0dCIgZD0iTTkgMzloMjd2LTNIOXptMy41LTcgMS41LTIuNWgxN2wxLjUgMi41em0tLjUgNHYtNGgyMXY0eiIvPjxwYXRoIHN0cm9rZS1saW5lY2FwPSJidXR0IiBzdHJva2UtbGluZWpvaW49Im1pdGVyIiBkPSJNMTQgMjkuNXYtMTNoMTd2MTN6Ii8+PHBhdGggc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiIGQ9Ik0xNCAxNi41IDExIDE0aDIzbC0zIDIuNXpNMTEgMTRWOWg0djJoNVY5aDV2Mmg1VjloNHY1eiIvPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2VjZWNlYyIgc3Ryb2tlLWxpbmVqb2luPSJtaXRlciIgc3Ryb2tlLXdpZHRoPSIxIiBkPSJNMTIgMzUuNWgyMW0tMjAtNGgxOW0tMTgtMmgxN20tMTctMTNoMTdNMTEgMTRoMjMiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bB.svg
var bB_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9Im5vbmUiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48ZyBmaWxsPSIjMDAwIiBzdHJva2UtbGluZWNhcD0iYnV0dCI+PHBhdGggZD0iTTkgMzZjMy40LTEgMTAuMS40IDEzLjUtMiAzLjQgMi40IDEwLjEgMSAxMy41IDIgMCAwIDEuNi41IDMgMi0uNyAxLTEuNiAxLTMgLjUtMy40LTEtMTAuMS41LTEzLjUtMS0zLjQgMS41LTEwLjEgMC0xMy41IDEtMS40LjUtMi4zLjUtMy0uNSAxLjQtMiAzLTIgMy0yeiIvPjxwYXRoIGQ9Ik0xNSAzMmMyLjUgMi41IDEyLjUgMi41IDE1IDAgLjUtMS41IDAtMiAwLTIgMC0yLjUtMi41LTQtMi41LTQgNS41LTEuNSA2LTExLjUtNS0xNS41LTExIDQtMTAuNSAxNC01IDE1LjUgMCAwLTIuNSAxLjUtMi41IDQgMCAwLS41LjUgMCAyeiIvPjxwYXRoIGQ9Ik0yNSA4YTIuNSAyLjUgMCAxIDEtNSAwIDIuNSAyLjUgMCAxIDEgNSAweiIvPjwvZz48cGF0aCBzdHJva2U9IiNlY2VjZWMiIHN0cm9rZS1saW5lam9pbj0ibWl0ZXIiIGQ9Ik0xNy41IDI2aDEwTTE1IDMwaDE1bS03LjUtMTQuNXY1TTIwIDE4aDUiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bN.svg
var bN_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxnIGZpbGw9Im5vbmUiIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMS41Ij48cGF0aCBmaWxsPSIjMDAwIiBkPSJNMjIgMTBjMTAuNSAxIDE2LjUgOCAxNiAyOUgxNWMwLTkgMTAtNi41IDgtMjEiLz48cGF0aCBmaWxsPSIjMDAwIiBkPSJNMjQgMThjLjM4IDIuOTEtNS41NSA3LjM3LTggOS0zIDItMi44MiA0LjM0LTUgNC0xLjA0LS45NCAxLjQxLTMuMDQgMC0zLTEgMCAuMTkgMS4yMy0xIDItMSAwLTQgMS00LTQgMC0yIDYtMTIgNi0xMnMxLjg5LTEuOSAyLTMuNWMtLjczLTEtLjUtMi0uNS0zIDEtMSAzIDIuNSAzIDIuNWgycy43OC0yIDIuNS0zYzEgMCAxIDMgMSAzIi8+PHBhdGggZmlsbD0iI2VjZWNlYyIgc3Ryb2tlPSIjZWNlY2VjIiBkPSJNOS41IDI1LjVhLjUuNSAwIDEgMS0xIDAgLjUuNSAwIDEgMSAxIDBtNS40My05Ljc1YS41IDEuNSAzMCAxIDEtLjg2LS41LjUgMS41IDMwIDEgMSAuODYuNSIvPjxwYXRoIGZpbGw9IiNlY2VjZWMiIHN0cm9rZT0ibm9uZSIgZD0ibTI0LjU1IDEwLjQtLjQ1IDEuNDUuNS4xNWMzLjE1IDEgNS42NSAyLjQ5IDcuOSA2Ljc1UzM1Ljc1IDI5LjA2IDM1LjI1IDM5bC0uMDUuNWgyLjI1bC4wNS0uNWMuNS0xMC4wNi0uODgtMTYuODUtMy4yNS0yMS4zNHMtNS43OS02LjY0LTkuMTktNy4xNnoiLz48L2c+PC9zdmc+";

// svg-data:/src/chess-uno-hybrid-game/src/assets/pieces/bP.svg
var bP_default = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHN0eWxlPSJjb2xvci1zY2hlbWU6bGlnaHQgb25seSIgd2lkdGg9IjQ1IiBoZWlnaHQ9IjQ1IiB2aWV3Qm94PSIwIDAgNDUgNDUiPjxwYXRoIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2Utd2lkdGg9IjEuNSIgZD0iTTIyLjUgOWE0IDQgMCAwIDAtMy4yMiA2LjM4IDYuNDggNi40OCAwIDAgMC0uODcgMTAuNjVjLTMgMS4wNi03LjQxIDUuNTUtNy40MSAxMy40N2gyM2MwLTcuOTItNC40MS0xMi40MS03LjQxLTEzLjQ3YTYuNDYgNi40NiAwIDAgMC0uODctMTAuNjVBNC4wMSA0LjAxIDAgMCAwIDIyLjUgOXoiLz48L3N2Zz4=";

// src/chess-uno-hybrid-game/src/ui/pieces.ts
var SRC = { wk: wK_default, wq: wQ_default, wr: wR_default, wb: wB_default, wn: wN_default, wp: wP_default, bk: bK_default, bq: bQ_default, br: bR_default, bb: bB_default, bn: bN_default, bp: bP_default };
var pieceSrc = (color, type) => SRC[color + type];

// src/chess-uno-hybrid-game/src/ui/Board.tsx
import { jsx, jsxs } from "https://esm.sh/react@19.2.6/jsx-runtime";
function gridPieces(fen) {
  const { grid } = parseFen(fen);
  const out = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (ch) out.push({ sq: rcToSq(r, c), type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" });
    }
  return out;
}
var dist = (a, b) => {
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
};
function reconcile(prev, fen, nextId2) {
  const target = gridPieces(fen);
  const prevBySq = new Map(prev.map((p) => [p.sq, p]));
  const used = /* @__PURE__ */ new Set();
  const next = [];
  const unmatched = [];
  for (const t of target) {
    const p = prevBySq.get(t.sq);
    if (p && p.type === t.type && p.color === t.color) {
      next.push({ ...p, fresh: false });
      used.add(p.id);
    } else unmatched.push(t);
  }
  let leftover = prev.filter((p) => !used.has(p.id));
  for (const t of unmatched) {
    let cands = leftover.filter((p) => p.color === t.color && p.type === t.type);
    if (!cands.length && t.type !== "p") cands = leftover.filter((p) => p.color === t.color && p.type === "p");
    if (cands.length) {
      cands.sort((a, b) => dist(a.sq, t.sq) - dist(b.sq, t.sq));
      const p = cands[0];
      leftover = leftover.filter((x) => x.id !== p.id);
      next.push({ id: p.id, type: t.type, color: t.color, sq: t.sq });
    } else {
      next.push({ id: nextId2.current++, type: t.type, color: t.color, sq: t.sq, fresh: true });
    }
  }
  return { next, removed: leftover };
}
function Ghost({ g, flip, animations, onDone, fx }) {
  const ref = useRef2(null);
  useEffect2(() => {
    const el = ref.current;
    if (!el) return;
    if (!animations || typeof el.animate !== "function") {
      onDone(g.id);
      return;
    }
    const tray = document.querySelector(`[data-reserve="${other(g.color)}"]`) ?? document.querySelector(`[data-tray="${other(g.color)}"]`);
    const a = el.getBoundingClientRect();
    let dx = 0;
    let dy = -80;
    if (tray) {
      const t = tray.getBoundingClientRect();
      dx = t.left + t.width / 2 - (a.left + a.width / 2);
      dy = t.top + t.height / 2 - (a.top + a.height / 2);
    }
    if (flip) {
      dx = -dx;
      dy = -dy;
    }
    const keyframes = fx === "swoop" ? [
      { transform: "translate(0,0) scale(1)", opacity: 1, filter: "blur(0px)" },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) scale(1.08)`, opacity: 1, filter: "blur(3px)", offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.9)`, opacity: 0, filter: "blur(0px)" }
    ] : [
      { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * 0.15}px, ${dy * 0.15 - 14}px) scale(0.85) rotate(14deg)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.3) rotate(140deg)`, opacity: 0 }
    ];
    const anim = el.animate(keyframes, {
      duration: fx === "swoop" ? 380 : fx === "shatter" ? 1150 : 700,
      delay: fx === "swoop" ? 60 : 140,
      easing: fx === "swoop" ? "cubic-bezier(.7,0,.9,.6)" : "cubic-bezier(.5,0,.8,.6)",
      fill: "both"
    });
    anim.onfinish = () => onDone(g.id);
    return () => anim.cancel();
  }, []);
  const [r, c] = sqToRC(g.sq);
  return /* @__PURE__ */ jsx("div", { className: "piece", style: { transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 2, transition: "none" }, children: /* @__PURE__ */ jsx("div", { ref, className: "piece-inner", children: /* @__PURE__ */ jsx("img", { src: pieceSrc(g.color, g.type), alt: "", draggable: false }) }) });
}
function Board(p) {
  const [pieces, setPieces] = useState2(() => gridPieces(p.fen).map((g, i) => ({ id: i + 1, ...g })));
  const [ghosts, setGhosts] = useState2([]);
  const [fogInIds, setFogInIds] = useState2(/* @__PURE__ */ new Set());
  const [fogGhosts, setFogGhosts] = useState2([]);
  const fogPrevRendered = useRef2(/* @__PURE__ */ new Map());
  const fogGhostTimer = useRef2(void 0);
  const piecesRef = useRef2(pieces);
  const nextId2 = useRef2(1e3);
  const fenRef = useRef2(p.fen);
  const [focusSq, setFocusSq] = useState2("e2");
  const btnRefs = useRef2({});
  const [tilt, setTilt] = useState2(false);
  const prevAngle = useRef2(p.angle);
  useEffect2(() => {
    if (fenRef.current === p.fen) return;
    fenRef.current = p.fen;
    const { next, removed } = reconcile(piecesRef.current, p.fen, nextId2);
    piecesRef.current = next;
    setPieces(next);
    if (removed.length) setGhosts((g) => [...g, ...removed]);
  }, [p.fen]);
  useEffect2(() => {
    if (!p.fogViewer) return;
    const now = /* @__PURE__ */ new Map();
    for (const pc of pieces) {
      if (pc.color === p.fogViewer || p.fogVisible?.has(pc.sq)) now.set(pc.id, pc);
    }
    const prev = fogPrevRendered.current;
    const entered = [...now.values()].filter((pc) => !prev.has(pc.id) && pc.color !== p.fogViewer).map((pc) => pc.id);
    const left = [...prev.values()].filter((pc) => pc.color !== p.fogViewer && !now.has(pc.id));
    if (entered.length) setFogInIds(new Set(entered));
    if (left.length) {
      setFogGhosts((g) => [...g.filter((x) => !now.has(x.id)), ...left]);
      window.clearTimeout(fogGhostTimer.current);
      fogGhostTimer.current = window.setTimeout(() => setFogGhosts([]), 380);
    }
    fogPrevRendered.current = now;
  }, [pieces, p.fogVisible, p.fogViewer]);
  useEffect2(() => {
    if (prevAngle.current === p.angle) return;
    prevAngle.current = p.angle;
    if (!p.animations) return;
    setTilt(true);
    const t = window.setTimeout(() => setTilt(false), 1300);
    return () => window.clearTimeout(t);
  }, [p.angle, p.animations]);
  const flipLocal = Math.round(p.angle / 180) % 2 !== 0;
  const pieceAt2 = new Map(pieces.map((x) => [x.sq, x]));
  const onKey = (e) => {
    const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    const s = p.visualFlip ? -1 : 1;
    const [r, c] = sqToRC(focusSq);
    const nr = Math.min(7, Math.max(0, r + d[0] * s));
    const nc = Math.min(7, Math.max(0, c + d[1] * s));
    const sq = rcToSq(nr, nc);
    setFocusSq(sq);
    btnRefs.current[sq]?.focus();
  };
  const squares = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = rcToSq(r, c);
      const piece = pieceAt2.get(sq);
      const isTarget = p.targets.has(sq);
      const isCap = p.captureTargets.has(sq);
      const label = `${sq}` + (piece ? `, ${piece.color === "w" ? "white" : "black"} ${PIECE_NAMES[piece.type]}` : ", empty") + (p.selected === sq ? ", selected" : "") + (isTarget || isCap ? ", legal destination" : "") + (p.glow.has(sq) ? ", legal placement" : "") + (p.checkSquare === sq ? ", king in check" : "");
      squares.push(
        /* @__PURE__ */ jsxs(
          "button",
          {
            ref: (el) => {
              btnRefs.current[sq] = el;
            },
            "data-sq": sq,
            role: "gridcell",
            "aria-label": label,
            title: p.freshTargets?.has(sq) ? "Fresh square \u2014 resets exposure" : p.staleTargets?.has(sq) ? "Already visited \u2014 does not reset exposure" : void 0,
            tabIndex: sq === focusSq ? 0 : -1,
            onFocus: () => setFocusSq(sq),
            onClick: () => p.onSquareClick(sq),
            onDragOver: p.onDropSquare ? (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            } : void 0,
            onDrop: p.onDropSquare ? (e) => {
              e.preventDefault();
              const t = e.dataTransfer.getData("text/plain");
              p.onDropSquare(sq, t || void 0);
            } : void 0,
            className: clsx(
              "sq",
              (r + c) % 2 === 0 ? "sq-light" : "sq-dark",
              p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq) && "sq-last",
              p.selected === sq && "sq-selected",
              p.checkSquare === sq && "sq-check",
              p.glow.has(sq) && "sq-glow",
              p.pulse.has(sq) && "sq-pulse",
              p.movable.has(sq) && "sq-movable",
              p.exposedSquares?.has(sq) && "sq-exposed",
              p.fogViewer && p.fogVisible && !p.fogVisible.has(sq) && "sq-fog",
              p.fogThreat?.has(sq) && "sq-fog-threat",
              p.dropBad?.has(sq) && "sq-drop-bad",
              p.finishLine && (r === 0 || r === 7) && (p.raceWon ? "sq-finish-lit" : "sq-finish-line"),
              p.adjacencyBlocked?.has(sq) && "sq-adjacency-blocked",
              p.pathPreview?.includes(sq) && "sq-path-preview",
              !piece && p.intentionalEmpty?.has(sq) && "sq-intentional-empty",
              !p.interactive && "cursor-default"
            ),
            children: [
              c === (p.visualFlip ? 7 : 0) && /* @__PURE__ */ jsx("span", { className: "coord coord-rank", style: { transform: p.baseFlip ? "rotate(180deg)" : void 0 }, children: 8 - r }),
              r === (p.visualFlip ? 0 : 7) && /* @__PURE__ */ jsx("span", { className: "coord coord-file", style: { transform: p.baseFlip ? "rotate(180deg)" : void 0 }, children: FILES[c] }),
              p.freshTargets?.has(sq) ? /* @__PURE__ */ jsx("i", { className: "dot dot-fresh" }) : p.staleTargets?.has(sq) ? /* @__PURE__ */ jsx("i", { className: "dot dot-stale" }) : isTarget && /* @__PURE__ */ jsx("i", { className: "dot" }),
              isCap && /* @__PURE__ */ jsx("i", { className: "ring" }),
              p.finishLine && sq === "d8" && /* @__PURE__ */ jsx("span", { className: "finish-crown", "aria-hidden": true, children: "\u{1F451}" }),
              p.finishLine && sq === "d1" && /* @__PURE__ */ jsx("span", { className: "finish-crown", "aria-hidden": true, children: "\u{1F451}" }),
              p.adjacencyBlocked?.has(sq) && /* @__PURE__ */ jsx("span", { className: "adjacency-x", "aria-hidden": true, children: "\u2715" }),
              p.pathPreview?.includes(sq) && /* @__PURE__ */ jsx("i", { className: "path-dot", "aria-hidden": true }),
              p.lastSeen && p.fogViewer && p.fogVisible && !p.fogVisible.has(sq) && p.lastSeen.get(sq) && /* @__PURE__ */ jsx("img", { className: "last-seen-marker", src: pieceSrc(other(p.fogViewer), p.lastSeen.get(sq)), alt: "", "aria-hidden": true })
            ]
          },
          sq
        )
      );
    }
  }
  return /* @__PURE__ */ jsx("div", { className: clsx("board-persp", tilt && "board-tilt"), children: /* @__PURE__ */ jsxs(
    "div",
    {
      className: clsx("board", p.dim && "board-over"),
      "data-turn": p.turn,
      style: {
        transform: `rotate(${p.angle}deg)`,
        transition: p.animations ? "transform 1100ms cubic-bezier(.65,0,.25,1), box-shadow 500ms" : "none"
      },
      children: [
        /* @__PURE__ */ jsx("div", { className: "board-grid", role: "grid", "aria-label": "Chess board", onKeyDown: onKey, children: squares }),
        /* @__PURE__ */ jsxs("div", { className: "pieces-layer", children: [
          pieces.map((pc) => {
            if (p.fogViewer && pc.color !== p.fogViewer && !p.fogVisible?.has(pc.sq)) return null;
            const [r, c] = sqToRC(pc.sq);
            const isLast = p.lastMove?.to === pc.sq;
            const exposedQueen = pc.type === "q" && !!p.exposedSquares?.has(pc.sq);
            return /* @__PURE__ */ jsx(
              "div",
              {
                className: clsx("piece", pc.fresh && p.animations && "piece-fresh", p.dropSquare === pc.sq && p.animations && "piece-drop", p.fogViewer && pc.color !== p.fogViewer && fogInIds.has(pc.id) && p.animations && "piece-fog-in", p.pulse.has(pc.sq) && "piece-pulse", exposedQueen && "piece-exposed", p.raceWon && pc.type === "k" && p.winnerSquare === pc.sq && p.animations && "piece-race-hop"),
                style: {
                  transform: `translate(${c * 100}%, ${r * 100}%)`,
                  zIndex: isLast ? 4 : 3,
                  transition: p.animations ? "transform 230ms cubic-bezier(.2,.8,.3,1)" : "none"
                },
                children: /* @__PURE__ */ jsxs("div", { className: "piece-inner", style: { transform: p.baseFlip ? "rotate(180deg)" : void 0 }, children: [
                  /* @__PURE__ */ jsx("img", { src: pieceSrc(pc.color, pc.type), alt: "", draggable: false }),
                  pc.type === "k" && p.crownSquare === pc.sq && /* @__PURE__ */ jsx("span", { className: "king-crown", title: "Your king", "aria-label": "Your king", children: "\u{1F451}" }),
                  exposedQueen && /* @__PURE__ */ jsx("span", { className: "exposed-stamp", children: "EXPOSED" }),
                  pc.type === "k" && p.castlingKings?.has(pc.sq) && /* @__PURE__ */ jsx("span", { className: "castle-badge", title: "Castling is legal now", "aria-label": "Castling available", children: "\u265C" })
                ] })
              },
              pc.id
            );
          }),
          fogGhosts.map((g) => {
            const [r, c] = sqToRC(g.sq);
            return /* @__PURE__ */ jsx("div", { className: "piece piece-fog-out", style: { transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 2 }, "aria-hidden": true, children: /* @__PURE__ */ jsx("div", { className: "piece-inner", children: /* @__PURE__ */ jsx("img", { src: pieceSrc(g.color, g.type), alt: "", draggable: false }) }) }, `fogout-${g.id}-${g.sq}`);
          }),
          ghosts.map((g) => /* @__PURE__ */ jsx(
            Ghost,
            {
              g,
              flip: flipLocal,
              animations: p.animations,
              fx: p.captureFx === "swoop" ? "swoop" : p.captureFx === "shatter" && g.type === "q" ? "shatter" : void 0,
              onDone: (id) => setGhosts((x) => x.filter((y) => y.id !== id))
            },
            g.id
          )),
          p.captureFx === "shatter" && (p.winnerSquare || p.lastMove) && p.animations && (() => {
            const [r, c] = sqToRC(p.winnerSquare ?? p.lastMove.to);
            return /* @__PURE__ */ jsx("div", { className: "piece queen-burst-wrap", style: { transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 6 }, "aria-hidden": true, children: /* @__PURE__ */ jsx("div", { className: "queen-burst", children: Array.from({ length: 16 }, (_, i) => {
              const a = Math.PI * 2 * i / 16;
              return /* @__PURE__ */ jsx(
                "i",
                {
                  style: {
                    ["--px"]: `${Math.cos(a) * 70}px`,
                    ["--py"]: `${Math.sin(a) * 70}px`,
                    animationDelay: `${i % 4 * 0.05}s`
                  }
                },
                i
              );
            }) }) });
          })(),
          p.dropSquare && p.animations && (() => {
            const [r, c] = sqToRC(p.dropSquare);
            return /* @__PURE__ */ jsx("div", { className: "piece drop-burst-wrap", style: { transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 6 }, "aria-hidden": true, children: /* @__PURE__ */ jsx("div", { className: "queen-burst drop-burst", children: Array.from({ length: 12 }, (_, i) => {
              const a = Math.PI * 2 * i / 12;
              return /* @__PURE__ */ jsx(
                "i",
                {
                  style: {
                    ["--px"]: `${Math.cos(a) * 52}px`,
                    ["--py"]: `${Math.sin(a) * 52}px`,
                    animationDelay: `${i % 4 * 0.05}s`
                  }
                },
                i
              );
            }) }) });
          })(),
          p.ghost && (() => {
            const [r, c] = sqToRC(p.ghost.square);
            return /* @__PURE__ */ jsx("div", { className: "piece", style: { transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 5, opacity: 0.75, transition: "none" }, children: /* @__PURE__ */ jsx("div", { className: "piece-inner ghost-preview", style: { transform: p.baseFlip ? "rotate(180deg)" : void 0 }, children: /* @__PURE__ */ jsx("img", { src: pieceSrc(p.ghost.color, p.ghost.type), alt: "", draggable: false }) }) });
          })()
        ] }),
        p.dim && /* @__PURE__ */ jsx("div", { className: "dim-overlay" }),
        p.winnerSquare && /* @__PURE__ */ jsx(
          "div",
          {
            className: "winner-ring",
            style: (() => {
              const [r, c] = sqToRC(p.winnerSquare);
              return { transform: `translate(${c * 100}%, ${r * 100}%)` };
            })()
          }
        )
      ]
    }
  ) });
}

// src/chess-uno-hybrid-game/src/ui/CardDraw.tsx
import { useLayoutEffect, useMemo as useMemo2, useRef as useRef3, useState as useState3 } from "https://esm.sh/react@19.2.6";
import clsx2 from "https://esm.sh/clsx@2.1.1";
import { jsx as jsx2, jsxs as jsxs2 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var THEME = {
  number: { c1: "#64748b", c2: "#1e293b", glow: "148,163,184" },
  skip: { c1: "#f87171", c2: "#991b1b", glow: "248,113,113" },
  reverse: { c1: "#38bdf8", c2: "#1d4ed8", glow: "56,189,248" },
  wild: { c1: "#d946ef", c2: "#4338ca", glow: "217,70,239" },
  swap: { c1: "#fcd34d", c2: "#b45309", glow: "251,191,36" },
  supports: { c1: "#fcd34d", c2: "#a16207", glow: "251,191,36" },
  minor: { c1: "#fde68a", c2: "#b45309", glow: "251,191,36" },
  checkOrder: { c1: "#fcd34d", c2: "#92400e", glow: "251,191,36" },
  capture: { c1: "#fb7185", c2: "#9f1239", glow: "251,113,133" },
  pawn: { c1: "#34d399", c2: "#047857", glow: "52,211,153" },
  copycat: { c1: "#2dd4bf", c2: "#0f766e", glow: "45,212,191" },
  redraw: { c1: "#a3e635", c2: "#4d7c0f", glow: "163,230,53" },
  quiet: { c1: "#94a3b8", c2: "#334155", glow: "148,163,184" },
  color: { c1: "#f1f5f9", c2: "#0f172a", glow: "203,213,225" }
};
function cardGlow(kind) {
  const tier = CARD_SPECS[kind].tier;
  if (tier === "number") return "148,163,184";
  if (tier === "special") return "251,191,36";
  return THEME[kind].glow;
}
function CardFace({ card, width = 150, className }) {
  const spec = CARD_SPECS[card.kind];
  const t = THEME[card.kind];
  const bg = card.kind === "color" ? "linear-gradient(135deg,#f1f5f9 0%,#f1f5f9 50%,#0f172a 50%,#0f172a 100%)" : `linear-gradient(150deg, ${t.c1}, ${t.c2})`;
  return /* @__PURE__ */ jsx2(
    "div",
    {
      className: clsx2("cface", spec.tier === "special" && "cface-gold", className),
      style: { ["--cw"]: `${width}px`, background: bg },
      children: /* @__PURE__ */ jsxs2("div", { className: "cface-inner", children: [
        /* @__PURE__ */ jsx2("span", { className: "cface-corner", children: card.kind === "number" ? card.value : spec.icon }),
        /* @__PURE__ */ jsx2("span", { className: "cface-corner br", children: card.kind === "number" ? card.value : spec.icon }),
        /* @__PURE__ */ jsx2("div", { className: "cface-center", children: card.kind === "number" ? /* @__PURE__ */ jsx2("span", { className: "cface-num", children: card.value }) : /* @__PURE__ */ jsx2("span", { className: "cface-icon", children: spec.icon }) }),
        /* @__PURE__ */ jsx2("div", { className: "cface-name", children: spec.name === "Number 0\u20139" ? `Number ${card.value}` : spec.name }),
        /* @__PURE__ */ jsx2("div", { className: "cface-desc", children: spec.short })
      ] })
    }
  );
}
function CardBack({ width = 150, className }) {
  return /* @__PURE__ */ jsx2("div", { className: clsx2("cface cback", className), style: { ["--cw"]: `${width}px` }, children: /* @__PURE__ */ jsxs2("div", { className: "cback-inner", children: [
    /* @__PURE__ */ jsx2("span", { children: "\u265E" }),
    /* @__PURE__ */ jsx2("small", { children: "CHECK & DRAW" })
  ] }) });
}
function Particles({ rgb, gold }) {
  const items = useMemo2(
    () => Array.from({ length: gold ? 30 : 16 }, (_, i) => {
      const a = Math.PI * 2 * i / (gold ? 30 : 16) + Math.random() * 0.4;
      const d = 120 + Math.random() * 130;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 3 + Math.random() * 6, delay: Math.random() * 0.3, dur: 0.9 + Math.random() * 0.8 };
    }),
    [gold]
  );
  return /* @__PURE__ */ jsx2("div", { className: "particles", "aria-hidden": true, children: items.map((p, i) => /* @__PURE__ */ jsx2(
    "i",
    {
      style: {
        ["--px"]: `${p.x}px`,
        ["--py"]: `${p.y}px`,
        width: p.s,
        height: p.s,
        animationDelay: `${p.delay}s`,
        animationDuration: `${p.dur}s`,
        background: gold ? i % 3 === 0 ? "#fff7cc" : "#fbbf24" : `rgb(${rgb})`,
        boxShadow: `0 0 8px rgb(${gold ? "251,191,36" : rgb})`
      }
    },
    i
  )) });
}
function CardDraw({ view, animations, children, passthrough }) {
  const wrapRef = useRef3(null);
  const [vars, setVars] = useState3({ sx: 0, sy: 200, ex: 200, ey: 0 });
  const spec = CARD_SPECS[view.card.kind];
  const rgb = cardGlow(view.card.kind);
  const gold = spec.tier === "special";
  const width = typeof window !== "undefined" && window.innerWidth < 640 ? 170 : 210;
  useLayoutEffect(() => {
    const w = wrapRef.current;
    if (!w) return;
    const r = w.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const deck = document.querySelector("[data-deck]")?.getBoundingClientRect();
    const disc = document.querySelector("[data-discard]")?.getBoundingClientRect();
    setVars({
      sx: deck ? deck.left + deck.width / 2 - cx : 0,
      sy: deck ? deck.top + deck.height / 2 - cy : 200,
      ex: disc ? disc.left + disc.width / 2 - cx : 200,
      ey: disc ? disc.top + disc.height / 2 - cy : 0
    });
  }, [view.card.id]);
  const flipped = view.phase !== "enter";
  return /* @__PURE__ */ jsxs2("div", { className: clsx2("card-overlay", view.phase !== "exit" && !passthrough && "card-overlay-dim", passthrough && "pointer-events-none"), children: [
    /* @__PURE__ */ jsx2(
      "div",
      {
        ref: wrapRef,
        className: "card-wrap",
        style: { width, height: width * 1.4, left: "50%", top: "calc(50% - 50px)", marginLeft: -width / 2, marginTop: -(width * 1.4) / 2 },
        children: /* @__PURE__ */ jsxs2(
          "div",
          {
            className: clsx2("card-anim", `ph-${view.phase}`, animations && "anim-on", view.phase === "show" && animations && "card-float"),
            style: {
              ["--sx"]: `${vars.sx}px`,
              ["--sy"]: `${vars.sy}px`,
              ["--ex"]: `${vars.ex}px`,
              ["--ey"]: `${vars.ey}px`,
              ["--glow"]: rgb
            },
            children: [
              /* @__PURE__ */ jsxs2("div", { className: clsx2("flip-inner", flipped ? "is-front" : "is-back", view.phase === "flip" && animations && "flipping"), children: [
                /* @__PURE__ */ jsx2("div", { className: "flip-face flip-front", children: /* @__PURE__ */ jsx2(CardFace, { card: view.card, width, className: clsx2((view.fizzled || view.nullified) && view.phase !== "flip" && "cface-grey") }) }),
                /* @__PURE__ */ jsx2("div", { className: "flip-face flip-back", children: /* @__PURE__ */ jsx2(CardBack, { width }) })
              ] }),
              (view.phase === "show" || view.phase === "fizzle") && animations && spec.tier !== "number" && /* @__PURE__ */ jsx2(Particles, { rgb, gold }),
              view.phase === "show" && !view.stamp && animations && spec.tier === "number" && /* @__PURE__ */ jsx2("div", { className: "neutral-flash" }),
              view.phase === "show" && gold && animations && /* @__PURE__ */ jsx2("div", { className: "gold-shimmer" }),
              view.stamp && view.phase !== "exit" && /* @__PURE__ */ jsx2("div", { className: clsx2("stamp", view.nullified && "stamp-null"), children: view.stamp }),
              view.phase === "fizzle" && /* @__PURE__ */ jsx2("div", { className: "fizzle-label", children: "Fizzled" })
            ]
          }
        )
      }
    ),
    /* @__PURE__ */ jsxs2("div", { className: "card-below", style: { top: `calc(50% - 50px + ${width * 1.4 / 2 + 14}px)` }, children: [
      view.caption && view.phase !== "exit" && /* @__PURE__ */ jsx2("div", { className: "card-caption", children: view.caption }),
      children
    ] })
  ] });
}

// src/chess-uno-hybrid-game/src/ui/RulesModal.tsx
import { useEffect as useEffect3 } from "https://esm.sh/react@19.2.6";
import { Fragment, jsx as jsx3, jsxs as jsxs3 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var DECK_TABLE = [
  ["Number 0\u20139", "20 (2 of each)", "No effect."],
  ["Skip", 4, "Next player draws their card but its effect is nullified; they make a normal move."],
  ["Reverse", 4, "Swap sides: each player takes the other colour (or, in Extra Turn mode, the drawer moves again)."],
  ["Wild", 3, "Drawer names a piece type; next player must move that type if a legal move exists."],
  ["Piece Swap", 2, "Immediately swap any two pieces on the board (see rules)."],
  ["Add Supports", 1, "Pending: next turn, instead of moving, add one rook/bishop/knight of your color to your own back two ranks."],
  ["Add Minor Piece", 1, "Pending: next turn, instead of moving, add one knight/bishop of your color to your own back two ranks."],
  ["Capture Order", 3, "Next player must capture if a legal capture exists."],
  ["Pawn Order", 3, "Next player must move a pawn if a legal pawn move exists."],
  ["Copycat", 3, "Next player must move the same piece type the drawer just moved, if legal."],
  ["Redraw", 3, "Discard and draw again immediately; resolve the new card."],
  ["Quiet Move", 2, "Next player must make a non-capturing move if legal."],
  ["Square Color", 2, "Drawer names light/dark; next player must move a piece on that square color if legal."],
  ["Check Order", 1, "Next player must give check if a legal checking move exists."]
];
function H({ children }) {
  return /* @__PURE__ */ jsx3("h3", { className: "text-amber-300 font-bold text-sm uppercase tracking-wider mt-6 mb-2", children });
}
function RulesModal({ onClose, variant, threeCheck = true }) {
  useEffect3(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return /* @__PURE__ */ jsx3("div", { className: "modal-back", onClick: onClose, children: /* @__PURE__ */ jsxs3("div", { className: "rules-modal", role: "dialog", "aria-modal": "true", "aria-label": "Rules", onClick: (e) => e.stopPropagation(), children: [
    /* @__PURE__ */ jsxs3("div", { className: "rules-head", children: [
      /* @__PURE__ */ jsx3("button", { className: "btn-ghost !py-1 !px-3 online-back-btn", onClick: onClose, "aria-label": "Back", children: "\u2190 Back" }),
      /* @__PURE__ */ jsx3("h2", { className: "text-xl font-extrabold", children: "\u265E Check & Draw \u2014 Rules" }),
      /* @__PURE__ */ jsx3("button", { className: "btn-ghost !py-1 !px-3", onClick: onClose, "aria-label": "Close rules", children: "\u2715 Close" })
    ] }),
    /* @__PURE__ */ jsxs3("div", { className: "rules-body", children: [
      /* @__PURE__ */ jsx3(H, { children: "Concept" }),
      /* @__PURE__ */ jsx3("p", { children: "Play normal chess. After every legal move, draw one card. Cards affect the next player's turn or set up a pending effect for you. Chess legality always wins." }),
      /* @__PURE__ */ jsx3(H, { children: "\u{1F310} Online play" }),
      /* @__PURE__ */ jsxs3("p", { children: [
        "Online games (Lobby \u2192 Play Online) are ",
        /* @__PURE__ */ jsx3("b", { children: "server-authoritative" }),
        ": the server shuffles the deck, validates every move and card choice, runs the clocks, and only ever shows you your own view \u2014 undrawn cards and hidden Fog pieces are never sent to your browser.",
        /* @__PURE__ */ jsx3("b", { children: "Clocks keep running while a player is disconnected" }),
        " (like chess sites), so refresh or switch devices and resume from the lobby; your game is waiting there. Ranked Quick Match games update your per-variant Elo (guests play unranked). Leaving a game does not resign it."
      ] }),
      /* @__PURE__ */ jsx3(H, { children: "Turn flow" }),
      /* @__PURE__ */ jsx3("p", { children: "resolve pending special \u2192 move a piece \u2192 the mover clicks the deck to draw a card \u2192 resolve the card \u2192 pass turn. When it is your draw, nothing happens until you click the deck (the AI draws on its own)." }),
      /* @__PURE__ */ jsx3(H, { children: "Golden Rules" }),
      /* @__PURE__ */ jsxs3("ol", { className: "list-decimal pl-5 space-y-1.5", children: [
        /* @__PURE__ */ jsxs3("li", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Cards cannot force an illegal move." }),
          " If the only interpretation would leave the mover's king in check, or force a pinned piece to move, the card fizzles."
        ] }),
        /* @__PURE__ */ jsxs3("li", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Cards cannot instantly end the game." }),
          " No card may directly create checkmate."
        ] }),
        /* @__PURE__ */ jsxs3("li", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Standard chess rules apply first." }),
          " Check, checkmate, stalemate, castling, en passant, promotion all work normally unless a card explicitly overrides. Where card and chess conflict, chess wins."
        ] })
      ] }),
      /* @__PURE__ */ jsx3(H, { children: "Fizzle rule" }),
      /* @__PURE__ */ jsx3("p", { children: "If a card cannot legally work, it does nothing and is discarded." }),
      /* @__PURE__ */ jsx3(H, { children: "Check/checkmate priority" }),
      /* @__PURE__ */ jsx3("p", { children: "Check and checkmate beat all cards." }),
      /* @__PURE__ */ jsx3(H, { children: "Special placements" }),
      /* @__PURE__ */ jsx3("p", { children: "Own back two ranks only, own color, empty square, no check/checkmate, no leaving own king in check. Replaces your move. Fizzles if you're in check at the start of your turn." }),
      /* @__PURE__ */ jsx3(H, { children: "Wild" }),
      /* @__PURE__ */ jsx3("p", { children: "Forces a piece type, not a specific piece." }),
      /* @__PURE__ */ jsx3(H, { children: "Reverse" }),
      /* @__PURE__ */ jsx3("p", { children: "Mode A (Board Rotation): the players swap sides. If you were playing White, you now control the Black pieces and your opponent controls White, and play continues from there \u2014 the board turns so your new pieces are nearest you. Hard Mode keeps the board still: you still swap colours, but play from across the table. Mode B = extra turn." }),
      /* @__PURE__ */ jsx3(H, { children: "Royal Queen" }),
      /* @__PURE__ */ jsxs3("p", { children: [
        "In Royal Queen the ",
        /* @__PURE__ */ jsx3("b", { children: "queen is the royal piece" }),
        " and the king is just a normal, capturable piece that moves one square \u2014 losing it only costs you the piece. Castling is removed entirely, and pawns promote only to rook, bishop or knight \u2014 never to queen."
      ] }),
      /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
        /* @__PURE__ */ jsx3("b", { children: "How to win:" }),
        " capture the enemy royal queen",
        threeCheck ? ", or give check to her three times in total across the game. Either ends the game at once" : ". (The three-check win is turned off in this game \u2014 checks alone never win.)"
      ] }),
      /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
        /* @__PURE__ */ jsxs3("li", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Check:" }),
          " the queen is under attack. Her owner must move her, block the attack, or capture the attacker. If she has no legal way to respond, she is captured immediately and the game ends \u2014 there is no \u201Ccheckmate\u201D in Royal Queen."
        ] }),
        /* @__PURE__ */ jsx3("li", { children: "You may never leave your own queen in check, and no move may put her in check on your own turn." }),
        /* @__PURE__ */ jsxs3("li", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Stalemate:" }),
          " if the side to move\u2019s queen has no legal move and is not in check, the game is a draw."
        ] }),
        /* @__PURE__ */ jsx3("li", { children: "Capturing the exposed royal queen (below) also ends the game at once." })
      ] }),
      /* @__PURE__ */ jsxs3("p", { className: "mt-2", children: [
        /* @__PURE__ */ jsx3("b", { children: "Exposed:" }),
        " your queen must make a fresh move \u2014 land on a square she has not occupied in her last 4 turns \u2014 at least once every 4 of your turns. The counter (pips beside her side) climbs each turn you move anything else, or move her to a previously visited square; a fresh move resets it. Moving in reply to check does ",
        /* @__PURE__ */ jsx3("i", { children: "not" }),
        " reset it, even onto a fresh square."
      ] }),
      /* @__PURE__ */ jsxs3("p", { className: "mt-1.5 flex items-center gap-2 flex-wrap", children: [
        /* @__PURE__ */ jsxs3("span", { className: "rules-pips exp-pips", "aria-hidden": "true", children: [
          /* @__PURE__ */ jsx3("i", { className: "exp-pip exp-pip-on" }),
          /* @__PURE__ */ jsx3("i", { className: "exp-pip exp-pip-on" }),
          /* @__PURE__ */ jsx3("i", { className: "exp-pip" }),
          /* @__PURE__ */ jsx3("i", { className: "exp-pip" })
        ] }),
        /* @__PURE__ */ jsxs3("span", { children: [
          "At 4 filled pips she is ",
          /* @__PURE__ */ jsx3("b", { children: "EXPOSED" }),
          " (glowing square, cracked ember queen) and any enemy piece attacking her may capture her on its turn. She stays exposed until a fresh move that is not a reply to check."
        ] })
      ] }),
      (variant === "mono" || variant === "monoDeck") && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Mono-Army" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          "In Mono-Army the king (e1/e8) and queen (d1/d8) are fixed, and the other six back-rank squares (a, b, c, f, g, h) are ",
          /* @__PURE__ */ jsx3("b", { children: "drafted" }),
          " from an 8-token budget: rook = 2 tokens, bishop = 1, knight = 1, maximum 4 rooks. Points: rook 5, bishop 3, knight 3. Empties stay empty. Bishops must ",
          /* @__PURE__ */ jsx3("b", { children: "alternate square colors" }),
          " \u2014 their dark-square and light-square counts may differ by at most one (six bishops on one color is illegal). A legal build spends all 8 tokens or fills all 6 squares."
        ] }),
        /* @__PURE__ */ jsx3(H, { children: "Example builds" }),
        /* @__PURE__ */ jsx3("div", { className: "overflow-x-auto", children: /* @__PURE__ */ jsxs3("table", { className: "rules-table", children: [
          /* @__PURE__ */ jsx3("thead", { children: /* @__PURE__ */ jsxs3("tr", { children: [
            /* @__PURE__ */ jsx3("th", { children: "Build" }),
            /* @__PURE__ */ jsx3("th", { children: "Tokens" }),
            /* @__PURE__ */ jsx3("th", { children: "Points" }),
            /* @__PURE__ */ jsx3("th", { children: "Notes" })
          ] }) }),
          /* @__PURE__ */ jsxs3("tbody", { children: [
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Standard \u2014 2R + 2N + 2B" }),
              /* @__PURE__ */ jsx3("td", { children: "8" }),
              /* @__PURE__ */ jsx3("td", { children: "22" }),
              /* @__PURE__ */ jsx3("td", { children: "Full mixed army; castling available." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Balanced \u2014 2R + 4 minor" }),
              /* @__PURE__ */ jsx3("td", { children: "8" }),
              /* @__PURE__ */ jsx3("td", { children: "22" }),
              /* @__PURE__ */ jsx3("td", { children: "e.g. 2R + 4N; castling available." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Rook Wall \u2014 4R" }),
              /* @__PURE__ */ jsx3("td", { children: "8" }),
              /* @__PURE__ */ jsx3("td", { children: "20" }),
              /* @__PURE__ */ jsx3("td", { children: "2 empty back-rank squares." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Knight Swarm \u2014 6N" }),
              /* @__PURE__ */ jsx3("td", { children: "6" }),
              /* @__PURE__ */ jsx3("td", { children: "18" }),
              /* @__PURE__ */ jsx3("td", { children: "2 tokens unused; no castling." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Bishop Battery \u2014 6B" }),
              /* @__PURE__ */ jsx3("td", { children: "6" }),
              /* @__PURE__ */ jsx3("td", { children: "18" }),
              /* @__PURE__ */ jsx3("td", { children: "2 tokens unused; no castling." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Custom" }),
              /* @__PURE__ */ jsx3("td", { children: "\u2264 8" }),
              /* @__PURE__ */ jsx3("td", { children: "varies" }),
              /* @__PURE__ */ jsx3("td", { children: "Any legal build on the 8-token budget, max 4 rooks." })
            ] })
          ] })
        ] }) }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-2", children: [
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Castling:" }),
            " available only when a rook was drafted on a1 or h1 (White) / a8 or h8 (Black), with all standard conditions met. Knight Swarm and Bishop Battery cannot castle; Rook Wall castles only if a rook sits on a corner square."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Promotion:" }),
            " pawns promote to the queen or any piece type present in the drafted army. No rooks drafted means no rook promotions \u2014 the queen is always available."
          ] }),
          /* @__PURE__ */ jsx3("li", { children: "Everything else is standard chess." })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "Drafted armies range from 18\u201322 points. Standard and Balanced are the strongest; the purist armies (Knight Swarm, Bishop Battery) are stylistic handicaps. Rook Wall trades 2 points of material and 2 back-rank squares for endgame dominance." })
      ] }),
      (variant === "rush" || variant === "rushDeck") && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Three-Check \u2014 Check Rush" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          "Standard chess with a race attached. The ",
          /* @__PURE__ */ jsx3("b", { children: "target" }),
          " (5\u201315 checks, set by the slider on the start screen \u2014 Blitz 5, Standard 10, Marathon 15) is shown above the board all game long."
        ] }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "How to win:" }),
          " checkmate, ",
          /* @__PURE__ */ jsx3("i", { children: "or" }),
          " be the first to give the target number of checks in total. Either ends the game the instant it happens \u2014 no response phase."
        ] }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Counting:" }),
            " after every resolved move, if the opponent\u2019s king is in check, the mover\u2019s tally rises by 1 \u2014 at most one per move. Double checks and discovered checks still count just 1."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Checkmate first:" }),
            " a mating move wins as checkmate and never needs the tally. Being checkmated loses even at target\u22121."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Edge cases:" }),
            " castling that lands a rook giving check counts. King moves never count (kings cannot give check). Illegal moves can\u2019t be played, so they never count."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Draws:" }),
            " stalemate, insufficient material, fifty-move rule, dead position \u2014 and ",
            /* @__PURE__ */ jsx3("b", { children: "threefold repetition" }),
            ", judged by position identity (board, side to move, castling, en passant) only. A repeated position draws even if the tallies differ between occurrences."
          ] })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "King safety is offense and defense. Perpetual check becomes a win path \u2014 but watch for threefold." })
      ] }),
      variant === "crazyhouse" && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Crazyhouse \u2014 Drop Chess" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          /* @__PURE__ */ jsx3("b", { children: "How to play:" }),
          " standard chess from the normal starting position, both reserves empty. On your turn you either ",
          /* @__PURE__ */ jsx3("b", { children: "move" }),
          " a piece as usual, or ",
          /* @__PURE__ */ jsx3("b", { children: "drop" }),
          " a piece from your reserve onto the board. When you capture an opponent\u2019s piece it joins ",
          /* @__PURE__ */ jsx3("b", { children: "your" }),
          " reserve in ",
          /* @__PURE__ */ jsx3("b", { children: "your" }),
          " colour, keeping the type it had at the moment of capture \u2014 a captured promoted queen enters the reserve as a queen, not a pawn. There is no cap on reserve size. Click a reserve piece (or drag it) and click a glowing square to drop; glowing amber squares are legal, grey-red squares are not. Press Esc or click the piece again to cancel."
        ] }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "How to win:" }),
          " checkmate only \u2014 by a normal move or a drop. A mating drop shows a DROP MATE! banner."
        ] }),
        /* @__PURE__ */ jsx3(H, { children: "Drop restrictions" }),
        /* @__PURE__ */ jsx3("div", { className: "overflow-x-auto", children: /* @__PURE__ */ jsxs3("table", { className: "rules-table", children: [
          /* @__PURE__ */ jsx3("thead", { children: /* @__PURE__ */ jsxs3("tr", { children: [
            /* @__PURE__ */ jsx3("th", { children: "Piece" }),
            /* @__PURE__ */ jsx3("th", { children: "Drop squares" }),
            /* @__PURE__ */ jsx3("th", { children: "Notes" })
          ] }) }),
          /* @__PURE__ */ jsxs3("tbody", { children: [
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Pawn" }),
              /* @__PURE__ */ jsx3("td", { children: "Ranks 2\u20137 only (never rank 1 or 8)" }),
              /* @__PURE__ */ jsx3("td", { children: "Dropped on rank 2 (White) / 7 (Black) it may double-step, with en passant as normal. Dropped on rank 7 (White) / 2 (Black) it is NOT promoted \u2014 it promotes on its next move." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Knight, Bishop, Rook, Queen" }),
              /* @__PURE__ */ jsx3("td", { children: "Any empty square, any rank" }),
              /* @__PURE__ */ jsx3("td", { children: "May give check or checkmate. Dropped pieces never create castling rights." })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Every drop" }),
              /* @__PURE__ */ jsx3("td", { children: "Empty squares only; must not leave your own king in check" }),
              /* @__PURE__ */ jsx3("td", { children: "Must come from your reserve; the piece becomes your colour." })
            ] })
          ] })
        ] }) }),
        /* @__PURE__ */ jsx3(H, { children: "Crazyhouse draws" }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Stalemate" }),
            " is a draw (drops count as possible replies, so a side holding reserve pieces is rarely stalemated)."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Threefold repetition" }),
            " is a draw, judged with the ",
            /* @__PURE__ */ jsx3("b", { children: "reserves included" }),
            " in position identity \u2014 the same board with different reserve contents is a different position."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Fifty-move rule:" }),
            " 50 full moves without a capture, pawn move (including moving a dropped pawn), or drop. Any of those resets the counter."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Insufficient material" }),
            " draws only if ",
            /* @__PURE__ */ jsx3("b", { children: "both reserves are empty" }),
            " and the board alone is insufficient \u2014 a non-empty reserve always keeps the game alive."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Dead position" }),
            " is a draw, as are the other standard draws. Castling, promotion and en passant follow standard rules subject to the drop caveats above."
          ] })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "Captures are no longer decisive \u2014 a captured piece returns as a reserve weapon. King safety is critical because drop-checks and drop-mates can appear from anywhere. Always check for drop-to-mate before making a normal move." }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "No deck:" }),
          " Crazyhouse is a standalone classic variant \u2014 the card deck is disabled when Crazyhouse is selected, and there is no Crazyhouse + Deck mode."
        ] })
      ] }),
      variant === "fog" && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Fog of War \u2014 Dark Chess" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          /* @__PURE__ */ jsx3("b", { children: "How visibility works:" }),
          " a square is visible if any of your pieces can move to it or attack it \u2014 pawns see their forward squares and diagonal captures, knights their L-squares, sliders along their lines until the first piece (which they see), and the king its neighbouring squares. Enemy pieces on visible squares are shown; enemy pieces on hidden squares are invisible under the fog. Your own pieces are always shown, and your king wears a crown so you can find it instantly."
        ] }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "How to win:" }),
          " capture the enemy king. Check and checkmate do not exist."
        ] }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
          /* @__PURE__ */ jsx3("li", { children: "You may move into \u201Ccheck\u201D \u2014 there is no check, and no restriction beyond each piece\u2019s normal movement pattern (you still cannot land on your own pieces)." }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "No castling." }),
            " En passant, promotion (Q/R/B/N), stalemate, threefold repetition (judged on the true board), the fifty-move rule and insufficient material are otherwise standard draws/rules."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Notifications:" }),
            " you\u2019ll be told when your pieces are captured \u2014 \u201CYour [piece] on [square] was captured.\u201D \u2014 even if you didn\u2019t see the attacker, and the fog feed notes enemy pieces appearing and disappearing. You won\u2019t receive check warnings \u2014 there is no check."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Assists (optional, off by default):" }),
            " threat warning puts a dotted border on fog squares next to your king; last-seen markers leave ghost markers where you last saw an enemy piece."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "AI note:" }),
            " the AI has full information \u2014 you must outplay it with exploration and cunning."
          ] })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "King safety is critical \u2014 you can\u2019t see threats your pieces can\u2019t reach. Hunt the enemy king while keeping yours protected. Every move reveals new squares \u2014 sometimes revealing dangers." }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "No deck:" }),
          " Fog of War is a standalone classic variant \u2014 the card deck is disabled, and there is no Fog of War + Deck mode."
        ] })
      ] }),
      variant === "progressive" && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Progressive / Marseillais \u2014 Multi-Move Chess" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          "Standard chess, but a turn is ",
          /* @__PURE__ */ jsx3("b", { children: "N consecutive moves" }),
          " by the same player, not one. The counter above the board always shows whose turn it is and how many moves remain. You must never end your turn with your own king in check."
        ] }),
        /* @__PURE__ */ jsx3(H, { children: "How many moves? (N)" }),
        /* @__PURE__ */ jsx3("div", { className: "overflow-x-auto", children: /* @__PURE__ */ jsxs3("table", { className: "rules-table", children: [
          /* @__PURE__ */ jsx3("thead", { children: /* @__PURE__ */ jsxs3("tr", { children: [
            /* @__PURE__ */ jsx3("th", { children: "Sub-mode" }),
            /* @__PURE__ */ jsx3("th", { children: "White turn 1" }),
            /* @__PURE__ */ jsx3("th", { children: "Black turn 1" }),
            /* @__PURE__ */ jsx3("th", { children: "White turn 2" }),
            /* @__PURE__ */ jsx3("th", { children: "Black turn 2" }),
            /* @__PURE__ */ jsx3("th", { children: "After that" })
          ] }) }),
          /* @__PURE__ */ jsxs3("tbody", { children: [
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Marseillais" }),
              /* @__PURE__ */ jsx3("td", { children: "1" }),
              /* @__PURE__ */ jsx3("td", { children: "2" }),
              /* @__PURE__ */ jsx3("td", { children: "2" }),
              /* @__PURE__ */ jsx3("td", { children: "2" }),
              /* @__PURE__ */ jsx3("td", { children: "2 for both, forever" })
            ] }),
            /* @__PURE__ */ jsxs3("tr", { children: [
              /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: "Progressive" }),
              /* @__PURE__ */ jsx3("td", { children: "1" }),
              /* @__PURE__ */ jsx3("td", { children: "2" }),
              /* @__PURE__ */ jsx3("td", { children: "3" }),
              /* @__PURE__ */ jsx3("td", { children: "4" }),
              /* @__PURE__ */ jsx3("td", { children: "+1 every turn (display caps at 10+)" })
            ] })
          ] })
        ] }) }),
        /* @__PURE__ */ jsx3(H, { children: "Passing through check" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          "With ",
          /* @__PURE__ */ jsx3("b", { children: "Passing Through Check ON" }),
          " (default), a move may leave your own king in check mid-turn \u2014 for example stepping into a rook\u2019s line, then capturing it (or fleeing) with your next move. You just may not ",
          /* @__PURE__ */ jsx3("i", { children: "end" }),
          " your turn in check. With it ",
          /* @__PURE__ */ jsx3("b", { children: "OFF" }),
          ", every single move must leave your king safe, exactly like standard chess. Either way, if you start your turn in check you must resolve it during your turn \u2014 any subset of your N moves may do the job, and the final position must be safe."
        ] }),
        /* @__PURE__ */ jsx3(H, { children: "Checkmate \u2014 redefined" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          "Checkmate is judged ",
          /* @__PURE__ */ jsx3("b", { children: "after every single move" }),
          ": if your move leaves the enemy king in check and they have ",
          /* @__PURE__ */ jsx3("b", { children: "no legal sequence of up to N moves" }),
          " (N = the moves they\u2019ll get next turn) that ends with their king safe, you win on the spot \u2014 your remaining moves that turn are not played. The banner tells you which move delivered mate (\u201CCheckmate on move 2 of 3\u201D). If a player somehow reaches their turn already mated, the same check ends the game before they move."
        ] }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Castling" }),
            " is standard (rights, empty squares, no passing through check) and may be played on any move of your turn \u2014 but never out of check: if your king is in check when you try, the castle is rejected."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Promotion" }),
            " is immediate (Q/R/B/N), and the promoted piece may move again later in the same turn \u2014 promote on move 1, strike with the new queen on move 2."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "En passant" }),
            " applies to the ",
            /* @__PURE__ */ jsx3("b", { children: "immediately following single move" }),
            ". If the enemy double-steps on the last move of their turn, your first move may capture en passant. If they double-step on move 1 of a multi-move turn, their own move 2 is the \u201Cnext move\u201D and the capture has already expired by your turn."
          ] }),
          /* @__PURE__ */ jsx3("li", { children: "If you run out of legal moves part-way through your turn having already moved, your turn simply ends early \u2014 that is not stalemate. Stalemate (no legal move at the start of a turn, not in check) is a draw, as are threefold repetition (board + side to move + en-passant identity, counted between turns), the 50-move rule (100 single moves without a pawn move or capture) and insufficient material." }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Capture the King (optional, default OFF):" }),
            " when ON, capturing the enemy king ends the game at once with a KING CAPTURED! banner, and checkmate is judged as above. When OFF (default), standard checkmate ends the game and the king can never actually be captured."
          ] })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "Mate-in-2 is routine \u2014 check for combinations every turn. Passing through check is a major tactical weapon. Promotion chains are lethal. King safety is critical." }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "No deck:" }),
          " Progressive / Marseillais is a standalone classic variant \u2014 the card deck is disabled, and there is no Progressive + Deck mode."
        ] })
      ] }),
      variant === "racing" && /* @__PURE__ */ jsxs3(Fragment, { children: [
        /* @__PURE__ */ jsx3(H, { children: "Racing Kings" }),
        /* @__PURE__ */ jsxs3("p", { children: [
          /* @__PURE__ */ jsx3("b", { children: "Setup:" }),
          " non-standard. White: Ra1, ",
          /* @__PURE__ */ jsx3("b", { children: "Kb1" }),
          ", Qc1, Bd1, Be1, Nf1, Ng1, Rh1 with pawns on a2\u2013h2. Black mirrored: Ra8, ",
          /* @__PURE__ */ jsx3("b", { children: "Kb8" }),
          ", Qc8, Bd8, Be8, Nf8, Ng8, Rh8 with pawns on a7\u2013h7. White\u2019s king starts on ",
          /* @__PURE__ */ jsx3("b", { children: "b1" }),
          ", not e1 (Black\u2019s on b8) \u2014 both kings already point at their sprint lane. Castling field: none."
        ] }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "How to win:" }),
          " move your ",
          /* @__PURE__ */ jsx3("b", { children: "king" }),
          " to the opponent\u2019s back rank \u2014 ",
          /* @__PURE__ */ jsx3("b", { children: "rank 8 for White, rank 1 for Black" }),
          " \u2014 and you win immediately, the instant it lands. Only the king wins: a queen, rook, bishop, knight or promoted piece reaching the last rank does not win."
        ] }),
        /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1.5 mt-1.5", children: [
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Check and checkmate do not exist." }),
            " Kings cannot be captured. Kings may move into \u201Cattack\u201D \u2014 there is no check to escape, so your king can capture any adjacent enemy piece, defended or not."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Kings cannot be adjacent" }),
            " \u2014 this is the main way to block the enemy king. A king move that would end next to (or on top of) the enemy king is illegal, and pieces next to your king are shielded from capture by the enemy king. An enemy king sitting on the last rank blocks your king from every neighbouring finish square."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Castling is removed." }),
            " Promotion is standard (Q/R/B/N) \u2014 promoted pieces do not win, only the king does. En passant is standard."
          ] }),
          /* @__PURE__ */ jsxs3("li", { children: [
            /* @__PURE__ */ jsx3("b", { children: "Draws:" }),
            " stalemate (no legal move) is a draw, as are threefold repetition (board + side to move + en-passant identity) and the fifty-move rule (100 single moves without a capture or pawn move). Bare kings can always still race, so there is no insufficient-material draw."
          ] })
        ] }),
        /* @__PURE__ */ jsx3("p", { className: "mt-2", children: "This is a race. Clear your king\u2019s path, advance it, and block the enemy king \u2014 the adjacency rule is your main defensive tool. Watch the race clock above the board: it counts each king\u2019s moves to the finish rank." }),
        /* @__PURE__ */ jsxs3("p", { className: "mt-1.5", children: [
          /* @__PURE__ */ jsx3("b", { children: "No deck:" }),
          " Racing Kings has no deck mode. The card deck is disabled when Racing Kings is selected."
        ] })
      ] }),
      /* @__PURE__ */ jsx3(H, { children: "Undo & Redo" }),
      /* @__PURE__ */ jsx3("p", { children: "The Undo button takes back your last move (including the AI\u2019s reply and both card draws) and Redo replays it. Ctrl+Z / Ctrl+Shift+Z work too. A new move clears the redo history." }),
      /* @__PURE__ */ jsx3(H, { children: "Skip" }),
      /* @__PURE__ */ jsx3("p", { children: "Nullifies the next player's card effect; they still move normally." }),
      /* @__PURE__ */ jsx3(H, { children: "Piece Swap" }),
      /* @__PURE__ */ jsx3("p", { children: "Immediate, swap any two pieces, must be legal for the drawer, cannot checkmate." }),
      /* @__PURE__ */ jsx3(H, { children: "Win" }),
      /* @__PURE__ */ jsx3("p", { children: "Checkmate wins, stalemate is a draw. Cards cannot override checkmate." }),
      /* @__PURE__ */ jsx3(H, { children: "Deck list (52 cards)" }),
      /* @__PURE__ */ jsx3("div", { className: "overflow-x-auto", children: /* @__PURE__ */ jsxs3("table", { className: "rules-table", children: [
        /* @__PURE__ */ jsx3("thead", { children: /* @__PURE__ */ jsxs3("tr", { children: [
          /* @__PURE__ */ jsx3("th", { children: "Card" }),
          /* @__PURE__ */ jsx3("th", { children: "Copies" }),
          /* @__PURE__ */ jsx3("th", { children: "Effect" })
        ] }) }),
        /* @__PURE__ */ jsx3("tbody", { children: DECK_TABLE.map(([n, c, e]) => /* @__PURE__ */ jsxs3("tr", { children: [
          /* @__PURE__ */ jsx3("td", { className: "font-semibold whitespace-nowrap", children: n }),
          /* @__PURE__ */ jsx3("td", { children: c }),
          /* @__PURE__ */ jsx3("td", { children: e })
        ] }, n)) })
      ] }) }),
      /* @__PURE__ */ jsx3(H, { children: "Quick reference" }),
      /* @__PURE__ */ jsx3("p", { children: "Move \u2192 draw \u2192 resolve \u2192 pass. Check/checkmate beats cards. Illegal card = fizzle. Specials are pending and replace your move. Added pieces go on your back two ranks. Wild = piece type. Skip = nullify next card effect. Reverse = board rotation or extra turn. Piece Swap = immediate, legal, no checkmate." }),
      /* @__PURE__ */ jsx3(H, { children: "Implementation notes" }),
      /* @__PURE__ */ jsxs3("ul", { className: "list-disc pl-5 space-y-1 text-slate-300 text-[13px]", children: [
        /* @__PURE__ */ jsx3("li", { children: "A checkmating move ends the game at once \u2014 no card is drawn. The deck reshuffles from the discard pile when empty." }),
        /* @__PURE__ */ jsx3("li", { children: "Redraw chains are capped at 10. A Skip-nullified card is still drawn and shown, then discarded." }),
        /* @__PURE__ */ jsx3("li", { children: "After a pending placement is completed you still draw a card, just as after a normal move." }),
        /* @__PURE__ */ jsx3("li", { children: "If a constraint card would hit a player who is about to place a piece instead of moving, it fizzles." }),
        /* @__PURE__ */ jsx3("li", { children: "Mode B (extra turn) fizzles if the opponent is in check or you would have no legal move. Mode A swaps which colour each player controls; without Hard Mode the board turns so you play your new colour from your side, and with Hard Mode the board stays put and you play your new colour from across the table." }),
        /* @__PURE__ */ jsx3("li", { children: "Controls: tap/click a piece then its destination, or use the arrow keys to move focus and Enter/Space to select." })
      ] })
    ] })
  ] }) });
}

// src/chess-uno-hybrid-game/src/ui/StartScreen.tsx
import { useEffect as useEffect4, useMemo as useMemo4, useRef as useRef4, useState as useState5 } from "https://esm.sh/react@19.2.6";
import clsx4 from "https://esm.sh/clsx@2.1.1";

// src/chess-uno-hybrid-game/src/ui/DraftPanel.tsx
import { useMemo as useMemo3, useState as useState4 } from "https://esm.sh/react@19.2.6";
import clsx3 from "https://esm.sh/clsx@2.1.1";
import { jsx as jsx4, jsxs as jsxs4 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var FILE_ORDER = ["a", "b", "c", "d", "e", "f", "g", "h"];
var PALETTE = ["r", "b", "n"];
function DraftPanel({
  color,
  draft,
  mode,
  preset,
  onDraft,
  onPreset
}) {
  const [selType, setSelType] = useState4(null);
  const [selSquare, setSelSquare] = useState4(null);
  const report = useMemo3(() => validateDraft(draft, color), [draft, color]);
  const counts = report.counts;
  const tokensLeft = TOKEN_BUDGET - report.tokens;
  const canAfford = (t) => (TOKEN_COST[t] ?? 0) <= tokensLeft && !(t === "r" && counts.r >= 4);
  const clickSquare = (f) => {
    if (selSquare && selSquare !== f) {
      const t = draft[selSquare];
      if (t) {
        const next = { ...draft };
        delete next[selSquare];
        next[f] = t;
        onDraft(next);
      }
      setSelSquare(null);
      setSelType(null);
      return;
    }
    if (selType) {
      const next = { ...draft, [f]: selType };
      onDraft(next);
      setSelType(canAffordAfter(selType, next) ? selType : null);
      setSelSquare(null);
      return;
    }
    if (draft[f]) {
      if (selSquare === f) {
        const next = { ...draft };
        delete next[f];
        onDraft(next);
        setSelSquare(null);
      } else {
        setSelSquare(f);
      }
    }
  };
  const canAffordAfter = (t, d) => {
    const rep = validateDraft(d, color);
    return (TOKEN_COST[t] ?? 0) <= TOKEN_BUDGET - rep.tokens && !(t === "r" && rep.counts.r >= 4);
  };
  const clearSquare = (f) => {
    const next = { ...draft };
    delete next[f];
    onDraft(next);
    setSelSquare(null);
  };
  return /* @__PURE__ */ jsxs4("section", { className: "mt-5 draft-panel", "aria-label": "Mono-Army draft", children: [
    /* @__PURE__ */ jsx4("h2", { className: "sec", children: "Draft your army" }),
    /* @__PURE__ */ jsxs4("p", { className: "text-[11px] text-slate-400 mb-2", children: [
      "8 tokens to spend \u2014 rook 2, bishop/knight 1 (max 4 rooks). Bishops must alternate square colors. ",
      mode === "mirror" ? "The AI army will mirror yours file for file." : mode === "preset" ? "Pick a preset, then rearrange the pieces if you like." : "Click a piece type, then a back-rank square. Click a placed piece, then another square, to move it."
    ] }),
    /* @__PURE__ */ jsx4("div", { className: "flex gap-1.5 flex-wrap mb-3", role: "group", "aria-label": "Draft presets", children: PRESET_ORDER.map((id) => /* @__PURE__ */ jsx4(
      "button",
      {
        type: "button",
        className: clsx3("opt !py-1.5 !px-3", preset === id && "opt-active"),
        "aria-pressed": preset === id,
        onClick: () => {
          onPreset(id);
          onDraft({ ...PRESETS[id].draft });
          setSelType(null);
          setSelSquare(null);
        },
        children: /* @__PURE__ */ jsx4("b", { className: "text-xs", children: PRESETS[id].name })
      },
      id
    )) }),
    /* @__PURE__ */ jsx4("div", { className: "draft-strip", role: "group", "aria-label": "Back rank squares", children: FILE_ORDER.map((f) => {
      if (f === "d" || f === "e") {
        const t2 = f === "d" ? "q" : "k";
        return /* @__PURE__ */ jsxs4("span", { className: clsx3("draft-sq draft-fixed", f === "d" ? "sq-light" : "sq-dark"), title: `${PIECE_NAMES[t2]} \u2014 fixed`, children: [
          /* @__PURE__ */ jsx4("img", { src: pieceSrc(color, t2), alt: "", className: "w-9 h-9", draggable: false }),
          /* @__PURE__ */ jsx4("i", { children: f.toUpperCase() })
        ] }, f);
      }
      const file = f;
      const t = draft[file];
      const isDark = (file.charCodeAt(0) + (color === "w" ? 1 : 8)) % 2 === 0;
      return /* @__PURE__ */ jsxs4(
        "button",
        {
          type: "button",
          className: clsx3("draft-sq", isDark ? "sq-dark" : "sq-light", !t && "draft-empty", selSquare === file && "draft-sel"),
          onClick: () => clickSquare(file),
          onContextMenu: (e) => {
            e.preventDefault();
            if (t) clearSquare(file);
          },
          "aria-label": t ? `${f}${color === "w" ? 1 : 8}: ${PIECE_NAMES[t]}` : `${f}${color === "w" ? 1 : 8}: empty`,
          title: t ? `${PIECE_NAMES[t]} \u2014 click to select, click again to remove` : "Empty \u2014 click to place the selected piece",
          children: [
            t ? /* @__PURE__ */ jsx4("img", { src: pieceSrc(color, t), alt: "", className: "w-9 h-9 draft-piece", draggable: false }) : /* @__PURE__ */ jsx4("span", { className: "draft-empty-mark", children: "\xB7" }),
            /* @__PURE__ */ jsx4("i", { children: f.toUpperCase() })
          ]
        },
        f
      );
    }) }),
    /* @__PURE__ */ jsxs4("div", { className: "flex gap-2 mt-3 flex-wrap", role: "group", "aria-label": "Piece palette", children: [
      PALETTE.map((t) => {
        const dis = !canAfford(t) && !(selType === t);
        return /* @__PURE__ */ jsxs4(
          "button",
          {
            type: "button",
            className: clsx3("pick-btn !flex-row !py-1.5 !px-3", selType === t && "pick-btn-active", dis && "opacity-40 cursor-not-allowed"),
            disabled: dis,
            onClick: () => {
              setSelType(selType === t ? null : t);
              setSelSquare(null);
            },
            "aria-pressed": selType === t,
            children: [
              /* @__PURE__ */ jsx4("img", { src: pieceSrc(color, t), alt: "", className: "w-8 h-8" }),
              /* @__PURE__ */ jsxs4("span", { children: [
                PIECE_NAMES[t],
                " ",
                /* @__PURE__ */ jsxs4("span", { className: "text-slate-400", children: [
                  "\xB7 ",
                  TOKEN_COST[t],
                  " tok"
                ] })
              ] })
            ]
          },
          t
        );
      }),
      /* @__PURE__ */ jsx4(
        "button",
        {
          type: "button",
          className: "btn-ghost !py-1.5 !px-3 text-xs",
          onClick: () => {
            onDraft({});
            setSelType(null);
            setSelSquare(null);
          },
          children: "Clear"
        }
      )
    ] }),
    /* @__PURE__ */ jsxs4("div", { className: clsx3("draft-readout mt-3", !report.valid && report.tokens > 0 && "draft-invalid"), "aria-live": "polite", children: [
      /* @__PURE__ */ jsxs4("span", { children: [
        "Tokens ",
        /* @__PURE__ */ jsxs4("b", { className: clsx3("draft-tokens", report.tokens >= TOKEN_BUDGET && "text-emerald-300"), children: [
          report.tokens,
          "/",
          TOKEN_BUDGET
        ] }, report.tokens)
      ] }),
      /* @__PURE__ */ jsxs4("span", { children: [
        "Points ",
        /* @__PURE__ */ jsx4("b", { children: report.points })
      ] }),
      /* @__PURE__ */ jsxs4("span", { children: [
        "Pieces ",
        /* @__PURE__ */ jsxs4("b", { children: [
          report.pieces,
          "/6"
        ] })
      ] }),
      /* @__PURE__ */ jsxs4("span", { children: [
        "Rooks ",
        /* @__PURE__ */ jsxs4("b", { children: [
          counts.r,
          "/4"
        ] })
      ] }),
      /* @__PURE__ */ jsxs4("span", { children: [
        "Bishops ",
        /* @__PURE__ */ jsxs4("b", { children: [
          report.bishopDark,
          " dark / ",
          report.bishopLight,
          " light"
        ] })
      ] }),
      report.castling.kingside || report.castling.queenside ? /* @__PURE__ */ jsxs4("span", { className: "text-sky-300", children: [
        "\u265C castling ",
        report.castling.kingside ? "O-O" : "",
        report.castling.kingside && report.castling.queenside ? " \xB7 " : "",
        report.castling.queenside ? "O-O-O" : ""
      ] }) : /* @__PURE__ */ jsx4("span", { className: "text-slate-500", children: "\u265C no castling (no corner rook)" })
    ] }),
    report.valid ? /* @__PURE__ */ jsxs4("p", { className: "draft-ready", children: [
      "\u2713 Army Ready \u2014 ",
      report.points,
      " points"
    ] }) : report.tokens > 0 && /* @__PURE__ */ jsx4("ul", { className: "draft-reasons", children: report.reasons.map((r) => /* @__PURE__ */ jsxs4("li", { children: [
      "\u2715 ",
      r
    ] }, r)) })
  ] });
}

// src/chess-uno-hybrid-game/src/ui/StartScreen.tsx
import { Fragment as Fragment2, jsx as jsx5, jsxs as jsxs5 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var STANDARD_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
var FOG_START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1";
var LEVELS = [
  { id: "easy", name: "Easy", blurb: "Mostly random moves. Blunders often.", telemetry: "lookahead depth 0 \xB7 random + luck \xB7 blunders frequent", badgePiece: "p", badgeLabel: "Wooden pawn" },
  { id: "medium", name: "Medium", blurb: "Greedy one-move lookahead.", telemetry: "lookahead depth 1 \xB7 greedy \xB7 blunders occasional", badgePiece: "n", badgeLabel: "Glass knight" },
  { id: "advanced", name: "Advanced", blurb: "Depth-2 alpha-beta search.", telemetry: "lookahead depth 2 \xB7 alpha-beta \xB7 blunders rare", badgePiece: "r", badgeLabel: "Brass rook" },
  { id: "super", name: "Super", blurb: "Deeper search, quiescence, smart eval.", telemetry: "lookahead depth 3\u20134 \xB7 quiescence \xB7 blunders very rare", badgePiece: "q", badgeLabel: "Obsidian queen" },
  { id: "ultimate", name: "Ultimate", blurb: "Iterative deepening, TT, ~1.5s thinking.", telemetry: "iterative depth 5+ \xB7 transposition table \xB7 ~1.5 s", badgePiece: "k", badgeLabel: "Radiant engine king" }
];
function Emblem({ id }) {
  const s = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  switch (id) {
    case "classic":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("rect", { x: "3", y: "7", width: "8", height: "12", rx: "1.6", transform: "rotate(-14 7 13)" }),
        /* @__PURE__ */ jsx5("rect", { x: "13", y: "7", width: "8", height: "12", rx: "1.6", transform: "rotate(14 17 13)" }),
        /* @__PURE__ */ jsx5("path", { d: "M12 8v8M10 10l2-2 2 2" })
      ] });
    case "royal":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("path", { d: "M4 17L5.5 8l4 3.5L12 6l2.5 5.5 4-3.5L20 17" }),
        /* @__PURE__ */ jsx5("path", { d: "M4.5 20h15" }),
        /* @__PURE__ */ jsx5("circle", { cx: "12", cy: "4.4", r: "1.1", fill: "currentColor", stroke: "none" })
      ] });
    case "mono":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("ellipse", { cx: "12", cy: "7", rx: "7", ry: "3" }),
        /* @__PURE__ */ jsx5("path", { d: "M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7" }),
        /* @__PURE__ */ jsx5("path", { d: "M5 12v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" })
      ] });
    case "rush":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("path", { d: "M4.5 13.5L10 19 19.5 6.5" }),
        /* @__PURE__ */ jsx5("path", { d: "M4 5l1.2 1.6L4 8.2 2.8 6.6z", fill: "currentColor", stroke: "none" }),
        /* @__PURE__ */ jsx5("path", { d: "M20 4l1.2 1.6L20 7.2l-1.2-1.6z", fill: "currentColor", stroke: "none" })
      ] });
    case "crazyhouse":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("path", { d: "M4 4.5h16M4 19.5h16M6 4.5v13M18 4.5v13", opacity: "0.55" }),
        /* @__PURE__ */ jsx5("path", { d: "M12 6v8M8.8 11.2L12 14.4l3.2-3.2" })
      ] });
    case "fog":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("path", { d: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" }),
        /* @__PURE__ */ jsx5("circle", { cx: "12", cy: "12", r: "3.2" }),
        /* @__PURE__ */ jsx5("path", { d: "M12 5.5v13", opacity: "0.6", strokeDasharray: "2.2 2.2" })
      ] });
    case "progressive":
      return /* @__PURE__ */ jsx5("svg", { ...s, children: /* @__PURE__ */ jsx5("path", { d: "M4 20v-4h5v4M9.5 20v-8h5v8M15 20V7h5v13" }) });
    case "racing":
      return /* @__PURE__ */ jsxs5("svg", { ...s, children: [
        /* @__PURE__ */ jsx5("path", { d: "M6 21V4" }),
        /* @__PURE__ */ jsx5("rect", { x: "6", y: "4", width: "4.4", height: "3.6", fill: "currentColor", stroke: "none", opacity: "0.9" }),
        /* @__PURE__ */ jsx5("rect", { x: "10.4", y: "4", width: "4.4", height: "3.6", stroke: "none", fill: "currentColor", opacity: "0.35" }),
        /* @__PURE__ */ jsx5("rect", { x: "6", y: "7.6", width: "4.4", height: "3.6", stroke: "none", fill: "currentColor", opacity: "0.35" }),
        /* @__PURE__ */ jsx5("rect", { x: "10.4", y: "7.6", width: "4.4", height: "3.6", fill: "currentColor", stroke: "none", opacity: "0.9" }),
        /* @__PURE__ */ jsx5("rect", { x: "14.8", y: "4", width: "4.4", height: "3.6", fill: "currentColor", stroke: "none", opacity: "0.9" }),
        /* @__PURE__ */ jsx5("rect", { x: "14.8", y: "7.6", width: "4.4", height: "3.6", stroke: "none", fill: "currentColor", opacity: "0.35" })
      ] });
  }
}
var VARIANTS = [
  { id: "classic", name: "Check & Draw", subtitle: "Classic chess with the Uno-style deck \u2014 move, draw, upend the turn.", chips: ["Draw a card each turn", "52-card deck", "Reverse \xB7 swap \xB7 wilds"], accent: "#E6B450" },
  { id: "royal", name: "Royal Queen", subtitle: "The queen is royalty. Capture her, check her three times, keep her moving.", chips: ["Queen is royal", "3 checks or capture wins", "Exposed after 4 stale turns"], accent: "#F0BE4A" },
  { id: "mono", name: "Mono-Army", subtitle: "Draft your back-rank army on 8 tokens, then play chess with it.", chips: ["8-token draft", "King stays royal", "Promote to drafted pieces"], accent: "#D08A4E" },
  { id: "rush", name: "Three-Check", subtitle: "First to N total checks wins the moment the last one lands.", chips: ["Check race", "Mate wins outright", "King safety is offense"], accent: "#E4572E" },
  { id: "crazyhouse", name: "Crazyhouse", subtitle: "Drop Chess \u2014 captures join your reserve in your colour.", chips: ["Move or drop", "Reserves refill", "Mate by move or drop"], accent: "#A97FE0" },
  { id: "fog", name: "Fog of War", subtitle: "Dark Chess \u2014 you only see what your pieces can reach. Capture their king.", chips: ["Hidden enemy pieces", "No check exists", "Hunt in the dark"], accent: "#63B3A6" },
  { id: "progressive", name: "Progressive / Marseillais", subtitle: "Multi-Move Chess \u2014 several moves back-to-back every turn.", chips: ["Passing through check", "Mate on any single move", "Capture-the-king option"], accent: "#8FC16A" },
  { id: "racing", name: "Racing Kings", subtitle: "Race your king from b1 to rank 8 \u2014 first king home wins instantly.", chips: ["Kings start on b1/b8", "No check \xB7 no castling", "Adjacency blocks"], accent: "#F2B33D" }
];
var DRAFT_MODES = [
  { id: "independent", name: "Independent", blurb: "You and the AI draft separately." },
  { id: "mirror", name: "Mirror", blurb: "The AI army mirrors yours file for file." },
  { id: "preset", name: "Preset", blurb: "Start from a preset army, rearrange freely." },
  { id: "custom", name: "Custom", blurb: "Full free draft on the 8-token budget." }
];
function ChipToggle({ on, onChange, label, hint, disabled }) {
  return /* @__PURE__ */ jsxs5(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": on,
      disabled,
      onClick: () => onChange(!on),
      className: clsx4("lobby-chip-toggle", on && "lobby-chip-on", disabled && "lobby-chip-disabled"),
      title: hint,
      children: [
        /* @__PURE__ */ jsx5("span", { className: "lobby-chip-dot", "aria-hidden": true }),
        /* @__PURE__ */ jsx5("span", { children: label })
      ]
    }
  );
}
function StartScreen({
  initial,
  onStart,
  onRules,
  onPlayOnline
}) {
  const [s, setS] = useState5(initial);
  const [color, setColor] = useState5(initial.playerColor);
  const [hoverV, setHoverV] = useState5(null);
  const [settingsOpen, setSettingsOpen] = useState5(false);
  const [starting, setStarting] = useState5(false);
  const [gaugeDrag, setGaugeDrag] = useState5(false);
  const upd = (p) => setS((x) => ({ ...x, ...p }));
  const variant = s.variant ?? "classic";
  const previewId = hoverV ?? variant;
  const previewMeta = VARIANTS.find((v) => v.id === previewId) ?? VARIANTS[0];
  const deckActive = variant === "classic";
  const royalVariant = variant === "royal";
  const monoVariant = variant === "mono";
  const rushVariant = variant === "rush";
  const fogVariant = variant === "fog";
  const progVariant = variant === "progressive";
  const racingVariant = variant === "racing";
  const rushTarget = Math.max(5, Math.min(15, Math.round(s.rushTarget ?? 10)));
  const draftColor = color === "b" ? "b" : "w";
  const effDraft = s.monoDraft ?? PRESETS.standard.draft;
  const draftReport = useMemo4(() => validateDraft(effDraft, draftColor), [effDraft, draftColor]);
  const draftValid = !monoVariant || draftReport.valid;
  const levelIdx = Math.max(0, LEVELS.findIndex((l) => l.id === s.difficulty));
  const level = LEVELS[levelIdx] ?? LEVELS[0];
  const reducedMotion2 = useMemo4(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  const animOn = s.animations && !reducedMotion2;
  const previewFen = useMemo4(() => {
    switch (previewId) {
      case "mono":
        return setupBoard(effDraft, effDraft);
      case "racing":
        return RACING_START_FEN;
      case "fog":
        return FOG_START_FEN;
      default:
        return STANDARD_FEN;
    }
  }, [previewId, effDraft]);
  const fogVisible = useMemo4(() => previewId === "fog" ? computeVisibility({ fen: FOG_START_FEN }, "w") : null, [previewId]);
  const stageRef = useRef4(null);
  const boardTiltRef = useRef4(null);
  const targetRef = useRef4({ x: 0, y: 0 });
  const curRef = useRef4({ x: 0, y: 0 });
  useEffect4(() => {
    if (!animOn) {
      if (boardTiltRef.current) boardTiltRef.current.style.transform = "";
      return;
    }
    let raf = 0;
    const tick = () => {
      const c = curRef.current;
      const t = targetRef.current;
      c.x += (t.x - c.x) * 0.08;
      c.y += (t.y - c.y) * 0.08;
      const el = boardTiltRef.current;
      if (el) el.style.transform = `rotateX(${8 + c.y}deg) rotateY(${c.x}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animOn]);
  const onStageMove = (e) => {
    if (!animOn) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fx = (e.clientX - rect.left) / rect.width - 0.5;
    const fy = (e.clientY - rect.top) / rect.height - 0.5;
    targetRef.current = { x: fx * 10, y: -fy * 7 };
  };
  const onStageLeave = () => {
    targetRef.current = { x: 0, y: 0 };
  };
  const handleStart = () => {
    if (!draftValid || starting) return;
    const go = () => onStart({ ...s, variant, hardMode: deckActive && s.reverseMode === "rotate" && s.hardMode }, color);
    if (animOn) {
      setStarting(true);
      window.setTimeout(go, 480);
    } else {
      go();
    }
  };
  const onLobbyKeyDown = (e) => {
    const target = e.target;
    if (target.closest("input, textarea, select")) return;
    if (e.key === "Escape") {
      if (settingsOpen) setSettingsOpen(false);
      return;
    }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const i = VARIANTS.findIndex((v) => v.id === variant);
      const n = VARIANTS[(i + (e.key === "ArrowRight" ? 1 : VARIANTS.length - 1)) % VARIANTS.length];
      upd({ variant: n.id });
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = LEVELS[Math.min(4, Math.max(0, levelIdx + (e.key === "ArrowDown" ? 1 : -1)))];
      upd({ difficulty: n.id });
    } else if (e.key === "Enter") {
      if (target.closest("button")) return;
      e.preventDefault();
      handleStart();
    }
  };
  const gaugeRef = useRef4(null);
  const gaugeFromPointer = (e) => {
    const rect = gaugeRef.current?.getBoundingClientRect();
    if (!rect) return;
    const idx = Math.min(4, Math.max(0, Math.floor((e.clientX - rect.left) / rect.width * 5)));
    upd({ difficulty: LEVELS[idx].id });
  };
  const { grid } = parseFen(previewFen);
  let pieceSeq = 0;
  const raceDistW = previewId === "racing" ? distanceToFinish({ fen: previewFen }, "w") : 0;
  const raceDistB = previewId === "racing" ? distanceToFinish({ fen: previewFen }, "b") : 0;
  const tip = variant === "royal" ? s.threeCheck === false ? "Pure Royal Queen: only capturing her wins. Move her to a fresh square within 4 turns or she is Exposed." : "Pure Royal Queen: capture her or check her three times. Move her to a fresh square within 4 turns or she is Exposed." : variant === "mono" ? "Mono-Army: your drafted back rank is your army. Castle only with a corner rook; promote only to pieces you drafted (queen always allowed)." : rushVariant ? `Check Rush: reach ${rushTarget} total checks (or checkmate) to win. King safety is offense and defense.` : variant === "crazyhouse" ? "Crazyhouse (Drop Chess): captured pieces join your reserve in your colour \u2014 spend your turn moving OR dropping one back. Checkmate wins." : variant === "fog" ? "Fog of War (Dark Chess): you only see squares your pieces can reach. There is no check \u2014 capture the enemy king to win." : variant === "progressive" ? "Progressive / Marseillais (Multi-Move Chess): make your numbered moves back-to-back each turn. Passing through check is a weapon \u2014 mate-in-2 is routine." : variant === "racing" ? "Racing Kings: first king to the far rank wins. Clear your king\u2019s path, sprint, and block theirs \u2014 the adjacency rule is your shield." : "After each move you click the deck to draw your own card. Undo and Redo are available on every turn.";
  return /* @__PURE__ */ jsx5(
    "div",
    {
      className: clsx4("lobby", starting && "lobby-starting"),
      style: { ["--variant-accent"]: previewMeta.accent },
      tabIndex: 0,
      onKeyDown: onLobbyKeyDown,
      "aria-label": "Check and Draw lobby",
      children: /* @__PURE__ */ jsxs5("div", { className: "lobby-frame", children: [
        /* @__PURE__ */ jsxs5("section", { className: "lobby-stage", ref: stageRef, onPointerMove: onStageMove, onPointerLeave: onStageLeave, "aria-label": "Variant preview", children: [
          /* @__PURE__ */ jsxs5("div", { className: "lobby-stage-head", children: [
            /* @__PURE__ */ jsxs5("div", { children: [
              /* @__PURE__ */ jsx5("p", { className: "lobby-eyebrow", children: "Chess \xB7 Cards \xB7 Chaos" }),
              /* @__PURE__ */ jsxs5("h1", { className: "lobby-logo", children: [
                "Check ",
                /* @__PURE__ */ jsx5("span", { className: "lobby-logo-amp", children: "&" }),
                " Draw"
              ] })
            ] }),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-stage-variant", children: [
              /* @__PURE__ */ jsx5("span", { className: "lobby-stage-variant-name", children: previewMeta.name }),
              /* @__PURE__ */ jsx5("span", { className: "lobby-stage-variant-sub", children: previewMeta.subtitle })
            ] }, previewId)
          ] }),
          /* @__PURE__ */ jsxs5("div", { className: "lobby-board-zone", children: [
            previewId === "crazyhouse" && /* @__PURE__ */ jsxs5(Fragment2, { children: [
              /* @__PURE__ */ jsxs5("div", { className: "lobby-tray lobby-tray-left", "aria-hidden": true, children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-tray-label", children: "Reserve" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("b", "q"), alt: "" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("b", "n"), alt: "" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("b", "p"), alt: "" })
              ] }),
              /* @__PURE__ */ jsxs5("div", { className: "lobby-tray lobby-tray-right", "aria-hidden": true, children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-tray-label", children: "Reserve" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("w", "q"), alt: "" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("w", "n"), alt: "" }),
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("w", "p"), alt: "" })
              ] })
            ] }),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-board-tilt", ref: boardTiltRef, children: [
              /* @__PURE__ */ jsx5("div", { className: clsx4("lobby-board-frame", animOn && "lobby-idle-float"), children: /* @__PURE__ */ jsx5("div", { className: "lobby-board", role: "img", "aria-label": `${previewMeta.name} starting setup preview`, children: grid.map(
                (row, r) => row.map((ch, c) => {
                  const sq = `${"abcdefgh"[c]}${8 - r}`;
                  const light = (r + c) % 2 === 0;
                  const isFogSq = fogVisible && !fogVisible.has(sq);
                  const pc = ch && !isFogSq ? ch : null;
                  const isQueen = pc?.toLowerCase() === "q";
                  const idx = pc ? pieceSeq++ : -1;
                  return /* @__PURE__ */ jsxs5(
                    "div",
                    {
                      className: clsx4(
                        "lobby-sq",
                        light ? "lobby-sq-light" : "lobby-sq-dark",
                        isFogSq && "lobby-sq-fog",
                        previewId === "racing" && (r === 0 || r === 7) && "lobby-sq-finish",
                        isQueen && previewId === "royal" && "lobby-sq-crowned"
                      ),
                      children: [
                        pc && /* @__PURE__ */ jsx5(
                          "img",
                          {
                            src: pieceSrc(pc === pc.toUpperCase() ? "w" : "b", pc.toLowerCase()),
                            alt: "",
                            draggable: false,
                            className: clsx4(animOn && "lobby-piece-in"),
                            style: animOn ? { animationDelay: `${idx * 15}ms` } : void 0
                          }
                        ),
                        isQueen && previewId === "royal" && /* @__PURE__ */ jsxs5("span", { className: "lobby-crown-badge", "aria-hidden": true, children: [
                          "\u265B",
                          /* @__PURE__ */ jsxs5("i", { className: "lobby-pips", children: [
                            /* @__PURE__ */ jsx5("b", {}),
                            /* @__PURE__ */ jsx5("b", {}),
                            /* @__PURE__ */ jsx5("b", {}),
                            /* @__PURE__ */ jsx5("b", {})
                          ] })
                        ] }),
                        previewId === "racing" && sq === "d8" && /* @__PURE__ */ jsx5("span", { className: "lobby-finish-crown", "aria-hidden": true, children: "\u{1F451}" }),
                        previewId === "racing" && sq === "d1" && /* @__PURE__ */ jsx5("span", { className: "lobby-finish-crown", "aria-hidden": true, children: "\u{1F451}" })
                      ]
                    },
                    sq
                  );
                })
              ) }) }, previewId),
              previewId === "classic" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-tr", children: "52-card deck" }),
              previewId === "royal" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-tr", children: "\u265B crown is royal" }),
              previewId === "mono" && /* @__PURE__ */ jsxs5("div", { className: "lobby-hud lobby-hud-tr lobby-mono-num", children: [
                draftReport.tokens,
                " / 8 tokens"
              ] }),
              previewId === "rush" && /* @__PURE__ */ jsxs5("div", { className: "lobby-hud lobby-hud-tr lobby-mono-num", children: [
                "0 / ",
                rushTarget,
                " checks"
              ] }),
              previewId === "crazyhouse" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-tr", children: "reserves live" }),
              previewId === "fog" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-tr", children: "\u{1F441} dark chess" }),
              previewId === "progressive" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-tr lobby-mono-num", children: (s.progSubmode ?? "marseillais") === "progressive" ? "turn 1 \xB7 1 move" : "move 1 of 2" }),
              previewId === "racing" && /* @__PURE__ */ jsxs5("div", { className: "lobby-hud lobby-hud-tr lobby-mono-num", children: [
                "White ",
                raceDistW,
                " \u2022 Black ",
                raceDistB
              ] }),
              previewId === "fog" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-bl", children: "you see: your pieces\u2019 reach" }),
              previewId === "racing" && /* @__PURE__ */ jsx5("div", { className: "lobby-hud lobby-hud-bl", children: "\u{1F3C1} finish ranks" })
            ] }),
            previewId === "classic" && /* @__PURE__ */ jsxs5("div", { className: "lobby-classic-side", "aria-hidden": true, children: [
              /* @__PURE__ */ jsxs5("div", { className: "lobby-deck-stack", children: [
                /* @__PURE__ */ jsx5("i", {}),
                /* @__PURE__ */ jsx5("i", {}),
                /* @__PURE__ */ jsx5("i", { className: "lobby-deck-top", children: "?" }),
                animOn && /* @__PURE__ */ jsx5("i", { className: "lobby-ghost-card", children: "7" })
              ] }),
              /* @__PURE__ */ jsxs5("div", { className: clsx4("lobby-fcards", animOn && "lobby-fcards-idle"), children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-fcard lobby-fcard-red", style: { "--rot": "-14deg" }, children: "7" }),
                /* @__PURE__ */ jsx5("span", { className: "lobby-fcard lobby-fcard-blue", style: { "--rot": "-5deg" }, children: "\u21A9" }),
                /* @__PURE__ */ jsx5("span", { className: "lobby-fcard lobby-fcard-green", style: { "--rot": "4deg" }, children: "+2" }),
                /* @__PURE__ */ jsx5("span", { className: "lobby-fcard lobby-fcard-wild", style: { "--rot": "13deg" }, children: "WILD" })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ jsx5("p", { className: "lobby-stage-tip", children: tip })
        ] }),
        /* @__PURE__ */ jsxs5("section", { className: "lobby-dock", "aria-label": "Match setup", children: [
          /* @__PURE__ */ jsxs5("div", { className: "lobby-dock-scroll", children: [
            /* @__PURE__ */ jsxs5("div", { className: "lobby-dock-head", children: [
              /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Variant" }),
              /* @__PURE__ */ jsx5("span", { className: "lobby-dock-hint", children: "\u2190 \u2192 keys cycle" })
            ] }),
            /* @__PURE__ */ jsx5("div", { className: "lobby-rack", role: "tablist", "aria-label": "Variant", children: VARIANTS.map((v) => /* @__PURE__ */ jsxs5(
              "button",
              {
                role: "tab",
                "aria-selected": variant === v.id,
                className: clsx4("lobby-tab", variant === v.id && "lobby-tab-active"),
                onClick: () => upd({ variant: v.id }),
                onMouseEnter: () => setHoverV(v.id),
                onMouseLeave: () => setHoverV(null),
                onFocus: () => setHoverV(v.id),
                onBlur: () => setHoverV(null),
                children: [
                  /* @__PURE__ */ jsx5("span", { className: "lobby-tab-emblem", children: /* @__PURE__ */ jsx5(Emblem, { id: v.id }) }),
                  /* @__PURE__ */ jsx5("span", { className: "lobby-tab-name", children: v.name })
                ]
              },
              v.id
            )) }),
            /* @__PURE__ */ jsxs5("p", { className: "lobby-active-line", children: [
              /* @__PURE__ */ jsx5("b", { children: previewMeta.name }),
              " \u2014 ",
              previewMeta.subtitle
            ] }, variant),
            /* @__PURE__ */ jsx5("div", { className: "lobby-rule-chips", children: previewMeta.chips.map((chip) => /* @__PURE__ */ jsx5("span", { className: "lobby-rule-chip", children: chip }, chip)) }, `${variant}-chips`),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-dock-head", children: [
              /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "AI opponent" }),
              /* @__PURE__ */ jsx5("span", { className: "lobby-dock-hint", children: "\u2191 \u2193 keys" })
            ] }),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-gauge-row", children: [
              /* @__PURE__ */ jsxs5("div", { className: "lobby-ai-badge", title: level.badgeLabel, children: [
                /* @__PURE__ */ jsx5("img", { src: pieceSrc("w", level.badgePiece), alt: "", draggable: false }),
                /* @__PURE__ */ jsx5("span", { children: level.badgeLabel })
              ] }, s.difficulty),
              /* @__PURE__ */ jsxs5("div", { className: "lobby-gauge-main", children: [
                /* @__PURE__ */ jsx5(
                  "div",
                  {
                    className: "lobby-gauge",
                    ref: gaugeRef,
                    role: "slider",
                    "aria-label": "AI difficulty",
                    "aria-valuemin": 1,
                    "aria-valuemax": 5,
                    "aria-valuenow": levelIdx + 1,
                    "aria-valuetext": level.name,
                    tabIndex: 0,
                    onPointerDown: (e) => {
                      setGaugeDrag(true);
                      e.target.setPointerCapture?.(e.pointerId);
                      gaugeFromPointer(e);
                    },
                    onPointerMove: (e) => {
                      if (gaugeDrag) gaugeFromPointer(e);
                    },
                    onPointerUp: () => setGaugeDrag(false),
                    children: LEVELS.map((l, i) => /* @__PURE__ */ jsx5(
                      "button",
                      {
                        type: "button",
                        className: clsx4("lobby-gauge-seg", i <= levelIdx && "lobby-gauge-on"),
                        style: { transitionDelay: `${i * 18}ms` },
                        "aria-pressed": s.difficulty === l.id,
                        "aria-label": l.name,
                        onClick: () => upd({ difficulty: l.id }),
                        onMouseEnter: () => upd({ difficulty: l.id }),
                        children: i + 1
                      },
                      l.id
                    ))
                  }
                ),
                /* @__PURE__ */ jsxs5("div", { className: "lobby-gauge-readout", children: [
                  /* @__PURE__ */ jsx5("b", { children: level.name }),
                  /* @__PURE__ */ jsx5("span", { className: "lobby-mono-num", children: level.telemetry })
                ] }, s.difficulty),
                /* @__PURE__ */ jsx5("p", { className: "lobby-gauge-blurb", children: level.blurb })
              ] })
            ] }),
            /* @__PURE__ */ jsx5("div", { className: "lobby-dock-head", children: /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Play as" }) }),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-coins", role: "radiogroup", "aria-label": "Play as", children: [
              /* @__PURE__ */ jsxs5("button", { type: "button", role: "radio", "aria-checked": color === "w", className: clsx4("lobby-coin", color === "w" && "lobby-coin-active"), onClick: () => setColor("w"), children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-coin-face lobby-coin-white", children: /* @__PURE__ */ jsx5("img", { src: pieceSrc("w", "k"), alt: "", draggable: false }) }, `w-${color === "w"}`),
                /* @__PURE__ */ jsx5("span", { children: "White" })
              ] }),
              /* @__PURE__ */ jsxs5("button", { type: "button", role: "radio", "aria-checked": color === "auto", className: clsx4("lobby-coin", color === "auto" && "lobby-coin-active"), onClick: () => setColor("auto"), children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-coin-face lobby-coin-auto", children: /* @__PURE__ */ jsx5("svg", { width: "26", height: "26", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", "aria-hidden": true, children: /* @__PURE__ */ jsx5("path", { d: "M4 8h13l-3-3M20 16H7l3 3" }) }) }, `a-${color === "auto"}`),
                /* @__PURE__ */ jsx5("span", { children: "Auto" })
              ] }),
              /* @__PURE__ */ jsxs5("button", { type: "button", role: "radio", "aria-checked": color === "b", className: clsx4("lobby-coin", color === "b" && "lobby-coin-active"), onClick: () => setColor("b"), children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-coin-face lobby-coin-black", children: /* @__PURE__ */ jsx5("img", { src: pieceSrc("b", "k"), alt: "", draggable: false }) }, `b-${color === "b"}`),
                /* @__PURE__ */ jsx5("span", { children: "Black" })
              ] })
            ] }),
            /* @__PURE__ */ jsxs5("div", { className: "lobby-modifiers", children: [
              deckActive && /* @__PURE__ */ jsxs5("section", { "aria-label": "Reverse card mode", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Reverse cards" }),
                /* @__PURE__ */ jsx5("div", { className: "lobby-seg", children: [
                  ["rotate", "Board rotation", "You take the other player\u2019s pieces"],
                  ["extra", "Extra turn", "Drawer moves again"]
                ].map(([id, n, h]) => /* @__PURE__ */ jsx5("button", { type: "button", title: h, className: clsx4("lobby-seg-btn", s.reverseMode === id && "lobby-seg-active"), "aria-pressed": s.reverseMode === id, onClick: () => upd({ reverseMode: id }), children: n }, id)) })
              ] }),
              royalVariant && /* @__PURE__ */ jsxs5("section", { "aria-label": "Royal Queen options", className: "lobby-mod-row", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Match option" }),
                /* @__PURE__ */ jsx5(
                  ChipToggle,
                  {
                    on: s.threeCheck ?? true,
                    onChange: (v) => upd({ threeCheck: v }),
                    label: "Three-check win",
                    hint: "Give check 3 times in total and you win at once. Off: checks never win \u2014 only capturing the queen does."
                  }
                )
              ] }),
              monoVariant && /* @__PURE__ */ jsxs5(Fragment2, { children: [
                /* @__PURE__ */ jsxs5("section", { "aria-label": "Draft mode", children: [
                  /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Draft mode" }),
                  /* @__PURE__ */ jsx5("div", { className: "lobby-seg lobby-seg-4", children: DRAFT_MODES.map((m) => /* @__PURE__ */ jsx5("button", { type: "button", title: m.blurb, className: clsx4("lobby-seg-btn", (s.monoDraftMode ?? "independent") === m.id && "lobby-seg-active"), "aria-pressed": (s.monoDraftMode ?? "independent") === m.id, onClick: () => upd({ monoDraftMode: m.id }), children: m.name }, m.id)) })
                ] }),
                /* @__PURE__ */ jsx5(
                  DraftPanel,
                  {
                    color: draftColor,
                    draft: s.monoDraft ?? {},
                    mode: s.monoDraftMode ?? "independent",
                    preset: s.monoPreset,
                    onDraft: (d) => upd({ monoDraft: d }),
                    onPreset: (p) => upd({ monoPreset: p })
                  }
                )
              ] }),
              rushVariant && /* @__PURE__ */ jsxs5("section", { "aria-label": "Three-Check target", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Target checks" }),
                /* @__PURE__ */ jsxs5("div", { className: "lobby-rush-row", children: [
                  /* @__PURE__ */ jsx5(
                    "input",
                    {
                      type: "range",
                      min: 5,
                      max: 15,
                      step: 1,
                      value: rushTarget,
                      onChange: (e) => upd({ rushTarget: Number(e.target.value) }),
                      className: "lobby-rush-slider",
                      "aria-label": "Target number of checks to win"
                    }
                  ),
                  /* @__PURE__ */ jsxs5("span", { className: "lobby-rush-val lobby-mono-num", children: [
                    "\u{1F3AF} ",
                    rushTarget
                  ] })
                ] }),
                /* @__PURE__ */ jsx5("div", { className: "lobby-seg", children: [
                  [5, "Blitz \xB7 5"],
                  [10, "Standard \xB7 10"],
                  [15, "Marathon \xB7 15"]
                ].map(([n, label]) => /* @__PURE__ */ jsx5("button", { type: "button", className: clsx4("lobby-seg-btn", rushTarget === n && "lobby-seg-active"), "aria-pressed": rushTarget === n, onClick: () => upd({ rushTarget: n }), children: label }, n)) }),
                /* @__PURE__ */ jsxs5("p", { className: "lobby-mod-note", children: [
                  "First to ",
                  rushTarget,
                  " total checks wins the moment the ",
                  rushTarget,
                  "th lands \u2014 checkmate still wins outright."
                ] })
              ] }),
              fogVariant && /* @__PURE__ */ jsxs5("section", { "aria-label": "Fog of War assists", className: "lobby-mod-row", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Assists" }),
                /* @__PURE__ */ jsxs5("div", { className: "lobby-chip-row", children: [
                  /* @__PURE__ */ jsx5(ChipToggle, { on: s.fogThreatWarning ?? false, onChange: (v) => upd({ fogThreatWarning: v }), label: "Threat warning", hint: "Dotted border on fog squares next to your king" }),
                  /* @__PURE__ */ jsx5(ChipToggle, { on: s.fogLastSeen ?? false, onChange: (v) => upd({ fogLastSeen: v }), label: "Last-seen markers", hint: "Ghost markers where you last saw an enemy piece" })
                ] })
              ] }),
              progVariant && /* @__PURE__ */ jsx5(Fragment2, { children: /* @__PURE__ */ jsxs5("section", { "aria-label": "Progressive sub-mode", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Sub-mode" }),
                /* @__PURE__ */ jsx5("div", { className: "lobby-seg", children: [
                  ["marseillais", "Marseillais \xB7 2 per turn", "White moves once, then both sides make 2 moves every turn."],
                  ["progressive", "Progressive \xB7 +1 each turn", "White 1, Black 2, White 3, Black 4\u2026 \u2014 the move count keeps climbing."]
                ].map(([id, n, h]) => /* @__PURE__ */ jsx5("button", { type: "button", title: h, className: clsx4("lobby-seg-btn", (s.progSubmode ?? "marseillais") === id && "lobby-seg-active"), "aria-pressed": (s.progSubmode ?? "marseillais") === id, onClick: () => upd({ progSubmode: id }), children: n }, id)) }),
                /* @__PURE__ */ jsxs5("div", { className: "lobby-chip-row", children: [
                  /* @__PURE__ */ jsx5(ChipToggle, { on: s.progPassingThrough ?? true, onChange: (v) => upd({ progPassingThrough: v }), label: "Passing through check", hint: "A move may leave your king in check mid-turn if a later move this turn resolves it (never end your turn in check)" }),
                  /* @__PURE__ */ jsx5(ChipToggle, { on: s.progCaptureKing ?? false, onChange: (v) => upd({ progCaptureKing: v }), label: "Capture the king", hint: "Capturing the enemy king wins instantly \u2014 off: standard checkmate ends the game" })
                ] }),
                /* @__PURE__ */ jsx5("p", { className: "lobby-mod-note", children: "You make all your numbered moves back-to-back, then the turn passes. Checkmate can land on any single move." })
              ] }) }),
              racingVariant && /* @__PURE__ */ jsxs5("section", { "aria-label": "Racing Kings options", className: "lobby-mod-row", children: [
                /* @__PURE__ */ jsx5("span", { className: "lobby-micro", children: "Match option" }),
                /* @__PURE__ */ jsx5(
                  ChipToggle,
                  {
                    on: s.racingPathPreview ?? false,
                    onChange: (v) => upd({ racingPathPreview: v }),
                    label: "King path preview",
                    hint: "Show faint gold dots on your king's shortest route home when it is selected (off by default)"
                  }
                ),
                /* @__PURE__ */ jsx5("p", { className: "lobby-mod-note", children: "Kings race from b1/b8 \u2014 first king to the far rank wins. The gold ranks are the finish lines." })
              ] })
            ] }, variant)
          ] }),
          /* @__PURE__ */ jsxs5("div", { className: "lobby-cta-bar", children: [
            /* @__PURE__ */ jsxs5("div", { className: "lobby-settings-row", children: [
              /* @__PURE__ */ jsx5("button", { type: "button", className: "lobby-howto", onClick: onRules, children: "\u{1F4D6} How to Play" }),
              onPlayOnline && /* @__PURE__ */ jsx5("button", { type: "button", className: "lobby-howto", onClick: onPlayOnline, title: "Play people worldwide \u2014 accounts, private rooms, Quick Match and Elo", children: "\u{1F310} Play Online" }),
              /* @__PURE__ */ jsxs5(
                "button",
                {
                  type: "button",
                  className: clsx4("lobby-gear", settingsOpen && "lobby-gear-open"),
                  "aria-expanded": settingsOpen,
                  "aria-controls": "lobby-settings-drawer",
                  onClick: () => setSettingsOpen((o) => !o),
                  children: [
                    /* @__PURE__ */ jsxs5("svg", { width: "17", height: "17", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", "aria-hidden": true, children: [
                      /* @__PURE__ */ jsx5("path", { d: "M4 7h9M17 7h3M4 17h3M11 17h9" }),
                      /* @__PURE__ */ jsx5("circle", { cx: "15", cy: "7", r: "2.2" }),
                      /* @__PURE__ */ jsx5("circle", { cx: "9", cy: "17", r: "2.2" })
                    ] }),
                    "Table settings"
                  ]
                }
              )
            ] }),
            /* @__PURE__ */ jsx5("div", { id: "lobby-settings-drawer", className: clsx4("lobby-drawer", settingsOpen && "lobby-drawer-open"), "aria-hidden": !settingsOpen, children: /* @__PURE__ */ jsxs5("div", { className: "lobby-chip-row", children: [
              /* @__PURE__ */ jsx5(ChipToggle, { on: s.animations, onChange: (v) => upd({ animations: v }), label: "Animations", hint: "Honors your reduced-motion setting by default" }),
              /* @__PURE__ */ jsx5(ChipToggle, { on: s.sound, onChange: (v) => upd({ sound: v }), label: "Sound", hint: "Soft synthesized effects" }),
              /* @__PURE__ */ jsx5(ChipToggle, { on: s.colorblind, onChange: (v) => upd({ colorblind: v }), label: "Colorblind palette", hint: "Blue / orange board" }),
              deckActive && /* @__PURE__ */ jsx5(
                ChipToggle,
                {
                  on: s.reverseMode === "rotate" && s.hardMode,
                  disabled: s.reverseMode !== "rotate",
                  onChange: (v) => upd({ hardMode: v }),
                  label: "Hard mode",
                  hint: "You swap colours but the board does not turn \u2014 play from across the table (Board rotation only)"
                }
              )
            ] }) }),
            /* @__PURE__ */ jsxs5(
              "button",
              {
                type: "button",
                className: "lobby-start-btn",
                disabled: !draftValid,
                title: draftValid ? void 0 : "Fix the draft first \u2014 see the reasons under your army",
                onClick: handleStart,
                children: [
                  /* @__PURE__ */ jsx5("span", { children: "Start Match" }),
                  /* @__PURE__ */ jsxs5("span", { className: "lobby-start-sub lobby-mono-num", children: [
                    previewMeta.name,
                    " \xB7 ",
                    level.name,
                    " \xB7 ",
                    color === "auto" ? "auto side" : color === "w" ? "White" : "Black"
                  ] })
                ]
              }
            )
          ] })
        ] })
      ] })
    }
  );
}

// src/chess-uno-hybrid-game/src/ui/OnlineLobby.tsx
import { useCallback as useCallback2, useEffect as useEffect5, useRef as useRef5, useState as useState6 } from "https://esm.sh/react@19.2.6";
import clsx5 from "https://esm.sh/clsx@2.1.1";

// src/chess-uno-hybrid-game/src/ui/onlineClient.ts
var TOKEN_KEY = "checkdraw.online.token.v1";
var USER_KEY = "checkdraw.online.user.v1";
function lsGet(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k, v) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
  }
}
var OnlineClient = class {
  user = null;
  token = null;
  socket = null;
  connecting = null;
  listeners = /* @__PURE__ */ new Set();
  intentional = false;
  attempt = 0;
  reconnectTimer = null;
  constructor() {
    this.token = lsGet(TOKEN_KEY);
    const cached = lsGet(USER_KEY);
    if (cached) {
      try {
        this.user = JSON.parse(cached);
      } catch {
        this.user = null;
      }
    }
  }
  subscribe(fn) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  emit(ev) {
    this.listeners.forEach((fn) => {
      try {
        fn(ev);
      } catch {
      }
    });
  }
  get authed() {
    return !!this.user;
  }
  rootObj() {
    return globalThis.root ?? null;
  }
  get available() {
    return typeof this.rootObj()?.createServerSocket === "function";
  }
  /** Ensure the socket is open and the session (if any) is bound server-side. */
  ensureSocket() {
    if (this.socket && this.socket.readyState === 1) return Promise.resolve(true);
    if (this.connecting) return this.connecting;
    if (!this.available) return Promise.resolve(false);
    this.intentional = false;
    this.connecting = this.openSocket().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }
  async openSocket() {
    const root = this.rootObj();
    let sock;
    try {
      sock = root.createServerSocket();
    } catch {
      return false;
    }
    this.socket = sock;
    sock.addEventListener("message", (ev) => {
      if (this.socket !== sock) return;
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg && typeof msg === "object" && typeof msg.t === "string") this.emit(msg);
      } catch {
      }
    });
    sock.addEventListener("close", (ev) => {
      if (this.socket !== sock) return;
      this.socket = null;
      this.emit({ t: "connlost", code: ev.code });
      if (!this.intentional && ev.code !== 4403 && this.token) this.scheduleReconnect();
    });
    try {
      if (sock.opened && typeof sock.opened.then === "function") await sock.opened;
      else await new Promise((resolve, reject) => {
        const onOpen = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error("socket error"));
        };
        const cleanup = () => {
          sock.removeEventListener("open", onOpen);
          sock.removeEventListener("error", onErr);
        };
        sock.addEventListener("open", onOpen);
        sock.addEventListener("error", onErr);
      });
    } catch {
      if (this.socket === sock) this.socket = null;
      return false;
    }
    this.attempt = 0;
    if (this.token) {
      const res = await this.rawCall("hello", { token: this.token });
      if (res?.ok && res.user) {
        this.setUser(res.user);
      } else if (res?.ok) {
        this.token = null;
        lsSet(TOKEN_KEY, null);
        this.user = null;
        lsSet(USER_KEY, null);
      }
      this.emit({ t: "reconnected" });
    }
    return true;
  }
  scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(15e3, 1e3 * Math.pow(2, this.attempt)) + Math.random() * 500;
    this.attempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureSocket();
    }, delay);
  }
  async rawCall(method, args) {
    const sock = this.socket;
    if (!sock || sock.readyState !== 1 || !sock.rpc?.[method]) return null;
    try {
      const reply = await sock.rpc[method](JSON.stringify(args ?? {}));
      const parsed = typeof reply === "string" ? JSON.parse(reply) : reply;
      return parsed ?? { ok: false };
    } catch {
      return null;
    }
  }
  async call(method, args) {
    const ready = await this.ensureSocket();
    if (!ready) return { ok: false, err: "Online play is unavailable right now (no server connection). Play vs AI still works offline." };
    const res = await this.rawCall(method, args);
    if (res === null) return { ok: false, err: "Connection lost \u2014 reconnecting. Your game clock keeps running; refresh this view in a moment." };
    return res;
  }
  setUser(u) {
    this.user = u;
    lsSet(USER_KEY, u ? JSON.stringify(u) : null);
    this.emit({ t: "user", user: u });
  }
  adoptSession(res) {
    if (res.ok) {
      if (typeof res.token === "string") {
        this.token = res.token;
        lsSet(TOKEN_KEY, res.token);
      }
      if (res.user) this.setUser(res.user);
    }
    return res;
  }
  async signup(username, password) {
    return this.adoptSession(await this.call("signup", { username, password }));
  }
  async login(username, password) {
    return this.adoptSession(await this.call("login", { username, password }));
  }
  async guest() {
    return this.adoptSession(await this.call("guest", {}));
  }
  async upgrade(username, password) {
    const res = await this.call("upgrade", { username, password });
    if (res.ok && res.user) this.setUser(res.user);
    return res;
  }
  async updateProfile(args) {
    const res = await this.call("updateProfile", args);
    if (res.ok && res.user) this.setUser(res.user);
    return res;
  }
  async logout() {
    try {
      await this.rawCall("logout", {});
    } catch {
    }
    this.token = null;
    lsSet(TOKEN_KEY, null);
    this.intentional = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.socket?.close(1e3);
    } catch {
    }
    this.socket = null;
    this.setUser(null);
  }
  async intent(gameId, intent) {
    const cid = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    return this.call("intent", { gameId, cid, intent });
  }
};
var onlineClient = new OnlineClient();
function roomShareLink(code) {
  const name = window.generatorName;
  const base = name ? `https://perchance.org/${name}` : window.location.href.split("#")[0];
  return `${base}#room=${code}`;
}
var TIME_CONTROLS = [
  { label: "1+0", group: "Bullet" },
  { label: "2+1", group: "Bullet" },
  { label: "3+2", group: "Blitz" },
  { label: "5+0", group: "Blitz" },
  { label: "5+3", group: "Blitz" },
  { label: "10+0", group: "Rapid" },
  { label: "10+5", group: "Rapid" },
  { label: "15+10", group: "Rapid" },
  { label: "30+0", group: "Classical" },
  { label: "\u221E", group: "Casual" }
];
var VARIANT_NAMES = {
  classic: "Check & Draw",
  royal: "Royal Queen",
  mono: "Mono-Army",
  rush: "Three-Check",
  crazyhouse: "Crazyhouse",
  fog: "Fog of War",
  progressive: "Progressive / Marseillais",
  racing: "Racing Kings"
};

// src/chess-uno-hybrid-game/src/ui/OnlineLobby.tsx
import { Fragment as Fragment3, jsx as jsx6, jsxs as jsxs6 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var TAB_LABELS = {
  quick: "Quick Match",
  private: "Private Room",
  lobbies: "Open Lobbies",
  leaderboard: "Leaderboard",
  profile: "Profile"
};
var VARIANT_IDS = ["classic", "royal", "mono", "rush", "crazyhouse", "fog", "progressive", "racing"];
var ELO_KEY_FOR = {
  classic: "check_and_draw",
  royal: "royal_queen",
  mono: "mono_army",
  rush: "three_check",
  crazyhouse: "crazyhouse",
  fog: "fog_of_war",
  progressive: "progressive_marseillais",
  racing: "racing_kings"
};
var AVATAR_COLORS = ["#E6B450", "#F2C14E", "#C97B4A", "#E4572E", "#9B6DD6", "#5DA9A7", "#7FB069", "#4A90D9", "#D94F70", "#9AA3AD"];
function usernameCheck(raw) {
  const name = raw.trim();
  if (!name) return { ok: false, msg: "" };
  if (name.length < 3) return { ok: false, msg: "Username needs at least 3 characters." };
  if (name.length > 20) return { ok: false, msg: "Username is limited to 20 characters." };
  if (!/^[A-Za-z0-9_ -]+$/.test(name)) return { ok: false, msg: "Use letters, numbers, underscore or hyphen." };
  return { ok: true, msg: "" };
}
function passwordScore(p) {
  if (!p) return 0;
  let s = p.length >= 6 ? 1 : 0;
  if (p.length >= 10) s += 1;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s += 1;
  if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s += 1;
  return Math.max(1, Math.min(4, s));
}
var TICKER_ITEMS = [
  "Ranked Lobby \u2022 5+3 Blitz \u2022 Check & Draw",
  "Private Room \u2022 Racing Kings",
  "Fog of War \u2022 Unranked",
  "Quick Match \u2022 Royal Queen \u2022 3+2",
  "Open Lobby \u2022 Three-Check Rush \u2022 5+0"
];
var ARENA_BADGES = [
  { icon: "\u265B", label: "Royal Queen", x: 4, y: 10 },
  { icon: "\u{1F32B}\uFE0F", label: "Fog of War", x: 80, y: 6 },
  { icon: "\u{1F3C1}", label: "Racing Kings", x: 84, y: 76 },
  { icon: "\u25CF\u25CF\u25CF", label: "Three-Check", x: 0, y: 80 }
];
var ARENA_PIECES = [
  { sq: 0, c: "b", t: "r" },
  { sq: 2, c: "b", t: "b" },
  { sq: 3, c: "b", t: "q" },
  { sq: 4, c: "b", t: "k" },
  { sq: 5, c: "b", t: "b" },
  { sq: 6, c: "b", t: "n" },
  { sq: 11, c: "b", t: "p" },
  { sq: 12, c: "b", t: "p" },
  { sq: 13, c: "b", t: "p" },
  { sq: 19, c: "b", t: "p" },
  { sq: 27, c: "b", t: "n" },
  { sq: 36, c: "w", t: "n" },
  { sq: 44, c: "w", t: "p" },
  { sq: 51, c: "w", t: "p" },
  { sq: 52, c: "w", t: "p" },
  { sq: 53, c: "w", t: "p" },
  { sq: 59, c: "w", t: "q" },
  { sq: 60, c: "w", t: "k" },
  { sq: 61, c: "w", t: "b" },
  { sq: 62, c: "w", t: "n" },
  { sq: 63, c: "w", t: "r" }
];
var SUGGESTED_HANDLES = ["knight_rider42", "queen_slayer7", "gambit_ghost", "rook_runner", "brass_bishop"];
var OAUTH_PROVIDERS = [];
function fmtDate(ts) {
  try {
    return new Date(ts).toLocaleDateString(void 0, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return "";
  }
}
function winRate(r) {
  if (!r.games) return "\u2014";
  return Math.round(r.wins / r.games * 100) + "%";
}
function OnlineLobby({
  onEnterGame,
  onBack,
  applyPrefs,
  initialCode
}) {
  const [user, setUser] = useState6(null);
  const [sessionChecked, setSessionChecked] = useState6(false);
  const [tab, setTab] = useState6("quick");
  const [menuOpen, setMenuOpen] = useState6(false);
  const [notice, setNotice] = useState6(null);
  const [available] = useState6(() => onlineClient.available);
  const [navDir, setNavDir] = useState6("fwd");
  const [lobbyFilter, setLobbyFilter] = useState6("all");
  const [authMode, setAuthMode] = useState6("signup");
  const [authName, setAuthName] = useState6("");
  const [authPass, setAuthPass] = useState6("");
  const [authErr, setAuthErr] = useState6(null);
  const [authBusy, setAuthBusy] = useState6(false);
  const [showPass, setShowPass] = useState6(false);
  const [capsLock, setCapsLock] = useState6(false);
  const [infoOpen, setInfoOpen] = useState6(false);
  const [shaking, setShaking] = useState6(false);
  const [authSuccess, setAuthSuccess] = useState6(null);
  const [tickerIdx, setTickerIdx] = useState6(0);
  const [suggestedHandle] = useState6(() => SUGGESTED_HANDLES[Math.floor(Math.random() * SUGGESTED_HANDLES.length)]);
  const [authAnimOn] = useState6(() => {
    try {
      const s = JSON.parse(localStorage.getItem("checkdraw.save.v1") ?? "null")?.settings;
      if (s?.animations === false) return false;
    } catch {
    }
    return !(typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  });
  const [qVariant, setQVariant] = useState6("classic");
  const [qTc, setQTc] = useState6("3+2");
  const [qRanked, setQRanked] = useState6(true);
  const [searching, setSearching] = useState6(false);
  const [searchSecs, setSearchSecs] = useState6(0);
  const [pVariant, setPVariant] = useState6("classic");
  const [pColor, setPColor] = useState6("random");
  const [pTc, setPTc] = useState6("5+0");
  const [pRanked, setPRanked] = useState6(false);
  const [pPublic, setPPublic] = useState6(true);
  const [reverseMode, setReverseMode] = useState6("rotate");
  const [threeCheck, setThreeCheck] = useState6(true);
  const [rushTarget, setRushTarget] = useState6(10);
  const [progSubmode, setProgSubmode] = useState6("marseillais");
  const [monoDraftMode, setMonoDraftMode] = useState6("independent");
  const [presetId, setPresetId] = useState6("standard");
  const [createdRoom, setCreatedRoom] = useState6(null);
  const [joinCode, setJoinCode] = useState6(initialCode ?? "");
  const [joinErr, setJoinErr] = useState6(null);
  const [copied, setCopied] = useState6(false);
  const [roomBusy, setRoomBusy] = useState6(false);
  const [lobbies, setLobbies] = useState6([]);
  const [lbVariant, setLbVariant] = useState6("classic");
  const [lbRows, setLbRows] = useState6([]);
  const [profile, setProfile] = useState6(null);
  const [viewProfile, setViewProfile] = useState6(null);
  const [resume, setResume] = useState6(null);
  const [onlineCount, setOnlineCount] = useState6(null);
  const [displayName, setDisplayName] = useState6("");
  const [country, setCountry] = useState6("");
  const [avatarColor, setAvatarColor] = useState6("#E6B450");
  const [prefSound, setPrefSound] = useState6(true);
  const [prefAnim, setPrefAnim] = useState6(true);
  const [prefCb, setPrefCb] = useState6(false);
  const [prefDiff, setPrefDiff] = useState6("medium");
  const [saveMsg, setSaveMsg] = useState6(null);
  const [upName, setUpName] = useState6("");
  const [upPass, setUpPass] = useState6("");
  const [upErr, setUpErr] = useState6(null);
  const userRef = useRef5(user);
  userRef.current = user;
  const tabHistRef = useRef5([]);
  const scrollPosRef = useRef5({});
  const settingsAnchorRef = useRef5(null);
  const authInFlightRef = useRef5(false);
  const pendingAuthUserRef = useRef5(null);
  const loadResume = useCallback2(async () => {
    const res = await onlineClient.call("myActive", {});
    if (res.ok && res.gameId && res.snap) setResume({ gameId: String(res.gameId), snap: res.snap });
    else setResume(null);
  }, []);
  const loadLobby = useCallback2(async () => {
    const res = await onlineClient.call("getLobby", {});
    if (res.ok) {
      setLobbies(res.games ?? []);
      if (typeof res.onlineCount === "number") setOnlineCount(res.onlineCount);
    }
  }, []);
  const loadMe = useCallback2(async () => {
    const res = await onlineClient.call("me", {});
    if (res.ok && res.profile) {
      const p = res.profile;
      setProfile(p);
      setDisplayName(p.displayName ?? p.username);
      setCountry(p.country ?? "");
      setAvatarColor(p.avatarColor ?? "#E6B450");
      setPrefSound(p.prefs?.sound ?? true);
      setPrefAnim(p.prefs?.animations ?? true);
      setPrefCb(p.prefs?.colorblind ?? false);
      setPrefDiff(p.prefs?.difficulty ?? "medium");
    }
  }, []);
  const loadLeaderboard = useCallback2(async (variant) => {
    const res = await onlineClient.call("leaderboard", { variant });
    if (res.ok) setLbRows(res.rows ?? []);
  }, []);
  const onAuthed = useCallback2((u) => {
    setUser(u);
    if (u) {
      if (u.isGuest) setQRanked(false);
      applyPrefs(u.prefs ?? {});
      void loadResume();
      void loadLobby();
      void loadMe();
    } else {
      setResume(null);
      setSearching(false);
      setCreatedRoom(null);
    }
  }, [applyPrefs, loadResume, loadLobby, loadMe]);
  useEffect5(() => {
    const unsub = onlineClient.subscribe((ev) => {
      if (ev.t === "user") {
        const u = ev.user ?? null;
        if (authInFlightRef.current && u) pendingAuthUserRef.current = u;
        else onAuthed(u);
      } else if (ev.t === "matched" && typeof ev.gameId === "string") {
        setSearching(false);
        setCreatedRoom(null);
        onEnterGame(ev.gameId);
      } else if (ev.t === "lobby") {
        setLobbies(ev.games ?? []);
      } else if (ev.t === "queueTimeout") {
        setSearching(false);
        setNotice("No opponent found in time. Try a different time control, or play vs AI from the main menu.");
      } else if (ev.t === "reconnected") {
        if (userRef.current) {
          void loadLobby();
          void loadResume();
        }
      }
    });
    void (async () => {
      const ready = await onlineClient.ensureSocket();
      if (ready && onlineClient.user) onAuthed(onlineClient.user);
      else setUser(null);
      setSessionChecked(true);
    })();
    if (initialCode) setTab("private");
    return unsub;
  }, []);
  useEffect5(() => {
    if (!searching) return;
    const id = window.setInterval(() => setSearchSecs((s) => s + 1), 1e3);
    return () => window.clearInterval(id);
  }, [searching]);
  useEffect5(() => {
    if (!authAnimOn) return;
    const id = window.setInterval(() => setTickerIdx((i) => i + 1), 3500);
    return () => window.clearInterval(id);
  }, [authAnimOn]);
  useEffect5(() => {
    if (!infoOpen) return;
    const h = (e) => {
      if (e.key === "Escape") setInfoOpen(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [infoOpen]);
  useEffect5(() => {
    if (!user) {
      setAuthSuccess(null);
      setShaking(false);
    }
  }, [user]);
  useEffect5(() => {
    if (!createdRoom) return;
    const id = window.setInterval(async () => {
      const res = await onlineClient.call("getGame", { gameId: createdRoom.gameId });
      if (res.ok && res.snap) {
        const snap = res.snap;
        if (snap.status !== "waiting") {
          setCreatedRoom(null);
          onEnterGame(createdRoom.gameId, snap);
        }
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [createdRoom, onEnterGame]);
  useEffect5(() => {
    if (tab === "lobbies" && user) void loadLobby();
    if (tab === "leaderboard" && user) void loadLeaderboard(lbVariant);
    if (tab === "profile" && user) void loadMe();
  }, [tab, lbVariant, user, loadLobby, loadLeaderboard, loadMe]);
  const switchAuthMode = (m) => {
    if (m === authMode) return;
    play("turn");
    setAuthMode(m);
    setAuthErr(null);
  };
  const finishAuth = (u, msg) => {
    play("chime");
    setAuthSuccess(msg);
    const enter = () => {
      authInFlightRef.current = false;
      onAuthed(pendingAuthUserRef.current ?? u);
      pendingAuthUserRef.current = null;
    };
    if (authAnimOn) window.setTimeout(enter, 620);
    else enter();
  };
  const authMissing = () => {
    const name = authName.trim();
    if (!name) return "Enter a username to continue.";
    if (authMode === "signup" && !usernameCheck(name).ok) return usernameCheck(name).msg;
    if (authMode === "signup" && authPass.length < 6) return "Password needs at least 6 characters.";
    if (!authPass) return "Enter your password to continue.";
    return "";
  };
  const doAuth = async () => {
    const missing = authMissing();
    if (missing) {
      setAuthErr(missing);
      setShaking(true);
      return;
    }
    authInFlightRef.current = true;
    pendingAuthUserRef.current = null;
    setAuthBusy(true);
    setAuthErr(null);
    const res = authMode === "signup" ? await onlineClient.signup(authName.trim(), authPass) : await onlineClient.login(authName.trim(), authPass);
    setAuthBusy(false);
    if (res.ok && res.user) {
      const u = res.user;
      finishAuth(u, authMode === "signup" ? "Welcome, " + u.username : "Welcome back, " + u.username);
    } else {
      authInFlightRef.current = false;
      setAuthErr(res.err ?? "Could not sign in.");
      setShaking(true);
    }
  };
  const doGuest = async () => {
    authInFlightRef.current = true;
    pendingAuthUserRef.current = null;
    setAuthBusy(true);
    setAuthErr(null);
    const res = await onlineClient.guest();
    setAuthBusy(false);
    if (res.ok && res.user) finishAuth(res.user, "Guest Pass Active");
    else {
      authInFlightRef.current = false;
      setAuthErr(res.err ?? "Could not start a guest session.");
      setShaking(true);
    }
  };
  const onAuthPointerMove = (e) => {
    if (!authAnimOn) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
    const py = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
    e.currentTarget.style.setProperty("--parX", px.toFixed(3));
    e.currentTarget.style.setProperty("--parY", py.toFixed(3));
  };
  const onAuthPointerLeave = (e) => {
    e.currentTarget.style.setProperty("--parX", "0");
    e.currentTarget.style.setProperty("--parY", "0");
  };
  const onPassKey = (e) => {
    setCapsLock(typeof e.getModifierState === "function" ? !!e.getModifierState("CapsLock") : false);
  };
  const doSignOut = async () => {
    setMenuOpen(false);
    await onlineClient.logout();
    setUser(null);
    setProfile(null);
  };
  const doQuick = async () => {
    setNotice(null);
    setSearching(true);
    setSearchSecs(0);
    const res = await onlineClient.call("quickMatch", { variant: qVariant, tcLabel: qTc, ranked: qRanked && !isGuest });
    if (!res.ok) {
      setSearching(false);
      setNotice(res.err ?? "Could not join the queue.");
      return;
    }
    if (res.gameId) {
      setSearching(false);
      onEnterGame(String(res.gameId));
    }
  };
  const doCancelQueue = async () => {
    setSearching(false);
    await onlineClient.call("cancelQueue", {});
  };
  const roomConfig = () => ({
    reverseMode,
    threeCheck,
    rushTarget,
    progSubmode,
    monoDraftMode,
    presetId
  });
  const doCreateRoom = async () => {
    setRoomBusy(true);
    setJoinErr(null);
    const res = await onlineClient.call("createRoom", {
      variant: pVariant,
      config: roomConfig(),
      tcLabel: pTc,
      color: pColor,
      ranked: pRanked,
      isPublic: pPublic
    });
    setRoomBusy(false);
    if (res.ok && res.gameId && res.code) {
      setCreatedRoom({ code: String(res.code), gameId: String(res.gameId) });
      setCopied(false);
    } else setJoinErr(res.err ?? "Could not create the room.");
  };
  const doJoin = async (codeRaw) => {
    const code = codeRaw.trim().toUpperCase();
    if (!code) return;
    setRoomBusy(true);
    setJoinErr(null);
    const res = await onlineClient.call("joinRoom", { code });
    setRoomBusy(false);
    if (res.ok && res.gameId) onEnterGame(String(res.gameId));
    else setJoinErr(res.err ?? "Could not join that room.");
  };
  const doCancelRoom = async () => {
    if (!createdRoom) return;
    await onlineClient.call("cancelRoom", { gameId: createdRoom.gameId });
    setCreatedRoom(null);
    void loadLobby();
  };
  const copyLink = async (code) => {
    const link = roomShareLink(code);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      setNotice("Copy this link manually: " + link);
    }
  };
  const saveSettings = async () => {
    const prefs = { sound: prefSound, animations: prefAnim, colorblind: prefCb, difficulty: prefDiff };
    const res = await onlineClient.updateProfile({ displayName, country, avatarColor, prefs });
    if (res.ok) {
      applyPrefs(prefs);
      if (res.user) onAuthed(res.user);
      setSaveMsg("Settings saved to your account.");
      void loadMe();
    } else setSaveMsg(res.err ?? "Could not save.");
  };
  const doUpgrade = async () => {
    setUpErr(null);
    const res = await onlineClient.upgrade(upName.trim(), upPass);
    if (res.ok && res.user) {
      onAuthed(res.user);
      void loadMe();
    } else setUpErr(res.err ?? "Could not create the account.");
  };
  const openProfile = async (username) => {
    const res = await onlineClient.call("profile", { username });
    if (res.ok && res.profile) setViewProfile(res.profile);
  };
  const goTab = (t) => {
    if (t === tab) return;
    scrollPosRef.current[tab] = window.scrollY;
    tabHistRef.current = [...tabHistRef.current.slice(-9), tab];
    setNavDir("fwd");
    setTab(t);
  };
  const goBack = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    if (viewProfile) {
      setViewProfile(null);
      return;
    }
    if (searching) {
      void doCancelQueue();
      return;
    }
    if (tab === "private" && createdRoom) {
      setCreatedRoom(null);
      void loadResume();
      return;
    }
    const prev = tabHistRef.current.pop();
    scrollPosRef.current[tab] = window.scrollY;
    setNavDir("back");
    if (prev) setTab(prev);
    else if (tab !== "quick") setTab("quick");
    else onBack();
  };
  const goBackRef = useRef5(goBack);
  goBackRef.current = goBack;
  useEffect5(() => {
    const y = scrollPosRef.current[tab];
    if (y !== void 0) window.requestAnimationFrame(() => window.scrollTo(0, y));
  }, [tab]);
  useEffect5(() => {
    if (!user) return;
    const h = (e) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
        if (menuOpen) setMenuOpen(false);
        return;
      }
      goBackRef.current();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [user, menuOpen]);
  const openReplay = async (gameId) => {
    const res = await onlineClient.call("getGame", { gameId });
    if (res.ok && res.snap) onEnterGame(gameId, res.snap);
    else setNotice(res.err ?? "That replay is no longer available.");
  };
  const isGuest = !!user?.isGuest;
  const nameCheck = usernameCheck(authName.trim());
  const pwScore = passwordScore(authPass);
  const pwLabel = authPass ? ["", "Weak Password", "Fair Password", "Strong Password", "Elite Password"][pwScore] : "";
  const formMissing = authMissing();
  const formValid = !formMissing;
  const tickerItem = TICKER_ITEMS[tickerIdx % TICKER_ITEMS.length];
  const filteredLobbies = lobbyFilter === "all" ? lobbies : lobbies.filter((g) => g.variant === lobbyFilter);
  const searchWindow = Math.min(400, 100 + Math.floor(searchSecs / 10) * 50);
  const myLbRankIdx = user ? lbRows.findIndex((r) => r.username === user.username) : -1;
  const qRating = profile?.ratings[ELO_KEY_FOR[qVariant === "random" ? "classic" : qVariant]] ?? null;
  const backLabel = !user ? "\u2190 Back to Menu" : tabHistRef.current.length > 0 ? "\u2190 Back to " + TAB_LABELS[tabHistRef.current[tabHistRef.current.length - 1]] : tab !== "quick" || searching || createdRoom ? "\u2190 Back to Quick Match" : "\u2190 Back to Main Menu";
  const tabIndex = ["quick", "private", "lobbies", "leaderboard", "profile"].indexOf(tab);
  const subHeader = (title, crumbTail) => /* @__PURE__ */ jsxs6("div", { className: "online-subhead", children: [
    /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-back-btn", onClick: goBack, "aria-label": backLabel.replace("\u2190 ", ""), children: [
      /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: "\u2190" }),
      " ",
      backLabel.replace("\u2190 ", "")
    ] }),
    /* @__PURE__ */ jsxs6("div", { className: "online-subhead-titles", children: [
      /* @__PURE__ */ jsxs6("span", { className: "online-crumb", "aria-hidden": "true", children: [
        "Lobby \u203A ",
        title,
        crumbTail ? " \u203A " + crumbTail : ""
      ] }),
      /* @__PURE__ */ jsx6("h3", { className: "online-page-title", children: title })
    ] })
  ] });
  return /* @__PURE__ */ jsxs6("div", { className: "online-shell", children: [
    /* @__PURE__ */ jsxs6("header", { className: "online-head", children: [
      /* @__PURE__ */ jsxs6("div", { className: "online-head-left", children: [
        /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-back-btn", onClick: () => user ? goBack() : onBack(), "aria-label": backLabel.replace("\u2190 ", ""), children: [
          /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: "\u2190" }),
          " ",
          backLabel.replace("\u2190 ", "")
        ] }),
        /* @__PURE__ */ jsxs6("span", { className: "online-logo", title: "Check & Draw \u2014 Online", children: [
          /* @__PURE__ */ jsx6("span", { className: "text-2xl", children: "\u265E" }),
          /* @__PURE__ */ jsxs6("span", { className: "font-extrabold tracking-tight", children: [
            "Check ",
            /* @__PURE__ */ jsx6("span", { className: "text-amber-300", children: "&" }),
            " Draw"
          ] }),
          /* @__PURE__ */ jsx6("span", { className: "chip", children: "\u{1F310} Online" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs6("div", { className: "flex items-center gap-2", children: [
        onlineCount !== null && /* @__PURE__ */ jsxs6("span", { className: "online-presence-pill", title: "Players online now", children: [
          /* @__PURE__ */ jsx6("i", { "aria-hidden": "true" }),
          onlineCount,
          " online"
        ] }),
        user && /* @__PURE__ */ jsxs6("div", { className: "online-account-wrap", children: [
          /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-account-btn", onClick: () => setMenuOpen((o) => !o), "aria-haspopup": "menu", "aria-expanded": menuOpen, children: [
            /* @__PURE__ */ jsx6("span", { className: "online-avatar", style: { background: user.avatarColor }, children: user.username.slice(0, 1).toUpperCase() }),
            /* @__PURE__ */ jsx6("span", { className: "max-w-[10rem] truncate", children: user.username }),
            isGuest && /* @__PURE__ */ jsx6("span", { className: "chip", children: "Guest" }),
            /* @__PURE__ */ jsx6("span", { "aria-hidden": true, children: "\u25BE" })
          ] }),
          menuOpen && /* @__PURE__ */ jsxs6("div", { className: "online-menu", role: "menu", children: [
            /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => {
              setMenuOpen(false);
              goTab("profile");
            }, children: "\u{1F464} Profile & Stats" }),
            /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => {
              setMenuOpen(false);
              goTab("profile");
            }, children: "\u{1F558} Match History" }),
            /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => {
              setMenuOpen(false);
              goTab("profile");
              window.setTimeout(() => settingsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
            }, children: "\u2699\uFE0F Settings" }),
            /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => void doSignOut(), children: "\u{1F6AA} Sign Out" })
          ] })
        ] })
      ] })
    ] }),
    notice && /* @__PURE__ */ jsxs6("div", { className: "online-notice", role: "status", children: [
      notice,
      " ",
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => setNotice(null), "aria-label": "Dismiss", children: "\u2715" })
    ] }),
    !available && /* @__PURE__ */ jsx6("div", { className: "online-notice online-notice-warn", children: "Online play needs the generator page on perchance.org (the editor preview still works via its local server). Play vs AI works everywhere." }),
    !sessionChecked ? /* @__PURE__ */ jsx6("main", { className: "online-auth-wrap", children: /* @__PURE__ */ jsx6("div", { className: "panel online-auth", role: "status", children: "Connecting to the game server\u2026" }) }) : !user ? /* @__PURE__ */ jsxs6(
      "main",
      {
        className: clsx5("online-auth-stage", !authAnimOn && "no-anim"),
        onPointerMove: onAuthPointerMove,
        onPointerLeave: onAuthPointerLeave,
        children: [
          /* @__PURE__ */ jsxs6("section", { className: "online-arena", "aria-hidden": "true", children: [
            /* @__PURE__ */ jsxs6("div", { className: "online-arena-head", children: [
              /* @__PURE__ */ jsxs6("span", { className: "online-arena-brand", children: [
                "\u265E Check ",
                /* @__PURE__ */ jsx6("span", { className: "online-arena-amp", children: "&" }),
                " Draw"
              ] }),
              /* @__PURE__ */ jsxs6("span", { className: "online-arena-live", children: [
                /* @__PURE__ */ jsx6("i", {}),
                " Worldwide Arena"
              ] })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "online-arena-zone", children: [
              /* @__PURE__ */ jsx6("div", { className: "online-orbit-ring" }),
              ARENA_BADGES.map((b) => /* @__PURE__ */ jsxs6("span", { className: "online-arena-badge", style: { left: b.x + "%", top: b.y + "%" }, children: [
                /* @__PURE__ */ jsx6("span", { "aria-hidden": true, children: b.icon }),
                " ",
                b.label
              ] }, b.label)),
              /* @__PURE__ */ jsx6("div", { className: "online-arena-tilt", children: /* @__PURE__ */ jsxs6("div", { className: "online-arena-boardframe", children: [
                /* @__PURE__ */ jsx6("div", { className: "online-arena-board", children: Array.from({ length: 64 }, (_, sq) => {
                  const p = ARENA_PIECES.find((x) => x.sq === sq);
                  const light = (Math.floor(sq / 8) + sq % 8) % 2 === 0;
                  return /* @__PURE__ */ jsx6("div", { className: clsx5("online-arena-sq", light ? "online-arena-sq-light" : "online-arena-sq-dark"), children: p && /* @__PURE__ */ jsx6("img", { src: pieceSrc(p.c, p.t), alt: "", className: authAnimOn ? "online-arena-piece-in" : void 0, style: { animationDelay: p.sq * 18 + "ms" } }) }, sq);
                }) }),
                /* @__PURE__ */ jsxs6("div", { className: "online-arena-fan", children: [
                  /* @__PURE__ */ jsx6("span", { className: "online-arena-card fan-a", children: "+2" }),
                  /* @__PURE__ */ jsx6("span", { className: "online-arena-card fan-b", children: "\u265E" }),
                  /* @__PURE__ */ jsx6("span", { className: "online-arena-card fan-c", children: "\u21BA" })
                ] }),
                /* @__PURE__ */ jsx6("span", { className: "online-arena-ghostcard" })
              ] }) })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "online-ticker", children: [
              /* @__PURE__ */ jsx6("span", { className: "online-ticker-dot" }),
              " ",
              tickerItem
            ] }, tickerIdx)
          ] }),
          /* @__PURE__ */ jsx6("section", { className: "online-auth-dock", "aria-label": "Sign in", children: /* @__PURE__ */ jsxs6(
            "div",
            {
              className: clsx5("panel online-auth-card", shaking && "online-auth-shake", authSuccess && "is-success"),
              onAnimationEnd: () => setShaking(false),
              children: [
                authSuccess && /* @__PURE__ */ jsx6("div", { className: "online-auth-ring", "aria-hidden": "true" }),
                authSuccess && /* @__PURE__ */ jsxs6("div", { className: "online-auth-toast", role: "status", children: [
                  "\u2728 ",
                  authSuccess
                ] }),
                /* @__PURE__ */ jsx6("h2", { className: "online-auth-heading", children: "Enter the Arena" }),
                /* @__PURE__ */ jsx6("p", { className: "online-auth-sub", children: "Ranked matches, ratings, and global lobbies \u2014 or jump in as a guest." }),
                /* @__PURE__ */ jsxs6("div", { className: "online-seg", role: "tablist", "aria-label": "Create account or sign in", children: [
                  /* @__PURE__ */ jsx6("span", { className: clsx5("online-seg-pill", authMode === "signin" && "is-right"), "aria-hidden": "true" }),
                  /* @__PURE__ */ jsx6("button", { type: "button", role: "tab", "aria-selected": authMode === "signup", className: "online-seg-btn", onClick: () => switchAuthMode("signup"), children: "Create Account" }),
                  /* @__PURE__ */ jsx6("button", { type: "button", role: "tab", "aria-selected": authMode === "signin", className: "online-seg-btn", onClick: () => switchAuthMode("signin"), children: "Sign In" })
                ] }),
                OAUTH_PROVIDERS.length > 0 && /* @__PURE__ */ jsxs6(Fragment3, { children: [
                  /* @__PURE__ */ jsx6("div", { className: "online-oauth-row", children: OAUTH_PROVIDERS.map((p) => /* @__PURE__ */ jsx6("span", { className: "chip", children: p }, p)) }),
                  /* @__PURE__ */ jsx6("div", { className: "online-auth-or", children: /* @__PURE__ */ jsx6("span", { children: "or continue with" }) })
                ] }),
                /* @__PURE__ */ jsxs6(
                  "form",
                  {
                    onSubmit: (e) => {
                      e.preventDefault();
                      void doAuth();
                    },
                    className: "online-auth-form",
                    noValidate: true,
                    children: [
                      /* @__PURE__ */ jsxs6("div", { className: "online-auth-fields", children: [
                        /* @__PURE__ */ jsxs6("div", { className: "online-auth-field", children: [
                          /* @__PURE__ */ jsx6("label", { htmlFor: "online-auth-username", children: "Username" }),
                          /* @__PURE__ */ jsxs6("div", { className: "online-auth-inputwrap", children: [
                            /* @__PURE__ */ jsx6(
                              "input",
                              {
                                id: "online-auth-username",
                                value: authName,
                                onChange: (e) => setAuthName(e.target.value),
                                placeholder: "e.g. knight_rider",
                                autoComplete: "username",
                                maxLength: 20,
                                "aria-invalid": authMode === "signup" && authName.trim() !== "" && !nameCheck.ok,
                                "aria-describedby": "online-auth-username-hint"
                              }
                            ),
                            authMode === "signup" && authName.trim() !== "" && /* @__PURE__ */ jsx6("span", { className: clsx5("online-auth-check", nameCheck.ok ? "ok" : "bad"), "aria-hidden": "true", children: nameCheck.ok ? "\u2713" : "!" })
                          ] }),
                          authMode === "signup" ? /* @__PURE__ */ jsxs6("div", { className: "online-auth-fieldrow", children: [
                            /* @__PURE__ */ jsx6("span", { id: "online-auth-username-hint", className: clsx5("online-auth-hint", authName.trim() !== "" && (nameCheck.ok ? "ok" : "bad")), role: "status", "aria-live": "polite", children: authName.trim() === "" ? "3\u201320 chars \xB7 letters, numbers, underscore" : nameCheck.ok ? "That format looks good." : nameCheck.msg }),
                            /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-auth-suggest", onClick: () => setAuthName(suggestedHandle), children: [
                              "Try ",
                              suggestedHandle
                            ] })
                          ] }) : /* @__PURE__ */ jsx6("span", { id: "online-auth-username-hint", className: "sr-only", children: "Your game username \u2014 not your Perchance login." })
                        ] }),
                        /* @__PURE__ */ jsxs6("div", { className: "online-auth-field", children: [
                          /* @__PURE__ */ jsx6("label", { htmlFor: "online-auth-password", children: "Password" }),
                          /* @__PURE__ */ jsxs6("div", { className: "online-auth-inputwrap", children: [
                            /* @__PURE__ */ jsx6(
                              "input",
                              {
                                id: "online-auth-password",
                                type: showPass ? "text" : "password",
                                value: authPass,
                                onChange: (e) => setAuthPass(e.target.value),
                                onKeyDown: onPassKey,
                                onKeyUp: onPassKey,
                                onFocus: onPassKey,
                                onBlur: () => setCapsLock(false),
                                placeholder: authMode === "signup" ? "At least 6 characters" : "Your password",
                                autoComplete: authMode === "signup" ? "new-password" : "current-password",
                                "aria-describedby": capsLock ? "online-auth-caps" : void 0
                              }
                            ),
                            /* @__PURE__ */ jsx6(
                              "button",
                              {
                                type: "button",
                                className: "online-auth-eye",
                                "aria-label": showPass ? "Hide password" : "Show password",
                                "aria-pressed": showPass,
                                onClick: () => setShowPass((v) => !v),
                                children: showPass ? "\u{1F648}" : "\u{1F441}\uFE0F"
                              }
                            )
                          ] }),
                          capsLock && /* @__PURE__ */ jsx6("span", { id: "online-auth-caps", className: "online-auth-caps", role: "status", children: "\u2B06 Caps Lock is on" }),
                          authMode === "signup" && /* @__PURE__ */ jsxs6("div", { className: "online-pw-meter", "data-level": pwScore, "aria-live": "polite", children: [
                            /* @__PURE__ */ jsxs6("div", { className: "online-pw-segs", "aria-hidden": "true", children: [
                              /* @__PURE__ */ jsx6("span", {}),
                              /* @__PURE__ */ jsx6("span", {}),
                              /* @__PURE__ */ jsx6("span", {}),
                              /* @__PURE__ */ jsx6("span", {})
                            ] }),
                            authPass && /* @__PURE__ */ jsx6("span", { className: "online-pw-label", children: pwLabel })
                          ] })
                        ] })
                      ] }, authMode),
                      authErr && /* @__PURE__ */ jsx6("div", { className: "online-err", role: "alert", children: authErr }),
                      /* @__PURE__ */ jsx6(
                        "button",
                        {
                          type: "submit",
                          className: clsx5("btn-primary online-auth-cta", !formValid && "is-disabled"),
                          disabled: authBusy,
                          "aria-disabled": !formValid,
                          title: formMissing || void 0,
                          children: authBusy ? "One moment\u2026" : authMode === "signup" ? "Create Account & Enter" : "Sign In"
                        }
                      ),
                      !formValid && !authBusy && /* @__PURE__ */ jsx6("p", { className: "online-auth-missing", "aria-live": "polite", children: formMissing })
                    ]
                  }
                ),
                /* @__PURE__ */ jsx6("div", { className: "online-auth-or", children: /* @__PURE__ */ jsx6("span", { children: "or" }) }),
                /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-guest-pass", disabled: authBusy, onClick: () => void doGuest(), children: [
                  /* @__PURE__ */ jsx6("span", { className: "online-guest-icon", "aria-hidden": "true", children: "\u{1F47B}" }),
                  /* @__PURE__ */ jsxs6("span", { className: "online-guest-text", children: [
                    /* @__PURE__ */ jsx6("b", { children: "Continue as Guest \u2014 Unranked Pass" }),
                    /* @__PURE__ */ jsx6("small", { children: "Instant play \u2022 Temporary name (e.g. Guest-4821) \u2022 Create an account later to keep your stats." })
                  ] }),
                  /* @__PURE__ */ jsx6("span", { className: "online-guest-arrow", "aria-hidden": "true", children: "\u2192" })
                ] }),
                /* @__PURE__ */ jsxs6("div", { className: "online-info-wrap", children: [
                  /* @__PURE__ */ jsxs6(
                    "button",
                    {
                      type: "button",
                      className: "online-info-toggle",
                      "aria-expanded": infoOpen,
                      "aria-controls": "online-info-panel",
                      onClick: () => setInfoOpen((v) => !v),
                      children: [
                        "Account & privacy info ",
                        /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: infoOpen ? "\u25B4" : "\u24D8" })
                      ]
                    }
                  ),
                  infoOpen && /* @__PURE__ */ jsx6("div", { id: "online-info-panel", className: "online-info-panel", role: "region", "aria-label": "Account and privacy information", children: /* @__PURE__ */ jsxs6("ul", { children: [
                    /* @__PURE__ */ jsx6("li", { children: "Your username, hashed password, moves, rating, and chat are stored on this game's server and visible to opponents." }),
                    /* @__PURE__ */ jsx6("li", { children: "This is a separate game account \u2014 not your Perchance login." }),
                    /* @__PURE__ */ jsx6("li", { children: "Guests play unranked online and can upgrade to a full account later." })
                  ] }) })
                ] })
              ]
            }
          ) })
        ]
      }
    ) : /* @__PURE__ */ jsxs6("main", { className: clsx5("online-main", !authAnimOn && "no-anim"), children: [
      resume && /* @__PURE__ */ jsxs6("div", { className: "panel online-resume", role: "status", children: [
        /* @__PURE__ */ jsx6("span", { children: resume.snap.status === "waiting" ? "Your room " + resume.snap.code + " is waiting for an opponent." : "Game in progress \u2014 " + (VARIANT_NAMES[resume.snap.variant] ?? resume.snap.variant) + " vs " + (resume.snap.opponent?.username ?? "opponent") + " (" + resume.snap.tc.label + "). Their clock keeps running while you're away." }),
        /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-primary !py-1.5", onClick: () => onEnterGame(resume.gameId, resume.snap), children: "Resume game" })
      ] }),
      /* @__PURE__ */ jsxs6("nav", { className: "online-tabbar", "aria-label": "Online lobby", children: [
        /* @__PURE__ */ jsx6("span", { className: clsx5("online-tabbar-ind", navDir === "back" && "is-back"), style: { "--ti": tabIndex }, "aria-hidden": "true" }),
        [["quick", "\u26A1", "Quick Match", "Quick"], ["private", "\u{1F511}", "Private Room", "Private"], ["lobbies", "\u{1F4CB}", "Open Lobbies", "Lobbies"], ["leaderboard", "\u{1F3C6}", "Leaderboard", "Ranks"], ["profile", "\u{1F464}", "Profile", "Profile"]].map(([id, icon, label, short]) => /* @__PURE__ */ jsxs6("button", { type: "button", className: clsx5("online-tabbtn", tab === id && "is-active"), "aria-pressed": tab === id, "aria-label": label, title: label, onClick: () => goTab(id), children: [
          /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: icon }),
          " ",
          /* @__PURE__ */ jsx6("span", { className: "online-tabbtn-full", children: label }),
          /* @__PURE__ */ jsx6("span", { className: "online-tabbtn-short", children: short })
        ] }, id))
      ] }),
      /* @__PURE__ */ jsxs6("div", { className: clsx5("online-page", navDir === "back" ? "nav-back" : "nav-fwd"), children: [
        tab === "quick" && /* @__PURE__ */ jsxs6("div", { className: "online-page-grid", children: [
          /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Quick Match setup", children: [
            subHeader("Quick Match"),
            /* @__PURE__ */ jsx6(VariantPicker, { value: qVariant, onChange: setQVariant, includeRandom: true }),
            /* @__PURE__ */ jsx6(TcPicker, { value: qTc, onChange: setQTc }),
            /* @__PURE__ */ jsx6(
              RuleToggle,
              {
                label: "\u{1F3C5} Ranked (Elo)",
                sub: isGuest ? "Guests play unranked \u2014 upgrade in your Profile to play ranked." : qRanked ? "Won/lost games move your per-variant Elo." : "Casual game \u2014 no Elo change.",
                on: qRanked,
                disabled: isGuest,
                onChange: setQRanked
              }
            ),
            /* @__PURE__ */ jsx6("div", { className: "online-cta-row", children: /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-primary online-cta", disabled: searching, onClick: () => void doQuick(), children: searching ? "Searching\u2026" : "\u26A1 Find Opponent" }) })
          ] }),
          /* @__PURE__ */ jsx6("aside", { className: "panel online-panel online-arena-panel", "aria-label": "Matchmaking arena", children: !searching ? /* @__PURE__ */ jsxs6(Fragment3, { children: [
            /* @__PURE__ */ jsxs6("div", { className: "online-radar online-radar-idle", "aria-hidden": true, children: [
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {})
            ] }),
            /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Your rating" }),
            qRating ? /* @__PURE__ */ jsxs6("div", { className: "online-rating-hero", children: [
              /* @__PURE__ */ jsx6("span", { className: "online-rating-hero-icon", "aria-hidden": "true", children: qVariant === "random" ? "\u{1F3B2}" : VARIANT_META[qVariant]?.icon }),
              /* @__PURE__ */ jsxs6("div", { children: [
                /* @__PURE__ */ jsx6("div", { className: "online-rating-hero-name", children: qVariant === "random" ? "Random queue" : VARIANT_NAMES[qVariant] ?? qVariant }),
                /* @__PURE__ */ jsxs6("div", { className: "online-rating-hero-elo", children: [
                  qRating.elo,
                  " ",
                  /* @__PURE__ */ jsx6("span", { children: "Elo" })
                ] }),
                /* @__PURE__ */ jsxs6("div", { className: "online-side-note", children: [
                  qRating.games,
                  " games \xB7 ",
                  qRating.wins,
                  "W ",
                  qRating.losses,
                  "L ",
                  qRating.draws,
                  "D"
                ] })
              ] })
            ] }) : /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "No rated games in this variant yet \u2014 your first ranked game sets your rating." }),
            /* @__PURE__ */ jsxs6("p", { className: "online-side-note", children: [
              /* @__PURE__ */ jsx6("b", { children: "How matchmaking works:" }),
              " we start within \xB1100 Elo of your rating and widen the window every 10 seconds (up to \xB1400), always at your exact time control."
            ] })
          ] }) : /* @__PURE__ */ jsxs6("div", { className: "online-search", role: "status", "aria-live": "polite", children: [
            /* @__PURE__ */ jsxs6("div", { className: "online-radar", "aria-hidden": true, children: [
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {})
            ] }),
            /* @__PURE__ */ jsx6("div", { className: "font-bold", children: "Searching for an opponent\u2026" }),
            /* @__PURE__ */ jsx6("div", { className: "online-search-timer", "aria-hidden": "true", children: fmtSearch(searchSecs) }),
            /* @__PURE__ */ jsxs6("div", { className: "text-sm text-slate-300", children: [
              VARIANT_NAMES[qVariant === "random" ? "classic" : qVariant] ?? qVariant,
              " \xB7 ",
              qTc,
              " \xB7 ",
              qRanked ? "ranked" : "unranked"
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "text-[12px] text-slate-400", children: [
              "Rating window \xB1",
              searchWindow,
              " Elo \u2014 widens every 10 seconds. After a minute we\\'ll suggest another pace."
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 justify-center flex-wrap mt-2", children: [
              /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost", onClick: () => void doCancelQueue(), children: "Cancel Search" }),
              searchSecs >= 20 && /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost", onClick: onBack, children: "Play vs AI instead" })
            ] })
          ] }) })
        ] }),
        tab === "private" && /* @__PURE__ */ jsxs6("div", { className: "online-page-grid", children: [
          /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Private room setup", children: [
            subHeader("Private Room", createdRoom ? "Room #" + createdRoom.code : void 0),
            /* @__PURE__ */ jsx6(VariantPicker, { value: pVariant, onChange: setPVariant }),
            /* @__PURE__ */ jsx6(
              VariantConfigControls,
              {
                variant: pVariant,
                reverseMode,
                setReverseMode,
                threeCheck,
                setThreeCheck,
                rushTarget,
                setRushTarget,
                progSubmode,
                setProgSubmode,
                monoDraftMode,
                setMonoDraftMode,
                presetId,
                setPresetId
              }
            ),
            /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
              /* @__PURE__ */ jsx6("span", { className: "online-field-label", id: "online-playas-label", children: "Play as" }),
              /* @__PURE__ */ jsxs6("div", { className: "online-coin-row", role: "radiogroup", "aria-labelledby": "online-playas-label", children: [
                /* @__PURE__ */ jsxs6("button", { type: "button", role: "radio", "aria-checked": pColor === "w", className: clsx5("online-coin", pColor === "w" && "is-active"), onClick: () => setPColor("w"), children: [
                  /* @__PURE__ */ jsx6("img", { src: pieceSrc("w", "k"), alt: "" }),
                  " White"
                ] }),
                /* @__PURE__ */ jsxs6("button", { type: "button", role: "radio", "aria-checked": pColor === "random", className: clsx5("online-coin", pColor === "random" && "is-active"), onClick: () => setPColor("random"), children: [
                  /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: "\u{1F3B2}" }),
                  " Random"
                ] }),
                /* @__PURE__ */ jsxs6("button", { type: "button", role: "radio", "aria-checked": pColor === "b", className: clsx5("online-coin", pColor === "b" && "is-active"), onClick: () => setPColor("b"), children: [
                  /* @__PURE__ */ jsx6("img", { src: pieceSrc("b", "k"), alt: "" }),
                  " Black"
                ] })
              ] })
            ] }),
            /* @__PURE__ */ jsx6(TcPicker, { value: pTc, onChange: setPTc }),
            /* @__PURE__ */ jsxs6("div", { className: "online-rule-stack", children: [
              /* @__PURE__ */ jsx6(RuleToggle, { label: "\u{1F3C5} Ranked", sub: isGuest ? "Guests host unranked rooms." : pRanked ? "Elo changes count for both players." : "Friendly game \u2014 no rating change.", on: pRanked, disabled: isGuest, onChange: setPRanked }),
              /* @__PURE__ */ jsx6(RuleToggle, { label: "\u{1F4CB} List in open lobbies", sub: pPublic ? "Anyone in Open Lobbies can join this table." : "Hidden \u2014 only players with the code can join.", on: pPublic, onChange: setPPublic })
            ] }),
            /* @__PURE__ */ jsx6("div", { className: "online-cta-row", children: /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-primary online-cta", disabled: roomBusy || !!createdRoom, onClick: () => void doCreateRoom(), children: roomBusy ? "Creating\u2026" : createdRoom ? "Room " + createdRoom.code + " created" : "\u{1F511} Create Room" }) })
          ] }),
          /* @__PURE__ */ jsx6("div", { className: "online-side-stack", children: createdRoom ? /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Waiting room", children: [
            /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Room created \u2014 share it!" }),
            /* @__PURE__ */ jsx6("div", { className: "online-room-code", children: createdRoom.code }),
            /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 flex-wrap", children: [
              /* @__PURE__ */ jsx6("input", { className: "online-link-input", readOnly: true, value: roomShareLink(createdRoom.code), "aria-label": "Shareable room link", onFocus: (e) => e.target.select() }),
              /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1.5", onClick: () => void copyLink(createdRoom.code), "aria-live": "polite", children: copied ? "\u2713 Copied!" : "\u{1F517} Copy Invite Link" })
            ] }),
            /* @__PURE__ */ jsx6(MiniBoardPreview, {}),
            /* @__PURE__ */ jsx6("div", { className: "online-waiting-pulse", "aria-hidden": true, children: "\u23F3 Waiting for your opponent to join\u2026" }),
            /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "You\\'ll be taken straight into the game when they arrive. Going back keeps the room open for 30 minutes \u2014 resume it from the banner at the top of the lobby." }),
            /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost mt-2", onClick: () => void doCancelRoom(), children: "Cancel Room" })
          ] }) : /* @__PURE__ */ jsxs6(Fragment3, { children: [
            /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Invite preview", children: [
              /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Your table" }),
              /* @__PURE__ */ jsx6(MiniBoardPreview, {}),
              /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "Create the room and you\\'ll get a 6-character code plus a shareable link. Your opponent drops straight into this table \u2014 no account needed to join as a guest." })
            ] }),
            /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Join with a code", children: [
              /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Have a room code?" }),
              /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 flex-wrap", children: [
                /* @__PURE__ */ jsx6(
                  "input",
                  {
                    className: "online-code-input",
                    value: joinCode,
                    onChange: (e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)),
                    onKeyDown: (e) => {
                      if (e.key === "Enter") void doJoin(joinCode);
                    },
                    placeholder: "ABC123",
                    "aria-label": "Room code",
                    maxLength: 8
                  }
                ),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", disabled: roomBusy || joinCode.trim().length < 6, onClick: () => void doJoin(joinCode), children: "Join Room" })
              ] }),
              joinErr && /* @__PURE__ */ jsx6("div", { className: "online-err", role: "alert", children: joinErr })
            ] })
          ] }) })
        ] }),
        tab === "lobbies" && /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Open lobbies", children: [
          subHeader("Open Lobbies"),
          /* @__PURE__ */ jsxs6("div", { className: "online-lobby-layout", children: [
            /* @__PURE__ */ jsxs6("div", { className: "online-lobby-main", children: [
              /* @__PURE__ */ jsxs6("div", { className: "online-filter-bar", role: "group", "aria-label": "Filter rooms by variant", children: [
                /* @__PURE__ */ jsx6("button", { type: "button", className: clsx5("online-filter-chip", lobbyFilter === "all" && "is-active"), "aria-pressed": lobbyFilter === "all", onClick: () => setLobbyFilter("all"), children: "All variants" }),
                VARIANT_IDS.map((v) => /* @__PURE__ */ jsxs6("button", { type: "button", className: clsx5("online-filter-chip", lobbyFilter === v && "is-active"), "aria-pressed": lobbyFilter === v, onClick: () => setLobbyFilter(v), children: [
                  VARIANT_META[v]?.icon,
                  " ",
                  VARIANT_NAMES[v]
                ] }, v)),
                /* @__PURE__ */ jsxs6("span", { className: "online-live-ind", title: "The list updates live as rooms open and fill", children: [
                  /* @__PURE__ */ jsx6("i", { "aria-hidden": "true" }),
                  " Live"
                ] }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1 online-filter-refresh", onClick: () => void loadLobby(), children: "\u21BB Refresh" })
              ] }),
              filteredLobbies.length === 0 ? lobbies.length === 0 ? /* @__PURE__ */ jsxs6("div", { className: "online-empty", children: [
                /* @__PURE__ */ jsx6(MiniBoardPreview, { small: true }),
                /* @__PURE__ */ jsx6("div", { className: "online-empty-title", children: "No open tables right now" }),
                /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "Be the first to open one \u2014 a listed private room shows up here instantly, or jump into Quick Match." }),
                /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 justify-center flex-wrap", children: [
                  /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", onClick: () => goTab("private"), children: "\u{1F511} Create a Private Room" }),
                  /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost", onClick: () => goTab("quick"), children: "\u26A1 Start Quick Match" })
                ] })
              ] }) : /* @__PURE__ */ jsxs6("div", { className: "online-empty", children: [
                /* @__PURE__ */ jsxs6("div", { className: "online-empty-title", children: [
                  "No ",
                  VARIANT_NAMES[lobbyFilter],
                  " rooms right now"
                ] }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost", onClick: () => setLobbyFilter("all"), children: "Show all variants" })
              ] }) : /* @__PURE__ */ jsx6("ul", { className: "online-room-list", children: filteredLobbies.map((g) => /* @__PURE__ */ jsxs6("li", { className: "online-room-card", children: [
                /* @__PURE__ */ jsx6("span", { className: "online-avatar", style: { background: avatarColorFor(g.host) }, "aria-hidden": "true", children: g.host.slice(0, 1).toUpperCase() }),
                /* @__PURE__ */ jsxs6("div", { className: "online-room-main", children: [
                  /* @__PURE__ */ jsxs6("div", { className: "online-room-top", children: [
                    /* @__PURE__ */ jsx6("button", { type: "button", className: "online-name-link", onClick: () => void openProfile(g.host), children: g.host }),
                    /* @__PURE__ */ jsxs6("span", { className: "chip online-mono", children: [
                      g.hostElo,
                      " Elo"
                    ] })
                  ] }),
                  /* @__PURE__ */ jsxs6("div", { className: "online-room-meta", children: [
                    /* @__PURE__ */ jsxs6("span", { children: [
                      VARIANT_META[g.variant]?.icon,
                      " ",
                      VARIANT_NAMES[g.variant] ?? g.variant
                    ] }),
                    /* @__PURE__ */ jsx6("span", { className: "online-mono online-tc-badge", children: g.tcLabel }),
                    g.ranked ? /* @__PURE__ */ jsx6("span", { className: "online-ranked-badge", children: "\u{1F3C5} Ranked" }) : /* @__PURE__ */ jsx6("span", { className: "online-casual-badge", children: "Casual" }),
                    /* @__PURE__ */ jsx6("span", { className: "online-side-note", children: fmtAgo(g.createdAt) })
                  ] })
                ] }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", disabled: roomBusy, onClick: () => void doJoin(g.code), children: "Join" })
              ] }, g.gameId)) })
            ] }),
            /* @__PURE__ */ jsxs6("aside", { className: "online-lobby-side", children: [
              /* @__PURE__ */ jsxs6("div", { className: "online-side-card", children: [
                /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Presence" }),
                /* @__PURE__ */ jsxs6("div", { className: "online-presence-row", children: [
                  /* @__PURE__ */ jsx6("span", { className: "online-presence-dot", "aria-hidden": "true" }),
                  /* @__PURE__ */ jsx6("b", { children: onlineCount ?? "\u2014" }),
                  " players online"
                ] }),
                /* @__PURE__ */ jsxs6("div", { className: "online-presence-row", children: [
                  /* @__PURE__ */ jsx6("b", { children: lobbies.length }),
                  " open ",
                  lobbies.length === 1 ? "table" : "tables"
                ] })
              ] }),
              /* @__PURE__ */ jsxs6("div", { className: "online-side-card", children: [
                /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Quick create" }),
                /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "Open a listed table and anyone can take the empty seat." }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small w-full", onClick: () => {
                  if (lobbyFilter !== "all") setPVariant(lobbyFilter);
                  goTab("private");
                }, children: "\u{1F511} Create a Room" })
              ] })
            ] })
          ] })
        ] }),
        tab === "leaderboard" && /* @__PURE__ */ jsxs6("section", { className: "panel online-panel", "aria-label": "Leaderboard", children: [
          subHeader("Leaderboard"),
          /* @__PURE__ */ jsx6(VariantPicker, { value: lbVariant, onChange: setLbVariant, compact: true }),
          lbRows.length === 0 ? /* @__PURE__ */ jsxs6("div", { className: "online-empty", children: [
            /* @__PURE__ */ jsxs6("div", { className: "online-podium-silhouette", "aria-hidden": "true", children: [
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {}),
              /* @__PURE__ */ jsx6("span", {})
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "online-empty-title", children: [
              "No ranked games played in ",
              VARIANT_NAMES[lbVariant],
              " yet"
            ] }),
            /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "The board is empty. Be the first name on it." }),
            /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", onClick: () => {
              setQVariant(lbVariant);
              if (!isGuest) setQRanked(true);
              goTab("quick");
            }, children: "\u26A1 Be the first \u2014 Find a Ranked Match" })
          ] }) : /* @__PURE__ */ jsxs6(Fragment3, { children: [
            lbRows.length >= 3 && /* @__PURE__ */ jsx6("div", { className: "online-podium", "aria-label": "Top three players", children: [lbRows[1], lbRows[0], lbRows[2]].map((r) => {
              const rank = lbRows.indexOf(r) + 1;
              const pct = r.games ? Math.round(r.wins / r.games * 100) : 0;
              return /* @__PURE__ */ jsxs6("div", { className: clsx5("online-podium-card", "place-" + rank), children: [
                /* @__PURE__ */ jsx6("span", { className: "online-podium-medal", "aria-hidden": "true", children: rank === 1 ? "\u{1F451}" : rank === 2 ? "\u{1F948}" : "\u{1F949}" }),
                /* @__PURE__ */ jsx6("span", { className: "online-avatar online-avatar-lg", style: { background: avatarColorFor(r.username) }, "aria-hidden": "true", children: r.username.slice(0, 1).toUpperCase() }),
                /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-name-link online-podium-name", onClick: () => void openProfile(r.username), children: [
                  r.country ? /* @__PURE__ */ jsxs6("span", { title: r.country, children: [
                    flagEmoji(r.country),
                    " "
                  ] }) : null,
                  r.username
                ] }),
                /* @__PURE__ */ jsxs6("span", { className: "online-podium-elo", children: [
                  r.elo,
                  " ",
                  /* @__PURE__ */ jsx6("small", { children: "Elo" })
                ] }),
                /* @__PURE__ */ jsxs6("span", { className: "online-side-note", children: [
                  r.wins,
                  "W \xB7 ",
                  r.losses,
                  "L \xB7 ",
                  r.draws,
                  "D \xB7 ",
                  pct,
                  "% wins"
                ] })
              ] }, r.username);
            }) }),
            /* @__PURE__ */ jsx6("ol", { className: "online-lb2", children: lbRows.slice(lbRows.length >= 3 ? 3 : 0).map((r) => {
              const rank = lbRows.indexOf(r) + 1;
              const pct = r.games ? Math.round(r.wins / r.games * 100) : 0;
              return /* @__PURE__ */ jsxs6("li", { className: "online-lb-row", children: [
                /* @__PURE__ */ jsx6("span", { className: "online-lb-rank", children: rank }),
                /* @__PURE__ */ jsx6("span", { className: "online-avatar online-avatar-sm", style: { background: avatarColorFor(r.username) }, "aria-hidden": "true", children: r.username.slice(0, 1).toUpperCase() }),
                /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-name-link", onClick: () => void openProfile(r.username), children: [
                  r.country ? /* @__PURE__ */ jsxs6("span", { title: r.country, children: [
                    flagEmoji(r.country),
                    " "
                  ] }) : null,
                  r.username
                ] }),
                /* @__PURE__ */ jsx6("span", { className: "online-lb-elo", children: r.elo }),
                /* @__PURE__ */ jsxs6("span", { className: "online-side-note", children: [
                  r.games,
                  " games"
                ] }),
                /* @__PURE__ */ jsx6("span", { className: "online-bar", title: pct + "% wins", "aria-hidden": "true", children: /* @__PURE__ */ jsx6("i", { style: { width: pct + "%" } }) }),
                /* @__PURE__ */ jsxs6("span", { className: "online-mono online-side-note", children: [
                  pct,
                  "%"
                ] })
              ] }, r.username);
            }) })
          ] }),
          /* @__PURE__ */ jsxs6("div", { className: "online-your-rank", role: "status", children: [
            myLbRankIdx >= 0 ? /* @__PURE__ */ jsxs6("span", { children: [
              "Your rank in ",
              VARIANT_NAMES[lbVariant],
              ": ",
              /* @__PURE__ */ jsxs6("b", { children: [
                "#",
                myLbRankIdx + 1
              ] }),
              " \xB7 ",
              lbRows[myLbRankIdx].elo,
              " Elo"
            ] }) : /* @__PURE__ */ jsxs6("span", { children: [
              "Unranked in ",
              VARIANT_NAMES[lbVariant],
              " \u2014 play 1 ranked game to appear on the board."
            ] }),
            /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", onClick: () => {
              setQVariant(lbVariant);
              if (!isGuest) setQRanked(true);
              goTab("quick");
            }, children: "\u26A1 Find a Ranked Match" })
          ] })
        ] }),
        tab === "profile" && /* @__PURE__ */ jsx6("section", { className: "online-profile-grid", "aria-label": "Your profile", children: profile ? /* @__PURE__ */ jsxs6(Fragment3, { children: [
          /* @__PURE__ */ jsxs6("div", { className: "online-profile-left", children: [
            /* @__PURE__ */ jsxs6("div", { className: "panel online-panel online-hero", children: [
              /* @__PURE__ */ jsx6("span", { className: "online-avatar online-avatar-xl", style: { background: profile.avatarColor }, "aria-hidden": "true", children: profile.username.slice(0, 1).toUpperCase() }),
              /* @__PURE__ */ jsxs6("div", { className: "online-hero-main", children: [
                /* @__PURE__ */ jsxs6("div", { className: "online-hero-name", children: [
                  profile.displayName,
                  " ",
                  profile.country && /* @__PURE__ */ jsx6("span", { title: profile.country, children: flagEmoji(profile.country) })
                ] }),
                /* @__PURE__ */ jsxs6("div", { className: "online-side-note", children: [
                  "@",
                  profile.username,
                  " \xB7 joined ",
                  fmtDate(profile.createdAt)
                ] }),
                /* @__PURE__ */ jsxs6("div", { className: "flex gap-2 mt-2 flex-wrap", children: [
                  /* @__PURE__ */ jsx6("span", { className: clsx5("online-tier-badge", profile.isGuest ? "tier-guest" : "tier-registered"), children: profile.isGuest ? "\u{1F47B} Guest" : "\u2713 Registered" }),
                  /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1", onClick: () => settingsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), children: "\u2699\uFE0F Edit Settings" }),
                  /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1", onClick: () => void doSignOut(), children: "\u{1F6AA} Sign Out" })
                ] })
              ] })
            ] }),
            profile.isGuest && /* @__PURE__ */ jsxs6("div", { className: "online-upgrade", children: [
              /* @__PURE__ */ jsx6("h3", { className: "sec", children: "Turn this guest into an account" }),
              /* @__PURE__ */ jsx6("p", { className: "text-[12px] text-slate-300", children: "Pick a permanent username and password to keep your stats and unlock ranked play. Your games so far carry over." }),
              /* @__PURE__ */ jsxs6("div", { className: "online-upgrade-fields", children: [
                /* @__PURE__ */ jsxs6("label", { children: [
                  "Username",
                  /* @__PURE__ */ jsx6("input", { value: upName, onChange: (e) => setUpName(e.target.value), placeholder: "3\u201320 chars", maxLength: 20, "aria-label": "New username" })
                ] }),
                /* @__PURE__ */ jsxs6("label", { children: [
                  "Password",
                  /* @__PURE__ */ jsx6("input", { type: "password", value: upPass, onChange: (e) => setUpPass(e.target.value), placeholder: "6+ characters", "aria-label": "New password" })
                ] }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", disabled: !upName.trim() || upPass.length < 6, onClick: () => void doUpgrade(), children: "Create account" })
              ] }),
              upErr && /* @__PURE__ */ jsx6("div", { className: "online-err", role: "alert", children: upErr })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "panel online-panel", children: [
              /* @__PURE__ */ jsx6("h3", { className: "sec", children: "Ratings by variant" }),
              /* @__PURE__ */ jsx6("div", { className: "online-rating-grid", children: VARIANT_IDS.map((v) => {
                const r = profile.ratings[ELO_KEY_FOR[v]] ?? { elo: 1200, games: 0, wins: 0, losses: 0, draws: 0, peak: 1200 };
                const tier = tierFor(r.elo);
                const pct = r.games ? Math.round(r.wins / r.games * 100) : 0;
                return /* @__PURE__ */ jsxs6("div", { className: "online-rating-card", children: [
                  /* @__PURE__ */ jsxs6("div", { className: "online-rating-card-top", children: [
                    /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: VARIANT_META[v]?.icon }),
                    /* @__PURE__ */ jsx6("span", { className: "online-rating-card-name", children: VARIANT_NAMES[v] }),
                    /* @__PURE__ */ jsx6("span", { className: "online-tier-badge", children: tier.label })
                  ] }),
                  /* @__PURE__ */ jsxs6("div", { className: "online-rating-card-elo", children: [
                    r.elo,
                    " ",
                    /* @__PURE__ */ jsx6("small", { children: "Elo" })
                  ] }),
                  /* @__PURE__ */ jsx6("span", { className: "online-bar", title: "Progress to " + tier.nextLabel, "aria-hidden": "true", children: /* @__PURE__ */ jsx6("i", { style: { width: Math.round(tier.progress * 100) + "%" } }) }),
                  /* @__PURE__ */ jsxs6("div", { className: "online-rating-card-meta", children: [
                    /* @__PURE__ */ jsxs6("span", { children: [
                      r.games,
                      " games \xB7 ",
                      r.wins,
                      "W ",
                      r.losses,
                      "L ",
                      r.draws,
                      "D"
                    ] }),
                    /* @__PURE__ */ jsx6("span", { className: "online-bar online-bar-sm", title: pct + "% wins", "aria-hidden": "true", children: /* @__PURE__ */ jsx6("i", { style: { width: pct + "%" } }) }),
                    /* @__PURE__ */ jsx6("span", { className: "online-mono", children: r.games ? pct + "%" : "\u2014" })
                  ] })
                ] }, v);
              }) })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "panel online-panel", children: [
              /* @__PURE__ */ jsx6("h3", { className: "sec", children: "Recent games" }),
              profile.recent.length === 0 ? /* @__PURE__ */ jsxs6("div", { className: "online-empty online-empty-left", children: [
                /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "No finished online games yet \u2014 your results will appear here." }),
                /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", onClick: () => goTab("quick"), children: "\u26A1 Play your first online game" })
              ] }) : /* @__PURE__ */ jsx6("ul", { className: "online-recent2", children: profile.recent.map((g) => {
                const mine = g.winnerBase === g.myBase ? "win" : g.winnerBase === null ? "draw" : "loss";
                return /* @__PURE__ */ jsxs6("li", { className: "online-recent-card", children: [
                  /* @__PURE__ */ jsx6("span", { className: clsx5("online-result-pill", mine), children: mine === "win" ? "Win" : mine === "loss" ? "Loss" : "Draw" }),
                  /* @__PURE__ */ jsxs6("div", { className: "online-recent-main", children: [
                    /* @__PURE__ */ jsxs6("div", { children: [
                      /* @__PURE__ */ jsxs6("span", { "aria-hidden": "true", children: [
                        VARIANT_META[g.variant]?.icon,
                        " "
                      ] }),
                      VARIANT_NAMES[g.variant] ?? g.variant,
                      " \xB7 ",
                      /* @__PURE__ */ jsx6("span", { className: "online-mono", children: g.tcLabel }),
                      g.ranked ? " \xB7 ranked" : ""
                    ] }),
                    /* @__PURE__ */ jsxs6("div", { className: "online-side-note", children: [
                      "vs ",
                      /* @__PURE__ */ jsx6("button", { type: "button", className: "online-name-link", onClick: () => void openProfile(g.opp), children: g.opp }),
                      " \xB7 ",
                      String(g.endReason).replace(/_/g, " "),
                      " \xB7 ",
                      fmtDate(g.endedAt)
                    ] })
                  ] }),
                  g.myEloDelta !== 0 && /* @__PURE__ */ jsxs6("span", { className: clsx5("online-elo-delta", g.myEloDelta > 0 ? "plus" : "minus"), children: [
                    g.myEloDelta > 0 ? "+" : "",
                    g.myEloDelta
                  ] }),
                  /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1 online-replay-btn", onClick: () => void openReplay(g.gameId), children: "\u25B6 View Replay" })
                ] }, g.gameId);
              }) })
            ] })
          ] }),
          /* @__PURE__ */ jsx6("div", { ref: settingsAnchorRef, className: "online-profile-right", children: /* @__PURE__ */ jsxs6("section", { className: "panel online-panel online-settings-card", "aria-label": "Settings", children: [
            /* @__PURE__ */ jsx6("h3", { className: "sec", children: "Settings" }),
            /* @__PURE__ */ jsxs6("label", { className: "online-set-label", children: [
              "Display name",
              /* @__PURE__ */ jsx6("input", { value: displayName, onChange: (e) => setDisplayName(e.target.value), maxLength: 30 })
            ] }),
            /* @__PURE__ */ jsxs6("label", { className: "online-set-label", children: [
              "Country code",
              /* @__PURE__ */ jsxs6("span", { className: "online-country-row", children: [
                /* @__PURE__ */ jsx6("input", { value: country, onChange: (e) => setCountry(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2)), placeholder: "US", maxLength: 2, "aria-describedby": "online-country-preview" }),
                /* @__PURE__ */ jsx6("span", { id: "online-country-preview", className: "online-country-preview", "aria-live": "polite", children: country.length === 2 ? flagEmoji(country) + " " + country : "\u2014" })
              ] })
            ] }),
            /* @__PURE__ */ jsxs6("div", { children: [
              /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Avatar color" }),
              /* @__PURE__ */ jsxs6("div", { className: "online-avatar-row", children: [
                /* @__PURE__ */ jsx6("span", { className: "online-avatar online-avatar-preview", style: { background: avatarColor }, "aria-hidden": "true", children: (displayName.trim() || profile.username).slice(0, 1).toUpperCase() }),
                /* @__PURE__ */ jsx6("div", { className: "flex gap-1.5 flex-wrap", children: AVATAR_COLORS.map((c) => /* @__PURE__ */ jsx6("button", { type: "button", "aria-label": "Avatar color " + c, "aria-pressed": avatarColor === c, className: clsx5("online-swatch", avatarColor === c && "online-swatch-on"), style: { background: c }, onClick: () => setAvatarColor(c) }, c)) })
              ] })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "online-rule-stack", children: [
              /* @__PURE__ */ jsx6(RuleToggle, { label: "\u{1F50A} Sound", sub: "Menu ticks and move sounds", on: prefSound, onChange: setPrefSound }),
              /* @__PURE__ */ jsx6(RuleToggle, { label: "\u2728 Animations", sub: "Card flights, piece glides and transitions", on: prefAnim, onChange: setPrefAnim }),
              /* @__PURE__ */ jsx6(RuleToggle, { label: "\u{1F3A8} Colorblind-safe palette", sub: "High-contrast board colors", on: prefCb, onChange: setPrefCb })
            ] }),
            /* @__PURE__ */ jsxs6("div", { children: [
              /* @__PURE__ */ jsx6("span", { className: "online-field-label", id: "online-diff-label", children: "Default AI difficulty" }),
              /* @__PURE__ */ jsx6("div", { className: "online-diff-seg", role: "radiogroup", "aria-labelledby": "online-diff-label", children: ["easy", "medium", "advanced", "super", "ultimate"].map((d) => /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": prefDiff === d, className: clsx5("online-diff-btn", prefDiff === d && "is-active"), onClick: () => setPrefDiff(d), children: d[0].toUpperCase() + d.slice(1) }, d)) })
            ] }),
            /* @__PURE__ */ jsxs6("div", { className: "online-cta-row online-save-row", children: [
              saveMsg && /* @__PURE__ */ jsxs6("span", { className: "online-save-msg", role: "status", children: [
                "\u2713 ",
                saveMsg
              ] }),
              /* @__PURE__ */ jsx6("button", { type: "button", className: "online-cta online-cta-small", onClick: () => void saveSettings(), children: "Save Settings" })
            ] }),
            /* @__PURE__ */ jsx6("p", { className: "text-[11px] text-slate-500 mt-2", children: "Settings follow your account across devices and apply to Play vs AI on this device." }),
            /* @__PURE__ */ jsxs6("div", { className: "online-danger-zone", children: [
              /* @__PURE__ */ jsx6("h4", { className: "online-side-title", children: "Account" }),
              profile.isGuest && /* @__PURE__ */ jsx6("p", { className: "online-side-note", children: "You\\'re playing as a guest \u2014 create the account above to save your stats and unlock ranked play." }),
              /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-ghost !py-1.5 w-fit", onClick: () => void doSignOut(), children: "\u{1F6AA} Sign Out" })
            ] })
          ] }) })
        ] }) : /* @__PURE__ */ jsx6("section", { className: "panel online-panel", children: /* @__PURE__ */ jsx6("p", { className: "text-sm text-slate-300", children: "Loading your profile\u2026" }) }) })
      ] }, tab)
    ] }),
    viewProfile && /* @__PURE__ */ jsx6("div", { className: "modal-back", onClick: () => setViewProfile(null), children: /* @__PURE__ */ jsxs6("div", { className: "prompt-box online-view-profile", role: "dialog", "aria-label": `Profile of ${viewProfile.username}`, onClick: (e) => e.stopPropagation(), children: [
      /* @__PURE__ */ jsxs6("button", { type: "button", className: "online-back-btn online-modal-back", onClick: () => setViewProfile(null), children: [
        /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: "\u2190" }),
        " Back to Profile"
      ] }),
      /* @__PURE__ */ jsxs6("div", { className: "flex items-center gap-3", children: [
        /* @__PURE__ */ jsx6("span", { className: "online-avatar online-avatar-lg", style: { background: viewProfile.avatarColor }, children: viewProfile.username.slice(0, 1).toUpperCase() }),
        /* @__PURE__ */ jsxs6("div", { children: [
          /* @__PURE__ */ jsxs6("div", { className: "font-bold", children: [
            viewProfile.displayName,
            " ",
            viewProfile.country && /* @__PURE__ */ jsx6("span", { children: flagEmoji(viewProfile.country) })
          ] }),
          /* @__PURE__ */ jsxs6("div", { className: "text-[12px] text-slate-400", children: [
            "@",
            viewProfile.username,
            viewProfile.isGuest ? " \xB7 Guest" : "",
            " \xB7 joined ",
            fmtDate(viewProfile.createdAt)
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs6("div", { className: "online-ratings mt-3", children: [
        VARIANT_IDS.filter((v) => (viewProfile.ratings[ELO_KEY_FOR[v]]?.games ?? 0) > 0).map((v) => {
          const r = viewProfile.ratings[ELO_KEY_FOR[v]];
          return /* @__PURE__ */ jsxs6("div", { className: "online-rating-row", children: [
            /* @__PURE__ */ jsx6("span", { children: VARIANT_NAMES[v] }),
            /* @__PURE__ */ jsx6("b", { children: r.elo }),
            /* @__PURE__ */ jsxs6("span", { className: "text-slate-400 text-[12px]", children: [
              r.games,
              " games \xB7 ",
              winRate(r)
            ] })
          ] }, v);
        }),
        VARIANT_IDS.every((v) => !(viewProfile.ratings[ELO_KEY_FOR[v]]?.games > 0)) && /* @__PURE__ */ jsx6("p", { className: "text-sm text-slate-400", children: "No rated games yet." })
      ] }),
      /* @__PURE__ */ jsx6("button", { type: "button", className: "btn-primary w-full mt-3 !py-1.5", onClick: () => setViewProfile(null), children: "Close" })
    ] }) }),
    /* @__PURE__ */ jsx6("footer", { className: "online-foot", children: !user ? "Clocks keep running if you disconnect (like chess sites). You can resume from this lobby after a refresh." : /* @__PURE__ */ jsx6(Fragment3, { children: "Online games are hosted by this game's server \u2014 usernames, ratings, moves and chat are visible to your opponent. Clocks keep running if a player disconnects (like chess sites); you can always resume from this lobby after a refresh." }) })
  ] });
}
function flagEmoji(cc) {
  const s = cc.toUpperCase();
  if (!/^[A-Z]{2}$/.test(s)) return "";
  return String.fromCodePoint(...[...s].map((ch) => 127397 + ch.charCodeAt(0)));
}
var VARIANT_META = {
  random: { icon: "\u{1F3B2}", tag: "A surprise arena in every queue.", accent: "#9AA3AD" },
  classic: { icon: "\u{1F0CF}", tag: "Classic chess \u2014 every move draws a card that can bend the game.", accent: "#E6B450" },
  royal: { icon: "\u265B", tag: "Queens move like queens... and capture to win.", accent: "#F5C96B" },
  mono: { icon: "\u{1F396}\uFE0F", tag: "Draft a secret army, then fight with it.", accent: "#9B6DD6" },
  rush: { icon: "\u25CF\u25CF\u25CF", tag: "First to give the target number of checks wins.", accent: "#E4572E" },
  crazyhouse: { icon: "\u265F+", tag: "Captured pieces drop back onto the board.", accent: "#5DA9A7" },
  fog: { icon: "\u{1F441}\uFE0F", tag: "Move into the unseen \u2014 only your sightlines are revealed.", accent: "#4A90D9" },
  progressive: { icon: "1\u21922\u21923", tag: "Move counts grow every turn: 1, 2, 2, 2\u2026", accent: "#7FB069" },
  racing: { icon: "\u{1F3C1}", tag: "Race your king to the far rank \u2014 no checkmates.", accent: "#D94F70" }
};
function avatarColorFor(username) {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = h * 31 + username.charCodeAt(i) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function tierFor(elo) {
  const tiers = [
    { label: "Beginner", min: 0 },
    { label: "Casual", min: 1e3 },
    { label: "Club", min: 1300 },
    { label: "Expert", min: 1600 },
    { label: "Master", min: 1900 }
  ];
  let idx = 0;
  tiers.forEach((t, i) => {
    if (elo >= t.min) idx = i;
  });
  if (idx >= tiers.length - 1) return { label: "Master", progress: 1, nextLabel: "Master" };
  const cur = tiers[idx].min;
  const next = tiers[idx + 1].min;
  return { label: tiers[idx].label, progress: Math.max(0, Math.min(1, (elo - cur) / (next - cur))), nextLabel: tiers[idx + 1].label };
}
function fmtSearch(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}
function fmtAgo(ts) {
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 6e4));
  if (mins < 1) return "just now";
  if (mins < 60) return mins + "m ago";
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + "h ago";
  return Math.floor(hrs / 24) + "d ago";
}
function MiniBoardPreview({ small }) {
  return /* @__PURE__ */ jsx6("div", { className: clsx5("online-miniboard", small && "is-small"), "aria-hidden": "true", children: /* @__PURE__ */ jsx6("div", { className: "online-arena-board online-miniboard-grid", children: Array.from({ length: 64 }, (_, sq) => {
    const p = ARENA_PIECES.find((x) => x.sq === sq);
    const light = (Math.floor(sq / 8) + sq % 8) % 2 === 0;
    return /* @__PURE__ */ jsx6("div", { className: clsx5("online-arena-sq", light ? "online-arena-sq-light" : "online-arena-sq-dark"), children: p && /* @__PURE__ */ jsx6("img", { src: pieceSrc(p.c, p.t), alt: "" }) }, sq);
  }) }) });
}
function VariantPicker({ value, onChange, includeRandom, compact }) {
  const meta = VARIANT_META[value];
  return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
    /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Variant" }),
    /* @__PURE__ */ jsxs6("div", { className: clsx5("online-variant-rail", compact && "is-compact"), role: "radiogroup", "aria-label": "Variant", children: [
      includeRandom && /* @__PURE__ */ jsxs6("button", { type: "button", role: "radio", "aria-checked": value === "random", className: clsx5("online-variant-chip", value === "random" && "is-active"), onClick: () => onChange("random"), children: [
        /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: "\u{1F3B2}" }),
        " Random"
      ] }),
      VARIANT_IDS.map((v) => /* @__PURE__ */ jsxs6("button", { type: "button", role: "radio", "aria-checked": value === v, className: clsx5("online-variant-chip", value === v && "is-active"), onClick: () => onChange(v), children: [
        /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: VARIANT_META[v]?.icon }),
        " ",
        VARIANT_NAMES[v]
      ] }, v))
    ] }),
    !compact && meta && /* @__PURE__ */ jsxs6("div", { className: "online-variant-summary", style: { borderLeftColor: meta.accent }, role: "status", children: [
      /* @__PURE__ */ jsx6("span", { "aria-hidden": "true", children: meta.icon }),
      /* @__PURE__ */ jsx6("b", { children: value === "random" ? "Random" : VARIANT_NAMES[value] ?? value }),
      /* @__PURE__ */ jsx6("span", { children: meta.tag })
    ] })
  ] });
}
function tcCaption(value) {
  const sel = TIME_CONTROLS.find((t) => t.label === value);
  const group = sel?.group ?? "";
  if (value === "\u221E") return "\u221E " + group + " \u2014 no clock, take your time";
  const m = /^(\d+)\+(\d+)$/.exec(value);
  return m ? value + " " + group + " \u2022 " + m[1] + " min + " + m[2] + "s increment" : value + " " + group;
}
function TcPicker({ value, onChange }) {
  const groups = ["Bullet", "Blitz", "Rapid", "Classical", "Casual"];
  return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
    /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Time control" }),
    /* @__PURE__ */ jsx6("div", { className: "online-tc-matrix", role: "radiogroup", "aria-label": "Time control", children: groups.map((g) => /* @__PURE__ */ jsxs6("div", { className: "online-tc-row", children: [
      /* @__PURE__ */ jsx6("span", { className: "online-tc-group", children: g }),
      /* @__PURE__ */ jsx6("span", { className: "online-tc-pills", children: TIME_CONTROLS.filter((t) => t.group === g).map((t) => /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": value === t.label, title: tcCaption(t.label), className: clsx5("online-tc-pill", value === t.label && "is-active"), onClick: () => onChange(t.label), children: t.label === "\u221E" ? "\u221E No clock" : t.label }, t.label)) })
    ] }, g)) }),
    /* @__PURE__ */ jsx6("div", { className: "online-tc-caption", role: "status", children: tcCaption(value) })
  ] });
}
function VariantConfigControls(p) {
  if (p.variant === "classic") {
    return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
      /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Reverse card mode" }),
      /* @__PURE__ */ jsxs6("div", { className: "inline-seg-row", role: "radiogroup", "aria-label": "Reverse card mode", children: [
        /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": p.reverseMode === "rotate", className: clsx5("opt inline-seg-btn", p.reverseMode === "rotate" && "opt-active"), onClick: () => p.setReverseMode("rotate"), children: "\u{1F504} Rotate sides" }),
        /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": p.reverseMode === "extra", className: clsx5("opt inline-seg-btn", p.reverseMode === "extra" && "opt-active"), onClick: () => p.setReverseMode("extra"), children: "\u23E9 Extra turn" })
      ] })
    ] });
  }
  if (p.variant === "royal") {
    return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
      /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Royal Queen options" }),
      /* @__PURE__ */ jsx6(RuleToggle, { label: "\u265B Three-check win", sub: p.threeCheck ? "First to give three checks wins." : "Win by checkmate or queen capture only.", on: p.threeCheck, onChange: p.setThreeCheck })
    ] });
  }
  if (p.variant === "mono") {
    return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
      /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Draft mode" }),
      /* @__PURE__ */ jsx6("div", { className: "inline-seg-row", role: "radiogroup", "aria-label": "Draft mode", children: [["independent", "Independent (simultaneous)"], ["mirror", "Mirror (White designs, both use it)"], ["preset", "Preset armies"]].map(([id, label]) => /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": p.monoDraftMode === id, className: clsx5("opt inline-seg-btn", p.monoDraftMode === id && "opt-active"), onClick: () => p.setMonoDraftMode(id), children: label }, id)) }),
      p.monoDraftMode === "preset" && /* @__PURE__ */ jsx6("div", { className: "inline-seg-row mt-2", children: ["standard", "balanced", "rookwall", "knightswarm", "bishopbattery"].map((id) => /* @__PURE__ */ jsx6("button", { type: "button", "aria-pressed": p.presetId === id, className: clsx5("opt inline-seg-btn", p.presetId === id && "opt-active"), onClick: () => p.setPresetId(id), children: id }, id)) }),
      p.monoDraftMode === "independent" && /* @__PURE__ */ jsx6("p", { className: "online-side-note mt-1", children: "Both players draft secretly, then armies are revealed together." })
    ] });
  }
  if (p.variant === "rush") {
    return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
      /* @__PURE__ */ jsxs6("span", { className: "online-field-label", children: [
        "Checks to win: ",
        /* @__PURE__ */ jsx6("b", { children: p.rushTarget })
      ] }),
      /* @__PURE__ */ jsx6("input", { type: "range", min: 5, max: 15, value: p.rushTarget, onChange: (e) => p.setRushTarget(Number(e.target.value)), "aria-label": "Checks to win", className: "online-range" })
    ] });
  }
  if (p.variant === "progressive") {
    return /* @__PURE__ */ jsxs6("div", { className: "online-field", children: [
      /* @__PURE__ */ jsx6("span", { className: "online-field-label", children: "Sub-mode" }),
      /* @__PURE__ */ jsxs6("div", { className: "inline-seg-row", role: "radiogroup", "aria-label": "Progressive sub-mode", children: [
        /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": p.progSubmode === "marseillais", className: clsx5("opt inline-seg-btn", p.progSubmode === "marseillais" && "opt-active"), onClick: () => p.setProgSubmode("marseillais"), children: "Marseillais (1,2,2,2\u2026)" }),
        /* @__PURE__ */ jsx6("button", { type: "button", role: "radio", "aria-checked": p.progSubmode === "progressive", className: clsx5("opt inline-seg-btn", p.progSubmode === "progressive" && "opt-active"), onClick: () => p.setProgSubmode("progressive"), children: "Progressive (1,2,3,4\u2026)" })
      ] })
    ] });
  }
  return null;
}
function RuleToggle({ label, sub, on, onChange, disabled }) {
  return /* @__PURE__ */ jsxs6("div", { className: clsx5("online-rule-switch", on && "is-on", disabled && "is-disabled"), children: [
    /* @__PURE__ */ jsx6("button", { type: "button", role: "switch", "aria-checked": on, "aria-label": label, disabled, className: "online-switch", onClick: () => onChange(!on), children: /* @__PURE__ */ jsx6("i", { "aria-hidden": "true" }) }),
    /* @__PURE__ */ jsxs6("span", { className: "online-rule-text", children: [
      /* @__PURE__ */ jsx6("b", { children: label }),
      sub && /* @__PURE__ */ jsx6("small", { children: sub })
    ] })
  ] });
}

// src/chess-uno-hybrid-game/src/ui/OnlineGame.tsx
import { useCallback as useCallback3, useEffect as useEffect7, useMemo as useMemo6, useRef as useRef7, useState as useState7 } from "https://esm.sh/react@19.2.6";
import clsx9 from "https://esm.sh/clsx@2.1.1";

// src/chess-uno-hybrid-game/src/ui/Prompts.tsx
import clsx6 from "https://esm.sh/clsx@2.1.1";
import { jsx as jsx7, jsxs as jsxs7 } from "https://esm.sh/react@19.2.6/jsx-runtime";
function WildPicker({ color, onPick, types }) {
  const list = types ?? ["p", "n", "b", "r", "q", "k"];
  return /* @__PURE__ */ jsxs7("div", { className: "prompt-box", role: "dialog", "aria-label": "Choose a piece type", children: [
    /* @__PURE__ */ jsx7("h3", { children: "Wild \u2014 name a piece type" }),
    /* @__PURE__ */ jsx7("p", { className: "text-xs text-slate-300 mb-3", children: "Your opponent must move this type if a legal move exists." }),
    /* @__PURE__ */ jsx7("div", { className: "grid grid-cols-3 sm:grid-cols-6 gap-2", children: list.map((t) => /* @__PURE__ */ jsxs7("button", { className: "pick-btn", onClick: () => onPick(t), "aria-label": PIECE_NAMES[t], children: [
      /* @__PURE__ */ jsx7("img", { src: pieceSrc(color, t), alt: "", className: "w-10 h-10" }),
      /* @__PURE__ */ jsx7("span", { children: PIECE_NAMES[t] })
    ] }, t)) })
  ] });
}
function ColorPicker({ onPick }) {
  return /* @__PURE__ */ jsxs7("div", { className: "prompt-box", role: "dialog", "aria-label": "Choose square color", children: [
    /* @__PURE__ */ jsx7("h3", { children: "Square Color \u2014 light or dark?" }),
    /* @__PURE__ */ jsx7("p", { className: "text-xs text-slate-300 mb-3", children: "Your opponent must move a piece standing on that square color." }),
    /* @__PURE__ */ jsxs7("div", { className: "grid grid-cols-2 gap-3", children: [
      /* @__PURE__ */ jsxs7("button", { className: "pick-btn", onClick: () => onPick("light"), children: [
        /* @__PURE__ */ jsx7("span", { className: "w-12 h-12 rounded-md border-2 border-white/40", style: { background: "var(--sq-light)" } }),
        /* @__PURE__ */ jsx7("span", { children: "Light squares" })
      ] }),
      /* @__PURE__ */ jsxs7("button", { className: "pick-btn", onClick: () => onPick("dark"), children: [
        /* @__PURE__ */ jsx7("span", { className: "w-12 h-12 rounded-md border-2 border-white/40", style: { background: "var(--sq-dark)" } }),
        /* @__PURE__ */ jsx7("span", { children: "Dark squares" })
      ] })
    ] })
  ] });
}
function PromotionPicker({ color, onPick, onCancel, types }) {
  const list = types ?? ["q", "r", "b", "n"];
  return /* @__PURE__ */ jsx7("div", { className: "modal-back", onClick: onCancel, children: /* @__PURE__ */ jsxs7("div", { className: "prompt-box", role: "dialog", "aria-label": "Promote pawn", onClick: (e) => e.stopPropagation(), children: [
    /* @__PURE__ */ jsx7("h3", { children: "Promote your pawn" }),
    /* @__PURE__ */ jsx7("div", { className: "grid grid-cols-4 gap-2 mt-3", children: list.map((t) => /* @__PURE__ */ jsxs7("button", { className: "pick-btn", onClick: () => onPick(t), "aria-label": PIECE_NAMES[t], children: [
      /* @__PURE__ */ jsx7("img", { src: pieceSrc(color, t), alt: "", className: "w-12 h-12" }),
      /* @__PURE__ */ jsx7("span", { children: PIECE_NAMES[t] })
    ] }, t)) }),
    /* @__PURE__ */ jsx7("button", { className: "btn-ghost mt-3 w-full", onClick: onCancel, children: "Cancel" })
  ] }) });
}
function PlacementPanel({
  color,
  kindLabel,
  options,
  type,
  square,
  onType,
  onConfirm,
  onCancel
}) {
  return /* @__PURE__ */ jsxs7("div", { className: "panel border-amber-400/60 bg-amber-400/10", "aria-live": "polite", children: [
    /* @__PURE__ */ jsx7("div", { className: "flex items-center justify-between mb-2", children: /* @__PURE__ */ jsxs7("h3", { className: "text-amber-300 font-semibold text-sm tracking-wide uppercase", children: [
      "\u2728 ",
      kindLabel,
      " \u2014 placement"
    ] }) }),
    /* @__PURE__ */ jsx7("p", { className: "text-xs text-slate-200 mb-2", children: "Your move is replaced: add one piece to an empty square on your back two ranks. Glowing squares are legal." }),
    /* @__PURE__ */ jsx7("div", { className: "flex gap-2 flex-wrap mb-3", children: options.map((o) => /* @__PURE__ */ jsxs7("button", { className: clsx6("pick-btn !flex-row !py-1.5 !px-2.5", type === o.type && "pick-btn-active"), onClick: () => onType(o.type), children: [
      /* @__PURE__ */ jsx7("img", { src: pieceSrc(color, o.type), alt: "", className: "w-8 h-8" }),
      /* @__PURE__ */ jsx7("span", { children: PIECE_NAMES[o.type] })
    ] }, o.type)) }),
    /* @__PURE__ */ jsx7("div", { className: "text-xs text-slate-300 mb-2 min-h-4", children: !type ? "Choose a piece type\u2026" : !square ? `Tap a glowing square for your ${PIECE_NAMES[type]}.` : `Place ${PIECE_NAMES[type]} on ${square}?` }),
    /* @__PURE__ */ jsxs7("div", { className: "flex gap-2", children: [
      /* @__PURE__ */ jsx7("button", { className: "btn-primary flex-1", disabled: !type || !square, onClick: onConfirm, children: "Confirm" }),
      /* @__PURE__ */ jsx7("button", { className: "btn-ghost flex-1", disabled: !type && !square, onClick: onCancel, children: "Cancel" })
    ] })
  ] });
}

// src/chess-uno-hybrid-game/src/ui/Panels.tsx
import { useEffect as useEffect6, useRef as useRef6 } from "https://esm.sh/react@19.2.6";
import clsx7 from "https://esm.sh/clsx@2.1.1";
import { jsx as jsx8, jsxs as jsxs8 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var PIECE_ORDER = ["q", "r", "b", "n", "p"];
function PlayerBar({
  name,
  color,
  captured,
  active,
  thinking,
  badge,
  exposure
}) {
  const sorted = [...captured].sort((a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b));
  const capColor = other(color);
  return /* @__PURE__ */ jsxs8("div", { className: clsx7("player-bar", active && "player-bar-active"), children: [
    /* @__PURE__ */ jsx8("span", { className: clsx7("avatar", color === "w" ? "avatar-w" : "avatar-b") }),
    exposure !== void 0 && /* @__PURE__ */ jsx8("span", { className: clsx7("exp-pips", exposure >= 4 && "exp-pips-exposed", exposure === 3 && "exp-pips-warn"), title: `Exposure ${exposure}/4${exposure >= 4 ? " \u2014 Exposed!" : ""}`, "aria-label": `Exposure ${exposure} of 4`, children: [0, 1, 2, 3].map((i) => /* @__PURE__ */ jsx8("i", { className: clsx7("exp-pip", i < exposure && "exp-pip-on") }, i)) }),
    /* @__PURE__ */ jsxs8("div", { className: "min-w-0", children: [
      /* @__PURE__ */ jsxs8("div", { className: "font-semibold text-sm leading-tight truncate", children: [
        name,
        " ",
        badge && /* @__PURE__ */ jsx8("span", { className: "text-[10px] uppercase tracking-wider text-amber-300 ml-1", children: badge })
      ] }),
      thinking ? /* @__PURE__ */ jsxs8("div", { className: "text-[11px] text-sky-300 thinking", children: [
        "thinking",
        /* @__PURE__ */ jsx8("span", { children: "." }),
        /* @__PURE__ */ jsx8("span", { children: "." }),
        /* @__PURE__ */ jsx8("span", { children: "." })
      ] }) : /* @__PURE__ */ jsx8("div", { className: "text-[11px] text-slate-400", children: active ? "to move" : "waiting" })
    ] }),
    /* @__PURE__ */ jsx8("div", { className: "tray", "data-tray": color, "aria-label": "Captured pieces", children: sorted.map((t, i) => /* @__PURE__ */ jsx8("img", { src: pieceSrc(capColor, t), alt: t, className: "w-5 h-5 -ml-1.5 first:ml-0" }, i)) })
  ] });
}
function RoyalHud({ game, human, oppLabel = "AI" }) {
  const royal = game.royal;
  if (!royal) return null;
  const ai = other(human);
  const crowns = (n) => /* @__PURE__ */ jsx8("span", { className: "check-crowns", "aria-label": `${n} of 3 checks`, children: [0, 1, 2].map((i) => /* @__PURE__ */ jsx8("span", { className: clsx7("check-crown", i < n && "check-crown-on"), children: "\u265B" }, i)) });
  const pips = (n) => /* @__PURE__ */ jsx8("span", { className: clsx7("exp-pips", n >= 4 && "exp-pips-exposed", n === 3 && "exp-pips-warn"), children: [0, 1, 2, 3].map((i) => /* @__PURE__ */ jsx8("i", { className: clsx7("exp-pip", i < n && "exp-pip-on") }, i)) });
  return /* @__PURE__ */ jsxs8("div", { className: "panel royal-hud", "aria-live": "polite", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "Royal Queen" }),
    threeCheckOn(game) && /* @__PURE__ */ jsxs8("div", { className: "royal-hud-row", children: [
      /* @__PURE__ */ jsx8("span", { className: "royal-hud-label", children: "Checks given" }),
      crowns(royal.checkCount),
      /* @__PURE__ */ jsxs8("span", { className: "text-[11px] text-slate-400", children: [
        royal.checkCount,
        "/3"
      ] })
    ] }),
    /* @__PURE__ */ jsxs8("div", { className: "royal-hud-row", children: [
      /* @__PURE__ */ jsx8("span", { className: "royal-hud-label", children: "Your queen exposure" }),
      pips(royal.exposureCounter[human]),
      /* @__PURE__ */ jsx8("span", { className: clsx7("text-[11px]", royal.exposureCounter[human] >= 4 ? "text-red-300 font-bold" : "text-slate-400"), children: royal.exposureCounter[human] >= 4 ? "EXPOSED" : `${royal.exposureCounter[human]}/4` })
    ] }),
    /* @__PURE__ */ jsxs8("div", { className: "royal-hud-row", children: [
      /* @__PURE__ */ jsxs8("span", { className: "royal-hud-label", children: [
        oppLabel,
        " queen exposure"
      ] }),
      pips(royal.exposureCounter[ai]),
      /* @__PURE__ */ jsx8("span", { className: clsx7("text-[11px]", royal.exposureCounter[ai] >= 4 ? "text-red-300 font-bold" : "text-slate-400"), children: royal.exposureCounter[ai] >= 4 ? "EXPOSED" : `${royal.exposureCounter[ai]}/4` })
    ] }),
    /* @__PURE__ */ jsx8("p", { className: "text-[11px] text-slate-500 mt-1", children: "Move your queen to a fresh square every 4 turns, or she can be captured." })
  ] });
}
function RushHud({ game, human, oppLabel = "AI" }) {
  const rush = game.rush;
  if (!rush) return null;
  const ai = other(human);
  const row = (label, c) => {
    const n = rush.checkCount[c];
    const mood = n >= rush.target - 1 ? "rush-hot" : n === rush.target - 2 ? "rush-warm" : "";
    return /* @__PURE__ */ jsxs8("div", { className: "royal-hud-row", children: [
      /* @__PURE__ */ jsx8("span", { className: "royal-hud-label", children: label }),
      /* @__PURE__ */ jsxs8("span", { className: clsx7("rush-count", mood), children: [
        /* @__PURE__ */ jsx8("b", { className: "rush-pop", children: n }, n),
        /* @__PURE__ */ jsxs8("span", { className: "text-slate-400", children: [
          " / ",
          rush.target
        ] })
      ] })
    ] }, c);
  };
  return /* @__PURE__ */ jsxs8("div", { className: "panel rush-hud", "aria-live": "polite", children: [
    /* @__PURE__ */ jsxs8("div", { className: "panel-title", children: [
      "\u265B Check Rush \u2014 first to ",
      rush.target
    ] }),
    row("You", human),
    row(oppLabel, ai),
    /* @__PURE__ */ jsx8("p", { className: "text-[11px] text-slate-500 mt-1", children: "Every check you give counts. Checkmate still wins outright." })
  ] });
}
function ProgHud({ game, human, oppLabel = "AI" }) {
  const prog = game.prog;
  if (!prog) return null;
  const ai = other(human);
  const name = (c) => c === human ? "You" : oppLabel;
  const activeColor = colorOfTurn(prog.turnIndex);
  const humanInCheck = isKingInCheck(game.fen, human);
  const aiInCheck = isKingInCheck(game.fen, ai);
  const humanDoomed = !game.result && humanInCheck && turnOfFen(game) === human && prog.movesRemaining <= 6 && !canResolveCheck(game, human, prog.movesRemaining);
  const summary = prog.lastTurnSummary;
  const next1 = prog.turnIndex + 1;
  const next2 = prog.turnIndex + 2;
  return /* @__PURE__ */ jsxs8("div", { className: "panel prog-hud", "aria-live": "polite", children: [
    /* @__PURE__ */ jsxs8("div", { className: "panel-title", children: [
      "\u265F Multi-Move \u2014 ",
      prog.submode === "progressive" ? "Progressive" : "Marseillais"
    ] }),
    /* @__PURE__ */ jsxs8("div", { className: "prog-hud-row", children: [
      /* @__PURE__ */ jsxs8("span", { className: "royal-hud-label", children: [
        "Turn ",
        prog.turnIndex + 1
      ] }),
      /* @__PURE__ */ jsxs8("span", { className: "text-sm font-bold text-amber-200", children: [
        name(activeColor),
        " make",
        activeColor === human ? "" : "s",
        " ",
        formatN(prog.turnN),
        " move",
        prog.turnN === 1 ? "" : "s",
        prog.turnN > 1 && /* @__PURE__ */ jsxs8("span", { className: "text-slate-300 font-semibold", children: [
          " (",
          prog.movesRemaining,
          " left)"
        ] })
      ] })
    ] }),
    prog.turnMoves.length > 0 && /* @__PURE__ */ jsxs8("div", { className: "text-[12px] text-slate-300", children: [
      "This turn: ",
      /* @__PURE__ */ jsxs8("b", { children: [
        activeColor === human ? "You" : oppLabel,
        ": ",
        prog.turnMoves.join(", ")
      ] })
    ] }),
    humanDoomed ? /* @__PURE__ */ jsx8("div", { className: "prog-check-warn prog-check-warn-strong", children: "\u26A0 Checkmate \u2014 you lose (no resolving move available)" }) : humanInCheck && turnOfFen(game) === human ? /* @__PURE__ */ jsxs8("div", { className: "prog-check-warn", children: [
      "\u26A0 Your king is in check \u2014 resolve by end of turn (",
      prog.movesRemaining,
      " move",
      prog.movesRemaining === 1 ? "" : "s",
      " remaining)"
    ] }) : aiInCheck && turnOfFen(game) === ai ? /* @__PURE__ */ jsxs8("div", { className: "text-[12px] text-emerald-300 font-semibold", children: [
      oppLabel,
      " king is in check \u2014 they must resolve it this turn."
    ] }) : null,
    summary && /* @__PURE__ */ jsxs8("div", { className: "text-[12px] text-slate-400", children: [
      "Last turn \u2014 ",
      summary.color === "w" ? "White" : "Black",
      ": ",
      /* @__PURE__ */ jsx8("span", { className: "text-slate-200", children: summary.moves.join(", ") })
    ] }),
    prog.submode === "progressive" && /* @__PURE__ */ jsxs8("div", { className: "text-[11px] text-slate-500", children: [
      "Next: ",
      colorOfTurn(next1) === "w" ? "White" : "Black",
      " ",
      formatN(turnNForIndex(prog.submode, next1)),
      ", ",
      colorOfTurn(next2) === "w" ? "White" : "Black",
      " ",
      formatN(turnNForIndex(prog.submode, next2))
    ] }),
    !prog.passingThrough && /* @__PURE__ */ jsx8("div", { className: "text-[11px] text-slate-500", children: "Passing through check: OFF \u2014 every move must leave your king safe." }),
    prog.captureKing && /* @__PURE__ */ jsx8("div", { className: "text-[11px] text-red-300", children: "Capture the King: ON \u2014 capturing the king wins instantly." })
  ] });
}
var turnOfFen = (game) => game.fen.split(" ")[1];
function RacingHud({ game, human, oppLabel = "AI" }) {
  const ai = other(human);
  const row = (label, c) => {
    const d = distanceToFinish(game, c);
    const sq = kingSquare(game.fen, c) ?? "\u2014";
    const target = c === "w" ? 8 : 1;
    const hot = d <= 2;
    return /* @__PURE__ */ jsxs8("div", { className: "royal-hud-row", children: [
      /* @__PURE__ */ jsxs8("span", { className: "royal-hud-label", children: [
        label,
        " king ",
        sq
      ] }),
      /* @__PURE__ */ jsxs8("span", { className: clsx7("race-clock", hot && "race-clock-hot"), children: [
        "To rank ",
        target,
        ": ",
        /* @__PURE__ */ jsx8("b", { children: d }),
        " move",
        d === 1 ? "" : "s"
      ] })
    ] }, c);
  };
  return /* @__PURE__ */ jsxs8("div", { className: "panel racing-hud", "aria-live": "polite", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "\u{1F3C1} Racing Kings \u2014 race clock" }),
    row("You", human),
    row(oppLabel, ai),
    /* @__PURE__ */ jsxs8("p", { className: "text-[11px] text-slate-500 mt-1", children: [
      "First king home wins. No check \u2014 kings can never be captured or stand adjacent.",
      kingPathClear(game, human) ? " Your king has a clear path home!" : ""
    ] })
  ] });
}
var FOG_TONE = {
  info: "text-slate-300",
  good: "text-emerald-300",
  bad: "text-red-300",
  ai: "text-sky-300"
};
function FogFeed({ items }) {
  const ref = useRef6(null);
  useEffect6(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length]);
  return /* @__PURE__ */ jsxs8("div", { className: "panel fog-feed", "aria-live": "polite", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "\u{1F441} Fog feed" }),
    items.length === 0 ? /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "No events yet \u2014 explore into the fog." }) : /* @__PURE__ */ jsx8("div", { ref, className: "fog-feed-list", tabIndex: 0, "aria-label": "Fog of war events", children: items.slice(-8).map((it) => /* @__PURE__ */ jsx8("div", { className: clsx7("fog-feed-item", FOG_TONE[it.tone]), children: it.text }, it.id)) })
  ] });
}
var RESERVE_BG = {
  q: "rgba(251,191,36,0.28)",
  r: "rgba(248,113,113,0.22)",
  b: "rgba(167,139,250,0.25)",
  n: "rgba(74,222,128,0.22)",
  p: "rgba(148,163,184,0.28)",
  k: "rgba(125,211,252,0.25)"
};
function ReservePanel({
  color,
  reserve,
  mine,
  interactive,
  selectedType,
  landedType,
  onSelect,
  oppLabel = "AI"
}) {
  const sorted = [...reserve].sort((a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b));
  return /* @__PURE__ */ jsxs8("div", { className: "panel reserve-panel", "data-reserve": color, "aria-label": `${mine ? "Your" : oppLabel + "'s"} reserve`, children: [
    /* @__PURE__ */ jsxs8("div", { className: "panel-title", children: [
      mine ? "Your reserve" : oppLabel + "'s reserve",
      " \xB7 ",
      sorted.length
    ] }),
    sorted.length === 0 ? /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "Empty \u2014 capture a piece to hold it here." }) : /* @__PURE__ */ jsx8("div", { className: "reserve-row", children: sorted.map((t, i) => /* @__PURE__ */ jsx8(
      "button",
      {
        type: "button",
        "data-reserve-piece": t,
        "data-reserve-color": color,
        className: clsx7("reserve-piece", selectedType === t && "reserve-piece-selected", landedType === t && "reserve-just-landed"),
        style: { background: RESERVE_BG[t] },
        "aria-label": mine ? `Drop ${PIECE_NAMES[t]} from reserve` : `${PIECE_NAMES[t]} in reserve`,
        "aria-pressed": mine ? selectedType === t : void 0,
        title: mine ? `Drop a ${PIECE_NAMES[t]}` : `${PIECE_NAMES[t]}`,
        draggable: interactive && mine,
        disabled: !interactive || !mine,
        onClick: () => onSelect?.(t),
        onDragStart: (e) => {
          e.dataTransfer.setData("text/plain", t);
          e.dataTransfer.effectAllowed = "move";
        },
        children: /* @__PURE__ */ jsx8("img", { src: pieceSrc(color, t), alt: "", draggable: false })
      },
      i
    )) }),
    mine && interactive && /* @__PURE__ */ jsx8("p", { className: "text-[11px] text-slate-500 mt-1", children: "Click a piece, then a highlighted square \u2014 or drag it there. Esc cancels." })
  ] });
}
function PilePanel({
  deckCount,
  discardCount,
  discardTop,
  pulse,
  awaitingDraw,
  onDeckClick
}) {
  return /* @__PURE__ */ jsx8("div", { className: "panel", children: /* @__PURE__ */ jsxs8("div", { className: "flex items-end justify-around gap-3", children: [
    /* @__PURE__ */ jsxs8("div", { className: "text-center", children: [
      /* @__PURE__ */ jsxs8(
        "button",
        {
          type: "button",
          "data-deck": true,
          className: clsx7("pile deck-btn", pulse && "deck-pulse", awaitingDraw && "deck-awaiting"),
          "aria-label": awaitingDraw ? "Draw a card from the deck" : `Deck: ${deckCount} cards`,
          disabled: !awaitingDraw,
          onClick: onDeckClick,
          children: [
            /* @__PURE__ */ jsx8(CardBack, { width: 74, className: "stack-3" }),
            /* @__PURE__ */ jsx8(CardBack, { width: 74, className: "stack-2" }),
            /* @__PURE__ */ jsx8(CardBack, { width: 74, className: "stack-1" }),
            /* @__PURE__ */ jsx8("span", { className: "pile-count", children: deckCount })
          ]
        }
      ),
      /* @__PURE__ */ jsx8("div", { className: clsx7("text-[11px] uppercase tracking-wider mt-2", awaitingDraw ? "text-amber-300 font-bold" : "text-slate-400"), children: awaitingDraw ? "Click deck to draw" : `Deck \xB7 ${deckCount}` })
    ] }),
    /* @__PURE__ */ jsxs8("div", { className: "text-center", children: [
      /* @__PURE__ */ jsx8("div", { "data-discard": true, className: "pile", "aria-label": `Discard pile: ${discardCount} cards`, children: discardTop ? /* @__PURE__ */ jsx8(CardFace, { card: discardTop, width: 74 }) : /* @__PURE__ */ jsx8("div", { className: "pile-empty", children: "empty" }) }),
      /* @__PURE__ */ jsxs8("div", { className: "text-[11px] uppercase tracking-wider text-slate-400 mt-2", children: [
        "Discard \xB7 ",
        discardCount
      ] })
    ] })
  ] }) });
}
function EffectBanner({ game, human, oppLabel = "AI" }) {
  const name = (c) => c === human ? "You" : oppLabel;
  const items = [];
  if (game.constraint) items.push({ icon: "\u2696\uFE0F", text: constraintText(game.constraint).replace(game.constraint.target === "w" ? "White" : "Black", name(game.constraint.target)), tone: "amber" });
  ["w", "b"].forEach((c) => {
    const p = game.pending[c];
    if (p) items.push({ icon: "\u2728", text: `${name(c)}: ${p === "supports" ? "Add Supports" : "Add Minor Piece"} pending \u2014 placement replaces the next move`, tone: "gold" });
  });
  if (game.skipFor) items.push({ icon: "\u2298", text: `Skip: ${name(game.skipFor)}'s next card will be nullified`, tone: "red" });
  if (game.royal) {
    ["w", "b"].forEach((c) => {
      const n = game.royal.exposureCounter[c];
      if (n >= 4) items.push({ icon: "!", text: `${name(c) === "You" ? "Your" : oppLabel + "'s"} queen is EXPOSED \u2014 it can be captured`, tone: "red" });
      else if (n === 3) items.push({ icon: "!", text: `${name(c) === "You" ? "Your" : oppLabel + "'s"} queen must reach a fresh square this turn or become Exposed`, tone: "amber" });
    });
    if (threeCheckOn(game) && game.royal.checkCount === 2) items.push({ icon: "\u265B", text: "Next check wins the game (three-check rule)", tone: "gold" });
  }
  if (game.rush) {
    const t = game.rush.target;
    const mine = game.rush.checkCount[human];
    const theirs = game.rush.checkCount[other(human)];
    if (theirs >= t - 1) items.push({ icon: "\u265B", text: `${oppLabel} is one check from winning (${theirs}/${t}) \u2014 defend your king!`, tone: "red" });
    else if (theirs === t - 2) items.push({ icon: "\u265B", text: `${oppLabel} is two checks from winning (${theirs}/${t})`, tone: "amber" });
    if (mine >= t - 1) items.push({ icon: "\u265B", text: `One more check wins the game (${mine}/${t})!`, tone: "gold" });
  }
  return /* @__PURE__ */ jsxs8("div", { className: "panel", "aria-live": "polite", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "Active / pending effect" }),
    items.length === 0 ? /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "No active effects." }) : /* @__PURE__ */ jsx8("ul", { className: "space-y-1.5", children: items.map((it, i) => /* @__PURE__ */ jsxs8("li", { className: clsx7("effect-item", `effect-${it.tone}`), children: [
      /* @__PURE__ */ jsx8("span", { children: it.icon }),
      /* @__PURE__ */ jsx8("span", { children: it.text })
    ] }, i)) })
  ] });
}
function CardLog({ game, human, oppLabel = "AI" }) {
  const entries = game.log.filter((l) => l.card || l.text).slice(0, 6);
  const last = game.log.find((l) => l.card);
  return /* @__PURE__ */ jsxs8("div", { className: "panel", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "Card log" }),
    last ? /* @__PURE__ */ jsxs8("div", { className: clsx7("last-card", last.fizzled && "opacity-80"), children: [
      /* @__PURE__ */ jsx8("span", { className: "text-slate-400", children: "Last card:" }),
      " ",
      /* @__PURE__ */ jsx8("b", { children: cardName(last.card) }),
      " ",
      /* @__PURE__ */ jsxs8("span", { className: "text-slate-400", children: [
        "(",
        last.by === human ? "you" : oppLabel,
        ")"
      ] }),
      /* @__PURE__ */ jsx8("div", { className: "text-slate-200 text-[13px]", children: last.text })
    ] }) : /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "No card drawn yet." }),
    /* @__PURE__ */ jsx8("ul", { className: "mt-2 space-y-1 max-h-28 overflow-auto pr-1", children: entries.slice(1).map((e) => /* @__PURE__ */ jsxs8("li", { className: clsx7("text-[12px] leading-snug", e.fizzled ? "text-slate-500" : "text-slate-300"), children: [
      "\u2022 ",
      e.text
    ] }, e.id)) })
  ] });
}
function HistoryPanel({ game }) {
  const ref = useRef6(null);
  useEffect6(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [game.history.length]);
  if (game.variant === "progressive") {
    const rows2 = [];
    let n2 = 0;
    for (const h of game.history) {
      const last = rows2[rows2.length - 1];
      if (!last || last.color !== h.color) {
        rows2.push({ n: ++n2, color: h.color, text: h.text });
      } else {
        last.text += `, ${h.text}`;
      }
    }
    return /* @__PURE__ */ jsxs8("div", { className: "panel", children: [
      /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "Move history" }),
      /* @__PURE__ */ jsxs8("div", { ref, className: "history", tabIndex: 0, "aria-label": "Move history", children: [
        rows2.length === 0 && /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "No moves yet." }),
        rows2.map((r) => /* @__PURE__ */ jsxs8("div", { className: "history-row", children: [
          /* @__PURE__ */ jsxs8("span", { className: "text-slate-500 w-7", children: [
            r.n,
            "."
          ] }),
          /* @__PURE__ */ jsxs8("span", { className: "flex-1", children: [
            /* @__PURE__ */ jsxs8("span", { className: "text-slate-500", children: [
              r.color === "w" ? "White" : "Black",
              ":"
            ] }),
            " ",
            r.text
          ] })
        ] }, r.n))
      ] })
    ] });
  }
  const rows = [];
  let n = 0;
  for (const h of game.history) {
    if (h.color === "w" || rows.length === 0) {
      rows.push({ n: ++n });
    }
    const row = rows[rows.length - 1];
    if (h.color === "w") row.w = h.text;
    else row.b = h.text;
  }
  return /* @__PURE__ */ jsxs8("div", { className: "panel", children: [
    /* @__PURE__ */ jsx8("div", { className: "panel-title", children: "Move history" }),
    /* @__PURE__ */ jsxs8("div", { ref, className: "history", tabIndex: 0, "aria-label": "Move history", children: [
      rows.length === 0 && /* @__PURE__ */ jsx8("div", { className: "text-sm text-slate-400", children: "No moves yet." }),
      rows.map((r) => /* @__PURE__ */ jsxs8("div", { className: "history-row", children: [
        /* @__PURE__ */ jsxs8("span", { className: "text-slate-500 w-7", children: [
          r.n,
          "."
        ] }),
        /* @__PURE__ */ jsx8("span", { className: "w-16", children: r.w ?? "\u2026" }),
        /* @__PURE__ */ jsx8("span", { className: "w-16", children: r.b ?? "" })
      ] }, r.n))
    ] })
  ] });
}
var DIFFICULTY_LABEL = {
  easy: "Easy",
  medium: "Medium",
  advanced: "Advanced",
  super: "Super",
  ultimate: "Ultimate"
};

// src/chess-uno-hybrid-game/src/ui/Effects.tsx
import { useMemo as useMemo5 } from "https://esm.sh/react@19.2.6";
import clsx8 from "https://esm.sh/clsx@2.1.1";
import { jsx as jsx9 } from "https://esm.sh/react@19.2.6/jsx-runtime";
function Toasts({ items }) {
  return /* @__PURE__ */ jsx9("div", { className: "toast-stack", "aria-live": "polite", role: "status", children: items.map((t) => /* @__PURE__ */ jsx9("div", { className: clsx8("toast", `toast-${t.kind}`), children: t.text }, t.id)) });
}
var COLORS = ["#fbbf24", "#f87171", "#60a5fa", "#34d399", "#e879f9", "#ffffff", "#fb923c"];
function Confetti() {
  const items = useMemo5(
    () => Array.from({ length: 120 }, () => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.8,
      dur: 2.6 + Math.random() * 2.4,
      size: 6 + Math.random() * 8,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      rot: Math.random() * 360,
      drift: (Math.random() - 0.5) * 240,
      round: Math.random() > 0.6
    })),
    []
  );
  return /* @__PURE__ */ jsx9("div", { className: "confetti", "aria-hidden": true, children: items.map((c, i) => /* @__PURE__ */ jsx9(
    "i",
    {
      style: {
        left: `${c.left}%`,
        width: c.size,
        height: c.size * (c.round ? 1 : 0.5),
        borderRadius: c.round ? "50%" : 2,
        background: c.color,
        animationDelay: `${c.delay}s`,
        animationDuration: `${c.dur}s`,
        ["--drift"]: `${c.drift}px`,
        ["--rot"]: `${c.rot}deg`
      }
    },
    i
  )) });
}

// src/chess-uno-hybrid-game/src/ui/OnlineGame.tsx
import { Chess as Chess4 } from "https://esm.sh/chess.js@1.4.0";
import { Fragment as Fragment4, jsx as jsx10, jsxs as jsxs9 } from "https://esm.sh/react@19.2.6/jsx-runtime";
var EMOTES = ["Good game!", "Nice move!", "Oops!", "Thinking\u2026", "Well played!", "\u{1F91D}", "\u{1F440}"];
function fmtClock(ms, baseSec) {
  if (baseSec <= 0) return "\u221E";
  const clamped = Math.max(0, ms);
  const m = Math.floor(clamped / 6e4);
  const s = Math.floor(clamped % 6e4 / 1e3);
  const ss = String(s).padStart(2, "0");
  if (clamped < 2e4) return `${m}:${ss}.${Math.floor(clamped % 1e3 / 100)}`;
  return `${m}:${ss}`;
}
function OnlineGame({
  gameId,
  initialSnap,
  settings,
  onExit,
  onSwitchGame
}) {
  const [snap, setSnap] = useState7(initialSnap ?? null);
  const [loadErr, setLoadErr] = useState7(null);
  const [notice, setNotice] = useState7(null);
  const [rules, setRules] = useState7(false);
  const [selected, setSelected] = useState7(null);
  const [promo, setPromo] = useState7(null);
  const [dropPiece, setDropPiece] = useState7(null);
  const [placeType, setPlaceType] = useState7(null);
  const [placeSq, setPlaceSq] = useState7(null);
  const [swapFirst, setSwapFirst] = useState7(null);
  const [swapSecond, setSwapSecond] = useState7(null);
  const [chatText, setChatText] = useState7("");
  const [resignArm, setResignArm] = useState7(false);
  const [leaveArm, setLeaveArm] = useState7(false);
  const [reviewIdx, setReviewIdx] = useState7(null);
  const [cardAnim, setCardAnim] = useState7(null);
  const [toasts, setToasts] = useState7([]);
  const [nowTick, setNowTick] = useState7(() => Date.now());
  const [localDraft, setLocalDraft] = useState7(() => ({ ...PRESETS.standard.draft }));
  const snapRef = useRef7(snap);
  snapRef.current = snap;
  const resolveSentRef = useRef7(/* @__PURE__ */ new Set());
  const chatLogRef = useRef7(null);
  const toastIdRef = useRef7(0);
  const toast = useCallback3((text, kind = "info") => {
    const id = ++toastIdRef.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const sendIntent = useCallback3(async (intent) => {
    const res = await onlineClient.intent(gameId, intent);
    if (!res.ok && res.err) {
      setNotice(res.err);
      window.setTimeout(() => setNotice(null), 4e3);
    }
    return res;
  }, [gameId]);
  const fetchSnap = useCallback3(async () => {
    const res = await onlineClient.call("getGame", { gameId });
    if (res.ok && res.snap) {
      setSnap(res.snap);
      setLoadErr(null);
    } else {
      setLoadErr(res.err ?? "Could not load this game.");
    }
  }, [gameId]);
  useEffect7(() => {
    const unsub = onlineClient.subscribe((ev) => {
      if (ev.t === "snap") {
        const s = ev.snap;
        if (s && s.gameId === gameId) {
          const cur = snapRef.current;
          if (!cur || s.seq >= cur.seq) setSnap(s);
        }
      } else if (ev.t === "matched" && typeof ev.gameId === "string" && ev.gameId !== gameId) {
        onSwitchGame(ev.gameId);
      } else if (ev.t === "reconnected") {
        void fetchSnap();
      }
    });
    void fetchSnap();
    return unsub;
  }, [gameId, fetchSnap, onSwitchGame]);
  useEffect7(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const status = snap?.status ?? null;
  useEffect7(() => {
    if (status !== "waiting") return;
    const id = window.setInterval(() => {
      void fetchSnap();
    }, 3e3);
    return () => window.clearInterval(id);
  }, [status, fetchSnap]);
  const game = snap?.state ?? null;
  const human = snap?.controlColor ?? "w";
  const base = snap?.myBase ?? "w";
  const oppBase = other(base);
  const turn = game ? turnOf(game.fen) : null;
  const myMoveTurn = !!game && !game.result && snap?.status === "active" && game.mode === "move" && turn === human;
  const myPlacement = !!game && !game.result && snap?.status === "active" && game.mode === "placement" && turn === human;
  const amDrawer = !!game && game.mode === "draw" && game.drawer === human;
  const awaitingDraw = amDrawer && !game.drawn && !game.result;
  useEffect7(() => {
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
  }, [snap?.seq]);
  useEffect7(() => {
    if (!myPlacement) {
      setPlaceType(null);
      setPlaceSq(null);
    }
  }, [myPlacement]);
  useEffect7(() => {
    if (!(snap?.choiceKind === "swap")) {
      setSwapFirst(null);
      setSwapSecond(null);
    }
  }, [snap?.choiceKind]);
  const prevSnapRef = useRef7(null);
  useEffect7(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snap;
    if (!snap || !prev || !snap.state || !prev.state) return;
    if (snap.state.history.length > prev.state.history.length) {
      const cap = snap.state.captured.w.length + snap.state.captured.b.length > prev.state.captured.w.length + prev.state.captured.b.length;
      play(cap ? "capture" : "move");
    }
    if (snap.state.drawn && prev.state.drawn?.id !== snap.state.drawn.id) play("card");
    if (snap.result && !prev.result) {
      if (snap.result.winnerBase === null) play("turn");
      else play(snap.result.winnerBase === snap.myBase ? "win" : "lose");
    }
  }, [snap]);
  useEffect7(() => {
    const el = chatLogRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap?.chat.length]);
  useEffect7(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setDropPiece(null);
      setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const drawnCard = game?.drawn ?? null;
  const drawnId = drawnCard?.id ?? null;
  const drawnNullified = !!game?.drawnNullified;
  useEffect7(() => {
    if (!drawnCard || !drawnId) return;
    if (cardAnim?.cardId === drawnId) return;
    setCardAnim({ card: drawnCard, cardId: drawnId, phase: "enter" });
    const t1 = window.setTimeout(() => setCardAnim((a) => a && a.cardId === drawnId ? { ...a, phase: "flip" } : a), 550);
    const t2 = window.setTimeout(() => setCardAnim((a) => a && a.cardId === drawnId ? { ...a, phase: "show" } : a), 1250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [drawnId]);
  useEffect7(() => {
    if (drawnId) return;
    setCardAnim((a) => {
      if (!a || a.phase === "exit") return a;
      const id = window.setTimeout(() => setCardAnim((cur) => cur && cur.cardId === a.cardId ? null : cur), 450);
      window.setTimeout(() => window.clearTimeout(id), 600);
      return { ...a, phase: "exit" };
    });
  }, [drawnId]);
  useEffect7(() => {
    if (!cardAnim || cardAnim.phase !== "show" || !amDrawer || !drawnId) return;
    if (snap?.choiceKind) return;
    if (resolveSentRef.current.has(drawnId)) return;
    const delay = settings.animations ? 1150 : 350;
    const id = window.setTimeout(() => {
      if (resolveSentRef.current.has(drawnId)) return;
      resolveSentRef.current.add(drawnId);
      void sendIntent({ kind: "resolve" });
    }, delay);
    return () => window.clearTimeout(id);
  }, [cardAnim?.phase, cardAnim?.cardId, amDrawer, snap?.choiceKind, drawnId, settings.animations, sendIntent]);
  const legal = useMemo6(() => {
    if (!game || !myMoveTurn || !snap) return [];
    if (isFog(game)) {
      return (snap.fog?.legalMoves ?? []).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        flags: "",
        isCapture: () => !!m.captured
      }));
    }
    if (isProg(game)) {
      return progLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        flags: m.castling ?? "",
        isCapture: () => !!m.captured
      }));
    }
    if (isRacing(game)) {
      return racingLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        flags: "",
        isCapture: () => !!m.captured
      }));
    }
    return getLegalMoves(game).map((m) => ({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      piece: m.piece,
      captured: m.captured,
      flags: m.flags ?? "",
      isCapture: () => !!m.captured
    }));
  }, [game, myMoveTurn, snap]);
  const placeOpts = useMemo6(() => {
    if (!game || !myPlacement) return [];
    const player = turnOf(game.fen);
    const kind = game.pending[player];
    return kind ? placementOptions(game.fen, player, kind, game) : [];
  }, [game, myPlacement]);
  const dropInfo = useMemo6(() => {
    const empty = { legal: /* @__PURE__ */ new Set(), illegal: /* @__PURE__ */ new Set() };
    if (!game || !myMoveTurn || !dropPiece || !isCrazy(game)) return empty;
    const legalSet = new Set(generateDropMoves(game, human).filter((d) => d.piece === dropPiece).map((d) => d.to));
    const illegal = new Set(emptySquares(game.fen).filter((sq) => !legalSet.has(sq)));
    return { legal: legalSet, illegal };
  }, [game, myMoveTurn, dropPiece, human]);
  const targets = useMemo6(() => {
    const t = /* @__PURE__ */ new Set();
    const cap = /* @__PURE__ */ new Set();
    const movable = /* @__PURE__ */ new Set();
    const fresh = /* @__PURE__ */ new Set();
    const stale = /* @__PURE__ */ new Set();
    if (selected) {
      for (const m of legal) {
        if (m.from !== selected) continue;
        (m.isCapture() ? cap : t).add(m.to);
      }
      if (game?.royal && isRoyal(game)) {
        const { grid } = parseFen(game.fen);
        const pc = pieceAt(grid, selected);
        if (pc && pc.type === "q" && pc.color === human) {
          const hist = game.royal.queenHistory[human];
          for (const m of legal) {
            if (m.from !== selected) continue;
            (hist.includes(m.to) ? stale : fresh).add(m.to);
          }
        }
      }
    }
    if (game?.constraint && myMoveTurn) for (const m of legal) movable.add(m.from);
    if (snap?.choiceKind === "swap" && amDrawer && drawnCard) {
      if (!swapFirst) {
        const { grid } = parseFen(game.fen);
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          if (!grid[r][c]) continue;
          const sq = "abcdefgh"[c] + String(8 - r);
          if (swapPartners(game.fen, sq, human, game).length) t.add(sq);
        }
      } else if (!swapSecond) {
        t.add(swapFirst);
        swapPartners(game.fen, swapFirst, human, game).forEach((s) => t.add(s));
      }
    }
    return { t, cap, movable, fresh, stale };
  }, [selected, legal, game, human, myMoveTurn, snap?.choiceKind, amDrawer, drawnCard, swapFirst, swapSecond]);
  const glow = useMemo6(() => {
    const s = /* @__PURE__ */ new Set();
    if (game?.mode === "placement" && myPlacement) {
      const opts = placeType ? placeOpts.filter((o) => o.type === placeType) : placeOpts;
      opts.forEach((o) => o.squares.forEach((q) => s.add(q)));
      if (placeSq) {
        s.clear();
        s.add(placeSq);
      }
    }
    if (game?.rush && !game.result && myMoveTurn && game.rush.checkCount[oppBase] >= game.rush.target - 1) {
      const parts = game.fen.split(" ");
      parts[1] = oppBase;
      const oppFen = parts.join(" ");
      for (const m of legalMoves(oppFen)) {
        const ch = new Chess4(oppFen);
        ch.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (ch.isCheck()) s.add(m.from);
      }
    }
    if (game && isCrazy(game) && dropPiece) dropInfo.legal.forEach((q) => s.add(q));
    return s;
  }, [game, myPlacement, myMoveTurn, placeOpts, placeType, placeSq, dropPiece, dropInfo, oppBase]);
  const pulse = useMemo6(() => {
    const s = /* @__PURE__ */ new Set();
    if (swapFirst) s.add(swapFirst);
    if (swapSecond) s.add(swapSecond);
    return s;
  }, [swapFirst, swapSecond]);
  const onSquareClick = (sq) => {
    if (!game || reviewIdx !== null) return;
    if (snap?.choiceKind === "swap" && amDrawer && drawnCard) {
      const { grid } = parseFen(game.fen);
      if (!pieceAt(grid, sq)) {
        toast("Click a piece to swap", "info");
        return;
      }
      if (!swapFirst || sq === swapFirst) {
        if (sq === swapFirst) {
          setSwapFirst(null);
          return;
        }
        if (swapPartners(game.fen, sq, human, game).length === 0) {
          toast("That piece has no legal swap partner", "fizzle");
          return;
        }
        setSwapFirst(sq);
        return;
      }
      if (swapResult(game.fen, swapFirst, sq, human, game)) {
        const a = swapFirst, b = sq;
        setSwapSecond(sq);
        window.setTimeout(() => {
          void sendIntent({ kind: "resolve", choice: { swap: [a, b] } });
          setSwapFirst(null);
          setSwapSecond(null);
        }, 450);
      } else if (swapPartners(game.fen, sq, human, game).length > 0) {
        setSwapFirst(sq);
      } else {
        toast("Illegal swap: your king would be in check, or it would be checkmate", "fizzle");
      }
      return;
    }
    if (myPlacement) {
      if (placeType && placeOpts.find((o) => o.type === placeType)?.squares.includes(sq)) setPlaceSq(sq);
      return;
    }
    if (!myMoveTurn) return;
    if (dropPiece && isCrazy(game)) {
      if (dropInfo.legal.has(sq)) {
        setDropPiece(null);
        setSelected(null);
        play("drop");
        void sendIntent({ kind: "drop", drop: dropPiece, to: sq });
        return;
      }
      const { grid } = parseFen(game.fen);
      if (!pieceAt(grid, sq)) toast("That square is not a legal drop", "fizzle");
      return;
    }
    if (selected) {
      const mv = legal.filter((m) => m.from === selected && m.to === sq);
      if (mv.length) {
        if (mv[0].promotion) setPromo({ from: selected, to: sq });
        else {
          setSelected(null);
          void sendIntent({ kind: "move", from: selected, to: sq });
        }
        return;
      }
    }
    if (legal.some((m) => m.from === sq)) setSelected(selected === sq ? null : sq);
    else {
      const pc = pieceAt(parseFen(game.fen).grid, sq);
      if (pc && pc.color === human && game.constraint) toast("That piece cannot move under the active card", "fizzle");
      setSelected(null);
    }
  };
  const sendChat = async (raw) => {
    const text = raw.trim();
    if (!text) return;
    const res = await onlineClient.call("chat", { gameId, text: text.slice(0, 200) });
    if (!res.ok && res.err) {
      setNotice(res.err);
      window.setTimeout(() => setNotice(null), 3e3);
    }
  };
  const oppName = snap?.opponent?.username ?? snap?.players?.[oppBase]?.username ?? "Opponent";
  const myName = snap?.players?.[base]?.username ?? "You";
  const oppMeta = snap?.opponent ?? snap?.players?.[oppBase] ?? null;
  const myMeta = snap?.players?.[base] ?? null;
  const royalGame = game ? isRoyal(game) : false;
  const monoGame = game ? isMono(game) : false;
  const rushGame = game ? isRush(game) : false;
  const crazyGame = game ? isCrazy(game) : false;
  const fogGame = game ? isFog(game) : false;
  const progGame = game ? isProg(game) : false;
  const racingGame = game ? isRacing(game) : false;
  const deckActive = !!game && !royalGame && !monoGame && !rushGame && !crazyGame && !fogGame && !progGame && !racingGame;
  const over = !!game?.result || snap?.status === "finished";
  const checkSquare = useMemo6(() => {
    if (!game || !turn || game.result) return null;
    if (royalGame) return queenInCheck(game.fen, turn) ? queenSquare(game.fen, turn) : null;
    if (fogGame || racingGame) return null;
    return inCheck(game.fen) ? kingSquare(game.fen, turn) : null;
  }, [game, turn, royalGame, fogGame, racingGame]);
  const winnerSquare = useMemo6(() => {
    if (!game?.result?.winner || fogGame) return null;
    if (royalGame) {
      return game.result.type === "queen-capture" || game.result.type === "three-check" ? queenSquare(game.fen, other(game.result.winner)) : null;
    }
    return game.result.type === "checkmate" ? kingSquare(game.fen, game.result.winner) : null;
  }, [game, royalGame, fogGame]);
  const castlingKings = useMemo6(() => {
    const s = /* @__PURE__ */ new Set();
    if (!game || game.result) return s;
    if (isMono(game)) {
      ["w", "b"].forEach((col) => {
        if (canCastleNow(game, col)) {
          const ks = kingSquare(game.fen, col);
          if (ks) s.add(ks);
        }
      });
    }
    return s;
  }, [game]);
  const fogVis = useMemo6(() => snap?.fog ? new Set(snap.fog.visible) : null, [snap?.fog]);
  const fogInfo = useMemo6(() => {
    if (!game || !fogGame) return null;
    const vis = fogVis ?? /* @__PURE__ */ new Set();
    const crown = kingSquare(game.fen, human);
    const enemyKingSq = kingSquare(game.fen, oppBase);
    let threat;
    if (settings.fogThreatWarning && crown) {
      threat = /* @__PURE__ */ new Set();
      const f = "abcdefgh".indexOf(crown[0]);
      const r = Number(crown[1]);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const sq = `${"abcdefgh"[f + dc] ?? ""}${r + dr}`;
          if (sq.length === 2 && f + dc >= 0 && f + dc < 8 && r + dr >= 1 && r + dr <= 8 && !vis.has(sq)) threat.add(sq);
        }
      }
    }
    return { vis, crown, spotted: !!enemyKingSq && vis.has(enemyKingSq), threat };
  }, [game, fogGame, fogVis, human, oppBase, settings.fogThreatWarning]);
  const lastSeenMap = useMemo6(() => {
    if (!fogGame || !settings.fogLastSeen || !snap?.fog) return void 0;
    return new Map(Object.entries(snap.fog.lastSeen));
  }, [fogGame, settings.fogLastSeen, snap?.fog]);
  const fogFeed = useMemo6(() => {
    if (!fogGame || !snap) return [];
    return snap.events.filter((e) => e.type === "move" || e.type === "card_effect").slice(-8).map((e, i) => ({
      id: e.seq || i,
      text: e.actor === snap.myBase ? `You: ${e.text}` : `${oppName}: ${e.text}`,
      tone: e.actor === snap.myBase ? "good" : "ai"
    }));
  }, [fogGame, snap, oppName]);
  const clockFor = (color) => {
    const c = snap?.clocks;
    if (!c || c.baseSec <= 0) return { text: "\u221E", running: false, ms: -1 };
    let ms = color === "w" ? c.wMs : c.bMs;
    const running = c.running === color;
    if (running) ms -= Math.max(0, nowTick - c.serverNow);
    return { text: fmtClock(ms, c.baseSec), running, ms };
  };
  const ghost = placeType && placeSq ? { square: placeSq, type: placeType, color: human } : null;
  const angle = (base === "b" ? 180 : 0) + (game && game.reverseMode === "rotate" ? 180 * game.reverseCount : 0);
  const visualFlip = Math.round(angle / 180) % 2 !== 0;
  const baseFlip = human === "b";
  const racingKingSelected = racingGame && !!game && selected !== null && kingSquare(game.fen, human) === selected;
  const adjacencyBlocked = racingKingSelected && game && !over ? enemyKingZone(game, human) : void 0;
  const racePathPreview = racingKingSelected && game && !over && settings.racingPathPreview ? shortestKingPath(game, human) ?? void 0 : void 0;
  const intentionalEmpty = new Set(game?.mono?.emptySquares ?? []);
  const exposedSquares = /* @__PURE__ */ new Set();
  if (game?.royal) {
    ["w", "b"].forEach((col) => {
      if (game.royal.exposureCounter[col] >= 4) {
        const q = queenSquare(game.fen, col);
        if (q) exposedSquares.add(q);
      }
    });
  }
  const captureFx = game?.result?.type === "queen-capture" ? game.result.via === "exposed" ? "swoop" : "shatter" : null;
  const statusText = !snap ? "Connecting\u2026" : snap.status === "waiting" ? "Waiting for an opponent to join\u2026" : over ? "Game over" : snap.status === "drafting" ? "Drafting phase" : awaitingDraw ? "You moved \u2014 click the deck to draw your card" : game?.mode === "draw" ? `${oppName} is drawing a card\u2026` : myPlacement ? "Placement mode \u2014 add a piece" : snap.choiceKind === "swap" && amDrawer ? "Piece Swap \u2014 choose two pieces" : dropPiece && crazyGame && myMoveTurn ? `Drop your ${dropPiece.toUpperCase()} \u2014 click a glowing square (Esc cancels)` : game?.royal && game.royal.exposureCounter[human] >= 4 && myMoveTurn ? "Your queen is EXPOSED \u2014 move her to a fresh square" : racingGame && game && myMoveTurn ? distanceToFinish(game, human) <= 1 ? "Your king is one step from the finish rank \u2014 bring it home!" : `Your move \u2014 your king is ${distanceToFinish(game, human)} moves from rank ${human === "w" ? 8 : 1}` : fogGame && fogInfo?.spotted && myMoveTurn ? "Enemy king spotted \u2014 capture it!" : progGame && game?.prog && myMoveTurn ? `Turn ${game.prog.turnIndex + 1} \u2014 your move ${game.prog.movesMadeThisTurn + 1} of ${formatN(game.prog.turnN)}` : myMoveTurn ? "Your move" : `${oppName} to move`;
  const placementKind = game && myPlacement ? game.pending[human] : null;
  const discardTop = game?.discard.length ? game.discard[game.discard.length - 1] : null;
  const oppOnline = !!oppMeta?.online;
  if (!snap) {
    return /* @__PURE__ */ jsxs9("div", { className: clsx9("app online-game-loading", !settings.animations && "no-anim"), "data-cb": settings.colorblind, children: [
      /* @__PURE__ */ jsx10("p", { children: "Connecting to your game\u2026" }),
      loadErr && /* @__PURE__ */ jsx10("p", { className: "online-err", children: loadErr }),
      /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost", onClick: onExit, children: "\u2190 Back to lobby" })
    ] });
  }
  if (snap.status === "waiting") {
    const link = roomShareLink(snap.code);
    return /* @__PURE__ */ jsx10("div", { className: clsx9("app", !settings.animations && "no-anim"), "data-cb": settings.colorblind, children: /* @__PURE__ */ jsxs9("div", { className: "online-waiting-card panel", children: [
      /* @__PURE__ */ jsxs9("h2", { className: "online-title", children: [
        "Room ",
        snap.code
      ] }),
      /* @__PURE__ */ jsx10("p", { className: "text-sm text-slate-300", children: "Share this link or code \u2014 your opponent joins straight into this game:" }),
      /* @__PURE__ */ jsx10("input", { className: "online-link-input", readOnly: true, value: link, onFocus: (e) => e.target.select(), "aria-label": "Room link" }),
      /* @__PURE__ */ jsx10("div", { className: "online-waiting-pulse", "aria-hidden": true, children: "\u23F3 Waiting for an opponent\u2026" }),
      /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost", onClick: onExit, children: "\u2190 Back to lobby (room stays open 30 min)" })
    ] }) });
  }
  if (snap.status === "abandoned") {
    return /* @__PURE__ */ jsx10("div", { className: clsx9("app", !settings.animations && "no-anim"), "data-cb": settings.colorblind, children: /* @__PURE__ */ jsxs9("div", { className: "online-waiting-card panel", children: [
      /* @__PURE__ */ jsx10("h2", { className: "online-title", children: "Game abandoned" }),
      /* @__PURE__ */ jsx10("p", { className: "text-sm text-slate-300", children: "This game never got going (for example, the room expired before an opponent joined)." }),
      /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary", onClick: onExit, children: "Back to Lobby" })
    ] }) });
  }
  if (snap.status === "drafting" && snap.drafts) {
    const mode = snap.drafts.mode;
    const mineSubmitted = snap.drafts.mineSubmitted;
    const iAmWhiteForMirror = snap.myBase === "w";
    const canSubmit = !mineSubmitted && !(mode === "mirror" && !iAmWhiteForMirror) && validateDraft(localDraft, snap.myBase).valid;
    return /* @__PURE__ */ jsx10("div", { className: clsx9("app", !settings.animations && "no-anim"), "data-cb": settings.colorblind, children: /* @__PURE__ */ jsxs9("div", { className: "online-draft-wrap panel", children: [
      /* @__PURE__ */ jsxs9("h2", { className: "online-title", children: [
        "\u{1F396}\uFE0F Mono-Army draft \u2014 ",
        snap.tc.label
      ] }),
      /* @__PURE__ */ jsxs9("p", { className: "text-sm text-slate-300", children: [
        mode === "mirror" ? iAmWhiteForMirror ? "You are White and designing the shared army \u2014 Black will receive the mirror image of your build." : "White is designing the shared army. Yours will mirror theirs \u2014 nothing to pick." : "Draft your army in secret. Both builds are revealed together when both players submit.",
        " ",
        "Drafts are hidden: your opponent cannot see yours until both are in."
      ] }),
      /* @__PURE__ */ jsxs9("div", { className: "flex gap-2 flex-wrap my-2 text-[12px]", children: [
        /* @__PURE__ */ jsxs9("span", { className: "chip", children: [
          "You (",
          snap.myBase === "w" ? "White" : "Black",
          "): ",
          mineSubmitted ? "submitted \u2713" : "drafting\u2026"
        ] }),
        /* @__PURE__ */ jsxs9("span", { className: "chip", children: [
          oppName,
          ": ",
          snap.drafts.submitted[oppBase] ? "submitted \u2713" : "drafting\u2026"
        ] })
      ] }),
      !(mode === "mirror" && !iAmWhiteForMirror) && /* @__PURE__ */ jsxs9(Fragment4, { children: [
        /* @__PURE__ */ jsx10(
          DraftPanel,
          {
            color: snap.myBase,
            draft: localDraft,
            mode: mode === "mirror" ? "mirror" : "independent",
            preset: snap.config.presetId,
            onDraft: setLocalDraft,
            onPreset: (id) => setLocalDraft({ ...PRESETS[id].draft })
          }
        ),
        /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary w-full mt-3", disabled: !canSubmit, onClick: () => void sendIntent({ kind: "draft", draft: localDraft }), children: mineSubmitted ? "Submitted \u2014 waiting for opponent\u2026" : "Submit Draft" })
      ] }),
      /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost mt-2", onClick: onExit, children: "\u2190 Leave (draft keeps your seat)" })
    ] }) });
  }
  const reviewFen = reviewIdx !== null && snap.fens[reviewIdx] ? snap.fens[reviewIdx] : null;
  const boardFen = reviewFen ?? game?.fen ?? "";
  const resultTitle = (() => {
    const r = game?.result;
    if (snap.result?.endReason === "resign") return "Resignation";
    if (snap.result?.endReason === "timeout") return "Timeout";
    if (snap.result?.endReason === "draw_agreed") return "Draw Agreed";
    if (!r) return "Game Over";
    const wName = snap.result?.winnerBase ? snap.players[snap.result.winnerBase]?.username ?? "White" : "";
    if (r.via === "race-finish") return `RACING KINGS \u2014 ${wName.toUpperCase()} WINS!`;
    if (r.via === "king-capture") return "KING CAPTURED!";
    if (r.via === "drop") return "DROP MATE!";
    if (r.type === "checkmate") return "Checkmate!";
    if (r.type === "queen-capture") return "Queen Captured!";
    if (r.type === "three-check") return r.via === "rush-target" ? "CHECK RUSH!" : "Three-Check Win!";
    if (r.type === "stalemate") return "Stalemate";
    return "Draw";
  })();
  const oppClock = clockFor(oppBase);
  const myClock = clockFor(base);
  const cardView = cardAnim && drawnCard ? {
    card: cardAnim.card,
    phase: cardAnim.phase,
    stamp: drawnNullified ? "NULLIFIED" : void 0,
    fizzled: drawnNullified || cardAnim.phase === "fizzle",
    nullified: drawnNullified,
    caption: drawnNullified ? "Skip nullifies this card" : amDrawer ? `You drew ${cardName(cardAnim.card)}` : `${oppName} drew ${cardName(cardAnim.card)}`
  } : null;
  return /* @__PURE__ */ jsxs9("div", { className: clsx9("app", !settings.animations && "no-anim"), "data-cb": settings.colorblind, children: [
    /* @__PURE__ */ jsxs9("header", { className: "topbar", children: [
      /* @__PURE__ */ jsxs9("div", { className: "flex items-center gap-2 min-w-0", children: [
        /* @__PURE__ */ jsx10("span", { className: "text-2xl", children: "\u265E" }),
        /* @__PURE__ */ jsxs9("h1", { className: "font-extrabold text-lg tracking-tight truncate", children: [
          "Check ",
          /* @__PURE__ */ jsx10("span", { className: "text-amber-300", children: "&" }),
          " Draw"
        ] }),
        /* @__PURE__ */ jsxs9("span", { className: "chip hidden sm:inline-flex", children: [
          "\u{1F310} Online \xB7 ",
          VARIANT_NAMES[snap.variant] ?? snap.variant
        ] }),
        snap.rankedEff && /* @__PURE__ */ jsx10("span", { className: "chip hidden md:inline-flex", children: "\u{1F3C5} Ranked" }),
        /* @__PURE__ */ jsx10("span", { className: "chip hidden md:inline-flex", title: "Room code", children: snap.code })
      ] }),
      /* @__PURE__ */ jsxs9("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsx10("button", { className: "btn-ghost !py-1.5 !px-3 text-sm", onClick: () => setRules(true), children: "\u{1F4D6} Rules" }),
        !over ? /* @__PURE__ */ jsx10("button", { className: "btn-ghost !py-1.5 !px-3 text-sm online-back-btn", onClick: () => setLeaveArm((v) => !v), "aria-expanded": leaveArm, title: "Leaving does not resign \u2014 your clock keeps running and you can resume from the lobby", children: "\u2190 Leave Match" }) : /* @__PURE__ */ jsx10("button", { className: "btn-ghost !py-1.5 !px-3 text-sm online-back-btn", onClick: onExit, children: "\u2190 Back to Lobby" })
      ] })
    ] }),
    leaveArm && !over && /* @__PURE__ */ jsxs9("div", { className: "online-leave-pop", role: "alertdialog", "aria-label": "Leave this match?", children: [
      /* @__PURE__ */ jsxs9("p", { children: [
        /* @__PURE__ */ jsx10("b", { children: "Leave this match?" }),
        /* @__PURE__ */ jsx10("br", {}),
        /* @__PURE__ */ jsx10("span", { children: "Your clock keeps running and you can resume from the lobby. Resigning ends the game and counts as a loss." })
      ] }),
      /* @__PURE__ */ jsxs9("div", { className: "flex gap-2 flex-wrap", children: [
        /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost !py-1.5", onClick: () => {
          setLeaveArm(false);
          void sendIntent({ kind: "resign" }).then(() => onExit());
        }, children: "\u{1F3F3}\uFE0F Resign & Leave" }),
        /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost !py-1.5", onClick: () => setLeaveArm(false), children: "Stay" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs9("main", { className: "layout", children: [
      /* @__PURE__ */ jsxs9("section", { className: "board-col", children: [
        /* @__PURE__ */ jsxs9("div", { className: "online-nameplate-row", children: [
          /* @__PURE__ */ jsx10(
            PlayerBar,
            {
              name: `${oppName}${oppMeta ? ` \xB7 ${oppMeta.elo} Elo` : ""}`,
              color: oppBase,
              captured: crazyGame ? [] : game?.captured[base] ?? [],
              active: !over && turn === oppBase && reviewIdx === null,
              badge: crazyGame && game?.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[oppBase]) || "\u2014"}` : monoGame && game?.mono ? armyBadge(game.mono.army[oppBase]) : rushGame && game?.rush ? `${game.rush.checkCount[oppBase]}/${game.rush.target} checks` : progGame && game?.prog ? `${formatN(turn === oppBase ? game.prog.turnN : turnNForIndex(game.prog.submode, game.prog.turnIndex + 1))} moves` : racingGame && game ? `To rank ${oppBase === "w" ? 8 : 1}: ${distanceToFinish(game, oppBase)} moves` : void 0,
              exposure: game?.royal?.exposureCounter[oppBase]
            }
          ),
          /* @__PURE__ */ jsxs9("div", { className: clsx9("online-clock", oppClock.running && "online-clock-active", oppClock.ms >= 0 && oppClock.ms < 3e4 && "online-clock-low"), children: [
            /* @__PURE__ */ jsx10("span", { className: clsx9("online-dot", oppOnline ? "on" : "off"), title: oppOnline ? "Online" : "Disconnected", "aria-label": oppOnline ? "online" : "disconnected" }),
            oppClock.text
          ] })
        ] }),
        rushGame && game?.rush && /* @__PURE__ */ jsxs9("div", { className: "rush-target-bar", "aria-label": `Target ${game.rush.target} checks`, children: [
          "\u{1F3AF} Target: ",
          game.rush.target,
          " checks \u2014 You ",
          game.rush.checkCount[base],
          " \xB7 ",
          oppName,
          " ",
          game.rush.checkCount[oppBase]
        ] }),
        progGame && game?.prog && /* @__PURE__ */ jsx10("div", { className: "prog-turn-bar", "aria-live": "polite", children: /* @__PURE__ */ jsxs9("span", { children: [
          "Turn ",
          game.prog.turnIndex + 1,
          " \u2014 ",
          turn === human ? "You make" : `${oppName} makes`,
          " ",
          formatN(game.prog.turnN),
          " move",
          game.prog.turnN === 1 ? "" : "s",
          game.prog.turnN > 1 && ` (${game.prog.movesRemaining} left)`
        ] }) }),
        racingGame && game && /* @__PURE__ */ jsxs9("div", { className: "race-bar", "aria-live": "polite", children: [
          /* @__PURE__ */ jsxs9("span", { children: [
            "\u{1F3C1} You (",
            base === "w" ? "White" : "Black",
            "): king ",
            kingSquare(game.fen, base) ?? "\u2014",
            " \u2014 ",
            distanceToFinish(game, base),
            " to rank ",
            base === "w" ? 8 : 1
          ] }),
          /* @__PURE__ */ jsx10("span", { className: "race-bar-vs", children: "\xB7" }),
          /* @__PURE__ */ jsxs9("span", { children: [
            oppName,
            " (",
            oppBase === "w" ? "White" : "Black",
            "): king ",
            kingSquare(game.fen, oppBase) ?? "\u2014",
            " \u2014 ",
            distanceToFinish(game, oppBase),
            " to rank ",
            oppBase === "w" ? 8 : 1
          ] })
        ] }),
        !oppOnline && snap.status === "active" && reviewIdx === null && /* @__PURE__ */ jsxs9("div", { className: "online-disc-banner", role: "status", children: [
          "\u26A0\uFE0F ",
          oppName,
          " disconnected \u2014 their clock keeps running. Waiting for them to reconnect\u2026"
        ] }),
        /* @__PURE__ */ jsxs9("div", { className: "board-holder", children: [
          /* @__PURE__ */ jsx10(
            Board,
            {
              fen: boardFen,
              angle,
              baseFlip,
              visualFlip,
              animations: settings.animations,
              selected: reviewIdx !== null ? null : selected,
              targets: reviewIdx !== null ? /* @__PURE__ */ new Set() : targets.t,
              captureTargets: reviewIdx !== null ? /* @__PURE__ */ new Set() : targets.cap,
              movable: reviewIdx !== null ? /* @__PURE__ */ new Set() : targets.movable,
              lastMove: reviewIdx !== null ? null : game?.lastMove ?? null,
              checkSquare: reviewIdx !== null ? null : checkSquare,
              glow: reviewIdx !== null ? /* @__PURE__ */ new Set() : glow,
              pulse: reviewIdx !== null ? /* @__PURE__ */ new Set() : pulse,
              ghost: reviewIdx !== null ? null : ghost,
              winnerSquare: reviewIdx !== null ? null : winnerSquare,
              dim: over && reviewIdx === null,
              interactive: reviewIdx === null && (myMoveTurn || myPlacement || snap.choiceKind === "swap"),
              turn: reviewIdx !== null ? turn ?? base : turn ?? base,
              exposedSquares,
              freshTargets: targets.fresh,
              staleTargets: targets.stale,
              captureFx: reviewIdx !== null ? null : captureFx,
              intentionalEmpty,
              castlingKings,
              dropBad: crazyGame && dropPiece && reviewIdx === null ? dropInfo.illegal : void 0,
              dropSquare: crazyGame && reviewIdx === null ? game?.lastDrop ?? null : null,
              fogViewer: !reviewFen && fogGame && fogInfo ? human : null,
              fogVisible: !reviewFen ? fogInfo?.vis : void 0,
              fogThreat: !reviewFen ? fogInfo?.threat : void 0,
              lastSeen: !reviewFen && fogGame && settings.fogLastSeen ? lastSeenMap : void 0,
              crownSquare: !reviewFen ? fogInfo?.crown ?? null : null,
              finishLine: racingGame,
              raceWon: racingGame && game?.result?.via === "race-finish",
              adjacencyBlocked: reviewIdx !== null ? void 0 : adjacencyBlocked,
              pathPreview: reviewIdx !== null ? void 0 : racePathPreview,
              onDropSquare: crazyGame && reviewIdx === null ? (sq, t) => {
                const piece = t ?? dropPiece;
                if (piece) {
                  setDropPiece(null);
                  void sendIntent({ kind: "drop", drop: piece, to: sq });
                }
              } : void 0,
              onSquareClick
            }
          ),
          snap.choiceKind === "swap" && amDrawer && /* @__PURE__ */ jsxs9("div", { className: "board-banner", children: [
            "\u{1F500} Piece Swap \u2014 ",
            !swapFirst ? "tap the first piece" : !swapSecond ? "now tap the piece to swap it with" : "swapping\u2026"
          ] }),
          over && reviewIdx === null && /* @__PURE__ */ jsxs9("div", { className: "over-banner", children: [
            game?.result?.type === "queen-capture" && settings.animations && /* @__PURE__ */ jsx10("div", { className: "capture-flash", "aria-hidden": true }),
            snap.result?.winnerBase === base && /* @__PURE__ */ jsx10(Confetti, {}),
            /* @__PURE__ */ jsxs9("div", { className: clsx9("over-card", game?.result?.via === "rush-target" && "rush-win-card", game?.result?.via === "drop" && "drop-win-card", game?.result?.via === "king-capture" && "king-win-card", game?.result?.via === "race-finish" && "race-win-card"), children: [
              /* @__PURE__ */ jsx10("div", { className: "over-title", children: resultTitle }),
              /* @__PURE__ */ jsx10("div", { className: "text-lg font-semibold mb-1", children: snap.result?.winnerBase === null ? "Drawn game" : snap.result?.winnerBase === base ? "You win!" : `${oppName} wins` }),
              /* @__PURE__ */ jsx10("div", { className: "text-sm text-slate-300 mb-1", children: snap.result?.text }),
              snap.rankedEff && /* @__PURE__ */ jsxs9("div", { className: clsx9("online-elo-change", snap.result && snap.result.myEloDelta > 0 ? "plus" : snap.result && snap.result.myEloDelta < 0 ? "minus" : ""), children: [
                snap.result && snap.result.myEloDelta > 0 ? `+${snap.result.myEloDelta} Elo` : snap.result && snap.result.myEloDelta < 0 ? `${snap.result.myEloDelta} Elo` : "Elo \xB10",
                myMeta ? ` \xB7 now ${myMeta.elo}` : ""
              ] }),
              !snap.rankedEff && /* @__PURE__ */ jsx10("div", { className: "text-[12px] text-slate-400", children: "Unranked game \u2014 no Elo change." }),
              /* @__PURE__ */ jsxs9("div", { className: "flex gap-2 justify-center flex-wrap mt-2", children: [
                /* @__PURE__ */ jsx10("button", { className: "btn-primary", onClick: () => void sendIntent({ kind: "rematch" }), children: snap.rematchBy[oppBase] ? "\u{1F91D} Accept Rematch" : snap.rematchBy[base] ? "\u{1F91D} Rematch requested\u2026" : "\u{1F91D} Rematch" }),
                snap.fens.length > 1 && /* @__PURE__ */ jsx10("button", { className: "btn-ghost", onClick: () => setReviewIdx(snap.fens.length - 1), children: "\u{1F50D} Review" }),
                /* @__PURE__ */ jsx10("button", { className: "btn-ghost", onClick: onExit, children: "New Opponent" }),
                /* @__PURE__ */ jsx10("button", { className: "btn-ghost", onClick: onExit, children: "Lobby" })
              ] })
            ] })
          ] }),
          promo && /* @__PURE__ */ jsx10(
            PromotionPicker,
            {
              color: human,
              types: royalGame ? ["r", "b", "n"] : monoGame && game ? allowedPromotions(game, human) : void 0,
              onCancel: () => setPromo(null),
              onPick: (t) => {
                const p = promo;
                setPromo(null);
                setSelected(null);
                void sendIntent({ kind: "move", from: p.from, to: p.to, promotion: t });
              }
            }
          )
        ] }),
        reviewIdx !== null && /* @__PURE__ */ jsxs9("div", { className: "panel online-review-bar", role: "status", children: [
          /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost !py-1", disabled: reviewIdx <= 0, onClick: () => setReviewIdx((i) => Math.max(0, (i ?? 0) - 1)), children: "\u25C0 Prev" }),
          /* @__PURE__ */ jsxs9("span", { children: [
            "Position ",
            reviewIdx + 1,
            " / ",
            snap.fens.length
          ] }),
          /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost !py-1", disabled: reviewIdx >= snap.fens.length - 1, onClick: () => setReviewIdx((i) => Math.min(snap.fens.length - 1, (i ?? 0) + 1)), children: "Next \u25B6" }),
          /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary !py-1", onClick: () => setReviewIdx(null), children: "Exit Review" })
        ] }),
        /* @__PURE__ */ jsxs9("div", { className: "online-nameplate-row", children: [
          /* @__PURE__ */ jsx10(
            PlayerBar,
            {
              name: `${myName} (You)${myMeta ? ` \xB7 ${myMeta.elo} Elo` : ""}`,
              color: base,
              captured: crazyGame ? [] : game?.captured[oppBase] ?? [],
              active: !over && turn === human && reviewIdx === null,
              badge: crazyGame && game?.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[base]) || "\u2014"}${myMoveTurn && !over ? " \xB7 your turn" : ""}` : monoGame && game?.mono ? `${armyBadge(game.mono.army[base])}${myMoveTurn && !over ? " \xB7 your turn" : ""}` : progGame && game?.prog ? `${formatN(game.prog.turnN)} moves this turn${myMoveTurn && !over ? ` \xB7 ${game.prog.movesRemaining} left` : ""}` : racingGame && game ? `To rank ${base === "w" ? 8 : 1}: ${distanceToFinish(game, base)} moves` : myMoveTurn && !over ? "your turn" : void 0,
              exposure: game?.royal?.exposureCounter[base]
            }
          ),
          /* @__PURE__ */ jsxs9("div", { className: clsx9("online-clock", myClock.running && "online-clock-active", myClock.ms >= 0 && myClock.ms < 3e4 && "online-clock-low"), children: [
            /* @__PURE__ */ jsx10("span", { className: "online-dot on", title: "You", "aria-label": "you" }),
            myClock.text
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs9("aside", { className: "side-col", children: [
        /* @__PURE__ */ jsxs9("div", { className: "panel", children: [
          /* @__PURE__ */ jsxs9("div", { className: "turn-pill", "data-human": myMoveTurn || myPlacement, children: [
            /* @__PURE__ */ jsx10("div", { className: "turn-slider", style: { transform: myMoveTurn || myPlacement ? "translateX(0)" : "translateX(100%)" } }),
            /* @__PURE__ */ jsxs9("span", { className: clsx9((myMoveTurn || myPlacement) && "on"), children: [
              "You (",
              base === "w" ? "White" : "Black",
              ")"
            ] }),
            /* @__PURE__ */ jsxs9("span", { className: clsx9(!(myMoveTurn || myPlacement) && !over && "on"), children: [
              oppName,
              " (",
              oppBase === "w" ? "White" : "Black",
              ")"
            ] })
          ] }),
          /* @__PURE__ */ jsxs9("div", { className: "mt-2 text-sm font-medium flex items-center gap-2", "aria-live": "polite", children: [
            /* @__PURE__ */ jsx10("span", { className: clsx9("status-dot", !oppOnline && "status-busy") }),
            statusText
          ] }),
          notice && /* @__PURE__ */ jsx10("div", { className: "online-notice-inline", role: "alert", children: notice }),
          !over && snap.status === "active" && /* @__PURE__ */ jsxs9("div", { className: "flex gap-2 mt-3 flex-wrap", children: [
            snap.drawOfferBy === oppBase ? /* @__PURE__ */ jsxs9(Fragment4, { children: [
              /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary flex-1 !py-1.5", onClick: () => void sendIntent({ kind: "acceptDraw" }), children: "\u{1F91D} Accept Draw" }),
              /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", onClick: () => void sendIntent({ kind: "declineDraw" }), children: "Decline" })
            ] }) : /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", disabled: snap.drawOfferBy === base, onClick: () => void sendIntent({ kind: "offerDraw" }), children: snap.drawOfferBy === base ? "Draw offered\u2026" : "\xBD Offer Draw" }),
            resignArm ? /* @__PURE__ */ jsxs9(Fragment4, { children: [
              /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary flex-1 !py-1.5", onClick: () => {
                setResignArm(false);
                void sendIntent({ kind: "resign" });
              }, children: "Confirm resign" }),
              /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", onClick: () => setResignArm(false), children: "Keep playing" })
            ] }) : /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", onClick: () => setResignArm(true), children: "\u{1F3F3}\uFE0F Resign" })
          ] }),
          /* @__PURE__ */ jsx10("p", { className: "text-[11px] text-slate-500 mt-2", children: "Leaving keeps your clock running \u2014 resume anytime from the lobby. The server checks every move; clocks are server-side." })
        ] }),
        awaitingDraw && /* @__PURE__ */ jsxs9("div", { className: "panel draw-panel", "aria-live": "polite", children: [
          /* @__PURE__ */ jsx10("div", { className: "font-bold text-amber-200", children: "Your card draw" }),
          /* @__PURE__ */ jsx10("p", { className: "text-[13px] text-slate-300 my-1.5", children: "You made the move \u2014 now draw your card (the server shuffles and deals secretly)." }),
          /* @__PURE__ */ jsx10("button", { type: "button", className: "btn-primary w-full", onClick: () => void sendIntent({ kind: "draw" }), children: "Draw a card" }),
          /* @__PURE__ */ jsx10("p", { className: "text-[11px] text-slate-400 mt-1.5", children: "or click the deck" })
        ] }),
        myPlacement && placementKind && /* @__PURE__ */ jsx10(
          PlacementPanel,
          {
            color: human,
            kindLabel: placementKind === "supports" ? "Add Supports" : "Add Minor Piece",
            options: placeOpts,
            type: placeType,
            square: placeSq,
            onType: (t) => {
              setPlaceType(t);
              setPlaceSq(null);
            },
            onConfirm: () => {
              if (!placeType || !placeSq) return;
              play("chime");
              setPlaceType(null);
              setPlaceSq(null);
              void sendIntent({ kind: "place", type: placeType, square: placeSq });
            },
            onCancel: () => {
              setPlaceType(null);
              setPlaceSq(null);
            }
          }
        ),
        game && /* @__PURE__ */ jsx10(EffectBanner, { game, human, oppLabel: oppName }),
        progGame && game && /* @__PURE__ */ jsx10(ProgHud, { game, human, oppLabel: oppName }),
        racingGame && game && /* @__PURE__ */ jsx10(RacingHud, { game, human, oppLabel: oppName }),
        fogGame && /* @__PURE__ */ jsx10(FogFeed, { items: fogFeed }),
        royalGame && game && /* @__PURE__ */ jsx10(RoyalHud, { game, human, oppLabel: oppName }),
        rushGame && game && /* @__PURE__ */ jsx10(RushHud, { game, human, oppLabel: oppName }),
        crazyGame && game?.crazy && /* @__PURE__ */ jsx10(ReservePanel, { color: oppBase, reserve: game.crazy.reserve[oppBase], mine: false, interactive: false, oppLabel: oppName }),
        crazyGame && game?.crazy && /* @__PURE__ */ jsx10(
          ReservePanel,
          {
            color: base,
            reserve: game.crazy.reserve[base],
            mine: true,
            interactive: myMoveTurn && game.mode === "move",
            selectedType: dropPiece,
            onSelect: (t) => {
              setSelected(null);
              setDropPiece((cur) => cur === t ? null : t);
            }
          }
        ),
        deckActive && game && /* @__PURE__ */ jsx10(
          PilePanel,
          {
            deckCount: game.deck.length,
            discardCount: game.discard.length,
            discardTop,
            pulse: !!cardAnim,
            awaitingDraw,
            onDeckClick: () => {
              if (awaitingDraw) void sendIntent({ kind: "draw" });
            }
          }
        ),
        deckActive && game && /* @__PURE__ */ jsx10(CardLog, { game, human, oppLabel: oppName }),
        game && /* @__PURE__ */ jsx10(HistoryPanel, { game }),
        /* @__PURE__ */ jsxs9("div", { className: "panel online-chat", children: [
          /* @__PURE__ */ jsx10("div", { className: "panel-title", children: "\u{1F4AC} Chat" }),
          /* @__PURE__ */ jsx10("div", { className: "online-chat-log", ref: chatLogRef, "aria-live": "polite", children: snap.chat.length === 0 ? /* @__PURE__ */ jsxs9("div", { className: "text-[12px] text-slate-400", children: [
            "Be friendly \u2014 ",
            oppName,
            " can see these."
          ] }) : snap.chat.map((m, i) => /* @__PURE__ */ jsxs9("div", { className: clsx9("online-chat-msg", m.byBase === base && "mine"), children: [
            /* @__PURE__ */ jsxs9("b", { children: [
              m.username,
              ":"
            ] }),
            " ",
            /* @__PURE__ */ jsx10("span", { children: m.text })
          ] }, i)) }),
          /* @__PURE__ */ jsx10("div", { className: "online-emotes", children: EMOTES.map((e) => /* @__PURE__ */ jsx10("button", { type: "button", className: "opt !py-1 !px-2 text-[12px]", onClick: () => void sendChat(e), children: e }, e)) }),
          /* @__PURE__ */ jsxs9(
            "form",
            {
              className: "flex gap-2",
              onSubmit: (ev) => {
                ev.preventDefault();
                const v = chatText;
                setChatText("");
                void sendChat(v);
              },
              children: [
                /* @__PURE__ */ jsx10(
                  "input",
                  {
                    className: "online-chat-input",
                    value: chatText,
                    onChange: (e) => setChatText(e.target.value),
                    placeholder: `Message ${oppName}\u2026`,
                    maxLength: 200,
                    "aria-label": `Message ${oppName}`
                  }
                ),
                /* @__PURE__ */ jsx10("button", { type: "submit", className: "btn-ghost !py-1.5", disabled: !chatText.trim(), children: "Send" })
              ]
            }
          ),
          /* @__PURE__ */ jsxs9("p", { className: "online-privacy-sm", children: [
            "Chat is shown to ",
            oppName,
            " and stored on the game server with the game record."
          ] })
        ] })
      ] })
    ] }),
    cardView && /* @__PURE__ */ jsxs9(CardDraw, { view: cardView, animations: settings.animations, passthrough: snap.choiceKind === "swap" && amDrawer, children: [
      snap.choiceKind === "pieceType" && amDrawer && /* @__PURE__ */ jsx10(
        WildPicker,
        {
          color: human,
          types: monoGame ? void 0 : void 0,
          onPick: (t) => void sendIntent({ kind: "resolve", choice: { pieceType: t } })
        }
      ),
      snap.choiceKind === "squareColor" && amDrawer && /* @__PURE__ */ jsx10(ColorPicker, { onPick: (q) => void sendIntent({ kind: "resolve", choice: { squareColor: q } }) }),
      snap.choiceKind === "swap" && amDrawer && /* @__PURE__ */ jsxs9("div", { className: "prompt-box", role: "dialog", "aria-label": "Choose two pieces to swap", children: [
        /* @__PURE__ */ jsx10("h3", { children: "\u{1F500} Piece Swap" }),
        /* @__PURE__ */ jsx10("p", { className: "text-xs text-slate-300", children: !swapFirst ? "Tap your first piece on the board\u2026" : "Now tap the piece to swap it with." })
      ] })
    ] }),
    /* @__PURE__ */ jsx10(Toasts, { items: toasts }),
    rules && /* @__PURE__ */ jsx10(RulesModal, { variant: game?.variant ?? snap.variant, threeCheck: game?.threeCheckEnabled ?? snap.config.threeCheck ?? true, onClose: () => setRules(false) })
  ] });
}

// src/chess-uno-hybrid-game/src/App.tsx
import { Chess as Chess5 } from "https://esm.sh/chess.js@1.4.0";
import { jsx as jsx11, jsxs as jsxs10 } from "https://esm.sh/react@19.2.6/jsx-runtime";
function App() {
  const c = useGameController();
  const { settings, game } = c;
  const [rules, setRules] = useState8(false);
  const [confirmQuit, setConfirmQuit] = useState8(false);
  const [onlineView, setOnlineView] = useState8(null);
  const [initialRoomCode] = useState8(() => {
    try {
      const m = window.location.hash.match(/room=([A-Za-z0-9]{6,8})/i);
      return m ? m[1].toUpperCase() : null;
    } catch {
      return null;
    }
  });
  const [landed, setLanded] = useState8(null);
  const reserveLens = useRef8({ w: 0, b: 0 });
  useEffect8(() => {
    const res = game?.crazy?.reserve;
    if (!res) return;
    ["w", "b"].forEach((col) => {
      if (res[col].length > reserveLens.current[col]) {
        setLanded({ color: col, type: res[col][res[col].length - 1] });
        const id = window.setTimeout(() => setLanded(null), 1100);
        return () => window.clearTimeout(id);
      }
    });
    reserveLens.current = { w: res.w.length, b: res.b.length };
  }, [game?.crazy?.reserve]);
  const human = c.humanColor;
  const ai = other(human);
  const derived = useMemo7(() => {
    if (!game) return null;
    const turn2 = turnOf(game.fen);
    const royal = isRoyal(game);
    const checkSquare2 = royal ? queenInCheck(game.fen, turn2) ? queenSquare(game.fen, turn2) : null : isFog(game) || isRacing(game) ? null : inCheck(game.fen) ? kingSquare(game.fen, turn2) : null;
    const winnerSquare2 = game.result?.winner ? isFog(game) ? null : royal ? game.result.type === "queen-capture" || game.result.type === "three-check" ? queenSquare(game.fen, other(game.result.winner)) : null : game.result.type === "checkmate" ? kingSquare(game.fen, game.result.winner) : null : null;
    const castlingKings2 = /* @__PURE__ */ new Set();
    if (isMono(game) && !game.result) {
      ["w", "b"].forEach((col) => {
        if (canCastleNow(game, col)) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings2.add(ks);
        }
      });
    }
    if (isCrazy(game) && !game.result) {
      ["w", "b"].forEach((col) => {
        const parts = game.fen.split(" ");
        parts[1] = col;
        const canCastle = legalMoves(parts.join(" ")).some((m) => m.piece === "k" && (m.flags.includes("k") || m.flags.includes("q")));
        if (canCastle) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings2.add(ks);
        }
      });
    }
    if (isProg(game) && game.prog && !game.result) {
      ["w", "b"].forEach((col) => {
        const parts = game.fen.split(" ");
        parts[1] = col;
        const canCastle = progLegalMoves({ fen: parts.join(" "), prog: game.prog }).some((m) => m.castling);
        if (canCastle) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings2.add(ks);
        }
      });
    }
    return { turn: turn2, checkSquare: checkSquare2, winnerSquare: winnerSquare2, castlingKings: castlingKings2 };
  }, [game?.fen, game?.result]);
  const targets = useMemo7(() => {
    const t = /* @__PURE__ */ new Set();
    const cap = /* @__PURE__ */ new Set();
    const movable = /* @__PURE__ */ new Set();
    const fresh = /* @__PURE__ */ new Set();
    const stale = /* @__PURE__ */ new Set();
    if (c.selected) {
      for (const m of c.legal) {
        if (m.from !== c.selected) continue;
        (m.isCapture() ? cap : t).add(m.to);
      }
      if (game?.royal && isRoyal(game)) {
        const { grid } = parseFen(game.fen);
        const pc = pieceAt(grid, c.selected);
        if (pc && pc.type === "q" && pc.color === human) {
          const hist = game.royal.queenHistory[human];
          for (const m of c.legal) {
            if (m.from !== c.selected) continue;
            (hist.includes(m.to) ? stale : fresh).add(m.to);
          }
        }
      }
    }
    if (game?.constraint && c.humanTurn) for (const m of c.legal) movable.add(m.from);
    if (c.prompt?.kind === "swap") c.swapPartnerSet.forEach((s) => t.add(s));
    return { t, cap, movable, fresh, stale };
  }, [c.selected, c.legal, c.prompt, c.swapPartnerSet, game?.constraint, game?.royal, game?.fen, c.humanTurn, human]);
  const glow = useMemo7(() => {
    const s = /* @__PURE__ */ new Set();
    if (game?.mode === "placement" && c.humanTurn) {
      const opts = c.placeType ? c.placeOpts.filter((o) => o.type === c.placeType) : c.placeOpts;
      opts.forEach((o) => o.squares.forEach((q) => s.add(q)));
      if (c.placeSq) {
        s.clear();
        s.add(c.placeSq);
      }
    }
    if (game?.rush && !game.result && c.humanTurn && turnOf(game.fen) === human && game.rush.checkCount[ai] >= game.rush.target - 1) {
      const parts = game.fen.split(" ");
      parts[1] = ai;
      const oppFen = parts.join(" ");
      for (const m of legalMoves(oppFen)) {
        const ch = new Chess5(oppFen);
        ch.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (ch.isCheck()) s.add(m.from);
      }
    }
    if (game && isCrazy(game) && c.dropPiece) {
      c.dropInfo.legal.forEach((q) => s.add(q));
    }
    return s;
  }, [game?.mode, game?.rush, game?.fen, game?.result, c.humanTurn, c.placeOpts, c.placeType, c.placeSq, c.dropPiece, c.dropInfo, human, ai]);
  const fogInfo = useMemo7(() => {
    if (!game || !isFog(game) || game.result) return null;
    const vis = computeVisibility(game, human);
    const crown = kingSquare(game.fen, human);
    const enemyKingSq = kingSquare(game.fen, ai);
    let threat;
    if (settings.fogThreatWarning && crown) {
      threat = /* @__PURE__ */ new Set();
      const f = "abcdefgh".indexOf(crown[0]);
      const r = Number(crown[1]);
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const sq = `${"abcdefgh"[f + dc] ?? ""}${r + dr}`;
          if (sq.length === 2 && f + dc >= 0 && f + dc < 8 && r + dr >= 1 && r + dr <= 8 && !vis.has(sq)) threat.add(sq);
        }
    }
    return { vis, crown, spotted: !!enemyKingSq && vis.has(enemyKingSq), threat };
  }, [game?.fen, game?.variant, game?.result, settings.fogThreatWarning, human, ai]);
  const toggle = /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-1.5", children: [
    /* @__PURE__ */ jsx11("button", { className: "icon-btn", onClick: () => c.updateSettings({ sound: !settings.sound }), "aria-pressed": settings.sound, title: "Toggle sound", children: settings.sound ? "\u{1F50A}" : "\u{1F508}" }),
    /* @__PURE__ */ jsx11("button", { className: "icon-btn", onClick: () => c.updateSettings({ animations: !settings.animations }), "aria-pressed": settings.animations, title: "Toggle animations", children: settings.animations ? "\u2728" : "\u23F8" }),
    /* @__PURE__ */ jsx11("button", { className: "icon-btn", onClick: () => c.updateSettings({ colorblind: !settings.colorblind }), "aria-pressed": settings.colorblind, title: "Colorblind-safe palette", children: "\u{1F3A8}" })
  ] });
  const rootClass = clsx10("app", !settings.animations && "no-anim");
  if (c.screen === "start" || !game || !derived) {
    if (onlineView?.kind === "lobby") {
      return /* @__PURE__ */ jsxs10("div", { className: rootClass, "data-cb": settings.colorblind, children: [
        /* @__PURE__ */ jsx11(
          OnlineLobby,
          {
            initialCode: initialRoomCode,
            onBack: () => setOnlineView(null),
            applyPrefs: (p) => c.updateSettings({
              ...p.sound !== void 0 ? { sound: p.sound } : {},
              ...p.animations !== void 0 ? { animations: p.animations } : {},
              ...p.colorblind !== void 0 ? { colorblind: p.colorblind } : {},
              ...p.difficulty ? { difficulty: p.difficulty } : {}
            }),
            onEnterGame: (gid, snap) => setOnlineView({ kind: "game", gameId: gid, snap: snap ?? null })
          }
        ),
        rules && /* @__PURE__ */ jsx11(RulesModal, { variant: game?.variant ?? settings.variant ?? "classic", threeCheck: game?.threeCheckEnabled ?? settings.threeCheck ?? true, onClose: () => setRules(false) })
      ] });
    }
    if (onlineView?.kind === "game") {
      return /* @__PURE__ */ jsxs10("div", { className: rootClass, "data-cb": settings.colorblind, children: [
        /* @__PURE__ */ jsx11(
          OnlineGame,
          {
            gameId: onlineView.gameId,
            initialSnap: onlineView.snap,
            settings,
            onExit: () => setOnlineView({ kind: "lobby" }),
            onSwitchGame: (gid) => setOnlineView({ kind: "game", gameId: gid, snap: null })
          }
        ),
        rules && /* @__PURE__ */ jsx11(RulesModal, { variant: game?.variant ?? settings.variant ?? "classic", threeCheck: game?.threeCheckEnabled ?? settings.threeCheck ?? true, onClose: () => setRules(false) })
      ] });
    }
    return /* @__PURE__ */ jsxs10("div", { className: rootClass, "data-cb": settings.colorblind, children: [
      /* @__PURE__ */ jsx11(StartScreen, { initial: settings, onStart: c.startGame, onRules: () => setRules(true), onPlayOnline: () => setOnlineView({ kind: "lobby" }) }),
      rules && /* @__PURE__ */ jsx11(RulesModal, { variant: game?.variant ?? settings.variant ?? "classic", threeCheck: game?.threeCheckEnabled ?? settings.threeCheck ?? true, onClose: () => setRules(false) })
    ] });
  }
  const { turn, checkSquare, winnerSquare, castlingKings } = derived;
  const rc = game.reverseCount;
  const hard = settings.hardMode && game.reverseMode === "rotate";
  const baseFlip = hard ? settings.playerColor === "b" : human === "b";
  const angle = (settings.playerColor === "b" ? 180 : 0) + (!hard && game.reverseMode === "rotate" ? 180 * rc : 0);
  const visualFlip = Math.round(angle / 180) % 2 !== 0;
  const over = !!game.result;
  const humanToMove = turn === human;
  const royalGame = isRoyal(game);
  const monoGame = isMono(game);
  const rushGame = isRush(game);
  const crazyGame = isCrazy(game);
  const fogGame = isFog(game);
  const progGame = isProg(game);
  const racingGame = isRacing(game);
  const deckActive = !royalGame && !monoGame && !rushGame && !crazyGame && !fogGame && !progGame && !racingGame;
  const raceWon = racingGame && game.result?.via === "race-finish";
  const racingKingSelected = racingGame && c.selected !== null && kingSquare(game.fen, human) === c.selected;
  const adjacencyBlocked = racingKingSelected && !over ? enemyKingZone(game, human) : void 0;
  const racePathPreview = racingKingSelected && !over && settings.racingPathPreview ? shortestKingPath(game, human) ?? void 0 : void 0;
  const intentionalEmpty = new Set(game.mono?.emptySquares ?? []);
  const exposedSquares = /* @__PURE__ */ new Set();
  if (game.royal) {
    ["w", "b"].forEach((col) => {
      if (game.royal.exposureCounter[col] >= 4) {
        const q = queenSquare(game.fen, col);
        if (q) exposedSquares.add(q);
      }
    });
  }
  const captureFx = game.result?.type === "queen-capture" ? game.result.via === "exposed" ? "swoop" : "shatter" : null;
  const ghost = c.placeType && c.placeSq ? { square: c.placeSq, type: c.placeType, color: human } : null;
  const statusText = over ? "Game over" : c.prompt?.kind === "swap" ? "Choose two pieces to swap" : c.awaitingDraw ? "You moved \u2014 click the deck to draw your card" : c.cardView || game.mode === "draw" ? "Drawing a card\u2026" : game.mode === "placement" && humanToMove ? "Placement mode \u2014 add a piece" : c.dropPiece && crazyGame && humanToMove ? `Drop your ${c.dropPiece.toUpperCase()} \u2014 click a glowing square (Esc cancels)` : game.royal && game.royal.exposureCounter[human] >= 4 && humanToMove ? "Your queen is EXPOSED \u2014 move her to a fresh square" : racingGame && humanToMove ? distanceToFinish(game, human) <= 1 ? "Your king is one step from the finish rank \u2014 bring it home!" : `Your move \u2014 your king is ${distanceToFinish(game, human)} moves from rank ${human === "w" ? 8 : 1}` : fogGame && fogInfo?.spotted && humanToMove ? "Enemy king spotted \u2014 capture it!" : progGame && game.prog && humanToMove && isKingInCheck(game.fen, human) ? `Your king is in check \u2014 resolve by end of turn (${game.prog.movesRemaining} move${game.prog.movesRemaining === 1 ? "" : "s"} remaining)` : progGame && game.prog && humanToMove ? `Turn ${game.prog.turnIndex + 1} \u2014 your move ${game.prog.movesMadeThisTurn + 1} of ${formatN(game.prog.turnN)}` : progGame && game.prog && !humanToMove ? c.thinking ? `AI is making its ${formatN(game.prog.turnN)} moves\u2026` : "AI to move" : humanToMove ? "Your move" : c.thinking ? "AI is thinking\u2026" : "AI to move";
  const discardTopRaw = game.discard.length ? game.discard[game.discard.length - 1] : null;
  const hideTop = !!c.cardView && discardTopRaw?.id === c.cardView.card.id;
  const discardTop = hideTop ? game.discard.length > 1 ? game.discard[game.discard.length - 2] : null : discardTopRaw;
  const discardCount = game.discard.length - (hideTop ? 1 : 0);
  const resultText = game.result ? game.result.via === "race-finish" ? game.result.reason : game.result.via === "king-capture" ? game.result.winner === human ? "You captured the enemy king!" : "The AI captured your king" : game.result.via === "drop" ? game.result.winner === human ? "Drop mate \u2014 you win!" : "The AI delivered drop mate" : game.result.type === "checkmate" ? game.result.winner === human ? "You win!" : "The AI wins" : game.result.type === "queen-capture" ? game.result.winner === human ? "You captured the royal queen!" : "The AI captured your queen" : game.result.type === "three-check" ? game.result.via === "rush-target" ? game.result.reason : game.result.winner === human ? "Three checks \u2014 you win!" : "The AI gave three checks" : game.result.reason : "";
  const placementKind = game.pending[human];
  return /* @__PURE__ */ jsxs10("div", { className: rootClass, "data-cb": settings.colorblind, children: [
    /* @__PURE__ */ jsxs10("header", { className: "topbar", children: [
      /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-2 min-w-0", children: [
        /* @__PURE__ */ jsx11("button", { type: "button", className: "btn-ghost !py-1.5 !px-3 text-sm online-back-btn", onClick: c.quit, title: "Back to match setup", children: "\u2190 Back to Setup" }),
        /* @__PURE__ */ jsx11("span", { className: "text-2xl", children: "\u265E" }),
        /* @__PURE__ */ jsxs10("h1", { className: "font-extrabold text-lg tracking-tight truncate", children: [
          "Check ",
          /* @__PURE__ */ jsx11("span", { className: "text-amber-300", children: "&" }),
          " Draw"
        ] }),
        /* @__PURE__ */ jsx11("span", { className: "chip hidden sm:inline-flex", children: DIFFICULTY_LABEL[settings.difficulty] }),
        royalGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Royal Queen" }),
        monoGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Mono-Army" }),
        rushGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Three-Check" }),
        crazyGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Crazyhouse \xB7 Drop Chess" }),
        fogGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Fog of War" }),
        progGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "Progressive \xB7 Multi-Move" }),
        racingGame && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: "\u{1F3C1} Racing Kings" }),
        deckActive && /* @__PURE__ */ jsx11("span", { className: "chip hidden md:inline-flex", children: game.reverseMode === "rotate" ? hard ? "Rotation \xB7 hard" : "Rotation" : "Extra turn" })
      ] }),
      /* @__PURE__ */ jsxs10("div", { className: "flex items-center gap-2", children: [
        toggle,
        /* @__PURE__ */ jsx11("button", { className: "btn-ghost !py-1.5 !px-3 text-sm", onClick: () => setRules(true), children: "\u{1F4D6} Rules" }),
        /* @__PURE__ */ jsx11("button", { className: "btn-ghost !py-1.5 !px-3 text-sm", onClick: () => setConfirmQuit(true), children: "\u21BA Restart" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs10("main", { className: clsx10("layout", c.shake && "shake"), children: [
      /* @__PURE__ */ jsxs10("section", { className: "board-col", children: [
        /* @__PURE__ */ jsx11(PlayerBar, { name: `AI \xB7 ${DIFFICULTY_LABEL[settings.difficulty]}`, color: ai, captured: crazyGame ? [] : game.captured[human], active: !over && turn === ai, thinking: c.thinking, badge: crazyGame && game.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[ai]) || "\u2014"}` : monoGame && game.mono ? armyBadge(game.mono.army[ai]) : rushGame && game.rush ? `${game.rush.checkCount[ai]}/${game.rush.target} checks` : progGame && game.prog ? `${formatN(turn === ai ? game.prog.turnN : turnNForIndex(game.prog.submode, game.prog.turnIndex + 1))} moves` : racingGame ? `To rank ${ai === "w" ? 8 : 1}: ${distanceToFinish(game, ai)} moves` : void 0, exposure: game.royal?.exposureCounter[ai] }),
        rushGame && game.rush && /* @__PURE__ */ jsxs10("div", { className: "rush-target-bar", "aria-label": `Target ${game.rush.target} checks`, children: [
          "\u{1F3AF} Target: ",
          game.rush.target,
          " checks \u2014 You ",
          game.rush.checkCount[human],
          " \xB7 AI ",
          game.rush.checkCount[ai]
        ] }),
        progGame && game.prog && /* @__PURE__ */ jsxs10("div", { className: "prog-turn-bar", "aria-live": "polite", children: [
          /* @__PURE__ */ jsxs10("span", { children: [
            "Turn ",
            game.prog.turnIndex + 1,
            " \u2014 ",
            turn === human ? "You make" : "AI makes",
            " ",
            formatN(game.prog.turnN),
            " move",
            game.prog.turnN === 1 ? "" : "s",
            game.prog.turnN > 1 && ` (${game.prog.movesRemaining} left)`
          ] }),
          game.prog.submode === "progressive" && /* @__PURE__ */ jsxs10("span", { className: "prog-next-preview", children: [
            "Next: ",
            colorOfTurn(game.prog.turnIndex + 1) === "w" ? "White" : "Black",
            " ",
            formatN(turnNForIndex(game.prog.submode, game.prog.turnIndex + 1)),
            ",",
            " ",
            colorOfTurn(game.prog.turnIndex + 2) === "w" ? "White" : "Black",
            " ",
            formatN(turnNForIndex(game.prog.submode, game.prog.turnIndex + 2))
          ] })
        ] }),
        racingGame && /* @__PURE__ */ jsxs10("div", { className: "race-bar", "aria-live": "polite", children: [
          /* @__PURE__ */ jsxs10("span", { children: [
            "\u{1F3C1} You (",
            human === "w" ? "White" : "Black",
            "): king ",
            kingSquare(game.fen, human) ?? "\u2014",
            " \u2014 ",
            distanceToFinish(game, human),
            " to rank ",
            human === "w" ? 8 : 1
          ] }),
          /* @__PURE__ */ jsx11("span", { className: "race-bar-vs", children: "\xB7" }),
          /* @__PURE__ */ jsxs10("span", { children: [
            "AI (",
            ai === "w" ? "White" : "Black",
            "): king ",
            kingSquare(game.fen, ai) ?? "\u2014",
            " \u2014 ",
            distanceToFinish(game, ai),
            " to rank ",
            ai === "w" ? 8 : 1
          ] })
        ] }),
        /* @__PURE__ */ jsxs10("div", { className: "board-holder", children: [
          progGame && game.prog && !over && /* @__PURE__ */ jsx11("div", { className: "prog-turn-flash", "aria-hidden": true }, game.prog.turnIndex),
          /* @__PURE__ */ jsx11(
            Board,
            {
              fen: game.fen,
              angle,
              baseFlip,
              visualFlip,
              animations: settings.animations,
              selected: c.selected,
              targets: targets.t,
              captureTargets: targets.cap,
              movable: targets.movable,
              lastMove: game.lastMove,
              checkSquare,
              glow,
              pulse: c.pulse,
              ghost,
              winnerSquare,
              dim: over,
              interactive: c.humanTurn || c.prompt?.kind === "swap",
              turn,
              exposedSquares,
              freshTargets: targets.fresh,
              staleTargets: targets.stale,
              captureFx,
              intentionalEmpty,
              castlingKings,
              dropBad: crazyGame && c.dropPiece ? c.dropInfo.illegal : void 0,
              dropSquare: crazyGame ? game.lastDrop ?? null : null,
              fogViewer: fogGame && fogInfo ? human : null,
              fogVisible: fogInfo?.vis,
              fogThreat: fogInfo?.threat,
              lastSeen: fogGame && settings.fogLastSeen && fogInfo ? c.lastSeenEnemies : void 0,
              crownSquare: fogInfo?.crown ?? null,
              finishLine: racingGame,
              raceWon,
              adjacencyBlocked,
              pathPreview: racePathPreview,
              onDropSquare: crazyGame ? (sq, t) => {
                const piece = t ?? c.dropPiece;
                if (piece) c.doDrop({ drop: piece, to: sq });
              } : void 0,
              onSquareClick: c.onSquareClick
            }
          ),
          c.prompt?.kind === "swap" && /* @__PURE__ */ jsxs10("div", { className: "board-banner", children: [
            "\u{1F500} Piece Swap \u2014 ",
            !c.prompt.first ? "tap the first piece" : !c.prompt.second ? "now tap the piece to swap it with" : "swapping\u2026"
          ] }),
          over && /* @__PURE__ */ jsxs10("div", { className: "over-banner", children: [
            game.result.type === "queen-capture" && settings.animations && /* @__PURE__ */ jsx11("div", { className: "capture-flash", "aria-hidden": true }),
            game.result.winner === human && /* @__PURE__ */ jsx11(Confetti, {}),
            /* @__PURE__ */ jsxs10("div", { className: clsx10("over-card", game.result.via === "rush-target" && "rush-win-card", game.result.via === "drop" && "drop-win-card", game.result.via === "king-capture" && "king-win-card", game.result.via === "race-finish" && "race-win-card"), children: [
              /* @__PURE__ */ jsx11("div", { className: "over-title", children: game.result.via === "race-finish" ? `RACING KINGS \u2014 ${game.result.winner === "w" ? "WHITE" : "BLACK"} WINS!` : game.result.via === "king-capture" ? "KING CAPTURED!" : game.result.via === "drop" ? "DROP MATE!" : game.result.type === "checkmate" ? "Checkmate!" : game.result.type === "queen-capture" ? "Queen Captured!" : game.result.type === "three-check" ? game.result.via === "rush-target" ? "CHECK RUSH!" : "Three-Check Win!" : game.result.type === "stalemate" ? "Stalemate" : "Draw" }),
              /* @__PURE__ */ jsx11("div", { className: "text-lg font-semibold mb-1", children: resultText }),
              progGame && game.result.type === "checkmate" && game.result.reason.includes("on move") && /* @__PURE__ */ jsx11("div", { className: "text-sm text-amber-200 mb-3", children: game.result.reason }),
              game.result.type === "queen-capture" && game.result.via === "exposed" && /* @__PURE__ */ jsx11("div", { className: "text-sm text-red-300 mb-3", children: "She was Exposed \u2014 a free capture." }),
              game.result.type === "queen-capture" && game.result.via === "mate" && /* @__PURE__ */ jsx11("div", { className: "text-sm text-slate-300 mb-3", children: "No legal response \u2014 the queen falls." }),
              /* @__PURE__ */ jsxs10("div", { className: "flex gap-2 justify-center flex-wrap mt-2", children: [
                /* @__PURE__ */ jsx11("button", { className: "btn-primary", onClick: () => c.startGame(settings, human), children: "\u25B6 Play again" }),
                /* @__PURE__ */ jsx11("button", { className: "btn-ghost", onClick: c.quit, children: "\u2190 Back to Setup" })
              ] })
            ] })
          ] }),
          c.promo && /* @__PURE__ */ jsx11(PromotionPicker, { color: human, types: royalGame ? ["r", "b", "n"] : monoGame ? allowedPromotions(game, human) : void 0, onCancel: () => c.setPromo(null), onPick: (t) => {
            const p = c.promo;
            c.setPromo(null);
            c.doMove({ from: p.from, to: p.to, promotion: t });
          } })
        ] }),
        /* @__PURE__ */ jsx11(PlayerBar, { name: "You", color: human, captured: crazyGame ? [] : game.captured[ai], active: !over && turn === human, badge: crazyGame && game.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[human]) || "\u2014"}${humanToMove && !over ? " \xB7 your turn" : ""}` : monoGame && game.mono ? `${armyBadge(game.mono.army[human])}${humanToMove && !over ? " \xB7 your turn" : ""}` : progGame && game.prog ? `${formatN(game.prog.turnN)} moves this turn${humanToMove && !over ? ` \xB7 ${game.prog.movesRemaining} left` : ""}` : racingGame ? `To rank ${human === "w" ? 8 : 1}: ${distanceToFinish(game, human)} moves` : humanToMove && !over ? "your turn" : void 0, exposure: game.royal?.exposureCounter[human] })
      ] }),
      /* @__PURE__ */ jsxs10("aside", { className: "side-col", children: [
        /* @__PURE__ */ jsxs10("div", { className: "panel", children: [
          /* @__PURE__ */ jsxs10("div", { className: "turn-pill", "data-human": humanToMove, children: [
            /* @__PURE__ */ jsx11("div", { className: "turn-slider", style: { transform: humanToMove ? "translateX(0)" : "translateX(100%)" } }),
            /* @__PURE__ */ jsxs10("span", { className: clsx10(humanToMove && "on"), children: [
              "You (",
              human === "w" ? "White" : "Black",
              ")"
            ] }),
            /* @__PURE__ */ jsxs10("span", { className: clsx10(!humanToMove && "on"), children: [
              "AI (",
              ai === "w" ? "White" : "Black",
              ")"
            ] })
          ] }),
          /* @__PURE__ */ jsxs10("div", { className: "mt-2 text-sm font-medium flex items-center gap-2", "aria-live": "polite", children: [
            /* @__PURE__ */ jsx11("span", { className: clsx10("status-dot", (c.thinking || c.busy) && "status-busy") }),
            statusText,
            c.thinking && /* @__PURE__ */ jsx11("span", { className: "text-sky-300 text-xs", children: "thinking\u2026" })
          ] }),
          /* @__PURE__ */ jsxs10("div", { className: "flex gap-2 mt-3", children: [
            /* @__PURE__ */ jsx11("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", disabled: !c.canUndo, onClick: c.undo, title: "Take back your last move (Ctrl+Z)", children: "Undo" }),
            /* @__PURE__ */ jsx11("button", { type: "button", className: "btn-ghost flex-1 !py-1.5", disabled: !c.canRedo, onClick: c.redo, title: "Redo (Ctrl+Shift+Z)", children: "Redo" })
          ] })
        ] }),
        c.awaitingDraw && /* @__PURE__ */ jsxs10("div", { className: "panel draw-panel", "aria-live": "polite", children: [
          /* @__PURE__ */ jsx11("div", { className: "font-bold text-amber-200", children: "Your card draw" }),
          /* @__PURE__ */ jsx11("p", { className: "text-[13px] text-slate-300 my-1.5", children: "You made the move \u2014 now draw your card yourself." }),
          /* @__PURE__ */ jsx11("button", { type: "button", className: "btn-primary w-full", onClick: c.clickDraw, children: "Draw a card" }),
          /* @__PURE__ */ jsx11("p", { className: "text-[11px] text-slate-400 mt-1.5", children: "or click the deck" })
        ] }),
        game.mode === "placement" && c.humanTurn && placementKind && /* @__PURE__ */ jsx11(
          PlacementPanel,
          {
            color: human,
            kindLabel: placementKind === "supports" ? "Add Supports" : "Add Minor Piece",
            options: c.placeOpts,
            type: c.placeType,
            square: c.placeSq,
            onType: c.setPlaceType,
            onConfirm: c.confirmPlacement,
            onCancel: () => c.setPlaceType(null)
          }
        ),
        /* @__PURE__ */ jsx11(EffectBanner, { game, human }),
        progGame && /* @__PURE__ */ jsx11(ProgHud, { game, human }),
        racingGame && /* @__PURE__ */ jsx11(RacingHud, { game, human }),
        fogGame && /* @__PURE__ */ jsx11(FogFeed, { items: c.fogFeed }),
        royalGame && /* @__PURE__ */ jsx11(RoyalHud, { game, human }),
        rushGame && /* @__PURE__ */ jsx11(RushHud, { game, human }),
        crazyGame && game.crazy && /* @__PURE__ */ jsx11(ReservePanel, { color: ai, reserve: game.crazy.reserve[ai], mine: false, interactive: false, landedType: landed?.color === ai ? landed.type : null }),
        crazyGame && game.crazy && /* @__PURE__ */ jsx11(
          ReservePanel,
          {
            color: human,
            reserve: game.crazy.reserve[human],
            mine: true,
            interactive: c.humanTurn && game.mode === "move",
            selectedType: c.dropPiece,
            landedType: landed?.color === human ? landed.type : null,
            onSelect: (t) => c.selectReservePiece(t)
          }
        ),
        deckActive && /* @__PURE__ */ jsx11(PilePanel, { deckCount: game.deck.length, discardCount, discardTop, pulse: c.deckPulse, awaitingDraw: c.awaitingDraw, onDeckClick: c.clickDraw }),
        deckActive && /* @__PURE__ */ jsx11(CardLog, { game, human }),
        /* @__PURE__ */ jsx11(HistoryPanel, { game })
      ] })
    ] }),
    c.cardView && /* @__PURE__ */ jsxs10(CardDraw, { view: c.cardView, animations: settings.animations, children: [
      c.prompt?.kind === "wild" && /* @__PURE__ */ jsx11(
        WildPicker,
        {
          color: human,
          types: monoGame ? ["p", "n", "b", "r", "q", "k"].filter(
            (t) => parseFen(game.fen).grid.some(
              (row) => row.some((cell) => cell && cell.toLowerCase() === t && (cell === cell.toUpperCase() ? "w" : "b") === ai)
            )
          ) : void 0,
          onPick: (t) => c.answerPrompt({ pieceType: t })
        }
      ),
      c.prompt?.kind === "color" && /* @__PURE__ */ jsx11(ColorPicker, { onPick: (q) => c.answerPrompt({ squareColor: q }) })
    ] }),
    /* @__PURE__ */ jsx11(Toasts, { items: c.toasts }),
    rules && /* @__PURE__ */ jsx11(RulesModal, { variant: game?.variant ?? settings.variant ?? "classic", threeCheck: game?.threeCheckEnabled ?? settings.threeCheck ?? true, onClose: () => setRules(false) }),
    confirmQuit && /* @__PURE__ */ jsx11("div", { className: "modal-back", onClick: () => setConfirmQuit(false), children: /* @__PURE__ */ jsxs10("div", { className: "prompt-box", role: "dialog", "aria-label": "Restart game", onClick: (e) => e.stopPropagation(), children: [
      /* @__PURE__ */ jsx11("h3", { children: "Restart game?" }),
      /* @__PURE__ */ jsx11("p", { className: "text-sm text-slate-300 my-3", children: "The current game will be lost. (To take back just a move, use Undo instead.)" }),
      /* @__PURE__ */ jsxs10("div", { className: "flex gap-2", children: [
        /* @__PURE__ */ jsx11(
          "button",
          {
            className: "btn-primary flex-1",
            onClick: () => {
              setConfirmQuit(false);
              c.quit();
            },
            children: "Restart"
          }
        ),
        /* @__PURE__ */ jsx11("button", { className: "btn-ghost flex-1", onClick: () => setConfirmQuit(false), children: "Keep playing" })
      ] })
    ] }) })
  ] });
}

// src/chess-uno-hybrid-game/src/main.tsx
import { jsx as jsx12 } from "https://esm.sh/react@19.2.6/jsx-runtime";
createRoot(document.getElementById("root")).render(
  /* @__PURE__ */ jsx12(StrictMode, { children: /* @__PURE__ */ jsx12(App, {}) })
);
