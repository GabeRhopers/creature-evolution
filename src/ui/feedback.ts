// "Send feedback" (beta, Dec 12): a tester's reports used to stay on their device (Options > Beta reports could only copy
// or save them). This builds one short text, the tester's own words first, then the device, the version, the playtest
// summary and the newest problems, and hands it to the phone's share sheet (WhatsApp, Messages, email...). Where there
// is no share sheet (most desktop browsers) the text is copied instead. Nothing is sent anywhere by the game itself.
import type { LoggedError } from './safety';

/** At most this many problems go into one report (newest first), each cut to MAX_LINE characters. */
export const MAX_PROBLEMS = 5;
export const MAX_LINE = 160;

export function feedbackText(o: { version: string; device: string; play: string; errors: LoggedError[]; now?: Date }): string {
  const day = (o.now ?? new Date()).toISOString().slice(0, 10);
  const cut = (s: string) => (s.length > MAX_LINE ? s.slice(0, MAX_LINE - 1) + '…' : s);
  const errs = o.errors.slice(-MAX_PROBLEMS).reverse();
  const lines = [
    'Creature Evolution feedback',
    'What happened, or what would you change? (write here)',
    '',
    '',
    `-- v${o.version} · ${o.device} · ${day}`,
    o.play.trim(),
  ];
  if (errs.length) {
    lines.push('', `Problems on this device (newest ${errs.length} of ${o.errors.length}):`);
    for (const e of errs) lines.push(cut(`- ${new Date(e.t).toISOString().slice(0, 16).replace('T', ' ')} v${e.app}: ${e.msg}${e.where ? ` (${e.where})` : ''}`));
  } else lines.push('', 'No problems noted on this device.');
  return lines.join('\n');
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Open the share sheet with the text, or copy it where there is none. */
export async function shareFeedback(text: string, nav: Navigator = navigator): Promise<ShareResult> {
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'Creature Evolution feedback', text });
      return 'shared';
    } catch (e) {
      // The player closed the sheet: nothing to do. Any other refusal falls back to copying.
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await nav.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// The death-screen nudge (beta, Dec 12): once, after a few runs, the death screen offers SEND FEEDBACK too, since testers
// rarely open Options. Shown once per device (ce.fbNudge).
const NUDGE_KEY = 'ce.fbNudge';
export const NUDGE_AFTER_RUNS = 3;

export function wantsFeedbackNudge(runs: number, alreadyShown: boolean): boolean {
  return !alreadyShown && runs >= NUDGE_AFTER_RUNS;
}

export function feedbackNudgeShown(): boolean {
  try {
    return localStorage.getItem(NUDGE_KEY) === 'shown';
  } catch {
    return true; // no storage: never nag
  }
}

export function markFeedbackNudge(): void {
  try {
    localStorage.setItem(NUDGE_KEY, 'shown');
  } catch {
    /* private mode */
  }
}
