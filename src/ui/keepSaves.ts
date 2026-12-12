// Keeping saves on iPhone and iPad (beta, Dec 12). Safari's tracking prevention deletes a site's script-written storage
// (localStorage, where every save lives) after 7 days without the player using the site; a web app added to the Home
// Screen is exempt (https://webkit.org/tracking-prevention/). So:
//   1. ask the browser to keep this site's storage (navigator.storage.persist; browsers may say no, which is fine), and
//   2. on iPhone/iPad in the browser (not the Home Screen app), the home screen shows "Keep your saves", once dismissed
//      it stays hidden (ce.homeTip).
const TIP_KEY = 'ce.homeTip';

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isAppleTouch(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

/** Should the home screen offer "Add to Home Screen"? Not inside the installed app, and not once dismissed. */
export function wantsHomeScreenTip(o: { ua: string; maxTouchPoints: number; standalone: boolean; dismissed: boolean }): boolean {
  return isAppleTouch(o.ua, o.maxTouchPoints) && !o.standalone && !o.dismissed;
}

export function runningInstalled(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone) return true;
  try {
    return ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches);
  } catch {
    return false;
  }
}

export function homeTipDismissed(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === 'done';
  } catch {
    return false;
  }
}

export function dismissHomeTip(): void {
  try {
    localStorage.setItem(TIP_KEY, 'done');
  } catch {
    /* private mode */
  }
}

/** Ask once per load for storage the browser will not clear by itself. Resolves to the browser's answer (false if unknown). */
export async function askToKeepSaves(): Promise<boolean> {
  try {
    const s = navigator.storage;
    if (!s?.persist) return false;
    if (await s.persisted?.()) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
