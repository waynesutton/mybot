# Breathing in Act

## Goal

Add Light, Mid and Heavy (post-workout) human breathing controls to Act so avatars breathe naturally through both their body and face.

## Design choices

- Motion style: **M2 (Expressive athletic)**, chosen from review `edefef35-b196-4d14-ae04-92088910ded8` (over M1 Naturalistic and M3 Winded recovery).
- Controls layout: **U1 (Dedicated Breathing row)** in both the dock Act tray (between Plays once and Stays on) and Edit → Act (above Actions), chosen over U2 (Breathe toggle + pace bar) and U3 (three chips in Stays on).

## Biomechanics

`src/breath.ts` computes each pace with asymmetric inhale and exhale timing, an end-expiratory rest pause on Light that drops away under exertion, early nasal alar flare ahead of peak airflow, lagged head/neck inertia, and a nasal-to-oral transition:

- **Light (12.5/min, 4.8 s):** closed-lip nasal breathing with gentle chest and nostril movement and soft exhale lid ease.
- **Mid (24/min, 2.5 s):** visible chest and clavicle lift, stronger nostril flare and softly parted lips with a light exhale aperture.
- **Heavy (43/min, 1.4 s):** post-workout shoulder and chest heave (tapered smoothly at the outer shoulder in `src/person-real-shaders.ts`), flared nostrils, subtle buccal draw, open-mouth inhale, relaxed blow-out exhale, light inner-brow tension and head nod.

Under `prefers-reduced-motion: reduce`, amplitudes scale down and faster paces slow gently.

## Layering and interactions

- Breathing layers alongside moods, quick one-shot gestures and dances.
- Live speech, tongue gestures and Copy face take priority over the mouth while chest and shoulder motion continue cleanly.
- Sleep turns breathing off; starting Light, Mid or Heavy wakes a sleeping avatar.
- Non-People styles receive the paced chest pulse and posture lift without adding facial geometry they do not have.

## Verification

`scripts/breath-test.mjs` verifies Light, Mid and Heavy biomechanics, nostril lead timing, layering, drag-from-Act, speech yield, Sleep handoff, cross-style WebGL rendering and desktop/phone Act layouts.
