// Online lobby: game accounts (sign up / sign in / guest + upgrade), Quick
// Match matchmaking, private rooms with shareable codes, open lobbies,
// per-variant leaderboards, and profile / match-history / settings.
// All authority (accounts, Elo, matchmaking) lives in the server harness;
// this screen only sends RPCs and renders replies.
import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { onlineClient, roomShareLink, TIME_CONTROLS, VARIANT_NAMES } from './onlineClient';
import type { OnlinePrefs, OnlineUser, RatingRow, Snap } from './onlineClient';
import { pieceSrc } from './pieces';
import { play } from './sound';
import type { Color, PT } from '../engine/types';

type Tab = 'quick' | 'private' | 'lobbies' | 'leaderboard' | 'profile';
const TAB_LABELS: Record<Tab, string> = {
  quick: 'Quick Match', private: 'Private Room', lobbies: 'Open Lobbies', leaderboard: 'Leaderboard', profile: 'Profile',
};

interface LobbyRow {
  gameId: string; code: string; variant: string; tcLabel: string; ranked: boolean;
  host: string; hostElo: number; createdAt: number;
}
interface LbRow {
  username: string; country: string; elo: number; games: number; wins: number; losses: number; draws: number; peak: number;
}
interface RecentGame {
  gameId: string; variant: string; tcLabel: string; ranked: boolean; opp: string;
  winnerBase: 'w' | 'b' | null; myBase: 'w' | 'b'; endReason: string; endedAt: number; myEloDelta: number;
}
interface ProfileData {
  username: string; displayName: string; country: string; avatarColor: string; isGuest: boolean;
  createdAt: number; prefs: OnlinePrefs;
  ratings: Record<string, RatingRow>;
  recent: RecentGame[];
}

const VARIANT_IDS = ['classic', 'royal', 'mono', 'rush', 'crazyhouse', 'fog', 'progressive', 'racing'];
const ELO_KEY_FOR: Record<string, string> = {
  classic: 'check_and_draw', royal: 'royal_queen', mono: 'mono_army', rush: 'three_check',
  crazyhouse: 'crazyhouse', fog: 'fog_of_war', progressive: 'progressive_marseillais', racing: 'racing_kings',
};
const AVATAR_COLORS = ['#E6B450', '#F2C14E', '#C97B4A', '#E4572E', '#9B6DD6', '#5DA9A7', '#7FB069', '#4A90D9', '#D94F70', '#9AA3AD'];

// --- auth helpers (client-side mirrors of the server signup rules; the
// server remains authoritative and still rejects invalid names/passwords) ---
function usernameCheck(raw: string): { ok: boolean; msg: string } {
  const name = raw.trim();
  if (!name) return { ok: false, msg: '' };
  if (name.length < 3) return { ok: false, msg: 'Username needs at least 3 characters.' };
  if (name.length > 20) return { ok: false, msg: 'Username is limited to 20 characters.' };
  if (!/^[A-Za-z0-9_ -]+$/.test(name)) return { ok: false, msg: 'Use letters, numbers, underscore or hyphen.' };
  return { ok: true, msg: '' };
}
function passwordScore(p: string): number {
  if (!p) return 0;
  let s = p.length >= 6 ? 1 : 0;
  if (p.length >= 10) s += 1;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s += 1;
  if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s += 1;
  return Math.max(1, Math.min(4, s));
}
const TICKER_ITEMS = [
  'Ranked Lobby • 5+3 Blitz • Check & Draw',
  'Private Room • Racing Kings',
  'Fog of War • Unranked',
  'Quick Match • Royal Queen • 3+2',
  'Open Lobby • Three-Check Rush • 5+0',
];
const ARENA_BADGES = [
  { icon: '♛', label: 'Royal Queen', x: 4, y: 10 },
  { icon: '🌫️', label: 'Fog of War', x: 80, y: 6 },
  { icon: '🏁', label: 'Racing Kings', x: 84, y: 76 },
  { icon: '●●●', label: 'Three-Check', x: 0, y: 80 },
];
const ARENA_PIECES: { sq: number; c: Color; t: PT }[] = [
  { sq: 0, c: 'b', t: 'r' }, { sq: 2, c: 'b', t: 'b' }, { sq: 3, c: 'b', t: 'q' }, { sq: 4, c: 'b', t: 'k' }, { sq: 5, c: 'b', t: 'b' }, { sq: 6, c: 'b', t: 'n' },
  { sq: 11, c: 'b', t: 'p' }, { sq: 12, c: 'b', t: 'p' }, { sq: 13, c: 'b', t: 'p' }, { sq: 19, c: 'b', t: 'p' }, { sq: 27, c: 'b', t: 'n' },
  { sq: 36, c: 'w', t: 'n' }, { sq: 44, c: 'w', t: 'p' }, { sq: 51, c: 'w', t: 'p' }, { sq: 52, c: 'w', t: 'p' }, { sq: 53, c: 'w', t: 'p' }, { sq: 59, c: 'w', t: 'q' },
  { sq: 60, c: 'w', t: 'k' }, { sq: 61, c: 'w', t: 'b' }, { sq: 62, c: 'w', t: 'n' }, { sq: 63, c: 'w', t: 'r' },
];
const SUGGESTED_HANDLES = ['knight_rider42', 'queen_slayer7', 'gambit_ghost', 'rook_runner', 'brass_bishop'];
// No OAuth providers are configured on this platform (accounts are
// username+password game accounts); the provider row renders only when
// this list is non-empty.
const OAUTH_PROVIDERS: string[] = [];

function fmtDate(ts: number): string {
  try { return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  catch { return ''; }
}
function winRate(r: RatingRow): string {
  if (!r.games) return '—';
  return Math.round((r.wins / r.games) * 100) + '%';
}

export default function OnlineLobby({
  onEnterGame,
  onBack,
  applyPrefs,
  initialCode,
}: {
  onEnterGame: (gameId: string, snap?: Snap | null) => void;
  onBack: () => void;
  applyPrefs: (p: OnlinePrefs) => void;
  initialCode?: string | null;
}) {
  const [user, setUser] = useState<OnlineUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [tab, setTab] = useState<Tab>('quick');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [available] = useState(() => onlineClient.available);
  const [navDir, setNavDir] = useState<'fwd' | 'back'>('fwd');
  const [lobbyFilter, setLobbyFilter] = useState<string>('all');

  // auth form
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [authName, setAuthName] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [tickerIdx, setTickerIdx] = useState(0);
  const [suggestedHandle] = useState(() => SUGGESTED_HANDLES[Math.floor(Math.random() * SUGGESTED_HANDLES.length)]);
  const [authAnimOn] = useState(() => {
    try {
      const s = (JSON.parse(localStorage.getItem('checkdraw.save.v1') ?? 'null') as { settings?: { animations?: boolean } } | null)?.settings;
      if (s?.animations === false) return false;
    } catch { /* default on */ }
    return !(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  // quick match
  const [qVariant, setQVariant] = useState<string>('classic');
  const [qTc, setQTc] = useState('3+2');
  const [qRanked, setQRanked] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchSecs, setSearchSecs] = useState(0);

  // private room
  const [pVariant, setPVariant] = useState('classic');
  const [pColor, setPColor] = useState<'w' | 'b' | 'random'>('random');
  const [pTc, setPTc] = useState('5+0');
  const [pRanked, setPRanked] = useState(false);
  const [pPublic, setPPublic] = useState(true);
  const [reverseMode, setReverseMode] = useState<'rotate' | 'extra'>('rotate');
  const [threeCheck, setThreeCheck] = useState(true);
  const [rushTarget, setRushTarget] = useState(10);
  const [progSubmode, setProgSubmode] = useState<'marseillais' | 'progressive'>('marseillais');
  const [monoDraftMode, setMonoDraftMode] = useState<'independent' | 'mirror' | 'preset'>('independent');
  const [presetId, setPresetId] = useState('standard');
  const [createdRoom, setCreatedRoom] = useState<{ code: string; gameId: string } | null>(null);
  const [joinCode, setJoinCode] = useState(initialCode ?? '');
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);

  // lobbies / leaderboard / profile
  const [lobbies, setLobbies] = useState<LobbyRow[]>([]);
  const [lbVariant, setLbVariant] = useState('classic');
  const [lbRows, setLbRows] = useState<LbRow[]>([]);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [viewProfile, setViewProfile] = useState<ProfileData | null>(null);
  const [resume, setResume] = useState<{ gameId: string; snap: Snap } | null>(null);
  const [onlineCount, setOnlineCount] = useState<number | null>(null);

  // settings form
  const [displayName, setDisplayName] = useState('');
  const [country, setCountry] = useState('');
  const [avatarColor, setAvatarColor] = useState('#E6B450');
  const [prefSound, setPrefSound] = useState(true);
  const [prefAnim, setPrefAnim] = useState(true);
  const [prefCb, setPrefCb] = useState(false);
  const [prefDiff, setPrefDiff] = useState('medium');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [upName, setUpName] = useState('');
  const [upPass, setUpPass] = useState('');
  const [upErr, setUpErr] = useState<string | null>(null);

  const userRef = useRef(user);
  userRef.current = user;
  const tabHistRef = useRef<Tab[]>([]);
  const scrollPosRef = useRef<Partial<Record<Tab, number>>>({});
  const settingsAnchorRef = useRef<HTMLDivElement | null>(null);
  // While a sign-in/up/guest attempt is in flight, the socket's 'user' event
  // is captured instead of switching screens instantly, so the success
  // toast + ring pulse can actually be seen before entering the lobby.
  const authInFlightRef = useRef(false);
  const pendingAuthUserRef = useRef<OnlineUser | null>(null);

  const loadResume = useCallback(async () => {
    const res = await onlineClient.call('myActive', {});
    if (res.ok && res.gameId && res.snap) setResume({ gameId: String(res.gameId), snap: res.snap as unknown as Snap });
    else setResume(null);
  }, []);
  const loadLobby = useCallback(async () => {
    const res = await onlineClient.call('getLobby', {});
    if (res.ok) {
      setLobbies((res.games as LobbyRow[]) ?? []);
      if (typeof res.onlineCount === 'number') setOnlineCount(res.onlineCount);
    }
  }, []);
  const loadMe = useCallback(async () => {
    const res = await onlineClient.call('me', {});
    if (res.ok && res.profile) {
      const p = res.profile as ProfileData;
      setProfile(p);
      setDisplayName(p.displayName ?? p.username);
      setCountry(p.country ?? '');
      setAvatarColor(p.avatarColor ?? '#E6B450');
      setPrefSound(p.prefs?.sound ?? true);
      setPrefAnim(p.prefs?.animations ?? true);
      setPrefCb(p.prefs?.colorblind ?? false);
      setPrefDiff(p.prefs?.difficulty ?? 'medium');
    }
  }, []);
  const loadLeaderboard = useCallback(async (variant: string) => {
    const res = await onlineClient.call('leaderboard', { variant });
    if (res.ok) setLbRows((res.rows as LbRow[]) ?? []);
  }, []);

  const onAuthed = useCallback((u: OnlineUser | null) => {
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

  useEffect(() => {
    const unsub = onlineClient.subscribe((ev) => {
      if (ev.t === 'user') {
        const u = (ev.user as OnlineUser | null) ?? null;
        if (authInFlightRef.current && u) pendingAuthUserRef.current = u;
        else onAuthed(u);
      }
      else if (ev.t === 'matched' && typeof ev.gameId === 'string') {
        setSearching(false);
        setCreatedRoom(null);
        onEnterGame(ev.gameId);
      } else if (ev.t === 'lobby') {
        setLobbies((ev.games as LobbyRow[]) ?? []);
      } else if (ev.t === 'queueTimeout') {
        setSearching(false);
        setNotice('No opponent found in time. Try a different time control, or play vs AI from the main menu.');
      } else if (ev.t === 'reconnected') {
        if (userRef.current) { void loadLobby(); void loadResume(); }
      }
    });
    void (async () => {
      const ready = await onlineClient.ensureSocket();
      if (ready && onlineClient.user) onAuthed(onlineClient.user);
      else setUser(null);
      setSessionChecked(true);
    })();
    if (initialCode) setTab('private');
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!searching) return;
    const id = window.setInterval(() => setSearchSecs((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [searching]);

  // Ambient arena ticker (decorative; cycles lobby-style status lines).
  useEffect(() => {
    if (!authAnimOn) return;
    const id = window.setInterval(() => setTickerIdx((i) => i + 1), 3500);
    return () => window.clearInterval(id);
  }, [authAnimOn]);

  // Esc closes the account & privacy info popover.
  useEffect(() => {
    if (!infoOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setInfoOpen(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [infoOpen]);

  // Returning to the auth screen (sign-out) clears any stale success state.
  useEffect(() => {
    if (!user) {
      setAuthSuccess(null);
      setShaking(false);
    }
  }, [user]);

  // Poll a created (waiting) room so we navigate in when the opponent joins,
  // even if the matched event raced us.
  useEffect(() => {
    if (!createdRoom) return;
    const id = window.setInterval(async () => {
      const res = await onlineClient.call('getGame', { gameId: createdRoom.gameId });
      if (res.ok && res.snap) {
        const snap = res.snap as unknown as Snap;
        if (snap.status !== 'waiting') {
          setCreatedRoom(null);
          onEnterGame(createdRoom.gameId, snap);
        }
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [createdRoom, onEnterGame]);

  useEffect(() => {
    if (tab === 'lobbies' && user) void loadLobby();
    if (tab === 'leaderboard' && user) void loadLeaderboard(lbVariant);
    if (tab === 'profile' && user) void loadMe();
  }, [tab, lbVariant, user, loadLobby, loadLeaderboard, loadMe]);

  const switchAuthMode = (m: 'signup' | 'signin') => {
    if (m === authMode) return;
    play('turn');
    setAuthMode(m);
    setAuthErr(null);
  };
  const finishAuth = (u: OnlineUser, msg: string) => {
    play('chime');
    setAuthSuccess(msg);
    const enter = () => {
      authInFlightRef.current = false;
      onAuthed(pendingAuthUserRef.current ?? u);
      pendingAuthUserRef.current = null;
    };
    if (authAnimOn) window.setTimeout(enter, 620);
    else enter();
  };
  const authMissing = (): string => {
    const name = authName.trim();
    if (!name) return 'Enter a username to continue.';
    if (authMode === 'signup' && !usernameCheck(name).ok) return usernameCheck(name).msg;
    if (authMode === 'signup' && authPass.length < 6) return 'Password needs at least 6 characters.';
    if (!authPass) return 'Enter your password to continue.';
    return '';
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
    const res = authMode === 'signup' ? await onlineClient.signup(authName.trim(), authPass) : await onlineClient.login(authName.trim(), authPass);
    setAuthBusy(false);
    if (res.ok && res.user) {
      const u = res.user as OnlineUser;
      finishAuth(u, authMode === 'signup' ? 'Welcome, ' + u.username : 'Welcome back, ' + u.username);
    } else {
      authInFlightRef.current = false;
      setAuthErr(res.err ?? 'Could not sign in.');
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
    if (res.ok && res.user) finishAuth(res.user as OnlineUser, 'Guest Pass Active');
    else {
      authInFlightRef.current = false;
      setAuthErr(res.err ?? 'Could not start a guest session.');
      setShaking(true);
    }
  };
  const onAuthPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!authAnimOn) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
    const py = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
    e.currentTarget.style.setProperty('--parX', px.toFixed(3));
    e.currentTarget.style.setProperty('--parY', py.toFixed(3));
  };
  const onAuthPointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--parX', '0');
    e.currentTarget.style.setProperty('--parY', '0');
  };
  const onPassKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(typeof e.getModifierState === 'function' ? !!e.getModifierState('CapsLock') : false);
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
    const res = await onlineClient.call('quickMatch', { variant: qVariant, tcLabel: qTc, ranked: qRanked && !isGuest });
    if (!res.ok) {
      setSearching(false);
      setNotice(res.err ?? 'Could not join the queue.');
      return;
    }
    if (res.gameId) {
      setSearching(false);
      onEnterGame(String(res.gameId));
    }
  };
  const doCancelQueue = async () => {
    setSearching(false);
    await onlineClient.call('cancelQueue', {});
  };
  const roomConfig = (): Record<string, unknown> => ({
    reverseMode, threeCheck, rushTarget, progSubmode, monoDraftMode, presetId,
  });
  const doCreateRoom = async () => {
    setRoomBusy(true);
    setJoinErr(null);
    const res = await onlineClient.call('createRoom', {
      variant: pVariant, config: roomConfig(), tcLabel: pTc, color: pColor, ranked: pRanked, isPublic: pPublic,
    });
    setRoomBusy(false);
    if (res.ok && res.gameId && res.code) {
      setCreatedRoom({ code: String(res.code), gameId: String(res.gameId) });
      setCopied(false);
    } else setJoinErr(res.err ?? 'Could not create the room.');
  };
  const doJoin = async (codeRaw: string) => {
    const code = codeRaw.trim().toUpperCase();
    if (!code) return;
    setRoomBusy(true);
    setJoinErr(null);
    const res = await onlineClient.call('joinRoom', { code });
    setRoomBusy(false);
    if (res.ok && res.gameId) onEnterGame(String(res.gameId));
    else setJoinErr(res.err ?? 'Could not join that room.');
  };
  const doCancelRoom = async () => {
    if (!createdRoom) return;
    await onlineClient.call('cancelRoom', { gameId: createdRoom.gameId });
    setCreatedRoom(null);
    void loadLobby();
  };
  const copyLink = async (code: string) => {
    const link = roomShareLink(code);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      setNotice('Copy this link manually: ' + link);
    }
  };
  const saveSettings = async () => {
    const prefs: OnlinePrefs = { sound: prefSound, animations: prefAnim, colorblind: prefCb, difficulty: prefDiff };
    const res = await onlineClient.updateProfile({ displayName, country, avatarColor, prefs });
    if (res.ok) {
      applyPrefs(prefs);
      if (res.user) onAuthed(res.user as OnlineUser);
      setSaveMsg('Settings saved to your account.');
      void loadMe();
    } else setSaveMsg(res.err ?? 'Could not save.');
  };
  const doUpgrade = async () => {
    setUpErr(null);
    const res = await onlineClient.upgrade(upName.trim(), upPass);
    if (res.ok && res.user) {
      onAuthed(res.user as OnlineUser);
      void loadMe();
    } else setUpErr(res.err ?? 'Could not create the account.');
  };
  const openProfile = async (username: string) => {
    const res = await onlineClient.call('profile', { username });
    if (res.ok && res.profile) setViewProfile(res.profile as ProfileData);
  };

  // --- history-aware in-page navigation (state-preserving: every tab's
  // form state lives in this component, so switching tabs never loses it) ---
  const goTab = (t: Tab) => {
    if (t === tab) return;
    scrollPosRef.current[tab] = window.scrollY;
    tabHistRef.current = [...tabHistRef.current.slice(-9), tab];
    setNavDir('fwd');
    setTab(t);
  };
  const goBack = () => {
    if (menuOpen) { setMenuOpen(false); return; }
    if (viewProfile) { setViewProfile(null); return; }
    if (searching) { void doCancelQueue(); return; }
    if (tab === 'private' && createdRoom) {
      // Leaving the waiting card keeps the room alive server-side (30 min);
      // the resume banner will surface it again.
      setCreatedRoom(null);
      void loadResume();
      return;
    }
    const prev = tabHistRef.current.pop();
    scrollPosRef.current[tab] = window.scrollY;
    setNavDir('back');
    if (prev) setTab(prev);
    else if (tab !== 'quick') setTab('quick');
    else onBack();
  };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;

  // Restore scroll position per tab.
  useEffect(() => {
    const y = scrollPosRef.current[tab];
    if (y !== undefined) window.requestAnimationFrame(() => window.scrollTo(0, y));
  }, [tab]);

  // Esc = Back on non-game sub-pages (popovers/inputs get first claim).
  useEffect(() => {
    if (!user) return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) {
        if (menuOpen) setMenuOpen(false);
        return;
      }
      goBackRef.current();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [user, menuOpen]);

  const openReplay = async (gameId: string) => {
    const res = await onlineClient.call('getGame', { gameId });
    if (res.ok && res.snap) onEnterGame(gameId, res.snap as unknown as Snap);
    else setNotice(res.err ?? 'That replay is no longer available.');
  };

  const isGuest = !!user?.isGuest;
  const nameCheck = usernameCheck(authName.trim());
  const pwScore = passwordScore(authPass);
  const pwLabel = authPass ? ['', 'Weak Password', 'Fair Password', 'Strong Password', 'Elite Password'][pwScore] : '';
  const formMissing = authMissing();
  const formValid = !formMissing;
  const tickerItem = TICKER_ITEMS[tickerIdx % TICKER_ITEMS.length];
  const filteredLobbies = lobbyFilter === 'all' ? lobbies : lobbies.filter((g) => g.variant === lobbyFilter);
  const searchWindow = Math.min(400, 100 + Math.floor(searchSecs / 10) * 50);
  const myLbRankIdx = user ? lbRows.findIndex((r) => r.username === user.username) : -1;
  const qRating = profile?.ratings[ELO_KEY_FOR[qVariant === 'random' ? 'classic' : qVariant]] ?? null;
  const backLabel = !user
    ? '← Back to Menu'
    : tabHistRef.current.length > 0
      ? '← Back to ' + TAB_LABELS[tabHistRef.current[tabHistRef.current.length - 1]]
      : tab !== 'quick' || searching || createdRoom
        ? '← Back to Quick Match'
        : '← Back to Main Menu';
  const tabIndex = (['quick', 'private', 'lobbies', 'leaderboard', 'profile'] as Tab[]).indexOf(tab);
  const subHeader = (title: string, crumbTail?: string) => (
    <div className="online-subhead">
      <button type="button" className="online-back-btn" onClick={goBack} aria-label={backLabel.replace('← ', '')}>
        <span aria-hidden="true">←</span> {backLabel.replace('← ', '')}
      </button>
      <div className="online-subhead-titles">
        <span className="online-crumb" aria-hidden="true">Lobby › {title}{crumbTail ? ' › ' + crumbTail : ''}</span>
        <h3 className="online-page-title">{title}</h3>
      </div>
    </div>
  );

  return (
    <div className="online-shell">
      <header className="online-head">
        <div className="online-head-left">
          <button type="button" className="online-back-btn" onClick={() => (user ? goBack() : onBack())} aria-label={backLabel.replace('← ', '')}>
            <span aria-hidden="true">←</span> {backLabel.replace('← ', '')}
          </button>
          <span className="online-logo" title="Check & Draw — Online">
            <span className="text-2xl">♞</span>
            <span className="font-extrabold tracking-tight">Check <span className="text-amber-300">&amp;</span> Draw</span>
            <span className="chip">🌐 Online</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onlineCount !== null && <span className="online-presence-pill" title="Players online now"><i aria-hidden="true" />{onlineCount} online</span>}
          {user && (
            <div className="online-account-wrap">
              <button type="button" className="online-account-btn" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen}>
                <span className="online-avatar" style={{ background: user.avatarColor }}>{user.username.slice(0, 1).toUpperCase()}</span>
                <span className="max-w-[10rem] truncate">{user.username}</span>
                {isGuest && <span className="chip">Guest</span>}
                <span aria-hidden>▾</span>
              </button>
              {menuOpen && (
                <div className="online-menu" role="menu">
                  <button type="button" onClick={() => { setMenuOpen(false); goTab('profile'); }}>👤 Profile &amp; Stats</button>
                  <button type="button" onClick={() => { setMenuOpen(false); goTab('profile'); }}>🕘 Match History</button>
                  <button type="button" onClick={() => { setMenuOpen(false); goTab('profile'); window.setTimeout(() => settingsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }}>⚙️ Settings</button>
                  <button type="button" onClick={() => void doSignOut()}>🚪 Sign Out</button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {notice && <div className="online-notice" role="status">{notice} <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">✕</button></div>}

      {!available && (
        <div className="online-notice online-notice-warn">Online play needs the generator page on perchance.org (the editor preview still works via its local server). Play vs AI works everywhere.</div>
      )}

      {!sessionChecked ? (
        <main className="online-auth-wrap">
          <div className="panel online-auth" role="status">Connecting to the game server…</div>
        </main>
      ) : !user ? (
        <main
          className={clsx('online-auth-stage', !authAnimOn && 'no-anim')}
          onPointerMove={onAuthPointerMove}
          onPointerLeave={onAuthPointerLeave}
        >
          <section className="online-arena" aria-hidden="true">
            <div className="online-arena-head">
              <span className="online-arena-brand">♞ Check <span className="online-arena-amp">&amp;</span> Draw</span>
              <span className="online-arena-live"><i /> Worldwide Arena</span>
            </div>
            <div className="online-arena-zone">
              <div className="online-orbit-ring" />
              {ARENA_BADGES.map((b) => (
                <span key={b.label} className="online-arena-badge" style={{ left: b.x + '%', top: b.y + '%' }}>
                  <span aria-hidden>{b.icon}</span> {b.label}
                </span>
              ))}
              <div className="online-arena-tilt">
                <div className="online-arena-boardframe">
                  <div className="online-arena-board">
                    {Array.from({ length: 64 }, (_, sq) => {
                      const p = ARENA_PIECES.find((x) => x.sq === sq);
                      const light = (Math.floor(sq / 8) + (sq % 8)) % 2 === 0;
                      return (
                        <div key={sq} className={clsx('online-arena-sq', light ? 'online-arena-sq-light' : 'online-arena-sq-dark')}>
                          {p && <img src={pieceSrc(p.c, p.t)} alt="" className={authAnimOn ? 'online-arena-piece-in' : undefined} style={{ animationDelay: (p.sq * 18) + 'ms' }} />}
                        </div>
                      );
                    })}
                  </div>
                  <div className="online-arena-fan">
                    <span className="online-arena-card fan-a">+2</span>
                    <span className="online-arena-card fan-b">♞</span>
                    <span className="online-arena-card fan-c">↺</span>
                  </div>
                  <span className="online-arena-ghostcard" />
                </div>
              </div>
            </div>
            <div className="online-ticker" key={tickerIdx}>
              <span className="online-ticker-dot" /> {tickerItem}
            </div>
          </section>

          <section className="online-auth-dock" aria-label="Sign in">
            <div
              className={clsx('panel online-auth-card', shaking && 'online-auth-shake', authSuccess && 'is-success')}
              onAnimationEnd={() => setShaking(false)}
            >
              {authSuccess && <div className="online-auth-ring" aria-hidden="true" />}
              {authSuccess && <div className="online-auth-toast" role="status">✨ {authSuccess}</div>}
              <h2 className="online-auth-heading">Enter the Arena</h2>
              <p className="online-auth-sub">Ranked matches, ratings, and global lobbies — or jump in as a guest.</p>

              <div className="online-seg" role="tablist" aria-label="Create account or sign in">
                <span className={clsx('online-seg-pill', authMode === 'signin' && 'is-right')} aria-hidden="true" />
                <button type="button" role="tab" aria-selected={authMode === 'signup'} className="online-seg-btn" onClick={() => switchAuthMode('signup')}>Create Account</button>
                <button type="button" role="tab" aria-selected={authMode === 'signin'} className="online-seg-btn" onClick={() => switchAuthMode('signin')}>Sign In</button>
              </div>

              {OAUTH_PROVIDERS.length > 0 && (
                <>
                  <div className="online-oauth-row">
                    {OAUTH_PROVIDERS.map((p) => (
                      <span key={p} className="chip">{p}</span>
                    ))}
                  </div>
                  <div className="online-auth-or"><span>or continue with</span></div>
                </>
              )}

              <form
                onSubmit={(e) => { e.preventDefault(); void doAuth(); }}
                className="online-auth-form"
                noValidate
              >
                <div key={authMode} className="online-auth-fields">
                  <div className="online-auth-field">
                    <label htmlFor="online-auth-username">Username</label>
                    <div className="online-auth-inputwrap">
                      <input
                        id="online-auth-username"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="e.g. knight_rider"
                        autoComplete="username"
                        maxLength={20}
                        aria-invalid={authMode === 'signup' && authName.trim() !== '' && !nameCheck.ok}
                        aria-describedby="online-auth-username-hint"
                      />
                      {authMode === 'signup' && authName.trim() !== '' && (
                        <span className={clsx('online-auth-check', nameCheck.ok ? 'ok' : 'bad')} aria-hidden="true">{nameCheck.ok ? '✓' : '!'}</span>
                      )}
                    </div>
                    {authMode === 'signup' ? (
                      <div className="online-auth-fieldrow">
                        <span id="online-auth-username-hint" className={clsx('online-auth-hint', authName.trim() !== '' && (nameCheck.ok ? 'ok' : 'bad'))} role="status" aria-live="polite">
                          {authName.trim() === '' ? '3–20 chars · letters, numbers, underscore' : nameCheck.ok ? 'That format looks good.' : nameCheck.msg}
                        </span>
                        <button type="button" className="online-auth-suggest" onClick={() => setAuthName(suggestedHandle)}>Try {suggestedHandle}</button>
                      </div>
                    ) : (
                      <span id="online-auth-username-hint" className="sr-only">Your game username — not your Perchance login.</span>
                    )}
                  </div>

                  <div className="online-auth-field">
                    <label htmlFor="online-auth-password">Password</label>
                    <div className="online-auth-inputwrap">
                      <input
                        id="online-auth-password"
                        type={showPass ? 'text' : 'password'}
                        value={authPass}
                        onChange={(e) => setAuthPass(e.target.value)}
                        onKeyDown={onPassKey}
                        onKeyUp={onPassKey}
                        onFocus={onPassKey}
                        onBlur={() => setCapsLock(false)}
                        placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Your password'}
                        autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                        aria-describedby={capsLock ? 'online-auth-caps' : undefined}
                      />
                      <button
                        type="button"
                        className="online-auth-eye"
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        aria-pressed={showPass}
                        onClick={() => setShowPass((v) => !v)}
                      >
                        {showPass ? '🙈' : '👁️'}
                      </button>
                    </div>
                    {capsLock && (
                      <span id="online-auth-caps" className="online-auth-caps" role="status">⬆ Caps Lock is on</span>
                    )}
                    {authMode === 'signup' && (
                      <div className="online-pw-meter" data-level={pwScore} aria-live="polite">
                        <div className="online-pw-segs" aria-hidden="true">
                          <span /><span /><span /><span />
                        </div>
                        {authPass && <span className="online-pw-label">{pwLabel}</span>}
                      </div>
                    )}
                  </div>
                </div>

                {authErr && <div className="online-err" role="alert">{authErr}</div>}
                <button
                  type="submit"
                  className={clsx('btn-primary online-auth-cta', !formValid && 'is-disabled')}
                  disabled={authBusy}
                  aria-disabled={!formValid}
                  title={formMissing || undefined}
                >
                  {authBusy ? 'One moment…' : authMode === 'signup' ? 'Create Account & Enter' : 'Sign In'}
                </button>
                {!formValid && !authBusy && (
                  <p className="online-auth-missing" aria-live="polite">{formMissing}</p>
                )}
              </form>

              <div className="online-auth-or"><span>or</span></div>
              <button type="button" className="online-guest-pass" disabled={authBusy} onClick={() => void doGuest()}>
                <span className="online-guest-icon" aria-hidden="true">👻</span>
                <span className="online-guest-text">
                  <b>Continue as Guest — Unranked Pass</b>
                  <small>Instant play • Temporary name (e.g. Guest-4821) • Create an account later to keep your stats.</small>
                </span>
                <span className="online-guest-arrow" aria-hidden="true">→</span>
              </button>

              <div className="online-info-wrap">
                <button
                  type="button"
                  className="online-info-toggle"
                  aria-expanded={infoOpen}
                  aria-controls="online-info-panel"
                  onClick={() => setInfoOpen((v) => !v)}
                >
                  Account &amp; privacy info <span aria-hidden="true">{infoOpen ? '▴' : 'ⓘ'}</span>
                </button>
                {infoOpen && (
                  <div id="online-info-panel" className="online-info-panel" role="region" aria-label="Account and privacy information">
                    <ul>
                      <li>Your username, hashed password, moves, rating, and chat are stored on this game&apos;s server and visible to opponents.</li>
                      <li>This is a separate game account — not your Perchance login.</li>
                      <li>Guests play unranked online and can upgrade to a full account later.</li>
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </section>
        </main>
      ) : (
        <main className={clsx('online-main', !authAnimOn && 'no-anim')}>
          {resume && (
            <div className="panel online-resume" role="status">
              <span>
                {resume.snap.status === 'waiting'
                  ? 'Your room ' + resume.snap.code + ' is waiting for an opponent.'
                  : 'Game in progress — ' + (VARIANT_NAMES[resume.snap.variant] ?? resume.snap.variant) + ' vs ' + (resume.snap.opponent?.username ?? 'opponent') + ' (' + resume.snap.tc.label + '). Their clock keeps running while you\'re away.'}
              </span>
              <button type="button" className="btn-primary !py-1.5" onClick={() => onEnterGame(resume.gameId, resume.snap)}>Resume game</button>
            </div>
          )}

          <nav className="online-tabbar" aria-label="Online lobby">
            <span className={clsx('online-tabbar-ind', navDir === 'back' && 'is-back')} style={{ '--ti': tabIndex } as React.CSSProperties} aria-hidden="true" />
            {([['quick', '⚡', 'Quick Match', 'Quick'], ['private', '🔑', 'Private Room', 'Private'], ['lobbies', '📋', 'Open Lobbies', 'Lobbies'], ['leaderboard', '🏆', 'Leaderboard', 'Ranks'], ['profile', '👤', 'Profile', 'Profile']] as [Tab, string, string, string][]).map(([id, icon, label, short]) => (
              <button key={id} type="button" className={clsx('online-tabbtn', tab === id && 'is-active')} aria-pressed={tab === id} aria-label={label} title={label} onClick={() => goTab(id)}>
                <span aria-hidden="true">{icon}</span> <span className="online-tabbtn-full">{label}</span><span className="online-tabbtn-short">{short}</span>
              </button>
            ))}
          </nav>

          <div key={tab} className={clsx('online-page', navDir === 'back' ? 'nav-back' : 'nav-fwd')}>
          {tab === 'quick' && (
            <div className="online-page-grid">
              <section className="panel online-panel" aria-label="Quick Match setup">
                {subHeader('Quick Match')}
                <VariantPicker value={qVariant} onChange={setQVariant} includeRandom />
                <TcPicker value={qTc} onChange={setQTc} />
                <RuleToggle
                  label="🏅 Ranked (Elo)"
                  sub={isGuest ? 'Guests play unranked — upgrade in your Profile to play ranked.' : qRanked ? 'Won/lost games move your per-variant Elo.' : 'Casual game — no Elo change.'}
                  on={qRanked} disabled={isGuest} onChange={setQRanked}
                />
                <div className="online-cta-row">
                  <button type="button" className="btn-primary online-cta" disabled={searching} onClick={() => void doQuick()}>{searching ? 'Searching…' : '⚡ Find Opponent'}</button>
                </div>
              </section>
              <aside className="panel online-panel online-arena-panel" aria-label="Matchmaking arena">
                {!searching ? (
                  <>
                    <div className="online-radar online-radar-idle" aria-hidden><span /><span /><span /></div>
                    <h4 className="online-side-title">Your rating</h4>
                    {qRating ? (
                      <div className="online-rating-hero">
                        <span className="online-rating-hero-icon" aria-hidden="true">{qVariant === 'random' ? '🎲' : VARIANT_META[qVariant]?.icon}</span>
                        <div>
                          <div className="online-rating-hero-name">{qVariant === 'random' ? 'Random queue' : (VARIANT_NAMES[qVariant] ?? qVariant)}</div>
                          <div className="online-rating-hero-elo">{qRating.elo} <span>Elo</span></div>
                          <div className="online-side-note">{qRating.games} games · {qRating.wins}W {qRating.losses}L {qRating.draws}D</div>
                        </div>
                      </div>
                    ) : (
                      <p className="online-side-note">No rated games in this variant yet — your first ranked game sets your rating.</p>
                    )}
                    <p className="online-side-note"><b>How matchmaking works:</b> we start within ±100 Elo of your rating and widen the window every 10 seconds (up to ±400), always at your exact time control.</p>
                  </>
                ) : (
                  <div className="online-search" role="status" aria-live="polite">
                    <div className="online-radar" aria-hidden><span /><span /><span /></div>
                    <div className="font-bold">Searching for an opponent…</div>
                    <div className="online-search-timer" aria-hidden="true">{fmtSearch(searchSecs)}</div>
                    <div className="text-sm text-slate-300">{VARIANT_NAMES[qVariant === 'random' ? 'classic' : qVariant] ?? qVariant} · {qTc} · {qRanked ? 'ranked' : 'unranked'}</div>
                    <div className="text-[12px] text-slate-400">Rating window ±{searchWindow} Elo — widens every 10 seconds. After a minute we\'ll suggest another pace.</div>
                    <div className="flex gap-2 justify-center flex-wrap mt-2">
                      <button type="button" className="btn-ghost" onClick={() => void doCancelQueue()}>Cancel Search</button>
                      {searchSecs >= 20 && <button type="button" className="btn-ghost" onClick={onBack}>Play vs AI instead</button>}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}

          {tab === 'private' && (
            <div className="online-page-grid">
              <section className="panel online-panel" aria-label="Private room setup">
                {subHeader('Private Room', createdRoom ? 'Room #' + createdRoom.code : undefined)}
                <VariantPicker value={pVariant} onChange={setPVariant} />
                <VariantConfigControls
                  variant={pVariant}
                  reverseMode={reverseMode} setReverseMode={setReverseMode}
                  threeCheck={threeCheck} setThreeCheck={setThreeCheck}
                  rushTarget={rushTarget} setRushTarget={setRushTarget}
                  progSubmode={progSubmode} setProgSubmode={setProgSubmode}
                  monoDraftMode={monoDraftMode} setMonoDraftMode={setMonoDraftMode}
                  presetId={presetId} setPresetId={setPresetId}
                />
                <div className="online-field">
                  <span className="online-field-label" id="online-playas-label">Play as</span>
                  <div className="online-coin-row" role="radiogroup" aria-labelledby="online-playas-label">
                    <button type="button" role="radio" aria-checked={pColor === 'w'} className={clsx('online-coin', pColor === 'w' && 'is-active')} onClick={() => setPColor('w')}>
                      <img src={pieceSrc('w', 'k')} alt="" /> White
                    </button>
                    <button type="button" role="radio" aria-checked={pColor === 'random'} className={clsx('online-coin', pColor === 'random' && 'is-active')} onClick={() => setPColor('random')}>
                      <span aria-hidden="true">🎲</span> Random
                    </button>
                    <button type="button" role="radio" aria-checked={pColor === 'b'} className={clsx('online-coin', pColor === 'b' && 'is-active')} onClick={() => setPColor('b')}>
                      <img src={pieceSrc('b', 'k')} alt="" /> Black
                    </button>
                  </div>
                </div>
                <TcPicker value={pTc} onChange={setPTc} />
                <div className="online-rule-stack">
                  <RuleToggle label="🏅 Ranked" sub={isGuest ? 'Guests host unranked rooms.' : pRanked ? 'Elo changes count for both players.' : 'Friendly game — no rating change.'} on={pRanked} disabled={isGuest} onChange={setPRanked} />
                  <RuleToggle label="📋 List in open lobbies" sub={pPublic ? 'Anyone in Open Lobbies can join this table.' : 'Hidden — only players with the code can join.'} on={pPublic} onChange={setPPublic} />
                </div>
                <div className="online-cta-row">
                  <button type="button" className="btn-primary online-cta" disabled={roomBusy || !!createdRoom} onClick={() => void doCreateRoom()}>
                    {roomBusy ? 'Creating…' : createdRoom ? 'Room ' + createdRoom.code + ' created' : '🔑 Create Room'}
                  </button>
                </div>
              </section>
              <div className="online-side-stack">
                {createdRoom ? (
                  <section className="panel online-panel" aria-label="Waiting room">
                    <h4 className="online-side-title">Room created — share it!</h4>
                    <div className="online-room-code">{createdRoom.code}</div>
                    <div className="flex gap-2 flex-wrap">
                      <input className="online-link-input" readOnly value={roomShareLink(createdRoom.code)} aria-label="Shareable room link" onFocus={(e) => e.target.select()} />
                      <button type="button" className="btn-ghost !py-1.5" onClick={() => void copyLink(createdRoom.code)} aria-live="polite">{copied ? '✓ Copied!' : '🔗 Copy Invite Link'}</button>
                    </div>
                    <MiniBoardPreview />
                    <div className="online-waiting-pulse" aria-hidden>⏳ Waiting for your opponent to join…</div>
                    <p className="online-side-note">You\'ll be taken straight into the game when they arrive. Going back keeps the room open for 30 minutes — resume it from the banner at the top of the lobby.</p>
                    <button type="button" className="btn-ghost mt-2" onClick={() => void doCancelRoom()}>Cancel Room</button>
                  </section>
                ) : (
                  <>
                    <section className="panel online-panel" aria-label="Invite preview">
                      <h4 className="online-side-title">Your table</h4>
                      <MiniBoardPreview />
                      <p className="online-side-note">Create the room and you\'ll get a 6-character code plus a shareable link. Your opponent drops straight into this table — no account needed to join as a guest.</p>
                    </section>
                    <section className="panel online-panel" aria-label="Join with a code">
                      <h4 className="online-side-title">Have a room code?</h4>
                      <div className="flex gap-2 flex-wrap">
                        <input
                          className="online-code-input"
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                          onKeyDown={(e) => { if (e.key === 'Enter') void doJoin(joinCode); }}
                          placeholder="ABC123"
                          aria-label="Room code"
                          maxLength={8}
                        />
                        <button type="button" className="online-cta online-cta-small" disabled={roomBusy || joinCode.trim().length < 6} onClick={() => void doJoin(joinCode)}>Join Room</button>
                      </div>
                      {joinErr && <div className="online-err" role="alert">{joinErr}</div>}
                    </section>
                  </>
                )}
              </div>
            </div>
          )}

          {tab === 'lobbies' && (
            <section className="panel online-panel" aria-label="Open lobbies">
              {subHeader('Open Lobbies')}
              <div className="online-lobby-layout">
                <div className="online-lobby-main">
                  <div className="online-filter-bar" role="group" aria-label="Filter rooms by variant">
                    <button type="button" className={clsx('online-filter-chip', lobbyFilter === 'all' && 'is-active')} aria-pressed={lobbyFilter === 'all'} onClick={() => setLobbyFilter('all')}>All variants</button>
                    {VARIANT_IDS.map((v) => (
                      <button key={v} type="button" className={clsx('online-filter-chip', lobbyFilter === v && 'is-active')} aria-pressed={lobbyFilter === v} onClick={() => setLobbyFilter(v)}>{VARIANT_META[v]?.icon} {VARIANT_NAMES[v]}</button>
                    ))}
                    <span className="online-live-ind" title="The list updates live as rooms open and fill"><i aria-hidden="true" /> Live</span>
                    <button type="button" className="btn-ghost !py-1 online-filter-refresh" onClick={() => void loadLobby()}>↻ Refresh</button>
                  </div>
                  {filteredLobbies.length === 0 ? (
                    lobbies.length === 0 ? (
                      <div className="online-empty">
                        <MiniBoardPreview small />
                        <div className="online-empty-title">No open tables right now</div>
                        <p className="online-side-note">Be the first to open one — a listed private room shows up here instantly, or jump into Quick Match.</p>
                        <div className="flex gap-2 justify-center flex-wrap">
                          <button type="button" className="online-cta online-cta-small" onClick={() => goTab('private')}>🔑 Create a Private Room</button>
                          <button type="button" className="btn-ghost" onClick={() => goTab('quick')}>⚡ Start Quick Match</button>
                        </div>
                      </div>
                    ) : (
                      <div className="online-empty">
                        <div className="online-empty-title">No {VARIANT_NAMES[lobbyFilter]} rooms right now</div>
                        <button type="button" className="btn-ghost" onClick={() => setLobbyFilter('all')}>Show all variants</button>
                      </div>
                    )
                  ) : (
                    <ul className="online-room-list">
                      {filteredLobbies.map((g) => (
                        <li key={g.gameId} className="online-room-card">
                          <span className="online-avatar" style={{ background: avatarColorFor(g.host) }} aria-hidden="true">{g.host.slice(0, 1).toUpperCase()}</span>
                          <div className="online-room-main">
                            <div className="online-room-top">
                              <button type="button" className="online-name-link" onClick={() => void openProfile(g.host)}>{g.host}</button>
                              <span className="chip online-mono">{g.hostElo} Elo</span>
                            </div>
                            <div className="online-room-meta">
                              <span>{VARIANT_META[g.variant]?.icon} {VARIANT_NAMES[g.variant] ?? g.variant}</span>
                              <span className="online-mono online-tc-badge">{g.tcLabel}</span>
                              {g.ranked ? <span className="online-ranked-badge">🏅 Ranked</span> : <span className="online-casual-badge">Casual</span>}
                              <span className="online-side-note">{fmtAgo(g.createdAt)}</span>
                            </div>
                          </div>
                          <button type="button" className="online-cta online-cta-small" disabled={roomBusy} onClick={() => void doJoin(g.code)}>Join</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <aside className="online-lobby-side">
                  <div className="online-side-card">
                    <h4 className="online-side-title">Presence</h4>
                    <div className="online-presence-row"><span className="online-presence-dot" aria-hidden="true" /><b>{onlineCount ?? '—'}</b> players online</div>
                    <div className="online-presence-row"><b>{lobbies.length}</b> open {lobbies.length === 1 ? 'table' : 'tables'}</div>
                  </div>
                  <div className="online-side-card">
                    <h4 className="online-side-title">Quick create</h4>
                    <p className="online-side-note">Open a listed table and anyone can take the empty seat.</p>
                    <button type="button" className="online-cta online-cta-small w-full" onClick={() => { if (lobbyFilter !== 'all') setPVariant(lobbyFilter); goTab('private'); }}>🔑 Create a Room</button>
                  </div>
                </aside>
              </div>
            </section>
          )}

          {tab === 'leaderboard' && (
            <section className="panel online-panel" aria-label="Leaderboard">
              {subHeader('Leaderboard')}
              <VariantPicker value={lbVariant} onChange={setLbVariant} compact />
              {lbRows.length === 0 ? (
                <div className="online-empty">
                  <div className="online-podium-silhouette" aria-hidden="true"><span /><span /><span /></div>
                  <div className="online-empty-title">No ranked games played in {VARIANT_NAMES[lbVariant]} yet</div>
                  <p className="online-side-note">The board is empty. Be the first name on it.</p>
                  <button type="button" className="online-cta online-cta-small" onClick={() => { setQVariant(lbVariant); if (!isGuest) setQRanked(true); goTab('quick'); }}>⚡ Be the first — Find a Ranked Match</button>
                </div>
              ) : (
                <>
                  {lbRows.length >= 3 && (
                    <div className="online-podium" aria-label="Top three players">
                      {[lbRows[1], lbRows[0], lbRows[2]].map((r) => {
                        const rank = lbRows.indexOf(r) + 1;
                        const pct = r.games ? Math.round((r.wins / r.games) * 100) : 0;
                        return (
                          <div key={r.username} className={clsx('online-podium-card', 'place-' + rank)}>
                            <span className="online-podium-medal" aria-hidden="true">{rank === 1 ? '👑' : rank === 2 ? '🥈' : '🥉'}</span>
                            <span className="online-avatar online-avatar-lg" style={{ background: avatarColorFor(r.username) }} aria-hidden="true">{r.username.slice(0, 1).toUpperCase()}</span>
                            <button type="button" className="online-name-link online-podium-name" onClick={() => void openProfile(r.username)}>{r.country ? <span title={r.country}>{flagEmoji(r.country)} </span> : null}{r.username}</button>
                            <span className="online-podium-elo">{r.elo} <small>Elo</small></span>
                            <span className="online-side-note">{r.wins}W · {r.losses}L · {r.draws}D · {pct}% wins</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <ol className="online-lb2">
                    {lbRows.slice(lbRows.length >= 3 ? 3 : 0).map((r) => {
                      const rank = lbRows.indexOf(r) + 1;
                      const pct = r.games ? Math.round((r.wins / r.games) * 100) : 0;
                      return (
                        <li key={r.username} className="online-lb-row">
                          <span className="online-lb-rank">{rank}</span>
                          <span className="online-avatar online-avatar-sm" style={{ background: avatarColorFor(r.username) }} aria-hidden="true">{r.username.slice(0, 1).toUpperCase()}</span>
                          <button type="button" className="online-name-link" onClick={() => void openProfile(r.username)}>{r.country ? <span title={r.country}>{flagEmoji(r.country)} </span> : null}{r.username}</button>
                          <span className="online-lb-elo">{r.elo}</span>
                          <span className="online-side-note">{r.games} games</span>
                          <span className="online-bar" title={pct + '% wins'} aria-hidden="true"><i style={{ width: pct + '%' }} /></span>
                          <span className="online-mono online-side-note">{pct}%</span>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
              <div className="online-your-rank" role="status">
                {myLbRankIdx >= 0 ? (
                  <span>Your rank in {VARIANT_NAMES[lbVariant]}: <b>#{myLbRankIdx + 1}</b> · {lbRows[myLbRankIdx].elo} Elo</span>
                ) : (
                  <span>Unranked in {VARIANT_NAMES[lbVariant]} — play 1 ranked game to appear on the board.</span>
                )}
                <button type="button" className="online-cta online-cta-small" onClick={() => { setQVariant(lbVariant); if (!isGuest) setQRanked(true); goTab('quick'); }}>⚡ Find a Ranked Match</button>
              </div>
            </section>
          )}

          {tab === 'profile' && (
            <section className="online-profile-grid" aria-label="Your profile">
              {profile ? (
                <>
                  <div className="online-profile-left">
                    <div className="panel online-panel online-hero">
                      <span className="online-avatar online-avatar-xl" style={{ background: profile.avatarColor }} aria-hidden="true">{profile.username.slice(0, 1).toUpperCase()}</span>
                      <div className="online-hero-main">
                        <div className="online-hero-name">{profile.displayName} {profile.country && <span title={profile.country}>{flagEmoji(profile.country)}</span>}</div>
                        <div className="online-side-note">@{profile.username} · joined {fmtDate(profile.createdAt)}</div>
                        <div className="flex gap-2 mt-2 flex-wrap">
                          <span className={clsx('online-tier-badge', profile.isGuest ? 'tier-guest' : 'tier-registered')}>{profile.isGuest ? '👻 Guest' : '✓ Registered'}</span>
                          <button type="button" className="btn-ghost !py-1" onClick={() => settingsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>⚙️ Edit Settings</button>
                          <button type="button" className="btn-ghost !py-1" onClick={() => void doSignOut()}>🚪 Sign Out</button>
                        </div>
                      </div>
                    </div>

                    {profile.isGuest && (
                      <div className="online-upgrade">
                        <h3 className="sec">Turn this guest into an account</h3>
                        <p className="text-[12px] text-slate-300">Pick a permanent username and password to keep your stats and unlock ranked play. Your games so far carry over.</p>
                        <div className="online-upgrade-fields">
                          <label>Username<input value={upName} onChange={(e) => setUpName(e.target.value)} placeholder="3–20 chars" maxLength={20} aria-label="New username" /></label>
                          <label>Password<input type="password" value={upPass} onChange={(e) => setUpPass(e.target.value)} placeholder="6+ characters" aria-label="New password" /></label>
                          <button type="button" className="online-cta online-cta-small" disabled={!upName.trim() || upPass.length < 6} onClick={() => void doUpgrade()}>Create account</button>
                        </div>
                        {upErr && <div className="online-err" role="alert">{upErr}</div>}
                      </div>
                    )}

                    <div className="panel online-panel">
                      <h3 className="sec">Ratings by variant</h3>
                      <div className="online-rating-grid">
                        {VARIANT_IDS.map((v) => {
                          const r = profile.ratings[ELO_KEY_FOR[v]] ?? { elo: 1200, games: 0, wins: 0, losses: 0, draws: 0, peak: 1200 };
                          const tier = tierFor(r.elo);
                          const pct = r.games ? Math.round((r.wins / r.games) * 100) : 0;
                          return (
                            <div key={v} className="online-rating-card">
                              <div className="online-rating-card-top">
                                <span aria-hidden="true">{VARIANT_META[v]?.icon}</span>
                                <span className="online-rating-card-name">{VARIANT_NAMES[v]}</span>
                                <span className="online-tier-badge">{tier.label}</span>
                              </div>
                              <div className="online-rating-card-elo">{r.elo} <small>Elo</small></div>
                              <span className="online-bar" title={'Progress to ' + tier.nextLabel} aria-hidden="true"><i style={{ width: Math.round(tier.progress * 100) + '%' }} /></span>
                              <div className="online-rating-card-meta">
                                <span>{r.games} games · {r.wins}W {r.losses}L {r.draws}D</span>
                                <span className="online-bar online-bar-sm" title={pct + '% wins'} aria-hidden="true"><i style={{ width: pct + '%' }} /></span>
                                <span className="online-mono">{r.games ? pct + '%' : '—'}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="panel online-panel">
                      <h3 className="sec">Recent games</h3>
                      {profile.recent.length === 0 ? (
                        <div className="online-empty online-empty-left">
                          <p className="online-side-note">No finished online games yet — your results will appear here.</p>
                          <button type="button" className="online-cta online-cta-small" onClick={() => goTab('quick')}>⚡ Play your first online game</button>
                        </div>
                      ) : (
                        <ul className="online-recent2">
                          {profile.recent.map((g) => {
                            const mine = g.winnerBase === g.myBase ? 'win' : g.winnerBase === null ? 'draw' : 'loss';
                            return (
                              <li key={g.gameId} className="online-recent-card">
                                <span className={clsx('online-result-pill', mine)}>{mine === 'win' ? 'Win' : mine === 'loss' ? 'Loss' : 'Draw'}</span>
                                <div className="online-recent-main">
                                  <div>
                                    <span aria-hidden="true">{VARIANT_META[g.variant]?.icon} </span>
                                    {VARIANT_NAMES[g.variant] ?? g.variant} · <span className="online-mono">{g.tcLabel}</span>{g.ranked ? ' · ranked' : ''}
                                  </div>
                                  <div className="online-side-note">
                                    vs <button type="button" className="online-name-link" onClick={() => void openProfile(g.opp)}>{g.opp}</button>
                                    {' · '}{String(g.endReason).replace(/_/g, ' ')} · {fmtDate(g.endedAt)}
                                  </div>
                                </div>
                                {g.myEloDelta !== 0 && <span className={clsx('online-elo-delta', g.myEloDelta > 0 ? 'plus' : 'minus')}>{g.myEloDelta > 0 ? '+' : ''}{g.myEloDelta}</span>}
                                <button type="button" className="btn-ghost !py-1 online-replay-btn" onClick={() => void openReplay(g.gameId)}>▶ View Replay</button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div ref={settingsAnchorRef} className="online-profile-right">
                    <section className="panel online-panel online-settings-card" aria-label="Settings">
                      <h3 className="sec">Settings</h3>
                      <label className="online-set-label">Display name
                        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={30} />
                      </label>
                      <label className="online-set-label">Country code
                        <span className="online-country-row">
                          <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2))} placeholder="US" maxLength={2} aria-describedby="online-country-preview" />
                          <span id="online-country-preview" className="online-country-preview" aria-live="polite">{country.length === 2 ? flagEmoji(country) + ' ' + country : '—'}</span>
                        </span>
                      </label>
                      <div>
                        <span className="online-field-label">Avatar color</span>
                        <div className="online-avatar-row">
                          <span className="online-avatar online-avatar-preview" style={{ background: avatarColor }} aria-hidden="true">{(displayName.trim() || profile.username).slice(0, 1).toUpperCase()}</span>
                          <div className="flex gap-1.5 flex-wrap">
                            {AVATAR_COLORS.map((c) => (
                              <button key={c} type="button" aria-label={'Avatar color ' + c} aria-pressed={avatarColor === c} className={clsx('online-swatch', avatarColor === c && 'online-swatch-on')} style={{ background: c }} onClick={() => setAvatarColor(c)} />
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="online-rule-stack">
                        <RuleToggle label="🔊 Sound" sub="Menu ticks and move sounds" on={prefSound} onChange={setPrefSound} />
                        <RuleToggle label="✨ Animations" sub="Card flights, piece glides and transitions" on={prefAnim} onChange={setPrefAnim} />
                        <RuleToggle label="🎨 Colorblind-safe palette" sub="High-contrast board colors" on={prefCb} onChange={setPrefCb} />
                      </div>
                      <div>
                        <span className="online-field-label" id="online-diff-label">Default AI difficulty</span>
                        <div className="online-diff-seg" role="radiogroup" aria-labelledby="online-diff-label">
                          {['easy', 'medium', 'advanced', 'super', 'ultimate'].map((d) => (
                            <button key={d} type="button" role="radio" aria-checked={prefDiff === d} className={clsx('online-diff-btn', prefDiff === d && 'is-active')} onClick={() => setPrefDiff(d)}>{d[0].toUpperCase() + d.slice(1)}</button>
                          ))}
                        </div>
                      </div>
                      <div className="online-cta-row online-save-row">
                        {saveMsg && <span className="online-save-msg" role="status">✓ {saveMsg}</span>}
                        <button type="button" className="online-cta online-cta-small" onClick={() => void saveSettings()}>Save Settings</button>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-2">Settings follow your account across devices and apply to Play vs AI on this device.</p>
                      <div className="online-danger-zone">
                        <h4 className="online-side-title">Account</h4>
                        {profile.isGuest && <p className="online-side-note">You\'re playing as a guest — create the account above to save your stats and unlock ranked play.</p>}
                        <button type="button" className="btn-ghost !py-1.5 w-fit" onClick={() => void doSignOut()}>🚪 Sign Out</button>
                      </div>
                    </section>
                  </div>
                </>
              ) : (
                <section className="panel online-panel"><p className="text-sm text-slate-300">Loading your profile…</p></section>
              )}
            </section>
          )}
          </div>

        </main>
      )}

      {viewProfile && (
        <div className="modal-back" onClick={() => setViewProfile(null)}>
          <div className="prompt-box online-view-profile" role="dialog" aria-label={`Profile of ${viewProfile.username}`} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="online-back-btn online-modal-back" onClick={() => setViewProfile(null)}><span aria-hidden="true">←</span> Back to Profile</button>
            <div className="flex items-center gap-3">
              <span className="online-avatar online-avatar-lg" style={{ background: viewProfile.avatarColor }}>{viewProfile.username.slice(0, 1).toUpperCase()}</span>
              <div>
                <div className="font-bold">{viewProfile.displayName} {viewProfile.country && <span>{flagEmoji(viewProfile.country)}</span>}</div>
                <div className="text-[12px] text-slate-400">@{viewProfile.username}{viewProfile.isGuest ? ' · Guest' : ''} · joined {fmtDate(viewProfile.createdAt)}</div>
              </div>
            </div>
            <div className="online-ratings mt-3">
              {VARIANT_IDS.filter((v) => (viewProfile.ratings[ELO_KEY_FOR[v]]?.games ?? 0) > 0).map((v) => {
                const r = viewProfile.ratings[ELO_KEY_FOR[v]];
                return <div key={v} className="online-rating-row"><span>{VARIANT_NAMES[v]}</span><b>{r.elo}</b><span className="text-slate-400 text-[12px]">{r.games} games · {winRate(r)}</span></div>;
              })}
              {VARIANT_IDS.every((v) => !(viewProfile.ratings[ELO_KEY_FOR[v]]?.games > 0)) && <p className="text-sm text-slate-400">No rated games yet.</p>}
            </div>
            <button type="button" className="btn-primary w-full mt-3 !py-1.5" onClick={() => setViewProfile(null)}>Close</button>
          </div>
        </div>
      )}

      <footer className="online-foot">
        {!user
          ? 'Clocks keep running if you disconnect (like chess sites). You can resume from this lobby after a refresh.'
          : <>Online games are hosted by this game's server — usernames, ratings, moves and chat are visible to your opponent. Clocks keep running if a player disconnects (like chess sites); you can always resume from this lobby after a refresh.</>}
      </footer>
    </div>
  );
}

function flagEmoji(cc: string): string {
  const s = cc.toUpperCase();
  if (!/^[A-Z]{2}$/.test(s)) return '';
  return String.fromCodePoint(...[...s].map((ch) => 127397 + ch.charCodeAt(0)));
}


const VARIANT_META: Record<string, { icon: string; tag: string; accent: string }> = {
  random: { icon: '🎲', tag: 'A surprise arena in every queue.', accent: '#9AA3AD' },
  classic: { icon: '🃏', tag: 'Classic chess — every move draws a card that can bend the game.', accent: '#E6B450' },
  royal: { icon: '♛', tag: 'Queens move like queens... and capture to win.', accent: '#F5C96B' },
  mono: { icon: '🎖️', tag: 'Draft a secret army, then fight with it.', accent: '#9B6DD6' },
  rush: { icon: '●●●', tag: 'First to give the target number of checks wins.', accent: '#E4572E' },
  crazyhouse: { icon: '♟+', tag: 'Captured pieces drop back onto the board.', accent: '#5DA9A7' },
  fog: { icon: '👁️', tag: 'Move into the unseen — only your sightlines are revealed.', accent: '#4A90D9' },
  progressive: { icon: '1→2→3', tag: 'Move counts grow every turn: 1, 2, 2, 2…', accent: '#7FB069' },
  racing: { icon: '🏁', tag: 'Race your king to the far rank — no checkmates.', accent: '#D94F70' },
};

function avatarColorFor(username: string): string {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (h * 31 + username.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function tierFor(elo: number): { label: string; progress: number; nextLabel: string } {
  const tiers = [
    { label: 'Beginner', min: 0 },
    { label: 'Casual', min: 1000 },
    { label: 'Club', min: 1300 },
    { label: 'Expert', min: 1600 },
    { label: 'Master', min: 1900 },
  ];
  let idx = 0;
  tiers.forEach((t, i) => { if (elo >= t.min) idx = i; });
  if (idx >= tiers.length - 1) return { label: 'Master', progress: 1, nextLabel: 'Master' };
  const cur = tiers[idx].min;
  const next = tiers[idx + 1].min;
  return { label: tiers[idx].label, progress: Math.max(0, Math.min(1, (elo - cur) / (next - cur))), nextLabel: tiers[idx + 1].label };
}

function fmtSearch(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function fmtAgo(ts: number): string {
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  return Math.floor(hrs / 24) + 'd ago';
}

function MiniBoardPreview({ small }: { small?: boolean }) {
  return (
    <div className={clsx('online-miniboard', small && 'is-small')} aria-hidden="true">
      <div className="online-arena-board online-miniboard-grid">
        {Array.from({ length: 64 }, (_, sq) => {
          const p = ARENA_PIECES.find((x) => x.sq === sq);
          const light = (Math.floor(sq / 8) + (sq % 8)) % 2 === 0;
          return (
            <div key={sq} className={clsx('online-arena-sq', light ? 'online-arena-sq-light' : 'online-arena-sq-dark')}>
              {p && <img src={pieceSrc(p.c, p.t)} alt="" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function VariantPicker({ value, onChange, includeRandom, compact }: { value: string; onChange: (v: string) => void; includeRandom?: boolean; compact?: boolean }) {
  const meta = VARIANT_META[value];
  return (
    <div className="online-field">
      <span className="online-field-label">Variant</span>
      <div className={clsx('online-variant-rail', compact && 'is-compact')} role="radiogroup" aria-label="Variant">
        {includeRandom && (
          <button type="button" role="radio" aria-checked={value === 'random'} className={clsx('online-variant-chip', value === 'random' && 'is-active')} onClick={() => onChange('random')}>
            <span aria-hidden="true">🎲</span> Random
          </button>
        )}
        {VARIANT_IDS.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className={clsx('online-variant-chip', value === v && 'is-active')} onClick={() => onChange(v)}>
            <span aria-hidden="true">{VARIANT_META[v]?.icon}</span> {VARIANT_NAMES[v]}
          </button>
        ))}
      </div>
      {!compact && meta && (
        <div className="online-variant-summary" style={{ borderLeftColor: meta.accent }} role="status">
          <span aria-hidden="true">{meta.icon}</span>
          <b>{value === 'random' ? 'Random' : (VARIANT_NAMES[value] ?? value)}</b>
          <span>{meta.tag}</span>
        </div>
      )}
    </div>
  );
}

function tcCaption(value: string): string {
  const sel = TIME_CONTROLS.find((t) => t.label === value);
  const group = sel?.group ?? '';
  if (value === '∞') return '∞ ' + group + ' — no clock, take your time';
  const m = /^(\d+)\+(\d+)$/.exec(value);
  return m ? value + ' ' + group + ' • ' + m[1] + ' min + ' + m[2] + 's increment' : value + ' ' + group;
}

function TcPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const groups = ['Bullet', 'Blitz', 'Rapid', 'Classical', 'Casual'];
  return (
    <div className="online-field">
      <span className="online-field-label">Time control</span>
      <div className="online-tc-matrix" role="radiogroup" aria-label="Time control">
        {groups.map((g) => (
          <div key={g} className="online-tc-row">
            <span className="online-tc-group">{g}</span>
            <span className="online-tc-pills">
              {TIME_CONTROLS.filter((t) => t.group === g).map((t) => (
                <button key={t.label} type="button" role="radio" aria-checked={value === t.label} title={tcCaption(t.label)} className={clsx('online-tc-pill', value === t.label && 'is-active')} onClick={() => onChange(t.label)}>
                  {t.label === '∞' ? '∞ No clock' : t.label}
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="online-tc-caption" role="status">{tcCaption(value)}</div>
    </div>
  );
}

function VariantConfigControls(p: {
  variant: string;
  reverseMode: 'rotate' | 'extra'; setReverseMode: (v: 'rotate' | 'extra') => void;
  threeCheck: boolean; setThreeCheck: (v: boolean) => void;
  rushTarget: number; setRushTarget: (v: number) => void;
  progSubmode: 'marseillais' | 'progressive'; setProgSubmode: (v: 'marseillais' | 'progressive') => void;
  monoDraftMode: 'independent' | 'mirror' | 'preset'; setMonoDraftMode: (v: 'independent' | 'mirror' | 'preset') => void;
  presetId: string; setPresetId: (v: string) => void;
}) {
  if (p.variant === 'classic') {
    return (
      <div className="online-field">
        <span className="online-field-label">Reverse card mode</span>
        <div className="inline-seg-row" role="radiogroup" aria-label="Reverse card mode">
          <button type="button" role="radio" aria-checked={p.reverseMode === 'rotate'} className={clsx('opt inline-seg-btn', p.reverseMode === 'rotate' && 'opt-active')} onClick={() => p.setReverseMode('rotate')}>🔄 Rotate sides</button>
          <button type="button" role="radio" aria-checked={p.reverseMode === 'extra'} className={clsx('opt inline-seg-btn', p.reverseMode === 'extra' && 'opt-active')} onClick={() => p.setReverseMode('extra')}>⏩ Extra turn</button>
        </div>
      </div>
    );
  }
  if (p.variant === 'royal') {
    return (
      <div className="online-field">
        <span className="online-field-label">Royal Queen options</span>
        <RuleToggle label="♛ Three-check win" sub={p.threeCheck ? 'First to give three checks wins.' : 'Win by checkmate or queen capture only.'} on={p.threeCheck} onChange={p.setThreeCheck} />
      </div>
    );
  }
  if (p.variant === 'mono') {
    return (
      <div className="online-field">
        <span className="online-field-label">Draft mode</span>
        <div className="inline-seg-row" role="radiogroup" aria-label="Draft mode">
          {([['independent', 'Independent (simultaneous)'], ['mirror', 'Mirror (White designs, both use it)'], ['preset', 'Preset armies']] as const).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={p.monoDraftMode === id} className={clsx('opt inline-seg-btn', p.monoDraftMode === id && 'opt-active')} onClick={() => p.setMonoDraftMode(id)}>{label}</button>
          ))}
        </div>
        {p.monoDraftMode === 'preset' && (
          <div className="inline-seg-row mt-2">
            {['standard', 'balanced', 'rookwall', 'knightswarm', 'bishopbattery'].map((id) => (
              <button key={id} type="button" aria-pressed={p.presetId === id} className={clsx('opt inline-seg-btn', p.presetId === id && 'opt-active')} onClick={() => p.setPresetId(id)}>{id}</button>
            ))}
          </div>
        )}
        {p.monoDraftMode === 'independent' && <p className="online-side-note mt-1">Both players draft secretly, then armies are revealed together.</p>}
      </div>
    );
  }
  if (p.variant === 'rush') {
    return (
      <div className="online-field">
        <span className="online-field-label">Checks to win: <b>{p.rushTarget}</b></span>
        <input type="range" min={5} max={15} value={p.rushTarget} onChange={(e) => p.setRushTarget(Number(e.target.value))} aria-label="Checks to win" className="online-range" />
      </div>
    );
  }
  if (p.variant === 'progressive') {
    return (
      <div className="online-field">
        <span className="online-field-label">Sub-mode</span>
        <div className="inline-seg-row" role="radiogroup" aria-label="Progressive sub-mode">
          <button type="button" role="radio" aria-checked={p.progSubmode === 'marseillais'} className={clsx('opt inline-seg-btn', p.progSubmode === 'marseillais' && 'opt-active')} onClick={() => p.setProgSubmode('marseillais')}>Marseillais (1,2,2,2…)</button>
          <button type="button" role="radio" aria-checked={p.progSubmode === 'progressive'} className={clsx('opt inline-seg-btn', p.progSubmode === 'progressive' && 'opt-active')} onClick={() => p.setProgSubmode('progressive')}>Progressive (1,2,3,4…)</button>
        </div>
      </div>
    );
  }
  return null;
}

function RuleToggle({ label, sub, on, onChange, disabled }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={clsx('online-rule-switch', on && 'is-on', disabled && 'is-disabled')}>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="online-switch" onClick={() => onChange(!on)}><i aria-hidden="true" /></button>
      <span className="online-rule-text"><b>{label}</b>{sub && <small>{sub}</small>}</span>
    </div>
  );
}
