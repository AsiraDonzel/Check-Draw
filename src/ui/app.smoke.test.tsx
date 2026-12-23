// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../App';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

describe('App smoke', () => {
  it('starts a game and plays several turns with no console errors', async () => {
    localStorage.setItem('checkdraw.save.v1', JSON.stringify({ settings: { difficulty: 'easy', reverseMode: 'rotate', hardMode: false, animations: false, sound: false, colorblind: false, playerColor: 'w' }, game: null }));
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { if (!String(a[0]).includes('not wrapped in act')) errors.push(a); });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<App />); });
    expect(host.textContent).toContain('Start Game');
    const start = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Start Game'))!;
    await act(async () => { start.click(); });
    expect(host.querySelectorAll('.sq').length).toBe(64);
    const seen = new Set<string>();
    for (let turn = 0; turn < 12; turn++) {
      for (let i = 0; i < 80; i++) {
        await wait(150);
        const txt = host.textContent ?? '';
        // manual card draw: the human must click the deck themselves
        const drawBtn = host.querySelector('button[aria-label="Draw a card from the deck"]:not(:disabled)') as HTMLElement | null;
        if (drawBtn) await act(async () => { drawBtn.click(); });
        // answer prompts
        const pick = host.querySelector('.card-overlay .pick-btn') as HTMLElement | null;
        if (pick) await act(async () => { pick.click(); });
        if (host.querySelector('.board-banner')) {
          const sqs = [...host.querySelectorAll('.sq')] as HTMLElement[];
          for (let k = 0; k < 40 && host.querySelector('.board-banner'); k++) {
            await act(async () => { sqs[Math.floor(Math.random() * 64)].click(); });
            await act(async () => { sqs[Math.floor(Math.random() * 64)].click(); });
            await wait(700);
          }
        }
        if (txt.includes('Placement mode')) {
          await act(async () => { (host.querySelector('.panel .pick-btn') as HTMLElement).click(); });
          await act(async () => { (host.querySelector('.sq-glow') as HTMLElement).click(); });
          const conf = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Confirm')!;
          await act(async () => { conf.click(); });
        }
        if (host.querySelector('.over-banner')) break;
        if (txt.includes('Your move')) break;
      }
      if (host.querySelector('.over-banner')) break;
      const sqs = [...host.querySelectorAll('.sq')] as HTMLElement[];
      let moved = false;
      for (let t = 0; t < 120 && !moved; t++) {
        await act(async () => { sqs[Math.floor(Math.random() * 64)].click(); });
        const dests = [...host.querySelectorAll('.dot, .ring')];
        if (dests.length) {
          await act(async () => { (dests[Math.floor(Math.random() * dests.length)].parentElement as HTMLElement).click(); });
          moved = true;
        }
      }
      const promo = host.querySelector('.modal-back .pick-btn') as HTMLElement | null;
      if (promo) await act(async () => { promo.click(); });
      host.querySelectorAll('.last-card b').forEach((b) => seen.add(b.textContent ?? ''));
    }
    console.log('cards seen', [...seen]);
    expect(localStorage.getItem('checkdraw.save.v1')).toContain('"fen"');
    root.unmount();
    spy.mockRestore();
    expect(errors).toEqual([]);
  }, 120000);
});
