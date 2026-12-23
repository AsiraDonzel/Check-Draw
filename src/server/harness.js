/* ============================================================================
   Check & Draw — online server (authoritative, server-plugin sandbox).
   This script is PUBLIC source (delivered to every client). It contains no
   secrets: accounts are stored as salted iterated SHA-256 hashes in the
   durable `state` blob, never in code. All move validation, deck shuffling
   and drawing, Fog-of-War visibility, clocks, and Elo updates happen HERE
   using the bundled engine (__CD_ENGINE__, injected above by
   tools/build-server.mjs). Clients only send intents and receive their own
   player-filtered view: the undrawn deck order and hidden Fog pieces are
   never included in any client payload.
   Do not hand-edit the copy of this file inside index.html — edit this
   source (src/server/harness.js) and rebuild.
   ============================================================================ */
const E = globalThis.__CD_ENGINE__;
if (typeof setTickInterval === 'function') setTickInterval(5000);

const VARIANTS = ['classic', 'royal', 'mono', 'rush', 'crazyhouse', 'fog', 'progressive', 'racing'];
const ELO_KEY = {
  classic: 'check_and_draw', royal: 'royal_queen', mono: 'mono_army', rush: 'three_check',
  crazyhouse: 'crazyhouse', fog: 'fog_of_war', progressive: 'progressive_marseillais', racing: 'racing_kings',
};
const TC_RE = /^(\d+)(?:\+(\d+))?$/;
const USERNAME_RE = /^[A-Za-z0-9_ -]{3,20}$/;
const RESERVED = ['admin', 'administrator', 'system', 'official', 'moderator', 'mod', 'support', 'perchance', 'checkdraw', 'root'];
const PROFANITY = ['fuck', 'shit', 'bitch', 'asshole', 'nigger', 'faggot', 'porn', 'sex', 'xxx', 'kill', 'die'];
const EMOTES = ['Good game!', 'Nice move!', 'Oops!', 'Thinking…', 'Well played!', '🤝', '👀', '😅'];

/* ------------------------------ durable state ------------------------------ */
function freshDB() {
  return { v: 1, users: {}, names: {}, tokens: {}, ratings: {}, games: {}, queue: [] };
}
function loadDB() {
  try {
    if (!state || state.length < 16) return freshDB();
    if (state[0] !== 67 || state[1] !== 68 || state[2] !== 79 || state[3] !== 78 || state[4] !== 1) return freshDB();
    const len = state[8] | (state[9] << 8) | (state[10] << 16) | (state[11] << 24);
    if (len <= 0 || 12 + len > state.length) return freshDB();
    const txt = new TextDecoder().decode(state.subarray(12, 12 + len));
    const db = JSON.parse(txt);
    if (!db || db.v !== 1 || !db.users || !db.games) return freshDB();
    return db;
  } catch (e) { return freshDB(); }
}
let DB = loadDB();
function encodeDB() {
  const txt = JSON.stringify(DB);
  return new TextEncoder().encode(txt);
}
function saveDB() {
  try {
    let bytes = encodeDB();
    // Bounded storage: evict oldest finished games until the blob fits.
    let guard = 0;
    while (bytes.length > state.length - 64 && guard++ < 1000) {
      const fin = Object.values(DB.games).filter((g) => g.status === 'finished' || g.status === 'abandoned');
      if (!fin.length) break;
      fin.sort((a, b) => (a.endedAt || a.createdAt) - (b.endedAt || b.createdAt));
      delete DB.games[fin[0].id];
      bytes = encodeDB();
    }
    if (bytes.length > state.length - 64) return; // cannot persist; keep serving from memory
    state[0] = 67; state[1] = 68; state[2] = 79; state[3] = 78; state[4] = 1;
    state[5] = 0; state[6] = 0; state[7] = 0;
    const len = bytes.length;
    state[8] = len & 255; state[9] = (len >> 8) & 255; state[10] = (len >> 16) & 255; state[11] = (len >> 24) & 255;
    state.set(bytes, 12);
  } catch (e) { /* state full or encode failure: memory copy stays authoritative this session */ }
}
function evictFinishedGames() {
  const fin = Object.values(DB.games).filter((g) => g.status === 'finished' || g.status === 'abandoned');
  if (fin.length <= 250) return;
  fin.sort((a, b) => (a.endedAt || a.createdAt) - (b.endedAt || b.createdAt));
  for (let i = 0; i < fin.length - 250; i++) delete DB.games[fin[i].id];
}

/* ------------------------------ ephemeral ------------------------------ */
const CONN_USER = new Map();   // conn.id -> userId
const CONN_TOKEN = new Map();  // conn.id -> token hash
const USER_CONNS = new Map();  // userId -> Set<connId>
const CONN_BY_ID = new Map();  // conn.id -> conn (for directed sends)
const LOGIN_FAIL = new Map();  // key -> [timestamps]
const CHAT_LAST = new Map();   // userId -> ts

/* ------------------------------ small helpers ------------------------------ */
function now() { return Date.now(); }
function cryptoRng() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
function randHex(nBytes) {
  const a = new Uint8Array(nBytes);
  crypto.getRandomValues(a);
  let s = '';
  for (let i = 0; i < a.length; i++) s += ('0' + a[i].toString(16)).slice(-2);
  return s;
}
function sha256Pure(input) {
  // Compact synchronous SHA-256 (UTF-8 string -> 32 bytes). Used when the
  // platform `util.sha256` global is unavailable (e.g. local tests).
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const withOne = bytes.length + 1;
  const paddedLen = (((withOne + 8) + 63) >> 6) << 6;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const dv = new DataView(msg.buffer);
  dv.setUint32(paddedLen - 4, bitLen >>> 0);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 4294967296));
  const w = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0];
  }
  const out = new Uint8Array(32);
  const od = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) od.setUint32(i * 4, H[i] >>> 0);
  return out;
}
function sha256(input) {
  if (typeof util !== 'undefined' && util && typeof util.sha256 === 'function') {
    try { return util.sha256(input); } catch (e) { /* fall through */ }
  }
  return sha256Pure(input);
}
function toHex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += ('0' + bytes[i].toString(16)).slice(-2);
  return s;
}
function hashPassword(salt, password) {
  // Salted, iterated SHA-256. Iteration count is kept modest so a single
  // login/signup fits the 50ms handler budget even in the slow emulator
  // (production util.sha256 is far faster than the pure-JS fallback).
  let h = salt + ':' + password;
  let out = null;
  for (let i = 0; i < 500; i++) { out = sha256(h); h = toHex(out); }
  return h;
}
function cleanText(s, maxLen) {
  if (typeof s !== 'string') return '';
  return s.replace(/[<>&"']/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}
function hasBadWord(s) {
  const lo = String(s).toLowerCase();
  return PROFANITY.some((w) => lo.indexOf(w) >= 0);
}
function validateUsername(name) {
  if (typeof name !== 'string') return 'Username must be 3-20 characters.';
  const t = name.trim();
  if (!USERNAME_RE.test(t)) return 'Usernames use letters, numbers, _ or - (3-20 chars).';
  if (RESERVED.indexOf(t.toLowerCase()) >= 0) return 'That username is reserved.';
  if (hasBadWord(t)) return 'That username is not allowed.';
  return null;
}
function ratingOf(uid, key) {
  const all = DB.ratings[uid] || (DB.ratings[uid] = {});
  let r = all[key];
  if (!r) r = all[key] = { elo: 1200, games: 0, wins: 0, losses: 0, draws: 0, peak: 1200 };
  return r;
}
function eloKey(variant) { return ELO_KEY[variant] || 'check_and_draw'; }
function pubUser(u) {
  if (!u) return null;
  return {
    id: u.id, username: u.username, displayName: u.displayName || u.username,
    avatarColor: u.avatarColor || '#E6B450', country: u.country || '', isGuest: !!u.isGuest,
    createdAt: u.createdAt, prefs: u.prefs || {},
  };
}
function makeSession(conn, uid) {
  const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  const th = toHex(sha256(token));
  DB.tokens[th] = { uid, exp: now() + 30 * 86400000 };
  bindConn(conn, uid, th);
  return token;
}
function bindConn(conn, uid, tokenHash) {
  CONN_USER.set(conn.id, uid);
  if (tokenHash) CONN_TOKEN.set(conn.id, tokenHash);
  CONN_BY_ID.set(conn.id, conn);
  let set = USER_CONNS.get(uid);
  if (!set) { set = new Set(); USER_CONNS.set(uid, set); }
  set.add(conn.id);
  const u = DB.users[uid];
  if (u) u.lastSeenAt = now();
  try { conn.subscribe('lobby'); } catch (e) {}
  spreadPresence(uid, true);
}
function unbindConn(conn) {
  const uid = CONN_USER.get(conn.id);
  CONN_BY_ID.delete(conn.id);
  CONN_USER.delete(conn.id);
  CONN_TOKEN.delete(conn.id);
  if (!uid) return false;
  const set = USER_CONNS.get(uid);
  if (set) {
    set.delete(conn.id);
    if (!set.size) USER_CONNS.delete(uid);
  }
  const u = DB.users[uid];
  if (u) u.lastSeenAt = now();
  const stillOnline = USER_CONNS.has(uid);
  if (!stillOnline) spreadPresence(uid, false);
  return stillOnline;
}
function sendToUser(uid, msg) {
  const set = USER_CONNS.get(uid);
  if (!set) return;
  const txt = typeof msg === 'string' ? msg : JSON.stringify(msg);
  set.forEach((cid) => {
    const c = CONN_BY_ID.get(cid);
    if (c) { try { c.send(txt); } catch (e) {} }
  });
}
function userOnline(uid) { return USER_CONNS.has(uid) && USER_CONNS.get(uid).size > 0; }
function otherOf(c) { return c === 'w' ? 'b' : 'w'; }
function rateLimited(key, windowMs, max) {
  const t = now();
  let arr = LOGIN_FAIL.get(key) || [];
  arr = arr.filter((x) => t - x < windowMs);
  if (arr.length >= max) { LOGIN_FAIL.set(key, arr); return true; }
  arr.push(t);
  LOGIN_FAIL.set(key, arr);
  return false;
}
function pruneTokens() {
  const t = now();
  Object.keys(DB.tokens).forEach((k) => { if (DB.tokens[k].exp < t) delete DB.tokens[k]; });
}

/* ------------------------------ game records ------------------------------ */
function parseTC(label) {
  if (typeof label !== 'string') return null;
  if (label === '∞' || label.toLowerCase() === 'none' || label === 'unlimited') return { base: 0, inc: 0, label: '∞' };
  if (label === '1d') return { base: 86400, inc: 0, label: '1d' };
  const m = TC_RE.exec(label.trim());
  if (!m) return null;
  const base = parseInt(m[1], 10);
  const inc = m[2] ? parseInt(m[2], 10) : 0;
  if (!(base >= 0 && base <= 1800 && inc >= 0 && inc <= 600)) return null;
  return { base, inc, label: base + '+' + inc };
}
function sanitizeConfig(variant, cfg) {
  const c = (cfg && typeof cfg === 'object') ? cfg : {};
  const out = {
    reverseMode: c.reverseMode === 'extra' ? 'extra' : 'rotate',
    threeCheck: c.threeCheck !== false,
    rushTarget: Math.max(5, Math.min(15, Math.round(Number(c.rushTarget) || 10))),
    progSubmode: c.progSubmode === 'progressive' ? 'progressive' : 'marseillais',
    progPassingThrough: c.progPassingThrough !== false,
    progCaptureKing: !!c.progCaptureKing,
    monoDraftMode: ['independent', 'mirror', 'preset'].indexOf(c.monoDraftMode) >= 0 ? c.monoDraftMode : 'independent',
    presetId: (c.presetId && E.PRESETS && E.PRESETS[c.presetId]) ? c.presetId : 'standard',
  };
  return out;
}
function newRoomCode() {
  const alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alpha[Math.floor(cryptoRng() * alpha.length)];
  return code;
}
function createGameRecord(hostUid, opts) {
  const tc = parseTC(opts.tcLabel) || { base: 300, inc: 0, label: '5+0' };
  let code = newRoomCode();
  let guard = 0;
  while (Object.values(DB.games).some((g) => g.code === code && g.status !== 'finished' && g.status !== 'abandoned') && guard++ < 20) code = newRoomCode();
  const variant = VARIANTS.indexOf(opts.variant) >= 0 ? opts.variant : 'classic';
  const rec = {
    id: crypto.randomUUID(), code, variant,
    config: sanitizeConfig(variant, opts.config),
    tc, ranked: !!opts.ranked, rankedEff: false, isPublic: opts.isPublic !== false,
    status: 'waiting', seat: { w: null, b: null },
    state: null, seq: 0, events: [], chat: [], fens: [],
    clocks: null, startedAt: 0, createdAt: now(), endedAt: 0,
    winnerBase: null, endReason: null, eloDelta: null, resultMeta: null,
    drawOffer: null, rematch: { w: false, b: false },
    drafts: { w: null, b: null }, choiceKind: null,
    fogLastSeen: { w: {}, b: {} }, cids: {}, createdBy: hostUid,
  };
  DB.games[rec.id] = rec;
  return rec;
}
function seatUser(rec, base) { return base === 'w' ? rec.seat.w : rec.seat.b; }
function baseOfUser(rec, uid) {
  if (rec.seat.w === uid) return 'w';
  if (rec.seat.b === uid) return 'b';
  return null;
}
function controlColor(rec, base) {
  if (!rec.state) return base;
  return E.humanColorOf(base, rec.state);
}
function baseOfColor(rec, color) {
  return controlColor(rec, 'w') === color ? 'w' : 'b';
}
function addEvent(rec, actorBase, type, text) {
  rec.seq++;
  rec.events.push({ seq: rec.seq, actor: actorBase || 'system', type, text: String(text || '').slice(0, 300), ts: now() });
  if (rec.events.length > 600) rec.events.splice(0, rec.events.length - 600);
  return rec.seq;
}
function touchClocks(rec, t) {
  if (!rec.clocks) return;
  rec.clocks.w.last = t; rec.clocks.b.last = t;
}
function runningColor(rec) {
  if (!rec.state || rec.state.result || rec.status !== 'active') return null;
  const s = rec.state;
  if (s.mode === 'draw' && s.drawer) return s.drawer;
  return E.turnOf(s.fen);
}
// Settle elapsed time into the running color's clock. Returns false when the
// settle caused a timeout finish.
function settleClocks(rec, t) {
  if (!rec.clocks) return true;
  const rc = runningColor(rec);
  if (!rc || rec.tc.base <= 0) { touchClocks(rec, t); return true; }
  const c = rec.clocks[rc];
  const elapsed = t - (c.last || t);
  if (elapsed > 0) {
    c.ms -= elapsed;
    if (c.ms <= 0) {
      c.ms = 0;
      touchClocks(rec, t);
      finishGame(rec, baseOfColor(rec, otherOf(rc)), 'timeout');
      return false;
    }
  }
  touchClocks(rec, t);
  return true;
}
function initState(rec) {
  const cfg = rec.config;
  let monoDrafts = null;
  if (rec.variant === 'mono') {
    if (cfg.monoDraftMode === 'independent' || cfg.monoDraftMode === 'mirror') return; // drafting phase first
    const d = (E.PRESETS[cfg.presetId] || E.PRESETS.standard).draft;
    monoDrafts = { w: { ...d }, b: { ...d } };
  }
  rec.state = E.createGame(cfg.reverseMode, cryptoRng, undefined, rec.variant, cfg.threeCheck, monoDrafts || undefined, cfg.rushTarget, {
    submode: cfg.progSubmode, passingThrough: cfg.progPassingThrough, captureKing: cfg.progCaptureKing,
  });
  beginPlay(rec);
}
function beginPlay(rec) {
  rec.status = 'active';
  rec.startedAt = now();
  const baseMs = rec.tc.base * 1000;
  rec.clocks = { w: { ms: baseMs, last: rec.startedAt }, b: { ms: baseMs, last: rec.startedAt } };
  const wu = DB.users[rec.seat.w]; const bu = DB.users[rec.seat.b];
  rec.rankedEff = !!(rec.ranked && wu && bu && !wu.isGuest && !bu.isGuest);
  rec.fens = [rec.state.fen];
  addEvent(rec, 'system', 'game_started', 'Game started — ' + rec.variant + ' · ' + rec.tc.label + (rec.rankedEff ? ' · ranked' : ' · unranked'));
}
function tryStart(rec) {
  if (!rec.seat.w || !rec.seat.b) return false;
  if (rec.variant === 'mono' && (rec.config.monoDraftMode === 'independent' || rec.config.monoDraftMode === 'mirror')) {
    rec.status = 'drafting';
    addEvent(rec, 'system', 'drafting', 'Drafting phase — submit your army.');
    return true;
  }
  initState(rec);
  return true;
}
function endReasonFromResult(result) {
  if (!result) return 'finished';
  if (result.via === 'race-finish') return 'race_finish';
  if (result.via === 'king-capture') return 'king_captured';
  if (result.via === 'exposed') return 'exposure_capture';
  if (result.via === 'rush-target') return 'three_check';
  if (result.type === 'queen-capture') return 'queen_captured';
  if (result.type === 'three-check') return 'three_check';
  if (result.type === 'checkmate') return 'checkmate';
  if (result.type === 'stalemate') return 'stalemate';
  if (result.type === 'draw') {
    const r = String(result.reason || '');
    if (r.indexOf('Fifty') >= 0) return 'fifty_move';
    if (r.indexOf('epeat') >= 0) return 'repetition';
    return 'draw';
  }
  return 'finished';
}
function finishFromState(rec) {
  const res = rec.state && rec.state.result;
  if (!res) return;
  let winnerBase = null;
  if (res.winner) winnerBase = baseOfColor(rec, res.winner);
  finishGame(rec, winnerBase, endReasonFromResult(res));
}
function kFactor(r) {
  if (r.games < 30 || r.elo < 2100) return 32;
  if (r.elo <= 2400) return 24;
  return 16;
}
function applyElo(rec, winnerBase) {
  const key = eloKey(rec.variant);
  const wUid = rec.seat.w, bUid = rec.seat.b;
  const rw = ratingOf(wUid, key), rb = ratingOf(bUid, key);
  const scoreW = winnerBase === 'w' ? 1 : winnerBase === 'b' ? 0 : 0.5;
  const expW = 1 / (1 + Math.pow(10, (rb.elo - rw.elo) / 400));
  const dw = Math.round(kFactor(rw) * (scoreW - expW));
  const db = Math.round(kFactor(rb) * ((1 - scoreW) - (1 - expW)));
  rw.elo = Math.max(100, rw.elo + dw); rb.elo = Math.max(100, rb.elo + db);
  rw.games++; rb.games++;
  if (winnerBase === 'w') { rw.wins++; rb.losses++; }
  else if (winnerBase === 'b') { rb.wins++; rw.losses++; }
  else { rw.draws++; rb.draws++; }
  rw.peak = Math.max(rw.peak, rw.elo); rb.peak = Math.max(rb.peak, rb.elo);
  rec.eloDelta = { w: dw, b: db };
}
function finishGame(rec, winnerBase, endReason) {
  if (rec.status === 'finished' || rec.status === 'abandoned') return;
  const wasActive = rec.status === 'active' || rec.status === 'drafting';
  rec.status = 'finished';
  rec.endedAt = now();
  rec.winnerBase = winnerBase || null;
  rec.endReason = endReason || 'finished';
  rec.drawOffer = null;
  rec.choiceKind = null;
  if (rec.state && !rec.state.result) {
    rec.state.result = {
      type: winnerBase ? 'checkmate' : 'draw',
      winner: winnerBase ? controlColor(rec, winnerBase) : undefined,
      reason: endReason === 'resign' ? 'Resignation' : endReason === 'timeout' ? 'Timeout' : endReason === 'draw_agreed' ? 'Draw agreed' : String(endReason),
    };
    rec.state.mode = 'over';
  }
  if (rec.state && rec.state.result) {
    rec.state.result.reason = rec.state.result.reason || endReason;
  }
  if (rec.rankedEff && rec.seat.w && rec.seat.b && wasActive) applyElo(rec, winnerBase);
  const wName = rec.seat.w && DB.users[rec.seat.w] ? DB.users[rec.seat.w].username : 'White';
  const bName = rec.seat.b && DB.users[rec.seat.b] ? DB.users[rec.seat.b].username : 'Black';
  const text = winnerBase ? ((winnerBase === 'w' ? wName : bName) + ' wins — ' + rec.endReason.replace(/_/g, ' ')) : 'Draw — ' + String(rec.endReason).replace(/_/g, ' ');
  rec.resultMeta = { winnerBase: rec.winnerBase, endReason: rec.endReason, text };
  addEvent(rec, 'system', 'game_finished', text);
  // Bound a finished record: keep final position + review fens, drop bulk.
  if (rec.state) {
    rec.state.deck = []; rec.state.discard = rec.state.discard || [];
    if (rec.state.rush) rec.state.rush.positions = {};
    if (rec.state.crazy) rec.state.crazy.positions = {};
    if (rec.state.fog) rec.state.fog.positions = {};
    if (rec.state.prog) rec.state.prog.positions = {};
    if (rec.state.racing) rec.state.racing.positions = {};
  }
  if (rec.fens.length > 220) rec.fens = rec.fens.slice(rec.fens.length - 220);
  if (rec.events.length > 220) rec.events = rec.events.slice(rec.events.length - 220);
  evictFinishedGames();
  publishLobby();
}
function abandonGame(rec) {
  if (rec.status === 'finished' || rec.status === 'abandoned') return;
  rec.status = 'abandoned';
  rec.endedAt = now();
  publishLobby();
}

/* ------------------------------ filtered views ------------------------------ */
function playerMeta(rec, base) {
  const uid = seatUser(rec, base);
  if (!uid) return null;
  const u = DB.users[uid];
  if (!u) return { username: 'Player', elo: 1200, online: false };
  return {
    username: u.username, displayName: u.displayName || u.username,
    avatarColor: u.avatarColor || '#888', country: u.country || '', isGuest: !!u.isGuest,
    elo: ratingOf(uid, eloKey(rec.variant)).elo, online: userOnline(uid),
  };
}
function viewFor(rec, uid) {
  const myBase = baseOfUser(rec, uid);
  if (!myBase) return null;
  const oppBase = otherOf(myBase);
  let s = null;
  let control = myBase;
  let fogExtra = null;
  if (rec.state) {
    control = controlColor(rec, myBase);
    s = JSON.parse(JSON.stringify(rec.state));
    if (s.rush) s.rush.positions = {};
    if (s.crazy) s.crazy.positions = {};
    if (s.fog) s.fog.positions = {};
    if (s.prog) s.prog.positions = {};
    if (s.racing) s.racing.positions = {};
    // Deck secrecy: only the COUNT is public until a card is drawn.
    const dn = s.deck.length;
    s.deck = new Array(dn);
    for (let i = 0; i < dn; i++) s.deck[i] = { id: 'hidden', kind: 'number', value: 0 };
    if (E.isFog(rec.state)) {
      const vis = E.computeVisibility(rec.state, control);
      const parts = E.parseFen(rec.state.fen);
      const grid = parts.grid.map((row) => row.slice());
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const ch = grid[r][c];
          if (!ch) continue;
          const col = ch === ch.toUpperCase() ? 'w' : 'b';
          const sq = 'abcdefgh'[c] + String(8 - r);
          if (col !== control && !vis.has(sq)) grid[r][c] = null;
        }
      }
      s.fen = E.buildFen({ grid, turn: parts.turn, castling: parts.castling, ep: parts.ep, half: parts.half, full: parts.full });
      s.history = (s.history || []).map((h) => (h.color === control ? h : { ply: h.ply, color: h.color, text: 'Opponent moved' }));
      const authHist = rec.state.history || [];
      const lastH = authHist[authHist.length - 1];
      if (s.lastMove && lastH && lastH.color !== control && lastH.to && !vis.has(lastH.to)) s.lastMove = null;
      const ls = rec.fogLastSeen[myBase] || (rec.fogLastSeen[myBase] = {});
      for (const v of E.visibleEnemyPieces(rec.state, control)) ls[v.square] = v.piece;
      Object.keys(ls).forEach((sq) => {
        const f = 'abcdefgh'.indexOf(sq[0]); const r = 8 - Number(sq[1]);
        const ch = grid[r] && grid[r][f];
        if (ch && (ch === ch.toUpperCase() ? 'w' : 'b') === control) delete ls[sq];
      });
      const myTurn = E.turnOf(rec.state.fen) === control && !rec.state.result;
      const legalMoves = myTurn ? E.fogLegalMoves(rec.state).map((m) => ({ from: m.from, to: m.to, promotion: m.promotion, piece: m.piece, captured: m.captured })) : [];
      fogExtra = { visible: Array.from(vis), legalMoves, lastSeen: { ...ls } };
    }
  }
  const result = rec.resultMeta ? {
    ...rec.resultMeta,
    myEloDelta: rec.eloDelta ? rec.eloDelta[myBase] : 0,
    reasonText: rec.state && rec.state.result ? rec.state.result.reason : rec.endReason,
  } : null;
  let viewEvents = rec.events.slice(-60);
  if (s && E.isFog(rec.state)) {
    // Opponent move events carry SAN (destination squares) server-side; for a
    // Fog viewer those must never reveal hidden moves.
    viewEvents = viewEvents.map((ev) => (ev.actor !== myBase && (ev.type === 'move' || ev.type === 'drop_piece') ? { ...ev, text: 'Opponent moved' } : ev));
  }
  return {
    gameId: rec.id, code: rec.code, seq: rec.seq,
    status: rec.status, variant: rec.variant, config: rec.config,
    tc: rec.tc, ranked: rec.ranked, rankedEff: rec.rankedEff, isPublic: rec.isPublic,
    myBase, controlColor: control,
    players: { w: playerMeta(rec, 'w'), b: playerMeta(rec, 'b') },
    opponent: playerMeta(rec, oppBase),
    clocks: rec.clocks ? {
      wMs: rec.clocks.w.ms, bMs: rec.clocks.b.ms,
      running: runningColor(rec), serverNow: now(),
      baseSec: rec.tc.base, incSec: rec.tc.inc,
    } : null,
    drawOfferBy: rec.drawOffer,
    rematchBy: { ...rec.rematch },
    choiceKind: (s && s.mode === 'draw' && s.drawn && s.drawer === control) ? (rec.choiceKind || null) : null,
    drafts: rec.status === 'drafting' ? {
      mode: rec.config.monoDraftMode,
      submitted: { w: !!rec.drafts.w, b: !!rec.drafts.b },
      mineSubmitted: !!rec.drafts[myBase],
    } : null,
    state: s, fog: fogExtra, result,
    events: viewEvents,
    chat: rec.chat.slice(-60),
    fens: rec.status === 'finished' ? rec.fens : [],
    createdAt: rec.createdAt, startedAt: rec.startedAt,
  };
}
function pushSnap(rec) {
  ['w', 'b'].forEach((base) => {
    const uid = seatUser(rec, base);
    if (uid) sendToUser(uid, { t: 'snap', snap: viewFor(rec, uid) });
  });
}
function spreadPresence(uid, onlineNow) {
  Object.values(DB.games).forEach((rec) => {
    if (rec.status !== 'active' && rec.status !== 'drafting' && rec.status !== 'waiting') return;
    const base = baseOfUser(rec, uid);
    if (!base) return;
    const oppUid = seatUser(rec, otherOf(base));
    if (oppUid) sendToUser(oppUid, { t: 'snap', snap: viewFor(rec, oppUid) });
  });
}
function lobbyList() {
  const t = now();
  return Object.values(DB.games)
    .filter((g) => g.status === 'waiting' && g.isPublic && t - g.createdAt < 30 * 60000)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, 60)
    .map((g) => {
      const hostBase = g.seat.w ? 'w' : 'b';
      const host = playerMeta(g, hostBase);
      return {
        gameId: g.id, code: g.code, variant: g.variant, tcLabel: g.tc.label, ranked: g.ranked,
        host: host ? host.username : 'Player', hostElo: host ? host.elo : 1200, createdAt: g.createdAt,
      };
    });
}
function publishLobby() {
  try { pubsub.publish('lobby', JSON.stringify({ t: 'lobby', games: lobbyList() })); } catch (e) {}
}

/* ------------------------------ matchmaking ------------------------------ */
function queueElo(entry) {
  const key = eloKey(entry.variantReq === 'random' ? 'classic' : entry.variantReq);
  return ratingOf(entry.uid, key).elo;
}
function removeFromQueue(uid) {
  DB.queue = DB.queue.filter((e) => e.uid !== uid);
}
function newMatchedGame(u1, u2, variant, tcLabel, ranked) {
  const rec = createGameRecord(u1, { variant, config: {}, tcLabel, ranked, isPublic: false });
  const flip = cryptoRng() < 0.5;
  rec.seat.w = flip ? u1 : u2;
  rec.seat.b = flip ? u2 : u1;
  tryStart(rec);
  return rec;
}
function tryMatchmaking() {
  const made = new Map(); // uid -> gameId made this pass
  const t = now();
  let i = 0;
  while (i < DB.queue.length) {
    const e = DB.queue[i];
    const eu = DB.users[e.uid];
    if (!eu || !userOnline(e.uid)) { DB.queue.splice(i, 1); continue; }
    const windowElo = 100 + Math.min(300, Math.floor((t - e.ts) / 10000) * 50);
    let partnerIdx = -1;
    for (let j = 0; j < DB.queue.length; j++) {
      if (j === i) continue;
      const p = DB.queue[j];
      if (p.uid === e.uid || p.tcLabel !== e.tcLabel || p.ranked !== e.ranked) continue;
      if (!userOnline(p.uid)) continue;
      const compatible = p.variantReq === e.variantReq || p.variantReq === 'random' || e.variantReq === 'random';
      if (!compatible) continue;
      if (Math.abs(queueElo(e) - queueElo(p)) > windowElo) continue;
      partnerIdx = j;
      break;
    }
    if (partnerIdx < 0) { i++; continue; }
    const p = DB.queue[partnerIdx];
    let variant = e.variantReq;
    if (variant === 'random') variant = p.variantReq === 'random' ? VARIANTS[Math.floor(cryptoRng() * VARIANTS.length)] : p.variantReq;
    const rec = newMatchedGame(e.uid, p.uid, variant, e.tcLabel, e.ranked);
    const [hi, lo] = partnerIdx > i ? [partnerIdx, i] : [i, partnerIdx];
    DB.queue.splice(hi, 1);
    DB.queue.splice(lo, 1);
    made.set(e.uid, rec.id);
    made.set(p.uid, rec.id);
    [e.uid, p.uid].forEach((u) => sendToUser(u, { t: 'matched', gameId: rec.id }));
    pushSnap(rec);
    i = 0;
  }
  return made;
}

/* ------------------------------ intents ------------------------------ */
// Award the time increment to `color` once their turn has fully passed
// (running clock moved to the opponent, or the game ended with their move).
function awardIncrement(rec, color) {
  if (!rec.clocks || rec.tc.inc <= 0) return;
  const rc = runningColor(rec);
  if (!rc || rc !== color) rec.clocks[color].ms += rec.tc.inc * 1000;
}
function appendFen(rec) {  if (rec.state) {
    rec.fens.push(rec.state.fen);
    if (rec.fens.length > 400) rec.fens.splice(0, rec.fens.length - 400);
  }
}
function actorText(rec) {
  const h = rec.state && rec.state.history && rec.state.history[rec.state.history.length - 1];
  return h ? h.text : '';
}
function applyIntent(rec, uid, intent) {
  const myBase = baseOfUser(rec, uid);
  if (!myBase) return { ok: false, err: 'You are not a player in this game.' };
  const kind = intent && intent.kind;
  const t = now();

  if (kind === 'resign') {
    if (rec.status === 'waiting') { abandonGame(rec); return { ok: true }; }
    if (rec.status !== 'active' && rec.status !== 'drafting') return { ok: false, err: 'Game is over.' };
    finishGame(rec, otherOf(myBase), 'resign');
    return { ok: true };
  }
  if (kind === 'offerDraw') {
    if (rec.status !== 'active') return { ok: false, err: 'No active game.' };
    if (rec.drawOffer === myBase) return { ok: true };
    rec.drawOffer = myBase;
    addEvent(rec, myBase, 'offer_draw', 'Draw offered');
    return { ok: true };
  }
  if (kind === 'acceptDraw') {
    if (rec.status !== 'active' || rec.drawOffer !== otherOf(myBase)) return { ok: false, err: 'No draw offer to accept.' };
    finishGame(rec, null, 'draw_agreed');
    return { ok: true };
  }
  if (kind === 'declineDraw') {
    if (rec.drawOffer === otherOf(myBase)) rec.drawOffer = null;
    return { ok: true };
  }
  if (kind === 'rematch') {
    if (rec.status !== 'finished') return { ok: false, err: 'Rematch is available after the game ends.' };
    rec.rematch[myBase] = true;
    if (rec.rematch.w && rec.rematch.b) {
      const nr = createGameRecord(rec.seat.b, {
        variant: rec.variant, config: rec.config, tcLabel: rec.tc.label, ranked: rec.ranked, isPublic: false,
      });
      nr.seat.w = rec.seat.b; // colors swapped
      nr.seat.b = rec.seat.w;
      tryStart(nr);
      [nr.seat.w, nr.seat.b].forEach((u) => sendToUser(u, { t: 'matched', gameId: nr.id }));
      pushSnap(nr);
      addEvent(rec, myBase, 'rematch', 'Rematch started');
    }
    return { ok: true };
  }
  if (kind === 'draft') {
    if (rec.status !== 'drafting' || rec.variant !== 'mono') return { ok: false, err: 'Not in a draft.' };
    const mode = rec.config.monoDraftMode;
    if (mode === 'mirror' && myBase !== 'w') return { ok: false, err: 'Waiting for White to submit the shared draft.' };
    const draft = (intent.draft && typeof intent.draft === 'object') ? intent.draft : {};
    const report = E.validateDraft(draft, myBase);
    if (!report.valid) return { ok: false, err: 'Illegal draft: ' + (report.issues || []).join(' ') };
    rec.drafts[myBase] = draft;
    addEvent(rec, myBase, 'draft_pick', 'Draft submitted');
    const bothIn = rec.config.monoDraftMode === 'mirror' ? !!rec.drafts.w : (!!rec.drafts.w && !!rec.drafts.b);
    if (bothIn) {
      const monoDrafts = rec.config.monoDraftMode === 'mirror'
        ? { w: rec.drafts.w, b: E.mirrorDraft(rec.drafts.w) }
        : { w: rec.drafts.w, b: rec.drafts.b };
      rec.state = E.createGame(rec.config.reverseMode, cryptoRng, undefined, 'mono', true, monoDrafts, 10, undefined);
      beginPlay(rec);
    }
    return { ok: true };
  }

  // In-game actions require an active state.
  if (rec.status !== 'active' || !rec.state) return { ok: false, err: 'Game is not active.' };
  const s = rec.state;
  if (s.result) return { ok: false, err: 'Game is over.' };
  const control = controlColor(rec, myBase);

  if (kind === 'move' || kind === 'drop' || kind === 'place') {
    if (!settleClocks(rec, t)) return { ok: false, err: 'Game over — timeout.' };
    const turn = E.turnOf(rec.state.fen);
    if (kind === 'place') {
      if (rec.state.mode !== 'placement' || turn !== control) return { ok: false, err: 'Not your placement turn.' };
      const ns = E.applyPlacement(rec.state, intent.type, intent.square);
      if (!ns) return { ok: false, err: 'Illegal placement.' };
      rec.state = ns;
      addEvent(rec, myBase, 'move', actorText(rec));
    } else if (kind === 'drop') {
      if (rec.state.mode !== 'move' || turn !== control) return { ok: false, err: 'Not your turn.' };
      const ns = E.applyDrop(rec.state, { drop: intent.drop, to: intent.to });
      if (!ns) return { ok: false, err: 'Illegal drop.' };
      rec.state = ns;
      addEvent(rec, myBase, 'drop_piece', actorText(rec));
    } else {
      if (rec.state.mode !== 'move' || turn !== control) return { ok: false, err: 'Not your turn.' };
      const ns = E.applyMove(rec.state, { from: intent.from, to: intent.to, promotion: intent.promotion });
      if (!ns) return { ok: false, err: 'Illegal move.' };
      rec.state = ns;
      addEvent(rec, myBase, 'move', actorText(rec));
    }
    // Increment: awarded when the turn has passed to the opponent (or game ended).
    awardIncrement(rec, control);
    touchClocks(rec, t);
    appendFen(rec);
    if (rec.state.result) finishFromState(rec);
    return { ok: true };
  }

  if (kind === 'draw') {
    if (rec.state.mode !== 'draw' || rec.state.drawn || rec.state.drawer !== control) return { ok: false, err: 'Not your card draw.' };
    if (!settleClocks(rec, t)) return { ok: false, err: 'Game over — timeout.' };
    rec.state = E.drawCard(rec.state, cryptoRng);
    touchClocks(rec, t);
    addEvent(rec, myBase, 'card_draw', 'Card drawn');
    return { ok: true };
  }

  if (kind === 'resolve') {
    if (rec.state.mode !== 'draw' || !rec.state.drawn || rec.state.drawer !== control) return { ok: false, err: 'No card to resolve.' };
    if (!settleClocks(rec, t)) return { ok: false, err: 'Game over — timeout.' };
    const card = rec.state.drawn;
    if (rec.state.drawnNullified) {
      rec.state = E.finishNullified(rec.state);
      rec.choiceKind = null;
      awardIncrement(rec, control);
      touchClocks(rec, t);
      addEvent(rec, myBase, 'card_effect', 'Card nullified by Skip');
      appendFen(rec);
      if (rec.state.result) finishFromState(rec);
      return { ok: true };
    }
    const res = E.resolveCard(rec.state, card, intent.choice || undefined);
    if (res.status === 'needsChoice') {
      rec.choiceKind = res.choice || 'swap';
      touchClocks(rec, t);
      return { ok: true, needsChoice: rec.choiceKind };
    }
    if (res.status === 'invalid') return { ok: false, err: res.message || 'Invalid choice.', needsChoice: rec.choiceKind };
    rec.state = res.state;
    rec.choiceKind = null;
    if (res.status !== 'redraw') awardIncrement(rec, control);
    touchClocks(rec, t);
    addEvent(rec, myBase, 'card_effect', res.message || (res.status === 'redraw' ? 'Redraw' : 'Card resolved'));
    appendFen(rec);
    if (rec.state.result) finishFromState(rec);
    return { ok: true };
  }

  return { ok: false, err: 'Unknown intent.' };
}

/* ------------------------------ RPC plumbing ------------------------------ */
function parseData(data) {
  if (typeof data !== 'string') return {};
  try { return JSON.parse(data); } catch (e) { return {}; }
}
function reply(obj) { return JSON.stringify(obj); }
function authed(conn) {
  const uid = CONN_USER.get(conn.id);
  return uid && DB.users[uid] ? uid : null;
}
function recentGames(uid, limit) {
  const mine = Object.values(DB.games).filter((g) => (g.seat.w === uid || g.seat.b === uid) && g.status === 'finished');
  mine.sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  return mine.slice(0, limit || 15).map((g) => {
    const myBase = g.seat.w === uid ? 'w' : 'b';
    const opp = DB.users[seatUser(g, otherOf(myBase))];
    return {
      gameId: g.id, variant: g.variant, tcLabel: g.tc.label, ranked: g.rankedEff,
      opp: opp ? opp.username : 'Player', winnerBase: g.winnerBase, myBase,
      endReason: g.endReason, endedAt: g.endedAt,
      myEloDelta: g.eloDelta ? g.eloDelta[myBase] : 0,
    };
  });
}
function profileOf(user) {
  const ratings = {};
  const all = DB.ratings[user.id] || {};
  Object.keys(ELO_KEY).forEach((v) => { ratings[ELO_KEY[v]] = all[ELO_KEY[v]] || { elo: 1200, games: 0, wins: 0, losses: 0, draws: 0, peak: 1200 }; });
  return { ...pubUser(user), ratings, recent: recentGames(user.id, 12) };
}

self.rpc = {
  hello({ conn }, data) {
    const a = parseData(data);
    if (a.token && typeof a.token === 'string') {
      const th = toHex(sha256(a.token));
      const sess = DB.tokens[th];
      if (sess && sess.exp > now() && DB.users[sess.uid]) {
        sess.exp = now() + 30 * 86400000;
        bindConn(conn, sess.uid, th);
        saveDB();
        return reply({ ok: true, user: pubUser(DB.users[sess.uid]) });
      }
    }
    return reply({ ok: true, user: null });
  },
  signup({ conn }, data) {
    const a = parseData(data);
    const netKey = 'signup:' + (conn.net ? conn.net[2] : conn.id);
    if (rateLimited(netKey, 600000, 8)) return reply({ ok: false, err: 'Too many sign-up attempts from your network. Try again later.' });
    const username = typeof a.username === 'string' ? a.username.trim() : '';
    const verr = validateUsername(username);
    if (verr) return reply({ ok: false, err: verr });
    if (typeof a.password !== 'string' || a.password.length < 6) return reply({ ok: false, err: 'Password must be at least 6 characters.' });
    const key = username.toLowerCase();
    if (DB.names[key]) return reply({ ok: false, err: 'That username is taken.' });
    if (Object.keys(DB.users).length >= 8000) return reply({ ok: false, err: 'Accounts are full right now.' });
    const uid = crypto.randomUUID();
    const salt = randHex(16);
    const user = {
      id: uid, username, displayName: username, avatarColor: '#E6B450', country: '',
      passSalt: salt, passHash: hashPassword(salt, a.password), isGuest: false,
      createdAt: now(), lastSeenAt: now(),
      prefs: { sound: true, animations: true, colorblind: false, difficulty: 'medium' },
    };
    DB.users[uid] = user;
    DB.names[key] = uid;
    const token = makeSession(conn, uid);
    saveDB();
    return reply({ ok: true, token, user: pubUser(user) });
  },
  login({ conn }, data) {
    const a = parseData(data);
    const username = typeof a.username === 'string' ? a.username.trim() : '';
    const failKey = 'login:' + (conn.net ? conn.net[2] : conn.id) + ':' + username.toLowerCase();
    if (rateLimited(failKey + ':check', 600000, 12)) return reply({ ok: false, err: 'Too many attempts. Wait a few minutes and try again.' });
    const uid = DB.names[username.toLowerCase()];
    const user = uid ? DB.users[uid] : null;
    if (!user || typeof a.password !== 'string' || hashPassword(user.passSalt, a.password) !== user.passHash) {
      return reply({ ok: false, err: 'Invalid username or password.' });
    }
    LOGIN_FAIL.delete(failKey + ':check');
    const token = makeSession(conn, uid);
    saveDB();
    return reply({ ok: true, token, user: pubUser(user) });
  },
  guest({ conn }, data) {
    if (Object.keys(DB.users).length >= 8000) return reply({ ok: false, err: 'Accounts are full right now.' });
    let username = '';
    let tries = 0;
    do { username = 'Guest-' + (1000 + Math.floor(cryptoRng() * 9000)); tries++; } while (DB.names[username.toLowerCase()] && tries < 30);
    if (DB.names[username.toLowerCase()]) return reply({ ok: false, err: 'Could not create a guest name; try again.' });
    const uid = crypto.randomUUID();
    const salt = randHex(16);
    const user = {
      id: uid, username, displayName: username, avatarColor: '#9AA3AD', country: '',
      // Guests have no password: a single fast hash that login can never
      // reproduce (login always runs the iterated hash). upgrade sets one.
      passSalt: salt, passHash: toHex(sha256(salt + ':guest-no-password')), isGuest: true,
      createdAt: now(), lastSeenAt: now(),
      prefs: { sound: true, animations: true, colorblind: false, difficulty: 'medium' },
    };
    DB.users[uid] = user;
    DB.names[username.toLowerCase()] = uid;
    const token = makeSession(conn, uid);
    saveDB();
    return reply({ ok: true, token, user: pubUser(user) });
  },
  upgrade({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Sign in first.' });
    const a = parseData(data);
    const username = typeof a.username === 'string' ? a.username.trim() : '';
    const verr = validateUsername(username);
    if (verr) return reply({ ok: false, err: verr });
    if (typeof a.password !== 'string' || a.password.length < 6) return reply({ ok: false, err: 'Password must be at least 6 characters.' });
    const key = username.toLowerCase();
    const takenBy = DB.names[key];
    if (takenBy && takenBy !== uid) return reply({ ok: false, err: 'That username is taken.' });
    const user = DB.users[uid];
    delete DB.names[user.username.toLowerCase()];
    user.username = username;
    if (!user.displayName || user.displayName.indexOf('Guest-') === 0) user.displayName = username;
    user.passSalt = randHex(16);
    user.passHash = hashPassword(user.passSalt, a.password);
    user.isGuest = false;
    DB.names[key] = uid;
    saveDB();
    return reply({ ok: true, user: pubUser(user) });
  },
  logout({ conn }, data) {
    const th = CONN_TOKEN.get(conn.id);
    if (th) delete DB.tokens[th];
    unbindConn(conn);
    saveDB();
    return reply({ ok: true });
  },
  me({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    return reply({ ok: true, user: pubUser(DB.users[uid]), profile: profileOf(DB.users[uid]) });
  },
  updateProfile({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const user = DB.users[uid];
    if (typeof a.displayName === 'string') user.displayName = cleanText(a.displayName, 30) || user.username;
    if (typeof a.country === 'string') {
      const cc = a.country.trim().toUpperCase();
      user.country = /^[A-Z]{2}$/.test(cc) ? cc : '';
    }
    if (typeof a.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.avatarColor)) user.avatarColor = a.avatarColor;
    if (a.prefs && typeof a.prefs === 'object') {
      const p = user.prefs || (user.prefs = {});
      if (typeof a.prefs.sound === 'boolean') p.sound = a.prefs.sound;
      if (typeof a.prefs.animations === 'boolean') p.animations = a.prefs.animations;
      if (typeof a.prefs.colorblind === 'boolean') p.colorblind = a.prefs.colorblind;
      if (['easy', 'medium', 'advanced', 'super', 'ultimate'].indexOf(a.prefs.difficulty) >= 0) p.difficulty = a.prefs.difficulty;
      if (typeof a.prefs.boardTheme === 'string') p.boardTheme = cleanText(a.prefs.boardTheme, 20);
    }
    saveDB();
    return reply({ ok: true, user: pubUser(user) });
  },
  createRoom({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Sign in or continue as guest to play online.' });
    if (rateLimited('room:' + uid, 60000, 10)) return reply({ ok: false, err: 'Too many rooms. Wait a moment.' });
    const a = parseData(data);
    const variant = VARIANTS.indexOf(a.variant) >= 0 ? a.variant : 'classic';
    const tc = parseTC(a.tcLabel);
    if (!tc) return reply({ ok: false, err: 'Bad time control.' });
    const user = DB.users[uid];
    const ranked = !!a.ranked && !user.isGuest;
    const rec = createGameRecord(uid, { variant, config: a.config, tcLabel: tc.label, ranked, isPublic: a.isPublic !== false });
    const pref = a.color === 'b' ? 'b' : a.color === 'w' ? 'w' : (cryptoRng() < 0.5 ? 'w' : 'b');
    rec.seat[pref] = uid;
    saveDB();
    publishLobby();
    return reply({ ok: true, gameId: rec.id, code: rec.code });
  },
  joinRoom({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Sign in or continue as guest to play online.' });
    const a = parseData(data);
    const code = typeof a.code === 'string' ? a.code.trim().toUpperCase() : '';
    const rec = Object.values(DB.games).find((g) => g.code === code && g.status === 'waiting');
    if (!rec) return reply({ ok: false, err: 'No waiting room with that code.' });
    if (baseOfUser(rec, uid)) return reply({ ok: true, gameId: rec.id });
    if (rec.seat.w && rec.seat.b) return reply({ ok: false, err: 'That room is full.' });
    rec.seat.w = rec.seat.w || uid;
    rec.seat.b = rec.seat.b || uid;
    if (rec.seat.w === uid && rec.seat.b === uid) return reply({ ok: false, err: 'You cannot play against yourself.' });
    const started = tryStart(rec);
    saveDB();
    publishLobby();
    if (started) {
      [rec.seat.w, rec.seat.b].forEach((u) => sendToUser(u, { t: 'matched', gameId: rec.id }));
      pushSnap(rec);
    }
    return reply({ ok: true, gameId: rec.id });
  },
  cancelRoom({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const rec = DB.games[a.gameId];
    if (!rec || rec.createdBy !== uid) return reply({ ok: false, err: 'Room not found.' });
    if (rec.status !== 'waiting') return reply({ ok: false, err: 'Room already started.' });
    abandonGame(rec);
    saveDB();
    return reply({ ok: true });
  },
  quickMatch({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Sign in or continue as guest to play online.' });
    const a = parseData(data);
    const variantReq = (a.variant === 'random' || VARIANTS.indexOf(a.variant) >= 0) ? a.variant : 'classic';
    const tc = parseTC(a.tcLabel);
    if (!tc) return reply({ ok: false, err: 'Bad time control.' });
    const user = DB.users[uid];
    if (a.ranked && user.isGuest) return reply({ ok: false, err: 'Guests play unranked online. Create a free account (top-right) to play ranked.' });
    removeFromQueue(uid);
    DB.queue.push({ uid, variantReq, tcLabel: tc.label, ranked: !!a.ranked, ts: now() });
    const made = tryMatchmaking();
    saveDB();
    return reply({ ok: true, queued: !made.has(uid), gameId: made.get(uid) || null });
  },
  cancelQueue({ conn }, data) {
    const uid = authed(conn);
    if (uid) removeFromQueue(uid);
    saveDB();
    return reply({ ok: true });
  },
  getLobby({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    return reply({
      ok: true, games: lobbyList(),
      onlineCount: USER_CONNS.size,
      queued: DB.queue.some((e) => e.uid === uid),
    });
  },
  leaderboard({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const key = ELO_KEY[a.variant] || 'check_and_draw';
    const rows = Object.values(DB.users)
      .map((u) => ({ username: u.username, country: u.country || '', isGuest: !!u.isGuest, r: DB.ratings[u.id] && DB.ratings[u.id][key] }))
      .filter((x) => x.r && x.r.games > 0)
      .sort((x, y) => y.r.elo - x.r.elo || y.r.games - x.r.games)
      .slice(0, 100)
      .map((x) => ({ username: x.username, country: x.country, elo: x.r.elo, games: x.r.games, wins: x.r.wins, losses: x.r.losses, draws: x.r.draws, peak: x.r.peak }));
    return reply({ ok: true, rows });
  },
  getGame({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const rec = DB.games[a.gameId];
    if (!rec) return reply({ ok: false, err: 'Game not found.' });
    const snap = viewFor(rec, uid);
    if (!snap) return reply({ ok: false, err: 'You are not a player in this game.' });
    try { conn.subscribe('game:' + rec.id); } catch (e) {}
    saveDB();
    return reply({ ok: true, snap });
  },
  myActive({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const mine = Object.values(DB.games).filter((g) => baseOfUser(g, uid) && (g.status === 'active' || g.status === 'drafting' || g.status === 'waiting'));
    mine.sort((a, b) => (b.startedAt || b.createdAt) - (a.startedAt || a.createdAt));
    if (!mine.length) return reply({ ok: true, gameId: null });
    return reply({ ok: true, gameId: mine[0].id, snap: viewFor(mine[0], uid) });
  },
  intent({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const rec = DB.games[a.gameId];
    if (!rec) return reply({ ok: false, err: 'Game not found.' });
    const cid = typeof a.cid === 'string' ? a.cid.slice(0, 80) : '';
    if (cid && rec.cids[cid] !== undefined) return reply({ ok: true, dup: true, seq: rec.cids[cid] });
    let res;
    try { res = applyIntent(rec, uid, a.intent || {}); }
    catch (e) { return reply({ ok: false, err: 'That action was rejected by the server.' }); }
    if (res.ok && cid) {
      rec.cids[cid] = rec.seq;
      const keys = Object.keys(rec.cids);
      if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete rec.cids[k]);
    }
    saveDB();
    pushSnap(rec);
    return reply({ ok: !!res.ok, err: res.err || null, needsChoice: res.needsChoice || null, seq: rec.seq });
  },
  chat({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const rec = DB.games[a.gameId];
    if (!rec || !baseOfUser(rec, uid)) return reply({ ok: false, err: 'No such game.' });
    const last = CHAT_LAST.get(uid) || 0;
    if (now() - last < 700) return reply({ ok: false, err: 'Slow down a little.' });
    let text = cleanText(a.text, 200);
    if (!text) return reply({ ok: false, err: 'Empty message.' });
    if (EMOTES.indexOf(text) < 0 && hasBadWord(text)) text = '•••';
    CHAT_LAST.set(uid, now());
    const user = DB.users[uid];
    rec.chat.push({ byBase: baseOfUser(rec, uid), username: user.username, text, ts: now() });
    if (rec.chat.length > 120) rec.chat.splice(0, rec.chat.length - 120);
    saveDB();
    pushSnap(rec);
    return reply({ ok: true });
  },
  profile({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    const a = parseData(data);
    const name = typeof a.username === 'string' ? a.username.trim() : '';
    const targetId = DB.names[name.toLowerCase()];
    const target = targetId ? DB.users[targetId] : null;
    if (!target) return reply({ ok: false, err: 'Player not found.' });
    return reply({ ok: true, profile: profileOf(target) });
  },
  myHistory({ conn }, data) {
    const uid = authed(conn);
    if (!uid) return reply({ ok: false, err: 'Not signed in.' });
    return reply({ ok: true, profile: profileOf(DB.users[uid]) });
  },
};

self.onopen = ({ conn }) => {
  CONN_BY_ID.set(conn.id, conn);
};
self.onclose = ({ conn }) => {
  unbindConn(conn);
  pruneTokens();
  saveDB();
};
self.ontick = () => {
  const t = now();
  let changed = false;
  // Matchmaking + queue expiry
  const made = tryMatchmaking();
  if (made.size) changed = true;
  DB.queue = DB.queue.filter((e) => {
    if (t - e.ts > 5 * 60000) {
      sendToUser(e.uid, { t: 'queueTimeout' });
      changed = true;
      return false;
    }
    return true;
  });
  // Waiting rooms expire after 30 minutes; unfinished games with clocks settle.
  Object.values(DB.games).forEach((rec) => {
    if (rec.status === 'waiting' && t - rec.createdAt > 30 * 60000) { abandonGame(rec); changed = true; }
    if (rec.status === 'active') {
      const before = rec.status;
      settleClocks(rec, t);
      if (rec.status !== before) { changed = true; pushSnap(rec); }
      else if (rec.clocks) { rec.clocks.w.last = t; rec.clocks.b.last = t; }
    }
  });
  pruneTokens();
  if (changed) saveDB();
};
