/**
 * Scroll-to-zoom that tracks how far you actually scrolled. A trackpad sends dozens of
 * tiny wheel events per swipe (a mouse notch sends one big one), so each event moves a
 * target zoom by its own distance and the view eases toward that target every frame.
 *
 * "Level" is ln(scale): adding to it multiplies the scale.
 */
const SCROLL_RATE = 0.0018; // one mouse notch (100 px) ≈ ×1.2
const PINCH_RATE = 0.01; // trackpad pinch arrives as small ctrl+wheel deltas
const EASE_MS = 65;

interface Target {
  level: () => number;
  /** Allowed [min, max] level right now. */
  range: () => [number, number];
  /** Set the level, keeping the map point under this screen point where it is. */
  apply: (level: number, clientX: number, clientY: number) => void;
  onStart?: () => void;
  onEnd?: () => void;
}

const limit = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** How far one wheel event zooms, in level units. */
function wheelStep(e: WheelEvent): number {
  const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  return e.ctrlKey ? -limit(px, 30) * PINCH_RATE : -limit(px, 150) * SCROLL_RATE;
}

/** Safari reports trackpad pinches as its own gesture events instead of ctrl+wheel. */
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };

export function attachSmoothZoom(el: HTMLElement | SVGElement, t: Target) {
  let frame = 0, goal = 0, last = 0, x = 0, y = 0;

  const stop = () => {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    t.onEnd?.();
  };
  const tick = (now: number) => {
    const level = t.level(), rest = goal - level;
    const k = 1 - Math.exp(-Math.min(64, Math.max(1, now - last)) / EASE_MS);
    last = now;
    const done = Math.abs(rest) < 0.002;
    t.apply(done ? goal : level + rest * k, x, y);
    if (done) {
      frame = 0;
      t.onEnd?.();
    } else {
      frame = requestAnimationFrame(tick);
    }
  };
  const zoomTo = (level: number, clientX: number, clientY: number) => {
    const [min, max] = t.range();
    goal = Math.max(min, Math.min(max, level));
    x = clientX;
    y = clientY;
    if (frame || Math.abs(goal - t.level()) < 0.002) return;
    t.onStart?.();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const step = wheelStep(e);
    if (step) zoomTo((frame ? goal : t.level()) + step, e.clientX, e.clientY);
  };
  let pinchFrom = 0;
  const touch = navigator.maxTouchPoints > 0; // iPhone/iPad pinches come as pointers
  const onGestureStart = (e: Event) => {
    e.preventDefault();
    pinchFrom = t.level();
  };
  const onGesture = (e: Event) => {
    e.preventDefault();
    const g = e as GestureEvent;
    if (!touch) zoomTo(pinchFrom + Math.log(g.scale), g.clientX, g.clientY);
  };

  const opts = { passive: false } as AddEventListenerOptions;
  const node = el as HTMLElement;
  node.addEventListener("wheel", onWheel, opts);
  node.addEventListener("gesturestart", onGestureStart, opts);
  node.addEventListener("gesturechange", onGesture, opts);
  return {
    stop,
    detach: () => {
      stop();
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("gesturestart", onGestureStart);
      node.removeEventListener("gesturechange", onGesture);
    },
  };
}
