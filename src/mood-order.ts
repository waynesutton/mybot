/**
 * When each part of a face takes up a new mood. The eyes answer first, the lips follow, then the brows, and the
 * heavy head comes last. `after` is in seconds and `rate` is the exponential ease per second.
 */
export const MOOD_PARTS = {
  eyes: { after: 0, rate: 14 },
  mouth: { after: .07, rate: 14 },
  brows: { after: .17, rate: 9 },
  head: { after: .1, rate: 14 },
} as const;
export type MoodPart = keyof typeof MOOD_PARTS;
const PARTS = Object.keys(MOOD_PARTS) as MoodPart[];
/** Every part at this rate, with no wait. */
const TOGETHER = 14;

/** Eases four copies of a mood pose, one per part, so a shape can follow whichever part of the face it sits on. */
export class MoodOrder<Pose extends { [K in keyof Pose]: number }> {
  readonly eyes: Pose; readonly mouth: Pose; readonly brows: Pose; readonly head: Pose;
  private keys: (keyof Pose)[];
  private aim: Record<MoodPart, Pose>;
  private due: Record<MoodPart, number> = { eyes: 0, mouth: 0, brows: 0, head: 0 };
  private wanted: Pose;
  private clock = 0;

  constructor(rest: Pose) {
    this.keys = Object.keys(rest) as (keyof Pose)[];
    this.eyes = { ...rest }; this.mouth = { ...rest }; this.brows = { ...rest }; this.head = { ...rest };
    this.aim = { eyes: rest, mouth: rest, brows: rest, head: rest };
    this.wanted = rest;
  }

  /** `together` moves the whole face at once, for camera tracking and for faces with no separate parts. */
  step(want: Pose, dt: number, together: boolean): void {
    this.clock += dt;
    if (want !== this.wanted) {
      this.wanted = want;
      // A part that is still waiting keeps its turn, so quick changes cannot hold it back.
      for (const part of PARTS) if (this.due[part] <= this.clock) this.due[part] = this.clock + MOOD_PARTS[part].after;
    }
    for (const part of PARTS) {
      if (together || this.due[part] <= this.clock) this.aim[part] = want;
      const pose = this[part], aim = this.aim[part], k = 1 - Math.exp(-dt * (together ? TOGETHER : MOOD_PARTS[part].rate));
      for (const key of this.keys) pose[key] = (pose[key] + (aim[key] - pose[key]) * k) as Pose[keyof Pose];
    }
  }
}
