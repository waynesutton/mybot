import type { Pt } from "./camhub";

// Face Landmarker has no tongue category. Look for a continuous patch
// extending below the lip, relative to the skin on either side of it.
// The 32 x 16 crop is one mouth wide and starts above the lower lip.
export function tonguePatch(pixels: Uint8ClampedArray): number {
  function colour(x: number, y: number) {
    const i = 4 * (y * 32 + x);
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    if (r < 32 || r + g + b < 70 || pixels[i + 3] < 255) return;
    return (r + b - 2 * g) / (r + g + b);
  }
  // Follow a connected band as it moves sideways. Allow one weak row
  // from glare, but never count scattered pixels as tongue width.
  let rows = 0, misses = 0, left = 11, right = 20;
  for (let y = 2; y < 14; y++) {
    const l = colour(4, y), r = colour(27, y);
    if (l === undefined || r === undefined) break;
    const limit = Math.max(.06, .055 + (l + r) / 2);
    let start = 6, found = false;
    for (let x = 6; x <= 26; x++) {
      if (x < 26 && (colour(x, y) ?? 0) > limit) continue;
      if (x - start >= 6 && Math.min(right + 1, x) - Math.max(left, start) >= 2) {
        left = start; right = x - 1;
        found = true;
        break;
      }
      start = x + 1;
    }
    if (found) rows++;
    else if (++misses > 1) break;
  }
  return Math.max(0, Math.min(1, (rows - 6) / 2.5));
}

// An incisor shows as a short, continuous strip between darker lips.
// Compare adjacent rows in the same frame so the test follows exposure.
export function incisorPatch(pixels: Uint8ClampedArray): number {
  // The inner upper lip is at row seven. Lower rows often catch lip gloss.
  let best = 0;
  for (let y = 6; y <= 8; y++) {
    let run = 0;
    for (let x = 5; x <= 26; x++) {
      const i = 4 * (32 * y + x);
      const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
      // A highlight on a glossy lip is often just as bright. Require
      // darker borders above and below and less red than the upper lip.
      const above = Math.min(pixels[i-127], pixels[i-255], pixels[i-383]);
      const below = Math.min(pixels[i+129], pixels[i+257], pixels[i+385]);
      const contrast = g - Math.max(above, below);
      const lipR = pixels[i-384], lipG = pixels[i-383];
      // A camera can blend a thin tooth edge with the lip underneath.
      // Compare colour proportions as well as absolute channel values.
      const pale = r - g < lipR - lipG - 9 || g * lipR > r * (lipG + .085 * lipR);
      if (g > 42 && g > .71 * r && b > .63 * r && contrast > Math.max(9, .085 * g) && pale) {
        run++;
        best = Math.max(best, run);
      } else run = 0;
    }
  }
  return Math.min(1, Math.max(0, (best - 2) / 4));
}

export function mouthReader() {
  let ctx: CanvasRenderingContext2D | null = null;
  return (video: HTMLVideoElement, points: Pt[], cue: "tongue" | "incisors"): number => {
    const a = points[78], b = points[308];
    const lip = cue === "tongue" ? points[17] : points[13];
    if (!a || !b || !lip || video.readyState < 2) return 0;
    const w = video.videoWidth, h = video.videoHeight;
    const dx = (b.x - a.x) * w, dy = (b.y - a.y) * h;
    const span = Math.hypot(dx, dy);
    if (!(span >= (cue === "incisors" ? 24 : 26)) || !Number.isFinite(lip.x + lip.y + span)) return 0;
    if (!ctx) {
      const crop = document.createElement("canvas");
      crop.width = 32; crop.height = 16;
      ctx = crop.getContext("2d", { willReadFrequently: true });
      if (!ctx) return 0;
    }
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 32, 16);
      ctx.translate(16, cue === "tongue" ? 5 : 7);
      ctx.rotate(-Math.atan2(dy, dx));
      ctx.scale(32 / span, 32 / span);
      ctx.drawImage(video, -lip.x * w, -lip.y * h, w, h);
      const pixels = ctx.getImageData(0, 0, 32, 16).data;
      return cue === "tongue" ? tonguePatch(pixels) : incisorPatch(pixels);
    } catch {
      // A camera switch can invalidate the current frame.
      return 0;
    } finally {
      ctx.resetTransform();
      ctx.clearRect(0, 0, 32, 16);
    }
  };
}
