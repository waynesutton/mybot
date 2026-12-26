import { syncRange } from "./range";
import type { BroskiScene } from "./engine";
import "./portrait-light.css";

export interface PortraitLight {
  enabled: boolean;
  key: number[];
  fill: number;
  warmth: number;
  highlights: number;
  scattering: number;
  wrinkles: number;
}

const el = (id: string) => document.getElementById(id)!;

export function initPortraitLight(scene: BroskiScene): void {
  const light: PortraitLight = {
    enabled: false, key: [0, 0, 1], fill: 1, warmth: 0, highlights: 1, scattering: 1, wrinkles: 0,
  };
  scene.portraitLight = light;
  const group = el("portrait-light") as HTMLFieldSetElement;
  const toggle = el("studio-light"), options = el("studio-options"), pad = el("studio-pad");
  const presets = options.querySelectorAll<HTMLButtonElement>("[data-az]");
  const sweep = el("studio-sweep") as HTMLButtonElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;

  function slider(parent: HTMLElement, title: string, min: number, max: number, initial: number, unit: string, update: (value: number) => void) {
    const row = document.createElement("label"), input = document.createElement("input"), value = document.createElement("span");
    Object.assign(input, { type: "range", min, max, value: initial });
    input.setAttribute("aria-label", title);
    row.append(title, input, value);
    parent.append(row);
    function show(n: number) {
      if (value.textContent === Math.round(n) + unit) return;
      input.value = String(Math.round(n));
      syncRange(input);
      value.textContent = input.value + unit;
      input.setAttribute("aria-valuetext", value.textContent);
    }
    input.oninput = () => { show(input.valueAsNumber); update(input.valueAsNumber); };
    show(initial);
    return show;
  }
  const showAz = slider(options, "Azimuth", -90, 90, 0, "°", n => aim(n, elevation));
  const showEl = slider(options, "Elevation", -30, 75, 20, "°", n => aim(azimuth, n));
  slider(options, "Fill", 0, 200, 100, "%", n => light.fill = n / 100);
  slider(options, "Warmth", -100, 100, 0, "%", n => light.warmth = n / 100);
  slider(options, "Highlights", 0, 200, 100, "%", n => light.highlights = n / 100);
  slider(options, "Scattering", 0, 200, 100, "%", n => light.scattering = n / 100);

  // Camera-relative direction shared by the skin, eyes, hair and accessories.
  let azimuth = 0, elevation = 20;
  function aim(az: number, alt: number, moving = false) {
    if (!moving) stop();
    azimuth = Math.max(-90, Math.min(90, az));
    elevation = Math.max(-30, Math.min(75, alt));
    const a = azimuth * Math.PI / 180, h = elevation * Math.PI / 180;
    light.key = [Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)];
    showAz(azimuth); showEl(elevation);
    pad.style.setProperty("--x", (50 + azimuth / 1.8) + "%");
    pad.style.setProperty("--y", ((75 - elevation) / 1.05) + "%");
    if (!moving) {
      for (const b of presets) b.setAttribute("aria-pressed", String(azimuth === Number(b.dataset.az) && elevation === 20));
    }
  }
  for (const b of presets) b.onclick = () => aim(Number(b.dataset.az), 20);
  function drag(e: PointerEvent) {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    const rect = pad.getBoundingClientRect();
    aim(Math.round(180 * (e.clientX - rect.left) / rect.width - 90), Math.round(75 - 105 * (e.clientY - rect.top) / rect.height));
  }
  pad.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary || group.disabled) return;
    pad.setPointerCapture(e.pointerId);
    drag(e);
  };
  pad.onpointermove = drag;
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    sweep.setAttribute("aria-pressed", "false");
  }
  sweep.onclick = () => {
    if (frame || reduced.matches) { stop(); return; }
    const start = performance.now(), phase = Math.asin(azimuth / 90);
    function tick(now: number) {
      aim(90 * Math.sin(phase + (now - start) * .00047), elevation, true);
      frame = requestAnimationFrame(tick);
    }
    for (const b of presets) b.setAttribute("aria-pressed", "false");
    sweep.setAttribute("aria-pressed", "true");
    frame = requestAnimationFrame(tick);
  };
  toggle.onclick = () => {
    light.enabled = !light.enabled;
    options.hidden = !light.enabled;
    toggle.setAttribute("aria-pressed", String(light.enabled));
    toggle.querySelector("span")!.textContent = light.enabled ? "On" : "Off";
    if (!light.enabled) stop();
  };
  function sync() {
    group.disabled = !scene.realActive();
    sweep.disabled = reduced.matches;
    sweep.title = reduced.matches ? "Unavailable with reduced motion" : "";
    options.querySelector(".note")!.textContent = reduced.matches
      ? "Drag to move the key light. Reduced motion disables Sweep."
      : "Drag to move the key light";
    if (reduced.matches || group.disabled || group.hidden) stop();
  }
  const observer = new MutationObserver(sync);
  observer.observe(el("view"), { attributes: true, attributeFilter: ["data-loading-person"] });
  observer.observe(el("materials"), { attributes: true, attributeFilter: ["data-style"] });
  // Keep the chosen light, but never animate it behind another tool.
  el("person").addEventListener("editoropen", stop);
  const visibility = new MutationObserver(() => {
    if (el("pane-look").hidden || !document.body.classList.contains("panel-open")) stop();
  });
  visibility.observe(el("pane-look"), { attributes: true, attributeFilter: ["hidden"] });
  visibility.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  reduced.addEventListener("change", sync);
  aim(azimuth, elevation);
  sync();
}
