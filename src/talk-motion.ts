import type { FeelingId } from "./engine";
import { Spring } from "./spring";

const deg = Math.PI / 180;
/** Quieter than this counts as a pause. */
const QUIET = 0.06;
/** A pause this long ends the phrase, in seconds. */
const BREATH = 0.45;

export interface TalkFrame { pitch: number; yaw: number; roll: number; lift: number; lean: number; loud: number; active: number }

/**
 * How a head moves while it talks. It follows the voice, not a clock: the chin dips on louder words, the head
 * comes up and tips to one side for each phrase, then settles in the pause. The next phrase tips the other way.
 */
export class TalkMotion {
  private phrase = new Spring();
  private turn = new Spring(1);
  private tilt = new Spring(1);
  private way = 1;
  private loud = 0;
  private quiet = Infinity;

  /**
   * `level` is the loudness now, 0 to 1, or null with no voice. `size` scales the movement to the mood. A reply planned
   * from its words picks the `head` angle for each phrase, and the head keeps it through the pauses.
   */
  step(dt: number, level: number | null, size: number, head?: { side: number; turn: number; tilt: number }): TalkFrame {
    const heard = level ?? 0;
    if (head?.side) {
      this.way = head.side;
      this.quiet = 0;
    } else if (heard > QUIET) {
      if (this.quiet > BREATH) this.way = -this.way;
      this.quiet = 0;
    } else this.quiet += dt;
    // Rise fast enough to land with the word and fall slower, so syllables join up.
    this.loud += (heard - this.loud) * (1 - Math.exp(-dt * (heard > this.loud ? 22 : 7)));
    const phrase = this.phrase.step(this.quiet < BREATH ? 1 : 0, dt, 5.5);
    // A planned angle is wider, so it moves a little faster to arrive with its first words.
    const rate = head?.side ? 5.5 : 4;
    const turn = this.turn.step(this.way * (head?.side ? head.turn : 1), dt, rate);
    const tilt = this.tilt.step(this.way * (head?.side ? head.tilt : 1), dt, rate);
    const dip = this.loud ** 1.4;
    return {
      pitch: deg * size * (2.6 * phrase - 9 * dip),
      yaw: deg * size * 2.4 * turn * phrase,
      roll: deg * size * 2.6 * tilt * phrase,
      lift: size * (0.008 * phrase - 0.008 * dip),
      lean: size * 0.03 * phrase,
      loud: this.loud,
      active: phrase,
    };
  }
}

/** How much a mood grows or calms the movement. Moods left out keep it as it is. */
const LIVELY: Partial<Record<FeelingId, number>> = {
  delighted: 1.3, startled: 1.35, amazed: 1.35, angry: 1.3, indignant: 1.3, furious: 1.45, scream: 1.45, afraid: 1.3,
  curious: 1.15, flirty: 1.15, smitten: 1.15, stern: .85, deflated: .7,
  sleepy: .46, excited: 1.4, bored: .55, laughing: 1.32, relieved: .78, unimpressed: .62,
};
export function liveliness(mix: Partial<Record<FeelingId, number>>): number {
  let size = 1;
  for (const [id, weight] of Object.entries(mix)) size += ((LIVELY[id as FeelingId] ?? 1) - 1) * weight;
  return size;
}
