/** Mirror the native thumb position when a slider changes, including resets and saved looks. */
export function syncRange(input: HTMLInputElement): void {
  const min = Number(input.min || 0);
  const span = Number(input.max || 100) - min;
  const level = span > 0 ? (input.valueAsNumber - min) / span : 0;
  input.style.setProperty("--level", String(level));
}
