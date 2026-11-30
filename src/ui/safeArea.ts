/**
 * Screen edges the game must keep its touch controls away from.
 *
 * Android browsers (and installed web apps) can draw their bottom bar or gesture bar over the page, and phones with
 * a notch or home indicator report the covered strip as a "safe area" inset. We read it once from CSS (a hidden
 * probe padded with `env(safe-area-inset-bottom)`) and re-read it when the screen changes.
 */
let probe: HTMLDivElement | null = null;

/** Covered strip at the bottom of the screen, in CSS pixels (0 when nothing covers it). */
export function safeBottom(): number {
  if (typeof document === 'undefined') return 0;
  if (!probe) {
    probe = document.createElement('div');
    probe.className = 'safe-probe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
  }
  const v = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  return Math.max(0, Math.min(80, v));
}

