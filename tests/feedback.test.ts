import { describe, expect, it, vi } from 'vitest';
import { MAX_PROBLEMS, NUDGE_AFTER_RUNS, feedbackText, shareFeedback, wantsFeedbackNudge } from '../src/ui/feedback';
import { isAppleTouch, wantsHomeScreenTip } from '../src/ui/keepSaves';

const err = (i: number) => ({ t: Date.UTC(2026, 11, 12, 10, i), app: '0.95.0', msg: `boom ${i}`, where: 'game frame' });

describe('send feedback (beta, Dec 12)', () => {
  it('puts the tester\'s words first, then version, device, playtest summary and the newest problems', () => {
    const t = feedbackText({ version: '0.95.0', device: 'iPhone', play: '3 runs, 12 min', errors: [err(1), err(2)], now: new Date(Date.UTC(2026, 11, 12)) });
    const lines = t.split('\n');
    expect(lines[0]).toBe('Creature Evolution feedback');
    expect(lines[1]).toMatch(/write here/);
    expect(t).toMatch(/v0\.95\.0 · iPhone · 2026-12-12/);
    expect(t).toMatch(/3 runs, 12 min/);
    expect(t.indexOf('boom 2')).toBeLessThan(t.indexOf('boom 1')); // newest first
  });
  it('keeps the report short: at most a few problems, long lines cut', () => {
    const many = Array.from({ length: 12 }, (_, i) => err(i));
    many[11].msg = 'x'.repeat(500);
    const t = feedbackText({ version: '1', device: 'd', play: 'p', errors: many });
    expect((t.match(/^- /gm) ?? []).length).toBe(MAX_PROBLEMS);
    expect(t).toMatch(/newest 5 of 12/);
    expect(Math.max(...t.split('\n').map((l) => l.length))).toBeLessThanOrEqual(160);
  });
  it('says so when there are no problems', () => {
    expect(feedbackText({ version: '1', device: 'd', play: 'p', errors: [] })).toMatch(/No problems noted/);
  });
  it('opens the share sheet; copies where there is none; a closed sheet is not an error', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await shareFeedback('hi', { share } as unknown as Navigator)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Creature Evolution feedback', text: 'hi' });
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await shareFeedback('hi', { clipboard: { writeText } } as unknown as Navigator)).toBe('copied');
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    expect(await shareFeedback('hi', { share: vi.fn().mockRejectedValue(abort), clipboard: { writeText } } as unknown as Navigator)).toBe('cancelled');
    expect(await shareFeedback('hi', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } } as unknown as Navigator)).toBe('failed');
  });
});

describe('keeping saves on iPhone and iPad', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
  it('knows Apple touch devices, iPadOS (a "Mac" with touch) too', () => {
    expect(isAppleTouch(IPHONE, 5)).toBe(true);
    expect(isAppleTouch(IPAD, 5)).toBe(true);
    expect(isAppleTouch(IPAD, 0)).toBe(false); // a real Mac
    expect(isAppleTouch(ANDROID, 5)).toBe(false);
  });
  it('offers the Home Screen only in the browser, and not once dismissed', () => {
    expect(wantsHomeScreenTip({ ua: IPHONE, maxTouchPoints: 5, standalone: false, dismissed: false })).toBe(true);
    expect(wantsHomeScreenTip({ ua: IPHONE, maxTouchPoints: 5, standalone: true, dismissed: false })).toBe(false);
    expect(wantsHomeScreenTip({ ua: IPHONE, maxTouchPoints: 5, standalone: false, dismissed: true })).toBe(false);
    expect(wantsHomeScreenTip({ ua: ANDROID, maxTouchPoints: 5, standalone: false, dismissed: false })).toBe(false);
  });
});

describe('the one-time feedback ask on the death screen', () => {
  it('comes after a few runs, once', () => {
    expect(NUDGE_AFTER_RUNS).toBe(3);
    expect(wantsFeedbackNudge(2, false)).toBe(false);
    expect(wantsFeedbackNudge(3, false)).toBe(true);
    expect(wantsFeedbackNudge(10, true)).toBe(false);
  });
});
