// Online client for the server-plugin harness (see src/server/harness.js).
// One lazily-created socket per page; RPC calls are JSON {ok,...} envelopes.
// The session token identifies the game account across reloads/devices
// (stored in localStorage). All authority lives on the server: this client
// only sends intents and renders the per-player filtered snapshots it gets.
import type { Color, GameState, PT, Variant } from '../engine/types';

export interface OnlinePrefs {
  sound?: boolean;
  animations?: boolean;
  colorblind?: boolean;
  difficulty?: string;
  boardTheme?: string;
}
export interface OnlineUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  country: string;
  isGuest: boolean;
  createdAt: number;
  prefs: OnlinePrefs;
}
export interface RatingRow {
  elo: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  peak: number;
}
export interface PlayerMeta {
  username: string;
  displayName?: string;
  avatarColor?: string;
  country?: string;
  isGuest?: boolean;
  elo: number;
  online: boolean;
}
export interface FogPayload {
  visible: string[];
  legalMoves: { from: string; to: string; promotion?: PT; piece: PT; captured?: PT }[];
  lastSeen: Record<string, PT>;
}
export interface Snap {
  gameId: string;
  code: string;
  seq: number;
  status: 'waiting' | 'drafting' | 'active' | 'finished' | 'abandoned';
  variant: Variant;
  config: Record<string, unknown>;
  tc: { base: number; inc: number; label: string };
  ranked: boolean;
  rankedEff: boolean;
  isPublic: boolean;
  myBase: Color;
  controlColor: Color;
  players: { w: PlayerMeta | null; b: PlayerMeta | null };
  opponent: PlayerMeta | null;
  clocks: { wMs: number; bMs: number; running: Color | null; serverNow: number; baseSec: number; incSec: number } | null;
  drawOfferBy: Color | null;
  rematchBy: { w: boolean; b: boolean };
  choiceKind: 'pieceType' | 'squareColor' | 'swap' | null;
  drafts: { mode: string; submitted: { w: boolean; b: boolean }; mineSubmitted: boolean } | null;
  state: GameState | null;
  fog: FogPayload | null;
  result: { winnerBase: Color | null; endReason: string; text: string; myEloDelta: number; reasonText: string } | null;
  events: { seq: number; actor: string; type: string; text: string; ts: number }[];
  chat: { byBase: Color; username: string; text: string; ts: number }[];
  fens: string[];
  createdAt: number;
  startedAt: number;
}
export interface RpcResult {
  ok: boolean;
  err?: string | null;
  token?: string;
  user?: OnlineUser | null;
  [key: string]: unknown;
}

type Listener = (ev: Record<string, unknown> & { t: string }) => void;

const TOKEN_KEY = 'checkdraw.online.token.v1';
const USER_KEY = 'checkdraw.online.user.v1';

function lsGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function lsSet(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch { /* storage unavailable (private mode): session lasts this page */ }
}

class OnlineClient {
  user: OnlineUser | null = null;
  private token: string | null = null;
  private socket: any = null;
  private connecting: Promise<boolean> | null = null;
  private listeners = new Set<Listener>();
  private intentional = false;
  private attempt = 0;
  private reconnectTimer: number | null = null;

  constructor() {
    this.token = lsGet(TOKEN_KEY);
    const cached = lsGet(USER_KEY);
    if (cached) {
      try { this.user = JSON.parse(cached) as OnlineUser; } catch { this.user = null; }
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  private emit(ev: Record<string, unknown> & { t: string }) {
    this.listeners.forEach((fn) => {
      try { fn(ev); } catch { /* listener errors must not kill the socket */ }
    });
  }
  get authed(): boolean { return !!this.user; }

  private rootObj(): any {
    return (globalThis as unknown as { root?: any }).root ?? null;
  }
  get available(): boolean {
    return typeof this.rootObj()?.createServerSocket === 'function';
  }

  /** Ensure the socket is open and the session (if any) is bound server-side. */
  ensureSocket(): Promise<boolean> {
    if (this.socket && this.socket.readyState === 1) return Promise.resolve(true);
    if (this.connecting) return this.connecting;
    if (!this.available) return Promise.resolve(false);
    this.intentional = false;
    this.connecting = this.openSocket().finally(() => { this.connecting = null; });
    return this.connecting;
  }

  private async openSocket(): Promise<boolean> {
    const root = this.rootObj();
    let sock: any;
    try {
      sock = root.createServerSocket();
    } catch {
      return false;
    }
    this.socket = sock;
    sock.addEventListener('message', (ev: MessageEvent) => {
      if (this.socket !== sock) return;
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg && typeof msg === 'object' && typeof msg.t === 'string') this.emit(msg);
      } catch { /* non-JSON frames ignored */ }
    });
    sock.addEventListener('close', (ev: CloseEvent) => {
      if (this.socket !== sock) return;
      this.socket = null;
      this.emit({ t: 'connlost', code: ev.code });
      // 4403 = platform refusal (embedded off perchance.org): permanent.
      if (!this.intentional && ev.code !== 4403 && this.token) this.scheduleReconnect();
    });
    try {
      if (sock.opened && typeof sock.opened.then === 'function') await sock.opened;
      else await new Promise<void>((resolve, reject) => {
        const onOpen = () => { cleanup(); resolve(); };
        const onErr = () => { cleanup(); reject(new Error('socket error')); };
        const cleanup = () => {
          sock.removeEventListener('open', onOpen);
          sock.removeEventListener('error', onErr);
        };
        sock.addEventListener('open', onOpen);
        sock.addEventListener('error', onErr);
      });
    } catch {
      if (this.socket === sock) this.socket = null;
      return false;
    }
    this.attempt = 0;
    if (this.token) {
      const res = await this.rawCall('hello', { token: this.token });
      if (res?.ok && res.user) {
        this.setUser(res.user as OnlineUser);
      } else if (res?.ok) {
        // Token no longer valid: drop it so we do not loop on it.
        this.token = null;
        lsSet(TOKEN_KEY, null);
        this.user = null;
        lsSet(USER_KEY, null);
      }
      this.emit({ t: 'reconnected' });
    }
    return true;
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(15000, 1000 * Math.pow(2, this.attempt)) + Math.random() * 500;
    this.attempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureSocket();
    }, delay);
  }

  private async rawCall(method: string, args: unknown): Promise<RpcResult | null> {
    const sock = this.socket;
    if (!sock || sock.readyState !== 1 || !sock.rpc?.[method]) return null;
    try {
      const reply = await sock.rpc[method](JSON.stringify(args ?? {}));
      const parsed = typeof reply === 'string' ? JSON.parse(reply) : reply;
      return (parsed ?? { ok: false }) as RpcResult;
    } catch {
      return null;
    }
  }

  async call(method: string, args?: unknown): Promise<RpcResult> {
    const ready = await this.ensureSocket();
    if (!ready) return { ok: false, err: 'Online play is unavailable right now (no server connection). Play vs AI still works offline.' };
    const res = await this.rawCall(method, args);
    if (res === null) return { ok: false, err: 'Connection lost — reconnecting. Your game clock keeps running; refresh this view in a moment.' };
    return res;
  }

  private setUser(u: OnlineUser | null) {
    this.user = u;
    lsSet(USER_KEY, u ? JSON.stringify(u) : null);
    this.emit({ t: 'user', user: u });
  }
  private adoptSession(res: RpcResult): RpcResult {
    if (res.ok) {
      if (typeof res.token === 'string') {
        this.token = res.token;
        lsSet(TOKEN_KEY, res.token);
      }
      if (res.user) this.setUser(res.user as OnlineUser);
    }
    return res;
  }

  async signup(username: string, password: string): Promise<RpcResult> {
    return this.adoptSession(await this.call('signup', { username, password }));
  }
  async login(username: string, password: string): Promise<RpcResult> {
    return this.adoptSession(await this.call('login', { username, password }));
  }
  async guest(): Promise<RpcResult> {
    return this.adoptSession(await this.call('guest', {}));
  }
  async upgrade(username: string, password: string): Promise<RpcResult> {
    const res = await this.call('upgrade', { username, password });
    if (res.ok && res.user) this.setUser(res.user as OnlineUser);
    return res;
  }
  async updateProfile(args: Record<string, unknown>): Promise<RpcResult> {
    const res = await this.call('updateProfile', args);
    if (res.ok && res.user) this.setUser(res.user as OnlineUser);
    return res;
  }
  async logout(): Promise<void> {
    try { await this.rawCall('logout', {}); } catch { /* best effort */ }
    this.token = null;
    lsSet(TOKEN_KEY, null);
    this.intentional = true;
    if (this.reconnectTimer !== null) { window.clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    try { this.socket?.close(1000); } catch { /* already closed */ }
    this.socket = null;
    this.setUser(null);
  }

  async intent(gameId: string, intent: Record<string, unknown>): Promise<RpcResult> {
    const cid = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
      ? crypto.randomUUID()
      : `c-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    return this.call('intent', { gameId, cid, intent });
  }
}

export const onlineClient = new OnlineClient();

export function roomShareLink(code: string): string {
  const name = (window as unknown as { generatorName?: string }).generatorName;
  const base = name ? `https://perchance.org/${name}` : window.location.href.split('#')[0];
  return `${base}#room=${code}`;
}

export const TIME_CONTROLS: { label: string; group: string }[] = [
  { label: '1+0', group: 'Bullet' },
  { label: '2+1', group: 'Bullet' },
  { label: '3+2', group: 'Blitz' },
  { label: '5+0', group: 'Blitz' },
  { label: '5+3', group: 'Blitz' },
  { label: '10+0', group: 'Rapid' },
  { label: '10+5', group: 'Rapid' },
  { label: '15+10', group: 'Rapid' },
  { label: '30+0', group: 'Classical' },
  { label: '∞', group: 'Casual' },
];

export const VARIANT_NAMES: Record<string, string> = {
  classic: 'Check & Draw',
  royal: 'Royal Queen',
  mono: 'Mono-Army',
  rush: 'Three-Check',
  crazyhouse: 'Crazyhouse',
  fog: 'Fog of War',
  progressive: 'Progressive / Marseillais',
  racing: 'Racing Kings',
};
