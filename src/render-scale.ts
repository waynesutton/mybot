/**
 * How sharp to draw while an avatar rests, from 1 (every pixel) down to .6. A smaller picture stays only if it made
 * the avatar smoother. When the wait comes from somewhere else, such as a 30 fps battery saver or the camera, full
 * sharpness returns and stays. Drags and pinches have their own quick rule in the engine.
 */
const LEVELS = [1, .85, .72, .6];
/** Judge a second of frames at a time by its middle frame, so one hitch cannot decide. */
const WINDOW = 1000, FEWEST = 4;
/** Slower than this is worth a try, about 41 fps. Past ROUGH, motion matters more than detail. */
const SLOW = 24, ROUGH = 45, SMOOTH = 20;
/** A try has to cut the frame time by this much to stay. */
const GAIN = .88;
/** Below this many drawn pixels for each CSS pixel, softness shows. Only a rough frame rate goes further. */
const CRISP = 1.25;
const WAIT = 8000, LONGEST = 120000;

export class RenderScale {
  scale = 1;
  private frames: number[] = [];
  private since = 0;
  private slow = 0;
  private avatar = "";
  private size = "";
  /** The size and frame time to go back to if this try does not help. */
  private trial: { from: number; ms: number; up: boolean } | null = null;
  /** The frame time when a smaller picture last failed to help. */
  private stuck = 0;
  private wait = WAIT;
  private riseAt = 0;

  /** Start judging again without changing the picture, after a drag or a hidden tab. */
  pause(now: number): void { this.frames.length = 0; this.since = now; this.slow = 0; }

  /** Another avatar or canvas size has its own cost, so older results no longer count. A new avatar starts sharp. */
  step(now: number, ms: number, density: number, avatar: string, size: string): number {
    if (avatar !== this.avatar || size !== this.size) {
      if (avatar !== this.avatar) this.scale = 1;
      this.avatar = avatar; this.size = size; this.trial = null; this.stuck = 0; this.wait = WAIT; this.riseAt = now + WAIT;
      this.pause(now);
      return this.scale;
    }
    if (!(ms > 0 && ms < 1000)) { this.pause(now); return this.scale; }
    this.frames.push(ms);
    if (now - this.since < WINDOW || this.frames.length < FEWEST) return this.scale;
    const sorted = this.frames.sort((a, b) => a - b), middle = sorted[sorted.length >> 1];
    this.judge(now, middle, density);
    this.frames.length = 0; this.since = now;
    return this.scale;
  }

  private judge(now: number, ms: number, density: number): void {
    const trial = this.trial; this.trial = null;
    if (trial?.up && ms > Math.max(SLOW, trial.ms / GAIN)) {
      // Sharper was too slow. Go back and leave it longer each time.
      this.scale = trial.from; this.wait = Math.min(LONGEST, this.wait * 2); this.riseAt = now + this.wait; this.slow = 0;
      return;
    }
    if (trial && !trial.up && ms > trial.ms * GAIN) {
      // A display shows whole refreshes, so one step can look like no gain. Try the next before giving up.
      const next = this.smaller(ms, density);
      if (next) { this.trial = trial; this.scale = next; return; }
      this.scale = trial.from; this.stuck = trial.ms; this.slow = 0;
      return;
    }
    if (ms < SMOOTH) this.stuck = 0;   // it recovered, so the next slowdown gets its own try
    if (trial) this.riseAt = now + (trial.up ? 2 * WINDOW : this.wait);
    if (trial?.up && ms > SLOW) this.stuck = ms;   // sharper cost nothing, so something else sets the pace
    this.slow = ms > SLOW ? this.slow + 1 : 0;
    // Two slow seconds in a row, so loading an avatar does not count.
    if (this.slow > 1 && ms > this.stuck * 1.3) {
      const next = this.smaller(ms, density);
      if (next) { this.trial = { from: this.scale, ms, up: false }; this.scale = next; return; }
    }
    if (this.scale < 1 && now >= this.riseAt) {
      this.trial = { from: this.scale, ms, up: true };
      this.scale = LEVELS[LEVELS.indexOf(this.scale) - 1];
    }
  }

  /** From every pixel, go straight to about half of them. */
  private smaller(ms: number, density: number): number | undefined {
    const least = ms > ROUGH ? 0 : CRISP / density;
    return LEVELS.find(level => level < this.scale && level <= .72 && level >= least);
  }
}
