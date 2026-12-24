// Human breathing biomechanics for Act (Light, Mid, Heavy).
// Models asymmetric inhale/exhale waveforms with end-expiratory rest pause,
// early alar (nostril) dilator firing ahead of airflow peak, ribcage and clavicle
// lift, lagged head/neck inertia, and nasal-to-oral transition under exertion.
export type BreathLevel = "light" | "mid" | "heavy";

export const BREATH_ACTIONS: readonly { id: BreathLevel; label: string; dockSub: string; panelSub: string }[] = [
  { id: "light", label: "Light", dockSub: "Calm nasal", panelSub: "Calm" },
  { id: "mid", label: "Mid", dockSub: "Steady breath", panelSub: "Steady" },
  { id: "heavy", label: "Heavy", dockSub: "Workout", panelSub: "Workout" },
];

export interface BreathFrame {
  chest: number;      // 0..1 forward sternum and ribcage expansion
  shoulder: number;   // 0..1 vertical clavicle and trapezius rise
  nostril: number;    // 0..1 nasal alar flare
  cheekIn: number;    // 0..1 subtle buccal draw on deeper inhales
  jaw: number;        // 0..1 oral inhale opening
  funnel: number;     // 0..1 rounded exhale aperture
  pucker: number;     // 0..1 light pursed blow-out exhale
  stretch: number;    // 0..1 mouth corner width on hard inhale
  browIn: number;     // 0..1 exertion inner brow tension
  browDown: number;   // 0..1 subtle fatigue brow knit
  lidEase: number;    // 0..1 soft exhale eyelid ease
  headLift: number;   // world vertical lift
  headLean: number;   // forward lean + inhale recoil
  headPitch: number;  // radians: chin lift on inhale, dip on exhale
  bodyPulse: number;  // signed chest pulse for non-People styles
}

export function zeroBreath(): BreathFrame {
  return {
    chest: 0, shoulder: 0, nostril: 0, cheekIn: 0,
    jaw: 0, funnel: 0, pucker: 0, stretch: 0,
    browIn: 0, browDown: 0, lidEase: 0,
    headLift: 0, headLean: 0, headPitch: 0,
    bodyPulse: 0,
  };
}

interface BreathSpec {
  period: number; inhale: number; pause: number;
  chest: number; shoulder: number; nostril: number; cheekIn: number;
  baseJaw: number; inJaw: number; exFunnel: number; exPucker: number; inStretch: number;
  browIn: number; browDown: number; lidEx: number;
  headLift: number; baseLean: number; inLeanBack: number; pitchIn: number; pitchEx: number;
  bodyAmp: number;
}

const SPECS: Record<BreathLevel, BreathSpec> = {
  light: {
    period: 4.8, inhale: 0.40, pause: 0.12,
    chest: 0.44, shoulder: 0.26, nostril: 0.36, cheekIn: 0,
    baseJaw: 0, inJaw: 0, exFunnel: 0, exPucker: 0, inStretch: 0,
    browIn: 0, browDown: 0, lidEx: 0.055,
    headLift: 0.012, baseLean: 0, inLeanBack: 0.007, pitchIn: 0.016, pitchEx: 0.010,
    bodyAmp: 1.6,
  },
  mid: {
    period: 2.5, inhale: 0.43, pause: 0.05,
    chest: 0.74, shoulder: 0.60, nostril: 0.70, cheekIn: 0.22,
    baseJaw: 0.025, inJaw: 0.135, exFunnel: 0.23, exPucker: 0.08, inStretch: 0.06,
    browIn: 0.05, browDown: 0, lidEx: 0.055,
    headLift: 0.018, baseLean: 0.018, inLeanBack: 0.013, pitchIn: 0.028, pitchEx: 0.020,
    bodyAmp: 2.9,
  },
  heavy: {
    period: 1.40, inhale: 0.45, pause: 0.0,
    chest: 1.08, shoulder: 1.05, nostril: 1.08, cheekIn: 0.48,
    baseJaw: 0.085, inJaw: 0.25, exFunnel: 0.27, exPucker: 0.04, inStretch: 0.14,
    browIn: 0.20, browDown: 0.08, lidEx: 0.10,
    headLift: 0.026, baseLean: 0.042, inLeanBack: 0.024, pitchIn: 0.046, pitchEx: 0.038,
    bodyAmp: 4.6,
  },
};

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

function cycle(time: number, period: number, inhaleFrac: number, pauseFrac: number) {
  const u = ((time % period) + period) % period / period;
  const exhaleEnd = 1 - pauseFrac;
  let vol = 0, inFlow = 0, exFlow = 0;
  if (u < inhaleFrac) {
    const t = u / inhaleFrac;
    vol = 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(t, 0.88));
    inFlow = Math.sin(Math.PI * t);
  } else if (u < exhaleEnd) {
    const t = (u - inhaleFrac) / Math.max(0.05, exhaleEnd - inhaleFrac);
    vol = 0.5 + 0.5 * Math.cos(Math.PI * Math.pow(t, 0.82));
    exFlow = Math.pow(Math.sin(Math.PI * t), 1.15);
  }
  // Real dilator naris flares ~80-120 ms ahead of peak inspiratory airflow.
  const uLead = ((time + period * 0.055) % period + period) % period / period;
  let flare = 0;
  if (uLead < inhaleFrac * 1.08) {
    const tf = clamp01(uLead / (inhaleFrac * 1.08));
    flare = Math.pow(Math.sin(Math.PI * tf), 0.78);
  }
  // Lagged lung volume gives natural head/neck inertia behind the ribcage.
  const uLag = ((time - period * 0.06) % period + period) % period / period;
  let volLag = 0;
  if (uLag < inhaleFrac) {
    const t = uLag / inhaleFrac;
    volLag = 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(t, 0.88));
  } else if (uLag < exhaleEnd) {
    const t = (uLag - inhaleFrac) / Math.max(0.05, exhaleEnd - inhaleFrac);
    volLag = 0.5 + 0.5 * Math.cos(Math.PI * Math.pow(t, 0.82));
  }
  return { vol, volLag, inFlow, exFlow, flare };
}

export function sampleBreath(level: BreathLevel | null, phaseTime: number, reducedMotion = false): BreathFrame {
  if (!level) return zeroBreath();
  const s = SPECS[level];
  const period = reducedMotion && level !== "light" ? s.period * 1.35 : s.period;
  const amp = reducedMotion ? 0.42 : 1;
  const c = cycle(Math.max(0, phaseTime), period, s.inhale, s.pause);
  return {
    chest: clamp01(c.vol * s.chest * amp),
    shoulder: clamp01(c.vol * s.shoulder * amp),
    nostril: clamp01(c.flare * s.nostril * amp),
    cheekIn: clamp01(c.inFlow * s.cheekIn * amp),
    jaw: clamp01((s.baseJaw + s.inJaw * Math.max(c.inFlow, c.vol * 0.55) + s.exFunnel * 0.18 * c.exFlow) * (reducedMotion ? 0.65 : 1)),
    funnel: clamp01(s.exFunnel * c.exFlow * (reducedMotion ? 0.65 : 1)),
    pucker: clamp01(s.exPucker * c.exFlow * (reducedMotion ? 0.65 : 1)),
    stretch: clamp01(s.inStretch * c.inFlow * (reducedMotion ? 0.65 : 1)),
    browIn: clamp01(s.browIn * (0.35 + 0.65 * c.inFlow) * amp),
    browDown: clamp01(s.browDown * (0.4 + 0.6 * c.exFlow) * amp),
    lidEase: clamp01(s.lidEx * (0.25 + 0.75 * c.exFlow) * amp),
    headLift: c.volLag * s.headLift * amp,
    headLean: (s.baseLean - c.vol * s.inLeanBack) * amp,
    headPitch: (c.volLag * s.pitchIn - c.exFlow * s.pitchEx) * amp,
    bodyPulse: (c.vol - 0.5) * 2 * s.bodyAmp * amp,
  };
}
