# Check & Draw — chess + card-draw hybrid

React 19 + TypeScript + Tailwind v4 (Vite project), bundled for Perchance.

## Layout

- `src/engine/` — pure game engine: `chess.ts` (FEN helpers, `humanColorOf`),
  `cards.ts` (card resolution), `game.ts` (move/placement/draw),
  `deck.ts`, `ai.ts` + `ai.worker.ts` (difficulty tiers), `types.ts`.
- `src/variants/` — variant rule modules layered on the classic core:
  `royalQueen.ts`, `monoArmy.ts`, `threeCheck.ts`, `crazyhouse.ts`,
  (drops/reserves; classic only, no deck), `fogOfWar.ts` (visibility/
  dark chess; classic only, no deck), `progressiveMarseillais.ts`
  (multi-move turns; classic only, no deck), `racingKings.ts`
  (king race to the back rank, no check/castling; classic only, no deck).
- `src/ui/` — React UI: `useGameController.ts` (turn driver, card flow,
  undo/redo history, manual click-to-draw, save/load),
  `App.tsx`, `Board.tsx`, `Panels.tsx`, `Prompts.tsx`, `CardDraw.tsx`,
  `StartScreen.tsx` (home screen), `RulesModal.tsx`, `pieces.ts`, `sound.ts`.
- `src/ui/onlineClient.ts`, `OnlineLobby.tsx`, `OnlineGame.tsx` — online
  play: socket/RPC client, lobby (accounts, Quick Match, private rooms,
  open lobbies, leaderboard, profile/history/settings), and the online
  game screen (renders server-filtered snapshots via the same Board/Panels).
- `src/server/engineEntry.ts` + `src/server/harness.js` — the authoritative
  Perchance server-plugin script (injected into the root `index.html`
  `<script type="text/x-server-plugin">` block; do not hand-edit that block).
  Runs the bundled engine server-side: accounts (salted iterated SHA-256,
  guests + upgrade), per-variant Elo, private rooms/Quick Match matchmaking,
  server clocks, per-player filtered views (deck order and Fog-hidden
  pieces are never sent to clients), event log + review FENs, chat.
  `tools/build-server.mjs` rebuilds and re-injects it (chess.js source is
  folded in from the repo-external fetch in `scratch/chessjs/chess.mjs` —
  re-fetch `chess.js@1.4.0/dist/esm/chess.js` from jsDelivr if missing).
- `src/assets/pieces/` — SVG piece set.
- `dist/bundle.js`, `dist/game.css` — the Perchance bundle loaded by the
  generator's root `index.html`.
- `tools/build-bundle.mjs` — rebuilds `dist/` (runs inside the Perchance
  editor's `execute_js` worker with esbuild-wasm; see the file header).

## Key behaviours

- **Manual draw**: after your move the game pauses in `mode: 'draw'` until
  you click the deck (or the "Draw a card" panel). The AI draws automatically.
  Redraw cards require a fresh click each time.
- **Rotate (Reverse, Board Rotation mode)**: players swap colours — if you
  were White you now control Black and vice versa — and play continues.
  Controlled colour is derived from `reverseCount` parity
  (`humanColorOf(initial, game)`), so undo/redo restore it automatically.
  The board turns 180° so your new pieces are nearest you; Hard Mode keeps
  the board still (you play your new colour from across the table).
- **Undo/Redo**: snapshots are taken just before each of your moves (a full
  round: your move + card, AI reply + card). Buttons in the side panel,
  Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y. Persisted in the localStorage save
  (`checkdraw.save.v1`: `{ settings, game, past, future }`).

## Run / build

- Standalone dev: `npm install && npm run dev` (Vite).
- Tests: `npm run test` style via vitest configs in `package.json` scripts
  are not defined; run `npx vitest run` for `src/engine/*.test.ts` and
  `src/ui/app.smoke.test.tsx`.
- Perchance bundle: run `tools/build-bundle.mjs` via `execute_js`, then bump
  the `?v=` query on the bundle script tag in the root `index.html` if the
  preview serves a cached copy.
- Online server: run `tools/build-server.mjs` via `execute_js` after any
  change to `src/server/*` (it rewrites the server-plugin block in the root
  `index.html`). The generator must be **saved** for production online play
  (unsaved previews use a tab-local emulator server). Server sandbox tests:
  `scratch/serverSandboxTest.mjs` (run via execute_js AsyncFunction wrapper).
