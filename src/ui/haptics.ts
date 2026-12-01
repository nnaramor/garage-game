/**
 * A short buzz. Android browsers have the vibration API. iPhones don't, but on iOS 18 and later, flipping a
 * native switch control gives a tick of haptic feedback, so we flip a hidden one. iOS only does that inside a
 * tap, so a buzz that isn't caused by a tap (your turn coming up) may stay silent on an iPhone.
 */
let sw: HTMLLabelElement | null = null;

function iosSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (sw?.isConnected) return sw;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  sw = label;
  return label;
}

export type Buzz = 'turn' | 'bad';

export function buzz(kind: Buzz) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'bad' ? [35, 70, 35] : 18);
      return;
    }
    const s = iosSwitch();
    if (!s) return;
    s.click();
    if (kind === 'bad') window.setTimeout(() => s.click(), 110);
  } catch {
    // No haptics here; nothing to do.
  }
}
