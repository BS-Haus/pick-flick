// Tiny physics runtime for gestures: a body with mass on a spring, stepped on one
// shared requestAnimationFrame loop. Motion has no duration; it ends when the body
// settles. Parameters come from the `feel` vocabulary (mass, stiffness k, damping c).

export type Feel = { m: number; k: number; c: number };

// snappy: 3.4 Hz, ζ 0.82, ~1% overshoot. Things moving out of the way.
export const SNAPPY: Feel = { m: 1, k: 456.4, c: 35.04 };
// solid: mass 2, 2.2 Hz, ζ 0.88. Something you let go of, landing in its slot with a soft thump.
export const SOLID: Feel = { m: 2, k: 382.2, c: 48.66 };
// weighty: mass 2.6, 1.5 Hz, ζ 0.78. A sheet: carries the flick, settles without bounce you'd notice.
export const WEIGHTY: Feel = { m: 2.6, k: 230.9, c: 38.23 };

export class Body {
  x: number;
  v = 0;
  target: number;
  constructor(
    x: number,
    public feel: Feel,
    public onFrame: (x: number, v: number) => void,
    public onRest?: () => void,
  ) {
    this.x = x;
    this.target = x;
  }
  /** Spring toward a new target, keeping current velocity (interruptible). */
  to(target: number, v = this.v) {
    this.target = target;
    this.v = v;
    if (reduced()) {
      this.x = target;
      this.v = 0;
      this.onFrame(this.x, 0);
      this.onRest?.();
      return;
    }
    loop.add(this);
  }
  /** Finger is down: position is the finger. */
  set(x: number) {
    loop.delete(this);
    this.x = x;
    this.target = x;
    this.onFrame(x, this.v);
  }
  stop() {
    loop.delete(this);
  }
  /** Where it would coast to with velocity v and no spring: x + v·m/c. */
  projected(v: number) {
    return this.x + (v * this.feel.m) / this.feel.c;
  }
  step(dt: number) {
    const { m, k, c } = this.feel;
    const a = (-k * (this.x - this.target) - c * this.v) / m;
    this.v += a * dt;
    this.x += this.v * dt;
  }
  settled() {
    return Math.abs(this.x - this.target) < 0.3 && Math.abs(this.v) < 3;
  }
}

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const loop = (() => {
  const bodies = new Set<Body>();
  let raf = 0;
  let last = 0;
  const tick = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60);
    last = t;
    const sub = Math.max(1, Math.ceil(dt * 240)); // fixed 240 Hz sub-steps
    for (const b of [...bodies]) {
      for (let i = 0; i < sub; i++) b.step(dt / sub);
      if (b.settled()) {
        b.x = b.target;
        b.v = 0;
        bodies.delete(b);
        b.onFrame(b.x, 0);
        b.onRest?.();
      } else b.onFrame(b.x, b.v);
    }
    raf = bodies.size ? requestAnimationFrame(tick) : 0;
  };
  return {
    add(b: Body) {
      bodies.add(b);
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    },
    delete(b: Body) {
      bodies.delete(b);
    },
  };
})();

/** Pointer velocity (px/s) from the last ~80 ms of samples; stale samples count as zero. */
export class Tracker {
  private s: { p: number; t: number }[] = [];
  add(p: number, t: number) {
    this.s.push({ p, t });
    if (this.s.length > 8) this.s.shift();
  }
  velocity(now: number) {
    const s = this.s.filter((q) => now - q.t < 80);
    if (s.length < 2) return 0;
    const a = s[0];
    const b = s[s.length - 1];
    return ((b.p - a.p) / Math.max(1, b.t - a.t)) * 1000;
  }
  reset() {
    this.s = [];
  }
}

export const tick = (ms: number | number[] = 6) => {
  if (typeof navigator !== "undefined") navigator.vibrate?.(ms);
};
