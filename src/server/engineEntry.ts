// Server engine entry point: bundles the pure chess/variant engine so the
// Perchance server-plugin sandbox can run authoritative move validation,
// deck shuffling/drawing, and Fog redaction. tools/build-server.mjs bundles
// this file (with chess.js folded in) into the x-server-plugin script in the
// root index.html; the resulting IIFE assigns the API to
// globalThis.__CD_ENGINE__, which src/server/harness.js consumes.
// This module must stay free of browser/UI imports (no React, no DOM):
// the server sandbox has neither.
import { createGame, applyMove, applyDrop, applyPlacement, drawCard } from '../engine/game';
import { resolveCard, finishNullified, getLegalMoves, placementOptions, legalSwaps, swapPartners } from '../engine/cards';
import { turnOf, humanColorOf, parseFen, buildFen, pieceAt, other, kingSquare, inCheck, legalMoves } from '../engine/chess';
import { computeVisibility, fogLegalMoves, visibleEnemyPieces, isFog } from '../variants/fogOfWar';
import { validateDraft, mirrorDraft, PRESETS, isMono } from '../variants/monoArmy';
import { isRoyal } from '../variants/royalQueen';
import { isCrazy, generateDropMoves } from '../variants/crazyhouse';
import { isRush } from '../variants/threeCheck';
import { isProg, progLegalMoves } from '../variants/progressiveMarseillais';
import { isRacing, racingLegalMoves, distanceToFinish } from '../variants/racingKings';

const api = {
  createGame,
  applyMove,
  applyDrop,
  applyPlacement,
  drawCard,
  resolveCard,
  finishNullified,
  getLegalMoves,
  placementOptions,
  legalSwaps,
  swapPartners,
  turnOf,
  humanColorOf,
  parseFen,
  buildFen,
  pieceAt,
  other,
  kingSquare,
  inCheck,
  legalMoves,
  computeVisibility,
  fogLegalMoves,
  visibleEnemyPieces,
  isFog,
  validateDraft,
  mirrorDraft,
  PRESETS,
  isMono,
  isRoyal,
  isCrazy,
  generateDropMoves,
  isRush,
  isProg,
  progLegalMoves,
  isRacing,
  racingLegalMoves,
  distanceToFinish,
};

(globalThis as unknown as { __CD_ENGINE__: typeof api }).__CD_ENGINE__ = api;
export default api;
