import type { BroskiScene } from "./engine";
import type { PersonDebug } from "./person-ui";
import type { Voice } from "./voice";
import { claimMode, registerMode } from "./modes";
import { lipsAt, lipTrack, type Cue, type VoiceSampler } from "./speech-shapes";
import { planTalk, talkAt } from "./talk-face";

// Fit short phrases to the actual output width, including unbroken strings.
function captions(ctx: CanvasRenderingContext2D, script: string, cues: Cue[]) {
  const lines: { start: number; text: string }[] = [];
  const letters = Array.from(script);
  // Map grouped sounds such as "oo" to both script characters.
  const timeline = cues.flatMap(cue => Array.from(cue.sound, () => cue.start));
  let start = 0;
  while (start < letters.length) {
    let end = start + 1, space = 0, words = 0;
    while (end < letters.length && ctx.measureText(letters.slice(start, end + 1).join("")).width < ctx.canvas.width * .84) {
      if (/\s/.test(letters[end])) {
        space = end;
        const boundary = /[.!?]/.test(letters[end - 1]);
        const lastWord = /^\S+[.!?](?:\s|$)/.test(letters.slice(end + 1).join(""));
        if (boundary || (++words >= 5 && !lastWord)) break;
      }
      end++;
    }
    if (end < letters.length && space > start) end = space;
    const index = Math.round(start * timeline.length / letters.length);
    lines.push({ start: timeline[Math.min(index, timeline.length - 1)] ?? 0, text: letters.slice(start, end).join("").trim() });
    start = end;
    while (start < letters.length && /\s/.test(letters[start])) start++;
  }
  return lines;
}

export function initClips(scene: BroskiScene, voice: Voice, editor: PersonDebug) {
  const el = <T extends HTMLElement = HTMLElement>(name: string) => document.getElementById("clip" + name) as T;
  const dialog = el<HTMLDialogElement>(""), script = el<HTMLTextAreaElement>("Text");
  const canvas = el<HTMLCanvasElement>("Canvas"), video = el<HTMLVideoElement>("Video");
  const save = el<HTMLAnchorElement>("Save"), share = el("Share"), status = el("Status");
  const view = scene.canvas, bg = document.getElementById("bgview") as HTMLCanvasElement;
  let file: File | undefined, url = "", cancel: (() => void) | undefined;

  function reset() {
    cancel?.();
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    save.removeAttribute("href");
    file = undefined;
    video.hidden = canvas.hidden = share.hidden = save.hidden = el("Edit").hidden = true;
    el("Form").hidden = el("Start").hidden = false;
    status.textContent = "";
  }
  dialog.onclose = reset;
  dialog.onkeydown = e => e.stopPropagation();
  el("Close").onclick = () => dialog.close();
  el("Edit").onclick = reset;
  registerMode("record", { label: "Record", isOn: () => dialog.open, off: () => dialog.close() });
  document.getElementById("recordbtn")!.onclick = () => {
    dialog.showModal();
    if (!window.MediaRecorder || !canvas.captureStream || !window.AudioContext) {
      status.textContent = "Video recording needs a browser with canvas and audio recording support.";
      el("Start").hidden = true;
    }
  };
  share.onclick = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file] }); }
    catch (e) {
      if ((e as Error).name !== "AbortError") status.textContent = "Sharing failed. Download the video instead.";
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cancel) { reset(); status.textContent = "Recording stopped. Keep this tab visible while creating the clip."; }
  });
  el("Start").onclick = async () => {
    const text = script.value.trim().replace(/\s+/g, " ");
    if (!text) { status.textContent = "Enter a script first."; script.focus(); return; }
    if (!voice.wants()) { status.textContent = voice.reason || "Choose ElevenLabs in Voice settings to record speech."; return; }
    if (cancel) return;
    claimMode("record");
    if (editor.isOpen()) editor.close();
    el("Form").hidden = el("Start").hidden = true;
    status.textContent = "Preparing voice…";
    let audio: AudioContext | undefined, stream: MediaStream | undefined, recorder: MediaRecorder | undefined;
    let stopped = false, timer = 0;
    const previous = scene.assist;
    const release = () => {
      if (stopped) return;
      stopped = true;
      cancel = undefined;
      clearTimeout(timer);
      if (scene.onClipFrame) {
        scene.onClipFrame = null;
        scene.setVoiceSource(null);
        scene.setAssist(previous);
      }
      if (recorder?.state === "recording") recorder.stop();
      stream?.getTracks().forEach(t => t.stop());
      void audio?.close();
    };
    cancel = release;
    function fail(message: string) {
      if (!stopped) { reset(); status.textContent = message; }
    }
    try {
      const ac = audio = new AudioContext();
      timer = window.setTimeout(() => fail("Audio unavailable. Check browser playback permissions."), 18000);
      await ac.resume();
      if (stopped) return;
      const data = await voice.fetchAudio(text);
      if (stopped) return;
      if (!data) return fail(voice.reason || "Voice unavailable. Try again in a moment.");
      const [buffer, env] = await Promise.all([ac.decodeAudioData(data.slice(0)), voice.envelope(data)]);
      if (stopped) return;
      const cues = voice.clipCues(data, text, buffer.duration);
      const track = env ? lipTrack(cues, env) : null, plan = planTalk(cues, env);
      const scale = Math.min(1, 1280 / Math.max(view.width, view.height));
      const w = canvas.width = 2 * Math.round(view.width * scale / 2);
      const h = canvas.height = 2 * Math.round(view.height * scale / 2);
      const ctx = canvas.getContext("2d", { alpha: false })!;
      const font = Math.round(Math.min(w * .05, h * .058));
      ctx.font = "600 " + font + "px system-ui";
      ctx.textAlign = "center";
      const lines = el<HTMLInputElement>("Captions").checked ? captions(ctx, text, cues) : [];
      const source = ac.createBufferSource(), dest = ac.createMediaStreamDestination();
      source.buffer = buffer;
      source.connect(dest);
      source.connect(ac.destination);
      stream = canvas.captureStream(30);
      stream.addTrack(dest.stream.getAudioTracks()[0]);
      const mimeType = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/webm;codecs=vp8,opus","video/mp4","video/webm"].find(t => MediaRecorder.isTypeSupported(t));
      const rec = recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      const chunks: Blob[] = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = () => fail("Recording failed. Try a shorter script or another browser.");
      rec.onstop = () => {
        if (stopped) return;
        if (!chunks.length) return fail("No video captured. Try again.");
        release();
        const type = (chunks[0].type || rec.mimeType).split(";")[0];
        file = new File(chunks, "avatar." + (type.includes("mp4") ? "mp4" : "webm"), { type });
        url = URL.createObjectURL(file);
        video.src = save.href = url;
        save.download = file.name;
        canvas.hidden = true;
        video.hidden = save.hidden = el("Edit").hidden = false;
        share.hidden = !navigator.canShare?.({files:[file]});
        status.textContent = "Preview your clip. Download it before closing.";
      };
      const fill = getComputedStyle(document.body).backgroundColor;
      const start = ac.currentTime + .25;
      const sample: VoiceSampler = () => {
        const t = ac.currentTime - start;
        const level = env ? env.v[Math.floor(t / env.step)] ?? 0 : t < 0 ? 0 : .55;
        sample.lips = track ? track(t) : lipsAt(cues, t, level);
        sample.face = talkAt(plan, t);
        return level;
      };
      scene.setAssist("speaking");
      scene.setVoiceSource(sample);
      scene.onClipFrame = () => {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, w, h);
        if (!bg.hidden && bg.width && bg.height) ctx.drawImage(bg, 0, 0, w, h);
        ctx.drawImage(view, 0, 0, w, h);
        const t = ac.currentTime - start;
        let line = "";
        for (const item of lines) if (t >= item.start) line = item.text;
        if (line) {
          const width = ctx.measureText(line).width + font;
          ctx.fillStyle = "rgba(12,13,16,.84)";
          ctx.fillRect((w-width)/2, h*.89-font*1.2, width, font*1.65);
          ctx.fillStyle = "white";
          ctx.fillText(line, w/2, h*.89);
        }
      };
      canvas.hidden = false;
      status.textContent = "Recording… Keep this tab open.";
      clearTimeout(timer);
      timer = window.setTimeout(() => fail("Recording timed out. Try a shorter script."), 60000);
      source.onended = () => window.setTimeout(() => {
        if (!stopped && rec.state === "recording") rec.stop();
      }, 300);
      rec.start();
      source.start(start);
    } catch { fail("This browser couldn't create the video. Try again in Chrome or Safari."); }
  };
}
