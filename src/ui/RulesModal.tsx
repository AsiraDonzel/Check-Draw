import { useEffect } from 'react';
import type { Variant } from '../engine/types';

const DECK_TABLE: [string, number | string, string][] = [
  ['Number 0–9', '20 (2 of each)', 'No effect.'],
  ['Skip', 4, 'Next player draws their card but its effect is nullified; they make a normal move.'],
  ['Reverse', 4, 'Swap sides: each player takes the other colour (or, in Extra Turn mode, the drawer moves again).'],
  ['Wild', 3, 'Drawer names a piece type; next player must move that type if a legal move exists.'],
  ['Piece Swap', 2, 'Immediately swap any two pieces on the board (see rules).'],
  ['Add Supports', 1, 'Pending: next turn, instead of moving, add one rook/bishop/knight of your color to your own back two ranks.'],
  ['Add Minor Piece', 1, 'Pending: next turn, instead of moving, add one knight/bishop of your color to your own back two ranks.'],
  ['Capture Order', 3, 'Next player must capture if a legal capture exists.'],
  ['Pawn Order', 3, 'Next player must move a pawn if a legal pawn move exists.'],
  ['Copycat', 3, 'Next player must move the same piece type the drawer just moved, if legal.'],
  ['Redraw', 3, 'Discard and draw again immediately; resolve the new card.'],
  ['Quiet Move', 2, 'Next player must make a non-capturing move if legal.'],
  ['Square Color', 2, 'Drawer names light/dark; next player must move a piece on that square color if legal.'],
  ['Check Order', 1, 'Next player must give check if a legal checking move exists.'],
];

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="text-amber-300 font-bold text-sm uppercase tracking-wider mt-6 mb-2">{children}</h3>;
}

export default function RulesModal({ onClose, variant, threeCheck = true }: { onClose: () => void; variant?: Variant; threeCheck?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="rules-modal" role="dialog" aria-modal="true" aria-label="Rules" onClick={(e) => e.stopPropagation()}>
        <div className="rules-head">
          <button className="btn-ghost !py-1 !px-3 online-back-btn" onClick={onClose} aria-label="Back">
            ← Back
          </button>
          <h2 className="text-xl font-extrabold">♞ Check &amp; Draw — Rules</h2>
          <button className="btn-ghost !py-1 !px-3" onClick={onClose} aria-label="Close rules">
            ✕ Close
          </button>
        </div>
        <div className="rules-body">
          <H>Concept</H>
          <p>Play normal chess. After every legal move, draw one card. Cards affect the next player's turn or set up a pending effect for you. Chess legality always wins.</p>

          <H>🌐 Online play</H>
          <p>
            Online games (Lobby → Play Online) are <b>server-authoritative</b>: the server shuffles the deck, validates every move and card choice,
            runs the clocks, and only ever shows you your own view — undrawn cards and hidden Fog pieces are never sent to your browser.
            <b>Clocks keep running while a player is disconnected</b> (like chess sites), so refresh or switch devices and resume from the lobby; your game is waiting there.
            Ranked Quick Match games update your per-variant Elo (guests play unranked). Leaving a game does not resign it.
          </p>

          <H>Turn flow</H>
          <p>resolve pending special → move a piece → the mover clicks the deck to draw a card → resolve the card → pass turn. When it is your draw, nothing happens until you click the deck (the AI draws on its own).</p>

          <H>Golden Rules</H>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              <b>Cards cannot force an illegal move.</b> If the only interpretation would leave the mover's king in check, or force a pinned piece to move, the card fizzles.
            </li>
            <li>
              <b>Cards cannot instantly end the game.</b> No card may directly create checkmate.
            </li>
            <li>
              <b>Standard chess rules apply first.</b> Check, checkmate, stalemate, castling, en passant, promotion all work normally unless a card explicitly overrides. Where card and chess conflict, chess wins.
            </li>
          </ol>

          <H>Fizzle rule</H>
          <p>If a card cannot legally work, it does nothing and is discarded.</p>

          <H>Check/checkmate priority</H>
          <p>Check and checkmate beat all cards.</p>

          <H>Special placements</H>
          <p>Own back two ranks only, own color, empty square, no check/checkmate, no leaving own king in check. Replaces your move. Fizzles if you're in check at the start of your turn.</p>

          <H>Wild</H>
          <p>Forces a piece type, not a specific piece.</p>

          <H>Reverse</H>
          <p>Mode A (Board Rotation): the players swap sides. If you were playing White, you now control the Black pieces and your opponent controls White, and play continues from there — the board turns so your new pieces are nearest you. Hard Mode keeps the board still: you still swap colours, but play from across the table. Mode B = extra turn.</p>

          <H>Royal Queen</H>
          <p>In Royal Queen the <b>queen is the royal piece</b> and the king is just a normal, capturable piece that moves one square — losing it only costs you the piece. Castling is removed entirely, and pawns promote only to rook, bishop or knight — never to queen.</p>
          <p className="mt-1.5"><b>How to win:</b> capture the enemy royal queen{threeCheck ? ', or give check to her three times in total across the game. Either ends the game at once' : '. (The three-check win is turned off in this game — checks alone never win.)'}</p>
          <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
            <li><b>Check:</b> the queen is under attack. Her owner must move her, block the attack, or capture the attacker. If she has no legal way to respond, she is captured immediately and the game ends — there is no &ldquo;checkmate&rdquo; in Royal Queen.</li>
            <li>You may never leave your own queen in check, and no move may put her in check on your own turn.</li>
            <li><b>Stalemate:</b> if the side to move&rsquo;s queen has no legal move and is not in check, the game is a draw.</li>
            <li>Capturing the exposed royal queen (below) also ends the game at once.</li>
          </ul>
          <p className="mt-2"><b>Exposed:</b> your queen must make a fresh move — land on a square she has not occupied in her last 4 turns — at least once every 4 of your turns. The counter (pips beside her side) climbs each turn you move anything else, or move her to a previously visited square; a fresh move resets it. Moving in reply to check does <i>not</i> reset it, even onto a fresh square.</p>
          <p className="mt-1.5 flex items-center gap-2 flex-wrap">
            <span className="rules-pips exp-pips" aria-hidden="true"><i className="exp-pip exp-pip-on" /><i className="exp-pip exp-pip-on" /><i className="exp-pip" /><i className="exp-pip" /></span>
            <span>At 4 filled pips she is <b>EXPOSED</b> (glowing square, cracked ember queen) and any enemy piece attacking her may capture her on its turn. She stays exposed until a fresh move that is not a reply to check.</span>
          </p>

          {(variant === 'mono' || variant === 'monoDeck') && (
            <>
              <H>Mono-Army</H>
              <p>In Mono-Army the king (e1/e8) and queen (d1/d8) are fixed, and the other six back-rank squares (a, b, c, f, g, h) are <b>drafted</b> from an 8-token budget: rook = 2 tokens, bishop = 1, knight = 1, maximum 4 rooks. Points: rook 5, bishop 3, knight 3. Empties stay empty. Bishops must <b>alternate square colors</b> — their dark-square and light-square counts may differ by at most one (six bishops on one color is illegal). A legal build spends all 8 tokens or fills all 6 squares.</p>
              <H>Example builds</H>
              <div className="overflow-x-auto">
                <table className="rules-table">
                  <thead>
                    <tr><th>Build</th><th>Tokens</th><th>Points</th><th>Notes</th></tr>
                  </thead>
                  <tbody>
                    <tr><td className="font-semibold whitespace-nowrap">Standard — 2R + 2N + 2B</td><td>8</td><td>22</td><td>Full mixed army; castling available.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Balanced — 2R + 4 minor</td><td>8</td><td>22</td><td>e.g. 2R + 4N; castling available.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Rook Wall — 4R</td><td>8</td><td>20</td><td>2 empty back-rank squares.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Knight Swarm — 6N</td><td>6</td><td>18</td><td>2 tokens unused; no castling.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Bishop Battery — 6B</td><td>6</td><td>18</td><td>2 tokens unused; no castling.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Custom</td><td>≤ 8</td><td>varies</td><td>Any legal build on the 8-token budget, max 4 rooks.</td></tr>
                  </tbody>
                </table>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 mt-2">
                <li><b>Castling:</b> available only when a rook was drafted on a1 or h1 (White) / a8 or h8 (Black), with all standard conditions met. Knight Swarm and Bishop Battery cannot castle; Rook Wall castles only if a rook sits on a corner square.</li>
                <li><b>Promotion:</b> pawns promote to the queen or any piece type present in the drafted army. No rooks drafted means no rook promotions — the queen is always available.</li>
                <li>Everything else is standard chess.</li>
              </ul>
              <p className="mt-2">Drafted armies range from 18–22 points. Standard and Balanced are the strongest; the purist armies (Knight Swarm, Bishop Battery) are stylistic handicaps. Rook Wall trades 2 points of material and 2 back-rank squares for endgame dominance.</p>
            </>
          )}

          {(variant === 'rush' || variant === 'rushDeck') && (
            <>
              <H>Three-Check — Check Rush</H>
              <p>Standard chess with a race attached. The <b>target</b> (5–15 checks, set by the slider on the start screen — Blitz 5, Standard 10, Marathon 15) is shown above the board all game long.</p>
              <p className="mt-1.5"><b>How to win:</b> checkmate, <i>or</i> be the first to give the target number of checks in total. Either ends the game the instant it happens — no response phase.</p>
              <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
                <li><b>Counting:</b> after every resolved move, if the opponent&rsquo;s king is in check, the mover&rsquo;s tally rises by 1 — at most one per move. Double checks and discovered checks still count just 1.</li>
                <li><b>Checkmate first:</b> a mating move wins as checkmate and never needs the tally. Being checkmated loses even at target−1.</li>
                <li><b>Edge cases:</b> castling that lands a rook giving check counts. King moves never count (kings cannot give check). Illegal moves can&rsquo;t be played, so they never count.</li>
                <li><b>Draws:</b> stalemate, insufficient material, fifty-move rule, dead position — and <b>threefold repetition</b>, judged by position identity (board, side to move, castling, en passant) only. A repeated position draws even if the tallies differ between occurrences.</li>
              </ul>
              <p className="mt-2">King safety is offense and defense. Perpetual check becomes a win path — but watch for threefold.</p>
            </>
          )}

          {variant === 'crazyhouse' && (
            <>
              <H>Crazyhouse — Drop Chess</H>
              <p><b>How to play:</b> standard chess from the normal starting position, both reserves empty. On your turn you either <b>move</b> a piece as usual, or <b>drop</b> a piece from your reserve onto the board. When you capture an opponent&rsquo;s piece it joins <b>your</b> reserve in <b>your</b> colour, keeping the type it had at the moment of capture — a captured promoted queen enters the reserve as a queen, not a pawn. There is no cap on reserve size. Click a reserve piece (or drag it) and click a glowing square to drop; glowing amber squares are legal, grey-red squares are not. Press Esc or click the piece again to cancel.</p>
              <p className="mt-1.5"><b>How to win:</b> checkmate only — by a normal move or a drop. A mating drop shows a DROP MATE! banner.</p>
              <H>Drop restrictions</H>
              <div className="overflow-x-auto">
                <table className="rules-table">
                  <thead>
                    <tr><th>Piece</th><th>Drop squares</th><th>Notes</th></tr>
                  </thead>
                  <tbody>
                    <tr><td className="font-semibold whitespace-nowrap">Pawn</td><td>Ranks 2–7 only (never rank 1 or 8)</td><td>Dropped on rank 2 (White) / 7 (Black) it may double-step, with en passant as normal. Dropped on rank 7 (White) / 2 (Black) it is NOT promoted — it promotes on its next move.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Knight, Bishop, Rook, Queen</td><td>Any empty square, any rank</td><td>May give check or checkmate. Dropped pieces never create castling rights.</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Every drop</td><td>Empty squares only; must not leave your own king in check</td><td>Must come from your reserve; the piece becomes your colour.</td></tr>
                  </tbody>
                </table>
              </div>
              <H>Crazyhouse draws</H>
              <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
                <li><b>Stalemate</b> is a draw (drops count as possible replies, so a side holding reserve pieces is rarely stalemated).</li>
                <li><b>Threefold repetition</b> is a draw, judged with the <b>reserves included</b> in position identity — the same board with different reserve contents is a different position.</li>
                <li><b>Fifty-move rule:</b> 50 full moves without a capture, pawn move (including moving a dropped pawn), or drop. Any of those resets the counter.</li>
                <li><b>Insufficient material</b> draws only if <b>both reserves are empty</b> and the board alone is insufficient — a non-empty reserve always keeps the game alive.</li>
                <li><b>Dead position</b> is a draw, as are the other standard draws. Castling, promotion and en passant follow standard rules subject to the drop caveats above.</li>
              </ul>
              <p className="mt-2">Captures are no longer decisive — a captured piece returns as a reserve weapon. King safety is critical because drop-checks and drop-mates can appear from anywhere. Always check for drop-to-mate before making a normal move.</p>
              <p className="mt-1.5"><b>No deck:</b> Crazyhouse is a standalone classic variant — the card deck is disabled when Crazyhouse is selected, and there is no Crazyhouse + Deck mode.</p>
            </>
          )}

          {variant === 'fog' && (
            <>
              <H>Fog of War — Dark Chess</H>
              <p><b>How visibility works:</b> a square is visible if any of your pieces can move to it or attack it — pawns see their forward squares and diagonal captures, knights their L-squares, sliders along their lines until the first piece (which they see), and the king its neighbouring squares. Enemy pieces on visible squares are shown; enemy pieces on hidden squares are invisible under the fog. Your own pieces are always shown, and your king wears a crown so you can find it instantly.</p>
              <p className="mt-1.5"><b>How to win:</b> capture the enemy king. Check and checkmate do not exist.</p>
              <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
                <li>You may move into &ldquo;check&rdquo; — there is no check, and no restriction beyond each piece&rsquo;s normal movement pattern (you still cannot land on your own pieces).</li>
                <li><b>No castling.</b> En passant, promotion (Q/R/B/N), stalemate, threefold repetition (judged on the true board), the fifty-move rule and insufficient material are otherwise standard draws/rules.</li>
                <li><b>Notifications:</b> you&rsquo;ll be told when your pieces are captured — &ldquo;Your [piece] on [square] was captured.&rdquo; — even if you didn&rsquo;t see the attacker, and the fog feed notes enemy pieces appearing and disappearing. You won&rsquo;t receive check warnings — there is no check.</li>
                <li><b>Assists (optional, off by default):</b> threat warning puts a dotted border on fog squares next to your king; last-seen markers leave ghost markers where you last saw an enemy piece.</li>
                <li><b>AI note:</b> the AI has full information — you must outplay it with exploration and cunning.</li>
              </ul>
              <p className="mt-2">King safety is critical — you can&rsquo;t see threats your pieces can&rsquo;t reach. Hunt the enemy king while keeping yours protected. Every move reveals new squares — sometimes revealing dangers.</p>
              <p className="mt-1.5"><b>No deck:</b> Fog of War is a standalone classic variant — the card deck is disabled, and there is no Fog of War + Deck mode.</p>
            </>
          )}

          {variant === 'progressive' && (
            <>
              <H>Progressive / Marseillais — Multi-Move Chess</H>
              <p>Standard chess, but a turn is <b>N consecutive moves</b> by the same player, not one. The counter above the board always shows whose turn it is and how many moves remain. You must never end your turn with your own king in check.</p>
              <H>How many moves? (N)</H>
              <div className="overflow-x-auto">
                <table className="rules-table">
                  <thead>
                    <tr><th>Sub-mode</th><th>White turn 1</th><th>Black turn 1</th><th>White turn 2</th><th>Black turn 2</th><th>After that</th></tr>
                  </thead>
                  <tbody>
                    <tr><td className="font-semibold whitespace-nowrap">Marseillais</td><td>1</td><td>2</td><td>2</td><td>2</td><td>2 for both, forever</td></tr>
                    <tr><td className="font-semibold whitespace-nowrap">Progressive</td><td>1</td><td>2</td><td>3</td><td>4</td><td>+1 every turn (display caps at 10+)</td></tr>
                  </tbody>
                </table>
              </div>
              <H>Passing through check</H>
              <p>With <b>Passing Through Check ON</b> (default), a move may leave your own king in check mid-turn — for example stepping into a rook&rsquo;s line, then capturing it (or fleeing) with your next move. You just may not <i>end</i> your turn in check. With it <b>OFF</b>, every single move must leave your king safe, exactly like standard chess. Either way, if you start your turn in check you must resolve it during your turn — any subset of your N moves may do the job, and the final position must be safe.</p>
              <H>Checkmate — redefined</H>
              <p>Checkmate is judged <b>after every single move</b>: if your move leaves the enemy king in check and they have <b>no legal sequence of up to N moves</b> (N = the moves they&rsquo;ll get next turn) that ends with their king safe, you win on the spot — your remaining moves that turn are not played. The banner tells you which move delivered mate (&ldquo;Checkmate on move 2 of 3&rdquo;). If a player somehow reaches their turn already mated, the same check ends the game before they move.</p>
              <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
                <li><b>Castling</b> is standard (rights, empty squares, no passing through check) and may be played on any move of your turn — but never out of check: if your king is in check when you try, the castle is rejected.</li>
                <li><b>Promotion</b> is immediate (Q/R/B/N), and the promoted piece may move again later in the same turn — promote on move 1, strike with the new queen on move 2.</li>
                <li><b>En passant</b> applies to the <b>immediately following single move</b>. If the enemy double-steps on the last move of their turn, your first move may capture en passant. If they double-step on move 1 of a multi-move turn, their own move 2 is the &ldquo;next move&rdquo; and the capture has already expired by your turn.</li>
                <li>If you run out of legal moves part-way through your turn having already moved, your turn simply ends early — that is not stalemate. Stalemate (no legal move at the start of a turn, not in check) is a draw, as are threefold repetition (board + side to move + en-passant identity, counted between turns), the 50-move rule (100 single moves without a pawn move or capture) and insufficient material.</li>
                <li><b>Capture the King (optional, default OFF):</b> when ON, capturing the enemy king ends the game at once with a KING CAPTURED! banner, and checkmate is judged as above. When OFF (default), standard checkmate ends the game and the king can never actually be captured.</li>
              </ul>
              <p className="mt-2">Mate-in-2 is routine — check for combinations every turn. Passing through check is a major tactical weapon. Promotion chains are lethal. King safety is critical.</p>
              <p className="mt-1.5"><b>No deck:</b> Progressive / Marseillais is a standalone classic variant — the card deck is disabled, and there is no Progressive + Deck mode.</p>
            </>
          )}

          {variant === 'racing' && (
            <>
              <H>Racing Kings</H>
              <p><b>Setup:</b> non-standard. White: Ra1, <b>Kb1</b>, Qc1, Bd1, Be1, Nf1, Ng1, Rh1 with pawns on a2–h2. Black mirrored: Ra8, <b>Kb8</b>, Qc8, Bd8, Be8, Nf8, Ng8, Rh8 with pawns on a7–h7. White&rsquo;s king starts on <b>b1</b>, not e1 (Black&rsquo;s on b8) — both kings already point at their sprint lane. Castling field: none.</p>
              <p className="mt-1.5"><b>How to win:</b> move your <b>king</b> to the opponent&rsquo;s back rank — <b>rank 8 for White, rank 1 for Black</b> — and you win immediately, the instant it lands. Only the king wins: a queen, rook, bishop, knight or promoted piece reaching the last rank does not win.</p>
              <ul className="list-disc pl-5 space-y-1.5 mt-1.5">
                <li><b>Check and checkmate do not exist.</b> Kings cannot be captured. Kings may move into &ldquo;attack&rdquo; — there is no check to escape, so your king can capture any adjacent enemy piece, defended or not.</li>
                <li><b>Kings cannot be adjacent</b> — this is the main way to block the enemy king. A king move that would end next to (or on top of) the enemy king is illegal, and pieces next to your king are shielded from capture by the enemy king. An enemy king sitting on the last rank blocks your king from every neighbouring finish square.</li>
                <li><b>Castling is removed.</b> Promotion is standard (Q/R/B/N) — promoted pieces do not win, only the king does. En passant is standard.</li>
                <li><b>Draws:</b> stalemate (no legal move) is a draw, as are threefold repetition (board + side to move + en-passant identity) and the fifty-move rule (100 single moves without a capture or pawn move). Bare kings can always still race, so there is no insufficient-material draw.</li>
              </ul>
              <p className="mt-2">This is a race. Clear your king&rsquo;s path, advance it, and block the enemy king — the adjacency rule is your main defensive tool. Watch the race clock above the board: it counts each king&rsquo;s moves to the finish rank.</p>
              <p className="mt-1.5"><b>No deck:</b> Racing Kings has no deck mode. The card deck is disabled when Racing Kings is selected.</p>
            </>
          )}

          <H>Undo &amp; Redo</H>
          <p>The Undo button takes back your last move (including the AI’s reply and both card draws) and Redo replays it. Ctrl+Z / Ctrl+Shift+Z work too. A new move clears the redo history.</p>

          <H>Skip</H>
          <p>Nullifies the next player's card effect; they still move normally.</p>

          <H>Piece Swap</H>
          <p>Immediate, swap any two pieces, must be legal for the drawer, cannot checkmate.</p>

          <H>Win</H>
          <p>Checkmate wins, stalemate is a draw. Cards cannot override checkmate.</p>

          <H>Deck list (52 cards)</H>
          <div className="overflow-x-auto">
            <table className="rules-table">
              <thead>
                <tr>
                  <th>Card</th>
                  <th>Copies</th>
                  <th>Effect</th>
                </tr>
              </thead>
              <tbody>
                {DECK_TABLE.map(([n, c, e]) => (
                  <tr key={n}>
                    <td className="font-semibold whitespace-nowrap">{n}</td>
                    <td>{c}</td>
                    <td>{e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <H>Quick reference</H>
          <p>
            Move → draw → resolve → pass. Check/checkmate beats cards. Illegal card = fizzle. Specials are pending and replace your move. Added pieces go on your back two ranks. Wild = piece type. Skip = nullify next card effect. Reverse = board rotation or extra turn. Piece Swap = immediate, legal, no checkmate.
          </p>

          <H>Implementation notes</H>
          <ul className="list-disc pl-5 space-y-1 text-slate-300 text-[13px]">
            <li>A checkmating move ends the game at once — no card is drawn. The deck reshuffles from the discard pile when empty.</li>
            <li>Redraw chains are capped at 10. A Skip-nullified card is still drawn and shown, then discarded.</li>
            <li>After a pending placement is completed you still draw a card, just as after a normal move.</li>
            <li>If a constraint card would hit a player who is about to place a piece instead of moving, it fizzles.</li>
            <li>Mode B (extra turn) fizzles if the opponent is in check or you would have no legal move. Mode A swaps which colour each player controls; without Hard Mode the board turns so you play your new colour from your side, and with Hard Mode the board stays put and you play your new colour from across the table.</li>
            <li>Controls: tap/click a piece then its destination, or use the arrow keys to move focus and Enter/Space to select.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
