/** What the face adds while someone talks to it. */
export interface ListenPose { up: number; down: number; smile: number; lead: number; blink: number }

/** Quieter than this share of the voice's own peak counts as a pause, so a loud room still has pauses. */
const HUSH = .26;
/** A pause this long earns a slow blink. The turn itself ends after 0.8 seconds of quiet. */
const PAUSE = .22;
/** Close, hold and open, in seconds. The eyes stay shut for about a third of a second. */
const CLOSE = .15, HOLD = .24, OPEN = .27;
const LIFT = 1.1;

function ease(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * A listener's face. A faint smile sits on one side while the other person talks. Their pauses bring a slow blink
 * with the brows easing down, then a small lift. Nothing here is random and it never moves the jaw.
 */
export class ListenFace {
  private active = false;
  private since = 0;
  private quiet = 0;
  private level = 0;
  private peak = 0;
  private smile = 0;
  private lead = -1;
  private blinkAt = Infinity;
  private nextBlink = 0;
  private liftAt = Infinity;
  private nextLift = 0;

  /** Speech is confirmed, so a cough or a door does not start this. */
  hear(): void {
    this.quiet = 0;
    if (this.active) return;
    this.active = true;
    this.since = this.level = this.peak = 0;
    this.lead = -this.lead;
    this.nextBlink = 1;
    this.nextLift = 1.8;
    this.blinkAt = this.liftAt = Infinity;
  }

  /** `on` is false when something else owns the face. `mic` is the loudness of the other voice, 0 to 1. */
  step(dt: number, on: boolean, mic: number): ListenPose {
    if (!on) this.active = false;
    if (this.active) {
      this.since += dt;
      this.level += (mic - this.level) * (1 - Math.exp(-dt * (mic > this.level ? 30 : 14)));
      this.peak = Math.max(this.level, this.peak * Math.exp(-dt * .2));
      this.quiet = this.level < Math.max(.03, HUSH * this.peak) ? this.quiet + dt : 0;
      if (this.quiet > 1.6) this.active = false;
      // Someone who never pauses still gets a blink, on a softer word.
      const late = this.since > this.nextBlink + 5 && this.level < .8 * this.peak;
      if (this.since > this.nextBlink && (this.quiet > PAUSE || late)) {
        this.blinkAt = this.since;
        this.nextBlink = this.since + 3.6;
        this.nextLift = Math.max(this.nextLift, this.since + 3);
      } else if (this.since > this.nextLift && this.quiet === 0 && this.level > .85 * this.peak) {
        // A stressed word raises the brows by itself.
        this.liftAt = this.since;
        this.nextLift = this.since + 3.4;
      }
    }
    this.smile += ((this.active ? 1 : 0) - this.smile) * (1 - Math.exp(-dt * (this.active ? 2.2 : 5)));
    const t = this.active ? this.since - this.blinkAt : -1, shut = CLOSE + HOLD;
    const blink = ease(t / CLOSE) * (1 - ease((t - shut) / OPEN));
    const down = ease(t / shut) * (1 - ease((t - shut) / .3));
    const rise = (at: number): number => ease(at / .22) * (1 - ease((at - .5) / (LIFT - .5)));
    const up = Math.max(rise(t - shut - .1), this.active ? .8 * rise(this.since - this.liftAt) : 0);
    return { up: .5 * up, down: .3 * down, smile: .2 * this.smile, lead: 2 * this.lead, blink: .97 * blink };
  }
}
