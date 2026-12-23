/* Tiny WebAudio synth: soft click, swoosh, thud, chime. Toggleable. */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur: number, vol: number, from: number, to: number, delay = 0) {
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
  f.type = 'bandpass';
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export type Sfx = 'move' | 'capture' | 'card' | 'chime' | 'check' | 'fizzle' | 'win' | 'lose' | 'reserve' | 'drop' | 'turn';

export function play(name: Sfx) {
  if (!enabled) return;
  switch (name) {
    case 'move':
      tone(520, 0.07, 'triangle', 0.12, 0, 380);
      break;
    case 'capture':
      tone(110, 0.22, 'sine', 0.4, 0, 55);
      noise(0.08, 0.15, 1800, 600);
      break;
    case 'card':
      noise(0.28, 0.18, 400, 3200);
      break;
    case 'chime':
      tone(784, 0.5, 'sine', 0.14);
      tone(1175, 0.6, 'sine', 0.1, 0.09);
      tone(1568, 0.7, 'sine', 0.07, 0.18);
      break;
    case 'check':
      tone(440, 0.15, 'square', 0.06);
      tone(330, 0.25, 'square', 0.06, 0.12);
      break;
    case 'fizzle':
      tone(300, 0.3, 'sawtooth', 0.05, 0, 90);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, i * 0.12));
      break;
    case 'lose':
      [392, 330, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, i * 0.18));
      break;
    case 'reserve':
      // soft chime when a captured piece lands in the Crazyhouse reserve
      tone(988, 0.35, 'sine', 0.09);
      tone(1319, 0.45, 'sine', 0.07, 0.07);
      break;
    case 'drop':
      tone(330, 0.12, 'triangle', 0.12, 0, 520);
      tone(1175, 0.3, 'sine', 0.06, 0.08);
      break;
    case 'turn':
      // soft two-note cue signalling the multi-move turn has switched sides
      tone(587, 0.16, 'sine', 0.1);
      tone(880, 0.22, 'sine', 0.09, 0.1);
      break;
  }
}

export function unlockAudio() {
  ac();
}
