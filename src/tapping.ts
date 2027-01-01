/** Shared rules for picking a grave with one tap, on the plan and on the aerial photo. */

/** How far (screen px) from a grave a tap may land and still pick it. */
export const tapReach = (pointerType: string) => (pointerType === "mouse" ? 4 : 22);

/** From this drawn width a grave is easy to hit, so a tap inside another one isn't "near". */
export const EASY_TAP_PX = 28;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Part of the map not covered by the search bar and buttons. */
export function safeInsets(wrap: Element | null): Insets {
  const bar = wrap?.querySelector(".map-top");
  return { top: (bar?.clientHeight ?? 48) + 28, right: 92, bottom: 48, left: 36 };
}

/**
 * Where a grave at screen point (x, y) should end up: where it already is when it can be
 * seen, just inside the clear area when something covers it, or the middle when it's far off.
 */
export function revealPoint(x: number, y: number, w: number, h: number, pad: Insets): [number, number] {
  const midX = (pad.left + w - pad.right) / 2, midY = (pad.top + h - pad.bottom) / 2;
  const far = x < -w * 0.1 || y < -h * 0.1 || x > w * 1.6 || y > h * 2.5;
  if (far) return [midX, midY];
  const into = (v: number, lo: number, hi: number, mid: number) =>
    lo >= hi ? mid : v < lo ? lo + (hi - lo) * 0.12 : v > hi ? hi - (hi - lo) * 0.12 : v;
  return [into(x, pad.left, w - pad.right, midX), into(y, pad.top, h - pad.bottom, midY)];
}
